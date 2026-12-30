package birtstudio;

import org.eclipse.birt.report.model.api.DataSetHandle;
import org.eclipse.birt.report.model.api.DataSourceHandle;
import org.eclipse.birt.report.model.api.DesignElementHandle;
import org.eclipse.birt.report.model.api.ExtendedItemHandle;
import org.eclipse.birt.report.model.api.IncludeScriptHandle;
import org.eclipse.birt.report.model.api.LibraryHandle;
import org.eclipse.birt.report.model.api.ModuleHandle;
import org.eclipse.birt.report.model.api.OdaDataSourceHandle;
import org.eclipse.birt.report.model.api.ReportDesignHandle;
import org.eclipse.birt.report.model.api.ScriptLibHandle;
import org.eclipse.birt.report.model.util.ContentIterator;
import org.mozilla.javascript.ClassShutter;
import org.mozilla.javascript.Context;

import java.io.ByteArrayOutputStream;
import java.io.IOException;
import java.io.StringReader;
import java.nio.charset.StandardCharsets;
import java.nio.file.Files;
import java.nio.file.Path;
import java.nio.file.StandardCopyOption;
import java.security.MessageDigest;
import java.util.ArrayList;
import java.util.HexFormat;
import java.util.Iterator;
import java.util.LinkedHashMap;
import java.util.LinkedHashSet;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.Set;
import java.util.TreeMap;
import java.util.regex.Matcher;
import java.util.regex.Pattern;

