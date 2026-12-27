package birtstudio;

import org.eclipse.birt.report.engine.api.IPDFRenderOption;
import org.eclipse.birt.report.engine.api.IRenderOption;
import org.eclipse.birt.report.engine.api.IRunAndRenderTask;

import java.nio.charset.StandardCharsets;
import java.time.DateTimeException;
import java.time.ZoneId;
import java.util.Locale;
import java.util.Map;
import java.util.regex.Pattern;

/** The language, the time zone and the word breaks of a render, set as Axelor does (its class BaseReportGenerator). */
final class AxelorRender {
    private AxelorRender() {}

    /** The same words as in web/src/lib/form-text.ts */
    private static final Pattern AXELOR = Pattern.compile("com\\.axelor|\\bmeta_translation\\b|name=\"AttachmentPath\"|jdbc:[^<\"]*axelor", Pattern.CASE_INSENSITIVE);

    static boolean isAxelor(String xml) {
        return AXELOR.matcher(xml).find();
    }

    /** `locale` and `timeZone`: chosen by the user, for any report. Without them, an Axelor report gets those of its parameters. */
    static void prepare(IRunAndRenderTask task, IRenderOption options, byte[] xmlBytes, Map<String, Object> params, Object locale, Object timeZone) {
        String xml = new String(xmlBytes, StandardCharsets.UTF_8);
        boolean axelor = isAxelor(xml);
        String chosen = text(locale);
        // The scripts read the first two letters of __locale. Axelor always gives it, without a parameter in the report.
        String told = first(chosen, params.get("__locale"), params.get("Locale"), "fr");
        if (xml.contains("__locale") && !xml.contains("<scalar-parameter name=\"__locale\"")) task.setParameterValue("__locale", told.length() < 2 ? "fr" : told);
        if (!chosen.isEmpty() || axelor) task.setLocale(localeOf(told, !chosen.isEmpty()));

        String zone = first(text(timeZone), axelor ? params.get("Timezone") : null);
        if (!zone.isEmpty()) task.setTimeZone(com.ibm.icu.util.TimeZone.getTimeZone(zoneOf(zone).getId()));

        // Axelor cuts a word that is wider than its cell. Eclipse does not: other reports stay as Eclipse shows them.
        if (axelor && "pdf".equals(options.getOutputFormat())) options.setOption(IPDFRenderOption.PDF_WORDBREAK, true);
    }

    /** The language a render will use (see `prepare`), or null: the one of the computer. */
    static Locale language(byte[] xmlBytes, Map<String, Object> params, Object locale) {
        String chosen = text(locale);
        if (chosen.isEmpty() && !isAxelor(new String(xmlBytes, StandardCharsets.UTF_8))) return null;
        return localeOf(first(chosen, params.get("__locale"), params.get("Locale"), "fr"), !chosen.isEmpty());
    }

    private static Locale localeOf(String name, boolean strict) {
        Locale locale = Locale.forLanguageTag(name.trim().replace('_', '-'));
        if (!locale.getLanguage().isEmpty()) return locale;
        if (strict) throw new IllegalArgumentException("Unknown language: " + name);
        return Locale.FRENCH;
    }

    private static ZoneId zoneOf(String name) {
        try {
            return ZoneId.of(name.trim());
        } catch (DateTimeException e) {
            throw new IllegalArgumentException("Unknown time zone: " + name);
        }
    }

    private static String text(Object value) {
        return value == null ? "" : String.valueOf(value).trim();
    }

    private static String first(Object... values) {
        for (Object value : values) if (!text(value).isEmpty()) return text(value);
        return "";
    }
}
