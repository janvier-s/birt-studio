package birtstudio;

import org.eclipse.birt.report.model.api.DataSourceHandle;
import org.eclipse.birt.report.model.api.DesignElementHandle;
import org.eclipse.birt.report.model.api.OdaDataSourceHandle;
import org.eclipse.birt.report.model.api.ReportDesignHandle;
import org.mozilla.javascript.ClassShutter;
import org.mozilla.javascript.Context;

import java.io.IOException;
import java.nio.charset.StandardCharsets;
import java.nio.file.Files;
import java.nio.file.Path;
import java.nio.file.StandardCopyOption;
import java.security.MessageDigest;
import java.util.ArrayList;
import java.util.HexFormat;
import java.util.LinkedHashMap;
import java.util.LinkedHashSet;
import java.util.List;
import java.util.Map;
import java.util.Set;
import java.util.regex.Matcher;
import java.util.regex.Pattern;

/**
 * The scripts of a report can use Java, and so do anything the user can. Until the user trusts a report, its scripts only
 * reach what a report needs: texts, numbers, dates and the elements of the page. What they try beyond that is refused
 * and noted, and becomes the question for the user. A trusted report is known by its path and its content: changed by
 * another program, it is asked about again.
 */
final class ReportTrust {
    /** Tools of a script that touch nothing outside the report */
    private static final Pattern HARMLESS = Pattern.compile(
        // Our own, in daemon/src/com/axelor: they open nothing
        "com\\.axelor\\.(report\\.tool\\.ImageTool|i18n\\.I18n)|"
            + "java\\.lang\\.(Object|String|StringBuilder|StringBuffer|Boolean|Character|Number|Byte|Short|Integer|Long|Float|Double|Math|Iterable|Comparable|CharSequence|\\w*Exception)"
            + "|java\\.math\\.\\w+"
            + "|java\\.sql\\.(Date|Time|Timestamp)"
            + "|java\\.text\\.\\w+"
            + "|java\\.time\\.[\\w.$]+"
            + "|java\\.util\\.(?!Scanner|Formatter|ServiceLoader|Timer|ResourceBundle|PropertyResourceBundle|ListResourceBundle)[\\w$]+"
            + "|com\\.ibm\\.icu\\.(text|util|math)\\.[\\w$]+");
    /** What BIRT itself hands to the scripts. Fine as an object it gives, refused to a script that asks for the class by name */
    private static final Pattern GIVEN = Pattern.compile(
        "org\\.eclipse\\.birt\\.report\\.engine\\.(javascript\\.JavascriptEngine\\$1|executor\\.ExecutionContext(\\$ReportObject)?|api\\.impl\\.(RunAndRender|GetParameterDefinition)Task|api\\.DefaultStatusHandler|script\\.internal\\.(instance\\.)?[\\w$]+)"
            + "|org\\.eclipse\\.birt\\.core\\.script\\.(Birt\\w+|ParameterAttribute)"
            + "|org\\.eclipse\\.birt\\.data\\.engine\\.script\\.[\\w$]+"
            + "|org\\.eclipse\\.birt\\.chart\\.internal\\.log\\.JavaUtilLoggerImpl");
    private static final Pattern MENTION = Pattern.compile("\\b(javax?(?:\\.[a-z_]\\w*)+\\.[A-Z]\\w*)");
    private static final Set<String> PLAIN_SOURCES = Set.of(
        "org.eclipse.birt.report.data.oda.jdbc", "org.eclipse.birt.report.data.oda.sampledb", "org.eclipse.birt.report.data.oda.xml",
        "org.eclipse.birt.report.data.oda.excel", "org.eclipse.datatools.enablement.oda.xml", "org.eclipse.datatools.connectivity.oda.flatfile");
    /** Options of a database address that run something at the connection */
    private static final Pattern ACTIVE_URL = Pattern.compile("(?i)\\bINIT\\s*=|RUNSCRIPT|jndi:|ldap:|rmi:|socketFactory|autoDeserialize|allowLoadLocalInfile|sslfactory|loggerFile");

    private ReportTrust() {}

    /** Watches one run. */
    static final class Guard implements ClassShutter {
        private final Set<String> refused = new LinkedHashSet<>();

        @Override
        public synchronized boolean visibleToScripts(String name) {
            String plain = name;
            while (plain.startsWith("[")) plain = plain.substring(1);
            if (plain.length() <= 1) return true;
            if (plain.startsWith("L") && plain.endsWith(";")) plain = plain.substring(1, plain.length() - 1);
            if (HARMLESS.matcher(plain).matches() || GIVEN.matcher(plain).matches() && !askedByName()) return true;
            if (exists(plain)) refused.add(plain);
            return false;
        }

        /** `Packages.a.b.C` or an import, and not an object that BIRT gave */
        private static boolean askedByName() {
            return StackWalker.getInstance().walk(frames -> frames.limit(12).anyMatch(f -> f.getClassName().startsWith("org.mozilla.javascript.NativeJavaPackage")));
        }

