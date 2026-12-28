/* Loads the tests, then shows the page named in the address. */
(async () => {
  const page = document.getElementById('page'), nav = document.getElementById('nav'), foot = document.getElementById('foot'), tip = document.getElementById('tip');
  const failed = [];
  await Promise.all(UPSC.manifest.map(f => new Promise(done => {
    const s = document.createElement('script'); s.src = 'data/tests/' + f; s.onload = done; s.onerror = () => { failed.push(f); done(); }; document.head.append(s);
  })));

  let leave = null;
  UPSC.go = () => {
    if (typeof leave === 'function') leave();
    leave = null; tip.hidden = true;
    const [path, query] = location.hash.replace(/^#\/?/, '').split('?');
    const [name, id] = path.split('/'), def = UPSC.pages[name] || UPSC.pages.home;
    nav.innerHTML = Object.values(UPSC.pages).filter(p => p.nav).map(p => `<a href="#/${p.id === 'home' ? '' : p.id}"${p.id === def.id || p.id === def.parent ? ' aria-current="page"' : ''}>${p.nav}</a>`).join('');
    const el = document.createElement('div'); el.className = 'page page-' + def.id;
    page.replaceChildren(el); window.scrollTo(0, 0);
    if (!UPSC.tests.length) { el.innerHTML = '<div class="card empty"><h1>No tests yet</h1><p>Put a scorecard PDF and its question booklet in the project folder, then run python3 tools/add_test.py.</p></div>'; return; }
    leave = def.render(el, Object.fromEntries(new URLSearchParams(query || '')), id && decodeURIComponent(id));
    document.title = (def.nav && def.id !== 'home' ? def.nav + ' · ' : id && UPSC.test(id) ? UPSC.name(UPSC.test(id)) + ' · ' : '') + 'Prelims notebook';
  };
  window.addEventListener('hashchange', UPSC.go);

  const dark = () => (document.documentElement.dataset.theme || (matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light')) === 'dark';
  const drawFoot = msg => {
    foot.innerHTML = `<p>${msg || (Store.ok ? 'Your notes, reasons and revision progress are saved in this browser only.' : 'This browser is blocking storage, so notes and revision progress won’t be kept.')}${failed.length ? ` Could not load ${U.esc(failed.join(', '))}.` : ''}</p>
      <div><button type="button" class="link" data-do="theme">${dark() ? 'Light mode' : 'Dark mode'}</button><button type="button" class="link" data-do="export">Save a backup</button><button type="button" class="link" data-do="import">Load a backup</button></div>`;
  };
  foot.onclick = e => {
    const a = e.target.dataset.do;
    if (a === 'theme') { document.documentElement.dataset.theme = Store.data.theme = dark() ? 'light' : 'dark'; Store.save(); drawFoot(); }
    if (a === 'export') Store.export();
    if (a === 'import') {
      const f = document.createElement('input'); f.type = 'file'; f.accept = '.json';
      f.onchange = async () => { if (!f.files[0]) return; if (Object.keys({ ...Store.data.grow, ...Store.data.notes, ...Store.data.why }).length && !confirm('Replace the notes and progress in this browser with the backup?')) return; try { await Store.import(f.files[0]); drawFoot('Backup loaded.'); UPSC.go(); } catch (err) { drawFoot('That file isn’t a backup from this notebook. Nothing was changed.'); } };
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
