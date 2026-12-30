export function zonedInput(iso: string, zone: string) {
  const parts = new Intl.DateTimeFormat('en-CA', {
    timeZone: zone,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    hourCycle: 'h23',
  }).formatToParts(new Date(iso));
  const p = Object.fromEntries(parts.map((x) => [x.type, x.value]));
  return `${p.year}-${p.month}-${p.day}T${p.hour}:${p.minute}`;
}
export function toUtc(input: string, zone: string) {
  const wall = Date.parse(`${input}:00Z`);
  let guess = wall;
  for (let i = 0; i < 3; i++) {
    const rendered = zonedInput(new Date(guess).toISOString(), zone);
    const offset = Date.parse(`${rendered}:00Z`) - wall;
    guess -= offset;
  }
  const result = new Date(guess).toISOString();
  if (zonedInput(result, zone) !== input)
    throw new Error('This time does not exist in the chosen timezone. Choose another time.');
  return result;
}
