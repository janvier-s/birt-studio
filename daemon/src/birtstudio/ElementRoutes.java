package birtstudio;

import static birtstudio.Http.*;
import static birtstudio.OpenReport.*;

import com.sun.net.httpserver.HttpExchange;
import org.eclipse.birt.report.model.api.*;

import java.util.*;

/** Calls about one element. */
final class ElementRoutes {
    /** False when the address is not one of these. */
    static boolean handle(HttpExchange ex, String method, String path) throws Exception {
        if ("GET".equals(method) && path.startsWith("/api/element/") && path.endsWith("/expression-context")) {
            long id = parseId(path.substring("/api/element/".length(), path.length() - "/expression-context".length()));
            Map<String, String> q = parseQuery(ex.getRequestURI().getRawQuery());
            synchronized (LOCK) {
                requireOpen();
                ExpressionService.requireUnchanged(q, null);
                sendJson(ex, 200, ExpressionService.context(Engines.designEngine, currentDesign, findElement(id),
                    q.getOrDefault("property", ""), q.get("member"), Integer.parseInt(q.getOrDefault("index", "-1"))));
            }
            return true;
        }
        if ("POST".equals(method) && "/api/expression/check".equals(path)) {
            Object expression = readJsonBody(ex).get("expression");
            sendJson(ex, 200, ExpressionService.check(expression == null ? null : String.valueOf(expression)));
            return true;
        }
        if ("GET".equals(method) && path.startsWith("/api/element/")) {
            long id = parseId(path.substring("/api/element/".length()));
            synchronized (LOCK) {
                requireOpen();
                sendJson(ex, 200, ElementInspector.buildElementInspector(id));
            }
            return true;
        }
        if ("POST".equals(method) && path.startsWith("/api/element/") && path.endsWith("/property")) {
            String mid = path.substring("/api/element/".length(), path.length() - "/property".length());
            long id = parseId(mid);
            Map<String, Object> body = readJsonBody(ex);
            String propName = String.valueOf(body.get("name"));
            boolean clear = Boolean.TRUE.equals(body.get("clear"));
            Object value = body.get("value");
            synchronized (LOCK) {
                requireOpen();
                requireReport(ex);
                DesignElementHandle h = findElement(id);
                ElementEdits.requireNoContents(h, propName);
                if (Boolean.TRUE.equals(body.get("ask")) && "name".equals(propName) && !clear && !ElementEdits.isBlank(value) && Renames.concerns(h)) {
                    Renames.ask(h, String.valueOf(value).trim());
                }
                if (h instanceof ParameterHandle param && "name".equals(propName) && !clear && !ElementEdits.isBlank(value)) {
                    References.renameParameter(param, String.valueOf(value).trim(), Boolean.TRUE.equals(body.get("agreed")));
                } else if ("name".equals(propName) && !clear && !ElementEdits.isBlank(value) && Renames.concerns(h)) {
                    Renames.rename(h, String.valueOf(value).trim());
                } else if (clear && !propName.contains(".")) {
                    h.clearProperty(propName);
                } else if (clear) {
                    ElementEdits.setSmartProperty(h, propName, null);
                } else {
                    ElementEdits.setSmartProperty(h, propName, value);
                }
                Map<String, Object> out = new LinkedHashMap<>();
                out.put("ok", true);
                out.put("element", ElementInspector.buildElementInspector(id));
                out.put("report", ReportSnapshot.buildReportSnapshot());
                sendJson(ex, 200, out);
            }
            return true;
        }
        if ("POST".equals(method) && path.startsWith("/api/element/") && path.endsWith("/properties")) {
            long id = parseId(path.substring("/api/element/".length(), path.length() - "/properties".length()));
            Map<String, Object> body = readJsonBody(ex);
            synchronized (LOCK) {
                requireOpen();
                requireReport(ex);
                ElementEdits.changeProperties(findElement(id), body.get("changes"));
                Map<String, Object> out = new LinkedHashMap<>();
                out.put("ok", true);
                out.put("element", ElementInspector.buildElementInspector(id));
                out.put("report", ReportSnapshot.buildReportSnapshot());
                sendJson(ex, 200, out);
            }
            return true;
        }
        if ("POST".equals(method) && path.startsWith("/api/element/") && path.endsWith("/rename-binding")) {
            long id = parseId(path.substring("/api/element/".length(), path.length() - "/rename-binding".length()));
            Map<String, Object> body = readJsonBody(ex);
            synchronized (LOCK) {
                requireOpen();
                requireReport(ex);
                if (!(findElement(id) instanceof ReportItemHandle owner)) throw new IllegalArgumentException("Element #" + id + " has no columns.");
                String old = String.valueOf(body.get("name"));
                String name = body.get("newName") == null ? "" : String.valueOf(body.get("newName")).trim();
                if (Boolean.TRUE.equals(body.get("preview"))) {
                    sendJson(ex, 200, Renames.previewBinding(owner, old, name));
                    return true;
                }
                int count = Renames.renameBinding(owner, old, name);
                sendJson(ex, 200, Map.of("ok", true, "count", count, "report", ReportSnapshot.buildReportSnapshot()));
            }
            return true;
        }
        if ("POST".equals(method) && "/api/elements/rename-batch".equals(path)) {
            Map<String, Object> body = readJsonBody(ex);
            synchronized (LOCK) {
                requireOpen();
                requireReport(ex);
                int count = ElementEdits.renameElementsBatch(body);
                Map<String, Object> out = new LinkedHashMap<>();
                out.put("ok", true);
                out.put("count", count);
                out.put("report", ReportSnapshot.buildReportSnapshot());
                sendJson(ex, 200, out);
            }
            return true;
        }
        if ("POST".equals(method) && "/api/elements/set-property-batch".equals(path)) {
            Map<String, Object> body = readJsonBody(ex);
            synchronized (LOCK) {
                requireOpen();
                requireReport(ex);
                Map<String, Object> out = new LinkedHashMap<>();
                out.put("ok", true);
                out.putAll(ElementBatches.setProperties(body));
                out.put("report", ReportSnapshot.buildReportSnapshot());
                sendJson(ex, 200, out);
            }
            return true;
        }
        if ("POST".equals(method) && "/api/elements/delete-batch".equals(path)) {
            Map<String, Object> body = readJsonBody(ex);
            synchronized (LOCK) {
                requireOpen();
                requireReport(ex);
                Map<String, Object> out = new LinkedHashMap<>();
                out.put("ok", true);
                out.put("deleted", ElementBatches.delete(body));
                out.put("report", ReportSnapshot.buildReportSnapshot());
                sendJson(ex, 200, out);
            }
            return true;
        }
        if ("POST".equals(method) && path.startsWith("/api/element/") && path.endsWith("/rename")) {
            String mid = path.substring("/api/element/".length(), path.length() - "/rename".length());
            long id = parseId(mid);
            Map<String, Object> body = readJsonBody(ex);
            String newName = body.get("name") != null ? String.valueOf(body.get("name")).trim() : "";
            synchronized (LOCK) {
                requireOpen();
                requireReport(ex);
                DesignElementHandle h = findElement(id);
                if (Boolean.TRUE.equals(body.get("preview"))) {
                    sendJson(ex, 200, Renames.preview(h, newName));
                    return true;
                }
                if (Boolean.TRUE.equals(body.get("ask")) && !newName.isEmpty() && Renames.concerns(h)) Renames.ask(h, newName);
                if (h instanceof ParameterHandle param && !newName.isEmpty()) {
                    References.renameParameter(param, newName, Boolean.TRUE.equals(body.get("agreed")));
                } else {
                    ElementEdits.renameElement(h, newName);
                }
                Map<String, Object> out = new LinkedHashMap<>();
                out.put("ok", true);
                out.put("element", ElementInspector.buildElementInspector(id));
                out.put("report", ReportSnapshot.buildReportSnapshot());
                sendJson(ex, 200, out);
            }
            return true;
        }
        if ("POST".equals(method) && path.startsWith("/api/element/") && path.endsWith("/structure")) {
            String mid = path.substring("/api/element/".length(), path.length() - "/structure".length());
            long id = parseId(mid);
            Map<String, Object> body = readJsonBody(ex);
            synchronized (LOCK) {
                requireOpen();
                requireReport(ex);
                ElementEdits.mutateStructureList(id, body);
                Map<String, Object> out = new LinkedHashMap<>();
                out.put("ok", true);
                out.put("element", ElementInspector.buildElementInspector(id));
                out.put("report", ReportSnapshot.buildReportSnapshot());
                sendJson(ex, 200, out);
            }
            return true;
        }
        if ("GET".equals(method) && path.startsWith("/api/image/")) {
            long id = parseId(path.substring("/api/image/".length()));
            ElementImage.serveElementImage(ex, id);
            return true;
        }
        if ("POST".equals(method) && path.startsWith("/api/element/") && path.endsWith("/move")) {
            String mid = path.substring("/api/element/".length(), path.length() - "/move".length());
            long id = parseId(mid);
            Map<String, Object> body = readJsonBody(ex);
            synchronized (LOCK) {
                requireOpen();
                requireReport(ex);
                ElementPlaces.moveElement(id, body);
                Map<String, Object> out = new LinkedHashMap<>();
                out.put("ok", true);
                out.put("report", ReportSnapshot.buildReportSnapshot());
                sendJson(ex, 200, out);
            }
            return true;
        }
        if ("POST".equals(method) && path.startsWith("/api/element/") && path.endsWith("/duplicate")) {
            String mid = path.substring("/api/element/".length(), path.length() - "/duplicate".length());
            long id = parseId(mid);
            synchronized (LOCK) {
                requireOpen();
                requireReport(ex);
                long newId = ElementPlaces.duplicateElement(id);
                Map<String, Object> out = new LinkedHashMap<>();
                out.put("ok", true);
                out.put("newId", newId);
                out.put("report", ReportSnapshot.buildReportSnapshot());
                sendJson(ex, 200, out);
            }
            return true;
        }
        if ("POST".equals(method) && path.startsWith("/api/element/") && path.endsWith("/paste")) {
            String mid = path.substring("/api/element/".length(), path.length() - "/paste".length());
            long id = parseId(mid);
            Map<String, Object> body = readJsonBody(ex);
            synchronized (LOCK) {
                requireOpen();
                requireReport(ex);
                long newId = ElementPlaces.pasteElement(id, body);
                Map<String, Object> out = new LinkedHashMap<>();
                out.put("ok", true);
                out.put("newId", newId);
                out.put("report", ReportSnapshot.buildReportSnapshot());
                sendJson(ex, 200, out);
            }
            return true;
        }
        if ("POST".equals(method) && path.startsWith("/api/element/") && path.endsWith("/copy")) {
            long id = parseId(path.substring("/api/element/".length(), path.length() - "/copy".length()));
            synchronized (LOCK) {
                requireOpen();
                DesignElementHandle h = findElement(id);
                ElementPlaces.requireMovable(h);
                sendJson(ex, 200, Map.of("ok", true, "copyId", Clipboard.keep(h)));
            }
            return true;
        }
        if ("POST".equals(method) && "/api/paste".equals(path)) {
            Map<String, Object> body = readJsonBody(ex);
            synchronized (LOCK) {
                requireOpen();
                requireReport(ex);
                long newId = ElementPlaces.pasteFromOtherReport(body);
                Map<String, Object> out = new LinkedHashMap<>();
                out.put("ok", true);
                out.put("newId", newId);
                out.put("report", ReportSnapshot.buildReportSnapshot());
                sendJson(ex, 200, out);
            }
            return true;
        }
        if ("POST".equals(method) && "/api/element/add".equals(path)) {
            Map<String, Object> body = readJsonBody(ex);
            synchronized (LOCK) {
                requireOpen();
                requireReport(ex);
                long newId = ElementPlaces.addElement(body);
                Map<String, Object> out = new LinkedHashMap<>();
                out.put("ok", true);
                out.put("newId", newId);
                out.put("report", ReportSnapshot.buildReportSnapshot());
                sendJson(ex, 200, out);
            }
            return true;
        }
        if ("DELETE".equals(method) && path.startsWith("/api/element/")) {
            long id = parseId(path.substring("/api/element/".length()));
            synchronized (LOCK) {
                requireOpen();
                requireReport(ex);
                DesignElementHandle h = findElement(id);
                if (!"1".equals(parseQuery(ex.getRequestURI().getRawQuery()).get("agreed"))) References.requireUnused(h);
                ElementPlaces.deleteElement(h);
                Map<String, Object> out = new LinkedHashMap<>();
                out.put("ok", true);
                out.put("report", ReportSnapshot.buildReportSnapshot());
                sendJson(ex, 200, out);
            }
            return true;
        }
        return false;
    }
}
