/* The mistake garden: every mistake is a plant that grows as she gets it right again. */
const Garden = {
  plant(stage) {
    const art = [
      '<ellipse class="soil" cx="16" cy="27" rx="8" ry="2.6"/><path class="seed" d="M16 17c4 3 4.5 9 0 9s-4-6 0-9z"/>',
      '<ellipse class="soil" cx="16" cy="27" rx="8" ry="2.6"/><path class="stem" d="M16 26v-8"/><path class="leaf" d="M16 19c-5 0-7-2.5-7-6 5 0 7 2.5 7 6zM16 17c0-3.5 2-6 6.5-6 0 3.5-2 6-6.5 6z"/>',
      '<ellipse class="soil" cx="16" cy="27" rx="8" ry="2.6"/><path class="stem" d="M16 26V12"/><path class="leaf" d="M16 22c-4.5 0-7-2-7-5 4.5 0 7 2 7 5zM16 19c0-3 2.5-5 7-5 0 3-2.5 5-7 5z"/><path class="bud" d="M16 13c-3.5-2-3.5-6 0-9 3.5 3 3.5 7 0 9z"/>',
      '<ellipse class="soil" cx="16" cy="27" rx="8" ry="2.6"/><path class="stem" d="M16 26V13"/><path class="leaf" d="M16 24c-4.5 0-7-2-7-4.5 4.5 0 7 2 7 4.5zM16 22c0-2.5 2.5-4.5 7-4.5 0 2.5-2.5 4.5-7 4.5z"/><g class="petals"><circle cx="16" cy="4.8" r="3.4"/><circle cx="20.4" cy="8" r="3.4"/><circle cx="18.7" cy="13" r="3.4"/><circle cx="13.3" cy="13" r="3.4"/><circle cx="11.6" cy="8" r="3.4"/></g><circle class="heart" cx="16" cy="9.4" r="2.7"/>'
    ][stage];
    return `<svg class="plant s${stage}" viewBox="0 0 32 32" aria-hidden="true">${art}</svg>`;
  },
  counts(qs) { const c = [0, 0, 0, 0]; qs.forEach(q => c[Store.grow(q.id).stage]++); return c; }
};

UPSC.panel('garden', {
  title: 'Mistake garden', size: 'wide',
  render(el, { tests }) {
    const qs = tests.flatMap(t => t.questions).filter(q => q.status !== 'right');
    if (!qs.length) return false;
    const c = Garden.counts(qs);
    el.innerHTML = `<p class="lede">Each plant is a question you missed. Answer it right three times, a few days apart, and it blooms.</p>
      <div class="garden">${tests.map(t => { const m = t.questions.filter(q => q.status !== 'right');
        return m.length ? `<div class="bed"><span class="bed-name">${U.esc(UPSC.name(t))}</span><div class="plants">${m.map(q => {
          const s = Store.grow(q.id).stage;
          return `<a href="${U.link('mistakes', { q: q.id })}" data-tip="${U.esc(`Q${q.n}, ${q.topic}: ${Store.STAGES[s].toLowerCase()}${Store.isDue(q.id) ? ', ready to revise' : ''}`)}" aria-label="${U.esc(`${UPSC.name(t)} question ${q.n}, ${Store.STAGES[s]}`)}"${Store.isDue(q.id) ? ' class="due"' : ''}>${Garden.plant(s)}</a>`; }).join('')}</div></div>` : ''; }).join('')}</div>
      <ul class="legend plants-key">${Store.STAGES.map((s, i) => `<li>${Garden.plant(i)}${s} <b>${c[i]}</b></li>`).join('')}</ul>`;
  }
});
