import { openExpoSqliteStore } from "./sqliteStore";
import type { OpenedStore } from "./storeTypes";

export async function openGarminStore(dbName = "garmin_companion.db"): Promise<OpenedStore> {
  const store = await openExpoSqliteStore(dbName);
  return { store, backend: "sqlite" };
}
