package birtstudio;

import java.util.concurrent.Semaphore;
import java.util.concurrent.TimeUnit;

/** A limit on the renders and previews that run together. */
final class SlowWork {
    /** Renders and previews at a time. A script that never ends keeps its place, but saving still works. */
    static final Semaphore SLOW_WORK = new Semaphore(4);
    private static final int SLOW_WORK_WAIT_SECONDS = 20;

    /** `job` is absent for the data preview, which cannot be stopped */
    static void takeSlowPlace(RenderJob job) throws InterruptedException {
        long end = System.nanoTime() + TimeUnit.SECONDS.toNanos(SLOW_WORK_WAIT_SECONDS);
        while (!SLOW_WORK.tryAcquire(100, TimeUnit.MILLISECONDS)) {
            if (job != null) job.check();
            if (System.nanoTime() < end) continue;
            throw new IllegalStateException("Earlier previews are still running: a script or a query may never end. "
                + "You can save the report. Stop one of them, or restart BIRT Studio.");
        }
    }
}
