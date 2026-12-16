package cn.desk.codexlight;

import java.time.LocalDate;
import java.time.LocalDateTime;
import java.time.LocalTime;

final class BrightnessCheck {
    static int checks;
    static void check(boolean condition) {
        if (!condition) throw new AssertionError("Brightness check " + (checks+1));
        checks++;
    }
    public static void main(String[] args) {
        DeskBrightness b = new DeskBrightness();
        LocalDate date = LocalDate.of(2026, 12, 31);
        LocalDateTime start = date.atStartOfDay();
        for (int i=0; i<2*1440; i++) {
            LocalDateTime now = start.plusMinutes(i);
            int m = i%1440;
            boolean night = m < 540 || m >= 1110;
            b.update(now);
            check(b.dark() == night && !b.manual());
            check(b.nextChange().equals(night ? LocalTime.of(9,0) : LocalTime.of(18,30)));
            check(b.level("running", false, false, 290) == (night ? .07f : .30f));
        }
        LocalDateTime am=date.atTime(9,0), pm=date.atTime(18,30);
        b.update(am.minusNanos(1));
        check(b.dark());
        b.update(am);
        check(!b.dark() && b.level("running",false,false,379)==.30f);
        for (String s : new String[]{"idle","offline","unknown"}) {
            check(b.level(s,false,false,310)==.13f);
        }
        check(b.level("idle",false,true,270)==.065f);
        check(b.level("idle",true,true,270)==.26f);
        check(b.level("approval",false,true,270)==.30f);
        check(b.level("running",false,false,380)==.09f);
        check(b.level("running",true,false,401)==.09f);
        b.select(true);
        check(b.dark() && b.manual());
        b.update(am.plusMinutes(240));
        check(b.dark() && b.manual() && b.level("running",false,false,380)==.07f);
        b.select(false);
        check(!b.manual());
        b.update(pm.minusNanos(1));
        check(!b.dark());
        b.update(pm);
        check(b.dark() && !b.manual());
        for (String s : new String[]{"idle","offline","done","running","approval","failed","interrupted","unknown"}) {
            check(b.level(s,false,false,240)==.07f);
            check(b.level(s,true,false,240)==.07f);
            check(b.level(s,true,false,380)<=.07f);
        }
        check(b.level("idle",false,true,250)==.065f);
        b.select(false);
        b.update(start.plusDays(1));
        check(b.manual() && !b.dark());
        b.update(am.plusDays(1).minusNanos(1));
        check(b.manual() && !b.dark());
        b.update(am.plusDays(1));
        check(!b.manual() && !b.dark());
        b.select(true);
        b.update(pm.plusDays(1));
        check(!b.manual() && b.dark());
        b.select(false);
        b.update(pm.plusDays(4));
        check(!b.manual() && b.dark());
        b.update(am.minusDays(8));
        check(!b.manual() && !b.dark());
        DeskBrightness fresh = new DeskBrightness();
        fresh.update(pm.plusHours(4));
        check(!fresh.manual() && fresh.dark());
        System.out.println(checks+" brightness checks passed, including both boundaries, midnight, manual override, suspend and temperature caps");
    }
}
