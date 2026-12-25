package birtstudio;

import org.eclipse.birt.report.engine.api.EngineException;

import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;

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
