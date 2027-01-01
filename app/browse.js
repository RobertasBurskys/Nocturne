'use strict';

const feedStorage=window.nocturneTest==='offline'?null:localStorage;
const catalogue=Catalogue.create(feedStorage);
const shows=Catalogue.create(feedStorage,undefined,Date.now,'series');
let selectedFeed=catalogue;
const isSeries=item=>item?.type==='series';
const activeFeed=()=>movieMode?selectedFeed:catalogue;
const feedKey=(name,feed)=>(feed===shows?'tv/':'movie/')+name;
const saveEntry=item=>{const {episodes,...saved}=item;store('saved.'+item.id,saved)};
const genre=$('genre'),sort=$('sort'),details=$('details');
let onlineResults=[],detailItem=null,returnTile=null,previewTimer,searchTimer,searchVersion=0;
const pendingDetails=new Map();
function hydrate(item){
 if((item.desc && (!isSeries(item)||item.episodes)) || !Catalogue.validId(item.id))return Promise.resolve(item);
 if(!pendingDetails.has(item.id)){
   const request=(isSeries(item)?shows:catalogue).details(item.id).catch(()=>null).finally(()=>pendingDetails.delete(item.id));
   pendingDetails.set(item.id,request);
 }
 return pendingDetails.get(item.id).then(full=>{
   if(full){
     Object.assign(item,full);
     if(list.includes(item.id))saveEntry(item);
   }
   return item;
 });
}
const loading=new Set(),failures=new Set();
const browseGenre=()=>movieMode?genre.value:'';
for(const label of Catalogue.genres)genre.add(new Option(label,label));

function catalogueSettings(){
 const feed=activeFeed().feed(browseGenre());
 const last=feed?'Last updated '+new Date(feed.at).toLocaleDateString()+'.':'The first catalogue download is pending.';
 dialog('Nocturne   /   Catalogue','Movies & TV',
   last+' Nocturne checks for updates every seven days when it opens. Extra pages and genres load when you request them.\n\nCinemeta receives searches and provides movies and TV details. Artwork loads from MetaHub. Playback availability is checked when you press Play.',
   [['Refresh now',()=>{
     loadFeed('','refresh',catalogue);loadFeed('','refresh',shows);
     if(browseGenre())loadFeed(browseGenre(),'refresh');
   },'refresh'],['Back',info,'back']]);
}
function openMovies(feed=catalogue){
 if(feed!==selectedFeed){genre.value='';sort.value='popular'}
 selectedFeed=feed;
 q.value='';listMode=false;movieMode=true;sportMode=false;onlineResults=[];
 render();scrollTo(0,0);loadFeed(genre.value);
}
$('movies').onclick=()=>openMovies();
$('shows').onclick=()=>openMovies(shows);
genre.onchange=()=>{render();scrollTo(0,0);loadFeed(genre.value)};
sort.onchange=()=>{render();scrollTo(0,0)};
$('more').onclick=()=>loadFeed(genre.value,'more');
$('retryFeed').onclick=()=>loadFeed(browseGenre(),'refresh');

function feedStatus(){
 const name=browseGenre(),feed=activeFeed().feed(name),key=feedKey(name,activeFeed()),busy=loading.has(key),failed=failures.has(key);
 const kind=activeFeed()===shows?'TV shows':'movies';
 const notice=$('feedNotice');
 notice.hidden=listMode || !!q.value || (!failed && (!busy || !!feed));
 notice.querySelector('span').textContent=failed
   ?feed?'Couldn’t update '+kind+'. Showing your saved catalogue.':'Couldn’t load '+kind+'. You can still search by title.'
   :'Loading '+kind+'…';
 $('retryFeed').hidden=!failed;
 $('more').hidden=!movieMode || !feed || feed.ended;
 $('more').disabled=busy;
 $('more').textContent=busy?'Loading…':'Load more '+kind;
}
async function loadFeed(name='',mode='auto',source=activeFeed()){
 const key=feedKey(name,source);
 if(loading.has(key) || window.nocturneTest==='offline')return;
 const previous=source.feed(name);
 loading.add(key);failures.delete(key);feedStatus();
 try{
   const feed=await source.update(name,mode);
   if(previous!==feed && (!movieMode || source===selectedFeed) && browseGenre()===name && !listMode && !q.value && !external && !current){
     const focus=document.activeElement;
     const next=mode==='more'?feed.films.find(f=>!previous.films.some(p=>p.id===f.id)):null;
     render();
     if(next && focus===$('more'))$('cards').querySelector('[data-id="'+next.id+'"]')?.focus();
   }
   if(feed.persisted===false)toast('Titles loaded. There wasn’t enough space to save this update.');
   else if(mode==='refresh')toast('Updated '+feed.films.length+' titles');
 }catch(error){
   failures.add(key);
   if(mode!=='auto')toast('Couldn’t update '+(source===shows?'TV shows':'movies')+'. Try again.');
 }finally{loading.delete(key);feedStatus()}
}

