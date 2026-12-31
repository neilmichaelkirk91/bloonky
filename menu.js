// The on-screen menu. It is drawn onto the same flat picture as the writing, so
// it goes through the tube with everything else: same glow, scanlines and curve.
//
// It works from lists of plain rows and knows nothing about what they do:
//   { label, value(), help, press(), nudge(-1 | 1), level(), setLevel(0..1), paint(0..1), digits(text), note, off, opens, type(letter | null) }
// where paint gives a slider's bar its own colors, opens means it leads to another
// screen, and type takes letters for a name (null for Backspace).

//
// A screen can also be something to read. Then it has `prose` instead of rows, a list of:
//   'a paragraph', '' (a gap), { head: 'A HEADING' }, { term, text } (side by side if there's room)

class Menu {
  /** screens: name → () => { title, back, rows, start, aside, crown }, where title is the
      way here ('VIBE > LOOK'), start is the row to begin on, aside says whether to keep
      clear of the writing, and crown is a hidden setting where the title is, found by
      going up past the top row. keep: the ones to hold the place in even after closing
      changed(): something needs redrawing. closed(): hand the keyboard back.
      say(text): for screen readers. */
  constructor(screens, { keep, changed, closed, say }) {
    this.screens = screens; this.keep = keep;
    this.changed = changed; this.closed = closed; this.say = say;
    this.name = null;
    this.at = 0; this.top = 0;
    this.remembered = {};   // which row each screen was left on
    this.typed = '';
    this.box = null;
    this.aside = true;      // out of the way of the writing, or front and center
    this.anchor = null;     // where it opened, so changing things doesn't move it under the pointer
  }
  get open() { return this.name !== null; }
  get screen() { return this.screens[this.name](); }

  show(name) {
    if (this.name) this.remembered[this.name] = this.at;
    this.name = name;
    this.typed = '';
    this.top = 0;
    const { rows, start = 0, aside = this.aside } = this.screen;   // the rest stay where they were opened from
    this.aside = aside;
    this.at = Math.max(0, Math.min(this.remembered[name] ?? start, rows.length - 1));
    if (!this.usable(rows[this.at])) this.at = Math.max(0, rows.findIndex(r => this.usable(r)));
    this.speak(true);
    this.changed();
  }
  close() {
    if (!this.open) return;
    this.remembered[this.name] = this.at;
    for (const name in this.remembered) if (!this.keep.includes(name)) delete this.remembered[name];
    this.name = null; this.box = this.anchor = null; this.typed = '';
    this.changed(); this.closed();
  }
  back() {
    const { back } = this.screen;
    if (back) this.show(back); else this.close();
  }

  /** The chosen row. -1 is the crown. */
  row(at = this.at) { const { rows, crown } = this.screen; return at < 0 ? crown : rows[at]; }
  usable(row) { return !!row && !row.note && !row.off; }
  move(step) {
    if (this.screen.prose) { this.wheel(step); return; }
    const { rows, crown } = this.screen, first = rows.findIndex(r => this.usable(r));
    this.typed = '';
    let to = Math.max(this.at, step < 0 ? 0 : -1);
    if (crown && step < 0 && this.at === first) to = -1;
    else do to = (to + step + rows.length) % rows.length; while (!this.usable(rows[to]) && to !== this.at);
    this.at = to;
    this.speak(); this.changed();
  }
  speak(title) {
    const { title: name, prose } = this.screen, row = this.row();
    if (prose) this.say([name, ...prose.map(p => p.head || (p.term ? `${p.term}: ${p.text}` : p))].filter(Boolean).join(' '));
    if (row) this.say([title && name.split(' > ').pop(), row.label, row.value && row.value(), row.level && `${Math.round(row.level() * 100)}`, row.help].filter(Boolean).join('. '));
  }

