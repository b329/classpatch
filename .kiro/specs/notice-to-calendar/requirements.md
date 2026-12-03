# Requirements Document

## Introduction

ClassPatch is a dependency-free browser JavaScript application that processes sports-facility lesson cancellation notices and produces calendar exports and family messages. This feature implements `classpatch.mjs`, the core logic module that exposes three named ESM exports: `analyze`, `buildCalendar`, and `draftMessage`. The module bridges validated notice data with the existing `serializeCalendar` and `formatFamilyUpdate` helpers, letting the UI layer review, approve, and export schedule changes without any server round-trips.

## Glossary

- **Demo**: The input object containing a venue name, timezone string, source URLs, a notice record, and an array of schedule entries.
- **Notice**: The sub-object within Demo that records the date, title, lessons status, drop-in status, makeup status, and scope of a facility operating change.
- **Schedule_Entry**: One element of the `Demo.schedule` array, describing a recurring or single-day session with an `id`, `title`, `kind`, weekday codes, start/end times, and an active date range (`startsOn`/`endsOn`).
- **Lesson_Entry**: A Schedule_Entry whose `kind` is `'lesson'`.
- **DropIn_Entry**: A Schedule_Entry whose `kind` is `'drop-in'`.
- **Notice_Date**: The ISO 8601 calendar date string (`YYYY-MM-DD`) stored in `Notice.date`.
- **Notice_Day**: The two-letter weekday code (`MO`|`TU`|`WE`|`TH`|`FR`|`SA`|`SU`) corresponding to Notice_Date in UTC+09:00.
- **Active_Range**: The inclusive date interval `[startsOn, endsOn]` for a Schedule_Entry.
- **Affected_Entry**: A Lesson_Entry that is in its Active_Range on the Notice_Date and has Notice_Day in its `weekdays` array, when the Notice explicitly cancels lessons.
- **Unaffected_Entry**: A Lesson_Entry that is not an Affected_Entry.
- **Open_Entry**: A DropIn_Entry that normally runs on Notice_Day within its Active_Range and whose status is explicitly confirmed open by the Notice.
- **Review**: The plain object returned by `analyze`, containing `date`, `day`, `cancelled`, `unaffected`, `open`, and `makeup` fields.
- **Analyzer**: The `analyze` function exported from `classpatch.mjs`.
- **Calendar_Builder**: The `buildCalendar` function exported from `classpatch.mjs`.
- **Message_Drafter**: The `draftMessage` function exported from `classpatch.mjs`.
- **SerializeCalendar**: The `serializeCalendar(schedule, options)` helper exported from `calendar.mjs`.
- **FormatFamilyUpdate**: The `formatFamilyUpdate(demo, review)` helper exported from `family-message.mjs`.
- **EXDATE**: An iCalendar property that marks a specific occurrence of a recurring event as excluded.
- **Asia/Seoul**: The timezone identifier for UTC+09:00, the only timezone supported by this module.

---

## Requirements

### Requirement 1: Notice Validation

**User Story:** As a schedule reviewer, I want the system to reject notices that are unsupported or structurally invalid, so that speculative or ambiguous patches are never applied to families' calendars.

#### Acceptance Criteria

1. WHEN `analyze` is called with a Demo whose `notice.scope` is not `'lessons'`, THEN THE Analyzer SHALL throw an error with a descriptive message identifying the unsupported scope value.
2. WHEN `analyze` is called with a Demo whose `notice.lessons` is not `'cancelled'`, THEN THE Analyzer SHALL throw an error with a descriptive message identifying the unrecognized lesson status.
3. WHEN `analyze` is called with a Demo whose `notice.date` does not match the pattern `YYYY-MM-DD` or represents an invalid calendar date, THEN THE Analyzer SHALL throw an error with a descriptive message identifying the invalid date.
4. WHEN `analyze` is called with a Demo whose `timeZone` is not `'Asia/Seoul'`, THEN THE Analyzer SHALL throw an error with a descriptive message identifying the unsupported timezone.
5. THE Analyzer SHALL validate all four conditions (scope, lesson status, date format, timezone) before computing any Review fields.

### Requirement 2: Notice Date and Weekday Resolution

**User Story:** As a schedule reviewer, I want the system to resolve the notice date into its correct weekday code, so that session matching is accurate for the facility's local time.

#### Acceptance Criteria

1. WHEN `analyze` is called with a valid Demo, THE Analyzer SHALL set `Review.date` to the value of `notice.date` without modification.
2. WHEN `analyze` is called with a valid Demo, THE Analyzer SHALL set `Review.day` to the two-letter weekday code that corresponds to Notice_Date evaluated at UTC+09:00 offset.
3. THE Analyzer SHALL derive Notice_Day using a fixed UTC+09:00 offset rather than the host system's local timezone, so that the result is consistent across all runtime environments.

### Requirement 3: Cancelled Lesson Identification

**User Story:** As a schedule reviewer, I want the system to identify exactly which lessons are affected by the cancellation, so that the family message and calendar export target only the right sessions.

#### Acceptance Criteria

