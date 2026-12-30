package birtstudio;

import static birtstudio.Http.*;
import static birtstudio.OpenReport.*;

import com.sun.net.httpserver.HttpExchange;

import java.util.*;

/** Calls about renders: start, follow, stop, and what is known of the last ones. */
final class RenderRoutes {
    /** False when the address is not one of these. */
    static boolean handle(HttpExchange ex, String method, String path) throws Exception {
        if ("GET".equals(method) && path.startsWith("/api/render-map/")) {
            sendJson(ex, 200, ReportRender.describeAreas(path.substring("/api/render-map/".length())));
            return true;
        }
        if ("GET".equals(method) && path.startsWith("/api/render-source/")) {
            ReportRender.sendRenderSource(ex, path.substring("/api/render-source/".length()));
            return true;
        }
        // Before anything that waits for the lock of the report: a long render is asked about while it runs
        if ("GET".equals(method) && "/api/render/status".equals(path)) {
            sendJson(ex, 200, RenderJob.status(parseQuery(ex.getRequestURI().getRawQuery()).get("id")));
            return true;
        }
        if ("POST".equals(method) && "/api/render/stop".equals(path)) {
            sendJson(ex, 200, Map.of("stopped", RenderJob.stop(readJsonBody(ex).get("id"))));
            return true;
        }
        if ("POST".equals(method) && "/api/render".equals(path)) {
            Map<String, Object> body = readJsonBody(ex);
            String format = String.valueOf(body.getOrDefault("format", "PDF")).toUpperCase(Locale.ROOT);
            if (!ReportRender.RENDER_TYPES.containsKey(format)) throw new IllegalArgumentException("Unknown format: " + format + ". Use PDF, HTML, DOCX, XLSX or PPTX.");
            @SuppressWarnings("unchecked")
            Map<String, Object> params = body.get("params") instanceof Map<?, ?> m
                ? (Map<String, Object>) m : Collections.emptyMap();
            RenderJob job = RenderJob.begin(body.get("renderId"));
            try {
                byte[] xmlBytes;
                String baseName;
                ReportTrust.Guard guard;
                synchronized (LOCK) {
                    requireOpen();
                    xmlBytes = serializeDesignBytes();
                    baseName = currentPath;
                    if (DataService.readsOnly(body)) ReportRender.requireNothingWrites();
                    else if (!Boolean.TRUE.equals(body.get("allowDdl"))) ReportRender.requireNoWriting(xmlBytes, body.get("acceptWrites"));
                    guard = trusted ? null : new ReportTrust.Guard();
                    if (guard != null) {
                        ReportTrust.require(
                            ReportTrust.parts(currentDesign, body.get("connection") != null),
                            guard, xmlBytes, ReportTrust.companionTexts(currentDesign, baseName));
                    }
                }
                SlowWork.takeSlowPlace(job);
                try {
                    ReportRender.renderReport(ex, xmlBytes, baseName, format, params, body, guard, job);
                } finally {
                    SlowWork.SLOW_WORK.release();
                }
            } catch (Throwable e) {
                ex.getResponseHeaders().set("X-Render-Phase", job.reached());
                // A render that is stopped fails in many ways: the answer is always that it was stopped
                job.check();
                throw e;
            } finally {
                job.close();
            }
            return true;
        }
        return false;
    }
}
