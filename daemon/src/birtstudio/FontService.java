package birtstudio;

import org.eclipse.birt.report.engine.api.EngineConfig;
import org.openpdf.text.Font;
import org.openpdf.text.FontFactory;
import org.openpdf.text.FontFactoryImp;
import org.openpdf.text.pdf.BaseFont;

import java.io.IOException;
import java.nio.charset.StandardCharsets;
import java.nio.file.Files;
import java.nio.file.Path;
import java.util.*;
import java.util.concurrent.CompletableFuture;
import java.util.regex.Matcher;
import java.util.regex.Pattern;
import java.util.stream.Stream;

/**
 * The fonts of this computer, for the PDF. BIRT's own fontsConfig.xml only lists Windows and X11 folders: on a Mac
 * it finds no font at all and prints everything in Times.
 */
final class FontService {
    private FontService() {}

    private static final String HOME = System.getProperty("user.home", "");
    private static final List<String> FOLDERS = List.of(
        "/System/Library/Fonts", "/Library/Fonts", HOME + "/Library/Fonts",
        "/usr/share/fonts", "/usr/local/share/fonts", HOME + "/.fonts", HOME + "/.local/share/fonts",
        "C:/Windows/Fonts", System.getenv().getOrDefault("LOCALAPPDATA", HOME) + "/Microsoft/Windows/Fonts",
        // A copy of the fonts of the server that prints the reports
        System.getenv().getOrDefault("BIRT_FONTS_DIR", "")
    );
    /** The fonts downloaded in BIRT Studio (server/font-library.mjs) */
    private static final String DOWNLOADS = (System.getenv("BIRT_STUDIO_HOME") == null || System.getenv("BIRT_STUDIO_HOME").isBlank()
        ? HOME + "/.birt-studio" : System.getenv("BIRT_STUDIO_HOME")) + "/fonts";

    private record Downloads(FontFactoryImp fonts, List<Path> files) {}

    private static volatile Downloads downloads = new Downloads(new FontFactoryImp(), List.of());

    /** The fonts of the computer, and the downloaded ones apart: they change while the daemon runs, and reading all the others again takes seconds. */
    private static final class AllFonts extends FontFactoryImp {
        @Override
        public Font getFont(String name, String encoding, boolean embedded, float size, int style, java.awt.Color color, boolean cached) {
            FontFactoryImp own = downloads.fonts;
            boolean downloaded = name != null && (own.isRegistered(name) || own.getRegisteredFamilies().contains(name.toLowerCase(Locale.ROOT)));
            return downloaded ? own.getFont(name, encoding, embedded, size, style, color, cached)
                : super.getFont(name, encoding, embedded, size, style, color, cached);
        }
    }

    /** The PDF has these without any file: the ones of the system would take their place, with other encodings. */
    private static final Set<String> BUILT_IN = Set.of("helvetica", "times", "courier", "symbol", "zapfdingbats");

    private static final Set<String> GENERIC = Set.of("serif", "sans-serif", "cursive", "fantasy", "monospace");
    private static final Pattern FONT = Pattern.compile("<property name=\"fontFamily\">([^<]*)</property>");

    /** The files found. Reading thousands of them takes seconds, so the daemon answers meanwhile. */
    private static CompletableFuture<List<Path>> files = CompletableFuture.completedFuture(List.of());
    private static CompletableFuture<List<String>> families;

    /** French numbers are grouped with this space, which the built-in fonts of the PDF lack: 1 234,50 came out as 1234,50. */
    private static final char NARROW_SPACE = '\u202F';
    private static final List<String> WITH_NARROW_SPACE = List.of(
        "/System/Library/Fonts/Supplemental/Times New Roman.ttf", "C:/Windows/Fonts/times.ttf",
        "/System/Library/Fonts/Supplemental/Arial.ttf", "C:/Windows/Fonts/arial.ttf",
        "/usr/share/fonts/truetype/liberation/LiberationSerif-Regular.ttf", "/usr/share/fonts/truetype/dejavu/DejaVuSans.ttf"
    );

    /** To call before the engine starts: takes that space from another font. */
    static void configure(EngineConfig engine) {
        for (String file : WITH_NARROW_SPACE) {
            if (!Files.isRegularFile(Path.of(file))) continue;
            try {
                BaseFont font = BaseFont.createFont(file, BaseFont.IDENTITY_H, true);
                if (!font.charExists(NARROW_SPACE)) continue;
                FontFactory.register(file);
                Path config = Files.createTempFile("birt-studio-fonts", ".xml");
                config.toFile().deleteOnExit();
                Files.writeString(config, """
                    <?xml version="1.0" encoding="UTF-8"?>
                    <font>
                        <composite-font name="all-fonts">
                            <character value="\\u202F" font-family="%s" />
                        </composite-font>
                    </font>
                    """.formatted(font.getFamilyFontName()[0][3]));
                engine.setFontConfig(config.toUri().toURL());
                return;
            } catch (IOException | RuntimeException e) {
                System.err.println("[birt-daemon] Font not usable: " + file + ": " + e.getMessage());
            }
        }
    }

    static void start() {
        downloads = readDownloads();
        files = CompletableFuture.supplyAsync(FontService::register);
    }

    /**
     * Reads the folders again after a font was added or removed, without a new start. BIRT keeps the fonts it found, and
     * the ones it did not find, in an object it has no method to renew: a render under way keeps the old one.
     */
    static synchronized Map<String, Object> refresh() throws ReflectiveOperationException {
        downloads = readDownloads();
        var kept = org.eclipse.birt.report.engine.layout.pdf.font.FontMappingManagerFactory.class.getDeclaredField("instance");
        kept.setAccessible(true);
        kept.set(null, null);
        return Map.of("ok", true);
    }