  /** Left and right: change a setting, or step in and out of screens. */
  nudge(row, step, repeat) {
    if (row.level) row.setLevel(Math.max(0, Math.min(1, Math.round((row.level() + step * 0.05) * 20) / 20)));
    else if (row.nudge) row.nudge(step);
    else {   // holding the key down shouldn't race through several screens
      if (repeat) return;
      if (step > 0 && row.opens) this.press(row);
      if (step < 0 && this.screen.back) this.back();
      return;
    }
    this.after();
  }
  press(row) {
    const name = this.name;
    if (row.press) row.press();
    else if (row.nudge) row.nudge(1);
    else return;
    if (this.name === name) this.after();   // a new screen has already introduced itself
  }
  after() {
    this.changed();
    if (!this.open) return;
    const { rows } = this.screen;   // rows can come and go when something changes
    this.at = Math.min(this.at, rows.length - 1);
    if (!this.usable(this.row())) this.at = Math.max(0, rows.findIndex(r => this.usable(r)));
    this.speak();
  }

  /** Returns true if the key was used. */
  key(e) {
    if (e.metaKey || e.ctrlKey || e.altKey) return false;
    const row = this.row();
    if (row && row.type && (e.key.length === 1 || e.key === 'Backspace')) {
      row.type(e.key.length === 1 ? e.key : null);
      this.after();
      return true;
    }
    if (/^\d$/.test(e.key) && row && row.digits) {
      this.typed = (this.typed + e.key).slice(-6);
      row.digits(Number(this.typed));
      this.after();
      return true;
    }
    this.typed = '';
    switch (e.key) {
      case 'ArrowUp': this.move(-1); break;
      case 'ArrowDown': this.move(1); break;
      case 'Tab': this.move(e.shiftKey ? -1 : 1); break;
      case 'ArrowLeft': if (row) this.nudge(row, -1, e.repeat); break;
      case 'ArrowRight': if (row) this.nudge(row, 1, e.repeat); break;
      case 'PageUp': case 'PageDown': if (this.screen.prose) this.wheel((e.key === 'PageUp' ? -1 : 1) * Math.max(1, this.box ? this.box.count - 2 : 1)); break;
      case 'Enter': case ' ': if (this.screen.prose && !e.repeat) this.back(); else if (row && !e.repeat) this.press(row); break;
      case 'Escape': if (!e.repeat) this.back(); break;
      case 'Backspace': if (!e.repeat && this.screen.back) this.back(); break;
      default: return e.key.length === 1;   // letters go nowhere while the menu is up
    }
    return true;
  }

  // ---- Mouse and touch. Points are in the flat picture. ----

  rowAt(x, y) {
    const b = this.box;
    if (!b || this.screen.prose || x < b.x || x > b.x + b.w) return -1;
    const n = Math.floor((y - b.rowsY) / b.rowH);
    return n >= 0 && n < b.count ? this.top + n : -1;
  }
  inside(x, y) { const b = this.box; return !!b && x >= b.x && x <= b.x + b.w && y >= b.y && y <= b.y + b.h; }
  hover(x, y) {
    const n = this.rowAt(x, y);
    if (n < 0 || n === this.at || !this.usable(this.screen.rows[n])) return;
    this.at = n; this.typed = '';
    this.changed();
  }
  /** Returns true if this started dragging a slider. */
  down(x, y) {
    if (!this.inside(x, y)) { this.close(); return false; }
    if (y < this.box.rowsY) {
      const { crown } = this.screen;
      if (crown && x < this.box.x + this.box.w * 0.55) { this.at = -1; this.nudge(crown, 1); } else this.back();
      return false;
    }
    const n = this.rowAt(x, y), row = this.screen.rows[n];
    if (n < 0 || !this.usable(row)) return false;
    this.at = n; this.typed = '';
    if (row.level) {   // the name only selects the row; the bar sets it
      if (this.onTrack(x)) { this.drag(x); return true; }
      this.speak(); this.changed();
      return false;
    }
    if (row.nudge && !row.press) this.nudge(row, x > this.box.valueX && x < this.box.valueX + this.box.valueW * 0.3 ? -1 : 1);
    else this.press(row);
    return false;
  }
  onTrack(x) { return x > this.box.trackX - this.box.rowH / 2; }
  drag(x) {
    const row = this.screen.rows[this.at], b = this.box;
    if (!row || !row.level) return;
    row.setLevel(Math.max(0, Math.min(1, Math.round((x - b.trackX) / b.trackW * 100) / 100)));
    this.changed();
  }
  wheel(step) {
    const { prose } = this.screen, rows = prose ? this.lines : this.screen.rows, most = Math.max(0, rows.length - (this.box ? this.box.count : rows.length));
    const top = Math.max(0, Math.min(most, this.top + step));
    if (top === this.top) return;
    this.top = top;
    if (prose) { this.changed(); return; }
    this.at = Math.max(top, Math.min(top + this.box.count - 1, this.at));
    if (!this.usable(rows[this.at])) this.at = Math.max(0, rows.findIndex((r, i) => i >= top && this.usable(r)));
    this.changed();
  }

