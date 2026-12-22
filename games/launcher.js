(() => {
  const canvas = document.getElementById('stars');
  if (canvas) {
    const ctx = canvas.getContext('2d');
    if (ctx) {
      const reduced = window.matchMedia('(prefers-reduced-motion: reduce)');
      let stars = [], width = 0, height = 0, frame = 0;
      function draw(t) {
        ctx.clearRect(0, 0, width, height);
        for (const s of stars) {
          const alpha = reduced.matches ? s.a : s.a * (0.72 + 0.28 * Math.sin(t * s.speed + s.phase));
          ctx.fillStyle = 'rgba(205,219,255,' + alpha + ')';
          ctx.beginPath(); ctx.arc(s.x, s.y, s.radius, 0, Math.PI * 2); ctx.fill();
        }
      }
      function resize() {
        const scale = Math.min(window.devicePixelRatio || 1, 2);
        width = innerWidth; height = innerHeight;
        canvas.width = Math.round(width * scale);
        canvas.height = Math.round(height * scale);
        ctx.setTransform(scale,0,0,scale,0,0);
        const count = Math.min(240, Math.max(55, Math.round(width * height / 8500)));
        stars = Array.from({length:count},() => ({
          x:Math.random()*width, y:Math.random()*height,
          radius:0.35+Math.random()*0.9, a:0.22+Math.random()*0.55,
          phase:Math.random()*Math.PI*2, speed:0.0006+Math.random()*0.0012
        }));
        draw(0);
      }
      function animate(t) { draw(t); frame=requestAnimationFrame(animate); }
      function motion() {
        cancelAnimationFrame(frame); frame=0; draw(0);
        if (!reduced.matches && !document.hidden) frame=requestAnimationFrame(animate);
      }
      resize(); motion();
      window.addEventListener('resize', resize);
      document.addEventListener('visibilitychange', motion);
      reduced.addEventListener('change', motion);
    }
  }
  const input = document.getElementById('search');
  if (input) {
    const tiles = [...document.querySelectorAll('.game-tile')];
    const empty = document.getElementById('empty');
    const count = document.getElementById('games-count');
    const normalize = value => value.toLowerCase().replace(/[^a-z0-9]/g,'');
    function search() {
      const query = normalize(input.value);
      let visible = 0;
      for (const tile of tiles) {
        const matches = normalize(tile.dataset.name).includes(query);
        tile.hidden = !matches;
        if (matches) visible++;
      }
      empty.hidden = visible !== 0; count.textContent = visible;
    }
    input.addEventListener('input', search);
    search();
  }
})();
