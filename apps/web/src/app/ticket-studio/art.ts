import { drawStory } from '@/components/consumer/story';
import { drawingTools, sans } from '@/components/consumer/pass-art';
import { drawPass } from '@/components/consumer/pass-designs';
export const events = [
  {
    id: 'indie',
    name: 'Indie on the Rooftop',
    day: '20',
    weekday: 'Sun',
    time: '7:30 PM',
    place: 'Skyline Terrace',
    city: 'Hyderabad',
    type: 'Rooftop pass',
    genre: 'Live music',
    code: 'HYD',
  },
  {
    id: 'clay',
    name: 'Clay & Chai',
    day: '21',
    weekday: 'Mon',
    time: '10:30 AM',
    place: 'Earthroom Studio',
    city: 'Bengaluru',
    type: 'Studio seat',
    genre: 'Pottery workshop',
    code: 'BLR',
  },
  {
    id: 'comedy',
    name: 'The Bandra Laugh Club',
    day: '15',
    weekday: 'Tue',
    time: '8:00 PM',
    place: 'The Side Room',
    city: 'Mumbai',
    type: 'Club seat',
    genre: 'Stand-up comedy',
    code: 'BOM',
  },
];

export const categories = [
  { ...events[0], genre: 'Arts & Culture' },
  { ...events[1], genre: 'Workshops' },
  {
    id: 'photo',
    name: 'Product Photos at Home',
    day: '22',
    weekday: 'Tue',
    time: '6:30 PM',
    place: 'Live online workshop',
    city: 'Online',
    type: 'Live webinar',
    genre: 'Webinars',
    code: 'WEB',
  },
  {
    id: 'courtyard',
    name: 'A Little More Human',
    day: '23',
    weekday: 'Wed',
    time: '10:00 AM',
    place: 'The Courtyard',
    city: 'Bengaluru',
    type: 'Community pass',
    genre: 'Networking',
    code: 'BLR',
  },
  {
    id: 'sketch',
    name: 'Sketching Charminar',
    day: '19',
    weekday: 'Sat',
    time: '7:30 AM',
    place: 'Charminar North Arch',
    city: 'Hyderabad',
    type: 'Sketch walk RSVP',
    genre: 'Community',
    code: 'HYD',
  },
  {
    id: 'design',
    name: 'The Design Assembly',
    day: '19',
    weekday: 'Sat',
    time: '10:00 AM',
    place: 'Bangalore International Centre',
    city: 'Bengaluru',
    type: 'General admission',
    genre: 'Conferences',
    code: 'BLR',
  },
];
export const designs = [
  {
    id: 'headliner',
    title: 'Headliner',
    tag: 'Cinematic',
    description: 'Full-bleed photography, a gold title and a concert wristband edge.',
    color: '#ffcb56',
    ink: '#210f22',
  },
  {
    id: 'keepsake',
    title: 'Keepsake',
    tag: 'Vintage',
    description: 'A numbered paper stub with scalloped edges and an ink stamp.',
    color: '#ad3521',
    ink: '#fff1d1',
  },
  {
    id: 'afterglow',
    title: 'Afterglow',
    tag: 'Festival',
    description: 'A punchy festival poster with a circular stage and electric colour.',
    color: '#ff718a',
    ink: '#231441',
  },
  {
    id: 'backstage',
    title: 'Backstage',
    tag: 'Holographic',
    description: 'A metallic crew badge with a lanyard slot and a moving foil finish.',
    color: '#b4ebfb',
    ink: '#13141f',
  },
  {
    id: 'scrapbook',
    title: 'Scrapbook',
    tag: 'Instant photo',
    description: 'A taped instant print with hand-drawn stars and a souvenir sticker.',
    color: '#4336ab',
    ink: '#f4edff',
  },
  {
    id: 'daylight',
    title: 'Daylight',
    tag: 'Minimal',
    description: 'A bright wallet pass with large type, a clear date and quick entry.',
    color: '#bd163b',
    ink: '#fff',
  },
] as const;
export type View = 'ticket' | 'share' | 'entry';
type EventData = (typeof events)[number];
// A fixed, non-admission QR encoding only GATHER-DEMO-NOT-A-TICKET.
const demoCode =
  '1111111001011110101111111100000101011001100100000110111010001001101010111011011101000011110101011101101110101001001010101110110000010001101000010000011111111010101010101111111000000000101111110000000010101010000110100000100100011000100011011010110000110011100001110011001011110110000000100011111011110100111010111001100100000011011010011110101110001110110011110110111010101000111100101101110100010000101100101101001011111101000000000100100101000111111111111001100100101010001100000100011000010001101010111010100010001111111101011101001011101110101010101110101111101001100000110000010001011101011011111111111011110010000100101';
export function paint(
  canvas: HTMLCanvasElement,
  photo: HTMLImageElement,
  e: EventData,
  index: number,
  view: View,
) {
  const c = canvas.getContext('2d')!;
  const W = 360,
    H = 450;

  const date = e.weekday + ', ' + e.day + ' Dec 2026';
  const white = '#fff',
    black = '#16141d';
  const { color, ink } = designs[index];
  c.setTransform(canvas.width / W, 0, 0, canvas.height / H, 0, 0);
  c.clearRect(0, 0, W, H);

  const { rect, line, txt, label, logo } = drawingTools(c, photo);
  function qr(x: number, y: number, side: number) {
    rect(x, y, side, side, white, 6);
    const u = side / 33;
    for (let n = 0; n < 625; n++)
      if (demoCode[n] === '1')
        rect(
          x + (4 + (n % 25)) * u,
          y + (4 + Math.floor(n / 25)) * u,
          u + 0.04,
          u + 0.04,
          '#14131a',
        );
  }
  function entry() {
    const fg = index === 1 || index === 4 || index === 5 ? color : ink;
    rect(0, 0, W, H, '#fff', 20);
    rect(0, 0, W, 88, fg);
    logo(20, 31, white);
    label('Sample pass', 339, 31, white, 'right');
    txt(e.name, 20, 67, 24, white, 800, 'left', 320, sans, -0.8);
    label('DEMO ONLY • NOT FOR ENTRY', 180, 116, '#852338', 'center', 315, 12);
    qr(78, 120, 204);
    txt('Alex Morgan', 180, 339, 21, black, 800, 'center');
    txt(e.type + '  ·  GT–' + e.code + '–042', 180, 360, 13, '#625764', 600, 'center');
    line(16, 376, 344, 376, '#b7afb9', 1, [4, 4]);

    txt(e.place + ', ' + e.city, 180, 405, 16, black, 700, 'center');
    txt(date + '  ·  ' + e.time + ' IST', 180, 428, 14, '#514955', 500, 'center');
  }

  if (view === 'entry') return entry();
  const details = sampleDetails(e, index);
  if (view === 'share') return drawStory(canvas, photo, details);
  drawPass(canvas, photo, details, { name: 'Alex Morgan', status: 'Demo', type: e.type, qr });
}

export function sampleDetails(e: EventData, index: number) {
  const date = e.weekday + ', ' + e.day + ' Dec 2026';
  return {
    day: e.day,
    weekday: e.weekday,
    code: e.code,
    place: e.place,
    genre: e.genre,
    city: e.city,
    design: designs[index].id,
    title: e.name,
    month: 'Dec',
    year: '2026',
    edition: e.code + ' / 2026',
    when: date + ' · ' + e.time + ' IST',
    time: e.time + ' IST',
    where: e.city === 'Online' ? e.place : e.place + ', ' + e.city,
  };
}
