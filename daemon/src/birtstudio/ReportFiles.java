package birtstudio;

import static birtstudio.OpenReport.*;

import org.eclipse.birt.report.model.api.*;
import org.eclipse.birt.report.model.api.elements.structures.*;

import java.io.*;
import java.net.URL;
import java.nio.file.*;
import java.nio.file.attribute.BasicFileAttributes;
import java.util.*;
import java.util.regex.Pattern;

/** The report files on the disk: finding them, and saving without losing anything. */
final class ReportFiles {
    static final Pattern REPORT_FILE =
        Pattern.compile(".*\\.(rptdesign|rpttemplate)", Pattern.CASE_INSENSITIVE | Pattern.DOTALL);
    static final String DEFAULT_WORKSPACE_DIR = System.getProperty(
        "birt.workspace.dir",
        System.getenv().getOrDefault("BIRT_WORKSPACE_DIR", Path.of(System.getProperty("user.home"), "Documents").toString())
    );

    /**
     * The libraries of the report and where they are now, when it is about to be saved in another folder: a library is
     * linked by a path that starts at the report. One that is not found cannot be linked again, so nothing is saved.
     */
    static Map<IncludedLibrary, URL> librariesFor(Path target) throws IOException {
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
    static void relinkLibraries(Map<IncludedLibrary, URL> libraries, Path target, Map<IncludedLibrary, String> before) throws Exception {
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

    /** Saving must not erase what another program wrote, unless the user agreed. */
    static void requireNothingLost(Path target, Map<String, Object> body) throws IOException {
        boolean force = Boolean.TRUE.equals(body.get("force"));
        // Legacy API clients may explicitly force a write without an interactive confirmation.
        if (force && !body.containsKey("diskRevision")) return;
        if (!Files.isRegularFile(target)) return;
        BasicFileAttributes before = Files.readAttributes(target, BasicFileAttributes.class);
        byte[] disk = Files.readAllBytes(target);
        BasicFileAttributes after = Files.readAttributes(target, BasicFileAttributes.class);
        if (!Objects.equals(before.fileKey(), after.fileKey()) || before.size() != after.size()
            || !before.lastModifiedTime().equals(after.lastModifiedTime())) {
            throw new ExpressionService.Conflict("FILE_CHANGED", "Not saved: " + target + " changed while being read.",
                ReportTrust.hash(Files.readAllBytes(target)));
        }
        if (force && ReportTrust.hash(disk).equals(body.get("diskRevision"))) return;
        Path current = Path.of(currentPath);
        if (!Files.exists(current) || !Files.isSameFile(target, current)) {
            throw new ExpressionService.Conflict("FILE_EXISTS", "Not saved: " + target
                + " already exists. Choose another name, or send force: true to replace it.", ReportTrust.hash(disk));
        }
        if (!Arrays.equals(disk, fileAtOpen)) {
            throw new ExpressionService.Conflict("FILE_CHANGED", "Not saved: " + target
                + " changed on disk since it was opened. Send force: true to overwrite it, or open it again to load it (unsaved changes are lost).", ReportTrust.hash(disk));
        }
    }

    /** Follow existing links. A new report or a dangling link is replaced at the requested name. */
    private static Path destination(Path target) throws IOException {
        try {
            return target.toRealPath();
        } catch (NoSuchFileException missing) {
            return target.toAbsolutePath().getParent().toRealPath().resolve(target.getFileName());
        }
    }

    /** Not BIRT's own save, which writes its latest version in every file. */
    static byte[] writeReport(Path target, Map<String, Object> body) throws IOException {
        Object versionChoice = body.get("version");
        ReportVersion.SavePlan plan = fileVersion.prepareSave(
            serialize(currentDesign), versionChoice == null ? null : String.valueOf(versionChoice));
        byte[] bytes = plan.bytes;
        // A crash or a full disk must not truncate the user's report: write a sibling file, then move it into place.
        // Through a symlink: replace the file it points to, not the link itself.
        Path real = destination(target);
        Path tmp = Files.createTempFile(real.getParent(), ".birt-save-", ".tmp");
        try {
            Files.write(tmp, bytes);
            // Keep the file's own permissions when replacing it
            try {
                Files.setPosixFilePermissions(tmp, Files.getPosixFilePermissions(real));
            } catch (IOException | UnsupportedOperationException keepDefault) {
                // A new file, or a filesystem without POSIX permissions: the default permissions stand
            }
            // Staging large reports takes time. Recheck the approved bytes at the last possible moment.
            // Java cannot combine this check with the atomic rename against an unrelated writer.
            if (!destination(target).equals(real)) {
                throw new IOException("Not saved: the destination of " + target + " changed.");
            }
            requireNothingLost(target, body);
            try {
                Files.move(tmp, real, StandardCopyOption.REPLACE_EXISTING, StandardCopyOption.ATOMIC_MOVE);
            } catch (AtomicMoveNotSupportedException e) {
                Files.move(tmp, real, StandardCopyOption.REPLACE_EXISTING);
            }
            plan.commit();
        } finally {
            Files.deleteIfExists(tmp);
        }
        return bytes;
    }

    static Map<String, Object> listDesignFiles(String rootDir) throws IOException {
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
}
