# spec: SPEC-002
Feature: Garmin Personal API sync and local SQLite caching
  As a single-user Garmin Companion athlete
  I want to sync multi-sport activities and daily recovery data via Garmin's Personal API into local SQLite
  So that viewing and exporting work reliably offline without storing account passwords

  Scenario: Explicit unit conversion for short runs
    Given a Garmin activity payload declares a distance of 800 meters and a duration of 1800 seconds
    When the activity is parsed and persisted
    Then its distance is stored as 0.8 km
    And its duration is stored as 30 minutes
    And its local calendar date and timestamp offset are preserved when provided

  Scenario: Idempotent overlap sync creates no duplicates
    Given local SQLite already contains 28 completed days of daily metrics and activities
    When a second sync runs with an overlap window containing existing dates and Garmin activity IDs
    Then existing daily records are upserted by date and activities by Garmin ID
    And no duplicate rows are created

  Scenario: Partial sync failure preserves last good local data
    Given local SQLite holds a previous successful sync
    When a subsequent sync fails partway through fetching health or activity endpoints
    Then the previously saved local records remain intact
    And the UI reports requested range, actual coverage, and last successful sync

  Scenario: Expired bearer token renews and retries once
    Given a cached OAuth2 bearer token has expired or is rejected as unauthorized
    When the client requests Garmin data using a valid GARMIN_PERSONAL_API_KEY
    Then the client exchanges the key for a fresh bearer token
    And retries the unauthorized data request at most once

  Scenario: Invalid Personal API key fails safely without leaking credentials
    Given GARMIN_PERSONAL_API_KEY is invalid or expired
    When the client attempts OAuth2 token exchange
    Then the app displays a clear key replacement message
    And no API key or token value appears in the UI, logs, or exports

  Scenario: Missing required readiness inputs yield unavailable status
    Given required HRV, resting heart rate, or sleep inputs are absent for the target date
    When readiness is evaluated
    Then absent values remain missing rather than being coerced to neutral defaults
    And readiness is shown as unavailable
