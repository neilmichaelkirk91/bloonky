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
  // Only in the browser: a quiet page in a book font, for people who came to write.
  { name: 'Manuscript', text: '#EFE2C8', back: '#16110C', font: 'Garamond', size: 26,
    curvature: 0.05, scanlineIntensity: 0.10, scanlineWidth: 1.00, glowAmount: 0.10,
    flickerIntensity: 0.04, rgbMaskIntensity: 0.00, burnInAmount: 0.10, jitterAmount: 0.00,
    backlightAmount: 0.10, chromaticAberration: 0.00, noiseAmount: 0.12, halation: 0.14,
    glowingLine: 0.00, horizontalSync: 0.00 },
  // Two looks made from Manuscript, kept as they were saved.
  { name: 'FEZ', from: 'Manuscript', text: '#211511', back: '#ede1cf', cursor: '#a4462d', font: 'Garamond', size: 26, centered: true, motion: true,
    curvature: 0.10, scanlineIntensity: 0.40, scanlineWidth: 1.00, glowAmount: 0.50,
    flickerIntensity: 0.05, rgbMaskIntensity: 0.00, burnInAmount: 0.08, jitterAmount: 0.10,
    backlightAmount: 0.20, chromaticAberration: 0.00, noiseAmount: 0.25, halation: 0.45,
    glowingLine: 0.00, horizontalSync: 0.00, glass: 0, tape: 0.25, help: 'Bone paper under heavy scanlines, on a soft tape.' },
  { name: 'LIGHTHOUSE', from: 'Manuscript', text: '#ffffff', back: '#0d0c0c', cursor: '#8d8d8d', font: 'Garamond', size: 26, centered: true, motion: true,
    curvature: 0.10, scanlineIntensity: 0.10, scanlineWidth: 1.00, glowAmount: 0.25,
    flickerIntensity: 0.05, rgbMaskIntensity: 0.00, burnInAmount: 0.07, jitterAmount: 0.05,
    backlightAmount: 0.05, chromaticAberration: 0.00, noiseAmount: 0.20, halation: 0.25,
    glowingLine: 0.00, horizontalSync: 0.00, glass: 0, tape: 0, help: 'White on black, with a little light around it.' },
];
// The three behind the menu's title.
const FAVORITES = ['FEZ', 'Nostromo', 'LIGHTHOUSE'];

