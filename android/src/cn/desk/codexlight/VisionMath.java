package cn.desk.codexlight;

/** Unitless, mirrored display coordinates. No identity, tracking ID or landmarks leave the worker. */
final class VisionMath {
    private VisionMath() {}
    static final int FOLLOW = 1, EXPRESS = 2;
    static int rotation(int sensor, int displayTurns) {
        // A front-facing camera points in the opposite direction to a back-facing one.
        return (sensor + 90 * displayTurns + 360) % 360;
    }
    static float clamp(float n, float lo, float hi) {
        return Math.min(hi,Math.max(lo,n));
    }
    static final class Signal {
        final float x,y,tilt,smile;
        final int wink;
        Signal(float x, float y, float tilt, float smile, int wink) {
            this.x=clamp(x,0,1); this.y=clamp(y,0,1);
            this.tilt=clamp(tilt,-0.53f,0.53f); this.smile=clamp(smile,0,1);
            this.wink=wink;
        }
        boolean valid() {
            return Float.isFinite(x) && Float.isFinite(y) && Float.isFinite(tilt) && Float.isFinite(smile);
        }
    }
    static Signal fromSensor(float x,float y,int rotation) {
        switch(rotation){
            case 90: return new Signal(y,x,0,0,0);
            case 180:return new Signal(x,1-y,0,0,0);
            case 270:return new Signal(1-y,1-x,0,0,0);
            default: return new Signal(1-x,y,0,0,0);
        }
    }
    static int wink(float left, float right) {
        if (left>.57f && right<.34f && left-right>.34f) return -1;
        if (right>.57f && left<.34f && right-left>.34f) return 1;
        return 0;
    }
    static boolean accepts(String state, boolean signVisible) {
        return !signVisible && ("running".equals(state)||"idle".equals(state)||"done".equals(state));
    }
    static boolean safePower(int battery,int temp,boolean plugged) {
        return temp<380 && (plugged || battery<0 || battery>15);
    }
}
