# Design Document

## Overview

`classpatch.mjs` is a pure-logic ESM module that sits between raw notice data and two existing helper modules: `calendar.mjs` and `family-message.mjs`. It exports three named functions — `analyze`, `buildCalendar`, and `draftMessage` — and contains no DOM references, no network calls, and no third-party dependencies.

The module's job is narrow: validate a Demo object, classify schedule entries against the notice, and delegate formatting to the helpers. The UI layer in `app.mjs` calls these three exports in sequence; each one is independently callable from tests.

```
app.mjs  ──► analyze(demo)          ──► Review
         ──► draftMessage(demo)      ──► string (via formatFamilyUpdate)
         ──► buildCalendar(demo, {}) ──► string (via serializeCalendar)
```

---

## Architecture

### Module graph

```
classpatch.mjs
  ├── import { serializeCalendar }  from './calendar.mjs'
  └── import { formatFamilyUpdate } from './family-message.mjs'
```

`classpatch.mjs` has no other imports. It does not import Node built-ins; every date computation uses `Date.UTC` and integer arithmetic.

### Execution model

All three exported functions are synchronous and free of side effects. `buildCalendar` and `draftMessage` both call `analyze` internally, so validation is re-run on every call. This is intentional: it keeps each export independently safe and avoids shared mutable state.

---

## Components and Interfaces

### `analyze(demo) → Review`

**Purpose:** Validate the Demo, resolve the notice date to a weekday, and classify all schedule entries.

**Signature:**
```js
analyze(demo: Demo): Review
```

**Review shape:**
```js
{
  date:        string,            // ISO date, copied from notice.date
  day:         string,            // 'MO'|'TU'|'WE'|'TH'|'FR'|'SA'|'SU'
  cancelled:   Schedule_Entry[],  // Lesson_Entries that run on notice date
  unaffected:  Schedule_Entry[],  // Lesson_Entries that do not run on notice date
  open:        Schedule_Entry[],  // DropIn_Entries confirmed open on notice date
  makeup:      string             // copied from notice.makeup
}
```

**Validation sequence (all four checked before any field is computed):**

| Check | Condition | Error type |
|---|---|---|
| Scope | `notice.scope !== 'lessons'` | `Error` |
| Lesson status | `notice.lessons !== 'cancelled'` | `Error` |
| Date format | fails `/^\d{4}-\d{2}-\d{2}$/` or `Date.UTC` round-trip mismatch | `Error` |
| Timezone | `timeZone !== 'Asia/Seoul'` | `Error` |

Each error message names the offending field and value.

**Weekday resolution:**

```
utcMs    = Date.UTC(year, month-1, day)   // midnight UTC on notice date
kstMs    = utcMs + 9 * 3_600_000          // shift to UTC+09:00
dayIndex = new Date(kstMs).getUTCDay()    // 0=Sun … 6=Sat
day      = ['SU','MO','TU','WE','TH','FR','SA'][dayIndex]
```

This arithmetic produces a result independent of the host timezone.

**Entry classification:**

```
for each entry in demo.schedule:
  if entry.kind === 'lesson':
    inRange    = entry.startsOn <= notice.date && notice.date <= entry.endsOn
    dayMatches = entry.weekdays.includes(day)
    if inRange && dayMatches → cancelled
    else                     → unaffected
  if entry.kind === 'drop-in':
    inRange    = entry.startsOn <= notice.date && notice.date <= entry.endsOn
    dayMatches = entry.weekdays.includes(day)
    if inRange && dayMatches && notice.dropIn === 'open' → open
```

Date range comparison uses ISO string lexicographic order, which is correct for `YYYY-MM-DD` strings. Original entry objects are referenced directly — not cloned.

---

### `buildCalendar(demo, options) → string`

**Purpose:** Produce an iCalendar string, optionally marking affected lessons with EXDATE.

**Signature:**
```js
buildCalendar(demo: Demo, options?: { applyNotice?: boolean }): string
```

**Behaviour table:**

| `applyNotice` | `excluded` passed to `serializeCalendar` |
|---|---|
| `false` or omitted | `{}` (empty object) |
| `true` | `{ [entry.id]: [notice.date] }` for each Affected_Entry |

Both paths pass `sourceUrl: demo.sources.schedule`.

