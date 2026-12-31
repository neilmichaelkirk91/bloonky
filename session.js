// Writing sessions: a timer or a goal, with or without No Stopping's danger.
//
// Only rules and arithmetic live here. It never touches the page, the screen or
// storage, and it is told the time (in seconds) rather than looking it up.

// No Stopping eases people in: the pause allowed starts doubled and comes down to
// what they picked. The menus don't mention it. It's meant to be felt, not read.
const WARMUP = 90;          // seconds
const LAST_CHANCE = 5;      // seconds of red and "Still there?" before the page is lost
const FLOW_AFTER = 120;     // seconds without a real pause before it counts as flow
const FLOW_PAUSE = 5;       // and how long a pause has to be to break it
const FINISH_PAUSE = 1.2;   // finish between words, or after a pause, never mid-word
const ASLEEP = 10;          // a gap this long means the computer slept, not the writer

const countWords = text => (text.match(/\S+/g) || []).length;
const countCharacters = text => [...text.replace(/[\r\n]/g, '')].length;
const clockFace = seconds => {
  const s = Math.max(0, Math.floor(seconds)), h = Math.floor(s / 3600), pad = n => String(n).padStart(2, '0');
  return (h ? h + ':' + pad(Math.floor(s / 60) % 60) : pad(Math.floor(s / 60))) + ':' + pad(s % 60);
};

class Session {
  /** plan: { danger, goal: 'time' | 'words' | 'characters' | 'none', amount, countUp, grace }
      Time goals are in minutes. `text` is what's already on the page. */
  constructor(plan, text) {
    this.plan = plan;
    this.before = { words: countWords(text), characters: countCharacters(text) };
    this.text = text;
    this.words = this.characters = 0;
    this.started = null;      // the clock waits for the first real keystroke
    this.lastTyped = this.lastTick = this.lastInput = 0;
    this.flowFrom = this.longestFlow = 0;   // when this run without a pause began, and the best one
    this.state = 'waiting';   // → running → done | lost
  }

  /** The page changed. `real` means new letters appeared, not just spaces or deletions. */
  changed(now, text, real) {
    this.text = text;
    this.words = Math.max(0, countWords(text) - this.before.words);
    this.characters = Math.max(0, countCharacters(text) - this.before.characters);
    if (this.state === 'waiting' || this.paused(now)) this.flowFrom = now;
    this.lastInput = now;
    if (this.flowing(now)) this.longestFlow = Math.max(this.longestFlow, now - this.flowFrom);
    if (!real) return;
    if (this.state === 'waiting') { this.state = 'running'; this.started = this.lastTick = now; }
    this.lastTyped = now;
  }

  /** Any sign of life during "Still there?" */
  alive(now) { if (this.warning(now) !== null) this.lastTyped = now; }

  tick(now) {
    if (this.state !== 'running') return this.state;
    const gap = now - this.lastTick;
    if (this.plan.danger && gap > ASLEEP) { this.started += gap; this.lastTyped += gap; this.lastInput += gap; this.flowFrom += gap; }
    this.lastTick = now;
    if (this.met(now) && (!/\S$/.test(this.text) || now - this.lastInput >= FINISH_PAUSE)) return this.end('done', now);
    if (this.plan.danger && now - this.lastTyped >= this.grace(now) + LAST_CHANCE) return this.end('lost', now);
    return this.state;
  }
  end(state, now) { this.state = state; this.ended = now; return state; }

  elapsed(now) { return this.started === null ? 0 : (this.ended || now) - this.started; }
  met(now) {
    const { goal, amount } = this.plan;
    if (goal === 'none') return false;
    return (goal === 'time' ? this.elapsed(now) / 60 : this[goal]) >= amount;
  }

