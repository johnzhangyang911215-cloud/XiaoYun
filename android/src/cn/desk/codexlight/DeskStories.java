package cn.desk.codexlight;

import java.util.UUID;

/** Pure local state machines. No network endpoints, credentials, camera data or task text. */
final class DeskStories {
    static final class Mailbox {
        private int baseline;
        private int unread;
        Mailbox(int last, int saved){
            baseline=Math.max(-1,last);
            unread=Math.max(0,Math.min(9999,saved));
        }
        int baseline(){return baseline;}
        int pending(){return unread;}
        boolean observe(int total, boolean witnessed) {
            if(total<0 || baseline==total) return false;
            if(baseline>=0 && total>baseline && (!witnessed || total-baseline>1)) {
                unread=(int)Math.min(9999L,(long)unread+total-baseline);
            }
            baseline=total;
            return true;
        }
        int claim(int displayed){
            if(displayed<1 || displayed>unread)return 0;
            unread-=displayed;
            return displayed;
        }
    }

    static final class Door {
        static final int DISABLED=-1, READY=0, SENDING=1, WAITING=2, CONTACT=3, FIVE=4, DING=5, EXPIRED=6;
        private int state=DISABLED;
        private String sign="", ticket="";
        private long until, lastRing=-100000;

        synchronized void clear(){
            state=DISABLED; sign=""; ticket=""; until=0;
        }
        private void expire(long now) {
            if(now<until)return;
            if(state==SENDING||state==WAITING)state=EXPIRED;
            else if(state>=CONTACT && state<=DING)state=READY;
            ticket="";
        }
        synchronized void update(String board,String token,long now){
            if(board.isEmpty() || (!"ready".equals(token) && !token.matches("[a-f0-9]{12}:[0-3]"))){
                clear();return;
            }
            if(!sign.equals(board)){
                clear();sign=board;state=READY;
            }
            expire(now);
            if(ticket.isEmpty() || !token.startsWith(ticket+":"))return;
            int reply=token.charAt(13)-'0';
            if(reply==0) state=WAITING;
            else {
                state=WAITING+reply;
                until=now+22000;
                ticket="";
            }
        }
        synchronized boolean ring(long now) {
            expire(now);
            if((state!=READY && state!=EXPIRED)||now-lastRing<15000)return false;
            ticket=UUID.randomUUID().toString().replace("-","").substring(0,12);
            lastRing=now; until=now+90000; state=SENDING;
            return true;
        }
        synchronized int stage(long now){expire(now);return state;}
        synchronized String suffix(String rendered,long now){
            expire(now);
            return !ticket.isEmpty() && sign.equals(rendered) ? ","+ticket : "";
        }
    }
}
