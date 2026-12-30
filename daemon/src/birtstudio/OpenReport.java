package birtstudio;

import com.sun.net.httpserver.HttpExchange;
import org.eclipse.birt.report.model.api.*;
import org.eclipse.birt.report.model.api.activity.ActivityStackEvent;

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
    private static final int MAX_XML_UNDO = 100;
    /** Each step is a whole copy of the report: a big one keeps fewer of them. */
    static final long MAX_XML_UNDO_BYTES = 20_000_000;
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
        trusted = ReportTrust.isTrusted(currentPath, ReportTrust.trustMaterial(currentDesign, currentPath, file));
        XML_UNDO.clear();
        XML_REDO.clear();
        watchEdits(currentDesign);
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
        replaceDesign(readDesign(currentPath, bytes));
    }

    private static void replaceDesign(ReportDesignHandle reloaded) throws Exception {
        reloaded.setFileName(currentPath);
        if (currentDesign != null) currentDesign.close();
        currentDesign = reloaded;
        watchEdits(currentDesign);
    }

    /** Any committed GUI edit branches history and drops abandoned XML redo snapshots immediately. */
    private static void watchEdits(ReportDesignHandle design) {
        design.getCommandStack().addListener(event -> {
            if (event.getAction() == ActivityStackEvent.DONE) XML_REDO.clear();
        });
    }

    static void pushXmlUndo(byte[] snapshot) {
        XML_UNDO.push(snapshot);
        long size = 0;
        for (byte[] step : XML_UNDO) size += step.length;
        while (XML_UNDO.size() > MAX_XML_UNDO || size > MAX_XML_UNDO_BYTES && XML_UNDO.size() > 1) {
            size -= XML_UNDO.removeLast().length;
        }
    }

    /** Undoing typed XML loads a report without edits: any edit since then would be lost by redoing it. */
    static boolean canRedoXml() {
        CommandStack cs = currentDesign.getCommandStack();
        return !XML_REDO.isEmpty() && !cs.canUndo() && !cs.canRedo();
    }

    static void applyRawXml(String xml) throws Exception {
        // Read first: a mistake in the text must cost nothing and change nothing
        ReportDesignHandle next = readDesign(currentPath, xml.getBytes(StandardCharsets.UTF_8));
        CommandStack cs = currentDesign.getCommandStack();
        // The latest first, as they are undone
        List<byte[]> steps = new ArrayList<>();
        int undone = 0;
        try {
            byte[] now = serializeDesignBytes();
            steps.add(now);
            long size = now.length;
            while (cs.canUndo() && steps.size() < MAX_XML_UNDO && size < MAX_XML_UNDO_BYTES) {
                cs.undo();
                undone++;
                byte[] step = serializeDesignBytes();
                steps.add(step);
                size += step.length;
            }
        } catch (Throwable failure) {
            for (int i = 0; i < undone; i++) cs.redo();
            next.close();
            if (failure instanceof Error err) throw err;
            if (failure instanceof Exception e) throw e;
            throw new RuntimeException(failure);
        }
        // Older texts cannot be reached past edits that were left out
        if (cs.canUndo()) XML_UNDO.clear();
        replaceDesign(next);
        // Raw XML can introduce untrusted scripts, handlers, or data sources: require re-verification
        trusted = false;
        for (int i = steps.size() - 1; i >= 0; i--) pushXmlUndo(steps.get(i));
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
