package cn.desk.codexlight;

import java.time.LocalDateTime;
import java.time.LocalTime;

/** Local to the foreground window. Called only on the UI thread. */
final class DeskBrightness {
    private static final LocalTime MORNING = LocalTime.of(9, 0);
    private static final LocalTime EVENING = LocalTime.of(18, 30);
    private LocalDateTime next;
    private boolean scheduledDark, dark;

    void update(LocalDateTime now) {
        LocalTime time = now.toLocalTime();
        boolean early = time.isBefore(MORNING);
        boolean late = !time.isBefore(EVENING);
        LocalDateTime boundary = now.toLocalDate().plusDays(late ? 1 : 0)
                .atTime(early || late ? MORNING : EVENING);
        // The entire night shares one boundary, so midnight preserves a manual choice.
        // A change of period (even after a multi-day pause) restores the schedule.
        if (!boundary.equals(next)) {
            next = boundary;
            scheduledDark = early || late;
            dark = scheduledDark;
        }
    }

    void select(boolean dimmed) { dark = dimmed; }
    boolean dark() { return dark; }
    boolean manual() { return dark != scheduledDark; }
    LocalTime nextChange() { return next.toLocalTime(); }

    float level(String state, boolean remote, boolean asleep, int temperatureTenths) {
        boolean quiet = "idle".equals(state) || "offline".equals(state) || "unknown".equals(state);
        float light = dark ? 0.07f : remote ? 0.26f : quiet ? 0.13f : 0.30f;
        if (!remote && asleep && "idle".equals(state)) light = Math.min(light, 0.065f);
        if (temperatureTenths >= 380) light = Math.min(light, 0.09f);
        return light;
    }
}
