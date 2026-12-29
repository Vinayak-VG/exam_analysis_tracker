/* Which panels appear on which page, in order. Reorder, remove or add a line to change a page.
   To make a new panel, call UPSC.panel('my-panel', {title, render(el, ctx)}) in js/panels/ and list it here. */
UPSC.layout = {
  nav: ['home', 'play', 'mistakes', 'insights', 'tests'],
  home: ['latest', 'next', 'trend', ['topics', { limit: 6, title: 'Weakest topics' }], 'reach', 'won-back', 'garden'],
  insights: ['trend', 'subjects', 'topics', 'kinds', 'splits', 'pace', 'risk', 'traps', 'reach', 'won-back', 'why'],
  test: ['score-card', 'map', 'syllabus', 'topics', 'kinds', 'reach', 'traps', 'pace', 'risk']
};
