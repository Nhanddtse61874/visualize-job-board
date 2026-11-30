/*
 * The Chibi characters as SVG path layers, ported from design/prototype/Chibi.dc.html
 * (spec/SPEC-chibi-theme.md). Pure functions, drawn on a 120×140 view box.
 */

export type ChibiRole = 'supervisor' | 'scribe' | 'planner' | 'assistant' | 'lead' | 'design' | 'dev' | 'qa';
export type ChibiMood = 'idle' | 'working' | 'waiting' | 'error' | 'done' | 'sleep';
export type ChibiPose = 'stand' | 'type' | 'draw';
type HairStyle = 'short' | 'long' | 'bun' | 'pigtails' | 'ponytail';

export interface Layer {
  d: string;
  fill: string;
  stroke: string;
  sw: number;
}

interface RoleLook {
  name: string;
  shirt: string;
  hair: string;
  glow: string;
  back: HairStyle;
}

/** An arm that moves on its own, rotating around its shoulder. */
export interface MovingArm {
  d: string;
  hand: string;
  tool: string;
  toolFill: string;
  /** `values` of an SVG rotate animation. */
  values: string;
  dur: string;
}

const INK = '#4A3B6B';
const SKIN = '#FFE6D8';
const W = '#FFFFFF';

/* Hair style, hair colour, shirt colour and eye glow of each character. */
export const ROLES: Record<ChibiRole, RoleLook> = {
  supervisor: { name: 'Supervisor', shirt: '#E89BD8', hair: '#6B5A9E', glow: '#C77FE0', back: 'short' },
  scribe: { name: 'Scribe', shirt: '#4FD1C5', hair: '#2F8F86', glow: '#4FD1C5', back: 'bun' },
  planner: { name: 'Planner', shirt: '#7FB2FF', hair: '#B07A52', glow: '#F5A97F', back: 'pigtails' },
  assistant: { name: 'Assistant', shirt: '#C9CED8', hair: '#A9AFCB', glow: '#8B6CF0', back: 'short' },
  lead: { name: 'Team Lead', shirt: '#7FB2FF', hair: '#3F4C7A', glow: '#7FB2FF', back: 'short' },
  design: { name: 'Design', shirt: '#B3A6FF', hair: '#E07A9A', glow: '#F27BA8', back: 'long' },
  dev: { name: 'Develop', shirt: '#5FD49C', hair: '#3A3550', glow: '#5FD49C', back: 'short' },
  qa: { name: 'QA', shirt: '#F2B33D', hair: '#D99A3A', glow: '#F2B33D', back: 'ponytail' },
};
export const MOOD_LABEL: Record<ChibiMood, string> = {
  idle: 'đang rảnh',
  working: 'đang làm',
  waiting: 'chờ bạn',
  error: 'gặp lỗi',
  done: 'đã xong',
  sleep: 'đang tắt',
};

export function circ(cx: number, cy: number, r: number): string {
  return (
    'M' +
    (cx - r) +
    ' ' +
    cy +
    ' a' +
    r +
    ' ' +
    r +
    ' 0 1 0 ' +
    2 * r +
    ' 0 a' +
    r +
    ' ' +
    r +
    ' 0 1 0 ' +
    -2 * r +
    ' 0 Z'
  );
}
function ell(cx: number, cy: number, rx: number, ry: number): string {
  return (
    'M' +
    (cx - rx) +
    ' ' +
    cy +
    ' a' +
    rx +
    ' ' +
    ry +
    ' 0 1 0 ' +
    2 * rx +
    ' 0 a' +
    rx +
    ' ' +
    ry +
    ' 0 1 0 ' +
    -2 * rx +
    ' 0 Z'
  );
}
function star4(cx: number, cy: number, r: number): string {
  const k = r * 0.22;
  return (
    'M' +
    cx +
    ' ' +
    (cy - r) +
    ' Q' +
    (cx + k) +
    ' ' +
    (cy - k) +
    ' ' +
    (cx + r) +
    ' ' +
    cy +
    ' Q' +
    (cx + k) +
    ' ' +
    (cy + k) +
    ' ' +
    cx +
    ' ' +
    (cy + r) +
    ' Q' +
    (cx - k) +
    ' ' +
    (cy + k) +
    ' ' +
    (cx - r) +
    ' ' +
    cy +
    ' Q' +
    (cx - k) +
    ' ' +
    (cy - k) +
    ' ' +
    cx +
    ' ' +
    (cy - r) +
    ' Z'
  );
}
function star5(cx: number, cy: number, R: number, r: number): string {
  let d = '';
  for (let i = 0; i < 10; i++) {
    const rad = i % 2 === 0 ? R : r;
    const a = -Math.PI / 2 + (i * Math.PI) / 5;
    d +=
      (i === 0 ? 'M' : 'L') +
      (cx + rad * Math.cos(a)).toFixed(1) +
      ' ' +
      (cy + rad * Math.sin(a)).toFixed(1) +
      ' ';
  }
  return d + 'Z';
}
const fillL = (d: string, fill: string, sw: number): Layer => ({ d, fill, stroke: sw ? INK : 'none', sw });
const lineL = (d: string, color: string, sw: number): Layer => ({ d, fill: 'none', stroke: color, sw });

