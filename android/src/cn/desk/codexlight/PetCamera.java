package cn.desk.codexlight;

import android.annotation.SuppressLint;
import android.content.Context;
import android.graphics.ImageFormat;
import android.graphics.Rect;
import android.hardware.camera2.CameraAccessException;
import android.hardware.camera2.CameraCaptureSession;
import android.hardware.camera2.CameraCharacteristics;
import android.hardware.camera2.CameraDevice;
import android.hardware.camera2.CameraManager;
import android.hardware.camera2.CaptureRequest;
import android.hardware.camera2.CaptureResult;
import android.hardware.camera2.TotalCaptureResult;
import android.hardware.camera2.params.Face;
import android.hardware.camera2.params.StreamConfigurationMap;
import android.media.Image;
import android.media.ImageReader;
import android.os.Handler;
import android.os.HandlerThread;
import android.os.SystemClock;
import android.util.Range;
import android.util.Size;
import android.view.Display;
import android.view.Surface;
import java.util.Collections;

/** One foreground session. There is no path from the network protocol to open(). */
final class PetCamera {
    interface Listener {
        void opened(PetCamera source);
        void signal(PetCamera source, VisionMath.Signal sample);
        void failed(PetCamera source,String reason);
    }
    private final Context context;
    private final Display display;
    private final Listener listener;
    final int mode;
    private final HandlerThread worker=new HandlerThread("Cloud-eyes");
    private final Handler handler;
    private volatile boolean cancelled;
    private boolean awaitingDevice;
    private CameraDevice device;
    private CameraCaptureSession session;
    private ImageReader reader;
    private Expressions expressions;
    private int sensor,fdMode;
    private Rect array;
    private long nextAt=0, sinceFace, lastSample;
    private boolean sawFace;
    private Range<Integer> frameRate;
    private boolean focus;
    private static final long AWAY_LIMIT=5*60*1000L;
    private long deadline;

