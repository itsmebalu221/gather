const escape = (s: string) =>
  s
    .replaceAll('\\', '\\\\')
    .replaceAll('\n', '\\n')
    .replaceAll(',', '\\,')
    .replaceAll(';', '\\;')
    .replaceAll('\r', '');
const stamp = (value: string) =>
  new Date(value)
    .toISOString()
    .replace(/[-:]/g, '')
    .replace(/\.\d{3}/, '');
// RFC 5545 limits content lines to 75 UTF-8 octets, including continuation spaces.
function foldLine(line: string) {
  let result = '',
    part = '',
    bytes = 0;
  for (const character of line) {
    const length = new TextEncoder().encode(character).length;
    if (bytes + length > 75) {
      result += part + '\r\n';
      part = ' ';
      bytes = 1;
    }
    part += character;
    bytes += length;
  }
  return result + part;
}
export function calendarText(
  event: {
    id: string;
    title: string;
    slug: string;
    startAt: string;
    endAt: string;
    venue?: { name: string; city: string } | null;
  },
  origin: string,
) {
  return [
    'BEGIN:VCALENDAR',
    'VERSION:2.0',
    'PRODID:-//Gather//Experiences//EN',
    'CALSCALE:GREGORIAN',
    'BEGIN:VEVENT',
    `UID:${escape(event.id)}@gather`,
    `DTSTAMP:${stamp(new Date().toISOString())}`,
    `DTSTART:${stamp(event.startAt)}`,
    `DTEND:${stamp(event.endAt)}`,
    `SUMMARY:${escape(event.title)}`,
    `LOCATION:${escape([event.venue?.name, event.venue?.city].filter(Boolean).join(', '))}`,
    `URL:${origin}/events/${event.slug}`,
    'END:VEVENT',
    'END:VCALENDAR',
    '',
  ]
    .map(foldLine)
    .join('\r\n');
}
export function downloadCalendar(event: Parameters<typeof calendarText>[0]) {
  const url = URL.createObjectURL(
    new Blob([calendarText(event, window.location.origin)], {
      type: 'text/calendar;charset=utf-8',
    }),
  );
  const a = document.createElement('a');
  a.href = url;
  a.download = `${event.slug}.ics`;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
