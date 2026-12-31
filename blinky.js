// BLOONKY: Blinky for the browser.
//
// How it fits together:
//   • An invisible <textarea> receives typing, so undo, paste, word-jumps and
//     international keyboards all behave the way the browser normally does them.
//   • `Page` works out where every character goes and draws the text, flat, onto
//     an off-screen canvas.
//   • `Tube` puts that flat picture through the CRT effects with WebGL2.
//   • The menu (menu.js) and the status line are drawn onto the same flat
//     picture, so they glow and curve along with the writing.
//   • session.js has the rules for timers, goals and No Stopping mode (from the Break Through app).

(() => {
'use strict';

// ---- Looks -------------------------------------------------------------------

// Manuscript is only in the browser: a quiet page in a book font, for people who came
// to write. All its presets start from this.
const QUIET = { from: 'Manuscript', font: 'Garamond', size: 26, glass: 0,
  curvature: 0.05, scanlineIntensity: 0.10, scanlineWidth: 1.00, glowAmount: 0.10,
  flickerIntensity: 0.04, rgbMaskIntensity: 0.00, burnInAmount: 0.10, jitterAmount: 0.00,
  backlightAmount: 0.10, chromaticAberration: 0.00, noiseAmount: 0.12, halation: 0.14,
  glowingLine: 0.00, horizontalSync: 0.00 };
const quiet = (name, day, night, help) => ({ ...QUIET, name, day, night, help });

// Same numbers as Sources/Theme.swift, except where they've been retuned since.
const THEMES = [
  // As it was in the first version: big Courier, moving, and no glass effect over it.
  { name: 'Blue Phosphor', text: '#4488FF', back: '#000510', size: 30, motion: true,
    curvature: 0.20, scanlineIntensity: 0.50, scanlineWidth: 1.00, glowAmount: 0.55,
    flickerIntensity: 0.22, rgbMaskIntensity: 0.20, burnInAmount: 0.22, jitterAmount: 0.10,
    backlightAmount: 0.10, chromaticAberration: 0.30, noiseAmount: 0.28, halation: 0.55,
    glowingLine: 0.18, horizontalSync: 0.10, glass: 0 },
  // The preset saved in the Mac app's Preferences.
  { name: 'Ishimura', text: '#2FFF91', back: '#000000', font: 'Courier', size: 24, motion: true,
    curvature: 0.2, scanlineIntensity: 0.35, scanlineWidth: 1.955, glowAmount: 0.5,
    flickerIntensity: 0.45, rgbMaskIntensity: 0.302, burnInAmount: 0.416, jitterAmount: 0.6,
    backlightAmount: 0.2, chromaticAberration: 0.842, noiseAmount: 0.75, halation: 0.4,
    glowingLine: 0.071, horizontalSync: 0.137, glass: 0.6, tape: 0.55, degrade: 0.35 },
  { name: 'Nostromo', text: '#2fff91', back: '#000000',
    curvature: 0.18, scanlineIntensity: 0.45, scanlineWidth: 1.00, glowAmount: 0.40,
    flickerIntensity: 0.28, rgbMaskIntensity: 0.00, burnInAmount: 0.18, jitterAmount: 0.10,
    backlightAmount: 0.00, chromaticAberration: 0.00, noiseAmount: 0.30, halation: 0.35,
    glowingLine: 0.22, horizontalSync: 0.15, glass: 0.3 },
  { name: 'Burnt Amber', text: '#FF7700', back: '#0a0300',
    curvature: 0.25, scanlineIntensity: 0.50, scanlineWidth: 1.20, glowAmount: 0.50,
    flickerIntensity: 0.34, rgbMaskIntensity: 0.18, burnInAmount: 0.55, jitterAmount: 0.20,
    backlightAmount: 0.15, chromaticAberration: 0.40, noiseAmount: 0.45, halation: 0.70,
    glowingLine: 0.32, horizontalSync: 0.25 },
  { name: 'White Phosphor', text: '#E8E8D0', back: '#050505',
    curvature: 0.20, scanlineIntensity: 0.55, scanlineWidth: 1.00, glowAmount: 0.40,
    flickerIntensity: 0.22, rgbMaskIntensity: 0.20, burnInAmount: 0.18, jitterAmount: 0.10,
    backlightAmount: 0.05, chromaticAberration: 0.25, noiseAmount: 0.28, halation: 0.40,
    glowingLine: 0.18, horizontalSync: 0.10 },
  { name: 'Commodore 64', text: '#7B71F7', back: '#3A2AC8',
    curvature: 0.22, scanlineIntensity: 0.30, scanlineWidth: 1.50, glowAmount: 0.30,
    flickerIntensity: 0.12, rgbMaskIntensity: 0.15, burnInAmount: 0.12, jitterAmount: 0.06,
    backlightAmount: 0.05, chromaticAberration: 0.15, noiseAmount: 0.20, halation: 0.30,
    glowingLine: 0.10, horizontalSync: 0.06 },
  { name: 'Green Phosphor', text: '#33FF33', back: '#0a0a0a',
    curvature: 0.22, scanlineIntensity: 0.55, scanlineWidth: 1.00, glowAmount: 0.55,
    flickerIntensity: 0.24, rgbMaskIntensity: 0.25, burnInAmount: 0.25, jitterAmount: 0.10,
    backlightAmount: 0.10, chromaticAberration: 0.30, noiseAmount: 0.30, halation: 0.55,
    glowingLine: 0.20, horizontalSync: 0.10 },
  { name: 'VT100', text: '#AAFFAA', back: '#001A00',
    curvature: 0.20, scanlineIntensity: 0.55, scanlineWidth: 1.00, glowAmount: 0.45,
    flickerIntensity: 0.22, rgbMaskIntensity: 0.20, burnInAmount: 0.28, jitterAmount: 0.10,
    backlightAmount: 0.05, chromaticAberration: 0.25, noiseAmount: 0.30, halation: 0.50,
    glowingLine: 0.20, horizontalSync: 0.12 },
  { name: 'Amber', text: '#FFB000', back: '#0a0500',
    curvature: 0.22, scanlineIntensity: 0.55, scanlineWidth: 1.00, glowAmount: 0.50,
    flickerIntensity: 0.22, rgbMaskIntensity: 0.18, burnInAmount: 0.28, jitterAmount: 0.10,
    backlightAmount: 0.10, chromaticAberration: 0.20, noiseAmount: 0.30, halation: 0.65,
    glowingLine: 0.22, horizontalSync: 0.12 },
  { name: 'CGA Cyan', text: '#55FFFF', back: '#000000',
    curvature: 0.20, scanlineIntensity: 0.50, scanlineWidth: 1.00, glowAmount: 0.45,
    flickerIntensity: 0.20, rgbMaskIntensity: 0.18, burnInAmount: 0.18, jitterAmount: 0.08,
    backlightAmount: 0.05, chromaticAberration: 0.25, noiseAmount: 0.28, halation: 0.55,
    glowingLine: 0.15, horizontalSync: 0.08 },
  { name: 'Dark Room', text: '#FF3333', back: '#050000',
    curvature: 0.25, scanlineIntensity: 0.50, scanlineWidth: 1.20, glowAmount: 0.55,
    flickerIntensity: 0.30, rgbMaskIntensity: 0.20, burnInAmount: 0.40, jitterAmount: 0.15,
    backlightAmount: 0.12, chromaticAberration: 0.40, noiseAmount: 0.40, halation: 0.70,
    glowingLine: 0.28, horizontalSync: 0.18 },
  // Manuscript's colors, from Break Through: near-neutral text at 7:1 contrast or
  // better. [page, text, cursor] by day, then by night.
  quiet('PARCHMENT', ['#f6f1e7', '#2a2319', '#b24f25'], ['#1a1510', '#d7cfbe', '#c8823e'], 'Warm cream paper, or candlelit brown.'),
  quiet('OCEAN', ['#e7f2fa', '#1b2531', '#a55725'], ['#13212b', '#c7d2df', '#ca904c'], 'Pale blue, or deep blue-gray. Copper cursor.'),
  quiet('FLORA', ['#eaf3e8', '#1f261d', '#9f5b27'], ['#141f16', '#ccd4c5', '#cc8a50'], 'Soft leaf green, or forest. Earthy orange cursor.'),
  quiet('INK', ['#f0f0f0', '#181818', '#6c6c6c'], ['#0f0f0f', '#d7d7d7', '#8d8d8d'], 'Plain grays, nothing else.'),
  quiet('MERIDIAN', ['#ede1cf', '#211511', '#a4462d'], ['#1e1110', '#d9c7b7', '#db744b'], 'Bone and dried blood, or embers. Red cursor.'),
  quiet('VOID', ['#dadee5', '#151b24', '#285faf'], ['#13141f', '#c8d2de', '#5d95d2'], 'Overcast slate, or indigo. Blue cursor.'),
  // Two looks made from Manuscript, kept as they were saved. `other` is each one's
  // opposite, for when the page is flipped between light and dark.
  { name: 'FEZ', from: 'Manuscript', text: '#211511', back: '#ede1cf', cursor: '#a4462d', font: 'Garamond', size: 26, centered: true, motion: true,
    other: { text: '#d9c7b7', back: '#1e1110', cursor: '#db744b' },
    curvature: 0.10, scanlineIntensity: 0.40, scanlineWidth: 1.00, glowAmount: 0.50,
    flickerIntensity: 0.05, rgbMaskIntensity: 0.00, burnInAmount: 0.08, jitterAmount: 0.10,
    backlightAmount: 0.20, chromaticAberration: 0.00, noiseAmount: 0.25, halation: 0.45,
    glowingLine: 0.00, horizontalSync: 0.00, glass: 0, tape: 0.25, help: 'Bone paper under heavy scanlines, on a soft tape.' },
  { name: 'LIGHTHOUSE', from: 'Manuscript', text: '#ffffff', back: '#0d0c0c', cursor: '#8d8d8d', font: 'Garamond', size: 26, centered: true, motion: true,
    other: { text: '#0d0c0c', back: '#f6f5f3', cursor: '#6c6c6c' },
    curvature: 0.10, scanlineIntensity: 0.10, scanlineWidth: 1.00, glowAmount: 0.25,
    flickerIntensity: 0.05, rgbMaskIntensity: 0.00, burnInAmount: 0.07, jitterAmount: 0.05,
    backlightAmount: 0.05, chromaticAberration: 0.00, noiseAmount: 0.20, halation: 0.25,
    glowingLine: 0.00, horizontalSync: 0.00, glass: 0, tape: 0, help: 'White on black, with a little light around it.' },
];

// How much the glass itself shows. 0.5 is the strength it was designed at.
for (const theme of THEMES) {
  theme.id = theme.name;   // saved looks have ids of their own, so names can match
  theme.glass ??= 0.5;
  theme.tape ??= 0;
  theme.font ??= 'Courier';
  theme.size ??= 20;
  // A theme can switch Motion on, but not for someone whose computer is set to reduce it.
  if (matchMedia('(prefers-reduced-motion: reduce)').matches) delete theme.motion;
}

// The Picture menu: label, setting, lowest, highest, what it does.
const SLIDERS = [
  ['GLOW', 'glowAmount', 0, 1, 'The bright haze hugging each letter.'],
  ['HALO', 'halation', 0, 1, 'The wide, soft light around your writing.'],
  ['BACKLIGHT', 'backlightAmount', 0, 1, 'A faint light over the whole screen.'],
  ['SCANLINES', 'scanlineIntensity', 0, 1, 'How dark the lines across the screen are.'],
  ['CURVE', 'curvature', 0, 0.4, 'How rounded the glass is.'],
  ['GLASS', 'glass', 0, 1, 'Dust, a reflection, and light from your words.'],
  ['GRAIN', 'noiseAmount', 0, 1, 'Dust and static in the picture.'],
  ['FLICKER', 'flickerIntensity', 0, 1, 'Unsteady power. Needs Motion switched on.'],
  ['JITTER', 'jitterAmount', 0, 1, 'Lines slipping sideways. Needs Motion switched on.'],
  ['TAPE', 'tape', 0, 1, 'Plays it all off a worn VHS tape. With Motion on, it wavers.'],
  ['DEGRADE', 'degrade', 0, 1, 'An aging tube: burn-in, drift and color fringes.'],
];
// What Degrade controls, and how bad each one can get.
const WEAR = { burnInAmount: 1, horizontalSync: 0.8, glowingLine: 0.7, chromaticAberration: 1, rgbMaskIntensity: 0.8 };

const STEPS = {
  time: [1, 3, 5, 10, 15, 20, 25, 30, 45, 60, 90, 120, 180],
  words: [50, 100, 250, 500, 750, 1000, 1500, 1667, 2000, 3000, 5000],
  characters: [140, 280, 500, 1000, 2000, 3000, 5000, 10000, 20000],
};
const GRACES = [3, 5, 8, 12];

const FONTS = [
  { name: 'Courier', size: 20, css: '"Courier", "Courier New"' },
  { name: 'VT323', size: 22 },
  { name: 'Share Tech Mono', size: 18 },
  { name: 'Press Start 2P', size: 12, leading: 1.6 },   // its letters fill the whole line
  // Letters of different widths, kept to a book-sized column with a slim cursor.
  { name: 'Garamond', size: 26, leading: 1.1, css: '"Cormorant Garamond", Garamond, Georgia, serif', book: true, columns: 64 },
  { name: 'Lora', size: 20, weight: 500, css: '"Lora", Georgia, serif', book: true, columns: 64 },
  { name: 'Literata', size: 20, weight: 500, css: '"Literata", Georgia, serif', book: true, columns: 64 },
  { name: 'Fanwood', size: 24, css: '"Fanwood", Georgia, serif', book: true, columns: 64 },
];

const INCH = 96;   // what browsers call an inch; close to a real one on most screens
/** The widest side margin that still leaves a column to write in. */
const mostMargin = () => Math.max(0, Math.floor((window.innerWidth * (settings.frame ? 0.88 : 1) - Math.max(260, settings.size * 9)) / INCH) / 2);

/** The side margins until someone picks their own: 6.5 inches on a big screen, and
    the same share of a smaller one. Phones need the whole width. */
const usualMargin = () => window.innerWidth < 700 ? 0 : Math.min(6.5, Math.floor(window.innerWidth * 0.26 / INCH * 2) / 2);
/** The side margins in use, in inches. 0 leaves it to the font. */
const sideMargin = () => Math.min(settings.margin ?? usualMargin(), mostMargin());

const WELCOME = 'Welcome to BLOONKY.\n\nA distraction-free CRT writing app.\n\nStart typing...';
const CURSOR_BLINK_HZ = 0.46;
// Film cadence. Grain, flicker and jitter change 24 times a second; any faster
// and the eye averages them into a smooth, digital-looking picture.
const FPS = 24;

const settings = {
  theme: THEMES[0], font: FONTS[0], size: FONTS[0].size,
  centered: true, typewriter: true, frame: false,
  motion: false, focus: true, volume: 0, readout: true,
  margin: null,   // inches on each side, 0 to leave it to the font, or null for usualMargin
  night: true,   // which side of Manuscript's own presets is showing
  lastOf: {},   // what was on last: crt and book, and in each the last preset and the last of their own
  // Presets and saved looks never change. Changing one starts an unsaved look, and there's
  // room for one of those in each mode. A few things aren't part of the look itself:
  drafts: {},   // crt and book → the unsaved look
  sizes: {},    // theme id → a text size picked for it
  flips: {},    // theme id → true when its page has been flipped between light and dark
  plan: { danger: false, goal: 'time', time: 15, words: 500, characters: 2000, countUp: false, grace: 5, paste: false, strict: false },
  background: 'off', backgroundLevel: 0.4,   // noise to write to
  autocorrect: false,
};

// How much bigger the tube is than the window. With the monitor frame off, the
// glass is just large enough for its corners to meet the window's corners.
const overscan = () => settings.frame ? 1 : 1 + settings.theme.curvature;

// Shown inside someone else's page.
const embedded = window.self !== window.top;

const $ = id => document.getElementById(id);
const screen = $('screen'), ink = $('ink');
const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));
const rgba = hex => [1, 3, 5].map(i => parseInt(hex.slice(i, i + 2), 16) / 255).concat(1);

const fontCSS = (font, size) => `${font.weight || 400} ${size}px ${font.css || `"${font.name}"`}, monospace`;

// ---- Page: text layout and flat drawing ----------------------------------------

const splitter = window.Intl && Intl.Segmenter ? new Intl.Segmenter() : null;

class Page {
  constructor() {
    this.canvas = document.createElement('canvas');
    this.ctx = this.canvas.getContext('2d', { alpha: false });
    this.width = this.height = this.scale = 1;
    this.scroll = 0;
    this.cache = new Map();   // paragraph text → its wrapped lines
    this.lines = [];
    this.text = '';
    this.faded = false;       // the writing sits back behind a menu that covers it
    this.slideX = this.slideY = 0;   // or moves out of its way
  }