  /** The pause allowed right now, in seconds. */
  grace(now) { return this.plan.grace * (2 - Math.min(this.elapsed(now) / WARMUP, 1)); }
  /** Long enough away from the keys to break the flow. Red showing always does. */
  paused(now) { return now - this.lastInput > (this.plan.danger ? Math.min(FLOW_PAUSE, this.grace(now)) : FLOW_PAUSE); }
  flowing(now) { return this.state === 'running' && !this.paused(now) && now - this.flowFrom >= FLOW_AFTER; }
  /** 0 while typing, 1 once the pause allowed has run out. */
  danger(now) {
    if (!this.plan.danger || this.state !== 'running') return 0;
    return Math.min(1, Math.max(0, (now - this.lastTyped) / this.grace(now)));
  }
  /** 0 until the pause allowed has run out, then up to 1 at the moment the page is lost. */
  urgency(now) {
    if (!this.plan.danger || this.state !== 'running') return 0;
    return Math.min(1, Math.max(0, (now - this.lastTyped - this.grace(now)) / LAST_CHANCE));
  }
  /** Seconds left in "Still there?", or null when it isn't showing. */
  warning(now) {
    if (!this.plan.danger || this.state !== 'running') return null;
    const over = now - this.lastTyped - this.grace(now);
    return over < 0 ? null : Math.max(1, Math.ceil(LAST_CHANCE - over));
  }

  /** The line shown at the bottom of the screen. */
  readout(now) {
    const { goal, amount, countUp } = this.plan, words = `${this.words} ${this.words === 1 ? 'WORD' : 'WORDS'}`;
    const t = this.elapsed(now);
    if (goal === 'time')
      return (countUp ? `${clockFace(Math.min(t, amount * 60))} OF ${clockFace(amount * 60)}`
                      : `${clockFace(Math.ceil(amount * 60 - t))} LEFT`) + `  ${words}`;
    if (goal === 'none') return `${clockFace(t)}  ${words}`;
    return `${this[goal]} OF ${amount} ${goal.toUpperCase()}  ${clockFace(t)}`;
  }
  /** What the stats remember: numbers only, never the writing. A clock left
      running long after the last key doesn't count as time spent writing. */
  record(now, how, when) {
    const seconds = Math.min(this.elapsed(now), this.lastInput - this.started + 60);
    return { when, words: this.words, seconds: Math.round(seconds), danger: this.plan.danger, how };   // how: done | stopped | lost
  }
  summary(now) { return `${this.words} ${this.words === 1 ? 'WORD' : 'WORDS'} IN ${clockFace(this.elapsed(now))}`; }
}

/** Everything the stats screen shows, from the list of past sessions. */
function tally(log, today = new Date()) {
  const midnight = back => { const d = new Date(today); d.setHours(0, 0, 0, 0); d.setDate(d.getDate() - back); return d.getTime(); };
  const words = list => list.reduce((sum, s) => sum + s.words, 0), since = time => words(log.filter(s => s.when >= time));
  const seconds = log.reduce((sum, s) => sum + s.seconds, 0);

  // Days in a row with a goal reached. Today still counts as open until it's over.
  const doneOn = back => log.some(s => s.how === 'done' && s.when >= midnight(back) && s.when < midnight(back - 1));
  let streak = 0;
  for (let back = doneOn(0) ? 0 : 1; doneOn(back); back++) streak++;

  const hours = new Array(24).fill(0);
  for (const s of log) hours[new Date(s.when).getHours()] += s.words;
  const most = Math.max(...hours);
  return {
    sessions: log.length, words: words(log), today: since(midnight(0)), week: since(midnight(today.getDay())), streak,
    biggest: Math.max(0, ...log.map(s => s.words)), longest: Math.max(0, ...log.map(s => s.seconds)),
    speed: speedOf(words(log), seconds), hour: most ? hours.indexOf(most) : null,
  };
}
/** Words a minute, or null when it's too short to mean anything. */
const speedOf = (words, seconds) => seconds >= 30 && words ? Math.max(1, Math.round(words / seconds * 60)) : null;

if (typeof module !== 'undefined') module.exports = { Session, countWords, countCharacters, clockFace, tally, speedOf };
