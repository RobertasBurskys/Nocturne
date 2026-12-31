#if VERIFY
using System;
using System.IO;
using System.Linq;
using System.Drawing;
using System.Threading.Tasks;
using System.Windows.Forms;
using Microsoft.Web.WebView2.Core;
partial class Shell{
 bool directoryCheck=Environment.GetCommandLineArgs().Contains("--directory-check");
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
    Check(await c.ExecuteScriptAsync("listMode && list.includes('1408') && view.length===1")=="true","Watchlist");
    await c.ExecuteScriptAsync("home();q.value='Umbra';q.oninput();$('watch').click();");
    await Task.Delay(1950);
    var diag=await c.ExecuteScriptAsync("({title:selected.title,time:video.currentTime,ready:video.readyState,error:video.error?.message,paused:video.paused})");
    Trace("Local movie "+diag);
    Check(full&&await c.ExecuteScriptAsync("!video.paused && video.currentTime>0 && selected.title==='Umbra'")=="true","Offline movie playing in native fullscreen");
    await c.ExecuteScriptAsync("document.dispatchEvent(new KeyboardEvent('keydown',{key:'Escape'}));");
    await WaitFor(()=>!full);
    Check(!full,"Return from fullscreen");
    await c.ExecuteScriptAsync("home();q.value='1408';q.oninput();$('watch').click();");
    Check(await c.ExecuteScriptAsync("$('modal').open")=="true","First-time disclosure");
    await c.ExecuteScriptAsync("$('choices').firstChild.click()");
    await WaitFor(()=>active);
    await Shot("loading");
    await WaitFor(()=>shown||!active,37000);
    Check(shown&&number==1&&host=="alpha.test"&&urls.Length==3,"Directory parsing, skip missing, select alpha");
    await Task.Delay(500);await VerifyPlayer("alpha");
    Next();
    await WaitFor(()=>shown||!active,23000);
    Check(shown&&number==2,"Switch to beta");
    await Task.Delay(500);await VerifyPlayer("beta");
    EndSession();await Task.Delay(400);
    Check(!full&&!active&&await c.ExecuteScriptAsync("$('progress').hidden")=="true","Browser stopped and home restored");
    await c.ExecuteScriptAsync("home();q.value='Something else (2024)';q.oninput();");
    Check(await c.ExecuteScriptAsync("selected.title==='Something else'&&selected.year==='2024'")=="true","Custom title parsing");
    await c.ExecuteScriptAsync("home();$('settings').click();$('choices').firstChild.click()");
    await WaitFor(()=>active);await WaitFor(()=>!active);
    await Task.Delay(300);
    Check(await c.ExecuteScriptAsync("$('heading2').innerText==='Connected to FMHY' && $('body').innerText.includes('3 sites')")=="true","Directory check stops before visiting sources");
    Trace("ALL PASS");
   }catch(Exception ex){
    Trace("FAILED "+ex.ToString());
   }
   try{if(web!=null) Trace(await web.CoreWebView2.ExecuteScriptAsync("document.title+' '+JSON.stringify(document.documentElement.dataset)+' '+document.body.innerText.slice(0,250)"));}catch{}
   Close();
 }
 async Task VerifyPlayer(string label){
    var c=web.CoreWebView2;
    Trace(label+" "+await c.ExecuteScriptAsync("({markers:{...document.documentElement.dataset},progress:document.querySelector('video')?.currentTime,screen:[innerWidth,innerHeight],rect:document.querySelector('video')?.getBoundingClientRect().toJSON()})"));
    Check(full && await c.ExecuteScriptAsync("!!document.querySelector('video') && !document.querySelector('video').paused && document.querySelector('video').currentTime>0 && !document.documentElement.dataset.failed && document.querySelector('video').clientWidth>=innerWidth*.94 && document.querySelector('video').clientHeight>=innerHeight*.94")=="true",label+" correct controls and advancing video fills app");
 }
}
#endif