/**
 * The scripts of a report can use Java, and so do anything the user can. Until the user trusts a report, its scripts only
 * reach what a report needs: texts, numbers, dates and the elements of the page. What they try beyond that is refused
 * and noted, and becomes the question for the user. A trusted report is known by its path and its content (including
 * companion libraries, scripts and JARs): changed by another program, it is asked about again.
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
    /**
     * What BIRT itself hands to the scripts. Fine as an object it gives, refused to a script that asks for the class by name.
     * Excludes DataSourceInstance so untrusted scripts cannot read saved odaPassword or mutate odaURL/odaJndiName.
     */
    private static final Pattern GIVEN = Pattern.compile(
        "org\\.eclipse\\.birt\\.report\\.engine\\.(javascript\\.JavascriptEngine\\$1|executor\\.ExecutionContext(\\$ReportObject)?|api\\.impl\\.(RunAndRender|GetParameterDefinition)Task|api\\.DefaultStatusHandler|script\\.internal\\.(instance\\.(?!.*DataSourceInstance\\b))?[\\w$]+)"
            + "|org\\.eclipse\\.birt\\.core\\.script\\.(Birt\\w+|ParameterAttribute)"
            + "|org\\.eclipse\\.birt\\.data\\.engine\\.script\\.(?!JSDataSources\\b)[\\w$]+"
            + "|org\\.eclipse\\.birt\\.chart\\.internal\\.log\\.JavaUtilLoggerImpl");
    /** Data source script accessing `this`, extension properties, or dynamic eval can mutate odaURL/odaJndiName or read saved odaPassword. */
    private static final Pattern SOURCE_SCRIPT_TOUCH = Pattern.compile(
        "\\b(?:this|extensionProperties|setExtensionProperty|getExtensionProperty|getAllExtensionProperties|dataSources|eval|Function|globalThis|odaURL|odaPassword|odaJndiName|odaDriverClass)\\b");
    private static final Pattern MENTION = Pattern.compile("\\b(javax?(?:\\.[a-z_]\\w*)+\\.[A-Z]\\w*)");
    private static final Set<String> PLAIN_SOURCES = Set.of(
        "org.eclipse.birt.report.data.oda.jdbc", "org.eclipse.birt.report.data.oda.sampledb", "org.eclipse.birt.report.data.oda.xml",
        "org.eclipse.birt.report.data.oda.excel", "org.eclipse.datatools.enablement.oda.xml", "org.eclipse.datatools.connectivity.oda.flatfile");
    private static final Set<String> FILE_SOURCES = Set.of(
        "org.eclipse.birt.report.data.oda.xml", "org.eclipse.datatools.enablement.oda.xml",
        "org.eclipse.birt.report.data.oda.excel", "org.eclipse.datatools.connectivity.oda.flatfile");
    private static final List<String> FILE_PROPS = List.of("FILELIST", "URI", "HOME");
    /** Options of a database address that run code, load classes, or touch local files at connection time. */
    private static final Pattern ACTIVE_URL = Pattern.compile(
        "(?i)\\bINIT\\s*=|RUNSCRIPT|jndi:|ldap:|rmi:|socketFactory|autoDeserialize|allowLoadLocalInfile|sslfactory|loggerFile"
            + "|authenticationPluginClassName|sslpasswordcallback|sslhostnameverifier|xmlFactoryFactory|sslcert|sslkey|sslrootcert|pgpassfile"
            + "|restoreFrom|createFrom|rollForwardRecoveryFrom|logDevice|traceFile|traceDirectory");
    private static final List<String> KNOWN_DRIVER_PREFIXES = List.of(
        "org.apache.derby.", "org.postgresql.", "com.mysql.", "org.mariadb.", "org.sqlite.",
        "org.h2.", "oracle.jdbc.", "com.microsoft.sqlserver.", "com.ibm.db2.", "org.hsqldb.",
        "org.eclipse.birt.report.data.oda.sampledb.");
    private static final Pattern CLASS_NAME = Pattern.compile("^[A-Za-z_$][\\w$]*(?:\\.[A-Za-z_$][\\w$]*)*$");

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
        static boolean exists(String name) {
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

    /** What the report (and its included libraries) brings that is not a script: Java classes, JARs, and unusual connections. */
    static List<Map<String, Object>> parts(ReportDesignHandle design) {
        return parts(design, false);
    }

    static List<Map<String, Object>> parts(ReportDesignHandle design, boolean chosenConnection) {
        List<Map<String, Object>> found = new ArrayList<>();
        Path reportDir = ReportResources.reportDir(design.getFileName());
        Set<String> usedSources = usedDataSourceNames(design);
        List<ModuleHandle> modules = allModules(design);
        for (ModuleHandle module : modules) {
            checkModuleResources(module, reportDir, found);
            look(module, reportDir, chosenConnection, usedSources, found);
            List<DesignElementHandle> elements = module instanceof ReportDesignHandle r ? References.everything(r) : elementsOf(module);
            for (DesignElementHandle h : elements) {
                if (h.getElement() == module.getElement()) continue;
                look(h, reportDir, chosenConnection, usedSources, found);
            }
        }
        return found;
    }

    private static List<ModuleHandle> allModules(ReportDesignHandle design) {
        List<ModuleHandle> out = new ArrayList<>();
        out.add(design);
        for (Object o : design.getAllLibraries()) {
            if (o instanceof LibraryHandle lib) out.add(lib);
        }
        return out;
    }

    private static List<DesignElementHandle> elementsOf(ModuleHandle module) {
        List<DesignElementHandle> out = new ArrayList<>();
        new ContentIterator(module.getModule(), module.getModule()).forEachRemaining(e -> out.add(e.getHandle(module.getModule())));
        return out;
    }

    private static Set<String> usedDataSourceNames(ReportDesignHandle design) {
        Set<String> used = new LinkedHashSet<>();
        for (Object o : design.getAllDataSets()) {
            if (o instanceof DataSetHandle ds && ds.getDataSourceName() != null) used.add(ds.getDataSourceName());
        }
        for (Object o : design.getAllLibraries()) {
            if (!(o instanceof LibraryHandle lib)) continue;
            for (Object dsObj : lib.getAllDataSets()) {
                if (dsObj instanceof DataSetHandle ds && ds.getDataSourceName() != null) used.add(ds.getDataSourceName());
            }
        }
        return used;
    }

    private static void checkModuleResources(ModuleHandle module, Path reportDir, List<Map<String, Object>> found) {
        for (Iterator<?> it = module.scriptLibsIterator(); it != null && it.hasNext();) {
            if (it.next() instanceof ScriptLibHandle jar && jar.getName() != null && !jar.getName().isBlank()) {
                add(found, "class", jar.getName(), module);
            }
        }
        for (Iterator<?> it = module.includeScriptsIterator(); it != null && it.hasNext();) {
            if (it.next() instanceof IncludeScriptHandle inc && inc.getFileName() != null && !inc.getFileName().isBlank()) {
                if (reportDir != null && !ReportResources.isInsideDir(reportDir, inc.getFileName())) {
                    add(found, "source", inc.getFileName(), module);
                }
            }
        }
    }

    private static void look(DesignElementHandle h, Path reportDir, boolean chosenConnection, Set<String> usedSources, List<Map<String, Object>> found) {
        String handler = text(h, "eventHandlerClass");
        if (!handler.isBlank()) add(found, "class", handler, h);
        if (h instanceof ExtendedItemHandle chart && chart.getPropertyDefn("xmlRepresentation") != null) {
            checkChartScripts(chart, found);
        }
        if (!(h instanceof DataSourceHandle)) return;
        if (h instanceof OdaDataSourceHandle oda) {
            String kind = String.valueOf(oda.getExtensionID());
            if (!PLAIN_SOURCES.contains(kind)) add(found, "source", kind, h);
            for (String scriptProp : List.of("beforeOpen", "afterOpen", "beforeClose", "afterClose")) {
                String script = text(h, scriptProp);
                if (!script.isBlank() && SOURCE_SCRIPT_TOUCH.matcher(script).find()) add(found, "source", scriptProp, h);
            }
            boolean used = h.getName() != null && usedSources.contains(h.getName());
            if (DataService.JDBC.equals(kind) && !chosenConnection) {
                String jndi = text(h, "odaJndiName");
                if (!jndi.isBlank()) add(found, "address", "jndi:" + jndi, h);
                if (oda.getPropertyBinding("odaJndiName") != null) add(found, "address", "jndi:calculated", h);
                String url = text(h, "odaURL");
                if (ACTIVE_URL.matcher(url).find() || isDiskDerby(url)) add(found, "address", DataService.redactAddress(url), h);
                if (used) {
                    if (oda.getPropertyBinding("odaURL") != null) add(found, "address", "calculated:odaURL", h);
                    if (oda.getPropertyBinding("odaDriverClass") != null) add(found, "class", "calculated:odaDriverClass", h);
                    String driver = text(h, "odaDriverClass").trim();
                    if (!driver.isEmpty() && !isKnownDriver(driver)) add(found, "class", driver, h);
                }
            }
            if (FILE_SOURCES.contains(kind)) {
                for (String prop : FILE_PROPS) {
                    if (oda.getPropertyBinding(prop) != null) add(found, "address", "calculated:" + prop, h);
                    String raw = text(h, prop);
                    if (raw.isBlank()) continue;
                    String[] parts = "FILELIST".equals(prop) ? raw.split(";") : new String[] { raw };
                    for (String part : parts) {
                        String entry = part.trim();
                        if (!entry.isEmpty() && reportDir != null && !ReportResources.isInsideDir(reportDir, entry)) {
                            add(found, "address", entry, h);
                        }
                    }
                }
            }
        }
    }

    /** BIRT Chart `<Script>` containing a Java class name invokes Class.forName / IChartEventHandler directly, bypassing Rhino. */
    private static void checkChartScripts(ExtendedItemHandle chart, List<Map<String, Object>> found) {
        Object xml = chart.getProperty("xmlRepresentation");
        if (xml == null) return;
        String raw = String.valueOf(xml).strip();
        if (raw.isEmpty()) return;
        try {
            javax.xml.parsers.DocumentBuilder builder = JsRenames.safeXml().newDocumentBuilder();
            builder.setErrorHandler(null);
            org.w3c.dom.Document doc = builder.parse(new org.xml.sax.InputSource(new StringReader(raw)));
            org.w3c.dom.NodeList scripts = doc.getElementsByTagName("Script");
            for (int i = 0; i < scripts.getLength(); i++) {
                String body = scripts.item(i).getTextContent();
                if (body == null) continue;
                String trimmed = body.trim();
                if (trimmed.isEmpty()) continue;
                if (CLASS_NAME.matcher(trimmed).matches() && (trimmed.contains(".") || Guard.exists(trimmed))) {
                    add(found, "class", trimmed, chart);
                }
            }
        } catch (Exception ignored) {
            // Invalid chart XML will fail cleanly in BIRT without loading handlers
        }
    }

    private static boolean isDiskDerby(String url) {
        String lower = url == null ? "" : url.trim().toLowerCase(Locale.ROOT);
        return lower.startsWith("jdbc:derby:") && !lower.startsWith("jdbc:derby:memory:");
    }

    private static boolean isKnownDriver(String driver) {
        for (String prefix : KNOWN_DRIVER_PREFIXES) {
            if (driver.startsWith(prefix)) return true;
        }
        return false;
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
        require(parts, guard, xml, List.of());
    }

    static void require(List<Map<String, Object>> parts, Guard guard, byte[] xml, List<byte[]> companions) {
        List<String> refused = guard == null ? List.of() : guard.refused();
        if (parts.isEmpty() && refused.isEmpty()) return;
        List<Map<String, Object>> uses = new ArrayList<>(parts);
        Set<String> names = new LinkedHashSet<>(refused);
        // The first refusal stops a script: what its text (and companion libraries/scripts) names besides is shown too
        collectMentions(xml, names);
        for (byte[] extra : companions) collectMentions(extra, names);
        for (String name : names) uses.add(Map.of("kind", "java", "name", name, "element", ""));
        throw new References.Question("REPORT_TRUST", "Not run: this report uses Java, which can act outside the report ("
            + String.join(", ", uses.stream().map(u -> String.valueOf(u.get("name"))).limit(6).toList())
            + "). The user must first trust it in BIRT Studio, with the Render button.", Map.of("uses", uses));
    }

    private static void collectMentions(byte[] bytes, Set<String> names) {
        if (bytes == null || bytes.length == 0) return;
        Matcher m = MENTION.matcher(new String(bytes, StandardCharsets.UTF_8));
        while (m.find()) if (!HARMLESS.matcher(m.group(1)).matches()) names.add(m.group(1));
    }

    /** Text bytes of companion libraries and scripts, for trust prompts. */
    static List<byte[]> companionTexts(ReportDesignHandle design, String reportPath) {
        List<byte[]> out = new ArrayList<>();
        if (design == null) return out;
        Path reportDir = ReportResources.reportDir(reportPath);
        for (ModuleHandle module : allModules(design)) {
            if (module instanceof LibraryHandle lib) {
                byte[] bytes = readFile(lib.getFileName(), reportDir);
                if (bytes != null) out.add(bytes);
            }
            for (Iterator<?> it = module.includeScriptsIterator(); it != null && it.hasNext();) {
                if (it.next() instanceof IncludeScriptHandle inc) {
                    byte[] bytes = readFile(inc.getFileName(), ReportResources.reportDir(module.getFileName()) != null ? ReportResources.reportDir(module.getFileName()) : reportDir);
                    if (bytes != null) out.add(bytes);
                }
            }
        }
        return out;
    }

    /**
     * Bytes hashed for trust persistence: plain `reportBytes` when there are no companion dependencies,
     * or a deterministic manifest covering the report plus every included library, script, and JAR.
     */
    static byte[] trustMaterial(ReportDesignHandle design, String reportPath, byte[] reportBytes) {
        if (design == null) return reportBytes;
        Path reportDir = ReportResources.reportDir(reportPath);
        TreeMap<String, String> deps = new TreeMap<>();
        for (ModuleHandle module : allModules(design)) {
            Path base = ReportResources.reportDir(module.getFileName());
            if (base == null) base = reportDir;
            if (module instanceof LibraryHandle lib) {
                recordDep(deps, "lib", lib.getFileName(), reportDir);
            }
            for (Iterator<?> it = module.includeScriptsIterator(); it != null && it.hasNext();) {
                if (it.next() instanceof IncludeScriptHandle inc && inc.getFileName() != null) {
                    recordDep(deps, "script", inc.getFileName(), base);
                }
            }
            for (Iterator<?> it = module.scriptLibsIterator(); it != null && it.hasNext();) {
                if (it.next() instanceof ScriptLibHandle jar && jar.getName() != null) {
                    recordDep(deps, "jar", jar.getName(), base);
                }
            }
        }
        if (deps.isEmpty()) return reportBytes;
        ByteArrayOutputStream manifest = new ByteArrayOutputStream();
        try {
            manifest.write(("report:" + hash(reportBytes) + "\n").getBytes(StandardCharsets.UTF_8));
            for (Map.Entry<String, String> e : deps.entrySet()) {
                manifest.write((e.getKey() + "=" + e.getValue() + "\n").getBytes(StandardCharsets.UTF_8));
            }
        } catch (IOException never) {
            throw new IllegalStateException(never);
        }
        return manifest.toByteArray();
    }

    private static void recordDep(TreeMap<String, String> deps, String kind, String name, Path base) {
        if (name == null || name.isBlank()) return;
        Path file = resolveExisting(name, base);
        if (file != null) {
            try {
                Path real = file.toRealPath();
                deps.put(kind + ":" + real, hash(Files.readAllBytes(real)));
                return;
            } catch (IOException ignored) {}
        }
        deps.put(kind + ":" + name, "MISSING");
    }

    private static byte[] readFile(String name, Path base) {
        Path file = resolveExisting(name, base);
        if (file == null) return null;
        try {
            return Files.readAllBytes(file);
        } catch (IOException e) {
            return null;
        }
    }

    private static Path resolveExisting(String name, Path base) {
        if (name == null || name.isBlank()) return null;
        try {
            Path p = Path.of(name.trim());
            Path resolved = p.isAbsolute() || base == null ? p : base.resolve(p);
            resolved = resolved.toAbsolutePath().normalize();
            return Files.isRegularFile(resolved) ? resolved : null;
        } catch (Exception e) {
            return null;
        }
    }

    // The reports the user trusts: path -> SHA-256 of the file (or manifest with companion files)

    private static Path file() {
        String home = System.getenv("BIRT_STUDIO_HOME");
        return (home == null || home.isBlank() ? Path.of(System.getProperty("user.home"), ".birt-studio") : Path.of(home)).resolve("trusted-reports.json");
    }

    static String hash(byte[] report) {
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