  resize(width, height, scale) {
    this.width = width; this.height = height; this.scale = scale;
    this.canvas.width = Math.max(1, Math.round(width * scale));
    this.canvas.height = Math.max(1, Math.round(height * scale));
    this.measure();
  }

  /** Font or window changed: re-measure and forget every cached line break. */
  measure() {
    const c = this.ctx;
    this.fontCSS = fontCSS(settings.font, settings.size);
    c.font = this.fontCSS;
    const m = c.measureText('M');
    this.cell = settings.font.book ? c.measureText('n').width : m.width;
    const above = m.fontBoundingBoxAscent ?? settings.size * 0.8, natural = above + (m.fontBoundingBoxDescent ?? settings.size * 0.25);   // older Firefox can't say
    this.lineHeight = Math.ceil(natural * (settings.font.leading || 1));
    this.ascent = above + (this.lineHeight - natural) / 2;
    // The part of each side that curves out of view, plus a comfortable margin.
    const hidden = settings.frame ? 0 : (1 - (1 + settings.theme.curvature / 2) / overscan()) / 2;
    this.padX = this.width * hidden + Math.min(80, this.width * 0.1);
    if (sideMargin()) {   // as asked for, but always leaving room to write
      this.padX = Math.max(this.width * hidden + sideMargin() * INCH, this.width * hidden + 8);
    } else if (settings.font.columns) {
      const sample = 'the quick brown fox jumps over the lazy dog ', column = c.measureText(sample).width / sample.length * settings.font.columns;
      this.padX = Math.max(this.padX, (this.width - column) / 2);
    }
    // Typewriter mode needs room for the first and last lines to sit mid-screen.
    this.padY = settings.typewriter ? this.height / 2 : this.height * hidden + Math.min(60, this.height * 0.12);
    this.widths = new Map();
    this.cache.clear();
  }

  widthOf(piece) {
    if (piece === '\t') return this.cell * 4;
    let w = this.widths.get(piece);
    if (w === undefined) this.widths.set(piece, w = this.ctx.measureText(piece).width);
    return w;
  }

  /** How far to move on after a letter in a book font. Some pairs tuck together,
      but not the ones a font would join into a single shape: we draw letters one by one. */
  advance(piece, next) {
    const w = this.widthOf(piece);
    if (!next || piece === '\t' || next === '\t' || piece === 'f' || (piece === 'T' && next === 'h')) return w;
    const tuck = this.widthOf(piece + next) - this.widthOf(next) - w;
    return Math.abs(tuck) < settings.size * 0.2 ? w + tuck : w;
  }

  /** Break one paragraph into lines. Offsets are relative to the paragraph. */
  wrap(para) {
    const starts = [], widths = [];
    if (/^[\x20-\x7e]*$/.test(para)) {
      for (let i = 0; i < para.length; i++) {
        starts.push(i);
        widths.push(settings.font.book ? this.advance(para[i], para[i + 1]) : this.cell);
      }
    } else if (splitter) {
      for (const s of splitter.segment(para)) { starts.push(s.index); widths.push(this.widthOf(s.segment)); }
    } else {
      let i = 0;
      for (const ch of para) { starts.push(i); widths.push(this.widthOf(ch)); i += ch.length; }
    }
    const n = starts.length, room = Math.max(this.cell, this.width - this.padX * 2);
    const lines = [];
    const push = (from, to, wrapped) => {
      let visible = to;   // spaces at a line break hang off the end
      if (wrapped) while (visible > from && para[starts[visible - 1]] === ' ') visible--;
      let w = 0;
      for (let k = from; k < visible; k++) w += widths[k];
      lines.push({ start: from < n ? starts[from] : para.length, end: to < n ? starts[to] : para.length,
                   width: w, wrapped, starts: starts.slice(from, to), widths: widths.slice(from, to) });
    };
    let from = 0, x = 0, breakAt = -1;
    for (let k = 0; k < n; k++) {
      const space = para[starts[k]] === ' ' || para[starts[k]] === '\t';
      if (!space && k > from && x + widths[k] > room + 0.01) {
        const to = breakAt > from ? breakAt : k;
        push(from, to, true);
        from = to; breakAt = -1; x = 0;
        for (let j = from; j < k; j++) x += widths[j];
      }
      x += widths[k];
      if (space) breakAt = k + 1;
    }
    push(from, n, false);
    return lines;
  }

  layout(text) {
    this.ctx.font = this.fontCSS;   // the menu shares this canvas and measures in its own size
    this.text = text;
    this.lines = [];
    const kept = new Map();
    let base = 0;
    for (const para of text.split('\n')) {
      const wrapped = kept.get(para) || this.cache.get(para) || this.wrap(para);
      kept.set(para, wrapped);
      for (const l of wrapped) this.lines.push({ base, l, start: base + l.start, end: base + l.end });
      base += para.length + 1;
    }
    this.cache = kept;
    this.scrollTo(this.scroll);
  }

  get maxScroll() {
    return Math.max(0, this.padY * 2 + this.lines.length * this.lineHeight - this.height);
  }
  scrollTo(y) {
    const to = clamp(y, 0, this.maxScroll), moved = to !== this.scroll;
    this.scroll = to;
    return moved;
  }

  lineAt(index) {
    let lo = 0, hi = this.lines.length - 1;
    while (lo < hi) { const mid = (lo + hi + 1) >> 1; if (this.lines[mid].start <= index) lo = mid; else hi = mid - 1; }
    return lo;
  }
  left(line) {
    return this.padX + this.slideX + (settings.centered ? (this.width - this.padX * 2 - line.l.width) / 2 : 0);
  }
  top(n) { return this.padY + this.slideY + n * this.lineHeight - this.scroll; }
  /** The width of the widest line in view. */
  widest() {
    let most = 0;
    for (let n = Math.max(0, this.lineAt(this.indexAt(0, 0))); n < this.lines.length && this.top(n) < this.height; n++) most = Math.max(most, this.lines[n].l.width);
    return most;
  }

  /** A copy of part of the picture, and putting it back, see-through. */
  cutOut({ x, y, w, h }) {
    const canvas = document.createElement('canvas'), k = this.scale;
    x -= 3; y -= 3; w += 6; h += 6;
    canvas.width = Math.ceil(w * k); canvas.height = Math.ceil(h * k);
    canvas.getContext('2d').drawImage(this.canvas, -Math.round(x * k), -Math.round(y * k));
    return { canvas, x: Math.round(x * k) / k, y: Math.round(y * k) / k };
  }
  paste({ canvas, x, y }, alpha) {
    const c = this.ctx;
    c.save(); c.globalAlpha = alpha;
    c.drawImage(canvas, x, y, canvas.width / this.scale, canvas.height / this.scale);
    c.restore();
  }

  /** Move the writing into the `clear` space beside or above the menu, keeping the
      line at `index` in view. No space: back to where it belongs. Returns whether it moved. */
  makeRoom(clear, index) {
    const wasX = this.slideX, wasY = this.slideY;
    this.slideX = this.slideY = 0;
    if (clear && clear.beside) {
      const wide = this.widest(), left = settings.centered ? (this.width - wide) / 2 : this.padX;
      this.slideX = clear.x - left;
      // Too wide to fit: centered lines tuck under the menu rather than run off the glass.
      if (settings.centered) this.slideX -= Math.max(0, wide - clear.width);
    } else if (clear) {
      const middle = this.top(this.lineAt(index)) + this.lineHeight / 2;
      this.slideY = Math.min(0, clear.y + clear.height / 2 - middle);
    }
    return this.slideX !== wasX || this.slideY !== wasY;
  }

  /** Screen x of a character position within its line. */
  xOf(line, index) {
    let x = this.left(line);
    const { starts, widths } = line.l;
    for (let k = 0; k < starts.length && line.base + starts[k] < index; k++) x += widths[k];
    return x;
  }
  /** Closest character position to a point. */
  indexIn(n, x) {
    const line = this.lines[n], { starts, widths } = line.l;
    let at = this.left(line);
    for (let k = 0; k < starts.length; k++) {
      if (x < at + widths[k] / 2) return line.base + starts[k];
      at += widths[k];
    }
    return this.lineEnd(n);
  }
  /** End of a visual line. On a wrapped line that's before its last character's
      far edge, since the far edge belongs to the start of the next line. */
  lineEnd(n) {
    const line = this.lines[n], { starts } = line.l;
    return line.l.wrapped && starts.length ? line.base + starts[starts.length - 1] : line.end;
  }
  indexAt(x, y) {
    const n = Math.floor((y + this.scroll - this.padY - this.slideY) / this.lineHeight);
    if (n < 0) return 0;
    if (n >= this.lines.length) return this.text.length;
    return this.indexIn(n, x);
  }

  caret(index) {
    const n = this.lineAt(index);
    return { line: n, x: this.xOf(this.lines[n], index), y: this.top(n) };
  }
  reveal(index) {
    const y = this.padY + this.lineAt(index) * this.lineHeight;
    if (settings.typewriter) return this.scrollTo(y + (this.lineHeight - this.height) / 2);
    if (y < this.scroll + this.padY) return this.scrollTo(y - this.padY);
    if (y + this.lineHeight > this.scroll + this.height - this.padY)
      return this.scrollTo(y + this.lineHeight + this.padY - this.height);
    return false;
  }

  /** `focus`: the position whose paragraph stays lit while the rest dims, or null. */
  draw(selStart, selEnd, focus) {
    const c = this.ctx, { text, back } = settings.theme;
    c.setTransform(this.scale, 0, 0, this.scale, 0, 0);
    c.font = this.fontCSS;
    c.textBaseline = 'alphabetic';
    c.fillStyle = back;
    c.fillRect(0, 0, this.width, this.height);

    const first = clamp(Math.floor((this.scroll - this.padY - this.slideY) / this.lineHeight), 0, this.lines.length);
    const last = Math.min(this.lines.length, Math.ceil((this.scroll - this.padY - this.slideY + this.height) / this.lineHeight));
    const lit = focus === null ? null : this.lines[this.lineAt(focus)].base;
    for (let n = first; n < last; n++) {
      const line = this.lines[n], y = this.top(n);
      c.fillStyle = text;
      c.globalAlpha = this.faded ? 0.22 : lit !== null && line.base !== lit ? 0.38 : 1;
      this.drawLine(line, y);
      const a = Math.max(selStart, line.start), b = Math.min(selEnd, line.end);
      const takesBreak = !line.l.wrapped && selStart <= line.end && selEnd > line.end;
      if (a < b || takesBreak) {
        const x = this.xOf(line, a), right = this.xOf(line, b) + (takesBreak ? this.cell / 2 : 0);
        c.globalAlpha = 0.18;   // a dim block behind the words: a bright one's glow would drown them
        c.fillRect(x, y, right - x, this.lineHeight);
      }
    }
    c.globalAlpha = 1;
  }

  /** Draws a line, or just the part of it between two positions. */
  drawLine(line, y, c = this.ctx, first = line.start, last = line.end) {
    const { starts, widths } = line.l, baseline = y + this.ascent;
    const string = this.text.slice(first, last);
    let x = this.left(line);
    if (!settings.font.book && /^[\x20-\x7e]*$/.test(string)) { c.fillText(string, first === line.start ? x : this.xOf(line, first), baseline); return; }
    for (let k = 0; k < starts.length; k++) {
      const from = line.base + starts[k];
      const to = k + 1 < starts.length ? line.base + starts[k + 1] : line.end;
      const piece = this.text.slice(from, to);
      if (piece !== '\t' && from >= first && from < last) c.fillText(piece, x, baseline);
      x += widths[k];
    }
  }

  /** A picture of the words between two positions, as they are on screen now, for
      burn-in: { canvas, x, y, width, height }, or null if none are in view. */
  ghost(from, to) {
    const parts = [], edge = settings.size * 0.4;
    let left = Infinity, right = -Infinity;
    for (let n = Math.max(0, this.lineAt(from)); n < this.lines.length && this.lines[n].start < to; n++) {
      const line = this.lines[n], y = this.top(n), a = Math.max(from, line.start), b = Math.min(to, line.end);
      if (a >= b || y + this.lineHeight < 0 || y > this.height || !this.text.slice(a, b).trim()) continue;
      parts.push([line, y, a, b]);
      left = Math.min(left, this.xOf(line, a)); right = Math.max(right, this.xOf(line, b));
    }
    if (!parts.length) return null;
    const x = left - edge, y = parts[0][1] - edge, width = right - left + edge * 2;
    const height = parts[parts.length - 1][1] + this.lineHeight + edge - y;
    const canvas = this.ghostCanvas = this.ghostCanvas || document.createElement('canvas');
    canvas.width = Math.ceil(width * this.scale); canvas.height = Math.ceil(height * this.scale);
    const c = canvas.getContext('2d', { alpha: false });
    c.setTransform(this.scale, 0, 0, this.scale, -x * this.scale, -y * this.scale);
    c.font = this.fontCSS; c.textBaseline = 'alphabetic';
    c.fillStyle = c.shadowColor = '#fff';
    c.shadowBlur = settings.size * 0.2 * this.scale;   // a little soft, like the real thing
    for (const [line, top, a, b] of parts) this.drawLine(line, top, c, a, b);
    return { canvas, x, y, width: canvas.width / this.scale, height: canvas.height / this.scale };
  }
}

// ---- Tube: the CRT -----------------------------------------------------------------

class Tube {
  constructor(canvas) {
    this.gl = canvas.getContext('webgl2', { alpha: false, antialias: false, depth: false, powerPreference: 'high-performance' });
    // The Mac app sends its colours to the screen untouched. Browsers squeeze
    // them into sRGB unless told otherwise, which dulls the phosphor.
    if (this.gl && 'drawingBufferColorSpace' in this.gl && matchMedia('(color-gamut: p3)').matches)
      this.gl.drawingBufferColorSpace = 'display-p3';
    if (this.gl) this.build();
  }

  build() {
    const gl = this.gl;
    // Half-float textures keep the glow smooth and let burn-in fade to nothing.
    this.halfFloat = !!(gl.getExtension('EXT_color_buffer_float') || gl.getExtension('EXT_color_buffer_half_float'));
    this.programs = {};
    for (const name of ['crt', 'persistence', 'downsample', 'blur']) this.programs[name] = this.program(name);
    gl.bindVertexArray(gl.createVertexArray());
    this.textTexture = this.texture();
    this.stampTexture = this.texture();
    this.noStamp();
    this.size = '';
    this.targets = [];
    this.lastTime = 0;
  }

  program(name) {
    const gl = this.gl, p = gl.createProgram();
    for (const [type, source] of [[gl.VERTEX_SHADER, BLINKY_SHADERS.vertex], [gl.FRAGMENT_SHADER, BLINKY_SHADERS[name]]]) {
      const s = gl.createShader(type);
      gl.shaderSource(s, source); gl.compileShader(s);
      if (!gl.getShaderParameter(s, gl.COMPILE_STATUS) && !gl.isContextLost())
        throw new Error(`${name} shader: ${gl.getShaderInfoLog(s)}`);
      gl.attachShader(p, s);
    }
    gl.linkProgram(p);
    if (!gl.getProgramParameter(p, gl.LINK_STATUS) && !gl.isContextLost())
      throw new Error(`${name} link: ${gl.getProgramInfoLog(p)}`);
    const uniforms = {}, count = gl.getProgramParameter(p, gl.ACTIVE_UNIFORMS) || 0;
    for (let i = 0; i < count; i++) {
      const u = gl.getActiveUniform(p, i);
      uniforms[u.name] = { at: gl.getUniformLocation(p, u.name), type: u.type };
    }
    return { p, uniforms };
  }

