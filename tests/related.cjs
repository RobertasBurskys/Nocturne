'use strict';
const assert=require('node:assert/strict');
const Catalogue=require('../app/catalogue.js');
const {candidate,local,matchSearch}=require('../app/related.js');
const seed={type:'movie',tmdb:'603',id:'tt0133093',title:'The Matrix',year:'1999',genre:'Action · Sci-Fi',desc:'A simulated reality controlled by machines.'};
const source='https://media.themoviedb.org/t/p/w250_and_h141_face/pic.jpg';
const movie=candidate(seed,'/movie/604-the-matrix-reloaded','The Matrix Reloaded','21/05/2003',source);
assert.equal(movie.year,'2003');
assert.equal(movie.tmdb,'604');
assert.equal(movie.image,'https://image.tmdb.org/t/p/w500_and_h282_face/pic.jpg');
assert.equal(candidate(seed,'/tv/604-a','Other','2021',''),null);
assert.equal(candidate(seed,'/movie/603-duplicate','Same','1999',''),null);
assert.equal(candidate(seed,'/movie/123','Future','2999',''),null);
assert.equal(candidate(seed,'https://example.test/movie/123','Test','1999',''),null);
assert.equal(candidate(seed,'/movie/123','Test','1999','file:///pic.jpg').image,'');
assert.equal(candidate(seed,'/movie/123','Test','1999',source.replace('org/','org.evil.com/')).image,'');
assert.equal(candidate({type:'series'},'/tv/60059-better-call-saul','Better Call Saul','2015-02-08','').year,'2015');

const answer={...movie,id:'tt0234215'};
assert.equal(matchSearch(movie,[answer]),answer);
assert.equal(matchSearch(movie,[{...answer,tmdb:'456'}]),null);
const hit={...answer,tmdb:''};
assert.equal(matchSearch(movie,[hit]),hit);
assert.equal(matchSearch(movie,[hit,{...hit,id:'tt1234567'}]),null);
assert.equal(matchSearch(movie,[{...hit,year:'1999'}]),null);
assert.equal(matchSearch(movie,[{...hit,type:'series'}]),null);

const shows=[{type:'series',id:'tt1234567',title:'A detective',genre:'Drama · Action',year:'1990',score:8},
 {type:'series',id:'tt1234568',title:'Reality',genre:'Action · Sci-Fi',year:'2015',desc:'An escape from simulated reality.'},
 {type:'series',id:'tt1234569',title:'Family',genre:'Comedy',year:'1999'}];
assert.deepEqual(local(seed,[...shows,shows[1],seed]),[shows[1],shows[0]]);
assert.equal(local(seed,[]).length,0);
assert.equal(Catalogue.validId(answer.id),true);
console.log('PASS related titles, local ranking, duplicate removal, strict identity and image checks');
