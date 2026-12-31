'use strict';
const $=s=>document.getElementById(s);
const icon=s=>'<svg aria-hidden="true"><use href="#'+s+'"/></svg>';
const bridge=window.chrome?.webview;
const send=(op,data={})=>bridge?.postMessage({op,...data});
const read=(key,fallback)=>{try{return JSON.parse(localStorage.getItem(key))??fallback}catch{return fallback}};
const store=(key,value)=>{try{localStorage.setItem(key,JSON.stringify(value))}catch{}};
const model=window.LocalAgent;
const items=[
 {id:'1408',title:'1408',year:'2007',genre:'Psychological horror',time:'1h 52m',rating:'15',art:'hotel.png',desc:'A sceptical writer checks into a New York hotel room with a deadly reputation. By morning, he may believe in ghosts.'},
 {id:'umbra',title:'Umbra',year:'',genre:'Silent short',time:'16 sec',art:'umbra.jpg',src:'umbra.mp4',desc:'A moon crosses a distant star. For a few seconds, all that remains is a thin ring of light.'},
 ...read('files',[])
];
let list=read('list',[]),linked=read('1408file',''),selected=items[0],listMode=false,view=items,
 lastFocus,toastTimer,videoTimer,current=null,custom=null,external=false;
const q=$('query'), video=$('video');
function toast(message){$('toast').textContent=message;$('toast').hidden=false;clearTimeout(toastTimer);toastTimer=setTimeout(()=>$('toast').hidden=true,2600);}
function dialog(tag,heading,body,choices,foot='Esc to go back'){
 const d=$('modal');
 if(!d.open)lastFocus=document.activeElement;
 $('tag').textContent=tag;$('heading2').textContent=heading;$('body').textContent=body;$('foot').textContent=foot;
 $('choices').replaceChildren();
 for(const [label,go,symbol,chosen] of choices){
  const b=document.createElement('button'); if(symbol)b.innerHTML=icon(symbol);
  b.append(document.createTextNode(label));if(chosen)b.className='chosen';
  b.onclick=()=>{d.close();lastFocus?.focus?.({preventScroll:true});if(go)go()};$('choices').append(b);
 }
 if(!d.open)d.showModal();
 $('choices').querySelector('button')?.focus();
}
function info(){
 dialog('Nocturne   /   Windows','Playback settings',
 'A small model ranks search and playback controls on this PC. Streaming and web searches use the internet.\n\nArrows move focus. Enter selects. Esc goes back. On a site, F7 skips and F8 shows controls.',
 [['Check live directory',directoryTest,'web'],['Playback source',sourcePanel,'web'],['Add video files',()=>send('files',{mode:'add'}),'folder'],['Close',null,'x']],
 'v0.2   ·   '+(model?.info?.parameters||0)+' learned weights   ·   No AI service');
}
function directoryTest(){
 if(external||current)return;
 external=true;$('progress').hidden=false;$('loadingFilm').textContent='Connection check';
 $('progress').querySelector('.eyebrow').textContent='Live directory';
 $('message').textContent='Checking FMHY';$('address').textContent='fmhy.net';
 $('manual').hidden=$('next').hidden=true;$('cancel').focus();send('check');
}
function sourcePanel(){
 if(selected.id==='1408'){
  dialog('1408','Playback source','Browser mode searches sites from FMHY’s Stream Aggregators section. Their catalogues and permissions vary. Use sources you have permission to watch.',
  [['FMHY browser search',()=>{linked='';store('1408file',null);render();toast('Browser search selected')},'web',!linked],
   [linked?'Replace linked file':'Link your own video',()=>send('files',{mode:'link'}),'folder',!!linked],['Back',null,'back']]);
 }else if(selected.src){
  const c=[['Play fullscreen',play,'play']];
  if(selected.id!=='umbra')c.push(['Remove from library',()=>{let i=items.indexOf(selected);if(i>1){items.splice(i,1);store('files',items.slice(2));list=list.filter(id=>id!==selected.id);store('list',list);home();toast('Removed from library. Your file is unchanged.')}},'x']);
  c.push(['Back',null,'back']);
  dialog('On this device',selected.title,'Local playback uses the original file on this PC.',c);
 }else dialog('Online search',selected.title,'Nocturne will look for this title on up to five sites in FMHY’s video directory. Site availability varies.',[['Play',play,'play'],['Back',null,'back']]);
}
function src(item){return item.id==='1408'?linked:item.src}
function home(){
 q.value='';listMode=false;selected=items[0];render();scrollTo(0,0);
}
function updateList(){
 const saved=list.includes(selected.id);
 $('save').innerHTML=icon(saved?'tick':'plus')+(saved?'On my list':'My list');
 $('save').setAttribute('aria-pressed',String(saved));
}
function hero(item){
 selected=item;
 const local=src(item);
 $('image').style.backgroundImage=item.art?'url("'+item.art+'")':'radial-gradient(ellipse at 78% 49%,#28474e,#131c25 42%,#080c12 74%)';
 $('eyebrow').textContent=q.value?'Search result':listMode?'My list':item.id==='1408'?'Featured film':item.id==='umbra'?'Original short':'On this PC';
 $('film').textContent=item.title;$('film').className=item.title.length>6?'small':'';
 $('meta').replaceChildren();
 [item.year,item.genre,item.time,item.rating].filter(Boolean).forEach((s,i)=>{
   if(i)$('meta').append(document.createElement('i'));
   const tag=document.createElement(s===item.rating?'b':'span');tag.textContent=s;$('meta').append(tag);
 });
 $('blurb').textContent=item.desc;
 $('watch').querySelector('span').textContent=read('resume.'+item.id,0)>2?'Resume':'Play';
 $('source').innerHTML=icon(local?'folder':'web');
 $('source').title=local?'Local playback options':'Browser playback via FMHY';
 updateList();
}
function render(){
 const value=q.value.trim(),term=value.toLowerCase();
 $('home').classList.toggle('active',!listMode);$('list').classList.toggle('active',listMode);
 $('clear').hidden=!term;document.querySelector('kbd').hidden=!!term;
 const pool=listMode?list.map(id=>items.find(x=>x.id===id)||read('saved.'+id,null)).filter(Boolean):items;
 view=pool.filter(x=>[x.title,x.year,x.genre].join(' ').toLowerCase().includes(term)||term===(x.title+' ('+x.year+')').toLowerCase());
 if(term && !listMode && !view.some(v=>v.title.toLowerCase()===term||term===(v.title+' ('+v.year+')').toLowerCase()||term===(v.title+' '+v.year).toLowerCase())){
    const match=value.match(/^(.+?)\s+\(?((?:19|20)\d{2})\)?$/);
    custom={id:'query.'+term,title:match?match[1]:value,year:match?match[2]:'',genre:'Browser search',desc:'Look for this title on sites listed in the video directory. Availability will be checked when you press Play.'};
    view.push(custom);
 }
 if(!view.length){
  $('eyebrow').textContent='My list';$('film').textContent=term?'No results':'Save a film';$('film').className='small';
  $('blurb').textContent=term?'No saved films match this search.':'Select a film on Home and choose My list to keep it here.';
  $('meta').replaceChildren();$('copy').querySelector('.actions').hidden=true;
 }else{
  $('copy').querySelector('.actions').hidden=false;hero(view.find(v=>v.id===selected.id)||view[0]);
 }
 $('heading').textContent=term?'Search results':listMode?'My list':'Your library';
 $('cards').replaceChildren();
 for(const item of view){
  const b=document.createElement('button');b.className='card';b.title='Play '+item.title;
  b.innerHTML='<span class="poster"></span><span class="badge"></span><strong></strong><small></small>';
  const pic=b.querySelector('.poster');
  if(item.art){pic.style.backgroundImage='url("'+item.art+'")';if(item.id==='1408'){pic.style.backgroundPosition='right 57%';pic.style.backgroundSize='155% auto'}}
  else pic.style.backgroundImage='linear-gradient(140deg,#263944,#29383e,#0c1824)';
  b.querySelector('strong').textContent=item.title;
  b.querySelector('.badge').textContent=src(item)?'Local':'Web';
  b.querySelector('small').textContent=[item.year,item.genre,item.time].filter(Boolean).join('  ·  ');
  const ratio=read('ratio.'+item.id,0);
  if(ratio>0){const r=document.createElement('span');r.className='track';r.style.width=(ratio*100)+'%';b.append(r)}
  b.onfocus=()=>hero(item);b.onclick=()=>{hero(item);play()};
  $('cards').append(b);
 }
 if(!listMode&&!term){
   let b=document.createElement('button');b.className='card add';b.innerHTML=icon('folder')+'Open a video file';b.onclick=() =>send('files',{mode:'add'});$('cards').append(b);
 }
}
$('save').onclick=()=>{
 const saved=list.includes(selected.id);
 list=saved?list.filter(id=>id!==selected.id):[selected.id,...list];
 if(selected.id.startsWith('query.'))store('saved.'+selected.id,saved?null:selected);
 store('list',list);render();toast(saved?'Removed from My list':'Saved to My list');
};
$('home').onclick=home;$('list').onclick=()=>{listMode=true;q.value='';render()};
$('clear').onclick=()=>{q.value='';q.focus();render()};
$('add').onclick=()=>send('files',{mode:'add'});
$('settings').onclick=info;$('source').onclick=sourcePanel;
q.oninput=()=>{listMode=false;selected={};render()};
$('watch').onclick=play;
function play(){
 if(current||external||!selected.title)return;
 if(src(selected)){
   current=selected; $('cinema').hidden=false;send('expand');
   video.src=src(current);video.focus();video.play().catch(e=>{
     if(e.name==='NotAllowedError')showControls();
   });showControls();return;
 }
 if(!read('understood.v1',false)){
    dialog('First use','Start browser playback?',
    'Nocturne will read FMHY’s directory and try up to five independent sites. Those sites receive your search and IP address. The local model only chooses page controls.\n\nOnly play content you have permission to watch. Don’t enter personal or payment details on unfamiliar sites.',
    [['Continue',()=>{store('understood.v1',true);play()},'play'],['Cancel',null,'back']],'No AI account   ·   Isolated browser session');return;
 }
 external=true;$('progress').hidden=false;$('loadingFilm').textContent=selected.title;
 $('progress').querySelector('.eyebrow').textContent='Browser playback';
 $('message').textContent='Opening private browser';$('address').textContent='FMHY video directory';
 $('manual').hidden=$('next').hidden=true;$('cancel').focus();
 send('open',{title:selected.title,year:selected.year});
}
let countdown;
function showDeadline(a){
 clearInterval(countdown);
 const note=$('searchNote');
 note.textContent='Esc returns home';
 if(!a.player || a.attempt>=a.total)return;
 const deadline=Date.now()+a.remaining*1000;
 const tick=()=>{
   const seconds=Math.ceil((deadline-Date.now())/1000);
   note.textContent=seconds>0?'Trying the next site in '+seconds+'s if playback stalls':'Checking playback…';
   if(seconds<=0)clearInterval(countdown);
 };
 tick();countdown=setInterval(tick,1000);
}
function closeProgress(){clearInterval(countdown);external=false;$('progress').hidden=true;$('watch').focus({preventScroll:true})}
$('cancel').onclick=()=>{send('close');closeProgress()};
$('manual').onclick=()=>send('view');$('next').onclick=()=>send('skip');
function showControls(){
 clearTimeout(videoTimer);$('cinema').classList.remove('quiet');
 videoTimer=setTimeout(()=>{if(!video.paused)$('cinema').classList.add('quiet')},2350);
}
function remember(done=false){
 if(!current||!isFinite(video.duration))return;
 const clean=done || video.duration-video.currentTime<1.5 || video.currentTime<2;
 store('resume.'+current.id,clean?0:video.currentTime);store('ratio.'+current.id,clean?0:video.currentTime/video.duration);
}
function stop(done=false){
 if(!current)return;remember(done);current=null;video.pause();video.removeAttribute('src');video.load();
 $('cinema').hidden=true;send('shrink');render();$('watch').focus({preventScroll:true});
}
video.onloadedmetadata=()=>{if(current){let t=read('resume.'+current.id,0);if(t>2&&t<video.duration-1)video.currentTime=t}};
video.ontimeupdate=()=>remember();video.onended=()=>stop(true);video.onpause=showControls;
video.onplay=showControls;$('cinema').onmousemove=showControls;$('exit').onclick=()=>stop();
video.onerror=()=>{if(!current)return;stop();dialog('Playback','This file could not be played','Make sure it still exists and uses a supported video format. Try an H.264 MP4 or WebM file.',[['Choose another file',()=>send('files',{mode:selected.id==='1408'?'link':'add'}),'folder'],['Back',null,'back']])};
bridge?.addEventListener('message',event=>{
 const a=event.data;
 if(a.kind==='connection'){
   closeProgress();dialog('Live directory','Connected to FMHY','Found '+a.count+' sites to try. No film title was sent. Playback depends on each site.',[['Back to library',null,'back']]);return;
 }
 if(a.kind==='progress'){
  showDeadline(a);
  $('message').textContent=a.message;$('address').textContent=(a.attempt?'Site '+a.attempt+' of '+a.total+'   ·   ':'')+a.site;
  $('manual').hidden=!a.attempt;$('next').hidden=!a.attempt||a.attempt===a.total;
 }else if(a.kind==='error'){
   closeProgress();
   if(a.diagnostic)dialog('Live directory','Connection failed',a.message,[['Check again',directoryTest,'web'],['Back',null,'back']]);
   else dialog('Browser playback','Couldn’t start playback',a.message,[['Try again',play,'play'],['Playback source',sourcePanel,'setting'],['Back',null,'back']]);
 }else if(a.kind==='closed')closeProgress();
 else if(a.kind==='files' && a.items.length){
   if(a.mode==='link'){linked=a.items[0].src;store('1408file',linked);home();toast('Local file linked to 1408');}
   else {
     for(const f of a.items){
       if(items.some(i=>i.src===f.src))continue;
       const name=f.name.replace(/[._]/g,' ');
       if(/^1408(?:\s|\(|$)/.test(name)&&!linked){linked=f.src;store('1408file',linked);continue}
       items.push({id:'file.'+Date.now()+'.'+items.length,title:name,src:f.src,genre:'Local file',desc:'Play this video from your computer.'});
     }
     store('files',items.slice(2));home();selected=items.find(i=>i.src===a.items[0].src)||items[0];render();$('watch').focus();
   }
 }
});
function move(key){
 const scope=$('modal').open?$('modal'):external?$('progress'):$('screen');
 let els=Array.from(scope.querySelectorAll('button,input')).filter(e=>e.offsetWidth&&e.offsetHeight&&!e.disabled);
 const now=document.activeElement;
 if(!els.includes(now)){(els.includes($('watch'))?$('watch'):els[0])?.focus();return}
 const rect=e=>{const r=e.getBoundingClientRect();return [r.left+r.width/2,r.top+r.height/2]};
 const [x,y]=rect(now), horizontal=/Left|Right/.test(key),sign=/Left|Up/.test(key)?-1:1;
 const options=els.map(e=>{const [a,b]=rect(e);const d=horizontal?a-x:b-y,t=horizontal?b-y:a-x;return {e,score:d*sign>8?Math.hypot(d,t*2):Infinity}}).sort((u,v)=>u.score-v.score);
 if(isFinite(options[0]?.score))options[0].e.focus();
}
document.addEventListener('keydown',e=>{
 const k=e.key;
 if(current){
   if(k==='Escape'||k==='Backspace'||k==='BrowserBack')stop();
   else if(['Enter',' ','MediaPlayPause'].includes(k))video.paused?video.play():video.pause();
   else if(k==='ArrowLeft'||k==='ArrowRight')video.currentTime=Math.max(0,Math.min(video.duration,video.currentTime+(k==='ArrowLeft'?-10:10)));
   else if(k==='ArrowUp'||k==='ArrowDown')video.volume=Math.min(1,Math.max(0,video.volume+(k==='ArrowUp'?.1:-.1)));
   else if(k.toLowerCase()==='m')video.muted=!video.muted;else return;
   e.preventDefault();showControls();return;
 }
 if(k==='Escape'||k==='BrowserBack'||(k==='Backspace'&&e.target!==q)){
  e.preventDefault(); if($('modal').open)$('modal').close();else if(external)$('cancel').click();else{home();$('watch').focus()}return;
 }
 if(k.startsWith('Arrow')){
   if(e.target===q && /Left|Right/.test(k) && q.value)return;e.preventDefault();move(k);return;
 }
 if($('modal').open||external)return;
 if(k==='Enter' && (e.target===q||e.target===document.body)){e.preventDefault();play();return}
 if((k==='/'&&e.target!==q)||(e.ctrlKey&&k.toLowerCase()==='k')){e.preventDefault();q.focus();q.select();return}
 if(e.target!==q && k.length===1 && /[A-Za-z0-9]/.test(k)&&!e.ctrlKey&&!e.altKey&&!e.metaKey){
   e.preventDefault();q.focus();q.value=k;q.oninput();
 }
},true);
render();
