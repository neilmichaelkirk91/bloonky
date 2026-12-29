// BLOONKY: Blinky for the browser.
//
// How it fits together:
//   • An invisible <textarea> receives typing, so undo, paste, word-jumps and
//     international keyboards all behave the way the browser normally does them.
//   • `Page` works out where every character goes and draws the text, flat, onto
//     an off-screen canvas.
//   • `Tube` puts that flat picture through the CRT effects with WebGL2.

(() => {
'use strict';

// ---- Looks -------------------------------------------------------------------

// Same numbers as Sources/Theme.swift.
const THEMES = [
  { name: 'Blue Phosphor', text: '#4488FF', back: '#000510',
    curvature: 0.20, scanlineIntensity: 0.50, scanlineWidth: 1.00, glowAmount: 0.55,
    flickerIntensity: 0.22, rgbMaskIntensity: 0.20, burnInAmount: 0.22, jitterAmount: 0.10,
    backlightAmount: 0.10, chromaticAberration: 0.30, noiseAmount: 0.28, halation: 0.55,
    glowingLine: 0.18, horizontalSync: 0.10 },
  // The preset saved in the Mac app's Preferences.
  { name: 'Neil Alien', text: '#2FFF91', back: '#000000', font: 'Courier', size: 30,
    curvature: 0.078, scanlineIntensity: 0.46, scanlineWidth: 1.955, glowAmount: 0.524,
    flickerIntensity: 0.666, rgbMaskIntensity: 0.302, burnInAmount: 0.416, jitterAmount: 0.484,
    backlightAmount: 0.658, chromaticAberration: 0.842, noiseAmount: 0.779, halation: 0.667,
    glowingLine: 0.071, horizontalSync: 0.137 },
  { name: 'Nostromo', text: '#2fff91', back: '#000000',
    curvature: 0.18, scanlineIntensity: 0.45, scanlineWidth: 1.00, glowAmount: 0.48,
    flickerIntensity: 0.28, rgbMaskIntensity: 0.00, burnInAmount: 0.18, jitterAmount: 0.10,
    backlightAmount: 0.00, chromaticAberration: 0.00, noiseAmount: 0.30, halation: 0.45,
    glowingLine: 0.22, horizontalSync: 0.15 },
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
];

const FONTS = [
  { name: 'Courier', size: 26, css: '"Courier", "Courier New"' },
  { name: 'VT323', size: 28 },
  { name: 'Share Tech Mono', size: 24 },
  { name: 'Press Start 2P', size: 14, leading: 1.6 },   // its letters fill the whole line
];

const WELCOME = 'Welcome to BLOONKY.\n\nA distraction-free CRT writing app.\n\nStart typing...';
const CURSOR_BLINK_HZ = 0.46;
// Film cadence. Grain, flicker and jitter change 24 times a second; any faster
// and the eye averages them into a smooth, digital-looking picture.
const FPS = 24;

const settings = {
  theme: THEMES[0], font: FONTS[0], size: FONTS[0].size,
  centered: true, typewriter: true, frame: false,
  // Flicker starts off for anyone whose computer asks for reduced motion. The
  // Motion button overrides that, and the choice is remembered.
  motion: !matchMedia('(prefers-reduced-motion: reduce)').matches,
};

// How much bigger the tube is than the window. With the monitor frame off, the
// glass is just large enough for its corners to meet the window's corners.
const overscan = () => settings.frame ? 1 : 1 + settings.theme.curvature;

// Shown inside someone else's page.
const embedded = window.self !== window.top;

const $ = id => document.getElementById(id);
const screen = $('screen'), ink = $('ink'), bar = $('bar');
const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));
const rgba = hex => [1, 3, 5].map(i => parseInt(hex.slice(i, i + 2), 16) / 255).concat(1);