1. WHEN `analyze` is called with a valid Demo, THE Analyzer SHALL place each Lesson_Entry in `Review.cancelled` if and only if the Notice_Date falls within the entry's Active_Range (inclusive) and Notice_Day is present in the entry's `weekdays` array.
2. WHEN `analyze` is called with a valid Demo, THE Analyzer SHALL place each Lesson_Entry in `Review.unaffected` if and only if the entry does not satisfy the conditions for `Review.cancelled`.
3. THE Analyzer SHALL preserve the original Schedule_Entry objects in `Review.cancelled` and `Review.unaffected` without cloning or modifying them.
4. THE Analyzer SHALL include no DropIn_Entry in `Review.cancelled` or `Review.unaffected`.

### Requirement 4: Open Drop-In Identification

**User Story:** As a schedule reviewer, I want the system to identify drop-in sessions that run as normal on the notice date, so that families know which sessions remain available.

#### Acceptance Criteria

1. WHEN `analyze` is called with a valid Demo, THE Analyzer SHALL place a DropIn_Entry in `Review.open` if and only if Notice_Day is present in the entry's `weekdays` array, the Notice_Date falls within the entry's Active_Range (inclusive), and `notice.dropIn` equals `'open'`.
2. WHEN `notice.dropIn` is not `'open'`, THE Analyzer SHALL place no DropIn_Entry in `Review.open`.
3. THE Analyzer SHALL preserve the original DropIn_Entry objects in `Review.open` without cloning or modifying them.

### Requirement 5: Makeup Status Pass-Through

**User Story:** As a schedule reviewer, I want the system to surface the makeup session status from the notice, so that families are informed whether a replacement lesson has been scheduled.

#### Acceptance Criteria

1. WHEN `analyze` is called with a valid Demo whose `notice.makeup` equals `'unknown'`, THE Analyzer SHALL set `Review.makeup` to `'unknown'`.
2. THE Analyzer SHALL copy `notice.makeup` directly into `Review.makeup` without transformation for all recognized makeup values.

### Requirement 6: Baseline Calendar Serialization

**User Story:** As a schedule reviewer, I want to export a full baseline calendar containing all schedule entries before any notice is applied, so that I can compare the original timetable against the revised one.

#### Acceptance Criteria

1. WHEN `buildCalendar` is called with a Demo and `{ applyNotice: false }` or no options, THE Calendar_Builder SHALL call SerializeCalendar with the full `Demo.schedule` array and no `excluded` entries.
2. WHEN `buildCalendar` is called with a Demo and `{ applyNotice: false }`, THE Calendar_Builder SHALL pass `Demo.sources.schedule` as the `sourceUrl` option to SerializeCalendar.
3. THE Calendar_Builder SHALL return the string produced by SerializeCalendar without modification.
4. WHEN `buildCalendar` is called with `{ applyNotice: false }`, THE Calendar_Builder SHALL include all Schedule_Entries in the output, including entries whose kind is `'drop-in'` and entries not affected by the Notice.

### Requirement 7: Notice-Applied Calendar Serialization

**User Story:** As a schedule reviewer, I want to export a revised calendar that reflects the cancellation, so that families can import an accurate updated timetable into their calendar application.

#### Acceptance Criteria

1. WHEN `buildCalendar` is called with a Demo and `{ applyNotice: true }`, THE Calendar_Builder SHALL call `analyze` to identify Affected_Entries.
2. WHEN `buildCalendar` is called with a Demo and `{ applyNotice: true }`, THE Calendar_Builder SHALL pass an `excluded` map to SerializeCalendar where each key is an Affected_Entry's `id` and each value is `[notice.date]`.
3. WHEN `buildCalendar` is called with a Demo and `{ applyNotice: true }`, THE Calendar_Builder SHALL include Unaffected_Entries and Open_Entries in the serialized output with no EXDATE.
4. WHEN `buildCalendar` is called with a Demo and `{ applyNotice: true }`, THE Calendar_Builder SHALL pass `Demo.sources.schedule` as the `sourceUrl` option to SerializeCalendar.
5. THE Calendar_Builder SHALL return the string produced by SerializeCalendar without modification.

### Requirement 8: Family Message Drafting

**User Story:** As a schedule reviewer, I want the system to produce a ready-to-send plain-text family update from the notice analysis, so that I can review and copy it without manual formatting.

#### Acceptance Criteria

1. WHEN `draftMessage` is called with a valid Demo, THE Message_Drafter SHALL call `analyze` with the same Demo object to produce a Review.
2. WHEN `draftMessage` is called with a valid Demo, THE Message_Drafter SHALL pass the Demo and the Review to FormatFamilyUpdate and return its result without modification.
3. WHEN `draftMessage` is called with a valid Demo, THE Message_Drafter SHALL return a non-empty string.
4. WHEN `draftMessage` is called with a valid Demo, THE Message_Drafter SHALL include the venue name in the returned string.
5. WHEN `draftMessage` is called with a valid Demo, THE Message_Drafter SHALL include the notice source URL in the returned string.

### Requirement 9: No External Dependencies

**User Story:** As a developer, I want the core module to avoid third-party packages and network calls, so that it runs in any modern browser without a build step or internet access.

#### Acceptance Criteria

1. THE Analyzer SHALL resolve the weekday of any ISO date using arithmetic on UTC timestamps rather than the host system locale or any external library.
2. THE Analyzer SHALL validate the ISO date format using a regular expression before parsing it numerically.
3. THE Calendar_Builder SHALL delegate all iCalendar formatting to SerializeCalendar and SHALL NOT produce iCalendar text directly.
4. THE Message_Drafter SHALL delegate all message formatting to FormatFamilyUpdate and SHALL NOT construct the message string directly.
