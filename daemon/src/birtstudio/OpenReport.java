package birtstudio;

import com.sun.net.httpserver.HttpExchange;
import org.eclipse.birt.report.model.api.*;

import java.io.*;
import java.net.URLDecoder;
import java.nio.charset.StandardCharsets;
import java.nio.file.*;
import java.util.*;

/** The report that is open, with its state since the last save. Use it while holding LOCK. */
final class OpenReport {
    static ReportDesignHandle currentDesign;
    static String currentPath;
    static boolean explicitlyClosed;
    /** Held by every read or change of the open report. */
    static final Object LOCK = new Object();
    static final Deque<byte[]> XML_UNDO = new ArrayDeque<>();
    static final Deque<byte[]> XML_REDO = new ArrayDeque<>();
    private static final int MAX_XML_UNDO = 20;
    /** Content at the last open or save. BIRT's own needsSave() is reset by every serialization. */
    static byte[] savedXml = new byte[0];
    static ReportVersion fileVersion;
    /** The user trusts the open report: its scripts may use Java */
    static boolean trusted;
    /** The file itself at the last open or save: Eclipse or git may have changed it since. */
    static byte[] fileAtOpen = new byte[0];

    static void requireOpen() {
        if (currentDesign == null) {
            throw new IllegalStateException("No report open. Call POST /api/open first.");
        }
    }

    /**
     * Two tabs on two reports: a write, undo or save meant for another report must change nothing. The page may send
     * the absolute path of the report it means in X-Birt-Report (URL-encoded); a mismatch with the open report is a
     * 409 REPORT_CHANGED. No header keeps today's behaviour. Call while holding LOCK, after requireOpen.
     */
    static void requireReport(HttpExchange ex) {
        String wanted = ex.getRequestHeaders().getFirst("X-Birt-Report");
        if (wanted == null) return;
        if (!URLDecoder.decode(wanted, StandardCharsets.UTF_8).equals(currentPath)) {
            throw new ExpressionService.Conflict("REPORT_CHANGED", "This change was meant for another report, which is no longer open.");
        }
    }

    static void openFile(String path) throws Exception {
        Path p = Path.of(path).toAbsolutePath().normalize();
        if (!Files.isRegularFile(p)) {
            throw new FileNotFoundException("Report not found: " + p);
        }
        if (p.toString().toLowerCase(Locale.ROOT).endsWith(".rptlibrary")) {
            throw new ExpressionService.Conflict("LIBRARY", "This is a library, not a report. Open a report that uses it instead: " + p);
        }
        byte[] file = Files.readAllBytes(p);
        ReportDesignHandle opened = readDesign(p.toString(), file);
        // Writing a report changes the version BIRT gives: read it first
        ReportVersion version;
        byte[] initial;
        try {
            String original = opened.getModule().getVersionManager().getVersion();
            opened.setFileName(p.toString());
            byte[] xml = serialize(opened);
            version = new ReportVersion(original, xml);
            initial = version.apply(xml);
            if (currentDesign != null) currentDesign.close();
        } catch (Exception failure) {
            opened.close();
            throw failure;
        }
        currentDesign = opened;
        explicitlyClosed = false;
        fileVersion = version;
        fileAtOpen = file;
        currentPath = p.toString();
        trusted = ReportTrust.isTrusted(currentPath, file);
        XML_UNDO.clear();
        XML_REDO.clear();
        savedXml = initial;
    }

    /** Reads the same bytes used for trust and change checks. A mistake in it is told with its element and its line. */
    private static ReportDesignHandle readDesign(String path, byte[] xml) throws Exception {
        try {
            return Engines.session.openDesign(path, new ByteArrayInputStream(xml));
        } catch (DesignFileException e) {
            throw RenderProblems.explained(e, List.of(), xml);
        }
    }

    static void reloadFromXmlBytes(byte[] bytes) throws Exception {
        ReportDesignHandle reloaded = readDesign(currentPath, bytes);
        reloaded.setFileName(currentPath);
        if (currentDesign != null) currentDesign.close();
        currentDesign = reloaded;
    }

    /** Undoing typed XML loads a report without edits: any edit since then would be lost by redoing it. */
    static boolean canRedoXml() {
        CommandStack cs = currentDesign.getCommandStack();
        return !XML_REDO.isEmpty() && !cs.canUndo() && !cs.canRedo();
    }

    static void applyRawXml(String xml) throws Exception {
        byte[] prev = serializeDesignBytes();
        reloadFromXmlBytes(xml.getBytes(StandardCharsets.UTF_8));
        XML_UNDO.push(prev);
        while (XML_UNDO.size() > MAX_XML_UNDO) XML_UNDO.removeLast();
        XML_REDO.clear();
    }

    static byte[] serializeDesignBytes() throws IOException {
        return fileVersion.apply(serialize(currentDesign));
    }

    static byte[] serialize(ReportDesignHandle design) throws IOException {
        ByteArrayOutputStream baos = new ByteArrayOutputStream(32768);
        design.serialize(baos);
        return baos.toByteArray();
    }

    static DesignElementHandle findElement(long id) {
        if (id == currentDesign.getID()) return currentDesign;
        DesignElementHandle h = currentDesign.getElementByID(id);
        if (h == null) throw new IllegalArgumentException("Element ID not found: " + id);
        return h;
    }
}
