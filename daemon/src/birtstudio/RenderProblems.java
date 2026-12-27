package birtstudio;

import org.eclipse.birt.report.engine.api.EngineException;
import org.eclipse.birt.report.model.api.DesignFileException;
import org.eclipse.birt.report.model.api.ErrorDetail;

import javax.xml.stream.XMLInputFactory;
import javax.xml.stream.XMLStreamConstants;
import javax.xml.stream.XMLStreamException;
import javax.xml.stream.XMLStreamReader;
import java.io.ByteArrayInputStream;
import java.util.ArrayDeque;
import java.util.Deque;
import java.util.LinkedHashMap;
import java.util.LinkedHashSet;
import java.util.List;
import java.util.Map;
import java.util.Set;
import java.util.regex.Matcher;
import java.util.regex.Pattern;

/** The errors of a render, once each: BIRT repeats an error for every row of a table. */
final class RenderProblems {
    private static final int MAX = 5;
    private static final int MAX_LENGTH = 400;
    private static final int MAX_PLACES = 3;

    private RenderProblems() {}

    /** A render that gave no pages, with what is known of each error */
    static final class Failed extends IllegalStateException {
        final transient List<Map<String, Object>> problems;

        Failed(String message, Throwable cause, List<Map<String, Object>> problems) {
            super(message, cause);
            this.problems = problems;
        }
    }

    /** The end of the path BIRT gives to a script: ...cell[@id="4"]/data[@id="5"]/method[@name="onRender"]#3 */
    private static final Pattern PLACE = Pattern.compile("\\[@id=\"(\\d+)\"\\](?:/method\\[@name=\"(\\w+)\"\\])?#(\\d+)\\)");
    /** What the error names, and that only the faulty text of the report contains. The scripts speak the language of the render: English or French. */
    private static final List<Pattern> NAMES = List.of(
        Pattern.compile("(?:Cannot call method|Impossible d'appeler la m\u00e9thode) \"(\\w+)\" (?:of|de) (?:null|undefined)"),
        Pattern.compile("ReferenceError: \"(\\w+)\" (?:is not defined|n'est pas d\u00e9fini)"),
        Pattern.compile("Report parameter \"([^\"]+)\" does not exist"),
        Pattern.compile("Cannot find function (\\w+) in"));

    /** `xml`: the report, to look for what an error names when BIRT does not say where it is */
    static List<Map<String, Object>> of(List<?> errors, byte[] xml) {
        Map<String, Map<String, Object>> out = new LinkedHashMap<>();
        for (Object error : errors) {
            String message = message(error);
            long id = error instanceof EngineException e ? e.getElementID() : -1;
            // The element of the error can be the table around the faulty one: the path is exact
            Matcher place = PLACE.matcher(message);
            boolean exact = place.find();
            if (exact) id = Long.parseLong(place.group(1));
            Map<String, Object> one = out.get(id + message);
            if (one != null) {
                one.put("count", (Integer) one.get("count") + 1);
            } else if (out.size() < MAX) {
                one = new LinkedHashMap<>();
                one.put("message", message);
                if (id > 0) one.put("elementId", id);
                if (exact && place.group(2) != null) {
                    one.put("script", place.group(2));
                    one.put("line", Integer.parseInt(place.group(3)));
                }
                if (!exact && id <= 1) {
                    List<Long> places = placesOf(message, xml);
                    // The whole report is not a place to go to
                    one.remove("elementId");
                    if (places.size() == 1) one.put("elementId", places.get(0));
                    else if (!places.isEmpty()) one.put("places", places);
                }
                one.put("count", 1);
                out.put(id + message, one);
            }
        }
        return List.copyOf(out.values());
    }

