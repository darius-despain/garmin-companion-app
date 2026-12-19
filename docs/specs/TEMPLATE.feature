# spec: SPEC-XXX
Feature: Short capability name
  As a single-user Garmin Companion athlete
  I want <capability>
  So that <training outcome>

  Scenario: Primary happy path
    Given <precondition>
    When <action>
    Then <observable outcome>

  Scenario: Limited, stale, or missing data edge case
    Given <sparse, stale, or invalid precondition>
    When <action>
    Then <safe, explicit fallback or error>
