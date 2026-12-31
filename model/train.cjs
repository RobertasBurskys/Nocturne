// Run with Node >= 18. Recreates agent-model.js with no downloads or dependencies.
'use strict';
const fs = require('node:fs');
const path = require('node:path');
const makeLocalAgent = require('./runtime.cjs');
const {actions, describe} = makeLocalAgent();
const samples = [];
let seed = 24092026;
function random() {
  seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
  return seed / 0x100000000;
}
function pick(xs) { return xs[Math.floor(random() * xs.length)]; }
function shuffle(xs) {
  for (let i = xs.length-1; i > 0; i--) {
    const j = Math.floor(random() * (i+1));
    [xs[i], xs[j]] = [xs[j], xs[i]];
  }
}
const titles = ['Lighthouse 81', 'Turning Away', '5023', 'Almost Home', 'Café West',
  'Nine Columns', 'Last Gate', 'A Bird in the Night', 'Alpine No. 4', '1912'];
const names = Object.keys(describe({}, {}).marks);
for (let rep = 0; rep < 65; ++rep) {
  const title = pick(titles), year = 1990 + Math.floor(random() * 35);
  const request = {title, year};
  const date = '(' + year + ')';
  const slug = title.toLowerCase().replace(/ /g, '-');
  const randomContext = () => pick(['', '', 'Catalogue', title + ' ' + date, 'Home', '', title, 'Library']);
  const clickable = () => pick([{tag:'button'}, {tag:'button'}, {tag:'a',href:'/open'},
    {tag:'div',role:'button'}, {role:'button'}, {tag:'span'}, {}]);
  const label = text => ({[pick(['aria','text','text','title'])]: text});
  const emit = (target, control) => {
    const d = describe({context: randomContext(), ...control}, request);
    const indices = names.map((k,i) => d.marks[k] ? i : -1).filter(i => i >= 0);
    samples.push({target, indices});
  };

  for (const hint of ['Search', 'Search movies...', 'Search by title', 'Film or director', 'Find a show',
    'Enter a movie', 'Look up a film', 'Search our catalogue', 'Find titles', 'Title', '🔎', 'Video search']) {
    emit('search', {...pick([{tag:'input'}, {tag:'input',type:'search'}, {tag:'input',type:'text'},
      {role:'textbox'}, {role:'searchbox'}]), [pick(['aria','title','placeholder'])]:hint});
  }
  emit('search', {tag:'input',type:'search'});
  emit('search', {role:'searchbox'});
  emit('search', {tag:'input',placeholder:'Search'});
  emit('search', {tag:'input',type:'text',placeholder:'Find'});
  emit('search', {role:'textbox',aria:'Search'});
  for (const hint of ['Search', 'Go', '🔍', 'Find', 'Look up', 'Search for movies', 'Show results',
    'Search library', 'Find a film', 'Submit search', 'Run query', 'Search titles']) {
    emit('submit', {...clickable(), ...label(hint)});
  }
  emit('submit',{tag:'button',type:'submit',text:'Search'});
  emit('submit',{tag:'input',type:'submit',aria:'Go'});

  for (const hint of [title, title, title + ' ' + date, title + ' ' + year, title + ' • Drama • ' + year,
    title + ' • 1 h 40 min', 'View ' + title, 'Open ' + title + ' ' + date, 'Details for ' + title,
    'Select film ' + title, title + ' HD', title + ' Movie ' + date]) {
    emit('result', {...pick([clickable(), {tag:'a',href:'/title/'+slug}, {tag:'article'},
      {tag:'div',role:'option'}]), ...label(hint)});
  }
  for (const hint of ['Play', '▶ Play', '▶', 'Resume', 'Start', 'Watch', 'Watch now', 'Play movie',
    'Play film', 'Stream', 'Watch in HD', 'Restart', 'Resume playback', 'Continue watching',
    'Play feature', 'Play ' + title, 'Watch ' + title + ' ' + date, 'Start from beginning', 'Resume at 12:02']) {
    emit('play', {...clickable(), ...label(hint)});
  }
  for (const hint of ['Full screen', 'Fullscreen', 'Full-screen', 'Expand', 'Enter fullscreen',
    'Toggle full screen', 'Maximise video', 'Toggle fullscreen', 'Full screen (f)', 'Maximize',
    'Expand player', '⛶']) {
    emit('fullscreen', {...clickable(), ...label(hint)});
  }
  for (const hint of ['Download now', 'Watch trailer', 'Play preview', 'Buy ' + title, 'Watch ad',
    'Play sponsored clip', 'Rent movie', 'Install app', 'Start your free trial', 'Subscribe to watch',
    'Allow notifications', 'Password', 'Watch later', 'Continue shopping', 'Login to play', 'Enter code',
    'Pause', 'Play speed', 'Stop', 'Enable autoplay', 'Review ' + title, 'Full-screen settings',
    'Watch another movie', 'Start something else', 'Play Green Door', 'Watch 1607', 'Play Movie 9227',
    'Watch the concert', 'Play this game', 'Play movie trailers', 'Replay Tiger Pass', 'Play ' + title + ' II',
    'Play ' + title + ' (' + (year - 5) + ')', 'Play ' + title + ' 2', 'Play ' + title + ' Trailer',
    'Exit fullscreen', 'Exit full screen', 'Close', 'Next', 'Previous', 'Menu', 'Section', 'Play next episode',
    'Sign in', 'My watchlist', 'Search help', 'Find friends', 'Cancel search', 'Results', 'Go back',
    'My library', 'Filter by title', 'A different title ' + date, 'Another album', 'Movie badges',
    title + ' (' + (year - 4) + ')', title + ' II', title + ' trailer', title + ' reviews', '']) {
    emit('reject', {...clickable(), ...label(hint)});
  }
  for (const hint of ['Username', 'Help', 'Enter password', 'Search comments', 'Enter address', 'Coupon',
    'Your name', 'Message', 'Feedback', 'Search support', '', 'First and last name']) {
    emit('reject', {tag:'input', type:'text', placeholder:hint});
  }
  emit('reject', {tag:'input', type:'submit', aria:'Buy now'});
  emit('reject', {tag:'input', type:'submit', aria:'Go to checkout'});
  emit('reject', {tag:'button', type:'submit', aria:'Send message'});
}

