package birtstudio;

import static birtstudio.DataService.*;
import org.eclipse.birt.report.model.api.*;
import org.eclipse.birt.report.model.api.metadata.IElementPropertyDefn;

import java.util.*;
import java.util.regex.Pattern;

final class DataSqlGuard {
    private static final Pattern DDL_PATTERN = Pattern.compile(
        // The words of the AI permissions (server/ai-permissions.mjs)
        "\\b(INSERT|UPDATE|DELETE|MERGE|UPSERT|INTO|DROP|CREATE|ALTER|TRUNCATE|CALL|EXEC|EXECUTE|GRANT|REVOKE|DENY|LOCK|BACKUP|RESTORE"
            + "|SHUTDOWN|KILL|DBCC|BULK|RECONFIGURE|OPENROWSET|OPENQUERY|OPENDATASOURCE|WAITFOR|HANDLER|DECLARE|BEGIN|COMMIT|ROLLBACK)\\b",
        Pattern.CASE_INSENSITIVE
    );
    // Match commands at statement boundaries so SELECT REPLACE(...) stays a read.
    private static final Pattern WRITE_COMMAND = Pattern.compile(
        "(?:REPLACE|RENAME|COPY|VACUUM|ATTACH|DETACH|LOAD|IMPORT|EXPORT|REINDEX)\\b", Pattern.CASE_INSENSITIVE);
    private static final Pattern PREFIX = Pattern.compile("\\s+|/\\*[\\s\\S]*?\\*/|--[^\\r\\n]*");
    /** Scripts that dynamically set or construct SQL on a data set bypass static SQL keyword scanning. */
    private static final Pattern MUTATES_QUERY = Pattern.compile(
        "(?i)\\b(?:setQueryText|queryText)\\b|this\\s*\\[|\\beval\\s*\\(|\\bFunction\\s*\\(");

    static boolean hasDdlStatements(String queryText) {
        if (queryText == null || queryText.isBlank()) return false;
        // Keep checking the original too, including executable comments and scripts.
        if (DDL_PATTERN.matcher(queryText).find()) return true;
        var prefix = PREFIX.matcher(queryText);
        var command = WRITE_COMMAND.matcher(queryText);
        int end = queryText.length();
        for (int start = 0; start < end;) {
            int pos = start;
            while (prefix.region(pos, end).lookingAt()) pos = prefix.end();
            if (command.region(pos, end).lookingAt()) return true;
            int separator = queryText.indexOf(';', pos);
            if (separator < 0) break;
            start = separator + 1;
        }
        return false;
    }

    static boolean hasDdlStatements(DataSetHandle dsh) {
        // They run the queries of others
        if (dsh instanceof JointDataSetHandle || dsh instanceof DerivedDataSetHandle) {
            return !writingQueries((ReportDesignHandle) dsh.getModuleHandle()).isEmpty();
        }
        return writingQuery(dsh) != null;
    }

    /** The query, or the code that makes it, when it may change the database. Null when it only reads. */
    private static String writingQuery(DataSetHandle dsh) {
        if (!(dsh instanceof OdaDataSetHandle odsh)) return null;
        if (hasDdlStatements(odsh.getQueryText())) return odsh.getQueryText();
        String bound = odsh.getPropertyBinding("queryText");
        if (bound != null && !bound.isBlank()) return bound;
        String script = writingScript(odsh);
        if (script != null) return script;
        DataSourceHandle src = odsh.getDataSource();
        return src != null ? writingScript(src) : null;
    }

    private static String writingScript(DesignElementHandle h) {
        for (IElementPropertyDefn method : h.getDefn().getMethods()) {
            PropertyHandle ph = h.getPropertyHandle(method.getName());
            if (ph == null || !ph.isLocal()) continue;
            String script = ph.getStringValue();
            if (script != null && !script.isBlank() && (hasDdlStatements(script) || MUTATES_QUERY.matcher(script).find())) return script;
        }
        return null;
    }

    /** What a render would run and that may change the database: {name, source, text}. */
    static List<Map<String, Object>> writingQueries(ReportDesignHandle design) {
        List<Map<String, Object>> out = new ArrayList<>();
        for (Object o : design.getAllDataSets()) {
            if (!(o instanceof DataSetHandle dsh)) continue;
            String text = writingQuery(dsh);
            if (text != null) out.add(Map.of("name", String.valueOf(dsh.getName()), "source", str(dsh.getDataSourceName(), ""), "text", text));
        }
        for (String name : List.of("initialize", "beforeFactory")) {
            String script = design.getStringProperty(name);
            if (script != null && !script.isBlank() && Pattern.compile("(?i)\\b(?:setQueryText|queryText)\\b").matcher(script).find()) {
                out.add(Map.of("name", name, "source", "", "text", script));
            }
        }
        return out;
    }
}
