// Used for top-level videos and WebView2's direct child frames. No stream URLs are read.
function inspectPlayer(req, video) {
  'use strict';
  if(req.origin){
    if(location.origin!==req.origin || Math.abs(innerWidth-req.width)>4 || Math.abs(innerHeight-req.height)>4)return {};
    if(/\b(trailer|preview|captcha|advertisement)\b/i.test(document.title))return {};
    video=Array.from(document.querySelectorAll('video'))
      .filter(v=>v.clientWidth>=300 && v.clientHeight>=150 && v.checkVisibility({checkOpacity:true,checkVisibilityCSS:true}))
      .sort((a,b)=>b.clientWidth*b.clientHeight-a.clientWidth*a.clientHeight)[0];
  }
  if(!video)return {};
  const waiting={status:'Connecting to the player',step:'player'};
  if(req.season){
    const label=document.title+' '+document.body.innerText.slice(0,240);
    const match=label.match(/\bs(?:eason)?\s*0*(\d+)[\s:·,./–-]*e(?:pisode)?\s*0*(\d+)\b/i);
    if(!match)return {status:'Confirming the episode',step:'player'};
    if(Number(match[1])!==req.season || Number(match[2])!==req.episode)return {status:'missing'};
  }
  if(video.error || video.ended)return {status:'missing'};
  if(Number.isFinite(video.duration) && !req.fixture){
    // Leave room for both cuts of the featured film. Reject short previews and live feeds.
    const featured=req.title==='1408' && req.year==='2007';
    if(featured ? video.duration<5400 || video.duration>7200 : video.duration<80)return {status:'missing'};
  }
  if(video.paused && !video.dataset.nocturneRequested && (!req.origin || video.readyState>=1)){
    video.dataset.nocturneRequested='1';
    video.play().catch(e=>{if(e.name==='NotAllowedError')video.dataset.nocturnePrompt='1';});
  }
  if(video.paused && video.dataset.nocturnePrompt)return {status:'manual',step:'player'};
  if(video.paused || video.readyState<2 || !video.videoWidth || !Number.isFinite(video.duration)){
    delete video.dataset.nocturneStart;
    return waiting;
  }
  // A single non-zero timestamp can also be a stalled video or a saved position.
  const start=Number(video.dataset.nocturneStart);
  if(!Number.isFinite(start) || video.currentTime<start)video.dataset.nocturneStart=String(video.currentTime);
  if(!Number.isFinite(start) || video.currentTime-start<1.5)return {status:'Checking playback',step:'player'};
  if(req.origin && (video.clientWidth<innerWidth*.94 || video.clientHeight<innerHeight*.94)){
    video.style.cssText+=';position:fixed!important;inset:0!important;width:100vw!important;height:100vh!important;max-height:none!important;max-width:none!important;object-fit:contain!important;background:#000!important;z-index:2147483646!important;';
    video.controls=true;
  }
  return {status:'playing'};
}