  texture() {
    const gl = this.gl, t = gl.createTexture();
    gl.bindTexture(gl.TEXTURE_2D, t);
    for (const [k, v] of [[gl.TEXTURE_MIN_FILTER, gl.LINEAR], [gl.TEXTURE_MAG_FILTER, gl.LINEAR],
                          [gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE], [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE]])
      gl.texParameteri(gl.TEXTURE_2D, k, v);
    return t;
  }
  target(width, height) {
    const gl = this.gl, t = this.texture(), f = gl.createFramebuffer();
    width = Math.max(1, width | 0); height = Math.max(1, height | 0);
    gl.texStorage2D(gl.TEXTURE_2D, 1, this.halfFloat ? gl.RGBA16F : gl.RGBA8, width, height);
    gl.bindFramebuffer(gl.FRAMEBUFFER, f);
    gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, t, 0);
    const made = { t, f, width, height };
    this.targets.push(made);
    return made;
  }

  /** Run one full-screen pass. `to` is a target, or null for the screen. */
  pass(name, to, textures, values) {
    const gl = this.gl, { p, uniforms } = this.programs[name];
    gl.bindFramebuffer(gl.FRAMEBUFFER, to ? to.f : null);
    gl.viewport(0, 0, to ? to.width : gl.drawingBufferWidth, to ? to.height : gl.drawingBufferHeight);
    gl.useProgram(p);
    let unit = 0;
    for (const key in textures) {
      if (!uniforms[key]) continue;
      gl.activeTexture(gl.TEXTURE0 + unit);
      gl.bindTexture(gl.TEXTURE_2D, textures[key]);
      gl.uniform1i(uniforms[key].at, unit++);
    }
    for (const key in values) {
      const u = uniforms['u_' + key];
      if (!u) continue;
      if (u.type === gl.FLOAT) gl.uniform1f(u.at, values[key]);
      else if (u.type === gl.FLOAT_VEC2) gl.uniform2fv(u.at, values[key]);
      else gl.uniform4fv(u.at, values[key]);
    }
    if (uniforms.u_flip) gl.uniform1f(uniforms.u_flip.at, to ? 0 : 1);
    gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
  }

  clearBurnIn() { this.wipe = true; }
  /** Leave a slow-fading ghost of something. `rect` is its place in the picture, 0 to 1. */
  stamp(canvas, rect) {
    const gl = this.gl;
    gl.activeTexture(gl.TEXTURE0);
    gl.bindTexture(gl.TEXTURE_2D, this.stampTexture);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, gl.RGBA, gl.UNSIGNED_BYTE, canvas);
    this.stampRect = rect;
  }
  noStamp() {
    const gl = this.gl;
    gl.bindTexture(gl.TEXTURE_2D, this.stampTexture);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, 1, 1, 0, gl.RGBA, gl.UNSIGNED_BYTE, new Uint8Array(4));
    this.stampRect = [0, 0, 0, 0];
  }

  /** New flat picture of the text: upload it and rebuild the glow. */
  setPicture(canvas, scale) {
    const gl = this.gl, w = canvas.width, h = canvas.height;
    this.pictureSize = [w, h];
    if (this.size !== `${w}x${h}`) {
      this.size = `${w}x${h}`;
      for (const t of this.targets) { gl.deleteFramebuffer(t.f); gl.deleteTexture(t.t); }
      this.targets = [];
      this.burn = [this.target(w, h), this.target(w, h)];
      this.glow = [2, 4, 8, 32, 64].map(d => ({ d, out: this.target(w / d, h / d), temp: this.target(w / d, h / d) }));
      this.wipe = true;
    }
    gl.activeTexture(gl.TEXTURE0);
    gl.bindTexture(gl.TEXTURE_2D, this.textTexture);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, gl.RGBA, gl.UNSIGNED_BYTE, canvas);

    const radius = [1.2, 3.2, 18, 80, 160];   // points: three as in MetalView.swift, then two for the light in the room
    let src = this.textTexture;
    this.glow.forEach(({ d, out, temp }, i) => {
      const sigma = Math.max(0.5, radius[i] * scale / d);
      this.pass('downsample', out, { src }, { decode: i === 0 ? 1 : 0 });
      this.pass('blur', temp, { src: out.t }, { step: [1 / out.width, 0], sigma });
      this.pass('blur', out, { src: temp.t }, { step: [0, 1 / out.height], sigma });
      src = out.t;
    });
  }

  frame(time, values) {
    const gl = this.gl;
    if (this.wipe) {
      gl.clearColor(0, 0, 0, 0);
      for (const b of this.burn) { gl.bindFramebuffer(gl.FRAMEBUFFER, b.f); gl.clear(gl.COLOR_BUFFER_BIT); }
      this.wipe = false;
    }
    values.time = time;
    values.frameStep = clamp(time - this.lastTime, 0, 0.25) * 24;
    values.resolution = this.pictureSize;   // the whole tube, including any part out of view
    this.lastTime = time;
    const [write, read] = this.burn;
    values.stampRect = this.stampRect;
    this.pass('persistence', write, { textTex: this.textTexture, prevPersist: read.t, stampTex: this.stampTexture }, values);
    if (this.stampRect[2]) this.noStamp();
    this.pass('crt', null, { tex: this.textTexture, persistTex: write.t,
      glowNear: this.glow[0].out.t, glowMid: this.glow[1].out.t, glowWide: this.glow[2].out.t, glowRoom: this.glow[4].out.t }, values);
    this.burn.reverse();
  }
}

// ---- Putting it together -------------------------------------------------------------

const tube = new Tube(screen);
if (!tube.gl) {
  screen.hidden = true;
  $('sorry').hidden = false;
  return;
}

const page = new Page();
let started = false;        // the welcome text stays until the first keystroke
let needsLayout = true, needsDraw = true;
let lastActivity = 0, degaussAt = 0;
let byMouse = false;        // the selection was last changed with the mouse
let goalX = null;           // column to aim for when moving up and down
let lastSelection = '', lastFilmFrame = -1, lastStatus = '';
let session = null;         // the writing session in progress, if any
let offAt = 0;              // when the tube was switched off by losing a session
let typed = false;          // the words changed by typing, so anything missing was deleted
let shownScroll = 0;        // where the page was scrolled to in the last picture
let pulse = 0, lastPulse = 0;   // the red pulse in No Stopping: how far through it is, in beats
let flow = 0, lastFlow = 0;     // how deep in flow the writer is: the picture warms with it
let bend = null;            // how curved the picture is right now
let fresh = [];             // letters just typed, still hot: { at, born }
let warming = { name: null, from: -9 };   // the menu on screen, and when it began to come up
let leaving = null, menuBox = null;   // a menu fading away, and where it was last drawn
let lighting = { row: null, from: -9 };   // the same for the row that's selected
let notice = null;          // { text, until } shown on the status line
let hinting = true;         // the status line shows everything, not just the count
const clock = () => performance.now() / 1000;

const calm = matchMedia('(prefers-reduced-motion: reduce)');
/** How curved the picture should be. A menu off to the side would look lopsided, so
    the curve eases off while one is open. Not in the Picture menu, where it's one of
    the settings, and never once someone has picked a curve of their own. */
const properBend = () => {
  const { theme } = settings, made = isBook(theme) ? QUIET : THEMES.find(t => t.name === theme.from);
  const picked = made && made.curvature !== theme.curvature;
  return theme.curvature * (menu.open && menu.name !== 'picture' && !picked ? 0.2 : 1);
};
/** Light pages have no dark for the glass to show up against. The same sum as in the shader. */
const glassShows = () => { const [r, g, b] = rgba(settings.theme.back); return r * 0.299 + g * 0.587 + b * 0.114 < 0.65; };
/** Flow, eased at both ends. */
const warmth = () => flow * flow * (3 - 2 * flow);
const HOT = 0.55, FRESH = 8;   // seconds a new letter takes to settle, and how many at once

const shown = () => started ? ink.value : WELCOME;
const focusEnd = () => ink.selectionDirection === 'backward' ? ink.selectionStart : ink.selectionEnd;
const anchorEnd = () => ink.selectionDirection === 'backward' ? ink.selectionEnd : ink.selectionStart;

function select(anchor, focus) {
  ink.setSelectionRange(Math.min(anchor, focus), Math.max(anchor, focus), focus < anchor ? 'backward' : 'forward');
}
function scrolled() { needsDraw = true; }

/** Keep track of letters just typed. Pasting doesn't count. */
function heat(old, next) {
  let from = 0, end = old.length, over = next.length;
  while (from < end && from < over && old[from] === next[from]) from++;
  while (end > from && over > from && old[end - 1] === next[over - 1]) { end--; over--; }
  fresh = fresh.filter(f => f.at < from || f.at >= end).map(f => f.at < from ? f : { ...f, at: f.at + over - end });
  if (over - from <= 2) for (let at = from; at < over; at++) fresh.push({ at, born: clock() });
  fresh = fresh.slice(-FRESH);
}
/** Where those letters are now, for the shader. */
function hotSpots(now) {
  const spots = new Float32Array(FRESH * 4);
  if (isBook(settings.theme)) return spots;   // ink doesn't glow
  fresh = fresh.filter(f => now - f.born < HOT && f.at < page.text.length);
  fresh.forEach(({ at, born }, i) => {
    const { line, x, y } = page.caret(at), half = (page.xOf(page.lines[line], at + 1) - x) / 2;
    spots.set([x + half, y + page.lineHeight / 2, half, (1 - (now - born) / HOT) ** 2], i * 4);
  });
  // Moving through a menu lights up each row in the same way, more gently.
  const age = (now - lighting.from) / 0.4, b = menu.box;
  if (menu.open && b && age < 1) {
    const n = menu.at - menu.top;
    if (n >= 0 && n < b.count) spots.set([b.x + b.w / 2, b.rowsY + (n + 0.5) * b.rowH, b.w / 2 - b.pad, 0.6 * (1 - age) ** 2], (FRESH - 1) * 4);
  }
  return spots;
}

/** Lay the page out again. Anything just deleted leaves its ghost on the glass. */
function relayout() {
  const next = shown(), old = page.text;
  if (old !== next) { if (typed) heat(old, next); else fresh = []; }
  if (typed && settings.theme.burnInAmount > 0) {
    let from = 0, end = old.length, over = next.length;
    while (from < end && from < over && old[from] === next[from]) from++;
    while (end > from && over > from && old[end - 1] === next[over - 1]) { end--; over--; }
    const g = end > from && page.lines.length ? page.ghost(from, end) : null;
    if (g) tube.stamp(g.canvas, [g.x / page.width, (g.y + page.scroll - shownScroll) / page.height, g.width / page.width, g.height / page.height]);
  }
  typed = false;
  page.layout(next);
  needsLayout = false; needsDraw = true;
}

function resize() {
  const scale = Math.min(window.devicePixelRatio || 1, 2);
  const w = window.innerWidth, h = window.innerHeight;
  page.resize(w * overscan(), h * overscan(), scale);
  screen.width = Math.round(w * scale); screen.height = Math.round(h * scale);
  needsLayout = needsDraw = true;
  lastSelection = '';
}

function restyle() {
  saveLook();
  resize();   // the tube's size depends on the theme's curve
  tube.clearBurnIn();
}

/** The clock rules run here and on a slow timer, since a hidden tab stops drawing. */
function sessionTick() {
  if (!session) return;
  const now = clock(), was = session.state, state = session.tick(now);
  if (state === was) return;
  if (state === 'done') review = finishSession('done');   // shown at the next pause, so it never lands mid-sentence
  if (state === 'lost') loseSession();
  if (review && menu.name === 'current') menu.show('done');
}
setInterval(sessionTick, 500);

function tick() {
  requestAnimationFrame(tick);
  sessionTick();
  if (tube.gl.isContextLost()) return;
  const now = clock();
  if (review && !menu.open && !drag && !composing && now - lastActivity > 2 && (!embedded || document.hasFocus())) showReview();
  if (offAt && now - offAt > 1.7) {
    offAt = 0;
    needsLayout = true; lastSelection = '';
    tube.clearBurnIn();
    menu.show('lost');
  }

  // While the tube is switching off, the last picture stays as it was.
  if (!offAt && needsLayout) relayout();

  // The selection can change without an event we can rely on (undo, word-jumps,
  // Select All from a menu), so compare it every frame.
  const from = started ? ink.selectionStart : page.text.length;
  const to = started ? ink.selectionEnd : page.text.length;
  const at = started ? focusEnd() : page.text.length;
  const selection = `${from},${to},${at}`;
  if (!offAt && selection !== lastSelection) {
    lastSelection = selection;
    lastActivity = now;
    needsDraw = true;
    // In typewriter mode a click leaves the page where it is, or the text would
    // slide out from under a double-click or drag. The next key re-centres it.
    if (!(byMouse && settings.typewriter) && page.reveal(at)) scrolled();
  }
  if (notice && now > notice.until) notice = null;
  // Flow comes up over several seconds, so it's felt before it's noticed.
  flow = clamp(flow + Math.min(0.1, now - lastFlow) / (session && session.flowing(now) ? 6 : -2), 0, 1);
  lastFlow = now;
  const status = JSON.stringify(statusLine(now));
  if (!offAt && status !== lastStatus) { lastStatus = status; needsDraw = true; }

  // The curve and the menu ease in smoothly, whatever the film is doing. For people
  // who ask for less motion the curve just switches; the menu only fades, so it stays.
  const proper = properBend(), passed = Math.min(0.1, now - lastPulse);
  if (bend === null || calm.matches || Math.abs(proper - bend) < 0.0005) bend = proper; else bend += (proper - bend) * (1 - Math.exp(-passed * 12));
  // A closed menu fades away over the page. The flat picture still shows it, so keep that part.
  if (menu.open) leaving = null; else if (warming.name && menuBox && !offAt) leaving = { ...page.cutOut(menuBox), from: now };
  if (leaving) { needsDraw = true; if (now - leaving.from > 0.5) leaving = null; }
  if (menu.name !== warming.name) { warming = { name: menu.name, from: now }; lighting = { row: menu.at, from: -9 }; }
  if (menu.at !== lighting.row) lighting = { row: menu.at, from: now };
  const warm = menu.open ? Math.min(1, (now - warming.from) / 0.45) : 1, moving = bend !== proper || warm < 1 || !!leaving;

  // Typing shows at once; everything else waits for the next film frame.
  const filmFrame = Math.floor(now * FPS);
  if (!(needsDraw && !offAt) && !moving && filmFrame === lastFilmFrame) return;
  lastFilmFrame = filmFrame;

  if (needsDraw && !offAt) {
    const menuFont = size => fontCSS(settings.font, size);
    const clear = menu.open ? menu.place(page.ctx, view(), menuFont, touch, page.widest()) : null;
    if (page.makeRoom(clear, Math.min(at, page.text.length))) tube.clearBurnIn();
    page.faded = menu.open && !clear;
    page.draw(from, to, settings.focus && started && !page.faded ? at : null);
    drawStatus(page.ctx, now);
    if (leaving) page.paste(leaving, (1 - clamp((now - leaving.from) / 0.5, 0, 1)) ** 1.5);
    if (menu.open) menu.draw(page.ctx, clearColors(), menuFont, touch, escWorks() ? '' : slashKey);
    tube.setPicture(page.canvas, page.scale);
    menuBox = menu.box;
    needsDraw = false;
  }

  const caret = page.caret(Math.min(at, page.text.length));
  const inkX = caret.x - (page.width - window.innerWidth) / 2, inkY = caret.y - (page.height - window.innerHeight) / 2;
  ink.style.transform = `translate(${clamp(inkX, 0, window.innerWidth - 4)}px, ${clamp(inkY, 0, window.innerHeight - 30)}px)`;

  const t = settings.theme, still = !settings.motion, busy = menu.open || offAt > 0;
  const off = offAt ? clamp((now - offAt) / 1.0, 0, 1) : 0;
  // No Stopping: too long a pause makes the picture pulse deep red, faster and deeper as
  // time runs out. It stays under three beats a second: quicker red flashing can
  // set off seizures.
  const panic = session ? session.urgency(now) : 0;
  pulse = panic ? pulse + Math.min(0.1, now - lastPulse) * (still ? 0.45 + 0.9 * panic : 0.5 + 2.0 * panic * panic) : 0;
  lastPulse = now;
  // Each beat comes up quickly and dies away slowly, like phosphor.
  const at0 = pulse % 1, rise = Math.min(1, at0 / 0.28);
  const beat = at0 < 0.28 ? 0.08 + 0.92 * rise * rise * (3 - 2 * rise) : Math.exp(-(at0 - 0.28) * 3.5);
  const alarm = offAt ? 1 - off : Math.min(1, panic * 8) * (panic * 0.3 + beat * (0.4 + panic * 0.3));
  tube.frame(filmFrame / FPS, {
    ...t, cursorColor: rgba(t.cursor || t.text),
    textColor: rgba(t.text), backgroundColor: rgba(t.back),
    glowAmount: t.glowAmount + alarm * 0.7 + warmth() * 0.12, halation: t.halation + alarm * 2.2 + warmth() * 0.3,
    backlightAmount: t.backlightAmount + warmth() * 0.1, flow: warmth(),
    flickerIntensity: still ? 0 : t.flickerIntensity,
    jitterAmount: still ? 0 : t.jitterAmount,
    glowingLine: still ? 0 : t.glowingLine,
    horizontalSync: still ? 0 : t.horizontalSync,
    bend, glass: t.glass * 2 * (1 - Math.min(1, off * 5)),
    tapeTime: still ? 0 : filmFrame / FPS, writing: [(caret.y + page.lineHeight / 2) / page.height, page.lineHeight / page.height],
    'fresh[0]': hotSpots(now), freshHeight: page.lineHeight,
    menuWarm: warm, menuRect: menu.box ? [menu.box.x / page.width, menu.box.y / page.height, menu.box.w / page.width, menu.box.h / page.height] : [0, 0, 0, 0],
    alarm, drift: still ? 0 : alarm * 0.004,
    shift: [0, (page.scroll - shownScroll) / page.height],
    collapse: still ? 0 : off,   // without motion the picture simply cuts out
    cursorRect: from === to && !busy ? [caret.x / page.width, caret.y / page.height,
                                        page.cell / page.width, page.lineHeight / page.height] : [0, 0, 0, 0],
    cursorStyle: settings.font.book ? 2 : 0, cursorVisible: 1,
    cursorBlinkRate: now - lastActivity < 0.5 ? 0 : CURSOR_BLINK_HZ,   // solid while typing
    focusRect: [0, 0, 0, 0],   // the Mac app dims here; this version does it in Page.draw, glow and all
    pixelScale: page.scale, bezel: settings.frame ? 1 : 0, overscan: overscan(),
    degaussTime: degaussAt,
  });
  shownScroll = page.scroll;
}

