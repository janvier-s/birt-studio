package birtstudio;

import org.eclipse.birt.report.model.util.VersionUtil;

import javax.xml.stream.XMLInputFactory;
import javax.xml.stream.XMLStreamConstants;
import javax.xml.stream.XMLStreamException;
import javax.xml.stream.XMLStreamReader;
import java.io.ByteArrayInputStream;
import java.io.ByteArrayOutputStream;
import java.nio.charset.StandardCharsets;
import java.util.*;

/**
 * The version="..." of a report file. BIRT always writes its own, and an older BIRT refuses a file with a later one.
 * The lists come from comparing rom.def and IDesignSchemaConstants.REPORT_VERSION in every BIRT release from 4.2 to 4.26.
 * What a release added without a new file version (jTidy in 4.6...) cannot be told from the file, and is not listed.
 */
final class ReportVersion {
    /**
     * BIRT converts older files while reading, and would convert them again if they kept their number.
     * From this one on, the only conversion left (3.2.24, names of CONCATENATE arguments) changes nothing the second time.
     */
    private static final String OLDEST = "3.2.23";
    /** The first BIRT release of each file version */
    private static final Map<String, String> RELEASES = Map.of(
        "3.2.23", "4.2", "3.2.24", "4.9", "3.2.25", "4.16", "3.2.26", "4.17", "3.2.27", "4.19", "3.2.28", "4.26");

    /** Properties of the report itself */
    private static final Set<String> REPORT_3_2_26 = Set.of(
        "pdfVersion", "pdfConformance", "pdfIccColorType", "pdfIccProfileExternal", "pdfaFontFallback",
        "pdfaFontCidEmbed", "pdfaDocumentTitleEmbed", "pdfUAConformance",
        "excelForceAutoColWidths", "excelSingleSheet", "excelDisableGrouping", "excelDisplayGridlines", "excelAutoFilter",
        "excelForceRecalculation", "excelImageScalingToCellDimension", "excelSingleSheetWithPageBreaks",
        "excelStreamingXlsx", "excelStructuredHeader", "excelPrintPagesHigh", "excelPrintPagesWide", "excelPrintScale",
        "excelTemplateFile", "wordCombineMarginPadding", "wordAddEmptyParagraphForListCell",
        "wordWrappedTableForMarginPadding", "wordWrappedTableHeaderFooter");
    private static final Set<String> REPORT_3_2_27 = Set.of(
        "pdfDocumentPrepend", "pdfDocumentAppend", "excelAutoColWidthsIncludeTableHeader",
        "excelAutoColWidthsIncludeTableFooter", "wordAddEmptyParagraphForTableCell");
    private static final Set<String> PDF_VALUES_3_2_27 = Set.of(
        "pdfVersion=2.0", "pdfConformance=PDF.A2A", "pdfConformance=PDF.A2B", "pdfConformance=PDF.A3A",
        "pdfConformance=PDF.A3B", "pdfConformance=PDF.A3U", "pdfConformance=PDF.A4F",
        "pdfUAConformance=PDF.UA-2", "pdfUAConformance=none");
    private static final Set<String> CATEGORIES_3_2_24 = Set.of(
        "Date Picker", "Date Picker, Short Time", "Date Picker, Medium Time",
        "Time Picker, Short Time", "Time Picker, Medium Time");

    /** In the file when it was opened. Empty: none was written. */
    private final String original;
    private final Set<String> knownAtOpen;
    private String written;
    /** What the user chose to save without changing the version */
    private final Set<String> keptAnyway = new HashSet<>();
    private String agreed;

    /** @param xml the report as BIRT writes it */
    ReportVersion(String original, byte[] xml) {
        this.original = original == null ? "" : original.strip();
        written = isOlder(this.original, OLDEST) ? OLDEST : this.original;
        knownAtOpen = features(xml).keySet();
    }

    /** The report did not change: only its version is not the one BIRT wrote. */
    byte[] apply(byte[] xml) {
        return applyVersion(xml, written);
    }

    private static byte[] applyVersion(byte[] xml, String version) {
        int end = 0;
        // The first tag after the header line
        while (end < xml.length && !(xml[end] == '<' && end + 1 < xml.length && Character.isLetter(xml[end + 1]))) end++;
        int start = end;
        while (end < xml.length && xml[end] != '>') end++;
        String tag = new String(xml, start, end - start, StandardCharsets.UTF_8);
        byte[] changed = tag.replaceFirst(" version=\"[^\"]*\"", " version=\"" + version + "\"").getBytes(StandardCharsets.UTF_8);
        ByteArrayOutputStream out = new ByteArrayOutputStream(xml.length + 8);
        out.write(xml, 0, start);
        out.writeBytes(changed);
        out.write(xml, end, xml.length - end);
        return out.toByteArray();
    }

    /** Prepared bytes and version state for a save: commit only after the file is moved into place. */
    static final class SavePlan {
        private final ReportVersion owner;
        private final String nextWritten;
        private final String nextAgreed;
        private final List<String> addKeptAnyway;
        final byte[] bytes;

        private SavePlan(ReportVersion owner, String nextWritten, String nextAgreed, List<String> addKeptAnyway, byte[] bytes) {
            this.owner = owner;
            this.nextWritten = nextWritten;
            this.nextAgreed = nextAgreed;
            this.addKeptAnyway = addKeptAnyway;
            this.bytes = bytes;
        }