function restoreFocus(){
 const target=returnTile?.isConnected && returnTile.offsetWidth?returnTile:
   Array.from(document.querySelectorAll('[data-id]')).find(b=>b.dataset.id===selected?.id);
 (target || (movieMode?genre:$('watch'))).focus({preventScroll:true});
 returnTile=null;
}
function episodeChanged(){
 const row=chosenEpisode();
 $('episodeInfo').textContent=row?.description||'';
 $('detailPlay').disabled=!row;
 $('detailPlay').innerHTML=icon('play')+(row?'Play S'+row.season+' E'+row.number:'Play episode');
}
function chosenEpisode(){
 return detailItem?.episodes?.find(e=>e.season===+$('season').value && e.number===+$('episode').value);
}
function seasonChanged(){
 const rows=detailItem.episodes.filter(e=>e.season===+$('season').value);
 $('episode').replaceChildren(...rows.map(e=>new Option('E'+e.number+(e.title?' · '+e.title:''),e.number)));
 episodeChanged();
}
$('season').onchange=seasonChanged;
$('episode').onchange=episodeChanged;
function episodePicker(item,restoreEpisode){
 const series=isSeries(item);
 $('episodes').hidden=!series;
 $('detailPlay').disabled=series;
 $('detailPlay').innerHTML=icon('play')+(series?'Play episode':'Play');
 if(!series)return;
 const seasons=[...new Set((item.episodes||[]).map(e=>e.season))];
 $('season').parentElement.hidden=!seasons.length;
 if(!seasons.length){
   $('episodeInfo').textContent=item.episodes?'No released episodes are listed.':'Loading episodes…';
   return;
 }
 $('season').replaceChildren(...seasons.map(s=>new Option('Season '+s,s)));
 const last=restoreEpisode||read('episode.'+item.id,null);
 if(seasons.includes(last?.season))$('season').value=last.season;
 seasonChanged();
 if(chosenEpisode() && item.episodes.some(e=>e.season===last?.season && e.number===last?.number)){
   $('episode').value=last.number;episodeChanged();
 }
}
function detailCopy(item){
 $('detailTitle').textContent=item.title;
 $('detailMeta').textContent=[isSeries(item)?'TV series':'Movie',item.year,item.time,item.genre,item.score?'★ '+item.score.toFixed(1):''].filter(Boolean).join('   •   ');
 $('synopsis').textContent=item.desc || 'Looking up the synopsis…';
 const saved=list.includes(item.id);
 $('detailSave').innerHTML=icon(saved?'tick':'plus')+(saved?'On my list':'My list');
 $('detailSave').setAttribute('aria-pressed',String(saved));
}
async function showDetails(item,button,picking=false,focus=null,visit=null){
 clearTimeout(previewTimer);
 returnTile=button;detailItem=item;
 $('pickControls').hidden=!picking;
 if(!picking)$('pickNote').textContent='';
 $('pickMovie').setAttribute('aria-pressed',String(!isSeries(item)));
 $('pickSeries').setAttribute('aria-pressed',String(isSeries(item)));
 const artId=item.id==='1408'?'tt0450385':item.id;
 $('detailArt').style.backgroundImage='url("'+Catalogue.artwork(artId,'background','medium')+'"),url("'+Catalogue.artwork(artId,'background')+'")';
 detailCopy(item);episodePicker(item,visit?.episode);if(!details.open)details.showModal();details.scrollTop=0;
 const page=Related.start(item,visit);
 (focus || (isSeries(item)?$('dismiss'):$('detailPlay'))).focus({preventScroll:true});
 if(!item.desc || (isSeries(item) && !item.episodes)){
   await hydrate(item);
   if(!Related.current(page))return;
   detailCopy(item);episodePicker(item,visit?.episode);
   if(isSeries(item) && !item.episodes)$('episodeInfo').textContent='Episodes couldn’t load. Reopen this show to try again.';
   if(!item.desc)$('synopsis').textContent='A synopsis isn’t available for this film.';
 }
 Related.populate(page);
}
$('detailSave').onclick=()=>{toggleSaved(detailItem);detailCopy(detailItem)};
$('detailPlay').onclick=()=>{
 const film=detailItem,episode=chosenEpisode();
 if(isSeries(film)){
   if(!episode)return;
   store('episode.'+film.id,{season:episode.season,number:episode.number});
 }
 details.close();hero(film);play(episode);
};
$('dismiss').onclick=()=>details.close();
details.onclick=e=>{
 if(e.target!==details)return;
 const r=details.getBoundingClientRect();
 if(e.clientX<r.left || e.clientX>r.right || e.clientY<r.top || e.clientY>r.bottom)details.close();
};
details.onclose=()=>{
 if(details.open)return;
 Related.clear();
 detailItem=null;
 if(!external && !$('modal').open && !current)restoreFocus();
};