const HEAD = ell(60, 56, 40, 37);
const TORSO = 'M43 90 C40 102 40 116 44 126 Q60 129 76 126 C80 116 80 102 77 90 Z';
const LEGS = ell(51, 129, 7, 5.5) + ' ' + ell(69, 129, 7, 5.5);
const BANGS =
  'M20 60 C18 32 38 15 60 15 C82 15 102 32 100 60 C97 53 93 47 88 43 C87 50 84 54 80 56 C80 48 76 42 71 39 C67 47 60 51 52 52 C55 47 55 42 53 38 C47 45 40 50 31 52 C33 47 33 43 33 40 C27 46 22 52 20 60 Z';

const SHORT_BACK =
  'M21 64 C16 34 36 13 60 13 C84 13 104 34 99 64 C99 70 97 75 95 78 L25 78 C23 75 21 70 21 64 Z';
const BACK: Record<HairStyle, string> = {
  short: SHORT_BACK,
  long: 'M20 62 C14 32 35 12 60 12 C85 12 106 32 100 62 C103 80 101 96 95 106 C89 103 85 97 83 90 L37 90 C35 97 31 103 25 106 C19 96 17 80 20 62 Z',
  bun: SHORT_BACK,
  pigtails: SHORT_BACK,
  ponytail: SHORT_BACK,
};

/* Hair pieces drawn behind the head: bun, pigtails, ponytail. */
function hairBehind(style: HairStyle, c: RoleLook): { shape: string; layers: Layer[] } {
  if (style === 'bun') return { shape: circ(60, 14, 10), layers: [fillL(circ(60, 14, 10), c.hair, 1.8)] };
  if (style === 'pigtails') {
    const d =
      'M20 64 C6 68 4 88 12 100 C16 92 20 84 25 78 Z M100 64 C114 68 116 88 108 100 C104 92 100 84 95 78 Z';
    return {
      shape: d,
      layers: [fillL(d, c.hair, 1.8), fillL(circ(22, 70, 3.6) + ' ' + circ(98, 70, 3.6), '#F27B9B', 1.4)],
    };
  }
  if (style === 'ponytail') {
    const d = 'M94 44 C112 46 118 66 108 86 C106 74 101 63 92 58 Z';
    return { shape: d, layers: [fillL(d, c.hair, 1.8), fillL(circ(96, 49, 3.8), '#7FB2FF', 1.4)] };
  }
  return { shape: '', layers: [] };
}

/*
 * Arms as stroked curves (outlined by drawing them twice) plus round hands. One arm may move on
 * its own (waving while waiting, drawing on a board): that one is returned as `moving`.
 */
interface Arm {
  d: string;
  hand: [number, number];
}