  // ---- Drawing ----

  /** Works out the menu's size and place. cssFor(size): the writing font at a size.
      `view`: the visible middle of the picture, { x, y, width, height, bulge }.
      `textWidth`: the widest line of writing. The two sit side by side, mid-screen.
      Returns the clear space left for the writing, or null if there isn't enough. */
  place(c, view, cssFor, touch, textWidth) {
    if (this.screen.prose) return this.placeProse(c, view, cssFor, touch);
    const { rows } = this.screen, COLUMNS = 40;
    const beside = this.aside && view.width >= 1000;   // or else along the bottom
    c.save();
    c.font = cssFor(100);
    const ratio = c.measureText('ABCDEFGHIJKLMNOPQRSTUVWXYZ').width / 2600;   // an average capital
    c.restore();
    const near = view.width * 0.012, edge = view.width * 0.02 - view.bulge;
    // Beside the writing, it slims down a little if that saves covering any.
    const spare = beside && textWidth ? Math.max(view.width * 0.28, view.width - edge * 2 - near - textWidth) : Infinity;
    const w = Math.min(view.width * (beside ? 0.38 : 0.92), 640, spare), pad = Math.min(26, w * 0.05);
    let size = Math.min(26, 12.8 / ratio, (w - pad * 2) / COLUMNS / ratio);
    const available = view.height * 0.94, spacing = touch ? 2.3 : 1.55, extra = 5.6;   // title, help and margins, in rows
    size = Math.max(9, Math.min(size, Math.max(size * 0.72, available / ((rows.length + extra * 0.8) * spacing))));
    const cell = size * ratio, rowH = Math.round(Math.max(size * spacing, touch ? 34 : 0));
    const head = size * 2.6, foot = size * 3.6;
    const count = Math.max(1, Math.min(rows.length, Math.floor((available - head - foot) / rowH)));
    if (this.at < this.top) this.top = this.at;
    if (this.at >= this.top + count) this.top = this.at - count + 1;
    this.top = Math.max(0, Math.min(this.top, rows.length - count));
    const h = head + count * rowH + foot;
    const gap = view.width * 0.03, under = view.height - h - gap * 2, below = this.aside && !beside && under >= 150;
    if (beside && (!this.anchor || this.anchor.width !== view.width))
      this.anchor = { width: view.width, x: Math.max(edge, (view.width - w - (textWidth ? near + textWidth : 0)) / 2) };
    const x = Math.round(beside ? view.x + this.anchor.x : view.x + (view.width - w) / 2);
    const y = Math.round(below ? view.y + view.height - h - gap : view.y + (view.height - h) / 2);
    const valueW = Math.min(cell * 22, w * 0.56), right = x + w - pad;
    const trackW = cell * 13;
    this.box = { x, y, w, h, rowsY: y + head, rowH, count, valueX: right - valueW, valueW, trackX: right - cell * 4 - trackW, trackW, size, cell, pad, head, foot, right };
    if (beside) return { beside, x: x + w + near, y: view.y, width: view.x + view.width - edge - (x + w + near), height: view.height };
    return below ? { x: view.x, y: view.y + gap, width: view.width, height: under } : null;
  }

