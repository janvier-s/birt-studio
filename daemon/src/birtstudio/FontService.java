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
        "C:/Windows/Fonts", System.getenv().getOrDefault("LOCALAPPDATA", HOME) + "/Microsoft/Windows/Fonts"
    );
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
        files = CompletableFuture.supplyAsync(FontService::register);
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

    private static List<Path> register() {
        List<Path> found = new ArrayList<>();
        // Filled apart, then put in place at once: a render may be reading the current one
        FontFactoryImp fonts = new FontFactoryImp();
        for (String folder : FOLDERS) {
            Path root = Path.of(folder);
            if (!Files.isDirectory(root)) continue;
            try (Stream<Path> walk = Files.walk(root, 6)) {
                walk.filter(FontService::isUsable).sorted().filter(file -> register(fonts, file)).forEach(found::add);
            } catch (IOException | RuntimeException e) {
                System.err.println("[birt-daemon] Fonts not read in " + folder + ": " + e.getMessage());
            }
        }
        FontFactory.setFontImp(fonts);
        return found;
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
    private static List<String> readFamilies(List<Path> files) {
        Set<String> known = new HashSet<>(FontFactory.getRegisteredFamilies());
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
        out.values().removeIf(name -> !canEmbed(name));
        List.of("Helvetica", "Times", "Courier").forEach(name -> out.put(name.toLowerCase(Locale.ROOT), name));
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

    private static boolean canEmbed(String family) {
        try {
            // Not cached: hundreds of fonts would stay in memory
            Font font = FontFactory.getFont(family, "Identity-H", true, 12, Font.NORMAL, null, false);
            return font.getBaseFont() != null;
        } catch (RuntimeException e) {
            return false;
        }
    }

    static Map<String, Object> describe() {
        synchronized (FontService.class) {
            if (families == null) families = files.thenApply(FontService::readFamilies);
        }
        return Map.of("families", families.join());
    }
}
