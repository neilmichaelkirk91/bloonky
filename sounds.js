// Every sound is made from scratch, except the storm: that's a recording, loaded only if
// it's picked. The key tap and the background noises are Break Through's; the degauss
// thunk is the Mac app's.

const Sounds = (() => {
  const STORM = new URL('storm.m4a', document.currentScript.src).href;
  let ctx = null, thunk, switchOff, chime, lastTap = 0;

  function make(seconds, sample) {
    const rate = ctx.sampleRate, buffer = ctx.createBuffer(1, Math.floor(rate * seconds), rate), data = buffer.getChannelData(0);
    for (let i = 0; i < data.length; i++) data[i] = Math.max(-1, Math.min(1, sample(i / rate, 1 / rate)));
    return buffer;
  }
  const noise = () => Math.random() * 2 - 1, TAU = Math.PI * 2;

  function build() {
    let p = 0;
    thunk = make(0.55, (t, dt) => {
      p += TAU * (30 + 80 * Math.exp(-t * 4.5)) * dt;
      return (Math.sin(p) + Math.sin(p * 1.5) * 0.18 * Math.exp(-t * 8) + Math.exp(-t * 90) * noise() * 0.55)
           * Math.exp(-t * 5.5) * (1 - Math.exp(-t * 80)) * 0.55;
    });
    let q = 0, w = 0;   // a click, a falling whine and a soft thump
    switchOff = make(0.9, (t, dt) => {
      q += TAU * (2600 * Math.exp(-t * 6) + 60) * dt; w += TAU * (45 + 60 * Math.exp(-t * 14)) * dt;
      return (Math.exp(-t * 250) * noise() * 0.5 + Math.sin(q) * Math.exp(-t * 7) * 0.07 + Math.sin(w) * Math.exp(-t * 8) * 0.5) * 0.7;
    });
    chime = make(2.2, t => {   // a warm, low bell, eased in so it never startles
      const on = 1 - Math.exp(-t * 60);
      return on * 0.16 * (Math.sin(TAU * 392 * t) * Math.exp(-t * 2.2) + Math.sin(TAU * 588 * t) * Math.exp(-t * 3) * 0.6
                        + Math.sin(TAU * 784 * t) * Math.exp(-t * 4.5) * 0.25);
    });
  }

  /** Browsers only allow sound after a key or click, so this waits for the first one. */
  function ready() { return settingsOn() && open(); }
  function open() {
    const Context = window.AudioContext || window.webkitAudioContext;
    if (!Context) return false;
    if (!ctx) { ctx = new Context(); build(); }
    if (ctx.state !== 'running') ctx.resume().catch(() => {});
    return true;
  }
  let settingsOn = () => false, volume = () => 0.6;

  function play(buffer) {   // kept low, to sit with the soft key taps
    const source = ctx.createBufferSource(), gain = ctx.createGain();
    source.buffer = buffer; gain.gain.value = volume() * 0.6;
    source.connect(gain).connect(ctx.destination);
    source.start();
  }

  // ---- Background noise ----

  // Each is a long stereo loop. A voice is made fresh for each side, so the two differ.
  const LONG = 10, BLEND = 2;
  const wave = (times, t) => Math.sin(TAU * times * t / LONG);   // fits the loop a whole number of times
  const VOICES = {
    brown: () => { let last = 0; return () => (last = (last + 0.02 * noise()) / 1.02); },
    pink: () => {   // Paul Kellet's filter
      const b = [0, 0, 0, 0, 0, 0, 0];
      return () => {
        const w = noise();
        b[0] = 0.99886 * b[0] + w * 0.0555179; b[1] = 0.99332 * b[1] + w * 0.0750759; b[2] = 0.969 * b[2] + w * 0.153852;
        b[3] = 0.8665 * b[3] + w * 0.3104856; b[4] = 0.55 * b[4] + w * 0.5329522; b[5] = -0.7616 * b[5] - w * 0.016898;
        const sum = b[0] + b[1] + b[2] + b[3] + b[4] + b[5] + b[6] + w * 0.5362;
        b[6] = w * 0.115926;
        return sum;
      };
    },
    rain: rate => {   // a steady hiss, a little body under it, and drops landing nearby
      let low = 0, soft = 0, body = 0, drop = 0, fade = 0, near = 0;
      return t => {
        const w = noise();
        soft += (w - soft) * 0.42; low += (soft - low) * 0.12; body += (w - body) * 0.03;
        if (Math.random() < 34 / rate) { drop = Math.random() ** 3 * 1.6; fade = Math.exp(-1 / (rate * (0.002 + Math.random() * 0.006))); }
        drop *= fade; near += (w * drop - near) * 0.35;
        return (soft - low) * (1 + 0.12 * wave(1, t) + 0.08 * wave(3, t + 2)) + body * 0.7 + near;
      };
    },
    hum: () => {   // mains hum: the 60 a second of an old set left on, breathing slightly
      let hiss = 0;
      return t => {
        hiss += (noise() - hiss) * 0.2;
        const at = n => Math.sin(TAU * 60 * n * t), sway = 1 + 0.1 * wave(3, t) + 0.05 * wave(7, t + 1);
        return (at(1) * 0.8 + at(2) + at(3) * 0.28 + at(4) * 0.34 * (1 + 0.3 * wave(5, t)) + at(6) * 0.1) * sway + hiss * 0.12;
      };
    },
  };
  const LOUD = { brown: 0.13, pink: 0.075, rain: 0.07, hum: 0.075 };   // the average level at full volume, evened out by ear and meter

  function loop(kind) {
    const rate = ctx.sampleRate, n = Math.floor(rate * LONG), f = Math.floor(rate * BLEND), buffer = ctx.createBuffer(2, n, rate);
    for (let side = 0; side < 2; side++) {
      const voice = VOICES[kind](rate), data = buffer.getChannelData(side);
      for (let i = 0; i < rate; i++) voice(0);   // let it settle first
      for (let i = 0; i < n; i++) data[i] = voice(i / rate);
      // Carry on past the end and blend that into the start, so there's no seam.
      const steady = kind === 'hum';   // already meets itself exactly
      for (let i = 0; i < f && !steady; i++) { const x = i / f * Math.PI / 2; data[i] = data[i] * Math.sin(x) + voice((n + i) / rate) * Math.cos(x); }
      let sum = 0;
      for (let i = 0; i < n; i++) sum += data[i] * data[i];
      const even = LOUD[kind] / Math.sqrt(sum / n);
      for (let i = 0; i < n; i++) data[i] *= even;
    }
    return buffer;
  }

  let wanted = 'off', bedLevel = 0.4, bed = null, settling = 0;
  const loudness = () => bedLevel * bedLevel * (wanted === 'storm' ? 1.6 : 1);   // squared, as quiet settings need the finest control
  const glide = (param, to, seconds, from = ctx.currentTime) => param.setTargetAtTime(to, from, seconds / 3);

  function settle() {
    if (!ctx) return;
    if (bed && bed.kind !== wanted) {
      const old = bed;
      bed = null;
      old.gain.gain.cancelScheduledValues(ctx.currentTime);
      glide(old.gain.gain, 0, 0.8);
      setTimeout(old.stop, 1500);
    }
    if (bed || wanted === 'off') return;
    const gain = ctx.createGain(), kind = wanted;
    gain.gain.value = 0;
    gain.connect(ctx.destination);
    if (kind === 'storm') {
      const audio = new Audio(STORM), source = ctx.createMediaElementSource(audio);
      audio.loop = true;
      source.connect(gain);
      bed = { kind, gain, stop: () => { audio.pause(); audio.removeAttribute('src'); audio.load(); gain.disconnect(); } };
      const mine = bed;
      audio.play().catch(() => { if (bed === mine) bed = null; });   // not allowed yet, or no connection: the next key tries again
    } else {
      const source = ctx.createBufferSource();
      source.buffer = loop(kind); source.loop = true;
      source.connect(gain); source.start();
      bed = { kind, gain, stop: () => { source.stop(); gain.disconnect(); } };
    }
    glide(gain.gain, loudness(), 1.6);
  }
  function wake() {
    if (wanted !== 'off' && open() && !bed && !settling) settle();
  }
  for (const type of ['keydown', 'pointerup']) window.addEventListener(type, wake, true);

  // ---- The menu's hum ----

  let coil = null;
  function wind() {
    const tone = ctx.createBiquadFilter(), gain = ctx.createGain();
    tone.type = 'lowpass'; tone.frequency.value = 620; gain.gain.value = 0;
    const parts = [[1, 1], [2.003, 0.55], [2.997, 0.22]].map(([times, level]) => {   // a hair out of tune, so it's warm
      const part = ctx.createOscillator(), share = ctx.createGain();
      part.type = 'triangle'; share.gain.value = level;
      part.connect(share).connect(tone); part.start();
      return { part, times };
    });
    tone.connect(gain).connect(ctx.destination);
    coil = { parts, gain: gain.gain };
  }

  return {
    setup(on, level) { settingsOn = on; volume = level; },
    /** What plays behind the writing: off, brown, pink, rain, storm or hum, at 0 to 1.
        As the page opens it can only be remembered, for the first key or click. */
    background(kind, level, opening = false) {
      wanted = kind; bedLevel = level;
      if (opening || (kind !== 'off' && !open()) || !ctx) return;
      if (bed && bed.kind === kind) {
        bed.gain.gain.cancelScheduledValues(ctx.currentTime);
        glide(bed.gain.gain, loudness(), 0.2);
      }
      clearTimeout(settling);   // stepping through them shouldn't start every one
      settling = setTimeout(() => { settling = 0; settle(); }, 160);
    },
    get playing() { return bed && bed.kind; },
    /** A light, warm hum that swells and fades, for moving through a menu. `step` is
        how far from its usual note, in semitones. Moving again just keeps it up. */
    hum(step = 0) {
      if (!ready() || volume() <= 0) return;
      if (!coil) wind();
      const now = ctx.currentTime, { parts, gain } = coil;
      for (const { part, times } of parts) part.frequency.setTargetAtTime(116 * times * 2 ** (step / 12), now, 0.035);
      gain.cancelScheduledValues(now);
      gain.setValueAtTime(gain.value, now);
      gain.setTargetAtTime(0.045 * volume(), now, 0.03);
      gain.setTargetAtTime(0, now + 0.1, 0.16);
    },
    /** A soft tap: a puff of filtered noise with no note in it. It gets a little
        brighter with the danger, 0 to 1. */
    key(danger = 0) {
      if (!ready()) return;
      if (ctx.currentTime - lastTap < 0.012) return;   // a held key or a paste, not a drum roll
      lastTap = ctx.currentTime;
      if (volume() <= 0) return;
      const now = ctx.currentTime, long = 0.045;
      const source = ctx.createBufferSource(), tone = ctx.createBiquadFilter(), gain = ctx.createGain();
      source.buffer = make(long, t => noise() * Math.pow(1 - t / long, 2.5));   // new every time, so no two are alike
      tone.type = 'bandpass'; tone.frequency.value = 900 + Math.random() * 150 + danger * 700; tone.Q.value = 0.8;
      gain.gain.setValueAtTime((0.055 + Math.random() * 0.02) * volume() * 3, now);   // Break Through's slider goes to 300%
      gain.gain.exponentialRampToValueAtTime(0.0001, now + long);
      source.connect(tone).connect(gain).connect(ctx.destination);
      source.start(now); source.stop(now + long);
    },
    degauss() { if (ready()) play(thunk); },
    switchOff() {
      if (ready()) play(switchOff);
      if (!bed) return;   // the noise dies with the picture, then comes back
      const now = ctx.currentTime, { gain } = bed.gain;
      gain.cancelScheduledValues(now);
      glide(gain, 0, 0.5);
      glide(gain, loudness(), 2, now + 2.5);
    },
    chime() { if (ready()) play(chime); },
    get running() { return !!ctx && ctx.state === 'running'; },
  };
})();
