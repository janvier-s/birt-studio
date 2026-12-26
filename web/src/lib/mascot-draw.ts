/**
 * The parts of the BIRT Studio frog, drawn as in docs/design/icon/peek/chat-frog.svg. Each is painted once, on a small picture
 * of its own: after that the graphics card only moves these pictures (see mascot-stage.ts).
 */
import { PAINT } from './birtie-colors.ts';

export type Point = { x: number; y: number };
/** How one part is shown: its opacity, its move from where it is drawn (in units), and its scale */
export type Look = { o: number; x: number; y: number; sx: number; sy: number };

// The frog is 128 x 110 units. `pupil` is where each pupil is drawn: the look of a frog that stays still
export const EYES = [
  { x: 40, y: 31, r: 18, pupil: { x: 45, y: 27, r: 9 } },
  { x: 89, y: 33, r: 14, pupil: { x: 93, y: 30, r: 7 } },
];
export const MOUTH = { x: 64.5, y: 67 };
/** Where the tip of the tongue gets, on the left */
export const REACH = { x: -10, y: 58 };

/** `body` is the whole frog, with everything it carries: only its picture is the body alone */
export type PartName = 'body' | 'eye0' | 'eye1' | 'lid0' | 'lid1' | 'lash' | 'throat' | 'blep' | 'smile' | 'yawn' | 'pout' | 'mouth' | 'tongue' | 'firefly' | 'bubble'
  | 'drop' | 'splash0' | 'splash1' | 'wings' | 'butterfly' | 'z0' | 'z1' | 'z2';
type Ctx = CanvasRenderingContext2D;
type Part = {
  /** The place it takes: left, top, width, height */
  box: [number, number, number, number];
  /** What its scale is relative to */
  origin: [number, number];
  rest?: Partial<Look>;
  /** Never changes its opacity */
  solid?: true;
  paint: (ctx: Ctx, tools: Tools) => void;
};
type Tools = { face: CanvasGradient; throat: CanvasGradient; font: string };
const HIDDEN = { o: 0 };

const path = (d: string) => new Path2D(d);
const fill = (ctx: Ctx, color: string | CanvasGradient, shape: Path2D) => { ctx.fillStyle = color; ctx.fill(shape); };
const stroke = (ctx: Ctx, color: string, width: number, shape: Path2D) => { ctx.strokeStyle = color; ctx.lineWidth = width; ctx.stroke(shape); };
const disc = (ctx: Ctx, color: string, x: number, y: number, rx: number, ry = rx) => {
  ctx.fillStyle = color;
  ctx.beginPath();
  ctx.ellipse(x, y, rx, ry, 0, 0, 2 * Math.PI);
  ctx.fill();
};
const pupil = (eye: number): Part => {
  const { x, y, r } = EYES[eye].pupil;
  return { box: [x - r, y - r, 2 * r, 2 * r], origin: [x, y], solid: true, paint: (ctx) => disc(ctx, PAINT.ink, x, y, r) };
};
/** Unrolls from the top of the eye. It has the colours of the body around it. */
const lid = (eye: number): Part => {
  const { x, y, r } = EYES[eye];
  // Well over the white: its own soft edge must not let it through
  const over = r + 2.4;
  return {
    box: [x - over, y - over, 2 * over, 2 * over], origin: [x, y - over], rest: { sy: 0 }, solid: true,
    paint: (ctx, { face }) => {
      ctx.fillStyle = face;
      ctx.beginPath();
      ctx.arc(x, y, over, 0, 2 * Math.PI);
      ctx.fill();
    },
  };
};
const splash: Part = { box: [-3, -3, 6, 6], origin: [0, 0], rest: HIDDEN, paint: (ctx) => disc(ctx, '#8fbaff', 0, 0, 2.2) };
const z: Part = {
  box: [102, -4, 18, 22], origin: [110, 9], rest: HIDDEN,
  paint: (ctx, { font }) => { ctx.font = `800 15px ${font}`; ctx.fillStyle = PAINT.light; ctx.fillText('z', 106, 14); },
};

