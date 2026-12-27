package birtstudio;

import org.eclipse.birt.core.data.ExpressionUtil;
import org.eclipse.birt.core.data.IColumnBinding;
import org.eclipse.birt.core.exception.BirtException;
import org.eclipse.birt.report.model.api.*;
import org.eclipse.birt.report.model.api.elements.DesignChoiceConstants;
import org.eclipse.birt.report.model.api.metadata.DimensionValue;
import org.eclipse.birt.report.model.api.util.DimensionUtil;

import java.net.URI;
import java.nio.file.Files;
import java.nio.file.Path;
import java.util.*;
import java.util.regex.Matcher;
import java.util.regex.Pattern;

/** What to correct before a report is delivered. It only reads the report: nothing is changed, and no query is run. */
final class DiagnosticsService {
    private static final double A4_WIDTH_MM = 210;
    private static final double TOLERANCE_MM = 2;
    private static final double MM_PER_PIXEL = 25.4 / 96;

    private final ReportDesignHandle design;
    private final Path report;
    private final List<DesignElementHandle> elements;
    private final List<Map<String, Object>> findings = new ArrayList<>();

    private DiagnosticsService(ReportDesignHandle design, String path) {
        this.design = design;
        this.report = Path.of(path).toAbsolutePath().normalize();
        this.elements = References.everything(design);
    }

    /**
     * `axelor`: whether the rules of Axelor apply, null to look at the report itself.
     * The fonts of the computer must have been read before: see `FontService.waitFor`.
     */
    static Map<String, Object> run(ReportDesignHandle design, String path, byte[] xmlBytes, Boolean axelor) throws Exception {
        boolean detected = AxelorRender.isAxelor(new String(xmlBytes, java.nio.charset.StandardCharsets.UTF_8));
        DiagnosticsService one = new DiagnosticsService(design, path);
        // Before the engine, which says the same of an empty image and of a missing binding, in fewer words
        one.images();
        one.bindings();
        one.engine();
        one.fonts(xmlBytes);
        one.pageWidth();
        one.unusedDataSets();
        if (axelor == null ? detected : axelor) one.axelorLogins();
        return one.answer(detected);
    }

    private Map<String, Object> answer(boolean detected) {
        List<String> order = List.of("error", "warning", "info");
        findings.sort(Comparator.comparingInt(f -> order.indexOf(f.get("severity"))));
        Map<String, Object> counts = new LinkedHashMap<>();
        for (String severity : order) counts.put(severity, findings.stream().filter(f -> severity.equals(f.get("severity"))).count());
        for (int i = 0; i < findings.size(); i++) findings.get(i).put("id", "diag-" + (i + 1));
        Map<String, Object> out = new LinkedHashMap<>();
        out.put("ok", true);
        out.put("isAxelor", detected);
        out.put("counts", counts);
        out.put("findings", findings);
        return out;
    }

    /** The texts, in French then in English */
    private void add(String severity, String category, DesignElementHandle h, String fr, String en, String fixFr, String fixEn) {
        Map<String, Object> f = new LinkedHashMap<>();
        // Its place in the list is only known at the end
        f.put("id", "");
        f.put("severity", severity);
        f.put("category", category);
        if (h != null && h.getID() > 0) {
            f.put("elementId", h.getID());
            f.put("elementName", nameOf(h));
        }
        f.put("messageFr", fr);
        f.put("messageEn", en);
        f.put("fixPromptFr", fixFr);
        f.put("fixPromptEn", fixEn);
        findings.add(f);
    }

    private static String nameOf(DesignElementHandle h) {
        String label = ReportSnapshot.readElementLabel(h);
        return label != null ? label : h.getDefn().getName() + " #" + h.getID();
    }

    // ---- The engine's own check ----------------------------------------------

    private void engine() {
        design.checkReport();
        Set<String> said = new HashSet<>();
        engine("error", design.getErrorList(), said);
        engine("warning", design.getWarningList(), said);
    }

