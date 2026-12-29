/* Sign-in by name, and online saving in a Google Sheet (the script in cloud/Code.gs answers).
   Rule number one: nothing is ever overwritten. Every save first reads the online copy, joins it with
   this browser's copy, and only then writes, and only if nobody else wrote in between. */
const Cloud = {
  cfg: { url: '', wait: 2000, ...(UPSC.cloud || {}) },
  SESSION: 'upsc.session', session: null, state: 'off', savedAt: 0, problem: '', timer: null, running: null, dirty: false,

  get on() { return !!this.cfg.url; },
  get user() { return this.on && this.session && this.session.uid ? this.session : null; },
  set(state, problem = '') { this.state = state; this.problem = problem; document.dispatchEvent(new CustomEvent('cloud')); },

  init() {
    if (!this.on) return;
    try { this.session = JSON.parse(localStorage.getItem(this.SESSION)); } catch (e) { this.session = null; }
    if (this.session) Store.load(this.keyFor(this.session.uid));
    this.state = this.user ? 'saving' : 'out';
    document.addEventListener('store', () => { if (this.user) { this.dirty = true; this.set('saving'); this.soon(this.cfg.wait); } });
    window.addEventListener('online', () => this.sync());
    document.addEventListener('visibilitychange', () => { if (this.user && (document.hidden ? this.dirty : Date.now() - this.savedAt > 60000)) this.sync(); });
    if (this.user) this.sync();
  },
  keyFor: uid => Store.KEY + '.' + uid,
  keep(s) { this.session = s; if (s) localStorage.setItem(this.SESSION, JSON.stringify(s)); else localStorage.removeItem(this.SESSION); },
  soon(ms) { clearTimeout(this.timer); this.timer = setTimeout(() => this.sync(), ms); },

  /* Everything is a plain-text POST, which browsers may send to Google without asking first */
  async ask(what) {
    const stop = new AbortController(), t = setTimeout(() => stop.abort(), 30000);
    let r;
    try { r = await (await fetch(this.cfg.url, { method: 'POST', body: JSON.stringify(what), signal: stop.signal })).json(); }
    catch (e) { throw Object.assign(new Error('offline'), { code: 'OFFLINE' }); }
    finally { clearTimeout(t); }
    if (r.error) throw Object.assign(new Error(r.error), { code: r.error === 'busy' ? 'OFFLINE' : r.error === 'name' ? 'NAME' : 'SHEET' });
    return r;
  },

  /* ---- signing in: the name is all it takes ---- */
  tidy: name => name.normalize('NFC').trim().replace(/\s+/g, ' '),
  async signIn(name, isNew) {
    name = this.tidy(name);
    const uid = name.toLowerCase(), r = await this.ask({ do: 'read', name });
    /* A slip in spelling must not quietly open an empty notebook */
    if (!r.found && !isNew) throw Object.assign(new Error('new'), { code: 'NEW' });
    this.keep({ uid, name: r.name || name });
    /* Bring along whatever was done in this browser before signing in */
    const loose = Store.read(Store.KEY);
    Store.load(); const before = Store.data;
    Store.load(this.keyFor(uid));
    if (loose || Object.keys(before.grow).length) Store.data = Store.merge(Store.data, before);
    Store.write(); this.dirty = true; this.set('saving');
    if (await this.sync() && Store.text(Store.merge(Store.data, before)) === Store.text(Store.data)) {
      localStorage.setItem(Store.KEY + '.joined', JSON.stringify(before)); localStorage.removeItem(Store.KEY);
    }
    if (navigator.storage && navigator.storage.persist) navigator.storage.persist().catch(() => {});
  },
  async signOut() {
    const saved = await this.sync();
    if (!saved && !confirm('Your latest answers are not saved online yet. They stay in this browser and will be saved the next time you sign in here. Sign out anyway?')) return false;
    clearTimeout(this.timer); this.keep(null); Store.load(); this.set('out');
    return true;
  },
  explain(e) {
    if (e.code === 'OFFLINE') return 'Can’t reach the online notebook right now. Try again in a moment.';
    if (e.code === 'NAME') return 'Use letters and numbers for the name, up to 40.';
    return `Sign-in is not working (${e.message}).`;
  },

  /* ---- saving ---- */
  async pull() {
    const r = await this.ask({ do: 'read', name: this.session.name });
    if (!r.found) return null;
    const data = JSON.parse(r.data); // if this fails we stop, rather than replace something we can't read
    if (data.v !== 2) throw new Error('the online copy was made by a newer version of this site, so reload the page');
    return { data, version: r.version };
  },
  sync() {
    if (!this.user) return Promise.resolve(false);
    if (this.running) { this.dirty = true; return this.running; }
    clearTimeout(this.timer);
    return this.running = this.work().finally(() => { this.running = null; if (this.dirty && this.user && this.state === 'saving') this.soon(50); });
  },
  async work() {
    const uid = this.session.uid;
    try {
      for (let tries = 0; tries < 5; tries++) {
        const online = await this.pull();
        if (!this.user || this.session.uid !== uid) return false;
        this.dirty = false;
        const mine = Store.text(Store.data);
        if (online) Store.data = Store.merge(Store.data, online.data);
        const text = Store.text(Store.data);
        if (text !== mine) { Store.write(); document.dispatchEvent(new CustomEvent('joined')); }
        if (!online || text !== Store.text(online.data)) {
          const r = await this.ask({ do: 'save', name: this.session.name, version: online ? online.version : 0, data: text });
          if (r.clash) continue; // another device saved first: read again and join
          if (!r.version) throw new Error('the sheet did not confirm the save');
        }
        this.savedAt = Date.now(); this.set(this.dirty ? 'saving' : 'saved');
        return !this.dirty;
      }
      throw Object.assign(new Error('busy'), { code: 'OFFLINE' });
    } catch (e) {
      this.dirty = true;
      if (e.code === 'OFFLINE') { this.set('offline'); this.soon(20000); }
      else { console.error('Saving online', e); this.set('error', e.message); this.soon(60000); }
      return false;
    }
  },

  words() {
    const t = this.savedAt ? new Date(this.savedAt).toLocaleTimeString('en-IN', { hour: 'numeric', minute: '2-digit' }) : '';
    return { saved: 'Saved online' + (t ? ' at ' + t : ''), saving: 'Saving…', offline: 'Can’t reach the online notebook. Your answers are safe in this browser and will be saved online soon.', error: `Couldn’t save online: ${this.problem}. Your answers are safe in this browser.`, out: 'Not signed in, so progress stays in this browser.', off: 'Your progress is saved in this browser only.' }[this.state];
  }
};
Cloud.init();
