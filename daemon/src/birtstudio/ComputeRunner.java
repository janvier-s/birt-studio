package birtstudio;

import org.mozilla.javascript.ClassShutter;
import org.mozilla.javascript.Context;
import org.mozilla.javascript.ContextFactory;

import java.util.concurrent.Callable;
import java.util.concurrent.ExecutionException;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Future;
import java.util.concurrent.RejectedExecutionException;
import java.util.concurrent.SynchronousQueue;
import java.util.concurrent.ThreadPoolExecutor;
import java.util.concurrent.TimeUnit;
import java.util.concurrent.TimeoutException;

/** Runs the code of an expression that may never end, away from the threads that answer the other requests. */
final class ComputeRunner {
    private static final int SECONDS = 6;
    /** Fewer than the request threads, so that some always stay free */
    private static final int PLACES = 2;

    private static final ExecutorService THREADS = new ThreadPoolExecutor(
        0, PLACES, 10, TimeUnit.SECONDS, new SynchronousQueue<>(), task -> {
            Thread thread = new Thread(task, "compute");
            thread.setDaemon(true);
            return thread;
        });

    private ComputeRunner() {}

    /** No value: `code` lets the page say it in its own language. */
    static final class GaveUp extends Exception {
        final String code;

        GaveUp(String code, String message) {
            super(message);
            this.code = code;
        }
    }

    /** Not an Exception: neither BIRT nor a `catch` of the script may hide it. */
    private static final class Stop extends Error {
        Stop() {
            super("Stopped", null, false, false);
        }
    }

    /** Scripts of this context count their instructions, and stop once out of time. */
    private static final class TimedContexts extends ContextFactory {
        private final ClassShutter guard;
        private final long end = System.nanoTime() + TimeUnit.SECONDS.toNanos(SECONDS);

        TimedContexts(ClassShutter guard) {
            this.guard = guard;
        }

        @Override
        protected Context makeContext() {
            Context cx = super.makeContext();
            cx.setInstructionObserverThreshold(10_000);
            if (guard != null) cx.setClassShutter(guard);
            return cx;
        }

        @Override
        protected void observeInstructionCount(Context cx, int count) {
            if (System.nanoTime() > end) throw new Stop();
        }

        /** Same choice as BIRT's own contexts */
        @Override
        protected boolean hasFeature(Context cx, int feature) {
            return feature == Context.FEATURE_DYNAMIC_SCOPE || super.hasFeature(cx, feature);
        }
    }

    static <T> T run(ClassShutter guard, Callable<T> work) throws Exception {
        Future<T> running;
        try {
            running = THREADS.submit(() -> {
                // BIRT reuses the context already entered by the thread
                new TimedContexts(guard).enterContext();
                try {
                    return work.call();
                } finally {
                    Context.exit();
                }
            });
        } catch (RejectedExecutionException e) {
            throw new GaveUp("BUSY", "Earlier computations are still running. Try again in a moment.");
        }
        try {
            return running.get(SECONDS + 1, TimeUnit.SECONDS);
        } catch (TimeoutException e) {
            // Java code called by the script, or a slow query: its place is freed when it returns
            running.cancel(true);
            throw new GaveUp("STILL_RUNNING", "No value after " + SECONDS + " seconds. The Java code or the query may still be running.");
        } catch (ExecutionException e) {
            if (e.getCause() instanceof Stop) throw new GaveUp("SCRIPT_STOPPED", "No value after " + SECONDS + " seconds: the script was stopped.");
            throw e.getCause() instanceof Exception cause ? cause : e;
        }
    }
}