    private void engine(String severity, List<?> details, Set<String> said) {
        for (Object o : details == null ? List.of() : details) {
            if (!(o instanceof ErrorDetail d) || d.getMessage() == null) continue;
            DesignElementHandle h = d.getElement() == null ? null : d.getElement().getHandle(design.getModule());
            if (h instanceof ImageHandle image && (givenByScript(image) || isFound("image", h))) continue;
            if (h instanceof DataItemHandle data && isFound("binding", h) && d.getMessage().contains("\"" + data.getResultSetColumn() + "\"")) continue;
            if (!said.add((h == null ? 0 : h.getID()) + d.getMessage())) continue;
            String at = h == null ? "" : " (#" + h.getID() + ")";
            add(severity, "engine", h, "Le moteur BIRT signale : " + d.getMessage(), "The BIRT engine reports: " + d.getMessage(),
                "Corrige ce problème signalé par le moteur BIRT" + at + ".", "Fix this problem reported by the BIRT engine" + at + ".");
        }
    }

    private boolean isFound(String category, DesignElementHandle h) {
        return findings.stream().anyMatch(f -> category.equals(f.get("category")) && Long.valueOf(h.getID()).equals(f.get("elementId")));
    }

    /** The engine calls an image without a formula invalid, but its script can give the picture: Axelor does it for logos */
    private static boolean givenByScript(ImageHandle image) {
        return DesignChoiceConstants.IMAGE_REF_TYPE_EXPR.equalsIgnoreCase(image.getSource())
            && image.getDefn().getMethods().stream().anyMatch(m -> {
                String code = image.getStringProperty(m.getName());
                return code != null && !code.isBlank();
            });
    }

    // ---- Bindings -------------------------------------------------------------

    private void bindings() {
        for (DesignElementHandle h : elements) {
            if (h instanceof DataItemHandle data) resultSetColumn(data);
            // Inside a data set, the formulas read `row`
            if (!(h instanceof DataSetHandle)) dataSetRows(h);
        }
    }

    private void resultSetColumn(DataItemHandle data) {
        String column = data.getResultSetColumn();
        if (column == null || column.isBlank() || visibleBindings(data).contains(column)) return;
        add("error", "binding", data,
            "La donnée lit la colonne « " + column + " », qui n’existe pas dans les colonnes liées autour d’elle.",
            "The data item reads the column \"" + column + "\", which is not among the bound columns around it.",
            "Répare la liaison de la donnée #" + data.getID() + " : la colonne liée « " + column + " » n’existe pas. Relie-la à la bonne colonne ou crée la colonne liée.",
            "Repair the binding of data item #" + data.getID() + ": the bound column \"" + column + "\" does not exist. Bind it to the right column, or create the bound column.");
    }

    /** Every binding of the element and of what holds it: one that is there but reads badly is not called missing. */
    private static Set<String> visibleBindings(DesignElementHandle from) {
        Set<String> names = new HashSet<>();
        Set<Long> seen = new HashSet<>();
        for (DesignElementHandle h = from; h != null; h = h.getContainer()) {
            // An item can take the rows of another one, in chain
            for (ReportItemHandle item = h instanceof ReportItemHandle r ? r : null; item != null && seen.add(item.getID()); item = item.getDataBindingReference()) {
                for (Iterator<?> it = item.columnBindingsIterator(); it.hasNext();) {
                    if (it.next() instanceof ComputedColumnHandle c && c.getName() != null) names.add(c.getName());
                }
            }
        }
        return names;
    }

    private void dataSetRows(DesignElementHandle h) {
        Set<String> said = new HashSet<>();
        for (ExpressionService.Found found : ExpressionService.found(h)) {
            String code = found.place().text();
            if (!code.contains(ExpressionUtil.DATASET_ROW_INDICATOR)) continue;
            ExpressionService.Scope scope = ExpressionService.scopeOf(h, found.property());
            // The rows of a cube are not those of a data set
            if (scope.dataSet() == null || scope.item() != null && scope.item().getCube() != null) continue;
            Set<String> known = columnsOf(scope.dataSet());
            if (known.isEmpty()) continue;
            for (String column : columnsRead(code)) {
                if (known.contains(column.toLowerCase(Locale.ROOT)) || inQuery(scope.dataSet(), column) || !said.add(column)) continue;
                String set = scope.dataSet().getName();
                boolean harmless = "boundDataColumns".equals(found.property()) && h instanceof ReportItemHandle item && !isRead(item, code);
                add(harmless ? "info" : "error", "binding", h,
                    "Une formule lit la colonne « " + column + " », absente du jeu de données « " + set + " ».",
                    "An expression reads the column \"" + column + "\", which the data set \"" + set + "\" does not have.",
                    "Répare la formule de l’élément #" + h.getID() + " (propriété " + found.property() + ") : la colonne « " + column + " » n’est pas dans le jeu de données « " + set + " ».",
                    "Repair the expression of element #" + h.getID() + " (property " + found.property() + "): the column \"" + column + "\" is not in the data set \"" + set + "\".");
            }
        }
    }