**Implementation sketch:**

```js
export function buildCalendar(demo, { applyNotice = false } = {}) {
  const excluded = {};
  if (applyNotice) {
    const review = analyze(demo);
    for (const entry of review.cancelled) {
      excluded[entry.id] = [demo.notice.date];
    }
  }
  return serializeCalendar(demo.schedule, {
    excluded,
    sourceUrl: demo.sources.schedule,
  });
}
```

The function does not construct any iCalendar text itself. All formatting is delegated.

**EXDATE timestamp derivation (concrete example):**

For the entry `youth-swim-mwf-1600` (start `16:00`) on `2026-12-25` (a Friday):

```
UTC ms of midnight UTC on 2026-12-25 = Date.UTC(2026, 11, 25) = 1766620800000
start offset from midnight KST       = 16 * 3600 * 1000 = 57600000
seoulOffset                           = 9 * 3600 * 1000  = 32400000
event UTC ms                          = 1766620800000 + 57600000 - 32400000
                                      = 1766645400000
ISO string                            = 2026-12-25T07:00:00.000Z
iCal format                           = 20261225T070000Z
```

This is the EXDATE value `serializeCalendar` will emit for that entry when `excluded` contains `{ 'youth-swim-mwf-1600': ['2026-12-25'] }`.

---

### `draftMessage(demo) → string`

**Purpose:** Produce a plain-text family update message.

**Signature:**
```js
draftMessage(demo: Demo): string
```

**Implementation:**

```js
export function draftMessage(demo) {
  const review = analyze(demo);
  return formatFamilyUpdate(demo, review);
}
```

The function does not construct any string content itself. It calls `analyze` to get the Review and passes both objects to `formatFamilyUpdate`, returning the result unmodified.

---

## Data Models

### Demo (input)

```js
{
  venue:    string,
  timeZone: 'Asia/Seoul',
  sources: {
    notice:    string,  // URL
    schedule:  string,  // URL
    catalogue: string,  // URL
  },
  notice: {
    date:    string,  // YYYY-MM-DD
    title:   string,
    lessons: 'cancelled',
    dropIn:  string,  // 'open' | other
    makeup:  string,  // 'unknown' | other
    scope:   'lessons',
  },
  schedule: Schedule_Entry[],
}
```

### Schedule_Entry

```js
{
  id:        string,
  title:     string,
  kind:      'lesson' | 'drop-in',
  weekdays:  ('MO'|'TU'|'WE'|'TH'|'FR'|'SA'|'SU')[],
  start:     string,  // HH:MM (24-hour)
  end:       string,  // HH:MM (24-hour)
  startsOn:  string,  // YYYY-MM-DD
  endsOn:    string,  // YYYY-MM-DD
}
```

### Review (output of `analyze`)

```js
{
  date:       string,            // === demo.notice.date
  day:        string,            // weekday code in KST
  cancelled:  Schedule_Entry[],
  unaffected: Schedule_Entry[],
  open:       Schedule_Entry[],
  makeup:     string,
}
```

### `excluded` map (internal to `buildCalendar`)

```js
{ [entryId: string]: string[] }  // e.g. { 'youth-swim-mwf-1600': ['2026-12-25'] }
```

---

## Correctness Properties

*A property is a characteristic or behavior that should hold true across all valid executions of a system — essentially, a formal statement about what the system should do. Properties serve as the bridge between human-readable specifications and machine-verifiable correctness guarantees.*

### Property 1: Invalid scope rejection

*For any* Demo whose `notice.scope` is not `'lessons'`, `analyze` SHALL throw an error.

**Validates: Requirements 1.1**

---

### Property 2: Invalid lesson status rejection

*For any* Demo whose `notice.lessons` is not `'cancelled'`, `analyze` SHALL throw an error.

**Validates: Requirements 1.2**

---

### Property 3: Invalid date rejection

*For any* Demo whose `notice.date` does not match `/^\d{4}-\d{2}-\d{2}$/` or represents an impossible calendar date (e.g. month 13, day 32, February 30), `analyze` SHALL throw an error.

**Validates: Requirements 1.3**

---

### Property 4: Invalid timezone rejection

*For any* Demo whose `timeZone` is not `'Asia/Seoul'`, `analyze` SHALL throw an error.