function tile(item,wide=false){
 const b=document.createElement('button');
 b.className='tile'+(wide?' wide':'');b.dataset.id=item.id;
 b.setAttribute('aria-label',item.title+' ('+item.year+'), details');
 b.innerHTML='<span class="picture"><img loading="lazy" decoding="async" alt=""></span><strong></strong><small></small>';
 const img=b.querySelector('img');
 img.onerror=()=>{
   if(!img.dataset.retried){
     img.dataset.retried='1';img.src=Catalogue.artwork(item.id,wide?'poster':'background');
   }else{img.hidden=true;b.querySelector('.picture').textContent=item.title}
 };
 img.src=Catalogue.artwork(item.id,wide?'background':'poster');
 b.querySelector('strong').textContent=item.title;
 b.querySelector('small').textContent=[isSeries(item)?'TV':null,item.year,item.genre?.split(' · ')[0],wide?item.time:''].filter(Boolean).join('  ·  ');
 if(wide){
   const preview=()=>{
     if(b.isConnected && !external && !current && !details.open && !$('modal').open && window.scrollY<innerHeight*.35)hero(item);
   };
   b.onfocus=preview;
   b.onpointerenter=()=>{clearTimeout(previewTimer);previewTimer=setTimeout(preview,350)};
   b.onpointerleave=()=>clearTimeout(previewTimer);
 }else if(!movieMode){
   b.onfocus=()=>{
     hero(item);
     if(!item.desc)hydrate(item).then(film=>{if(selected===film)hero(film)});
   };
 }
 b.onclick=()=>showDetails(item,b);
 return b;
}
function libraryCard(item){
 const b=document.createElement('button');
 b.className='card';b.title=item.id==='1408'?'1408 details':'Play '+item.title;b.dataset.id=item.id;
 b.innerHTML='<span class="poster"></span><span class="badge"></span><strong></strong><small></small>';
 const pic=b.querySelector('.poster');
 if(item.art){
   pic.style.backgroundImage='url("'+item.art+'")';
   if(item.id==='1408'){pic.style.backgroundPosition='right 57%';pic.style.backgroundSize='155% auto'}
 }else pic.style.backgroundImage='linear-gradient(140deg,#263944,#29383e,#0c1824)';
 b.querySelector('strong').textContent=item.title;
 b.querySelector('.badge').textContent=src(item)?'Local':'Web';
 b.querySelector('small').textContent=[item.year,item.genre,item.time].filter(Boolean).join('  ·  ');
 const ratio=read('ratio.'+item.id,0);
 if(ratio>0){const r=document.createElement('span');r.className='track';r.style.width=(ratio*100)+'%';b.append(r)}
 b.onfocus=()=>hero(item);b.onclick=()=>{returnTile=b;hero(item);if(item.id==='1408')showDetails(item,b);else play()};
 return b;
}

