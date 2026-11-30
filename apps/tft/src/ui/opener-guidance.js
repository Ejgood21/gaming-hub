(() => {
  const priorities = {
    fast9: ['Econ › Item › Combat', 'Item › Combat › Econ', 'Combat › Item › Econ'],
    reroll: ['Item › Combat › Econ', 'Combat › Item › Econ', 'Combat › Item › Econ'],
    flex: ['Item › Combat › Econ', 'Item › Combat › Econ', 'Item › Combat › Econ']
  };
  const priority = document.createElement('button');
  priority.type = 'button';
  priority.setAttribute('aria-haspopup', 'dialog');
  priority.setAttribute('aria-controls', 'augment-dialog');
  priority.addEventListener('click', () => AugmentUI.open());
  priority.id = 'augment-priority';
  priority.className = 'augment-priority';
  priority.innerHTML = '<span>Augment choices</span><small id="augment-round-priority" hidden></small>';
  priority.setAttribute('aria-label', 'Augment choices');
  priority.setAttribute('aria-describedby', 'augment-round-priority');
  const roundPriority = priority.querySelector('small');
  const workspace = document.querySelector('.workspace');
  const shopping = document.querySelector('.shopping');
  const nextBuild = document.getElementById('next-build');
  document.querySelector('.decision-controls').prepend(priority);

  function draw() {
    roundPriority.hidden = !state.activeComp;
    if (state.activeComp) {
      // Reviewing the chooser does not advance the next unrecorded round.
      const next = AugmentAdvisor.slots(state).findIndex(id => !id);
      const round = next === -1 ? AugmentAdvisor.stages.length - 1 : next;
      const guide = Academy.currentGuide(state) || Academy.guide(state);
      const style = guide?.style || guide?.title || '';
      const archetype = /reroll/i.test(style) ? 'reroll' : /fast\s*9\b/i.test(style) ? 'fast9' : 'flex';
      roundPriority.textContent = AugmentAdvisor.stages[round] + ': ' + priorities[archetype][round];
      if (nextBuild.nextElementSibling !== shopping) nextBuild.after(shopping);
    } else {
      roundPriority.textContent = '';
      if (shopping.previousElementSibling !== workspace) workspace.after(shopping);
    }
  }

  const previous = render;
  render = function () { previous(); draw(); };
  render();
})();
