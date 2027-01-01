#if VERIFY
using System;
using System.IO;
using System.Linq;
using System.Drawing;
using System.Threading.Tasks;
using System.Windows.Forms;
using Microsoft.Web.WebView2.Core;
partial class Shell{
 protected override bool ShowWithoutActivation{get{return true;}}
 protected override CreateParams CreateParams {
    get{var p=base.CreateParams;p.ExStyle|=0x08000000;return p;} // WS_EX_NOACTIVATE for hidden tests
 }
 bool directoryCheck=Environment.GetCommandLineArgs().Contains("--directory-check");
 bool liveCheck=Environment.GetCommandLineArgs().Contains("--live-check");
 bool catalogueCheck=Environment.GetCommandLineArgs().Contains("--catalogue-check");
 bool discoveryCheck=Environment.GetCommandLineArgs().Contains("--discovery-check");
 bool relatedCheck=Environment.GetCommandLineArgs().Contains("--related-check");
 bool episodeCheck=Environment.GetCommandLineArgs().Contains("--episode-check");
 bool sportsCheck=Environment.GetCommandLineArgs().Contains("--sports-check");
 void Trace(string s){File.AppendAllText(Path.Combine(root,"report.txt"),DateTime.UtcNow.ToString("T")+" | "+s+"\r\n");}
 async Task WaitFor(Func<bool> predicate,int max=11000){
   var a=DateTime.UtcNow;
   while(!predicate()&&(DateTime.UtcNow-a).TotalMilliseconds<max)await Task.Delay(140);
   if(!predicate())throw new Exception("timeout / "+latest+"  "+stage);
 }
 async Task Shot(string name){
   await Task.Delay(380);
   using(var f=File.Create(Path.Combine(root,name+".png")))await home.CoreWebView2.CapturePreviewAsync(CoreWebView2CapturePreviewImageFormat.Png,f);
 }
 void Check(bool pass,string msg){
    Trace((pass?"PASS ":"FAIL ")+msg);
    if(!pass)throw new Exception(msg);
 }
 async void RunTests(){
   try {
    var c=home.CoreWebView2;
    if(relatedCheck){await CheckRelated(c);Close();return;}
    if(discoveryCheck){await CheckDiscovery(c);Close();return;}
    if(sportsCheck){await CheckSports(c);Close();return;}
    if(catalogueCheck || episodeCheck){
        await CheckCatalogue(c);Close();return;
    }
    if(liveCheck){
        Trace("Live check for 1408 (2007)");
        await c.ExecuteScriptAsync("home();q.value='1408';q.oninput();$('watch').click();if($('modal').open)$('choices').firstChild.click()");
        await WaitFor(()=>active,5000);
        await WaitFor(()=>shown||!active,420000);
        Check(shown && full && matchedYear && !bar.Visible,"Matched title and year, automatic fullscreen");
        await CheckProgress(true);
        EndSession();Trace("LIVE PASS");Close();return;
    }
    if(directoryCheck){
        Trace("Testing directory only");checkOnly=true;film="";year="";StartSession();
        await WaitFor(()=>!active,20000); Close();return;
    }
    Trace("Starting local integration");
    await c.ExecuteScriptAsync("localStorage.clear(); list=[]; linked=''; home();");
    await Shot("home");
    var ready=await c.ExecuteScriptAsync("typeof LocalAgent+' '+document.querySelectorAll('.card').length+' '+document.querySelector('h1').innerText");
    Check(ready=="\"object 3 1408\"","UI initialised / "+ready);
    await c.ExecuteScriptAsync("q.value='1408';q.oninput();");
    await Shot("search");
    Check(await c.ExecuteScriptAsync("document.querySelectorAll('.card').length===1 && selected.title==='1408'")=="true","Search");
    await c.ExecuteScriptAsync("$('save').click(); $('list').click()");
    await c.ExecuteScriptAsync("document.dispatchEvent(new KeyboardEvent('keydown',{key:'Escape'}))");
    Check(await c.ExecuteScriptAsync("listMode && list.includes('1408') && view.length===1")=="true","Esc stays on the watchlist");
    await c.ExecuteScriptAsync("home();q.value='Umbra';q.oninput();$('watch').click();");
    await Task.Delay(1950);
    var diag=await c.ExecuteScriptAsync("({title:selected.title,time:video.currentTime,ready:video.readyState,error:video.error?.message,paused:video.paused})");
    Trace("Local movie "+diag);
    Check(full&&await c.ExecuteScriptAsync("!video.paused && video.currentTime>0 && selected.title==='Umbra'")=="true","Offline movie playing in native fullscreen");
    await c.ExecuteScriptAsync("window.beforeEsc=video.currentTime;document.dispatchEvent(new KeyboardEvent('keydown',{key:'Escape'}))");
    await WaitFor(()=>!full);
    await c.ExecuteScriptAsync("$('cinema').classList.add('quiet');document.dispatchEvent(new KeyboardEvent('keydown',{key:'Escape'}))");
    await Task.Delay(450);
    Check(!full && await c.ExecuteScriptAsync("current?.id==='umbra' && !$('cinema').hidden && !$('cinema').classList.contains('quiet') && !video.paused && video.currentTime>beforeEsc")=="true","Repeated Esc reveals local controls and playback advances");
    await c.ExecuteScriptAsync("window.beforeExpand=video.currentTime;$('localExpand').click()");
    await WaitFor(()=>full);
    await Task.Delay(400);
    Check(await c.ExecuteScriptAsync("!video.paused && video.currentTime>beforeExpand && $('localExpand').hidden")=="true","Local fullscreen resumes without restart");
    await c.ExecuteScriptAsync("$('exit').click()");
    Check(await c.ExecuteScriptAsync("!current && $('cinema').hidden")=="true","Back exits local playback");
    await c.ExecuteScriptAsync("home();q.value='1408';q.oninput();$('watch').click();");
    Check(await c.ExecuteScriptAsync("$('modal').open")=="true","First-time disclosure");
    await c.ExecuteScriptAsync("$('choices').firstChild.click()");
    await WaitFor(()=>active);
    await c.ExecuteScriptAsync("document.dispatchEvent(new KeyboardEvent('keydown',{key:'Escape'}))");
    Check(await c.ExecuteScriptAsync("external && !$('progress').hidden")=="true","Esc keeps the connection open");
    await Shot("loading");
    await WaitFor(()=>shown||!active,37000);
    Check(shown&&number==1&&host=="alpha.test"&&urls.Length==5,"Directory parsing, skip missing, select alpha");
    await Task.Delay(500);await VerifyPlayer("alpha");
    CheckPlayerEscape();
    await CheckProgress(false);
    Next();
    await WaitFor(()=>shown||!active,23000);
    Check(shown&&number==2,"Switch to beta");
    await Task.Delay(500);await VerifyPlayer("beta");
    Next();
    await WaitFor(()=>host=="stuck.test" && stage=="player");
    await WaitFor(()=>shown || !active,20000);
    Check(shown && full && !bar.Visible && host=="cinema.test" && playingFrame!=null,"Skip stalled player and open embedded video");
    CheckPlayerEscape();
    await CheckProgress(false);
    EndSession();await Task.Delay(400);
    Check(!full&&!active&&await c.ExecuteScriptAsync("$('progress').hidden")=="true","Browser stopped and home restored");
    await c.ExecuteScriptAsync("home();q.value='Something else (2024)';q.oninput();");
    Check(await c.ExecuteScriptAsync("selected.title==='Something else'&&selected.year==='2024'")=="true","Custom title parsing");
    await c.ExecuteScriptAsync("home();$('settings').click();$('choices').firstChild.click()");
    await WaitFor(()=>active);await WaitFor(()=>!active);
    await Task.Delay(300);
    Check(await c.ExecuteScriptAsync("$('heading2').innerText==='Connected to FMHY' && $('body').innerText.includes('5 sites')")=="true","Directory check stops before visiting sources");
    Trace("ALL PASS");
   }catch(Exception ex){
    Trace("FAILED "+ex.ToString());
   }
   try{if(web!=null) Trace(await web.CoreWebView2.ExecuteScriptAsync("document.title+' '+JSON.stringify(document.documentElement.dataset)+' '+document.body.innerText.slice(0,250)"));}catch{}
   Close();
 }
 void CheckPlayerEscape(){
    var player=web;
    var msg=new Message();
    for(int i=0;i<2;i++){
       bar.Visible=false;
       Check(ProcessCmdKey(ref msg,Keys.Escape) && shown && active && !full && bar.Visible && web==player,
             "Esc shows toolbar and keeps the same player open");
       var count=navCount;
       fullscreen.PerformClick();
       Check(full && !bar.Visible && web==player && count==navCount,"Toolbar restores fullscreen without navigation");
    }
 }
 async Task CheckRelated(CoreWebView2 c){
    await WaitJS(c,"catalogue.feed()?.films.length && shows.feed()?.films.length","Catalogues available");
    await c.ExecuteScriptAsync("home();q.value='The Matrix (1999)';q.oninput()");
    await WaitJS(c,"selected.id==='tt0133093'","Find The Matrix");
    await c.ExecuteScriptAsync("$('cards').querySelector('[data-id=tt0133093]').click()");
    await WaitJS(c,"$('relatedCards').children.length>=3 && $('relatedCards').firstChild.querySelector('img')?.naturalWidth>0","Related film thumbnails");
    await Shot("related-film");
    Trace(await c.ExecuteScriptAsync("[...$('relatedCards').children].slice(0,5).map(b=>b.title)"));
    Check(await c.ExecuteScriptAsync("!$('relatedTypes').hidden && $('relatedCards').firstChild.querySelector('img').src.startsWith('https://image.tmdb.org/')")=="true","TMDB matches and crossovers available");
    await c.ExecuteScriptAsync("$('relatedNext').click()");
    await WaitJS(c,"$('relatedCards').scrollLeft>20","Browse more matches");
    await c.ExecuteScriptAsync("$('relatedPrev').click()");
    await WaitJS(c,"$('relatedCards').scrollLeft<3","Return to first group");
    // The service rotates recommendations. Check the exact card returned for this session.
    await c.ExecuteScriptAsync("window.movieChoice=$('relatedCards').firstChild.dataset.tmdb;$('relatedCards').firstChild.click()");
    await WaitJS(c,"movieChoice && detailItem.tmdb===movieChoice && detailItem.id!=='tt0133093' && detailItem.desc && $('relatedCards').childElementCount","Related movie opens with its own suggestions");
    await Shot("related-nested");
    await c.ExecuteScriptAsync("$('relatedBack').click()");
    await WaitJS(c,"detailItem.id==='tt0133093' && document.activeElement.dataset.tmdb===movieChoice","Back restores the original title and focus");
    await c.ExecuteScriptAsync("$('relatedTypes').lastElementChild.click();$('relatedCards').firstElementChild.click()");
    await WaitJS(c,"isSeries(detailItem) && !$('relatedBack').hidden","Browse a series from a movie");
    await c.ExecuteScriptAsync("$('dismiss').click();q.value='Breaking Bad (2008)';q.oninput()");
    await WaitJS(c,"selected.id==='tt0903747'","Find Breaking Bad");
    await c.ExecuteScriptAsync("$('cards').querySelector('[data-id=tt0903747]').click()");
    await WaitJS(c,"chosenEpisode() && $('relatedCards').firstChild?.dataset.tmdb","TV recommendations");
    await c.ExecuteScriptAsync("$('season').value='2';seasonChanged();$('episode').value='3';episodeChanged()");
    await Shot("related-tv");
    await c.ExecuteScriptAsync("window.tvChoice=$('relatedCards').firstChild.dataset.tmdb;$('relatedCards').firstChild.click()");
    await WaitJS(c,"detailItem.tmdb===tvChoice && detailItem.id!=='tt0903747' && chosenEpisode()","Related series opens with episode selection");
    await c.ExecuteScriptAsync("document.dispatchEvent(new KeyboardEvent('keydown',{key:'Backspace'}))");
    await WaitJS(c,"detailItem.id==='tt0903747' && chosenEpisode().season===2 && chosenEpisode().number===3","Back restores selected episode");
    Size=new Size(810,540);
    await c.ExecuteScriptAsync("$('relatedTypes').firstElementChild.click();details.scrollTop=details.scrollHeight");
    await Shot("related-compact");
    Check(await c.ExecuteScriptAsync("details.scrollWidth<=details.clientWidth && $('relatedCards').children.length>0")=="true","Compact TV to movie browsing");
    Check(!active && !shown,"Related browsing never starts playback");
    Trace("RELATED PASS");
 }
 async Task CheckDiscovery(CoreWebView2 c){
    Check(PreviewLink(new Command{imdb="tt0133093",mode="trailer",videoId="other/path!"})==null &&
          MediaPage(new Command{media="tv",tmdb="1/../../file"})==null,"Only valid metadata identifiers are accepted");
    await WaitJS(c,"catalogue.feed()?.films.length && shows.feed()?.films.length","Both catalogues loaded");
    await Task.Delay(600);await Shot("discover-home");
    await c.ExecuteScriptAsync("home();$('surprise').click()");
    await WaitJS(c,"details.open && !$('pickControls').hidden && Catalogue.validId(detailItem.id)","Surprise pick");
    await c.ExecuteScriptAsync("$('pickMovie').click()");
    await WaitJS(c,"!isSeries(detailItem) && !$('pickMovie').disabled","Movie picker");
    await c.ExecuteScriptAsync("window.pickId=detailItem.id;$('another').click()");
    await WaitJS(c,"detailItem.id!==window.pickId && detailItem.type==='movie'","Another distinct movie");
    await Task.Delay(400);await Shot("discover-movie");
    await c.ExecuteScriptAsync("$('pickSeries').click()");
    await WaitJS(c,"isSeries(detailItem) && detailItem.episodes?.length && chosenEpisode()","Series pick with episodes");
    Check(!active,"No player search during recommendation browsing");
    await Shot("discover-series");
    await c.ExecuteScriptAsync("$('dismiss').click();q.value='The Matrix (1999)';q.oninput()");
    await WaitJS(c,"selected.id==='tt0133093'","Search by title and year");
    await c.ExecuteScriptAsync("$('heroReviews').click()");
    await WaitJS(c,"$('extras').open && !!document.querySelector('#extraBody article,#extraBody .noExtras') && !$('extraBody').innerText.includes('Looking up')","Reviews completed");
    await Shot("discover-reviews");
    var reviews=await c.ExecuteScriptAsync("document.querySelectorAll('.review').length");
    Check(reviews!="0","TMDB excerpts displayed for The Matrix / "+reviews);
    await c.ExecuteScriptAsync("document.querySelector('#extraLinks [data-mode=imdb]').click()");
    await WaitFor(()=>shown && !changing,18000);
    Check(stage=="extra" && host=="imdb.com" && web.CoreWebView2.Source.Contains("tt0133093/reviews"),"Matching IMDb review link");
    await Task.Delay(1900);
    Trace("IMDb page "+await web.CoreWebView2.ExecuteScriptAsync("({title:document.title,articles:document.querySelectorAll('article').length,reviewLinks:document.querySelectorAll('a[href*=\"/review/rw\"]').length})"));
    EndSession();await Task.Delay(250);
    await c.ExecuteScriptAsync("$('closeExtras').click();$('cards').querySelector('[data-id=tt0133093]').click();$('detailTrailer').click()");
    await WaitJS(c,"$('extras').open && !!document.querySelector('.clip')","Trailer for the exact title");
    await Shot("discover-trailers");
    Check(!active,"Trailer and review lookups separate from playback");
    await c.ExecuteScriptAsync("document.querySelector('.clip').click()");
    await WaitFor(()=>shown);
    Check(stage=="extra" && host=="youtube.com" && !web.CoreWebView2.Settings.IsWebMessageEnabled,"Restricted YouTube window");
    await WaitFor(()=>!changing,18000);
    Trace("Trailer page "+await web.CoreWebView2.ExecuteScriptAsync("document.title"));
    EndSession();await Task.Delay(300);
    Check(await c.ExecuteScriptAsync("$('extras').open && details.open && detailItem.id==='tt0133093'")=="true","Back preserves details and title");
    await c.ExecuteScriptAsync("$('closeExtras').click();$('dismiss').click();q.value='Breaking Bad (2008)';q.oninput()");
    await WaitJS(c,"selected.id==='tt0903747'","Find a series");
    await c.ExecuteScriptAsync("$('cards').querySelector('[data-id=tt0903747]').click()");
    await WaitJS(c,"detailItem.episodes?.length>10","Series has episodes");
    await c.ExecuteScriptAsync("$('season').value='2';seasonChanged();$('episode').value='3';episodeChanged();$('detailReviews').click()");
    await WaitJS(c,"document.querySelectorAll('#extraBody article').length","TV reviews");
    await c.ExecuteScriptAsync("$('closeExtras').click();$('detailTrailer').click()");
    await WaitJS(c,"!!document.querySelector('#extraBody .clip')","TV trailer");
    Check(await c.ExecuteScriptAsync("chosenEpisode().season===2 && chosenEpisode().number===3")=="true","Selection preserved after TV extras");
    await c.ExecuteScriptAsync("$('closeExtras').click();$('dismiss').click();$('shows').click()");
    Size=new Size(810,540);
    await Task.Delay(350);await Shot("discover-compact");
    await c.ExecuteScriptAsync("$('randomPick').click()");
    await WaitJS(c,"details.open && isSeries(detailItem) && detailItem.episodes","Section-specific pick");
    await Shot("discover-compact-series");
    await c.ExecuteScriptAsync("$('dismiss').click();home()");
    await Shot("discover-compact-home");
    Trace("DISCOVERY PASS");
 }
 async Task CheckSports(CoreWebView2 c){
    Check(!SportsPlayer("https://strmfree.st.evil.example/embed/hockey/abc") && !SportsPlayer("https://strmfree.st/embed/sport/name?go=evil") &&
          SportsPlayer("https://embed.sportsbite.org/schedule-embed/embed/evt-abc-123"),"Player URL restrictions");
    await c.ExecuteScriptAsync("localStorage.clear();$('sports').click()");
    await WaitJS(c,"!SportsView.busy && !!document.querySelector('.eventCard')","Sports populated");
    await Task.Delay(1000);
    Trace(await c.ExecuteScriptAsync("({periods:$('periods').innerText,types:$('sportType').innerText,warning:$('sportsWarning').innerText,logos:[...document.querySelectorAll('.crest img')].filter(i=>i.naturalWidth).length,players:document.querySelectorAll('.hasPlayer').length})"));
    await Shot("sports");
    await c.ExecuteScriptAsync(@"window.scrollCard=document.querySelectorAll('.eventCard')[Math.floor(document.querySelectorAll('.eventCard').length/2)];
        scrollCard.focus();scrollCard.scrollIntoView({block:'center'});window.cardTop=scrollCard.getBoundingClientRect().top;
        $('refreshSports').click()");
    await WaitJS(c,"!SportsView.busy","Refresh completed");
    Check(await c.ExecuteScriptAsync("document.activeElement.dataset.event===scrollCard.dataset.event && Math.abs(document.activeElement.getBoundingClientRect().top-cardTop)<10")=="true","Refresh preserves scroll position and focused event");
    await Shot("sport-later");
    await c.ExecuteScriptAsync("scrollTo(0,0)");
    await c.ExecuteScriptAsync("(document.querySelector('.eventCard:not(:has(.hasPlayer))')||document.querySelector('.eventCard')).click()");
    Check(await c.ExecuteScriptAsync("$('eventDialog').open && !!$('eventTitle').innerText && !!$('eventActions').innerText")=="true","Event details");
    await Shot("sport-event");
    await c.ExecuteScriptAsync("$('closeEvent').click();q.value='zzzzzzzzzz';q.oninput()");
    Check(await c.ExecuteScriptAsync("!!document.querySelector('.emptyGames') && sportMode")=="true","Sports-only search");
    await c.ExecuteScriptAsync("$('clear').click();$('sportType').selectedIndex=1;$('sportType').onchange()");
    Check(await c.ExecuteScriptAsync("[...document.querySelectorAll('.eventCard')].every(b=>b.dataset.match.startsWith($('sportType').value+'|'))")=="true","Sport filter");
    await c.ExecuteScriptAsync("$('sportType').selectedIndex=0;document.querySelector('[data-period=soon]').click()");
    Check(await c.ExecuteScriptAsync("!document.querySelector('.eventCard:not(.soon)')")=="true","Starting soon filter");
    Size=new Size(810,540);
    await c.ExecuteScriptAsync("document.querySelector('[data-period=all]').click();q.blur()");
    await Shot("sports-compact");
    Check(await c.ExecuteScriptAsync("document.documentElement.scrollWidth<=innerWidth")=="true","Compact window fits");
    if(await c.ExecuteScriptAsync("!!document.querySelector('.eventCard.live .hasPlayer')")=="true"){
        await c.ExecuteScriptAsync("document.querySelector('.eventCard.live .hasPlayer').click()");
        await Shot("sport-live");
        Check(await c.ExecuteScriptAsync("!!$('sportsPlayer0')")=="true","Linked live event");
        if(Environment.GetCommandLineArgs().Contains("--sports-player-check")){
            await c.ExecuteScriptAsync("$('sportsPlayer0').click();if($('modal').open)$('choices').firstChild.click()");
            await WaitFor(()=>active,5000);await WaitFor(()=>shown||!active,35000);
            Check(active && shown && full && stage=="sports" && !web.CoreWebView2.Settings.IsWebMessageEnabled,"Isolated sports player page");
            CheckPlayerEscape();
            EndSession();
            await WaitJS(c,"!external && sportMode && document.activeElement.classList.contains('eventCard')","Return to event");
        }else await c.ExecuteScriptAsync("$('closeEvent').click()");
    }
    await c.ExecuteScriptAsync("$('shows').click()");
    Check(await c.ExecuteScriptAsync("!sportMode && movieMode && $('sportsPage').hidden && q.placeholder==='Movies & TV'")=="true","Return to TV");
    Trace("SPORTS PASS");
 }
 async Task WaitJS(CoreWebView2 c,string condition,string label){
    for(int i=0;i<110;i++){
       if(await c.ExecuteScriptAsync("!!("+condition+")")=="true"){Trace("PASS "+label);return;}
       await Task.Delay(200);
    }
    Trace(await c.ExecuteScriptAsync("document.body.innerText.slice(0,400)"));
    await Shot("catalogue-error");
    throw new Exception(label);
 }
 async Task CheckCatalogue(CoreWebView2 c){
    Trace("Checking live title metadata");
    if(!episodeCheck){
       await WaitJS(c,"catalogue.feed()?.films.length>40 && shows.feed()?.films.length>40 && Array.from(document.querySelectorAll('.tile img')).filter(i=>i.naturalWidth>0).length>=5","Movies, series and thumbnails loaded");
       Trace("Title counts "+await c.ExecuteScriptAsync("[catalogue.all().length,shows.all().length]"));
       await Task.Delay(1100);await Shot("catalogue");
       await c.ExecuteScriptAsync("$('movies').click()");
       await WaitJS(c,"$('cards').querySelector('img')?.naturalWidth","Poster grid");
       await Task.Delay(1000);await Shot("movies");
       await c.ExecuteScriptAsync("window.beforeMore=view.length;$('more').click()");
       await WaitJS(c,"view.length>window.beforeMore","Additional page");
       await c.ExecuteScriptAsync("genre.value='Horror';genre.onchange()");
       await WaitJS(c,"view.length && view[0].genre.includes('Horror')","Genre filter");
       await c.ExecuteScriptAsync("home();q.focus();q.value='The Station Agent (2003)';q.oninput()");
       await WaitJS(c,"selected.id==='tt0340377' && selected.desc.length>25 && $('cards').querySelector('img')?.naturalWidth>0","Online search, thumbnail and synopsis");
       await Task.Delay(600);await Shot("movie-search");
       await c.ExecuteScriptAsync("$('cards').querySelector('.tile').click();if(!list.includes(detailItem.id))$('detailSave').click()");
       await WaitJS(c,"details.open && $('synopsis').innerText.length>25 && list.includes('tt0340377')","Movie details and save");
       await Shot("movie-details");
       await c.ExecuteScriptAsync("details.close();$('list').click()");
       await WaitJS(c,"view.some(i=>i.id==='tt0340377' && i.desc)","Saved search title");
       await c.ExecuteScriptAsync("$('shows').click()");
       await WaitJS(c,"view.length && view.every(isSeries)","TV Shows section");
       await Task.Delay(850);await Shot("shows");
       Size=new Size(810,540);
       await c.ExecuteScriptAsync("home();q.focus()");
       await Task.Delay(500);await Shot("compact");
       Check(await c.ExecuteScriptAsync("document.documentElement.scrollWidth<=innerWidth && document.querySelector('header').scrollWidth<=document.querySelector('header').clientWidth")=="true","Compact header fits window");
       Size=new Size(1360,855);
    }
    await c.ExecuteScriptAsync("home();q.focus();q.value='Breaking Bad (2008)';q.oninput()");
    await WaitJS(c,"selected.id==='tt0903747' && selected.desc","Series search");
    await c.ExecuteScriptAsync("document.querySelector('[data-id=tt0903747]').click()");
    await WaitJS(c,"details.open && detailItem.episodes?.length>=62 && !$('detailPlay').disabled","Series details");
    await c.ExecuteScriptAsync("$('season').value='2';seasonChanged();$('episode').value='3';episodeChanged()");
    await WaitJS(c,"details.open && chosenEpisode()?.title==='Bit by a Dead Bee'","Season 2 episode 3");
    await Task.Delay(700);await Shot("episode");
    if(episodeCheck){
       await c.ExecuteScriptAsync("$('detailPlay').click();if($('modal').open)$('choices').firstChild.click()");
       await WaitFor(()=>active,6000);
       Check(season==2 && episode==3 && film=="Breaking Bad","Selected series and episode passed to player");
       await WaitFor(()=>shown||!active,420000);
       Check(shown && full && matchedYear && !bar.Visible,"Automatic TV playback");
       await CheckProgress(false);EndSession();Trace("EPISODE PASS");
    }else Trace("CATALOGUE PASS");
 }
 async Task CheckProgress(bool feature){
    Func<string,Task<string>> probe=script=>playingFrame==null
        ?web.CoreWebView2.ExecuteScriptAsync(script):playingFrame.ExecuteScriptAsync(script);
    const string video="Array.from(document.querySelectorAll('video')).find(v=>!v.paused && v.videoWidth && v.clientWidth>=innerWidth*.94 && v.clientHeight>=innerHeight*.94)";
    const string sample="(v=>v && ({time:v.currentTime,duration:v.duration,frames:v.getVideoPlaybackQuality().totalVideoFrames,screen:[innerWidth,innerHeight],video:[v.videoWidth,v.videoHeight]}))("+video+")";
    string start=await probe(sample);
    Trace("Start "+start);
    Check(start!="null","Video fills player viewport");
    if(playingFrame!=null){
        Check(await web.CoreWebView2.ExecuteScriptAsync("Array.from(document.querySelectorAll('iframe')).some(f=>f.clientWidth>=innerWidth*.94 && f.clientHeight>=innerHeight*.94)")=="true","Embedded player fills window");
    }
    await Task.Delay(feature?5000:2000);
    string end=await probe(sample);
    Trace("End "+end);
    var first=json.Deserialize<Sample>(start);
    var last=json.Deserialize<Sample>(end);
    Check(last!=null && last.time>first.time+(feature?2:1) && last.frames>first.frames,"Playback time and decoded frame count increased");
    if(feature)Check(last.duration>=5400 && last.duration<=7200,"Feature-length video");
 }
 class Sample{
    public double time{get;set;} public double duration{get;set;} public int frames{get;set;}
 }
 async Task VerifyPlayer(string label){
    var c=web.CoreWebView2;
    Trace(label+" "+await c.ExecuteScriptAsync("({markers:{...document.documentElement.dataset},progress:document.querySelector('video')?.currentTime,screen:[innerWidth,innerHeight],rect:document.querySelector('video')?.getBoundingClientRect().toJSON()})"));
    Check(full && await c.ExecuteScriptAsync("!!document.querySelector('video') && !document.querySelector('video').paused && document.querySelector('video').currentTime>0 && !document.documentElement.dataset.failed && document.querySelector('video').clientWidth>=innerWidth*.94 && document.querySelector('video').clientHeight>=innerHeight*.94")=="true",label+" correct controls and advancing video fills app");
 }
}
#endif
