'use strict';
const main = document.getElementById('catalogue');
const source = location.hostname.split('.')[0];
if (source !== 'alpha' && source !== 'beta') {
  document.title = 'Quiet Room';
  main.innerHTML = '<h1>Quiet Room</h1><p>Our catalogue is currently empty.</p>';
} else {
  main.append(document.getElementById(source).content.cloneNode(true));
  document.title = main.querySelector('h1').textContent;
  const field = main.querySelector('input');
  const results = document.getElementById('results');
  function find() {
    results.hidden = !/\b1408\b/.test(field.value);
    root.dataset.query = field.value;
  }
  if (source === 'alpha') {
    const form = document.getElementById('search');
    const reveal = document.getElementById('reveal');
    reveal.onclick = () => {
      reveal.hidden = true;
      form.hidden = false;
      field.focus();
    };
    form.onsubmit = event => {
      event.preventDefault();
      find();
    };
  } else {
    const film = document.getElementById('movie');
    const play = document.getElementById('play');
    field.addEventListener('input', find);
    document.getElementById('select-film').onclick = () => {
      results.hidden = field.hidden = true;
      film.hidden = false;
      document.title = '1408 (2007) · Beta Library';
    };
    play.onclick = () => {
      play.hidden = true;
      const media = document.createElement('video');
      media.controls = true;
      media.src = 'umbra.mp4';
      document.getElementById('stage').append(media);
      media.play().catch(error => { root.dataset.mediaError = error.name; });
    };
  }
}
