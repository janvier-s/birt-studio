package birtstudio;

import org.eclipse.birt.report.engine.api.EngineException;
import org.eclipse.birt.report.model.api.DesignFileException;
import org.eclipse.birt.report.model.api.ErrorDetail;

import java.util.LinkedHashMap;
import java.util.LinkedHashSet;
import java.util.List;
import java.util.Map;
import java.util.Set;

/** The errors of a render, once each: BIRT repeats an error for every row of a table. */
final class RenderProblems {
    private static final int MAX = 5;
    private static final int MAX_LENGTH = 400;

    private RenderProblems() {}

    static List<Map<String, Object>> of(List<?> errors) {
        Map<String, Map<String, Object>> out = new LinkedHashMap<>();
        for (Object error : errors) {
            String message = message(error);
            long id = error instanceof EngineException e ? e.getElementID() : -1;
            Map<String, Object> one = out.get(id + message);
            if (one != null) {
                one.put("count", (Integer) one.get("count") + 1);
            } else if (out.size() < MAX) {
                one = new LinkedHashMap<>();
                one.put("message", message);
                if (id > 0) one.put("elementId", id);
                one.put("count", 1);
                out.put(id + message, one);
            }
        }
        return List.copyOf(out.values());
    }

    /** "has error and can not be run" or "see error details" names nothing: add the element and the line of each error that BIRT found. */
    static Exception explained(Exception failure, List<?> errors) {
        Set<String> lines = new LinkedHashSet<>();
        for (Throwable cause = failure; cause != null && lines.isEmpty(); cause = cause.getCause()) {
            if (!(cause instanceof DesignFileException file)) continue;
            for (Object o : file.getErrorList()) {
                if (!(o instanceof ErrorDetail d)) continue;
                String name = d.getElement() == null ? null : d.getElement().getName();
                lines.add((name == null ? "" : name + ", ") + "line " + d.getLineNo() + ": " + d.getMessage());
            }
        }
        for (Map<String, Object> error : of(errors == null ? List.of() : errors)) lines.add(String.valueOf(error.get("message")));
        String text = message(failure);
        lines.removeIf(text::contains);
        return lines.isEmpty() ? failure : new IllegalStateException(text + "\n" + String.join("\n", lines), failure);
    }

    /** The message of BIRT, and the first cause when it says something else: "Unhandled exception" alone helps nobody. */
    private static String message(Object error) {
        if (!(error instanceof Throwable t)) return String.valueOf(error);
        String text = t.getMessage() == null ? t.getClass().getSimpleName() : t.getMessage();
        Throwable root = t;
        for (int depth = 0; root.getCause() != null && depth < 20; depth++) root = root.getCause();
        if (root.getMessage() != null && !text.contains(root.getMessage())) text += "\n" + root.getMessage();
        // The end holds the cause: shorten the middle, often a long query
        if (text.length() > MAX_LENGTH) text = text.substring(0, MAX_LENGTH / 2) + " ... " + text.substring(text.length() - MAX_LENGTH / 2);
        return text.strip();
    }
}
