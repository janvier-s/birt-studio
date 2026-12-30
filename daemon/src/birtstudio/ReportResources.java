package birtstudio;

import org.eclipse.birt.report.model.api.IResourceLocator;
import org.eclipse.birt.report.model.api.ModuleHandle;
import org.eclipse.birt.report.model.api.ModuleOption;

import java.io.IOException;
import java.net.URI;
import java.net.URL;
import java.nio.file.Files;
import java.nio.file.InvalidPathException;
import java.nio.file.Path;
import java.util.Locale;
import java.util.Map;
import java.util.regex.Pattern;

/**
 * Confines resource resolution for untrusted reports to regular files inside the report's own folder,
 * blocking remote URLs, path traversal, symlinks escaping the folder, and JAR loading.
 */
final class ReportResources {
    /** Any URI scheme of 2+ letters (excludes single-letter Windows drive prefixes such as C:\). */
    private static final Pattern SCHEME = Pattern.compile("^[A-Za-z][A-Za-z0-9+.-]+:");

    private ReportResources() {}

    static Path reportDir(String reportPath) {
        if (reportPath == null || reportPath.isBlank()) return null;
        Path dir = Path.of(reportPath).toAbsolutePath().normalize().getParent();
        if (dir == null) return null;
        try {
            return dir.toRealPath();
        } catch (IOException e) {
            return dir;
        }
    }

    /** True when `raw` is a local path (or file: URI) that resolves inside `reportDir`. */
    static boolean isInsideDir(Path reportDir, String raw) {
        if (reportDir == null || raw == null || raw.isBlank()) return false;
        Path resolved = resolveCandidate(reportDir, reportDir, raw);
        if (resolved == null) return false;
        Path real = canonical(resolved);
        return real != null && real.startsWith(reportDir);
    }

    static Path resolveInside(Path reportDir, Path baseDir, String raw) {
        if (reportDir == null || raw == null || raw.isBlank()) return null;
        Path candidate = resolveCandidate(reportDir, baseDir == null ? reportDir : baseDir, raw);
        if (candidate == null || !Files.isRegularFile(candidate)) return null;
        try {
            Path real = candidate.toRealPath();
            return real.startsWith(reportDir) ? real : null;
        } catch (IOException e) {
            return null;
        }
    }

    /** Resource locator for untrusted runs: no JARs, no remote schemes, no files outside the report's folder. */
    static IResourceLocator confined(String reportPath) {
        Path root = reportDir(reportPath);
        return new IResourceLocator() {
            @Override
            public URL findResource(ModuleHandle moduleHandle, String fileName, int type) {
                return findResource(moduleHandle, fileName, type, null);
            }

            @Override
            public URL findResource(ModuleHandle moduleHandle, String fileName, int type, Map appContext) {
                if (type == IResourceLocator.JAR_FILE || root == null || fileName == null || fileName.isBlank()) return null;
                Path base = moduleDir(moduleHandle, root);
                Path found = resolveInside(root, base, fileName);
                if (found == null && base != null && !base.equals(root)) found = resolveInside(root, root, fileName);
                // Libraries in sibling/parent folders (e.g. ../lib.rptlibrary) are inspected by ReportTrust.parts and hashed in trustMaterial
                if (found == null && type == IResourceLocator.LIBRARY && fileName.trim().toLowerCase(Locale.ROOT).endsWith(".rptlibrary")) {
                    Path candidate = resolveCandidate(root, base == null ? root : base, fileName);
                    if (candidate != null && Files.isRegularFile(candidate)) {
                        try {
                            Path real = candidate.toRealPath();
                            if (real.toString().toLowerCase(Locale.ROOT).endsWith(".rptlibrary")) found = real;
                        } catch (IOException ignored) {}
                    }
                }
                if (found == null) return null;
                try {
                    return found.toUri().toURL();
                } catch (Exception e) {
                    return null;
                }
            }
        };
    }

    static ModuleOption options(String reportPath, boolean untrusted) {
        if (!untrusted) return null;
        ModuleOption option = new ModuleOption();
        option.setResourceLocator(confined(reportPath));
        return option;
    }

    private static Path moduleDir(ModuleHandle module, Path fallback) {
        if (module == null || module.getFileName() == null || module.getFileName().isBlank()) return fallback;
        Path dir = reportDir(module.getFileName());
        return dir != null && dir.startsWith(fallback) ? dir : fallback;
    }

    private static Path resolveCandidate(Path reportDir, Path baseDir, String raw) {
        String s = raw.trim();
        if (s.isEmpty()) return null;
        if (s.toLowerCase(Locale.ROOT).startsWith("file:")) {
            try {
                return Path.of(URI.create(s)).toAbsolutePath().normalize();
            } catch (Exception e) {
                return null;
            }
        }
        if (SCHEME.matcher(s).find()) return null;
        try {
            Path p = Path.of(s);
            return (p.isAbsolute() ? p : baseDir.resolve(p)).toAbsolutePath().normalize();
        } catch (InvalidPathException e) {
            return null;
        }
    }

    private static Path canonical(Path p) {
        try {
            if (Files.exists(p)) return p.toRealPath();
        } catch (IOException ignored) {}
        // Non-existent path: resolve the deepest existing ancestor so symlinks cannot escape
        Path cur = p.toAbsolutePath().normalize();
        Path suffix = null;
        while (cur != null && !Files.exists(cur)) {
            Path name = cur.getFileName();
            if (name != null) suffix = suffix == null ? name : name.resolve(suffix);
            cur = cur.getParent();
        }
        if (cur == null) return p.toAbsolutePath().normalize();
        try {
            Path realBase = cur.toRealPath();
            return suffix == null ? realBase : realBase.resolve(suffix).normalize();
        } catch (IOException e) {
            return p.toAbsolutePath().normalize();
        }
    }
}
