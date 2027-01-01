'use strict';

// Catalogue entries contain display text and IDs. Playback still starts from a title and year.
const Catalogue=(()=>{
  const week=7*24*60*60*1000;
  const genres=['Action','Adventure','Animation','Biography','Comedy','Crime','Documentary','Drama','Family','Fantasy','History','Horror','Mystery','Romance','Sci-Fi','Sport','Thriller','War','Western'];
  const clean=(s,n)=>typeof s==='string'?s.replace(/\s+/g,' ').trim().slice(0,n):'';
  const validId=id=>typeof id==='string' && /^tt\d{7,10}$/.test(id);
  const validVideo=id=>typeof id==='string' && /^[\w-]{11}$/.test(id);
  function references(m){
    const tmdb=String(m.moviedb_id||m.tmdb||'');
    const clips=[...(Array.isArray(m.trailers)?m.trailers:[]).filter(t=>t?.type==='Trailer').map(t=>t.source),
      ...(Array.isArray(m.trailerStreams)?m.trailerStreams:[]).map(t=>t?.ytId),...(Array.isArray(m.clips)?m.clips:[])];
    return {tmdb:/^[1-9]\d{0,9}$/.test(tmdb)?tmdb:'',clips:[...new Set(clips.filter(validVideo))].slice(0,5)};
  }
  function pick(pool,recent=[],saved=[]){
    if(!pool.length)return null;
    const fresh=pool.filter(f=>!recent.includes(f.id));
    const unsaved=fresh.filter(f=>!saved.includes(f.id));
    const options=unsaved.length?unsaved:fresh.length?fresh:pool.filter(f=>f.id!==recent[0]);
    return options.length?options[Math.floor(Math.random()*options.length)]:pool[0];
  }
  function artwork(id,kind='poster',size='small'){
    if(!validId(id))return '';
    return 'https://images.metahub.space/'+kind+'/'+size+'/'+id+'/img';
  }
  function movie(m){
    if(!m || !['movie','series'].includes(m.type) || !validId(m.id) || m.adult===true)return null;
    const title=clean(m.name,101);
    const year=String(m.year||m.releaseInfo||'').match(/^(?:18|19|20)\d{2}/)?.[0];
    if(!year || !title || title.length>100 || +year>new Date().getFullYear() || Date.parse(m.released)>Date.now())return null;
    if(m.id==='tt0450385' || (title==='1408' && year==='2007'))return null;
    const values=m.genres||m.genre;
    if(Array.isArray(values) && values.includes('Adult'))return null;
    const tags=Array.isArray(values)?values.filter(g=>genres.includes(g)).slice(0,4):[];
    const minutes=parseInt(m.runtime,10);
    const time=minutes>0 && minutes<1000?(minutes>=60?Math.floor(minutes/60)+'h ':'')+(minutes%60?minutes%60+'m':''):'';
    const score=Number(m.imdbRating);
    return {id:m.id,type:m.type,title,year,genre:tags.join(' · '),time:time.trim(),score:score>0 && score<=10?score:0,
      desc:clean(m.description,1600),date:clean(m.released,10),...references(m)};
  }
  function unique(films){
    const seen=new Set();
    return films.filter(m=>m && !seen.has(m.id) && seen.add(m.id));
  }
  async function request(path){
    const response=await fetch('https://v3-cinemeta.strem.io/'+path+'.json',{
      signal:AbortSignal.timeout(12000),credentials:'omit',referrerPolicy:'no-referrer',cache:'no-store'
    });
    if(!response.ok)throw Error('Movie service unavailable');
    return response.json();
  }
  function create(storage,get=request,now=Date.now,type='movie'){
    const key='nocturne.catalogue.v1.'+type;
    const normalize=record=>record?.type===type?movie(record):null;
    const pending=new Map();
    let cache={};
    try {
      const saved=JSON.parse(storage?.getItem(key) || '{}');
      for(const name of ['',...genres]){
        const feed=saved?.[name];
        if(!Number.isFinite(feed?.at) || !Number.isInteger(feed.next) || !Array.isArray(feed.films))continue;
        const films=feed.films.filter(m=>validId(m?.id) && typeof m.title==='string' && typeof m.desc==='string')
          .map(m=>({id:m.id,type,title:m.title,year:m.year,genre:m.genre,time:m.time,score:m.score,
            desc:m.desc,date:m.date,...references(m)}));
        if(films.length)cache[name]={...feed,films};
      }
    } catch {}
    function persist(){
      // Reserve space for the watchlist and local file paths. Deep pages stay in memory.
      const saved={};
      let budget=1400000;
      const ordered=Object.keys(cache).sort((a,b)=>!a?-1:!b?1:cache[b].at-cache[a].at);
      for(const name of ordered){
        let feed=cache[name];
        let size=JSON.stringify(feed).length;
        if(!name && size>budget){
          feed={...feed,films:feed.films.slice(0,150),ended:false,next:150};
          size=JSON.stringify(feed).length;
        }
        if(size>budget)continue;
        budget-=size;saved[name]=feed;
      }
      try{storage.setItem(key,JSON.stringify(saved));return true}
      catch{return false}
    }
    async function page(name,skip){
      const options=[];
      if(name)options.push('genre='+encodeURIComponent(name));
      if(skip)options.push('skip='+skip);
      const data=await get('catalog/'+type+'/top'+(options.length?'/'+options.join('&'):''));
      if(!Array.isArray(data?.metas))throw Error('Invalid movie list');
      return {films:unique(data.metas.map(normalize)).filter(m=>m.desc),ended:data.metas.length===0};
    }
    async function update(name='',mode='auto'){
      if(name && !genres.includes(name))throw Error('Unknown genre');
      if(pending.has(name))return pending.get(name);
      const previous=cache[name],age=now()-previous?.at;
      if(mode==='auto' && age>=0 && age<week)return previous;
      const more=mode==='more' && !!previous;
      const job=(async()=>{
        const start=more?previous.next:0;
        const pages=await Promise.allSettled((!name && !more?[0,50,100]:[start]).map(n=>page(name,n)));
        let next=start,films=more?[...previous.films]:[],ended=false;
        for(const result of pages){
          if(result.status==='rejected'){
            if(!previous && films.length)break;
            throw result.reason;
          }
          const before=films.length;
          films=unique(films.concat(result.value.films));
          next+=50;
          ended=result.value.ended || films.length===before;
          if(ended)break;
        }
        if(!films.length)throw Error('No films received');
        const feed={at:more?previous.at:now(),films,next,ended};
        cache[name]=feed;
        feed.persisted=persist();
        return feed;
      })();
      pending.set(name,job);
      try{return await job}finally{pending.delete(name)}
    }
    async function search(query){
      const data=await get('catalog/'+type+'/top/search='+encodeURIComponent(query));
      if(!Array.isArray(data?.metas))throw Error('Invalid search results');
      return unique(data.metas.map(normalize));
    }
    async function links(id){
      if(!validId(id))return null;
      const raw=(await get('meta/'+type+'/'+id)).meta;
      return raw?.id===id && raw.type===type?references(raw):null;
    }
    // Shuffle beyond the weekly shelf, without moving its pagination cursor.
    const batches=new Map();
    async function surprise(name='',recent=[],saved=[]){
      if(name && !genres.includes(name))throw Error('Unknown genre');
      const local=cache[name]?.films||[];
      let batch=batches.get(name);
      if(!batch || batch.uses>=8){
        const skip=50*Math.floor(Math.random()*(name?4:type==='series'?18:40));
        const args=[name?'genre='+encodeURIComponent(name):'',skip?'skip='+skip:''].filter(Boolean);
        const source=Math.random()<.6?'imdbRating':'top';
        batch={uses:0,films:[]};
        batches.set(name,batch);
        batch.ready=get('catalog/'+type+'/'+source+(args.length?'/'+args.join('&'):''))
          .then(data=>{batch.films=unique(data.metas.map(normalize)).filter(f=>f.desc && (!name || f.genre.split(' · ').includes(name)))})
          .catch(()=>{batch.uses=8});
      }
      // Give the first pick a chance to include a deeper page, even on a warm launch.
      if(!local.length)await batch.ready;
      else if(!batch.uses)await Promise.race([batch.ready,new Promise(resolve=>setTimeout(resolve,650))]);
      batch.uses++;
      return pick(unique([...batch.films,...local]),recent,saved);
    }
    async function details(id){
      if(!validId(id))return null;
      const raw=(await get('meta/'+type+'/'+id)).meta;
      const result=normalize(raw);
      if(type==='series' && result){
        result.episodes=(raw.videos||[]).filter(v=>Number.isInteger(v.season) && v.season>0 &&
          Number.isInteger(v.episode??v.number) && (v.episode??v.number)>0 && !(Date.parse(v.released||v.firstAired)>now()))
          .map(v=>({season:v.season,number:v.episode??v.number,title:clean(v.name||v.title,160),
            description:clean(v.overview||v.description,700)}))
          .sort((a,b)=>a.season-b.season || a.number-b.number);
      }
      return result?.id===id?result:null;
    }
    return {feed:(name='')=>cache[name],all:()=>unique(Object.values(cache).flatMap(f=>f.films)),update,search,details,links,surprise};
  }
  return {create,genres,validId,validVideo,artwork,unique,pick,week};
})();
if(typeof module!=='undefined')module.exports=Catalogue;