// Seeded stochastic gradient descent on binary cross entropy. Each task learns
// its own weights, with shared feature encoders to keep inference small.
const weights = {};
for (const a of actions) weights[a] = new Float64Array(names.length);
for (let epoch = 0; epoch < 85; ++epoch) {
  shuffle(samples);
  const lr = 0.095 / (1 + 0.045 * epoch);
  for (const row of samples) {
    for (const a of actions) {
      const w = weights[a];
      let z = 0;
      for (const j of row.indices) z += w[j];
      const gradient = (row.target === a ? 1 : 0) - 1 / (1 + Math.exp(-z));
      for (const j of row.indices) w[j] += lr * (gradient - 0.000025 * w[j]);
    }
  }
}
for (const a of actions) weights[a] = Array.from(weights[a], x => +x.toFixed(6));
const model = {rows:samples.length, threshold:0.72, names, weights};
const output = '// Generated by train.cjs. Offline browser inference. No external dependencies.\n' +
  '(function(root){\n' + makeLocalAgent.toString().replace(/\r\n/g,'\n') +
  '\nroot.LocalAgent = makeLocalAgent(' + JSON.stringify(model) + ');\n})(typeof window !== "undefined" ? window : globalThis);\n';
fs.writeFileSync(path.join(__dirname,'agent-model.js'),output);
console.log('Wrote agent-model.js using', samples.length, 'labelled controls,', names.length * actions.length, 'learned weights.');
