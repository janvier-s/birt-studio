package birtstudio;

import static birtstudio.Http.*;
import static birtstudio.OpenReport.*;
import static birtstudio.RouteSupport.*;

import com.sun.net.httpserver.HttpExchange;
import org.eclipse.birt.report.model.api.*;

import java.util.*;

/** Calls about one element. */
final class ElementRoutes {
    private static final String ELEMENT = "/api/element/";

    private static final Routes ROUTES = new Routes()
        .onId("GET", ELEMENT, "/expression-context", ElementRoutes::expressionContext)
        .on("POST", "/api/expression/check", ElementRoutes::checkExpression)
        .onId("GET", ELEMENT, "", (ex, id) -> reading(() -> sendJson(ex, 200, ElementInspector.buildElementInspector(id))))
        .onId("POST", ELEMENT, "/property", ElementRoutes::setProperty)
        .onId("POST", ELEMENT, "/properties", ElementRoutes::setProperties)
        .onId("POST", ELEMENT, "/rename-binding", ElementRoutes::renameBinding)
        .on("POST", "/api/elements/rename-batch", ElementRoutes::renameBatch)
        .on("POST", "/api/elements/set-property-batch", ElementRoutes::setPropertyBatch)
        .on("POST", "/api/elements/delete-batch", ElementRoutes::deleteBatch)
        .onId("POST", ELEMENT, "/rename", ElementRoutes::rename)
        .onId("POST", ELEMENT, "/structure", ElementRoutes::changeStructure)
        .onId("GET", "/api/image/", "", ElementImage::serveElementImage)
        .onId("POST", ELEMENT, "/move", ElementRoutes::move)
        .onId("POST", ELEMENT, "/duplicate", ElementRoutes::duplicate)
        .onId("POST", ELEMENT, "/paste", ElementRoutes::paste)
        .onId("POST", ELEMENT, "/copy", ElementRoutes::copy)
        .on("POST", "/api/paste", ElementRoutes::pasteFromOtherReport)
        .on("POST", "/api/element/add", ElementRoutes::add)
        .onId("DELETE", ELEMENT, "", ElementRoutes::delete);

    /** False when the address is not one of these. */
    static boolean handle(HttpExchange ex, String method, String path) throws Exception {
        return ROUTES.handle(ex, method, path);
    }

    private static void expressionContext(HttpExchange ex, long id) throws Exception {
        Map<String, String> q = queryOf(ex);
        reading(() -> {
            ExpressionService.requireUnchanged(q, null);
            sendJson(ex, 200, ExpressionService.context(Engines.designEngine, currentDesign, findElement(id),
                q.getOrDefault("property", ""), q.get("member"), Integer.parseInt(q.getOrDefault("index", "-1"))));
        });
    }

    private static void checkExpression(HttpExchange ex) throws Exception {
        Object expression = readJsonBody(ex).get("expression");
        sendJson(ex, 200, ExpressionService.check(expression == null ? null : String.valueOf(expression)));
    }

    private static void setProperty(HttpExchange ex, long id) throws Exception {
        Map<String, Object> body = readJsonBody(ex);
        changing(ex, () -> {
            applyProperty(findElement(id), String.valueOf(body.get("name")), body);
            sendElement(ex, id);
        });
    }

    /** A new name goes to all that reads the element. */
    private static void applyProperty(DesignElementHandle h, String property, Map<String, Object> body) throws Exception {
        boolean clear = Boolean.TRUE.equals(body.get("clear"));
        Object value = body.get("value");
        ElementEdits.requireNoContents(h, property);
        boolean renames = "name".equals(property) && !clear && !ElementEdits.isBlank(value);
        if (renames && Boolean.TRUE.equals(body.get("ask")) && Renames.asks(h)) Renames.ask(h, String.valueOf(value).trim());
        if (renames && h instanceof ParameterHandle param) {
            References.renameParameter(param, String.valueOf(value).trim(), Boolean.TRUE.equals(body.get("agreed")));
        } else if (renames && Renames.concerns(h)) {
            Renames.rename(h, String.valueOf(value).trim());
        } else if (clear && !property.contains(".")) {
            if (value instanceof Map<?, ?> edit && edit.containsKey("was")) {
                ExpressionService.requireUnchanged(edit, h.getStringProperty(property));
            }
            if (h instanceof GroupHandle group && "groupName".equals(property)) DataBindings.requireUnused(group);
            h.clearProperty(property);
        } else {
            ElementEdits.setSmartProperty(h, property, clear ? null : value);
        }
    }

