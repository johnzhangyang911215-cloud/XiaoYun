package cn.desk.codexlight;

import android.annotation.SuppressLint;
import android.app.Activity;
import android.Manifest;
import android.content.pm.PackageManager;
import android.content.BroadcastReceiver;
import android.content.Context;
import android.content.SharedPreferences;
import android.content.Intent;
import android.content.IntentFilter;
import android.os.BatteryManager;
import android.graphics.Color;
import android.net.LocalServerSocket;
import android.net.LocalSocket;
import android.net.LocalSocketAddress;
import android.os.Bundle;
import android.os.SystemClock;
import android.os.Handler;
import android.os.Looper;
import android.view.View;
import android.view.WindowManager;
import android.webkit.JavascriptInterface;
import android.webkit.WebResourceRequest;
import android.webkit.WebSettings;
import android.webkit.WebView;
import android.webkit.WebViewClient;
import java.io.ByteArrayOutputStream;
import java.io.IOException;
import java.io.InputStream;
import java.io.OutputStream;
import java.nio.charset.StandardCharsets;
import java.time.LocalDateTime;
import org.json.JSONException;
import org.json.JSONObject;

/** Local status screen. Only authenticated Wi-Fi datagrams or a USB debugging bridge. */
public final class MainActivity extends Activity {
    private static final String SOCKET = "cn.desk.codexlight.v1";
    private volatile boolean destroyed;
    private volatile LocalSocket active;
    private volatile LocalServerSocket server;
    private WebView web;
    private boolean pageReady;
    private String latest;
    private long latestTime;
    private volatile boolean foreground;
    private WifiLink wifi;
    private volatile String battery="-1,-1,0";
    private String displayState="offline";
    private String currentSign="";
    private final DeskStories.Door door=new DeskStories.Door();
    private DeskStories.Mailbox mail;
    private long lastFace=-10000;
    private void saveMail(){
        getSharedPreferences("desk-mail",MODE_PRIVATE).edit()
                .putInt("total",mail.baseline()).putInt("pending",mail.pending()).apply();
    }
    private long renderSequence;
    private volatile String renderedSign="";
    private volatile long renderedAt;
    private void clearConfirmation(){
        renderSequence++;
        renderedSign="";
    }
    // Echo only a recent foreground render. The sender compares it with the requested sign.
    private String acknowledgement(){
        String sign=renderedSign;
        return foreground&&!sign.isEmpty()&&SystemClock.elapsedRealtime()-renderedAt<3500
                ? battery+","+sign+door.suffix(sign,SystemClock.elapsedRealtime()) : battery;
    }
    private boolean externalPower=true;
    private int batteryPercent=-1, batteryTemp=-1;
    private boolean giveScreenBack=false;
    private final Runnable releaseScreen=()->{
        if(!destroyed && foreground && !externalPower && displayState.equals("offline")) {
            getWindow().clearFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON);
        }
    };
    private void updateScreenPolicy(){
        boolean disconnected=foreground && !externalPower && displayState.equals("offline");
        if(giveScreenBack==disconnected) return;
        giveScreenBack=disconnected;
        ui.removeCallbacks(releaseScreen);
        if(disconnected) ui.postDelayed(releaseScreen,120000);
        else getWindow().addFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON);
    }
    private final BroadcastReceiver gauge = new BroadcastReceiver() {
        @Override public void onReceive(Context c, Intent event){
            int level = event.getIntExtra(BatteryManager.EXTRA_LEVEL,-1);
            int temp = event.getIntExtra(BatteryManager.EXTRA_TEMPERATURE,-1);
            int plugged = event.getIntExtra(BatteryManager.EXTRA_PLUGGED,0);
            battery=level+","+temp+","+plugged;
            externalPower=plugged!=0;
            batteryPercent=level;batteryTemp=temp;
            if(!cameraPowerOK())stopVision(temp>=380?"hot":"low");
            updateScreenPolicy();
            refreshBrightness();
            if (foreground && pageReady && !destroyed) {
                web.evaluateJavascript("window.pixelBattery(" + level + "," + temp + "," + plugged + ")",null);
            }
        }
    };
    private volatile long lastUsb = -10000;
    private final Handler ui=new Handler(Looper.getMainLooper());
    private final Runnable expire = () -> {
        if (!destroyed && SystemClock.elapsedRealtime()-latestTime>=5900) {
            displayOffline();
        }
    };
    private void displayOffline() {
        latest=null;
        displayState="offline";
        currentSign="";
        door.clear();
        clearConfirmation();
        stopVision("lost");
        updateScreenPolicy();
        refreshBrightness();
        drawLatest();
    }
    private final DeskBrightness brightness=new DeskBrightness();
    private String lastLightScript;
    private final BroadcastReceiver clockChanges=new BroadcastReceiver(){
        @Override public void onReceive(Context context, Intent event) {
            if(foreground && !destroyed) refreshBrightness();
        }
    };
    private boolean sleepy=false;
    private void refreshBrightness(){
        brightness.update(LocalDateTime.now());
        WindowManager.LayoutParams params=getWindow().getAttributes();
        float light=brightness.level(displayState,!currentSign.isEmpty(),sleepy,batteryTemp);
        if(params.screenBrightness!=light){params.screenBrightness=light;getWindow().setAttributes(params);}
        if(!foreground || !pageReady || destroyed)return;
        String script="window.pixelBrightness("+brightness.dark()+","+brightness.manual()+","+
                JSONObject.quote(brightness.nextChange().toString())+")";
        if(!script.equals(lastLightScript)){
            web.evaluateJavascript(script,null);
            lastLightScript=script;
        }
    }

    @SuppressWarnings("deprecation")
    private void fullScreen() {
        getWindow().getDecorView().setSystemUiVisibility(
            View.SYSTEM_UI_FLAG_IMMERSIVE_STICKY | View.SYSTEM_UI_FLAG_LAYOUT_STABLE |
            View.SYSTEM_UI_FLAG_LAYOUT_FULLSCREEN | View.SYSTEM_UI_FLAG_FULLSCREEN |
            View.SYSTEM_UI_FLAG_LAYOUT_HIDE_NAVIGATION | View.SYSTEM_UI_FLAG_HIDE_NAVIGATION);
    }
    private static final int CAMERA_PROMPT=801;
    private PetCamera eyes;
    // Session-only permission intent. This is never stored in preferences or restored on relaunch.
    private int requested=0;
    private boolean waitingForPermission;
    private long requestedAt;
    private String outstandingNotice="";
    private boolean cameraPowerOK(){
        return VisionMath.safePower(batteryPercent,batteryTemp,externalPower);
    }
    private void visionUi(int mode,String code){
        if (!code.isEmpty())outstandingNotice=code;
        if (destroyed || !pageReady || !foreground) return;
        web.evaluateJavascript("if(window.pixelVision) window.pixelVision("+mode+","+JSONObject.quote(outstandingNotice)+")",null);
        outstandingNotice="";
    }
    private void stopVision(String code){
        lastFace=-10000;
        boolean wasOn=eyes!=null||requested!=0;
        requested=0;waitingForPermission=false;
        PetCamera old=eyes;
        eyes=null;
        if(old!=null)old.close();
        if(wasOn)visionUi(0,code);
    }
    private void chooseVision(int mode){
        if(mode==0){stopVision("");visionUi(0,"");return;}
        if(mode!=VisionMath.FOLLOW&&mode!=VisionMath.EXPRESS)return;
        if(destroyed || !foreground || !pageReady || !hasWindowFocus() || eyes!=null || waitingForPermission)return;
        if(!VisionMath.accepts(displayState,!currentSign.isEmpty())||!getSharedPreferences("display",MODE_PRIVATE).getBoolean("pet",true)){
            visionUi(0,"lost");return;
        }
        if(!cameraPowerOK()){visionUi(0,batteryTemp>=380?"hot":"low");return;}
        requested=mode;requestedAt=SystemClock.elapsedRealtime();
        if(checkSelfPermission(Manifest.permission.CAMERA)!=PackageManager.PERMISSION_GRANTED) {
            waitingForPermission=true;
            requestPermissions(new String[]{Manifest.permission.CAMERA},CAMERA_PROMPT);
        } else startRequested();
    }
    @Override public void onRequestPermissionsResult(int code,String[] permissions,int[] results){
        super.onRequestPermissionsResult(code,permissions,results);
        if(code!=CAMERA_PROMPT||!waitingForPermission)return;
        waitingForPermission=false;
        if(results.length!=1||results[0]!=PackageManager.PERMISSION_GRANTED){stopVision("permission");return;}
        startRequested();
    }
    @SuppressWarnings("deprecation")
    private void startRequested(){
        if(requested==0||waitingForPermission||destroyed||!foreground||!hasWindowFocus())return;
        long now=SystemClock.elapsedRealtime();
        if(now-requestedAt>90000||!cameraPowerOK()||!VisionMath.accepts(displayState,!currentSign.isEmpty())||now-latestTime>=6000){
            stopVision("lost");return;
        }
        if(checkSelfPermission(Manifest.permission.CAMERA)!=PackageManager.PERMISSION_GRANTED){stopVision("permission");return;}
        int mode=requested;requested=0;
        eyes=new PetCamera(this,getWindowManager().getDefaultDisplay(),mode,visionListener);
        visionUi(-1,"");eyes.start();
    }
    private final PetCamera.Listener visionListener=new PetCamera.Listener(){
        public void opened(PetCamera source){
            ui.post(()->{if(eyes==source&&foreground&&!destroyed)visionUi(source.mode,"");});
        }
        public void signal(PetCamera source,VisionMath.Signal sample){
            ui.post(()->{
                if(eyes!=source||!foreground||destroyed||!pageReady||!VisionMath.accepts(displayState,!currentSign.isEmpty()))return;
                if(sample==null)web.evaluateJavascript("window.pixelFace(null)",null);
                else if(sample.valid()){
                    lastFace=SystemClock.elapsedRealtime();
                    String msg="window.pixelFace("+sample.x+","+sample.y+","+sample.tilt+","+sample.smile+","+sample.wink+")";
                    web.evaluateJavascript(msg,null);
                }
            });
        }
        public void failed(PetCamera source,String reason){
            ui.post(()->{ if(eyes==source&&!destroyed)stopVision(reason); });
        }
    };
    private final BroadcastReceiver screenOff=new BroadcastReceiver(){
        @Override public void onReceive(Context c,Intent i){
            if(Intent.ACTION_SCREEN_OFF.equals(i.getAction())){clearConfirmation();stopVision("");}
        }
    };
    public final class Brightness {
        private boolean mayInteract() {
            return !destroyed&&foreground&&pageReady&&hasWindowFocus()&&latest!=null
                    &&SystemClock.elapsedRealtime()-latestTime<6000;
        }
        @JavascriptInterface public void knock(){
            runOnUiThread(()->{
                if(!mayInteract()||currentSign.isEmpty()||!currentSign.equals(renderedSign))return;
                long now=SystemClock.elapsedRealtime();
                if(now-renderedAt>3500||!door.ring(now))return;
                web.performHapticFeedback(android.view.HapticFeedbackConstants.KEYBOARD_TAP);
                drawLatest();
            });
        }
        @JavascriptInterface public void claimMail(int displayed){
            runOnUiThread(()->{
                if(!mayInteract()||!currentSign.isEmpty()||
                        (!"idle".equals(displayState)&&!"done".equals(displayState)))return;
                int count=mail.claim(displayed);
                if(count<1)return;
                saveMail();
                drawLatest();
                web.evaluateJavascript("window.pixelSigned("+count+")",null);
            });
        }
        @JavascriptInterface public void vision(int mode){
            runOnUiThread(()->{ if(!destroyed)chooseVision(mode); });
        }
        @JavascriptInterface public boolean petMode() {
            return getSharedPreferences("display",MODE_PRIVATE).getBoolean("pet",true);
        }
        @JavascriptInterface public boolean compactLoad(){
            return getSharedPreferences("display",MODE_PRIVATE).getBoolean("compactLoad",false);
        }
        @JavascriptInterface public void setCompactLoad(boolean compact){
            getSharedPreferences("display",MODE_PRIVATE).edit().putBoolean("compactLoad",compact).apply();
        }
        @JavascriptInterface public void setPetMode(boolean enabled){
            if(!enabled)runOnUiThread(()->stopVision(""));
            getSharedPreferences("display",MODE_PRIVATE).edit().putBoolean("pet",enabled).apply();
        }
        @JavascriptInterface public void pat(){
            runOnUiThread(() -> {
                if (!destroyed && foreground) web.performHapticFeedback(android.view.HapticFeedbackConstants.KEYBOARD_TAP);
            });
        }
        @JavascriptInterface public void sleepy(boolean sleeping) {
            runOnUiThread(() -> {
                if (destroyed) return;
                sleepy=sleeping;
                refreshBrightness();
            });
        }
        @JavascriptInterface public void dim(final boolean dimmed) {
            runOnUiThread(() -> {
                if (destroyed || !foreground) return;
                brightness.update(LocalDateTime.now());
                brightness.select(dimmed);
                lastLightScript=null;
                refreshBrightness();
            });
        }
    }
    @Override @SuppressLint("SetJavaScriptEnabled")
    protected void onCreate(Bundle bundle) {
        super.onCreate(bundle);
        SharedPreferences saved=getSharedPreferences("desk-mail",MODE_PRIVATE);
        mail=new DeskStories.Mailbox(saved.getInt("total",-1),saved.getInt("pending",0));
        getWindow().addFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON);
        refreshBrightness();
        fullScreen();
        web = new WebView(this);
        web.setBackgroundColor(Color.BLACK);
        web.setOverScrollMode(View.OVER_SCROLL_NEVER);
        WebSettings settings = web.getSettings();
        settings.setJavaScriptEnabled(true);
        settings.setAllowFileAccess(false);
        settings.setAllowContentAccess(false);
        settings.setBlockNetworkLoads(true);
        settings.setSupportZoom(false);
        settings.setCacheMode(WebSettings.LOAD_NO_CACHE);
        settings.setJavaScriptCanOpenWindowsAutomatically(false);
        web.addJavascriptInterface(new Brightness(), "PixelLight");
        web.setWebViewClient(new WebViewClient() {
            @Override public boolean shouldOverrideUrlLoading(WebView view, WebResourceRequest req) { return true; }
            @Override public void onPageFinished(WebView view, String url) {
                pageReady = true;
                lastLightScript=null;
                refreshBrightness();
                drawLatest();
            }
        });
        setContentView(web);
        web.loadUrl("file:///android_asset/index.html");
        registerReceiver(gauge, new IntentFilter(Intent.ACTION_BATTERY_CHANGED));
        registerReceiver(screenOff,new IntentFilter(Intent.ACTION_SCREEN_OFF));
        // System clock events work even with both Mac transports disconnected.
        IntentFilter clock=new IntentFilter(Intent.ACTION_TIME_TICK);
        clock.addAction(Intent.ACTION_TIME_CHANGED);
        clock.addAction(Intent.ACTION_TIMEZONE_CHANGED);
        registerReceiver(clockChanges,clock);
        wifi=new WifiLink(getApplicationContext(),new WifiLink.Receiver(){
            public boolean live(){return foreground&&!destroyed;}
            public boolean show(JSONObject packet) throws JSONException{
                if(SystemClock.elapsedRealtime()-lastUsb<1500) return false;
                return present(packet,"Wi-Fi");
            }
            public String acknowledgement(){return MainActivity.this.acknowledgement();}
        });
        new Thread(wifi, "Status-WiFi").start();
        new Thread(this::listen, "Status-USB").start();
    }
    private void drawLatest() {
        if (destroyed || !pageReady || !foreground) return;
        String value = latest != null && SystemClock.elapsedRealtime()-latestTime < 6000
            ? latest : "{\"state\":\"offline\"}";
        String script="window.pixelStatus(" + value + "," + mail.pending()+","+
                door.stage(SystemClock.elapsedRealtime())+")";
        if(currentSign.isEmpty()||!hasWindowFocus()){
            clearConfirmation();
            web.evaluateJavascript(script,null);
            return;
        }
        final String sign=currentSign;
        final long seq=++renderSequence;
        web.evaluateJavascript(script,result->{
            if(destroyed||seq!=renderSequence||!JSONObject.quote(sign).equals(result))return;
            web.postVisualStateCallback(seq,new WebView.VisualStateCallback(){
                @Override public void onComplete(long requestId){
                    if(requestId!=renderSequence||destroyed||!foreground||!hasWindowFocus()
                            ||!web.isShown()||!web.isAttachedToWindow()||!currentSign.equals(sign))return;
                    renderedAt=SystemClock.elapsedRealtime();
                    renderedSign=sign;
                }
            });
        });
    }
    @Override protected void onResume() {
        super.onResume();
        foreground = true;
        updateScreenPolicy();
        fullScreen();
        web.onResume();
        lastLightScript=null;
        refreshBrightness();
        if(eyes==null&&requested==0)visionUi(0,"");
        if (latest == null || SystemClock.elapsedRealtime()-latestTime>=6000) displayOffline();
        else drawLatest();
        startRequested();
    }
    @Override protected void onPause() {
        if(eyes!=null) stopVision("");
        clearConfirmation();
        foreground = false;
        updateScreenPolicy();
        web.onPause();
        super.onPause();
    }
    @Override protected void onStop(){
        stopVision("");
        super.onStop();
    }
    @Override public void onWindowFocusChanged(boolean focus) {
        super.onWindowFocusChanged(focus);
        if (focus) {fullScreen();startRequested();}
        else clearConfirmation();
    }
    private void listen() {
        while (!destroyed) {
            try (LocalServerSocket listener = new LocalServerSocket(SOCKET)) {
                server = listener;
                while (!destroyed) {
                    try (LocalSocket client = listener.accept()) {
                        if (destroyed) break;
                        // The remote end of an adb forward is adbd, not an Internet client.
                        int peer = client.getPeerCredentials().getUid();
                        if (peer != 2000 && peer != 0) continue;
                        active = client;
                        client.setSoTimeout(6500);
                        stream(client.getInputStream(), client.getOutputStream());
                    } catch (IOException | JSONException | IllegalArgumentException ignored) {
                        // A cable disconnect is expected. The page independently expires its status.
                    } finally { active = null; }
                }
            } catch (IOException e) {
                if (!destroyed) SystemClock.sleep(850);
            } finally { server = null; }
        }
    }
    private void stream(InputStream in, OutputStream out) throws IOException, JSONException {
        final ByteArrayOutputStream line = new ByteArrayOutputStream(128);
        while (!destroyed) {
            int b = in.read();
            if (b == -1) return;
            if (b != 10) {
                if (line.size() > 255) return;
                line.write(b);
                continue;
            }
            JSONObject input = new JSONObject(line.toString("UTF-8"));
            line.reset();
            if (input.has("pair")) wifi.pair(input.getString("pair"),input.getLong("stamp"));
            lastUsb=SystemClock.elapsedRealtime();
            if (!present(input,"USB")) return;
            String ack="OK "+WifiLink.address()+" "+acknowledgement()+" "+(foreground?"1":"0")+"\n";
            out.write(ack.getBytes(StandardCharsets.US_ASCII));
            out.flush();
        }
    }
    private boolean present(JSONObject input,String link) throws JSONException {
        String state = input.getString("state");
        if (!state.matches("idle|running|approval|done|offline|unknown|failed|interrupted")) return false;
        // Rebuild the message from a closed vocabulary before passing it to the local view.
        JSONObject packet = new JSONObject();
        packet.put("state",state);
        String board=input.optString("board","");
        final boolean remote="overtime".equals(board)||"office".equals(board);
        if(remote)packet.put("board",board);
        final int wins=input.optInt("wins",-1);
        final String knock=input.optString("door","");
        packet.put("count",Math.max(0,Math.min(999,input.optInt("count",0))));
        packet.put("seconds",Math.max(0,Math.min(31536000,input.optInt("seconds",0))));
        // A missing or out-of-range reading is not a measurement of zero.
        for(String metric:new String[]{"cpu","ram"}){
            Object value=input.opt(metric);
            if(value instanceof Integer && (Integer)value>=0 && (Integer)value<=100)packet.put(metric,value);
        }
        packet.put("link",link);
        packet.put("battery",battery);
        final String value = packet.toString();
        final boolean pat = !remote && input.optBoolean("pat",false) &&
                (state.equals("idle") || state.equals("running") || state.equals("done"));
        final long time = SystemClock.elapsedRealtime();
        runOnUiThread(() -> {
            if (destroyed) return;
            displayState=state;
            String sign=remote?board:"";
            if(!sign.equals(currentSign))clearConfirmation();
            currentSign=sign;
            door.update(sign,knock,time);
            // More than one completion or a reconnect may include events we didn't actually see.
            boolean seen=!remote&&foreground&&pageReady&&hasWindowFocus()&&eyes!=null
                    &&time-lastFace<2500&&time-latestTime<3500&&"done".equals(state);
            if(mail.observe(wins,seen))saveMail();
            if(remote)stopVision("");
            else if(!VisionMath.accepts(state,false))stopVision("approval".equals(state)?"approval":"lost");
            updateScreenPolicy();
            refreshBrightness();
            latest = value; latestTime = time;
            ui.removeCallbacks(expire);
            ui.postDelayed(expire,6000);
            drawLatest();
            if (pat && foreground && pageReady) {
                web.evaluateJavascript("if(window.petCloud) window.petCloud()",null);
            }
        });
        return true;
    }
    @Override protected void onDestroy() {
        destroyed = true;
        stopVision("");
        unregisterReceiver(clockChanges);
        unregisterReceiver(screenOff);
        ui.removeCallbacks(expire);
        ui.removeCallbacks(releaseScreen);
        unregisterReceiver(gauge);
        wifi.stop();
        final LocalSocket client = active;
        final LocalServerSocket listener = server;
        new Thread(() -> {
            try { if (client != null) client.close(); } catch (IOException ignored) {}
            // Wake accept() even on Android builds where closing it from a different thread does not.
            try (LocalSocket wake = new LocalSocket()) {
                if (listener != null) wake.connect(new LocalSocketAddress(SOCKET));
            } catch (IOException ignored) {}
            try { if (listener != null) listener.close(); } catch (IOException ignored) {}
        },"Status-Close").start();
        web.removeJavascriptInterface("PixelLight");
        web.destroy();
        super.onDestroy();
    }
}