function armsFor(
  role: ChibiRole,
  mood: ChibiMood,
  pose: ChibiPose,
): { path: string; hands: string; moving: MovingArm | null } {
  let left: Arm | null = { d: 'M46 97 Q39 104 39 112', hand: [39, 114] };
  let right: Arm | null = { d: 'M74 97 Q81 104 81 112', hand: [81, 114] };
  let moving: MovingArm | null = null;
  if (role === 'planner') {
    left = { d: 'M46 97 Q42 104 44 109', hand: [44, 110] };
    right = { d: 'M74 97 Q78 104 76 109', hand: [76, 110] };
  }
  if (role === 'design' || role === 'qa') right = { d: 'M74 97 Q82 104 85 110', hand: [86, 112] };
  if (pose === 'type') {
    left = { d: 'M46 97 Q46 106 54 108', hand: [55, 108] };
    right = { d: 'M74 97 Q74 106 66 108', hand: [65, 108] };
  }
  if (pose === 'draw') {
    if (role === 'planner') left = { d: 'M46 97 Q39 104 39 112', hand: [39, 114] };
    // What the drawing hand holds: a brush for Design, a sticky note for the Team Lead, else a marker.
    const tool: [string, string] =
      role === 'design'
        ? [
            'M94 79 L101 72 L102.5 73.5 L95.5 80.5 Z M101 72 C102 66 106 62 110 61 C110 65 107 70 102.5 73.5 Z',
            '#F27BA8',
          ]
        : role === 'lead'
          ? ['M96 63 h13 v13 h-13 Z', '#FFE8A3']
          : ['M95 77 l6 -6 l3 3 l-6 6 Z', '#F06A7A'];
    moving = {
      d: 'M74 96 Q86 92 93 81',
      hand: circ(94, 79, 4.6),
      tool: tool[0],
      toolFill: tool[1],
      values: '-8 74 96;6 74 96;-8 74 96',
      dur: '1.4s',
    };
    right = null;
  } else if (mood === 'waiting') {
    moving = {
      d: 'M46 96 Q36 92 31 82',
      hand: circ(30, 79, 4.6),
      tool: '',
      toolFill: 'none',
      values: '0 46 96;-14 46 96;0 46 96',
      dur: '0.8s',
    };
    left = null;
  }
  const parts = [left, right].filter((arm): arm is Arm => arm !== null);
  return {
    path: parts.map((p) => p.d).join(' '),
    hands: parts.map((p) => circ(p.hand[0], p.hand[1], 4.6)).join(' '),
    moving,
  };
}

/* Heavy lids and dark circles after a long session. */
const both = (fn: (x: number) => string): string => fn(44) + ' ' + fn(76);

function tiredLayers(mood: ChibiMood): Layer[] {
  if (mood !== 'working' && mood !== 'idle' && mood !== 'waiting') return [];
  return [
    fillL(
      both((x) => 'M' + (x - 9) + ' 56 H' + (x + 9) + ' V66 Q' + x + ' 63.5 ' + (x - 9) + ' 66 Z'),
      SKIN,
      0,
    ),
    lineL(
      both((x) => 'M' + (x - 8) + ' 66 Q' + x + ' 63.5 ' + (x + 8) + ' 66'),
      INK,
      2.2,
    ),
    fillL(
      both((x) => ell(x, 76.5, 6.5, 2.4)),
      'rgba(110,80,150,0.38)',
      0,
    ),
    lineL(
      both((x) => 'M' + (x - 5) + ' 78.5 Q' + x + ' 80.5 ' + (x + 5) + ' 78.5'),
      'rgba(90,60,130,0.45)',
      1.1,
    ),
  ];
}

/** Whole-body motion per mood: `values` and `dur` of an SVG translate animation. */
const MOTION: Record<ChibiMood | 'tired', [string, string]> = {
  idle: ['0 0;0 0.8;0 0', '2.6s'],
  working: ['0 0;0 -0.8;0 0', '0.7s'],
  waiting: ['0 0;0 -1.5;0 0', '1s'],
  error: ['-1.2 0;1.2 0;-1.2 0', '0.35s'],
  done: ['0 0;0 -5;0 0;0 0', '0.9s'],
  sleep: ['0 0;0 1;0 0', '3.6s'],
  tired: ['0 0;0 1.8;0 0.4;0 0', '2.4s'],
};