const fontCSS = (font, size) => `${size}px ${font.css || `"${font.name}"`}, monospace`;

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
    this.cell = m.width;
    const natural = m.fontBoundingBoxAscent + m.fontBoundingBoxDescent;
    this.lineHeight = Math.ceil(natural * (settings.font.leading || 1));
    this.ascent = m.fontBoundingBoxAscent + (this.lineHeight - natural) / 2;
    // The part of each side that curves out of view, plus a comfortable margin.
    const hidden = settings.frame ? 0 : (1 - (1 + settings.theme.curvature / 2) / overscan()) / 2;
    this.padX = this.width * hidden + Math.min(80, this.width * 0.1);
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

  /** Break one paragraph into lines. Offsets are relative to the paragraph. */
  wrap(para) {
    const starts = [], widths = [];
    if (/^[\x20-\x7e]*$/.test(para)) {
      for (let i = 0; i < para.length; i++) { starts.push(i); widths.push(this.cell); }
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
    return this.padX + (settings.centered ? (this.width - this.padX * 2 - line.l.width) / 2 : 0);
  }
  top(n) { return this.padY + n * this.lineHeight - this.scroll; }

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
    const n = Math.floor((y + this.scroll - this.padY) / this.lineHeight);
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

  draw(selStart, selEnd) {
    const c = this.ctx, { text, back } = settings.theme;
    c.setTransform(this.scale, 0, 0, this.scale, 0, 0);
    c.font = this.fontCSS;
    c.textBaseline = 'alphabetic';
    c.fillStyle = back;
    c.fillRect(0, 0, this.width, this.height);

    const first = clamp(Math.floor((this.scroll - this.padY) / this.lineHeight), 0, this.lines.length);
    const last = Math.min(this.lines.length, Math.ceil((this.scroll - this.padY + this.height) / this.lineHeight));
    for (let n = first; n < last; n++) {
      const line = this.lines[n], y = this.top(n);
      c.fillStyle = text;
      this.drawLine(line, y);
      const a = Math.max(selStart, line.start), b = Math.min(selEnd, line.end);
      const takesBreak = !line.l.wrapped && selStart <= line.end && selEnd > line.end;
      if (a < b || takesBreak) {
        const x = this.xOf(line, a), right = this.xOf(line, b) + (takesBreak ? this.cell / 2 : 0);
        c.save();
        c.beginPath(); c.rect(x, y, right - x, this.lineHeight); c.clip();
        c.fillRect(x, y, right - x, this.lineHeight);
        c.fillStyle = back;
        this.drawLine(line, y);
        c.restore();
      }
    }
  }
  drawLine(line, y) {
    const { starts, widths } = line.l, baseline = y + this.ascent;
    const string = this.text.slice(line.start, line.end);
    let x = this.left(line);
    if (/^[\x20-\x7e]*$/.test(string)) { this.ctx.fillText(string, x, baseline); return; }
    for (let k = 0; k < starts.length; k++) {
      const from = line.base + starts[k];
      const to = k + 1 < starts.length ? line.base + starts[k + 1] : line.end;
      const piece = this.text.slice(from, to);
      if (piece !== '\t') this.ctx.fillText(piece, x, baseline);
      x += widths[k];
    }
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

  /** New flat picture of the text: upload it and rebuild the glow. */
  setPicture(canvas, scale) {
    const gl = this.gl, w = canvas.width, h = canvas.height;
    this.pictureSize = [w, h];
    if (this.size !== `${w}x${h}`) {
      this.size = `${w}x${h}`;
      for (const t of this.targets) { gl.deleteFramebuffer(t.f); gl.deleteTexture(t.t); }
      this.targets = [];
      this.burn = [this.target(w, h), this.target(w, h)];
      this.glow = [2, 4, 8].map(d => ({ d, out: this.target(w / d, h / d), temp: this.target(w / d, h / d) }));
      this.wipe = true;
    }
    gl.activeTexture(gl.TEXTURE0);
    gl.bindTexture(gl.TEXTURE_2D, this.textTexture);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, gl.RGBA, gl.UNSIGNED_BYTE, canvas);

    const radius = [1.2, 3.2, 18];   // points, as in MetalView.swift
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
      gl.clearColor(0, 0, 0, 1);
      for (const b of this.burn) { gl.bindFramebuffer(gl.FRAMEBUFFER, b.f); gl.clear(gl.COLOR_BUFFER_BIT); }
      this.wipe = false;
    }
    values.time = time;
    values.frameStep = clamp(time - this.lastTime, 0, 0.25) * 24;
    values.resolution = this.pictureSize;   // the whole tube, including any part out of view
    this.lastTime = time;
    const [write, read] = this.burn;
    this.pass('persistence', write, { textTex: this.textTexture, prevPersist: read.t }, values);
    this.pass('crt', null, { tex: this.textTexture, persistTex: write.t,
      glowNear: this.glow[0].out.t, glowMid: this.glow[1].out.t, glowWide: this.glow[2].out.t }, values);
    this.burn.reverse();
  }
}

// ---- Putting it together -------------------------------------------------------------

const tube = new Tube(screen);
if (!tube.gl) {
  screen.hidden = bar.hidden = true;
  $('sorry').hidden = false;
  return;
}

