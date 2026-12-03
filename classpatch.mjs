// classpatch.mjs
import { serializeCalendar } from './calendar.mjs';
import { formatFamilyUpdate } from './family-message.mjs';

const ISO_DATE = /^(\d{4})-(\d{2})-(\d{2})$/;
const WEEKDAY_CODES = ['SU', 'MO', 'TU', 'WE', 'TH', 'FR', 'SA'];

function resolveWeekday(dateStr) {
  const m = ISO_DATE.exec(dateStr);
  if (!m) throw new Error(`Invalid notice date: "${dateStr}"`);
  const y = Number(m[1]), mo = Number(m[2]), d = Number(m[3]);
  if (mo < 1 || mo > 12 || d < 1 || d > 31) throw new Error(`Invalid notice date: "${dateStr}"`);
  // Validate by round-tripping through UTC, then shift to UTC+09:00 before reading weekday.
  const utcMs = Date.UTC(y, mo - 1, d);
  const seoul = new Date(utcMs + 9 * 3600 * 1000);
  if (seoul.getUTCFullYear() !== y || seoul.getUTCMonth() !== mo - 1 || seoul.getUTCDate() !== d) {
    throw new Error(`Invalid notice date: "${dateStr}"`);
  }
  return WEEKDAY_CODES[seoul.getUTCDay()];
}

function dateInRange(dateStr, startsOn, endsOn) {
  return dateStr >= startsOn && dateStr <= endsOn;
}

export function analyze(demo) {
  const { notice, timeZone, schedule } = demo;

  if (timeZone !== 'Asia/Seoul') throw new Error(`Unsupported timezone: "${timeZone}"`);
  if (notice.scope !== 'lessons') throw new Error(`Unsupported notice scope: "${notice.scope}"`);
  if (notice.lessons !== 'cancelled') throw new Error(`Unrecognized lesson status: "${notice.lessons}"`);

  const day = resolveWeekday(notice.date);

  const cancelled = [];
  const unaffected = [];
  const open = [];

  for (const entry of schedule) {
    if (entry.kind === 'lesson') {
      if (
        entry.weekdays.includes(day) &&
        dateInRange(notice.date, entry.startsOn, entry.endsOn)
      ) {
        cancelled.push(entry);
      } else {
        unaffected.push(entry);
      }
    } else if (entry.kind === 'drop-in') {
      if (
        notice.dropIn === 'open' &&
        entry.weekdays.includes(day) &&
        dateInRange(notice.date, entry.startsOn, entry.endsOn)
      ) {
        open.push(entry);
      }
    }
  }

  return {
    date: notice.date,
    day,
    cancelled,
    unaffected,
    open,
    makeup: notice.makeup,
  };
}

export function buildCalendar(demo, options = {}) {
  const { applyNotice = false } = options;
  if (!applyNotice) {
    return serializeCalendar(demo.schedule, { sourceUrl: demo.sources.schedule });
  }
  const review = analyze(demo);
  const excluded = {};
  for (const entry of review.cancelled) {
    excluded[entry.id] = [demo.notice.date];
  }
  return serializeCalendar(demo.schedule, { excluded, sourceUrl: demo.sources.schedule });
}

export function draftMessage(demo) {
  const review = analyze(demo);
  return formatFamilyUpdate(demo, review);
}
