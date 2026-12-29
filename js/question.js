/* The question card. Modes:
   read   what she chose, the right answer and the point to remember
   retry  options are open to answer; the solution stays hidden until she picks
   full   all four options marked, for the question-and-answer page */
const Question = {
  parts(list) {
    let html = '', ul = false;
    const close = () => { if (ul) { html += '</ul>'; ul = false; } };
    list.forEach(p => {
      if (typeof p !== 'string') { close(); html += this.table(p.table); return; }
      const b = p.match(/^[●•▪]\s*(.*)/);
      if (b) { if (!ul) { html += '<ul>'; ul = true; } html += `<li>${this.lead(b[1])}</li>`; return; }
      close();
      const m = p.match(/^(\d{1,2}[.)]|[IVX]{1,4}[.)]|[A-D][.)])\s+(.*)/);
      html += m ? `<p class="st"><span>${m[1]}</span><span>${this.lead(m[2])}</span></p>` : `<p>${this.lead(p)}</p>`;
    });
    close();
    return html;
  },
  lead: s => U.esc(s).replace(/^((?:Statements?|Options?|Pairs?|Rows?|List I|Relationship)[^:.]{0,60}?(?:is|are|not)? ?(?:in)?(?:correct|valid|matched)[^:.]{0,40}[:.]|Knowledge Base:?)/, '<b>$1</b>'),
  table: rows => `<div class="scroll"><table><thead><tr>${rows[0].map(c => `<th>${U.esc(c)}</th>`).join('')}</tr></thead><tbody>${rows.slice(1).map(r => `<tr>${r.map(c => `<td>${U.esc(c)}</td>`).join('')}</tr>`).join('')}</tbody></table></div>`,

  /* "3 1 4 2" under a match question reads better as A-3, B-1, C-4, D-2 */
  opt(q, k) {
    const v = q.opts[k];
    if (/^\d(\s+\d){3}$/.test(v) && q.stem.some(p => p.table)) return v.split(/\s+/).map((d, i) => `<span class="pair">${'ABCD'[i]}–${d}</span>`).join(' ');
    return U.esc(v);
  },
  stem(q) {
    return `<div class="stem">${this.parts(q.stem.filter(p => typeof p !== 'string' || !/^(Code:?|A B C D|Code: A B C D)$/.test(p.trim())))}</div>`;
  },
  meta(q, mode) {
    return `<div class="q-meta"><a href="${U.link('test/' + q.test.id, { tab: 'questions', q: q.id })}">${U.esc(UPSC.name(q.test))}, Q${q.n}</a><a href="${U.link('mistakes', { topic: q.topic })}">${U.esc(q.topic)}</a><span>${Math.round(q.rightPct)}% of test takers got it right</span>${mode === 'retry' && q.status !== 'right' ? `<span class="was ${q.status}">${q.status === 'skipped' ? 'You skipped this' : 'You got this wrong'}</span>` : ''}</div>`;
  },
  explain(q, open) {
    return `<details class="explain"${open ? ' open' : ''}><summary>Full explanation</summary>${q.figure ? `<img loading="lazy" src="${q.figure.src}" alt="${U.esc(q.figure.alt)}">` : ''}${this.parts(q.exp)}<p class="cite">Word for word from the ${U.esc(UPSC.name(q.test))} question booklet, page ${q.page}.</p></details>`;
  },
  takeaway(q) {
    if (!q.takeaway) return '';
    const pages = [...new Set(q.source.map(s => s[0]))];
    return `<p class="takeaway">${U.rich(q.takeaway)}</p>` + (pages.length ? `<details class="source"><summary>Source: booklet, ${pages.length > 1 ? 'pages ' + pages.slice(0, -1).join(', ') + ' and ' + pages[pages.length - 1] : 'page ' + pages[0]}</summary>${q.source.map(s => `<blockquote>${U.esc(s[1])} <cite>page ${s[0]}</cite></blockquote>`).join('')}</details>` : '');
  },

  versus(q) {
    const mine = q.status === 'skipped'
      ? `<div class="ans skipped"><span class="mark" aria-hidden="true">–</span><div><small>You</small>Left it blank</div></div>`
      : q.picked
        ? `<div class="ans wrong"><span class="mark" aria-hidden="true">✕</span><div><small>You chose ${q.picked}</small>${this.opt(q, q.picked)}</div><span class="who">${Math.round(q.pickedPct)}% chose this too</span></div>`
        : `<div class="ans wrong"><span class="mark" aria-hidden="true">✕</span><div><small>You</small>Marked wrong, but your option isn’t recorded in the booklet</div></div>`;
    return `<div class="versus">${mine}<div class="ans right"><span class="mark" aria-hidden="true">✓</span><div><small>Answer ${q.right}</small>${this.opt(q, q.right)}</div></div></div>`;
  },
  options(q, chosen, open) {
    return `<div class="opts">${Object.keys(q.opts).map(k => {
      const cls = open ? '' : k === q.right ? 'right' : k === chosen ? 'wrong' : 'plain';
      const tag = open ? '' : k === q.right ? '<span class="mark">✓</span>' : k === chosen ? '<span class="mark">✕</span>' : '';
      const old = !open && q.picked === k && chosen !== k ? '<span class="who">Your pick in the test</span>' : '';
      return `<button type="button" class="opt ${cls}" data-k="${k}"${open ? '' : ' disabled'}><b>${k}</b><span>${this.opt(q, k)}</span>${old}${tag}</button>`;
    }).join('')}</div>`;
  },
  extras(q) {
    const why = Store.why(q.id), note = Store.note(q.id);
    return `<div class="why" role="group" aria-label="Why did this go wrong?"><span>${q.status === 'skipped' ? 'Why skipped?' : 'What happened?'}</span>${Store.whyFor(q).map(k => `<button type="button" class="chip" data-why="${k}" aria-pressed="${why === k}">${Store.WHY[k]}</button>`).join('')}</div>
      <label class="note"><span class="sr">Your note</span><textarea rows="1" placeholder="Add a note or memory trick">${U.esc(note)}</textarea></label>`;
  },

  card(q, mode = 'read', { onAnswer = null, allowBack = true, game = '' } = {}) {
    const el = document.createElement('article');
    el.className = 'card q'; el.id = q.id; el.dataset.status = q.status;
    const miss = q.status !== 'right';
    let chosen = null, result = null;

    const draw = () => {
      const m = el.dataset.mode;
      let body;
      if (m === 'read') body = this.versus(q) + this.takeaway(q) + this.extras(q) + this.explain(q) + `<div class="q-actions"><button type="button" class="btn soft" data-act="retry">Try it again</button></div>`;
      else if (m === 'retry' && !chosen) body = this.options(q, null, true) + (allowBack ? `<div class="q-actions"><button type="button" class="link" data-act="read">Show me the answer</button></div>` : '');
      else if (m === 'retry') body = this.options(q, chosen) + this.verdict(q, chosen, result) + this.takeaway(q) + this.extras(q) + this.explain(q) + (allowBack ? `<div class="q-actions"><button type="button" class="link" data-act="read">Close</button></div>` : '');
      else body = `<p class="state ${q.status}"><span class="mark" aria-hidden="true">${STATUS[q.status].mark}</span>${q.status === 'skipped' ? 'You left this blank' : q.status === 'wrong' ? 'You got this wrong' + (q.picked ? '' : ' (your option isn’t recorded in the booklet)') : 'You got this right'}</p>` + this.options(q, q.picked) + this.takeaway(q) + (miss ? this.extras(q) : '') + this.explain(q);
      el.innerHTML = this.meta(q, m) + this.stem(q) + body;
      el.querySelectorAll('textarea').forEach(grow);
    };
    const grow = t => { t.style.height = 'auto'; if (t.scrollHeight) t.style.height = t.scrollHeight + 2 + 'px'; };
    const pick = k => {
      if (el.dataset.mode !== 'retry' || chosen || !q.opts[k]) return;
      chosen = k; result = Store.answer(q.id, k, k === q.right, game); draw();
      el.classList.add(k === q.right ? 'won' : 'missed');
      if (onAnswer) onAnswer(k === q.right, result);
    };
    el.addEventListener('click', e => {
      const o = e.target.closest('.opt'), a = e.target.closest('[data-act]'), w = e.target.closest('[data-why]');
      if (o) pick(o.dataset.k);
      if (a) { el.dataset.mode = a.dataset.act; chosen = null; el.classList.remove('won', 'missed'); draw(); }
      if (w) { Store.setWhy(q.id, w.dataset.why); el.querySelectorAll('[data-why]').forEach(b => b.setAttribute('aria-pressed', Store.why(q.id) === b.dataset.why)); }
    });
    el.addEventListener('input', e => { if (e.target.matches('textarea')) { grow(e.target); Store.soon(() => Store.setNote(q.id, e.target.value)); } });
    el.addEventListener('change', e => { if (e.target.matches('textarea')) Store.flush(); });
    el.pick = pick;
    el.dataset.mode = mode; draw();
    return el;
  },

  verdict(q, chosen, r) {
    const days = r.due ? Math.round((new Date(r.due) - new Date(Store.today())) / 864e5) : 0;
    const back = days === 1 ? 'tomorrow' : 'in ' + days + ' days';
    if (chosen !== q.right) return `<p class="verdict missed">${chosen === q.picked ? 'Same option as in the test. This is the one to remember.' : 'Not this one.'} Ready to replay ${back}.</p>`;
    if (!r.counts) return `<p class="verdict won">Right. ${r.stage === 3 ? 'This one is already in bloom.' : `Extra practice. It counts again ${back}.`}</p>`;
    return `<p class="verdict won">${Garden.plant(r.stage)}<span>${r.stage === 3 ? 'Right, and in full bloom. This mistake is behind you.' : `Right. ${Store.STAGES[r.before]} → ${Store.STAGES[r.stage].toLowerCase()}. Ready for its next step ${back}.`}</span></p>`;
  }
};
