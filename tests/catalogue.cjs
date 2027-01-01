'use strict';
const assert=require('node:assert/strict');
const fs=require('node:fs');
const vm=require('node:vm');
const Catalogue=require('../app/catalogue.js');

async function run(){
  const data=new Map();
  const storage={getItem:key=>data.get(key),setItem:(key,value)=>data.set(key,value)};
  let time=Date.now(),offline=false;
  const requests=[];
  const movie=(n,type='movie')=>({id:'tt'+(2000000+n),type,name:'Test '+n,year:'2001',genres:['Drama'],
    runtime:'121 min',description:'A test title.',poster:'file:///example',src:'https://example.test/'});
  async function server(path){
    requests.push(path);
    if(offline)throw Error('No network');
    if(path.startsWith('meta/series/'))return {meta:{...movie(4,'series'),videos:[
      {season:1,episode:2,name:'Second'},{season:1,episode:1,name:'First'},
      {season:0,episode:1,name:'Special'},{season:2,episode:1,released:'2999-01-01'}
    ]}};
    const n=Number(path.match(/skip=(\d+)/)?.[1]||0);
    if(path.includes('search='))return {metas:[{...movie(840),description:null,releaseInfo:'2001',year:null}]};
    const type=path.includes('/series/')?'series':'movie';
    return {metas:[movie(n,type),movie(n,type),{...movie(n+1,type),id:'invalid-id'},{...movie(n+2,type),adult:true}]};
  }
  function make(type){return Catalogue.create(storage,server,()=>time,type)}
  const first=make();
  await Promise.all([first.update(),first.update()]);
  assert.equal(requests.length,3);
  assert.equal(first.feed().films.length,3);
  assert.equal(first.all()[0].time,'2h 1m');
  assert.equal(first.all()[0].src,undefined);
  assert.equal(Catalogue.artwork('file:///example'),'');
  assert.equal(Catalogue.artwork('tt2000000'),'https://images.metahub.space/poster/small/tt2000000/img');
  const savedAt=first.feed().at;
  time+=Catalogue.week-1;
  const reopened=make();
  await reopened.update();
  assert.equal(requests.length,3,'Before a week, launching again makes no catalogue request');
  assert.deepEqual(reopened.all(),first.all());
  await reopened.update('','more');
  assert.equal(reopened.feed().at,savedAt,'More pages must not postpone the weekly refresh');
  assert.equal(reopened.all().length,4);
  time++;
  offline=true;
  await assert.rejects(reopened.update(),/No network/);
  assert.equal(make().all().length,4,'A failed refresh preserves the saved titles');
  offline=false;
  await reopened.update();
  assert.equal(reopened.feed().at,time);
  const before=requests.length;
  await reopened.update('','refresh');
  assert.equal(requests.length,before+3);
  const results=await reopened.search('Title & name');
  assert.ok(requests.at(-1).endsWith('/search=Title%20%26%20name'));
  assert.equal(results[0].id,'tt2000840');
  assert.equal(results[0].year,'2001');
  await reopened.update('Horror');
  assert.equal(reopened.feed('Horror').films.length,1);
  await assert.rejects(reopened.update('bad/genre'));
  const shows=make('series');
  assert.equal(shows.feed(),undefined,'TV has an independent cache');
  await shows.update();
  assert.equal(shows.all()[0].type,'series');
  assert.equal(make('series').all()[0].type,'series');
  const series=await shows.details('tt2000004');
  assert.deepEqual(series.episodes.map(e=>e.title),['First','Second']);
  const pool=[movie(1),movie(2),movie(3)];
  assert.equal(Catalogue.pick(pool,[pool[0].id],[pool[1].id]),pool[2]);
  assert.equal(Catalogue.pick([]),null);
  assert.notEqual(Catalogue.pick(pool,pool.map(m=>m.id)),pool[0]);
  const special={...movie(55),moviedb_id:603,trailers:[{type:'Trailer',source:'ABC-123_xyz'},
      {type:'Trailer',source:'bad?id'},{type:'Clip',source:'ZZZ-123_xyz'}]};
  const sampler=Catalogue.create(null,async path=>{
    if(path.startsWith('meta/'))return {meta:special};
    assert.match(path,/^catalog\/movie\/(?:imdbRating|top)\/genre=Drama/);
    return {metas:[special,movie(20,'series'),{...movie(23),year:'2999'}, {...movie(60),adult:true}]};
  });
  const surprise=await sampler.surprise('Drama');
  assert.equal(surprise.id,special.id);
  assert.equal(sampler.feed('Drama'),undefined,'Surprises must leave the weekly lists alone');
  assert.deepEqual(await sampler.links(special.id),{tmdb:'603',clips:['ABC-123_xyz']});
  assert.equal(await sampler.links('tt2000011'),null);
  assert.equal(await sampler.links('../another'),null);
  offline=true;
  assert.equal((await reopened.surprise('Horror')).type,'movie','Use a saved genre while offline');
  offline=false;
  const inspect=vm.runInNewContext('('+fs.readFileSync(require.resolve('../app/player.js'),'utf8')+')',
    {document:{title:'Test S02:E04',body:{innerText:''}}});
  assert.equal(inspect({season:2,episode:3},{}).status,'missing','Wrong episode must not play');
  console.log('PASS weekly cache, pagination, stale data, search, genre filters, TV metadata and wrong-episode rejection');
}
run().catch(error=>{console.error(error);process.exitCode=1});