// How much the glass itself shows. 0.5 is the strength it was designed at.
for (const theme of THEMES) {
  theme.glass ??= theme.name === 'Manuscript' ? 0 : 0.5;
  theme.tape ??= 0;
  theme.font ??= 'Courier';   // every theme has a font: Courier for CRTs, Garamond for Manuscript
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

// Manuscript's color schemes, from Break Through: quiet pages with near-neutral
// text at 7:1 contrast or better. [page, text, cursor] by day, then by night.
const SCHEMES = [
  { name: 'PARCHMENT', day: ['#f6f1e7', '#2a2319', '#b24f25'], night: ['#1a1510', '#d7cfbe', '#c8823e'], help: 'Warm cream paper, or candlelit brown at night.' },
  { name: 'OCEAN', day: ['#e7f2fa', '#1b2531', '#a55725'], night: ['#13212b', '#c7d2df', '#ca904c'], help: 'Pale blue, or blue-gray at night. Copper cursor.' },
  { name: 'FLORA', day: ['#eaf3e8', '#1f261d', '#9f5b27'], night: ['#141f16', '#ccd4c5', '#cc8a50'], help: 'Soft leaf green, or forest at night. Earthy orange cursor.' },
  { name: 'INK', day: ['#f0f0f0', '#181818', '#6c6c6c'], night: ['#0f0f0f', '#d7d7d7', '#8d8d8d'], help: 'Plain grays, nothing else.' },
  { name: 'MERIDIAN', day: ['#ede1cf', '#211511', '#a4462d'], night: ['#1e1110', '#d9c7b7', '#db744b'], help: 'Bone and dried blood, or embers at night. Red cursor.' },
  { name: 'VOID', day: ['#dadee5', '#151b24', '#285faf'], night: ['#13141f', '#c8d2de', '#5d95d2'], help: 'Overcast slate, or indigo at night. Blue cursor.' },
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
  motion: false, focus: true, sounds: false, volume: 0.6, readout: true,
  margin: null,   // inches on each side, 0 to leave it to the font, or null for usualMargin
  scheme: '', night: true,   // Manuscript's colors: '' is its own, or one of SCHEMES by day or night
  lastOf: {},   // the theme to go back to when switching between CRT and Manuscript
  tweaks: {},   // theme name → the sliders that have been moved, and colorKey() → the colors
  plan: { danger: false, goal: 'time', time: 15, words: 500, characters: 2000, countUp: false, grace: 5, paste: false },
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
let bend = null;            // how curved the picture is right now
let fresh = [];             // letters just typed, still hot: { at, born }
let warming = { name: null, from: -9 };   // the menu on screen, and when it began to come up
let lighting = { row: null, from: -9 };   // the same for the row that's selected
let notice = null;          // { text, until } shown on the status line
let hinting = true;         // the status line shows everything, not just the count
const clock = () => performance.now() / 1000;

const calm = matchMedia('(prefers-reduced-motion: reduce)');
/** How curved the picture should be. A menu off to the side would look lopsided, so
    the curve eases off while one is open. Not in the Picture menu, where it's one of
    the settings, and never once someone has picked a curve of their own. */
const properBend = () => {
  const { theme, tweaks } = settings, made = THEMES.find(t => t.name === theme.from);
  const picked = Number.isFinite((tweaks[theme.name] || {}).curvature) || (made && made.curvature !== theme.curvature);
  return theme.curvature * (menu.open && menu.name !== 'picture' && !picked ? 0.2 : 1);
};
/** Light pages have no dark for the glass to show up against. The same sum as in the shader. */
const glassShows = () => { const [r, g, b] = rgba(settings.theme.back); return r * 0.299 + g * 0.587 + b * 0.114 < 0.65; };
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
  const status = JSON.stringify(statusLine(now));
  if (!offAt && status !== lastStatus) { lastStatus = status; needsDraw = true; }

  // The curve and the menu ease in smoothly, whatever the film is doing. For people
  // who ask for less motion the curve just switches; the menu only fades, so it stays.
  const proper = properBend(), passed = Math.min(0.1, now - lastPulse);
  if (bend === null || calm.matches || Math.abs(proper - bend) < 0.0005) bend = proper; else bend += (proper - bend) * (1 - Math.exp(-passed * 12));
  if (menu.name !== warming.name) { warming = { name: menu.name, from: now }; lighting = { row: menu.at, from: -9 }; }
  if (menu.at !== lighting.row) lighting = { row: menu.at, from: now };
  const warm = menu.open ? Math.min(1, (now - warming.from) / 0.45) : 1, moving = bend !== proper || warm < 1;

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
    if (menu.open) menu.draw(page.ctx, clearColors(), menuFont, touch, escWorks() ? '' : slashKey);
    tube.setPicture(page.canvas, page.scale);
    needsDraw = false;
  }

  const caret = page.caret(Math.min(at, page.text.length));
  const inkX = caret.x - (page.width - window.innerWidth) / 2, inkY = caret.y - (page.height - window.innerHeight) / 2;
  ink.style.transform = `translate(${clamp(inkX, 0, window.innerWidth - 4)}px, ${clamp(inkY, 0, window.innerHeight - 30)}px)`;

  const t = settings.theme, still = !settings.motion, busy = menu.open || offAt > 0;
  const off = offAt ? clamp((now - offAt) / 1.0, 0, 1) : 0;
  // No Stopping: a pause makes the picture pulse deep red, faster and deeper as
  // time runs out. It stays under three beats a second: quicker red flashing can
  // set off seizures.
  const panic = session ? clamp((session.urgency(now) - 0.15) / 0.85, 0, 1) : 0;
  pulse = panic ? pulse + Math.min(0.1, now - lastPulse) * (still ? 0.45 + 0.9 * panic : 0.5 + 2.0 * panic * panic) : 0;
  lastPulse = now;
  // Each beat comes up quickly and dies away slowly, like phosphor.
  const at0 = pulse % 1, rise = Math.min(1, at0 / 0.28);
  const beat = at0 < 0.28 ? 0.08 + 0.92 * rise * rise * (3 - 2 * rise) : Math.exp(-(at0 - 0.28) * 3.5);
  const alarm = offAt ? 1 - off : Math.min(1, panic * 8) * (panic * 0.3 + beat * (0.4 + panic * 0.3));
  tube.frame(filmFrame / FPS, {
    ...t, cursorColor: rgba(t.cursor || t.text),
    textColor: rgba(t.text), backgroundColor: rgba(t.back),
    glowAmount: t.glowAmount + alarm * 0.7, halation: t.halation + alarm * 2.2,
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
let menuButton = null, counted = { text: null, words: 0 };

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
  const count = session && (settings.readout || hinting || menu.open) ? session.readout(now) : '';
  if (!hinting && started && !saveFailed) return { warning, notice: notice && notice.text, count };
  const words = pageWords();
  return {
    warning, notice: notice && notice.text,
    menu: touch ? 'MENU' : `${escWorks() ? 'ESC' : slashKey}: MENU`,
    count: count || (started ? `${words} ${words === 1 ? 'WORD' : 'WORDS'}` : ''),
    saved: saveFailed ? 'NOT SAVED! USE DOWNLOAD' : atRisk() ? 'NOT SAVED YET' : !started ? 'SAVES IN THIS BROWSER' : unsaved ? '' : 'SAVED',
  };
}

function drawStatus(c, now) {
  const s = statusLine(now), { text, back } = clearColors(), v = view();
  menuButton = null;
  c.save();
  c.textBaseline = 'middle'; c.textAlign = 'left';
  c.font = fontCSS(settings.font, 100);
  const ratio = c.measureText('ABCDEFGHIJKLMNOPQRSTUVWXYZ').width / 2600, natural = Math.min(22, 10.8 / ratio);
  if (!menu.open) {
    const parts = s.notice ? [s.menu, s.notice] : [s.menu, s.count, s.saved], line = parts.filter(Boolean).join('   ');
    if (line) {
      const size = Math.min(natural, v.width * 0.92 / ratio / line.length), cell = size * ratio;
      c.font = fontCSS(settings.font, size);
      const words = parts.filter(Boolean), wide = part => c.measureText(part).width;
      const w = words.reduce((sum, part) => sum + wide(part), cell * 3 * (words.length - 1)), h = size * 1.7, x = v.x + (v.width - w) / 2;
      // Flat position of a spot just above the bottom of the window.
      const y = Math.min(v.y + v.height - h * 0.9, page.height - h);
      c.fillStyle = back; c.fillRect(x - cell * 1.5, y - h / 2, w + cell * 3, h);
      c.fillStyle = text;
      let at = x;
      for (const part of words) {
        const width = wide(part);
        if (part === s.menu) {   // drawn as a key, so it reads as something to press
          menuButton = { x: at - cell * 1.5, y: y - Math.max(h, touch ? 44 : 0) / 2, w: width + cell * 3, h: Math.max(h, touch ? 44 : 0) };
          c.strokeStyle = text; c.lineWidth = Math.max(1.2, size / 13);
          c.strokeRect(at - cell * 0.7, y - h * 0.42, width + cell * 1.4, h * 0.84);
        }
        c.fillText(part, at, y);
        at += width + cell * 3;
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
//   bloonky.look    theme, sliders and other choices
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
function saveLook() {
  const { theme, font, size, centered, typewriter, motion, frame, focus, sounds, volume, readout, margin, scheme, night, lastOf, tweaks, plan } = settings;
  try {
    store(LOOK_KEY, { theme: theme.name, font: font.name, size, centered, typewriter, motion, frame, focus, sounds, volume, readout, margin, scheme, night, lastOf, tweaks, plan, usual });
  } catch { /* the look isn't worth interrupting anyone for */ }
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
// Themes that have changed name since someone may have saved them.
const RENAMED = { 'Neil Alien': 'Ishimura' };
function loadPresets() {
  const list = stored(PRESET_KEY), { font, size, motion, ...plain } = THEMES[0];   // to fill any gaps
  presets = (Array.isArray(list) ? list : []).filter(p => p && typeof p.name === 'string' && p.name).map(p => {
    const book = p.from === 'Manuscript', look = { ...plain, glass: book ? 0 : 0.5, font: book ? 'Garamond' : 'Courier', size: book ? 26 : 20 };
    for (const key in plain) if (typeof p[key] === typeof look[key]) look[key] = p[key];
    for (const key of ['text', 'back']) if (!/^#[0-9a-f]{6}$/i.test(look[key])) look[key] = THEMES[0][key];
    if (FONTS.some(f => f.name === p.font) && p.size >= 12 && p.size <= 48) Object.assign(look, { font: p.font, size: p.size });
    if (/^#[0-9a-f]{6}$/i.test(p.cursor)) look.cursor = p.cursor;
    for (const key of ['centered', 'motion']) if (typeof p[key] === 'boolean') look[key] = p[key];
    if (p.margin === null || Number.isFinite(p.margin)) look.margin = p.margin;
    return { ...look, from: RENAMED[p.from] || p.from, mine: true };
  });
}
// Someone's own look wins over a built-in one with the same name.
const everyTheme = () => [...THEMES.filter(t => !isMine(t.name)), ...presets];
/** Manuscript, or a look saved from it. Everything else is a CRT. */
const isBook = theme => theme.name === 'Manuscript' || theme.from === 'Manuscript';
/** A finished look made from Manuscript, with its own colors rather than a scheme. */
const standsAlone = theme => isBook(theme) && theme.name !== 'Manuscript';
const isMine = name => presets.some(p => p.name === name);

// Some themes bring their own centering, margins or motion. These are what to go back to.
const usual = {};
function rememberUsual() {
  const old = settings.theme;
  for (const key of ['centered', 'margin', 'motion']) if (!(key in old) || old[key] !== settings[key]) usual[key] = settings[key];
}
function wear(name) {
  rememberUsual();
  settings.theme = themed(name);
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
/** Change the font or size. It's kept with the current theme; the others have their own. */
function pickFont(font, size) {
  const { theme, tweaks } = settings, made = everyTheme().find(t => t.name === theme.name) || theme;
  size ??= font.name === made.font ? made.size : font.size;
  const { font: a, size: b, ...rest } = tweaks[theme.name] || {};
  if (font.name !== made.font || size !== made.size) Object.assign(rest, { font: font.name, size });
  if (Object.keys(rest).length) tweaks[theme.name] = rest; else delete tweaks[theme.name];
  Object.assign(theme, { font: font.name, size });
  themeFont();
}
/** From CRTs to Manuscript or back, to whichever was on last. */
function switchType() {
  const { theme, lastOf } = settings, book = !isBook(theme);
  lastOf[book ? 'crt' : 'book'] = theme.name;
  const last = everyTheme().find(t => t.name === lastOf[book ? 'book' : 'crt'] && isBook(t) === book);
  wear(last ? last.name : book ? 'Manuscript' : THEMES[0].name);
  menu.anchor = null;   // a different font needs different room
}
const ORIGINAL = { name: 'ORIGINAL', help: 'Cream on dark brown.' };
/** Everything the Scheme setting steps through: Manuscript's own colors, Break
    Through's, and any looks saved from Manuscript. */
const schemes = () => [ORIGINAL, ...SCHEMES, ...everyTheme().filter(standsAlone)];
const schemeNow = () => {
  const { theme, scheme } = settings;
  return schemes().find(s => standsAlone(theme) ? s.from && s.name === theme.name : s.name === (scheme || 'ORIGINAL')) || ORIGINAL;
};
function pickScheme(to) {
  if (to.from) { wear(to.name); return; }
  settings.scheme = to.day ? to.name : '';
  if (standsAlone(settings.theme)) { wear('Manuscript'); return; }
  settings.theme = themed('Manuscript');
  restyle();
}

/** Keep everything about how the page looks now as a theme. Returns whether it worked. */
function savePreset(name) {
  const { degrade, mine, from, ...look } = settings.theme, old = look.name;
  rememberUsual();
  const made = { ...look, name, from: from || old, font: settings.font.name, size: settings.size, centered: settings.centered, margin: settings.margin, motion: settings.motion };
  loadPresets();
  const at = presets.findIndex(p => p.name === name), list = [...presets];
  if (at < 0) list.push(made); else list[at] = made;
  try { store(PRESET_KEY, list); } catch { return false; }
  loadPresets();
  delete settings.tweaks[colorKey(old)]; delete settings.tweaks[old]; delete settings.tweaks[name];   // the changes live in the new one now
  settings.theme = themed(name);
  restyle();
  return true;
}
function deletePreset() {
  const { name, from } = settings.theme;
  loadPresets();
  try { store(PRESET_KEY, presets.filter(p => p.name !== name)); } catch { return; }
  delete settings.tweaks[name];
  wear(from);
  loadPresets();
}

/** Where color changes are kept. Each of Manuscript's schemes has its own. */
const colorKey = name => name === 'Manuscript' && settings.scheme ? `Manuscript ${settings.scheme} ${settings.night ? 'night' : 'day'}` : name;
/** A theme with this person's colors and slider changes on top. */
function themed(name) {
  const made = everyTheme().find(t => t.name === name) || THEMES[0], theme = { ...made, degrade: made.degrade ?? 0.5 }, tweaks = settings.tweaks[made.name] || {};
  for (const [, key, low, high] of SLIDERS) if (Number.isFinite(tweaks[key])) theme[key] = clamp(tweaks[key], low, high);
  if (FONTS.some(f => f.name === tweaks.font)) theme.font = tweaks.font;
  if (tweaks.size >= 12 && tweaks.size <= 48) theme.size = Number(tweaks.size);
  const scheme = made.name === 'Manuscript' && SCHEMES.find(s => s.name === settings.scheme), colors = settings.tweaks[colorKey(made.name)] || {};
  if (scheme) [theme.back, theme.text, theme.cursor] = scheme[settings.night ? 'night' : 'day'];
  for (const key of ['text', 'back']) if (/^#[0-9a-f]{6}$/i.test(colors[key])) theme[key] = colors[key];
  return age(theme);
}
/** Degrade: 0 is a healthy tube, 0.5 the theme as it was made, 1 is falling apart. */
function age(theme) {
  const made = everyTheme().find(t => t.name === theme.name) || theme, d = theme.degrade;
  for (const key in WEAR) theme[key] = d <= 0.5 ? made[key] * d * 2 : made[key] + (Math.max(made[key], WEAR[key]) - made[key]) * (d - 0.5) * 2;
  return theme;
}
/** Remember one change to the current theme. */
function tweak(key, value) {
  const { theme, tweaks } = settings, at = key === 'text' || key === 'back' ? colorKey(theme.name) : theme.name;
  theme[key] = value;
  tweaks[at] = { ...tweaks[at], [key]: value };
  if (!sliding) saveLook();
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
/** Back to the theme's own colors, keeping its slider changes. */
function resetColors() {
  const { theme, tweaks } = settings, at = colorKey(theme.name), { text, back, ...rest } = tweaks[at] || {};
  if (Object.keys(rest).length) tweaks[at] = rest; else delete tweaks[at];
  settings.theme = themed(theme.name);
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
function restore() {
  const look = stored(LOOK_KEY) || {}, plan = look.plan || {};
  if (look.tweaks && typeof look.tweaks === 'object') settings.tweaks = look.tweaks;
  loadPresets();
  for (const [was, now] of Object.entries(RENAMED)) {
    if (everyTheme().some(t => t.name === was)) continue;   // someone's own look has the old name
    if (look.theme === was) look.theme = now;
    if (look.lastOf && look.lastOf.crt === was) look.lastOf.crt = now;
    if (settings.tweaks[was]) { settings.tweaks[now] = { ...settings.tweaks[was], ...settings.tweaks[now] }; delete settings.tweaks[was]; }
  }
  if (SCHEMES.some(s => s.name === look.scheme)) settings.scheme = look.scheme;
  if (typeof look.night === 'boolean') settings.night = look.night;
  // For a day, schemes were saved as if they were hand-picked colors.
  const book = settings.tweaks.Manuscript, was = book && SCHEMES.flatMap(s => ['day', 'night'].map(time => ({ s, time }))).find(({ s, time }) => s[time][0] === book.back && s[time][1] === book.text);
  if (was) { settings.scheme = was.s.name; settings.night = was.time === 'night'; delete book.text; delete book.back; }
  if (look.lastOf && typeof look.lastOf === 'object') settings.lastOf = look.lastOf;
  settings.theme = themed(look.theme);
  if (look.usual && typeof look.usual === 'object') {
    const { centered, margin } = look.usual;
    if (typeof centered === 'boolean') usual.centered = centered;
    if (typeof look.usual.motion === 'boolean') usual.motion = look.usual.motion;
    if (margin === null || Number.isFinite(margin)) usual.margin = margin;
  }
  // Fonts used to follow people from theme to theme. Keep one that was picked on
  // purpose; a book font on a CRT, or the other way round, had only been carried along.
  const { theme } = settings, theirs = FONTS.find(f => f.name === look.font);
  if (theirs && theirs.name !== theme.font && !!theirs.book === isBook(theme)) {
    Object.assign(theme, { font: theirs.name, size: clamp(Number(look.size) || theirs.size, 12, 48) });
    settings.tweaks[theme.name] = { ...settings.tweaks[theme.name], font: theme.font, size: theme.size };
  }
  settings.font = FONTS.find(f => f.name === theme.font); settings.size = theme.size;
  for (const key of ['centered', 'typewriter', 'motion', 'frame', 'focus', 'sounds', 'readout'])
    if (typeof look[key] === 'boolean') settings[key] = look[key];
  if (Number.isFinite(look.margin)) settings.margin = clamp(look.margin, 0, 30);
  if (Number.isFinite(look.volume)) settings.volume = clamp(look.volume, 0, 1);
  for (const key of ['danger', 'countUp', 'paste']) if (typeof plan[key] === 'boolean') settings.plan[key] = plan[key];
  for (const key of ['time', 'words', 'characters']) if (plan[key] >= 1) settings.plan[key] = Math.min(999999, Math.floor(plan[key]));
  if (['time', 'words', 'characters', 'none'].includes(plan.goal)) settings.plan.goal = plan.goal;
  if (GRACES.includes(plan.grace)) settings.plan.grace = plan.grace;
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
  announce('THIS PAGE ISN\'T SAVED! DOWNLOAD IT FIRST');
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
    if (unsaved) { announce('YOUR PAGE ISN\'T SAVED YET, SO THIS CAN\'T START'); return; }
    // The page being written is already in storage. It isn't touched again until this is over.
    besideRun = { ...thisPage(), text: started ? ink.value : '' };
    ink.value = '';
  }
  started = true; needsLayout = true;
  review = null;
  session = new Session({ danger, goal: danger && goal === 'none' ? 'time' : goal, amount: settings.plan[goal] || settings.plan.time, countUp, grace }, ink.value);
  session.id = newId();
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
  const result = entry && { word, words: entry.words, time: clockFace(session.elapsed(clock())), stopped: how === 'stopped', speed: speedOf(entry.words, entry.seconds),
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
/** Puts the page on the clipboard. Returns whether it worked. */
async function copyPage() {
  try { await navigator.clipboard.writeText(ink.value); return true; } catch { /* not allowed inside some websites */ }
  const box = document.createElement('textarea'), before = document.activeElement;
  box.value = ink.value; box.readOnly = true;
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
ink.addEventListener('beforeinput', e => {
  if (session && !settings.plan.paste && /^insertFrom(Paste|Drop|Yank)/.test(e.inputType)) { e.preventDefault(); announce('NO PASTING DURING A SESSION', 3); }
});
let composing = false;   // part-way through an accent or a Japanese word, say
ink.addEventListener('compositionstart', () => { composing = true; });
ink.addEventListener('compositionend', () => { composing = false; });
ink.addEventListener('input', e => {
  byMouse = false;
  if (menu.open) menu.close();   // dictation and emoji pickers can get words past it
  started = true;
  const kind = e.inputType || '', real = /^insert/.test(kind) && /\S/.test(e.data || '');
  typed = true;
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
  const [x, y] = flatPoint(e), b = menuButton;
  if (menu.open) {
    const row = menu.screen.rows[menu.rowAt(x, y)];
    if (e.pointerType === 'touch' && !(row && row.level && menu.onTrack(x))) {   // could be a tap or a scroll
      swipe = { y, moved: false };
      screen.setPointerCapture(e.pointerId);
    } else if (menu.down(x, y)) { sliding = true; screen.setPointerCapture(e.pointerId); }
    return;
  }
  if (b && x >= b.x && x <= b.x + b.w && y >= b.y && y <= b.y + b.h) { openMenu(); return; }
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
    const [x, y] = flatPoint(e), b = menuButton;
    if (swipe && swipe.page) {
      if (Math.abs(swipe.from - e.clientY) > 10) swipe.moved = true;
      if (swipe.moved) { if (page.scrollTo(page.scroll + swipe.y - y)) scrolled(); swipe.y = y; }
    } else if (swipe && menu.open) {
      const rows = Math.trunc((swipe.y - y) / menu.box.rowH);
      if (Math.abs(swipe.y - y) > 10) swipe.moved = true;
      if (rows) { menu.wheel(rows); swipe.y -= rows * menu.box.rowH; }
    } else if (sliding) menu.drag(x); else if (menu.open && !swipe && e.pointerType !== 'touch') menu.hover(x, y);
    screen.classList.toggle('pressable', menu.open ? menu.rowAt(x, y) >= 0 : !!b && x >= b.x && x <= b.x + b.w && y >= b.y && y <= b.y + b.h);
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
  if (sliding) { saveLook(); if (menu.open && menu.name === 'sound') Sounds.key(); }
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
const SPACE = { label: '', note: true };   // an empty row, to set parts of a menu apart
const go = (label, to, help) => ({ label, help, value: () => '>', opens: true, press: () => menu.show(to) });

let statsFrom = 'main';   // the stats can be opened from a few places
const stats = () => ({ label: 'STATS', help: 'Your streak, totals and records.', value: () => '>', opens: true, press: () => { statsFrom = menu.name; menu.show('stats'); } });
const many = (n, one) => `${n.toLocaleString()} ${n === 1 ? one : one + 'S'}`;
let told = {};   // what the end screen's buttons have to say for themselves

let draft = '', untouched = true;   // the name being typed for a saved look
let sureLook = 0;    // as below, for deleting one
let sureUntil = 0;   // deleting takes two presses
const UNITS = { time: 'MINUTES', words: 'WORDS', characters: 'CHARACTERS' };
const GOALS = { time: 'TIME', words: 'WORDS', characters: 'CHARACTERS', none: 'NONE, JUST A CLOCK' };

/** The running session in two parts, such as ['04:53 LEFT', '15 WORDS']. */
const progress = () => session ? session.readout(clock()).split('  ') : ['', ''];

/** Hidden behind the title: three favorite looks, one press apart. */
const favorites = {
  label: 'FAVORITES', help: 'You found it. Left and right for three favorite looks.',
  value: () => FAVORITES.includes(settings.theme.name) ? settings.theme.name.toUpperCase() : 'BLOONKY',
  nudge: by => {
    const { theme, lastOf } = settings, at = FAVORITES.indexOf(theme.name);
    lastOf[isBook(theme) ? 'book' : 'crt'] = theme.name;
    wear(FAVORITES[at < 0 ? (by > 0 ? 0 : FAVORITES.length - 1) : (at + by + FAVORITES.length) % FAVORITES.length]);
    menu.anchor = null;   // a different font needs different room
  },
};

const menu = new Menu({
  main: () => ({ title: 'BLOONKY', aside: true, crown: favorites, rows: [
    go('MODE', 'session', 'A timer, a goal, or No Stopping mode.'),
    go('WRITING', 'writing', 'Your pages, your stats, and a copy to keep.'),
    go('VIBE', 'vibe', 'How it looks and sounds.'),
    go('LAYOUT', 'layout', 'Text size, margins, focus and typewriter.'),
    ...(document.fullscreenEnabled ? [{ label: 'FULL SCREEN', help: 'Fill the whole display.', value: () => document.fullscreenElement ? 'ON' : 'OFF',
      press: () => { if (document.fullscreenElement) document.exitFullscreen(); else document.documentElement.requestFullscreen().catch(() => {}); } }] : []),
  ] }),

  writing: () => ({ title: 'WRITING', back: 'main', rows: [
    go('PAGES', 'pages', 'Start a new page or go back to an old one.'),
    stats(),
    { label: 'DOWNLOAD', help: 'Keep this page as a text file.', off: !started || !ink.value, press: () => { download(); menu.close(); } },
    { label: 'DOWNLOAD EVERYTHING', value: () => many(allPages().length, 'PAGE'), help: 'All your pages in one file. This browser has the only copy.', off: !allPages().length, press: () => { downloadAll(); menu.close(); } },
  ] }),

  vibe: () => ({ title: 'VIBE', back: 'main', rows: [
    go('LOOK', 'look', 'CRT or manuscript, font, colors and picture.'),
    go('SOUND', 'sound', 'Typing sounds and how loud they are.'),
  ] }),

  // The only screen there is while a session is running, in either mode.
  current: () => {
    const danger = atRisk(), left = danger && session.warning(clock());
    return { title: left ? `STILL THERE?  ${left}` : 'CURRENT SESSION', aside: !danger, rows: [
      { label: 'PROGRESS', value: () => progress()[0], help: 'The clock keeps going while you\'re in here.' },
      { label: session && ['words', 'characters'].includes(session.plan.goal) ? 'TIME' : 'WRITTEN', value: () => progress()[1], help: 'So far, in this session.' },
      { label: danger ? 'SAVE AND STOP' : 'STOP THE SESSION', press: stopAndReview,
        help: danger ? `${touch ? 'Close' : escWorks() ? 'Esc' : slashKey} to keep writing. The clock is still running!` : 'Your writing stays right where it is.' },
    ] };
  },

  session: () => {
    const p = settings.plan, changed = () => saveLook(), goals = p.danger ? ['time', 'words', 'characters'] : Object.keys(GOALS);
    if (!goals.includes(p.goal)) p.goal = 'time';
    return { title: 'MODE', back: 'main', rows: [
      { label: 'MODE', value: () => p.danger ? 'NO STOPPING' : 'NO PRESSURE',
        help: p.danger ? 'Stop typing and lose it all. Starts on a fresh page; your other pages are safe.' : 'Just you and a goal. Works on the page you\'re on.',
        nudge: () => { p.danger = !p.danger; changed(); } },
      { label: 'GOAL', value: () => GOALS[p.goal], help: 'What you\'re writing toward.', nudge: by => { p.goal = cycle(goals, p.goal, by); changed(); } },
      ...(p.goal === 'none' ? [] : [{ label: 'HOW MUCH', value: () => `${p[p.goal]} ${p[p.goal] === 1 ? UNITS[p.goal].slice(0, -1) : UNITS[p.goal]}`,
        help: touch ? 'Tap either side to change it.' : 'Left and right to change it, or type a number.',
        nudge: by => {
          const steps = STEPS[p.goal], now = p[p.goal];
          p[p.goal] = by > 0 ? steps.find(n => n > now) || now : [...steps].reverse().find(n => n < now) || now;
          changed();
        },
        digits: n => { p[p.goal] = clamp(n, 1, p.goal === 'time' ? 1440 : 999999); changed(); } }]),
      ...(p.goal === 'time' ? [{ label: 'CLOCK', value: () => p.countUp ? 'COUNTS UP' : 'COUNTS DOWN', help: 'Time spent, or time left.', nudge: () => { p.countUp = !p.countUp; changed(); } }] : []),
      ...(p.danger ? [{ label: 'PAUSE ALLOWED', value: () => `${p.grace} SECONDS`, help: 'Doubled at first, then tightens over 90 seconds.', nudge: by => { p.grace = cycle(GRACES, p.grace, by); changed(); } }] : []),
      onOff('SHOW THE COUNT', 'readout', 'Off hides the clock and count until you move the mouse.'),
      { label: 'ALLOW PASTE', value: () => p.paste ? 'ON' : 'OFF', help: 'Off means every word gets typed. Copying always works.', nudge: () => { p.paste = !p.paste; changed(); } },
      { label: 'BEGIN', help: 'The clock starts when you do.', press: beginSession },
    ] };
  },

  pages: () => {
    const sure = clock() < sureUntil, others = shelf();
    return { title: 'WRITING > PAGES', back: 'writing', rows: [
      { label: 'NEW PAGE', help: 'A blank page. This one goes in the list below.', press: () => { newPage(); menu.close(); } },
      { label: sure ? 'REALLY DELETE IT?' : 'DELETE THIS PAGE', off: !started || !ink.value,
        help: sure ? 'Press again to delete it for good.' : 'Asks once more before it goes.',
        press: () => { if (sure) { sureUntil = 0; deletePage(); menu.close(); } else sureUntil = clock() + 5; } },
      ...(others.length ? [{ label: 'OTHER PAGES', note: true }] : []),
      ...others.map(p => ({
        label: (p.text.match(/\S.*/) || ['BLANK'])[0].slice(0, 60),
        value: () => `${new Date(p.when || 0).toLocaleDateString(undefined, { month: 'short', day: 'numeric' }).toUpperCase()}`,
        get help() { return `${countWords(p.text)} words. Open it; this page takes its place here.`; },   // counted only when it's asked for
        press: () => { openPage(p.id); menu.close(); },
      })),
    ] };
  },

  look: () => ({ title: 'VIBE > LOOK', back: 'vibe', rows: [
    { label: 'TYPE', value: () => isBook(settings.theme) ? 'MANUSCRIPT' : 'CRT', help: isBook(settings.theme) ? 'A quiet page in a book font.' : 'Old monitors, with all the glow.', nudge: switchType },
    ...(isBook(settings.theme) ? [
      { label: 'SCHEME', value: () => schemeNow().name.toUpperCase(), help: schemeNow().mine ? 'One of yours.' : schemeNow().help, nudge: by => pickScheme(cycle(schemes(), schemeNow(), by)) },
      { label: 'PAGE', value: () => standsAlone(settings.theme) ? 'AS SAVED' : !settings.scheme || settings.night ? 'DARK' : 'LIGHT', help: 'Every scheme comes in light and dark.', off: !schemeNow().day,
        nudge: () => { settings.night = !settings.night; settings.theme = themed('Manuscript'); restyle(); } },
    ] : [
      { label: 'THEME', value: () => settings.theme.name.toUpperCase(), help: isMine(settings.theme.name) ? 'One of yours.' : 'Each one is a different old monitor.',
        nudge: by => wear(cycle(everyTheme().filter(t => !isBook(t)).map(t => t.name), settings.theme.name, by)) },
    ]),
    { label: 'FONT', value: () => settings.font.name.toUpperCase(), help: 'Each look has its own. The menu follows along.', nudge: by => pickFont(cycle(FONTS, settings.font, by)) },
    go('COLORS', 'colors', 'Adjust the text and the background.'),
    go('PICTURE', 'picture', 'Fine-tune the glow, scanlines and the rest.'),
    onOff('MOTION', 'motion', 'Flicker, jitter and the moving scan beam.'),
    onOff('MONITOR FRAME', 'frame', 'Show the plastic around the glass.', restyle),
    { label: 'SAVE THIS LOOK', value: () => told.look || '>', opens: true, help: 'Keeps these colors, sliders and layout as your own.', press: () => {
      let n = 1;
      while (isMine(`MY LOOK ${n}`)) n++;
      draft = isMine(settings.theme.name) ? settings.theme.name : `MY LOOK ${n}`;
      untouched = true;
      menu.show('save');
    } },
    ...(isMine(settings.theme.name) ? [{ label: clock() < sureLook ? 'REALLY DELETE IT?' : 'DELETE THIS LOOK',
      help: clock() < sureLook ? 'Press again to delete it for good.' : `Removes ${settings.theme.name} from your themes. Asks once more first.`,
      press: () => { if (clock() < sureLook) { sureLook = 0; deletePreset(); told.look = 'DELETED'; } else sureLook = clock() + 5; } }] : []),
  ] }),

  layout: () => ({ title: 'LAYOUT', back: 'main', rows: [
    { label: 'TEXT SIZE', value: () => String(settings.size), help: 'How big your writing is in this look.', nudge: by => pickFont(settings.font, clamp(settings.size + by * 2, 12, 48)) },
    { label: 'SIDE MARGINS', value: () => sideMargin() ? `${sideMargin()} ${sideMargin() === 1 ? 'INCH' : 'INCHES'}` : 'AUTOMATIC',
      help: mostMargin() < 0.5 ? 'This window is too narrow for margins.' : touch ? 'Space on each side of your writing.' : 'Space on each side. Left and right, or type a number.',
      nudge: by => { settings.margin = clamp(sideMargin() + by * 0.5, 0, mostMargin()); restyle(); },
      digits: n => { settings.margin = Math.min(n, mostMargin()); restyle(); } },
    onOff('CENTER', 'centered', 'Center every line, or line them up on the left.', () => tube.clearBurnIn()),
    onOff('TYPEWRITER', 'typewriter', 'Keep the line you\'re writing mid-screen.', restyle),
    onOff('FOCUS', 'focus', 'Dim everything but the paragraph you\'re in.'),
  ] }),

  save: () => {
    const name = draft.trim(), taken = !isMine(name) && THEMES.some(t => t.name.toUpperCase() === name), ready = name && !taken;
    const help = taken ? 'That\'s a built-in theme. Try another name.' : !name ? 'Give it a name first.' : isMine(name) ? `Replaces your ${name}.` : 'Adds it to your themes.';
    const save = () => {
      if (!ready) return;
      told.look = savePreset(name) ? 'SAVED' : 'NO ROOM TO SAVE';
      menu.show('look');
    };
    return { title: 'VIBE > LOOK > SAVE THIS LOOK', back: 'look', rows: [
      { label: 'NAME', value: () => draft + '_', help: touch ? 'Tap to change it.' : ready ? `Type a name, then press Enter. ${help}` : help,
        type: letter => {
          draft = letter === null ? (untouched ? '' : draft.slice(0, -1)) : ((untouched ? '' : draft) + letter.toUpperCase()).trimStart().slice(0, 18);
          untouched = false;
        },
        press: () => {
          if (!touch) { save(); return; }
          let typed = null;   // phones have no keyboard open here, so borrow the browser's own box
          try { typed = prompt('Name this look', draft); } catch { /* not allowed inside some websites; the suggested name will do */ }
          if (typed !== null) draft = typed.trim().toUpperCase().slice(0, 18);
        } },
      { label: 'SAVE', help, off: !ready, press: save },
    ] };
  },

  picture: () => {
    const { theme, tweaks } = settings;
    return { title: 'VIBE > LOOK > PICTURE', back: 'look', rows: [
      ...SLIDERS.map(([label, key, low, high, help]) => ({
        label, help, off: key === 'glass' && !glassShows(), level: () => (theme[key] - low) / (high - low),
        setLevel: v => {
          tweak(key, Number((low + v * (high - low)).toFixed(3)));
          if (key === 'curvature') resize();
          if (key === 'degrade') age(theme);
        },
      })),
      { label: 'RESET THIS THEME', value: () => theme.name.toUpperCase(), help: 'Its colors, sliders and font go back to how they started.', off: !tweaks[theme.name] && !tweaks[colorKey(theme.name)],
        press: () => { delete tweaks[theme.name]; delete tweaks[colorKey(theme.name)]; settings.theme = themed(theme.name); themeFont(); } },
      { label: 'DEGAUSS', help: 'Give the tube a good thump.', press: () => { menu.close(); degaussAt = clock(); Sounds.degauss(); } },
    ] };
  },

  colors: () => {
    const { theme, tweaks } = settings, mine = tweaks[colorKey(theme.name)] || {}, faint = contrast(theme.text, theme.back) < 3;
    const bar = (name, key, i, help) => ({
      label: name, help: faint ? 'These two are close together, so it may be hard to read.' : help,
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
    return { title: 'VIBE > LOOK > COLORS', back: 'look', rows: [
      ...three('TEXT', 'text', 'your writing'), ...three('PAGE', 'back', 'the background'),
      { label: 'RESET COLORS', value: () => (isBook(theme) ? schemeNow() : theme).name.toUpperCase(), help: isBook(theme) ? 'Back to this scheme\'s own colors.' : 'Back to this theme\'s own colors.', off: !mine.text && !mine.back, press: resetColors },
    ] };
  },

  sound: () => ({ title: 'VIBE > SOUND', back: 'vibe', rows: [
    onOff('SOUNDS', 'sounds', 'Soft key taps, and a chime at your goal.', () => Sounds.key()),
    { label: 'VOLUME', help: 'How loud everything is.', off: !settings.sounds, level: () => settings.volume,
      setLevel: v => { settings.volume = v; if (!sliding) { saveLook(); Sounds.key(); } } },
  ] }),

  done: () => {
    const r = review, t = tally(pastSessions());
    r.seen = true;
    const rows = [
      ...(saveFailed ? [{ label: 'NOT SAVED! DOWNLOAD IT NOW', help: 'This browser\'s storage is full or switched off.' }] : []),
      { label: 'WRITTEN', value: () => many(r.words, 'WORD'), help: r.record ? 'Your biggest session yet!' : 'New words in this session.' },
      { label: 'TIME', value: () => r.time, help: 'From your first key to the end.' },
      ...(r.speed ? [{ label: 'SPEED', value: () => `${r.speed} A MINUTE`, help: 'Average words a minute, pauses and all.' }] : []),
      { label: 'TODAY', value: () => many(t.today, 'WORD'), help: 'Every session today, added up.' },
      ...(t.streak ? [{ label: 'STREAK', value: () => many(t.streak, 'DAY'), help: 'Days in a row with a goal reached.' }] : []),
      SPACE, SPACE,
      { label: 'COPY', value: () => told.copy || '', help: 'Puts the whole page on your clipboard.', off: !ink.value,
        press: () => copyPage().then(ok => { told.copy = ok ? 'COPIED' : 'COULDN\'T COPY'; say(told.copy); needsDraw = true; }) },
      { label: 'DOWNLOAD', value: () => told.download || '', help: 'Keeps the whole page as a text file.', off: !ink.value,
        press: () => { download(); told.download = 'CHECK DOWNLOADS'; } },
      { label: 'RESTART', help: settings.plan.danger ? 'The same session on a fresh page. This one stays in Pages.' : 'The same session again. Your writing stays right here.', press: beginSession },
      stats(),
      SPACE,
      { label: 'MAIN MENU', help: saveFailed ? 'Download your writing first!' : touch ? 'Your writing is saved.' : 'Your writing is saved. To carry on with it, just type.', press: () => menu.show('main') },
    ];
    const first = saveFailed ? 'DOWNLOAD' : 'MAIN MENU';
    return { title: r.record ? `${r.word} A NEW RECORD` : r.word, aside: false, back: r.stopped ? 'main' : undefined, start: rows.findIndex(row => row.label === first), rows };
  },

  stats: () => {
    const t = tally(pastSessions()), hour = h => new Date(2000, 0, 1, h).toLocaleTimeString(undefined, { hour: 'numeric' }).replace(/\s/g, ' ').toUpperCase();   // some browsers use a space these fonts don't have
    return { title: statsFrom === 'writing' ? 'WRITING > STATS' : 'STATS', back: statsFrom, rows: !t.sessions ? [{ label: 'NOTHING HERE YET', help: 'Finish a writing session and it\'ll show up.' }] : [
      { label: 'ALL TIME', value: () => many(t.words, 'WORD'), help: 'Written in sessions, even the ones you lost.' },
      { label: 'TODAY', value: () => many(t.today, 'WORD'), help: 'Since midnight.' },
      { label: 'THIS WEEK', value: () => many(t.week, 'WORD'), help: 'Since Sunday.' },
      { label: 'STREAK', value: () => many(t.streak, 'DAY'), help: 'Days in a row with a goal reached.' },
      { label: 'SHOWED UP', value: () => many(t.sessions, 'TIME'), help: 'Every session counts, even the ones you lost.' },
      { label: 'BIGGEST', value: () => many(t.biggest, 'WORD'), help: 'Your biggest session.' },
      { label: 'LONGEST', value: () => clockFace(t.longest), help: 'Your longest session.' },
      ...(t.speed ? [{ label: 'USUAL SPEED', value: () => `${t.speed} A MINUTE`, help: 'Average words a minute, pauses and all.' }] : []),
      ...(t.hour !== null ? [{ label: 'BEST HOUR', value: () => hour(t.hour), help: 'When most of your words get written.' }] : []),
    ] };
  },

  lost: () => ({ title: 'SIGNAL LOST', aside: false, rows: [
    { label: `${lost} GONE FOREVER`, note: true },
    { label: 'TRY AGAIN', help: 'Same session, fresh page.', press: beginSession },
    { label: 'CHANGE THE SESSION', help: 'Try a gentler goal or a longer pause.', press: () => menu.show('session') },
    stats(),
    { label: 'BACK TO MY PAGE', help: 'Your other writing is just as you left it.', press: () => menu.close() },
  ] }),
}, {
  keep: ['main', 'writing', 'vibe'],
  changed: () => { needsDraw = true; },
  closed: () => { sureUntil = sureLook = 0; if (review && review.seen) review = null; told = {}; lastActivity = clock(); backToWriting(); },
  say,
});

function openMenu() {
  menu.show(session ? 'current' : review ? 'done' : 'main');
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

Sounds.setup(() => settings.sounds, () => settings.volume);

// ---- Life cycle ----

window.addEventListener('resize', resize);
if (window.visualViewport) visualViewport.addEventListener('resize', () => { needsDraw = true; });
screen.addEventListener('webglcontextlost', e => e.preventDefault());
screen.addEventListener('webglcontextrestored', () => { tube.build(); needsDraw = true; });

restore();
document.fonts.load(fontCSS(settings.font, settings.size)).catch(() => {}).then(() => {
  resize();
  restyle();
  showHint();
  if (!embedded) backToWriting();   // don't grab the keyboard from the surrounding page
  requestAnimationFrame(tick);
});
})();
