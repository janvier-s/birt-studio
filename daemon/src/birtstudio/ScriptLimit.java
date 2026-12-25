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
 * Stops a report script that never ends. Only the processor time of one script call counts: a long report
 * runs many short scripts, and waiting for a database uses no processor.
 */
final class ScriptLimit extends ContextFactory {
    private static final int SECONDS = Integer.parseInt(System.getenv().getOrDefault("BIRT_SCRIPT_SECONDS", "60"));
    private static final ThreadMXBean THREADS = ManagementFactory.getThreadMXBean();

    private long end;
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
        throw new IllegalStateException("A script of the report was stopped: it ran for " + SECONDS + " seconds without ending.");
    }

    @Override
    protected Context makeContext() {
        Context cx = super.makeContext();
        cx.setInstructionObserverThreshold(10_000);
        if (guard != null) cx.setClassShutter(guard);
        return cx;
    }

    private void startCall() {
        end = THREADS.getCurrentThreadCpuTime() + TimeUnit.SECONDS.toNanos(SECONDS);
    }

    @Override
    protected Object doTopCall(Callable callable, Context cx, Scriptable scope, Scriptable thisObj, Object[] args) {
        startCall();
        return super.doTopCall(callable, cx, scope, thisObj, args);
    }

    @Override
    protected Object doTopCall(Script script, Context cx, Scriptable scope, Scriptable thisObj) {
        startCall();
        return super.doTopCall(script, cx, scope, thisObj);
    }

    @Override
    protected void observeInstructionCount(Context cx, int count) {
        // Once stopped, the next scripts of the report stop at once too
        if (!stopped && !asked.getAsBoolean() && THREADS.getCurrentThreadCpuTime() < end) return;
        stopped = true;
        throw new Stop();
    }

    /** Same choice as BIRT's own contexts */
    @Override
    protected boolean hasFeature(Context cx, int feature) {
        return feature == Context.FEATURE_DYNAMIC_SCOPE || super.hasFeature(cx, feature);
    }
}