    private static void setProperties(HttpExchange ex, long id) throws Exception {
        Map<String, Object> body = readJsonBody(ex);
        changing(ex, () -> {
            ElementEdits.changeProperties(findElement(id), body.get("changes"));
            sendElement(ex, id);
        });
    }

    private static void renameBinding(HttpExchange ex, long id) throws Exception {
        Map<String, Object> body = readJsonBody(ex);
        changing(ex, () -> {
            if (!(findElement(id) instanceof ReportItemHandle owner)) throw new IllegalArgumentException("Element #" + id + " has no columns.");
            String old = String.valueOf(body.get("name"));
            String name = body.get("newName") == null ? "" : String.valueOf(body.get("newName")).trim();
            if (Boolean.TRUE.equals(body.get("preview"))) sendJson(ex, 200, Renames.previewBinding(owner, old, name));
            else sendChanged(ex, "count", Renames.renameBinding(owner, old, name));
        });
    }

    private static void renameBatch(HttpExchange ex) throws Exception {
        Map<String, Object> body = readJsonBody(ex);
        changing(ex, () -> sendChanged(ex, "count", ElementEdits.renameElementsBatch(body)));
    }

    private static void setPropertyBatch(HttpExchange ex) throws Exception {
        Map<String, Object> body = readJsonBody(ex);
        changing(ex, () -> sendChanged(ex, ElementBatches.setProperties(body)));
    }

    private static void deleteBatch(HttpExchange ex) throws Exception {
        Map<String, Object> body = readJsonBody(ex);
        changing(ex, () -> sendChanged(ex, "deleted", ElementBatches.delete(body)));
    }

    private static void rename(HttpExchange ex, long id) throws Exception {
        Map<String, Object> body = readJsonBody(ex);
        String newName = body.get("name") != null ? String.valueOf(body.get("name")).trim() : "";
        changing(ex, () -> {
            DesignElementHandle h = findElement(id);
            if (Boolean.TRUE.equals(body.get("preview"))) {
                sendJson(ex, 200, Renames.preview(h, newName));
                return;
            }
            if (Boolean.TRUE.equals(body.get("ask")) && !newName.isEmpty() && Renames.asks(h)) Renames.ask(h, newName);
            if (h instanceof ParameterHandle param && !newName.isEmpty()) {
                References.renameParameter(param, newName, Boolean.TRUE.equals(body.get("agreed")));
            } else {
                ElementEdits.renameElement(h, newName);
            }
            sendElement(ex, id);
        });
    }

    private static void changeStructure(HttpExchange ex, long id) throws Exception {
        Map<String, Object> body = readJsonBody(ex);
        changing(ex, () -> {
            ElementEdits.mutateStructureList(id, body);
            sendElement(ex, id);
        });
    }

    private static void move(HttpExchange ex, long id) throws Exception {
        Map<String, Object> body = readJsonBody(ex);
        changing(ex, () -> {
            ElementPlaces.moveElement(id, body);
            sendChanged(ex);
        });
    }

    private static void duplicate(HttpExchange ex, long id) throws Exception {
        changing(ex, () -> sendChanged(ex, "newId", ElementPlaces.duplicateElement(id)));
    }

    private static void paste(HttpExchange ex, long id) throws Exception {
        Map<String, Object> body = readJsonBody(ex);
        changing(ex, () -> sendChanged(ex, "newId", ElementPlaces.pasteElement(id, body)));
    }

    private static void copy(HttpExchange ex, long id) throws Exception {
        reading(() -> {
            DesignElementHandle h = findElement(id);
            ElementPlaces.requireMovable(h);
            sendJson(ex, 200, Map.of("ok", true, "copyId", Clipboard.keep(h)));
        });
    }

    private static void pasteFromOtherReport(HttpExchange ex) throws Exception {
        Map<String, Object> body = readJsonBody(ex);
        changing(ex, () -> {
            long newId = ElementPlaces.pasteFromOtherReport(body);
            // Elements copied from another report may carry untrusted scripts or handlers
            trusted = false;
            sendChanged(ex, "newId", newId);
        });
    }

    private static void add(HttpExchange ex) throws Exception {
        Map<String, Object> body = readJsonBody(ex);
        changing(ex, () -> sendChanged(ex, "newId", ElementPlaces.addElement(body)));
    }

    private static void delete(HttpExchange ex, long id) throws Exception {
        changing(ex, () -> {
            DesignElementHandle h = findElement(id);
            if (!"1".equals(queryOf(ex).get("agreed"))) References.requireUnused(h);
            ElementPlaces.deleteElement(h);
            sendChanged(ex);
        });
    }

    private static void sendElement(HttpExchange ex, long id) throws Exception {
        sendChanged(ex, "element", ElementInspector.buildElementInspector(id));
    }
}