function rail(title,films,first=false,source=catalogue){
 if(!films.length)return;
 const section=document.createElement('section');
 section.className='row';
 section.innerHTML='<div class="railHead"><h2></h2><button class="see">See all</button><button class="prev">'+icon('chevron')+'</button><button class="nextRow">'+icon('chevron')+'</button></div><div class="rail"></div>';
 section.querySelector('h2').textContent=title;
 const strip=section.querySelector('.rail');
 const prev=section.querySelector('.prev'),next=section.querySelector('.nextRow');
 const see=section.querySelector('.see');
 see.hidden=!first;see.onclick=()=>{genre.value='';sort.value='popular';openMovies(source)};
 prev.setAttribute('aria-label','Previous '+title+' movies');next.setAttribute('aria-label','Next '+title+' movies');
 prev.onclick=()=>strip.scrollBy({left:-strip.clientWidth,behavior:'smooth'});
 next.onclick=()=>strip.scrollBy({left:strip.clientWidth,behavior:'smooth'});
 const edges=()=>{
   prev.disabled=strip.scrollLeft<2;
   next.disabled=strip.scrollLeft+strip.clientWidth>=strip.scrollWidth-2;
 };
 strip.onscroll=edges;
 strip.append(...films.map(f=>tile(f,true)));
 $('rails').append(section);
 requestAnimationFrame(edges);
}
function sorted(films,by){
 const copy=films.slice();
 if(by==='score')copy.sort((a,b)=>b.score-a.score);
 if(by==='date')copy.sort((a,b)=>(b.date||b.year).localeCompare(a.date||a.year));
 if(by==='title')copy.sort((a,b)=>a.title.localeCompare(b.title));
 return copy;
}
function renderRows(films,series){
 const previous=Array.from(document.querySelectorAll('.rail'),r=>r.scrollLeft);
 $('rails').replaceChildren();
 if(!films.length && !series.length)return;
 const popular=films.slice(0,18);
 const used=new Set(popular.map(f=>f.id));
 const rated=sorted(films.filter(f=>!used.has(f.id)&&f.score),'score').slice(0,18);
 rated.forEach(f=>used.add(f.id));
 const recent=sorted(films.filter(f=>!used.has(f.id)),'date').slice(0,18);
 rail('Popular movies',popular,true);rail('Popular TV shows',series.slice(0,18),true,shows);rail('Top rated movies',rated);rail('New releases',recent);
 document.querySelectorAll('.rail').forEach((r,i)=>r.scrollLeft=previous[i]||0);
}

