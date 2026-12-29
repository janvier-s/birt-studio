package birtstudio;

import org.eclipse.birt.report.model.api.*;
import org.eclipse.birt.report.model.api.elements.DesignChoiceConstants;

import java.util.*;

/** The variables that scripts and formulas share as vars["Name"]: one value for the whole report, or one for each page. */
final class PageVariableService {
    private PageVariableService() {}

    /** The file gives them no lasting ID: the name is what identifies one. */
    static List<Map<String, Object>> list(ReportDesignHandle design) {
        List<Map<String, Object>> out = new ArrayList<>();
        for (VariableElementHandle v : ExpressionService.pageVariables(design)) {
            Map<String, Object> one = new LinkedHashMap<>();
            one.put("id", v.getID());
            one.put("name", v.getName());
            one.put("type", DesignChoiceConstants.VARIABLE_TYPE_PAGE.equals(v.getType()) ? "page" : "report");
            one.put("value", ExpressionService.find(v, "value").text());
            out.add(one);
        }
        return out;
    }

    /** `body`: {op, oldName or id, name, type, value, agreed}. One undo step. */
    static void change(ReportDesignHandle design, Map<String, Object> body) throws Exception {
        String op = String.valueOf(body.get("op"));
        if ("add".equals(op)) {
            String name = nameOf(design, body.get("name"), null);
            String type = typeOf(body.get("type") == null ? "report" : body.get("type"));
            inOneStep(design, "Add Variable", () -> {
                VariableElementHandle v = design.getElementFactory().newVariableElement(name);
                v.setType(type);
                write(v, body.get("value"));
                design.getPropertyHandle(ExpressionService.PAGE_VARIABLES).add(v);
            });
            return;
        }
        VariableElementHandle v = find(design, body);
        String old = v.getName();
        if ("remove".equals(op)) {
            List<Long> users = Boolean.TRUE.equals(body.get("agreed")) ? List.of() : Renames.usersOfVariable(design, old);
            if (!users.isEmpty()) {
                throw new References.Question("IN_USE", "\"" + old + "\" was not deleted: it is used by "
                    + String.join(", ", users.stream().map(id -> "#" + id).toList()) + ". Change them first.", Map.of("name", old, "ids", users));
            }
            inOneStep(design, "Delete Variable", v::drop);
            return;
        }
        DatasetRules.requireOp(op, "update");
        String name = body.containsKey("name") ? nameOf(design, body.get("name"), old) : old;
        String type = body.get("type") == null ? null : typeOf(body.get("type"));
        inOneStep(design, "Edit Variable", () -> {
            if (type != null) v.setType(type);
            if (body.containsKey("value")) write(v, body.get("value"));
            if (!name.equals(old)) {
                v.setName(name);
                Renames.followVariable(design, old, name);
            }
        });
    }

    private static void write(VariableElementHandle v, Object value) throws Exception {
        String text = DatasetRules.text(value);
        ExpressionService.Place place = ExpressionService.find(v, "value");
        if (Objects.equals(text, DatasetRules.text(place.text()))) return;
        v.setExpressionProperty("value", text == null ? null : new Expression(text, ExpressionType.JAVASCRIPT));
    }

    private static VariableElementHandle find(ReportDesignHandle design, Map<String, Object> body) {
        Object by = body.get("oldName") != null ? body.get("oldName") : body.get("id") == null ? body.get("name") : null;
        for (VariableElementHandle v : ExpressionService.pageVariables(design)) {
            if (by != null ? by.equals(v.getName()) : body.get("id") instanceof Number id && id.longValue() == v.getID()) return v;
        }
        throw new IllegalArgumentException("No variable \"" + (by != null ? by : body.get("id")) + "\" in this report.");
    }

    private static String nameOf(ReportDesignHandle design, Object given, String own) {
        String name = DatasetRules.required(given, "name").trim();
        for (VariableElementHandle v : ExpressionService.pageVariables(design)) {
            if (name.equals(v.getName()) && !name.equals(own)) {
                throw new ExpressionService.Conflict("NAME_TAKEN", "There is already a variable named \"" + name + "\".", name);
            }
        }
        return name;
    }

    private static String typeOf(Object given) {
        return switch (String.valueOf(given)) {
            case "page" -> DesignChoiceConstants.VARIABLE_TYPE_PAGE;
            case "report" -> DesignChoiceConstants.VARIABLE_TYPE_REPORT;
            default -> throw new IllegalArgumentException("type must be page or report.");
        };
    }

    private interface Change {
        void make() throws Exception;
    }

    private static void inOneStep(ReportDesignHandle design, String label, Change change) throws Exception {
        CommandStack cs = design.getCommandStack();
        cs.startTrans(label);
        try {
            change.make();
            cs.commit();
        } catch (Throwable t) {
            cs.rollback();
            if (t instanceof Error err) throw err;
            if (t instanceof Exception ex) throw ex;
            throw new RuntimeException(t);
        }
    }
}
