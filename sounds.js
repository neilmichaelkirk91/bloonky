// Every sound is made from scratch, so there are no audio files to load.
// The key tap is Break Through's; the degauss thunk is the Mac app's.

const Sounds = (() => {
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
  function ready() {
    if (!settingsOn()) return false;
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

  return {
    setup(on, level) { settingsOn = on; volume = level; },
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
    switchOff() { if (ready()) play(switchOff); },
    chime() { if (ready()) play(chime); },
    get running() { return !!ctx && ctx.state === 'running'; },
  };
})();
