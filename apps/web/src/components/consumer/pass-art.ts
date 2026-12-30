type Paint = string | CanvasGradient;
export const sans = 'Metropolis, Arial, sans-serif',
  mono = '"Courier New",monospace';
export function drawingTools(c: CanvasRenderingContext2D, photo: HTMLImageElement) {
  function rect(
    x: number,
    y: number,
    w: number,
    h: number,
    fill: Paint,
    r = 0,
    stroke = false,
    lw = 1,
  ) {
    c.beginPath();
    c.roundRect(x, y, w, h, r);
    if (stroke) {
      c.strokeStyle = fill;
      c.lineWidth = lw;
      c.stroke();
    } else {
      c.fillStyle = fill;
      c.fill();
    }
  }
  function circle(x: number, y: number, r: number, fill: Paint, stroke = false, lw = 1) {
    c.beginPath();
    c.arc(x, y, r, 0, Math.PI * 2);
    if (stroke) {
      c.strokeStyle = fill;
      c.lineWidth = lw;
      c.stroke();
    } else {
      c.fillStyle = fill;
      c.fill();
    }
  }
  function line(
    x: number,
    y: number,
    x2: number,
    y2: number,
    fill: Paint,
    width = 1,
    dash: number[] = [],
  ) {
    c.save();
    c.beginPath();
    c.moveTo(x, y);
    c.lineTo(x2, y2);
    c.setLineDash(dash);
    c.strokeStyle = fill;
    c.lineWidth = width;
    c.stroke();
    c.restore();
  }
  function txt(
    t: string,
    x: number,
    y: number,
    size: number,
    col: Paint,
    weight: number | string = 700,
    align: CanvasTextAlign = 'left',
    max = 330,
    font = sans,
    tracking = 0,
  ) {
    c.save();
    c.fillStyle = col;
    c.textAlign = align;
    c.font = weight + ' ' + size + 'px ' + font;
    c.textBaseline = 'alphabetic';
    if ('letterSpacing' in c) c.letterSpacing = tracking + 'px';
    c.fillText(t, x, y, max);
    c.restore();
  }
  function label(
    t: string,
    x: number,
    y: number,
    col: Paint,
    align: CanvasTextAlign = 'left',
    max = 310,
    size = 11,
  ) {
    txt(t.toUpperCase(), x, y, size, col, 700, align, max, mono, 1);
  }
  function grad(x: number, y: number, X: number, Y: number, colors: string[]) {
    const g = c.createLinearGradient(x, y, X, Y);
    colors.forEach((v, i) => g.addColorStop(i / (colors.length - 1), v));
    return g;
  }
  function crop(x: number, y: number, w: number, h: number, r = 0, fx = 0.5, fy = 0.34) {
    c.save();
    c.beginPath();
    c.roundRect(x, y, w, h, r);
    c.clip();
    const scale = Math.max(w / photo.naturalWidth, h / photo.naturalHeight),
      dw = photo.naturalWidth * scale,
      dh = photo.naturalHeight * scale;
    c.drawImage(photo, x + (w - dw) * fx, y + (h - dh) * fy, dw, dh);
    c.restore();
  }
  function star(x: number, y: number, r: number, col: Paint, n = 4, inside = 0.26) {
    c.beginPath();
    for (let j = 0; j < 2 * n; j++) {
      const a = (Math.PI * j) / n - Math.PI / 2,
        L = j % 2 ? r * inside : r;
      c.lineTo(x + L * Math.cos(a), y + L * Math.sin(a));
    }
    c.closePath();
    c.fillStyle = col;
    c.fill();
  }
  function tilt(x: number, y: number, angle: number, draw: () => void) {
    c.save();
    c.translate(x, y);
    c.rotate(angle);
    draw();
    c.restore();
  }
  function logo(x: number, y: number, col: Paint) {
    tilt(x + 7, y - 6, -0.28, () => {
      for (const dx of [-3.3, 3.3]) for (const dy of [-3.3, 3.3]) circle(dx, dy, 3.7, col);
    });
    txt('gather.', x + 19, y, 17, col, 800, 'left', 67, sans, -0.8);
  }
  function wave(x: number, y: number, w: number, h: number, col: Paint) {
    for (let i = 0; i < 45; i++) {
      const a =
        h *
        (0.16 +
          0.65 * Math.abs(Math.sin(i * 1.44) * Math.cos(i * 0.22)) +
          0.17 * Math.sin(i * 0.4) ** 2);
      rect(x + (i * w) / 45, y - a / 2, Math.max(1, w / 75), a, col, 1);
    }
  }
  return { rect, circle, line, txt, label, grad, crop, star, tilt, logo, wave };
}

export type PublicPass = {
  title: string;
  edition: string;
  genre: string;
  when: string;
  where: string;
  city: string;
};
// Only public event metadata enters the artwork. The ticket QR lives in the private view.
export function drawBackstage(
  c: CanvasRenderingContext2D,
  photo: HTMLImageElement,
  event: PublicPass,
  share: boolean,
) {
  const { rect, circle, grad, logo, label, txt, crop, wave, star } = drawingTools(c, photo);
  const white = '#fff';

  const foil = grad(0, 0, 350, 318, [
    '#98ebff',
    '#afa1f2',
    '#fee4ff',
    '#99fff5',
    '#fff0ab',
    '#c795ee',
    '#9beaff',
  ]);
  const dark = '#13121d';
  rect(0, 0, 360, 450, foil);
  rect(4, 4, 352, 442, dark, 16);
  for (let i = 0; i < 27; i++) {
    circle(315, 45, 40 + i * 4, '#b3a9fe25', true, 0.6);
  }
  rect(138, 16, 84, 13, foil, 10);
  c.save();
  c.globalCompositeOperation = 'destination-out';
  rect(139, 17, 82, 11, dark, 9);
  c.restore();
  logo(20, 62, foil);
  label(event.edition, 338, 61, white, 'right');
  rect(18, 81, 324, 175, foil, 9);
  crop(20, 83, 320, 171, 7);
  rect(20, 183, 320, 71, grad(20, 183, 20, 254, ['#16141d00', '#16141ddd']), 6);
  label(event.genre, 30, 237, white, 'left', 209);
  wave(256, 233, 72, 22, white);
  txt(event.title, 18, 296, 30, foil, 800, 'left', 324, sans, -1.3);
  txt(event.when, 20, 323, 15, white, 700, 'left', 316);
  txt(event.where, 20, 345, 13, white, 500, 'left', 316);
  rect(14, 364, 332, 70, foil, 7);

  if (share) {
    txt('SEE YOU THERE', 26, 395, 21, dark, 800, 'left', 280, sans, -1);
    label('I’m going  /  ' + event.city, 27, 416, dark, 'left', 243);
    star(310, 399, 23, dark, 8, 0.44);
  }
}
