package birtstudio;

import static birtstudio.Http.*;
import static birtstudio.OpenReport.*;
import static birtstudio.RouteSupport.*;

import com.sun.net.httpserver.HttpExchange;
import org.eclipse.birt.report.model.api.*;

import java.nio.charset.StandardCharsets;
import java.util.*;

/** Calls about styles, tables, master pages, the check before delivery and Axelor logins. */
final class DesignRoutes {
    private static final String STYLE = "/api/style/";
    private static final String TABLE = "/api/table/";

    private static final Routes ROUTES = new Routes()
        .on("GET", "/api/styles/predefined", ex -> sendJson(ex, 200, Map.of("names", StyleService.predefined())))
        .when("POST", path -> "/api/style".equals(path) || path.startsWith(STYLE), DesignRoutes::saveStyle)
        .on("POST", "/api/styles/css", DesignRoutes::importCss)
        .onId("POST", TABLE, "/bind-column", DesignRoutes::bindColumn)
        .onId("POST", TABLE, "/group", DesignRoutes::changeGroup)
        .onId("POST", TABLE, "/op", DesignRoutes::changeTable)
        .on("POST", "/api/master-page", DesignRoutes::addMasterPage)
        .on("GET", "/api/diagnostics", DesignRoutes::diagnose)
        .on("POST", "/api/axelor/clean-logins", DesignRoutes::cleanLogins);

    /** False when the address is not one of these. */
    static boolean handle(HttpExchange ex, String method, String path) throws Exception {
        return ROUTES.handle(ex, method, path);
    }

    /** Without an ID, a new style. */
    private static void saveStyle(HttpExchange ex) throws Exception {
        String path = ex.getRequestURI().getPath();
        Map<String, Object> body = readJsonBody(ex);
        changing(ex, () -> {
            SharedStyleHandle style = null;
            if (path.length() > STYLE.length()) {
                if (!(findElement(parseId(path.substring(STYLE.length()))) instanceof SharedStyleHandle s)) throw new IllegalArgumentException("This element is not a style.");
                style = s;
                if (Boolean.TRUE.equals(body.get("ask")) && !ElementEdits.isBlank(body.get("name"))) Renames.ask(style, String.valueOf(body.get("name")).trim());
            }
            sendChanged(ex, "id", StyleService.save(currentDesign, style, body));
        });
    }

    private static void importCss(HttpExchange ex) throws Exception {
        Map<String, Object> body = readJsonBody(ex);
        changing(ex, () -> {
            Map<String, Object> out = new LinkedHashMap<>(StyleService.css(currentDesign, body));
            if (!Boolean.TRUE.equals(body.get("preview"))) out.put("report", ReportSnapshot.buildReportSnapshot());
            sendJson(ex, 200, out);
        });
    }

    private static void bindColumn(HttpExchange ex, long id) throws Exception {
        Map<String, Object> body = readJsonBody(ex);
        changing(ex, () -> {
            DataBindings.BindResult br = DataBindings.bindTableColumn(currentDesign, id, body);
            sendChanged(ex, "bindingName", br.bindingName(), "dataItemId", br.dataItemId(), "headerLabelId", br.headerLabelId());
        });
    }

    private static void changeGroup(HttpExchange ex, long id) throws Exception {
        Map<String, Object> body = readJsonBody(ex);
        changing(ex, () -> sendChanged(ex, "groupId", DataBindings.mutateTableGroup(currentDesign, id, body)));
    }

    private static void changeTable(HttpExchange ex, long id) throws Exception {
        Map<String, Object> body = readJsonBody(ex);
        changing(ex, () -> sendChanged(ex, "focusId", TableOps.executeTableOp(id, body)));
    }

    private static void addMasterPage(HttpExchange ex) throws Exception {
        Map<String, Object> body = readJsonBody(ex);
        changing(ex, () -> sendChanged(ex, "newId", PageModels.add(currentDesign, body)));
    }

    private static void diagnose(HttpExchange ex) throws Exception {
        String axelor = queryOf(ex).get("axelor");
        byte[] fontsOf;
        synchronized (LOCK) {
            requireOpen();
            fontsOf = serializeDesignBytes();
        }
        // Reading the fonts takes seconds after a start: the other calls go on meanwhile
        FontService.waitFor(fontsOf);
        reading(() -> sendJson(ex, 200, DiagnosticsService.run(currentDesign, currentPath, serializeDesignBytes(), axelor == null || axelor.isEmpty() ? null : "1".equals(axelor))));
    }

    private static void cleanLogins(HttpExchange ex) throws Exception {
        changing(ex, () -> sendChanged(ex, "removed", AxelorCredentials.clean(currentDesign, new String(serializeDesignBytes(), StandardCharsets.UTF_8))));
    }
}