  /** The same for something to read: mid-screen, as large as fits, or scrolling if it can't. */
  placeProse(c, view, cssFor, touch) {
    const { prose } = this.screen, w = Math.round(Math.min(view.width * 0.92, 780)), pad = Math.min(30, w * 0.05), most = view.height * 0.94;
    const width = string => c.measureText(string).width;
    c.save();
    c.font = cssFor(100);
    const ratio = width('ABCDEFGHIJKLMNOPQRSTUVWXYZ') / 2600;
    let size = Math.min(22, 12 / ratio), cell, rowH, head, foot;
    for (;; size--) {
      c.font = cssFor(size);
      cell = size * ratio; rowH = Math.round(size * 1.4); head = size * 2.6; foot = size * 1.7;
      const room = w - pad * 2, terms = Math.max(...prose.map(p => p.term ? width(p.term) : 0)) + cell * 2.5, beside = room - terms > cell * 26;
      this.lines = [];
      const wrap = (text, x, term) => {
        let line = '';
        const end = () => { this.lines.push({ text: line, x, term }); term = undefined; };
        for (const word of text.split(' ')) {
          const longer = line ? line + ' ' + word : word;
          if (line && width(longer) > room - x) { end(); line = word; } else line = longer;
        }
        end();
      };
      for (const p of prose) {
        if (p.head) this.lines.push({ term: p.head });
        else if (!p.term) wrap(p, 0);
        else if (beside) wrap(p.text, terms, p.term);
        else { this.lines.push({}, { term: p.term }); wrap(p.text, 0); }
      }
      if (head + this.lines.length * rowH + foot <= most || size - 1 < 14) break;
    }
    c.restore();
    const count = Math.max(1, Math.min(this.lines.length, Math.floor((most - head - foot) / rowH))), h = head + count * rowH + foot;
    this.top = Math.max(0, Math.min(this.top, this.lines.length - count));
    const x = Math.round(view.x + (view.width - w) / 2), y = Math.round(view.y + (view.height - h) / 2);
    this.box = { x, y, w, h, rowsY: y + head + size * 0.4, rowH, count, size, cell, pad, head, foot, right: x + w - pad };
    return null;
  }