        /** Rhino asks about each word after an import too: only a real class counts */
        private static boolean exists(String name) {
            Context cx = Context.getCurrentContext();
            ClassLoader loader = cx == null ? null : cx.getApplicationClassLoader();
            try {
                Class.forName(name, false, loader == null ? ReportTrust.class.getClassLoader() : loader);
                return true;
            } catch (ClassNotFoundException | LinkageError e) {
                return false;
            }
        }

        synchronized List<String> refused() {
            return List.copyOf(refused);
        }
    }

    /** What the report brings that is not a script: Java classes and unusual connections. */
    static List<Map<String, Object>> parts(ReportDesignHandle design) {
        List<Map<String, Object>> found = new ArrayList<>();
        look(design, found);
        for (DesignElementHandle h : References.everything(design)) look(h, found);
        return found;
    }

    private static void look(DesignElementHandle h, List<Map<String, Object>> found) {
        String handler = text(h, "eventHandlerClass");
        if (!handler.isBlank()) add(found, "class", handler, h);
        if (!(h instanceof DataSourceHandle)) return;
        if (h instanceof OdaDataSourceHandle oda) {
            String kind = String.valueOf(oda.getExtensionID());
            if (!PLAIN_SOURCES.contains(kind)) add(found, "source", kind, h);
            String url = text(h, "odaURL");
            if (ACTIVE_URL.matcher(url).find()) add(found, "address", DataService.redactAddress(url), h);
        }
    }

    private static String text(DesignElementHandle h, String property) {
        if (h.getPropertyDefn(property) == null) return "";
        Object value = h.getProperty(property);
        return value == null ? "" : String.valueOf(value);
    }

    private static void add(List<Map<String, Object>> found, String kind, String name, DesignElementHandle h) {
        Map<String, Object> one = new LinkedHashMap<>();
        one.put("kind", kind);
        one.put("name", name);
        one.put("element", h.getName() == null ? "" : h.getName());
        if (!found.contains(one)) found.add(one);
    }

    /** The question for the user, or nothing. */
    static void require(List<Map<String, Object>> parts, Guard guard, byte[] xml) {
        List<String> refused = guard == null ? List.of() : guard.refused();
        if (parts.isEmpty() && refused.isEmpty()) return;
        List<Map<String, Object>> uses = new ArrayList<>(parts);
        Set<String> names = new LinkedHashSet<>(refused);
        // The first refusal stops a script: what its text names besides is shown too
        Matcher m = MENTION.matcher(new String(xml, StandardCharsets.UTF_8));
        while (m.find()) if (!HARMLESS.matcher(m.group(1)).matches()) names.add(m.group(1));
        for (String name : names) uses.add(Map.of("kind", "java", "name", name, "element", ""));
        throw new References.Question("REPORT_TRUST", "Not run: this report uses Java, which can act outside the report ("
            + String.join(", ", uses.stream().map(u -> String.valueOf(u.get("name"))).limit(6).toList())
            + "). The user must first trust it in BIRT Studio, with the Render button.", Map.of("uses", uses));
    }

    // The reports the user trusts: path -> SHA-256 of the file

    private static Path file() {
        String home = System.getenv("BIRT_STUDIO_HOME");
        return (home == null || home.isBlank() ? Path.of(System.getProperty("user.home"), ".birt-studio") : Path.of(home)).resolve("trusted-reports.json");
    }

    private static String hash(byte[] report) {
        try {
            return HexFormat.of().formatHex(MessageDigest.getInstance("SHA-256").digest(report));
        } catch (java.security.NoSuchAlgorithmException e) {
            throw new IllegalStateException(e);
        }
    }

    private static Map<String, Object> read() {
        try {
            return Json.parse(Files.readString(file())) instanceof Map<?, ?> m ? copy(m) : new LinkedHashMap<>();
        } catch (Exception e) {
            // None yet, or a damaged file: each report is asked about again
            return new LinkedHashMap<>();
        }
    }

    private static Map<String, Object> copy(Map<?, ?> m) {
        Map<String, Object> out = new LinkedHashMap<>();
        m.forEach((k, v) -> out.put(String.valueOf(k), v));
        return out;
    }

    static synchronized boolean isTrusted(String report, byte[] bytes) {
        try {
            return hash(bytes).equals(read().get(Path.of(report).toRealPath().toString()));
        } catch (IOException e) {
            return false;
        }
    }

    /** Trust only the bytes opened or saved, even if another program has replaced the file. */
    static synchronized void remember(String report, byte[] bytes) throws IOException {
        Map<String, Object> all = read();
        String path = Path.of(report).toRealPath().toString();
        all.remove(path);
        all.put(path, hash(bytes));
        while (all.size() > 500) all.remove(all.keySet().iterator().next());
        Files.createDirectories(file().getParent());
        Path fresh = Files.createTempFile(file().getParent(), "trusted-", ".tmp", LocalAccess.ownerOnly("rw-------"));
        try {
            Files.writeString(fresh, Json.stringify(all));
            Files.move(fresh, file(), StandardCopyOption.REPLACE_EXISTING, StandardCopyOption.ATOMIC_MOVE);
        } finally {
            Files.deleteIfExists(fresh);
        }
    }
}