function hairFront(role: ChibiRole, c: RoleLook): Layer[] {
  const out: Layer[] = [lineL('M34 32 Q42 23 53 21', 'rgba(255,255,255,0.5)', 3)];
  if (role === 'assistant') {
    out.push(lineL('M60 15 C58 8 62 4 66 6', c.hair, 2.4));
    out.push(fillL('M66 6 C70 0 78 1 80 6 C75 10 70 9 66 6 Z', '#7FD4A0', 1.4));
  }
  if (role === 'lead') out.push(fillL('M52 17 L56 5 L61 13 L66 6 L67 17 Z', c.hair, 1.8));
  if (role === 'dev') out.push(fillL('M70 16 L81 8 L78 19 Z', c.hair, 1.8));
  return out;
}

function eyes(mood: ChibiMood, c: RoleLook): Layer[] {
  const lash = (y: number, dy: number): string =>
    both((x) => 'M' + (x - 8) + ' ' + y + ' Q' + x + ' ' + (y - dy) + ' ' + (x + 8) + ' ' + y);
  const open = (rx: number, ry: number, hl: number): Layer[] => [
    fillL(
      both((x) => ell(x, 67, rx, ry)),
      INK,
      0,
    ),
    fillL(
      both((x) => ell(x, 70.5, rx - 2.3, 3.6)),
      c.glow,
      0,
    ),
    fillL(
      both((x) => circ(x + 2.6, 63.2, hl) + ' ' + circ(x - 2.4, 70.8, hl * 0.48)),
      W,
      0,
    ),
  ];
  switch (mood) {
    case 'working':
      return open(6.5, 8, 2.6).concat([
        fillL(
          both((x) => 'M' + (x - 8.5) + ' 57 H' + (x + 8.5) + ' V64 Q' + x + ' 61.5 ' + (x - 8.5) + ' 64 Z'),
          SKIN,
          0,
        ),
        lineL(lash(64, 2.5), INK, 2.2),
        lineL('M36 54 L50 57.5 M84 54 L70 57.5', c.hair, 2.4),
      ]);
    case 'waiting':
      return open(7.2, 9, 3).concat([
        lineL(lash(60.5, 5.5), INK, 2.2),
        lineL('M37 51 Q43 48 49 51 M71 51 Q77 48 83 51', c.hair, 2.2),
      ]);
    case 'error':
      return [
        lineL('M38 62 L49 67 L38 72 M82 62 L71 67 L82 72', INK, 2.6),
        fillL('M87 79 C85 83 85 85 87 86 C89 85 89 83 87 79 Z', '#9FD3FF', 1.2),
      ];
    case 'done':
      return [lineL('M37 69 Q44 60 51 69 M69 69 Q76 60 83 69', INK, 2.6)];
    case 'sleep':
      return [
        lineL('M37 67 Q44 72 51 67 M69 67 Q76 72 83 67', INK, 2.2),
        lineL(
          'M39 69.5 l-1.5 2 M44 71 v2.4 M49 69.5 l1.5 2 M71 69.5 l-1.5 2 M76 71 v2.4 M81 69.5 l1.5 2',
          INK,
          1.4,
        ),
      ];
    default:
      return open(6.5, 8, 2.6).concat([lineL(lash(61.5, 5.5), INK, 2.2)]);
  }
}

function mouth(mood: ChibiMood): Layer[] {
  switch (mood) {
    case 'working':
      return [lineL('M56 81.5 Q60 79.5 64 81.5', INK, 1.8)];
    case 'waiting':
      return [fillL(ell(60, 81.5, 2.6, 3), '#7A3A55', 1.5)];
    case 'error':
      return [lineL('M54 83 q3 -3 6 0 q3 3 6 0', INK, 1.8)];
    case 'done':
      return [
        fillL('M53 78 Q60 88 67 78 Z', '#7A3A55', 1.8),
        fillL('M56.5 82.5 Q60 86 63.5 82.5 Q60 81 56.5 82.5 Z', '#FF8FA8', 0),
      ];
    case 'sleep':
      return [lineL('M58 81.5 h4', INK, 1.6)];
    default:
      return [lineL('M55 79.5 Q57.5 82.5 60 79.5 Q62.5 82.5 65 79.5', INK, 1.8)];
  }
}

