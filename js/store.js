/* Everything she adds: reasons, notes, revision progress and every quiz answer.
   Kept in this browser, and online too once she signs in (js/cloud.js).
   Each entry carries the time it was made, so two copies can always be joined without losing either. */
const Store = {
  KEY: 'upsc.v2', key: 'upsc.v2', ok: true,
  blank: () => ({ v: 2, why: {}, notes: {}, grow: {}, days: {}, goal: null }),
  data: null,

  /* ---- reading and writing ---- */
  read(key) { try { return JSON.parse(localStorage.getItem(key)); } catch (e) { return null; } },
  load(key = this.KEY) {
    this.key = key;
    this.data = this.merge(this.blank(), this.read(key));
    if (key === this.KEY) { // progress from the first version of the site, which is left where it was
      const old = this.read('upsc.v1');
      if (old && !this.read('upsc.v1.moved')) { this.data = this.merge(this.data, this.upgrade(old)); if (this.write()) localStorage.setItem('upsc.v1.moved', '1'); }
    }
  },
  write() {
    try { localStorage.setItem(this.key, JSON.stringify(this.data)); this.ok = true; } catch (e) { this.ok = false; }
    return this.ok;
  },
  save() { this.write(); document.dispatchEvent(new CustomEvent('store')); },
  upgrade(d) {
    const out = this.blank(), stamp = o => Object.fromEntries(Object.entries(o || {}).map(([k, v]) => [k, [v, 1]]));
    out.why = stamp(d.why); out.notes = stamp(d.notes);
    Object.entries(d.grow || {}).forEach(([k, g]) => { out.grow[k] = { ...g, at: 1 }; });
    if (d.goal != null) out.goal = [d.goal, 1];
    return out;
  },

  /* Joins two copies. Order does not matter, and joining twice changes nothing. */
  merge(a, b) {
    if (!b) return a;
    const out = this.blank();
    const pick = (x, y, better) => { const m = { ...x }; Object.entries(y || {}).forEach(([k, v]) => { if (!(k in m) || better(v, m[k])) m[k] = v; }); return m; };
    const tie = (v, w) => JSON.stringify(v) > JSON.stringify(w);
    const newer = (v, w) => v[v.length - 1] > w[w.length - 1] || (v[v.length - 1] === w[w.length - 1] && tie(v, w));
    const older = (v, w) => v[2] < w[2] || (v[2] === w[2] && tie(v, w));
    out.why = pick(a.why, b.why, newer); out.notes = pick(a.notes, b.notes, newer);
    out.goal = !a.goal ? b.goal || null : !b.goal ? a.goal : newer(b.goal, a.goal) ? b.goal : a.goal;
    out.grow = pick(a.grow, b.grow, (v, w) => v.at > w.at || (v.at === w.at && (v.tries > w.tries || (v.tries === w.tries && tie(v, w)))));
    new Set([...Object.keys(a.days || {}), ...Object.keys(b.days || {})]).forEach(d => {
      const x = (a.days || {})[d] || {}, y = (b.days || {})[d] || {}, day = {};
      const first = !x.set ? y : !y.set ? x : x.made < y.made || (x.made === y.made && !tie(x.set, y.set)) ? x : y;
      if (first.set) { day.set = first.set; day.made = first.made; }
      day.ans = pick(x.ans, y.ans, older); day.more = pick(x.more, y.more, newer3);
      out.days[d] = day;
    });
    function newer3(v, w) { return v[2] > w[2] || (v[2] === w[2] && tie(v, w)); }
    return out;
  },
  /* The same data always gives the same text, whatever order it was added in */
  text(d) { return JSON.stringify(d, (k, v) => v && typeof v === 'object' && !Array.isArray(v) ? Object.fromEntries(Object.keys(v).sort().map(x => [x, v[x]])) : v); },

  today(plus = 0, from) {
    const d = from ? new Date(from + 'T12:00') : new Date(); d.setDate(d.getDate() + plus);
    return [d.getFullYear(), String(d.getMonth() + 1).padStart(2, '0'), String(d.getDate()).padStart(2, '0')].join('-');
  },

  /* ---- reasons and notes ---- */
  WHY: {
    unknown: 'Didn’t know it',
    mixed: 'Mixed up two things',
    misread: 'Misread the question',
    guess: 'Guess went wrong',
    doubt: 'Knew it, doubted it',
    hunch: 'Had a hunch, left it',
    time: 'Ran out of time'
  },
  whyFor: q => q.status === 'skipped' ? ['unknown', 'hunch', 'time'] : ['unknown', 'mixed', 'misread', 'guess', 'doubt'],
  why(id) { return (this.data.why[id] || [])[0] || ''; },
  setWhy(id, v) { this.data.why[id] = [this.why(id) === v ? '' : v, Date.now()]; this.save(); },
  note(id) { return (this.data.notes[id] || [])[0] || ''; },
  setNote(id, v) { v = v.trim(); if (v !== this.note(id)) { this.data.notes[id] = [v, Date.now()]; this.save(); } },
  goal() { return this.data.goal ? this.data.goal[0] : null; },
  setGoal(v) { this.data.goal = [v, Date.now()]; this.save(); },

  /* ---- spaced revision ----
     stage 0 seed, 1 sprout, 2 bud, 3 bloom. A right answer on or after the due day
     moves up a stage; a wrong one goes back to seed. */
  STAGES: ['Seed', 'Sprout', 'Bud', 'Bloom'],
  GAP: [1, 3, 7, 0],
  grow(id) { return this.data.grow[id] || { stage: 0, due: null, tries: 0 }; },
  isDue(id) { const g = this.grow(id); return g.stage < 3 && g.due !== null && g.due <= this.today(); },
  isNew(id) { return !this.data.grow[id]; },
  day(date = this.today()) { return this.data.days[date] || (this.data.days[date] = { ans: {}, more: {} }); },

  /* game: true when the answer belongs to today's daily set */
  answer(id, choice, right, game) {
    const g = { ...this.grow(id) }, before = g.stage, now = Date.now();
    const counts = this.isNew(id) || this.isDue(id);
    g.tries++;
    if (!right) { g.stage = 0; g.due = this.today(this.GAP[0]); }
    else if (counts) { g.stage = Math.min(3, g.stage + 1); g.due = g.stage === 3 ? null : this.today(this.GAP[g.stage]); }
    g.last = this.today(); g.at = now;
    this.data.grow[id] = g;
    const day = this.day(game || undefined);
    if (game) { if (!day.ans[id]) day.ans[id] = [choice, right ? 1 : 0, now]; } else day.more[id] = [choice, right ? 1 : 0, now];
    this.save();
    return { before, stage: g.stage, counts, due: g.due };
  },

  /* ---- backup file ---- */
  export() {
    const a = document.createElement('a');
    a.href = URL.createObjectURL(new Blob([JSON.stringify(this.data, null, 1)], { type: 'application/json' }));
    a.download = 'prelims-notebook-' + this.today() + '.json';
    a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 1000);
  },
  async import(file) {
    const d = JSON.parse(await file.text());
    if (!d || typeof d.grow !== 'object' || typeof d.notes !== 'object' || typeof d.why !== 'object') throw new Error('not a backup');
    this.data = this.merge(this.data, d.v === 2 ? d : this.upgrade(d));
    this.save();
  }
};
Store.load();
