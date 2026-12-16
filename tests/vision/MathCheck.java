package cn.desk.codexlight;

public final class MathCheck {
    private static int checks;
    static void ok(boolean state){
        if(!state)throw new AssertionError("Vision check "+checks);
        checks++;
    }
    public static void main(String[] args){
        float[][] expected={{.7f,.8f},{.8f,.3f},{.3f,.2f},{.2f,.7f}};
        for(int turn=0;turn<4;turn++){
            ok(VisionMath.rotation(270,turn)==new int[]{270,0,90,180}[turn]);
            VisionMath.Signal s=VisionMath.fromSensor(.3f,.8f,90*turn);
            ok(Math.abs(s.x-expected[turn][0])<.0001f && Math.abs(s.y-expected[turn][1])<.0001f);
        }
        ok(VisionMath.wink(.8f,.1f)==-1);
        ok(VisionMath.wink(.12f,.79f)==1);
        ok(VisionMath.wink(.85f,.97f)==0);
        ok(VisionMath.wink(.31f,.4f)==0);
        ok(VisionMath.safePower(95,379,true));
        ok(!VisionMath.safePower(100,380,true));
        ok(!VisionMath.safePower(35,392,false));
        ok(!VisionMath.safePower(15,290,false));
        ok(VisionMath.safePower(15,290,true));
        ok(VisionMath.safePower(16,290,false));
        for(String s:new String[]{"approval","offline","failed","interrupted","unknown","bad",""})ok(!VisionMath.accepts(s,false));
        for(String s:new String[]{"running","done","idle"}){
            ok(VisionMath.accepts(s,false));
            ok(!VisionMath.accepts(s,true));
        }
        System.out.println(checks+" camera orientation, wink, status and thermal guard checks passed");
    }
}
