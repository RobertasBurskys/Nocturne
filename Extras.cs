using System;
using System.Net;
using System.Net.Http;
using System.Text.RegularExpressions;
using System.Threading;

partial class Shell {
    // The home view supplies IDs only. Never navigate to a URL from a metadata response.
    static string MediaPage(Command a){
        if((a.media!="movie" && a.media!="tv") || !Regex.IsMatch(a.tmdb??"",@"\A[1-9][0-9]{0,9}\z"))return null;
        return "https://www.themoviedb.org/"+a.media+"/"+a.tmdb+"/";
    }
    static string PreviewLink(Command a){
        if(!Regex.IsMatch(a.imdb??"",@"\Att[0-9]{7,10}\z"))return null;
        string title="https://www.imdb.com/title/"+a.imdb+"/";
        switch(a.mode){
            case "imdb":return title+"reviews/";
            case "videos":return title+"videogallery/";
            case "reviews":return MediaPage(a)==null?null:MediaPage(a)+"reviews";
            case "trailer":
                if(!Regex.IsMatch(a.videoId??"",@"\A[A-Za-z0-9_-]{11}\z"))return null;
                return "https://www.youtube.com/watch?v="+a.videoId;
            case "search":
                if(String.IsNullOrWhiteSpace(a.title) || a.title.Length>120)return null;
                return "https://www.youtube.com/results?search_query="+Uri.EscapeDataString(a.title+" official trailer");
            default:return null;
        }
    }
    static readonly HttpClient infoClient=new HttpClient(new HttpClientHandler{
        AllowAutoRedirect=false,UseCookies=false,
        AutomaticDecompression=DecompressionMethods.GZip|DecompressionMethods.Deflate
    }){MaxResponseContentBufferSize=900000};
    static string SupplementPath(string mode){
        switch(mode){
            case "reviews":case "videos":return "/"+mode;
            case "similar":return "/remote/recommendations";
            case "identity":return "";
            default:return null;
        }
    }
    async void LoadSupplement(Command a){
        var rootUrl=MediaPage(a);
        var path=SupplementPath(a.mode);
        string html="";
        if(rootUrl!=null && path!=null){
            try{
                using(var timeout=new CancellationTokenSource(6500)){
                    var uri=new Uri(rootUrl.TrimEnd('/')+path);
                    for(int i=0;i<3;i++){
                        using(var response=await infoClient.GetAsync(uri,timeout.Token)){
                            #if VERIFY
                            Trace("Metadata "+a.mode+" HTTP "+(int)response.StatusCode+" "+uri.AbsolutePath);
                            #endif
                            if(response.StatusCode==HttpStatusCode.OK){
                                if(response.Content.Headers.ContentType!=null && response.Content.Headers.ContentType.MediaType=="text/html"){
                                    var page=await response.Content.ReadAsStringAsync();
                                    if(a.mode=="identity"){
                                        // Resolve the title only when its recommendation is selected.
                                        html=Regex.Match(page,@"https://(?:www\.)?imdb\.com/title/(tt[0-9]{7,10})\b").Groups[1].Value;
                                    }else if(page.Length<650000)html=page;
                                }
                                break;
                            }
                            var dest=response.Headers.Location;
                            if(dest==null || (int)response.StatusCode<300 || (int)response.StatusCode>=400)break;
                            uri=new Uri(uri,dest);
                            if(!WebURL(uri.AbsoluteUri) || uri.Host!="www.themoviedb.org" ||
                                !Regex.IsMatch(uri.AbsolutePath,@"\A/"+a.media+"/"+a.tmdb+@"(?:-[^/]+)?"+path+@"/?\z"))break;
                        }
                    }
                }
            }catch(HttpRequestException ex){
                #if VERIFY
                Trace("Metadata "+ex.GetBaseException().Message);
                #else
                System.Diagnostics.Debug.WriteLine(ex.Message);
                #endif
            }catch(OperationCanceledException){}catch(UriFormatException){}
        }
        if(!IsDisposed)Tell(new{kind="supplement",request=a.request,html=html});
    }
}
