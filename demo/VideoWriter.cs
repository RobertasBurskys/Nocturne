using System;
using System.IO;
using System.Runtime.InteropServices;
using P=System.IntPtr;

// Offline H.264 MP4 writer for the Windows Media Foundation runtime. No SDK installation.
sealed class VideoWriter : IDisposable {
    [DllImport("mfplat.dll")] static extern int MFStartup(int version, int flags);
    [DllImport("mfplat.dll")] static extern int MFShutdown();
    [DllImport("mfreadwrite.dll", CharSet=CharSet.Unicode, ExactSpelling=true)] static extern int MFCreateSinkWriterFromURL(string url,P stream,P attr,out P writer);
    [DllImport("mfplat.dll")] static extern int MFCreateMediaType(out P type);
    [DllImport("mfplat.dll")] static extern int MFCreateMemoryBuffer(int len,out P buf);
    [DllImport("mfplat.dll")] static extern int MFCreateSample(out P sample);
    delegate int GuidSet(P self,ref Guid name,ref Guid value);
    delegate int IntSet(P self,ref Guid name,int value);
    delegate int Int64Set(P self,ref Guid name,long value);
    delegate int AddStream(P self,P mt,out int index);
    delegate int Input(P self,int stream,P mt,P attrs);
    delegate int WriteSample(P self,int stream,P sample);
    delegate int Lock(P self,out P data,P max,P current);
    delegate int CallLong(P self,long value);
    delegate int CallInt(P self,int value);
    delegate int CallPtr(P self,P value);
    delegate int Call(P self);
    static T Fn<T>(P p,int slot) where T:class {
        P fn=Marshal.ReadIntPtr(Marshal.ReadIntPtr(p),slot*P.Size);
        return (T)(object)Marshal.GetDelegateForFunctionPointer(fn,typeof(T));
    }
    static void Check(int result){ if(result<0) Marshal.ThrowExceptionForHR(result); }
    static void Set(P p,string name,string value){
        Guid g=new Guid(name),v=new Guid(value); Check(Fn<GuidSet>(p,24)(p,ref g,ref v)); }
    static void Set(P p,string name,int value){
        Guid g=new Guid(name); Check(Fn<IntSet>(p,21)(p,ref g,value)); }
    static void Pair(P p,string name,int a,int b){
        Guid g=new Guid(name); Check(Fn<Int64Set>(p,22)(p,ref g,((long)a<<32)|(uint)b)); }
    int width,height,fps,index; P writer;
    P VideoType(bool h264){
        P mt; Check(MFCreateMediaType(out mt));
        Set(mt,"48eba18e-f8c9-4687-bf11-0a74c9f96a8f","73646976-0000-0010-8000-00aa00389b71");
        Set(mt,"f7e34c9a-42e8-4714-b74b-cb29d72c35e5",h264?"34363248-0000-0010-8000-00aa00389b71":"00000016-0000-0010-8000-00aa00389b71");
        if(h264) Set(mt,"20332624-fb0d-4d9e-bd0d-cbf6786c102e",1580000);
        Set(mt,"e2724bb8-e676-4806-b4b2-a8d6efb44ccd",2);
        Pair(mt,"1652c33d-d6b2-4012-b834-72030849a37d",width,height);
        Pair(mt,"c459a2e8-3d2c-4e44-b132-fee5156c7bb0",fps,1);
        Pair(mt,"c6376a1e-8d0a-4027-be45-6d9a0ad39bb6",1,1);
        return mt;
    }
    public VideoWriter(string file,int w,int h,int fps){
        width=w; height=h; this.fps=fps;
        Check(MFStartup(0x20070,0)); Check(MFCreateSinkWriterFromURL(Path.GetFullPath(file),P.Zero,P.Zero,out writer));
        P output=VideoType(true),input=VideoType(false);
        Check(Fn<AddStream>(writer,3)(writer,output,out index)); Check(Fn<Input>(writer,4)(writer,index,input,P.Zero));
        Marshal.Release(input); Marshal.Release(output); Check(Fn<Call>(writer,5)(writer));
    }
    public void Frame(int[] data,int n){
        int size=width*height*4; P buff,sample,ptr;
        Check(MFCreateSample(out sample)); Check(MFCreateMemoryBuffer(size,out buff));
        Check(Fn<Lock>(buff,3)(buff,out ptr,P.Zero,P.Zero));
        for(int y=0;y<height;y++) Marshal.Copy(data,(height-y-1)*width,ptr+y*width*4,width);
        Check(Fn<Call>(buff,4)(buff)); Check(Fn<CallInt>(buff,6)(buff,size));
        Check(Fn<CallPtr>(sample,42)(sample,buff)); long start=10000000L*n/fps;
        Check(Fn<CallLong>(sample,36)(sample,start)); Check(Fn<CallLong>(sample,38)(sample,10000000L*(n+1)/fps-start));
        Check(Fn<WriteSample>(writer,6)(writer,index,sample));
        Marshal.Release(sample); Marshal.Release(buff);
    }
    public void Dispose(){
        Check(Fn<Call>(writer,11)(writer)); Marshal.Release(writer); Check(MFShutdown());
    }
}
