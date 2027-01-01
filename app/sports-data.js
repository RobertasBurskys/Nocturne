'use strict';

// Public schedules only. Player pages are opened separately after the viewer chooses one.
const SportsData=(()=>{
 const minute=60000,hour=60*minute,day=24*hour;
 const text=(s,n=120)=>typeof s==='string'?s.replace(/\s+/g,' ').trim().slice(0,n):'';
 const key=s=>text(s).normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase()
   .replace(/\blos angeles\b/g,'la').replace(/\b(?:fc|cf|afc|sc|the)\b/g,'').replace(/[^a-z0-9]/g,'');
 const sports=Object.assign(Object.create(null),{
   football:'Football',soccer:'Football','american-football':'American football',
   basketball:'Basketball',hockey:'Ice hockey','ice-hockey':'Ice hockey',baseball:'Baseball',cricket:'Cricket',
   fighting:'Combat sports',combat:'Combat sports',mma:'Combat sports',racing:'Motorsport',motorsports:'Motorsport',
   tennis:'Tennis',rugby:'Rugby','rugby-league':'Rugby league',golf:'Golf',volleyball:'Volleyball',darts:'Darts'
 });
 const type=(slug,source)=>slug==='football' && source==='StreamFree'?'American football':sports[slug]||'Other';
 function image(url){
   return typeof url==='string' && /^https:\/\/(?:a\.espncdn\.com\/i\/(?:teamlogos|espn|combiner)|sportsbite\.org\/img\/)[a-z0-9_./?&=%-]+$/i.test(url)?url:'';
 }
 function player(url){
   return typeof url==='string' && url.length<=320 && /^https:\/\/(?:(?:strmfree\.(?:st|pk)|streamfree\.top)\/embed\/[a-z0-9_-]+\/[a-z0-9_-]+|embed\.sportsbite\.org\/schedule-embed\/embed\/evt-[a-z0-9-]+)$/i.test(url)?url:'';
 }
 function team(t){
   if(!t)return null;
   const name=text(t.displayName||t.name,80);
   if(!name)return null;
   return {name,abbr:text(t.abbreviation,5),logo:image(t.logo)||image(t.logoDark),
     color:/^[a-f0-9]{6}$/i.test(t.color)?t.color:''};
 }
 function event(source,id,sport,league,start,title,teams,state,options={}){
   const people=teams.map(team).filter(Boolean).slice(0,2);
   if(!Number.isFinite(start)||!id||(!text(title)&&people.length!==2))return null;
   const pair=people.length===2;
   return {id:source+'-'+id,source,sport,league:text(league,64)||sport,start,state,teams:people,
     title:pair?people.map(t=>t.name).join(' vs '):text(title),players:[],...options};
 }
 function sportsBite(data){
   if(!Array.isArray(data.events))throw Error('Missing schedule');
   return data.events.map(e=>{
     const sport=type(e.sport,'SportsBite');
     if(e.sport==='miscellaneous' && !e.teams?.home)return null;
     const url=player(e.embed_url);
     return event('SportsBite',e.id,sport,e.tournament?.name,Date.parse(e.starts_at),e.title,
       [e.teams?.home,e.teams?.away],e.status==='live'?'live':e.status==='upcoming'?'pre':'closed',
       {players:url && e.streams?.length?[url]:[]});
   }).filter(Boolean);
 }
 function streamFree(data){
   if(!Array.isArray(data.streams))throw Error('Missing listings');
   return data.streams.map(e=>{
     const url=player(e.iframe);
     return event('StreamFree',e.id,type(e.category,'StreamFree'),e.league,Number(e.match_timestamp)*1000,
       e.name,[e.team1,e.team2],'listed',{players:url?[url]:[]});
   }).filter(Boolean);
 }
 function fromESPN(e,sport,league,header=false){
   const match=header?e:e.competitions?.[0];
   if(!match || match.timeValid===false)return null;
   const status=header?e.status:e.status?.type?.state;
   const note=text(header?e.summary:e.status?.type?.shortDetail,60);
   const closed=status==='post'||/^(?:final|cancel|postpon|suspend|abandon|full time)/i.test(note);
   const state=closed?'closed':status==='in'?'live':status==='pre'?'pre':'closed';
   const sides=(match.competitors||[]).filter(t=>t.homeAway).sort((a,b)=>Number(b.homeAway==='home')-Number(a.homeAway==='home'));
   const teams=sides.map(t=>header?t:t.team);
   const points=sides.map(t=>String(t.score??'')).filter(v=>/^\d{1,3}$/.test(v));
   // A tennis tournament shares its event ID across many individual matches.
   const id=e.competitionId && String(e.competitionId)!==String(e.id)?e.id+'-'+e.competitionId:e.id;
   return event('ESPN',id,sport,league,Date.parse(e.date),e.name,teams,state,{
     venue:text(header?e.location:match.venue?.fullName,90),note:state==='live'?note:'',
     scores:state==='live' && points.length===2?points:[]});
 }
 function espn(data,sport,league){
   if(!Array.isArray(data.events))throw Error('Invalid scoreboard');
   return data.events.map(e=>fromESPN(e,sport,league)).filter(Boolean);
 }
 function header(data,sport){
   if(!Array.isArray(data.sports))throw Error('Invalid scoreboard');
   return data.sports.flatMap(s=>(s.leagues||[]).flatMap(l=>(l.events||[]).map(e=>
      fromESPN(e,sport,l.abbreviation||l.name,true)))).filter(Boolean);
 }
 function identity(e){
   const names=e.teams.length===2?e.teams.map(t=>key(t.name)) : e.title.split(/\s+(?:@|at|vs?\.?)\s+/i).map(key);
   return e.sport+'|'+(names.every(Boolean)?names.sort().join('|'):e.title.toLowerCase());
 }
 function merge(events,now){
   // A completed game on the scoreboard takes precedence over a channel still on air.
   const groups=new Map(),rank={ESPN:3,SportsBite:2,StreamFree:1};
   // Network requests finish out of order. Prefer current data, then the scoreboard.
   const priority=e=>rank[e.source]+(e.state!=='closed' && now-e.checked>5*minute?0:4);
   for(const e of events.filter(Boolean).sort((a,b)=>priority(b)-priority(a))){
     if(e.start>now+day || e.start<now-day)continue;
     const match=identity(e),games=groups.get(match)||[];
     const duplicate=games.find(g=>g.source===e.source?g.id===e.id:Math.abs(g.start-e.start)<=25*minute);
     if(duplicate){
       if(now-e.checked<=5*minute || e.checked==null)duplicate.players=[...new Set([...duplicate.players,...e.players])];
       for(const t of duplicate.teams){
         const alt=e.teams.find(x=>key(x.name)===key(t.name));
         if(!t.logo && alt?.logo)t.logo=alt.logo;
       }
     }else{
       games.push({...e,teams:e.teams.map(t=>({...t}))});groups.set(match,games);
     }
   }
   return Array.from(groups.values()).flat();
 }
 function visible(events,now){
   const result=[];
   for(const e of events){
     const delta=e.start-now;
     if(e.state==='closed' || delta>day || delta<-(e.sport==='Cricket'?24:9)*hour || now-e.checked>30*minute)continue;
     // A scheduled time passing is not proof that the event is live.
     const stale=now-e.checked>5*minute;
     const live=e.state==='live' && !stale && delta<15*minute;
     if(!live && delta<-(e.state==='listed'?3*hour:15*minute) && !(stale && e.state==='live'))continue;
     const group=live?'live':delta<=0?'pending':delta<=2*hour?'soon':'later';
     result.push({...e,group,unconfirmed:group==='pending',stale});
   }
   return result.sort((a,b)=>Number(b.group==='live')-Number(a.group==='live') ||
     (a.group==='live'?Number(!!b.players.length)-Number(!!a.players.length):0) ||
     a.start-b.start || a.title.localeCompare(b.title));
 }
 const east=new Intl.DateTimeFormat('en-CA',{timeZone:'America/New_York',year:'numeric',month:'2-digit',day:'2-digit'});
 function easternDay(ms){
   const parts=Object.fromEntries(east.formatToParts(ms).map(x=>[x.type,x.value]));
   return parts.year+parts.month+parts.day;
 }
 async function request(url){
   const r=await fetch(url,{credentials:'omit',referrerPolicy:'no-referrer',signal:AbortSignal.timeout(9000),cache:'no-store'});
   if(!r.ok)throw Error('Schedule unavailable');
   return r.json();
 }
 async function bitePages(get){
   const base='https://sportsbite.org/api/schedule?limit=100';
   const first=await get(base);
   const records=sportsBite(first);
   // Bound requests if the provider reports an invalid page count.
   for(let page=2;page<=Math.min(50,Number(first.pagination?.pages));page++){
     const next=await get(base+'&page='+page);
     if(!next.events?.length)break;
     records.push(...sportsBite(next));
   }
   return records;
 }
 function sources(now,get){
   const jobs=[{id:'SportsBite',read:()=>bitePages(get)},
     {id:'StreamFree',read:async()=>streamFree(await get('https://strmfree.pk/api/v1/streams'))}];
   const first=easternDay(now-5*hour),last=easternDay(now+day);
   for(const slug of ['soccer','hockey','cricket','rugby','rugby-league','baseball','tennis','mma']){
     const dates=['soccer','hockey'].includes(slug)?'&dates='+first+'-'+last+'&limit=500':'';
     const path='https://site.api.espn.com/apis/v2/scoreboard/header?sport='+slug+dates;
     jobs.push({id:slug,read:async()=>header(await get(path),type(slug,'ESPN'))});
   }
   const dates=new Set([first,easternDay(now),last]);
   for(const [slug,sport,league] of [
     ['basketball/nba','Basketball','NBA'],['basketball/wnba','Basketball','WNBA'],['basketball/nbl','Basketball','NBL'],
     ['basketball/mens-college-basketball','Basketball','NCAA Men'],['basketball/womens-college-basketball','Basketball','NCAA Women'],
     ['football/nfl','American football','NFL'],['football/college-football','American football','College Football']
   ]){
     for(const date of dates){
       const path='https://site.api.espn.com/apis/site/v2/sports/'+slug+'/scoreboard?dates='+date+
         (slug.includes('college-basketball')?'&groups=50':'')+'&limit=500';
       jobs.push({id:slug+date,read:async()=>espn(await get(path),sport,league)});
     }
   }
   return jobs;
 }
 function create(get=request){
   const batches=new Map();
   async function update(now,force=false){
     const tasks=sources(now,get);
     const parts=[],failed=[];
     let index=0;
     async function worker(){
       while(index<tasks.length){
         const task=tasks[index++],old=batches.get(task.id);
         const due=old?.rows.some(e=>e.state==='live'||(e.state!=='closed'&&Math.abs(e.start-now)<hour));
         const ttl=due||['StreamFree','SportsBite'].includes(task.id)?2*minute:15*minute;
         let rows=old?.rows;
         if(force || !old || now-old.checked>=ttl){
           try{
             rows=(await task.read()).filter(e=>e.start<=now+day+hour && e.start>=now-day)
               .map(e=>({...e,checked:now}));
             batches.set(task.id,{rows,checked:now});
           }catch{
             failed.push(task.id);
             if(!old || now-old.checked>30*minute)rows=[];
           }
         }
         parts.push(...rows);
       }
     }
     await Promise.all(Array.from({length:5},worker));
     for(const id of batches.keys())if(!tasks.some(t=>t.id===id))batches.delete(id);
     const events=merge(parts,now).filter(e=>e.state!=='closed');
     return {events,failed,total:tasks.length};
   }
   return {update};
 }
 return {create,sportsBite,streamFree,espn,header,player,image,merge,visible,identity,easternDay,minute,hour,day};
})();
if(typeof module!=='undefined')module.exports=SportsData;
