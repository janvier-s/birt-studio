package birtstudio;

import org.eclipse.birt.report.model.api.elements.DesignChoiceConstants;
import org.eclipse.birt.core.exception.BirtException;
import org.eclipse.birt.core.data.DataTypeUtil;
import com.ibm.icu.util.ULocale;
import com.sun.net.httpserver.HttpExchange;
import com.sun.net.httpserver.HttpServer;

import org.eclipse.birt.core.framework.Platform;
import org.eclipse.birt.report.engine.api.*;
import org.eclipse.birt.report.model.api.*;
import org.eclipse.birt.report.model.api.elements.structures.TOC;
import org.eclipse.birt.report.model.api.command.NameException;
import org.eclipse.birt.report.model.api.core.*;
import org.eclipse.birt.report.model.api.elements.structures.*;
import org.eclipse.birt.report.model.api.metadata.*;
import org.eclipse.birt.report.model.api.util.DimensionUtil;
import org.eclipse.birt.report.model.core.Structure;
import org.eclipse.birt.report.model.core.DesignElement;
import org.eclipse.birt.report.model.core.Module;
import org.eclipse.birt.report.model.elements.GroupElement;
import org.eclipse.birt.report.model.util.ContentIterator;

import java.io.*;
import java.net.InetSocketAddress;
import java.net.URL;
import java.net.URLDecoder;
import java.net.URLEncoder;
import java.nio.charset.StandardCharsets;
import java.nio.file.*;
import java.nio.file.attribute.BasicFileAttributes;
import java.util.*;
import java.util.concurrent.Executors;
import java.util.concurrent.Semaphore;
import java.util.concurrent.TimeUnit;
import java.util.logging.Level;
import java.util.regex.Pattern;

public final class BirtDaemon {
    private static IDesignEngine designEngine;
    private static SessionHandle session;
    private static IReportEngine reportEngine;
    private static ReportDesignHandle currentDesign;
    static String currentPath;
    private static boolean explicitlyClosed;
    private static final Object LOCK = new Object();
    /** Renders and previews at a time. A script that never ends keeps its place, but saving still works. */
    private static final Semaphore SLOW_WORK = new Semaphore(4);
    private static final int SLOW_WORK_WAIT_SECONDS = 20;
    private static final Deque<byte[]> XML_UNDO = new ArrayDeque<>();
    private static final Deque<byte[]> XML_REDO = new ArrayDeque<>();
    private static final int MAX_XML_UNDO = 20;
    /** Content at the last open or save. BIRT's own needsSave() is reset by every serialization. */
    private static byte[] savedXml = new byte[0];
    private static ReportVersion fileVersion;
    /** The file itself at the last open or save: Eclipse or git may have changed it since. */
    /** The user trusts the open report: its scripts may use Java */
    private static boolean trusted;
    private static byte[] fileAtOpen = new byte[0];
    private static final Pattern LOCAL_HOST =
        Pattern.compile("(localhost|127\\.0\\.0\\.1|\\[::1\\])(:\\d+)?", Pattern.CASE_INSENSITIVE);
    private static final Pattern REPORT_FILE =
        Pattern.compile(".*\\.(rptdesign|rpttemplate)", Pattern.CASE_INSENSITIVE | Pattern.DOTALL);
    private static final String DEFAULT_WORKSPACE_DIR = System.getProperty(
        "birt.workspace.dir",
        System.getenv().getOrDefault("BIRT_WORKSPACE_DIR", Path.of(System.getProperty("user.home"), "Documents").toString())
    );

    /** Defaults that change nothing on screen: left out to keep large reports light. */
    private static final Set<String> NEUTRAL_STYLES = Set.of(
        "textOverline=none", "textTransform=none", "letterSpacing=normal", "wordSpacing=normal",
        "lineHeight=normal", "whiteSpace=normal", "fontVariant=normal", "bidiTextDirection=ltr", "textIndent=0pt"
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
        "width", "height", "display",
        "textOverline", "textTransform", "letterSpacing", "wordSpacing", "lineHeight",
        "whiteSpace", "fontVariant", "bidiTextDirection", "textIndent"
    );

    public static void main(String[] args) throws Exception {
        int port = Integer.parseInt(System.getProperty("birt.daemon.port",
            System.getenv().getOrDefault("BIRT_DAEMON_PORT", "4170")));
        String birtHome = System.getProperty("BIRT_HOME", "");
        if (Boolean.getBoolean("birt.end.with.parent")) endWithParent();

        long t0 = System.currentTimeMillis();
        System.out.println("[birt-daemon] Booting BIRT Platform + DesignEngine + ReportEngine...");

        EngineConfig engineConfig = new EngineConfig();
        if (!birtHome.isEmpty()) {
            engineConfig.setBIRTHome(birtHome);
        }
        engineConfig.setLogConfig(null, Level.WARNING);
        FontService.configure(engineConfig);
        Platform.startup(engineConfig);

        IDesignEngineFactory dFactory = (IDesignEngineFactory) Platform.createFactoryObject(
            IDesignEngineFactory.EXTENSION_DESIGN_ENGINE_FACTORY);
        DesignConfig dConfig = new DesignConfig();
        designEngine = dFactory != null ? dFactory.createDesignEngine(dConfig) : new DesignEngine(dConfig);
        session = designEngine.newSessionHandle(ULocale.ENGLISH);

        IReportEngineFactory rFactory = (IReportEngineFactory) Platform.createFactoryObject(
            IReportEngineFactory.EXTENSION_REPORT_ENGINE_FACTORY);
        reportEngine = rFactory.createReportEngine(engineConfig);

        FontService.start();

        long bootMs = System.currentTimeMillis() - t0;
        System.out.println("[birt-daemon] Ready in " + bootMs + "ms on http://127.0.0.1:" + port);

        HttpServer server = HttpServer.create(new InetSocketAddress("127.0.0.1", port), 0);
        server.setExecutor(Executors.newCachedThreadPool());
        server.createContext("/api/", BirtDaemon::handleApi);
        key = writeKey(port);
        server.start();

        Runtime.getRuntime().addShutdownHook(new Thread(() -> {
            try {
                if (reportEngine != null) reportEngine.destroy();
                Platform.shutdown();
            } catch (Exception ignored) {}
        }));
    }

    /** Only the bridge may give orders: it reads this key, new at each start, from a file of the user. */
    private static String key;