// ---- Status line ----

const touch = matchMedia('(pointer: coarse)').matches;
const mac = /Mac|iP(hone|ad)/.test(navigator.platform);
const slashKey = mac ? 'CMD+/' : 'CTRL+/';
// In full screen, browsers keep Esc for leaving it. Chrome and Edge will hand it
// over if asked (holding it down still leaves); elsewhere there are other keys.
let escOurs = false;
const escWorks = () => !document.fullscreenElement || escOurs;
document.addEventListener('fullscreenchange', async () => {
  escOurs = false; needsDraw = true;
  const keys = navigator.keyboard;
  if (!keys || !keys.lock) return;
  if (!document.fullscreenElement) { keys.unlock(); return; }
  try { await keys.lock(['Escape']); escOurs = !!document.fullscreenElement; } catch { /* the other keys still work */ }
  needsDraw = true;
});
let menuButton = null, aboutButton = null, counted = { text: null, words: 0 };

/** The part of the flat picture that's in view, above any on-screen keyboard. */
function view() {
  const vv = window.visualViewport, bottom = vv && vv.scale < 1.05 ? Math.min(window.innerHeight, vv.offsetTop + vv.height) : window.innerHeight;
  const shrink = settings.frame ? 0.88 : 1, w = window.innerWidth * shrink, h = bottom - window.innerHeight * (1 - shrink);
  return { x: (page.width - w) / 2, y: (page.height - window.innerHeight * shrink) / 2, width: w, height: h,
           bulge: settings.frame ? 0 : w * properBend() * 0.2 };   // how far the glass draws the sides inward
}

function pageWords() {
  const text = started ? ink.value : '';
  if (counted.text !== text) counted = { text, words: countWords(text) };
  return counted.words;
}

function statusLine(now) {
  const warning = session ? session.warning(now) : null;
  const glow = Math.round(warmth() * 60) / 60, count = session && (settings.readout || hinting || menu.open) ? session.readout(now) : '';
  if (!hinting && started && !saveFailed) return { warning, notice: notice && notice.text, count, flow: count ? glow : 0 };
  const words = pageWords();
  return {
    warning, notice: notice && notice.text,
    menu: touch ? 'MENU' : `${escWorks() ? 'ESC' : slashKey}: MENU`,
    flow: settings.readout ? glow : 0,
    about: !session && (hinting || !started),
    count: count || (started ? `${words} ${words === 1 ? 'WORD' : 'WORDS'}` : ''),
    saved: saveFailed ? 'NOT SAVED! USE DOWNLOAD' : atRisk() ? 'NOT SAVED YET' : !started ? 'SAVES IN THIS BROWSER' : unsaved ? '' : 'SAVED',
  };
}

function drawStatus(c, now) {
  const s = statusLine(now), { text, back } = clearColors(), v = view();
  menuButton = aboutButton = null;
  c.save();
  c.textBaseline = 'middle'; c.textAlign = 'left';
  c.font = fontCSS(settings.font, 100);
  const ratio = c.measureText('ABCDEFGHIJKLMNOPQRSTUVWXYZ').width / 2600, natural = Math.min(22, 10.8 / ratio);
  // Drawn as a key, so it reads as something to press. Returns where it can be pressed.
  const key = (label, at, y, width, size) => {
    const cell = size * ratio, h = size * 1.7, tall = Math.max(h, touch ? 44 : 0);
    c.strokeStyle = c.fillStyle = text; c.lineWidth = Math.max(1.2, size / 13);
    c.strokeRect(at - cell * 0.7, y - h * 0.42, width + cell * 1.4, h * 0.84);
    c.fillText(label, at, y);
    return { x: at - cell * 1.5, y: y - tall / 2, w: width + cell * 3, h: tall };
  };
  if (!menu.open && s.about) {
    const label = 'WHAT IS BLOONKY?', size = Math.min(natural, v.width * 0.8 / ratio / label.length), h = size * 1.7;
    c.font = fontCSS(settings.font, size);
    const width = c.measureText(label).width, x = v.x + v.width * 0.99 - size * ratio * 1.5 - width, y = Math.max(v.y + h * 1.1, h * 1.2);
    c.fillStyle = back; c.fillRect(x - size * ratio * 1.5, y - h / 2, width + size * ratio * 3, h);
    aboutButton = key(label, x, y, width, size);
  }
  if (!menu.open) {
    const FLOW = 'IN FLOW', parts = s.notice ? [s.menu, s.notice] : [s.menu, s.count, s.flow && FLOW, s.saved], words = parts.filter(Boolean);
    if (words.length) {
      // It fades in, and the rest makes way for it just as slowly.
      const share = part => part === FLOW ? s.flow : 1, letters = words.reduce((sum, part) => sum + (part.length + 3) * share(part), -3);
      const size = Math.min(natural, v.width * 0.92 / ratio / letters), cell = size * ratio;
      c.font = fontCSS(settings.font, size);
      const wide = part => c.measureText(part).width;
      const w = words.reduce((sum, part) => sum + (wide(part) + cell * 3) * share(part), -cell * 3), h = size * 1.7, x = v.x + (v.width - w) / 2;
      // Flat position of a spot just above the bottom of the window.
      const y = Math.min(v.y + v.height - h * 0.9, page.height - h);
      c.fillStyle = back; c.fillRect(x - cell * 1.5, y - h / 2, w + cell * 3, h);
      c.fillStyle = text;
      let at = x;
      for (const part of words) {
        const width = wide(part);
        c.globalAlpha = share(part) ** 2;
        if (part === s.menu) menuButton = key(part, at, y, width, size); else c.fillText(part, at, y);
        c.globalAlpha = 1;
        at += (width + cell * 3) * share(part);
      }
    }
  }
  if (s.warning !== null && !menu.open) {
    const line = `STILL THERE?  ${s.warning}`, size = Math.min(natural * 2, v.width * 0.8 / ratio / line.length);
    c.font = fontCSS(settings.font, size);
    const w = c.measureText(line).width + 4 * size * ratio, h = size * 2.2, x = v.x + (v.width - w) / 2, y = v.y + v.height * 0.2;
    c.fillStyle = back; c.fillRect(x, y, w, h);
    c.strokeStyle = text; c.lineWidth = size / 9; c.strokeRect(x, y, w, h);
    c.fillStyle = text; c.textAlign = 'center'; c.fillText(line, x + w / 2, y + h / 2);
  }
  c.restore();
}

const say = text => { $('said').textContent = text; };
function announce(text, seconds = 8) { notice = { text, until: clock() + seconds }; say(text); }

let hintTimer;
function hideHint() {
  hinting = false;
  screen.classList.add('writing');   // hides the pointer too
}
function showHint() {
  hinting = true;
  screen.classList.remove('writing');
  clearTimeout(hintTimer);
  hintTimer = setTimeout(hideHint, 2500);
}
window.addEventListener('pointermove', showHint);
window.addEventListener('pointerdown', showHint);

// ---- Saving ----
//
// Everything is kept in this browser's own storage. Nothing is sent anywhere.
//   bloonky.page    the page being written
//   bloonky.shelf   every other page
//   bloonky.look    what's on, any unsaved look and other choices
//   bloonky.presets looks this person has saved
//   bloonky.log     past sessions, for the stats: numbers only

const PAGE_KEY = 'bloonky.page', SHELF_KEY = 'bloonky.shelf', LOOK_KEY = 'bloonky.look', LOG_KEY = 'bloonky.log';
let saveTimer = null, unsaved = false, saveFailed = false;
let toShelve = [];   // pages that must reach the shelf before the current page is overwritten

const stored = key => { try { return JSON.parse(localStorage.getItem(key)); } catch { return null; } };
const store = (key, value) => localStorage.setItem(key, JSON.stringify(value));
const shelf = () => { const s = stored(SHELF_KEY); return Array.isArray(s) ? s.filter(p => p && typeof p.text === 'string') : []; };

const pastSessions = () => { const l = stored(LOG_KEY); return Array.isArray(l) ? l.filter(s => s && [s.when, s.words, s.seconds].every(Number.isFinite)) : []; };
/** Adds the session to the stats, or updates it if it's already there. */
function logSession(how) {
  if (session.started === null) return null;
  const entry = { id: session.id, ...session.record(clock(), how, Date.now()) };
  try { store(LOG_KEY, [...pastSessions().filter(s => s.id !== entry.id), entry]); } catch { /* the writing matters more than the stats */ }
  return entry;
}

/** In No Stopping, the words on screen aren't safe yet and must never be saved over the page. */
const atRisk = () => !!session && session.plan.danger;

function saveSoon() {
  if (atRisk()) return;
  unsaved = true;
  if (saveTimer === null) saveTimer = setTimeout(savePage, 400);
}
function savePage() {
  clearTimeout(saveTimer);
  saveTimer = null;
  if (!unsaved || atRisk()) return;
  try {
    if (toShelve.length) { store(SHELF_KEY, [...toShelve, ...shelf()]); toShelve = []; }
    store(PAGE_KEY, { text: ink.value, cursor: focusEnd() });
    unsaved = saveFailed = false;
  } catch {   // storage is full or switched off
    saveFailed = true;
  }
}
let lookStuck = false;   // an old save couldn't be brought up to date, so leave it alone
/** Everything someone has chosen. */
function choices() {
  const { theme, font, size, centered, typewriter, motion, frame, focus, volume, readout, margin, night, lastOf, drafts, sizes, flips, plan, background, backgroundLevel, autocorrect } = settings;
  return { version: 2, theme: theme.id, font: font.name, size, centered, typewriter, motion, frame, focus, volume, readout, margin, night, lastOf, drafts, sizes, flips, plan, background, backgroundLevel, autocorrect, usual };
}
function saveLook() {
  if (lookStuck) return;
  try { store(LOOK_KEY, choices()); } catch { /* the look isn't worth interrupting anyone for */ }
}

function showPage(saved) {
  if (!saved || typeof saved.text !== 'string') return;
  ink.value = saved.text;
  const at = clamp(Number(saved.cursor) || 0, 0, ink.value.length);
  select(at, at);
  started = ink.value !== '' || started;
  needsLayout = true;
}

// ---- Saved looks: themes this person has made ----
//
// They live apart from bloonky.look so two open tabs can't wipe each other's.

const PRESET_KEY = 'bloonky.presets';
let presets = [];
const myId = name => `my:${name}`;
// Themes that have changed name since someone may have saved them.
const RENAMED = { 'Neil Alien': 'Ishimura' };
/** Everything that makes up a look, with the gaps filled and anything odd left out. */
function cleanLook(p) {
  const { id, name, font, size, motion, ...plain } = THEMES[0], book = p.from === 'Manuscript', color = /^#[0-9a-f]{6}$/i;
  const look = { ...plain, glass: book ? 0 : 0.5, degrade: 0.5, font: book ? 'Garamond' : 'Courier', size: book ? 26 : 20 };
  for (const key in look) if (Number.isFinite(p[key]) && typeof look[key] === 'number') look[key] = p[key];
  for (const [, key, low, high] of SLIDERS) look[key] = clamp(look[key], low, high);
  for (const key of ['text', 'back']) if (color.test(p[key])) look[key] = p[key];
  if (color.test(p.cursor)) look.cursor = p.cursor;
  if (p.other && color.test(p.other.text) && color.test(p.other.back)) look.other = { text: p.other.text, back: p.other.back, cursor: color.test(p.other.cursor) ? p.other.cursor : undefined };
  const known = FONTS.some(f => f.name === p.font) && p.size >= 12 && p.size <= 48;
  Object.assign(look, known ? { font: p.font, size: p.size } : { font: book ? 'Garamond' : 'Courier', size: book ? 26 : 20 });
  for (const key of ['centered', 'motion']) if (typeof p[key] === 'boolean') look[key] = p[key];
  if (p.margin === null || Number.isFinite(p.margin)) look.margin = p.margin;
  return { ...look, from: RENAMED[p.from] || p.from || THEMES[0].name, mine: true };
}
const asPreset = p => ({ ...cleanLook(p), name: p.name, id: myId(p.name) });
/** Adds a look to the list and returns its id. One just like it is left as it is, and
    a different one with the same name stays too: the new one gets a number. */
function addLook(list, made, called) {
  for (let n = 1; ; n++) {
    const name = called.slice(0, n > 1 ? 16 : 18).trim() + (n > 1 ? ` ${n}` : ''), next = asPreset({ ...made, name }), there = list.find(p => p.name === name);
    if (there && JSON.stringify(there) !== JSON.stringify(next)) continue;
    if (!there) list.push(next);
    return next.id;
  }
}
function loadPresets() {
  const list = stored(PRESET_KEY);
  presets = (Array.isArray(list) ? list : []).filter(p => p && typeof p.name === 'string' && p.name).map(asPreset);
}
const everyTheme = () => [...THEMES, ...presets, ...Object.values(settings.drafts)];
const byId = id => everyTheme().find(t => t.id === id);
/** A Manuscript look. Everything else is a CRT. */
const isBook = theme => theme.from === 'Manuscript';
const kindOf = theme => isBook(theme) ? 'book' : 'crt';
const isMine = name => presets.some(p => p.name === name);
/** The presets, and this person's own looks, for the mode that's on. */
const stock = (kind = kindOf(settings.theme)) => THEMES.filter(t => kindOf(t) === kind);
const myLooks = () => { const kind = kindOf(settings.theme), draft = settings.drafts[kind]; return [...(draft ? [draft] : []), ...presets.filter(p => kindOf(p) === kind)]; };

// Some themes bring their own centering, margins or motion. These are what to go back to.
const usual = {};
function rememberUsual() {
  const { theme: old, lastOf } = settings, kind = kindOf(old);
  lastOf[kind] = lastOf[kind + (old.mine ? 'Mine' : 'Preset')] = old.id;
  for (const key of ['centered', 'margin', 'motion']) {
    if (!(key in old) || old[key] !== settings[key]) usual[key] = settings[key];
    if (old.draft && (key in old || key === 'motion')) settings.drafts[kind][key] = settings[key];
  }
}
function wear(id) {
  rememberUsual();
  settings.theme = themed(id);
  const theme = settings.theme;
  for (const key of ['centered', 'margin', 'motion']) settings[key] = [theme, usual, settings].find(from => key in from)[key];   // an unset margin is null, and counts
  themeFont();
}
/** Put on the font and size that go with the current theme. */
function themeFont() {
  const { font, size } = settings.theme, same = settings.font.name === font;
  settings.font = FONTS.find(f => f.name === font); settings.size = size;
  restyle();
  // The first time a font is used it may still be loading.
  if (!same) document.fonts.load(fontCSS(settings.font, size)).catch(() => {}).then(restyle);
}
/** Change part of the look. The preset or saved look that's on stays as it is: the
    first change starts an unsaved one from it, in place of any before. */
function alter(changes) {
  const { theme, drafts } = settings, kind = kindOf(theme);
  if (!theme.draft) {
    rememberUsual();
    const { id, name, help, day, night, ...look } = byId(theme.id) || theme, { text, back, cursor, other, size } = theme;
    drafts[kind] = { ...look, text, back, cursor, other, size, from: theme.from || id, base: id, id: `new:${kind}`, name: 'UNSAVED', mine: true, draft: true };
  }
  Object.assign(drafts[kind], changes);
  settings.theme = themed(drafts[kind].id);
}
function tweak(key, value) {
  if (settings.theme[key] === value) return;
  alter(key === 'text' || key === 'back' ? { [key]: value, other: undefined } : { [key]: value });
  if (!sliding) saveLook();
}
function pickFont(font) {
  const { theme, sizes } = settings, from = byId(theme.draft ? theme.base : theme.id);
  alter({ font: font.name, size: from && from.font === font.name ? sizes[from.id] || from.size : font.size });
  themeFont();
}
/** Text size is kept with each look, but it doesn't make it a different look. */
function resizeText(size) {
  const { theme, sizes, drafts } = settings;
  if (theme.draft) drafts[kindOf(theme)].size = size;
  else sizes[theme.id] = size;
  settings.theme = themed(theme.id);
  themeFont();
}
/** From CRTs to Manuscript or back, to whichever was on last. */
function switchType() {
  const kind = isBook(settings.theme) ? 'crt' : 'book', last = byId(settings.lastOf[kind]);
  wear((last && kindOf(last) === kind ? last : stock(kind)[0]).id);
  menu.anchor = null;   // a different font needs different room
}
/** The preset to go back to from one of their own looks. */
const lastPreset = () => { const { theme, lastOf } = settings, list = stock(); return list.find(t => t.id === lastOf[kindOf(theme) + 'Preset']) || list.find(t => t.id === theme.from) || list[0]; };
/** From one of their own looks to the presets, or back, to whichever was on last. */
function crossOver() {
  const { theme, lastOf } = settings, mine = myLooks();
  wear((theme.mine ? lastPreset() : mine.find(t => t.id === lastOf[kindOf(theme) + 'Mine']) || mine[0]).id);
}

