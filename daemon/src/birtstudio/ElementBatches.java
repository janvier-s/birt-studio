package birtstudio;

import static birtstudio.OpenReport.*;

import org.eclipse.birt.report.model.api.*;

import java.util.*;

/** One change made to several elements: one undo step, or no change at all when one is refused. */
final class ElementBatches {
    private record Edit(long id, String name, Object value) {}

    /**
     * `{ ids, name, value }`, or `{ edits: [{ id, name, value }] }`. An empty value clears the property.
     * An element whose kind does not have the property is left alone and counted in `skipped`.
     */
    static Map<String, Object> setProperties(Map<String, Object> body) throws Exception {
        List<Edit> edits = new ArrayList<>();
        if (body.get("edits") instanceof List<?> list) {
            for (Object entry : list) {
                if (!(entry instanceof Map<?, ?> edit)) throw new IllegalArgumentException("Each edit needs an id and a property name");
                edits.add(new Edit(idOf(edit.get("id")), nameOf(edit.get("name")), edit.get("value")));
            }
        } else {
            String name = nameOf(body.get("name"));
            for (long id : idsOf(body)) edits.add(new Edit(id, name, body.get("value")));
        }
        if (edits.isEmpty()) throw new IllegalArgumentException("No changes given");

        List<Edit> own = new ArrayList<>();
        for (Edit edit : edits) {
            if (findElement(edit.id()).getPropertyDefn(edit.name()) == null) continue;
            // A name belongs to one element, and changing it changes what reads it
            if ("name".equals(edit.name())) throw new IllegalArgumentException("Names are changed one by one");
            own.add(edit);
        }
        Map<String, Object> counts = Map.of("applied", own.size(), "skipped", edits.size() - own.size());
        // Nothing to undo either
        if (own.isEmpty()) return counts;

        CommandStack cs = currentDesign.getCommandStack();
        cs.startTrans("Format (" + own.stream().map(Edit::id).distinct().count() + ")");
        try {
            for (Edit edit : own) {
                DesignElementHandle h = findElement(edit.id());
                ElementEdits.requireNoContents(h, edit.name());
                ElementEdits.setSmartProperty(h, edit.name(), edit.value());
            }
            cs.commit();
        } catch (Throwable t) {
            cs.rollback();
            if (t instanceof Error err) throw err;
            if (t instanceof Exception ex) throw ex;
            throw new RuntimeException(t);
        }
        return counts;
    }

    /** Deletes the elements of `ids`. What is inside another one of them goes with it. */
    static int delete(Map<String, Object> body) throws Exception {
        Set<Long> ids = idsOf(body);
        if (ids.isEmpty()) throw new IllegalArgumentException("No elements given");
        List<DesignElementHandle> tops = new ArrayList<>();
        for (long id : ids) {
            DesignElementHandle h = findElement(id);
            if (h instanceof ModuleHandle) throw new IllegalArgumentException("The report itself cannot be deleted");
            if (!insideOneOf(h, ids)) tops.add(h);
        }
        boolean agreed = Boolean.TRUE.equals(body.get("agreed"));
        CommandStack cs = currentDesign.getCommandStack();
        cs.startTrans("Delete (" + tops.size() + ")");
        try {
            for (DesignElementHandle h : tops) {
                // Gone with a column or a row deleted just before
                if (currentDesign.getElementByID(h.getID()) == null) continue;
                // Asked in turn: what used it may just have been deleted
                if (!agreed) References.requireUnused(h);
                ElementPlaces.deleteElement(h);
            }
            cs.commit();
        } catch (Throwable t) {
            cs.rollback();
            if (t instanceof Error err) throw err;
            if (t instanceof Exception ex) throw ex;
            throw new RuntimeException(t);
        }
        return tops.size();
    }

    private static boolean insideOneOf(DesignElementHandle h, Set<Long> ids) {
        for (DesignElementHandle up = h.getContainer(); up != null; up = up.getContainer()) {
            if (ids.contains(up.getID())) return true;
        }
        return false;
    }

    private static Set<Long> idsOf(Map<String, Object> body) {
        if (!(body.get("ids") instanceof List<?> list)) throw new IllegalArgumentException("A list of ids is needed");
        Set<Long> ids = new LinkedHashSet<>();
        for (Object id : list) ids.add(idOf(id));
        return ids;
    }

    private static long idOf(Object id) {
        if (id instanceof Number n) return n.longValue();
        throw new IllegalArgumentException("Not an element id: " + id);
    }

    private static String nameOf(Object name) {
        if (name instanceof String s && !s.isBlank()) return s;
        throw new IllegalArgumentException("A property name is needed");
    }
}
