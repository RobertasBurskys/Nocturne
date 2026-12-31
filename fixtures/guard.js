'use strict';
// Sticky failure marker across the alpha navigations within the same test run.
const root = document.documentElement;
try {
  if (location.pathname.endsWith('/detail.html') && sessionStorage.fixtureFailed === '1') {
    root.dataset.failed = '1';
  } else {
    sessionStorage.removeItem('fixtureFailed');
  }
} catch (_) {}
document.addEventListener('click', function (event) {
  const decoy = event.target.closest('[data-decoy]');
  if (!decoy) return;
  event.preventDefault();
  event.stopImmediatePropagation();
  root.dataset.failed = '1';
  root.dataset.decoy = decoy.textContent.trim();
  try { sessionStorage.fixtureFailed = '1'; } catch (_) {}
}, true);
document.addEventListener('playing', () => { root.dataset.playing = '1'; }, true);
document.addEventListener('fullscreenchange', () => {
  root.dataset.fullscreen = document.fullscreenElement ? '1' : '0';
});