/** Give the unsaved look a name and keep it. Returns whether it worked. */
function savePreset(name) {
  const { theme, drafts, sizes, flips, centered, margin, motion } = settings, kind = kindOf(theme), { draft, base, ...look } = drafts[kind];
  const made = asPreset({ ...look, name, centered, margin, motion });
  loadPresets();
  const at = presets.findIndex(p => p.name === name), list = [...presets];
  if (at < 0) list.push(made); else list[at] = made;
  try { store(PRESET_KEY, list); } catch { return false; }
  loadPresets();
  delete drafts[kind]; delete sizes[made.id]; delete flips[made.id];
  settings.theme = themed(made.id);
  restyle();
  return true;
}
function deletePreset() {
  const { theme: { id, name }, sizes, flips } = settings;
  loadPresets();
  try { store(PRESET_KEY, presets.filter(p => p.name !== name)); } catch { return; }
  delete sizes[id]; delete flips[id];
  wear(lastPreset().id);
  loadPresets();
}

/** A theme as it should look now: the right side of the page, the size picked for it, and its age. */
function themed(id) {
  const made = byId(id) || THEMES[0], theme = { ...made, degrade: made.degrade ?? 0.5 }, { sizes, flips, night } = settings;
  if (sizes[made.id] >= 12 && sizes[made.id] <= 48) theme.size = Number(sizes[made.id]);
  if (made.day) {
    const [shown, hidden] = night ? [made.night, made.day] : [made.day, made.night];
    [theme.back, theme.text, theme.cursor] = shown;
    theme.other = { back: hidden[0], text: hidden[1], cursor: hidden[2] };
  } else if (flips[made.id]) turn(theme);
  // Degrade: 0 is a healthy tube, 0.5 the theme as it was made, 1 is falling apart.
  const d = theme.degrade;
  for (const key in WEAR) theme[key] = d <= 0.5 ? made[key] * d * 2 : made[key] + (Math.max(made[key], WEAR[key]) - made[key]) * (d - 0.5) * 2;
  return theme;
}

// ---- Colors ----

const toHex = ([h, s, l]) => '#' + [0, 8, 4].map(n => {
  const k = (n + h * 12) % 12, v = l - s * Math.min(l, 1 - l) * Math.max(-1, Math.min(k - 3, 9 - k, 1));
  return Math.round(v * 255).toString(16).padStart(2, '0');
}).join('');
const fromHex = hex => {
  const [r, g, b] = rgba(hex), high = Math.max(r, g, b), low = Math.min(r, g, b), l = (high + low) / 2, range = high - low;
  if (!range) return [0, 0, l];
  const h = high === r ? (g - b) / range + 6 : high === g ? (b - r) / range + 2 : (r - g) / range + 4;
  return [h / 6 % 1, range / (1 - Math.abs(2 * l - 1)), l];
};
/** Back to the colors this unsaved look started from. */
const firstColors = () => { const { base } = settings.theme; return byId(base) ? themed(base) : null; };
function resetColors() {
  const { text, back, cursor, other } = firstColors();
  alter({ text, back, cursor, other });
  restyle();
}

const isLight = ({ text, back }) => luminance(back) > luminance(text);
/** The same colors on the opposite kind of page: dark for light, or light for dark. */
function mirrored(look) {
  const light = !isLight(look), shade = (hex, change) => { const [h, s, l] = fromHex(hex); return toHex([h, s, change(l)]); };
  const back = shade(look.back, l => light ? clamp(1 - l, 0.86, 1) : clamp(1 - l, 0, 0.16));
  let text = shade(look.text, l => light ? clamp(1 - l, 0, 0.28) : clamp(1 - l, 0.72, 1));
  for (let i = 0; i < 12 && contrast(text, back) < 4.5; i++) text = shade(text, l => clamp(l + (light ? -0.03 : 0.03), 0, 1));
  return { text, back, cursor: look.cursor && shade(look.cursor, l => light ? Math.min(l, 0.42) : Math.max(l, 0.55)) };
}
/** Swap a look's colors for their opposites. Turning it again brings the first ones back exactly. */
function turn(look) {
  const { text, back, cursor } = look;
  return Object.assign(look, look.other || mirrored(look), { other: { text, back, cursor } });
}
/** Flip the page between light and dark. It's a setting, like text size, so the look is still the same look. */
function flipPage() {
  const { theme, drafts, flips } = settings;
  if (theme.draft) turn(drafts.book);
  else if (theme.day) settings.night = !settings.night;
  else if (flips[theme.id]) delete flips[theme.id]; else flips[theme.id] = true;
  settings.theme = themed(theme.id);
  restyle();
}

// Black and gray have no hue to read back, so the sliders' own positions are kept.
const mixed = {};
const mixOf = key => {
  const hex = settings.theme[key];
  if (!mixed[key] || mixed[key].hex !== hex) mixed[key] = { hex, hsl: fromHex(hex) };
  return mixed[key].hsl;
};
const luminance = hex => { const [r, g, b] = rgba(hex).map(v => v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4); return r * 0.2126 + g * 0.7152 + b * 0.0722; };
const contrast = (a, b) => { const [low, high] = [luminance(a), luminance(b)].sort((x, y) => x - y); return (high + 0.05) / (low + 0.05); };
/** The colors for menus and the status line: the theme's, unless they'd be
    unreadable. Then nobody could find their way back to change them. */
function clearColors() {
  const { text, back } = settings.theme;
  return contrast(text, back) >= 2 ? { text, back } : { text: luminance(back) > 0.18 ? '#000000' : '#ffffff', back };
}
/** Saves from before version 2, when changes were kept on top of each theme (in
    `tweaks`) and Manuscript's colors were called schemes. Every theme someone had
    changed becomes one of their own looks, so the presets are clean and nothing is lost. */
