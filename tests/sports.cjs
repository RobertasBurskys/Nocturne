'use strict';
const assert=require('node:assert/strict');
const s=require('../app/sports-data.js');
const {minute,hour,day}=s;
const now=Date.parse('2027-01-01T00:10:00Z');
const start=now-10*minute;
const biteURL='https://embed.sportsbite.org/schedule-embed/embed/evt-abc123';
const freeURL='https://strmfree.st/embed/basketball/test-game';
const crest='https://a.espncdn.com/i/teamlogos/nba/500/team.png';
const home={name:'Los Angeles City',abbreviation:'LAC',logo:crest,color:'112233'};
const away={name:'North Stars',abbreviation:'NS'};
const scoreboard={events:[{id:2,date:new Date(start).toISOString(),status:{type:{state:'in',shortDetail:'6:03 - 1st'}},
  competitions:[{venue:{fullName:'Home Stadium'},competitors:[
    {team:away,score:'15',homeAway:'away'},{team:home,score:'20',homeAway:'home'}]}]}]};
const listing={events:[{id:'abc123',sport:'basketball',tournament:{name:'NBA'},
  starts_at:new Date(start+minute).toISOString(),status:'live',teams:{home:away,away:{name:'LA City'}},
  streams:[{}],embed_url:biteURL}]};
const channels={streams:[{id:33,category:'basketball',team1:home,team2:away,league:'NBA',
  match_timestamp:start/1000,iframe:freeURL}]};
const checked=e=>({...e,checked:now});
const game=checked(s.espn(scoreboard,'Basketball','NBA')[0]);
const bite=checked(s.sportsBite(listing)[0]);
const free=checked(s.streamFree(channels)[0]);

async function run(){
 assert.equal(s.image(crest),crest);
 assert.equal(s.image('https://a.espncdn.com.example.org/i/teamlogos/x.png'),'');
 for(const bad of ['file:///tmp/video','https://strmfree.st.evil.example/embed/foo/a',
    freeURL+'?to=evil',freeURL+'/..',biteURL+'#extra','https://embed.sportsbite.org@evil.example/schedule-embed/embed/evt-test']){
   assert.equal(s.player(bad),'');
 }
 assert.equal(s.player(freeURL),freeURL);
 assert.equal(s.player(biteURL),biteURL);
 assert.equal(game.title,'Los Angeles City vs North Stars');
 assert.deepEqual(game.scores,['20','15']);
 assert.equal(game.venue,'Home Stadium');
 assert.equal(game.teams[0].logo,crest);
 for(const rows of [[game,bite,free],[free,bite,game],[bite,game,free]]){
   const events=s.merge(rows,now);
   assert.equal(events.length,1);
   assert.equal(events[0].source,'ESPN');
   assert.deepEqual(events[0].players,[biteURL,freeURL]);
   assert.equal(s.visible(events,now)[0].group,'live');
 }
 assert.equal(game.players.length,0);
 const finished={...game,state:'closed',checked:now-12*minute};
 assert.equal(s.visible(s.merge([bite,finished],now),now).length,0);
 assert.equal(s.merge([game,{...game,league:'Other',id:'ESPN-3'}],now).length,2);
 assert.equal(s.merge([game,{...bite,start:start+hour}],now).length,2);
 assert.equal(s.visible([free],now)[0].group,'pending');
 assert.equal(s.visible([game],now+6*minute)[0].group,'pending');
 assert.equal(s.visible([game],now+31*minute).length,0);
 const later={...game,state:'pre',start:now+day};
 const soon={...later,start:now+2*hour};
 assert.deepEqual(s.visible([later,{...later,start:now+day+1},game,soon],now).map(x=>x.group),['live','soon','later']);
 const h=s.header({sports:[{leagues:[{abbreviation:'NHL',events:[
   {id:4,date:new Date(start).toISOString(),status:'post',summary:'Final',name:'Final game'},
   {id:5,date:new Date(start).toISOString(),status:'in',summary:'2nd',name:'Match',competitors:[]}
 ]}]}]},'Ice hockey');
 assert.equal(s.visible(h,now).length,1);
 assert.equal(s.visible(h,now)[0].league,'NHL');
 const tennis=s.header({sports:[{leagues:[{events:[11,12].map(competitionId=>({
   id:'cup',competitionId,date:new Date(start).toISOString(),name:'Tennis Cup',status:'in'
 }))}]}]},'Tennis');
 assert.notEqual(tennis[0].id,tennis[1].id,'Matches in a single tournament keep separate cards across refreshes');
 assert.equal(s.easternDay(now),'20261231');
 assert.equal(s.easternDay(Date.parse('2026-07-01T04:10Z')),'20260701');
 let down=false,calls=0;
 const service=s.create(async url=>{
   calls++;
   if(down || url.includes('strmfree.pk'))throw Error('Offline');
   if(url.includes('sportsbite.org'))return url.includes('page=2')?listing:{events:[],pagination:{pages:2}};
   if(url.includes('/basketball/nba/'))return scoreboard;
   return {events:[],sports:[]};
 });
 const a=await service.update(now);
 assert.deepEqual(a.failed,['StreamFree']);
 assert.equal(a.events.length,1);
 assert.deepEqual(a.events[0].players,[biteURL]);
 const previous=calls;
 await service.update(now+minute);
 assert.equal(calls,previous+1,'Retry only previously failed source');
 down=true;
 const b=await service.update(now+6*minute,true);
 assert.equal(b.failed.length,b.total);
 assert.equal(s.visible(b.events,now+6*minute)[0].group,'pending');
 assert.equal((await service.update(now+31*minute,true)).events.length,0);
 console.log('PASS sports schedules, source merging, player links, time windows, caching and outages');
}
run().catch(error=>{console.error(error);process.exitCode=1});
