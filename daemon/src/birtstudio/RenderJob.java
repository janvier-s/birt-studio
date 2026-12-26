package birtstudio;

import org.eclipse.birt.report.engine.api.IEngineTask;
import org.eclipse.birt.report.engine.api.IProgressMonitor;

import java.util.LinkedHashMap;
import java.util.Map;
import java.util.concurrent.ConcurrentHashMap;

/**
 * A render on its way: what it does now, and how to stop it. The page knows it by the id it gave with the render.
 * Nothing here waits for the lock of the report: the answers come at once, even during a long render.
 */
final class RenderJob implements IProgressMonitor, AutoCloseable {
    private static final Map<String, RenderJob> RUNNING = new ConcurrentHashMap<>();
    private static final int CANCEL_AGAIN_MS = 250;

    /** Null when the caller gave none: nobody can ask about this render, nor stop it */
    private final String id;
    private final long start = System.nanoTime();
    private final Thread thread = Thread.currentThread();
    /** waiting, run (nothing told yet), data, layout or output; null while the report is opened */
    private volatile String phase = "waiting";
    private volatile int page;
    private volatile boolean stopped;
    private volatile boolean over;
    private IEngineTask task;

    private RenderJob(String id) {
        this.id = id;
    }

    static RenderJob begin(Object id) {
        RenderJob job = new RenderJob(id instanceof String s && !s.isBlank() ? s : null);
        if (job.id != null && RUNNING.putIfAbsent(job.id, job) != null) {
            throw new IllegalArgumentException("A render with this renderId is already running");
        }
        return job;
    }

    static Map<String, Object> status(String id) {
        RenderJob job = id == null ? null : RUNNING.get(id);
        Map<String, Object> out = new LinkedHashMap<>();
        out.put("running", job != null);
        out.put("seconds", job == null ? 0 : (System.nanoTime() - job.start) / 1_000_000_000L);
        out.put("phase", job == null ? null : job.phaseNow());
        out.put("page", job == null || job.page == 0 ? null : job.page);
        return out;
    }

    /** False when there is nothing to stop: unknown, or already finished */
    static boolean stop(Object id) {
        RenderJob job = id instanceof String s ? RUNNING.get(s) : null;
        return job != null && job.stop();
    }

    /** The rows of a table are often read while its pages are laid out: only the running code tells which of the two it is. */
    private String phaseNow() {
        String now = phase;
        if (!"layout".equals(now)) return now;
        for (StackTraceElement at : thread.getStackTrace()) {
            if (at.getClassName().startsWith("org.eclipse.birt.data.engine.")) return "data";
        }
        return now;
    }

    private boolean stop() {
        synchronized (this) {
            if (over) return false;
            if (stopped) return true;
            stopped = true;
        }
        // Apart: a database may take its time to cancel a query, and the answer must come at once
        Thread.ofPlatform().daemon().name("stop render").start(this::cancelUntilOver);
        return true;
    }

    /** Again and again: a cancel that comes before the engine has started its query does nothing to it. */
    private void cancelUntilOver() {
        while (!over) {
            IEngineTask running;
            synchronized (this) {
                running = task;
            }
            try {
                if (running != null) running.cancel();
                Thread.sleep(CANCEL_AGAIN_MS);
            } catch (InterruptedException e) {
                return;
            } catch (RuntimeException closing) {
                // The task ended in the meantime: the next turn sees it
            }
        }
    }

    boolean stopped() {
        return stopped;
    }

    void check() {
        if (stopped) throw new ExpressionService.Conflict("RENDER_STOPPED", "The preview was stopped.");
    }

    /** The turn of this render has come: the engine opens the report, then tells about its queries itself. */
    void working() {
        check();
        phase = null;
    }

    void follow(IEngineTask task) {
        synchronized (this) {
            this.task = task;
        }
        task.setProgressMonitor(this);
        check();
        phase = "run";
    }

    @Override
    public void onProgress(int type, int value) {
        if (type == START_QUERY) phase = "data";
        else if (type == END_QUERY) phase = "layout";
    }

    /** Called by the PDF emitter, as the engine tells no page of a PDF */
    void laidOut(int page) {
        this.page = page;
        phase = "layout";
    }

    /** All pages are drawn: the file is being written */
    void writing() {
        phase = "output";
    }

    /** Where a render that failed was */
    String reached() {
        String now = phase;
        return now == null ? "open" : now;
    }

    /** From here on it is too late to stop */
    synchronized void done() {
        check();
        over = true;
        writing();
    }

    @Override
    public void close() {
        over = true;
        if (id != null) RUNNING.remove(id, this);
    }
}
