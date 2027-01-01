'use strict';

// Related titles, trailers and reviews can be in flight at the same time.
const fetchPage=(()=>{
 const requests=new Map();
 let sequence=0;
 bridge?.addEventListener('message',({data})=>{
   if(data.kind!=='supplement')return;
   requests.get(data.request)?.(data.html);
 });
 return (info,mode)=>{
   if(!bridge || !info.tmdb)return Promise.resolve('');
   return new Promise(resolve=>{
     const request=++sequence;
     const done=value=>{requests.delete(request);clearTimeout(timer);resolve(value)};
     const timer=setTimeout(()=>done(''),8500);
     requests.set(request,done);
     send('supplement',{mode,request,tmdb:info.tmdb,media:info.media});
   });
 };
})();

// Picks use catalogue data only. Opening a title never starts a playback search.
(()=>{
 const pane=$('extras'),body=$('extraBody'),links=$('extraLinks'),status=$('extraStatus');
 const cache=new Map();
 let version=0,previewing=false,pickVersion=0,pickGenre='',origin;
 async function choose(source,button){
   const revision=++pickVersion;
   const fromDialog=details.open;
   if(!fromDialog){origin=button;pickGenre=movieMode?genre.value:''}
   const recent=read('picks.v1',[]);
   const history=Array.isArray(recent)?recent:[];
   const anchor=detailItem;
   const page=movieMode;
   const loading=button.innerHTML;
   button.disabled=true;
   button.innerHTML=icon('shuffle')+'Picking…';
   let next;
   try{
     next=await source.surprise(pickGenre,history,list);
     if(!next && !source.feed(pickGenre)){
       const feed=await source.update(pickGenre);
       next=Catalogue.pick(feed.films,history,list);
     }
   }catch{}finally{
     button.innerHTML=loading;button.disabled=false;
   }
   if(revision!==pickVersion || current || external || sportMode || listMode || q.value ||
      page!==movieMode || (page && pickGenre!==genre.value) || details.open!==fromDialog ||
      detailItem!==anchor || pane.open || $('modal').open)return;
   if(!next){
     const message='No picks available. Try another genre or check your connection.';
     if(fromDialog)$('pickNote').textContent=message;
     else toast(message);
     return;
   }
   store('picks.v1',[next.id,...history.filter(id=>id!==next.id)].slice(0,60));
   $('pickNote').textContent=pickGenre?pickGenre+' pick':'';
   showDetails(next,origin,true,$('another'));
 }
 $('surprise').onclick=()=>choose(Math.random()<.5?catalogue:shows,$('surprise'));
 $('randomPick').onclick=()=>choose(selectedFeed,$('randomPick'));
 $('pickMovie').onclick=()=>choose(catalogue,$('pickMovie'));
 $('pickSeries').onclick=()=>choose(shows,$('pickSeries'));
 $('another').onclick=()=>choose(isSeries(detailItem)?shows:catalogue,$('another'));

 function element(tag,cls,copy){
   const el=document.createElement(tag);
   el.className=cls;
   el.textContent=copy;
   return el;
 }
 bridge?.addEventListener('message',event=>{
   const a=event.data;
   if(a.kind==='previewClosed'){
     previewing=false;
     status.textContent=a.message||'';
   }
 });
 function link(where,mode,label,info,videoId){
   const b=element('button',videoId?'clip':'textLink',label);
   b.dataset.mode=mode;
   if(videoId)b.insertAdjacentHTML('afterbegin',icon('play'));
   b.onclick=()=>{
     if(previewing)return;
     previewing=true;status.textContent='Opening…';
     send('preview',{mode,imdb:info.imdb,tmdb:info.tmdb,media:info.media,title:info.title,videoId});
   };
   where.append(b);
 }
 function parse(html,mode){
   // Keep the remote document inert. Only copy text and validated video IDs into our UI.
   const template=document.createElement('template');
   template.innerHTML=html;
   const doc=template.content;
   const text=el=>el?.textContent.replace(/\s+/g,' ').trim()||'';
   if(mode==='reviews'){
     return Array.from(doc.querySelectorAll('.review_container [data-object-id]')).map(row=>{
       const author=text(row.querySelector('h5 a'))||text(row.querySelector('h3 a')).replace(/^A review by /,'');
       const rating=text(row.querySelector('.rating'));
       const copy=text(row.querySelector('.teaser')).replace(/\s*read (?:the rest|more).*$/i,'');
       return {author:author.slice(0,80),rating:/^\d{1,3}%$/.test(rating)?rating:'',
         copy:copy.length>480?copy.slice(0,475)+'…':copy};
     }).filter(r=>r.author && r.copy).slice(0,10);
   }
   const rank=t=>/^official trailer$/i.test(t.name)?0:/official\b/i.test(t.name)?1:2;
   return Array.from(doc.querySelectorAll('.play_trailer[data-site="YouTube"]'))
     .map(a=>({id:a.dataset.id,name:(a.dataset.title||'Trailer').slice(0,110)}))
     .filter(t=>Catalogue.validVideo(t.id) && !/behind the scenes|featurette|interview|deleted scene/i.test(t.name))
     .sort((a,b)=>rank(a)-rank(b));
 }
 function showReviews(rows){
   for(const r of rows){
     const article=element('article','review','');
     const heading=element('h3','',r.author);
     if(r.rating)heading.append(element('span','',r.rating));
     article.append(heading,element('p','',r.copy));body.append(article);
   }
   if(!rows.length)body.append(element('p','noExtras','No review excerpts loaded. Try the review pages below.'));
 }
 function showTrailers(rows,info){
   const seen=new Set();
   for(const r of rows.concat((info.clips||[]).map(id=>({id,name:''})))){
     if(seen.size>=4 || !Catalogue.validVideo(r.id) || seen.has(r.id))continue;
     const title=r.name || (seen.size?'Alternate trailer':'Trailer');
     seen.add(r.id);
     link(body,'trailer',title,info,r.id);
   }
   if(!seen.size)body.append(element('p','noExtras','No trailer was listed. Search YouTube for the official trailer or browse IMDb videos.'));
 }
 async function open(item,mode){
   const imdb=item.id==='1408'?'tt0450385':item.id;
   if(!Catalogue.validId(imdb))return;
   clearTimeout(previewTimer);
   const token=++version;
   const series=isSeries(item),reviews=mode==='reviews';
   const title=item.title+' ('+item.year+')';
   const info={imdb,title,media:series?'tv':'movie',tmdb:item.tmdb,clips:item.clips};
   $('extraLabel').textContent=reviews?'Viewer reviews':'Trailers';
   $('extraTitle').textContent=title;
   body.replaceChildren(element('p','noExtras',reviews?'Looking up reviews…':'Looking up trailers…'));
   links.replaceChildren();
   status.textContent='';
   if(!reviews)link(links,'search','Search YouTube',info);
   link(links,reviews?'imdb':'videos',reviews?'IMDb reviews':'IMDb videos',info);
   pane.showModal();pane.scrollTop=0;body.scrollTop=0;
   $('closeExtras').focus({preventScroll:true});
   const live=()=>token===version && pane.open;
   if(!info.tmdb){
     const refs=await (series?shows:catalogue).links(imdb).catch(()=>null);
     if(!live())return;
     if(refs){Object.assign(item,refs);Object.assign(info,refs)}
   }
   if(reviews && info.tmdb)link(links,'reviews','All on TMDB',info);
   const key=imdb+mode;
   let rows=cache.get(key);
   if(!rows){
     const html=await fetchPage(info,mode);
     if(!live())return;
     rows=parse(html,mode);
     if(rows.length){
       if(cache.size>=40)cache.delete(cache.keys().next().value);
       cache.set(key,rows);
     }
   }
   body.replaceChildren();
   $('extraLabel').textContent=reviews?(rows.length?'Viewer reviews  /  TMDB':'Viewer reviews'):'Trailers  /  YouTube';
   if(reviews)showReviews(rows);
   else showTrailers(rows,info);
 }
 $('closeExtras').onclick=()=>pane.close();
 pane.onclick=e=>{
   const rect=pane.getBoundingClientRect();
   if(e.target===pane && (e.clientX<rect.left||e.clientX>rect.right||e.clientY<rect.top||e.clientY>rect.bottom))pane.close();
 };
 $('heroTrailer').onclick=()=>open(selected,'videos');
 $('heroReviews').onclick=()=>open(selected,'reviews');
 $('detailTrailer').onclick=()=>open(detailItem,'videos');
 $('detailReviews').onclick=()=>open(detailItem,'reviews');
})();
