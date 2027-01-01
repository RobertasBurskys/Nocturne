using System;
using System.Collections.Generic;
using System.Linq;
using System.IO;
using System.Drawing;
using System.Windows.Forms;
using System.Threading.Tasks;
using System.Web.Script.Serialization;
using System.Runtime.InteropServices;
using Microsoft.Web.WebView2.Core;
using Microsoft.Web.WebView2.WinForms;
using System.Reflection;
[assembly:AssemblyTitle("Nocturne")]
[assembly:AssemblyDescription("Nocturne cinema for Windows")]
[assembly:AssemblyVersion("0.5.0.0")]

partial class Shell : Form {
    [DllImport("user32.dll")] static extern bool SetProcessDPIAware();
    [STAThread] static void Main() {
        System.Net.ServicePointManager.SecurityProtocol=System.Net.SecurityProtocolType.Tls12;
        SetProcessDPIAware();
        Application.EnableVisualStyles();
        Application.SetCompatibleTextRenderingDefault(false);
        Application.Run(new Shell());
    }
    readonly string root=AppDomain.CurrentDomain.BaseDirectory;
    readonly JavaScriptSerializer json = new JavaScriptSerializer();
    readonly WebView2 home = new WebView2();
    readonly Panel bar=new Panel();
    readonly Label notice=new Label();
    readonly Button skip,fullscreen;
    readonly Timer clock=new Timer(){Interval=500};
    WebView2 web;
    readonly List<CoreWebView2Frame> frames=new List<CoreWebView2Frame>();
    #if VERIFY
    CoreWebView2Frame playingFrame;
    #endif
    string dir="https://fmhy.net/video", profile, js, localUrl, host="", stage="", film="",year="";
    string[] urls=new string[0];
    string playerScript;
    bool full, active, scanning, waiting, changing, shown, frozen;
    Rectangle restore;
    FormWindowState oldWindow;
    int number, generation, navCount, season, episode;
    string episodeTitle="";
    bool fixtureMode=false, matchedYear;
    DateTime since;
    string latest="";
    bool testing=false,checkOnly=false;
    string reason="";
    readonly Timer topEdge=new Timer(){Interval=220};
    public Shell() {
        Text="Nocturne"; Icon=Icon.ExtractAssociatedIcon(Application.ExecutablePath);
        BackColor=Color.FromArgb(11,14,17); ForeColor=Color.White;
        StartPosition=FormStartPosition.CenterScreen;
        Size=new Size(Math.Min(1360, Screen.PrimaryScreen.WorkingArea.Width), Math.Min(855,Screen.PrimaryScreen.WorkingArea.Height));
        MinimumSize=new Size(810,540);
        profile=Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.LocalApplicationData),"Nocturne","Browser");
        #if VERIFY
        testing=true;
        fixtureMode=!directoryCheck && !liveCheck && !episodeCheck && !sportsCheck;
        if(fixtureMode)dir="https://directory.test/directory.html";
        Opacity=0; ShowInTaskbar=false;
        profile=Path.Combine(root,sportsCheck?"sports-profile":catalogueCheck?"catalogue-profile":"test-profile");
        #endif
        home.Dock=DockStyle.Fill;home.DefaultBackgroundColor=BackColor; Controls.Add(home);
        bar.Dock=DockStyle.Top;bar.Height=55;bar.BackColor=Color.FromArgb(16,19,23);bar.Visible=false;
        var left=Btn("‹  Back",95,DockStyle.Left, delegate{ EndSession(); });
        skip=Btn("Next site  ›",114,DockStyle.Right, delegate{Next();});
        var collapse=Btn("Hide   F8",108,DockStyle.Right, delegate{bar.Visible=false; if(web!=null)web.Focus();});
        var reload=Btn("Retry",85,DockStyle.Right, delegate{
            if(stage=="extra" && web!=null)web.CoreWebView2.Reload();
            else if(web!=null && number>=0) OpenSite(number);
        });
        fullscreen=Btn("Fullscreen",115,DockStyle.Right,delegate{
            if(!shown || web==null)return;
            if(full)LeavePlayerFullscreen();
            else{Toggle(true);bar.Visible=false;if(!testing)web.Focus();}
        });
        notice.Font=new Font("Segoe UI",10);notice.Dock=DockStyle.Fill;notice.TextAlign=ContentAlignment.MiddleLeft;
        notice.Padding=new Padding(12,0,0,0);notice.AutoEllipsis=true;
        bar.Controls.AddRange(new Control[]{notice,left,skip,collapse,fullscreen,reload}); Controls.Add(bar);bar.BringToFront();
        Shown+=async(s,e)=>{
            try{await Init();}catch(Exception ex){Error("Could not start Nocturne. Check that Microsoft Edge WebView2 Runtime is installed.\r\n"+ex.Message);}
        };
        clock.Tick+=async(s,e)=>await TickBrowser();
        topEdge.Tick+=(s,e)=>{
            if(shown && !bar.Visible && PointToClient(Cursor.Position).Y<4){
                bar.Visible=true;bar.BringToFront();
            }
        };
        FormClosing+=(s,e)=>{clock.Stop();active=false;generation++;};
    }
    void Error(string message){
        if(testing) File.AppendAllText(Path.Combine(root,"report.txt"),message+"\r\n");
        else MessageBox.Show(message, Text, MessageBoxButtons.OK, MessageBoxIcon.Information);
        Close();
    }
    Button Btn(string title,int w,DockStyle dock,EventHandler action) {
        var b=new Button(){Text=title,Width=w,Dock=dock,Font=new Font("Segoe UI Semibold",10),FlatStyle=FlatStyle.Flat,Cursor=Cursors.Hand};
        b.FlatAppearance.BorderSize=0; b.FlatAppearance.MouseOverBackColor=Color.FromArgb(45,48,53);
        b.Click+=action;return b;
    }
    async Task Init(){
        localUrl=new Uri(Path.Combine(root,"app","index.html")).AbsoluteUri;
        playerScript=File.ReadAllText(Path.Combine(root,"app","player.js"));
        js=File.ReadAllText(Path.Combine(root,"app","agent-model.js"))+"\n"+playerScript+"\n"+File.ReadAllText(Path.Combine(root,"app","navigate.js"));
        home.CreationProperties=new CoreWebView2CreationProperties{UserDataFolder=profile};
        await home.EnsureCoreWebView2Async(null);
        var c=home.CoreWebView2;
        Restrict(c);
        c.NavigationStarting+=(s,e)=>{e.Cancel=e.Uri!=localUrl;};
        c.FrameNavigationStarting+=(s,e)=>{e.Cancel=true;};
        c.WebMessageReceived+=(s,e)=>{
            if(e.Source!=localUrl)return;
            try {
                var a=json.Deserialize<Command>(e.WebMessageAsJson);
                switch(a.op){
                    case "files": BeginInvoke(new Action(()=>Files(a.mode)));break;
                    case "expand": if(!active) Toggle(true);break;
                    case "shrink": if(!active) Toggle(false);break;
                    case "supplement": if(!active)LoadSupplement(a);break;
                    case "preview":
                        if(!active){
                            var link=PreviewLink(a);
                            if(link!=null){checkOnly=false;StartSession(new[]{link},"extra");}
                            else Tell(new{kind="previewClosed",message="This link is unavailable."});
                        }
                        break;
                    case "open":
                        if(!active && !String.IsNullOrWhiteSpace(a.title) && a.title.Length<=100){
                            checkOnly=false;film=a.title.Trim();year=a.year??"";
                            season=a.season;episode=a.episode;episodeTitle=a.episodeTitle??"";StartSession();
                        }
                        break;
                    case "check":
                        if(!active){checkOnly=true;film="";year="";StartSession();}
                        break;
                    case "sports":
                        if(!active){
                            var sources=(a.players??new string[0]).Where(SportsPlayer).Distinct().Take(2).ToArray();
                            if(sources.Length==0)Tell(new{kind="error",sports=true,message="No supported players are listed for this event."});
                            else{checkOnly=false;season=episode=0;StartSession(sources);}
                        }
                        break;
                    case "close": EndSession();break;
                    case "skip": if(active && number>=0) Next();break;
                    case "view": if(active && number>=0) ShowWeb("Manual control",true); break;
                }
            }catch(Exception ex){Tell(new{kind="error",message=ex.Message});}
        };
        #if VERIFY
        if(!catalogueCheck && !episodeCheck && !discoveryCheck && !relatedCheck)await c.AddScriptToExecuteOnDocumentCreatedAsync("window.nocturneTest='offline'");
        c.NavigationCompleted+=(s,e)=>{if(e.IsSuccess)BeginInvoke(new Action(RunTests));};
        #endif
        c.Navigate(localUrl);
    }
    class Command{
        public string imdb{get;set;} public string tmdb{get;set;} public string videoId{get;set;}
        public string media{get;set;} public int request{get;set;}
        public string[] players{get;set;}
        public int season{get;set;} public int episode{get;set;}
        public string episodeTitle{get;set;}
        public string op{get;set;} public string title{get;set;} public string year{get;set;} public string mode{get;set;}
    }
    void Restrict(CoreWebView2 c) {
        var p=c.Settings;
        p.AreDefaultContextMenusEnabled=false; p.AreDefaultScriptDialogsEnabled=false;p.AreDevToolsEnabled=false;
        p.AreHostObjectsAllowed=false;p.IsPasswordAutosaveEnabled=false;p.IsGeneralAutofillEnabled=false;
        p.IsStatusBarEnabled=false;p.IsZoomControlEnabled=false;p.AreBrowserAcceleratorKeysEnabled=false;
        c.PermissionRequested+=(s,e)=>{e.State=CoreWebView2PermissionState.Deny;e.Handled=true;};
        c.NewWindowRequested+=(s,e)=>{e.Handled=true;};
        c.LaunchingExternalUriScheme+=(s,e)=>{e.Cancel=true;};
        c.DownloadStarting+=(s,e)=>{e.Cancel=true;e.Handled=true;};
    }
    void Files(string mode){
        using(var dialog=new OpenFileDialog()){
            dialog.Multiselect=mode!="link";
            dialog.Filter="Video files|*.mp4;*.webm;*.m4v;*.mov;*.mkv;*.ogv";
            dialog.Title=mode=="link"?"Choose your copy of 1408":"Add films to Nocturne";
            if(dialog.ShowDialog(this)==DialogResult.OK) Tell(new{kind="files",mode=mode,items=dialog.FileNames.Select(f=>new {name=Path.GetFileNameWithoutExtension(f),src=new Uri(f).AbsoluteUri}).ToArray()});
        }
        home.Focus();
    }
    void Tell(object payload) {
        if(!IsDisposed && home.CoreWebView2!=null) home.CoreWebView2.PostWebMessageAsJson(json.Serialize(payload));
    }
    void Toggle(bool on){
        if(full==on || IsDisposed)return;
        full=on;
        fullscreen.Text=on?"Windowed":"Fullscreen";
        if(on){
            var bounds=Screen.FromControl(this).Bounds;oldWindow=WindowState;
            restore=oldWindow==FormWindowState.Normal? Bounds : RestoreBounds;
            WindowState=FormWindowState.Normal;FormBorderStyle=FormBorderStyle.None; Bounds=bounds;
        }else{
            FormBorderStyle=FormBorderStyle.Sizable; Bounds=restore;WindowState=oldWindow;
        }
    }
    static string Canon(string h) {return h.StartsWith("www.")?h.Substring(4):h;}
    static bool WebURL(string s){
        Uri u;
        return Uri.TryCreate(s,UriKind.Absolute,out u) && u.Scheme=="https" && u.IsDefaultPort && !u.IsLoopback &&
            u.UserInfo=="" && u.HostNameType==UriHostNameType.Dns && u.Host.Contains(".") &&
            !u.Host.EndsWith(".local") && !u.Host.EndsWith(".internal") && !u.Host.EndsWith(".localhost");
    }
    static bool SportsPlayer(string url){
        return !String.IsNullOrEmpty(url) && url.Length<=320 && System.Text.RegularExpressions.Regex.IsMatch(url,
            @"\Ahttps://(?:(?:strmfree\.(?:st|pk)|streamfree\.top)/embed/[a-z0-9_-]+/[a-z0-9_-]+|embed\.sportsbite\.org/schedule-embed/embed/evt-[a-z0-9-]+)\z",
            System.Text.RegularExpressions.RegexOptions.IgnoreCase | System.Text.RegularExpressions.RegexOptions.CultureInvariant);
    }
    async void StartSession(string[] direct=null,string purpose="sports"){
        int g=++generation;
        string directory=direct==null?dir:direct[0];reason="";
        active=true;waiting=false;shown=false;frozen=false;number=direct==null?-1:0;urls=direct??new string[0];
        since=DateTime.UtcNow;latest="";stage=direct==null?"directory":purpose;host=Canon(new Uri(directory).Host);
        if(stage!="extra")Status(direct==null?"Reading the video directory":"Opening event player");
        try{
            var view=web=new WebView2();
            view.DefaultBackgroundColor=BackColor;view.Dock=DockStyle.Fill;
            view.CreationProperties=new CoreWebView2CreationProperties{
                UserDataFolder=profile, ProfileName="Player", IsInPrivateModeEnabled=true
            };
            Controls.Add(view);view.SendToBack();
            await view.EnsureCoreWebView2Async(null);
            if(!active || g!=generation)return;
            var c=view.CoreWebView2;Restrict(c);
            c.Settings.IsWebMessageEnabled=false;c.IsMuted=true;
            c.FrameCreated+=(s,e)=>{
                if(view!=web || !active)return;
                var frame=e.Frame;
                frames.Add(frame);
                frame.Destroyed+=(sender,args)=>frames.Remove(frame);
            };
            #if VERIFY
            if(fixtureMode){
                foreach(string domain in new[]{"directory.test","alpha.test","beta.test","dead.test","stuck.test","cinema.test","screen.test"})
                    c.SetVirtualHostNameToFolderMapping(domain,Path.Combine(root,"fixtures"),CoreWebView2HostResourceAccessKind.DenyCors);
            }
            #endif
            ulong navigation=0;
            c.NavigationStarting+=(s,e)=>{
                if(view!=web || !active || !WebURL(e.Uri)){e.Cancel=true;return;}
                var destination=Canon(new Uri(e.Uri).Host);
                if(destination!=host && !(stage=="extra" && host=="youtube.com" && destination=="consent.youtube.com")){
                    e.Cancel=true;return;
                }
                navigation=e.NavigationId;changing=true;navCount++;
            };
            c.NavigationCompleted+=(s,e)=>{
                if(view!=web || !active || navigation!=e.NavigationId)return;
                #if VERIFY
                if(directoryCheck || liveCheck || sportsCheck)Trace(host+" response "+e.HttpStatusCode+" / "+e.WebErrorStatus);
                #endif
                changing=false;
                if(stage=="sports" && !frozen && (!e.IsSuccess || e.HttpStatusCode>=400))waiting=true;
                if(!e.IsSuccess && e.WebErrorStatus!=CoreWebView2WebErrorStatus.OperationCanceled && !frozen){
                    if(number<0)reason=e.WebErrorStatus==CoreWebView2WebErrorStatus.HostNameNotResolved?"Windows could not resolve fmhy.net. Check whether the site opens in your browser.":"Directory connection failed ("+e.WebErrorStatus+").";
                    waiting=true;
                }
            };
            c.ProcessFailed+=(s,e)=>{if(view==web && e.ProcessFailedKind==CoreWebView2ProcessFailedKind.RenderProcessExited) BeginInvoke(new Action(()=>Fail("The site's player stopped responding.")));};
            view.KeyDown+=(s,e)=>{
                if(e.KeyCode==Keys.Escape){
                    e.Handled=true;
                    BeginInvoke(new Action(()=>{if(view==web)LeavePlayerFullscreen();}));
                }else if(e.KeyCode==Keys.BrowserBack || (e.Alt && e.KeyCode==Keys.Left)){
                    e.Handled=true;BeginInvoke(new Action(EndSession));
                }else if(e.KeyCode==Keys.F8){
                    e.Handled=true;bar.Visible=!bar.Visible;bar.BringToFront();
                }else if(e.KeyCode==Keys.F7){e.Handled=true;BeginInvoke(new Action(Next));}
            };
            since=DateTime.UtcNow;navCount=0;changing=true;c.Navigate(directory);
            if(stage=="extra"){
                ShowWeb("Back to title",true);
                c.ContainsFullScreenElementChanged+=(s,e)=>{
                    if(view!=web || !shown)return;
                    Toggle(c.ContainsFullScreenElement);bar.Visible=!full;
                };
            }else clock.Start();
        }catch(Exception ex){if(active && g==generation)Fail("The private browser could not open. "+ex.Message);}
    }
    void Status(string text){
        if(text==latest)return;latest=text;
        Tell(new{kind="progress",message=text,site=host,attempt=number+1,total=urls.Length,
            player=stage=="player",sports=stage=="sports",remaining=SecondsLeft()});
        #if VERIFY
        Trace(host+" | "+text);
        #endif
    }
    void OpenSite(int index){
        if(!active || web==null || index<0)return;
        if(index>=urls.Length){
            Fail(stage=="sports"?"No listed player could open. The event is still in the schedule.":season>0?"No site could confirm and play that episode. Try another episode or use View site during a search.":"No matching film started. Try another search or choose a video file.");
            return;
        }
        generation++;
        number=index;if(stage!="sports")stage="find";host=Canon(new Uri(urls[index]).Host);
        matchedYear=String.IsNullOrEmpty(year);
        web.CoreWebView2.IsMuted=true;
        #if VERIFY
        playingFrame=null;
        #endif
        topEdge.Stop();clock.Start();waiting=false;frozen=false;shown=false;latest="";navCount=0;bar.Visible=false;web.SendToBack();
        home.BringToFront();if(!testing)home.Focus();Toggle(false);
        since=DateTime.UtcNow;Status(stage=="sports"?"Opening event player":"Looking for "+film);changing=true;
        web.CoreWebView2.Navigate(urls[index]+(fixtureMode && urls[index].EndsWith("/")?"index.html":""));
    }
    void Next(){if(active && stage!="extra" && number>=0 && !(stage=="sports" && shown && number+1>=urls.Length))OpenSite(number+1);}
    int SecondsLeft(){
        int limit=number<0 ? 15 : fixtureMode ? 6 : stage=="player" ? 42 : 16;
        return Math.Max(0,limit-(int)(DateTime.UtcNow-since).TotalSeconds);
    }
    class State{
        public string status{get;set;} public string[] sites{get;set;}
        public string step{get;set;} public string weight{get;set;}
        public string origin{get;set;}
        public bool yearConfirmed{get;set;}
        public int width{get;set;} public int height{get;set;}
    }
    async Task<State> InspectFrame(State target,int g){
        // Only the visible frame nominated by the title page can start playback.
        // Frame scripts never search, follow links or click site controls.
        string options=json.Serialize(new{target.origin,target.width,target.height,title=film,year=year,season=season,episode=episode,fixture=fixtureMode});
        foreach(var frame in frames.ToArray()){
            if(!active || g!=generation || frozen || changing)return null;
            if(frame.IsDestroyed()!=0)continue;
            var probe=frame.ExecuteScriptAsync("("+playerScript+")("+options+")");
            if(await Task.WhenAny(probe,Task.Delay(1800))!=probe)return null;
            var result=json.Deserialize<State>(await probe);
            if(result==null || String.IsNullOrEmpty(result.status))continue;
            #if VERIFY
            if(result.status=="playing" && g==generation)playingFrame=frame;
            #endif
            return result;
        }
        return new State{status="Connecting to the player",step="player"};
    }
    async Task TickBrowser(){
        if(!active || frozen || scanning || web==null)return;
        var now=DateTime.UtcNow;
        double elapsed=(now-since).TotalSeconds;
        if(waiting || SecondsLeft()==0 || navCount>9){
            if(number<0)Fail(reason!=""?reason:"Couldn’t read FMHY’s video directory. Check your connection or choose a file.");
            else Next();
            return;
        }
        if(changing)return;
        int g=generation;
        scanning=true;
        try{
            var c=web.CoreWebView2;
            if(!WebURL(c.Source) || Canon(new Uri(c.Source).Host)!=host)return;
            // Event pages have their own controls. Never inject the film search script here.
            if(stage=="sports"){ShowWeb("Event player",true);return;}
            string req=json.Serialize(new{title=film,year=year,season=season,episode=episode,episodeTitle=episodeTitle,stage=stage,elapsed=elapsed,fixture=fixtureMode,matchedYear=matchedYear});
            var task=c.ExecuteScriptAsync("(function(req){"+js+"\nreturn navigate(req);})("+req+")");
            if(await Task.WhenAny(task,Task.Delay(2400))!=task || !active || g!=generation)return;
            var a=json.Deserialize<State>(await task);
            if(a==null || !active || g!=generation || frozen)return;
            #if VERIFY
            if(!string.IsNullOrEmpty(a.weight))Trace(a.status+"   "+a.weight);
            #endif
            if(number==-1){
                if(a.sites!=null && a.sites.Length>0){
                    urls=a.sites.Where(u=>WebURL(u)&&Canon(new Uri(u).Host)!=host).GroupBy(u=>Canon(new Uri(u).Host)).Select(group=>group.First()).Take(5).ToArray();
                    #if VERIFY
                    if(directoryCheck){Trace("Directory reachable, parsed "+urls.Length+" distinct sites. No destinations visited.");EndSession();return;}
                    #endif
                    if(checkOnly && urls.Length>0){EndSession(); Tell(new{kind="connection",count=urls.Length});return;}
                    if(urls.Length>0)OpenSite(0);
                }
                return;
            }
            if(a.yearConfirmed)matchedYear=true;
            if(a.status=="embed"){
                if(!WebURL(a.origin) || !matchedYear)return;
                a=await InspectFrame(a,g);
                if(a==null || !active || g!=generation || frozen || changing)return;
            }
            if(!String.IsNullOrEmpty(a.step) && stage!=a.step){
                stage=a.step;
                if(stage=="selected" || stage=="player")since=now;
            }
            switch(a.status){
                case "missing":Next();break;
                case "playing":if(matchedYear)ShowWeb("Playing",false);break;
                case "manual":Status("Waiting for playback · Select View site to take over");break;
                default: if(!String.IsNullOrEmpty(a.status))Status(a.status);break;
            }
        }catch(Exception){ /* A completed navigation may invalidate the previous document. */ }
        finally{ scanning=false;}
    }
    void ShowWeb(string note,bool showbar){
        if(!active||web==null||number<0)return;
        frozen=true;clock.Stop();shown=true;topEdge.Start();
        web.CoreWebView2.IsMuted=testing;
        skip.Visible=stage!="extra" && (stage!="sports" || number+1<urls.Length);
        Toggle(stage!="extra");
        web.BringToFront();notice.Text=host+"     /     "+note+"   ·   Esc shows controls";bar.Visible=showbar;bar.BringToFront();if(!testing)web.Focus();
        #if VERIFY
        Trace("Display "+note);
        #endif
    }
    protected override void OnMouseMove(MouseEventArgs e){
        base.OnMouseMove(e); if(shown && e.Y<6){bar.Visible=true;bar.BringToFront();}
    }
    async void LeavePlayerFullscreen(){
        if(!shown || web==null)return;
        Toggle(false);
        bar.Visible=true;bar.BringToFront();
        // The site may also have made a video or iframe fullscreen inside WebView2.
        var c=web.CoreWebView2;
        if(c.ContainsFullScreenElement){
            try{await c.ExecuteScriptAsync("if(document.fullscreenElement)document.exitFullscreen().catch(()=>{})");}
            catch(InvalidOperationException){ /* The player closed during the request. */ }
        }
    }
    protected override bool ProcessCmdKey(ref Message msg,Keys key){
        if(shown && key==Keys.Escape){LeavePlayerFullscreen();return true;}
        if(shown && key==Keys.BrowserBack){EndSession();return true;}
        if(shown && key==Keys.F8){bar.Visible=!bar.Visible;bar.BringToFront();return true;}
        return base.ProcessCmdKey(ref msg,key);
    }
    void EndSession(){
        ++generation;active=shown=frozen=waiting=changing=false;
        topEdge.Stop();clock.Stop();bar.Visible=false;Toggle(false);
        var old=web;web=null;frames.Clear();
        #if VERIFY
        playingFrame=null;
        #endif
        if(old!=null){Controls.Remove(old);old.Dispose();}
        home.BringToFront();if(!testing)home.Focus();Tell(new{kind=stage=="extra"?"previewClosed":"closed"});
    }
    void Fail(string message){
        if(!active)return;EndSession();
        if(stage=="extra")Tell(new{kind="previewClosed",message=message});
        else Tell(new{kind="error",message=message,diagnostic=checkOnly,sports=stage=="sports"});
        #if VERIFY
        Trace(message);
        #endif
    }
}