const page = new Page();
let started = false;        // the welcome text stays until the first keystroke
let needsLayout = true, needsDraw = true;
let lastActivity = 0, degaussAt = 0;
let byMouse = false;        // the selection was last changed with the mouse
let goalX = null;           // column to aim for when moving up and down
let lastSelection = '', lastFilmFrame = -1;
const clock = () => performance.now() / 1000;

const shown = () => started ? ink.value : WELCOME;
const focusEnd = () => ink.selectionDirection === 'backward' ? ink.selectionStart : ink.selectionEnd;
const anchorEnd = () => ink.selectionDirection === 'backward' ? ink.selectionEnd : ink.selectionStart;

function select(anchor, focus) {
  ink.setSelectionRange(Math.min(anchor, focus), Math.max(anchor, focus), focus < anchor ? 'backward' : 'forward');
}
function scrolled() { tube.clearBurnIn(); needsDraw = true; }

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
  document.documentElement.style.setProperty('--ink', settings.theme.text);
  resize();   // the tube's size depends on the theme's curve
  tube.clearBurnIn();
}

function tick() {
  requestAnimationFrame(tick);
  if (tube.gl.isContextLost()) return;
  const now = clock();

  if (needsLayout) { page.layout(shown()); needsLayout = false; needsDraw = true; }

  // The selection can change without an event we can rely on (undo, word-jumps,
  // Select All from a menu), so compare it every frame.
  const from = started ? ink.selectionStart : page.text.length;
  const to = started ? ink.selectionEnd : page.text.length;
  const at = started ? focusEnd() : page.text.length;
  const selection = `${from},${to},${at}`;
  if (selection !== lastSelection) {
    lastSelection = selection;
    lastActivity = now;
    needsDraw = true;
    // In typewriter mode a click leaves the page where it is, or the text would
    // slide out from under a double-click or drag. The next key re-centres it.
    if (!(byMouse && settings.typewriter) && page.reveal(at)) scrolled();
  }

  // Typing shows at once; everything else waits for the next film frame.
  const filmFrame = Math.floor(now * FPS);
  if (!needsDraw && filmFrame === lastFilmFrame) return;
  lastFilmFrame = filmFrame;

  if (needsDraw) { page.draw(from, to); tube.setPicture(page.canvas, page.scale); needsDraw = false; }

  const caret = page.caret(at);
  const inkX = caret.x - (page.width - window.innerWidth) / 2, inkY = caret.y - (page.height - window.innerHeight) / 2;
  ink.style.transform = `translate(${clamp(inkX, 0, window.innerWidth - 4)}px, ${clamp(inkY, 0, window.innerHeight - 30)}px)`;

  const t = settings.theme, still = !settings.motion;
  tube.frame(filmFrame / FPS, {
    ...t,
    textColor: rgba(t.text), backgroundColor: rgba(t.back),
    flickerIntensity: still ? 0 : t.flickerIntensity,
    jitterAmount: still ? 0 : t.jitterAmount,
    glowingLine: still ? 0 : t.glowingLine,
    horizontalSync: still ? 0 : t.horizontalSync,
    cursorRect: from === to ? [caret.x / page.width, caret.y / page.height,
                               page.cell / page.width, page.lineHeight / page.height] : [0, 0, 0, 0],
    cursorStyle: 0, cursorVisible: 1,
    cursorBlinkRate: now - lastActivity < 0.5 ? 0 : CURSOR_BLINK_HZ,   // solid while typing
    focusRect: [0, 0, 0, 0],
    pixelScale: page.scale, bezel: settings.frame ? 1 : 0, overscan: overscan(),
    degaussTime: degaussAt,
  });
}

// ---- Saving ----
//
// The page and the look are kept in this browser's own storage. Nothing is sent
// anywhere.

const PAGE_KEY = 'bloonky.page', LOOK_KEY = 'bloonky.look';
let saveTimer = null, unsaved = false;

const stored = key => { try { return JSON.parse(localStorage.getItem(key)); } catch { return null; } };

