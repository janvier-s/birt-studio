package birtstudio;

import org.eclipse.birt.report.model.api.CommandStack;
import org.eclipse.birt.report.model.api.OdaDataSourceHandle;
import org.eclipse.birt.report.model.api.ReportDesignHandle;
import org.eclipse.birt.report.model.api.ScalarParameterHandle;
import org.eclipse.birt.report.model.api.activity.SemanticException;

import java.util.ArrayList;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;

/**
 * The database address and logins written in an Axelor report. Axelor's build refuses such a report (its task
 * CheckCredentialsInRptdesign): the same six rules, on every data source instead of the last one.
 */
final class AxelorCredentials {
    private AxelorCredentials() {}

    /** The only address the build accepts */
    static final String STANDARD = "jdbc:postgresql://localhost:5432/";

    /** What the build refuses: {place, elementId}. The values stay here: one of them is a password. */
    static List<Map<String, Object>> find(ReportDesignHandle design, String xml) {
        return AxelorRender.isAxelor(xml) ? scan(design) : List.of();
    }

    /** The same, for a report that the user says is made for Axelor */
    static List<Map<String, Object>> scan(ReportDesignHandle design) {
        List<Map<String, Object>> found = new ArrayList<>();
        for (Object o : design.getAllParameters()) {
            if (!(o instanceof ScalarParameterHandle p)) continue;
            List<?> values = p.getDefaultValueList();
            if (values == null || values.isEmpty() || values.get(0) == null) continue;
            String name = String.valueOf(p.getName());
            boolean refused = switch (name) {
                case "DBName" -> !STANDARD.equals(String.valueOf(values.get(0)));
                case "UserName", "Password" -> true;
                default -> false;
            };
            if (refused) found.add(place(name, p.getID()));
        }
        for (Object o : design.getAllDataSources()) {
            if (!(o instanceof OdaDataSourceHandle source)) continue;
            String url = source.getStringProperty("odaURL");
            if (url != null && !STANDARD.equals(url)) found.add(place("odaURL", source.getID()));
            for (String login : List.of("odaUser", "odaPassword")) {
                if (source.getStringProperty(login) != null) found.add(place(login, source.getID()));
            }
        }
        return found;
    }

    private static Map<String, Object> place(String name, long id) {
        Map<String, Object> out = new LinkedHashMap<>();
        out.put("place", name);
        out.put("elementId", id);
        return out;
    }

    /** Takes them all out, in one step to undo */
    static int clean(ReportDesignHandle design, String xml) throws SemanticException {
        List<Map<String, Object>> found = find(design, xml);
        if (found.isEmpty()) return 0;
        CommandStack steps = design.getCommandStack();
        steps.startTrans("Remove the Axelor logins");
        try {
            for (Map<String, Object> one : found) {
                String name = (String) one.get("place");
                var element = design.getElementByID((Long) one.get("elementId"));
                if (element instanceof ScalarParameterHandle p) p.setDefaultValueList("DBName".equals(name) ? List.of(STANDARD) : null);
                else element.setProperty(name, "odaURL".equals(name) ? STANDARD : null);
            }
            steps.commit();
        } catch (Throwable t) {
            steps.rollback();
            if (t instanceof Error err) throw err;
            if (t instanceof SemanticException ex) throw ex;
            if (t instanceof RuntimeException ex) throw ex;
            throw new RuntimeException(t);
        }
        return found.size();
    }
}
