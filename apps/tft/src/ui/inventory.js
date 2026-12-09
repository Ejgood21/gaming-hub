(() => {
  const strip = document.createElement('section');
  strip.id = 'owned-items-strip';
  strip.setAttribute('aria-label', 'Owned items');
  strip.innerHTML = `<div role="group" aria-label="Loose components"></div>
    <div class="owned-completed">
      <div role="group" aria-label="Equipped items"></div>
      <div role="group" aria-label="Unassigned completed items" hidden></div>
    </div>
    <p id="owned-items-empty">No items recorded.</p>`;
  const [looseColumn, equippedItems, unassignedItems] = strip.querySelectorAll('[role="group"]');
  const empty = strip.querySelector('#owned-items-empty');
  const completedColumn = strip.querySelector('.owned-completed');
  document.getElementById('bench').before(strip);
  const completed = document.createElement('details');
  completed.className = 'completed-drawer';
  completed.innerHTML = '<summary>Manage completed items</summary>';
  const list = document.getElementById('completed');
  document.querySelector('.workspace').before(completed);
  completed.append(list);
  list.setAttribute('role', 'list');

  const tiles = (items, status = '') => items.map(([id, count]) => {
    const label = esc(`${byId[id].name}: ${count}`);
    return `<span class="owned-item-count" data-owned-item="${esc(id)}" role="img" aria-label="${label}" title="${label}${status}">${icon(id)}<b aria-hidden="true">${count}</b></span>`;
  }).join('');
  const oldRender = render;
  render = function() {
    oldRender();
    const {loose, equipped, unassigned} = Tracker.visibleInventory(state);
    looseColumn.innerHTML = tiles(loose);
    equippedItems.innerHTML = tiles(equipped);
    unassignedItems.innerHTML = tiles(unassigned, ' · Unassigned');
    unassignedItems.hidden = !unassigned.length;
    completed.hidden = !equipped.length && !unassigned.length;
    if (completed.hidden) completed.open = false;
    empty.hidden = !!loose.length || !completed.hidden;
    looseColumn.hidden = completedColumn.hidden = !empty.hidden;
  };
  render();
})();
