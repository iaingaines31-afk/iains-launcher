(() => {
  const input = document.getElementById('search');
  if (!input) return;
  const tiles = [...document.querySelectorAll('.game-tile')];
  const empty = document.getElementById('empty');
  const count = document.getElementById('games-count');
  const normalize = value => value.toLowerCase().replace(/[^a-z0-9]/g, '');

  function filterGames() {
    const query = normalize(input.value);
    let visible = 0;
    for (const tile of tiles) {
      const matches = normalize(tile.dataset.name || tile.textContent).includes(query);
      tile.hidden = !matches;
      if (matches) visible++;
    }
    if (empty) empty.hidden = visible !== 0;
    if (count) count.textContent = String(visible).padStart(2, '0');
  }

  input.addEventListener('input', filterGames);
  const dialog = document.getElementById('game-dialog');
  const close = document.getElementById('dialog-close');
  const gtaTile = document.querySelector('.game-tile[data-name*="Grand Theft Auto"]');
  if (dialog && gtaTile) {
    gtaTile.addEventListener('click', event => {
      event.preventDefault();
      if (typeof dialog.showModal === 'function') dialog.showModal();
      else window.location.href = gtaTile.href;
    });
    close?.addEventListener('click', () => dialog.close());
    dialog.addEventListener('click', event => {
      if (event.target === dialog) dialog.close();
    });
    dialog.addEventListener('keydown', event => {
      if (event.key === 'Escape' && dialog.open) dialog.close();
    });
  }
  filterGames();
})();