        void commit() {
            owner.keptAnyway.addAll(addKeptAnyway);
            owner.agreed = nextAgreed;
            owner.written = nextWritten;
        }
    }

    /**
     * Before saving: the version to write, without mutating this version state until the write succeeds.
     * @param choice "raise", "keep" or null when the user was not asked
     */
    SavePlan prepareSave(byte[] xml, String choice) {
        String base = isOlder(original, OLDEST) ? OLDEST : original;
        String needed = base;
        boolean keepable = base.equals(original);
        List<String> names = new ArrayList<>();
        boolean asked = !keepable;
        for (Map.Entry<String, Need> e : features(xml).entrySet()) {
            Need need = e.getValue();
            if (knownAtOpen.contains(e.getKey()) || !isOlder(base, need.version)) continue;
            names.add(e.getKey());
            if (isOlder(needed, need.version)) needed = need.version;
            boolean refused = need.refusedFrom != null && !isOlder(base, need.refusedFrom);
            if (refused) keepable = false;
            if (refused || !keptAnyway.contains(e.getKey())) asked = true;
        }
        String nextAgreed = agreed;
        List<String> addKeptAnyway = List.of();
        if ("raise".equals(choice)) {
            nextAgreed = needed;
        } else if ("keep".equals(choice) && keepable) {
            addKeptAnyway = names;
            nextAgreed = null;
            needed = base;
        } else if (agreed == null || isOlder(agreed, needed)) {
            if (asked) throw new Choice(original, needed, names, keepable);
            needed = base;
        }
        return new SavePlan(this, needed, nextAgreed, addKeptAnyway, applyVersion(xml, needed));
    }

    private static boolean isOlder(String version, String than) {
        return version.isEmpty() || VersionUtil.parseVersion(version) < VersionUtil.parseVersion(than);
    }

    /** @param refusedFrom BIRT refuses the whole file from this version on, and ignores the property before. Null: always ignored. */
    private record Need(String version, String refusedFrom) {}

    /** What needs a later version than 3.2.23, by the name shown to the user */
    private static Map<String, Need> features(byte[] xml) {
        Map<String, Need> found = new TreeMap<>();
        try {
            XMLInputFactory factory = XMLInputFactory.newFactory();
            factory.setProperty(XMLInputFactory.SUPPORT_DTD, false);
            factory.setProperty(XMLInputFactory.IS_SUPPORTING_EXTERNAL_ENTITIES, false);
            XMLStreamReader in = factory.createXMLStreamReader(new ByteArrayInputStream(xml));
            try {
                int depth = 0;
                String name = null;
                StringBuilder text = new StringBuilder();
                while (in.hasNext()) {
                    switch (in.next()) {
                        case XMLStreamConstants.START_ELEMENT -> {
                            depth++;
                            name = in.getAttributeValue(null, "name");
                            text.setLength(0);
                        }
                        case XMLStreamConstants.CHARACTERS, XMLStreamConstants.CDATA -> text.append(in.getText());
                        case XMLStreamConstants.END_ELEMENT -> {
                            if (name != null) addFeature(found, in.getLocalName(), name, text.toString(), depth == 2);
                            name = null;
                            depth--;
                        }
                        default -> { }
                    }
                }
            } finally {
                in.close();
            }
        } catch (XMLStreamException e) {
            throw new IllegalStateException("The report could not be checked for its version: " + e.getMessage(), e);
        }
        return found;
    }

    private static void addFeature(Map<String, Need> found, String tag, String name, String value, boolean ofReport) {
        if ("xmlRepresentation".equals(name)) {
            if (value.contains("<Interpolation>")) found.put("Interpolation", new Need("3.2.28", null));
            return;
        }
        if (!"property".equals(tag)) return;
        if ("type".equals(name) && "image/webp".equals(value)) {
            found.put("image/webp", new Need("3.2.28", OLDEST));
        } else if ("category".equals(name) && CATEGORIES_3_2_24.contains(value)) {
            found.put(value, new Need("3.2.24", OLDEST));
        } else if ("textDecoration".equals(name)) {
            found.put(name, new Need("3.2.26", null));
        } else if (ofReport && PDF_VALUES_3_2_27.contains(name + "=" + value)) {
            found.put(name + " " + value, new Need("3.2.27", "3.2.26"));
        } else if (ofReport && REPORT_3_2_26.contains(name)) {
            found.put(name, new Need("3.2.26", null));
        } else if (ofReport && REPORT_3_2_27.contains(name)) {
            found.put(name, new Need("3.2.27", null));
        }
    }

    /** The user decides: the file would not open, or not work in full, with the BIRT it came from. */
    static final class Choice extends IllegalStateException {
        final Map<String, Object> detail;

        Choice(String from, String to, List<String> features, boolean keepable) {
            super("Not saved: " + (features.isEmpty()
                ? "the file has the old version " + (from.isEmpty() ? "(none)" : from) + ", which this BIRT cannot write."
                : "the report now uses " + String.join(", ", features) + ", unknown to its file version " + from + ".")
                + " The user can choose in BIRT Studio with Save. In the API, version: \"raise\" writes version " + to
                + ", for BIRT " + RELEASES.get(to) + " or later"
                + (keepable ? "; version: \"keep\" keeps " + from + ", and an older BIRT ignores what is new." : "."));
            detail = new LinkedHashMap<>();
            detail.put("from", from);
            detail.put("to", to);
            detail.put("birt", RELEASES.get(to));
            detail.put("features", features);
            detail.put("keepable", keepable);
        }
    }
}
