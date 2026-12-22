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
  filterGames();
})();
