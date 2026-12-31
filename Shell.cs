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
[assembly:AssemblyDescription("Private cinema • Windows prototype")]
[assembly:AssemblyVersion("0.1.0.0")]

partial class Shell : Form {
    [DllImport("user32.dll")] static extern bool SetProcessDPIAware();
    [STAThread] static void Main() {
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
    readonly Timer clock=new Timer(){Interval=500};
    WebView2 web;
    string dir="https://fmhy.net/video", profile, js, localUrl, host="", stage="", film="",year="";
    string[] urls=new string[0];
    bool full, active, scanning, waiting, changing, shown, frozen;
    Rectangle restore;
    FormWindowState oldWindow;
    int number, generation, navCount, timeLimit=16;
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
        testing=true; dir=directoryCheck ? "https://fmhy.net/video" : "https://directory.test/directory.html";timeLimit=6;
        profile=Path.Combine(root,"test-profile");
        #endif
        home.Dock=DockStyle.Fill;home.DefaultBackgroundColor=BackColor; Controls.Add(home);
        bar.Dock=DockStyle.Top;bar.Height=55;bar.BackColor=Color.FromArgb(16,19,23);bar.Visible=false;
        var left=Btn("‹  Back",95,DockStyle.Left, delegate{ EndSession(); });
        var skip=Btn("Next site  ›",114,DockStyle.Right, delegate{Next();});
        var collapse=Btn("Hide   F8",108,DockStyle.Right, delegate{bar.Visible=false; if(web!=null)web.Focus();});
        var reload=Btn("Retry",85,DockStyle.Right, delegate{if(web!=null && number>=0) OpenSite(number);});
        notice.Font=new Font("Segoe UI",10);notice.Dock=DockStyle.Fill;notice.TextAlign=ContentAlignment.MiddleLeft;
        notice.Padding=new Padding(12,0,0,0);notice.AutoEllipsis=true;
        bar.Controls.AddRange(new Control[]{notice,left,skip,collapse,reload}); Controls.Add(bar);bar.BringToFront();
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
        js=File.ReadAllText(Path.Combine(root,"app","agent-model.js"))+"\n"+File.ReadAllText(Path.Combine(root,"app","navigate.js"));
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
                    case "open":
                        if(!active && !String.IsNullOrWhiteSpace(a.title) && a.title.Length<=100){
                            checkOnly=false;film=a.title.Trim();year=a.year??"";StartSession();
                        }
                        break;
                    case "check":
                        if(!active){checkOnly=true;film="";year="";StartSession();}
                        break;
                    case "close": EndSession();break;
                    case "skip": if(active && number>=0) Next();break;
                    case "view": if(active && number>=0) ShowWeb("Manual control   ·   Esc returns home",true); break;
                }
            }catch(Exception ex){Tell(new{kind="error",message=ex.Message});}
        };
        #if VERIFY
        c.NavigationCompleted+=(s,e)=>{if(e.IsSuccess)BeginInvoke(new Action(RunTests));};
        #endif
        c.Navigate(localUrl);
    }
    class Command{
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
    async void StartSession(){
        int g=++generation;
        string directory=dir;reason="";
        active=true;waiting=false;shown=false;frozen=false;number=-1;urls=new string[0];
        since=DateTime.UtcNow;latest="";stage="directory";host=Canon(new Uri(directory).Host);
        Status("Reading the video directory");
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
            c.Settings.IsWebMessageEnabled=false;
            #if VERIFY
            if(testing){
                foreach(string domain in new[]{"directory.test","alpha.test","beta.test","dead.test"})
                    c.SetVirtualHostNameToFolderMapping(domain,Path.Combine(root,"fixtures"),CoreWebView2HostResourceAccessKind.DenyCors);
            }
            #endif
            c.NavigationStarting+=(s,e)=>{
                if(view!=web || !active || !WebURL(e.Uri) || Canon(new Uri(e.Uri).Host)!=host){e.Cancel=true;return;}
                changing=true;navCount++;
            };
            c.NavigationCompleted+=(s,e)=>{
                if(view!=web || !active)return;
                #if VERIFY
                if(directoryCheck)Trace("WebView2 directory response "+e.HttpStatusCode+" / "+e.WebErrorStatus);
                #endif
                changing=false;
                if(!e.IsSuccess && e.WebErrorStatus!=CoreWebView2WebErrorStatus.OperationCanceled && !frozen){
                    if(number<0)reason=e.WebErrorStatus==CoreWebView2WebErrorStatus.HostNameNotResolved?"Windows could not resolve fmhy.net. Check whether the site opens in your browser.":"Directory connection failed ("+e.WebErrorStatus+").";
                    waiting=true;
                }
            };
            c.ProcessFailed+=(s,e)=>{if(view==web && e.ProcessFailedKind==CoreWebView2ProcessFailedKind.RenderProcessExited) BeginInvoke(new Action(()=>Fail("The site's player stopped responding.")));};
            view.KeyDown+=(s,e)=>{
                if(e.KeyCode==Keys.Escape || e.KeyCode==Keys.BrowserBack || (e.Alt && e.KeyCode==Keys.Left)){
                    e.Handled=true;BeginInvoke(new Action(EndSession));
                }else if(e.KeyCode==Keys.F8){
                    e.Handled=true;bar.Visible=!bar.Visible;bar.BringToFront();
                }else if(e.KeyCode==Keys.F7){e.Handled=true;BeginInvoke(new Action(Next));}
            };
            since=DateTime.UtcNow;navCount=0;changing=true;c.Navigate(directory);clock.Start();
        }catch(Exception ex){if(active && g==generation)Fail("The private browser could not open. "+ex.Message);}
    }
    void Status(string text){
        if(text==latest)return;latest=text;
        Tell(new{kind="progress",message=text,site=host,attempt=number+1,total=urls.Length});
        #if VERIFY
        Trace(host+" | "+text);
        #endif
    }
    void OpenSite(int index){
        if(!active || web==null || index<0)return;
        if(index>=urls.Length){Fail("No matching film started. Try another search or choose a video file.");return;}
        generation++;
        number=index;stage="find";host=Canon(new Uri(urls[index]).Host);
        topEdge.Stop();clock.Start();waiting=false;frozen=false;shown=false;latest="";navCount=0;bar.Visible=false;web.SendToBack();
        home.BringToFront();home.Focus();Toggle(false);
        since=DateTime.UtcNow;Status("Looking for "+film);changing=true;
        web.CoreWebView2.Navigate(urls[index]+(testing && urls[index].EndsWith("/")?"index.html":""));
    }
    void Next(){if(active && number>=0)OpenSite(number+1);}
    class State{
        public string status{get;set;} public string[] sites{get;set;}
        public string step{get;set;} public string weight{get;set;}
    }
    async Task TickBrowser(){
        if(!active || frozen || scanning || web==null)return;
        var now=DateTime.UtcNow;
        double elapsed=(now-since).TotalSeconds;
        if(waiting || elapsed> (number<0?15:timeLimit) || navCount>9){
            if(number<0)Fail(reason!=""?reason:"Couldn’t read FMHY’s video directory. Check your connection or choose a file.");
            else if(!waiting && (stage=="player" || stage=="selected"))ShowWeb("Check the site's player   ·   Esc returns home",true);
            else Next();
            return;
        }
        if(changing)return;
        int g=generation;
        scanning=true;
        try{
            var c=web.CoreWebView2;
            if(!WebURL(c.Source) || Canon(new Uri(c.Source).Host)!=host)return;
            string req=json.Serialize(new{title=film,year=year,stage=stage,elapsed=elapsed});
            var task=c.ExecuteScriptAsync("(function(req){"+js+"\nreturn navigate(req);})("+req+")");
            if(await Task.WhenAny(task,Task.Delay(2400))!=task || !active || g!=generation)return;
            var a=json.Deserialize<State>(await task);
            if(a==null || !active || g!=generation)return;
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
            if(!String.IsNullOrEmpty(a.step) && stage!=a.step){
                stage=a.step;
                if(stage=="selected" || stage=="player")since=now;
            }
            switch(a.status){
                case "missing":Next();break;
                case "playing":ShowWeb("Playing   ·   Esc returns home",false);break;
                case "manual":ShowWeb("Press Play on the site   ·   Esc returns home",true);break;
                case "embed":ShowWeb("Embedded player   ·   Press OK or select Play",true);break;
                default: if(!String.IsNullOrEmpty(a.status))Status(a.status);break;
            }
        }catch(Exception){ /* A completed navigation may invalidate the previous document. */ }
        finally{ scanning=false;}
    }
    void ShowWeb(string note,bool showbar){
        if(!active||web==null||number<0)return;
        frozen=true;clock.Stop();shown=true;topEdge.Start();
        Toggle(true);
        web.BringToFront();notice.Text=host+"     /     "+note;bar.Visible=showbar;bar.BringToFront();web.Focus();
        #if VERIFY
        Trace("Display "+note);
        #endif
    }
    protected override void OnMouseMove(MouseEventArgs e){
        base.OnMouseMove(e); if(shown && e.Y<6){bar.Visible=true;bar.BringToFront();}
    }
    protected override bool ProcessCmdKey(ref Message msg,Keys key){
        if(shown && (key==Keys.Escape || key==Keys.BrowserBack)){EndSession();return true;}
        if(shown && key==Keys.F8){bar.Visible=!bar.Visible;bar.BringToFront();return true;}
        return base.ProcessCmdKey(ref msg,key);
    }
    void EndSession(){
        ++generation;active=shown=frozen=waiting=changing=false;
        topEdge.Stop();clock.Stop();bar.Visible=false;Toggle(false);
        var old=web;web=null;
        if(old!=null){Controls.Remove(old);old.Dispose();}
        home.BringToFront();home.Focus();Tell(new{kind="closed"});
    }
    void Fail(string message){
        if(!active)return;EndSession();Tell(new{kind="error",message=message,diagnostic=checkOnly});
        #if VERIFY
        Trace(message);
        #endif
    }
}

