package birtstudio;

import static birtstudio.Http.*;
import static birtstudio.OpenReport.*;

import com.sun.net.httpserver.HttpExchange;
import org.eclipse.birt.report.model.api.CommandStack;

import java.util.*;
import java.util.concurrent.Callable;
import java.util.function.Predicate;

/** What the groups of calls share: the table of addresses, the guards of the open report, and the usual answers. */
final class RouteSupport {
    interface Call {
        void run(HttpExchange ex) throws Exception;
    }

    interface CallOnId {
        void run(HttpExchange ex, long id) throws Exception;
    }

    interface Work {
        void run() throws Exception;
    }

    /** The addresses of one group. The first that matches answers. */
    static final class Routes {
        private record Route(String method, Predicate<String> path, Call call) {}

        private final List<Route> routes = new ArrayList<>();

        Routes on(String method, String path, Call call) {
            return when(method, path::equals, call);
        }

        /** An ID between the two parts. The end may be empty. */
        Routes onId(String method, String start, String end, CallOnId call) {
            return when(method, path -> {
                if (!path.startsWith(start) || !path.endsWith(end) || path.length() <= start.length() + end.length()) return false;
                String id = path.substring(start.length(), path.length() - end.length());
                for (int i = 0; i < id.length(); i++) {
                    if (!Character.isDigit(id.charAt(i))) return false;
                }
                return true;
            }, ex -> {
                String path = ex.getRequestURI().getPath();
                call.run(ex, parseId(path.substring(start.length(), path.length() - end.length())));
            });
        }

        Routes when(String method, Predicate<String> path, Call call) {
            routes.add(new Route(method, path, call));
            return this;
        }

        /** False when the address is not one of these. */
        boolean handle(HttpExchange ex, String method, String path) throws Exception {
            for (Route route : routes) {
                if (!route.method().equals(method) || !route.path().test(path)) continue;
                route.call().run(ex);
                return true;
            }
            return false;
        }
    }

    static Map<String, String> queryOf(HttpExchange ex) {
        return parseQuery(ex.getRequestURI().getRawQuery());
    }

    /** Reads the open report, alone. */
    static void reading(Work work) throws Exception {
        synchronized (LOCK) {
            requireOpen();
            work.run();
        }
    }

    /** Changes the open report, alone, when it is the one the caller means. */
    static void changing(HttpExchange ex, Work work) throws Exception {
        synchronized (LOCK) {
            requireOpen();
            requireReport(ex);
            work.run();
            if (currentDesign != null && currentDesign.getCommandStack().canUndo()) {
                XML_REDO.clear();
            }
        }
    }

    /** Report-level actions (save, undo, redo, XML apply, close, trust) that manage history themselves. */
    static void reportAction(HttpExchange ex, Work work) throws Exception {
        synchronized (LOCK) {
            requireOpen();
            requireReport(ex);
            work.run();
        }
    }

    /** One undo step, or no change at all. */
    static <T> T inTransaction(CommandStack stack, String label, Callable<T> work) throws Exception {
        stack.startTrans(label);
        T result;
        try {
            result = work.call();
        } catch (Throwable t) {
            stack.rollback();
            if (t instanceof Error err) throw err;
            if (t instanceof Exception ex) throw ex;
            throw new RuntimeException(t);
        }
        stack.commit();
        return result;
    }

    /** Names and values in turn. A value may be null. */
    static Map<String, Object> fields(Object... pairs) {
        Map<String, Object> out = new LinkedHashMap<>();
        for (int i = 0; i < pairs.length; i += 2) out.put((String) pairs[i], pairs[i + 1]);
        return out;
    }

    /** The answer to a change: ok, what it gives, then the report as it is now. Call while holding LOCK. */
    static void sendChanged(HttpExchange ex, Map<String, Object> given) throws Exception {
        Map<String, Object> out = new LinkedHashMap<>();
        out.put("ok", true);
        out.putAll(given);
        out.put("report", ReportSnapshot.buildReportSnapshot());
        sendJson(ex, 200, out);
    }

    static void sendChanged(HttpExchange ex, Object... pairs) throws Exception {
        sendChanged(ex, fields(pairs));
    }
}