    /** Whether anything in the item reads the bound columns made with this formula. In doubt, yes. */
    private boolean isRead(ReportItemHandle item, String code) {
        Set<String> names = new HashSet<>();
        for (Iterator<?> it = item.columnBindingsIterator(); it.hasNext();) {
            if (it.next() instanceof ComputedColumnHandle c && c.getName() != null) {
                if (!code.equals(c.getExpression())) continue;
                names.add(c.getName());
            }
        }
        // In an argument or a filter of a total, or shared with another item
        if (names.isEmpty() || elements.stream().anyMatch(h -> h instanceof ReportItemHandle other && other.getDataBindingReference() != null && other.getDataBindingReference().getID() == item.getID())) return true;
        Pattern read = Pattern.compile("[\"'](?:" + String.join("|", names.stream().map(Pattern::quote).toList()) + ")[\"']|\\brow\\s*\\.");
        for (DesignElementHandle h : elements) {
            if (!isInside(h, item)) continue;
            if (h instanceof DataItemHandle data && names.contains(data.getResultSetColumn())) return true;
            if (h instanceof ExtendedItemHandle) return true;
            if (h instanceof TextItemHandle text && text.getContent() != null && read.matcher(text.getContent()).find()) return true;
            if (ExpressionService.places(h).stream().anyMatch(place -> read.matcher(place.text()).find())) return true;
            for (var method : h.getDefn().getMethods()) {
                String script = h.getStringProperty(method.getName());
                if (script != null && read.matcher(script).find()) return true;
            }
        }
        return false;
    }

    private static boolean isInside(DesignElementHandle h, DesignElementHandle holder) {
        for (DesignElementHandle up = h; up != null; up = up.getContainer()) if (up.getID() == holder.getID()) return true;
        return false;
    }

    private static List<String> columnsRead(String code) {
        try {
            return ExpressionUtil.extractColumnExpressions(code, ExpressionUtil.DATASET_ROW_INDICATOR).stream()
                .filter(c -> c.getOuterLevel() == 0).map(IColumnBinding::getResultSetColumnName).filter(Objects::nonNull).distinct().toList();
        } catch (BirtException e) {
            // Not valid code: it reads nothing
            return List.of();
        }
    }

    /** The columns that a report keeps can be older than its query: a name written in the query is not missing */
    private static boolean inQuery(DataSetHandle set, String column) {
        return set instanceof OdaDataSetHandle oda && oda.getQueryText() != null
            && Pattern.compile("(?<![\\w$])" + Pattern.quote(column) + "(?![\\w$])", Pattern.CASE_INSENSITIVE).matcher(oda.getQueryText()).find();
    }

    /** In lower case. Empty when the columns of the query were never read. */
    private static Set<String> columnsOf(DataSetHandle set) {
        Set<String> names = new HashSet<>();
        boolean read = false;
        for (Map<String, Object> column : DataService.extractDataSetColumns(set)) {
            names.add(String.valueOf(column.get("name")).toLowerCase(Locale.ROOT));
            read |= !Boolean.TRUE.equals(column.get("isComputed"));
        }
        if (!read) return Set.of();
        for (Iterator<?> it = set.columnHintsIterator(); it.hasNext();) {
            if (!(it.next() instanceof ColumnHintHandle hint)) continue;
            for (String name : new String[] {hint.getColumnName(), hint.getAlias()}) if (name != null) names.add(name.toLowerCase(Locale.ROOT));
        }
        // A column that the report names otherwise still answers to its name in the query
        for (Iterator<?> it = set.getPropertyHandle(DataSetHandle.RESULT_SET_PROP).iterator(); it != null && it.hasNext();) {
            if (it.next() instanceof OdaResultSetColumnHandle column && column.getNativeName() != null) names.add(column.getNativeName().toLowerCase(Locale.ROOT));
        }
        return names;
    }

    // ---- Images ---------------------------------------------------------------

    private static final Pattern QUOTED = Pattern.compile("([\"'])((?:(?!\\1)[^\\\\]|\\\\.)*)\\1\\s*;?");
    /** Old reports write the path without quotes */
    private static final Pattern BARE_PATH = Pattern.compile("(?:file:)?[^\"'()\\[\\]+?;]+\\.(?:png|jpe?g|gif|svg|bmp|webp|tiff?|ico)", Pattern.CASE_INSENSITIVE);