/** From the back to the front */
const PARTS: Record<PartName, Part> = {
  body: {
    box: [0, 0, 128, 110], origin: [64, 110], solid: true,
    paint: (ctx, { face }) => {
      disc(ctx, PAINT.feet, 22, 99, 18, 8);
      disc(ctx, PAINT.feet, 106, 99, 18, 8);
      fill(ctx, face, path('M8 80Q8 58 16 43A27 27 0 1 1 66 27A23 23 0 1 1 110 43Q121 60 120 80Q119 102 94 102H33Q8 102 8 80Z'));
      for (const { x, y, r } of EYES) disc(ctx, PAINT.eyes, x, y, r);
    },
  },
  eye0: pupil(0),
  eye1: pupil(1),
  lid0: lid(0),
  lid1: lid(1),
  // Both closed eyes
  lash: {
    box: [26, 30, 75, 20], origin: [64, 40], rest: HIDDEN,
    paint: (ctx) => { for (const { x, y, r } of EYES) stroke(ctx, PAINT.ink, 3, path(`M${x - r * 0.62} ${y + r * 0.3}Q${x} ${y + r * 0.8} ${x + r * 0.62} ${y + r * 0.3}`)); },
  },
  throat: {
    box: [41, 63, 47, 34], origin: [64.5, 66], rest: HIDDEN,
    paint: (ctx, { throat }) => {
      // A round gradient, flattened with the ellipse it fills
      ctx.translate(64.5, 80);
      ctx.scale(23, 16);
      ctx.fillStyle = throat;
      ctx.beginPath();
      ctx.arc(0, 0, 1, 0, 2 * Math.PI);
      ctx.fill();
    },
  },
  blep: {
    box: [57, 63, 15, 17], origin: [64.5, 65], rest: HIDDEN,
    paint: (ctx) => {
      fill(ctx, PAINT.tongue, path('M58 64V72A6.5 6.5 0 0 0 71 72V64Z'));
      stroke(ctx, PAINT.crease, 1.6, path('M64.5 67V72'));
    },
  },
  smile: { box: [51, 59, 27, 11], origin: [64.5, 66], paint: (ctx) => stroke(ctx, PAINT.ink, 4, path('M54 62Q64 71 75 62')) },
  yawn: {
    box: [50, 60, 29, 32], origin: [64.5, 63], rest: HIDDEN,
    paint: (ctx) => {
      disc(ctx, PAINT.ink, 64.5, 76, 14, 15);
      disc(ctx, PAINT.tongue, 64.5, 84.5, 8.5, 5);
    },
  },
  pout: { box: [59, 61, 11, 11], origin: [64.5, 66], rest: HIDDEN, paint: (ctx) => disc(ctx, PAINT.ink, 64.5, 66, 4.5) },
  mouth: {
    box: [51, 59, 27, 19], origin: [64.5, 67], rest: HIDDEN,
    paint: (ctx) => {
      const open = path('M54 62Q64.5 65 75 62Q75 75 64.5 75Q54 75 54 62Z');
      fill(ctx, PAINT.ink, open);
      stroke(ctx, PAINT.ink, 4, open);
    },
  },
  // Stretches out of the mouth
  tongue: { box: [-14, 54, 83, 17], origin: [MOUTH.x, MOUTH.y], rest: HIDDEN, paint: (ctx) => stroke(ctx, PAINT.tongue, 7, path(`M${MOUTH.x} ${MOUTH.y}L${REACH.x} ${REACH.y}`)) },
  // These are drawn around 0, 0
  firefly: {
    box: [-9, -9, 18, 18], origin: [0, 0], rest: HIDDEN,
    paint: (ctx) => {
      ctx.globalAlpha = 0.3;
      disc(ctx, '#f5a524', 0, 0, 9);
      ctx.globalAlpha = 1;
      disc(ctx, '#f5a524', 0, 0, 3.5);
    },
  },
  bubble: {
    box: [-11, -11, 22, 22], origin: [0, 0], rest: HIDDEN,
    paint: (ctx) => {
      disc(ctx, 'rgb(163 198 255 / .35)', 0, 0, 10);
      ctx.strokeStyle = '#7fb0ff';
      ctx.lineWidth = 1.8;
      ctx.stroke();
      stroke(ctx, 'white', 2, path('M-6 -2A6.5 6.5 0 0 1 -1 -6.3'));
    },
  },
  drop: { box: [-6, -8, 12, 17], origin: [0, 0], rest: HIDDEN, paint: (ctx) => fill(ctx, '#508fff', path('M0 -7Q5 0 5 3A5 5 0 0 1 -5 3Q-5 0 0 -7Z')) },
  splash0: splash,
  splash1: splash,
  wings: {
    box: [-12, -9, 24, 18], origin: [0, 0], rest: HIDDEN,
    paint: (ctx) => {
      fill(ctx, '#a67cf0', path('M0 0C-3 -9 -12 -10 -11 -3C-10.5 1 -5 2 0 0C5 2 10.5 1 11 -3C12 -10 3 -9 0 0Z'));
      fill(ctx, '#c3a3f7', path('M0 0C-5 0 -9 3 -7 6.5C-5 9 -1 6 0 0C1 6 5 9 7 6.5C9 3 5 0 0 0Z'));
    },
  },
  butterfly: { box: [-2, -6, 4, 13], origin: [0, 0], rest: HIDDEN, paint: (ctx) => stroke(ctx, '#6d4bc0', 2.4, path('M0 -4V5')) },
  z0: z,
  z1: z,
  z2: z,
};
export const NAMES = Object.keys(PARTS) as PartName[];

