package birtstudio;

import java.io.IOException;
import java.nio.file.Files;
import java.nio.file.Path;
import java.nio.file.attribute.BasicFileAttributes;
import java.util.Arrays;
import java.util.LinkedHashMap;
import java.util.Map;

/** Tells whether another program changed the open report. Asked every few seconds: the file is read only when its date or size moved. */
final class FileWatch {
    private static String seen = "";
    private static byte[] against;
    private static boolean changed;

    private FileWatch() {}

    /** `mark` changes with each new version of the file: the page asks once about each. */
    static Map<String, Object> state(String path, byte[] atOpen) {
        Map<String, Object> out = new LinkedHashMap<>();
        out.put("path", path);
        out.put("changed", false);
        if (path == null) return out;
        try {
            Path file = Path.of(path);
            BasicFileAttributes now = Files.readAttributes(file, BasicFileAttributes.class);
            String mark = now.lastModifiedTime().toMillis() + "-" + now.size();
            String key = path + " " + mark;
            if (!key.equals(seen) || against != atOpen) {
                changed = now.size() != atOpen.length || !Arrays.equals(Files.readAllBytes(file), atOpen);
                seen = key;
                against = atOpen;
            }
            out.put("changed", changed);
            out.put("mark", mark);
        } catch (IOException gone) {
            // Moved, deleted, or being replaced right now: saving writes it again, nothing is lost
            out.put("missing", true);
        }
        return out;
    }
}
