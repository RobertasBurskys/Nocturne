// Handwritten fixtures use movie requests excluded from the generated training set.
'use strict';
const fs = require('node:fs');
const vm = require('node:vm');
const path = require('node:path');
const assert = require('node:assert/strict');
const browser = {window:{}};
const source = fs.readFileSync(path.join(__dirname,'agent-model.js'),'utf8');
vm.runInNewContext(source, browser);
const model = browser.window.LocalAgent;
assert.ok(model && model.info.offline);
assert.equal(model.rank('invalid', [{}], {}).length, 0);
assert.equal(model.rank('result', null, null).length, 0);
assert.equal(model.rank('play', [], {}).length, 0);
const req = {title:'1408',year:2007};
const button = (text, attrs) => ({tag:'button',text,...attrs});
const anchor = (text, href, attrs) => ({tag:'a',text,href,...attrs});
const field = (placeholder, attrs) => ({tag:'input',type:'text',placeholder,...attrs});
const expected = {
  search:[
    field('Search the film collection'), field('Find titles or directors'), field('Movie name'),
    {tag:'input',type:'search'}, {role:'searchbox',aria:'Search for films'},
    field('Search'), {tag:'input',aria:'Search'}, {tag:'input',type:'search',placeholder:'Search by film title'}
  ],
  submit:[
    button('Search now'), {tag:'button',type:'submit',aria:'Search the film catalogue'},
    {role:'button',title:'Show results'}, {tag:'button',aria:'🔍'}, button('Find movies'),
    {tag:'input',type:'submit',aria:'Go'},button('Lookup')
  ],
  result:[
    {tag:'DIV',role:'button',text:'1408 6.7 / 2007 / Film',aria:'1408'},
    anchor('1408 (2007)','/films/1408'), {role:'option',text:'1408 · 2007 · Horror'},button('1408'),
    {tag:'article',aria:'1408 • 1h 44m • 2007'}, anchor('View details for 1408','/library/1408'),
    {tag:'button',aria:'Open 1408 (2007)',text:'1408'}, {role:'button',text:'1408 (2007) — HD'}
  ],
  play:[
    button('Play now'),button('Play 1408'),button('▶ Play 1408 (2007)'),{role:'button',aria:'Watch movie'},
    {tag:'button',aria:'Start film'}, button('Play'), button('▶'),button('Resume at 42:05'),
    {tag:'button',aria:'Play',title:'Play video'},button('Resume movie'),button('Watch full film'),
    {role:'button',title:'Play feature film'},anchor('Watch 1408','/library/1408/player')
  ],
  fullscreen:[
    button('Enter full screen'), button('Full Screen'), {role:'button',aria:'Fullscreen (f)'},
    {tag:'button',title:'Expand video'},button('⛶'),button('Toggle full-screen'),button('Full screen video')
  ]
};
const decoys = [
  button('Watch trailers'), button('1408 • Trailer'), button('Play teaser'), button('Watch sample'),
  anchor('1408','/trailer/1408'), button('Play ad'), button('Play sponsored video'),
  anchor('Play','/ads/movie'), button('Install video plugin'), button('Click to download'),
  button('Watch with free trial'),button('Sign in to continue'),button('Go to checkout'),
  button('Watch £3.99'), button('Play',{disabled:true}),button('Resume',{hidden:true}),
  button('Play',{aria:'Play preview'}), button('Watchlist'),button('Watch later'),
  button('Play speed'),button('Delete'),button('Enable notifications'),button('Subscribe to watch'),
  button('Continue shopping'),button('Share'),button('Details about 1408'),button('Review 1408'),
  button('Rate 1408'),button('Play 1408 II'),button('1408 Part 2'),button('1408 (2017)'),
  button('1408 2 (2007)'),button('Play 1408 (2020)'),button('Play 1804'),button('Play The River'),
  button('14080 (2007)'),button('1407'),button('20:07'),anchor('Play', 'javascript:noop()'),
  button('Exit full screen'),button('Hide search'),button('Pause'),button('Go back'),
  field('Search support'),field('Email address'),field('Movie',{type:'password'}),
  field('Search',{type:'file'}), {type:'checkbox',tag:'input',aria:'Play'}, {},null
];
let hits = 0, misses = 0, rejected = 0, falseAlarms = 0, worst = 1;
for (const [action, goods] of Object.entries(expected)) {
  const negatives = model.rank(action,decoys,req);
  for (const {index, score} of negatives) {
    if (score < model.threshold) ++rejected;
    else {
      console.log('False trigger:',action,decoys[index],score);
      ++falseAlarms;
    }
  }
  for (const candidate of goods) {
    const distractors = [...decoys, ...Object.entries(expected).filter(([k]) => k !== action).flatMap(([,items]) => items)];
    // Rotate the target position without relying on sorts or lucky ties at index zero.
    const pos = ((hits+misses) * 19 + 7) % (distractors.length+1);
    distractors.splice(pos,0,candidate);
    const best = model.rank(action,distractors,req)[0];
    if (best.index !== pos || best.score < model.threshold) {
      ++misses;
      console.log('Miss:',action,candidate, 'score',model.rank(action,[candidate],req)[0].score,
        'vs',distractors[best.index], best.score);
    } else {
      ++hits;
      worst = Math.min(worst,best.score);
    }
  }
}
for (const [title,year,label] of [['1917',2019,'1917 (2019)'], ['The Midnight Train', 2021,'The Midnight Train – 2021'],['Brûlée', 2013,'BRULEE (2013)']]) {
  const best = model.rank('result',[button(title+' (1997)'),button(label),button('View trailer')],{title,year})[0];
  assert.ok(best.index === 1 && best.score >= model.threshold);
}
console.log(model.info);
console.log('Local JS size',Buffer.byteLength(source),'bytes');
console.log('Synthetic controls selected',hits,'/',hits+misses,'| lowest passing score',worst.toFixed(3));
console.log('Decoy/action pairs abstained',rejected,'/',rejected+falseAlarms);
assert.equal(misses + falseAlarms,0);