    /** The elements whose own scripts and formulas contain the name of the error. None when there are too many to help. */
    private static List<Long> placesOf(String message, byte[] xml) {
        String name = NAMES.stream().map(p -> p.matcher(message)).filter(Matcher::find).map(m -> m.group(1)).findFirst().orElse(null);
        if (name == null) return List.of();
        Pattern word = Pattern.compile("(?<![\\w$])" + Pattern.quote(name) + "(?![\\w$])");
        Set<Long> found = new LinkedHashSet<>();
        Deque<Long> owners = new ArrayDeque<>();
        XMLInputFactory factory = XMLInputFactory.newInstance();
        factory.setProperty(XMLInputFactory.SUPPORT_DTD, false);
        factory.setProperty(XMLInputFactory.IS_COALESCING, true);
        try {
            factory.setProperty(XMLInputFactory.IS_SUPPORTING_EXTERNAL_ENTITIES, false);
            XMLStreamReader in = factory.createXMLStreamReader(new ByteArrayInputStream(xml));
            try {
                // A script or a formula, not a name or a query
                boolean code = false;
                while (in.hasNext()) {
                    switch (in.next()) {
                        case XMLStreamConstants.START_ELEMENT -> {
                            String id = in.getAttributeValue(null, "id");
                            owners.push(id != null && id.matches("\\d{1,18}") ? Long.valueOf(id) : owners.isEmpty() ? 0L : owners.peek());
                            String tag = in.getLocalName();
                            code = tag.equals("method") || tag.equals("expression") || "javascript".equals(in.getAttributeValue(null, "type"))
                                || tag.equals("text-property") && "content".equals(in.getAttributeValue(null, "name"));
                        }
                        case XMLStreamConstants.CHARACTERS, XMLStreamConstants.CDATA -> {
                            if (code && !owners.isEmpty() && word.matcher(in.getText()).find()) found.add(owners.peek());
                        }
                        case XMLStreamConstants.END_ELEMENT -> {
                            owners.pop();
                            code = false;
                        }
                        default -> { }
                    }
                }
            } finally {
                in.close();
            }
        } catch (XMLStreamException e) {
            return List.of();
        }
        return found.size() > MAX_PLACES ? List.of() : List.copyOf(found);
    }

    /** "has error and can not be run" or "see error details" names nothing: add the element and the line of each error that BIRT found. */
    static Exception explained(Exception failure, List<?> errors, byte[] xml) {
        Set<String> lines = new LinkedHashSet<>();
        for (Throwable cause = failure; cause != null && lines.isEmpty(); cause = cause.getCause()) {
            if (!(cause instanceof DesignFileException file)) continue;
            for (Object o : file.getErrorList()) {
                if (!(o instanceof ErrorDetail d)) continue;
                String name = d.getElement() == null ? null : d.getElement().getName();
                lines.add((name == null ? "" : name + ", ") + "line " + d.getLineNo() + ": " + DataService.redactAddress(d.getMessage()));
            }
        }
        List<Map<String, Object>> problems = of(errors == null || errors.isEmpty() ? List.of(failure) : errors, xml);
        for (Map<String, Object> error : errors == null || errors.isEmpty() ? List.<Map<String, Object>>of() : problems) lines.add(String.valueOf(error.get("message")));
        String text = message(failure);
        lines.removeIf(text::contains);
        return new Failed(lines.isEmpty() ? text : text + "\n" + String.join("\n", lines), failure, problems);
    }

    /** The message of BIRT, and the first cause when it says something else: "Unhandled exception" alone helps nobody. */
    private static String message(Object error) {
        if (!(error instanceof Throwable t)) return DataService.redactAddress(String.valueOf(error));
        String text = t.getMessage() == null ? t.getClass().getSimpleName() : t.getMessage();
        Throwable root = t;
        for (int depth = 0; root.getCause() != null && depth < 20; depth++) root = root.getCause();
        if (root.getMessage() != null && !text.contains(root.getMessage())) text += "\n" + root.getMessage();
        text = DataService.redactAddress(text);
        // The end holds the cause: shorten the middle, often a long query
        if (text.length() > MAX_LENGTH) text = text.substring(0, MAX_LENGTH / 2) + " ... " + text.substring(text.length() - MAX_LENGTH / 2);
        return text.strip();
    }
}
