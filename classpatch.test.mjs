// classpatch.test.mjs
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { analyze, buildCalendar, draftMessage } from './classpatch.mjs';
import { demo } from './demo.mjs';

function cloneNotice(overrides) {
  return { ...demo, notice: { ...demo.notice, ...overrides } };
}

test('notice date 2026-12-25 resolves to FR', () => {
  const r = analyze(demo);
  assert.equal(r.date, '2026-12-25');
  assert.equal(r.day, 'FR');
});

test('MWF lesson is in cancelled on a Friday', () => {
  const r = analyze(demo);
  assert.deepEqual(r.cancelled.map((entry) => entry.id), ['youth-swim-mwf-1600']);
});

test('Tue/Thu lesson is in unaffected on a Friday', () => {
  const r = analyze(demo);
  assert.deepEqual(r.unaffected.map((entry) => entry.id), ['youth-swim-tt-1600']);
});

test('cancelled and unaffected hold original entry references', () => {
  const r = analyze(demo);
  const mwf = demo.schedule.find(e => e.id === 'youth-swim-mwf-1600');
  const tt  = demo.schedule.find(e => e.id === 'youth-swim-tt-1600');
  assert.equal(r.cancelled.find(e => e.id === mwf.id), mwf);
  assert.equal(r.unaffected.find(e => e.id === tt.id), tt);
});

test('no drop-in entry appears in cancelled or unaffected', () => {
  const r = analyze(demo);
  assert.ok(r.cancelled.every(e => e.kind !== 'drop-in'));
  assert.ok(r.unaffected.every(e => e.kind !== 'drop-in'));
});

test('drop-in session appears in open when dropIn is open', () => {
  const r = analyze(demo);
  assert.deepEqual(r.open.map((entry) => entry.id), ['drop-in-holiday-am']);
});

test('drop-in session is the original reference', () => {
  const r = analyze(demo);
  const original = demo.schedule.find(e => e.id === 'drop-in-holiday-am');
  assert.equal(r.open.find(e => e.id === original.id), original);
});

test('no drop-in in open when dropIn is not open', () => {
  const d = cloneNotice({ dropIn: 'closed' });
  const r = analyze(d);
  assert.equal(r.open.length, 0);
});

test('baseline calendar contains no EXDATE line', () => {
  assert.doesNotMatch(buildCalendar(demo), /^EXDATE/m);
  assert.doesNotMatch(buildCalendar(demo, { applyNotice: false }), /^EXDATE/m);
});

test('baseline calendar is a non-empty string', () => {
  const ical = buildCalendar(demo, { applyNotice: false });
  assert.ok(typeof ical === 'string' && ical.length > 0);
});

test('notice-applied calendar has exactly one EXDATE for 20261225T070000Z', () => {
  const ical = buildCalendar(demo, { applyNotice: true });
  const exceptions = ical.split('\r\n').filter((line) => line.startsWith('EXDATE'));
  assert.deepEqual(exceptions, ['EXDATE:20261225T070000Z']);
});

test('Tue/Thu entry has no EXDATE in notice-applied calendar', () => {
  const ical = buildCalendar(demo, { applyNotice: true });
  // Split on VEVENT blocks and find the one for youth-swim-tt-1600
  const blocks = ical.split('BEGIN:VEVENT').slice(1);
  const ttBlock = blocks.find(b => b.includes('youth-swim-tt-1600'));
  assert.ok(ttBlock, 'Tue/Thu VEVENT block must exist');
  assert.ok(!ttBlock.includes('EXDATE'), 'Tue/Thu block must have no EXDATE');
});

test('throws on invalid date', () => {
  for (const date of ['2026-13-01', '25-12-2026', '2026-02-30']) {
    assert.throws(() => analyze(cloneNotice({ date })), /invalid notice date/i);
  }
});

test('throws on non-lessons scope', () => {
  const d = cloneNotice({ scope: 'facility' });
  assert.throws(() => analyze(d), /unsupported notice scope/i);
});

test('throws on unrecognized lesson status', () => {
  const d = cloneNotice({ lessons: 'suspended' });
  assert.throws(() => analyze(d), /unrecognized lesson status/i);
});

test('throws on unsupported timezone', () => {
  const d = { ...demo, timeZone: 'America/New_York' };
  assert.throws(() => analyze(d), /unsupported timezone/i);
});

test('makeup value is passed through unchanged', () => {
  const r = analyze(demo);
  assert.equal(r.makeup, demo.notice.makeup);
});

test('draftMessage returns a non-empty string', () => {
  const msg = draftMessage(demo);
  assert.ok(typeof msg === 'string' && msg.length > 0);
});

test('draftMessage includes venue name', () => {
  const msg = draftMessage(demo);
  assert.ok(msg.includes(demo.venue), `message should contain venue "${demo.venue}"`);
});

test('draftMessage includes notice source URL', () => {
  const msg = draftMessage(demo);
  assert.ok(msg.includes(demo.sources.notice), 'message should contain the notice source URL');
});