    private void images() {
        for (DesignElementHandle h : elements) {
            if (!(h instanceof ImageHandle image) || !DesignChoiceConstants.IMAGE_REF_TYPE_FILE.equalsIgnoreCase(image.getSource())) continue;
            ExpressionHandle expression = image.getExpressionProperty("uri");
            String value = expression == null || expression.getStringExpression() == null ? "" : expression.getStringExpression().strip();
            String file = value;
            if (!value.isEmpty() && !ExpressionType.CONSTANT.equals(expression.getType())) {
                Matcher quoted = QUOTED.matcher(value);
                if (quoted.matches()) file = quoted.group(2).replaceAll("\\\\(.)", "$1").strip();
                // A formula: its file is only known when the report runs
                else if (!BARE_PATH.matcher(value).matches()) continue;
            }
            if (file.isEmpty()) {
                add("error", "image", image, "L’image n’a pas de fichier.", "The image has no file.",
                    "L’image #" + h.getID() + " n’a pas de fichier. Demande-moi lequel utiliser, ou propose de la supprimer.",
                    "Image #" + h.getID() + " has no file. Ask me which one to use, or offer to delete it.");
            } else if (!isRemote(file) && !exists(file)) {
                add("error", "image", image, "Le fichier de l’image est introuvable : " + file, "The file of the image was not found: " + file,
                    "Le fichier « " + file + " » de l’image #" + h.getID() + " est introuvable. Cherche le bon chemin, ou demande-moi lequel utiliser.",
                    "The file \"" + file + "\" of image #" + h.getID() + " was not found. Look for the right path, or ask me which one to use.");
            }
        }
    }

    private static boolean isRemote(String file) {
        // Two letters or more: C:\logo.png is a file of this computer
        return file.matches("(?i)(?!file:)[a-z][a-z0-9+.-]+:.*");
    }

    /** In the same places as the preview of an image: beside the report, then in the folder of the reports. */
    private boolean exists(String file) {
        try {
            Path path = file.regionMatches(true, 0, "file:/", 0, 6) ? Path.of(URI.create(file.replace(" ", "%20"))) : Path.of(file.replaceFirst("(?i)^file:", ""));
            return Files.isRegularFile(report.resolveSibling(path)) || Files.isRegularFile(Path.of(ReportFiles.DEFAULT_WORKSPACE_DIR).resolve(path));
        } catch (IllegalArgumentException | java.nio.file.FileSystemNotFoundException e) {
            return false;
        }
    }

    // ---- Fonts ----------------------------------------------------------------

    private void fonts(byte[] xmlBytes) {
        for (String font : FontService.missing(xmlBytes)) {
            DesignElementHandle user = elements.stream().filter(h -> font.equalsIgnoreCase(firstFont(h))).findFirst().orElse(null);
            add("warning", "font", user,
                "La police « " + font + " » n’est pas sur cet ordinateur : le PDF en utilise une autre.",
                "The font \"" + font + "\" is not on this computer: the PDF uses another one.",
                "La police « " + font + " » manque sur cet ordinateur. Propose une police disponible et remplace-la partout dans le BIRT.",
                "The font \"" + font + "\" is missing on this computer. Suggest one that is available and replace it everywhere in the report.");
        }
    }

    private static String firstFont(DesignElementHandle h) {
        if (h.getPropertyDefn("fontFamily") == null) return null;
        PropertyHandle family = h.getPropertyHandle("fontFamily");
        if (!family.isLocal() || family.getStringValue() == null) return null;
        return family.getStringValue().split(",")[0].replaceAll("[\"']", "").strip();
    }

    // ---- Page width -----------------------------------------------------------

    private void pageWidth() {
        SlotHandle pages = design.getMasterPages();
        MasterPageHandle page = pages.getCount() > 0 && pages.get(0) instanceof MasterPageHandle first ? first : null;
        for (Object o : design.getBody().getContents()) {
            DesignElementHandle item = (DesignElementHandle) o;
            // An item can start pages of another model: the next ones stay on them
            String name = item.getPropertyDefn("masterPage") == null || !item.getPropertyHandle("masterPage").isLocal() ? null : item.getStringProperty("masterPage");
            if (name != null && design.findMasterPage(name) != null) page = design.findMasterPage(name);
            widths(item, usableWidth(page));
        }
        for (Object o : pages.getContents()) {
            if (o instanceof MasterPageHandle own) widths(own, usableWidth(own));
        }
    }

