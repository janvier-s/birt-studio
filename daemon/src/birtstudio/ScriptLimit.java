package birtstudio;

import org.mozilla.javascript.Callable;
import org.mozilla.javascript.ClassShutter;
import org.mozilla.javascript.Context;
import org.mozilla.javascript.ContextFactory;
import org.mozilla.javascript.Script;
import org.mozilla.javascript.Scriptable;

import java.lang.management.ManagementFactory;
import java.lang.management.ThreadMXBean;
import java.util.concurrent.TimeUnit;
import java.util.function.BooleanSupplier;

/**
 * Stops the scripts of a report that never end. The processor time of all of them counts together, for one render or one
 * preview: many calls, or calls inside others, get no more than one. The work of BIRT between the scripts does not count,
 * and waiting for a database uses no processor.
 */
final class ScriptLimit extends ContextFactory {
    private static final int SECONDS = Integer.parseInt(System.getenv().getOrDefault("BIRT_SCRIPT_SECONDS", "60"));
    private static final ThreadMXBean THREADS = ManagementFactory.getThreadMXBean();

    /** Without a clock of the processor for each thread, the time that passes is the only one known */
    private static final boolean CPU_CLOCK = cpuClock();

    /** What the calls that are over took */
    private long spent;
    private long callStart;
    private int depth;
    private boolean stopped;

    /** Not an Exception: a `catch` of the script must not hide it. */
    private static final class Stop extends Error {
        Stop() {
            super("The script was stopped", null, false, false);
        }
    }

    /** Absent for a report that the user trusts */
    private final ClassShutter guard;

    /** The user asked to stop: a script may be what runs at that moment */
    private final BooleanSupplier asked;

    private ScriptLimit(ClassShutter guard, BooleanSupplier asked) {
        this.guard = guard;
        this.asked = asked;
    }

    static <T> T run(ClassShutter guard, java.util.concurrent.Callable<T> work) throws Exception {
        return run(guard, () -> false, work);
    }

    static <T> T run(ClassShutter guard, BooleanSupplier asked, java.util.concurrent.Callable<T> work) throws Exception {
        ScriptLimit limit = new ScriptLimit(guard, asked);
        // BIRT reuses the context already entered by the thread
        limit.enterContext();
        try {
            T result = work.call();
            if (!limit.stopped) return result;
        } catch (Exception | Error e) {
            if (!limit.stopped) throw e;
        } finally {
            Context.exit();
        }
        throw new IllegalStateException("A script of the report was stopped: its scripts ran for " + SECONDS + " seconds without ending.");
    }

    @Override
    protected Context makeContext() {
        Context cx = super.makeContext();
        cx.setInstructionObserverThreshold(10_000);
        if (guard != null) cx.setClassShutter(guard);
        return cx;
    }

    private static boolean cpuClock() {
        try {
            if (!THREADS.isCurrentThreadCpuTimeSupported()) return false;
            if (!THREADS.isThreadCpuTimeEnabled()) THREADS.setThreadCpuTimeEnabled(true);
            return THREADS.getCurrentThreadCpuTime() >= 0;
        } catch (UnsupportedOperationException | SecurityException e) {
            return false;
        }
    }

    private static long now() {
        return CPU_CLOCK ? THREADS.getCurrentThreadCpuTime() : System.nanoTime();
    }

    private boolean outOfTime() {
        return spent + (depth > 0 ? now() - callStart : 0) >= TimeUnit.SECONDS.toNanos(SECONDS);
    }

    /** Only the outer call is timed: one inside it is part of its time */
    private void startCall() {
        if (depth == 0) {
            // Short scripts may never be looked at while they run
            if (stopped || outOfTime()) throw stop();
            callStart = now();
        }
        depth++;
    }

    private void endCall() {
        if (--depth == 0) spent += now() - callStart;
    }

    private Stop stop() {
        stopped = true;
        return new Stop();
    }

    @Override
    protected Object doTopCall(Callable callable, Context cx, Scriptable scope, Scriptable thisObj, Object[] args) {
        startCall();
        try {
            return super.doTopCall(callable, cx, scope, thisObj, args);
        } finally {
            endCall();
        }
    }

    @Override
    protected Object doTopCall(Script script, Context cx, Scriptable scope, Scriptable thisObj) {
        startCall();
        try {
            return super.doTopCall(script, cx, scope, thisObj);
        } finally {
            endCall();
        }
    }

    @Override
    protected void observeInstructionCount(Context cx, int count) {
        // Once stopped, the next scripts of the report stop at once too
        if (!stopped && !asked.getAsBoolean() && !outOfTime()) return;
        throw stop();
    }

    /** Same choice as BIRT's own contexts */
    @Override
    protected boolean hasFeature(Context cx, int feature) {
        return feature == Context.FEATURE_DYNAMIC_SCOPE || super.hasFeature(cx, feature);
    }
}
