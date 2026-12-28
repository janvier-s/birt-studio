package birtstudio;

import static birtstudio.Http.*;
import static birtstudio.OpenReport.*;
import static birtstudio.RouteSupport.*;

import com.sun.net.httpserver.HttpExchange;
import org.eclipse.birt.report.model.api.*;
import org.eclipse.birt.report.model.api.elements.structures.*;

import java.net.URL;
import java.nio.charset.StandardCharsets;
import java.nio.file.*;
import java.util.*;

/** Calls about the report as a whole: open, close, save, undo, XML, trust, and the fonts and files around it. */
final class ReportRoutes {
    private static final Routes ROUTES = new Routes()
        .on("GET", "/api/fonts", ex -> sendJson(ex, 200, FontService.describe()))
        .on("POST", "/api/fonts/refresh", ex -> sendJson(ex, 200, FontService.refresh()))
        .on("GET", "/api/files", ex -> sendJson(ex, 200, ReportFiles.listDesignFiles(queryOf(ex).getOrDefault("dir", ReportFiles.DEFAULT_WORKSPACE_DIR))))
        .on("POST", "/api/open", ReportRoutes::open)
        .on("POST", "/api/close", ReportRoutes::close)
        .on("GET", "/api/report", ex -> reading(() -> sendReport(ex)))
        .on("GET", "/api/file-state", ReportRoutes::fileState)
        .on("POST", "/api/undo", ReportRoutes::undo)
        .on("POST", "/api/redo", ReportRoutes::redo)
        .on("POST", "/api/xml", ReportRoutes::applyXml)
        .on("POST", "/api/save", ReportRoutes::save)
        .on("POST", "/api/trust", ReportRoutes::trust);

    /** False when the address is not one of these. */
    static boolean handle(HttpExchange ex, String method, String path) throws Exception {
        return ROUTES.handle(ex, method, path);
    }

    private static void sendReport(HttpExchange ex) throws Exception {
        sendJson(ex, 200, ReportSnapshot.buildReportSnapshot());
    }

    private static void open(HttpExchange ex) throws Exception {
        Map<String, Object> body = readJsonBody(ex);
        String filePath = String.valueOf(body.getOrDefault("path", ""));
        synchronized (LOCK) {
            // Older callers open unconditionally. The editor names the report it expects to leave.
            if (body.containsKey("expectedPath")) {
                if (!Objects.equals(currentPath, body.get("expectedPath"))) {
                    throw new ExpressionService.Conflict("REPORT_CHANGED", "The open report changed.");
                }
                if (currentDesign != null) requireDiscardable(body);
            }
            openFile(filePath);
            sendReport(ex);
        }
    }

    private static void requireDiscardable(Map<String, Object> body) throws Exception {
        // Discard only the exact revision the user agreed to lose.
        byte[] xml = serializeDesignBytes();
        if (!Arrays.equals(xml, savedXml) && !new String(xml, StandardCharsets.UTF_8).equals(body.get("discardXml"))) {
            throw new ExpressionService.Conflict("UNSAVED", "The report has unsaved changes.");
        }
    }

    private static void close(HttpExchange ex) throws Exception {
        Map<String, Object> body = readJsonBody(ex);
        changing(ex, () -> {
            if (!currentPath.equals(body.get("path"))) {
                throw new ExpressionService.Conflict("REPORT_CHANGED", "Another report is open.");
            }
            requireDiscardable(body);
            currentDesign.close();
            currentDesign = null;
            currentPath = null;
            explicitlyClosed = true;
            trusted = false;
            fileVersion = null;
            fileAtOpen = savedXml = new byte[0];
            XML_UNDO.clear();
            XML_REDO.clear();
        });
        sendJson(ex, 200, Map.of("ok", true));
    }

    private static void fileState(HttpExchange ex) throws Exception {
        Map<String, Object> state;
        synchronized (LOCK) {
            state = FileWatch.state(currentPath, fileAtOpen);
        }
        sendJson(ex, 200, state);
    }

    private static void undo(HttpExchange ex) throws Exception {
        changing(ex, () -> {
            CommandStack cs = currentDesign.getCommandStack();
            if (cs.canUndo()) {
                cs.undo();
            } else if (!XML_UNDO.isEmpty()) {
                XML_REDO.push(serializeDesignBytes());
                reloadFromXmlBytes(XML_UNDO.pop());
            }
            sendReport(ex);
        });
    }

    private static void redo(HttpExchange ex) throws Exception {
        changing(ex, () -> {
            CommandStack cs = currentDesign.getCommandStack();
            if (cs.canRedo()) {
                cs.redo();
            } else if (canRedoXml()) {
                XML_UNDO.push(serializeDesignBytes());
                reloadFromXmlBytes(XML_REDO.pop());
            }
            sendReport(ex);
        });
    }

    private static void applyXml(HttpExchange ex) throws Exception {
        Map<String, Object> body = readJsonBody(ex);
        changing(ex, () -> {
            // Typed for a report that another client has closed since
            if (body.get("report") != null && !currentPath.equals(body.get("report"))) {
                throw new IllegalStateException("Another report is open now. The XML was not applied.");
            }
            applyRawXml(String.valueOf(body.getOrDefault("xml", "")));
            sendReport(ex);
        });
    }

    private static void save(HttpExchange ex) throws Exception {
        Map<String, Object> body = readJsonBody(ex);
        String saveAs = body.get("path") != null ? String.valueOf(body.get("path")) : null;
        changing(ex, () -> {
            if (saveAs != null && !saveAs.isBlank()) {
                saveUnder(saveAs, body);
            } else {
                ReportFiles.requireNothingLost(Path.of(currentPath), body);
                fileAtOpen = ReportFiles.writeReport(Path.of(currentPath), body.get("version"));
            }
            if (trusted) ReportTrust.remember(currentPath, fileAtOpen);
            savedXml = serializeDesignBytes();
            ex.getResponseHeaders().set("X-Save-Source", ReportRender.rememberSource(currentPath, savedXml));
            sendJson(ex, 200, fields("ok", true, "path", currentPath));
        });
    }

    /** The open report becomes the new file. */
    private static void saveUnder(String name, Map<String, Object> body) throws Exception {
        if (!ReportFiles.REPORT_FILE.matcher(name).matches()) {
            throw new IllegalArgumentException("The file name must end in .rptdesign or .rpttemplate.");
        }
        // A bare name goes next to the open report, not into the folder of the daemon
        String target = Path.of(currentPath).resolveSibling(name).normalize().toString();
        ReportFiles.requireNothingLost(Path.of(target), body);
        String before = currentDesign.getFileName();
        Map<IncludedLibrary, String> links = new IdentityHashMap<>();
        try {
            Map<IncludedLibrary, URL> libraries = ReportFiles.librariesFor(Path.of(target));
            currentDesign.setFileName(target);
            ReportFiles.relinkLibraries(libraries, Path.of(target), links);
            fileAtOpen = ReportFiles.writeReport(Path.of(target), body.get("version"));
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
    }

    private static void trust(HttpExchange ex) throws Exception {
        // From the page only: no tool of the AI leads here
        changing(ex, () -> {
            ReportTrust.remember(currentPath, fileAtOpen);
            trusted = true;
        });
        sendJson(ex, 200, Map.of("ok", true));
    }
}
