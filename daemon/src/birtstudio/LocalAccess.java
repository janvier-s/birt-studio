package birtstudio;

import com.sun.net.httpserver.HttpExchange;

import java.io.*;
import java.nio.charset.StandardCharsets;
import java.nio.file.*;
import java.util.*;
import java.util.regex.Pattern;

/** Who may call the daemon: only a program of this computer, with the key of this start. */
final class LocalAccess {
    private static final Pattern LOCAL_HOST =
        Pattern.compile("(localhost|127\\.0\\.0\\.1|\\[::1\\])(:\\d+)?", Pattern.CASE_INSENSITIVE);

    /** Only the bridge may give orders: it reads this key, new at each start, from a file of the user. */
    static String key;

    /** Windows has no such permissions, and refuses them: there, the folder of the user is already private. */
    static java.nio.file.attribute.FileAttribute<?>[] ownerOnly(String permissions) {
        if (!java.nio.file.FileSystems.getDefault().supportedFileAttributeViews().contains("posix")) return new java.nio.file.attribute.FileAttribute<?>[0];
        return new java.nio.file.attribute.FileAttribute<?>[] {
            java.nio.file.attribute.PosixFilePermissions.asFileAttribute(java.nio.file.attribute.PosixFilePermissions.fromString(permissions)) };
    }

    static String writeKey(int port) throws IOException {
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

    static boolean hasKey(HttpExchange ex) {
        String given = ex.getRequestHeaders().getFirst("X-Birt-Key");
        return given != null && java.security.MessageDigest.isEqual(
            given.getBytes(StandardCharsets.UTF_8), key.getBytes(StandardCharsets.UTF_8));
    }

    /**
     * Reports can run code, so no web page may call the daemon: the app goes through the bridge, which sends no Origin.
     * The Host check stops a domain pointed at this computer (DNS rebinding).
     */
    static boolean isLocalProgram(HttpExchange ex) {
        String host = ex.getRequestHeaders().getFirst("Host");
        String site = ex.getRequestHeaders().getFirst("Sec-Fetch-Site");
        return host != null && LOCAL_HOST.matcher(host).matches()
            && !ex.getRequestHeaders().containsKey("Origin")
            && (site == null || "none".equals(site));
    }
}