**Validates: Requirements 1.4**

---

### Property 5: Date identity

*For any* valid Demo, `analyze(demo).date` SHALL equal `demo.notice.date` exactly (same string, no transformation).

**Validates: Requirements 2.1**

---

### Property 6: Weekday resolution correctness

*For any* valid ISO date string, the weekday code returned in `Review.day` SHALL be the two-letter code corresponding to that date in UTC+09:00 (KST), regardless of the host system's local timezone.

**Validates: Requirements 2.2, 2.3, 9.1**

---

### Property 7: Lesson partition and kind filter

*For any* valid Demo, every `Schedule_Entry` with `kind === 'lesson'` SHALL appear in exactly one of `Review.cancelled` or `Review.unaffected` — in `Review.cancelled` if and only if `notice.date` falls within `[startsOn, endsOn]` (inclusive) and `Review.day` is in the entry's `weekdays` array; in `Review.unaffected` otherwise. No entry with `kind !== 'lesson'` SHALL appear in either array.

**Validates: Requirements 3.1, 3.2, 3.4**

---

### Property 8: Reference identity for classified entries

*For any* valid Demo, every object in `Review.cancelled`, `Review.unaffected`, and `Review.open` SHALL be the same object reference as the corresponding entry in `demo.schedule` (strict `===`), not a clone or copy.

**Validates: Requirements 3.3, 4.3**

---

### Property 9: Open drop-in biconditional

*For any* valid Demo, a `DropIn_Entry` SHALL appear in `Review.open` if and only if: `Review.day` is in the entry's `weekdays` array, `notice.date` falls within `[startsOn, endsOn]` (inclusive), and `notice.dropIn === 'open'`. When `notice.dropIn` is not `'open'`, `Review.open` SHALL contain no entries.

**Validates: Requirements 4.1, 4.2**

---

### Property 10: Makeup pass-through

*For any* valid Demo with any `notice.makeup` value, `Review.makeup` SHALL equal `notice.makeup` exactly, without transformation.

**Validates: Requirements 5.1, 5.2**

---

### Property 11: Baseline calendar completeness

*For any* valid Demo, `buildCalendar(demo)` and `buildCalendar(demo, { applyNotice: false })` SHALL return a string that contains the UID of every entry in `demo.schedule` and contains no `EXDATE` line anywhere in the output.

**Validates: Requirements 6.1, 6.4**

---

### Property 12: Source URL in calendar DESCRIPTION

*For any* valid Demo, every `buildCalendar` call (with or without `applyNotice`) SHALL produce output whose per-event `DESCRIPTION` lines contain `demo.sources.schedule`.

**Validates: Requirements 6.2, 7.4**

---

### Property 13: Apply-notice EXDATE correctness