  /** Call place() first. `noEsc`: when Esc is taken, the shortcut that closes the menu instead. */
  draw(c, colors, cssFor, touch, noEsc) {
    const { title, back, rows, crown, prose } = this.screen;
    const { x, y, w, h, rowH, count, valueW, trackW, size, cell, pad, head, foot, right } = this.box;
    c.save();

    const { text, back: paper } = colors, line = Math.max(1.5, size / 12);
    c.fillStyle = paper; c.globalAlpha = 0.9; c.fillRect(x, y, w, h); c.globalAlpha = 1;
    c.strokeStyle = c.fillStyle = text; c.lineWidth = line;
    c.strokeRect(x, y, w, h);
    c.beginPath(); c.moveTo(x, y + head - size * 0.5); c.lineTo(x + w, y + head - size * 0.5);
    if (!prose) { c.moveTo(x, y + h - foot + size * 0.5); c.lineTo(x + w, y + h - foot + size * 0.5); }
    c.stroke();

    c.font = cssFor(size);
    c.textBaseline = 'middle';
    const fit = (string, width) => {
      if (c.measureText(string).width <= width) return string;
      while (string && c.measureText(string + '...').width > width) string = string.slice(0, -1);
      return string.trimEnd() + '...';
    };
    const middle = y + (head - size * 0.5) / 2;
    c.textAlign = 'right';
    const way = touch ? (back ? '< BACK' : 'CLOSE') : noEsc ? (back && !rows.some(row => row.type) ? `${/^CMD/.test(noEsc) ? 'DELETE' : 'BACKSPACE'}: BACK` : `${noEsc}: CLOSE`) : (back ? 'ESC: BACK' : 'ESC: CLOSE');
    c.globalAlpha = 0.6; c.fillText(way, right, middle); c.globalAlpha = 1;
    c.textAlign = 'left';
    // The way here, dimmed, then where this is. Too long, and it loses the beginning.
    const room = w - pad * 2 - c.measureText(way).width - cell, steps = title.split(' > ');
    while (steps.length > 1 && c.measureText(steps.join(' > ')).width > room) steps.shift();
    const crowned = crown && this.at < 0;
    if (crowned) {
      const top = y + size * 0.3, tall = head - size * 1.1;
      c.globalAlpha = 0.14; c.fillRect(x + pad * 0.5, top, w - pad, tall); c.globalAlpha = 1;
      c.fillRect(x + pad * 0.5, top, line * 2, tall);
    }
    const name = steps.pop(), here = crowned ? `< ${crown.value()} >` : name, path = steps.map(step => step + ' > ').join('');
    c.globalAlpha = 0.6; c.fillText(path, x + pad, middle); c.globalAlpha = 1;
    c.fillText(fit(here, room - c.measureText(path).width), x + pad + c.measureText(path).width, middle);

    if (prose) this.lines.slice(this.top, this.top + count).forEach((line, i) => {
      const mid = this.box.rowsY + (i + 0.5) * rowH;
      if (line.term) c.fillText(line.term, x + pad, mid);
      if (line.text) { c.globalAlpha = 0.85; c.fillText(line.text, x + pad + line.x, mid); c.globalAlpha = 1; }
    });
    else for (let i = 0; i < count; i++) {
      const row = rows[this.top + i], top = this.box.rowsY + i * rowH, mid = top + rowH / 2;
      const chosen = this.top + i === this.at && this.usable(row);
      c.fillStyle = text;
      c.globalAlpha = row.off ? 0.35 : 1;
      if (chosen) {   // a dim bar: a bright one's glow would drown the words on it
        c.globalAlpha = 0.14; c.fillRect(x + pad * 0.5, top + 1, w - pad, rowH - 2); c.globalAlpha = 1;
        c.fillRect(x + pad * 0.5, top + 1, line * 2, rowH - 2);
      }
      let room = w - pad * 2;
      if (row.level) {
        const { trackX } = this.box, level = row.level(), cells = 13, on = Math.round(level * cells);
        for (let k = 0; k < cells; k++) {
          let s = size * (k < on ? 0.62 : 0.16);
          if (row.paint) {   // the whole range shows, and the tallest block is where you are
            c.fillStyle = row.paint(k / (cells - 1));
            s = size * (k === Math.round(level * (cells - 1)) ? 1.15 : 0.45);
          }
          c.fillRect(trackX + k * cell + cell * 0.1, mid - s / 2, cell * 0.8, s);
          if (s > size) c.strokeRect(trackX + k * cell + cell * 0.1, mid - s / 2, cell * 0.8, s);   // or it could match the page and vanish
        }
        c.fillStyle = text;
        c.textAlign = 'right';
        c.fillText(String(Math.round(level * 100)), right, mid);
        room -= trackW + cell * 5;
      } else if (row.value) {
        let value = fit(row.value(), valueW);
        c.textAlign = 'right';
        if (row.nudge && !row.press && chosen) value = `< ${fit(row.value(), valueW - cell * 4)} >`;
        c.fillText(value, right, mid);
        room -= c.measureText(value).width + cell;
      }
      c.textAlign = 'left';
      c.fillText(fit(row.label, room), x + pad, mid);
      c.globalAlpha = 1;
    }
    // Little arrows when there's more above or below.
    c.fillStyle = text;
    const arrow = (cy, up) => {
      const s = size * 0.3, cx = x + w / 2;
      c.beginPath(); c.moveTo(cx - s, cy + (up ? s : -s) / 2); c.lineTo(cx + s, cy + (up ? s : -s) / 2); c.lineTo(cx, cy - (up ? s : -s) / 2); c.fill();
    };
    if (this.top > 0) arrow(this.box.rowsY - size * 0.22, true);
    if (this.top + count < (prose ? this.lines : rows).length) arrow(this.box.rowsY + count * rowH + size * (prose ? 0.5 : 0.22), false);

    const row = this.row(), help = (row && row.help) || '';
    c.globalAlpha = 0.75;
    const lines = [''];
    for (const word of help.split(' ')) {
      const longer = (lines[lines.length - 1] + ' ' + word).trim();
      if (c.measureText(longer).width > w - pad * 2) lines.push(word); else lines[lines.length - 1] = longer;
    }
    lines.slice(0, 2).forEach((l, i) => c.fillText(l, x + pad, y + h - foot + size * (1.45 + i * 1.25)));
    c.restore();
  }
}
