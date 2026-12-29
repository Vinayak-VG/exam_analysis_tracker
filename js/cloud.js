/* Sign-in and online saving, through Firebase's plain web addresses (no library to load).
   Rule number one: nothing is ever overwritten. Every save first reads the online copy, joins it with
   this browser's copy, and only then writes, and only if nobody else wrote in between. */
const Cloud = {
  cfg: { auth: 'https://identitytoolkit.googleapis.com/v1', token: 'https://securetoken.googleapis.com/v1', db: 'https://firestore.googleapis.com/v1', wait: 1200, ...(UPSC.cloud || {}) },
  SESSION: 'upsc.session', session: null, state: 'off', savedAt: 0, problem: '', timer: null, running: null, dirty: false,

  get on() { return !!(this.cfg.apiKey && this.cfg.projectId); },
  get user() { return this.on && this.session && this.session.refresh ? this.session : null; },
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

  async call(url, opts = {}) {
    const stop = new AbortController(), t = setTimeout(() => stop.abort(), 20000);
    let r, body;
    try { r = await fetch(url, { ...opts, signal: stop.signal, cache: 'no-store' }); body = await r.json().catch(() => ({})); }
    catch (e) { throw Object.assign(new Error('offline'), { code: 'OFFLINE' }); }
    finally { clearTimeout(t); }
    if (r.ok) return body;
    const e = (Array.isArray(body) ? body[0] : body).error || {};
    throw Object.assign(new Error(e.message || 'HTTP ' + r.status), { code: r.status >= 500 || r.status === 429 && !e.message ? 'OFFLINE' : String(e.message || '').split(' ')[0], status: e.status || '', http: r.status });
  },
  post(url, body) { return this.call(`${url}?key=${encodeURIComponent(this.cfg.apiKey)}`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) }); },

  /* ---- signing in ---- */
  async signIn(email, password) {
    const r = await this.post(this.cfg.auth + '/accounts:signInWithPassword', { email, password, returnSecureToken: true });
    this.keep({ uid: r.localId, email: r.email || email, refresh: r.refreshToken, id: r.idToken, until: Date.now() + (+r.expiresIn - 60) * 1000 });
    /* Bring along whatever was done in this browser before signing in */
    const loose = Store.read(Store.KEY);
    Store.load(); const before = Store.data;
    Store.load(this.keyFor(r.localId));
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
  reset(email) { return this.post(this.cfg.auth + '/accounts:sendOobCode', { requestType: 'PASSWORD_RESET', email }); },
  /* Plain words for whatever the sign-in service answers */
  explain(e) {
    if (e.code === 'OFFLINE') return 'Can’t reach the internet right now. Try again in a moment.';
    if (/INVALID_LOGIN_CREDENTIALS|INVALID_PASSWORD|EMAIL_NOT_FOUND/.test(e.code)) return 'That email and password don’t match. Check both and try again.';
    if (/INVALID_EMAIL|MISSING/.test(e.code)) return 'Enter your email and password.';
    if (/TOO_MANY/.test(e.code)) return 'Too many tries. Wait a few minutes, or reset the password.';
    if (/DISABLED/.test(e.code)) return 'This account is switched off in Firebase.';
    return `Sign-in is not working (${e.message}).`;
  },
  async token() {
    const s = this.session;
    if (s.id && Date.now() < s.until) return s.id;
    try {
      const r = await this.call(`${this.cfg.token}/token?key=${encodeURIComponent(this.cfg.apiKey)}`, { method: 'POST', headers: { 'Content-Type': 'application/x-www-form-urlencoded' }, body: new URLSearchParams({ grant_type: 'refresh_token', refresh_token: s.refresh }) });
      this.keep({ ...s, id: r.id_token, refresh: r.refresh_token || s.refresh, until: Date.now() + (+r.expires_in - 60) * 1000 });
      return r.id_token;
    } catch (e) {
      if (/TOKEN_EXPIRED|USER_|INVALID_REFRESH/.test(e.code)) { this.keep({ uid: s.uid, email: s.email }); e.code = 'AGAIN'; }
      throw e;
    }
  },

  /* ---- saving ---- */
  doc(path = '') { return `${this.cfg.db}/projects/${this.cfg.projectId}/databases/(default)/documents/users/${this.session.uid}${path}`; },
  async pull(auth) {
    try {
      const d = await this.call(this.doc(), { headers: auth });
      const data = JSON.parse(d.fields.data.stringValue); // if this fails we stop, rather than replace something we can't read
      if (data.v !== 2) throw Object.assign(new Error('The online copy was made by a newer version of this site. Reload the page.'), { code: 'VERSION' });
      return { data, at: d.updateTime };
    } catch (e) { if (e.http === 404) return null; throw e; }
  },
  push(auth, path, text, rule) {
    return this.call(`${this.doc(path)}?${new URLSearchParams(rule)}`, { method: 'PATCH', headers: { ...auth, 'Content-Type': 'application/json' }, body: JSON.stringify({ fields: { data: { stringValue: text }, saved: { timestampValue: new Date().toISOString() } } }) });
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
        const auth = { Authorization: 'Bearer ' + await this.token() }, online = await this.pull(auth);
        if (!this.user || this.session.uid !== uid) return false;
        this.dirty = false;
        const mine = Store.text(Store.data);
        if (online) Store.data = Store.merge(Store.data, online.data);
        const text = Store.text(Store.data), theirs = online && Store.text(online.data);
        if (text !== mine) { Store.write(); document.dispatchEvent(new CustomEvent('joined')); }
        if (text !== theirs) {
          /* Once a day, keep the previous copy aside. The rules allow adding these, never changing or deleting them. */
          const day = Store.today(), mark = 'upsc.kept.' + uid;
          if (online && localStorage.getItem(mark) !== day) {
            await this.push(auth, '/backups/' + day, theirs, { 'currentDocument.exists': false }).catch(e => { if (!this.clash(e) && e.http !== 403) throw e; });
            localStorage.setItem(mark, day);
          }
          try { await this.push(auth, '', text, online ? { 'currentDocument.updateTime': online.at } : { 'currentDocument.exists': false }); }
          catch (e) { if (this.clash(e)) continue; throw e; } // another device saved first: read again and join
        }
        this.savedAt = Date.now(); this.set(this.dirty ? 'saving' : 'saved');
        return !this.dirty;
      }
      throw Object.assign(new Error('busy'), { code: 'OFFLINE' });
    } catch (e) {
      this.dirty = true;
      if (e.code === 'AGAIN') this.set('again');
      else if (e.code === 'OFFLINE') { this.set('offline'); this.soon(20000); }
      else { console.error('Saving online', e); this.set('error', e.http === 403 ? 'the security rules refused it' : e.message); this.soon(60000); }
      return false;
    }
  },
  clash: e => e.http === 409 || e.http === 412 || /FAILED_PRECONDITION|ALREADY_EXISTS|ABORTED/.test(e.status),

  words() {
    const t = this.savedAt ? new Date(this.savedAt).toLocaleTimeString('en-IN', { hour: 'numeric', minute: '2-digit' }) : '';
    return { saved: 'Saved online' + (t ? ' at ' + t : ''), saving: 'Saving…', offline: 'Offline. Your answers are safe in this browser and will be saved online when you’re back.', again: 'Please sign in again to save online. Nothing is lost.', error: `Couldn’t save online: ${this.problem}. Your answers are safe in this browser.`, out: 'Not signed in, so progress stays in this browser.', off: 'Your progress is saved in this browser only.' }[this.state];
  }
};
Cloud.init();
