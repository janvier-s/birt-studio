package birtstudio;

import static birtstudio.Http.*;
import static birtstudio.OpenReport.*;

import com.sun.net.httpserver.HttpExchange;
import org.eclipse.birt.report.model.api.*;
import org.eclipse.birt.report.model.api.elements.structures.*;

import java.net.URL;
import java.nio.charset.StandardCharsets;
import java.nio.file.*;
import java.util.*;

/** Calls about the report as a whole: open, close, save, undo, XML, trust, and the fonts and files around it. */
final class ReportRoutes {
    /** False when the address is not one of these. */
    static boolean handle(HttpExchange ex, String method, String path) throws Exception {
        if ("GET".equals(method) && "/api/fonts".equals(path)) {
            sendJson(ex, 200, FontService.describe());
            return true;
        }
        if ("POST".equals(method) && "/api/fonts/refresh".equals(path)) {
            sendJson(ex, 200, FontService.refresh());
            return true;
        }
        if ("GET".equals(method) && "/api/files".equals(path)) {
            Map<String, String> q = parseQuery(ex.getRequestURI().getRawQuery());
            String dir = q.getOrDefault("dir", ReportFiles.DEFAULT_WORKSPACE_DIR);
            sendJson(ex, 200, ReportFiles.listDesignFiles(dir));
            return true;
        }
        if ("POST".equals(method) && "/api/open".equals(path)) {
            Map<String, Object> body = readJsonBody(ex);
            String filePath = String.valueOf(body.getOrDefault("path", ""));
            synchronized (LOCK) {
                openFile(filePath);
                sendJson(ex, 200, ReportSnapshot.buildReportSnapshot());
            }
            return true;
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
            return true;
        }
        if ("GET".equals(method) && "/api/report".equals(path)) {
            synchronized (LOCK) {
                requireOpen();
                sendJson(ex, 200, ReportSnapshot.buildReportSnapshot());
            }
            return true;
        }
        if ("GET".equals(method) && "/api/file-state".equals(path)) {
            Map<String, Object> state;
            synchronized (LOCK) {
                state = FileWatch.state(currentPath, fileAtOpen);
            }
            sendJson(ex, 200, state);
            return true;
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
                sendJson(ex, 200, ReportSnapshot.buildReportSnapshot());
            }
            return true;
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
                sendJson(ex, 200, ReportSnapshot.buildReportSnapshot());
            }
            return true;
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
                sendJson(ex, 200, ReportSnapshot.buildReportSnapshot());
            }
            return true;
        }
        if ("POST".equals(method) && "/api/save".equals(path)) {
            Map<String, Object> body = readJsonBody(ex);
            String saveAs = body.get("path") != null ? String.valueOf(body.get("path")) : null;
            synchronized (LOCK) {
                requireOpen();
                requireReport(ex);
                boolean force = Boolean.TRUE.equals(body.get("force"));
                if (saveAs != null && !saveAs.isBlank()) {
                    if (!ReportFiles.REPORT_FILE.matcher(saveAs).matches()) {
                        throw new IllegalArgumentException("The file name must end in .rptdesign or .rpttemplate.");
                    }
                    // A bare name goes next to the open report, not into the folder of the daemon
                    String target = Path.of(currentPath).resolveSibling(saveAs).normalize().toString();
                    if (!force) ReportFiles.requireNothingLost(Path.of(target));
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
                } else {
                    if (!force) ReportFiles.requireNothingLost(Path.of(currentPath));
                    fileAtOpen = ReportFiles.writeReport(Path.of(currentPath), body.get("version"));
                }
                if (trusted) ReportTrust.remember(currentPath, fileAtOpen);
                savedXml = serializeDesignBytes();
                ex.getResponseHeaders().set("X-Save-Source", ReportRender.rememberSource(currentPath, savedXml));
                Map<String, Object> out = new LinkedHashMap<>();
                out.put("ok", true);
                out.put("path", currentPath);
                sendJson(ex, 200, out);
            }
            return true;
        }
        if ("POST".equals(method) && "/api/trust".equals(path)) {
            // From the page only: no tool of the AI leads here
            synchronized (LOCK) {
                requireOpen();
                requireReport(ex);
                ReportTrust.remember(currentPath, fileAtOpen);
                trusted = true;
            }
            sendJson(ex, 200, Map.of("ok", true));
            return true;
        }
        return false;
    }
}
