package birtstudio;

import static birtstudio.Http.*;
import static birtstudio.OpenReport.*;

import com.sun.net.httpserver.HttpExchange;
import com.sun.net.httpserver.HttpServer;
import org.eclipse.birt.report.model.api.command.NameException;
import org.eclipse.birt.report.model.api.metadata.PropertyValueException;

import java.io.*;
import java.net.InetSocketAddress;
import java.util.*;
import java.util.concurrent.Executor;

/** The program: starts BIRT, answers on its address, and gives each call to the routes that know it. */
public final class BirtDaemon {
    public static void main(String[] args) throws Exception {
        int port = Integer.parseInt(System.getProperty("birt.daemon.port",
            System.getenv().getOrDefault("BIRT_DAEMON_PORT", "4170")));
        String birtHome = System.getProperty("BIRT_HOME", "");
        if (Boolean.getBoolean("birt.end.with.parent")) endWithParent();

        long t0 = System.currentTimeMillis();
        System.out.println("[birt-daemon] Booting BIRT Platform + DesignEngine + ReportEngine...");
        Engines.start(birtHome);

        long bootMs = System.currentTimeMillis() - t0;
        System.out.println("[birt-daemon] Ready in " + bootMs + "ms on http://127.0.0.1:" + port);

        Executor threads = RequestThreads.create();
        HttpServer server = HttpServer.create(new InetSocketAddress("127.0.0.1", port), 0);
        server.setExecutor(threads);
        server.createContext("/api/", BirtDaemon::handleApi);
        LocalAccess.key = LocalAccess.writeKey(port);
        server.start();

        Runtime.getRuntime().addShutdownHook(new Thread(() -> {
            try {
                Engines.stop();
            } catch (Exception ignored) {}
        }));
    }

    /** Started by the app: ends with it, even when it crashed. The system closes this pipe in every case. */
    private static void endWithParent() {
        Thread watch = new Thread(() -> {
            try {
                while (System.in.read() >= 0) { /* Nothing is ever said here */ }
            } catch (IOException gone) {
                // Same as the end
            }
            System.exit(0);
        }, "parent-watch");
        watch.setDaemon(true);
        watch.start();
    }

    private static void handleApi(HttpExchange ex) throws IOException {
        if (RequestThreads.refused(ex)) return;
        if (!LocalAccess.isLocalProgram(ex)) {
            sendError(ex, 403, "Origin not allowed");
            return;
        }
        if (!LocalAccess.hasKey(ex)) {
            // The start scripts only need to know that it runs
            if ("GET".equals(ex.getRequestMethod()) && "/api/health".equals(ex.getRequestURI().getPath())) {
                sendJson(ex, 200, Map.of("ok", true));
            } else {
                sendError(ex, 401, "Only BIRT Studio may call this address. Use http://127.0.0.1:4171");
            }
            return;
        }
        if ("OPTIONS".equalsIgnoreCase(ex.getRequestMethod())) {
            ex.sendResponseHeaders(204, -1);
            ex.close();
            return;
        }
        String path = ex.getRequestURI().getPath();
        String method = ex.getRequestMethod().toUpperCase(Locale.ROOT);
        try {
            if ("GET".equals(method) && "/api/health".equals(path)) {
                Map<String, Object> res = new LinkedHashMap<>();
                res.put("ok", true);
                res.put("birtVersion", "4.26.0");
                synchronized (LOCK) {
                    res.put("openPath", currentPath);
                    res.put("explicitlyClosed", explicitlyClosed);
                }
                res.put("defaultDir", ReportFiles.DEFAULT_WORKSPACE_DIR);
                sendJson(ex, 200, res);
                return;
            }
            if (ReportRoutes.handle(ex, method, path)
                || ElementRoutes.handle(ex, method, path)
                || DesignRoutes.handle(ex, method, path)
                || DataRoutes.handle(ex, method, path)
                || RenderRoutes.handle(ex, method, path)) return;
            sendError(ex, 404, "Not found: " + method + " " + path);
        } catch (ExpressionService.Conflict e) {
            sendJson(ex, 409, Map.of("error", e.getMessage(), "code", e.code, "detail", e.detail));
        } catch (References.Question e) {
            sendJson(ex, 409, Map.of("error", e.getMessage(), "code", e.code, "detail", e.detail));
        } catch (ReportVersion.Choice e) {
            sendJson(ex, 409, Map.of("error", e.getMessage(), "code", "VERSION", "detail", e.detail));
        } catch (NameException e) {
            // With a code, the page says it in its own language
            String code = NameException.DESIGN_EXCEPTION_DUPLICATE.equals(e.getErrorCode()) ? "NAME_TAKEN"
                : NameException.DESIGN_EXCEPTION_INVALID_NAME.equals(e.getErrorCode()) ? "NAME_INVALID" : "NAME";
            sendJson(ex, 400, Map.of("ok", false, "error", messageOf(e), "code", code, "detail", String.valueOf(e.getName())));
        } catch (PropertyValueException e) {
            // Set as a property, a name that is not valid is a wrong value for BIRT
            if (!"name".equals(e.getPropertyName())) sendError(ex, 400, messageOf(e));
            else sendJson(ex, 400, Map.of("ok", false, "error", messageOf(e), "code", "NAME_INVALID", "detail", String.valueOf(e.getInvalidValue())));
        } catch (Limits.TooLarge e) {
            sendJson(ex, 413, Map.of("ok", false, "error", e.getMessage(), "code", "TOO_LARGE"));
        } catch (RenderProblems.Failed e) {
            sendJson(ex, 400, Map.of("ok", false, "error", messageOf(e), "detail", Map.of("problems", e.problems)));
        } catch (Throwable e) {
            // Errors too, such as a stack overflow: the client would wait forever for an answer
            sendError(ex, 400, messageOf(e));
        }
    }

    /** BIRT fails while writing the message of some of its own errors. */
    private static String messageOf(Throwable e) {
        try {
            e.printStackTrace();
            if (e.getMessage() != null) return e.getMessage();
        } catch (RuntimeException unreadable) {
            for (StackTraceElement at : e.getStackTrace()) System.err.println("\tat " + at);
        }
        return e.getClass().getSimpleName();
    }
}
