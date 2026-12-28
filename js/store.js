/* Everything she adds (reasons, notes, revision progress) lives in this browser. */
const Store = {
  KEY: 'upsc.v1',
  data: { why: {}, notes: {}, grow: {}, days: [], goal: null, theme: null },
  ok: true,

  load() {
    try { Object.assign(this.data, JSON.parse(localStorage.getItem(this.KEY) || '{}')); } catch (e) { this.ok = false; }
  },
  save() {
    try { localStorage.setItem(this.KEY, JSON.stringify(this.data)); this.ok = true; } catch (e) { this.ok = false; }
    document.dispatchEvent(new CustomEvent('store'));
  },
  today(plus = 0) {
    const d = new Date(); d.setDate(d.getDate() + plus);
    return [d.getFullYear(), String(d.getMonth() + 1).padStart(2, '0'), String(d.getDate()).padStart(2, '0')].join('-');
  },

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
  why(id) { return this.data.why[id]; },
  setWhy(id, v) { if (this.data.why[id] === v) delete this.data.why[id]; else this.data.why[id] = v; this.save(); },
  note(id) { return this.data.notes[id] || ''; },
  setNote(id, v) { v = v.trim(); if (v) this.data.notes[id] = v; else delete this.data.notes[id]; this.save(); },

  /* Spaced revision. stage 0 seed, 1 sprout, 2 bud, 3 bloom.
     A right answer on or after the due day moves up a stage; a wrong one goes back to seed. */
  STAGES: ['Seed', 'Sprout', 'Bud', 'Bloom'],
  GAP: [1, 3, 7, 0],
  grow(id) { return this.data.grow[id] || { stage: 0, due: null, tries: 0 }; },
  isDue(id) { const g = this.grow(id); return g.stage < 3 && g.due !== null && g.due <= this.today(); },
  isNew(id) { return !this.data.grow[id]; },
  answer(id, right) {
    const g = { ...this.grow(id) }, before = g.stage;
    const counts = this.isNew(id) || this.isDue(id);
    g.tries++;
    if (!right) { g.stage = 0; g.due = this.today(this.GAP[0]); }
    else if (counts) { g.stage = Math.min(3, g.stage + 1); g.due = g.stage === 3 ? null : this.today(this.GAP[g.stage]); }
    g.last = this.today();
    this.data.grow[id] = g;
    if (!this.data.days.includes(g.last)) this.data.days.push(g.last);
    this.save();
    return { before, stage: g.stage, counts, due: g.due };
  },
  queue(size = 10) {
    const m = UPSC.mistakes();
    const due = m.filter(q => this.isDue(q.id)).sort((a, b) => this.grow(a.id).due < this.grow(b.id).due ? -1 : 1);
    const fresh = m.filter(q => this.isNew(q.id)).sort((a, b) => b.rightPct - a.rightPct);
    return [...due, ...fresh].slice(0, size);
  },

  export() {
    const a = document.createElement('a');
    a.href = URL.createObjectURL(new Blob([JSON.stringify(this.data, null, 1)], { type: 'application/json' }));
    a.download = 'prelims-notebook-' + this.today() + '.json';
    a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 1000);
  },
  async import(file) {
    const d = JSON.parse(await file.text());
    if (!d || typeof d.grow !== 'object' || typeof d.notes !== 'object' || typeof d.why !== 'object') throw new Error('not a backup');
    this.data = { why: {}, notes: {}, grow: {}, days: [], goal: null, theme: null, ...d };
    this.save();
  }
};
Store.load();
