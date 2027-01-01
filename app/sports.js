'use strict';

const SportsView=(()=>{
 const {minute,visible,identity}=SportsData;
 const service=SportsData.create();
 const filterType=$('sportType'),pane=$('eventDialog'),schedule=$('schedule');
 const buttons=Array.from($('periods').querySelectorAll('button'));
 const time=new Intl.DateTimeFormat(undefined,{hour:'2-digit',minute:'2-digit',hourCycle:'h23'});
 const fullDate=new Intl.DateTimeFormat(undefined,{weekday:'short',day:'numeric',month:'short',hour:'2-digit',minute:'2-digit',timeZoneName:'short'});
 const localDate=ms=>new Date(ms).toDateString();
 let rows=[],period='all',lastSuccess=0,lastAttempt=0,problem='',busy=false,interval,openId,origin;
 const groups=[['live','Live now'],['soon','Starting soon'],['pending','Awaiting confirmation'],['later','Later in the next 24 hours']];
 const cacheName='sports.schedule.v1';
 const colors={
   Basketball:['#873d29','#253457'],Football:['#215845','#1a4046'],'American football':['#693b42','#23476a'],
   'Ice hockey':['#284968','#24576a'],Cricket:['#44652f','#224f52'],Tennis:['#365c4d','#25446b'],
   Rugby:['#734656','#2b535f'],'Combat sports':['#7b2833','#293667'],Baseball:['#335e78','#7f353c']
 };
 // These SVG markings keep each thumbnail recognisable when crests are missing.
 const pitch='<path d="M15 21H345V159H15Z M180 21V159 M15 53H60V127H15 M345 53H300V127H345 M15 72H32V108H15 M345 72H328V108H345"/><circle cx="180" cy="90" r="31"/>';
 const courts={
   Football:pitch,
   Basketball:'<path d="M12 14H348V166H12Z M180 14V166 M12 66H77V114H12 M348 66H283V114H348 M12 26H46A66 66 0 0 1 46 154H12 M348 26H314A66 66 0 0 0 314 154H348"/><circle cx="180" cy="90" r="27"/><circle cx="77" cy="90" r="24"/><circle cx="283" cy="90" r="24"/>',
   'Ice hockey':'<rect x="10" y="12" width="340" height="156" rx="45"/><path d="M180 12V168 M122 12V168 M238 12V168"/><circle cx="180" cy="90" r="25"/>'+[75,285].map(x=>[55,125].map(y=>'<circle cx="'+x+'" cy="'+y+'" r="24"/>').join('')).join(''),
   'American football':'<path d="M9 12H351V168H9Z M180 12V168"/>'+Array.from({length:11},(_,i)=>'<path d="M'+(30+i*30)+' 12V168"/>').join('')+'<path stroke-dasharray="2 4" stroke-width="7" d="M30 65H330M30 115H330"/>',
   Tennis:'<path d="M15 18H345V162H15Z M180 10V170 M15 36H345M15 144H345M85 36V144M275 36V144M85 90H275"/>',
   Cricket:'<ellipse cx="180" cy="90" rx="160" ry="84"/><ellipse cx="180" cy="90" rx="86" ry="52"/><path d="M142 80H218V100H142Z M150 74V106 M210 74V106"/>'
 };
 function el(tag,cls,content){
   const d=document.createElement(tag);d.className=cls;
   if(content!=null)d.textContent=content;
   return d;
 }
 function badge(t){
   const b=el('span','crest');
   const fallback=()=>{b.textContent=t.abbr||t.name.split(/\s+/).slice(0,3).map(w=>w[0]).join('').toUpperCase()};
   if(SportsData.image(t.logo)){
     const img=document.createElement('img');
     img.alt='';img.loading='lazy';img.decoding='async';img.onerror=fallback;img.src=t.logo;
     b.append(img);
   }else fallback();
   return b;
 }
 function art(e){
   const a=el('span','sportsArt');
   a.setAttribute('aria-hidden','true');
   const palette=colors[e.sport]||['#5d4159','#194057'];
   const tones=e.teams.map((t,i)=>/^[a-f0-9]{6}$/i.test(t.color) && !/^(?:000000|ffffff)$/i.test(t.color)?'#'+t.color:palette[i]);
   a.style.setProperty('--left',tones[0]||palette[0]);a.style.setProperty('--right',tones[1]||palette[1]);
   const lines=Object.hasOwn(courts,e.sport)?courts[e.sport]:'<circle cx="180" cy="90" r="68"/><circle cx="180" cy="90" r="106"/><path d="M0 90H360"/>';
   a.innerHTML='<svg viewBox="0 0 360 180" class="court" preserveAspectRatio="xMidYMid slice">'+lines+'</svg>';
   const logos=el('span','matchup');
   if(e.teams.length===2)logos.append(badge(e.teams[0]),el('span','versus','VS'),badge(e.teams[1]));
   else{logos.classList.add('solo');logos.innerHTML=icon('broadcast');logos.append(document.createTextNode(e.sport))}
   a.append(logos);
   return a;
 }
 function timing(e,now){
   const minutes=Math.ceil((e.start-now)/minute);
   if(e.group==='live')return 'Live';
   if(e.unconfirmed)return 'Start unconfirmed';
   if(minutes<=60)return 'In '+minutes+' min';
   return (localDate(now)===localDate(e.start)?'Today ':'Tomorrow ')+time.format(e.start);
 }
 function card(e,now,previous){
   const state=timing(e,now);
   const stamp=JSON.stringify([e.title,e.sport,e.teams,e.start,e.league,e.note,e.players.length,state,e.group]);
   if(previous?.stamp===stamp){
     previous.onclick=()=>open(e,previous);
     return previous;
   }
   const b=el('button','eventCard '+e.group);
   b.stamp=stamp;
   b.dataset.match=identity(e);b.dataset.event=e.id;
   const thumb=art(e);
   thumb.append(el('span','eventState',state));
   if(e.players.length){
     const stream=el('span','hasPlayer');stream.innerHTML=icon('broadcast');
     stream.title='Player listed';thumb.append(stream);
   }
   const meta=el('span','eventMeta');
   const detail=e.group==='live'?e.note||'Started '+time.format(e.start):
     e.unconfirmed?'Scheduled '+time.format(e.start):e.group==='soon'?time.format(e.start):'';
   meta.append(el('span','competition',e.league));
   if(detail)meta.append(el('span','gameClock',detail));
   b.append(thumb,el('strong','matchName',e.title),meta);
   b.setAttribute('aria-label',[state,e.title,e.sport,e.league,detail,e.players.length?'Player listed':'Schedule only'].join(', '));
   b.title=e.title+' · '+e.sport+' · '+fullDate.format(e.start);
   b.onclick=()=>open(e,b);
   return b;
 }
 function refreshStatus(){
   $('updated').textContent=busy?'Checking schedules…':lastSuccess?'Local time  ·  Updated '+time.format(lastSuccess):'Local time';
   $('refreshSports').disabled=busy;
   $('sportsWarning').textContent=problem;
   $('sportsWarning').hidden=!problem;
 }
 function draw(keepPosition=true){
   if(!sportMode)return;
   const now=Date.now();
   const events=visible(rows,now);
   const sports=[...new Set(events.map(e=>e.sport))].sort();
   const selected=filterType.value;
   if(selected && !sports.includes(selected))sports.push(selected);
   if(Array.from(filterType.options).slice(1).map(o=>o.value).join()!==sports.join()){
     filterType.replaceChildren(new Option('All sports',''),...sports.map(s=>new Option(s,s)));
     filterType.value=selected;
   }
   const query=q.value.trim().toLowerCase();
   const filtered=events.filter(e=>(!selected||e.sport===selected) &&
     [e.title,e.sport,e.league,...e.teams.map(t=>t.abbr)].join(' ').toLowerCase().includes(query));
   for(const button of buttons){
     const name=button.dataset.period;
     button.setAttribute('aria-pressed',String(name===period));
     button.querySelector('span').textContent=name==='all'?filtered.length:filtered.filter(e=>e.group===name).length;
   }
   const focused=document.activeElement.dataset.event;
   const existing=new Map(Array.from(schedule.querySelectorAll('.eventCard'),b=>[b.dataset.event,b]));
   const top=document.querySelector('header').getBoundingClientRect().bottom;
   const anchor=keepPosition && scrollY>top && Array.from(existing.values()).find(b=>b.getBoundingClientRect().bottom>top);
   const offset=anchor && anchor.getBoundingClientRect().top;
   const sections=document.createDocumentFragment();
   for(const [group,label] of groups){
     if(period!=='all' && period!==group)continue;
     const games=filtered.filter(e=>e.group===group);
     if(!games.length)continue;
     const section=el('section','gameBlock'),title=el('h3','',label);
     title.append(el('span','blockCount',games.length));
     const grid=el('div','eventGrid');grid.append(...games.map(e=>card(e,now,existing.get(e.id))));
     section.append(title,grid);sections.append(section);
   }
   if(!sections.childElementCount){
     const blank=el('div','emptyGames');
     blank.textContent=busy?'Loading the schedule…':query||selected?'No events match those filters.':
       period==='live'?'No confirmed live events right now.':'No events in this time window.';
     if(!busy && (period!=='all'||query||selected)){
       const reset=el('button','glass','Show all events');
       reset.onclick=()=>{period='all';filterType.value='';q.value='';filter();buttons[0].focus()};
       blank.append(reset);
     }
     sections.append(blank);
   }
   schedule.replaceChildren(sections);
   const findCard=id=>Array.from(schedule.querySelectorAll('button')).find(b=>b.dataset.event===id);
   if(anchor){
     const next=findCard(anchor.dataset.event);
     if(next)scrollBy(0,next.getBoundingClientRect().top-offset);
   }
   if(focused)(findCard(focused)||schedule.querySelector('button')||buttons[0]).focus({preventScroll:true});
   if(pane.open){
     const match=events.find(e=>e.id===openId);
     if(match)fill(match);
     else{$('eventTime').textContent='This event is no longer on the current schedule.';$('eventActions').replaceChildren()}
   }
   refreshStatus();
 }
 function fill(e){
   const focus=document.activeElement.id;
   const now=Date.now();
   $('eventArt').replaceChildren(art(e));
   $('eventSport').textContent=e.league===e.sport?e.sport:e.sport+'  /  '+e.league;
   $('eventTitle').textContent=e.title;
   const score=e.group==='live' && e.scores?.length?e.scores.join(' – '):'';
   const label=e.group==='live'?'Live':e.unconfirmed?'Start unconfirmed':'Starts';
   $('eventTime').textContent=[label,score,e.group==='live'?e.note:'',fullDate.format(e.start)].filter(Boolean).join('   ·   ');
   $('eventVenue').textContent=e.venue||'';
   $('eventVenue').hidden=!e.venue;
   const available=e.players.filter(SportsData.player);
   const actions=$('eventActions');actions.replaceChildren();
   if(!available.length || e.stale){
     actions.append(el('span','noPlayer',!available.length?'No player listed':'Waiting for an updated schedule'));
   }else{
     available.forEach((url,index)=>{
       const source=url.startsWith('https://embed.sportsbite.org/')?'SportsBite':'StreamFree';
       const b=el('button',index?'glass':'primary');
       b.id='sportsPlayer'+index;b.innerHTML=icon('play');b.append(document.createTextNode('Open '+source));
       b.onclick=()=>{
         if(Date.now()-e.checked>5*minute){refresh(true);return}
         pane.close();
         const launch=()=>launchPlayer(e,[url,...available.filter(other=>other!==url)]);
         if(read('sportsNotice.v1',false))launch();
         else dialog('Sports playback','Open an external player?',
           'Nocturne opens the event in an isolated browser. The provider can see your IP address. A listed player may be offline or unavailable in your region. Only watch content you have permission to access.',
           [['Continue',()=>{store('sportsNotice.v1',true);launch()},'play'],['Cancel',back,'back']]);
       };
       actions.append(b);
     });
   }
   $('eventSource').textContent='Schedule from '+e.source+(available.length?'   ·   Playback unverified':'');
   if(pane.open && focus.startsWith('sportsPlayer'))($(focus)||$('closeEvent')).focus({preventScroll:true});
 }
 function launchPlayer(e,players){
   external=true;$('progress').hidden=false;
   $('progress').querySelector('.eyebrow').textContent='Live sports';
   $('loadingFilm').textContent=e.title;$('message').textContent='Opening player';
   $('address').textContent='';$('next').hidden=$('manual').hidden=true;
   $('cancel').focus();send('sports',{players});
 }
 function open(e,b){
   openId=e.id;origin=b;fill(e);pane.showModal();
   ($('sportsPlayer0')||$('closeEvent')).focus({preventScroll:true});
 }
 function back(){
   const target=origin?.isConnected?origin:Array.from(schedule.querySelectorAll('button')).find(b=>b.dataset.event===openId);
   (target||$('sports')).focus({preventScroll:true});
   if(Date.now()-lastAttempt>=2*minute){refresh();draw()}
 }
 $('closeEvent').onclick=()=>pane.close();
 pane.onclose=()=>{if(!external && !$('modal').open && sportMode)back()};
 pane.onclick=e=>{
   if(e.target!==pane)return;
   const r=pane.getBoundingClientRect();
   if(e.clientX<r.left||e.clientX>r.right||e.clientY<r.top||e.clientY>r.bottom)pane.close();
 };
 async function refresh(force=false){
   if(busy || !sportMode || external)return;
   const now=Date.now();
   if(!force && now-lastAttempt<2*minute)return;
   busy=true;lastAttempt=now;refreshStatus();
   try{
     const result=await service.update(now,force);
     if(result.failed.length===result.total)throw Error('No sources');
     rows=result.events;lastSuccess=now;
     problem=result.failed.length?'Some schedules are unavailable. The list may be incomplete.':'';
     store(cacheName,{at:now,events:rows});
   }catch{
     problem=visible(rows,Date.now()).length?'Couldn’t refresh. Showing the last available schedule.':'Couldn’t reach the schedules. Check your connection and try refresh.';
   }finally{busy=false;draw()}
 }
 function filter(){
   $('clear').hidden=!q.value;document.querySelector('kbd').hidden=!!q.value;
   scrollTo(0,0);draw(false);
 }
 function sync(){
   const change=$('sportsPage').hidden===sportMode;
   $('screen').classList.toggle('sportsMode',sportMode);
   $('sportsPage').hidden=!sportMode;
   $('sports').classList.toggle('active',sportMode);
   if(!change)return;
   q.placeholder=sportMode?'Search sports':'Movies & TV';
   q.setAttribute('aria-label',sportMode?'Filter events by team, league or sport':'Search movies and TV on Cinemeta');
   if(!sportMode){clearInterval(interval);return}
   for(const id of ['home','movies','shows','list'])$(id).classList.remove('active');
   if(!rows.length){
     const cache=read(cacheName,null);
     if(cache && Array.isArray(cache.events) && Date.now()-cache.at<30*minute &&
        new Set(cache.events.map(e=>e.id)).size===cache.events.length){
       rows=cache.events;lastSuccess=lastAttempt=cache.at;
     }
   }
   refresh();
   interval=setInterval(()=>{
     if(document.hidden||external)return;
     if(Date.now()-lastAttempt>=2*minute)refresh();
     else draw();
   },30000);
 }
 for(const b of buttons)b.onclick=()=>{period=b.dataset.period;filter()};
 filterType.onchange=filter;
 $('refreshSports').onclick=()=>refresh(true);
 $('sports').onclick=()=>{
   sportMode=true;movieMode=listMode=false;q.value='';period='all';filterType.value='';
   render();filter();
 };
 document.addEventListener('visibilitychange',()=>{if(sportMode && !document.hidden){refresh();draw()}});
 return {sync,filter,back,refresh,get busy(){return busy}};
})();
