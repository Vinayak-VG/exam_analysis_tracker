/* The daily game: 20 missed questions, points, runs, levels and the streak.
   Everything here is worked out from the saved answers, so nothing can get out of step. */
const Game = {
  SIZE: 20, RIGHT: 10, RUN: 5, RUN_FROM: 3, SPARE_MAX: 2,
  LEVELS: [[0, 'Aspirant'], [400, 'Probationer'], [1200, 'Block Officer'], [2500, 'Sub-Divisional Magistrate'], [4500, 'District Collector'], [7500, 'Commissioner'], [11000, 'Secretary'], [15000, 'Cabinet Secretary']],

  /* ---- choosing the 20 ----
     1. Up to 5 places go to subjects that recent tests did not cover, one each, longest unseen first.
     2. The rest are shared between tests, each test getting 60% of the share of the one after it, so most are recent.
     3. Inside a test, topics take turns, and wrong and skipped questions keep their natural mix. */
  FADE: .6, RESERVE: 5, RECENT: 3,
  rank: q => Store.isDue(q.id) ? 0 : Store.isNew(q.id) ? 1 : Store.grow(q.id).stage < 3 ? 2 : 3,
  choose(pool, size = this.SIZE) {
    const tests = [...UPSC.tests].reverse(), chosen = [], used = new Map(), left = new Set(pool), count = { wrong: 0, skipped: 0 };
    const skippedShare = pool.filter(q => q.status === 'skipped').length / (pool.length || 1);
    const luck = new Map(pool.map(q => [q, Math.random()]));
    const take = list => { // the best next question from this list
      const lean = count.skipped < skippedShare * (chosen.length + 1) ? 'skipped' : 'wrong';
      const q = [...list].sort((a, b) => (used.get(a.topic) || 0) - (used.get(b.topic) || 0) || this.rank(a) - this.rank(b) || (b.status === lean) - (a.status === lean) || (b.rightPct + luck.get(b) * 30) - (a.rightPct + luck.get(a) * 30))[0];
      chosen.push(q); left.delete(q); used.set(q.topic, (used.get(q.topic) || 0) + 1); count[q.status]++;
      return q;
    };
    const open = f => [...left].filter(f);
    const recent = new Set(tests.slice(0, this.RECENT).flatMap(t => t.questions.map(q => q.subject)));
    const seen = s => Math.max(0, ...UPSC.mistakes().filter(q => q.subject === s).map(q => Store.grow(q.id).at || 0));
    [...new Set(open(q => this.rank(q) < 2 && !recent.has(q.subject)).map(q => q.subject))].sort((a, b) => seen(a) - seen(b)).slice(0, Math.min(this.RESERVE, Math.floor(size / 4)))
      .forEach(s => take(open(q => q.subject === s && this.rank(q) < 2)));
    /* ready ones first; then ones still waiting; then ones already in bloom */
    for (const ready of [q => this.rank(q) < 2, q => this.rank(q) === 2, () => true]) {
      const seats = new Map();
      while (chosen.length < size) {
        const t = tests.map((t, i) => ({ t, list: open(q => q.test === t && ready(q)), w: this.FADE ** i / ((seats.get(t) || 0) + 1) })).filter(x => x.list.length).sort((a, b) => b.w - a.w)[0];
        if (!t) break;
        take(t.list); seats.set(t.t, (seats.get(t.t) || 0) + 1);
      }
    }
    return this.order(chosen);
  },
  /* Start with the friendliest one, then avoid the same topic twice in a row */
  order(qs) {
    const rest = [...qs].sort((a, b) => b.rightPct - a.rightPct), out = rest.splice(0, 1);
    rest.sort(() => Math.random() - .5);
    while (rest.length) { const i = rest.findIndex(q => q.topic !== out[out.length - 1].topic); out.push(rest.splice(Math.max(0, i), 1)[0]); }
    return out;
  },

  /* ---- today's set ---- */
  start(date = Store.today()) {
    const d = Store.day(date);
    if (!d.set) { d.set = this.choose(UPSC.mistakes()).map(q => q.id); d.made = Date.now(); Store.save(); }
    return d;
  },
  state(date = Store.today()) {
    const d = Store.data.days[date] || {}, set = (d.set || []).filter(id => UPSC.question(id)), done = Object.keys(d.ans || {}).length;
    const size = set.length || Math.min(this.SIZE, UPSC.mistakes().length);
    return { size, done: Math.min(done, size), finished: !!set.length && done >= set.length, todo: set.filter(id => !d.ans[id]), ans: d.ans || {}, ...this.score(d.ans) };
  },
  score(ans) {
    let points = 0, run = 0, best = 0, right = 0; const steps = [];
    Object.entries(ans || {}).sort((a, b) => a[1][2] - b[1][2]).forEach(([id, [, ok]]) => {
      run = ok ? run + 1 : 0; best = Math.max(best, run); right += ok;
      const p = ok ? this.RIGHT + (run >= this.RUN_FROM ? this.RUN : 0) : 0;
      points += p; steps.push({ id, ok: !!ok, points: p, run });
    });
    return { points, run, bestRun: best, right, steps };
  },

  /* ---- streak ----
     A day counts when all of its questions are answered. Every 7 days in a row earn a spare day
     (two at most), which is used up by itself if she misses a day. */
  streak(today = Store.today()) {
    const days = Object.keys(Store.data.days).filter(d => d <= today && this.state(d).finished).sort(), marks = {};
    let now = 0, best = 0, spare = 0;
    if (days.length) for (let d = days[0]; d <= today; d = Store.today(1, d)) {
      if (days.includes(d)) { now++; marks[d] = 'done'; if (now % 7 === 0) spare = Math.min(this.SPARE_MAX, spare + 1); }
      else if (d === today) break;
      else if (now && spare) { spare--; marks[d] = 'spare'; }
      else { now = 0; spare = 0; }
      best = Math.max(best, now);
    }
    return { now, best, spare, marks, total: days.length, today: marks[today] === 'done' };
  },
  level() {
    const points = Object.values(Store.data.days).reduce((a, d) => a + this.score(d.ans).points, 0);
    const i = this.LEVELS.filter(l => l[0] <= points).length - 1, [from, name] = this.LEVELS[i], next = this.LEVELS[i + 1];
    return { points, i, name, next: next && next[1], toGo: next ? next[0] - points : 0, share: next ? (points - from) / (next[0] - from) : 1 };
  },

  /* ---- drawings ---- */
  flame: on => `<svg class="flame${on ? ' on' : ''}" viewBox="0 0 32 32" aria-hidden="true"><path class="outer" d="M16.5 2c1 5 8.500 8.500 8.500 17a9 9 0 0 1-18 .5C7 15 9.500 13 10 9.500c2 1 3 2.500 3.300 4.500C15.500 11 17 7 16.500 2z"/><path class="inner" d="M16.300 15c.7 2.800 4 4.300 4 8a4.300 4.300 0 0 1-8.600.2c0-2.500 1.600-3.200 1.900-5.200 1 .5 1.500 1.200 1.700 2.200 .9-1.300 1.300-3 1-5.200z"/></svg>`,
  week(today = Store.today()) {
    const { marks } = this.streak(today), first = Store.today(-((new Date(today + 'T12:00').getDay() + 6) % 7), today);
    return `<ol class="week">${[...'MTWTFSS'].map((l, i) => { const d = Store.today(i, first), m = marks[d], word = m === 'done' ? 'played' : m === 'spare' ? 'spare day used' : d === today ? 'today, not played yet' : d > today ? 'still to come' : 'not played';
      return `<li class="${m ? 'day-' + m : ''}${d === today ? ' today' : ''}"><span class="sr">${new Date(d + 'T12:00').toLocaleDateString('en-IN', { weekday: 'long' })}: ${word}</span><i aria-hidden="true">${m === 'done' ? '✓' : m === 'spare' ? '–' : ''}</i><span aria-hidden="true">${l}</span></li>`; }).join('')}</ol>`;
  },
  levelBar() {
    const l = this.level();
    return `<div class="level"><p><b>${l.name}</b><span>${l.points.toLocaleString('en-IN')} points${l.next ? `, ${l.toGo.toLocaleString('en-IN')} to ${l.next}` : ''}</span></p><div class="bar-track"><i style="width:${Math.max(2, l.share * 100)}%"></i></div></div>`;
  }
};
