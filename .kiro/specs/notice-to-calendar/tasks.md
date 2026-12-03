# Implementation Plan: notice-to-calendar

## Overview

Implement `classpatch.mjs`, the core logic module for ClassPatch, and its test suite `classpatch.test.mjs`. The module exposes three named ESM exports — `analyze`, `buildCalendar`, and `draftMessage` — delegating formatting to the existing `calendar.mjs` and `family-message.mjs` helpers. No files other than these two are created or modified.

## Tasks

Implementation and the 20 example-based tests were verified locally. The optional property-based tests are outside this single-notice prototype.

- [x] 1. Create `classpatch.mjs` with module scaffold and validation
  - Create the file at the workspace root with ESM `import` statements for `serializeCalendar` from `./calendar.mjs` and `formatFamilyUpdate` from `./family-message.mjs`
  - Implement the full `analyze(demo)` function:
    - Validate `notice.scope === 'lessons'`; throw `Error` with message `Unsupported scope: "<value>". Only 'lessons' is supported.`
    - Validate `notice.lessons === 'cancelled'`; throw `Error` with message `Unrecognized lesson status: "<value>". Expected 'cancelled'.`
    - Validate `notice.date` matches `/^\d{4}-\d{2}-\d{2}$/`; throw `Error` with message `Invalid date format: "<value>". Expected YYYY-MM-DD.`
    - Validate the date with a `Date.UTC` round-trip; throw `Error` with message `Invalid calendar date: "<value>".`
    - Validate `demo.timeZone === 'Asia/Seoul'`; throw `Error` with message `Unsupported timezone: "<value>". Only 'Asia/Seoul' is supported.`
    - Resolve weekday via `utcMs = Date.UTC(year, month-1, day)`, `kstMs = utcMs + 9 * 3_600_000`, `dayIndex = new Date(kstMs).getUTCDay()`, `day = ['SU','MO','TU','WE','TH','FR','SA'][dayIndex]`
    - Classify each `Schedule_Entry`: lessons into `cancelled` or `unaffected`; drop-ins into `open` when conditions met; use original object references (no cloning)
    - Return `{ date, day, cancelled, unaffected, open, makeup }` where `makeup` is copied from `notice.makeup`
  - Implement `buildCalendar(demo, { applyNotice = false } = {})`:
    - When `applyNotice` is `false`, call `serializeCalendar(demo.schedule, { excluded: {}, sourceUrl: demo.sources.schedule })`
    - When `applyNotice` is `true`, call `analyze(demo)` and build `excluded` map `{ [entry.id]: [demo.notice.date] }` for each cancelled entry, then call `serializeCalendar(demo.schedule, { excluded, sourceUrl: demo.sources.schedule })`
    - Return the string from `serializeCalendar` unmodified
  - Implement `draftMessage(demo)`:
    - Call `analyze(demo)` to get review
    - Return `formatFamilyUpdate(demo, review)` unmodified
  - Export all three functions as named exports
  - _Requirements: 1.1, 1.2, 1.3, 1.4, 1.5, 2.1, 2.2, 2.3, 3.1, 3.2, 3.3, 3.4, 4.1, 4.2, 4.3, 5.1, 5.2, 6.1, 6.2, 6.3, 6.4, 7.1, 7.2, 7.3, 7.4, 7.5, 8.1, 8.2, 8.3, 8.4, 8.5, 9.1, 9.2, 9.3, 9.4_

