import '@fontsource/dm-serif-display/latin-400.css';
import '@fontsource/dm-serif-display/latin-400-italic.css';
import { drawingTools, drawBackstage, sans } from '@/components/consumer/pass-art';
const serif = '"DM Serif Display",Georgia,serif';

import type { PublicPass } from './pass-art';
export const byCategory = {
  'arts-culture': 'headliner',
  workshops: 'keepsake',
  webinars: 'afterglow',
  networking: 'backstage',
  community: 'scrapbook',
  conferences: 'daylight',
} as const;
export type Design = (typeof byCategory)[keyof typeof byCategory];
export function designFor(slug?: string): Design {
  return slug && Object.hasOwn(byCategory, slug)
    ? byCategory[slug as keyof typeof byCategory]
    : 'backstage';
}
export type PassDetails = PublicPass & {
  design: Design;
  day: string;
  weekday: string;
  month: string;
  year: string;
  time: string;
  place: string;
  code: string;
};
export type PrintedStub = {
  type: string;
  name: string;
  status: string;
  qr: (x: number, y: number, size: number) => void;
};
export function drawPass(
  canvas: HTMLCanvasElement,
  photo: HTMLImageElement,
  e: PassDetails,
  ticket: PrintedStub,
) {
  const { design } = e;
  const { qr } = ticket;
  const shortDate = e.month + ' ' + e.year.slice(-2);
  const date = e.weekday + ', ' + e.day + ' ' + e.month + ' ' + e.year;
  const c = canvas.getContext('2d')!;
  const W = 360,
    H = 450;
  const white = '#fff',
    black = '#16141d',
    ivory = '#fff2d3';
  c.setTransform(canvas.width / W, 0, 0, canvas.height / H, 0, 0);
  c.clearRect(0, 0, W, H);
  c.save();
  const { rect, circle, line, txt, label, grad, crop, star, tilt, logo } = drawingTools(c, photo);
  const [top, bottom] = titleLines(e.title, e.genre);
  function edge(y: number, r: number, side = false) {
    c.save();
    c.globalCompositeOperation = 'destination-out';
    if (side) {
      for (let i = 7; i < H; i += 13) {
        circle(0, i, r, black);
        circle(W, i, r, black);
      }
    } else {
      circle(0, y, r, black);
      circle(W, y, r, black);
    }
    c.restore();
  }
  function stamp(x: number, y: number, r: number, col: string, word: string, fill: string) {
    tilt(x, y, -0.22, () => {
      circle(0, 0, r, fill);
      circle(0, 0, r - 3, col, true, 1.5);
      circle(0, 0, r - 6, col, true, 0.6);
      label('GATHER', 0, -10, col, 'center', r * 1.34, 9);
      txt(word, 0, 6, 19, col, 800, 'center', r * 1.53, sans, -1);
      label(shortDate, 0, 18, col, 'center', r * 1.4, 9);
    });
  }
  function info(x: number, y: number, col: string, w: number) {
    txt(date + '  ·  ' + e.time, x, y, 15, col, 700, 'left', w);
    txt(e.where, x, y + 22, 13, col, 500, 'left', w);
  }
  function stub(x: number, y: number, col: string, w: number) {
    label(ticket.type || 'Event pass', x, y - 10, col, 'left', w);
    txt(ticket.name, x, y + 12, 20, col, 800, 'left', w);
    label(ticket.status, x, y + 29, col, 'left', w, 10);
  }
  function headliner() {
    const gold = '#ffcf6d';
    rect(0, 0, W, H, '#1e0c21');
    crop(0, 0, W, 314, 0, 0.44);
    rect(
      0,
      0,
      W,
      315,
      grad(0, 0, 0, 315, ['#120617b0', '#12061700', '#12061718', '#1e0c21dc', '#1e0c21']),
    );
    logo(21, 34, white);
    rect(229, 14, 111, 28, '#110919c9', 16);
    circle(244, 28, 3.5, gold);
    label(ticket.status, 255, 32, white, 'left', 77, 11);
    label(e.genre, 22, 185, gold);
    txt(top, 20, 228, 40, white, 800, 'left', 315, sans, -1.5);
    txt(bottom, 18, 279, 63, gold, 'italic 400', 'left', 320, serif, -1.8);
    info(22, 309, white, 315);
    rect(0, 353, W, 97, gold);
    line(8, 353, 352, 353, '#32141b', 1, [4, 4]);
    edge(353, 9);
    stub(22, 396, '#271524', 205);
    qr(262, 365, 72);
  }
  function keepsake() {
    const rust = '#ae341e',
      navy = '#24263a';
    rect(0, 0, W, H, ivory);
    for (let i = 0; i < 36; i++) {
      rect(10 + i * 9.5, 6, 4, 5, rust);
      rect(10 + i * 9.5, 439, 4, 5, rust);
    }
    rect(12, 16, 336, 418, rust, 6, true, 1.6);
    rect(16, 20, 328, 410, rust, 4, true, 0.6);
    label('GATHER', 28, 42, rust);
    star(180, 38, 9, rust, 8, 0.4);
    label('Admit one', 331, 42, rust, 'right');
    line(26, 52, 333, 52, rust, 1);
    txt(e.title, 180, 94, 42, navy, 400, 'center', 307, serif, -1.35);
    label(e.genre + '  ✦  ' + e.city, 180, 116, rust, 'center', 290, 11);
    rect(27, 129, 306, 121, rust, 0, true);
    crop(30, 132, 300, 115, 0, 0.5, 0.04);
    stamp(287, 237, 36, rust, e.code, ivory);
    txt(
      e.weekday.toUpperCase() + ' ' + e.day + ' ' + e.month.toUpperCase(),
      28,
      280,
      23,
      rust,
      800,
      'left',
      192,
      sans,
      -1,
    );
    txt(e.time, 330, 298, 14, navy, 800, 'right', 91);
    txt(e.place, 28, 300, 15, navy, 700, 'left', 190);
    line(21, 316, 339, 316, rust, 1, [3, 4]);
    stub(31, 367, navy, 195);
    qr(242, 332, 83);
    edge(316, 10);
    edge(0, 3.6, true);
  }
  function afterglow() {
    const blue = '#211447',
      peach = '#ff9354',
      pink = '#ff98c6';
    rect(0, 0, W, H, grad(0, 0, 240, 372, [pink, '#ff6d8b', peach, '#ffca55']));
    for (let i = 0; i < 9; i++) circle(180, 212, 100 + i * 8, '#8c1c5940', true, 1.2);
    logo(20, 33, blue);
    label(e.city + '  /  ' + e.year, 338, 32, blue, 'right', 225);
    txt(top.toUpperCase(), 180, 86, 44, blue, 800, 'center', 323, sans, -2.4);
    txt(bottom.toUpperCase(), 180, 136, 59, blue, 800, 'center', 316, sans, -3);
    crop(86, 149, 188, 188, 94);
    circle(180, 243, 97, blue, true, 2);
    for (let i = 0; i < 3; i++) star(49 + 15 * i, 197 + i * 48, 14 - i * 2, blue, 4, 0.22);
    tilt(280, 186, 0.19, () => {
      star(0, 0, 52, '#eaff72', 18, 0.85);
      txt(e.day, 0, 4, 29, blue, 800, 'center');
      label(e.month, 0, 20, blue, 'center');
    });
    rect(0, 350, W, 100, blue);
    edge(350, 8);
    txt(e.place, 19, 379, 17, white, 700, 'left', 231);
    label(
      e.weekday + ' ' + e.day + ' ' + shortDate + '  ·  ' + e.time,
      20,
      402,
      '#ffda9c',
      'left',
      230,
    );
    label(ticket.type || 'Event pass', 20, 428, pink, 'left', 230, 12);
    qr(267, 365, 69);
  }
  function backstage() {
    drawBackstage(
      c,
      photo,
      {
        title: e.title,
        genre: e.genre,
        edition: e.edition,
        when: e.when,
        where: e.where,
        city: e.city,
      },
      false,
    );
    txt(
      (ticket.type || 'Event pass').toUpperCase(),
      26,
      395,
      21,
      '#13121d',
      800,
      'left',
      219,
      sans,
      -1,
    );
    label(ticket.name, 27, 416, '#13121d', 'left', 225);
    qr(275, 370, 58);
  }
  function scrapbook() {
    const purple = '#3a2779';
    rect(0, 0, W, H, '#e4dcff');
    for (let i = 0; i < 360; i += 15)
      for (let j = 0; j < 450; j += 15) circle(i, j, 0.8, '#bdafe4');
    logo(20, 34, purple);
    label(shortDate, 338, 33, purple, 'right');
    tilt(179, 187, -0.065, () => {
      c.save();
      c.shadowColor = '#42267245';
      c.shadowBlur = 23;
      c.shadowOffsetY = 9;
      rect(-144, -117, 288, 231, '#fffdf6', 2);
      c.restore();
      crop(-134, -107, 268, 163);
      txt(e.title, 0, 91, 26, purple, 'italic 400', 'center', 264, serif, -0.5);
    });
    tilt(174, 68, 0.09, () => {
      rect(-47, -12, 94, 26, '#ffe57ccf');
      for (let j = -42; j < 42; j += 9) line(j, -11, j + 5, 13, '#fffcda85', 2);
    });
    tilt(298, 209, 0.14, () => {
      star(0, 0, 42, '#ff6957', 18, 0.88);
      txt(e.day, 0, 4, 28, '#371425', 800, 'center');
      label(e.month, 0, 18, '#371425', 'center');
    });
    star(30, 107, 23, '#ff4a76');
    star(320, 108, 18, '#ffe651');
    star(33, 225, 16, '#ffe651', 5, 0.5);
    txt(e.where, 180, 338, 16, purple, 700, 'center', 316);
    label(date + '  /  ' + e.time, 180, 359, purple, 'center', 315, 12);
    line(0, 375, W, 375, '#7564a5', 1, [5, 4]);
    edge(375, 8);
    txt(ticket.name, 21, 419, 29, purple, 'italic 400', 'left', 230, serif);
    line(21, 427, 185, 423, '#fc5a74', 2.2);
    qr(274, 382, 60);
  }
  function daylight() {
    const red = '#b7193c';
    rect(0, 0, W, H, white);
    logo(21, 33, red);
    label(ticket.type || 'Event pass', 339, 32, red, 'right', 180);
    crop(17, 51, 326, 155, 11);
    txt(e.title, 19, 245, 29, black, 800, 'left', 320, sans, -1.4);
    txt(e.where, 20, 270, 14, '#494450', 600, 'left', 320);
    line(16, 293, 344, 293, '#bab4ba', 1, [5, 4]);
    edge(293, 10);
    txt(e.day, 16, 359, 66, red, 800, 'left', 90, sans, -4);
    label(shortDate, 113, 329, red, 'left', 90, 13);
    txt(e.weekday, 112, 354, 22, black, 700);
    txt(e.time, 20, 392, 18, black, 700);
    label(ticket.name, 21, 420, '#544a53', 'left', 176);
    qr(205, 302, 134);
    rect(205, 302, 134, 134, '#e8dfe2', 12, true);
  }
  if (design !== 'keepsake') {
    c.beginPath();
    c.roundRect(0, 0, W, H, design === 'backstage' ? 18 : 16);
    c.clip();
  }
  const painters = { headliner, keepsake, afterglow, backstage, scrapbook, daylight };
  painters[design]();
  c.restore();
}

export async function loadPassPhoto(src: string) {
  const image = new Image();
  image.src = src;
  await Promise.all([
    image.decode().catch(async () => {
      image.src = '/assets/artwork/sunlit/posters/community.webp';
      await image.decode();
    }),
    ...[
      '500 14px Metropolis',
      '600 14px Metropolis',
      '700 14px Metropolis',
      '800 20px Metropolis',
      '400 26px "DM Serif Display"',
      'italic 400 28px "DM Serif Display"',
    ].map((font) => document.fonts.load(font)),
  ]);
  return image;
}
export function titleLines(title: string, genre: string) {
  const words = title.trim().split(/\s+/);
  let split = 1;
  for (let i = 2; i < words.length; i++) {
    if (
      Math.abs(words.slice(0, i).join(' ').length - title.length * 0.57) <
      Math.abs(words.slice(0, split).join(' ').length - title.length * 0.57)
    )
      split = i;
  }
  const top = words.length > 1 ? words.slice(0, split).join(' ') : genre;
  const bottom = words.length > 1 ? words.slice(split).join(' ') : title;
  return [top, bottom];
}