/** What a part looks like when nothing happens */
export const restOf = (name: PartName): Look => ({ o: 1, x: 0, y: 0, sx: 1, sy: 1, ...PARTS[name].rest });
/** Whether a part never fades */
export const isSolid = (name: PartName) => Boolean(PARTS[name].solid);

/** The picture of one part, in its place on the frog. `unit`: in pixels of the page. `sharp`: pixels of the screen in one of those. */
export function pictureOf(name: PartName, unit: number, sharp: number, font: string) {
  const { box, origin, paint } = PARTS[name];
  const scale = unit * sharp;
  // On whole pixels of the screen, or it would be blurred
  const [left, top] = [Math.floor(box[0] * scale), Math.floor(box[1] * scale)];
  const canvas = document.createElement('canvas');
  canvas.width = Math.ceil((box[0] + box[2]) * scale) - left;
  canvas.height = Math.ceil((box[1] + box[3]) * scale) - top;
  Object.assign(canvas.style, {
    left: `${left / sharp}px`, top: `${top / sharp}px`, width: `${canvas.width / sharp}px`, height: `${canvas.height / sharp}px`,
    transformOrigin: `${origin[0] * unit - left / sharp}px ${origin[1] * unit - top / sharp}px`,
  });
  const ctx = canvas.getContext('2d');
  if (!ctx) return canvas;
  ctx.setTransform(scale, 0, 0, scale, -left, -top);
  ctx.lineCap = ctx.lineJoin = 'round';
  // From the bottom to the top of the body: the eyelids take the colour around them
  const face = ctx.createLinearGradient(0, 102, 0, 1.976);
  face.addColorStop(0, PAINT.dark);
  face.addColorStop(0.52, PAINT.skin);
  face.addColorStop(1, PAINT.light);
  const throat = ctx.createRadialGradient(0, 0, 0, 0, 0, 1);
  throat.addColorStop(0, PAINT.throatIn);
  throat.addColorStop(1, PAINT.throatOut);
  paint(ctx, { face, throat, font });
  return canvas;
}
/** The point that stays where it is when the whole frog is squashed, in units */
export const FEET = PARTS.body.origin;
