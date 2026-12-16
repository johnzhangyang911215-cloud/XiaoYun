package cn.desk.codexlight;

final class StoriesCheck {
    static int checks;
    static void check(boolean condition){
        if(!condition)throw new AssertionError("Desk state check "+(checks+1));
        checks++;
    }
    public static void main(String[] args){
        DeskStories.Mailbox mail=new DeskStories.Mailbox(-1,0);
        check(mail.observe(101,false)&&mail.pending()==0);
        check(!mail.observe(101,false));
        check(mail.observe(102,true)&&mail.pending()==0);
        check(mail.observe(105,false)&&mail.pending()==3);
        check(!mail.observe(-1,false)&&mail.baseline()==105);
        check(mail.claim(7)==0&&mail.pending()==3);
        check(mail.claim(0)==0&&mail.pending()==3);
        mail.observe(106,false);
        check(mail.claim(3)==3&&mail.pending()==1);
        DeskStories.Mailbox reopened=new DeskStories.Mailbox(mail.baseline(),mail.pending());
        check(reopened.pending()==1&&!reopened.observe(106,false));
        check(reopened.observe(0,false)&&reopened.pending()==1);
        check(reopened.claim(1)==1&&reopened.pending()==0);
        check(reopened.observe(2,true)&&reopened.pending()==2);
        check(reopened.observe(3,true)&&reopened.pending()==2);
        check(reopened.observe(Integer.MAX_VALUE,false)&&reopened.pending()==9999);
        DeskStories.Door door=new DeskStories.Door();
        check(!door.ring(0));
        door.update("office","invalid",0);
        check(!door.ring(10));
        door.update("office","ready",200);
        check(door.stage(210)==0&&door.ring(300));
        check(door.stage(305)==1&&!door.ring(340));
        String suffix=door.suffix("office",380);
        check(suffix.matches(",[a-f0-9]{12}"));
        check(door.suffix("overtime",425).isEmpty());
        String id=suffix.substring(1);
        door.update("office","123456789abc:3",500);
        check(door.stage(550)==1&&door.suffix("office",550).equals(suffix));
        door.update("office",id+":0",600);
        check(door.stage(615)==2&&!door.ring(20001));
        door.update("office",id+":2",20100);
        check(door.stage(20110)==4&&door.suffix("office",20120).isEmpty());
        door.update("office",id+":3",20150);
        check(door.stage(20200)==4);
        check(door.stage(42100)==0&&door.ring(42200));
        check(!door.suffix("office",42300).equals(suffix));
        check(door.stage(132200)==6&&door.suffix("office",132201).isEmpty());
        check(door.ring(132300));
        door.update("overtime","ready",132350);
        check(door.stage(132355)==0&&door.suffix("overtime",132360).isEmpty());
        check(!door.ring(132500));
        door.update("","ready",132510);
        check(door.stage(132650)==-1&&!door.ring(170100));
        for(int reply=1;reply<=3;reply++){
            int now=200000*reply;
            door.update("overtime","ready",now);
            check(door.ring(now+1));
            String current=door.suffix("overtime",now+2).substring(1);
            door.update("overtime",current+":"+reply,now+3);
            check(door.stage(now+4)==2+reply);
            door.clear();
            check(door.stage(now+5)==-1);
        }
        System.out.println(checks+" mailbox and local doorbell checks passed");
    }
}
