'use strict';
const play = document.getElementById('play');
const media = document.querySelector('video');
const expand = document.getElementById('expand');
play.onclick = () => {
  play.hidden = true;
  document.getElementById('stage').hidden = false;
  media.play().catch(error => { root.dataset.mediaError = error.name; });
};
expand.onclick = () => {
  root.dataset.fullscreenClicked = '1';
  media.requestFullscreen().catch(error => { root.dataset.fullscreenError = error.name; });
};