    /** To call before a render: BIRT remembers a font it did not find. */
    static void waitFor(byte[] designXml) {
        if (files.isDone()) return;
        String xml = new String(designXml, StandardCharsets.UTF_8);
        boolean needed = xml.contains("name=\"cssStyleSheets\"") || xml.contains("name=\"libraries\"");
        for (Matcher m = FONT.matcher(xml); !needed && m.find();) {
            String font = m.group(1).trim().toLowerCase(Locale.ROOT);
            needed = !GENERIC.contains(font) && !BUILT_IN.contains(font);
        }
        if (needed) files.join();
    }

    /** The fonts the report asks for and the PDF does not have. A list of fonts counts as one: BIRT takes the first it finds. */
    static List<String> missing(byte[] designXml) {
        if (!files.isDone()) return List.of();
        FontFactoryImp all = FontFactory.getFontImp();
        Set<String> out = new TreeSet<>(String.CASE_INSENSITIVE_ORDER);
        for (Matcher m = FONT.matcher(new String(designXml, StandardCharsets.UTF_8)); m.find();) {
            List<String> names = Stream.of(m.group(1).split(",")).map(name -> name.replace("&quot;", "").replaceAll("[\"']", "").trim()).filter(name -> !name.isEmpty()).toList();
            if (!names.isEmpty() && names.stream().noneMatch(name -> has(all, name))) out.add(names.get(0));
        }
        return List.copyOf(out);
    }

    private static boolean has(FontFactoryImp all, String name) {
        String key = name.toLowerCase(Locale.ROOT);
        if (GENERIC.contains(key) || BUILT_IN.contains(key) || key.startsWith("times")) return true;
        return Stream.of(all, downloads.fonts).anyMatch(fonts -> fonts.isRegistered(key) || fonts.getRegisteredFamilies().contains(key));
    }

    private static List<Path> register() {
        List<Path> found = new ArrayList<>();
        // Filled apart, then put in place at once: a render may be reading the current one
        FontFactoryImp fonts = new AllFonts();
        for (String folder : FOLDERS) register(fonts, folder, found);
        FontFactory.setFontImp(fonts);
        return found;
    }

    private static Downloads readDownloads() {
        Downloads read = new Downloads(new FontFactoryImp(), new ArrayList<>());
        register(read.fonts, DOWNLOADS, read.files);
        return read;
    }

    private static void register(FontFactoryImp fonts, String folder, List<Path> found) {
        if (folder.isBlank()) return;
        Path root = Path.of(folder);
        if (!Files.isDirectory(root)) return;
        try (Stream<Path> walk = Files.walk(root, 6)) {
            walk.filter(FontService::isUsable).sorted().filter(file -> register(fonts, file)).forEach(found::add);
        } catch (IOException | RuntimeException e) {
            System.err.println("[birt-daemon] Fonts not read in " + folder + ": " + e.getMessage());
        }
    }

    private static boolean isUsable(Path file) {
        String name = file.getFileName().toString().toLowerCase(Locale.ROOT);
        int dot = name.lastIndexOf('.');
        return dot > 0 && Set.of("ttf", "otf", "ttc").contains(name.substring(dot + 1))
            && !BUILT_IN.contains(name.substring(0, dot));
    }

    private static boolean register(FontFactoryImp fonts, Path file) {
        try {
            fonts.register(file.toString());
            return true;
        } catch (RuntimeException ignored) {
            // A damaged file must not hide the others
            return false;
        }
    }

    /** The families the PDF can really print: some files refuse to be embedded. */
    private static List<String> readFamilies(FontFactoryImp fonts, List<Path> files) {
        Set<String> known = new HashSet<>(fonts.getRegisteredFamilies());
        Map<String, String> out = new TreeMap<>();
        for (Path file : files) {
            boolean several = file.toString().toLowerCase(Locale.ROOT).endsWith(".ttc");
            for (int i = 0; i < (several ? 64 : 1); i++) {
                String name = familyOf(several ? file + "," + i : file.toString(), known);
                if (name == null) break;
                out.putIfAbsent(name.toLowerCase(Locale.ROOT), name);
            }
        }
        out.keySet().removeIf(key -> key.isEmpty() || key.startsWith(".") || BUILT_IN.contains(key));
        out.values().removeIf(name -> !canEmbed(fonts, name));
        return List.copyOf(out.values());
    }

    /** The registered family of a file, as it is written in the file. Empty when it has none, null past the last one. */
    private static String familyOf(String file, Set<String> known) {
        try {
            for (String[] name : (String[][]) BaseFont.getAllFontNames(file, BaseFont.WINANSI, null)[1]) {
                if (known.contains(name[3].toLowerCase(Locale.ROOT))) return name[3];
            }
            return "";
        } catch (IOException | RuntimeException e) {
            return null;
        }
    }

    private static boolean canEmbed(FontFactoryImp fonts, String family) {
        try {
            // Not cached: hundreds of fonts would stay in memory
            Font font = fonts.getFont(family, "Identity-H", true, 12, Font.NORMAL, null, false);
            return font.getBaseFont() != null;
        } catch (RuntimeException e) {
            return false;
        }
    }

    static Map<String, Object> describe() {
        synchronized (FontService.class) {
            if (families == null) families = files.thenApply(found -> readFamilies(FontFactory.getFontImp(), found));
        }
        Map<String, String> all = new TreeMap<>();
        for (String name : families.join()) all.put(name.toLowerCase(Locale.ROOT), name);
        Downloads own = downloads;
        for (String name : readFamilies(own.fonts, own.files)) all.put(name.toLowerCase(Locale.ROOT), name);
        List.of("Helvetica", "Times", "Courier").forEach(name -> all.put(name.toLowerCase(Locale.ROOT), name));
        return Map.of("families", List.copyOf(all.values()));
    }
}
