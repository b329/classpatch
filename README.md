# ClassPatch

ClassPatch turns a public closure notice into a reviewable calendar change. It matches a dated notice against the weekday and activity type of each scheduled session, shows what changed and what stayed open, and lets a staff member copy a message for families or export a revised calendar.

## Run locally

With Python 3 installed, run `python3 -m http.server 8765` from the repository root and open `http://localhost:8765`. The static app needs no service account, API key, or package installation. Run the unit tests with `node --test classpatch.test.mjs`.

## Try the sample

1. Open the included Christmas Day notice and select **Preview change** to review Friday, December 25.
2. Verify that the Friday children's lesson is affected and the Tuesday and Thursday class remains on its normal schedule. Drop-in swimming is open and the source gives no makeup date.
3. Review the draft and approve the change. Copy the family note or export the revised `.ics`. The export preserves recurring lessons and excludes the single affected occurrence with an `EXDATE`.
4. To inspect the calendar in an external app, import the `.ics` into a separate calendar. ClassPatch does not connect to calendar accounts or update previously imported calendars.

## Data scope

This independent demonstration uses a normalized factual excerpt of a [public operating notice](https://www.ksponco.or.kr/board.es?act=view&bid=0001&list_no=85955&mid=a50301000000&nPage=1) and selected entries from the [published timetable](https://www.ksponco.or.kr/sports/courses/158?mid=a50101000000). The [public-data catalogue](https://www.data.go.kr/data/15147992/fileData.do) identifies the swimming program and links to the timetable. The sample is a December 2026 snapshot for two class schedules and the morning drop-in interval on December 25. It has no roster or booking data. The UI reviews these inputs as data and does not retrieve or parse arbitrary notices.

## How Kiro was used

Kiro CLI generated the [requirements, design, and implementation tasks](.kiro/specs/notice-to-calendar) from the project's sample data and interface contract. We used those requirements in a second Kiro CLI run to generate the notice matcher, calendar approval logic, and unit tests. Review in Codex corrected the test fixture import and made the calendar assertion check the exact UTC timestamp. Codex also built the browser UI, data fixture, and formatting helpers. The project implements a planning idea developed during the submission period in a new codebase.

The Node test suite covers 20 cases, including the one calendar exception and the unaffected timetable. The browser flow was checked at desktop and mobile viewport widths through preview, approval, clipboard copy, and calendar download.

The application code is under the [MIT License](LICENSE). Source notices, linked sites, and third-party marks retain their respective rights.