*For any* valid Demo with one or more Affected_Entries, `buildCalendar(demo, { applyNotice: true })` SHALL produce a string that contains an `EXDATE` line for each Affected_Entry (with the correct UTC timestamp derived from the entry's start time and `notice.date`) and contains no `EXDATE` line for any Unaffected_Entry or DropIn_Entry.

**Validates: Requirements 7.1, 7.2, 7.3**

---

### Property 14: Message delegation round-trip

*For any* valid Demo, `draftMessage(demo)` SHALL return a string equal to `formatFamilyUpdate(demo, analyze(demo))`.

**Validates: Requirements 8.1, 8.2, 8.3, 9.4**

---

### Property 15: Message content requirements

*For any* valid Demo, the string returned by `draftMessage(demo)` SHALL contain `demo.venue` and `demo.sources.notice` as substrings.

**Validates: Requirements 8.4, 8.5**

---

## Error Handling

All error paths are synchronous throws from `analyze`. Callers (`buildCalendar`, `draftMessage`) propagate them without catching.

| Condition | Message pattern |
|---|---|
| `notice.scope !== 'lessons'` | `Unsupported scope: "<value>". Only 'lessons' is supported.` |
| `notice.lessons !== 'cancelled'` | `Unrecognized lesson status: "<value>". Expected 'cancelled'.` |
| Date format fails regex | `Invalid date format: "<value>". Expected YYYY-MM-DD.` |
| Date fails round-trip | `Invalid calendar date: "<value>".` |
| `timeZone !== 'Asia/Seoul'` | `Unsupported timezone: "<value>". Only 'Asia/Seoul' is supported.` |

Downstream helper errors (from `serializeCalendar` or `formatFamilyUpdate`) are not caught; they propagate to the caller as-is.

---

## Testing Strategy

### Framework

Tests live in `classpatch.test.mjs` and use the `node:test` built-in runner together with `node:assert/strict`. No external test framework or property-based library is introduced. Property-like behaviour is achieved by running each test body in a loop over a generated set of inputs (minimum 100 samples per property), which satisfies the universal-quantification intent without a third-party dependency.

A lightweight inline generator utility produces random values:

```js
// Random integer in [min, max)
function randInt(min, max) { return Math.floor(Math.random() * (max - min)) + min; }

// Random element from array
function pick(arr) { return arr[randInt(0, arr.length)]; }
```

### Unit tests (concrete examples)

- Validate each of the four error conditions with a single known-bad input.
- Verify `2026-12-25` resolves to `'FR'` in KST (and would be `'TH'` in UTC−09:00 as a cross-check).
- Verify the demo fixture produces the expected Review: `cancelled = ['youth-swim-mwf-1600']`, `unaffected = ['youth-swim-tt-1600']`, `open = ['drop-in-holiday-am']`, `makeup = 'unknown'`.
- Verify `buildCalendar(demo, { applyNotice: true })` contains exactly `EXDATE:20261225T070000Z` for `youth-swim-mwf-1600`.
- Verify `buildCalendar(demo, { applyNotice: false })` contains no `EXDATE`.

### Property tests (run 100+ iterations each)

Each property test corresponds to a numbered Correctness Property above. The tag comment format is:

```
// Feature: notice-to-calendar, Property N: <property text>
```

**P1 — Invalid scope rejection:**
Generate 100 random non-`'lessons'` strings; assert each throws.

**P2 — Invalid lesson status rejection:**
Generate 100 random non-`'cancelled'` strings; assert each throws.

**P3 — Invalid date rejection:**
Generate 100 strings: mix of wrong-format strings and impossible calendar dates (month 0, day 0, February 30, etc.); assert each throws.

**P4 — Invalid timezone rejection:**
Generate 100 random non-`'Asia/Seoul'` strings; assert each throws.

**P5 — Date identity:**
Generate 100 valid `YYYY-MM-DD` strings; assert `Review.date === input`.

**P6 — Weekday resolution correctness:**
For each of the 7 weekday codes, generate 15 dates known to fall on that weekday in KST (using `Date.UTC` offset arithmetic); assert `Review.day === expected`.

**P7 — Lesson partition and kind filter:**
Generate 100 Demos with random lesson and drop-in entries and random notice dates; assert that every lesson entry appears in exactly one of `cancelled`/`unaffected` and no drop-in entry appears in either.

**P8 — Reference identity:**
For 100 random Demos, assert `review.cancelled.every(e => demo.schedule.includes(e))` and likewise for `unaffected` and `open`.

**P9 — Open drop-in biconditional:**
Generate 100 Demos with varied `dropIn` values and drop-in entries; assert the biconditional for each entry.

**P10 — Makeup pass-through:**
Generate 100 random makeup strings; assert `Review.makeup === input`.

**P11 — Baseline calendar completeness:**
Generate 100 Demos with random schedules; call `buildCalendar(demo, { applyNotice: false })`; assert no `EXDATE`, all UIDs present.

**P12 — Source URL in DESCRIPTION:**
Generate 100 Demos with random schedule source URLs; assert each per-event DESCRIPTION contains the URL.

**P13 — Apply-notice EXDATE correctness:**
Generate 100 Demos where at least one lesson entry is affected; call `buildCalendar(demo, { applyNotice: true })`; assert EXDATE appears for each affected entry with the correct UTC timestamp, and no EXDATE for unaffected entries.

**P14 — Message delegation round-trip:**
Generate 100 valid Demos; assert `draftMessage(demo) === formatFamilyUpdate(demo, analyze(demo))`.

**P15 — Message content requirements:**
Generate 100 valid Demos with distinct venue names and notice URLs; assert both substrings appear in `draftMessage(demo)`.
