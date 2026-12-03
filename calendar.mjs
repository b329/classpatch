const weekdays = ['SU', 'MO', 'TU', 'WE', 'TH', 'FR', 'SA'];
const dayMilliseconds = 86_400_000;
const seoulOffset = 9 * 60 * 60 * 1000;
const encoder = new TextEncoder();

function dateStart(date) {
  if (typeof date !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(date)) {
    throw new TypeError('Expected an ISO calendar date.');
  }
  const timestamp = Date.parse(`${date}T00:00:00Z`);
  if (!Number.isFinite(timestamp) || new Date(timestamp).toISOString().slice(0, 10) !== date) {
    throw new RangeError(`Invalid date: ${date}`);
  }
  return timestamp;
}

function timeMilliseconds(time) {
  if (typeof time !== 'string' || !/^([01]\d|2[0-3]):[0-5]\d$/.test(time)) {
    throw new TypeError('Expected a 24-hour time in HH:MM form.');
  }
  const [hours, minutes] = time.split(':').map(Number);
  return (hours * 60 + minutes) * 60_000;
}

function icalTimestamp(value) {
  return new Date(value).toISOString().replace(/[-:]|\.\d{3}/g, '');
}

function icalText(value) {
  return value.replace(/\\/g, '\\\\').replace(/\r\n?|\n/g, '\\n').replace(/[,;]/g, '\\$&');
}

function fold(line) {
  const parts = [''];
  let bytes = 0;
  for (const character of line) {
    const size = encoder.encode(character).length;
    if (bytes + size > 75) {
      parts.push(' ');
      bytes = 1;
    }
    parts[parts.length - 1] += character;
    bytes += size;
  }
  return parts.join('\r\n');
}

function eventLines(entry, approvedDates, sourceUrl, stamp) {
  const start = timeMilliseconds(entry.start);
  const end = timeMilliseconds(entry.end);
  const firstDate = dateStart(entry.startsOn);
  const lastDate = dateStart(entry.endsOn);
  if (end <= start || firstDate > lastDate || !entry.weekdays.length || entry.weekdays.some((day) => !weekdays.includes(day))) {
    throw new RangeError(`Invalid schedule for ${entry.id}.`);
  }

  const occursOn = (date) => entry.weekdays.includes(weekdays[new Date(date).getUTCDay()]);
  let firstOccurrence = firstDate;
  while (firstOccurrence <= lastDate && !occursOn(firstOccurrence)) firstOccurrence += dayMilliseconds;
  if (firstOccurrence > lastDate) return [];

  const startAt = (date) => icalTimestamp(date + start - seoulOffset);
  const lines = [
    'BEGIN:VEVENT',
    `UID:${icalText(entry.id)}@classpatch`,
    `DTSTAMP:${stamp}`,
    `DTSTART:${startAt(firstOccurrence)}`,
    `DTEND:${icalTimestamp(firstOccurrence + end - seoulOffset)}`,
    `SUMMARY:${icalText(entry.title)}`,
  ];

  if (firstDate !== lastDate) {
    const until = icalTimestamp(lastDate + dayMilliseconds - seoulOffset - 1000);
    const dayShift = Math.floor((start - seoulOffset) / dayMilliseconds);
    const utcDays = entry.weekdays.map((day) => weekdays[(weekdays.indexOf(day) + dayShift + 7) % 7]);
    lines.push(`RRULE:FREQ=WEEKLY;BYDAY=${utcDays.join(',')};UNTIL=${until}`);
  }

  const excluded = [...new Set(approvedDates)]
    .map(dateStart)
    .filter((date) => date >= firstOccurrence && date <= lastDate && occursOn(date))
    .sort((a, b) => a - b)
    .map(startAt);
  if (excluded.length) lines.push(`EXDATE:${excluded.join(',')}`);
  if (sourceUrl) lines.push(`DESCRIPTION:${icalText(`Timetable source: ${sourceUrl}`)}`);
  return [...lines, 'END:VEVENT'];
}

// The public sample uses modern Asia/Seoul (UTC+09:00) throughout.
export function serializeCalendar(schedule, { excluded = {}, sourceUrl, now = new Date() } = {}) {
  const stamp = icalTimestamp(now);
  const lines = [
    'BEGIN:VCALENDAR',
    'VERSION:2.0',
    'PRODID:-//ClassPatch//Notice Review//EN',
    'CALSCALE:GREGORIAN',
    ...schedule.flatMap((entry) => eventLines(entry, Object.hasOwn(excluded, entry.id) ? excluded[entry.id] : [], sourceUrl, stamp)),
    'END:VCALENDAR',
  ];
  return `${lines.map(fold).join('\r\n')}\r\n`;
}