    PetCamera(Context context,Display display,int mode,Listener listener) {
        this.context=context.getApplicationContext();
        this.display=display;this.mode=mode;this.listener=listener;
        worker.start();
        handler=new Handler(worker.getLooper());
    }
    void start(){handler.post(this::open);}
    void close(){
        cancelled=true;
        handler.post(this::release);
    }
    private void fail(String reason) {
        if(!cancelled) {
            cancelled=true;
            listener.failed(this,reason);
        }
        release();
    }
    private void release(){
        if(session!=null){session.close();session=null;}
        if(device!=null){device.close();device=null;}
        if(reader!=null){reader.setOnImageAvailableListener(null,null);reader.close();reader=null;}
        if(expressions!=null){expressions.close();expressions=null;}
        // Never discard an in-flight onOpened callback; it must close its device first.
        if(!awaitingDevice)worker.quitSafely();
    }
    private int rotation(){return VisionMath.rotation(sensor,display.getRotation());}
    private static boolean has(int[] choices,int code){
        if(choices!=null) for(int c:choices)if(c==code)return true;
        return false;
    }
    private Size choose(Size[] sizes){
        if(sizes==null)return null;
        int target=mode==VisionMath.EXPRESS?640:320;
        Size result=null;
        int best=Integer.MAX_VALUE;
        for(Size s:sizes) {
            int w=s.getWidth(),h=s.getHeight();
            if(w>1280||h>960||w<240||h<180)continue;
            int cost=Math.abs(w-target)+Math.abs(h-target*3/4)+Math.abs(w*3-h*4);
            if(cost<best){best=cost;result=s;}
        }
        return result;
    }
    @SuppressLint("MissingPermission") // guarded by the foreground Activity and the OS permission prompt
    private void open(){
        if(cancelled){release();return;}
        try{
            CameraManager manager=(CameraManager)context.getSystemService(Context.CAMERA_SERVICE);
            String id=null;
            CameraCharacteristics chosen=null;
            Size size=null;
            // Filter by lens direction even when a front camera is missing or busy.
            for(String candidate:manager.getCameraIdList()){
                CameraCharacteristics c=manager.getCameraCharacteristics(candidate);
                if(!Integer.valueOf(CameraCharacteristics.LENS_FACING_FRONT).equals(c.get(CameraCharacteristics.LENS_FACING)))continue;
                StreamConfigurationMap map=c.get(CameraCharacteristics.SCALER_STREAM_CONFIGURATION_MAP);
                Size s=map==null?null:choose(map.getOutputSizes(ImageFormat.YUV_420_888));
                if(s==null)continue;
                int[] modes=c.get(CameraCharacteristics.STATISTICS_INFO_AVAILABLE_FACE_DETECT_MODES);
                int simple=CaptureRequest.STATISTICS_FACE_DETECT_MODE_SIMPLE,full=CaptureRequest.STATISTICS_FACE_DETECT_MODE_FULL;
                fdMode=has(modes,simple)?simple:(has(modes,full)?full:0);
                if(mode==VisionMath.FOLLOW&&fdMode==0)continue;
                id=candidate;chosen=c;size=s;break;
            }
            if(id==null){fail(mode==VisionMath.FOLLOW?"noFollow":"noFront");return;}
            Integer angle=chosen.get(CameraCharacteristics.SENSOR_ORIENTATION);
            sensor=angle==null?270:angle;
            array=chosen.get(CameraCharacteristics.SENSOR_INFO_ACTIVE_ARRAY_SIZE);
            if(array==null||array.isEmpty()){fail("noFront");return;}
            Range<Integer>[] rates=chosen.get(CameraCharacteristics.CONTROL_AE_AVAILABLE_TARGET_FPS_RANGES);
            if(rates!=null)for(Range<Integer> range:rates){
                if(range.getLower()==15&&range.getUpper()==15){frameRate=range;break;}
            }
            focus=has(chosen.get(CameraCharacteristics.CONTROL_AF_AVAILABLE_MODES),CaptureRequest.CONTROL_AF_MODE_CONTINUOUS_PICTURE);
            if(mode==VisionMath.EXPRESS) expressions=new Expressions(context.getAssets());
            if(cancelled){release();return;}
            reader=ImageReader.newInstance(size.getWidth(),size.getHeight(),ImageFormat.YUV_420_888,3);
            reader.setOnImageAvailableListener(this::image,handler);
            awaitingDevice=true;
            manager.openCamera(id,deviceState,handler);
            deadline=SystemClock.elapsedRealtime()+8500;
            handler.postDelayed(this::watch,1500);
        }catch(SecurityException e){awaitingDevice=false;fail("permission");}
        catch(java.io.IOException|LinkageError e){awaitingDevice=false;fail("model");}
        catch(CameraAccessException|RuntimeException e){awaitingDevice=false;fail("busy");}
    }
    private void watch(){
        if(cancelled)return;
        long now=SystemClock.elapsedRealtime();
        if(lastSample==0?now>deadline:now-lastSample>4500){fail("busy");return;}
        if(sinceFace>0&&now-sinceFace>AWAY_LIMIT){fail("away");return;}
        handler.postDelayed(this::watch,1500);
    }
    private final CameraDevice.StateCallback deviceState=new CameraDevice.StateCallback(){
        @Override @SuppressWarnings("deprecation") public void onOpened(CameraDevice camera){
            awaitingDevice=false;device=camera;
            if(cancelled){release();return;}
            try{
                Surface sink=reader.getSurface();
                camera.createCaptureSession(Collections.singletonList(sink),sessionState,handler);
            }catch(CameraAccessException|RuntimeException e){fail("busy");}
        }
        @Override public void onDisconnected(CameraDevice camera){
            awaitingDevice=false;camera.close();fail("busy");
        }
        @Override public void onError(CameraDevice camera,int reason){
            awaitingDevice=false;camera.close();fail(reason==CameraDevice.StateCallback.ERROR_CAMERA_DISABLED?"permission":"busy");
        }
    };
    private final CameraCaptureSession.StateCallback sessionState=new CameraCaptureSession.StateCallback(){
        @Override public void onConfigured(CameraCaptureSession value){
            if(cancelled||device==null){value.close();release();return;}
            session=value;
            try {
                CaptureRequest.Builder b=device.createCaptureRequest(CameraDevice.TEMPLATE_PREVIEW);
                b.addTarget(reader.getSurface());
                b.set(CaptureRequest.CONTROL_MODE,CaptureRequest.CONTROL_MODE_AUTO);
                b.set(CaptureRequest.CONTROL_AE_MODE,CaptureRequest.CONTROL_AE_MODE_ON);
                if(focus)b.set(CaptureRequest.CONTROL_AF_MODE,CaptureRequest.CONTROL_AF_MODE_CONTINUOUS_PICTURE);
                if(frameRate!=null)b.set(CaptureRequest.CONTROL_AE_TARGET_FPS_RANGE,frameRate);
                if(mode==VisionMath.FOLLOW)b.set(CaptureRequest.STATISTICS_FACE_DETECT_MODE,fdMode);
                sinceFace=SystemClock.elapsedRealtime();
                session.setRepeatingRequest(b.build(),mode==VisionMath.FOLLOW?capture:null,handler);
                listener.opened(PetCamera.this);
            }catch(CameraAccessException|RuntimeException e){fail("busy");}
        }
        @Override public void onConfigureFailed(CameraCaptureSession value){value.close();fail("busy");}
    };
    private boolean ready(long now){
        if(cancelled||now<nextAt)return false;
        long gone=now-sinceFace;
        int interval=mode==VisionMath.FOLLOW?100:180;
        if(gone>4000)interval=mode==VisionMath.FOLLOW?240:550;
        if(gone>30000)interval=mode==VisionMath.FOLLOW?400:1100;
        nextAt=now+interval;return true;
    }
    private void send(VisionMath.Signal s){
        if(cancelled)return;
        long now=SystemClock.elapsedRealtime();
        lastSample=now;
        if(s!=null){sinceFace=now;sawFace=true;listener.signal(this,s);}
        else if(sawFace&&now-sinceFace>800){sawFace=false;listener.signal(this,null);}
    }
    private void image(ImageReader source){
        if(cancelled)return;
        try(Image image=source.acquireLatestImage()){
            // In follow mode the HAL owns face detection. The app closes each frame unread.
            if(mode==VisionMath.EXPRESS&&image!=null&&ready(SystemClock.elapsedRealtime())){
                send(expressions.detect(new Expressions.Yuv(image,rotation())));
            }
        }catch(RuntimeException|LinkageError e){if(!cancelled)fail("busy");}
    }
    private final CameraCaptureSession.CaptureCallback capture=new CameraCaptureSession.CaptureCallback(){
        @Override public void onCaptureCompleted(CameraCaptureSession s,CaptureRequest request,TotalCaptureResult result){
            if(!ready(SystemClock.elapsedRealtime()))return;
            Rect crop=result.get(CaptureResult.SCALER_CROP_REGION);
            if(crop==null||crop.isEmpty())crop=array;
            Face[] faces=result.get(CaptureResult.STATISTICS_FACES);
            Rect best=null;
            if(faces!=null)for(Face f:faces){
                Rect b=f.getBounds();
                if(f.getScore()<40||b.isEmpty())continue;
                if(best==null||b.width()*b.height()>best.width()*best.height())best=b;
            }
            send(best==null?null:VisionMath.fromSensor(
                (best.exactCenterX()-crop.left)/crop.width(),
                (best.exactCenterY()-crop.top)/crop.height(),rotation()));
        }
    };
}