- [x] 2. Write concrete unit tests in `classpatch.test.mjs`
  - [x] 2.1 Create `classpatch.test.mjs` with test runner boilerplate
    - Add `import { test } from 'node:test'` and `import assert from 'node:assert/strict'`
    - Import `{ analyze, buildCalendar, draftMessage }` from `./classpatch.mjs`
    - Import `{ demo }` from `./demo.mjs` for the shared fixture
    - _Requirements: 9.1, 9.2_

  - [x] 2.2 Write unit tests for `analyze` validation errors
    - Test that `analyze` throws when `notice.scope` is not `'lessons'` (use `'events'`)
    - Test that `analyze` throws when `notice.lessons` is not `'cancelled'` (use `'open'`)
    - Test that `analyze` throws when `notice.date` is malformed (use `'25-12-2026'`)
    - Test that `analyze` throws when `notice.date` is an impossible date (use `'2026-02-30'`)
    - Test that `analyze` throws when `timeZone` is not `'Asia/Seoul'` (use `'UTC'`)
    - _Requirements: 1.1, 1.2, 1.3, 1.4_

  - [x] 2.3 Write unit test for weekday resolution and demo fixture Review
    - Verify `analyze(demo).day === 'FR'` for the fixture date `2026-12-25`
    - Verify `analyze(demo).date === '2026-12-25'`
    - Verify `analyze(demo).cancelled` has exactly one entry with `id === 'youth-swim-mwf-1600'`
    - Verify `analyze(demo).unaffected` has exactly one entry with `id === 'youth-swim-tt-1600'`
    - Verify `analyze(demo).open` has exactly one entry with `id === 'drop-in-holiday-am'`
    - Verify `analyze(demo).makeup === 'unknown'`
    - _Requirements: 2.1, 2.2, 3.1, 3.2, 4.1, 5.1_

  - [x] 2.4 Write unit tests for `buildCalendar`
    - Verify `buildCalendar(demo, { applyNotice: false })` contains no `EXDATE` line
    - Verify `buildCalendar(demo, { applyNotice: true })` contains exactly `EXDATE:20261225T070000Z` for `youth-swim-mwf-1600`
    - Verify `buildCalendar(demo, { applyNotice: true })` does NOT contain an `EXDATE` line for `youth-swim-tt-1600`
    - Verify `buildCalendar(demo)` (no options) contains no `EXDATE` line
    - _Requirements: 6.1, 6.4, 7.1, 7.2, 7.3_

  - [x] 2.5 Write unit tests for `draftMessage`
    - Verify `draftMessage(demo)` returns a non-empty string
    - Verify the returned string contains `demo.venue`
    - Verify the returned string contains `demo.sources.notice`
    - _Requirements: 8.3, 8.4, 8.5_