function saveSoon() {
  unsaved = true;
  if (saveTimer === null) saveTimer = setTimeout(savePage, 400);
}
function savePage() {
  clearTimeout(saveTimer);
  saveTimer = null;
  if (!unsaved) return;
  try {
    localStorage.setItem(PAGE_KEY, JSON.stringify({ text: ink.value, cursor: focusEnd() }));
    unsaved = false;
    $('status').textContent = 'Saved in this browser';
    $('status').classList.remove('problem');
  } catch {   // storage is full or switched off
    $('status').textContent = 'NOT SAVED! Use Download';
    $('status').classList.add('problem');
    showBar();
  }
}
function saveLook() {
  const { theme, font, size, centered, typewriter, motion, frame } = settings;
  try {
    localStorage.setItem(LOOK_KEY, JSON.stringify({ theme: theme.name, font: font.name, size, centered, typewriter, motion, frame }));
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
function restore() {
  const look = stored(LOOK_KEY) || {};
  settings.theme = THEMES.find(t => t.name === look.theme) || settings.theme;
  settings.font = FONTS.find(f => f.name === look.font) || settings.font;
  settings.size = clamp(Number(look.size) || settings.font.size, 12, 48);
  for (const key of ['centered', 'typewriter', 'motion', 'frame'])
    if (typeof look[key] === 'boolean') settings[key] = look[key];
  $('theme').value = settings.theme.name;
  $('font').value = settings.font.name;
  for (const [id, key] of [['align', 'centered'], ['typewriter', 'typewriter'], ['motion', 'motion'], ['frame', 'frame']])
    $(id).setAttribute('aria-pressed', settings[key]);
  showPage(stored(PAGE_KEY));
}

// Another tab saved: follow it, so the two never overwrite each other.
window.addEventListener('storage', e => {
  if (e.key !== PAGE_KEY || e.newValue === null) return;
  clearTimeout(saveTimer);
  saveTimer = null;
  unsaved = false;
  showPage(stored(PAGE_KEY));
});
// Last chance before the tab closes or goes to the background.
window.addEventListener('pagehide', savePage);
document.addEventListener('visibilitychange', () => { if (document.hidden) savePage(); });
window.addEventListener('beforeunload', e => {
  savePage();
  if (unsaved) e.preventDefault();   // only warn when saving isn't working
});

function download() {
  const firstLine = (ink.value.match(/\S.*/) || [''])[0];
  const name = firstLine.replace(/[\\/:*?"<>|\u0000-\u001f]/g, '').replace(/\s+/g, ' ').slice(0, 40).replace(/^[.\s]+|[.\s]+$/g, '');
  const link = document.createElement('a');
  link.href = URL.createObjectURL(new Blob([ink.value], { type: 'text/plain;charset=utf-8' }));
  link.download = `${name || 'BLOONKY'}.txt`;
  link.click();
  setTimeout(() => URL.revokeObjectURL(link.href), 10000);
}
window.addEventListener('keydown', e => {
  if ((e.metaKey || e.ctrlKey) && !e.shiftKey && !e.altKey && e.key.toLowerCase() === 's') {
    e.preventDefault();
    if (started) download();
  }
});

// ---- Typing ----

ink.addEventListener('input', () => {
  byMouse = false;
  started = true;
  saveSoon();
  goalX = null;
  lastActivity = clock();
  needsLayout = true;
});

ink.addEventListener('keydown', e => {
  if (e.isComposing) return;
  byMouse = false;
  const mac = /Mac|iP(hone|ad)/.test(navigator.platform), cmd = mac ? e.metaKey : e.ctrlKey;
  if (e.key === 'Tab' && !e.shiftKey && !cmd && !e.altKey) {
    e.preventDefault();
    document.execCommand('insertText', false, '\t');   // unlike setting .value, this can be undone
    return;
  }
  if (!started) return;
  if (needsLayout) { page.layout(shown()); needsLayout = false; needsDraw = true; }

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
  const bend = (1 + settings.theme.curvature * (x * x + y * y) * 0.5) / overscan();
  return [(x * bend * 0.5 + 0.5) * page.width, (y * bend * 0.5 + 0.5) * page.height];
}

let drag = null, clicks = 0, lastClick = { time: 0, x: 0, y: 0 };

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
  ink.focus({ preventScroll: true });
  if (!started) return;
  byMouse = true;
  const near = Math.hypot(e.clientX - lastClick.x, e.clientY - lastClick.y) < 6;
  clicks = near && e.timeStamp - lastClick.time < 450 ? clicks + 1 : 1;
  lastClick = { time: e.timeStamp, x: e.clientX, y: e.clientY };
  goalX = null;
  const unit = unitAt(page.indexAt(...flatPoint(e)));
  if (e.shiftKey && clicks === 1) { const a = anchorEnd(); drag = { unit: [a, a] }; select(a, unit[1]); }
  else { drag = { unit }; select(...unit); }
  screen.setPointerCapture(e.pointerId);
});
screen.addEventListener('pointermove', e => {
  if (!drag) return;
  const [a, b] = unitAt(page.indexAt(...flatPoint(e)));
  if (a < drag.unit[0]) select(drag.unit[1], a); else select(drag.unit[0], Math.max(b, drag.unit[1]));
});
screen.addEventListener('click', () => ink.focus({ preventScroll: true }));   // phones only open the keyboard from a tap
for (const end of ['pointerup', 'pointercancel']) screen.addEventListener(end, () => { drag = null; });

screen.addEventListener('wheel', e => {
  if (e.ctrlKey) return;   // pinch-zoom
  if (embedded && document.activeElement !== ink) return;   // let the surrounding page scroll
  e.preventDefault();
  const unit = e.deltaMode === 1 ? page.lineHeight : e.deltaMode === 2 ? page.height : 1;
  if (page.scrollTo(page.scroll + e.deltaY * unit)) scrolled();
}, { passive: false });

// ---- Control bar ----

for (const t of THEMES) $('theme').add(new Option(t.name));
for (const f of FONTS) $('font').add(new Option(f.name));
const backToWriting = () => ink.focus({ preventScroll: true });

$('theme').addEventListener('change', e => {
  const theme = settings.theme = THEMES[e.target.selectedIndex];
  if (theme.font) {   // presets carry their own font
    settings.font = FONTS.find(f => f.name === theme.font);
    settings.size = theme.size;
    $('font').value = theme.font;
  }
  restyle(); backToWriting();
});
$('font').addEventListener('change', async e => {
  const font = FONTS[e.target.selectedIndex];
  backToWriting();
  await document.fonts.load(fontCSS(font, font.size)).catch(() => {});
  settings.font = font; settings.size = font.size;
  restyle();
});
const zoom = by => () => { settings.size = clamp(settings.size + by, 12, 48); restyle(); backToWriting(); };
$('smaller').addEventListener('click', zoom(-2));
$('larger').addEventListener('click', zoom(2));
$('download').addEventListener('click', () => { if (started) download(); backToWriting(); });

// Two clicks, so a stray one can't wipe the page. Undo brings the text back.
let newTimer = null;
const calmNew = () => { clearTimeout(newTimer); newTimer = null; $('new').textContent = 'New page'; };
$('new').addEventListener('click', () => {
  if (started && ink.value && newTimer === null) {
    $('new').textContent = 'Clear it?';
    newTimer = setTimeout(calmNew, 3000);
    return;
  }
  calmNew();
  backToWriting();
  if (started && ink.value) { ink.select(); document.execCommand('delete'); savePage(); }
});
$('align').addEventListener('click', e => {
  settings.centered = !settings.centered;
  e.currentTarget.setAttribute('aria-pressed', settings.centered);
  tube.clearBurnIn(); needsDraw = true; backToWriting();
});
$('typewriter').addEventListener('click', e => {
  settings.typewriter = !settings.typewriter;
  e.currentTarget.setAttribute('aria-pressed', settings.typewriter);
  restyle(); backToWriting();
});
$('motion').addEventListener('click', e => {
  settings.motion = !settings.motion;
  e.currentTarget.setAttribute('aria-pressed', settings.motion);
  backToWriting();
});
$('frame').addEventListener('click', e => {
  settings.frame = !settings.frame;
  e.currentTarget.setAttribute('aria-pressed', settings.frame);
  restyle(); backToWriting();
});
$('degauss').addEventListener('click', () => { degaussAt = clock(); backToWriting(); });
$('full').addEventListener('click', () => {
  if (document.fullscreenElement) document.exitFullscreen();
  else if (document.documentElement.requestFullscreen) document.documentElement.requestFullscreen().catch(() => {});
  backToWriting();
});
$('full').hidden = !document.fullscreenEnabled;   // also false when an embedding page forbids it

let hideTimer;
function hideBar() {
  bar.classList.add('away');
  if (!bar.matches(':hover, :focus-within')) screen.classList.add('writing');   // hides the pointer too
}
function showBar() {
  bar.classList.remove('away');
  screen.classList.remove('writing');
  clearTimeout(hideTimer);
  hideTimer = setTimeout(hideBar, 2500);
}
ink.addEventListener('input', hideBar);
bar.addEventListener('click', saveLook);
window.addEventListener('pointermove', showBar);
window.addEventListener('pointerdown', showBar);

// ---- Life cycle ----

window.addEventListener('resize', resize);
screen.addEventListener('webglcontextlost', e => e.preventDefault());
screen.addEventListener('webglcontextrestored', () => { tube.build(); needsDraw = true; });

restore();
document.fonts.load(fontCSS(settings.font, settings.size)).catch(() => {}).then(() => {
  resize();
  restyle();
  showBar();
  if (!embedded) backToWriting();   // don't grab the keyboard from the surrounding page
  requestAnimationFrame(tick);
});
})();
