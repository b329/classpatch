import { demo } from './demo.mjs';
import { analyze, buildCalendar, draftMessage } from './classpatch.mjs';

const week = [
  ['MO', 'Monday'],
  ['TU', 'Tuesday'],
  ['WE', 'Wednesday'],
  ['TH', 'Thursday'],
  ['FR', 'Friday'],
  ['SA', 'Saturday'],
  ['SU', 'Sunday'],
];

const statusLabels = {
  cancelled: 'Cancelled',
  unaffected: 'Unaffected',
  open: 'Open',
};

const byId = (id) => document.getElementById(id);
const noticeButton = byId('review-notice');
const approveButton = byId('approve-change');
const copyButton = byId('copy-update');
const calendarButton = byId('download-calendar');
const messageField = byId('family-message');
const feedback = byId('feedback');

let review;
let approved = false;

function displayDate(value, options) {
  const date = new Date(`${value}T00:00:00Z`);
  return new Intl.DateTimeFormat('en-US', { ...options, timeZone: 'UTC' }).format(date);
}

function showSource(id, source) {
  const link = byId(id);
  link.href = source;
  link.hidden = false;
}

function makeWeekdays(entry, status, noticeDay) {
  const days = document.createElement('div');
  const scheduledDays = week.filter(([code]) => entry.weekdays.includes(code));
  days.className = 'weekdays';
  days.setAttribute('role', 'img');
  days.setAttribute('aria-label', `Scheduled ${scheduledDays.map(([, name]) => name).join(', ')}`);

  for (const [code, label] of week) {
    const day = document.createElement('span');
    day.className = 'day';
    day.textContent = label[0];
    day.title = label;
    day.setAttribute('aria-hidden', 'true');

    if (entry.weekdays.includes(code)) day.classList.add('day-scheduled');
    if (code === noticeDay) {
      day.classList.add('day-notice');
      if (status === 'cancelled') day.classList.add('day-cancelled');
    }

    days.append(day);
  }

  return days;
}

function renderSchedule(result) {
  const statuses = new Map();
  if (result) {
    for (const status of Object.keys(statusLabels)) {
      for (const entry of result[status]) statuses.set(entry.id, status);
    }
  }

  const rows = demo.schedule.map((entry) => {
    const status = statuses.get(entry.id);
    const row = document.createElement('div');
    row.className = 'schedule-row';

    const summary = document.createElement('div');
    const name = document.createElement('p');
    name.className = 'schedule-name';
    name.textContent = entry.title;
    const time = document.createElement('p');
    time.className = 'schedule-time';
    time.textContent = `${entry.start}–${entry.end}`;
    summary.append(name, time);

    const detail = document.createElement('div');
    detail.className = 'schedule-after';
    detail.append(makeWeekdays(entry, status, result?.day));

    if (status) {
      const badge = document.createElement('span');
      badge.className = `status status-${status}`;
      badge.textContent = statusLabels[status];
      row.dataset.ui = status === 'cancelled' ? 'affected' : status;
      detail.append(badge);
    }

    row.append(summary, detail);
    return row;
  });

  byId('schedule-list').replaceChildren(...rows);
}

noticeButton.addEventListener('click', () => {
  if (!review) {
    review = analyze(demo);
    const dateLabel = displayDate(review.date, { dateStyle: 'full' });
    byId('schedule-subtitle').textContent = `Reviewing ${dateLabel}.`;
    byId('review-outcome').textContent = review.cancelled.length
      ? 'The cancellation applies only to the affected lesson on this date.'
      : 'No lesson in this timetable is affected on this date.';
    byId('review-makeup').textContent = review.makeup === 'unknown'
      ? 'The notice does not confirm a makeup session.'
      : '';
    renderSchedule(review);
    messageField.value = draftMessage(demo);
    byId('family-instruction').textContent = 'Check the draft against the source records, then approve.';
    byId('review-summary').hidden = false;
    byId('message-preview').hidden = false;
    byId('approval-actions').hidden = review.cancelled.length === 0;
    noticeButton.firstChild.nodeValue = 'View preview ';
  }

  byId('schedule-title').focus();
});

approveButton.addEventListener('click', () => {
  if (!review?.cancelled.length || approved) return;

  approved = true;
  byId('family-instruction').textContent = 'The family message and revised timetable are ready.';
  byId('message-label').textContent = 'Approved message';
  byId('approval-actions').hidden = true;
  byId('approval-badge').hidden = false;
  byId('export-actions').hidden = false;
  feedback.textContent = 'Change approved.';
  copyButton.focus();
});

copyButton.addEventListener('click', async () => {
  if (!approved) return;

  try {
    await navigator.clipboard.writeText(messageField.value);
    feedback.textContent = 'Family update copied.';
  } catch {
    messageField.focus();
    messageField.select();
    feedback.textContent = 'Message selected. Use your device’s Copy command.';
  }
});

calendarButton.addEventListener('click', () => {
  if (!approved) return;

  const calendar = buildCalendar(demo, { applyNotice: true });
  const url = URL.createObjectURL(new Blob([calendar], { type: 'text/calendar;charset=utf-8' }));
  const link = document.createElement('a');
  link.href = url;
  link.download = `classpatch-${review.date}.ics`;
  document.body.append(link);
  link.click();
  link.remove();
  window.setTimeout(() => URL.revokeObjectURL(url), 15_000);
  feedback.textContent = 'Calendar download started.';
});

byId('notice-date').dateTime = demo.notice.date;
byId('notice-date').hidden = false;
byId('notice-month').textContent = displayDate(demo.notice.date, { month: 'short' });
byId('notice-day').textContent = displayDate(demo.notice.date, { day: 'numeric' });
byId('notice-weekday').textContent = displayDate(demo.notice.date, { weekday: 'long' });
byId('notice-venue').textContent = demo.venue;
byId('notice-title').textContent = demo.notice.title;
byId('schedule-zone').textContent = demo.timeZone;
showSource('notice-source', demo.sources.notice);
showSource('source-notice', demo.sources.notice);
showSource('source-schedule', demo.sources.schedule);
showSource('source-catalogue', demo.sources.catalogue);
renderSchedule();
noticeButton.disabled = false;
