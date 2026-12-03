function noticeDate(isoDate) {
  return new Intl.DateTimeFormat('en-US', { dateStyle: 'full', timeZone: 'UTC' })
    .format(new Date(`${isoDate}T00:00:00Z`));
}

function sessionLabel({ title, start, end }) {
  return `${title} (${start}–${end})`;
}

export function formatFamilyUpdate({ venue, sources }, review) {
  const lines = [`Schedule update for ${noticeDate(review.date)} at ${venue}`];

  if (review.cancelled.length > 0) {
    lines.push(`Cancelled lessons: ${review.cancelled.map(sessionLabel).join('; ')}.`);
    if (review.makeup === 'unknown') lines.push('The notice has no confirmed makeup date.');
  } else {
    lines.push('The notice identifies no cancellations in the reviewed lesson schedule.');
  }

  if (review.open.length > 0) {
    lines.push(`Open as listed: ${review.open.map(sessionLabel).join('; ')}.`);
  }

  lines.push(`Operating notice: ${sources.notice}`);
  return lines.join('\n\n');
}
