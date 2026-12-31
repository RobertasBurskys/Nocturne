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
  const pageTitle=correct(document.title)||all('h1,h2,[itemprop="name"]').some(h=>visible(h)&&correct(h.textContent));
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
    return {status,step,weight:choice.weight};
  };
  if(/just a moment|security check|captcha|verify you are human|access denied/i.test(document.title))return {status:'missing'};
  if(stage==='selected'||stage==='player'||(stage==='find'&&pageTitle)){
    const videos=all('video').filter(visible).sort((a,b)=>b.clientWidth*b.clientHeight-a.clientWidth*a.clientHeight);
    const video=videos[0];
    if(video && !video.paused && !video.ended && video.readyState>=2 && video.currentTime>.1){
      if(video.duration>0&&video.duration<80 && !/\.test$/.test(location.host))return {status:'manual'};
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
      return {status:'playing'};
    }
    if(stage!=='player' && (pageTitle||stage==='selected')){
      const play=check('play',(_,el,s)=>s.length<95 && /^(?:watch(?:\s+(?:movie|film|now|online|full|in hd))?|play|resume|start (?:movie|film)|continue watching|stream (?:now|movie))\b/i.test(norm(s)) &&
           !(el.form&&el.type==='submit') && !el.closest('aside,footer,[aria-label*="similar" i]'));
      if(play)return click(play,'Starting the movie','player');
    }
    if(video){
      if(video.error)return {status:'missing'};
      if(video.paused&&!video.dataset.nocturneRequested){
        video.dataset.nocturneRequested='1';
        video.play().catch(()=>{video.dataset.nocturnePrompt='1';});
      }
      if(video.dataset.nocturnePrompt==='1' && elapsed>2)return {status:'manual'};
      return {status:'Waiting for the player',step:'player'};
    }
    if(elapsed>3 && all('iframe').some(f=>visible(f)&&f.clientWidth>320&&f.clientHeight>165&&!/advert|captcha/i.test(f.title)))return {status:'embed'};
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