function render(){
 clearTimeout(previewTimer);
 SportsView.sync();
 if(sportMode)return;
 const value=q.value.trim(),term=value.toLowerCase(),isHome=!movieMode && !listMode && !term;
 const feeds=[...catalogue.all(),...shows.all()],films=catalogue.feed()?.films||[];
 const all=Catalogue.unique([...items,...feeds,...onlineResults]);
 $('home').classList.toggle('active',isHome);$('list').classList.toggle('active',listMode);$('movies').classList.toggle('active',movieMode && selectedFeed===catalogue);
 $('shows').classList.toggle('active',movieMode && selectedFeed===shows);
 $('screen').classList.toggle('browsing',movieMode);
 $('hero').hidden=$('copy').hidden=movieMode;
 $('clear').hidden=!term;document.querySelector('kbd').hidden=!!term;
 $('filters').hidden=!movieMode;
 $('online').hidden=!term || listMode;
 $('add').hidden=!isHome;
 const pool=listMode?list.map(id=>all.find(x=>x.id===id)||read('saved.'+id,null)).filter(Boolean):all;
 const matches=x=>[x.title,x.year,x.genre].join(' ').toLowerCase().includes(term)||term===(x.title+' ('+x.year+')').toLowerCase();
 const exact=x=>[x.title,x.title+' '+x.year,x.title+' ('+x.year+')'].some(t=>t.toLowerCase()===term);
 view=movieMode?sorted(selectedFeed.feed(genre.value)?.films||[],sort.value):
   isHome?items.slice():pool.filter(matches).sort((a,b)=>Number(exact(b))-Number(exact(a)));
 if(term && !listMode){
   view=Catalogue.unique(view.concat(onlineResults)).sort((a,b)=>Number(exact(b))-Number(exact(a)));
   if(!view.some(exact)){
     const match=value.match(/^(.+?)\s+\(?((?:19|20)\d{2})\)?$/);
     custom={id:'query.'+term,title:match?match[1]:value,year:match?match[2]:'',genre:'Browser search',desc:'Look for this title on sites listed in the video directory. Availability will be checked when you press Play.'};
     view.push(custom);
   }
 }
 if(!movieMode){
   $('copy').querySelector('.actions').hidden=!view.length;
   if(!view.length){
     $('eyebrow').textContent='My list';$('film').textContent='Save a film';$('film').className='small';
     $('blurb').textContent='Select a film and choose My list to keep it here.';$('meta').replaceChildren();
   }else{
     const choice=view.find(v=>v.id===selected?.id)||view[0];
     hero(choice);
     if(Catalogue.validId(choice.id) && !choice.desc)hydrate(choice).then(film=>{
       if(selected===film){
         hero(film);
         if(!film.desc)$('blurb').textContent='A synopsis isn’t available for this film.';
       }
     });
   }
 }
 renderRows(isHome?films:[],isHome?shows.feed()?.films||[]:[]);
 $('heading').textContent=movieMode?(selectedFeed===shows?'TV Shows':'Movies'):term?'Search results':listMode?'My list':'Your library';
 $('count').textContent=movieMode?view.length.toLocaleString()+' loaded':'';
 $('cards').classList.toggle('posters',movieMode || view.some(x=>Catalogue.validId(x.id)));
 $('cards').replaceChildren(...view.map(item=>Catalogue.validId(item.id)?tile(item):libraryCard(item)));
 if(isHome){
   const b=document.createElement('button');b.className='card add';b.innerHTML=icon('folder')+'Open a video file';
   b.onclick=()=>send('files',{mode:'add'});$('cards').append(b);
 }
 feedStatus();
}

function lookup(delay=430){
 clearTimeout(searchTimer);
 const version=++searchVersion,query=q.value.trim(),status=$('online');
 if(!query || window.nocturneTest==='offline')return;
 status.disabled=true;status.textContent='Searching Cinemeta…';
 searchTimer=setTimeout(async()=>{
   const currentQuery=()=>version===searchVersion && q.value.trim()===query && !listMode && !movieMode && !sportMode;
   if(!currentQuery())return;
   try{
     const match=query.match(/^(.+?)\s+\(?((?:18|19|20)\d{2})\)?$/);
     const requests=await Promise.allSettled([catalogue,shows].map(source=>source.search(match?match[1]:query)));
     if(requests.every(r=>r.status==='rejected'))throw Error('Search failed');
     const results=requests.flatMap(r=>r.value||[]);
     if(!currentQuery())return;
     onlineResults=results.filter(m=>!match || m.year===match[2]);
     status.textContent=onlineResults.length?'Cinemeta':'No additional matches';
     if(!external && !current && !details.open && !$('modal').open){
       const focusedId=document.activeElement?.dataset.id;
       if(document.activeElement===q || document.activeElement===document.body || selected?.id?.startsWith('query.'))selected={};
       render();
       if(focusedId)Array.from($('cards').children).find(b=>b.dataset.id===focusedId)?.focus({preventScroll:true});
     }
   }catch{
     if(currentQuery()){status.disabled=false;status.textContent='Search failed · Retry'}
   }
 },delay);
}
$('online').onclick=()=>lookup(0);
addEventListener('scroll',()=>$('screen').classList.toggle('scrolled',scrollY>24),{passive:true});
render();
if(window.nocturneTest!=='offline'){
 loadFeed();loadFeed('','auto',shows);
}
