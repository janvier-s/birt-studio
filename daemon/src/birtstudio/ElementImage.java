package birtstudio;

import static birtstudio.Http.*;
import static birtstudio.OpenReport.*;

import com.sun.net.httpserver.HttpExchange;
import org.eclipse.birt.report.model.api.*;

import java.io.*;
import java.nio.file.*;
import java.util.*;

/** The picture of an image element, for the canvas. */
final class ElementImage {
    static void serveElementImage(HttpExchange ex, long id) throws IOException {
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
                    if (rel.length() >= 2 && ((rel.startsWith("\"") && rel.endsWith("\"")) || (rel.startsWith("'") && rel.endsWith("'")))) {
                        rel = rel.substring(1, rel.length() - 1);
                    }
                    Path reportDir = Path.of(currentPath).toAbsolutePath().normalize().getParent();
                    Path workspaceRoot = Path.of(ReportFiles.DEFAULT_WORKSPACE_DIR).toAbsolutePath().normalize();
                    Path candidate = Path.of(rel).isAbsolute()
                        ? Path.of(rel).toAbsolutePath().normalize()
                        : reportDir.resolve(rel).toAbsolutePath().normalize();
                    if (!Files.isRegularFile(candidate) && !Path.of(rel).isAbsolute()) {
                        candidate = workspaceRoot.resolve(rel).toAbsolutePath().normalize();
                    }
                    boolean allowed = candidate.startsWith(reportDir) || candidate.startsWith(workspaceRoot);
                    if (allowed && Files.isRegularFile(candidate)) {
                        Path real = candidate.toRealPath();
                        if (inside(real, reportDir) || inside(real, workspaceRoot)) {
                            try (InputStream input = Files.newInputStream(real, LinkOption.NOFOLLOW_LINKS)) {
                                data = input.readAllBytes();
                            }
                            mime = guessImageMime(candidate.getFileName().toString());
                        }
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

    private static boolean inside(Path file, Path root) {
        try {
            return file.startsWith(root.toRealPath());
        } catch (IOException unavailable) {
            return false;
        }
    }

    static String guessImageMime(String fileName) {
        String lower = fileName.toLowerCase(Locale.ROOT);
        if (lower.endsWith(".jpg") || lower.endsWith(".jpeg")) return "image/jpeg";
        if (lower.endsWith(".gif")) return "image/gif";
        if (lower.endsWith(".svg")) return "image/svg+xml";
        if (lower.endsWith(".webp")) return "image/webp";
        if (lower.endsWith(".bmp")) return "image/bmp";
        return "image/png";
    }
}
