package cn.desk.codexlight;
import android.app.Instrumentation;
import android.os.Bundle;
import android.os.SystemClock;
import android.graphics.Bitmap;
import android.graphics.BitmapFactory;
import android.content.res.AssetManager;
import java.nio.ByteBuffer;
import java.io.InputStream;

/** No network, storage or camera permissions. Uses the public MediaPipe test portrait only. */
public final class Probe extends Instrumentation {
    private static void check(boolean b,String s) {
        if(!b) throw new AssertionError(s);
    }
    @Override public void onCreate(Bundle args){super.onCreate(args);start();}
    @Override public void onStart() {
        Bundle result=new Bundle();
        try{
            AssetManager a=getContext().getAssets();
            Bitmap pic;
            try(InputStream in=a.open("portrait.jpg")) { pic=BitmapFactory.decodeStream(in); }
            final Bitmap portrait=Bitmap.createScaledBitmap(pic,480,600,true);
            int[] rgb=new int[480*640];
            portrait.getPixels(rgb,480*20,480,0,0,480,600);
            long start=SystemClock.elapsedRealtime();
            try(Expressions impl=new Expressions(a)){
                result.putLong("init_ms",SystemClock.elapsedRealtime()-start);
                Expressions.Source pixels=new Expressions.Source(){
                    public int width(){return 480;}
                    public int height(){return 640;}
                    public int rgb(int x,int y){return rgb[y*480+x];}
                };
                VisionMath.Signal baseline=impl.detect(pixels);
                check(baseline!=null,"Public test face missing");
                result.putFloat("fixture_smile",baseline.smile);
                result.putFloat("fixture_x",baseline.x);
                result.putFloat("fixture_y",baseline.y);
                check(baseline.smile>.58f,"Expected a clear smile");
                check(baseline.wink==0,"Open eyes mistaken for a wink");
                for(int r:new int[]{0,90,180,270}) {
                    Expressions.Yuv yuv=yuv(rgb,r);
                    VisionMath.Signal sig=impl.detect(yuv);
                    check(sig!=null,"YUV face missing at "+r);
                    result.putFloat("smile_"+r,sig.smile);
                    check(sig.smile>.58f,"YUV smile "+r);
                    check(Math.abs(sig.x-baseline.x)<.04&&Math.abs(sig.y-baseline.y)<.04,"YUV orientation "+r);
                }
                Expressions.Yuv sample=yuv(rgb,270);
                int count=20;
                start=SystemClock.elapsedRealtime();
                for(int i=0;i<count;i++)check(impl.detect(sample)!=null,"repeat frame");
                result.putFloat("average_ms",(SystemClock.elapsedRealtime()-start)/(float)count);
                java.util.Arrays.fill(rgb,0);
                check(impl.detect(pixels)==null,"No face in empty frame");
                result.putString("outcome","PASS");
            }
            finish(-1,result);
        } catch(Throwable t) {
            result.putString("outcome","FAIL");
            result.putString("why",android.util.Log.getStackTraceString(t));
            finish(0,result);
        }
    }
    private static Expressions.Yuv yuv(int[] rgb,int rotation){
        int width=rotation%180==0?480:640,height=rotation%180==0?640:480;
        int stride=width+32;
        ByteBuffer a=ByteBuffer.allocateDirect(stride*height);
        ByteBuffer b=ByteBuffer.allocateDirect(stride*height/2);
        ByteBuffer c=ByteBuffer.allocateDirect(stride*height/2);
        for(int j=0;j<height;j++)for(int i=0;i<width;i++) {
            int x=i,y=j;
            if(rotation==90){x=height-1-j;y=i;}
            if(rotation==180){x=width-1-i;y=height-1-j;}
            if(rotation==270){x=j;y=width-1-i;}
            int color=rgb[480*y+x],r=(color>>16)&255,g=(color>>8)&255,blue=color&255;
            a.put(j*stride+i,(byte)(((66*r+129*g+25*blue+128)>>8)+16));
            if(i%2==0&&j%2==0) {
                b.put(j/2*stride+i,(byte)(((-38*r-74*g+112*blue+128)>>8)+128));
                c.put(j/2*stride+i,(byte)(((112*r-94*g-18*blue+128)>>8)+128));
            }
        }
        return new Expressions.Yuv(width,height,rotation,a,stride,1,b,stride,2,c,stride,2);
    }
}