    private void widths(DesignElementHandle h, double usable) {
        SlotHandle columns = h instanceof TableHandle table ? table.getColumns() : h instanceof GridHandle grid ? grid.getColumns() : null;
        if (columns != null) {
            double total = 0;
            for (Object o : columns.getContents()) {
                ColumnHandle column = (ColumnHandle) o;
                // A column that a rule can hide does not always take its place
                if (column.visibilityRulesIterator().hasNext()) continue;
                total += millimetres(column.getWidth(), 0) * Math.max(1, column.getRepeatCount());
            }
            if (total > usable + TOLERANCE_MM) {
                String wide = Math.round(total) + " mm";
                String room = Math.round(usable) + " mm";
                add("warning", "width", h,
                    "Les colonnes font " + wide + " de large, mais la page n’a que " + room + " entre ses marges.",
                    "The columns are " + wide + " wide, but the page only has " + room + " between its margins.",
                    "Les colonnes de l’élément #" + h.getID() + " font " + wide + " alors que la page n’offre que " + room + ". Réduis leurs largeurs en gardant leurs proportions.",
                    "The columns of element #" + h.getID() + " are " + wide + " wide while the page only offers " + room + ". Reduce their widths and keep their proportions.");
            }
        }
        for (int i = 0; i < h.getDefn().getSlotCount(); i++) {
            for (Object child : h.getSlot(i).getContents()) widths((DesignElementHandle) child, usable);
        }
    }

    private double usableWidth(MasterPageHandle page) {
        if (page == null) return A4_WIDTH_MM;
        boolean said = page.getPropertyHandle("type").isLocal() || page.getPropertyHandle("width").isLocal() || page.getPropertyHandle("orientation").isLocal();
        DimensionValue size = said ? page.getPageWidth() : null;
        double width = size == null ? 0 : millimetres(size.getMeasure(), size.getUnits());
        return (width > 0 ? width : A4_WIDTH_MM) - millimetres(page.getLeftMargin(), 0) - millimetres(page.getRightMargin(), 0);
    }

    private double millimetres(DimensionHandle size, double otherwise) {
        return size == null || size.getStringValue() == null ? otherwise : millimetres(size.getMeasure(), size.getUnits());
    }

    /** 0 for a share of the page or of the text size: it has no width of its own */
    private double millimetres(double measure, String units) {
        String unit = units == null || units.isEmpty() ? design.getDefaultUnits() : units;
        if (DesignChoiceConstants.UNITS_PX.equals(unit)) return measure * MM_PER_PIXEL;
        if (!DimensionUtil.isAbsoluteUnit(unit)) return 0;
        return DimensionUtil.convertTo(measure, unit, DesignChoiceConstants.UNITS_MM).getMeasure();
    }

    // ---- Data sets ------------------------------------------------------------

    private void unusedDataSets() throws Exception {
        // Those of a library are not in this report
        for (Object o : design.getDataSets().getContents()) {
            DataSetHandle set = (DataSetHandle) o;
            if (!References.users(set).isEmpty()) continue;
            add("info", "dataset", set,
                "Le jeu de données « " + set.getName() + " » n’est utilisé nulle part.",
                "The data set \"" + set.getName() + "\" is not used anywhere.",
                "Le jeu de données « " + set.getName() + " » (#" + set.getID() + ") semble inutilisé. Vérifie qu’aucun script ne le lit, puis propose de le supprimer.",
                "The data set \"" + set.getName() + "\" (#" + set.getID() + ") seems unused. Check that no script reads it, then offer to delete it.");
        }
    }

    // ---- Axelor ---------------------------------------------------------------

    /** The place of each login, never its value */
    private void axelorLogins() {
        for (Map<String, Object> login : AxelorCredentials.scan(design)) {
            DesignElementHandle h = design.getElementByID((Long) login.get("elementId"));
            String place = String.valueOf(login.get("place"));
            add("error", "axelor", h,
                "Accès à la base écrit dans le BIRT (" + place + ") : Axelor le refuse.",
                "Database login written in the report (" + place + "): Axelor refuses it.",
                "Retire du BIRT les accès à la base écrits en dur (" + place + ", élément #" + h.getID() + "), sans les afficher.",
                "Take the hardcoded database login out of the report (" + place + ", element #" + h.getID() + "), without showing it.");
        }
    }
}
