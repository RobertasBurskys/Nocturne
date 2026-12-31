// One decision per tick. Reads the rendered page only. Never reads media URLs or cookies.
function navigate(req) {
  'use strict';
  const str=s=>String(s||'').replace(/\s+/g,' ').trim();
  const norm=s=>str(s).normalize('NFKD').toLowerCase().replace(/[^\p{L}\p{N}]+/gu,' ').trim();
  const all=(s,r=document)=>Array.from(r.querySelectorAll(s));
  const {title, year, stage, elapsed}=req;
  const token=norm(title);
  const domain=h=>h.toLowerCase().replace(/^www\./,'');
  if (stage==='directory') {
    const head=all('h2,h3,h4').find(el=>el.id==='stream-aggregators'||norm(el.textContent)==='stream aggregators');
    if(!head)return {};
    const sites=[];
    const mark=document.createRange();
    mark.setStartAfter(head);
    const end=all('h2,h3,h4').find(x=>(head.compareDocumentPosition(x)&4) && x.tagName<=head.tagName);
    if(end)mark.setEndBefore(end);else mark.setEndAfter(head.parentElement.lastChild);
    const section=mark.cloneContents();
    for(const li of all('li',section)){
      const a=li.querySelector('a[href^="https://"]');
      if(!a || /^(status|mirrors?|adblocker|guide|discord|help|support|[0-9])$/i.test(str(a.textContent)))continue;
      const u=new URL(a.getAttribute('href'));
      if(/(^|\.)(fmhy\.net|github\.com|rentry\.co|discord\.gg|reddit\.com)$/i.test(u.hostname))continue;
      if(u.username || u.password || u.port)continue;
      sites.push(u.href);
      if(sites.length>=12)break;
    }
    return {sites};
  }
  const visible=e=>{
    if(!e || !e.isConnected || e.disabled || e.closest('[hidden],[aria-disabled="true"],[inert]'))return false;
    const r=e.getBoundingClientRect(),s=getComputedStyle(e);
    return r.width>3&&r.height>3&&s.visibility==='visible'&&s.display!=='none'&&s.opacity!=='0';
  };
  const hasTitle=text=>(' '+norm(text)+' ').includes(' '+token+' ');
  const correct=text=>hasTitle(text)&&(!year||!(norm(text).replace(token,' ').match(/\b(?:19|20)\d\d\b/g)||[]).some(y=>y!==year));
  const headings=[document.title,...all('h1,h2,[itemprop="name"]').filter(visible).map(h=>h.textContent)];
  const matching=headings.filter(s=>correct(s) && !/\b(trailer|preview|search results)\b/i.test(s));
  const pageTitle=matching.length>0;
  const yearIn=s=>!year || (' '+norm(s).replace(token,' ')+' ').includes(' '+year+' ');
  const yearConfirmed=req.matchedYear || matching.some(yearIn);
  const safeUrl=el=>{
    const a=el.closest('a[href]');if(!a)return true;
    try{
      const u=new URL(a.href,location.href);
      return u.protocol==='https:'&&domain(u.hostname)===domain(location.hostname)&&!a.hasAttribute('download')&&!u.port;
    }catch{return false;}
  };
  // Exclude forms with account/payment controls. The only form action is a movie query.
  const safeForm=e=>!e.form||(!e.form.querySelector('input[type=password],input[type=email],input[autocomplete^="cc-"],input[type=tel]') &&
      (!e.form.action||new URL(e.form.action,location.href).origin===location.origin));
  const els=all('input[type="search"],input[type="text"],input:not([type]),button,a[href],[role="option"],[role="button"],[role="link"],[role="searchbox"],[tabindex="0"],[data-testid*="play"],[class*="movie-card"],[class*="search-result"]').filter(e=>visible(e)&&safeUrl(e)&&safeForm(e)).slice(0,450);
  const data=els.map(e=>{
    const text=str(e.innerText||'').slice(0,180);
    const icon=str([e.getAttribute('data-testid'),e.getAttribute('class'),e.querySelector('svg')?.getAttribute('class')].join(' '));
    let label=str(e.getAttribute('aria-label')||e.querySelector('svg title')?.textContent||e.querySelector('img[alt]')?.alt);
    if(!label&&!text){
      if(/\bsearch\b/i.test(icon))label='Search';
      else if(/\bfullscreen\b/i.test(icon))label='Full screen';
      else if(/\bplay\b/i.test(icon))label='Play';
    }
    return {tag:e.tagName.toLowerCase(),text,aria:label,role:e.getAttribute('role'),type:e.getAttribute('type'),placeholder:e.placeholder,
      title:e.getAttribute('title'),context:pageTitle?title:'',href:e.getAttribute('href')};
  });
  const label=c=>str([c.text,c.aria,c.title].filter(Boolean).join(' '));
  const check=(a,extra=()=>true)=>{
    for(const {index,score} of LocalAgent.rank(a,data,req)){
      if(score<LocalAgent.threshold)return null;
      const c=data[index],el=els[index],s=label(c);
      if(/(?:[$£€]|trial|log ?in|sign ?in|register|\bbuy\b|pay now|membership|rent|subscribe|install|donate|trailer|preview|\bad[s]?\b|download)/i.test(s)) continue;
      if(a!=='search'&&el.tagName==='INPUT')continue;
      if(!extra(c,el,s))continue;
      return {el,weight:a+' '+score.toFixed(3)};
    }
    return null;
  };
  const click=(choice,status,step)=>{
    choice.el.scrollIntoView({block:'nearest'});
    choice.el.click();
    return {status,step,weight:choice.weight,yearConfirmed:yearConfirmed ||
      (step==='selected' && yearIn(label(data[els.indexOf(choice.el)])))};
  };
  if(/just a moment|security check|captcha|verify you are human|access denied/i.test(document.title))return {status:'missing'};
  if(stage==='selected'||stage==='season'||stage==='player'||(stage==='find'&&pageTitle)){
    if(!yearConfirmed)return {status:'Checking the release year'};
    if(req.season && stage!=='player'){
      if(!pageTitle)return {status:'Checking the series title'};
      const season=Number(req.season), episode=Number(req.episode);
      const tag='S'+season+' E'+episode;
      const controls=els.filter(el=>el.matches('button,a,[role=button],[role=option]') &&
        !el.closest('form,aside,footer,nav,[aria-label*="similar" i]') &&
        !/\b(trailer|download|watched|subscribe|sign in|register|buy|rent|preview|advert|sponsor|ad)\b/i.test([el.innerText,el.title,el.getAttribute('aria-label')].join(' ')));
      const parts=el=>[el.title,el.getAttribute('aria-label'),...el.innerText.split('\n'),
        ...Array.from(el.childNodes,n=>n.textContent)].map(norm).filter(Boolean);
      const explicit=new RegExp('^(?:play |watch )?s(?:eason)? ?0*'+season+' ?e(?:pisode)? ?0*'+episode+'$');
      const playEpisode=el=>click({el,weight:'episode '+tag},'Starting '+tag,'player');
      const direct=controls.find(el=>parts(el).some(s=>explicit.test(s)));
      if(direct)return playEpisode(direct);
      if(stage!=='season'){
        const picker=controls.find(el=>parts(el).some(s=>s==='season '+season || s==='s'+season));
        if(picker)return click({el:picker,weight:'season '+season},'Opening season '+season,'season');
        return {status:'Looking for season '+season};
      }
      const number=new RegExp('^e(?:pisode)? ?0*'+episode+'$');
      const wanted=norm(req.episodeTitle);
      const row=controls.find(el=>{
        const labels=parts(el);
        return wanted && labels.includes(wanted) && labels.some(s=>number.test(s));
      });
      if(row)return playEpisode(row);
      return {status:'Looking for '+tag};
    }
    const videos=all('video').filter(e=>visible(e) && e.clientWidth>=300 && e.clientHeight>=150).sort((a,b)=>b.clientWidth*b.clientHeight-a.clientWidth*a.clientHeight);
    const video=videos[0];
    if((!video || video.paused) && stage!=='player' && (pageTitle||stage==='selected')){
      const play=check('play',(_,el,s)=>s.length<95 && /^(?:watch(?:\s+(?:movie|film|now|online|full|in hd))?|play|resume|start (?:movie|film)|continue watching|stream (?:now|movie))\b/i.test(norm(s)) &&
           !(el.form&&el.type==='submit') && !el.closest('aside,footer,[aria-label*="similar" i]'));
      if(play)return click(play,'Starting the movie','player');
    }
    if(video){
      const state=inspectPlayer(req,video);
      if(state.status!=='playing')return {...state,yearConfirmed};
      if(!document.fullscreenElement && !video.dataset.nocturneTried){
        video.dataset.nocturneTried='1';
        const expand=check('fullscreen',(_,e,s)=>s.length<64);
        if(expand)return click(expand,'Expanding the player','player');
      }
      if(!document.fullscreenElement && video.clientHeight<innerHeight*.92){
        // A fullscreen window can host the site's original element without extracting the stream.
        // Keep playback in the site player, with controls and a way back through the host.
        if(!video.closest('[data-nocturne-screen]')){
          const box=video.parentElement;
          if(box && box!==document.body && !box.querySelector('header,nav,main,article,form')){
            box.setAttribute('data-nocturne-screen','');
            box.style.cssText+=';position:fixed!important;inset:0!important;width:100vw!important;height:100vh!important;z-index:2147483645!important;background:#000!important;max-width:none!important;max-height:none!important;';
          }
          video.style.cssText+=';position:fixed!important;inset:0!important;width:100vw!important;height:100vh!important;max-height:none!important;max-width:none!important;object-fit:contain!important;background:#000!important;z-index:2147483646!important;';
          video.controls=true;
        }
      }
      return {status:'playing',yearConfirmed};
    }
    const frame=all('iframe').filter(f=>visible(f)&&f.clientWidth>320&&f.clientHeight>165&&!/advert|captcha|trailer|youtube/i.test(f.title+' '+f.src))
      .sort((a,b)=>b.clientWidth*b.clientHeight-a.clientWidth*a.clientHeight)[0];
    if(frame && (stage==='player'||pageTitle)){
      const origin=new URL(frame.src,location.href).origin;
      if(origin.startsWith('https://')){
        if(frame.clientWidth<innerWidth*.94 || frame.clientHeight<innerHeight*.94){
          frame.style.cssText+=';position:fixed!important;inset:0!important;width:100vw!important;height:100vh!important;max-width:none!important;max-height:none!important;border:0!important;z-index:2147483646!important;';
        }
        return {status:'embed',origin,width:frame.clientWidth,height:frame.clientHeight,yearConfirmed};
      }
    }
    if(stage==='selected'||stage==='player')return {status:'Waiting for the film page'};
  }
  const result=check('result',(c,e,s)=>correct(s)&&s.length<=125 && !e.closest('header,nav,footer') &&
      !/\b(search|results for|suggestions for|add to)\b/i.test(s));
  if(result)return click(result,'Opening '+title,'selected');
  const field=check('search',(c,e)=>e.tagName==='INPUT' && !e.readOnly);
  if(field && !['sent','typed'].includes(stage)){
    const input=field.el;input.focus();
    Object.getOwnPropertyDescriptor(HTMLInputElement.prototype,'value').set.call(input,title);
    input.dispatchEvent(new Event('input',{bubbles:true}));
    input.dispatchEvent(new Event('change',{bubbles:true}));
    return {step:'typed',status:'Matching title and year',weight:field.weight};
  }
  if(stage==='typed' && field){
    const form=field.el.form;
    const submit=check('submit',(c,e,s)=>!!form&&e.form===form && /^(search|go|find|submit|show results)/i.test(s));
    if(submit)return click(submit,'Checking the search results','sent');
    if(form && form.method.toLowerCase()==='get')form.requestSubmit();
    else for(const t of ['keydown','keypress','keyup'])field.el.dispatchEvent(new KeyboardEvent(t,{key:'Enter',code:'Enter',keyCode:13,which:13,bubbles:true}));
    return {step:'sent',status:'Checking the search results'};
  }
  if(stage==='find'){
    const open=check('submit',(_,el,s)=>/\b(search|find)\b/i.test(s)&&s.length<60);
    if(open)return click(open,'Opening search','search');
  }
  if(elapsed>3 && /no (movies|films|titles|results|matches) (found|for)|nothing found|catalogue is currently empty/i.test(document.body.innerText.slice(0,3000)))return {status:'missing'};
  return {status:'Looking for '+title};
}