function accessories(role: ChibiRole, c: RoleLook, pose: ChibiPose): Layer[] {
  // The hand that holds the brush, the magnifier or the clipboard is busy in these poses.
  if (pose !== 'stand' && (role === 'design' || role === 'qa' || role === 'planner')) {
    return role === 'design' ? accessories(role, c, 'stand').slice(0, 2) : [];
  }
  switch (role) {
    case 'supervisor':
      return [
        lineL(circ(44, 67, 10.5) + ' ' + circ(76, 67, 10.5) + ' M54.5 66 Q60 63 65.5 66', INK, 1.6),
        fillL('M54 96 L58 106 L60 101 L62 106 L66 96 Z', '#F27B9B', 1.4),
        fillL(circ(60, 110, 5.5), '#FFD25A', 1.6),
        fillL(star5(60, 110, 3, 1.3), '#FFF4C2', 0),
      ];
    case 'scribe':
      return [
        fillL('M66 12 C72 4 82 0 92 2 C86 8 78 12 68 15 Z', W, 1.4),
        fillL('M86 3 C89 2 91 2 92 2 C90 4 88 5 86 6 Z', c.shirt, 0),
        lineL('M64 16 L88 3', INK, 1.2),
      ];
    case 'planner':
      return [
        fillL(
          'M47 100 h26 a3 3 0 0 1 3 3 v22 a3 3 0 0 1 -3 3 h-26 a3 3 0 0 1 -3 -3 v-22 a3 3 0 0 1 3 -3 Z',
          W,
          1.6,
        ),
        fillL('M55 97 h10 a2 2 0 0 1 2 2 v4 h-14 v-4 a2 2 0 0 1 2 -2 Z', '#B07A52', 1.4),
        lineL('M50 110 h20 M50 115 h14 M50 120 h17', '#B8B0D6', 1.8),
      ];
    case 'assistant':
      return [
        fillL('M52 94 L60 98 L52 102 Z M68 94 L60 98 L68 102 Z', '#8B6CF0', 1.4),
        fillL(circ(60, 98, 2), '#8B6CF0', 1.2),
      ];
    case 'lead':
      return [lineL('M21 50 Q60 30 99 50', '#F06A7A', 4.5), fillL(star5(60, 38, 6.5, 2.8), '#FFD25A', 1.4)];
    case 'design':
      return [
        fillL('M24 34 C30 14 70 6 96 24 C98 30 92 34 84 34 C66 36 40 38 24 34 Z', c.shirt, 1.8),
        lineL('M64 12 l2 -5', INK, 2),
        lineL('M84 112 L98 90', '#B07A52', 3.2),
        fillL('M98 91 C99 84 103 80 106 78 C106 83 104 88 100 92 Z', '#F27BA8', 1.2),
      ];
    case 'dev':
      return [
        lineL('M22 60 C22 22 98 22 98 60', INK, 5.5),
        lineL('M22 60 C22 22 98 22 98 60', c.shirt, 3),
        fillL(
          'M14 54 a4 4 0 0 1 4 -4 h6 v22 h-6 a4 4 0 0 1 -4 -4 Z M106 54 a4 4 0 0 0 -4 -4 h-6 v22 h6 a4 4 0 0 0 4 -4 Z',
          c.shirt,
          1.8,
        ),
      ];
    case 'qa':
      return [
        lineL('M86 112 L94 102', INK, 3.6),
        fillL(circ(99, 96, 8), '#E3F2FF', 2.2),
        lineL('M95 92 Q97 90 100 90', W, 1.6),
      ];
    default:
      return [];
  }
}

