package birtstudio;

import org.eclipse.birt.report.model.api.*;
import org.eclipse.birt.report.model.api.core.IStructure;
import org.eclipse.birt.report.model.api.css.CssStyleSheetHandle;
import org.eclipse.birt.report.model.api.elements.DesignChoiceConstants;
import org.eclipse.birt.report.model.api.elements.structures.*;
import org.eclipse.birt.report.model.api.metadata.IPropertyDefn;
import org.eclipse.birt.report.model.api.metadata.IPropertyType;
import org.eclipse.birt.report.model.core.Structure;
import org.eclipse.birt.report.model.metadata.PropertyDefn;

import java.nio.charset.StandardCharsets;
import java.util.*;
import java.util.regex.Pattern;

/** Entries of a property made of several fields: formats, links, style sheets, libraries, images... */
final class StructureService {
    private StructureService() {}

    /** Written by the data tools of BIRT, not by hand */
    private static final Set<String> NOT_BY_HAND =
        Set.of("CachedMetaData", "OdaDesignerState", "PropertyMask", "UserProperty", "UserMethod", "ExtendedProperty");
    /** The classes whose name is not the one of the report file */
    private static final Map<String, String> CLASS_NAMES = Map.of(
        "ConfigVar", "ConfigVariable", "DataSetParam", "DataSetParameter",
        "OdaDataSetParam", "OdaDataSetParameter", "TOCStructure", "TOC"
    );

    static boolean canCreate(String structName) {
        return !NOT_BY_HAND.contains(structName) && classOf(structName) != null;
    }

    private static Class<?> classOf(String structName) {
        try {
            return Class.forName(SortKey.class.getPackageName() + "." + CLASS_NAMES.getOrDefault(structName, structName));
        } catch (ClassNotFoundException e) {
            return null;
        }
    }

    private static Structure create(String structName) throws Exception {
        if (!canCreate(structName)) throw new IllegalArgumentException("This property cannot be filled in here: " + structName);
        return (Structure) classOf(structName).getDeclaredConstructor().newInstance();
    }

    static void add(DesignElementHandle owner, PropertyHandle list, Map<String, Object> fields) throws Exception {
        Structure entry = create(list.getDefn().getStructDefn().getName());
        // Set before adding: BIRT refuses a filter without its expression or a sort without its key
        for (Map.Entry<String, Object> e : fields.entrySet()) {
            IPropertyDefn field = entry.getMemberDefn(e.getKey());
            if (field == null || isBlank(e.getValue())) continue;
            Object value = stored(entry, e.getKey(), linkValue(entry, e.getKey(), e.getValue()));
            entry.setProperty(e.getKey(), ExpressionService.isExpression(field)
                ? ExpressionService.newValue(field, value) : typed(owner, field, value));
        }
        requireFilled(entry);
        if (owner instanceof ModuleHandle report && entry instanceof IncludedLibrary library) {
            String file = library.getFileName();
            requireFile(report, file, IResourceLocator.LIBRARY);
            String name = isBlank(library.getNamespace()) ? file.replaceAll(".*[/\\\\]|\\.[^.]*$", "") : library.getNamespace();
            report.includeLibrary(file, name);
        } else if (owner instanceof ReportDesignHandle design && entry instanceof IncludedCssStyleSheet css) {
            if (!isBlank(css.getFileName())) requireFile(design, css.getFileName(), IResourceLocator.CASCADING_STYLE_SHEET);
            design.addCss(css);
        } else if (ExpressionService.isSingleEntry(list.getDefn())) {
            list.setValue(entry);
        } else {
            list.addItem(entry);
        }
    }

    /** Puts a picture file into the report, unless it is already there, and makes the image show it. */
    static void showPicture(ImageHandle image, String fileName, String base64) throws Exception {
        byte[] data = Base64.getDecoder().decode(base64);
        String type = pictureType(data);
        if (type == null) {
            throw new ExpressionService.Conflict("IMAGE_TYPE", "This file is not a PNG, JPEG, GIF, SVG or BMP image: " + fileName, fileName);
        }
        ModuleHandle report = image.getModuleHandle();
        int dot = fileName.lastIndexOf('.');
        String stem = dot > 0 ? fileName.substring(0, dot) : fileName;
        String end = fileName.substring(stem.length());
        String name = fileName;
        EmbeddedImage there;
        // Another picture may have the same file name
        for (int n = 2; (there = report.findImage(name)) != null && !Arrays.equals(there.getData(report.getModule()), data); n++) name = stem + "-" + n + end;
        if (there == null) {
            EmbeddedImage picture = StructureFactory.createEmbeddedImage();
            picture.setName(name);
            picture.setType(type);
            picture.setData(data);
            report.addImage(picture);
        }
        image.setImageName(name);
        for (String other : List.of(ImageHandle.URI_PROP, ImageHandle.VALUE_EXPR_PROP, ImageHandle.TYPE_EXPR_PROP)) {
            if (image.getElement().getLocalProperty(report.getModule(), other) != null) image.clearProperty(other);
        }
    }

    /** From the content: the end of a file name may be wrong. Null for what BIRT cannot print. */
    private static String pictureType(byte[] data) {
        String start = new String(data, 0, Math.min(data.length, 4096), StandardCharsets.ISO_8859_1);
        if (start.startsWith("\u0089PNG")) return DesignChoiceConstants.IMAGE_TYPE_IMAGE_PNG;
        if (start.startsWith("\u00FF\u00D8\u00FF")) return DesignChoiceConstants.IMAGE_TYPE_IMAGE_JPEG;
        if (start.startsWith("GIF8")) return DesignChoiceConstants.IMAGE_TYPE_IMAGE_GIF;
        if (start.startsWith("BM")) return DesignChoiceConstants.IMAGE_TYPE_IMAGE_BMP;
        return start.contains("<svg") ? DesignChoiceConstants.IMAGE_TYPE_IMAGE_SVG : null;
    }