- [ ] 3. Write property-based tests in `classpatch.test.mjs`
  - [ ]* 3.1 Write property test for Property 1 — Invalid scope rejection
    - Add generator: 100 random non-`'lessons'` strings
    - Assert each throws from `analyze`
    - **Property 1: Invalid scope rejection**
    - **Validates: Requirements 1.1**

  - [ ]* 3.2 Write property test for Property 2 — Invalid lesson status rejection
    - Add generator: 100 random non-`'cancelled'` strings
    - Assert each throws from `analyze`
    - **Property 2: Invalid lesson status rejection**
    - **Validates: Requirements 1.2**

  - [ ]* 3.3 Write property test for Property 3 — Invalid date rejection
    - Generate 50 wrong-format strings and 50 impossible calendar dates (month 0, day 0, February 30, etc.)
    - Assert each throws from `analyze`
    - **Property 3: Invalid date rejection**
    - **Validates: Requirements 1.3**

  - [ ]* 3.4 Write property test for Property 4 — Invalid timezone rejection
    - Add generator: 100 random non-`'Asia/Seoul'` strings
    - Assert each throws from `analyze`
    - **Property 4: Invalid timezone rejection**
    - **Validates: Requirements 1.4**

  - [ ]* 3.5 Write property test for Property 5 — Date identity
    - Generate 100 valid `YYYY-MM-DD` strings; assert `Review.date === input`
    - **Property 5: Date identity**
    - **Validates: Requirements 2.1**

  - [ ]* 3.6 Write property test for Property 6 — Weekday resolution correctness
    - For each of the 7 weekday codes, generate 15 dates known to fall on that weekday in KST
    - Assert `Review.day === expected` for each
    - **Property 6: Weekday resolution correctness**
    - **Validates: Requirements 2.2, 2.3, 9.1**

  - [ ]* 3.7 Write property test for Property 7 — Lesson partition and kind filter
    - Generate 100 Demos with random lesson and drop-in entries and random notice dates
    - Assert every lesson entry appears in exactly one of `cancelled`/`unaffected`
    - Assert no drop-in entry appears in `cancelled` or `unaffected`
    - **Property 7: Lesson partition and kind filter**
    - **Validates: Requirements 3.1, 3.2, 3.4**

  - [ ]* 3.8 Write property test for Property 8 — Reference identity
    - For 100 random Demos, assert objects in `cancelled`, `unaffected`, and `open` are `===` to their source entries in `demo.schedule`
    - **Property 8: Reference identity for classified entries**
    - **Validates: Requirements 3.3, 4.3**

  - [ ]* 3.9 Write property test for Property 9 — Open drop-in biconditional
    - Generate 100 Demos with varied `dropIn` values and drop-in entries
    - Assert the biconditional for each entry in `open`
    - **Property 9: Open drop-in biconditional**
    - **Validates: Requirements 4.1, 4.2**

  - [ ]* 3.10 Write property test for Property 10 — Makeup pass-through
    - Generate 100 random makeup strings; assert `Review.makeup === input`
    - **Property 10: Makeup pass-through**
    - **Validates: Requirements 5.1, 5.2**

  - [ ]* 3.11 Write property test for Property 11 — Baseline calendar completeness
    - Generate 100 Demos with random schedules; call `buildCalendar(demo, { applyNotice: false })`
    - Assert output has no `EXDATE` and contains each entry's UID
    - **Property 11: Baseline calendar completeness**
    - **Validates: Requirements 6.1, 6.4**

  - [ ]* 3.12 Write property test for Property 12 — Source URL in DESCRIPTION
    - Generate 100 Demos with random schedule source URLs
    - Assert each per-event `DESCRIPTION` line contains the URL
    - **Property 12: Source URL in calendar DESCRIPTION**
    - **Validates: Requirements 6.2, 7.4**

  - [ ]* 3.13 Write property test for Property 13 — Apply-notice EXDATE correctness
    - Generate 100 Demos with at least one affected lesson entry
    - Call `buildCalendar(demo, { applyNotice: true })`
    - Assert correct UTC EXDATE timestamp for each affected entry; assert no EXDATE for unaffected entries
    - **Property 13: Apply-notice EXDATE correctness**
    - **Validates: Requirements 7.1, 7.2, 7.3**

  - [ ]* 3.14 Write property test for Property 14 — Message delegation round-trip
    - Generate 100 valid Demos; assert `draftMessage(demo) === formatFamilyUpdate(demo, analyze(demo))`
    - **Property 14: Message delegation round-trip**
    - **Validates: Requirements 8.1, 8.2, 8.3, 9.4**

  - [ ]* 3.15 Write property test for Property 15 — Message content requirements
    - Generate 100 valid Demos with distinct venue names and notice URLs
    - Assert both appear as substrings in `draftMessage(demo)`
    - **Property 15: Message content requirements**
    - **Validates: Requirements 8.4, 8.5**

- [x] 4. Checkpoint — Run tests and verify all pass
  - Run `node --test classpatch.test.mjs` from the workspace root
  - Ensure all tests pass, ask the user if questions arise.

## Notes

- Tasks marked with `*` are optional and can be skipped for a faster MVP
- The concrete unit tests in task 2 are non-optional and cover the specific behaviors called out in the brief (exact Review shape, EXDATE at `20261225T070000Z`, baseline with no EXDATE, makeup `'unknown'`)
- Each task references specific requirements for traceability
- Property tests use inline generators (no external library); each test body loops ≥ 100 iterations
- Files to leave untouched: `demo.mjs`, `calendar.mjs`, `family-message.mjs`, `app.mjs`, `index.html`, `styles.css`

## Task Dependency Graph

```json
{
  "waves": [
    { "id": 0, "tasks": ["1"] },
    { "id": 1, "tasks": ["2.1"] },
    { "id": 2, "tasks": ["2.2", "2.3", "2.4", "2.5"] },
    { "id": 3, "tasks": ["3.1", "3.2", "3.3", "3.4", "3.5", "3.6", "3.7", "3.8", "3.9", "3.10", "3.11", "3.12", "3.13", "3.14", "3.15"] },
    { "id": 4, "tasks": ["4"] }
  ]
}
```
