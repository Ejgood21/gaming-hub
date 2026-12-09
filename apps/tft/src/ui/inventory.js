(() => {
  const strip = document.createElement('section');
  strip.id = 'owned-items-strip';
  strip.setAttribute('aria-label', 'Owned items');
  strip.innerHTML = '<div role="group" aria-label="Loose components"></div><div role="group" aria-label="Equipped items"></div>';
  const [looseColumn, equippedColumn] = strip.children;
  document.getElementById('bench').before(strip);
  const completed = document.createElement('details');
  completed.className = 'completed-drawer';
  completed.innerHTML = '<summary>Manage completed items</summary>';
  const list = document.getElementById('completed');
  document.querySelector('.queuehead').before(completed);
  completed.append(list);
  list.setAttribute('role', 'list');

  const tiles = items => items.map(([id, count]) => {
    const label = esc(`${byId[id].name}: ${count}`);
    return `<span class="owned-item-count" data-owned-item="${esc(id)}" role="img" aria-label="${label}" title="${label}">${icon(id)}<b aria-hidden="true">${count}</b></span>`;
  }).join('');
  const oldRender = render;
  render = function() {
    oldRender();
    const {loose, equipped} = Tracker.visibleInventory(state);
    looseColumn.innerHTML = tiles(loose);
    equippedColumn.innerHTML = tiles(equipped);
    strip.hidden = !loose.length && !equipped.length;
    completed.hidden = !state.queue.some(q => q.done);
  };
  render();
})();
