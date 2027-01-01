'use strict';

// The public TMDB list supplies cards, not playback URLs. Only resolve the IMDb
// identity for a card that the viewer has actually opened.
const SimilarTitles=((Catalogue)=>{
 const key=value=>String(value||'').toLowerCase().normalize('NFKD')
   .replace(/\p{Mark}/gu,'').replace(/[^\p{Letter}\p{Number}]+/gu,' ').trim();
 const ignored=new Set('after again against before between about being becomes become discovers during first finds their every where which while world young under takes through years story these there other still lives those would whose'.split(' '));
 const words=(value,length)=>new Set(key(value).split(' ').filter(w=>w.length>=length && !ignored.has(w)));
 const overlap=(a,b)=>[...a].filter(v=>b.has(v)).length;
 function features(item){
   const tags=item.id==='1408'?['Horror','Thriller','Mystery']:(item.genre||'').split(' · ').filter(Boolean);
   return {genres:new Set(tags),lead:tags[0],title:words(item.title,4),plot:words(item.desc,5)};
 }
 function local(seed,pool){
   const ref=features(seed);
   return Catalogue.unique(pool).filter(f=>Catalogue.validId(f.id) && f.id!==seed.id &&
     !(seed.tmdb && seed.tmdb===f.tmdb && (seed.type||'movie')===f.type)).map(f=>{
       const other=features(f);
       const shared=overlap(ref.genres,other.genres),title=overlap(ref.title,other.title);
       if(!shared && !title)return null;
       const plot=overlap(ref.plot,other.plot);
       const score=title*6+shared*3+(ref.lead && ref.lead===other.lead?2:0)+Math.min(plot,4)*2+
         (f.score||0)/10+1/(1+Math.abs(Number(seed.year)-Number(f.year))/10);
       return {f,score};
     }).filter(Boolean).sort((a,b)=>b.score-a.score).slice(0,14).map(row=>row.f);
 }
 function candidate(seed,href,title,date,src){
   const match=/^\/(movie|tv)\/([1-9]\d{0,9})(?:-[^/?#]+)?\/?$/.exec(href);
   if(!match || !title || title.length>100 || /[\u0000-\u001f]/.test(title))return null;
   const type=match[1]==='tv'?'series':'movie',tmdb=match[2];
   if(type!==(seed.type||'movie') || tmdb===seed.tmdb)return null;
   const year=date.match(/\b\d{4}\b/)?.[0]||'';
   if(year && (+year<1800 || +year>new Date().getFullYear()))return null;
   const file=/^https:\/\/(?:media\.themoviedb\.org|image\.tmdb\.org)\/t\/p\/w\d+(?:_and_h\d+_face)?\/([\w-]+\.(?:jpg|webp|png))$/.exec(src);
   const image=file?'https://image.tmdb.org/t/p/w500_and_h282_face/'+file[1]:'';
   return {type,tmdb,title,year,image};
 }
 function matchSearch(card,results){
   const exact=results.filter(r=>r.type===card.type && r.tmdb===card.tmdb);
   if(exact.length===1)return exact[0];
   const matches=results.filter(r=>r.type===card.type && !r.tmdb && card.year && r.year===card.year && key(r.title)===key(card.title));
   return matches.length===1?matches[0]:null;
 }
 return {local,candidate,matchSearch};
})(typeof module==='undefined'?Catalogue:require('./catalogue.js'));
if(typeof module!=='undefined')module.exports=SimilarTitles;

const Related=typeof document==='undefined'?null:(()=>{
 const section=$('related'),strip=$('relatedCards'),note=$('relatedNote');
 const tabs=Array.from($('relatedTypes').children);
 const cache=new Map();
 const service=type=>type==='series'?shows:catalogue;
 const media=type=>type==='series'?'tv':'movie';
 const current=page=>details.open && page===active;
 let active;
 function parse(html,item){
   const template=document.createElement('template');
   template.innerHTML=html;
   const cards=new Map();
   for(const row of template.content.querySelectorAll('#recommendation_scroller .mini_card')){
     const a=row.querySelector('a.title');
     if(!a)continue;
     const card=SimilarTitles.candidate(item,a.getAttribute('href'),a.textContent.trim(),
       row.querySelector('.release_date')?.textContent||'',row.querySelector('img')?.getAttribute('src')||'');
     if(card && !cards.has(card.tmdb))cards.set(card.tmdb,card);
   }
   return [...cards.values()].slice(0,20);
 }
 async function matches(item){
   const type=item.type||'movie';
   if(!item.tmdb){
     const refs=await service(type).links(item.id).catch(()=>null);
     if(!refs?.tmdb)return [];
     Object.assign(item,refs);
   }
   const key=type+item.tmdb;
   if(cache.has(key))return cache.get(key);
   const pending=fetchPage({media:media(type),tmdb:item.tmdb},'similar').then(html=>parse(html,item)).catch(()=>[]);
   if(cache.size>=50)cache.delete(cache.keys().next().value);
   cache.set(key,pending);
   const rows=await pending;
   if(!rows.length)cache.delete(key);
   return rows;
 }
 async function resolve(card){
   if(card.id)return card;
   if(card.type==='movie' && card.tmdb===items[0].tmdb)return items[0];
   const source=service(card.type);
   const known=source.all().find(f=>f.tmdb===card.tmdb);
   if(known)return known;
   const id=await fetchPage({media:media(card.type),tmdb:card.tmdb},'identity');
   if(Catalogue.validId(id))return {id,title:card.title,year:card.year,tmdb:card.tmdb,type:card.type};
   const results=await source.search(card.title).catch(()=>[]);
   return SimilarTitles.matchSearch(card,results);
 }
 async function follow(page,card,index,button){
   if(page.busy)return;
   page.busy=true;
   button.setAttribute('aria-busy','true');
   note.textContent='';
   const next=await resolve(card).catch(()=>null);
   page.busy=false;button.removeAttribute('aria-busy');
   if(!current(page))return;
   if(!next || next.id===page.item.id){
     note.textContent='Couldn’t match this title. Try again or choose another.';
     return;
   }
   if($('extras').open){note.textContent='';return}
   page.index=index;page.left=strip.scrollLeft;page.top=details.scrollTop;
   page.episode=chosenEpisode();page.pick=!$('pickControls').hidden;page.pickNote=$('pickNote').textContent;
   showDetails(next,returnTile,false,$('relatedBack'),{previous:page});
 }
 function makeCard(page,card,index){
   const b=document.createElement('button');
   b.className='tile wide';b.title=card.title;
   if(card.tmdb)b.dataset.tmdb=card.tmdb;
   b.innerHTML='<span class="picture"></span><strong></strong><small></small>';
   const art=b.firstChild,img=document.createElement('img');
   img.alt='';img.loading='lazy';img.decoding='async';
   img.onerror=()=>{
     if(card.id && !img.dataset.retried){
       img.dataset.retried='1';img.src=Catalogue.artwork(card.id,'poster');
     }else art.textContent=card.title;
   };
   const src=card.image||Catalogue.artwork(card.id,'background');
   if(src){img.src=src;art.append(img)}else art.textContent=card.title;
   b.querySelector('strong').textContent=card.title;
   b.querySelector('small').textContent=[card.year,card.genre?.split(' · ')[0]].filter(Boolean).join('  ·  ');
   b.onclick=()=>follow(page,card,index,b);
   return b;
 }
 function edges(){
   $('relatedPrev').disabled=strip.scrollLeft<=2;
   $('relatedNext').disabled=strip.scrollLeft+strip.clientWidth>=strip.scrollWidth-2;
 }
 function render(page,restore=false){
   const cards=page.rows[page.type];
   for(const tab of tabs)tab.setAttribute('aria-pressed',String(tab.dataset.type===page.type));
   $('relatedTypes').hidden=!page.rows.movie.length || !page.rows.series.length;
   note.textContent='';
   strip.replaceChildren(...cards.map((card,i)=>makeCard(page,card,i)));
   strip.scrollLeft=restore?page.left:0;
   if(restore){
     details.scrollTop=page.top;
     strip.children[page.index]?.focus({preventScroll:true});
   }
   edges();
 }
 function start(item,visit){
   const page=active=visit||{};
   page.item=item;
   $('relatedBack').hidden=!page.previous;
   if(page.previous)$('relatedBack').title='Back to '+page.previous.item.title;
   section.hidden=false;
   $('relatedTypes').hidden=true;
   strip.replaceChildren();edges();
   note.textContent='Finding similar titles…';
   return page;
 }
 async function populate(page){
   if(page.rows){render(page,true);return}
   const item=page.item,type=item.type||'movie',other=type==='movie'?'series':'movie';
   const rows=await matches(item);
   if(!current(page))return;
   page.rows={
     [type]:rows.length?rows:SimilarTitles.local(item,service(type).all()),
     [other]:SimilarTitles.local(item,service(other).all())
   };
   page.type=page.rows[type].length?type:other;
   if(!page.rows[page.type].length){
     section.hidden=true;return;
   }
   render(page);
 }
 function back(){
   const prior=active?.previous;
   if(!prior){details.close();return}
   $('pickNote').textContent=prior.pickNote;
   showDetails(prior.item,returnTile,prior.pick,null,prior);
 }
 $('relatedBack').onclick=back;
 for(const tab of tabs)tab.onclick=()=>{
   if(!active?.rows || active.busy || active.type===tab.dataset.type)return;
   active.type=tab.dataset.type;render(active);
 };
 strip.onscroll=edges;
 new ResizeObserver(edges).observe(strip);
 for(const [id,step] of [['relatedPrev',-1],['relatedNext',1]]){
   $(id).onclick=()=>strip.scrollBy({left:step*strip.clientWidth*.88,behavior:'smooth'});
 }
 return {start,populate,current,back,clear(){active=null;strip.replaceChildren()}};
})();