function extras(mood: ChibiMood, c: RoleLook): Layer[] {
  switch (mood) {
    case 'working':
      return [
        fillL('M101 30 C97 37 97 41 101 42 C105 41 105 37 101 30 Z', '#A9D8FF', 1.4),
        lineL('M107 52 h7 M109 59 h5', c.shirt, 2.2),
      ];
    case 'waiting':
      return [
        fillL(
          'M10 4 h22 a6 6 0 0 1 6 6 v14 a6 6 0 0 1 -6 6 h-10 l-6 6 v-6 h-6 a6 6 0 0 1 -6 -6 v-14 a6 6 0 0 1 6 -6 Z',
          W,
          1.8,
        ),
        lineL('M17 12.5 a4 4 0 1 1 5.5 3.8 c-1.3 .6 -1.5 1.4 -1.5 3', '#8B6CF0', 2.4),
        fillL(circ(21, 24.2, 1.5), '#8B6CF0', 0),
      ];
    case 'error':
      return [
        fillL('M10 28 a6 6 0 0 1 0 -12 a8 8 0 0 1 15 -4 a7 7 0 0 1 12 6 a5 5 0 0 1 -1 10 Z', '#DCD6EC', 1.6),
        lineL('M23 30 l-3 5 h4 l-3 5', '#F2A93D', 2.2),
      ];
    case 'done':
      return [
        fillL(star4(104, 20, 9), '#FFD25A', 1.4),
        fillL(star4(14, 34, 5.5), '#FFD25A', 1.2),
        fillL(star4(111, 42, 3.5), '#FFD25A', 1),
      ];
    case 'sleep':
      return [lineL('M90 14 h7 l-7 8 h7', '#8B6CF0', 2), lineL('M101 4 h5 l-5 6 h5', '#8B6CF0', 1.6)];
    default:
      return [];
  }
}

export interface ChibiDrawing {
  /** Path layers, back to front. */
  layers: Layer[];
  /** Whole-body motion: `values` and `dur` of an SVG translate animation. */
  motion: { values: string; dur: string };
  /** The arm that moves on its own (waving, drawing), drawn above everything else. */
  arm: (MovingArm & { color: string }) | null;
  /** What the picture shows, for screen readers. */
  label: string;
}

/** Draws one character: who it is, how it feels, how it stands, and whether it is tired. */
export function buildChibi({
  role,
  mood,
  pose = 'stand',
  tired = false,
}: {
  role: ChibiRole;
  mood: ChibiMood;
  pose?: ChibiPose;
  tired?: boolean;
}): ChibiDrawing {
  const c = ROLES[role];
  const back = BACK[c.back];
  const behind = hairBehind(c.back, c);
  const arms = armsFor(role, mood, pose);
  const motion = MOTION[tired && mood === 'working' ? 'tired' : mood];

  const layers: Layer[] = [
    fillL(ell(60, 135, 24, 3.2), 'rgba(74,59,107,0.14)', 0),
    // White sticker border around the whole silhouette.
    { d: back + ' ' + HEAD + ' ' + behind.shape, fill: W, stroke: W, sw: 7 },
    { d: TORSO + ' ' + LEGS, fill: W, stroke: W, sw: 7 },
    lineL(arms.path, W, 16),
    ...behind.layers,
    fillL(back, c.hair, 1.8),
    fillL(LEGS, '#5B4E7A', 1.8),
    fillL(TORSO, c.shirt, 1.8),
    fillL('M48 91 Q54 99 60 99 Q66 99 72 91 Z', W, 1.5),
    lineL(arms.path, INK, 10.5),
    lineL(arms.path, c.shirt, 7),
    fillL(arms.hands, SKIN, 1.6),
    fillL(HEAD, SKIN, 1.8),
    fillL(BANGS, c.hair, 1.8),
    ...hairFront(role, c),
    fillL(
      ell(33, 78, 6.5, 3.6) + ' ' + ell(87, 78, 6.5, 3.6),
      mood === 'sleep' ? 'rgba(255,128,160,0.25)' : 'rgba(255,128,160,0.45)',
      0,
    ),
    lineL('M30 79.5 l2 -3 M34 80.5 l2 -3 M84 79.5 l2 -3 M88 80.5 l2 -3', 'rgba(240,96,140,0.6)', 1.2),
    ...eyes(mood, c),
    ...(tired ? tiredLayers(mood) : []),
    ...mouth(mood),
    ...accessories(role, c, pose),
    ...extras(mood, c),
  ].filter((layer) => layer.d !== '');

  return {
    layers,
    motion: { values: motion[0], dur: motion[1] },
    arm: arms.moving ? { ...arms.moving, color: c.shirt } : null,
    label: `${c.name} ${MOOD_LABEL[mood]}${tired ? ', mệt sau phiên dài' : ''}`,
  };
}