    static void remove(DesignElementHandle owner, PropertyHandle list, int index) throws Exception {
        if (ExpressionService.isSingleEntry(list.getDefn())) {
            list.clearValue();
            return;
        }
        StructureHandle entry = list.getAt(index);
        if (owner instanceof ModuleHandle report && entry instanceof IncludedLibraryHandle library) {
            LibraryHandle loaded = report.getLibrary(library.getNamespace());
            if (loaded != null) {
                report.dropLibrary(loaded);
                return;
            }
        }
        if (owner instanceof ReportDesignHandle design && entry instanceof IncludedCssStyleSheetHandle css) {
            CssStyleSheetHandle loaded = design.findCssStyleSheetHandleByFileName(css.getFileName());
            if (loaded != null) {
                design.dropCss(loaded);
                return;
            }
        }
        list.removeItem(index);
    }

    /** The entry at `index`, or the only one of a property that holds no list. */
    static StructureHandle at(PropertyHandle list, int index) {
        if (!ExpressionService.isSingleEntry(list.getDefn())) return list.getAt(index);
        return list.getValue() instanceof Structure entry ? entry.getHandle(list) : null;
    }

    static List<StructureHandle> entries(PropertyHandle list) {
        List<StructureHandle> out = new ArrayList<>();
        if (ExpressionService.isSingleEntry(list.getDefn())) {
            StructureHandle only = at(list, 0);
            if (only != null && canCreate(list.getDefn().getStructDefn().getName())) out.add(only);
            return out;
        }
        for (Iterator<?> it = list.iterator(); it != null && it.hasNext();) {
            if (it.next() instanceof StructureHandle entry) out.add(entry);
        }
        return out;
    }

    private static final Pattern ADDRESS = Pattern.compile("(?:[a-z][a-z0-9+.-]*://|mailto:|tel:|www\\.)[^\\s\"']*", Pattern.CASE_INSENSITIVE);
    private static final Pattern FORMULA = Pattern.compile("(?:row|dataSetRow|params|vars)\\b.*|[\"'].*", Pattern.DOTALL);

    /** A plain address is text: read as JavaScript, https://... stops the whole report. */
    static Object linkValue(IStructure entry, String field, Object value) {
        if (!(entry instanceof Action) || !Action.URI_MEMBER.equals(field) || value == null) return value;
        Map<String, Object> edit = new HashMap<>();
        if (value instanceof Map<?, ?> given) given.forEach((k, v) -> edit.put(String.valueOf(k), v));
        else edit.put("value", value);
        if (edit.get("type") != null || edit.get("value") == null) return value;
        String text = String.valueOf(edit.get("value")).trim();
        if (ADDRESS.matcher(text).matches()) {
            edit.put("value", text.regionMatches(true, 0, "www.", 0, 4) ? "https://" + text : text);
            edit.put("type", ExpressionType.CONSTANT);
        } else if (FORMULA.matcher(text).matches()) {
            edit.put("type", ExpressionType.JAVASCRIPT);
        } else {
            return value;
        }
        return edit;
    }

    /** The page sends text, but BIRT keeps numbers, languages and sizes as objects. */
    private static Object typed(DesignElementHandle owner, IPropertyDefn field, Object value) throws Exception {
        return switch (field.getTypeCode()) {
            case IPropertyType.INTEGER_TYPE, IPropertyType.LOCALE_TYPE, IPropertyType.BOOLEAN_TYPE, IPropertyType.FLOAT_TYPE,
                IPropertyType.NUMBER_TYPE, IPropertyType.CHOICE_TYPE, IPropertyType.DIMENSION_TYPE, IPropertyType.COLOR_TYPE ->
                ((PropertyDefn) field).validateValue(owner.getModule(), owner.getElement(), value);
            default -> value;
        };
    }

    private static void requireFile(ModuleHandle report, String file, int kind) {
        if (report.findResource(file, kind) == null) {
            throw new ExpressionService.Conflict("FILE_NOT_FOUND", "File not found: " + file, file);
        }
    }

    /** Value as BIRT keeps it. The page sends an image as base64. */
    static Object stored(IStructure entry, String field, Object value) throws Exception {
        if (!(entry instanceof EmbeddedImage) || !EmbeddedImage.DATA_MEMBER.equals(field) || value == null) return value;
        return new String(Base64.getDecoder().decode(String.valueOf(value)), EmbeddedImage.CHARSET);
    }

    /** BIRT says only that the value of "null" is required. */
    private static void requireFilled(Structure entry) {
        List<String> missing = new ArrayList<>();
        for (Iterator<IPropertyDefn> it = entry.getDefn().propertiesIterator(); it.hasNext();) {
            IPropertyDefn field = it.next();
            boolean isName = field.getTypeCode() == IPropertyType.NAME_TYPE || field.getTypeCode() == IPropertyType.MEMBER_KEY_TYPE
                || (entry instanceof IncludedLibrary || entry instanceof IncludeScript
                    || entry instanceof IncludedCssStyleSheet css && isBlank(css.getExternalCssURI()))
                    && "fileName".equals(field.getName())
                || entry instanceof EmbeddedImage && EmbeddedImage.DATA_MEMBER.equals(field.getName());
            if (isName && isBlank(entry.getLocalProperty(null, field.getName()))) missing.add(field.getDisplayName());
        }
        if (!missing.isEmpty()) throw new ExpressionService.Conflict("FIELD_REQUIRED",
            "Fill in: " + String.join(", ", missing), String.join(", ", missing));
    }

    private static boolean isBlank(Object value) {
        return value == null || String.valueOf(value).isBlank();
    }
}
