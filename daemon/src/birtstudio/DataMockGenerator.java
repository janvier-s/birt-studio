package birtstudio;

import static birtstudio.DataService.*;
import birtstudio.DataPreviewService.PreviewResult;

import java.util.*;

final class DataMockGenerator {
    static PreviewResult buildMockPreview(
        long dataSetId,
        String dataSetName,
        List<Map<String, Object>> cachedColumns,
        int maxRows,
        long t0,
        String fallbackReason,
        List<String> warnings
    ) {
        // Without known columns there is nothing to make up: the page says so
        List<Map<String, Object>> cols = cachedColumns == null ? List.of() : cachedColumns;
        int count = cols.isEmpty() ? 0 : Math.min(maxRows, 15);
        List<Map<String, Object>> rows = new ArrayList<>(count);
        for (int i = 0; i < count; i++) {
            Map<String, Object> row = new LinkedHashMap<>();
            for (Map<String, Object> c : cols) {
                String colName = str(c.get("name"), "col");
                String dataType = normalizeDataType(str(c.get("dataType"), "string"));
                row.put(colName, generateMockValue(colName, dataType, i));
            }
            rows.add(row);
        }

        long elapsedMs = System.currentTimeMillis() - t0;
        Map<String, Object> out = new LinkedHashMap<>();
        out.put("ok", true);
        out.put("mode", "mock");
        out.put("dataSetId", dataSetId);
        out.put("dataSetName", dataSetName);
        out.put("columns", cols);
        out.put("rows", rows);
        out.put("rowCount", rows.size());
        out.put("elapsedMs", elapsedMs);
        out.put("fallbackReason", fallbackReason);
        out.put("warnings", warnings);
        return new PreviewResult(200, out);
    }

    private static Object generateMockValue(String colName, String dataType, int i) {
        return switch (dataType) {
            case "integer" -> 1001 + i;
            case "decimal", "float" -> Math.round(125.50 * (i + 1) * 100.0) / 100.0;
            case "boolean" -> (i % 2 == 0);
            case "date" -> String.format("2026-01-%02d", (i % 28) + 1);
            case "date-time" -> String.format("2026-01-%02dT09:%02d:00Z", (i % 28) + 1, (i * 5) % 60);
            case "time" -> String.format("09:%02d:00", (i * 5) % 60);
            default -> generateSmartMockString(colName, i);
        };
    }

    private static final List<String> SAMPLE_LINES = List.of("Classic Cars", "Motorcycles", "Planes", "Ships", "Trains");
    private static final List<String> SAMPLE_COUNTRIES = List.of("USA", "France", "Germany", "Japan", "UK");
    private static final List<String> SAMPLE_CITIES = List.of("San Francisco", "Paris", "Berlin", "Tokyo", "London");
    private static final List<String> SAMPLE_STATUSES = List.of("Active", "Pending", "Completed");

    private static String generateSmartMockString(String colName, int i) {
        String lower = colName.toLowerCase(Locale.ROOT);
        if (lower.contains("email")) return "user" + (i + 1) + "@example.com";
        if (lower.contains("invoice") || lower.contains("inv")) return String.format("INV-2026-%03d", i + 1);
        if (lower.contains("order")) return String.format("ORD-2026-%03d", i + 1);
        if (lower.contains("customer") || lower.contains("client")) return "Customer " + (i + 1);
        if (lower.contains("productline") || lower.contains("category")) return SAMPLE_LINES.get(i % SAMPLE_LINES.size());
        if (lower.contains("product") || lower.contains("item")) return "Product " + (i + 1);
        if (lower.contains("country")) return SAMPLE_COUNTRIES.get(i % SAMPLE_COUNTRIES.size());
        if (lower.contains("city")) return SAMPLE_CITIES.get(i % SAMPLE_CITIES.size());
        if (lower.contains("status") || lower.contains("state")) return SAMPLE_STATUSES.get(i % SAMPLE_STATUSES.size());
        if (lower.contains("code") || lower.contains("sku")) return String.format("CODE-%04d", 100 + i);
        return colName + " " + (i + 1);
    }
}
