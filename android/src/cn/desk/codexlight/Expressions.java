package cn.desk.codexlight;

import android.content.res.AssetManager;
import android.media.Image;
import org.tensorflow.lite.Interpreter;
import java.io.InputStream;
import java.io.IOException;
import java.nio.ByteBuffer;
import java.nio.ByteOrder;
import java.nio.FloatBuffer;
import java.util.HashMap;
import java.util.Map;

/** Camera frames exist only inside the image callback. All three models run locally on CPU. */
final class Expressions implements AutoCloseable {
    private static final int DET=128, MESH=256;
    private final Model finder, mesh, shapes;
    private final ByteBuffer small=bytes(DET*DET*3*4), face=bytes(MESH*MESH*3*4);
    private final ByteBuffer subset=bytes(146*2*4);
    private static ByteBuffer bytes(int n) { return ByteBuffer.allocateDirect(n).order(ByteOrder.nativeOrder()); }
    static final class Model {
        final Interpreter runtime;
        final ByteBuffer model;
        final Map<Integer,Object> outputs = new HashMap<>();
        final FloatBuffer[] results;
        Model(AssetManager assets,String name) throws IOException {
            try(InputStream in=assets.open("vision/"+name+".tflite",AssetManager.ACCESS_BUFFER)) {
                model=bytes(in.available());
                byte[] b=new byte[32768];
                int n;
                while((n=in.read(b))!=-1) model.put(b,0,n);
                model.rewind();
            }
            Interpreter.Options opt=new Interpreter.Options();
            opt.setNumThreads(2); opt.setUseXNNPACK(true);
            runtime=new Interpreter(model,opt);
            runtime.allocateTensors();
            results=new FloatBuffer[runtime.getOutputTensorCount()];
            for(int i=0;i<results.length;i++) {
                ByteBuffer output=bytes(runtime.getOutputTensor(i).numBytes());
                results[i]=output.asFloatBuffer();
                outputs.put(i,output);
            }
        }
        void infer(ByteBuffer input) {
            input.rewind();
            for(Object f:outputs.values()) ((ByteBuffer)f).clear();
            runtime.runForMultipleInputsOutputs(new Object[]{input},outputs);
        }
        void close() { runtime.close(); }
    }
    Expressions(AssetManager assets) throws IOException {
        Model a=null,b=null,c=null;
        try {
            a=new Model(assets,"face_detector");
            b=new Model(assets,"face_landmarks_detector");
            c=new Model(assets,"face_blendshapes");
        } catch(IOException|RuntimeException|LinkageError e) {
            if (a!=null) a.close();
            if (b!=null) b.close();
            if (c!=null) c.close();
            throw e;
        }
        finder=a;mesh=b;shapes=c;
    }
    @Override public void close() {
        finder.close();mesh.close();shapes.close();
        // Discard the small, transient input and output buffers with the session.
        for(ByteBuffer value:new ByteBuffer[]{small,face,subset}) {
            value.clear();while(value.remaining()>=4)value.putInt(0);
        }
    }
    /** Test fixtures and real YUV planes use the same geometry and inference path. */
    interface Source {
        int width();
        int height();
        int rgb(int x,int y);
    }
    static final class Yuv implements Source {
        private final int w,h,r;
        private final ByteBuffer y,u,v;
        private final int ys,us,vs,yp,up,vp;
        Yuv(Image image,int rotation) {
            this(image.getWidth(),image.getHeight(),rotation,
                image.getPlanes()[0].getBuffer(),image.getPlanes()[0].getRowStride(),image.getPlanes()[0].getPixelStride(),
                image.getPlanes()[1].getBuffer(),image.getPlanes()[1].getRowStride(),image.getPlanes()[1].getPixelStride(),
                image.getPlanes()[2].getBuffer(),image.getPlanes()[2].getRowStride(),image.getPlanes()[2].getPixelStride());
        }
        Yuv(int w,int h,int rotation,ByteBuffer a,int ar,int ap,ByteBuffer b,int br,int bp,ByteBuffer c,int cr,int cp) {
            this.w=w;this.h=h;r=rotation;
            y=a.slice();u=b.slice();v=c.slice();
            ys=ar;yp=ap;us=br;up=bp;vs=cr;vp=cp;
        }
        public int width(){return r%180==0?w:h;}
        public int height(){return r%180==0?h:w;}
        static int component(int c){return Math.max(0,Math.min(255,c>>8));}
        public int rgb(int px,int py) {
            int x=px,t=py;
            switch(r){
                case 90: x=py; t=h-1-px; break;
                case 180: x=w-1-px; t=h-1-py; break;
                case 270: x=w-1-py; t=px; break;
            }
            int l=298*Math.max(0,(y.get(t*ys+x*yp)&255)-16)+128;
            int d=(u.get((t>>1)*us+(x>>1)*up)&255)-128;
            int e=(v.get((t>>1)*vs+(x>>1)*vp)&255)-128;
            return (component(l+409*e)<<16)|(component(l-100*d-208*e)<<8)|component(l+516*d);
        }
    }
    private static final class Box {
        final float x,y,size,angle;
        Box(float x,float y,float size,float angle){this.x=x;this.y=y;this.size=size;this.angle=angle;}
    }
    /** Resample directly from each camera buffer. No full-frame copies or JPEGs. */
    private static void crop(Source src,Box box,int n,ByteBuffer dest) {
        dest.clear();
        int w=src.width(),h=src.height();
        float dx=(float)Math.cos(box.angle)*box.size/n;
        float dy=(float)Math.sin(box.angle)*box.size/n;
        float mul=n==DET?1f/127.5f:1f/255f,add=n==DET?-1:0;
        float k=(n-1)*.5f;
        for(int row=0;row<n;row++){
            float x=box.x-k*dx-(row-k)*dy, y=box.y-k*dy+(row-k)*dx;
            for(int col=0;col<n;col++,x+=dx,y+=dy) {
                int rgb=0;
                if(x>=0&&y>=0&&x<w&&y<h) rgb=src.rgb((int)x,(int)y);
                dest.putFloat(((rgb>>16)&255)*mul+add);
                dest.putFloat(((rgb>>8)&255)*mul+add);
                dest.putFloat((rgb&255)*mul+add);
            }
        }
    }
    private static float anchor(int i,boolean vertical) {
        int stride=i<512?8:16, n=128/stride;
        int j=i<512?i/2:(i-512)/6;
        return ((vertical?j/n:j%n)+.5f)*stride;
    }
    private Box find(Source src) {
        float side=Math.max(src.width(),src.height());
        float midX=src.width()*.5f,midY=src.height()*.5f;
        crop(src,new Box(midX,midY,side,0),DET,small);
        finder.infer(small);
        FloatBuffer boxes=finder.results[0],scores=finder.results[1];
        float best=-1,cx=0,cy=0,diameter=0;
        // Select one foreground face without storing an identifier between frames.
        for(int i=0;i<896;i++) {
            float score=scores.get(i);
            if(!(score>.32f))continue;
            int k=i*16;
            float x=anchor(i,false)+boxes.get(k), y=anchor(i,true)+boxes.get(k+1);
            float size=Math.max(boxes.get(k+2),boxes.get(k+3));
            if(size<9||size>160)continue;
            float quality=size*(float)(1/(1+Math.exp(-score)))*(1-.002f*(Math.abs(x-64)+Math.abs(y-64)));
            if(quality>best){best=quality;cx=x;cy=y;diameter=size;}
        }
        if(best<0)return null;
        float ax=0,ay=0,width=0,ex=0,ey=0,total=0;
        for(int i=0;i<896;i++){
            float score=scores.get(i);
            if(!(score>0))continue;
            int k=i*16;
            float x=anchor(i,false)+boxes.get(k),y=anchor(i,true)+boxes.get(k+1);
            if(Math.abs(x-cx)>.26f*diameter||Math.abs(y-cy)>.26f*diameter)continue;
            float weight=(float)(1/(1+Math.exp(-score)));
            ax+=x*weight;ay+=y*weight;width+=Math.max(boxes.get(k+2),boxes.get(k+3))*weight;
            ex+=(boxes.get(k+6)-boxes.get(k+4))*weight;ey+=(boxes.get(k+7)-boxes.get(k+5))*weight;
            total+=weight;
        }
        if(!(total>0))return null;
        float angle=VisionMath.clamp((float)Math.atan2(ey,ex),-.8f,.8f);
        return new Box(midX+(ax/total-64)*side/128,midY+(ay/total-64)*side/128,
                1.5f*width/total*side/128,angle);
    }
    VisionMath.Signal detect(Source src) {
        Box b=find(src);
        if(b==null)return null;
        crop(src,b,MESH,face);mesh.infer(face);
        if(!(mesh.results[1].get(0)>.75f)) return null;
        FloatBuffer points=mesh.results[0];
        subset.clear();
        for(int id:FaceIndex.POINTS) {
            subset.putFloat(points.get(id*3));
            subset.putFloat(points.get(id*3+1));
        }
        shapes.infer(subset);
        FloatBuffer blend=shapes.results[0];
        float smile=.5f*(blend.get(44)+blend.get(45));
        int wink=VisionMath.wink(blend.get(9),blend.get(10));
        VisionMath.Signal signal=new VisionMath.Signal(1-b.x/src.width(),b.y/src.height(),-b.angle,smile,wink);
        return signal.valid()?signal:null;
    }
}
