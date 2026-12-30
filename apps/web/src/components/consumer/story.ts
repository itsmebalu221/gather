import { drawingTools, drawBackstage, sans } from './pass-art';
import { titleLines, type Design, type PassDetails } from './pass-designs';

export const storySize = { width: 1080, height: 1920 };
const serif = '"DM Serif Display",Georgia,serif';
export const layouts = ['signature', 'cover', 'postcard', 'orbit'] as const;
export type StoryLayout = (typeof layouts)[number];

export function layoutName(layout: StoryLayout, design: Design) {
  const name = layout === 'signature' ? design : layout;
  return name[0].toUpperCase() + name.slice(1);
}

// Dark ink, bright accent and light paper for each category.
const palette = {
  headliner: ['#28102f', '#ffb23b', '#fff4c7'],
  keepsake: ['#551a2c', '#ff9754', '#ffead1'],
  afterglow: ['#211744', '#ff89c6', '#ffdfef'],
  backstage: ['#1c1644', '#8de6ff', '#ece4ff'],
  scrapbook: ['#391858', '#ff948b', '#ffe8ed'],
  daylight: ['#181e42', '#ff796b', '#fff0da'],
} satisfies Record<Design, string[]>;

// Draw a new portrait composition from public event fields only. No capture of the ticket DOM.
export function drawStory(
  canvas: HTMLCanvasElement,
  photo: HTMLImageElement,
  e: PassDetails,
  layout: StoryLayout = 'signature',
  size: 'full' | 'thumbnail' = 'full',
) {
  const c = canvas.getContext('2d')!;
  const scale = size === 'full' ? 3 : 0.6;
  canvas.width = 360 * scale;
  canvas.height = 640 * scale;
  c.scale(scale, scale);
  const { rect, circle, line, txt, label, grad, crop, star, tilt, logo, wave } = drawingTools(
    c,
    photo,
  );
  const white = '#fff',
    ink = '#17131f',
    gold = '#ffd069';
  const [top, bottom] = titleLines(e.title, e.genre);
  const when = e.weekday + ' ' + e.day + ' ' + e.month + ' ' + e.year + '  ·  ' + e.time;
  const full = (color: string | CanvasGradient) => rect(0, 0, 360, 640, color);
  function headliner() {
    full('#190e20');
    crop(0, 0, 360, 439, 0, 0.44);
    rect(
      0,
      0,
      360,
      440,
      grad(0, 0, 0, 440, ['#0b0213aa', '#0b02134a', '#0b021300', '#18091d9c', '#190e20']),
    );
    logo(24, 91, white);
    rect(221, 68, 116, 32, '#1b1128de', 18);
    circle(238, 84, 4, gold);
    label('I’m going', 250, 88, white);
    label(e.genre, 24, 329, gold, 'left', 305, 13);
    txt(top, 21, 378, 45, white, 800, 'left', 316, sans, -1.65);
    txt(bottom, 18, 438, 69, gold, 'italic 400', 'left', 322, serif, -2);
    txt(when, 23, 480, 16, white, 700, 'left', 314);
    txt(e.where, 23, 505, 15, white, 500, 'left', 314);
    wave(23, 545, 314, 32, gold);
  }
  function keepsake() {
    const cream = '#fff1ce',
      red = '#9b3119';
    full(grad(0, 0, 360, 640, ['#b54421', '#e5763e', '#b83522']));
    for (let i = 0; i < 28; i++) circle(365, 28, 27 + i * 24, '#ffc87d55', true, 1.5);
    tilt(180, 310, -0.043, () => {
      c.translate(-180, -310);
      c.save();
      c.shadowColor = '#44170a66';
      c.shadowBlur = 45;
      c.shadowOffsetY = 25;
      rect(20, 70, 320, 480, cream, 4);
      c.restore();
      rect(28, 78, 304, 464, red, 3, true, 1.5);
      rect(32, 82, 296, 456, red, 3, true, 0.6);
      logo(46, 111, red);
      label(e.genre, 313, 110, red, 'right', 154);
      line(45, 122, 315, 122, red);
      txt(e.title, 180, 173, 43, ink, 400, 'center', 272, serif, -1.2);
      rect(43, 195, 274, 170, red, 1, true);
      crop(46, 198, 268, 164);
      tilt(277, 360, 0.17, () => {
        circle(0, 0, 37, cream);
        circle(0, 0, 35, red, true, 2);
        circle(0, 0, 31, red, true, 1);
        txt(e.day, 0, 4, 31, red, 800, 'center');
        label(e.month, 0, 20, red, 'center');
      });
      label(e.city, 46, 389, red, 'left', 175);
      txt(e.place, 46, 420, 21, ink, 800, 'left', 264, sans, -0.5);
      txt(when, 46, 444, 14, ink, 600, 'left', 264);
      line(33, 464, 327, 464, red, 1, [4, 4]);
      star(65, 500, 12, red);
      star(295, 500, 12, red);
      txt('See you there!', 180, 511, 34, red, 'italic 400', 'center', 195, serif, -0.6);
    });
  }
  function afterglow() {
    const blue = '#221441',
      lime = '#eaff73';
    full(grad(0, 0, 230, 615, ['#ffb8e2', '#ff77ac', '#ff8374', '#ffc44c']));
    for (let i = 0; i < 15; i++) circle(180, 333, 105 + i * 10, '#9f1c5744', true);
    logo(21, 88, blue);
    label(e.genre, 338, 87, blue, 'right', 195, 12);
    txt(top.toUpperCase(), 180, 145, 46, blue, 800, 'center', 324, sans, -2);
    txt(bottom.toUpperCase(), 180, 197, 61, blue, 800, 'center', 324, sans, -2.7);
    crop(68, 222, 224, 224, 112);
    circle(180, 334, 116, blue, true, 2.5);
    tilt(286, 261, 0.24, () => {
      star(0, 0, 53, lime, 20, 0.86);
      txt('I’M IN', 0, 7, 22, blue, 800, 'center', 77, sans, -1);
    });
    star(48, 373, 32, blue);
    star(66, 420, 13, blue);
    star(39, 307, 11, blue);
    rect(0, 476, 360, 164, blue);
    txt(e.place, 180, 512, 23, white, 800, 'center', 310, sans, -0.8);
    label(when, 180, 540, lime, 'center', 315, 14);
  }
  function backstage() {
    const glow = grad(0, 0, 350, 640, ['#564277', '#19263f', '#2e1b46', '#4f3862']);
    full(glow);
    for (let i = 0; i < 28; i++) circle(349, 586, 15 + i * 8, '#cabbff30', true, 0.6);
    tilt(180, 320, 0.047, () => {
      c.translate(-162, -202);
      c.scale(0.9, 0.9);
      const foil = grad(0, 0, 350, 300, ['#a3eaff', '#eacaff', '#c6fff1', '#ffeeac']);
      c.save();
      c.shadowColor = '#01041088';
      c.shadowBlur = 65;
      c.shadowOffsetY = 28;
      rect(2, 3, 356, 447, '#12111b', 19);
      c.restore();
      c.save();
      c.beginPath();
      c.roundRect(0, 0, 360, 450, 18);
      c.clip();
      drawBackstage(c, photo, e, true);
      c.restore();
      for (const angle of [-0.39, 0.39])
        tilt(180, 7, angle, () => {
          rect(-15, -210, 30, 210, '#151121');
          line(-12, -193, -12, 0, '#bd9efa', 1.1);
          line(12, -193, 12, 0, '#a1f6f7', 1.1);
          for (let k = 0; k < 7; k++) star(0, -23 - k * 25, 6, foil);
        });
      rect(164, -4, 32, 29, '#151222', 6);
      rect(165, -3, 30, 27, foil, 6, true, 2);
      rect(141, 18, 78, 9, '#221c2f', 6);
    });
    star(36, 98, 13, '#ffe7a2');
    star(313, 534, 17, '#b4edff');
    star(338, 505, 7, white);
  }
  function scrapbook() {
    const purple = '#38267b',
      rose = '#fc5977';
    full('#e0d6ff');
    for (let i = 0; i < 360; i += 16)
      for (let j = 0; j < 640; j += 16) circle(i, j, 0.75, '#bdaee9');
    logo(22, 90, purple);
    label(e.city, 337, 88, purple, 'right', 180);
    tilt(180, 271, -0.065, () => {
      c.save();
      c.shadowColor = '#47307450';
      c.shadowBlur = 38;
      c.shadowOffsetY = 16;
      rect(-149, -139, 298, 280, '#fffdf5', 2);
      c.restore();
      crop(-137, -127, 274, 201);
      txt(e.title, 0, 114, 28, purple, 'italic 400', 'center', 267, serif, -0.65);
    });
    tilt(168, 132, 0.095, () => {
      rect(-56, -15, 112, 30, '#ffdf71db');
      for (let i = -49; i < 50; i += 9) line(i, -15, i + 6, 15, '#fff2b688', 1.8);
    });
    tilt(304, 310, 0.15, () => {
      star(0, 0, 43, '#ff705e', 18, 0.89);
      txt(e.day, 0, 5, 27, '#321931', 800, 'center');
      label(e.month, 0, 19, ink, 'center');
    });
    star(32, 195, 27, rose);
    star(317, 161, 15, '#ffe171');
    star(31, 338, 15, '#ffe171', 5, 0.48);
    txt(e.place, 180, 457, 17, purple, 750, 'center', 313);
    label(when, 180, 481, purple, 'center', 314, 13);
    tilt(182, 534, -0.07, () => {
      txt('Who’s coming?', 0, 0, 38, purple, 'italic 400', 'center', 297, serif, -0.7);
      line(-115, 10, 108, 8, rose, 3);
      star(132, -21, 13, rose);
    });
  }
  function daylight() {
    const red = '#be163e';
    full('#fffafa');
    rect(0, 0, 360, 12, red);
    logo(23, 88, red);
    label(e.genre, 337, 87, red, 'right', 176);
    line(22, 108, 338, 108, ink, 1.5);
    txt(e.day, 15, 190, 92, red, 800, 'left', 114, sans, -6);
    label(e.month + ' ' + e.year, 148, 149, ink, 'left', 186, 16);
    txt(e.weekday + ' · ' + e.time, 147, 180, 20, ink, 700, 'left', 188, sans, -0.65);
    crop(22, 213, 316, 191, 8);
    tilt(295, 399, -0.14, () => {
      circle(0, 0, 39, red);
      label('I’m in', 0, 5, white, 'center', 62, 15);
    });
    txt(e.title, 21, 474, 34, ink, 800, 'left', 318, sans, -1.4);
    txt(e.where, 22, 505, 15, ink, 600, 'left', 316);
    line(22, 532, 338, 532, ink, 1.5);
    rect(0, 628, 360, 12, red);
  }
  const [dark, accent, paper] = palette[e.design];
  function cover() {
    crop(0, 0, 360, 640, 0, 0.5, 0.4);
    rect(
      0,
      0,
      360,
      640,
      grad(0, 0, 0, 640, [dark, dark + '52', dark + '00', dark + '94', dark, dark]),
    );
    logo(23, 87, white);
    label(e.genre, 337, 86, white, 'right', 200);
    line(23, 102, 337, 102, '#ffffffa0');
    tilt(286, 163, 0.15, () => {
      star(0, 0, 49, accent, 22, 0.9);
      txt(e.day, 0, 4, 34, dark, 800, 'center', 76, sans, -1.5);
      label(e.month, 0, 21, dark, 'center', 65, 13);
    });
    rect(23, 332, 102, 26, accent, 13);
    label('I’m going', 74, 349, dark, 'center', 90, 12);
    txt(top.toUpperCase(), 21, 410, 56, white, 800, 'left', 318, sans, -2.6);
    txt(bottom.toUpperCase(), 20, 467, 68, accent, 800, 'left', 320, sans, -3);
    line(23, 487, 337, 487, '#ffffffa0');
    txt(when, 23, 516, 16, white, 700, 'left', 314);
    txt(e.where, 23, 542, 15, white, 500, 'left', 314);
  }
  function postcard() {
    full(dark);
    for (let y = -30; y < 680; y += 39) line(0, y, 360, y - 55, accent + '38', 1);
    tilt(180, 320, 0.04, () => {
      c.translate(-180, -320);
      rect(24, 68, 316, 514, '#00000033', 5);
      rect(20, 62, 320, 514, paper, 4);
      for (let x = 28; x < 332; x += 16) {
        for (const y of [69, 561]) line(x, y + 7, x + 5, y, x % 32 === 28 ? dark : '#c74940', 5);
      }
      logo(38, 113, dark);
      label(e.genre, 321, 111, dark, 'right', 172);
      crop(37, 133, 286, 201, 2);
      rect(37, 133, 286, 201, dark, 2, true, 1.3);
      tilt(280, 333, -0.22, () => {
        circle(0, 0, 38, accent);
        circle(0, 0, 34, dark, true, 1.5);
        circle(0, 0, 30, dark, true, 0.8);
        label(e.code, 0, -5, dark, 'center', 50, 14);
        label(e.year, 0, 12, dark, 'center', 48, 11);
      });
      label('See you there', 38, 362, dark, 'left', 180);
      txt(e.title, 37, 414, 43, dark, 'italic 400', 'left', 285, serif, -1);
      line(37, 434, 323, 434, dark, 1, [3, 4]);
      txt(e.where, 38, 470, 18, dark, 800, 'left', 283);
      txt(when, 38, 497, 15, dark, 600, 'left', 283);
      line(37, 527, 270, 527, dark, 0.9);
      star(287, 527, 10, dark);
      star(311, 527, 10, dark);
    });
  }
  function orbit() {
    full(grad(0, 0, 260, 600, [paper, accent, paper]));
    for (let i = 0; i < 13; i++) circle(180, 271, 136 + i * 13, dark + '30', true, 1);
    logo(23, 88, dark);
    label(e.genre, 337, 87, dark, 'right', 192);
    crop(55, 140, 250, 250, 125);
    circle(180, 265, 129, dark, true, 2.2);
    tilt(180, 265, -0.4, () => {
      c.beginPath();
      c.ellipse(0, 0, 173, 43, 0, -0.7, Math.PI + 0.7);
      c.strokeStyle = paper;
      c.lineWidth = 3;
      c.stroke();
      circle(168, 11, 9, dark);
      circle(-151, 21, 6, paper);
    });
    star(65, 167, 30, dark);
    star(99, 136, 11, dark);
    star(296, 355, 24, dark);
    tilt(180, 392, -0.056, () => {
      rect(-60, -16, 120, 32, dark, 20);
      label('Count me in', 0, 5, white, 'center', 100, 12);
    });
    txt(top, 180, 462, 42, dark, 800, 'center', 314, sans, -1.7);
    txt(bottom, 180, 505, 52, dark, 'italic 400', 'center', 315, serif, -1.6);
    txt(when, 180, 539, 15, dark, 700, 'center', 312);
    txt(e.where, 180, 562, 14, dark, 600, 'center', 314);
  }
  const styles = { headliner, keepsake, afterglow, backstage, scrapbook, daylight };
  const render = { signature: styles[e.design], cover, postcard, orbit };
  render[layout]();
}
