package birtstudio;

import com.ibm.icu.util.ULocale;
import com.sun.net.httpserver.HttpExchange;
import com.sun.net.httpserver.HttpServer;

import org.eclipse.birt.core.framework.Platform;
import org.eclipse.birt.report.engine.api.*;
import org.eclipse.birt.report.model.api.*;
import org.eclipse.birt.report.model.api.core.IStructure;
import org.eclipse.birt.report.model.api.elements.structures.*;
import org.eclipse.birt.report.model.api.metadata.*;

import java.io.*;
import java.net.InetSocketAddress;
import java.net.URLDecoder;
import java.nio.charset.StandardCharsets;
import java.nio.file.*;
import java.util.*;
import java.util.concurrent.Executors;
import java.util.logging.Level;

public final class BirtDaemon {
    private static IDesignEngine designEngine;
    private static SessionHandle session;
    private static IReportEngine reportEngine;
    private static ReportDesignHandle currentDesign;
    private static String currentPath;
    private static final Object LOCK = new Object();
    private static final String DEFAULT_WORKSPACE_DIR = System.getProperty(
        "birt.workspace.dir",
        System.getenv().getOrDefault("BIRT_WORKSPACE_DIR", "/Users/Janvier/Work/50-59-tools/54-eclipse")
    );

    private static final List<String> VISUAL_STYLE_PROPS = List.of(
        "backgroundColor", "color", "fontFamily", "fontSize", "fontWeight", "fontStyle",
        "textAlign", "verticalAlign", "textUnderline", "textLineThrough",
        "paddingTop", "paddingRight", "paddingBottom", "paddingLeft",
        "marginTop", "marginRight", "marginBottom", "marginLeft",
        "borderTopStyle", "borderTopWidth", "borderTopColor",
        "borderRightStyle", "borderRightWidth", "borderRightColor",
        "borderBottomStyle", "borderBottomWidth", "borderBottomColor",
        "borderLeftStyle", "borderLeftWidth", "borderLeftColor",
        "width", "height", "display"
    );

    public static void main(String[] args) throws Exception {
        int port = Integer.parseInt(System.getProperty("birt.daemon.port",
            System.getenv().getOrDefault("BIRT_DAEMON_PORT", "4170")));
        String birtHome = System.getProperty("BIRT_HOME", "");

        long t0 = System.currentTimeMillis();
        System.out.println("[birt-daemon] Booting BIRT Platform + DesignEngine + ReportEngine...");

        EngineConfig engineConfig = new EngineConfig();
        if (!birtHome.isEmpty()) {
            engineConfig.setBIRTHome(birtHome);
        }
        engineConfig.setLogConfig(null, Level.WARNING);
        Platform.startup(engineConfig);

        IDesignEngineFactory dFactory = (IDesignEngineFactory) Platform.createFactoryObject(
            IDesignEngineFactory.EXTENSION_DESIGN_ENGINE_FACTORY);
        DesignConfig dConfig = new DesignConfig();
        designEngine = dFactory != null ? dFactory.createDesignEngine(dConfig) : new DesignEngine(dConfig);
        session = designEngine.newSessionHandle(ULocale.ENGLISH);

        IReportEngineFactory rFactory = (IReportEngineFactory) Platform.createFactoryObject(
            IReportEngineFactory.EXTENSION_REPORT_ENGINE_FACTORY);
        reportEngine = rFactory.createReportEngine(engineConfig);

        long bootMs = System.currentTimeMillis() - t0;
        System.out.println("[birt-daemon] Ready in " + bootMs + "ms on http://127.0.0.1:" + port);

        HttpServer server = HttpServer.create(new InetSocketAddress("127.0.0.1", port), 0);
        server.setExecutor(Executors.newFixedThreadPool(4));
        server.createContext("/api/", BirtDaemon::handleApi);
        server.start();

        Runtime.getRuntime().addShutdownHook(new Thread(() -> {
            try {
                if (reportEngine != null) reportEngine.destroy();
                Platform.shutdown();
            } catch (Exception ignored) {}
        }));
    }

