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
        reportAction(ex, () -> {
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
        reportAction(ex, () -> {
            CommandStack cs = currentDesign.getCommandStack();
            if (cs.canUndo()) {
                cs.undo();
            } else if (!XML_UNDO.isEmpty()) {
                List<byte[]> redoChain = new ArrayList<>();
                int redone = 0;
                try {
                    redoChain.add(serializeDesignBytes());
                    // The steps furthest ahead are dropped when a big report has too many
                    long size = redoChain.get(0).length;
                    while (cs.canRedo() && size < MAX_XML_UNDO_BYTES) {
                        cs.redo();
                        redone++;
                        byte[] step = serializeDesignBytes();
                        redoChain.add(step);
                        size += step.length;
                    }
                    reloadFromXmlBytes(XML_UNDO.peek());
                } catch (Throwable failure) {
                    for (int i = 0; i < redone; i++) cs.undo();
                    if (failure instanceof Error err) throw err;
                    if (failure instanceof Exception e) throw e;
                    throw new RuntimeException(failure);
                }
                XML_UNDO.pop();
                for (int i = redoChain.size() - 1; i >= 0; i--) {
                    XML_REDO.push(redoChain.get(i));
                }
            }
            sendReport(ex);
        });
    }

    private static void redo(HttpExchange ex) throws Exception {
        reportAction(ex, () -> {
            CommandStack cs = currentDesign.getCommandStack();
            if (cs.canRedo()) {
                cs.redo();
            } else if (canRedoXml()) {
                byte[] prev = serializeDesignBytes();
                reloadFromXmlBytes(XML_REDO.peek());
                XML_REDO.pop();
                pushXmlUndo(prev);
            }
            sendReport(ex);
        });
    }

    private static void applyXml(HttpExchange ex) throws Exception {
        Map<String, Object> body = readJsonBody(ex);
        reportAction(ex, () -> {
            // Typed for a report that another client has closed since
            if (body.get("report") != null && !currentPath.equals(body.get("report"))) {
                throw new IllegalStateException("Another report is open now. The XML was not applied.");
            }
            // Compare and replace under the same lock. Older API callers omit the revision.
            if (body.containsKey("baseRevision") && !ReportTrust.hash(serializeDesignBytes()).equals(body.get("baseRevision"))) {
                throw new ExpressionService.Conflict("XML_CHANGED", "The report changed elsewhere. The XML was not applied.");
            }
            applyRawXml(String.valueOf(body.getOrDefault("xml", "")));
            sendReport(ex);
        });
    }

    private static void save(HttpExchange ex) throws Exception {
        Map<String, Object> body = readJsonBody(ex);
        String saveAs = body.get("path") != null ? String.valueOf(body.get("path")) : null;
        reportAction(ex, () -> {
            // Save As can rewrite library paths. Acknowledge the revision the page actually sent.
            String sourceRevision = null;
            if (saveAs != null && !saveAs.isBlank()) {
                sourceRevision = ReportTrust.hash(serializeDesignBytes());
                saveUnder(saveAs, body);
            } else {
                ReportFiles.requireNothingLost(Path.of(currentPath), body);
                fileAtOpen = ReportFiles.writeReport(Path.of(currentPath), body);
            }
            savedXml = serializeDesignBytes();
            if (trusted) ReportTrust.remember(currentPath, ReportTrust.trustMaterial(currentDesign, currentPath, fileAtOpen));
            ex.getResponseHeaders().set("X-Save-Source", ReportRender.rememberSource(currentPath, savedXml));
            sendJson(ex, 200, fields("ok", true, "path", currentPath,
                "revision", sourceRevision == null ? ReportTrust.hash(savedXml) : sourceRevision));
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
            fileAtOpen = ReportFiles.writeReport(Path.of(target), body);
        } catch (Throwable t) {
            // BIRT keeps the refused name: every later save would fail too
            currentDesign.setFileName(before);
            links.forEach(IncludedLibrary::setFileName);
            if (t instanceof Error err) throw err;
            if (t instanceof Exception e) throw e;
            throw new RuntimeException(t);
        }
        // The earlier texts hold the old links: going back to one would lose the libraries
        if (!links.isEmpty()) {
            currentDesign.getCommandStack().flush();
            XML_UNDO.clear();
            XML_REDO.clear();
        }
        currentPath = target;
    }

    private static void trust(HttpExchange ex) throws Exception {
        // From the page only: no tool of the AI leads here
        Map<String, Object> body = readJsonBody(ex);
        reportAction(ex, () -> {
            Object wantedPath = body.get("path");
            if (wantedPath != null && !String.valueOf(wantedPath).equals(currentPath)) {
                throw new ExpressionService.Conflict("REPORT_CHANGED", "Another report is open now.");
            }
            byte[] currentBytes = serializeDesignBytes();
            Object wantedRevision = body.get("revision");
            if (wantedRevision != null && !ReportTrust.hash(currentBytes).equals(String.valueOf(wantedRevision))) {
                throw new ExpressionService.Conflict("REPORT_CHANGED", "The report changed since trust was requested.");
            }
            // Persist trust on disk only when the approved in-memory report matches the opened/saved bytes
            if (Arrays.equals(currentBytes, savedXml)) {
                ReportTrust.remember(currentPath, ReportTrust.trustMaterial(currentDesign, currentPath, fileAtOpen));
            }
            trusted = true;
        });
        sendJson(ex, 200, Map.of("ok", true));
    }
}
