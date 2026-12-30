package birtstudio;

import com.sun.net.httpserver.HttpExchange;

import java.io.IOException;
import java.io.InputStream;
import java.util.concurrent.ArrayBlockingQueue;
import java.util.concurrent.Executor;
import java.util.concurrent.ThreadPoolExecutor;
import java.util.concurrent.TimeUnit;

/**
 * The threads that answer the requests: a fixed number, then a queue. Far more than the renders of SlowWork: those that wait
 * for a place give up after some seconds, so a free thread always comes back for a save or a stop.
 */
final class RequestThreads {
    private static final int THREADS = 64;
    private static final int WAITING = 256;
    /** To receive a whole request. Every caller is on this computer: one that is slower holds a thread for nothing */
    private static final String REQUEST_SECONDS = "60";
    private static final String REQUEST_TIME = "sun.net.httpserver.maxReqTime";

    /** Only says that the daemon is busy. Never the thread of the server that takes the calls: it must not wait for one */
    private static final class Refusing extends Thread {
        Refusing(Runnable task) {
            super(task, "request-refused");
        }
    }

    private RequestThreads() {}

    /** Before the server is created: it reads its settings once */
    static Executor create() {
        if (System.getProperty(REQUEST_TIME) == null) System.setProperty(REQUEST_TIME, REQUEST_SECONDS);
        ThreadPoolExecutor refusing = new ThreadPoolExecutor(1, 1, 30, TimeUnit.SECONDS, new ArrayBlockingQueue<>(WAITING), Refusing::new);
        refusing.allowCoreThreadTimeOut(true);
        // Full too: the server closes the connection
        ThreadPoolExecutor pool = new ThreadPoolExecutor(THREADS, THREADS, 60, TimeUnit.SECONDS, new ArrayBlockingQueue<>(WAITING),
            (task, full) -> refusing.execute(task));
        pool.allowCoreThreadTimeOut(true);
        return pool;
    }

    /** True when this request came while every thread was taken: it gets 503, and nothing else is done for it */
    static boolean refused(HttpExchange ex) throws IOException {
        if (!(Thread.currentThread() instanceof Refusing)) return false;
        // The server reads what is left of a request before it ends the answer. One that is not all there is cut instead: it
        // would keep this thread waiting
        InputStream body = ex.getRequestBody();
        String length = ex.getRequestHeaders().getFirst("Content-Length");
        boolean whole = !ex.getRequestHeaders().containsKey("Transfer-Encoding")
            && (length == null || length.matches("\\d{1,9}") && body.available() >= Integer.parseInt(length));
        if (whole) Http.sendError(ex, 503, "Too many requests at once. Try again in a moment.");
        else ex.close();
        return true;
    }
}