    private static void handleApi(HttpExchange ex) throws IOException {
        addCors(ex);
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
                res.put("openPath", currentPath);
                res.put("defaultDir", DEFAULT_WORKSPACE_DIR);
                sendJson(ex, 200, res);
                return;
            }
            if ("GET".equals(method) && "/api/files".equals(path)) {
                Map<String, String> q = parseQuery(ex.getRequestURI().getRawQuery());
                String dir = q.getOrDefault("dir", DEFAULT_WORKSPACE_DIR);
                sendJson(ex, 200, listDesignFiles(dir));
                return;
            }
            if ("POST".equals(method) && "/api/open".equals(path)) {
                Map<String, Object> body = readJsonBody(ex);
                String filePath = String.valueOf(body.getOrDefault("path", ""));
                synchronized (LOCK) {
                    openFile(filePath);
                    sendJson(ex, 200, buildReportSnapshot());
                }
                return;
            }
            if ("GET".equals(method) && "/api/report".equals(path)) {
                synchronized (LOCK) {
                    requireOpen();
                    sendJson(ex, 200, buildReportSnapshot());
                }
                return;
            }
            if ("GET".equals(method) && path.startsWith("/api/element/")) {
                long id = parseId(path.substring("/api/element/".length()));
                synchronized (LOCK) {
                    requireOpen();
                    sendJson(ex, 200, buildElementInspector(id));
                }
                return;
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
                    DesignElementHandle h = findElement(id);
                    if (clear) {
                        h.clearProperty(propName);
                    } else {
                        setSmartProperty(h, propName, value);
                    }
                    Map<String, Object> out = new LinkedHashMap<>();
                    out.put("ok", true);
                    out.put("element", buildElementInspector(id));
                    out.put("report", buildReportSnapshot());
                    sendJson(ex, 200, out);
                }
                return;
            }
            if ("POST".equals(method) && "/api/elements/rename-batch".equals(path)) {
                Map<String, Object> body = readJsonBody(ex);
                synchronized (LOCK) {
                    requireOpen();
                    int count = renameElementsBatch(body);
                    Map<String, Object> out = new LinkedHashMap<>();
                    out.put("ok", true);
                    out.put("count", count);
                    out.put("report", buildReportSnapshot());
                    sendJson(ex, 200, out);
                }
                return;
            }
            if ("POST".equals(method) && path.startsWith("/api/element/") && path.endsWith("/rename")) {
                String mid = path.substring("/api/element/".length(), path.length() - "/rename".length());
                long id = parseId(mid);
                Map<String, Object> body = readJsonBody(ex);
                String newName = body.get("name") != null ? String.valueOf(body.get("name")).trim() : "";
                synchronized (LOCK) {
                    requireOpen();
                    DesignElementHandle h = findElement(id);
                    renameElement(h, newName);
                    Map<String, Object> out = new LinkedHashMap<>();
                    out.put("ok", true);
                    out.put("element", buildElementInspector(id));
                    out.put("report", buildReportSnapshot());
                    sendJson(ex, 200, out);
                }
                return;
            }
            if ("POST".equals(method) && path.startsWith("/api/element/") && path.endsWith("/structure")) {
                String mid = path.substring("/api/element/".length(), path.length() - "/structure".length());
                long id = parseId(mid);
                Map<String, Object> body = readJsonBody(ex);
                synchronized (LOCK) {
                    requireOpen();
                    mutateStructureList(id, body);
                    Map<String, Object> out = new LinkedHashMap<>();
                    out.put("ok", true);
                    out.put("element", buildElementInspector(id));
                    out.put("report", buildReportSnapshot());
                    sendJson(ex, 200, out);
                }
                return;
            }
            if ("POST".equals(method) && "/api/element/add".equals(path)) {
                Map<String, Object> body = readJsonBody(ex);
                synchronized (LOCK) {
                    requireOpen();
                    long newId = addElement(body);
                    Map<String, Object> out = new LinkedHashMap<>();
                    out.put("ok", true);
                    out.put("newId", newId);
                    out.put("report", buildReportSnapshot());
                    sendJson(ex, 200, out);
                }
                return;
            }
            if ("DELETE".equals(method) && path.startsWith("/api/element/")) {
                long id = parseId(path.substring("/api/element/".length()));
                synchronized (LOCK) {
                    requireOpen();
                    DesignElementHandle h = findElement(id);
                    h.drop();
                    Map<String, Object> out = new LinkedHashMap<>();
                    out.put("ok", true);
                    out.put("report", buildReportSnapshot());
                    sendJson(ex, 200, out);
                }
                return;
            }
            if ("POST".equals(method) && "/api/undo".equals(path)) {
                synchronized (LOCK) {
                    requireOpen();
                    CommandStack cs = currentDesign.getCommandStack();
                    if (cs.canUndo()) cs.undo();
                    sendJson(ex, 200, buildReportSnapshot());
                }
                return;
            }
            if ("POST".equals(method) && "/api/redo".equals(path)) {
                synchronized (LOCK) {
                    requireOpen();
                    CommandStack cs = currentDesign.getCommandStack();
                    if (cs.canRedo()) cs.redo();
                    sendJson(ex, 200, buildReportSnapshot());
                }
                return;
            }
            if ("POST".equals(method) && "/api/xml".equals(path)) {
                Map<String, Object> body = readJsonBody(ex);
                String xml = String.valueOf(body.getOrDefault("xml", ""));
                synchronized (LOCK) {
                    requireOpen();
                    applyRawXml(xml);
                    sendJson(ex, 200, buildReportSnapshot());
                }
                return;
            }
            if ("POST".equals(method) && "/api/save".equals(path)) {
                Map<String, Object> body = readJsonBody(ex);
                String saveAs = body.get("path") != null ? String.valueOf(body.get("path")) : null;
                synchronized (LOCK) {
                    requireOpen();
                    if (saveAs != null && !saveAs.isBlank()) {
                        currentDesign.saveAs(saveAs);
                        currentPath = saveAs;
                    } else {
                        currentDesign.save();
                    }
                    Map<String, Object> out = new LinkedHashMap<>();
                    out.put("ok", true);
                    out.put("path", currentPath);
                    sendJson(ex, 200, out);
                }
                return;
            }
            if ("POST".equals(method) && "/api/render".equals(path)) {
                Map<String, Object> body = readJsonBody(ex);
                String format = String.valueOf(body.getOrDefault("format", "PDF")).toUpperCase(Locale.ROOT);
                @SuppressWarnings("unchecked")
                Map<String, Object> params = body.get("params") instanceof Map<?, ?> m
                    ? (Map<String, Object>) m : Collections.emptyMap();
                byte[] xmlBytes;
                String baseName;
                synchronized (LOCK) {
                    requireOpen();
                    xmlBytes = serializeDesignBytes();
                    baseName = currentPath;
                }
                renderReport(ex, xmlBytes, baseName, format, params);
                return;
            }
            sendError(ex, 404, "Not found: " + method + " " + path);
        } catch (Exception e) {
            e.printStackTrace();
            sendError(ex, 400, e.getMessage() != null ? e.getMessage() : e.getClass().getSimpleName());
        }
    }

    private static void requireOpen() {
        if (currentDesign == null) {
            throw new IllegalStateException("No report open. Call POST /api/open first.");
        }
    }

    private static void openFile(String path) throws Exception {
        Path p = Path.of(path).toAbsolutePath().normalize();
        if (!Files.isRegularFile(p)) {
            throw new FileNotFoundException("Report not found: " + p);
        }
        if (currentDesign != null) {
            currentDesign.close();
        }
        currentDesign = session.openDesign(p.toString());
        currentPath = p.toString();
    }

    private static void applyRawXml(String xml) throws Exception {
        ByteArrayInputStream bais = new ByteArrayInputStream(xml.getBytes(StandardCharsets.UTF_8));
        ReportDesignHandle reloaded = session.openDesign(currentPath, bais);
        reloaded.setFileName(currentPath);
        if (currentDesign != null) currentDesign.close();
        currentDesign = reloaded;
    }

    private static byte[] serializeDesignBytes() throws IOException {
        ByteArrayOutputStream baos = new ByteArrayOutputStream(32768);
        currentDesign.serialize(baos);
        return baos.toByteArray();
    }

    private static DesignElementHandle findElement(long id) {
        if (id == currentDesign.getID()) return currentDesign;
        DesignElementHandle h = currentDesign.getElementByID(id);
        if (h == null) throw new IllegalArgumentException("Element ID not found: " + id);
        return h;
    }

    private static Map<String, Object> listDesignFiles(String rootDir) throws IOException {
        Path root = Path.of(rootDir).toAbsolutePath().normalize();
        List<Map<String, Object>> files = new ArrayList<>();
        if (Files.isDirectory(root)) {
            Files.walk(root, 5).forEach(p -> {
                if (Files.isRegularFile(p)) {
                    String name = p.getFileName().toString().toLowerCase(Locale.ROOT);
                    if (name.endsWith(".rptdesign") || name.endsWith(".rpttemplate") || name.endsWith(".rptlibrary")) {
                        Map<String, Object> item = new LinkedHashMap<>();
                        item.put("name", p.getFileName().toString());
                        item.put("path", p.toString());
                        item.put("relPath", root.relativize(p).toString());
                        files.add(item);
                    }
                }
            });
        }
        files.sort(Comparator.comparing(m -> String.valueOf(m.get("relPath"))));
        Map<String, Object> out = new LinkedHashMap<>();
        out.put("dir", root.toString());
        out.put("files", files);
        return out;
    }

    private static Map<String, Object> buildReportSnapshot() throws IOException {
        Map<String, Object> out = new LinkedHashMap<>();
        out.put("path", currentPath);
        out.put("fileName", Path.of(currentPath).getFileName().toString());
        out.put("id", currentDesign.getID());
        out.put("title", safeStr(currentDesign.getStringProperty("title")));
        out.put("units", safeStr(currentDesign.getStringProperty("units")));
        CommandStack cs = currentDesign.getCommandStack();
        out.put("needsSave", currentDesign.needsSave());
        out.put("canUndo", cs.canUndo());
        out.put("canRedo", cs.canRedo());
        out.put("undoLabel", cs.getUndoLabel());
        out.put("redoLabel", cs.getRedoLabel());
        out.put("masterPages", serializeSlot(currentDesign.getMasterPages()));
        out.put("body", serializeSlot(currentDesign.getBody()));
        out.put("dataSources", serializeSlot(currentDesign.getDataSources()));
        out.put("dataSets", serializeSlot(currentDesign.getDataSets()));
        out.put("parameters", serializeSlot(currentDesign.getParameters()));
        out.put("styles", serializeSlot(currentDesign.getStyles()));
        out.put("xml", new String(serializeDesignBytes(), StandardCharsets.UTF_8));
        return out;
    }

    private static List<Map<String, Object>> serializeSlot(SlotHandle slot) {
        List<Map<String, Object>> list = new ArrayList<>();
        if (slot == null) return list;
        for (DesignElementHandle child : slot.getContents()) {
            list.add(serializeElementNode(child));
        }
        return list;
    }

    private static Map<String, Object> serializeElementNode(DesignElementHandle h) {
        Map<String, Object> node = new LinkedHashMap<>();
        IElementDefn defn = h.getDefn();
        node.put("id", h.getID());
        node.put("type", defn.getName());
        node.put("displayType", defn.getDisplayName());
        node.put("name", h.getName());
        String displayLabel = readElementLabel(h);
        if (displayLabel != null) node.put("displayLabel", displayLabel);
        node.put("supportsRomName", defn.getNameOption() != MetaDataConstants.NO_NAME);

        // Common display fields for visual canvas & outline
        if (h instanceof LabelHandle lh) {
            node.put("text", lh.getText());
        } else if (h instanceof TextItemHandle th) {
            node.put("text", th.getContent());
            node.put("contentType", th.getContentType());
        } else if (h instanceof TextDataHandle tdh) {
            node.put("text", tdh.getValueExpr());
            node.put("contentType", tdh.getContentType());
        } else if (h instanceof DataItemHandle dh) {
            node.put("resultSetColumn", dh.getResultSetColumn());
        } else if (h instanceof ImageHandle ih) {
            node.put("imageName", ih.getImageName());
            node.put("uri", ih.getURI());
            node.put("source", ih.getSource());
        } else if (h instanceof CellHandle ch) {
            node.put("colSpan", ch.getColumnSpan());
            node.put("rowSpan", ch.getRowSpan());
            node.put("column", ch.getColumn());
        } else if (h instanceof ColumnHandle colh) {
            node.put("width", safeStr(colh.getStringProperty("width")));
            node.put("repeat", colh.getRepeatCount());
        } else if (h instanceof RowHandle rh) {
            node.put("height", safeStr(rh.getStringProperty("height")));
        } else if (h instanceof ScalarParameterHandle sph) {
            node.put("dataType", sph.getDataType());
            node.put("promptText", sph.getPromptText());
            node.put("defaultValue", sph.getDefaultValue());
            node.put("isRequired", sph.isRequired());
        } else if (h instanceof OdaDataSetHandle dsh) {
            node.put("dataSource", dsh.getDataSourceName());
            node.put("queryText", dsh.getQueryText());
        } else if (h instanceof SimpleMasterPageHandle mph) {
            node.put("pageType", mph.getPageType());
            node.put("orientation", mph.getOrientation());
            node.put("topMargin", safeStr(mph.getStringProperty("topMargin")));
            node.put("bottomMargin", safeStr(mph.getStringProperty("bottomMargin")));
            node.put("leftMargin", safeStr(mph.getStringProperty("leftMargin")));
            node.put("rightMargin", safeStr(mph.getStringProperty("rightMargin")));
        } else if (h instanceof ExtendedItemHandle eih) {
            node.put("extensionName", eih.getExtensionName());
        }

        String dataSet = safeStr(h.getStringProperty("dataSet"));
        if (dataSet != null && !dataSet.isEmpty()) node.put("dataSet", dataSet);
        String styleName = safeStr(h.getStringProperty("style"));
        if (styleName != null && !styleName.isEmpty()) node.put("styleName", styleName);

        // Computed visual styles for WYSIWYG rendering
        Map<String, String> css = new LinkedHashMap<>();
        for (String p : VISUAL_STYLE_PROPS) {
            try {
                PropertyHandle ph = h.getPropertyHandle(p);
                if (ph != null) {
                    String val = ph.getStringValue();
                    if (val != null && !val.isEmpty()) {
                        css.put(p, val);
                    }
                }
            } catch (Exception ignored) {}
        }
        if (!css.isEmpty()) node.put("style", css);

        // Slots (Header, Detail, Footer, Groups, Columns, Rows, Content, PageHeader, PageFooter...)
        List<Map<String, Object>> slots = new ArrayList<>();
        int slotCount = defn.getSlotCount();
        for (int i = 0; i < slotCount; i++) {
            SlotHandle sh = h.getSlot(i);
            if (sh == null) continue;
            ISlotDefn sd = sh.getDefn();
            Map<String, Object> sMap = new LinkedHashMap<>();
            sMap.put("slotId", i);
            sMap.put("name", sd.getName());
            sMap.put("displayName", sd.getDisplayName());
            sMap.put("children", serializeSlot(sh));
            slots.add(sMap);
        }
        if (!slots.isEmpty()) node.put("slots", slots);

        return node;
    }

    private static Map<String, Object> buildElementInspector(long id) {
        DesignElementHandle h = findElement(id);
        IElementDefn defn = h.getDefn();

        Map<String, Object> out = new LinkedHashMap<>();
        out.put("id", h.getID());
        out.put("type", defn.getName());
        out.put("displayType", defn.getDisplayName());
        out.put("name", h.getName());
        String displayLabel = readElementLabel(h);
        if (displayLabel != null) out.put("displayLabel", displayLabel);
        out.put("supportsRomName", defn.getNameOption() != MetaDataConstants.NO_NAME);

        List<Map<String, Object>> properties = new ArrayList<>();
        List<Map<String, Object>> scripts = new ArrayList<>();
        Set<String> seen = new HashSet<>();

        List<IElementPropertyDefn> allDefs = new ArrayList<>(defn.getProperties());
        for (IElementPropertyDefn m : defn.getMethods()) {
            if (!allDefs.contains(m)) allDefs.add(m);
        }

        for (IElementPropertyDefn pd : allDefs) {
            if (!seen.add(pd.getName())) continue;
            if (!pd.isVisible()) continue;

            PropertyHandle ph = h.getPropertyHandle(pd.getName());
            if (ph == null) continue;

            Map<String, Object> pMap = new LinkedHashMap<>();
            pMap.put("name", pd.getName());
            pMap.put("displayName", pd.getDisplayName() != null ? pd.getDisplayName() : pd.getName());
            String typeName = typeCodeName(pd.getTypeCode());
            pMap.put("type", typeName);
            pMap.put("typeCode", pd.getTypeCode());
            pMap.put("isStyle", pd.isStyleProperty());
            pMap.put("isList", pd.isList());
            pMap.put("isReadOnly", pd.isReadOnly());
            pMap.put("allowExpression", pd.allowExpression());
            pMap.put("isLocal", ph.isLocal());
            pMap.put("isSet", ph.isSet());
            pMap.put("group", classifyGroup(pd));

            Object defVal = pd.getDefault();
            if (defVal != null) pMap.put("defaultValue", defVal.toString());

            // Choices / enum values
            IChoiceSet cs = pd.getAllowedChoices();
            if (cs == null) cs = pd.getChoices();
            if (cs != null && cs.getChoices() != null && cs.getChoices().length > 0) {
                List<Map<String, String>> choices = new ArrayList<>();
                for (IChoice c : cs.getChoices()) {
                    Map<String, String> cm = new LinkedHashMap<>();
                    cm.put("name", c.getName());
                    cm.put("label", c.getDisplayName() != null ? c.getDisplayName() : c.getName());
                    choices.add(cm);
                }
                pMap.put("choices", choices);
            }

            // Allowed units for dimension properties
            IChoiceSet units = pd.getAllowedUnits();
            if (units != null && units.getChoices() != null && units.getChoices().length > 0) {
                List<String> uList = new ArrayList<>();
                for (IChoice c : units.getChoices()) uList.add(c.getName());
                pMap.put("units", uList);
            }

            // Structure list vs scalar value
            if (pd.getTypeCode() == IPropertyType.STRUCT_TYPE) {
                IStructureDefn sd = pd.getStructDefn();
                if (sd != null) {
                    List<Map<String, Object>> members = new ArrayList<>();
                    Iterator<IPropertyDefn> mit = sd.propertiesIterator();
                    while (mit != null && mit.hasNext()) {
                        IPropertyDefn mpd = mit.next();
                        Map<String, Object> mm = new LinkedHashMap<>();
                        mm.put("name", mpd.getName());
                        mm.put("displayName", mpd.getDisplayName() != null ? mpd.getDisplayName() : mpd.getName());
                        mm.put("type", typeCodeName(mpd.getTypeCode()));
                        IChoiceSet mcs = mpd.getAllowedChoices() != null ? mpd.getAllowedChoices() : mpd.getChoices();
                        if (mcs != null && mcs.getChoices() != null) {
                            List<String> ch = new ArrayList<>();
                            for (IChoice c : mcs.getChoices()) ch.add(c.getName());
                            mm.put("choices", ch);
                        }
                        members.add(mm);
                    }
                    pMap.put("structName", sd.getName());
                    pMap.put("structMembers", members);
                }
                List<Map<String, Object>> items = new ArrayList<>();
                Iterator<?> it = ph.iterator();
                while (it != null && it.hasNext()) {
                    Object item = it.next();
                    if (item instanceof StructureHandle sh) {
                        Map<String, Object> row = new LinkedHashMap<>();
                        Iterator<?> mit = sh.iterator();
                        while (mit != null && mit.hasNext()) {
                            Object mhObj = mit.next();
                            if (mhObj instanceof MemberHandle mh) {
                                String sv = mh.getStringValue();
                                if (sv != null) row.put(mh.getDefn().getName(), sv);
                            }
                        }
                        items.add(row);
                    }
                }
                pMap.put("value", items);
            } else if (pd.isList()) {
                List<?> lv = ph.getListValue();
                List<String> items = new ArrayList<>();
                if (lv != null) {
                    for (Object o : lv) if (o != null) items.add(o.toString());
                }
                pMap.put("value", items);
            } else {
                String strVal = ph.getStringValue();
                pMap.put("value", strVal);
                if (ph.isLocal()) {
                    pMap.put("localValue", strVal);
                } else {
                    pMap.put("localValue", null);
                }
            }

            if (pd.getTypeCode() == IPropertyType.SCRIPT_TYPE || pd.getMethodInfo() != null) {
                scripts.add(pMap);
            } else {
                properties.add(pMap);
            }
        }

        // Available slots where child elements can be added
        List<Map<String, Object>> slots = new ArrayList<>();
        for (int i = 0; i < defn.getSlotCount(); i++) {
            ISlotDefn sd = defn.getSlot(i);
            Map<String, Object> sm = new LinkedHashMap<>();
            sm.put("slotId", i);
            sm.put("name", sd.getName());
            sm.put("displayName", sd.getDisplayName());
            slots.add(sm);
        }

        out.put("properties", properties);
        out.put("scripts", scripts);
        out.put("slots", slots);
        return out;
    }

    private static String classifyGroup(IElementPropertyDefn pd) {
        String n = pd.getName();
        String g = pd.getGroupName();
        if (pd.getTypeCode() == IPropertyType.SCRIPT_TYPE || pd.getMethodInfo() != null) return "Scripts";
        if (n.startsWith("font") || n.equals("color") || n.startsWith("text") || n.equals("letterSpacing")
            || n.equals("wordSpacing") || n.equals("lineHeight") || n.equals("whiteSpace")) return "Font & Text";
        if (n.startsWith("border")) return "Border";
        if (n.startsWith("padding") || n.startsWith("margin")) return "Spacing";
        if (n.startsWith("background")) return "Background";
        if (n.startsWith("pageBreak") || n.equals("masterPage") || n.equals("repeatHeader")
            || n.equals("widows") || n.equals("orphans")) return "Page Break";
        if (n.equals("visibility") || n.equals("display") || n.equals("showIfBlank")
            || n.equals("suppressDuplicates")) return "Visibility";
        if (n.equals("highlightRules") || n.equals("mapRules")) return "Highlights & Map";
        if (n.equals("boundDataColumns") || n.equals("dataSet") || n.equals("resultSetColumn")
            || n.equals("paramBindings") || n.equals("filter") || n.equals("sort")) return "Data & Binding";
        if (n.startsWith("numberFormat") || n.startsWith("dateTimeFormat") || n.startsWith("stringFormat")
            || n.equals("numberAlign")) return "Format";
        if (n.equals("name") || n.equals("text") || n.equals("content") || n.equals("contentType")
            || n.equals("width") || n.equals("height") || n.equals("style") || n.equals("verticalAlign")
            || n.equals("colSpan") || n.equals("rowSpan") || n.equals("bookmark") || n.equals("toc")
            || n.equals("comments") || n.equals("queryText") || n.equals("dataSource")
            || n.equals("type") || n.equals("orientation")) return "General";
        if (g != null && !g.isEmpty()) return g;
        return "Advanced";
    }

    private static String readElementLabel(DesignElementHandle h) {
        if (h.getName() != null && !h.getName().isEmpty()) return h.getName();
        if (h.getPropertyDefn("groupName") != null) {
            String gn = safeStr(h.getStringProperty("groupName"));
            if (gn != null && !gn.isEmpty()) return gn;
        }
        if (h.getPropertyDefn("bookmarkDisplayName") != null) {
            String bd = safeStr(h.getStringProperty("bookmarkDisplayName"));
            if (bd != null && !bd.isEmpty()) return bd;
        }
        if (currentDesign != null) {
            String key = "birtStudio_label_" + h.getID();
            PropertyHandle cv = currentDesign.getPropertyHandle(ModuleHandle.CONFIG_VARS_PROP);
            if (cv != null) {
                Iterator<?> it = cv.iterator();
                while (it != null && it.hasNext()) {
                    if (it.next() instanceof ConfigVariableHandle cvh && key.equals(cvh.getName())) {
                        return cvh.getValue();
                    }
                }
            }
        }
        return null;
    }

    private static int renameElementsBatch(Map<String, Object> body) throws Exception {
        Object itemsObj = body.get("items");
        if (!(itemsObj instanceof List<?> items) || items.isEmpty()) {
            return 0;
        }
        CommandStack cs = currentDesign.getCommandStack();
        cs.startTrans("Batch rename (" + items.size() + ")");
        int count = 0;
        try {
            for (Object obj : items) {
                if (!(obj instanceof Map<?, ?> m)) continue;
                Object idVal = m.get("id");
                if (idVal == null) continue;
                long id = idVal instanceof Number n ? n.longValue() : parseId(String.valueOf(idVal));
                String newName = m.get("name") != null ? String.valueOf(m.get("name")).trim() : "";
                DesignElementHandle h = findElement(id);
                renameElement(h, newName);
                count++;
            }
            cs.commit();
            return count;
        } catch (Exception e) {
            cs.rollback();
            throw e;
        }
    }

    private static void renameElement(DesignElementHandle h, String newName) throws Exception {
        IElementDefn defn = h.getDefn();
        boolean clear = newName == null || newName.isEmpty();
        if (defn.getNameOption() != MetaDataConstants.NO_NAME) {
            try {
                h.setName(clear ? null : newName);
                return;
            } catch (org.eclipse.birt.report.model.api.command.NameException ignored) {
                // Element has nameSpace="none" (e.g. Row, Cell, Column); fall through to metadata label storage
            }
        }
        if (h.getPropertyDefn("groupName") != null) {
            if (clear) h.clearProperty("groupName");
            else h.setProperty("groupName", newName);
        } else if (h.getPropertyDefn("bookmarkDisplayName") != null) {
            if (clear) h.clearProperty("bookmarkDisplayName");
            else h.setProperty("bookmarkDisplayName", newName);
        } else {
            // Fallback for Column or elements with no ROM label property: store in standard BIRT <config-vars>
            String key = "birtStudio_label_" + h.getID();
            PropertyHandle cv = currentDesign.getPropertyHandle(ModuleHandle.CONFIG_VARS_PROP);
            int existingIdx = -1;
            int idx = 0;
            Iterator<?> it = cv.iterator();
            while (it != null && it.hasNext()) {
                if (it.next() instanceof ConfigVariableHandle cvh && key.equals(cvh.getName())) {
                    existingIdx = idx;
                    break;
                }
                idx++;
            }
            if (clear) {
                if (existingIdx >= 0) cv.removeItem(existingIdx);
            } else if (existingIdx >= 0) {
                ConfigVariableHandle cvh = (ConfigVariableHandle) cv.getAt(existingIdx);
                cvh.setValue(newName);
            } else {
                ConfigVariable var = StructureFactory.createConfigVar();
                var.setName(key);
                var.setValue(newName);
                cv.addItem(var);
            }
        }
    }

    private static void setSmartProperty(DesignElementHandle h, String propName, Object value) throws Exception {
        IElementPropertyDefn pd = h.getPropertyDefn(propName);
        if (value == null || (value instanceof String s && s.isEmpty())) {
            h.clearProperty(propName);
            return;
        }
        if (pd != null) {
            int tc = pd.getTypeCode();
            if (tc == IPropertyType.BOOLEAN_TYPE) {
                if (value instanceof Boolean b) {
                    h.setProperty(propName, b);
                } else {
                    h.setProperty(propName, Boolean.parseBoolean(String.valueOf(value)));
                }
                return;
            }
            if (tc == IPropertyType.INTEGER_TYPE) {
                if (value instanceof Number n) {
                    h.setProperty(propName, n.intValue());
                } else {
                    h.setProperty(propName, Integer.parseInt(String.valueOf(value).trim()));
                }
                return;
            }
        }
        h.setProperty(propName, value);
    }

    @SuppressWarnings("unchecked")
    private static void mutateStructureList(long id, Map<String, Object> body) throws Exception {
        DesignElementHandle h = findElement(id);
        String propName = String.valueOf(body.get("name"));
        String action = String.valueOf(body.getOrDefault("action", "add"));
        PropertyHandle ph = h.getPropertyHandle(propName);
        if (ph == null) throw new IllegalArgumentException("Unknown property: " + propName);

        if ("remove".equals(action)) {
            int idx = ((Number) body.get("index")).intValue();
            ph.removeItem(idx);
            return;
        }
        Map<String, Object> fields = body.get("item") instanceof Map<?, ?> m
            ? (Map<String, Object>) m : Collections.emptyMap();

        if ("add".equals(action)) {
            IStructure struct = createStructure(ph.getDefn().getStructDefn().getName());
            StructureHandle sh = ph.addItem(struct);
            for (Map.Entry<String, Object> e : fields.entrySet()) {
                MemberHandle mh = sh.getMember(e.getKey());
                if (mh != null && e.getValue() != null && !String.valueOf(e.getValue()).isEmpty()) {
                    mh.setValue(e.getValue());
                }
            }
        } else if ("update".equals(action)) {
            int idx = ((Number) body.get("index")).intValue();
            StructureHandle sh = ph.getAt(idx);
            if (sh == null) throw new IllegalArgumentException("Invalid structure index: " + idx);
            for (Map.Entry<String, Object> e : fields.entrySet()) {
                MemberHandle mh = sh.getMember(e.getKey());
                if (mh != null) {
                    if (e.getValue() == null || String.valueOf(e.getValue()).isEmpty()) {
                        mh.setValue(null);
                    } else {
                        mh.setValue(e.getValue());
                    }
                }
            }
        }
    }

    private static IStructure createStructure(String structName) {
        return switch (structName) {
            case "HideRule" -> StructureFactory.createHideRule();
            case "HighlightRule" -> StructureFactory.createHighlightRule();
            case "MapRule" -> StructureFactory.createMapRule();
            case "ComputedColumn" -> StructureFactory.createComputedColumn();
            case "FilterCondition" -> StructureFactory.createFilterCond();
            case "SortKey" -> StructureFactory.createSortKey();
            case "ParamBinding" -> StructureFactory.createParamBinding();
            case "PropertyBinding" -> new PropertyBinding();
            default -> throw new IllegalArgumentException("Unsupported structure type: " + structName);
        };
    }

    private static String typeCodeName(int tc) {
        return switch (tc) {
            case IPropertyType.STRING_TYPE -> "string";
            case IPropertyType.LITERAL_STRING_TYPE -> "literalString";
            case IPropertyType.NUMBER_TYPE -> "number";
            case IPropertyType.INTEGER_TYPE -> "integer";
            case IPropertyType.FLOAT_TYPE -> "float";
            case IPropertyType.DIMENSION_TYPE -> "dimension";
            case IPropertyType.COLOR_TYPE -> "color";
            case IPropertyType.CHOICE_TYPE -> "choice";
            case IPropertyType.BOOLEAN_TYPE -> "boolean";
            case IPropertyType.EXPRESSION_TYPE -> "expression";
            case IPropertyType.HTML_TYPE -> "html";
            case IPropertyType.RESOURCE_KEY_TYPE -> "resourceKey";
            case IPropertyType.URI_TYPE -> "uri";
            case IPropertyType.DATE_TIME_TYPE -> "dateTime";
            case IPropertyType.XML_TYPE -> "xml";
            case IPropertyType.NAME_TYPE -> "name";
            case IPropertyType.ELEMENT_REF_TYPE -> "elementRef";
            case IPropertyType.STRUCT_TYPE -> "struct";
            case IPropertyType.EXTENDS_TYPE -> "extends";
            case IPropertyType.SCRIPT_TYPE -> "script";
            case IPropertyType.STRUCT_REF_TYPE -> "structRef";
            case IPropertyType.LIST_TYPE -> "list";
            case IPropertyType.MEMBER_KEY_TYPE -> "memberKey";
            case IPropertyType.LOCALE_TYPE -> "locale";
            default -> "string";
        };
    }

    private static long addElement(Map<String, Object> body) throws Exception {
        long parentId = ((Number) body.getOrDefault("parentId", currentDesign.getID())).longValue();
        boolean hasExplicitSlot = body.containsKey("slotId") && body.get("slotId") != null;
        int slotId = hasExplicitSlot ? ((Number) body.get("slotId")).intValue() : 0;
        String slotName = body.get("slotName") != null ? String.valueOf(body.get("slotName")).toLowerCase(Locale.ROOT) : null;
        String elemType = String.valueOf(body.getOrDefault("type", "Label"));
        String text = body.get("text") != null ? String.valueOf(body.get("text")) : null;

        DesignElementHandle parent = findElement(parentId);
        ElementFactory factory = currentDesign.getElementFactory();

        SlotHandle targetSlot;
        int defaultRowCols = 2;
        if ("Row".equals(elemType)) {
            if (parent instanceof GridHandle gh) {
                targetSlot = gh.getRows();
                defaultRowCols = Math.max(1, gh.getColumnCount());
            } else if (parent instanceof TableHandle th) {
                defaultRowCols = Math.max(1, th.getColumnCount());
                if ("header".equals(slotName)) targetSlot = th.getHeader();
                else if ("footer".equals(slotName)) targetSlot = th.getFooter();
                else if (hasExplicitSlot) targetSlot = th.getSlot(slotId);
                else targetSlot = th.getDetail();
            } else if (parent instanceof RowHandle rh) {
                targetSlot = rh.getContainerSlotHandle();
                defaultRowCols = Math.max(1, rh.getCells().getCount());
            } else {
                throw new IllegalArgumentException("Select a Grid, Table, or Row to insert a Row.");
            }
        } else if (parent instanceof ReportDesignHandle rdh) {
            targetSlot = rdh.getBody();
        } else if (parent instanceof CellHandle ch) {
            targetSlot = ch.getContent();
        } else if (parent instanceof SimpleMasterPageHandle mph) {
            targetSlot = hasExplicitSlot ? mph.getSlot(slotId) : mph.getPageHeader();
        } else if (parent instanceof GridHandle || parent instanceof TableHandle || parent instanceof RowHandle) {
            // Grids/Tables/Rows cannot directly host report items; add into Report Body
            targetSlot = currentDesign.getBody();
        } else {
            targetSlot = parent.getSlot(slotId);
        }

        DesignElementHandle created = switch (elemType) {
            case "Label" -> {
                LabelHandle lh = factory.newLabel(null);
                lh.setText(text != null ? text : "New Label");
                yield lh;
            }
            case "Text" -> {
                TextItemHandle th = factory.newTextItem(null);
                th.setContentType("html");
                th.setContent(text != null ? text : "<p>Dynamic text</p>");
                yield th;
            }
            case "Data" -> {
                DataItemHandle dh = factory.newDataItem(null);
                if (text != null) dh.setResultSetColumn(text);
                yield dh;
            }
            case "Image" -> factory.newImage(null);
            case "Grid" -> {
                int cols = body.get("cols") instanceof Number n ? n.intValue() : 2;
                int rows = body.get("rows") instanceof Number n ? n.intValue() : 2;
                yield factory.newGridItem(null, cols, rows);
            }
            case "Table" -> {
                int cols = body.get("cols") instanceof Number n ? n.intValue() : 3;
                yield factory.newTableItem(null, cols, 1, 1, 1);
            }
            case "Row" -> {
                int cols = body.get("cols") instanceof Number n ? n.intValue() : defaultRowCols;
                yield factory.newTableRow(cols);
            }
            default -> throw new IllegalArgumentException("Unsupported element type: " + elemType);
        };

        targetSlot.add(created);
        return created.getID();
    }

    private static void renderReport(HttpExchange ex, byte[] xmlBytes, String baseName, String format, Map<String, Object> params) throws Exception {
        long t0 = System.currentTimeMillis();
        IReportRunnable runnable = reportEngine.openReportDesign(baseName, new ByteArrayInputStream(xmlBytes));
        IRunAndRenderTask task = reportEngine.createRunAndRenderTask(runnable);
        try {
            if (!params.isEmpty()) {
                for (Map.Entry<String, Object> e : params.entrySet()) {
                    if (e.getValue() != null && !String.valueOf(e.getValue()).isEmpty()) {
                        task.setParameterValue(e.getKey(), e.getValue());
                    }
                }
            }
            ByteArrayOutputStream out = new ByteArrayOutputStream(65536);
            if ("HTML".equals(format)) {
                HTMLRenderOption opt = new HTMLRenderOption();
                opt.setOutputFormat("html");
                opt.setOutputStream(out);
                opt.setEmbeddable(false);
                opt.setEnableInlineStyle(true);
                opt.setImageHandler(new HTMLCompleteImageHandler());
                task.setRenderOption(opt);
            } else {
                PDFRenderOption opt = new PDFRenderOption();
                opt.setOutputFormat("pdf");
                opt.setOutputStream(out);
                task.setRenderOption(opt);
            }

            task.run();
            long elapsed = System.currentTimeMillis() - t0;
            List<?> errors = task.getErrors();
            String errSummary = "";
            if (errors != null && !errors.isEmpty()) {
                StringBuilder sb = new StringBuilder();
                for (int i = 0; i < Math.min(errors.size(), 5); i++) {
                    if (i > 0) sb.append(" | ");
                    Object err = errors.get(i);
                    sb.append(err instanceof Throwable t && t.getMessage() != null ? t.getMessage() : String.valueOf(err));
                }
                errSummary = sb.toString().replace('\n', ' ').replace('\r', ' ');
                if (errSummary.length() > 600) errSummary = errSummary.substring(0, 600) + "...";
            }

            byte[] bytes = out.toByteArray();
            ex.getResponseHeaders().set("Content-Type", "HTML".equals(format) ? "text/html; charset=utf-8" : "application/pdf");
            ex.getResponseHeaders().set("X-Render-Ms", String.valueOf(elapsed));
            ex.getResponseHeaders().set("X-Render-Errors", errSummary);
            ex.getResponseHeaders().set("Access-Control-Expose-Headers", "X-Render-Ms, X-Render-Errors");
            ex.sendResponseHeaders(200, bytes.length);
            try (OutputStream os = ex.getResponseBody()) {
                os.write(bytes);
            }
        } finally {
            task.close();
        }
    }

    private static long parseId(String s) {
        return Long.parseLong(s.replaceAll("[^0-9]", ""));
    }

    private static String safeStr(String s) {
        return s;
    }

    private static Map<String, Object> readJsonBody(HttpExchange ex) throws IOException {
        byte[] bytes = ex.getRequestBody().readAllBytes();
        String s = new String(bytes, StandardCharsets.UTF_8);
        return Json.parseObject(s);
    }

    private static Map<String, String> parseQuery(String raw) {
        Map<String, String> map = new LinkedHashMap<>();
        if (raw == null || raw.isEmpty()) return map;
        for (String pair : raw.split("&")) {
            int eq = pair.indexOf('=');
            if (eq > 0) {
                String k = URLDecoder.decode(pair.substring(0, eq), StandardCharsets.UTF_8);
                String v = URLDecoder.decode(pair.substring(eq + 1), StandardCharsets.UTF_8);
                map.put(k, v);
            }
        }
        return map;
    }

    private static void addCors(HttpExchange ex) {
        ex.getResponseHeaders().set("Access-Control-Allow-Origin", "*");
        ex.getResponseHeaders().set("Access-Control-Allow-Methods", "GET, POST, PUT, DELETE, OPTIONS");
        ex.getResponseHeaders().set("Access-Control-Allow-Headers", "Content-Type");
    }

    private static void sendJson(HttpExchange ex, int status, Object data) throws IOException {
        byte[] bytes = Json.stringify(data).getBytes(StandardCharsets.UTF_8);
        ex.getResponseHeaders().set("Content-Type", "application/json; charset=utf-8");
        ex.sendResponseHeaders(status, bytes.length);
        try (OutputStream os = ex.getResponseBody()) {
            os.write(bytes);
        }
    }

    private static void sendError(HttpExchange ex, int status, String message) throws IOException {
        Map<String, Object> err = new LinkedHashMap<>();
        err.put("ok", false);
        err.put("error", message);
        sendJson(ex, status, err);
    }
}