    /** Windows has no such permissions, and refuses them: there, the folder of the user is already private. */
    static java.nio.file.attribute.FileAttribute<?>[] ownerOnly(String permissions) {
        if (!java.nio.file.FileSystems.getDefault().supportedFileAttributeViews().contains("posix")) return new java.nio.file.attribute.FileAttribute<?>[0];
        return new java.nio.file.attribute.FileAttribute<?>[] {
            java.nio.file.attribute.PosixFilePermissions.asFileAttribute(java.nio.file.attribute.PosixFilePermissions.fromString(permissions)) };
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

    private static String writeKey(int port) throws IOException {
        byte[] random = new byte[32];
        new java.security.SecureRandom().nextBytes(random);
        String text = HexFormat.of().formatHex(random);
        String home = System.getenv("BIRT_STUDIO_HOME");
        Path run = (home == null || home.isBlank() ? Path.of(System.getProperty("user.home"), ".birt-studio") : Path.of(home)).resolve("run");
        Files.createDirectories(run, ownerOnly("rwx------"));
        Path file = run.resolve("daemon-" + port + ".key");
        Files.deleteIfExists(file);
        Files.createFile(file, ownerOnly("rw-------"));
        Files.writeString(file, text);
        return text;
    }

    private static boolean hasKey(HttpExchange ex) {
        String given = ex.getRequestHeaders().getFirst("X-Birt-Key");
        return given != null && java.security.MessageDigest.isEqual(
            given.getBytes(StandardCharsets.UTF_8), key.getBytes(StandardCharsets.UTF_8));
    }

    private static void handleApi(HttpExchange ex) throws IOException {
        if (!isLocalProgram(ex)) {
            sendError(ex, 403, "Origin not allowed");
            return;
        }
        if (!hasKey(ex)) {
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
                res.put("defaultDir", DEFAULT_WORKSPACE_DIR);
                sendJson(ex, 200, res);
                return;
            }
            if ("GET".equals(method) && "/api/fonts".equals(path)) {
                sendJson(ex, 200, FontService.describe());
                return;
            }
            if ("POST".equals(method) && "/api/fonts/refresh".equals(path)) {
                sendJson(ex, 200, FontService.refresh());
                return;
            }
            if ("GET".equals(method) && "/api/data/drivers".equals(path)) {
                sendJson(ex, 200, DataService.describeDriver(parseQuery(ex.getRequestURI().getRawQuery()).getOrDefault("class", "")));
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
            if ("POST".equals(method) && "/api/close".equals(path)) {
                Map<String, Object> body = readJsonBody(ex);
                synchronized (LOCK) {
                    requireOpen();
                    requireReport(ex);
                    if (!currentPath.equals(body.get("path"))) {
                        throw new ExpressionService.Conflict("REPORT_CHANGED", "Another report is open.");
                    }
                    // Discard only the exact revision the user agreed to lose.
                    byte[] xml = serializeDesignBytes();
                    if (!Arrays.equals(xml, savedXml) && !new String(xml, StandardCharsets.UTF_8).equals(body.get("discardXml"))) {
                        throw new ExpressionService.Conflict("UNSAVED", "The report has unsaved changes.");
                    }
                    currentDesign.close();
                    currentDesign = null;
                    currentPath = null;
                    explicitlyClosed = true;
                    trusted = false;
                    fileVersion = null;
                    fileAtOpen = savedXml = new byte[0];
                    XML_UNDO.clear();
                    XML_REDO.clear();
                }
                sendJson(ex, 200, Map.of("ok", true));
                return;
            }
            if ("GET".equals(method) && "/api/report".equals(path)) {
                synchronized (LOCK) {
                    requireOpen();
                    sendJson(ex, 200, buildReportSnapshot());
                }
                return;
            }
            if ("GET".equals(method) && path.startsWith("/api/element/") && path.endsWith("/expression-context")) {
                long id = parseId(path.substring("/api/element/".length(), path.length() - "/expression-context".length()));
                Map<String, String> q = parseQuery(ex.getRequestURI().getRawQuery());
                synchronized (LOCK) {
                    requireOpen();
                    ExpressionService.requireUnchanged(q, null);
                    sendJson(ex, 200, ExpressionService.context(designEngine, currentDesign, findElement(id),
                        q.getOrDefault("property", ""), q.get("member"), Integer.parseInt(q.getOrDefault("index", "-1"))));
                }
                return;
            }
            if ("POST".equals(method) && "/api/expression/check".equals(path)) {
                Object expression = readJsonBody(ex).get("expression");
                sendJson(ex, 200, ExpressionService.check(expression == null ? null : String.valueOf(expression)));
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
                    requireReport(ex);
                    DesignElementHandle h = findElement(id);
                    requireNoContents(h, propName);
                    if (Boolean.TRUE.equals(body.get("ask")) && "name".equals(propName) && !clear && !isBlank(value) && Renames.concerns(h)) {
                        Renames.ask(h, String.valueOf(value).trim());
                    }
                    if (h instanceof ParameterHandle param && "name".equals(propName) && !clear && !isBlank(value)) {
                        References.renameParameter(param, String.valueOf(value).trim(), Boolean.TRUE.equals(body.get("agreed")));
                    } else if ("name".equals(propName) && !clear && !isBlank(value) && Renames.concerns(h)) {
                        Renames.rename(h, String.valueOf(value).trim());
                    } else if (clear && !propName.contains(".")) {
                        h.clearProperty(propName);
                    } else if (clear) {
                        setSmartProperty(h, propName, null);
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
            if ("POST".equals(method) && path.startsWith("/api/element/") && path.endsWith("/properties")) {
                long id = parseId(path.substring("/api/element/".length(), path.length() - "/properties".length()));
                Map<String, Object> body = readJsonBody(ex);
                synchronized (LOCK) {
                    requireOpen();
                    requireReport(ex);
                    changeProperties(findElement(id), body.get("changes"));
                    Map<String, Object> out = new LinkedHashMap<>();
                    out.put("ok", true);
                    out.put("element", buildElementInspector(id));
                    out.put("report", buildReportSnapshot());
                    sendJson(ex, 200, out);
                }
                return;
            }
            if ("GET".equals(method) && "/api/styles/predefined".equals(path)) {
                sendJson(ex, 200, Map.of("names", StyleService.predefined()));
                return;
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
                        if (Boolean.TRUE.equals(body.get("ask")) && !isBlank(body.get("name"))) Renames.ask(style, String.valueOf(body.get("name")).trim());
                    }
                    long id = StyleService.save(currentDesign, style, body);
                    sendJson(ex, 200, Map.of("ok", true, "id", id, "report", buildReportSnapshot()));
                }
                return;
            }
            if ("POST".equals(method) && "/api/styles/css".equals(path)) {
                Map<String, Object> body = readJsonBody(ex);
                synchronized (LOCK) {
                    requireOpen();
                    requireReport(ex);
                    Map<String, Object> out = new LinkedHashMap<>(StyleService.css(currentDesign, body));
                    if (!Boolean.TRUE.equals(body.get("preview"))) out.put("report", buildReportSnapshot());
                    sendJson(ex, 200, out);
                }
                return;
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
                        return;
                    }
                    int count = Renames.renameBinding(owner, old, name);
                    sendJson(ex, 200, Map.of("ok", true, "count", count, "report", buildReportSnapshot()));
                }
                return;
            }
            if ("POST".equals(method) && "/api/elements/rename-batch".equals(path)) {
                Map<String, Object> body = readJsonBody(ex);
                synchronized (LOCK) {
                    requireOpen();
                    requireReport(ex);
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
                    requireReport(ex);
                    DesignElementHandle h = findElement(id);
                    if (Boolean.TRUE.equals(body.get("preview"))) {
                        sendJson(ex, 200, Renames.preview(h, newName));
                        return;
                    }
                    if (Boolean.TRUE.equals(body.get("ask")) && !newName.isEmpty() && Renames.concerns(h)) Renames.ask(h, newName);
                    if (h instanceof ParameterHandle param && !newName.isEmpty()) {
                        References.renameParameter(param, newName, Boolean.TRUE.equals(body.get("agreed")));
                    } else {
                        renameElement(h, newName);
                    }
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
                    requireReport(ex);
                    mutateStructureList(id, body);
                    Map<String, Object> out = new LinkedHashMap<>();
                    out.put("ok", true);
                    out.put("element", buildElementInspector(id));
                    out.put("report", buildReportSnapshot());
                    sendJson(ex, 200, out);
                }
                return;
            }
            if ("GET".equals(method) && path.startsWith("/api/image/")) {
                long id = parseId(path.substring("/api/image/".length()));
                serveElementImage(ex, id);
                return;
            }
            if ("POST".equals(method) && path.startsWith("/api/element/") && path.endsWith("/move")) {
                String mid = path.substring("/api/element/".length(), path.length() - "/move".length());
                long id = parseId(mid);
                Map<String, Object> body = readJsonBody(ex);
                synchronized (LOCK) {
                    requireOpen();
                    requireReport(ex);
                    moveElement(id, body);
                    Map<String, Object> out = new LinkedHashMap<>();
                    out.put("ok", true);
                    out.put("report", buildReportSnapshot());
                    sendJson(ex, 200, out);
                }
                return;
            }
            if ("POST".equals(method) && path.startsWith("/api/element/") && path.endsWith("/duplicate")) {
                String mid = path.substring("/api/element/".length(), path.length() - "/duplicate".length());
                long id = parseId(mid);
                synchronized (LOCK) {
                    requireOpen();
                    requireReport(ex);
                    long newId = duplicateElement(id);
                    Map<String, Object> out = new LinkedHashMap<>();
                    out.put("ok", true);
                    out.put("newId", newId);
                    out.put("report", buildReportSnapshot());
                    sendJson(ex, 200, out);
                }
                return;
            }
            if ("POST".equals(method) && path.startsWith("/api/element/") && path.endsWith("/paste")) {
                String mid = path.substring("/api/element/".length(), path.length() - "/paste".length());
                long id = parseId(mid);
                Map<String, Object> body = readJsonBody(ex);
                synchronized (LOCK) {
                    requireOpen();
                    requireReport(ex);
                    long newId = pasteElement(id, body);
                    Map<String, Object> out = new LinkedHashMap<>();
                    out.put("ok", true);
                    out.put("newId", newId);
                    out.put("report", buildReportSnapshot());
                    sendJson(ex, 200, out);
                }
                return;
            }
            if ("POST".equals(method) && path.startsWith("/api/element/") && path.endsWith("/copy")) {
                long id = parseId(path.substring("/api/element/".length(), path.length() - "/copy".length()));
                synchronized (LOCK) {
                    requireOpen();
                    DesignElementHandle h = findElement(id);
                    requireMovable(h);
                    sendJson(ex, 200, Map.of("ok", true, "copyId", Clipboard.keep(h)));
                }
                return;
            }
            if ("POST".equals(method) && "/api/paste".equals(path)) {
                Map<String, Object> body = readJsonBody(ex);
                synchronized (LOCK) {
                    requireOpen();
                    requireReport(ex);
                    long newId = pasteFromOtherReport(body);
                    Map<String, Object> out = new LinkedHashMap<>();
                    out.put("ok", true);
                    out.put("newId", newId);
                    out.put("report", buildReportSnapshot());
                    sendJson(ex, 200, out);
                }
                return;
            }
            if ("POST".equals(method) && "/api/data/connection-test".equals(path)) {
                Map<String, Object> body = readJsonBody(ex);
                String[] login = new String[4];
                String[] names = { "odaDriverClass", "odaURL", "odaUser", "odaPassword" };
                if (body.get("id") == null) {
                    for (int i = 0; i < names.length; i++) login[i] = body.get(names[i]) instanceof String text ? text.trim() : null;
                    if (body.get("odaPassword") instanceof String password) login[3] = password;
                } else {
                    synchronized (LOCK) {
                        requireOpen();
                        if (!(findElement(parseId(String.valueOf(body.get("id")))) instanceof OdaDataSourceHandle source)) {
                            throw new IllegalArgumentException("This element is not a database.");
                        }
                        // The address was written by the author of the file, not by the user
                        if (!trusted) ReportTrust.require(ReportTrust.parts(currentDesign), new ReportTrust.Guard(), serializeDesignBytes());
                        if (DataService.hasPropertyBindings(source)) {
                            sendJson(ex, 200, Map.of("connected", false, "code", "CALCULATED", "detail", ""));
                            return;
                        }
                        for (int i = 0; i < names.length; i++) login[i] = DataService.safePropStr(source, names[i]);
                    }
                }
                sendJson(ex, 200, DataService.testConnection(login[0], login[1], login[2], login[3]));
                return;
            }
            if ("POST".equals(method) && "/api/data/source".equals(path)) {
                Map<String, Object> body = readJsonBody(ex);
                synchronized (LOCK) {
                    requireOpen();
                    requireReport(ex);
                    long createdId = DataService.createDataSource(currentDesign, body);
                    Map<String, Object> out = new LinkedHashMap<>();
                    out.put("ok", true);
                    out.put("id", createdId);
                    out.put("report", buildReportSnapshot());
                    sendJson(ex, 200, out);
                }
                return;
            }
            if ("POST".equals(method) && "/api/data/dataset".equals(path)) {
                Map<String, Object> body = readJsonBody(ex);
                String unread = null;
                if (DataService.needsColumns(body)) {
                    byte[] xmlBytes;
                    String baseName;
                    boolean trustedNow;
                    synchronized (LOCK) {
                        requireOpen();
                        requireReport(ex);
                        xmlBytes = serializeDesignBytes();
                        baseName = currentPath;
                        trustedNow = trusted;
                    }
                    takeSlowPlace(null);
                    try {
                        body.put("columns", DataService.readColumns(designEngine, xmlBytes, baseName, trustedNow, body));
                    } catch (DataService.Unread e) {
                        unread = e.getMessage();
                    } finally {
                        SLOW_WORK.release();
                    }
                }
                synchronized (LOCK) {
                    requireOpen();
                    requireReport(ex);
                    long createdId = DataService.createDataSet(currentDesign, body);
                    Map<String, Object> out = new LinkedHashMap<>();
                    out.put("ok", true);
                    if (unread != null) out.put("columnsError", unread);
                    out.put("id", createdId);
                    out.put("report", buildReportSnapshot());
                    sendJson(ex, 200, out);
                }
                return;
            }
            if ("POST".equals(method) && "/api/data/parameter".equals(path)) {
                Map<String, Object> body = readJsonBody(ex);
                synchronized (LOCK) {
                    requireOpen();
                    requireReport(ex);
                    long createdId = ParameterService.create(currentDesign, body);
                    Map<String, Object> out = new LinkedHashMap<>();
                    out.put("ok", true);
                    out.put("id", createdId);
                    out.put("report", buildReportSnapshot());
                    sendJson(ex, 200, out);
                }
                return;
            }
            if ("POST".equals(method) && path.startsWith("/api/data/parameter/")) {
                long id = parseId(path.substring("/api/data/parameter/".length()));
                Map<String, Object> body = readJsonBody(ex);
                synchronized (LOCK) {
                    requireOpen();
                    requireReport(ex);
                    ParameterService.update(currentDesign, findElement(id), body);
                    sendJson(ex, 200, Map.of("ok", true, "id", id, "report", buildReportSnapshot()));
                }
                return;
            }
            if ("POST".equals(method) && "/api/data/parameter-choices".equals(path)) {
                sendParameterChoices(ex, readJsonBody(ex));
                return;
            }
            if (path.startsWith("/api/data/dataset/") && path.endsWith("/inputs") && ("GET".equals(method) || "POST".equals(method))) {
                long id = parseId(path.substring("/api/data/dataset/".length(), path.length() - "/inputs".length()));
                if ("GET".equals(method)) {
                    synchronized (LOCK) {
                        requireOpen();
                        sendJson(ex, 200, ParameterService.inputs(ParameterService.queryOf(findElement(id), id)));
                    }
                    return;
                }
                connectQuery(ex, id, readJsonBody(ex));
                return;
            }
            if ("POST".equals(method) && path.startsWith("/api/data/dataset/") && path.endsWith("/columns")) {
                long id = parseId(path.substring("/api/data/dataset/".length(), path.length() - "/columns".length()));
                Map<String, Object> body = readJsonBody(ex);
                synchronized (LOCK) {
                    requireOpen();
                    requireReport(ex);
                    if (!(findElement(id) instanceof DataSetHandle dsh)) {
                        throw new IllegalArgumentException("Element #" + id + " is not a DataSet.");
                    }
                    DataService.keepColumns(currentDesign, dsh, body.get("columns"));
                    Map<String, Object> out = new LinkedHashMap<>();
                    out.put("ok", true);
                    out.put("report", buildReportSnapshot());
                    sendJson(ex, 200, out);
                }
                return;
            }
            if ("POST".equals(method) && path.startsWith("/api/data/dataset/") && path.endsWith("/preview")) {
                String mid = path.substring("/api/data/dataset/".length(), path.length() - "/preview".length());
                long id = parseId(mid);
                Map<String, Object> body = readJsonBody(ex);
                byte[] xmlBytes;
                String baseName;
                String dsName;
                boolean hasDdl;
                List<Map<String, Object>> cachedCols;
                ReportTrust.Guard guard;
                synchronized (LOCK) {
                    requireOpen();
                    DesignElementHandle h = findElement(id);
                    if (!(h instanceof DataSetHandle dsh)) {
                        throw new IllegalArgumentException("Element #" + id + " is not a DataSet.");
                    }
                    dsName = dsh.getName();
                    hasDdl = DataService.hasDdlStatements(dsh);
                    cachedCols = DataService.extractDataSetColumns(dsh);
                    xmlBytes = serializeDesignBytes();
                    baseName = currentPath;
                    guard = trusted ? null : new ReportTrust.Guard();
                    if (guard != null && !"mock".equals(body.get("mode"))) ReportTrust.require(ReportTrust.parts(currentDesign), guard, xmlBytes);
                }
                DataService.PreviewResult pr;
                takeSlowPlace(null);
                try {
                    pr = DataService.previewDataSet(designEngine, xmlBytes, baseName, id, dsName, hasDdl, cachedCols, body, guard);
                } finally {
                    SLOW_WORK.release();
                }
                if (guard != null) ReportTrust.require(List.of(), guard, xmlBytes);
                sendJson(ex, pr.status(), pr.payload());
                return;
            }
            if ("POST".equals(method) && path.startsWith("/api/table/") && path.endsWith("/bind-column")) {
                String mid = path.substring("/api/table/".length(), path.length() - "/bind-column".length());
                long id = parseId(mid);
                Map<String, Object> body = readJsonBody(ex);
                synchronized (LOCK) {
                    requireOpen();
                    requireReport(ex);
                    DataService.BindResult br = DataService.bindTableColumn(currentDesign, id, body);
                    Map<String, Object> out = new LinkedHashMap<>();
                    out.put("ok", true);
                    out.put("bindingName", br.bindingName());
                    out.put("dataItemId", br.dataItemId());
                    out.put("headerLabelId", br.headerLabelId());
                    out.put("report", buildReportSnapshot());
                    sendJson(ex, 200, out);
                }
                return;
            }
            if ("POST".equals(method) && path.startsWith("/api/table/") && path.endsWith("/group")) {
                String mid = path.substring("/api/table/".length(), path.length() - "/group".length());
                long id = parseId(mid);
                Map<String, Object> body = readJsonBody(ex);
                synchronized (LOCK) {
                    requireOpen();
                    requireReport(ex);
                    long groupId = DataService.mutateTableGroup(currentDesign, id, body);
                    Map<String, Object> out = new LinkedHashMap<>();
                    out.put("ok", true);
                    out.put("groupId", groupId);
                    out.put("report", buildReportSnapshot());
                    sendJson(ex, 200, out);
                }
                return;
            }
            if ("POST".equals(method) && path.startsWith("/api/table/") && path.endsWith("/op")) {
                String mid = path.substring("/api/table/".length(), path.length() - "/op".length());
                long id = parseId(mid);
                Map<String, Object> body = readJsonBody(ex);
                synchronized (LOCK) {
                    requireOpen();
                    requireReport(ex);
                    long focusId = executeTableOp(id, body);
                    Map<String, Object> out = new LinkedHashMap<>();
                    out.put("ok", true);
                    out.put("focusId", focusId);
                    out.put("report", buildReportSnapshot());
                    sendJson(ex, 200, out);
                }
                return;
            }
            if ("POST".equals(method) && "/api/element/add".equals(path)) {
                Map<String, Object> body = readJsonBody(ex);
                synchronized (LOCK) {
                    requireOpen();
                    requireReport(ex);
                    long newId = addElement(body);
                    Map<String, Object> out = new LinkedHashMap<>();
                    out.put("ok", true);
                    out.put("newId", newId);
                    out.put("report", buildReportSnapshot());
                    sendJson(ex, 200, out);
                }
                return;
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
                    out.put("report", buildReportSnapshot());
                    sendJson(ex, 200, out);
                }
                return;
            }
            if ("GET".equals(method) && "/api/file-state".equals(path)) {
                Map<String, Object> state;
                synchronized (LOCK) {
                    state = FileWatch.state(currentPath, fileAtOpen);
                }
                sendJson(ex, 200, state);
                return;
            }
            if ("DELETE".equals(method) && path.startsWith("/api/element/")) {
                long id = parseId(path.substring("/api/element/".length()));
                synchronized (LOCK) {
                    requireOpen();
                    requireReport(ex);
                    DesignElementHandle h = findElement(id);
                    if (!"1".equals(parseQuery(ex.getRequestURI().getRawQuery()).get("agreed"))) References.requireUnused(h);
                    deleteElement(h);
                    Map<String, Object> out = new LinkedHashMap<>();
                    out.put("ok", true);
                    out.put("report", buildReportSnapshot());
                    sendJson(ex, 200, out);
                }
                return;
            }
            if ("POST".equals(method) && "/api/axelor/clean-logins".equals(path)) {
                synchronized (LOCK) {
                    requireOpen();
                    requireReport(ex);
                    int removed = AxelorCredentials.clean(currentDesign, new String(serializeDesignBytes(), StandardCharsets.UTF_8));
                    sendJson(ex, 200, Map.of("ok", true, "removed", removed, "report", buildReportSnapshot()));
                }
                return;
            }
            if ("POST".equals(method) && "/api/undo".equals(path)) {
                synchronized (LOCK) {
                    requireOpen();
                    requireReport(ex);
                    CommandStack cs = currentDesign.getCommandStack();
                    if (cs.canUndo()) {
                        cs.undo();
                    } else if (!XML_UNDO.isEmpty()) {
                        XML_REDO.push(serializeDesignBytes());
                        reloadFromXmlBytes(XML_UNDO.pop());
                    }
                    sendJson(ex, 200, buildReportSnapshot());
                }
                return;
            }
            if ("POST".equals(method) && "/api/redo".equals(path)) {
                synchronized (LOCK) {
                    requireOpen();
                    requireReport(ex);
                    CommandStack cs = currentDesign.getCommandStack();
                    if (cs.canRedo()) {
                        cs.redo();
                    } else if (canRedoXml()) {
                        XML_UNDO.push(serializeDesignBytes());
                        reloadFromXmlBytes(XML_REDO.pop());
                    }
                    sendJson(ex, 200, buildReportSnapshot());
                }
                return;
            }
            if ("POST".equals(method) && "/api/xml".equals(path)) {
                Map<String, Object> body = readJsonBody(ex);
                String xml = String.valueOf(body.getOrDefault("xml", ""));
                synchronized (LOCK) {
                    requireOpen();
                    requireReport(ex);
                    // Typed for a report that another client has closed since
                    if (body.get("report") != null && !currentPath.equals(body.get("report"))) {
                        throw new IllegalStateException("Another report is open now. The XML was not applied.");
                    }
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
                    requireReport(ex);
                    boolean force = Boolean.TRUE.equals(body.get("force"));
                    if (saveAs != null && !saveAs.isBlank()) {
                        if (!REPORT_FILE.matcher(saveAs).matches()) {
                            throw new IllegalArgumentException("The file name must end in .rptdesign or .rpttemplate.");
                        }
                        // A bare name goes next to the open report, not into the folder of the daemon
                        String target = Path.of(currentPath).resolveSibling(saveAs).normalize().toString();
                        if (!force) requireNothingLost(Path.of(target));
                        String before = currentDesign.getFileName();
                        Map<IncludedLibrary, String> links = new IdentityHashMap<>();
                        try {
                            Map<IncludedLibrary, URL> libraries = librariesFor(Path.of(target));
                            currentDesign.setFileName(target);
                            relinkLibraries(libraries, Path.of(target), links);
                            writeReport(Path.of(target), body.get("version"));
                        } catch (Exception e) {
                            // BIRT keeps the refused name: every later save would fail too
                            currentDesign.setFileName(before);
                            links.forEach(IncludedLibrary::setFileName);
                            throw e;
                        }
                        // The earlier texts hold the old links: going back to one would lose the libraries
                        if (!links.isEmpty()) {
                            XML_UNDO.clear();
                            XML_REDO.clear();
                        }
                        currentPath = target;
                    } else {
                        if (!force) requireNothingLost(Path.of(currentPath));
                        writeReport(Path.of(currentPath), body.get("version"));
                    }
                    fileAtOpen = Files.readAllBytes(Path.of(currentPath));
                    if (trusted) ReportTrust.remember(currentPath);
                    savedXml = serializeDesignBytes();
                    ex.getResponseHeaders().set("X-Save-Source", rememberSource(currentPath, savedXml));
                    Map<String, Object> out = new LinkedHashMap<>();
                    out.put("ok", true);
                    out.put("path", currentPath);
                    sendJson(ex, 200, out);
                }
                return;
            }
            if ("GET".equals(method) && path.startsWith("/api/render-map/")) {
                sendJson(ex, 200, describeAreas(path.substring("/api/render-map/".length())));
                return;
            }
            if ("GET".equals(method) && path.startsWith("/api/render-source/")) {
                sendRenderSource(ex, path.substring("/api/render-source/".length()));
                return;
            }
            if ("POST".equals(method) && "/api/trust".equals(path)) {
                // From the page only: no tool of the AI leads here
                synchronized (LOCK) {
                    requireOpen();
                    ReportTrust.remember(currentPath);
                    trusted = true;
                }
                sendJson(ex, 200, Map.of("ok", true));
                return;
            }
            // Before anything that waits for the lock of the report: a long render is asked about while it runs
            if ("GET".equals(method) && "/api/render/status".equals(path)) {
                sendJson(ex, 200, RenderJob.status(parseQuery(ex.getRequestURI().getRawQuery()).get("id")));
                return;
            }
            if ("POST".equals(method) && "/api/render/stop".equals(path)) {
                sendJson(ex, 200, Map.of("stopped", RenderJob.stop(readJsonBody(ex).get("id"))));
                return;
            }
            if ("POST".equals(method) && "/api/render".equals(path)) {
                Map<String, Object> body = readJsonBody(ex);
                String format = String.valueOf(body.getOrDefault("format", "PDF")).toUpperCase(Locale.ROOT);
                if (!RENDER_TYPES.containsKey(format)) throw new IllegalArgumentException("Unknown format: " + format + ". Use PDF, HTML, DOCX or XLSX.");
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
                        if (DataService.readsOnly(body)) requireNothingWrites();
                        else if (!Boolean.TRUE.equals(body.get("allowDdl"))) requireNoWriting(xmlBytes, body.get("acceptWrites"));
                        guard = trusted ? null : new ReportTrust.Guard();
                        if (guard != null) ReportTrust.require(ReportTrust.parts(currentDesign), guard, xmlBytes);
                    }
                    takeSlowPlace(job);
                    try {
                        renderReport(ex, xmlBytes, baseName, format, params, body, guard, job);
                    } finally {
                        SLOW_WORK.release();
                    }
                } catch (Throwable e) {
                    ex.getResponseHeaders().set("X-Render-Phase", job.reached());
                    // A render that is stopped fails in many ways: the answer is always that it was stopped
                    job.check();
                    throw e;
                } finally {
                    job.close();
                }
                return;
            }
            sendError(ex, 404, "Not found: " + method + " " + path);
        } catch (ExpressionService.Conflict e) {
            sendJson(ex, 409, Map.of("error", e.getMessage(), "code", e.code, "detail", e.detail));
        } catch (References.Question e) {
            sendJson(ex, 409, Map.of("error", e.getMessage(), "code", e.code, "detail", e.detail));
        } catch (ReportVersion.Choice e) {
            sendJson(ex, 409, Map.of("error", e.getMessage(), "code", "VERSION", "detail", e.detail));
        } catch (RenderProblems.Failed e) {
            sendJson(ex, 400, Map.of("ok", false, "error", messageOf(e), "detail", Map.of("problems", e.problems)));
        } catch (Throwable e) {
            // Errors too, such as a stack overflow: the client would wait forever for an answer
            sendError(ex, 400, messageOf(e));
        }
    }

    /**
     * A render runs every query of the report: those that may change the database need the agreement of the user, as in
     * the data preview. `accepted` is the mark of the report as it was shown: after any change it asks again.
     */
    private static void requireNothingWrites() {
        List<Map<String, Object>> queries = DataService.writingQueries(currentDesign);
        if (!queries.isEmpty()) throw new References.Question("READ_ONLY_CONNECTION", "Not rendered: this report has SQL that may change the database ("
            + String.join(", ", queries.stream().map(q -> String.valueOf(q.get("name"))).toList()) + "), and the chosen connection only reads.", Map.of("queries", queries));
    }

    private static void requireNoWriting(byte[] xml, Object accepted) throws Exception {
        List<Map<String, Object>> queries = DataService.writingQueries(currentDesign);
        if (queries.isEmpty()) return;
        String mark = HexFormat.of().formatHex(java.security.MessageDigest.getInstance("SHA-256").digest(xml));
        if (mark.equals(accepted)) return;
        throw new References.Question("DDL_BLOCKED", "Not rendered: this report has SQL that may change the database ("
            + String.join(", ", queries.stream().map(q -> String.valueOf(q.get("name"))).toList()) + "). Only the user can accept it.",
            Map.of("mark", mark, "queries", queries));
    }

    /**
     * The libraries of the report and where they are now, when it is about to be saved in another folder: a library is
     * linked by a path that starts at the report. One that is not found cannot be linked again, so nothing is saved.
     */
    private static Map<IncludedLibrary, URL> librariesFor(Path target) throws IOException {
        Map<IncludedLibrary, URL> found = new IdentityHashMap<>();
        PropertyHandle included = currentDesign.getPropertyHandle(ModuleHandle.LIBRARIES_PROP);
        if (target.getParent().equals(Path.of(currentPath).getParent()) || included.getListValue() == null) return found;
        for (Object o : included.getListValue()) {
            IncludedLibrary library = (IncludedLibrary) o;
            URL place = currentDesign.findResource(library.getFileName(), IResourceLocator.LIBRARY);
            if (place == null) {
                throw new ExpressionService.Conflict("LIBRARY_MISSING", "Not saved: the library " + library.getFileName()
                    + " is not found, and its content would be lost in another folder. Put it back, or save in the same folder.",
                    library.getFileName());
            }
            found.put(library, place);
        }
        return found;
    }

    /** Changed in place, not by a command: an undo after the save must not bring back a link that leads nowhere. */
    private static void relinkLibraries(Map<IncludedLibrary, URL> libraries, Path target, Map<IncludedLibrary, String> before) throws Exception {
        for (Map.Entry<IncludedLibrary, URL> e : libraries.entrySet()) {
            IncludedLibrary library = e.getKey();
            URL now = currentDesign.findResource(library.getFileName(), IResourceLocator.LIBRARY);
            // Those of the resource folder, or with a full path, are still found
            if (now != null && now.toURI().equals(e.getValue().toURI())) continue;
            Path file = Path.of(e.getValue().toURI());
            String link;
            try {
                link = target.getParent().relativize(file).toString().replace('\\', '/');
            } catch (IllegalArgumentException anotherDisk) {
                link = file.toString();
            }
            before.put(library, library.getFileName());
            library.setFileName(link);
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

    /** `job` is absent for the data preview, which cannot be stopped */
    private static void takeSlowPlace(RenderJob job) throws InterruptedException {
        long end = System.nanoTime() + TimeUnit.SECONDS.toNanos(SLOW_WORK_WAIT_SECONDS);
        while (!SLOW_WORK.tryAcquire(100, TimeUnit.MILLISECONDS)) {
            if (job != null) job.check();
            if (System.nanoTime() < end) continue;
            throw new IllegalStateException("Earlier previews are still running: a script or a query may never end. "
                + "You can save the report. Stop one of them, or restart BIRT Studio.");
        }
    }

    private static void requireOpen() {
        if (currentDesign == null) {
            throw new IllegalStateException("No report open. Call POST /api/open first.");
        }
    }

    /**
     * Two tabs on two reports: a write, undo or save meant for another report must change nothing. The page may send
     * the absolute path of the report it means in X-Birt-Report (URL-encoded); a mismatch with the open report is a
     * 409 REPORT_CHANGED. No header keeps today's behaviour. Call while holding LOCK, after requireOpen.
     */
    private static void requireReport(HttpExchange ex) {
        String wanted = ex.getRequestHeaders().getFirst("X-Birt-Report");
        if (wanted == null) return;
        if (!URLDecoder.decode(wanted, StandardCharsets.UTF_8).equals(currentPath)) {
            throw new ExpressionService.Conflict("REPORT_CHANGED", "This change was meant for another report, which is no longer open.");
        }
    }

    /** Saving must not erase what another program wrote, unless the user agreed. */
    private static void requireNothingLost(Path target) throws IOException {
        if (!Files.isRegularFile(target)) return;
        Path current = Path.of(currentPath);
        if (!Files.exists(current) || !Files.isSameFile(target, current)) {
            throw new ExpressionService.Conflict("FILE_EXISTS", "Not saved: " + target
                + " already exists. Choose another name, or send force: true to replace it.");
        }
        if (!Arrays.equals(Files.readAllBytes(target), fileAtOpen)) {
            throw new ExpressionService.Conflict("FILE_CHANGED", "Not saved: " + target
                + " changed on disk since it was opened. Send force: true to overwrite it, or open it again to load it (unsaved changes are lost).");
        }
    }

    /** What the lists read by a query offer, for the answers given so far. The report is not changed. */
    private static void sendParameterChoices(HttpExchange ex, Map<String, Object> body) throws Exception {
        @SuppressWarnings("unchecked")
        Map<String, Object> params = body.get("params") instanceof Map<?, ?> m ? (Map<String, Object>) m : Map.of();
        byte[] xmlBytes;
        String baseName;
        ReportTrust.Guard guard;
        synchronized (LOCK) {
            requireOpen();
            xmlBytes = serializeDesignBytes();
            baseName = currentPath;
            guard = trusted ? null : new ReportTrust.Guard();
            if (guard != null) ReportTrust.require(ReportTrust.parts(currentDesign), guard, xmlBytes);
        }
        takeSlowPlace(null);
        try {
            sendJson(ex, 200, Map.of("ok", true, "lists", ParameterList.choices(reportEngine, xmlBytes, baseName, params, body.get("connection"), guard)));
        } finally {
            SLOW_WORK.release();
        }
    }

    /** Gives values to the "?" of a query. A query that could not run before may now tell its columns: one undo step for both. */
    private static void connectQuery(HttpExchange ex, long id, Map<String, Object> body) throws Exception {
        // An empty change list retries column discovery without rewriting existing bindings.
        boolean retry = body.get("inputs") instanceof List<?> inputs && inputs.isEmpty() && !body.containsKey("among");
        byte[] xmlBytes = null;
        String baseName;
        boolean trustedNow;
        synchronized (LOCK) {
            requireOpen();
            requireReport(ex);
            OdaDataSetHandle ds = ParameterService.queryOf(findElement(id), id);
            baseName = currentPath;
            trustedNow = trusted;
            if (DataService.extractDataSetColumns(ds).isEmpty() && !DataService.hasDdlStatements(ds)) xmlBytes = serializeDesignBytes();
        }
        List<Map<String, Object>> columns = List.of();
        String unread = null;
        if (xmlBytes != null) {
            takeSlowPlace(null);
            ReportDesignHandle copy = designEngine.newSessionHandle(ULocale.ENGLISH).openDesign(baseName, new ByteArrayInputStream(xmlBytes));
            try {
                OdaDataSetHandle ds = ParameterService.queryOf(copy.getElementByID(id), id);
                if (!retry) ParameterService.connect(ds, body);
                if (ParameterService.missing(ds) == 0) {
                    columns = DataService.columnsOf(designEngine, copy, ds.getName(), baseName, trustedNow, body.get("connection"));
                }
            } catch (DataService.Unread e) {
                unread = e.getMessage();
            } finally {
                copy.close();
                SLOW_WORK.release();
            }
        }
        synchronized (LOCK) {
            requireOpen();
            requireReport(ex);
            OdaDataSetHandle ds = ParameterService.queryOf(findElement(id), id);
            CommandStack cs = currentDesign.getCommandStack();
            cs.startTrans("Connect Query");
            try {
                if (!retry) ParameterService.connect(ds, body);
                if (!columns.isEmpty()) DataService.keepColumns(currentDesign, ds, columns);
                cs.commit();
            } catch (Exception e) {
                cs.rollback();
                throw e;
            }
            Map<String, Object> out = new LinkedHashMap<>();
            out.put("ok", true);
            if (unread != null) out.put("columnsError", unread);
            out.put("report", buildReportSnapshot());
            sendJson(ex, 200, out);
        }
    }

    private static void openFile(String path) throws Exception {
        Path p = Path.of(path).toAbsolutePath().normalize();
        if (!Files.isRegularFile(p)) {
            throw new FileNotFoundException("Report not found: " + p);
        }
        if (p.toString().toLowerCase(Locale.ROOT).endsWith(".rptlibrary")) {
            throw new ExpressionService.Conflict("LIBRARY", "This is a library, not a report. Open a report that uses it instead: " + p);
        }
        byte[] file = Files.readAllBytes(p);
        ReportDesignHandle opened = readDesign(p.toString(), null);
        // Writing a report changes the version BIRT gives: read it first
        ReportVersion version = new ReportVersion(opened.getModule().getVersionManager().getVersion(), serialize(opened));
        // Only now: a file that does not open must leave the report on screen as it was
        if (currentDesign != null) {
            currentDesign.close();
        }
        currentDesign = opened;
        explicitlyClosed = false;
        fileVersion = version;
        fileAtOpen = file;
        currentPath = p.toString();
        trusted = ReportTrust.isTrusted(currentPath);
        XML_UNDO.clear();
        XML_REDO.clear();
        savedXml = serializeDesignBytes();
    }

    /** Reads the file, or the given text of it. A mistake in it is told with its element and its line. */
    private static ReportDesignHandle readDesign(String path, byte[] xml) throws Exception {
        try {
            return xml == null ? session.openDesign(path) : session.openDesign(path, new ByteArrayInputStream(xml));
        } catch (DesignFileException e) {
            throw RenderProblems.explained(e, List.of(), xml == null ? new byte[0] : xml);
        }
    }

    private static void reloadFromXmlBytes(byte[] bytes) throws Exception {
        ReportDesignHandle reloaded = readDesign(currentPath, bytes);
        reloaded.setFileName(currentPath);
        if (currentDesign != null) currentDesign.close();
        currentDesign = reloaded;
    }

    /** Undoing typed XML loads a report without edits: any edit since then would be lost by redoing it. */
    private static boolean canRedoXml() {
        CommandStack cs = currentDesign.getCommandStack();
        return !XML_REDO.isEmpty() && !cs.canUndo() && !cs.canRedo();
    }

    private static void applyRawXml(String xml) throws Exception {
        byte[] prev = serializeDesignBytes();
        byte[] next = xml.getBytes(StandardCharsets.UTF_8);
        ReportDesignHandle reloaded = readDesign(currentPath, next);
        reloaded.setFileName(currentPath);
        if (currentDesign != null) currentDesign.close();
        currentDesign = reloaded;
        XML_UNDO.push(prev);
        while (XML_UNDO.size() > MAX_XML_UNDO) XML_UNDO.removeLast();
        XML_REDO.clear();
    }

    private static byte[] serializeDesignBytes() throws IOException {
        return fileVersion.apply(serialize(currentDesign));
    }

    private static byte[] serialize(ReportDesignHandle design) throws IOException {
        ByteArrayOutputStream baos = new ByteArrayOutputStream(32768);
        design.serialize(baos);
        return baos.toByteArray();
    }

    /** Not BIRT's own save, which writes its latest version in every file. */
    private static void writeReport(Path target, Object versionChoice) throws IOException {
        fileVersion.prepareSave(serialize(currentDesign), versionChoice == null ? null : String.valueOf(versionChoice));
        byte[] bytes = serializeDesignBytes();
        // A crash or a full disk must not truncate the user's report: write a sibling file, then move it into place.
        // Through a symlink: replace the file it points to, not the link itself.
        Path real;
        try {
            real = Files.exists(target, LinkOption.NOFOLLOW_LINKS) ? target.toRealPath() : target.toAbsolutePath();
        } catch (IOException danglingLink) {
            real = target.toAbsolutePath();
        }
        Path tmp = Files.createTempFile(real.getParent(), ".birt-save-", ".tmp");
        try {
            Files.write(tmp, bytes);
            // Keep the file's own permissions when replacing it
            try {
                Files.setPosixFilePermissions(tmp, Files.getPosixFilePermissions(real));
            } catch (IOException | UnsupportedOperationException keepDefault) {
                // A new file, or a filesystem without POSIX permissions: the default permissions stand
            }
            try {
                Files.move(tmp, real, StandardCopyOption.REPLACE_EXISTING, StandardCopyOption.ATOMIC_MOVE);
            } catch (AtomicMoveNotSupportedException e) {
                Files.move(tmp, real, StandardCopyOption.REPLACE_EXISTING);
            }
        } finally {
            Files.deleteIfExists(tmp);
        }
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
            Files.walkFileTree(root, Set.of(), 5, new SimpleFileVisitor<>() {
                @Override
                public FileVisitResult visitFile(Path p, BasicFileAttributes attrs) {
                    if (REPORT_FILE.matcher(p.toString()).matches() && Files.isRegularFile(p)) {
                        Map<String, Object> item = new LinkedHashMap<>();
                        item.put("name", p.getFileName().toString());
                        item.put("path", p.toString());
                        item.put("relPath", root.relativize(p).toString());
                        item.put("modified", attrs.lastModifiedTime().toMillis());
                        files.add(item);
                    }
                    return FileVisitResult.CONTINUE;
                }

                /** macOS protects some folders: the others are still listed */
                @Override
                public FileVisitResult visitFileFailed(Path p, IOException e) {
                    return FileVisitResult.CONTINUE;
                }

                @Override
                public FileVisitResult postVisitDirectory(Path p, IOException e) {
                    return FileVisitResult.CONTINUE;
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
        byte[] xml = serializeDesignBytes();
        out.put("needsSave", !Arrays.equals(xml, savedXml));
        out.put("canUndo", cs.canUndo() || !XML_UNDO.isEmpty());
        out.put("canRedo", cs.canRedo() || canRedoXml());
        out.put("undoLabel", cs.canUndo() ? cs.getUndoLabel() : (!XML_UNDO.isEmpty() ? "Apply XML" : null));
        out.put("redoLabel", cs.canRedo() ? cs.getRedoLabel() : (canRedoXml() ? "Apply XML" : null));
        out.put("masterPages", serializeSlot(currentDesign.getMasterPages()));
        out.put("body", serializeSlot(currentDesign.getBody()));
        out.put("dataSources", serializeSlot(currentDesign.getDataSources()));
        out.put("dataSets", serializeSlot(currentDesign.getDataSets()));
        out.put("cubes", serializeSlot(currentDesign.getCubes()));
        out.put("parameters", serializeParameters(currentDesign.getParameters()));
        out.put("styles", serializeSlot(currentDesign.getStyles()));
        out.put("cssStyles", StyleService.linked(currentDesign));
        String text = new String(xml, StandardCharsets.UTF_8);
        out.put("axelorLogins", AxelorCredentials.find(currentDesign, text));
        out.put("xml", text);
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

    /**
     * The parameters, with each group opened: a form cannot fill in a group as if it were one field. Every
     * parameter is listed in order, and a parameter inside a group carries a `group` of {id, name, label, cascading}.
     */
    private static List<Map<String, Object>> serializeParameters(SlotHandle slot) {
        List<Map<String, Object>> list = new ArrayList<>();
        if (slot == null) return list;
        for (DesignElementHandle child : slot.getContents()) {
            if (child instanceof ParameterGroupHandle grp) {
                String label = grp.getDisplayName();
                if (label == null || label.isEmpty()) label = grp.getPromptText();
                if (label == null || label.isEmpty()) label = grp.getName();
                Map<String, Object> group = new LinkedHashMap<>();
                group.put("id", grp.getID());
                group.put("name", grp.getName());
                group.put("label", label);
                group.put("cascading", grp instanceof CascadingParameterGroupHandle);
                for (DesignElementHandle p : grp.getParameters().getContents()) {
                    Map<String, Object> node = serializeElementNode(p);
                    node.put("group", group);
                    list.add(node);
                }
            } else {
                list.add(serializeElementNode(child));
            }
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
            String src = ih.getSource();
            boolean hasPreview = "embed".equalsIgnoreCase(src)
                || "file".equalsIgnoreCase(src)
                || ("url".equalsIgnoreCase(src) && ih.getURI() != null && ih.getURI().startsWith("http"));
            node.put("hasPreviewImage", hasPreview);
            node.put("width", safeStr(ih.getStringProperty("width")));
            node.put("height", safeStr(ih.getStringProperty("height")));
        } else if (h instanceof AutoTextHandle ath) {
            node.put("autoTextType", ath.getAutoTextType());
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
            node.put("choices", DataService.choicesOf(sph));
            node.putAll(ParameterList.describe(sph));
            if (sph.isConcealValue()) node.put("concealed", true);
        } else if (h instanceof OdaDataSourceHandle odsrc) {
            String extId = odsrc.getExtensionID();
            node.put("extensionId", extId != null ? extId : "");
            node.put("odaDriverClass", DataService.safePropStr(odsrc, "odaDriverClass"));
            node.put("odaURL", DataService.safePropStr(odsrc, "odaURL"));
            node.put("odaUser", DataService.safePropStr(odsrc, "odaUser"));
            node.put("hasPropertyBindings", DataService.hasPropertyBindings(odsrc));
        } else if (h instanceof ScriptDataSourceHandle sdsrc) {
            node.put("extensionId", "script");
            node.put("hasPropertyBindings", DataService.hasPropertyBindings(sdsrc));
        } else if (h instanceof DataSetHandle dsh) {
            node.put("dataSource", dsh.getDataSourceName());
            if (dsh instanceof OdaDataSetHandle odsh) {
                node.put("queryText", odsh.getQueryText());
                String extId = odsh.getExtensionID();
                node.put("extensionId", extId != null ? extId : "");
            } else if (dsh instanceof ScriptDataSetHandle) {
                node.put("extensionId", "script");
            }
            node.put("columns", DataService.extractDataSetColumns(dsh));
            node.put("inputCount", ParameterService.count(dsh));
            node.put("missingInputs", ParameterService.missing(dsh));
            node.put("inputParameters", ParameterService.parametersOf(dsh));
            String beforeOpen = dsh.getBeforeOpen();
            node.put("hasBeforeOpenScript", beforeOpen != null && !beforeOpen.isBlank());
            boolean hasScript = false;
            for (IElementPropertyDefn event : dsh.getDefn().getMethods()) {
                String code = dsh.getStringProperty(event.getName());
                hasScript |= code != null && !code.isBlank();
            }
            node.put("hasScript", hasScript);
            node.put("hasDdlStatements", DataService.hasDdlStatements(dsh));
        } else if (h instanceof ListingHandle tbl) {
            DataService.serializeTableMetadata(tbl, node);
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

        String visibility = summarizeVisibility(h);
        if (visibility != null) {
            node.put("hasVisibility", true);
            node.put("visibilitySummary", visibility);
        }
        if ("none".equals(h.getStringProperty("display"))
            || (visibility != null && visibility.lines().anyMatch(ALWAYS_HIDDEN_RULE))) {
            node.put("hidden", true);
        }
        String bindingHint = readLiteralParamBinding(h);
        if (bindingHint != null) node.put("bindingHint", bindingHint);

        // Computed visual styles for WYSIWYG rendering
        Map<String, String> css = new LinkedHashMap<>();
        for (String p : VISUAL_STYLE_PROPS) {
            try {
                PropertyHandle ph = h.getPropertyHandle(p);
                if (ph != null) {
                    String val = ph.getStringValue();
                    if (val != null && !val.isEmpty() && !NEUTRAL_STYLES.contains(p + "=" + val)) {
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
        if (h instanceof ExtendedItemHandle) {
            List<Map<String, Object>> inside = new ArrayList<>();
            addContents(h.getElement(), inside);
            if (!inside.isEmpty()) slots.add(Map.of("slotId", -1, "name", "crosstab", "displayName", "Crosstab", "children", inside));
        }
        if (!slots.isEmpty()) node.put("slots", slots);

        return node;
    }

    /** The texts and values of a crosstab, without its own parts: views, levels, cells. */
    private static void addContents(DesignElement owner, List<Map<String, Object>> out) {
        Module module = currentDesign.getModule();
        for (Iterator<DesignElement> it = new org.eclipse.birt.report.model.util.LevelContentIterator(module, owner, 1); it.hasNext();) {
            DesignElement child = it.next();
            if (child instanceof org.eclipse.birt.report.model.elements.ExtendedItem) {
                addContents(child, out);
            } else {
                Map<String, Object> node = serializeElementNode(child.getHandle(module));
                node.put("fixed", true);
                out.add(node);
            }
        }
    }

    private static final java.util.function.Predicate<String> ALWAYS_HIDDEN_RULE =
        java.util.regex.Pattern.compile("all: true\\s*;?").asMatchPredicate();

    /** One "format: hide expression" line per visibility rule, or null when the element is always shown. */
    private static String summarizeVisibility(DesignElementHandle h) {
        PropertyHandle ph = h.getPropertyHandle("visibility");
        if (ph == null) return null;
        List<String> rules = new ArrayList<>();
        for (Iterator<?> it = ph.iterator(); it.hasNext();) {
            if (it.next() instanceof HideRuleHandle rule) {
                String expr = rule.getExpression();
                // BIRT ignores a rule that has no expression
                if (expr != null && !expr.isBlank()) rules.add(rule.getFormat() + ": " + expr.strip());
            }
        }
        return rules.isEmpty() ? null : String.join("\n", rules);
    }

    private static final java.util.regex.Pattern STRING_LITERAL =
        java.util.regex.Pattern.compile("^\\s*(['\"])([^'\"]+)\\1\\s*;?\\s*$");

    /** The value of a parameter binding that is a plain string, e.g. the Axelor key 'Invoice.productCode'. */
    private static String readLiteralParamBinding(DesignElementHandle h) {
        if (!(h instanceof ReportItemHandle item)) return null;
        for (Iterator<?> it = item.paramBindingsIterator(); it.hasNext();) {
            if (it.next() instanceof ParamBindingHandle pb && pb.getExpression() != null) {
                java.util.regex.Matcher m = STRING_LITERAL.matcher(pb.getExpression());
                if (m.matches()) return m.group(2);
            }
        }
        return null;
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
            String typeName = ExpressionService.isExpression(pd) ? "expression" : typeCodeName(pd.getTypeCode());
            pMap.put("type", typeName);
            pMap.put("typeCode", pd.getTypeCode());
            pMap.put("isStyle", pd.isStyleProperty());
            pMap.put("isList", pd.isList());
            pMap.put("isReadOnly", pd.isReadOnly());
            pMap.put("allowExpression", pd.allowExpression());
            pMap.put("isLocal", ph.isLocal());
            pMap.put("isSet", ph.isSet());
            pMap.put("group", classifyGroup(pd));
            if (pd.isStyleProperty()) pMap.put("origin", StyleOrigin.describe(h, pd));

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

            if (ExpressionService.TOC_ENTRY.equals(pd.getName())) {
                // One entry with one expression: shown as a plain field
                ExpressionService.Place toc = ExpressionService.find(h, pd.getName() + "." + TOC.TOC_EXPRESSION);
                properties.add(expressionField(pMap, TOC.TOC_EXPRESSION, null, toc));
                continue;
            }
            if (ExpressionService.PAGE_VARIABLES.equals(pd.getName())) {
                for (VariableElementHandle v : ExpressionService.pageVariables(h)) {
                    properties.add(expressionField(pMap, v.getName(), v.getName(), ExpressionService.find(h, pd.getName() + "." + v.getName())));
                }
                continue;
            }

            if (holdsElements(pd)) continue;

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
                        mm.put("type", ExpressionService.isExpression(mpd) ? "expression" : typeCodeName(mpd.getTypeCode()));
                        IChoiceSet mcs = mpd.getAllowedChoices() != null ? mpd.getAllowedChoices() : mpd.getChoices();
                        if (mcs != null && mcs.getChoices() != null) {
                            List<String> ch = new ArrayList<>();
                            for (IChoice c : mcs.getChoices()) ch.add(c.getName());
                            mm.put("choices", ch);
                        }
                        members.add(mm);
                    }
                    pMap.put("structName", sd.getName());
                    pMap.put("canAdd", StructureService.canCreate(sd.getName()));
                    pMap.put("structMembers", members);
                }
                List<Map<String, Object>> items = new ArrayList<>();
                for (StructureHandle entry : StructureService.entries(ph)) items.add(ExpressionService.describeEntry(entry));
                pMap.put("value", items);
            } else if (pd.isList()) {
                List<?> lv = ph.getListValue();
                List<String> items = new ArrayList<>();
                if (lv != null) {
                    for (Object o : lv) if (o != null) items.add(o.toString());
                }
                pMap.put("value", items);
            } else {
                // BIRT fails on its own value here when the element comes from a library
                String strVal = pd.getTypeCode() == IPropertyType.EXTENDS_TYPE
                    ? (h.getExtends() == null ? null : h.getExtends().getQualifiedName()) : ph.getStringValue();
                pMap.put("value", strVal);
                if (ph.isLocal()) {
                    pMap.put("localValue", strVal);
                } else {
                    pMap.put("localValue", null);
                }
            }

            if (pd.getTypeCode() == IPropertyType.SCRIPT_TYPE || pd.getMethodInfo() != null) {
                scripts.add(pMap);
            } else if (ExpressionService.isExpressionList(pd) && ph.getListValue() != null && ph.getListValue().size() > 1) {
                // One field per value, so that editing one keeps the others
                List<?> values = ph.getListValue();
                for (int i = 0; i < values.size(); i++) {
                    Map<String, Object> one = new LinkedHashMap<>(pMap);
                    one.put("name", pd.getName() + "." + i);
                    one.put("displayName", pMap.get("displayName") + " " + (i + 1));
                    one.put("value", String.valueOf(values.get(i)));
                    if (ph.isLocal()) one.put("localValue", one.get("value"));
                    properties.add(one);
                }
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

    private static Map<String, Object> expressionField(
        Map<String, Object> property, String part, String label, ExpressionService.Place place
    ) {
        Map<String, Object> one = new LinkedHashMap<>(property);
        String text = place == null ? null : place.text();
        one.put("name", property.get("name") + "." + part);
        if (label != null) one.put("displayName", property.get("displayName") + " · " + label);
        one.put("type", "expression");
        one.put("isLocal", text != null);
        one.put("value", text);
        one.put("localValue", text);
        return one;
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
                if (h instanceof ParameterHandle param && !newName.isEmpty()) References.renameParameter(param, newName, false);
                else renameElement(h, newName);
                count++;
            }
            cs.commit();
            return count;
        } catch (Exception e) {
            cs.rollback();
            throw e;
        }
    }

    /** One transaction: a name and a stored label can both change. */
    private static void renameElement(DesignElementHandle h, String newName) throws Exception {
        CommandStack cs = currentDesign.getCommandStack();
        cs.startTrans("Rename");
        try {
            applyName(h, newName);
            cs.commit();
        } catch (Exception e) {
            cs.rollback();
            throw e;
        }
    }

    private static void applyName(DesignElementHandle h, String newName) throws Exception {
        IElementDefn defn = h.getDefn();
        boolean clear = newName == null || newName.isEmpty();
        String old = h.getName();
        if (defn.getNameOption() != MetaDataConstants.NO_NAME) {
            if (h instanceof GroupHandle group && !clear) {
                DataService.renameGroup(group, newName);
                return;
            }
            if (Renames.concerns(h) && !clear) {
                Renames.rename(h, newName);
                return;
            }
            try {
                h.setName(clear ? null : newName);
                // Without a name, the label stored below would show again
                if (!clear) {
                    // BIRT does not follow a data set or page model name written in plain text
                    References.followRename(currentDesign, h, old, newName);
                    return;
                }
            } catch (NameException e) {
                // Rows, cells and columns take no name: keep a label instead. A label would not show on a named element.
                if (h.getName() != null && !h.getName().isEmpty()) throw e;
            }
        }
        if (h.getPropertyDefn("groupName") != null) {
            if (clear) h.clearProperty("groupName");
            else DataService.renameGroup((GroupHandle) h, newName);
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
        ExpressionService.Place expression = ExpressionService.find(h, propName);
        if (expression != null) {
            ExpressionService.write(expression, value);
            return;
        }
        if ((ExpressionService.TOC_ENTRY + "." + TOC.TOC_EXPRESSION).equals(propName)) {
            ExpressionService.addToc(h, value);
            return;
        }
        if (value instanceof Map<?, ?> edit && edit.containsKey("was")) {
            ExpressionService.requireUnchanged(edit, h.getStringProperty(propName));
            value = edit.get("value");
        }
        IElementPropertyDefn pd = h.getPropertyDefn(propName);
        if ("style".equals(propName) && !isBlank(value)) StyleService.requireStyle(h, value);
        if (h instanceof GroupHandle group && "groupName".equals(propName) && !isBlank(value)) {
            DataService.renameGroup(group, String.valueOf(value));
            return;
        }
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
                    String text = String.valueOf(value).trim();
                    // Keywords such as "inherit" are left to BIRT
                    h.setProperty(propName, text.matches("-?\\d+") ? Integer.valueOf(text) : (Object) text);
                }
                return;
            }
            // Several names, such as the resource files: shown joined by ";", and written one by one
            if (tc == IPropertyType.LIST_TYPE && value instanceof String s) {
                h.setProperty(propName, java.util.Arrays.stream(s.split(";")).map(String::trim).filter(x -> !x.isEmpty()).toList());
                return;
            }
        }
        h.setProperty(propName, value);
    }

    /** The dimensions of a crosstab and the like are elements, not a value: writing text over them deletes them. */
    private static void requireNoContents(DesignElementHandle h, String propName) {
        IElementPropertyDefn pd = h.getPropertyDefn(propName);
        if (pd != null && holdsElements(pd)) throw new IllegalArgumentException("This property holds other elements and cannot be written: " + propName);
    }

    static boolean holdsElements(IElementPropertyDefn pd) {
        return pd.getTypeCode() == IPropertyType.ELEMENT_TYPE || pd.getTypeCode() == IPropertyType.CONTENT_ELEMENT_TYPE;
    }

    /**
     * Several properties in one transaction: one undo step, or no change at all if one is refused.
     * A change with an "id" goes to that element instead of the one of the address.
     */
    private static void changeProperties(DesignElementHandle h, Object changes) throws Exception {
        if (!(changes instanceof List<?> list) || list.isEmpty()) {
            throw new IllegalArgumentException("No changes given");
        }
        CommandStack cs = currentDesign.getCommandStack();
        cs.startTrans("Format");
        try {
            for (Object entry : list) {
                if (!(entry instanceof Map<?, ?> change) || !(change.get("name") instanceof String name)) {
                    throw new IllegalArgumentException("Each change needs a property name");
                }
                DesignElementHandle target = change.get("id") instanceof Number n ? findElement(n.longValue()) : h;
                if (target.getPropertyDefn(name) == null) {
                    throw new IllegalArgumentException("Unknown property: " + name);
                }
                requireNoContents(target, name);
                if (target instanceof ParameterHandle param && "name".equals(name)) {
                    References.renameParameter(param, String.valueOf(change.get("value")), false);
                } else if ("name".equals(name) && !isBlank(change.get("value")) && Renames.concerns(target)) {
                    Renames.rename(target, String.valueOf(change.get("value")).trim());
                } else if (Boolean.TRUE.equals(change.get("clear"))) {
                    target.clearProperty(name);
                } else {
                    setSmartProperty(target, name, change.get("value"));
                }
            }
            cs.commit();
        } catch (Exception e) {
            cs.rollback();
            throw e;
        }
    }

    @SuppressWarnings("unchecked")
    /** One transaction, so that a single undo reverts the entry with all its fields. */
    private static void mutateStructureList(long id, Map<String, Object> body) throws Exception {
        CommandStack cs = currentDesign.getCommandStack();
        cs.startTrans("Edit " + body.get("name"));
        try {
            applyStructureChange(id, body);
            cs.commit();
        } catch (Exception e) {
            cs.rollback();
            throw e;
        }
    }

    private static void applyStructureChange(long id, Map<String, Object> body) throws Exception {
        DesignElementHandle h = findElement(id);
        String propName = String.valueOf(body.get("name"));
        String action = String.valueOf(body.getOrDefault("action", "add"));
        // The pictures are kept by the report: added to an image, this one also shows it
        if (h instanceof ImageHandle image && ModuleHandle.IMAGES_PROP.equals(propName) && "add".equals(action) && body.get("item") instanceof Map<?, ?> item) {
            StructureService.showPicture(image, String.valueOf(item.get("name")), String.valueOf(item.get("data")));
            return;
        }
        PropertyHandle ph = h.getPropertyHandle(propName);
        if (ph == null) throw new IllegalArgumentException("Unknown property: " + propName);

        if ("remove".equals(action)) {
            StructureService.remove(h, ph, ((Number) body.get("index")).intValue());
            return;
        }
        Map<String, Object> fields = body.get("item") instanceof Map<?, ?> m
            ? (Map<String, Object>) m : Collections.emptyMap();

        if ("add".equals(action)) {
            StructureService.add(h, ph, fields);
        } else if ("update".equals(action)) {
            int idx = ((Number) body.get("index")).intValue();
            StructureHandle sh = StructureService.at(ph, idx);
            if (sh == null) throw new ExpressionService.Conflict("CHANGED", "Invalid structure index: " + idx);
            // Renaming a binding: the data items that read it by resultSetColumn must follow it
            String oldBinding = "boundDataColumns".equals(propName) && fields.containsKey("name") && sh.getMember("name") != null
                ? sh.getMember("name").getStringValue() : null;
            String newBinding = oldBinding == null ? null : String.valueOf(fields.get("name")).trim();
            if (oldBinding != null && !newBinding.isEmpty() && h instanceof ReportItemHandle owner) {
                if (Boolean.TRUE.equals(body.get("ask"))) Renames.askBinding(owner, oldBinding, newBinding);
                // While it has its old name: that is how the places that read it are found
                Renames.renameBinding(owner, oldBinding, newBinding);
                fields = new LinkedHashMap<>(fields);
                fields.remove("name");
            }
            if (sh instanceof ComputedColumnHandle column) fields = Calculations.setOptions(column, fields);
            // The last value of a list first: clearing one moves the next ones
            List<Map.Entry<String, Object>> edits = new ArrayList<>(fields.entrySet());
            edits.sort(Comparator.comparingInt(e -> -positionIn(e.getKey())));
            for (Map.Entry<String, Object> e : edits) {
                ExpressionService.Place expression = ExpressionService.find(sh, e.getKey());
                MemberHandle mh = sh.getMember(e.getKey());
                if (expression != null) ExpressionService.write(expression, StructureService.linkValue(sh.getStructure(), e.getKey(), e.getValue()));
                else if (mh != null) mh.setValue(isBlank(e.getValue()) ? null : StructureService.stored(sh.getStructure(), e.getKey(), e.getValue()));
            }
            if (sh instanceof ComputedColumnHandle column) Calculations.settle(column);
        }
    }

    /** 2 for "value1.2" */
    private static int positionIn(String field) {
        String last = field.substring(field.lastIndexOf('.') + 1);
        return last.matches("\\d+") ? Integer.parseInt(last) : -1;
    }

    private static boolean isBlank(Object value) {
        return value == null || String.valueOf(value).isEmpty();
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
            if ("pagefooter".equals(slotName)) targetSlot = mph.getPageFooter();
            else if ("pageheader".equals(slotName)) targetSlot = mph.getPageHeader();
            else targetSlot = hasExplicitSlot ? mph.getSlot(slotId) : mph.getPageHeader();
        } else if (parent instanceof GridHandle || parent instanceof TableHandle || parent instanceof RowHandle) {
            // Grids/Tables/Rows cannot directly host report items; add into Report Body
            targetSlot = currentDesign.getBody();
        } else if (parent instanceof ListHandle || parent instanceof ListGroupHandle) {
            targetSlot = hasExplicitSlot ? parent.getSlot(slotId) : DataService.bandOf(parent, slotName);
        } else {
            targetSlot = parent.getSlot(slotId);
        }

        // One undo for the whole insert: creating the element and setting its first properties (e.g. the
        // type of a page number) must be in the same transaction as the add, or each would be a separate step.
        CommandStack cs = currentDesign.getCommandStack();
        // These two names are the ones the page translates in its undo button
        cs.startTrans(parent instanceof SimpleMasterPageHandle ? "Add to master page" : "Add Element");
        try {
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
            case "AutoText" -> {
                AutoTextHandle ath = factory.newAutoText(null);
                ath.setAutoTextType(text != null && !text.isBlank() ? text : "page-number");
                yield ath;
            }
            case "Grid" -> {
                int cols = body.get("cols") instanceof Number n ? n.intValue() : 2;
                int rows = body.get("rows") instanceof Number n ? n.intValue() : 2;
                yield factory.newGridItem(null, cols, rows);
            }
            case "Table" -> {
                int cols = body.get("cols") instanceof Number n ? n.intValue() : 3;
                yield factory.newTableItem(null, cols, 1, 1, 1);
            }
            case "List" -> factory.newList(null);
            case "TextData" -> {
                TextDataHandle td = factory.newTextData(null);
                // As in Eclipse
                td.setContentType(DesignChoiceConstants.TEXT_DATA_CONTENT_TYPE_HTML);
                if (text != null && !text.isBlank()) td.setValueExpr(text);
                yield td;
            }
            case "Row" -> {
                int cols = body.get("cols") instanceof Number n ? n.intValue() : defaultRowCols;
                yield factory.newTableRow(cols);
            }
            default -> throw new IllegalArgumentException("Unsupported element type: " + elemType);
        };

        if (parent instanceof SimpleMasterPageHandle && targetSlot.getCount() >= 1) {
            // SimpleMasterPage header/footer slots have cardinality 1 in BIRT ROM.
            // If already occupied, append inside an existing Grid's cell or auto-wrap into a 1x2 Grid.
            DesignElementHandle existing = targetSlot.get(0);
            if (existing instanceof GridHandle gh && gh.getRows().getCount() > 0) {
                RowHandle r = (RowHandle) gh.getRows().get(0);
                SlotHandle cells = r.getCells();
                CellHandle targetCell = cells.getCount() > 0
                    ? (CellHandle) cells.get(cells.getCount() - 1)
                    : null;
                if (targetCell == null) {
                    targetCell = factory.newCell();
                    cells.add(targetCell);
                }
                targetCell.getContent().add(created);
            } else {
                GridHandle wrapper = factory.newGridItem(null, 2, 1);
                RowHandle r = (RowHandle) wrapper.getRows().get(0);
                CellHandle c0 = (CellHandle) r.getCells().get(0);
                CellHandle c1 = (CellHandle) r.getCells().get(1);
                existing.moveTo(c0, CellHandle.CONTENT_SLOT);
                c1.getContent().add(created);
                targetSlot.add(wrapper);
            }
            cs.commit();
            return created.getID();
        }

        targetSlot.add(created);
        cs.commit();
        return created.getID();
        } catch (Exception e) {
            cs.rollback();
            throw e;
        }
    }

    private static SlotHandle resolveTargetSlot(DesignElementHandle targetParent, String slotName, Integer slotId) {
        String sn = slotName != null ? slotName.toLowerCase(Locale.ROOT) : null;
        if (targetParent instanceof ReportDesignHandle rdh) {
            return rdh.getBody();
        }
        if (targetParent instanceof CellHandle ch) {
            return ch.getContent();
        }
        if (targetParent instanceof SimpleMasterPageHandle mph) {
            if ("pagefooter".equals(sn) || (slotId != null && slotId == SimpleMasterPageHandle.PAGE_FOOTER_SLOT)) {
                return mph.getPageFooter();
            }
            return mph.getPageHeader();
        }
        if (targetParent instanceof TableHandle th) {
            if ("header".equals(sn)) return th.getHeader();
            if ("footer".equals(sn)) return th.getFooter();
            if ("detail".equals(sn)) return th.getDetail();
            if (slotId != null) return th.getSlot(slotId);
            return th.getDetail();
        }
        if (targetParent instanceof GridHandle gh) {
            return gh.getRows();
        }
        if (targetParent instanceof ListHandle || targetParent instanceof ListGroupHandle) {
            return slotName == null && slotId != null ? targetParent.getSlot(slotId) : DataService.bandOf(targetParent, slotName);
        }
        return targetParent.getSlot(slotId != null ? slotId : 0);
    }

    private static boolean isSameOrDescendant(DesignElementHandle candidate, DesignElementHandle ancestor) {
        DesignElementHandle cur = candidate;
        while (cur != null) {
            if (cur.getID() == ancestor.getID()) return true;
            cur = cur.getContainer();
        }
        return false;
    }

    private static void moveElement(long id, Map<String, Object> body) throws Exception {
        DesignElementHandle el = findElement(id);
        SlotHandle sourceSlot = el.getContainerSlotHandle();
        if (sourceSlot == null) throw new IllegalArgumentException("Element cannot be moved: #" + id);
        requireMovable(el);

        long targetParentId = body.get("targetParentId") instanceof Number n
            ? n.longValue() : el.getContainer().getID();
        String slotName = body.get("targetSlotName") != null ? String.valueOf(body.get("targetSlotName")) : null;
        Integer slotId = body.get("targetSlotId") instanceof Number n ? n.intValue() : null;
        DesignElementHandle targetParent = findElement(targetParentId);

        if (isSameOrDescendant(targetParent, el)) {
            throw new IllegalArgumentException("Cannot move an element inside itself or its descendant.");
        }

        SlotHandle targetSlot = resolveTargetSlot(targetParent, slotName, slotId);
        if (targetSlot == null) throw new IllegalArgumentException("Invalid target slot on #" + targetParentId);

        boolean sameSlot = targetParent.getID() == el.getContainer().getID()
            && targetSlot.getSlotID() == sourceSlot.getSlotID();
        int count = targetSlot.getCount();
        int requested = body.get("position") instanceof Number n ? n.intValue() : count;

        if (sameSlot) {
            int curPos = sourceSlot.findPosn(el);
            int dest = requested;
            if (dest > curPos) dest = Math.min(count - 1, dest - 1);
            dest = Math.max(0, Math.min(count - 1, dest));
            if (dest != curPos) {
                if (el instanceof RowHandle) requireNoMerge(targetSlot, Math.max(0, Math.min(count, requested)));
                sourceSlot.shift(el, dest);
            }
        } else {
            int dest = Math.max(0, Math.min(count, requested));
            if (el instanceof RowHandle) requireNoMerge(targetSlot, dest);
            if (el instanceof GroupHandle group) DataService.requireUnused(group);
            sourceSlot.move(el, targetParent, targetSlot.getSlotID(), dest);
        }
    }

    private static long duplicateElement(long id) throws Exception {
        DesignElementHandle h = findElement(id);
        SlotHandle slot = h.getContainerSlotHandle();
        if (slot == null) throw new IllegalArgumentException("Cannot duplicate root element.");
        requireMovable(h);
        int insertPos = slot.findPosn(h) + 1;
        IDesignElement copy = h.copy();
        giveFreeNames(copy);
        slot.paste(copy, insertPos);
        DesignElementHandle pasted = slot.get(insertPos);
        return pasted != null ? pasted.getID() : id;
    }

    private static long pasteElement(long sourceId, Map<String, Object> body) throws Exception {
        DesignElementHandle src = findElement(sourceId);
        requireMovable(src);
        return paste(src.copy(), src instanceof RowHandle, body);
    }

    private static long pasteFromOtherReport(Map<String, Object> body) throws Exception {
        Clipboard kept = Clipboard.get(body.get("copyId"));
        kept.requireAll(currentDesign);
        IDesignElement copy = kept.fresh(currentDesign);
        CommandStack cs = currentDesign.getCommandStack();
        cs.startTrans("Paste");
        try {
            long id = paste(copy, copy instanceof org.eclipse.birt.report.model.elements.TableRow, body);
            kept.requireColumns(findElement(id));
            cs.commit();
            return id;
        } catch (Exception e) {
            cs.rollback();
            throw e;
        }
    }

    private static long paste(IDesignElement copy, boolean isRow, Map<String, Object> body) throws Exception {
        long targetParentId = body.get("targetParentId") instanceof Number n
            ? n.longValue() : currentDesign.getID();
        String slotName = body.get("targetSlotName") != null ? String.valueOf(body.get("targetSlotName")) : null;
        Integer slotId = body.get("targetSlotId") instanceof Number n ? n.intValue() : null;
        DesignElementHandle targetParent = findElement(targetParentId);

        // If pasting onto a non-container sibling, paste right after it in its container slot
        SlotHandle targetSlot;
        int insertPos;
        if (targetParent instanceof ReportDesignHandle || targetParent instanceof CellHandle
            || targetParent instanceof SimpleMasterPageHandle) {
            targetSlot = resolveTargetSlot(targetParent, slotName, slotId);
            insertPos = body.get("position") instanceof Number n
                ? Math.max(0, Math.min(targetSlot.getCount(), n.intValue()))
                : targetSlot.getCount();
        } else if (slotName != null && (targetParent instanceof ListHandle || targetParent instanceof ListGroupHandle)) {
            targetSlot = DataService.bandOf(targetParent, slotName);
            insertPos = targetSlot.getCount();
        } else if (targetParent.getContainerSlotHandle() != null) {
            targetSlot = targetParent.getContainerSlotHandle();
            insertPos = targetSlot.findPosn(targetParent) + 1;
        } else {
            requireOutsideCrosstab(targetParent);
            targetSlot = currentDesign.getBody();
            insertPos = targetSlot.getCount();
        }

        if (isRow) requireNoMerge(targetSlot, insertPos);
        giveFreeNames(copy);
        targetSlot.paste(copy, insertPos);
        DesignElementHandle pasted = targetSlot.get(insertPos);
        return pasted != null ? pasted.getID() : targetParentId;
    }

    /**
     * BIRT refuses to paste a name that is taken: rename the copy and what it holds, "Logo" to "Logo_1".
     * Group names only need to be free within their table, where bindings refer to them: only a
     * group copied by itself gets a new one.
     */
    private static void giveFreeNames(IDesignElement copy) {
        DesignElement root = (DesignElement) copy;
        Module module = currentDesign.getModule();
        Set<String> taken = new HashSet<>();
        new ContentIterator(module, module).forEachRemaining(element -> {
            String name = element instanceof GroupElement
                ? element.getStringProperty(module, "groupName") : element.getName();
            if (name != null) taken.add(name);
        });
        if (root instanceof GroupElement group) {
            String name = group.getStringProperty(module, "groupName");
            if (name != null && taken.contains(name)) group.setName(freeName(name, taken));
            return;
        }
        List<DesignElement> elements = new ArrayList<>(List.of(root));
        new ContentIterator(module, root).forEachRemaining(elements::add);
        for (DesignElement element : elements) {
            String name = element.getName();
            // getName() is null for groups: a copied table keeps its group names
            if (name == null || name.isEmpty() || taken.add(name)) continue;
            element.setName(freeName(name, taken));
        }
    }

    private static String freeName(String name, Set<String> taken) {
        String base = name.replaceFirst("_\\d+$", "");
        int n = 1;
        while (!taken.add(base + "_" + n)) n++;
        return base + "_" + n;
    }

    private static DesignElementHandle findEnclosingGridOrTable(DesignElementHandle h) {
        DesignElementHandle cur = h;
        while (cur != null) {
            if (cur instanceof TableHandle || cur instanceof GridHandle) return cur;
            cur = cur.getContainer();
        }
        throw new IllegalArgumentException("Element #" + h.getID() + " is not inside a Grid or Table.");
    }

    /** Each section has its own rows: a merged cell never goes from one to the next. */
    private static List<TableGrid> sectionsOf(DesignElementHandle container) {
        List<TableGrid> sections = new ArrayList<>();
        if (container instanceof GridHandle gh) {
            sections.add(new TableGrid(gh.getRows()));
        } else if (container instanceof TableHandle th) {
            for (SlotHandle s : List.of(th.getHeader(), th.getDetail(), th.getFooter())) sections.add(new TableGrid(s));
            for (DesignElementHandle g : th.getGroups().getContents()) {
                if (g instanceof TableGroupHandle tgh) {
                    sections.add(new TableGrid(tgh.getHeader()));
                    sections.add(new TableGrid(tgh.getFooter()));
                }
            }
        }
        return sections;
    }

    private static long executeTableOp(long id, Map<String, Object> body) throws Exception {
        DesignElementHandle anchor = findElement(id);
        String op = String.valueOf(body.getOrDefault("op", ""));
        DesignElementHandle container = findEnclosingGridOrTable(anchor);
        ElementFactory factory = currentDesign.getElementFactory();
        CommandStack cs = currentDesign.getCommandStack();

        switch (op) {
            case "insertRow" -> {
                String slotName = body.get("slotName") != null ? String.valueOf(body.get("slotName")).toLowerCase(Locale.ROOT) : null;
                boolean above = "above".equalsIgnoreCase(String.valueOf(body.getOrDefault("direction", "below")));
                RowHandle refRow = anchor instanceof RowHandle rh ? rh
                    : (anchor instanceof CellHandle ch && ch.getContainer() instanceof RowHandle rh ? rh : null);

                SlotHandle rowSlot;
                int insertIdx;
                if (refRow != null && slotName == null) {
                    rowSlot = refRow.getContainerSlotHandle();
                    int pos = rowSlot.findPosn(refRow);
                    insertIdx = above ? pos : pos + 1;
                } else if (container instanceof TableHandle th) {
                    if ("header".equals(slotName)) rowSlot = th.getHeader();
                    else if ("footer".equals(slotName)) rowSlot = th.getFooter();
                    else rowSlot = th.getDetail();
                    insertIdx = body.get("rowIndex") instanceof Number n ? n.intValue() : rowSlot.getCount();
                } else {
                    rowSlot = ((GridHandle) container).getRows();
                    insertIdx = body.get("rowIndex") instanceof Number n ? n.intValue() : rowSlot.getCount();
                }

                int cols = container instanceof TableHandle th ? Math.max(1, th.getColumnCount())
                    : Math.max(1, ((GridHandle) container).getColumnCount());
                int clamped = Math.max(0, Math.min(rowSlot.getCount(), insertIdx));
                cs.startTrans("Insert row");
                try {
                    // A merged cell that goes through the new row grows, and takes its place there
                    int taken = 0;
                    for (TableGrid.Spot s : new TableGrid(rowSlot).spots) {
                        if (s.row() >= clamped || s.endRow() <= clamped) continue;
                        s.cell().setRowSpan(s.rowSpan() + 1);
                        taken += s.colSpan();
                    }
                    RowHandle newRow = factory.newTableRow(Math.max(0, cols - taken));
                    rowSlot.add(newRow, clamped);
                    cs.commit();
                    return newRow.getID();
                } catch (Exception e) {
                    cs.rollback();
                    throw e;
                }
            }

            case "deleteRow" -> {
                RowHandle targetRow = anchor instanceof RowHandle rh ? rh
                    : (anchor instanceof CellHandle ch && ch.getContainer() instanceof RowHandle rh ? rh : null);
                if (targetRow == null) throw new IllegalArgumentException("Select a Row or Cell to delete its row.");
                deleteRow(targetRow);
                return container.getID();
            }

            case "insertColumn" -> {
                boolean left = "left".equalsIgnoreCase(String.valueOf(body.getOrDefault("direction", "right")));
                int colIdx;
                if (body.get("colIndex") instanceof Number n) {
                    colIdx = n.intValue();
                } else if (anchor instanceof CellHandle ch) {
                    TableGrid.Spot at = TableGrid.around(ch).of(ch);
                    colIdx = left ? at.col() : at.endCol();
                } else if (anchor instanceof ColumnHandle colh) {
                    int first = firstColumnOf(colh);
                    colIdx = left ? first : first + Math.max(1, colh.getRepeatCount());
                } else {
                    colIdx = container instanceof TableHandle th ? th.getColumnCount() : ((GridHandle) container).getColumnCount();
                }

                // A column out of range would be added without cells: keep it inside the table (the end is valid: append)
                int insertCols = container instanceof TableHandle th ? th.getColumnCount() : ((GridHandle) container).getColumnCount();
                colIdx = Math.max(0, Math.min(insertCols, colIdx));

                SlotHandle colSlot = container instanceof TableHandle th ? th.getColumns() : ((GridHandle) container).getColumns();
                cs.startTrans("Insert column");
                try {
                    long focus = insertColumnHandle(colSlot, colIdx, factory);
                    for (TableGrid grid : sectionsOf(container)) {
                        for (TableGrid.Spot s : grid.spots) {
                            // Inside a horizontally merged cell, the cell grows
                            if (s.col() < colIdx && s.endCol() > colIdx) s.cell().setColumnSpan(s.colSpan() + 1);
                            else if (s.col() >= colIdx && s.cell().getColumn() > 0) s.cell().setColumn(s.cell().getColumn() + 1);
                        }
                        for (int r = 0; r < grid.rows.size(); r++) {
                            TableGrid.Spot before = colIdx == 0 ? null : grid.at(r, colIdx - 1);
                            if (before != null && before.endCol() > colIdx || grid.width(r) < colIdx) continue;
                            grid.rows.get(r).getCells().add(factory.newCell(), grid.insertPosition(r, colIdx));
                        }
                    }
                    cs.commit();
                    return focus < 0 ? container.getID() : focus;
                } catch (Exception e) {
                    cs.rollback();
                    throw e;
                }
            }

            case "deleteColumn" -> {
                int totalCols = container instanceof TableHandle th ? th.getColumnCount() : ((GridHandle) container).getColumnCount();
                if (totalCols <= 1) throw new IllegalArgumentException("Cannot delete the last remaining column.");

                int colIdx;
                if (body.get("colIndex") instanceof Number n) {
                    colIdx = n.intValue();
                } else if (anchor instanceof CellHandle ch) {
                    colIdx = TableGrid.around(ch).of(ch).col();
                } else if (anchor instanceof ColumnHandle colh) {
                    colIdx = firstColumnOf(colh);
                } else {
                    colIdx = totalCols - 1;
                }

                // Out of range would report success while deleting nothing
                if (colIdx < 0 || colIdx >= totalCols) throw new IllegalArgumentException("Column index out of range: " + colIdx);

                SlotHandle colSlot = container instanceof TableHandle th ? th.getColumns() : ((GridHandle) container).getColumns();
                cs.startTrans("Delete column");
                try {
                    // Find and drop/decrement the matching ColumnHandle
                    int cPos = 0;
                    for (DesignElementHandle c : new ArrayList<>(colSlot.getContents())) {
                        if (c instanceof ColumnHandle colh) {
                            int rep = Math.max(1, colh.getRepeatCount());
                            if (colIdx >= cPos && colIdx < cPos + rep) {
                                if (rep > 1) colh.setRepeatCount(rep - 1);
                                else colh.drop();
                                break;
                            }
                            cPos += rep;
                        }
                    }
                    // Drop or shrink matching cells in every row
                    for (TableGrid grid : sectionsOf(container)) {
                        for (TableGrid.Spot s : grid.spots) {
                            if (s.col() <= colIdx && s.endCol() > colIdx) {
                                if (s.colSpan() > 1) s.cell().setColumnSpan(s.colSpan() - 1);
                                else s.cell().drop();
                            } else if (s.col() > colIdx && s.cell().getColumn() > 0) {
                                s.cell().setColumn(s.cell().getColumn() - 1);
                            }
                        }
                    }
                    cs.commit();
                    return container.getID();
                } catch (Exception e) {
                    cs.rollback();
                    throw e;
                }
            }

            case "mergeCells" -> {
                long cellId = body.get("cellId") instanceof Number n ? n.longValue() : id;
                DesignElementHandle chObj = findElement(cellId);
                if (!(chObj instanceof CellHandle cell)) {
                    throw new IllegalArgumentException("Select a Cell to merge.");
                }
                String dir = String.valueOf(body.getOrDefault("direction", "right")).toLowerCase(Locale.ROOT);

                if ("right".equals(dir)) {
                    TableGrid grid = TableGrid.around(cell);
                    TableGrid.Spot from = grid.of(cell);
                    TableGrid.Spot next = grid.at(from.row(), from.endCol());
                    if (next == null) throw new IllegalArgumentException("No adjacent cell to the right to merge.");
                    if (next.row() != from.row()) throw new IllegalArgumentException("Cannot merge cells with different row spans.");
                    CellHandle right = next.cell();
                    if (Math.max(1, cell.getRowSpan()) != Math.max(1, right.getRowSpan())) {
                        throw new IllegalArgumentException("Cannot merge cells with different row spans.");
                    }
                    cs.startTrans("Merge cells right");
                    try {
                        for (DesignElementHandle child : new ArrayList<>(right.getContent().getContents())) {
                            child.moveTo(cell, CellHandle.CONTENT_SLOT);
                        }
                        int nextSpan = Math.max(1, cell.getColumnSpan()) + Math.max(1, right.getColumnSpan());
                        right.drop();
                        cell.setColumnSpan(nextSpan);
                        cs.commit();
                        return cell.getID();
                    } catch (Exception e) {
                        cs.rollback();
                        throw e;
                    }
                } else if ("down".equals(dir)) {
                    TableGrid grid = TableGrid.around(cell);
                    TableGrid.Spot from = grid.of(cell);
                    if (from.endRow() >= grid.rows.size()) {
                        throw new IllegalArgumentException("No adjacent row below in the same section to merge.");
                    }
                    TableGrid.Spot next = grid.at(from.endRow(), from.col());
                    if (next == null || next.row() != from.endRow() || next.col() != from.col() || next.colSpan() != from.colSpan()) {
                        throw new IllegalArgumentException("Cannot merge down: adjacent cell below does not match column span.");
                    }
                    CellHandle below = next.cell();
                    cs.startTrans("Merge cells down");
                    try {
                        for (DesignElementHandle child : new ArrayList<>(below.getContent().getContents())) {
                            child.moveTo(cell, CellHandle.CONTENT_SLOT);
                        }
                        int nextRowSpan = Math.max(1, cell.getRowSpan()) + Math.max(1, below.getRowSpan());
                        below.drop();
                        cell.setRowSpan(nextRowSpan);
                        cs.commit();
                        return cell.getID();
                    } catch (Exception e) {
                        cs.rollback();
                        throw e;
                    }
                }
                throw new IllegalArgumentException("Unsupported merge direction: " + dir);
            }

            case "splitCell" -> {
                long cellId = body.get("cellId") instanceof Number n ? n.longValue() : id;
                DesignElementHandle chObj = findElement(cellId);
                if (!(chObj instanceof CellHandle cell)) {
                    throw new IllegalArgumentException("Select a Cell to split.");
                }
                int cSpan = Math.max(1, cell.getColumnSpan());
                int rSpan = Math.max(1, cell.getRowSpan());
                if (cSpan == 1 && rSpan == 1) return cell.getID();

                RowHandle row = (RowHandle) cell.getContainer();
                TableGrid grid = TableGrid.around(cell);
                TableGrid.Spot at = grid.of(cell);
                int cellPos = row.getCells().findPosn(cell);

                cs.startTrans("Split cell");
                try {
                    cell.setColumnSpan(1);
                    cell.setRowSpan(1);
                    for (int i = 1; i < cSpan; i++) {
                        row.getCells().add(factory.newCell(), cellPos + i);
                    }
                    for (int r = at.row() + 1; r < at.endRow(); r++) {
                        int insertIdx = grid.insertPosition(r, at.col());
                        for (int c = 0; c < cSpan; c++) grid.rows.get(r).getCells().add(factory.newCell(), insertIdx + c);
                    }
                    cs.commit();
                    return cell.getID();
                } catch (Exception e) {
                    cs.rollback();
                    throw e;
                }
            }

            default -> throw new IllegalArgumentException("Unsupported table op: " + op);
        }
    }

    /** Column number, from 0, of the first column described by an entry: one entry can stand for several columns. */
    private static int firstColumnOf(ColumnHandle column) {
        int first = 0;
        for (DesignElementHandle h : column.getContainerSlotHandle().getContents()) {
            if (h.getID() == column.getID()) break;
            if (h instanceof ColumnHandle c) first += Math.max(1, c.getRepeatCount());
        }
        return first;
    }

    /** Returns the ID of the column entry, or -1 when the table describes no column: one entry would then mean "one column". */
    private static long insertColumnHandle(SlotHandle columns, int colIdx, ElementFactory factory) throws Exception {
        if (columns.getCount() == 0) return -1;
        int first = 0;
        int position = 0;
        for (DesignElementHandle h : columns.getContents()) {
            int repeat = h instanceof ColumnHandle c ? Math.max(1, c.getRepeatCount()) : 1;
            if (first >= colIdx) break;
            if (first + repeat > colIdx) {
                // Between identical columns: one more of them
                shareWidth(columns, (ColumnHandle) h, null);
                ((ColumnHandle) h).setRepeatCount(repeat + 1);
                return h.getID();
            }
            first += repeat;
            position++;
        }
        ColumnHandle added = factory.newTableColumn();
        shareWidth(columns, null, added);
        columns.add(added, position);
        return added.getID();
    }

    /**
     * When every column has a width, one without any is as wide as nothing: no one can see it or drop in it. It takes an
     * equal share, or the width of the columns it repeats, and all shrink so that the table does not grow out of the page.
     */
    private static void shareWidth(SlotHandle columns, ColumnHandle repeated, ColumnHandle added) throws Exception {
        double total = 0;
        int count = 0;
        String unit = null;
        for (DesignElementHandle h : columns.getContents()) {
            DimensionHandle width = ((ColumnHandle) h).getWidth();
            if (!width.isSet() || width.getMeasure() <= 0) return;
            if (unit == null) unit = width.getUnits();
            int repeat = Math.max(1, ((ColumnHandle) h).getRepeatCount());
            total += in(unit, width) * repeat;
            count += repeat;
        }
        if (Double.isNaN(total)) {
            // Percentages among fixed widths cannot be added up
            DimensionHandle first = ((ColumnHandle) columns.get(0)).getWidth();
            if (added != null) added.getWidth().setValue(new DimensionValue(first.getMeasure(), first.getUnits()));
            return;
        }
        double share = repeated == null ? total / count : in(unit, repeated.getWidth());
        double kept = total / (total + share);
        for (DesignElementHandle h : columns.getContents()) {
            DimensionHandle width = ((ColumnHandle) h).getWidth();
            width.setValue(new DimensionValue(rounded(width.getMeasure() * kept), width.getUnits()));
        }
        if (added != null) added.getWidth().setValue(new DimensionValue(rounded(share * kept), unit));
    }

    private static double in(String unit, DimensionHandle width) {
        if (unit.equals(width.getUnits())) return width.getMeasure();
        if (!DimensionUtil.isAbsoluteUnit(unit) || !DimensionUtil.isAbsoluteUnit(width.getUnits())) return Double.NaN;
        return DimensionUtil.convertTo(width.getMeasure(), width.getUnits(), unit).getMeasure();
    }

    private static double rounded(double measure) {
        return Math.round(measure * 1000) / 1000.0;
    }

    /** Merged cells stay whole: one that goes through the row shrinks, one that starts in it moves to the next row. */
    private static void deleteRow(RowHandle row) throws Exception {
        CommandStack cs = currentDesign.getCommandStack();
        cs.startTrans("Delete row");
        try {
            TableGrid grid = new TableGrid(row.getContainerSlotHandle());
            int index = grid.indexOf(row);
            int moved = 0;
            for (TableGrid.Spot s : grid.spots) {
                if (s.rowSpan() == 1 || index < s.row() || index >= s.endRow()) continue;
                if (s.row() == index) {
                    int position = grid.insertPosition(index + 1, s.col()) + moved++;
                    row.getCells().move(s.cell(), grid.rows.get(index + 1), RowHandle.CONTENT_SLOT, position);
                }
                s.cell().setRowSpan(s.rowSpan() - 1);
            }
            row.drop();
            cs.commit();
        } catch (Exception e) {
            cs.rollback();
            throw e;
        }
    }

    /** Cells, rows and columns hold the shape of their table: removing one alone would shift the others. */
    private static void deleteElement(DesignElementHandle h) throws Exception {
        if (h instanceof RowHandle row) {
            deleteRow(row);
        } else if (h instanceof ColumnHandle) {
            executeTableOp(h.getID(), Map.of("op", "deleteColumn"));
        } else if (h instanceof CellHandle cell) {
            CommandStack cs = currentDesign.getCommandStack();
            cs.startTrans("Empty cell");
            try {
                for (DesignElementHandle child : new ArrayList<>(cell.getContent().getContents())) child.drop();
                cs.commit();
            } catch (Exception e) {
                cs.rollback();
                throw e;
            }
        } else {
            if (h instanceof GroupHandle group) DataService.requireUnused(group);
            h.drop();
        }
    }

    /** What a crosstab holds has its place in it: it is not in a slot like the rest. */
    private static void requireOutsideCrosstab(DesignElementHandle h) {
        if (h.getContainerPropertyHandle() != null) {
            throw new IllegalArgumentException("The contents of a crosstab cannot be copied or moved, and nothing can be pasted there.");
        }
    }

    /** Copying or moving a row is fine as long as no merged cell is cut. */
    private static void requireMovable(DesignElementHandle h) {
        requireOutsideCrosstab(h);
        if (h instanceof CellHandle || h instanceof ColumnHandle) {
            throw new IllegalArgumentException("A cell or a column cannot be copied or moved alone. Use the table operations.");
        }
        if (h instanceof RowHandle row) {
            TableGrid grid = new TableGrid(row.getContainerSlotHandle());
            int index = grid.indexOf(row);
            if (grid.mergedAcross(index) || grid.mergedAcross(index + 1)) {
                throw new IllegalArgumentException("This row holds a cell merged with another row. Split it first.");
            }
        }
    }

    /** A row put between two others must not cut a cell merged across them. */
    private static void requireNoMerge(SlotHandle slot, int position) {
        if (slot.getElementHandle() instanceof GridHandle || slot.getElementHandle() instanceof TableHandle
            || slot.getElementHandle() instanceof TableGroupHandle) {
            if (new TableGrid(slot).mergedAcross(position)) {
                throw new IllegalArgumentException("A merged cell goes through this place. Split it first.");
            }
        }
    }

    private static void serveElementImage(HttpExchange ex, long id) throws IOException {
        byte[] data = null;
        String mime = "image/png";
        synchronized (LOCK) {
            requireOpen();
            DesignElementHandle h = findElement(id);
            if (!(h instanceof ImageHandle ih)) {
                sendError(ex, 404, "Element #" + id + " is not an Image.");
                return;
            }
            String src = ih.getSource();
            if ("embed".equalsIgnoreCase(src)) {
                EmbeddedImageHandle eih = ih.getEmbeddedImage();
                if (eih != null && eih.getData() != null) {
                    data = eih.getData();
                    if (eih.getType() != null && !eih.getType().isBlank()) mime = eih.getType();
                }
            } else if ("file".equalsIgnoreCase(src)) {
                String rel = ih.getFile();
                if (rel == null || rel.isBlank()) rel = ih.getURI();
                if (rel != null && !rel.isBlank()) {
                    // Strip surrounding quotes if stored as BIRT string expression
                    rel = rel.trim();
                    if ((rel.startsWith("\"") && rel.endsWith("\"")) || (rel.startsWith("'") && rel.endsWith("'"))) {
                        rel = rel.substring(1, rel.length() - 1);
                    }
                    Path reportDir = Path.of(currentPath).toAbsolutePath().normalize().getParent();
                    Path workspaceRoot = Path.of(DEFAULT_WORKSPACE_DIR).toAbsolutePath().normalize();
                    Path candidate = Path.of(rel).isAbsolute()
                        ? Path.of(rel).toAbsolutePath().normalize()
                        : reportDir.resolve(rel).toAbsolutePath().normalize();
                    if (!Files.isRegularFile(candidate) && !Path.of(rel).isAbsolute()) {
                        candidate = workspaceRoot.resolve(rel).toAbsolutePath().normalize();
                    }
                    boolean allowed = candidate.startsWith(reportDir) || candidate.startsWith(workspaceRoot);
                    if (allowed && Files.isRegularFile(candidate)) {
                        data = Files.readAllBytes(candidate);
                        mime = guessImageMime(candidate.getFileName().toString());
                    }
                }
            }
        }
        if (data == null) {
            sendError(ex, 404, "Image preview not available for #" + id);
            return;
        }
        ex.getResponseHeaders().set("Content-Type", mime);
        ex.getResponseHeaders().set("Cache-Control", "no-store");
        ex.sendResponseHeaders(200, data.length);
        try (OutputStream os = ex.getResponseBody()) {
            os.write(data);
        }
    }

    private static String guessImageMime(String fileName) {
        String lower = fileName.toLowerCase(Locale.ROOT);
        if (lower.endsWith(".jpg") || lower.endsWith(".jpeg")) return "image/jpeg";
        if (lower.endsWith(".gif")) return "image/gif";
        if (lower.endsWith(".svg")) return "image/svg+xml";
        if (lower.endsWith(".webp")) return "image/webp";
        if (lower.endsWith(".bmp")) return "image/bmp";
        return "image/png";
    }

    /** Images are written into the page itself: a browser refuses to load local files, and a downloaded report stays complete. */
    private static final class InlineImages extends HTMLCompleteImageHandler {
        @Override
        protected String handleImage(IImage image, Object context, String prefix, boolean needMap) {
            byte[] data = image.getImageData();
            if (data == null || data.length == 0) return super.handleImage(image, context, prefix, needMap);
            String mime = image.getMimeType();
            if (mime == null || mime.isBlank()) mime = guessImageMime(String.valueOf(image.getExtension()));
            return "data:" + mime + ";base64," + Base64.getEncoder().encodeToString(data);
        }
    }

    /** Element positions of the last PDF previews, fetched separately by the preview panel. */
    private static final Map<String, List<long[]>> RENDER_MAPS = Collections.synchronizedMap(new LinkedHashMap<>() {
        @Override
        protected boolean removeEldestEntry(Map.Entry<String, List<long[]>> eldest) {
            return size() > 6;
        }
    });

    /** The report at save or PDF generation time. Later edits must not leak into a version. Given once. */
    private record RenderSource(String path, byte[] xml) {}

    private static final Map<String, RenderSource> RENDER_SOURCES = Collections.synchronizedMap(new LinkedHashMap<>() {
        @Override
        protected boolean removeEldestEntry(Map.Entry<String, RenderSource> eldest) {
            return size() > 3;
        }
    });

    private static String rememberSource(String path, byte[] xml) {
        String key = UUID.randomUUID().toString();
        RENDER_SOURCES.put(key, new RenderSource(path, xml));
        return key;
    }

    private static void sendRenderSource(HttpExchange ex, String key) throws IOException {
        RenderSource source = RENDER_SOURCES.remove(key);
        if (source == null) {
            sendError(ex, 404, "Unknown render: " + key);
            return;
        }
        ex.getResponseHeaders().set("Content-Type", "application/xml; charset=utf-8");
        ex.getResponseHeaders().set("X-Report-Path", URLEncoder.encode(source.path(), StandardCharsets.UTF_8).replace("+", "%20"));
        ex.sendResponseHeaders(200, source.xml().length);
        try (OutputStream os = ex.getResponseBody()) {
            os.write(source.xml());
        }
    }

    private static String rememberAreas(List<long[]> areas) {
        String key = UUID.randomUUID().toString();
        RENDER_MAPS.put(key, areas);
        return key;
    }

    /** One {page, id, x, y, width, height} per drawn box, in points from the top left of the page. */
    private static Map<String, Object> describeAreas(String key) {
        List<long[]> areas = RENDER_MAPS.get(key);
        if (areas == null) throw new IllegalArgumentException("Unknown preview: " + key);
        List<Object> rows = new ArrayList<>(areas.size());
        for (long[] a : areas) {
            rows.add(List.of(a[0], a[1], a[2] / 1000.0, a[3] / 1000.0, a[4] / 1000.0, a[5] / 1000.0));
        }
        Map<String, Object> out = new LinkedHashMap<>();
        out.put("areas", rows);
        return out;
    }

    /** What the app can make of a report, with the type of its file */
    private static final Map<String, String> RENDER_TYPES = Map.of(
        "PDF", "application/pdf",
        "HTML", "text/html; charset=utf-8",
        "DOCX", "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
        "XLSX", "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet");

    private static void renderReport(HttpExchange ex, byte[] xmlBytes, String baseName, String format, Map<String, Object> asked, Map<?, ?> body, ReportTrust.Guard guard, RenderJob job) throws Exception {
        long t0 = System.currentTimeMillis();
        FontService.waitFor(xmlBytes);
        job.working();
        IReportRunnable runnable;
        IRunAndRenderTask task;
        try {
            runnable = reportEngine.openReportDesign(baseName, new ByteArrayInputStream(xmlBytes));
            task = reportEngine.createRunAndRenderTask(runnable);
        } catch (EngineException e) {
            throw RenderProblems.explained(e, List.of(), xmlBytes);
        }
        List<Map<String, Object>> withoutAddress = dropImagesWithoutAddress(runnable);
        try {
            Map<String, Object> params = new HashMap<>(asked);
            if (runnable.getDesignHandle() instanceof ReportDesignHandle copy) params.putAll(DataService.useConnection(copy, body.get("connection")));
            if (!params.isEmpty()) {
                for (Map.Entry<String, Object> e : params.entrySet()) {
                    if (!ParameterList.given(e.getValue())) continue;
                    Object value = ParameterList.typed(runnable.getDesignHandle(), e.getKey(), e.getValue());
                    if (value instanceof Object[] several) task.setParameterValue(e.getKey(), several);
                    else task.setParameterValue(e.getKey(), value);
                }
            }
            ByteArrayOutputStream out = new ByteArrayOutputStream(65536);
            List<long[]> areas = new ArrayList<>();
            if ("HTML".equals(format)) {
                HTMLRenderOption opt = new HTMLRenderOption();
                opt.setOutputFormat("html");
                opt.setOutputStream(out);
                opt.setEmbeddable(false);
                opt.setEnableInlineStyle(true);
                opt.setImageHandler(new InlineImages());
                // Writes an `iid` on each item, so that the preview can tell which element was clicked
                opt.setEnableMetadata(true);
                opt.setMetadataFilter(element -> {
                    HashMap<String, Object> wanted = new HashMap<>();
                    wanted.put(IMetadataFilter.KEY_OUTPUT_IID, Boolean.TRUE);
                    return wanted;
                });
                task.setRenderOption(opt);
            } else if (!"PDF".equals(format)) {
                // The writers of BIRT with their usual settings, as when Axelor or a server makes the file
                RenderOption opt = new RenderOption();
                opt.setOutputFormat(format.toLowerCase(Locale.ROOT));
                opt.setOutputStream(out);
                // Otherwise each page break of the report starts a sheet
                if ("XLSX".equals(format) && Boolean.TRUE.equals(body.get("singleSheet"))) opt.setOption("ExcelEmitter.SingleSheet", Boolean.TRUE);
                task.setRenderOption(opt);
            } else {
                PDFRenderOption opt = new PDFRenderOption();
                opt.setOutputFormat("pdf");
                opt.setOutputStream(out);
                opt.setEmitterID(MappedPdfEmitter.ID);
                opt.setOption(MappedPdfEmitter.AREAS, areas);
                opt.setOption(MappedPdfEmitter.JOB, job);
                task.setRenderOption(opt);
            }

            AxelorRender.prepare(task, task.getRenderOption(), xmlBytes, params, body.get("locale"), body.get("timeZone"));
            job.follow(task);
            try {
                ScriptLimit.run(guard, job::stopped, () -> {
                    task.run();
                    return null;
                });
            } catch (EngineException e) {
                throw RenderProblems.explained(e, task.getErrors(), xmlBytes);
            } finally {
                if (guard != null) ReportTrust.require(List.of(), guard, xmlBytes);
            }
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

            List<Map<String, Object>> problems = new ArrayList<>(withoutAddress);
            if (errors != null) problems.addAll(RenderProblems.of(errors, xmlBytes));
            if (errSummary.isEmpty() && !problems.isEmpty()) errSummary = String.valueOf(problems.get(0).get("message"));

            job.done();
            byte[] bytes = out.toByteArray();
            ex.getResponseHeaders().set("Content-Type", RENDER_TYPES.get(format));
            ex.getResponseHeaders().set("X-Render-Ms", String.valueOf(elapsed));
            // Encoded: a header refuses most characters, and one accent would lose the whole preview
            ex.getResponseHeaders().set("X-Render-Errors", URLEncoder.encode(errSummary, StandardCharsets.UTF_8).replace("+", "%20"));
            if (!errSummary.isEmpty()) {
                ex.getResponseHeaders().set("X-Render-Problems",
                    URLEncoder.encode(Json.stringify(problems), StandardCharsets.UTF_8).replace("+", "%20"));
            }
            List<String> fonts = !"PDF".equals(format) ? List.of() : FontService.missing(xmlBytes);
            if (!fonts.isEmpty()) {
                ex.getResponseHeaders().set("X-Render-Missing-Fonts",
                    URLEncoder.encode(Json.stringify(fonts), StandardCharsets.UTF_8).replace("+", "%20"));
            }
            if (!areas.isEmpty()) ex.getResponseHeaders().set("X-Render-Map", rememberAreas(areas));
            if ("PDF".equals(format)) ex.getResponseHeaders().set("X-Render-Source", rememberSource(baseName, xmlBytes));
            ex.sendResponseHeaders(200, bytes.length);
            try (OutputStream os = ex.getResponseBody()) {
                os.write(bytes);
            }
        } finally {
            task.close();
        }
    }

    /**
     * BIRT gives up the whole report for one image whose address is still empty: render without it, and say which one.
     * This copy of the report is only for the render. An image with a script may get its address there: it stays.
     */
    private static List<Map<String, Object>> dropImagesWithoutAddress(IReportRunnable runnable) {
        List<Map<String, Object>> out = new ArrayList<>();
        if (!(runnable.getDesignHandle() instanceof ReportDesignHandle design)) return out;
        for (DesignElementHandle h : References.everything(design)) {
            if (!(h instanceof ImageHandle image) || !isBlank(image.getOnPrepare()) || !isBlank(image.getOnCreate()) || !isBlank(image.getOnRender())) continue;
            String address = switch (String.valueOf(image.getSource())) {
                case DesignChoiceConstants.IMAGE_REF_TYPE_EMBED -> image.getImageName();
                case DesignChoiceConstants.IMAGE_REF_TYPE_EXPR -> image.getValueExpression();
                default -> image.getURI();
            };
            if (!isBlank(address)) continue;
            try {
                image.drop();
            } catch (Exception partOfALibrary) {
                continue;
            }
            Map<String, Object> problem = new LinkedHashMap<>();
            problem.put("message", "Image " + (image.getName() == null ? "#" + image.getID() : "\"" + image.getName() + "\"") + " has no address: it is not shown.");
            problem.put("elementId", image.getID());
            problem.put("count", 1);
            out.add(problem);
        }
        return out;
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

    /**
     * Reports can run code, so no web page may call the daemon: the app goes through the bridge, which sends no Origin.
     * The Host check stops a domain pointed at this computer (DNS rebinding).
     */
    private static boolean isLocalProgram(HttpExchange ex) {
        String host = ex.getRequestHeaders().getFirst("Host");
        String site = ex.getRequestHeaders().getFirst("Sec-Fetch-Site");
        return host != null && LOCAL_HOST.matcher(host).matches()
            && !ex.getRequestHeaders().containsKey("Origin")
            && (site == null || "none".equals(site));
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
