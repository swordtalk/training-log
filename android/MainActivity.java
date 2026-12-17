package io.github.swordtalk.traininglog;

import android.app.Activity;
import android.content.Intent;
import android.os.Bundle;
import android.net.Uri;
import android.webkit.*;
import android.widget.Toast;
import android.view.View;
import java.io.*;
import java.util.Collections;

public final class MainActivity extends Activity {
    private static final String ROOT="https://appassets.androidplatform.net/";
    private WebView view;
    private ValueCallback<Uri[]> files;
    private String pending;

    @Override public void onCreate(Bundle saved){
        super.onCreate(saved);
        view=new WebView(this);
        setContentView(view);
        view.setOnApplyWindowInsetsListener((v,insets)->{
            v.setPadding(insets.getSystemWindowInsetLeft(),insets.getSystemWindowInsetTop(),
                insets.getSystemWindowInsetRight(),insets.getSystemWindowInsetBottom());
            return insets;
        });
        view.requestApplyInsets();
        WebSettings s=view.getSettings();
        s.setJavaScriptEnabled(true);
        s.setDomStorageEnabled(true);
        s.setAllowFileAccess(false);
        s.setAllowContentAccess(false);
        s.setMixedContentMode(WebSettings.MIXED_CONTENT_NEVER_ALLOW);
        view.setWebViewClient(new WebViewClient(){
            @Override public boolean shouldOverrideUrlLoading(WebView v, WebResourceRequest r){return true;}
            @Override public WebResourceResponse shouldInterceptRequest(WebView v,WebResourceRequest r){
                String url=r.getUrl().toString();
                if(!url.startsWith(ROOT))return null;
                String file=url.substring(ROOT.length());
                if(!file.matches("index[.]html|style[.]css|app[.]js|core[.]js|studio[.]js|motion[.]js|studio[.]css"))
                    return new WebResourceResponse("text/plain","utf-8",null);
                String type=file.endsWith("js")?"application/javascript":file.endsWith("css")?"text/css":"text/html";
                try{
                    WebResourceResponse response=new WebResourceResponse(type,"utf-8",getAssets().open(file));
                    response.setResponseHeaders(Collections.singletonMap("Content-Security-Policy",
                        "default-src 'self'; style-src 'self' 'unsafe-inline'; connect-src https:; frame-src 'none'; object-src 'none'; base-uri 'none'"));
                    return response;
                }catch(IOException e){return new WebResourceResponse("text/plain","utf-8",null);}
            }
        });
        view.setWebChromeClient(new WebChromeClient(){
            @Override public boolean onShowFileChooser(WebView v, ValueCallback<Uri[]> cb,FileChooserParams opts){
                if(files!=null)files.onReceiveValue(null);
                files=cb;
                startActivityForResult(new Intent(Intent.ACTION_OPEN_DOCUMENT).addCategory(Intent.CATEGORY_OPENABLE).setType("*/*"),10);
                return true;
            }
        });
        view.addJavascriptInterface(new Exporter(),"TrainingAndroid");
        view.loadUrl(ROOT+"index.html");
    }
    public final class Exporter {
        @JavascriptInterface public void saveJson(String json){
            runOnUiThread(()->{
                if(pending!=null)return;
                pending=json;
                startActivityForResult(new Intent(Intent.ACTION_CREATE_DOCUMENT).addCategory(Intent.CATEGORY_OPENABLE)
                    .setType("application/json").putExtra(Intent.EXTRA_TITLE,"training-"+System.currentTimeMillis()+".json"),11);
            });
        }
    }
    @Override protected void onActivityResult(int code,int result,Intent i){
        super.onActivityResult(code,result,i);
        Uri uri=(result==RESULT_OK && i!=null)?i.getData():null;
        if(uri!=null && !"content".equals(uri.getScheme()))uri=null;
        if(code==10 && files!=null){files.onReceiveValue(uri==null?null:new Uri[]{uri});files=null;}
        if(code==11){
            if(uri!=null && pending!=null){
                try(OutputStream stream=getContentResolver().openOutputStream(uri)){
                    stream.write(pending.getBytes("UTF-8"));
                    Toast.makeText(this,"已导出",Toast.LENGTH_SHORT).show();
                }catch(Exception e){Toast.makeText(this,"导出失败",Toast.LENGTH_LONG).show();}
            }
            pending=null;
        }
    }
    @Override public void onBackPressed(){
        view.evaluateJavascript("if(document.getElementById('study').open)document.getElementById('study').close();else if(document.querySelector('dialog[open]'))document.querySelector('#modal .x').click();else if(tab!==0)go(0);else if(confirm('训练会保留。要返回桌面吗？'))'exit'",v->{if("\"exit\"".equals(v))moveTaskToBack(true);});
    }
}
