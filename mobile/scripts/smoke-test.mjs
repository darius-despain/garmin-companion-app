#!/usr/bin/env node
/**
 * Safe live smoke test for Garmin Personal API (GAR-002).
 *
 * Usage:
 *   GARMIN_PERSONAL_API_KEY="<your-key>" node scripts/smoke-test.mjs
 *
 * Never prints, logs, or persists the API key or bearer token.
 */

const BASE_URL = process.env.GARMIN_API_BASE_URL || "https://personal.connectapi.garmin.com";
const apiKey = (process.env.GARMIN_PERSONAL_API_KEY || "").trim();

if (!apiKey) {
  console.error("Missing GARMIN_PERSONAL_API_KEY environment variable.");
  process.exit(1);
}

function formatDate(d) {
  return d.toISOString().slice(0, 10);
}

async function exchangeToken(key) {
  const res = await fetch(
    `${BASE_URL}/personalapitoken-service/personal-api/personal-api-key/token`,
    {
      method: "POST",
      headers: {
        Authorization: `ApiKey ${key}`,
        Accept: "text/plain, application/json;q=0.9, */*;q=0.8",
      },
    }
  );
  if (!res.ok) {
    const ct = res.headers.get("content-type");
    throw new Error(`Token exchange failed with HTTP ${res.status}${ct ? ` (${ct})` : ""}`);
  }
  const text = (await res.text()).trim();
  if (text.startsWith("{")) {
    const parsed = JSON.parse(text);
    const token = parsed.access_token || parsed.token || parsed.jwt;
    if (!token) throw new Error("Token JSON missing access_token/token field");
    return String(token);
  }
  return text.replace(/^"|"$/g, "");
}

async function apiGet(token, path) {
  const res = await fetch(`${BASE_URL}${path}`, {
    method: "GET",
    headers: { Authorization: `Bearer ${token}`, Accept: "application/json, */*;q=0.8" },
  });
  if (!res.ok) {
    return { status: res.status, ok: false, body: null };
  }
  const text = (await res.text()).trim();
  if (!text) {
    return { status: res.status, ok: true, body: null };
  }
  try {
    return { status: res.status, ok: true, body: JSON.parse(text) };
  } catch {
    return { status: res.status, ok: true, body: null };
  }
}

function unwrapItems(body) {
  if (Array.isArray(body)) {
    return body;
  }
  if (body && typeof body === "object") {
    for (const key of ["data", "dailySummaries", "hrvSummaries", "dailySleepDTOs", "summaries", "items", "values"]) {
      if (Array.isArray(body[key])) {
        return body[key];
      }
    }
  }
  return null;
}

function extractRestingHr(row, includeSevenDayAvg = false) {
  if (!row || typeof row !== "object" || Array.isArray(row)) {
    return null;
  }
  const hrObj =
    (row.heartRate && typeof row.heartRate === "object" && !Array.isArray(row.heartRate)
      ? row.heartRate
      : null) ||
    (row.heart_rate && typeof row.heart_rate === "object" && !Array.isArray(row.heart_rate)
      ? row.heart_rate
      : null);
  const candidates = [
    hrObj?.restingValue,
    hrObj?.restingHeartRate,
    hrObj?.resting,
    row.restingHeartRate,
    row.restingHeartRateInBeatsPerMinute,
    row.restingHr,
    ...(includeSevenDayAvg ? [row.lastSevenDaysAvgRestingHeartRate] : []),
  ];
  for (const val of candidates) {
    const num =
      typeof val === "number"
        ? val
        : typeof val === "string" && val.trim() !== ""
          ? Number(val)
          : NaN;
    if (Number.isFinite(num) && num > 0) {
      return num;
    }
  }
  return null;
}

async function main() {
  const token = await exchangeToken(apiKey);
  console.log("Token exchange: OK");

  const end = new Date();
  end.setUTCDate(end.getUTCDate() - 1);
  const start = new Date(end);
  start.setUTCDate(start.getUTCDate() - 27);

  const startStr = formatDate(start);
  const endStr = formatDate(end);
  console.log(`Requested range: ${startStr} to ${endStr}`);

  const checks = [
    ["activities", `/activitylist-service/activities/search/activities?start=0&limit=10`],
    ["sleep", `/sleep-service/sleep/dailySleepSummariesByDate?startDate=${startStr}&endDate=${endStr}`],
    ["hrv", `/hrv-service/hrv/daily/${startStr}/${endStr}`],
    ["stress", `/usersummary-service/stats/stress/daily/${startStr}/${endStr}`],
    ["bodyBattery", `/wellness-service/wellness/bodyBattery/reports/daily?startDate=${startStr}&endDate=${endStr}`],
    ["dailySummaries", `/usersummary-service/v2/dailysummaries?startDate=${startStr}&endDate=${endStr}`],
    ["dailyHeartRate", `/wellness-service/wellness/dailyHeartRate?date=${endStr}`],
  ];

  for (const [label, path] of checks) {
    const result = await apiGet(token, path);
    const unwrapped = unwrapItems(result.body);
    if (label === "dailySummaries") {
      const rows =
        unwrapped ??
        (result.body &&
        typeof result.body === "object" &&
        !Array.isArray(result.body) &&
        (result.body.calendarDate ?? result.body.date ?? result.body.summaryDate) != null
          ? [result.body]
          : []);
      const rhrCount = rows.filter((row) => extractRestingHr(row, false) !== null).length;
      const topKeysInfo =
        rows.length === 0 &&
        result.body &&
        typeof result.body === "object" &&
        !Array.isArray(result.body)
          ? `, topKeys: [${Object.keys(result.body).join(", ")}]`
          : "";
      console.log(
        `- ${label}: HTTP ${result.status} (rows: ${rows.length}, rhrCount: ${rhrCount}${topKeysInfo})`
      );
      continue;
    }

    const count = unwrapped
      ? unwrapped.length
      : result.body && typeof result.body === "object"
        ? Object.keys(result.body).length
        : 0;
    if (label === "dailyHeartRate") {
      const hrTarget = unwrapped
        ? unwrapped.find((item) => item && typeof item === "object" && !Array.isArray(item)) ?? null
        : result.body && typeof result.body === "object" && result.body.data && !Array.isArray(result.body.data)
          ? result.body.data
          : result.body;
      const rhrFound = extractRestingHr(hrTarget, true) !== null;
      console.log(`- ${label}: HTTP ${result.status} (items/keys: ${count}, rhrFound: ${rhrFound})`);
      continue;
    }
    console.log(`- ${label}: HTTP ${result.status} (items/keys: ${count})`);
  }
}

main().catch((err) => {
  console.error(`Smoke test failed: ${err.message}`);
  process.exit(1);
});
