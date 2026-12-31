// Umbra. Compile with csc /optimize+ /r:System.Drawing.dll Umbra.cs VideoWriter.cs
using System;
using System.Threading.Tasks;
using System.Drawing;
using System.Drawing.Imaging;
using System.Runtime.InteropServices;
using System.Diagnostics;
class Umbra {
    const int W=1280,H=720,F=24,N=F*16,BW=1408,BH=816;
    struct ColorF {
        public double r,g,b;
        public ColorF(double a,double c,double d){r=a;g=c;b=d;}
    }
    static ColorF[] bg=new ColorF[BW*BH];
    static double[] seeds=new double[65536], beams=new double[16384], flares=new double[16384];
    static int[] image=new int[W*H];
    static double Saturate(double a){return a>1?1:(a<0?0:a);}
    static double Smooth(double a){a=Saturate(a); return a*a*(3-2*a);}
    static double Lerp(double a,double b,double f){return a+f*(b-a);}
    static double Noise(double u,double v){
        int x=(int)Math.Floor(u),y=(int)Math.Floor(v); double sx=Smooth(u-x),sy=Smooth(v-y);
        int i=x&255,j=(x+1)&255,m=(y&255)<<8,n=((y+1)&255)<<8;
        return Lerp(Lerp(seeds[i+m],seeds[j+m],sx),Lerp(seeds[i+n],seeds[j+n],sx),sy);
    }
    static double Fbm(double u,double v,int n){
        double q=0.0,g=.57;
        for(int i=0;i<n;i++){
           q+=Noise(u,v)*g; double x=1.65*u+1.24*v; v=-1.24*u+1.65*v+15.8; u=x+32.1;g*=.52;
        }return q;
    }
    static void Prepare(){
        Random rng=new Random(25072);
        for(int i=0;i<seeds.Length;i++)seeds[i]=rng.NextDouble();
        for(int i=0;i<beams.Length;i++){
            double a=2*Math.PI*i/beams.Length, x=Math.Cos(a),y=Math.Sin(a);
            double q=Fbm(x*12,y*12,7);
            beams[i]=.1+q*q*2.2; flares[i]=.6+1.3*Fbm(x*64,y*64,5);
        }
        Parallel.For(0,BH,delegate(int y){
            for(int x=0;x<BW;x++){
                double u=(x-BW*.5)/BH,v=(y-BH*.5)/BH,light=Saturate(1.1-(u*u+v*v)*.95);
                double warp=Fbm(4*u,5*v,6)-.57,d=v+u*.31+.10+warp*.38;
                double fog=Fbm(4*u+warp,5*v+warp,8);
                double wisps=Fbm(15*u+warp*3,13*d,6);
                double filament=1.0/(1+350*d*d);
                double clouds=Saturate(fog*.86+wisps*.7-.43);
                double level=clouds*clouds*(.48+filament*1.35)*light;
                double t=Smooth(.51+u*.83+v*.48+warp*.78);
                double dust=seeds[(x*39+y*2371)&65535]*1.6;
                bg[y*BW+x]=new ColorF(1+dust+level*(14+59*t),4+3*light+dust+level*(67-32*t),10+4*light+dust+level*(88-65*t));
            }
        });
        for(int j=0;j<8900;j++){
            int x=rng.Next(12,BW-13),y=rng.Next(12,BH-13);
            double w=Math.Pow(rng.NextDouble(),7),g=(w*103+8)*rng.NextDouble()+2;
            if(j<60) g+=78;
            double r=rng.NextDouble()*.54+.55,b=1.72-r*.68;
            int n=g<40?1:(g<90?4:11);
            for(int i=-n;i<=n;i++)for(int k=-n;k<=n;k++){
                int id=(y+k)*BW+x+i;double d=i*i+k*k;
                double star=g*Math.Exp(-d/(.55+.006*g))+.08*g*Math.Exp(-d*.13);
                if(g>95)star+=g*(Math.Exp(-i*i*.9-k*k*.031)+Math.Exp(-k*k*.9-i*i*.03))*.18;
                bg[id].r+=star*r;bg[id].g+=star;bg[id].b+=star*b;
            }
        }
    }
    static int Tone(double v){
        if(v<160)return (int)v;
        return (int)(255-9025/(v-65));
    }
    static void Render(double t){
        double p=Smooth(t*.96+.02);
        double cx=W*(.554-.112*p),cy=H*(.565-.132*p),radius=H*(.445-.157*p);
        double angle=-.82+1.08*p,ax=Math.Cos(angle),ay=Math.Sin(angle);
        double dip=2*p-1;
        double strength=.045+2*dip*dip+.82*Math.Exp(-200*(p-.765)*(p-.765));
        double dx=cx+ax*radius,dy=cy+ay*radius;
        double zoom=1.0+.056*t,offX=52-35*t,offY=17+15*t;
        Parallel.For(0,H,delegate(int y) {
            double hy=y-dy;
            double line=strength*(.9/(1+hy*hy*.8)+.28/(1+hy*hy*.016)+.126/(1+hy*hy*.0012));
            int iy=(int)(y*zoom+offY); double fracY=y*zoom+offY-iy;
            for(int x=0;x<W;x++){
                double ux=x-cx,uy=y-cy,dist=Math.Sqrt(ux*ux+uy*uy),z=dist-radius;
                double d=Math.Max(.02,dist),sun=Saturate(.5+.5*(ux*ax+uy*ay)/d);
                double hot=sun*sun; hot*=hot;hot*=hot;
                int a=(int)(Math.Atan2(uy,ux)*2607.59459)&16383;
                double f=beams[a], h=flares[a];
                double e=ux*ax+uy*ay;
                double r=0,g=0,b=0;
                double visible=Smooth(z+1.0);
                if(visible>0){
                    double s=x*zoom+offX; int ix=(int)s;double fracX=s-ix;
                    int i=ix+iy*BW;
                    ColorF m=bg[i],n=bg[i+1],o=bg[i+BW],l=bg[i+BW+1];
                    r=Lerp(Lerp(m.r,n.r,fracX),Lerp(o.r,l.r,fracX),fracY)*visible;
                    g=Lerp(Lerp(m.g,n.g,fracX),Lerp(o.g,l.g,fracX),fracY)*visible;
                    b=Lerp(Lerp(m.b,n.b,fracX),Lerp(o.b,l.b,fracX),fracY)*visible;
                }
                double cold=.22+.83*(1-hot);
                double storm=1.0/(1+Math.Abs(z)*.015);
                double ring=1/(1+z*z*(z>0?.095:.4));
                double rays=visible*storm*storm*(.34+.68*f);
                double ice=cold*(ring*95+39*rays+13*storm*storm);
                double gold=(.18+hot*2.65)*(.67+strength*.33)*(ring*200*h+48*rays+16*storm*storm);
                double arc=(.5+.48*h)/(1+Math.Abs(z)*Math.Abs(z)*.95);
                if(z<0){
                    double shade=1-visible;
                    double mist=shade*(5+storm*storm*25);
                    r+=shade*2+mist*.18;g+=shade*3+mist*.48;b+=shade*7+mist*.90;
                }
                r+=ice*.25+gold*1.47+arc*72;
                g+=ice*.81+gold*.60+arc*130;
                b+=ice*1.01+gold*.20+arc*158;
                double hx=x-dx,sd2=hx*hx+hy*hy;
                double bloom=strength*(500/(1+sd2*.0012)+95/(1+sd2*.00005)+1700/(1+sd2*.012));
                double streak=line*110/(1+hx*hx*.000021);
                r+=bloom*1.08+streak;
                g+=bloom*.51+streak*.61;
                b+=bloom*.14+streak*.37;
                // A thin, bright, grazing solar crescent at second and third contact.
                double crescent=Smooth(((e/d-.988)*102-1+strength*2.52*h-z)*.84)*visible;
                r+=crescent*1110;g+=crescent*907;b+=crescent*660;
                image[y*W+x]=unchecked((int)0xff000000)|(Tone(r)<<16)|(Tone(g)<<8)|Tone(b);
            }
        });
    }
    static void Still(string path){
        GCHandle handle=GCHandle.Alloc(image,GCHandleType.Pinned);
        using(Bitmap b=new Bitmap(W,H,W*4,PixelFormat.Format32bppArgb,handle.AddrOfPinnedObject())){
            b.Save(path,ImageFormat.Jpeg);
        }
        handle.Free();
    }
    static void Main(string[] args){
        Stopwatch sw=Stopwatch.StartNew();
        Prepare(); Render(.75); Still("umbra.jpg");
        if(args.Length>0){Render(.5);Still("middle.jpg");Render(.055);Still("start.jpg");return;}
        using(VideoWriter file=new VideoWriter("umbra.mp4",W,H,F)){
            for(int i=0;i<N;i++){Render(i/(N-1.0));file.Frame(image,i);if(i%48==0)Console.WriteLine("{0}/{1} after {2:0.0}s",i,N,sw.Elapsed.TotalSeconds);}
        }
    }
}

