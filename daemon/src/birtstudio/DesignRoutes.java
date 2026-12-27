package birtstudio;

import static birtstudio.Http.*;
import static birtstudio.OpenReport.*;

import com.sun.net.httpserver.HttpExchange;
import org.eclipse.birt.report.model.api.*;

import java.nio.charset.StandardCharsets;
import java.util.*;

/** Calls about styles, tables, master pages, the check before delivery and Axelor logins. */
final class DesignRoutes {
    /** False when the address is not one of these. */
    static boolean handle(HttpExchange ex, String method, String path) throws Exception {
        if ("GET".equals(method) && "/api/styles/predefined".equals(path)) {
            sendJson(ex, 200, Map.of("names", StyleService.predefined()));
            return true;
        }
        if ("POST".equals(method) && ("/api/style".equals(path) || path.startsWith("/api/style/"))) {
            Map<String, Object> body = readJsonBody(ex);
            synchronized (LOCK) {
                requireOpen();
                requireReport(ex);
                SharedStyleHandle style = null;
                if (path.length() > "/api/style/".length()) {
                    if (!(findElement(parseId(path.substring("/api/style/".length()))) instanceof SharedStyleHandle s)) throw new IllegalArgumentException("This element is not a style.");
                    style = s;
                    if (Boolean.TRUE.equals(body.get("ask")) && !ElementEdits.isBlank(body.get("name"))) Renames.ask(style, String.valueOf(body.get("name")).trim());
                }
                long id = StyleService.save(currentDesign, style, body);
                sendJson(ex, 200, Map.of("ok", true, "id", id, "report", ReportSnapshot.buildReportSnapshot()));
            }
            return true;
        }
        if ("POST".equals(method) && "/api/styles/css".equals(path)) {
            Map<String, Object> body = readJsonBody(ex);
            synchronized (LOCK) {
                requireOpen();
                requireReport(ex);
                Map<String, Object> out = new LinkedHashMap<>(StyleService.css(currentDesign, body));
                if (!Boolean.TRUE.equals(body.get("preview"))) out.put("report", ReportSnapshot.buildReportSnapshot());
                sendJson(ex, 200, out);
            }
            return true;
        }
        if ("POST".equals(method) && path.startsWith("/api/table/") && path.endsWith("/bind-column")) {
            String mid = path.substring("/api/table/".length(), path.length() - "/bind-column".length());
            long id = parseId(mid);
            Map<String, Object> body = readJsonBody(ex);
            synchronized (LOCK) {
                requireOpen();
                requireReport(ex);
                DataBindings.BindResult br = DataBindings.bindTableColumn(currentDesign, id, body);
                Map<String, Object> out = new LinkedHashMap<>();
                out.put("ok", true);
                out.put("bindingName", br.bindingName());
                out.put("dataItemId", br.dataItemId());
                out.put("headerLabelId", br.headerLabelId());
                out.put("report", ReportSnapshot.buildReportSnapshot());
                sendJson(ex, 200, out);
            }
            return true;
        }
        if ("POST".equals(method) && path.startsWith("/api/table/") && path.endsWith("/group")) {
            String mid = path.substring("/api/table/".length(), path.length() - "/group".length());
            long id = parseId(mid);
            Map<String, Object> body = readJsonBody(ex);
            synchronized (LOCK) {
                requireOpen();
                requireReport(ex);
                long groupId = DataBindings.mutateTableGroup(currentDesign, id, body);
                Map<String, Object> out = new LinkedHashMap<>();
                out.put("ok", true);
                out.put("groupId", groupId);
                out.put("report", ReportSnapshot.buildReportSnapshot());
                sendJson(ex, 200, out);
            }
            return true;
        }
        if ("POST".equals(method) && path.startsWith("/api/table/") && path.endsWith("/op")) {
            String mid = path.substring("/api/table/".length(), path.length() - "/op".length());
            long id = parseId(mid);
            Map<String, Object> body = readJsonBody(ex);
            synchronized (LOCK) {
                requireOpen();
                requireReport(ex);
                long focusId = TableOps.executeTableOp(id, body);
                Map<String, Object> out = new LinkedHashMap<>();
                out.put("ok", true);
                out.put("focusId", focusId);
                out.put("report", ReportSnapshot.buildReportSnapshot());
                sendJson(ex, 200, out);
            }
            return true;
        }
        if ("POST".equals(method) && "/api/master-page".equals(path)) {
            Map<String, Object> body = readJsonBody(ex);
            synchronized (LOCK) {
                requireOpen();
                requireReport(ex);
                long newId = PageModels.add(currentDesign, body);
                Map<String, Object> out = new LinkedHashMap<>();
                out.put("ok", true);
                out.put("newId", newId);
                out.put("report", ReportSnapshot.buildReportSnapshot());
                sendJson(ex, 200, out);
            }
            return true;
        }
        if ("GET".equals(method) && "/api/diagnostics".equals(path)) {
            String axelor = parseQuery(ex.getRequestURI().getRawQuery()).get("axelor");
            byte[] fontsOf;
            synchronized (LOCK) {
                requireOpen();
                fontsOf = serializeDesignBytes();
            }
            // Reading the fonts takes seconds after a start: the other calls go on meanwhile
            FontService.waitFor(fontsOf);
            synchronized (LOCK) {
                requireOpen();
                sendJson(ex, 200, DiagnosticsService.run(currentDesign, currentPath, serializeDesignBytes(), axelor == null || axelor.isEmpty() ? null : "1".equals(axelor)));
            }
            return true;
        }
        if ("POST".equals(method) && "/api/axelor/clean-logins".equals(path)) {
            synchronized (LOCK) {
                requireOpen();
                requireReport(ex);
                int removed = AxelorCredentials.clean(currentDesign, new String(serializeDesignBytes(), StandardCharsets.UTF_8));
                sendJson(ex, 200, Map.of("ok", true, "removed", removed, "report", ReportSnapshot.buildReportSnapshot()));
            }
            return true;
        }
        return false;
    }
}
