/* Which panels appear on which page, in order. Reorder, remove or add a line to change a page.
   To make a new panel, call UPSC.panel('my-panel', {title, render(el, ctx)}) in js/panels/ and list it here. */
UPSC.layout = {
  home: ['latest', 'next', 'trend', ['topics', { limit: 6, title: 'Weakest topics' }], 'reach', 'garden'],
  insights: ['trend', 'topics', 'kinds', 'splits', 'pace', 'risk', 'traps', 'reach', 'why'],
  test: ['score-card', 'map', 'topics', 'kinds', 'reach', 'traps', 'pace', 'risk']
};
