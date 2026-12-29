/* Loads the tests, then shows the page named in the address. */
(async () => {
  const page = document.getElementById('page'), nav = document.getElementById('nav'), foot = document.getElementById('foot'), tip = document.getElementById('tip'), acct = document.getElementById('acct');
  const failed = [];
  await Promise.all(UPSC.manifest.map(f => new Promise(done => {
    const s = document.createElement('script'); s.src = 'data/tests/' + f; s.onload = done; s.onerror = () => { failed.push(f); done(); }; document.head.append(s);
  })));

  let leave = null;
  UPSC.go = () => {
    if (typeof leave === 'function') leave();
    leave = null; tip.hidden = true;
    const [path, query] = location.hash.replace(/^#\/?/, '').split('?');
    const [name, id] = path.split('/'), asked = UPSC.pages[name] || UPSC.pages.home;
    /* With online saving set up, signing in comes first */
    const def = Cloud.on && !Cloud.user && !sessionStorage.getItem('upsc.skip') ? UPSC.pages.login : asked;
    document.body.classList.toggle('plain', def.id === 'login' && !Cloud.user);
    nav.innerHTML = UPSC.layout.nav.map(id => UPSC.pages[id]).map(p => `<a href="#/${p.id === 'home' ? '' : p.id}"${p.id === def.id || p.id === def.parent ? ' aria-current="page"' : ''}>${p.nav}</a>`).join('');
    const el = document.createElement('div'); el.className = 'page page-' + def.id;
    page.replaceChildren(el); window.scrollTo(0, 0);
    if (!UPSC.tests.length) { el.innerHTML = '<div class="card empty"><h1>No tests yet</h1><p>Put a scorecard PDF and its question booklet in the project folder, then run python3 tools/add_test.py.</p></div>'; return; }
    leave = def.render(el, Object.fromEntries(new URLSearchParams(query || '')), id && decodeURIComponent(id));
    document.title = (def.nav && def.id !== 'home' ? def.nav + ' · ' : id && UPSC.test(id) ? UPSC.name(UPSC.test(id)) + ' · ' : '') + 'Prelims notebook';
  };
  window.addEventListener('hashchange', UPSC.go);

  const dark = () => (document.documentElement.dataset.theme || (matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light')) === 'dark';
  const drawFoot = msg => {
    const full = !Store.ok && !Cloud.user ? 'This browser is blocking storage, so progress won’t be kept.' : Cloud.words();
    foot.innerHTML = `<p>${U.esc(msg || full)}${failed.length ? ` Could not load ${U.esc(failed.join(', '))}.` : ''}</p>
      <div><button type="button" class="link" data-do="theme">${dark() ? 'Light mode' : 'Dark mode'}</button><button type="button" class="link" data-do="export">Save a backup</button><button type="button" class="link" data-do="import">Load a backup</button></div>`;
    acct.hidden = !Cloud.on; acct.dataset.state = Cloud.state; acct.title = Cloud.words();
    acct.innerHTML = Cloud.user ? `<i aria-hidden="true"></i>${{ saved: 'Saved', saving: 'Saving', offline: 'Offline', error: 'Not saved' }[Cloud.state] || 'Account'}` : 'Sign in';
  };
  document.addEventListener('cloud', () => { drawFoot(); if (Cloud.state === 'again') UPSC.go(); });
  /* Answers arrived from another device: redraw, unless she is in the middle of something */
  document.addEventListener('joined', () => {
    const busy = document.activeElement && document.activeElement.matches('textarea,input,select') || page.querySelector('.q.won,.q.missed,.page-revise');
    if (!busy) { const y = scrollY; UPSC.go(); window.scrollTo(0, y); }
  });
  foot.onclick = e => {
    const a = e.target.dataset.do;
    if (a === 'theme') { const t = document.documentElement.dataset.theme = dark() ? 'light' : 'dark'; try { localStorage.setItem('upsc.theme', t); } catch (e) {} drawFoot(); }
    if (a === 'export') Store.export();
    if (a === 'import') {
      const f = document.createElement('input'); f.type = 'file'; f.accept = '.json';
      f.onchange = async () => { if (!f.files[0]) return; try { await Store.import(f.files[0]); UPSC.go(); drawFoot('Backup loaded and added to your progress.'); } catch (err) { drawFoot('That file isn’t a backup from this notebook. Nothing was changed.'); } };
      f.click();
    }
  };

  /* One tooltip for every chart mark */
  const show = t => {
    tip.textContent = t.dataset.tip; tip.hidden = false;
    const r = t.getBoundingClientRect(), w = tip.offsetWidth, h = tip.offsetHeight;
    tip.style.left = Math.max(8, Math.min(innerWidth - w - 8, r.left + r.width / 2 - w / 2)) + 'px';
    tip.style.top = (r.top - h - 8 < 8 ? r.bottom + 8 : r.top - h - 8) + 'px';
  };
  document.addEventListener('pointerover', e => { const t = e.target.closest('[data-tip]'); if (t) show(t); else tip.hidden = true; });
  document.addEventListener('focusin', e => { const t = e.target.closest('[data-tip]') || e.target.querySelector?.(':scope > [data-tip]'); if (t && e.target.matches(':focus-visible')) show(t); else tip.hidden = true; });
  window.addEventListener('scroll', () => { tip.hidden = true; }, { passive: true });

  drawFoot();
  UPSC.go();
})();