function bringForward(look) {
  const object = v => v && typeof v === 'object' ? v : {}, tweaks = { ...object(look.tweaks) }, last = look.lastOf = { ...object(look.lastOf) };
  const rename = (was, now) => {
    if (look.theme === was) look.theme = now;
    for (const key in last) if (last[key] === was) last[key] = now;
    if (tweaks[was]) { tweaks[now] = { ...tweaks[was], ...tweaks[now] }; delete tweaks[was]; }
  };
  // Before presets and saved looks were kept apart, a saved look hid a preset of the same name.
  if (!look.split) for (const { name, id } of presets) rename(name, id);
  for (const [was, now] of Object.entries(RENAMED)) rename(was, now);

  const schemes = THEMES.filter(t => t.day), book = object(tweaks.Manuscript);
  let scheme = schemes.find(s => s.name === look.scheme), night = look.night !== false;
  // For a day, schemes were saved as if they were hand-picked colors.
  for (const s of schemes) for (const side of ['day', 'night']) if (s[side][0] === book.back && s[side][1] === book.text) {
    scheme = s; night = side === 'night';
    tweaks.Manuscript = { ...book, text: null, back: null };
  }

  // Fonts used to follow people from theme to theme. Keep one that was picked on
  // purpose; a book font on a CRT, or the other way round, had only been carried along.
  const on = look.theme === 'Manuscript' ? QUIET : byId(look.theme) || THEMES[0], onId = on.id || 'Manuscript', theirs = FONTS.find(f => f.name === look.font);
  if (theirs && theirs.name !== (object(tweaks[onId]).font || on.font) && !!theirs.book === isBook(on))
    tweaks[onId] = { ...tweaks[onId], font: theirs.name, size: clamp(Number(look.size) || theirs.size, 12, 48) };

  const list = [...presets], sizes = {};
  let changed = false;
  /** What a set of tweaks really changes. A size alone isn't a different look. */
  const changes = (from, t) => {
    const found = {}, font = FONTS.find(f => f.name === t.font), size = t.size >= 12 && t.size <= 48 ? Number(t.size) : null;
    for (const [, key, low, high] of SLIDERS) if (Number.isFinite(t[key]) && clamp(t[key], low, high) !== (from[key] ?? 0.5)) found[key] = clamp(t[key], low, high);
    // A color a hair away from the original was a slip of the slider, not a choice.
    const differs = (a, b) => rgba(a).some((v, i) => Math.abs(v - rgba(b)[i]) * 255 > 8.5);
    for (const key of ['text', 'back']) if (/^#[0-9a-f]{6}$/i.test(t[key]) && differs(t[key], from[key])) Object.assign(found, { [key]: t[key], other: undefined });
    if (font && font.name !== from.font) Object.assign(found, { font: font.name, size: size || font.size });
    const any = Object.keys(found).length > 0;
    if (any && size) found.size = size;
    return { found, any, size: size !== from.size ? size : null };
  };
  const add = (made, called) => {
    const before = list.length, id = addLook(list, made, `MY ${called.toUpperCase()}`);
    if (list.length > before) changed = true;
    return id;
  };
  /** Whatever was wearing the old one wears the new one. The preset is still there to go back to. */
  const move = (was, now, kind) => {
    if (look.theme === was || last[kind] === was) last[kind + 'Mine'] = now;
    if (look.theme === was) look.theme = now;
    if (last[kind] === was) last[kind] = now;
    last[kind + 'Mine'] ??= now;
  };

  for (const id in tweaks) {
    const from = byId(id);
    if (!from || from.day) continue;
    const { found, any, size } = changes(from, object(tweaks[id]));
    if (from.mine) { if (any || size) { list[list.findIndex(p => p.id === id)] = asPreset({ ...from, ...found, size: size || found.size || from.size }); changed = true; } }
    else if (any) move(id, add({ ...from, from: from.from || id, ...found }, from.name), kindOf(from));
    else if (size) sizes[id] = size;
  }
  // Manuscript's sliders were shared by all its schemes, and each side of a scheme had colors of its own.
  const { found: shared, any, size } = changes({ ...QUIET, text: '#EFE2C8', back: '#16110C' }, object(tweaks.Manuscript)), { text, back, other, ...sliders } = shared;
  if (size && !any) for (const s of schemes) sizes[s.id] = size;
  for (const s of [undefined, ...schemes]) {
    const side = time => { const [page, words, cursor] = s[time], own = changes({ back: page, text: words }, object(tweaks[`Manuscript ${s.name} ${time}`])).found; return { back: own.back || page, text: own.text || words, cursor, own: !!(own.back || own.text) }; };
    const day = s && side('day'), dark = s && side('night'), front = s && ((s === scheme ? night : dark.own) ? dark : day);
    if (!(s ? day.own || dark.own : text || back) && !(s === scheme && Object.keys(sliders).length)) continue;
    const now = add({ ...QUIET, ...sliders, ...(s ? { ...front, other: front === day ? dark : day } : { text: text || '#EFE2C8', back: back || '#16110C' }) }, s ? s.name : 'Manuscript');
    if (s === scheme) move('Manuscript', now, 'book');
  }
  rename('Manuscript', (scheme || schemes[0]).id);

  if (changed) try { store(PRESET_KEY, list); } catch { lookStuck = true; }   // no room: try again next time
  presets = list;
  Object.assign(look, { sizes, night: scheme ? night : true, volume: look.sounds === true ? look.volume : 0 });
}

function restore() {
  const saved = stored(LOOK_KEY), look = saved && typeof saved === 'object' ? saved : {};
  loadPresets();
  if (!look.version) bringForward(look);
  putOn(look);
  showPage(stored(PAGE_KEY));
  // First time here: open on Ishimura. Saved right away, so it's still on next time.
  if (!stored(LOOK_KEY) && !stored(PAGE_KEY)) {
    rememberUsual();
    const theme = settings.theme = themed('Ishimura');
    settings.font = FONTS.find(f => f.name === theme.font); settings.size = theme.size;
    settings.motion = !!theme.motion;
    saveLook();
  }
}
/** Takes on a set of saved choices, leaving out anything odd. */
function putOn(look) {
  const plan = look.plan || {};
  for (const kind of ['crt', 'book']) {
    const draft = look.drafts && look.drafts[kind];
    if (draft && typeof draft === 'object') settings.drafts[kind] = { ...cleanLook(draft), base: draft.base, id: `new:${kind}`, name: 'UNSAVED', draft: true };
  }
  for (const key of ['lastOf', 'sizes', 'flips']) if (look[key] && typeof look[key] === 'object') settings[key] = look[key];
  if (typeof look.night === 'boolean') settings.night = look.night;
  settings.theme = themed(look.theme);
  if (look.usual && typeof look.usual === 'object') {
    const { centered, margin, motion } = look.usual;
    if (typeof centered === 'boolean') usual.centered = centered;
    if (typeof motion === 'boolean') usual.motion = motion;
    if (margin === null || Number.isFinite(margin)) usual.margin = margin;
  }
  settings.font = FONTS.find(f => f.name === settings.theme.font); settings.size = settings.theme.size;
  for (const key of ['centered', 'typewriter', 'motion', 'frame', 'focus', 'readout', 'autocorrect'])
    if (typeof look[key] === 'boolean') settings[key] = look[key];
  if (Number.isFinite(look.margin)) settings.margin = clamp(look.margin, 0, 30);
  if (Number.isFinite(look.volume)) settings.volume = clamp(look.volume, 0, 1);
  if (Number.isFinite(look.backgroundLevel)) settings.backgroundLevel = clamp(look.backgroundLevel, 0, 1);
  if (NOISES.some(([id]) => id === look.background)) settings.background = look.background;
  if (plan.erase === false) settings.plan.strict = true;   // what Strict Mode used to be called
  for (const key of ['danger', 'countUp', 'paste', 'strict']) if (typeof plan[key] === 'boolean') settings.plan[key] = plan[key];
  for (const key of ['time', 'words', 'characters']) if (plan[key] >= 1) settings.plan[key] = Math.min(999999, Math.floor(plan[key]));
  if (['time', 'words', 'characters', 'none'].includes(plan.goal)) settings.plan.goal = plan.goal;
  if (GRACES.includes(plan.grace)) settings.plan.grace = plan.grace;
}

// ---- A link to another computer ----
//
// Looks and settings can travel in a link, after its #. Browsers never send that part
// to a website, so they still go nowhere but where the link does. Writing and stats
// stay out of it. Opening one asks first, and never replaces a look that's there.

const LINK = '#look=';
let gift = null;   // what a link brought, waiting for an answer: { looks, choices }

/** The address that carries everything. An unsaved look goes along as a saved one. */
function linkToHere() {
  const { drafts, theme, centered, margin, motion } = settings, { drafts: _, ...chosen } = choices();
  const all = [...presets, ...Object.values(drafts).map(d => ({ ...d, name: 'MY LOOK', ...(d.id === theme.id ? { centered, margin, motion } : {}) }))];
  const looks = all.map(({ mine, draft, base, ...look }) => {
    const plain = cleanLook({ from: look.from });   // only what's different, to keep the link short
    for (const key in look) if (key !== 'from' && key !== 'font' && key !== 'size' && look[key] === plain[key]) delete look[key];
    return look;
  });
  let bytes = '';
  for (const b of new TextEncoder().encode(JSON.stringify({ looks, choices: chosen }))) bytes += String.fromCharCode(b);
  const local = /^(localhost|127\.0\.0\.1|\[::1\])$/.test(location.hostname);   // a copy being worked on: nobody else can open that
  return (local ? document.querySelector('meta[property="og:url"]').content : new URL('./', document.baseURI).href) + LINK + btoa(bytes).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}
/** Reads the link this page was opened with, if it was one, and asks what to do with it. */
function readLink() {
  if (!location.hash.startsWith(LINK)) return;
  const code = location.hash.slice(LINK.length);
  try { history.replaceState(null, '', location.href.split('#')[0]); } catch { /* only so that a reload doesn't ask again */ }
  if (session) { announce('OPEN THAT LINK AFTER YOUR SESSION'); return; }
  try {
    const object = v => v && typeof v === 'object' && !Array.isArray(v) ? v : {};
    const { looks, choices: chosen } = JSON.parse(new TextDecoder().decode(Uint8Array.from(atob(code.replace(/-/g, '+').replace(/_/g, '/')), c => c.charCodeAt(0))));
    if (!Array.isArray(looks) || object(chosen) !== chosen) throw new Error('not one of ours');
    gift = { choices: chosen, looks: looks.map(object).filter(p => typeof p.id === 'string' && typeof p.name === 'string' && p.name.trim()).slice(0, 200)
      .map(p => ({ ...p, name: p.name.replace(/[\u0000-\u001f]/g, ' ').trim(), from: THEMES.some(t => (t.from || t.id) === p.from) ? p.from : undefined })) };
  } catch { announce('THAT LINK IS INCOMPLETE. TRY COPYING IT AGAIN'); return; }
  openMenu('gift');
}
/** Keeps the looks from the link and, if they're wanted, its settings. Returns whether there was room. */
function acceptGift(everything) {
  const { looks, choices: theirs } = gift, ids = {}, object = v => v && typeof v === 'object' ? v : {};
  loadPresets();
  const list = [...presets], had = new Set(list.map(p => p.id));
  for (const look of looks) ids[look.id] = addLook(list, look, look.name);
  try { if (list.length > presets.length) store(PRESET_KEY, list); } catch { return false; }
  loadPresets();
  // Sizes and flipped pages are kept by id, and a look may have a new one here.
  for (const key of ['sizes', 'flips']) for (const [was, value] of Object.entries(object(theirs[key]))) {
    const now = Object.hasOwn(ids, was) ? ids[was] : was;
    if (everything ? byId(now) : list.some(p => p.id === now) && !had.has(now)) settings[key][now] = value;
  }
  if (everything) {
    rememberUsual();
    const here = id => Object.hasOwn(ids, id) ? ids[id] : id, lastOf = { ...settings.lastOf };
    for (const [key, id] of Object.entries(object(theirs.lastOf))) if (byId(here(id))) lastOf[key] = here(id);
    if (theirs.margin === null) settings.margin = null;
    for (const key in usual) delete usual[key];
    putOn({ ...theirs, theme: here(theirs.theme), lastOf, drafts: null, sizes: null, flips: null });
    keyboardHelp(); playBackground();
    document.fonts.load(fontCSS(settings.font, settings.size)).catch(() => {}).then(restyle);
  }
  restyle();
  gift = null;
  return true;
}
window.addEventListener('hashchange', readLink);   // pasted into a tab that was already here

// Another tab saved: follow it, so the two never overwrite each other. During
// No Stopping this tab keeps its own words and catches up afterwards.
window.addEventListener('storage', e => {
  if (e.key === PRESET_KEY) loadPresets();
  if (e.key !== PAGE_KEY || e.newValue === null || atRisk()) return;
  clearTimeout(saveTimer);
  saveTimer = null;
  // Words this tab couldn't save go to the shelf as soon as there's room.
  const theirs = stored(PAGE_KEY), stuck = saveFailed && started && ink.value.trim() && theirs && theirs.text !== ink.value ? thisPage() : null;
  unsaved = false;
  showPage(theirs);
  if (stuck) { toShelve.push(stuck); unsaved = true; savePage(); }
});
// Last chance before the tab closes or goes to the background.
window.addEventListener('pagehide', () => {
  savePage();
  if (session) logSession(atRisk() ? 'lost' : 'stopped');
});
document.addEventListener('visibilitychange', () => { if (document.hidden) savePage(); });
window.addEventListener('beforeunload', e => {
  savePage();
  if (unsaved || (atRisk() && ink.value.trim())) e.preventDefault();
});

// ---- Pages ----

const newId = () => `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
const thisPage = () => ({ id: newId(), text: ink.value, cursor: focusEnd(), when: Date.now() });

/** Put other words on screen. Whatever was there goes to the shelf first. */
function turnTo(next, keep = started ? thisPage() : null) {
  if (keep && keep.text.trim()) toShelve.push(keep);
  ink.value = next.text;
  select(next.cursor || 0, next.cursor || 0);
  started = true; unsaved = true; needsLayout = true;
  tube.clearBurnIn();
  savePage();
}
/** Leaving a page that can't be saved would lose it, so stay put and say so. */
function mustStay() {
  savePage();
  if (!unsaved || !ink.value.trim()) return false;
  announce('PAGE ISN\'T SAVED! DOWNLOAD IT FIRST');
  return true;
}
function newPage() { if (mustStay()) return; stopSession(); turnTo({ text: '' }); }
function openPage(id) {
  const next = shelf().find(p => p.id === id);
  if (!next || mustStay()) return;
  stopSession();
  turnTo(next);
  // Only leaves the shelf once it's safely the current page.
  if (!saveFailed) try { store(SHELF_KEY, shelf().filter(p => p.id !== id)); } catch { /* it stays on the shelf too */ }
}
function deletePage() { stopSession(); turnTo({ text: '' }, null); announce('PAGE DELETED'); }

// ---- Sessions ----

function beginSession() {
  const { danger, goal, countUp, grace } = settings.plan;
  savePage();
  menu.close();
  if (danger) {
    if (unsaved) { announce('CAN\'T START. YOUR PAGE ISN\'T SAVED YET'); return; }
    // The page being written is already in storage. It isn't touched again until this is over.
    besideRun = { ...thisPage(), text: started ? ink.value : '' };
    ink.value = '';
  }
  started = true; needsLayout = true;
  review = null;
  session = new Session({ danger, goal: danger && goal === 'none' ? 'time' : goal, amount: settings.plan[goal] || settings.plan.time, countUp, grace }, ink.value);
  session.id = newId();
  loose = null; known = ink.value;
  announce('THE CLOCK STARTS WHEN YOU TYPE', Infinity);
}
let review = null;      // the finished session, until its end screen has been seen
let besideRun = null;   // the page set aside while No Stopping is running
const setAside = () => {   // another tab may have added to it since
  const saved = stored(PAGE_KEY);
  return saved && typeof saved.text === 'string' ? { ...besideRun, ...saved } : besideRun;
};

/** The words are safe: a goal was reached, or the writer chose to stop. Returns
    what the end screen needs, or null if nothing was ever typed. */
function finishSession(how) {
  if (!session) return null;
  const { danger } = session.plan, summary = session.summary(clock()), wrote = ink.value;
  const word = how === 'done' ? 'DONE!' : danger ? 'SAVED.' : 'STOPPED.';
  if (how === 'done') Sounds.chime();
  const best = tally(pastSessions()).biggest, entry = logSession(how);
  const result = entry && { word, words: entry.words, time: clockFace(session.elapsed(clock())), flow: session.longestFlow, stopped: how === 'stopped', speed: speedOf(entry.words, entry.seconds),
                            record: best > 0 && entry.words > best };
  session = null;
  if (danger) {
    const aside = setAside();
    if (wrote.trim()) turnTo({ text: wrote, cursor: focusEnd() }, aside); else showPage(aside);
  }
  announce(saveFailed ? 'NOT SAVED! USE DOWNLOAD IN THE MENU' : `${word} ${summary}`, 12);
  return result;
}
const stopSession = () => { finishSession('stopped'); review = null; };
/** Stopping on purpose goes to the end screen, and from there to the main menu. */
function stopAndReview() {
  review = finishSession('stopped');
  menu.show(review ? 'done' : 'main');
}
function showReview() {
  menu.show('done');
  $('menu').focus({ preventScroll: true });
}

let lost = '';
function loseSession() {
  lost = `${session.words} ${session.words === 1 ? 'WORD' : 'WORDS'}`;
  logSession('lost');
  Sounds.switchOff();
  menu.close();
  session = null; notice = null;
  offAt = clock();
  if (!settings.motion) {   // no collapsing picture: it just goes dark
    const c = page.ctx;
    c.fillStyle = settings.theme.back; c.fillRect(0, 0, page.width, page.height);
    tube.setPicture(page.canvas, page.scale);
  }
  showPage(setAside());
  $('menu').focus({ preventScroll: true });
}

function saveFile(name, text) {
  const link = document.createElement('a');
  link.href = URL.createObjectURL(new Blob([text], { type: 'text/plain;charset=utf-8' }));
  link.download = `${name}.txt`;
  link.click();
  setTimeout(() => URL.revokeObjectURL(link.href), 10000);
}
function download() {
  const firstLine = (ink.value.match(/\S.*/) || [''])[0];
  const name = firstLine.replace(/[\\/:*?"<>|\u0000-\u001f]/g, '').replace(/\s+/g, ' ').slice(0, 40).replace(/^[.\s]+|[.\s]+$/g, '');
  saveFile(name || 'BLOONKY', ink.value);
}
/** Every page with words on it, this one first, even any that couldn't be saved. */
const allPages = () => [...(started ? [thisPage()] : []), ...toShelve, ...shelf()].filter(p => p.text.trim());
/** Every page in one file, for safekeeping. */
function downloadAll() {
  const pages = allPages(), now = new Date(), two = n => String(n).padStart(2, '0');
  const day = when => new Date(when).toLocaleDateString(undefined, { year: 'numeric', month: 'long', day: 'numeric' });
  saveFile(`BLOONKY ${now.getFullYear()}-${two(now.getMonth() + 1)}-${two(now.getDate())}`,
    [`Everything in BLOONKY, ${day(now)}`, ...pages.map((p, i) => `======== PAGE ${i + 1} OF ${pages.length}${p.when ? `, ${day(p.when)}` : ''} ========\n\n${p.text}`)].join('\n\n\n') + '\n');
}
/** Puts something on the clipboard. Returns whether it worked. */
async function copy(text) {
  try { await navigator.clipboard.writeText(text); return true; } catch { /* not allowed inside some websites */ }
  const box = document.createElement('textarea'), before = document.activeElement;
  box.value = text; box.readOnly = true;
  box.style.cssText = 'position:fixed;top:0;left:0;opacity:0';
  document.body.append(box);
  box.select();
  let worked = false;
  try { worked = document.execCommand('copy'); } catch { /* says so below */ }
  box.remove();
  if (before) before.focus({ preventScroll: true });
  return worked;
}
window.addEventListener('keydown', e => {
  if ((e.metaKey || e.ctrlKey) && !e.shiftKey && !e.altKey && e.key.toLowerCase() === 's') {
    e.preventDefault();
    if (atRisk()) announce('KEEP TYPING, OR SAVE AND STOP FROM THE MENU', 4);
    else if (started) download();
  }
});

// ---- Typing ----

// Sessions are for new words only, unless Allow Paste is on. Copying always works.
// In Strict Mode only the latest word can be changed. It stays loose after the space,
// until the next word begins.
const strict = () => !!session && settings.plan.strict;
let loose = null, known = '';   // where that word is, { from, to }, and the text it's in
const isLoose = (from, to) => !!loose && from >= loose.from && to <= loose.to;
const hasSelection = () => ink.selectionStart !== ink.selectionEnd;
const letGo = () => select(ink.selectionEnd, ink.selectionEnd);
const tooLate = () => announce('STRICT MODE: LATEST WORD ONLY', 3);

/** Keep track of the loose word after any change to the text. */
function follow(old, next, caret, replaced) {
  let from = 0, end = 0;
  const grown = next.length - old.length, shorter = Math.min(old.length, next.length);
  while (from < shorter && old[from] === next[from]) from++;
  while (end < shorter - from && old[old.length - 1 - end] === next[next.length - 1 - end]) end++;
  const start = grown > 0 ? Math.min(from, Math.max(0, caret - grown)) : from;   // a doubled letter could be either one
  if (loose && start >= loose.from && start <= loose.to) loose.to = Math.max(loose.from, loose.to + grown);
  else if (loose && replaced) { if (start < loose.from) { loose.from += grown; loose.to += grown; } }   // a correction further back
  else if (grown > 0) loose = { from: start, to: caret };
  if (!loose) return;
  let word = loose.to;
  while (word > 0 && /\s/.test(next[word - 1])) word--;
  while (word > 0 && /\S/.test(next[word - 1])) word--;
  loose.from = Math.min(Math.max(loose.from, word), loose.to);
}

/** What a delete key would take, kept to the loose word: { from, to }, and whether the
    browser can be left to do it. */
function reach(kind) {
  const a = ink.selectionStart, b = ink.selectionEnd, text = ink.value;
  if (a !== b) return { from: a, to: b, plain: true };
  if (!loose || a < loose.from || a > loose.to) return { from: a, to: a };
  if (/Content(Backward|$)/.test(kind)) return { from: a - 1, to: a, plain: true };
  if (/Forward$/.test(kind)) return kind.includes('Content') ? { from: a, to: a + 1, plain: true } : { from: a, to: loose.to };
  const piece = kind.includes('Word') && text.slice(loose.from, a).match(/(?:[\p{L}\p{M}\p{N}_'’]+|[^\s\p{L}\p{M}\p{N}_'’]+)\s*$/u);
  return { from: piece ? a - piece[0].length : loose.from, to: a };
}

let mending = false;   // the page is being changed from here, not by the keyboard
/** Swap part of the text, so that it can be undone if the browser allows. */
function mend(from, to, text) {
  const want = ink.value.slice(0, from) + text + ink.value.slice(to);
  mending = true;
  select(from, to);
  try { document.execCommand(text ? 'insertText' : 'delete', false, text); } catch { /* done below */ }
  if (ink.value !== want) ink.value = want;
  mending = false;
  select(from + text.length, from + text.length);
}
const changedBy = inputType => ink.dispatchEvent(new InputEvent('input', { inputType, bubbles: true }));

let lastFix = null;               // the latest autocorrection, while Backspace can still take it back
const leaveAlone = new Set();     // slips someone has put back on purpose
function autocorrect() {
  const caret = ink.selectionEnd, fix = Autocorrect.find(ink.value, caret, leaveAlone);
  if (!fix) return;
  const grown = fix.fixed.length - fix.was.length;
  mend(fix.start, fix.end, fix.fixed);
  select(caret + grown, caret + grown);
  if (loose) loose = { from: Math.min(loose.from, fix.start), to: loose.to + grown };
  lastFix = { ...fix, caret: caret + grown };
}
/** Backspace straight after an autocorrection puts back what was typed. */
function takeBack() {
  if (!lastFix || hasSelection() || ink.selectionEnd !== lastFix.caret) return false;
  const { start, was, fixed, caret } = lastFix, end = start + fixed.length;
  if (ink.value.slice(start, end) !== fixed) return false;
  leaveAlone.add(was.toLowerCase().replace(/’/g, '\''));
  mend(start, end, was);
  select(caret + was.length - fixed.length, caret + was.length - fixed.length);
  changedBy('insertReplacementText');
  return true;
}

ink.addEventListener('beforeinput', e => {
  const kind = e.inputType || '';
  if (mending) return;
  if (kind === 'deleteContentBackward' && !composing && takeBack()) { e.preventDefault(); return; }
  // Corrections are fine, and so is a keyboard still making up its mind about a word.
  if (strict() && !composing && kind !== 'insertReplacementText') {
    if (/^(history|deleteBy)/.test(kind)) { e.preventDefault(); tooLate(); return; }
    if (/^delete/.test(kind)) {
      const { from, to, plain } = reach(kind);
      if (from >= to || !isLoose(from, to)) { e.preventDefault(); tooLate(); }
      else if (!plain) { e.preventDefault(); mend(from, to, ''); changedBy(kind); }
      return;
    }
    if (hasSelection() && !isLoose(ink.selectionStart, ink.selectionEnd)) { e.preventDefault(); letGo(); return; }   // typing over words would delete them
  }
  if (session && !settings.plan.paste && /^insertFrom(Paste|Drop|Yank)/.test(e.inputType)) { e.preventDefault(); announce('NO PASTING IN A SESSION', 3); }
});
let composing = false;   // part-way through an accent or a Japanese word, say
ink.addEventListener('compositionstart', () => { composing = true; });
ink.addEventListener('compositionend', () => { composing = false; });
ink.addEventListener('input', e => {
  if (mending) return;
  byMouse = false;
  if (menu.open) menu.close();   // dictation and emoji pickers can get words past it
  started = true;
  const kind = e.inputType || '', real = /^insert/.test(kind) && /\S/.test(e.data || '');
  typed = true;
  if (strict()) {
    // Some phone keyboards delete without asking first. Put back anything they shouldn't have.
    const keep = loose ? loose.from : known.length;
    if (/^delete/.test(kind) && !composing && ink.value.slice(0, keep) !== known.slice(0, keep)) {
      const caret = ink.selectionEnd + known.length - ink.value.length;
      ink.value = known; select(caret, caret); tooLate();
    }
    follow(known, ink.value, ink.selectionEnd, kind === 'insertReplacementText');
  }
  lastFix = null;
  if (settings.autocorrect && !touch && !composing && !e.isComposing && ((kind === 'insertText' && e.data === ' ') || kind === 'insertLineBreak' || kind === 'insertParagraph')) autocorrect();
  known = ink.value;
  Sounds.key(session ? session.danger(clock()) : 0);
  if (session) {
    session.changed(clock(), ink.value, real);
    if (notice && notice.until === Infinity && real) notice = null;
  }
  hideHint();
  saveSoon();
  goalX = null;
  lastActivity = clock();
  needsLayout = true;
});

ink.addEventListener('keydown', e => {
  if (e.isComposing) return;
  byMouse = false;
  const cmd = mac ? e.metaKey : e.ctrlKey;
  if (strict() && hasSelection() && !isLoose(ink.selectionStart, ink.selectionEnd) && !e.metaKey && !e.ctrlKey && (e.key.length === 1 || ['Enter', 'Tab', 'Dead', 'Process'].includes(e.key))) letGo();   // so the letter lands after them
  if (e.key === 'Tab' && !e.shiftKey && !cmd && !e.altKey) {
    e.preventDefault();
    document.execCommand('insertText', false, '\t');   // unlike setting .value, this can be undone
    return;
  }
  if (!started) return;
  if (needsLayout) relayout();

  // Moves that depend on where lines wrap have to use our layout.
  const at = focusEnd(), n = page.lineAt(at), last = page.lines.length - 1;
  let to = null, keepGoal = false;
  const vertical = step => {
    keepGoal = true;
    if (goalX === null) goalX = page.xOf(page.lines[n], at);
    if (n + step < 0) return 0;
    if (n + step > last) return page.text.length;
    return page.indexIn(n + step, goalX);
  };
  const rows = Math.max(1, Math.floor((page.height - page.padY * 2) / page.lineHeight) - 1);
  if (e.key === 'ArrowUp' && !e.altKey) to = e.metaKey ? 0 : vertical(-1);
  else if (e.key === 'ArrowDown' && !e.altKey) to = e.metaKey ? page.text.length : vertical(1);
  else if (e.key === 'PageUp') to = vertical(-Math.min(rows, Math.max(1, n)));
  else if (e.key === 'PageDown') to = vertical(Math.min(rows, Math.max(1, last - n)));
  else if (e.key === 'Home' || (mac && e.metaKey && e.key === 'ArrowLeft'))
    to = e.key === 'Home' && e.ctrlKey ? 0 : page.lines[n].start;
  else if (e.key === 'End' || (mac && e.metaKey && e.key === 'ArrowRight'))
    to = e.key === 'End' && e.ctrlKey ? page.text.length : page.lineEnd(n);
  if (to === null) { if (!['Shift', 'Meta', 'Control', 'Alt'].includes(e.key)) goalX = null; return; }
  e.preventDefault();
  select(e.shiftKey ? anchorEnd() : to, to);
  if (!keepGoal) goalX = null;
});

// ---- Mouse and touch ----

/** Where a click lands in the flat text picture. The same bend the shader
    applies to the image, so clicks are exact right out to the curved edges. */
function flatPoint(e) {
  const x = e.clientX / window.innerWidth * 2 - 1, y = e.clientY / window.innerHeight * 2 - 1;
  const pull = (1 + (bend ?? settings.theme.curvature) * (x * x + y * y) * 0.5) / overscan();
  return [(x * pull * 0.5 + 0.5) * page.width, (y * pull * 0.5 + 0.5) * page.height];
}

const within = (b, x, y) => !!b && x >= b.x && x <= b.x + b.w && y >= b.y && y <= b.y + b.h;
let drag = null, sliding = false, swipe = null, clicks = 0, lastClick = { time: 0, x: 0, y: 0 };

function unitAt(index) {
  const text = page.text;
  if (clicks >= 3) {
    const end = text.indexOf('\n', index);
    return [text.lastIndexOf('\n', index - 1) + 1, end < 0 ? text.length : end];
  }
  if (clicks === 2) {
    const kind = ch => ch === undefined || ch === '\n' ? 0 : /\s/.test(ch) ? 1 : /[\p{L}\p{N}\p{M}_'’]/u.test(ch) ? 2 : 3;
    let a = index, b = index;
    const k = kind(text[index]) || kind(text[index - 1]);
    if (k) { while (a > 0 && kind(text[a - 1]) === k) a--; while (b < text.length && kind(text[b]) === k) b++; }
    return [a, b];
  }
  return [index, index];
}

screen.addEventListener('pointerdown', e => {
  if (e.button !== 0) return;
  e.preventDefault();
  if (session) session.alive(clock());
  if (offAt) return;
  const [x, y] = flatPoint(e);
  if (menu.open) {
    const row = menu.screen.rows[menu.rowAt(x, y)];
    if (e.pointerType === 'touch' && !(row && row.level && menu.onTrack(x))) {   // could be a tap or a scroll
      swipe = { y, moved: false };
      screen.setPointerCapture(e.pointerId);
    } else if (menu.down(x, y)) { sliding = true; screen.setPointerCapture(e.pointerId); }
    return;
  }
  if (within(menuButton, x, y)) { openMenu(); return; }
  if (within(aboutButton, x, y)) { openMenu('about'); return; }
  if (!started) { ink.focus({ preventScroll: true }); return; }
  const near = Math.hypot(e.clientX - lastClick.x, e.clientY - lastClick.y) < 6;
  clicks = near && e.timeStamp - lastClick.time < 450 ? clicks + 1 : 1;
  lastClick = { time: e.timeStamp, x: e.clientX, y: e.clientY };
  // One finger scrolls the page, or moves the cursor if it only taps. Tap twice and
  // drag to select.
  if (e.pointerType === 'touch' && clicks === 1) swipe = { y, from: e.clientY, moved: false, page: true };
  else pickUp(e);
  screen.setPointerCapture(e.pointerId);
});
/** Put the cursor where the pointer is, and start selecting from there. */
function pickUp(e) {
  ink.focus({ preventScroll: true });
  byMouse = true;
  goalX = null;
  const unit = unitAt(page.indexAt(...flatPoint(e)));
  if (e.shiftKey && clicks === 1) { const a = anchorEnd(); drag = { unit: [a, a] }; select(a, unit[1]); }
  else { drag = { unit }; select(...unit); }
}
screen.addEventListener('pointermove', e => {
  if (!drag) {
    const [x, y] = flatPoint(e);
    if (swipe && swipe.page) {
      if (Math.abs(swipe.from - e.clientY) > 10) swipe.moved = true;
      if (swipe.moved) { if (page.scrollTo(page.scroll + swipe.y - y)) scrolled(); swipe.y = y; }
    } else if (swipe && menu.open) {
      const rows = Math.trunc((swipe.y - y) / menu.box.rowH);
      if (Math.abs(swipe.y - y) > 10) swipe.moved = true;
      if (rows) { menu.wheel(rows); swipe.y -= rows * menu.box.rowH; }
    } else if (sliding) menu.drag(x); else if (menu.open && !swipe && e.pointerType !== 'touch') menu.hover(x, y);
    screen.classList.toggle('pressable', menu.open ? menu.rowAt(x, y) >= 0 : within(menuButton, x, y) || within(aboutButton, x, y));
    return;
  }
  const [a, b] = unitAt(page.indexAt(...flatPoint(e)));
  if (a < drag.unit[0]) select(drag.unit[1], a); else select(drag.unit[0], Math.max(b, drag.unit[1]));
});
screen.addEventListener('click', () => { if (!menu.open && !offAt) ink.focus({ preventScroll: true }); });   // phones only open the keyboard from a tap
for (const end of ['pointerup', 'pointercancel']) screen.addEventListener(end, e => {
  if (swipe && !swipe.moved && end === 'pointerup') {
    if (swipe.page) { if (!menu.open && !offAt) pickUp(e); } else if (menu.open) menu.down(...flatPoint(e));
  }
  swipe = null;
  if (sliding) { saveLook(); if (menu.open && menu.name === 'vibe') Sounds.key(); }
  drag = null; sliding = false;
});

let wheeled = 0;
screen.addEventListener('wheel', e => {
  if (e.ctrlKey) return;   // pinch-zoom
  if (embedded && !menu.open && document.activeElement !== ink) return;   // let the surrounding page scroll
  e.preventDefault();
  const unit = e.deltaMode === 1 ? page.lineHeight : e.deltaMode === 2 ? page.height : 1;
  if (offAt) return;
  if (menu.open) {
    wheeled += e.deltaY * unit;
    const rows = Math.trunc(wheeled / 30);
    wheeled -= rows * 30;
    if (rows) menu.wheel(rows);
    return;
  }
  if (page.scrollTo(page.scroll + e.deltaY * unit)) scrolled();
}, { passive: false });

// ---- Menu ----

const backToWriting = () => ink.focus({ preventScroll: true });
const cycle = (list, now, step) => list[(list.indexOf(now) + step + list.length) % list.length];
const onOff = (label, key, help, after = () => {}) => {
  const flip = () => { settings[key] = !settings[key]; after(); saveLook(); };
  return { label, help, value: () => settings[key] ? 'ON' : 'OFF', nudge: flip };
};
const NOISES = [['off', 'OFF'], ['brown', 'BROWN NOISE'], ['pink', 'PINK NOISE'], ['rain', 'RAIN'], ['storm', 'STORM'], ['hum', 'TUBE HUM']];
const playBackground = opening => Sounds.background(settings.background, settings.backgroundLevel, opening);
/** Phones have a better autocorrect of their own, so there the switch lets it through. */
function keyboardHelp() {
  const on = settings.autocorrect && touch;
  ink.spellcheck = on;
  for (const [name, value] of [['autocorrect', 'on'], ['autocomplete', 'on'], ['autocapitalize', 'sentences']]) ink.setAttribute(name, on ? value : 'off');
}
const SPACE = { label: '', note: true };   // an empty row, to set parts of a menu apart
const go = (label, to, help) => ({ label, help, value: () => '>', opens: true, press: () => menu.show(to) });

let statsFrom = 'main';   // the stats can be opened from a few places
const stats = () => ({ label: 'STATS', help: 'Your streak, totals and records.', value: () => '>', opens: true, press: () => { statsFrom = menu.name; menu.show('stats'); } });
const many = (n, one) => `${n.toLocaleString()} ${n === 1 ? one : one + 'S'}`;
let told = {};   // what the end screen's buttons have to say for themselves

let newName = '', untouched = true;   // the name being typed for a saved look
let sureLook = 0;    // as below, for deleting one
let sureUntil = 0;   // deleting takes two presses
const UNITS = { time: 'MINUTES', words: 'WORDS', characters: 'CHARACTERS' };
const GOALS = { time: 'TIME', words: 'WORDS', characters: 'CHARACTERS', none: 'JUST A CLOCK' };

/** The running session in two parts, such as ['04:53 LEFT', '15 WORDS']. */
const progress = () => session ? session.readout(clock()).split('  ') : ['', ''];

/** Hidden behind the title: every look this person has saved, from both modes, one press apart. */
const quickLooks = {
  label: 'SAVED LOOKS',
  get help() { return presets.length ? 'Your saved looks, left and right.' : 'Save a look in Vibe and it\'ll be here too.'; },
  value: () => presets.some(p => p.id === settings.theme.id) ? settings.theme.name.toUpperCase() : 'BLOONKY',
  nudge: by => {
    if (!presets.length) return;
    const at = presets.findIndex(p => p.id === settings.theme.id);
    wear(presets[at < 0 ? (by > 0 ? 0 : presets.length - 1) : (at + by + presets.length) % presets.length].id);
    menu.anchor = null;   // a different font needs different room
  },
};

const menu = new Menu({
  main: () => ({ title: 'BLOONKY', aside: true, crown: quickLooks, rows: [
    go('SESSION', 'session', 'A timer, a goal, or No Stopping.'),
    go('WRITING', 'writing', 'Pages, stats and downloads.'),
    go('VIBE', 'vibe', 'How it all looks and sounds.'),
    go('LAYOUT', 'layout', 'Text size, margins, focus and typewriter.'),
    ...(document.fullscreenEnabled ? [{ label: 'FULL SCREEN', help: 'Fill the whole display.', value: () => document.fullscreenElement ? 'ON' : 'OFF',
      press: () => { if (document.fullscreenElement) document.exitFullscreen(); else document.documentElement.requestFullscreen().catch(() => {}); } }] : []),
  ] }),

  // Behind the button at the top right of the screen.
  about: () => ({ title: 'WHAT IS BLOONKY?', aside: false, rows: [], prose: [
    'A quiet place to write. Old screens to capture your magic.',
    `Just start typing. ${touch ? 'Tap MENU' : `Press ${escWorks() ? 'Esc' : slashKey}`} for the menu.`,
    '',
    { head: 'TWO WAYS TO WRITE' },
    { term: 'NO PRESSURE', text: 'Set a timer or a word goal, or just run a clock. Stop whenever you like and save your work.' },
    { term: 'NO STOPPING', text: 'Cures procrastination and/or writer\'s block. Pause too long and the screen glows red. Pause much longer than that and you lose everything.' },
    '',
    { head: 'FLOW' },
    'Write for two minutes without a real pause and the screen warms up. That\'s you, in flow.',
    '',
    { head: 'TWO KINDS OF SCREEN' },
    { term: 'CRT', text: 'Old monitors: glow, static, flicker.' },
    { term: 'MANUSCRIPT', text: 'A calm page in a book font.' },
    'Change it up in Vibe. Save your own looks.',
    '',
    { head: 'YOUR WRITING' },
    'It saves by itself, only in this browser. No account, and nobody else can see it. Clearing your browser data erases it, so download what you love. Check out your stats to see how you\'re doing.',
    '',
    'Love, Neil',
  ] }),

  writing: () => ({ title: 'WRITING', back: 'main', rows: [
    go('PAGES', 'pages', 'Start a new page or open an old one.'),
    stats(),
    { label: 'DOWNLOAD', help: 'This page as a text file.', off: !started || !ink.value, press: () => { download(); menu.close(); } },
    { label: 'DOWNLOAD ALL', value: () => many(allPages().length, 'PAGE'), help: 'Every page in one file. This browser has the only copy.', off: !allPages().length, press: () => { downloadAll(); menu.close(); } },
  ] }),

  vibe: () => {
    const { theme } = settings, mine = myLooks(), book = isBook(theme);
    return { title: 'VIBE', back: 'main', rows: [
      { label: 'MODE', value: () => book ? 'MANUSCRIPT' : 'CRT', help: book ? 'A quiet page in a book font.' : 'Old monitors, with all the glow.', nudge: switchType },
      { label: 'PRESET', value: () => theme.mine ? '-' : theme.name.toUpperCase(), help: theme.mine ? 'Left or right to go back to a preset.' : theme.help || 'Each one is a different monitor.',
        nudge: by => theme.mine ? crossOver() : wear(cycle(stock().map(t => t.id), theme.id, by)) },
      { label: 'MY LOOKS', value: () => theme.mine ? theme.name.toUpperCase() : mine.length ? '-' : 'NONE YET',
        help: theme.draft ? 'A new look. Save it below to keep it.' : told.look && told.look === theme.id ? 'Saved. It\'ll always be here.' : theme.mine ? 'Looks you\'ve made.' : mine.length ? 'Left or right to wear one of yours.' : 'Change anything below to start one.',
        nudge: by => { if (theme.mine) wear(cycle(mine.map(t => t.id), theme.id, by)); else if (mine.length) crossOver(); } },
      ...(book ? [{ label: 'PAGE', value: () => isLight(theme) ? 'LIGHT' : 'DARK', help: 'Light or dark, for any look here.', nudge: flipPage }] : []),
      { label: 'FONT', value: () => settings.font.name.toUpperCase(), help: 'Text size is in Layout.', nudge: by => pickFont(cycle(FONTS, settings.font, by)) },
      go('COLORS', 'colors', 'Text and background.'),
      go('PICTURE', 'picture', 'Glow, scanlines, motion and the frame.'),
      { label: 'SOUND', help: 'Keys, menus and a chime. 0 is off.', level: () => settings.volume,
        setLevel: v => { settings.volume = v; if (!sliding) { saveLook(); Sounds.key(); } },
        press: () => { settings.volume = settings.volume ? 0 : 0.6; saveLook(); Sounds.key(); } },
      { label: 'BACKGROUND', value: () => NOISES.find(([id]) => id === settings.background)[1], help: 'Something steady to write to.',
        nudge: by => { settings.background = cycle(NOISES.map(([id]) => id), settings.background, by); playBackground(); saveLook(); } },
      ...(settings.background === 'off' ? [] : [{ label: 'VOLUME', help: 'How loud the background is.', level: () => settings.backgroundLevel,
        setLevel: v => { settings.backgroundLevel = v; playBackground(); if (!sliding) saveLook(); } }]),
      ...(theme.draft ? [{ label: 'SAVE LOOK', value: () => told.full ? 'NO ROOM TO SAVE' : '>', opens: true, help: 'Name it and keep it in My Looks.', press: () => {
        const from = byId(theme.base);
        let n = 1;
        while (isMine(`MY LOOK ${n}`)) n++;
        newName = from && from.mine ? from.name : `MY LOOK ${n}`;
        untouched = true;
        menu.show('save');
      } }] : []),
      ...(theme.mine && !theme.draft ? [{ label: clock() < sureLook ? 'REALLY DELETE?' : 'DELETE LOOK',
        help: clock() < sureLook ? 'Press again to delete it for good.' : `Removes ${theme.name} for good. Asks once more first.`,
        press: () => { if (clock() < sureLook) { sureLook = 0; deletePreset(); } else sureLook = clock() + 5; } }] : []),
      { label: 'COPY LINK', value: () => clock() < (told.linkUntil || 0) ? told.link : '', help: 'Open it on another computer to get your looks and settings there.',
        press: () => copy(linkToHere()).then(ok => { told.link = ok ? 'COPIED' : 'COULDN\'T COPY'; told.linkUntil = clock() + 5; say(told.link); needsDraw = true; }) },
    ] };
  },

  // What a link from another computer opens onto.
  gift: () => {
    const n = gift ? gift.looks.length : 0, full = told.full ? 'NO ROOM TO SAVE' : '';
    const take = everything => { told.full = !acceptGift(everything); if (!told.full) { menu.close(); announce(everything ? 'ALL SET' : 'ADDED TO MY LOOKS IN VIBE'); } };
    return { title: n ? 'LOOKS FROM A LINK' : 'SETTINGS FROM A LINK', aside: false, rows: [
      { label: 'USE EVERYTHING', value: () => full, help: `${n ? `Adds ${n} ${n === 1 ? 'look' : 'looks'} and uses these settings.` : 'Uses these settings.'} Your writing stays put.`, press: () => take(true) },
      ...(n ? [{ label: 'JUST THE LOOKS', value: () => full || many(n, 'LOOK'), help: 'Adds them to My Looks. Nothing else changes.', press: () => take(false) }] : []),
      { label: 'NO THANKS', help: 'Leaves everything as it is.', press: () => menu.close() },
    ] };
  },

  // The only screen there is while a session is running, in either mode.
  current: () => {
    const danger = atRisk(), left = danger && session.warning(clock());
    return { title: left ? `STILL THERE?  ${left}` : 'CURRENT SESSION', aside: !danger, rows: [
      { label: 'PROGRESS', value: () => progress()[0], help: 'The clock is still running.' },
      { label: session && ['words', 'characters'].includes(session.plan.goal) ? 'TIME' : 'WRITTEN', value: () => progress()[1], help: 'So far this session.' },
      { label: danger ? 'SAVE AND STOP' : 'STOP SESSION', press: stopAndReview,
        help: danger ? `${touch ? 'Close' : escWorks() ? 'Esc' : slashKey} to keep writing. The clock is still running!` : 'Your writing stays put.' },
    ] };
  },

  session: () => {
    const p = settings.plan, changed = () => saveLook(), goals = p.danger ? ['time', 'words', 'characters'] : Object.keys(GOALS);
    if (!goals.includes(p.goal)) p.goal = 'time';
    return { title: 'SESSION', back: 'main', rows: [
      { label: 'SESSION TYPE', value: () => p.danger ? 'NO STOPPING' : 'NO PRESSURE',
        help: p.danger ? 'Stop typing and lose it all. Starts on a fresh page.' : 'Just you and a goal, on this page.',
        nudge: () => { p.danger = !p.danger; changed(); } },
      { label: 'GOAL', value: () => GOALS[p.goal], help: 'What you\'re writing toward.', nudge: by => { p.goal = cycle(goals, p.goal, by); changed(); } },
      ...(p.goal === 'none' ? [] : [{ label: 'AMOUNT', value: () => `${p[p.goal]} ${p[p.goal] === 1 ? UNITS[p.goal].slice(0, -1) : UNITS[p.goal]}`,
        help: touch ? 'Tap either side.' : 'Left and right, or type a number.',
        nudge: by => {
          const steps = STEPS[p.goal], now = p[p.goal];
          p[p.goal] = by > 0 ? steps.find(n => n > now) || now : [...steps].reverse().find(n => n < now) || now;
          changed();
        },
        digits: n => { p[p.goal] = clamp(n, 1, p.goal === 'time' ? 1440 : 999999); changed(); } }]),
      ...(p.goal === 'time' ? [{ label: 'CLOCK', value: () => p.countUp ? 'COUNTS UP' : 'COUNTS DOWN', help: 'Time spent or time left.', nudge: () => { p.countUp = !p.countUp; changed(); } }] : []),
      ...(p.danger ? [{ label: 'PAUSE LIMIT', value: () => `${p.grace} SECONDS`, help: 'Then it glows red. Five seconds later, it\'s all gone.', nudge: by => { p.grace = cycle(GRACES, p.grace, by); changed(); } }] : []),
      onOff('WORD COUNT', 'readout', 'Off hides the clock too. Move the mouse to peek.'),
      { label: 'ALLOW PASTE', value: () => p.paste ? 'ON' : 'OFF', help: 'Off means you type every word. Copying still works.', nudge: () => { p.paste = !p.paste; changed(); } },
      { label: 'STRICT MODE', value: () => p.strict ? 'ON' : 'OFF', help: 'On means you can only fix your latest word.', nudge: () => { p.strict = !p.strict; changed(); } },
      { label: 'BEGIN', help: 'The clock starts when you type.', press: beginSession },
    ] };
  },

  pages: () => {
    const sure = clock() < sureUntil, others = shelf();
    return { title: 'WRITING > PAGES', back: 'writing', rows: [
      { label: 'NEW PAGE', help: 'This one moves to the list below.', press: () => { newPage(); menu.close(); } },
      { label: sure ? 'REALLY DELETE?' : 'DELETE PAGE', off: !started || !ink.value,
        help: sure ? 'Press again to delete it for good.' : 'Asks once more first.',
        press: () => { if (sure) { sureUntil = 0; deletePage(); menu.close(); } else sureUntil = clock() + 5; } },
      ...(others.length ? [{ label: 'OTHER PAGES', note: true }] : []),
      ...others.map(p => ({
        label: (p.text.match(/\S.*/) || ['BLANK'])[0].slice(0, 60),
        value: () => `${new Date(p.when || 0).toLocaleDateString(undefined, { month: 'short', day: 'numeric' }).toUpperCase()}`,
        get help() { return `${countWords(p.text)} words. Swaps places with this page.`; },   // counted only when it's asked for
        press: () => { openPage(p.id); menu.close(); },
      })),
    ] };
  },

  layout: () => ({ title: 'LAYOUT', back: 'main', rows: [
    { label: 'TEXT SIZE', value: () => String(settings.size), help: 'Each look keeps its own.', nudge: by => resizeText(clamp(settings.size + by * 2, 12, 48)) },
    { label: 'MARGINS', value: () => sideMargin() ? `${sideMargin()} ${sideMargin() === 1 ? 'INCH' : 'INCHES'}` : 'AUTOMATIC',
      help: mostMargin() < 0.5 ? 'This window is too narrow.' : touch ? 'Space on each side.' : 'Space on each side. You can type a number.',
      nudge: by => { settings.margin = clamp(sideMargin() + by * 0.5, 0, mostMargin()); restyle(); },
      digits: n => { settings.margin = Math.min(n, mostMargin()); restyle(); } },
    onOff('CENTER', 'centered', 'Off lines everything up on the left.', () => tube.clearBurnIn()),
    onOff('TYPEWRITER', 'typewriter', 'Keeps your line mid-screen.', restyle),
    onOff('FOCUS', 'focus', 'Dims all but your paragraph.'),
    onOff('AUTOCORRECT', 'autocorrect', touch ? 'Lets your keyboard fix slips.' : 'Fixes slips like "teh". Backspace puts them back.', keyboardHelp),
  ] }),

  save: () => {
    const name = newName.trim(), taken = !isMine(name) && THEMES.some(t => t.name.toUpperCase() === name), ready = name && !taken;
    const help = taken ? 'That\'s one of the presets. Try another name.' : !name ? 'Give it a name first.' : isMine(name) ? `Replaces your ${name}.` : 'Adds it to My Looks.';
    const save = () => {
      if (!ready) return;
      told.full = !savePreset(name);
      if (!told.full) { told.look = settings.theme.id; menu.remembered.vibe = 2; }   // on My Looks, where it is now
      menu.show('vibe');
    };
    return { title: 'VIBE > SAVE LOOK', back: 'vibe', rows: [
      { label: 'NAME', value: () => newName + '_', help: touch ? 'Tap to change it.' : ready ? `Type a name, then press Enter. ${help}` : help,
        type: letter => {
          newName = letter === null ? (untouched ? '' : newName.slice(0, -1)) : ((untouched ? '' : newName) + letter.toUpperCase()).trimStart().slice(0, 18);
          untouched = false;
        },
        press: () => {
          if (!touch) { save(); return; }
          let typed = null;   // phones have no keyboard open here, so borrow the browser's own box
          try { typed = prompt('Name this look', newName); } catch { /* not allowed inside some websites; the suggested name will do */ }
          if (typed !== null) newName = typed.trim().toUpperCase().slice(0, 18);
        } },
      { label: 'SAVE', help, off: !ready, press: save },
    ] };
  },

  picture: () => ({ title: 'VIBE > PICTURE', back: 'vibe', rows: [
    ...SLIDERS.map(([label, key, low, high, help]) => ({
      label, help, off: key === 'glass' && !glassShows(), level: () => (settings.theme[key] - low) / (high - low),
      setLevel: v => { tweak(key, Number((low + v * (high - low)).toFixed(3))); if (key === 'curvature') resize(); },
    })),
    onOff('MOTION', 'motion', 'Flicker, jitter and the scan beam.'),
    onOff('MONITOR FRAME', 'frame', 'The plastic around the glass.', restyle),
    { label: 'DEGAUSS', help: 'Give the tube a good thump.', press: () => { menu.close(); degaussAt = clock(); Sounds.degauss(); } },
  ] }),

  colors: () => {
    const { theme } = settings, first = theme.draft && firstColors(), faint = contrast(theme.text, theme.back) < 3;
    const bar = (name, key, i, help) => ({
      label: name, help: faint ? 'Text and page are close. It may be hard to read.' : help,
      level: () => mixOf(key)[i],
      setLevel: v => {
        const hsl = [...mixOf(key)];
        hsl[i] = v;
        mixed[key] = { hex: toHex(hsl), hsl };
        tweak(key, mixed[key].hex);
      },
      paint: v => { const hsl = [...mixOf(key)]; return toHex([[v, 1, 0.55], [hsl[0], v, 0.5], [hsl[0], hsl[1], v]][i]); },
    });
    const three = (what, key, name) => [
      bar(`${what} COLOR`, key, 0, `Red round to violet, for ${name}.`),
      bar(`${what} RICHNESS`, key, 1, 'Gray at one end, vivid at the other.'),
      bar(`${what} BRIGHTNESS`, key, 2, 'Black at one end, white at the other.'),
    ];
    return { title: 'VIBE > COLORS', back: 'vibe', rows: [
      ...three('TEXT', 'text', 'your writing'), ...three('PAGE', 'back', 'the background'),
      { label: 'RESET COLORS', value: () => first ? first.name.toUpperCase() : '', help: 'Back to the colors you started from.', off: !first || (first.text === theme.text && first.back === theme.back), press: resetColors },
    ] };
  },

  done: () => {
    const r = review, t = tally(pastSessions());
    r.seen = true;
    const rows = [
      ...(saveFailed ? [{ label: 'NOT SAVED! DOWNLOAD IT NOW', help: 'This browser\'s storage is full or switched off.' }] : []),
      { label: 'WRITTEN', value: () => many(r.words, 'WORD'), help: r.record ? 'Your biggest session yet!' : 'New words this session.' },
      { label: 'TIME', value: () => r.time, help: 'First key to last.' },
      ...(r.speed ? [{ label: 'SPEED', value: () => `${r.speed} A MINUTE`, help: 'Average words a minute, pauses and all.' }] : []),
      ...(r.flow ? [{ label: 'IN FLOW', value: () => clockFace(r.flow), help: 'Your longest stretch without a real pause.' }] : []),
      { label: 'TODAY', value: () => many(t.today, 'WORD'), help: 'All of today\'s sessions.' },
      ...(t.streak ? [{ label: 'STREAK', value: () => many(t.streak, 'DAY'), help: 'Days in a row you hit a goal.' }] : []),
      SPACE, SPACE,
      { label: 'COPY', value: () => told.copy || '', help: 'The whole page, to your clipboard.', off: !ink.value,
        press: () => copy(ink.value).then(ok => { told.copy = ok ? 'COPIED' : 'COULDN\'T COPY'; say(told.copy); needsDraw = true; }) },
      { label: 'DOWNLOAD', value: () => told.download || '', help: 'The whole page as a text file.', off: !ink.value,
        press: () => { download(); told.download = 'CHECK DOWNLOADS'; } },
      { label: 'RESTART', help: settings.plan.danger ? 'Same session, fresh page. This one stays in Pages.' : 'Same session again. Your writing stays.', press: beginSession },
      stats(),
      SPACE,
      { label: 'MAIN MENU', help: saveFailed ? 'Download your writing first!' : touch ? 'Your writing is saved.' : 'Your writing is saved. Just type to carry on.', press: () => menu.show('main') },
    ];
    const first = saveFailed ? 'DOWNLOAD' : 'MAIN MENU';
    return { title: r.record ? `${r.word} A NEW RECORD` : r.word, aside: false, back: r.stopped ? 'main' : undefined, start: rows.findIndex(row => row.label === first), rows };
  },

  stats: () => {
    const t = tally(pastSessions()), hour = h => new Date(2000, 0, 1, h).toLocaleTimeString(undefined, { hour: 'numeric' }).replace(/\s/g, ' ').toUpperCase();   // some browsers use a space these fonts don't have
    return { title: statsFrom === 'writing' ? 'WRITING > STATS' : 'STATS', back: statsFrom, rows: !t.sessions ? [{ label: 'NOTHING YET', help: 'Finish a session and it\'ll show up.' }] : [
      { label: 'ALL TIME', value: () => many(t.words, 'WORD'), help: 'From every session, even lost ones.' },
      { label: 'TODAY', value: () => many(t.today, 'WORD'), help: 'Since midnight.' },
      { label: 'THIS WEEK', value: () => many(t.week, 'WORD'), help: 'Since Sunday.' },
      { label: 'STREAK', value: () => many(t.streak, 'DAY'), help: 'Days in a row you hit a goal.' },
      { label: 'SHOWED UP', value: () => many(t.sessions, 'TIME'), help: 'Every session counts, even lost ones.' },
      { label: 'BIGGEST', value: () => many(t.biggest, 'WORD'), help: 'Your biggest session.' },
      { label: 'LONGEST', value: () => clockFace(t.longest), help: 'Your longest session.' },
      ...(t.speed ? [{ label: 'USUAL SPEED', value: () => `${t.speed} A MINUTE`, help: 'Average words a minute, pauses and all.' }] : []),
      ...(t.hour !== null ? [{ label: 'BEST HOUR', value: () => hour(t.hour), help: 'When you write the most.' }] : []),
    ] };
  },

  lost: () => ({ title: 'SIGNAL LOST', aside: false, rows: [
    { label: `${lost} GONE FOREVER`, note: true },
    { label: 'TRY AGAIN', help: 'Same session, fresh page.', press: beginSession },
    { label: 'CHANGE SESSION', help: 'Try a gentler goal or a longer pause.', press: () => menu.show('session') },
    stats(),
    { label: 'BACK TO MY PAGE', help: 'Just as you left it.', press: () => menu.close() },
  ] }),
}, {
  keep: ['main', 'writing', 'vibe'],
  changed: () => { needsDraw = true; Sounds.hum(); },
  closed: () => { sureUntil = sureLook = 0; if (review && review.seen) review = null; told = {}; lastActivity = clock(); backToWriting(); },
  say,
});

function openMenu(name = session ? 'current' : review ? 'done' : 'main') {
  menu.show(name);
  $('menu').focus({ preventScroll: true });   // so stray keys can't reach the page
}

window.addEventListener('keydown', e => {
  if (e.isComposing) return;
  if (session && !e.repeat) session.alive(clock());
  if (offAt) { if (!e.metaKey && !e.ctrlKey) e.preventDefault(); return; }
  const shortcut = (e.metaKey || e.ctrlKey) && e.key === '/';   // Esc leaves full screen, so there's a second way in
  // On the end screen, typing simply carries on with the page.
  const carryOn = menu.name === 'done' && (/^\S$/u.test(e.key) || (e.key === ' ' && menu.screen.rows[menu.at].label === 'MAIN MENU'));
  if (carryOn && !e.metaKey && !e.ctrlKey && !e.altKey) { menu.close(); return; }
  if (shortcut || (e.key === 'Escape' && !menu.open && !e.repeat)) {
    e.preventDefault(); e.stopPropagation();
    if (menu.open) menu.close(); else openMenu();
  } else if (menu.open && menu.key(e)) { e.preventDefault(); e.stopPropagation(); }
}, true);

Sounds.setup(() => settings.volume > 0, () => settings.volume);

// ---- Life cycle ----

window.addEventListener('resize', resize);
if (window.visualViewport) visualViewport.addEventListener('resize', () => { needsDraw = true; });
screen.addEventListener('webglcontextlost', e => e.preventDefault());
screen.addEventListener('webglcontextrestored', () => { tube.build(); needsDraw = true; });

restore();
playBackground(true);
keyboardHelp();
document.fonts.load(fontCSS(settings.font, settings.size)).catch(() => {}).then(() => {
  resize();
  restyle();
  showHint();
  if (!embedded) backToWriting();   // don't grab the keyboard from the surrounding page
  readLink();
  requestAnimationFrame(tick);
});
})();
