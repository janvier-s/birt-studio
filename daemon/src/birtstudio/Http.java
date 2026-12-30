package birtstudio;

import com.sun.net.httpserver.HttpExchange;

import java.io.*;
import java.net.URLDecoder;
import java.nio.charset.StandardCharsets;
import java.util.*;

/** Reads the calls and writes the answers. */
final class Http {
    static long parseId(String s) {
        return Long.parseLong(s.replaceAll("[^0-9]", ""));
    }

    static Map<String, Object> readJsonBody(HttpExchange ex) throws IOException {
        return Json.parseObject(new String(readBody(ex), StandardCharsets.UTF_8));
    }

    /** Never more than the limit in memory, whatever length the caller announced, or did not */
    private static byte[] readBody(HttpExchange ex) throws IOException {
        long max = Limits.BODY_BYTES;
        try (InputStream input = ex.getRequestBody()) {
            byte[] body = announced(ex) > max ? null : input.readNBytes((int) max + 1);
            if (body != null && body.length <= max) return body;
            // Read on for a while and forgotten: a caller that is still sending would not see the answer
            byte[] forgotten = new byte[65536];
            for (long left = 4 * max; left > 0;) {
                int read = input.read(forgotten);
                if (read < 0) break;
                left -= read;
            }
        }
        throw new Limits.TooLarge("This request is larger than " + Limits.megabytes(max) + ". See BIRT_MAX_BODY_BYTES.");
    }

    private static long announced(HttpExchange ex) {
        try {
            return Long.parseLong(ex.getRequestHeaders().getFirst("Content-Length"));
        } catch (NumberFormatException none) {
            return -1;
        }
    }

    static Map<String, String> parseQuery(String raw) {
        Map<String, String> map = new LinkedHashMap<>();
        if (raw == null || raw.isEmpty()) return map;
        for (String pair : raw.split("&")) {
            int eq = pair.indexOf('=');
            if (eq > 0) {
                String k = URLDecoder.decode(pair.substring(0, eq), StandardCharsets.UTF_8);
                String v = URLDecoder.decode(pair.substring(eq + 1), StandardCharsets.UTF_8);
                map.put(k, v);
            }
        }
        return map;
    }

    static void sendJson(HttpExchange ex, int status, Object data) throws IOException {
        byte[] bytes = Json.stringify(data).getBytes(StandardCharsets.UTF_8);
        ex.getResponseHeaders().set("Content-Type", "application/json; charset=utf-8");
        ex.sendResponseHeaders(status, bytes.length);
        try (OutputStream os = ex.getResponseBody()) {
            os.write(bytes);
        }
    }

    static void sendError(HttpExchange ex, int status, String message) throws IOException {
        Map<String, Object> err = new LinkedHashMap<>();
        err.put("ok", false);
        err.put("error", message);
        sendJson(ex, status, err);
    }
}
