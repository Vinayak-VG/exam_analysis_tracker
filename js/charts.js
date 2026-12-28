/* Small chart helpers. Every mark carries data-tip, shown by the shared tooltip in app.js. */
const Chart = {
  legend: () => `<ul class="legend">${Object.entries(STATUS).map(([k, s]) => `<li><i class="dot ${k}"></i>${s.word}</li>`).join('')}</ul>`,

  /* One stacked bar of right / wrong / skipped */
  split(c, label = '') {
    return `<div class="split" role="img" aria-label="${U.esc(label)} ${c.right} right, ${c.wrong} wrong, ${c.skipped} skipped">${
      ['right', 'wrong', 'skipped'].filter(k => c[k]).map(k => `<i class="${k}" style="flex:${c[k]}" data-tip="${U.esc(label ? label + ': ' : '')}${c[k]} ${STATUS[k].word.toLowerCase()} of ${c.n}"></i>`).join('')}</div>`;
  },

  /* Rows of: name, bar, value. rows: {name, share, value, tip, href} */
  bars(rows) {
    return `<div class="bars">${rows.map(r => {
      const tag = r.href ? 'a' : 'div';
      return `<${tag} class="bar-row"${r.href ? ` href="${r.href}"` : ''} data-tip="${U.esc(r.tip)}"><span class="bar-name">${U.esc(r.name)}</span><span class="bar-track"><i class="${r.tone || ''}" style="width:${r.share * 100}%"></i></span><span class="bar-value">${U.esc(r.value)}</span></${tag}>`;
    }).join('')}</div>`;
  },

  /* Line over tests. points: {x, y, tip, href}; goal draws a labelled reference line */
  line(points, { goal = null, unit = '', height = 270, label = '' } = {}) {
    const W = Math.max(300, Math.min(1032, document.getElementById('page').clientWidth - 40 - (innerWidth > 760 ? 48 : 28))), H = height, L = 40, R = 26, T = 26, B = 30;
    const ys = points.map(p => p.y).concat(goal === null ? [] : [goal]);
    let lo = Math.min(...ys), hi = Math.max(...ys);
    const step = [1, 2, 5, 10, 20, 25].find(s => (hi - lo + s) / s <= 5) || 50;
    lo = Math.max(0, Math.floor(lo / step - .3) * step); hi = Math.ceil(hi / step + .3) * step;
    const x = i => points.length === 1 ? (L + W - R) / 2 : L + 20 + i * (W - L - R - 40) / (points.length - 1);
    const y = v => T + (hi - v) / (hi - lo) * (H - T - B);
    const ticks = []; for (let v = lo; v <= hi + 1e-9; v += step) ticks.push(v);
    /* labels sit below a dip so the line never runs through them */
    const dip = i => { const near = [points[i - 1], points[i + 1]].filter(Boolean); return near.length > 0 && near.every(p => p.y > points[i].y); };
    const every = Math.ceil(points.length / 12);
    const last = points.length - 1, best = points.reduce((b, p, i) => p.y > points[b].y ? i : b, 0);
    return `<svg class="line" viewBox="0 0 ${W} ${H}" role="img" aria-label="${U.esc(label)}: ${U.esc(points.map(p => p.x + ' ' + p.y + unit).join(', '))}">
      ${ticks.map(v => `<line class="grid" x1="${L}" x2="${W - R}" y1="${y(v)}" y2="${y(v)}"/><text class="axis" x="${L - 8}" y="${y(v) + 4}" text-anchor="end">${v}${unit}</text>`).join('')}
      ${goal === null ? '' : `<line class="goal" x1="${L}" x2="${W - R}" y1="${y(goal)}" y2="${y(goal)}"/><text class="axis strong" x="${W - R}" y="${y(goal) - 7}" text-anchor="end">Goal ${goal}${unit}</text>`}
      <polyline class="path" points="${points.map((p, i) => x(i) + ',' + y(p.y)).join(' ')}"/>
      ${points.map((p, i) => `<g>${i % every && i !== last ? '' : `<text class="axis" x="${x(i)}" y="${H - 8}" text-anchor="middle">${U.esc(p.x)}</text>`}
        ${points.length <= 6 || i === last || i === best ? `<text class="value" x="${x(i)}" y="${y(p.y) + (dip(i) ? 24 : -13)}" text-anchor="middle">${U.num(p.y)}${unit}</text>` : ''}
        <a href="${p.href}" aria-label="${U.esc(p.tip)}"><circle class="pt${i === last ? ' now' : ''}" cx="${x(i)}" cy="${y(p.y)}" r="5"/><circle class="hit" cx="${x(i)}" cy="${y(p.y)}" r="20" data-tip="${U.esc(p.tip)}"/></a></g>`).join('')}
    </svg>`;
  },

  /* The same numbers as a table, one click away */
  table(head, rows) {
    return `<details class="numbers"><summary>Show as a table</summary><div class="scroll"><table><thead><tr>${head.map(h => `<th>${U.esc(h)}</th>`).join('')}</tr></thead><tbody>${rows.map(r => `<tr>${r.map(c => `<td>${U.esc(c)}</td>`).join('')}</tr>`).join('')}</tbody></table></div></details>`;
  }
};
