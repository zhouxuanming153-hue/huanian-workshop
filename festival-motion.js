// Attach the light masks to the print itself. No viewport scale or resize observer.
window.FestivalMotion = (() => {
  // Percent coordinates over the complete 1585 × 992 expanded illustration.
  const lanterns = [
    { x: 3.6, y: 32.6, w: 7.5, h: 14, period: 6.7, delay: -1.8 },
    { x: 24.1, y: 28.9, w: 8.1, h: 10, period: 7.9, delay: -4.6 },
    { x: 79.0, y: 33.4, w: 8.1, h: 15, period: 6.2, delay: -2.7 },
    { x: 34.7, y: 31.6, w: 2.5, h: 5, period: 5.5, delay: -3.2 }
  ];
  let dispose = null;

  function start(scene, theme = 'gold') {
    stop();
    const print = scene?.querySelector('.reunion');
    if (!print) return;
    const motion = matchMedia('(prefers-reduced-motion: reduce)');
    const layer = document.createElement('div');
    layer.className = 'reunion-lights';
    layer.dataset.theme = theme;
    layer.setAttribute('aria-hidden', 'true');

    lanterns.forEach(lantern => {
      const light = document.createElement('span');
      light.className = 'reunion-light';
      Object.assign(light.style, {
        left: `${lantern.x}%`, top: `${lantern.y}%`,
        width: `${lantern.w}%`, height: `${lantern.h}%`,
        animationDuration: `${lantern.period}s`, animationDelay: `${lantern.delay}s`
      });
      layer.append(light);
    });
    print.append(layer);
    function sync() {
      layer.hidden = motion.matches || document.documentElement.dataset.motion === 'reduced';
      scene.classList.toggle('is-paused', document.hidden);
    }
    sync();
    motion.addEventListener('change', sync);
    document.addEventListener('visibilitychange', sync);
    dispose = () => {
      scene.classList.remove('is-paused');
      motion.removeEventListener('change', sync);
      document.removeEventListener('visibilitychange', sync);
      layer.remove();
    };
  }

  function stop() {
    if (dispose) { dispose(); dispose = null; }
  }
  return { start, stop };
})();
