package birtstudio;

import static birtstudio.Http.*;
import static birtstudio.OpenReport.*;

import org.eclipse.birt.report.model.api.elements.DesignChoiceConstants;
import com.sun.net.httpserver.HttpExchange;
import org.eclipse.birt.report.engine.api.*;
import org.eclipse.birt.report.model.api.*;

import java.io.*;
import java.net.URLEncoder;
import java.nio.charset.StandardCharsets;
import java.util.*;

/** Makes the PDF, HTML, Word, Excel or PowerPoint file of a report, and keeps what the preview asks for afterwards. */
final class ReportRender {
    /**
     * A render runs every query of the report: those that may change the database need the agreement of the user, as in
     * the data preview. `accepted` is the mark of the report as it was shown: after any change it asks again.
     */
    static void requireNothingWrites() {
        List<Map<String, Object>> queries = DataSqlGuard.writingQueries(currentDesign);
        if (!queries.isEmpty()) throw new References.Question("READ_ONLY_CONNECTION", "Not rendered: this report has SQL that may change the database ("
            + String.join(", ", queries.stream().map(q -> String.valueOf(q.get("name"))).toList()) + "), and the chosen connection only reads.", Map.of("queries", queries));
    }

    static void requireNoWriting(byte[] xml, Object accepted) throws Exception {
        List<Map<String, Object>> queries = DataSqlGuard.writingQueries(currentDesign);
        if (queries.isEmpty()) return;
        String mark = HexFormat.of().formatHex(java.security.MessageDigest.getInstance("SHA-256").digest(xml));
        if (mark.equals(accepted)) return;
        throw new References.Question("DDL_BLOCKED", "Not rendered: this report has SQL that may change the database ("
            + String.join(", ", queries.stream().map(q -> String.valueOf(q.get("name"))).toList()) + "). Only the user can accept it.",
            Map.of("mark", mark, "queries", queries));
    }

    /** Images are written into the page itself: a browser refuses to load local files, and a downloaded report stays complete. */
    private static final class InlineImages extends HTMLCompleteImageHandler {
        private final boolean untrusted;
        private final java.nio.file.Path reportDir;

        InlineImages(boolean untrusted, java.nio.file.Path reportDir) {
            this.untrusted = untrusted;
            this.reportDir = reportDir;
        }

        private boolean blocked(IImage image) {
            if (!untrusted) return false;
            String id = image.getID();
            if (id == null || id.isBlank()) return false;
            String lower = id.trim().toLowerCase(Locale.ROOT);
            if (lower.startsWith("data:")) return false;
            return !ReportResources.isInsideDir(reportDir, id);
        }

        @Override
        public String onURLImage(IImage image, Object context) {
            return blocked(image) ? "" : super.onURLImage(image, context);
        }

        @Override
        public String onFileImage(IImage image, Object context) {
            return blocked(image) ? "" : super.onFileImage(image, context);
        }

        @Override
        protected String handleImage(IImage image, Object context, String prefix, boolean needMap) {
            byte[] data = image.getImageData();
            if (data == null || data.length == 0) {
                return blocked(image) ? "" : super.handleImage(image, context, prefix, needMap);
            }
            String mime = image.getMimeType();
            if (mime == null || mime.isBlank()) mime = ElementImage.guessImageMime(String.valueOf(image.getExtension()));
            return "data:" + mime + ";base64," + Base64.getEncoder().encodeToString(data);
        }
    }

    /** Element positions of the last PDF previews, fetched separately by the preview panel. */
    private static final Map<String, List<long[]>> RENDER_MAPS = Collections.synchronizedMap(new LinkedHashMap<>() {
        @Override
        protected boolean removeEldestEntry(Map.Entry<String, List<long[]>> eldest) {
            return size() > 6;
        }
    });

    /** The report at save or PDF generation time. Later edits must not leak into a version. Given once. */
    private record RenderSource(String path, byte[] xml) {}

    private static final Map<String, RenderSource> RENDER_SOURCES = Collections.synchronizedMap(new LinkedHashMap<>() {
        @Override
        protected boolean removeEldestEntry(Map.Entry<String, RenderSource> eldest) {
            return size() > 3;
        }
    });

    static String rememberSource(String path, byte[] xml) {
        String key = UUID.randomUUID().toString();
        RENDER_SOURCES.put(key, new RenderSource(path, xml));
        return key;
    }

    static void sendRenderSource(HttpExchange ex, String key) throws IOException {
        RenderSource source = RENDER_SOURCES.remove(key);
        if (source == null) {
            sendError(ex, 404, "Unknown render: " + key);
            return;
        }
        ex.getResponseHeaders().set("Content-Type", "application/xml; charset=utf-8");
        ex.getResponseHeaders().set("X-Report-Path", URLEncoder.encode(source.path(), StandardCharsets.UTF_8).replace("+", "%20"));
        ex.sendResponseHeaders(200, source.xml().length);
        try (OutputStream os = ex.getResponseBody()) {
            os.write(source.xml());
        }
    }

    private static String rememberAreas(List<long[]> areas) {
        String key = UUID.randomUUID().toString();
        RENDER_MAPS.put(key, areas);
        return key;
    }

    /** One {page, id, x, y, width, height} per drawn box, in points from the top left of the page. */
    static Map<String, Object> describeAreas(String key) {
        List<long[]> areas = RENDER_MAPS.get(key);
        if (areas == null) throw new IllegalArgumentException("Unknown preview: " + key);
        List<Object> rows = new ArrayList<>(areas.size());
        for (long[] a : areas) {
            rows.add(List.of(a[0], a[1], a[2] / 1000.0, a[3] / 1000.0, a[4] / 1000.0, a[5] / 1000.0));
        }
        Map<String, Object> out = new LinkedHashMap<>();
        out.put("areas", rows);
        return out;
    }

    /** What the app can make of a report, with the type of its file */
    static final Map<String, String> RENDER_TYPES = Map.of(
        "PDF", "application/pdf",
        "HTML", "text/html; charset=utf-8",
        "DOCX", "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
        "XLSX", "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
        "PPTX", "application/vnd.openxmlformats-officedocument.presentationml.presentation");

    static void renderReport(HttpExchange ex, byte[] xmlBytes, String baseName, String format, Map<String, Object> asked, Map<?, ?> body, ReportTrust.Guard guard, RenderJob job) throws Exception {
        long t0 = System.currentTimeMillis();
        FontService.waitFor(xmlBytes);
        job.working();
        IReportRunnable runnable;
        IRunAndRenderTask task;
        try {
            runnable = guard != null
                ? Engines.reportEngine.openReportDesign(baseName, new ByteArrayInputStream(xmlBytes), ReportResources.confined(baseName))
                : Engines.reportEngine.openReportDesign(baseName, new ByteArrayInputStream(xmlBytes));
            task = Engines.reportEngine.createRunAndRenderTask(runnable);
        } catch (EngineException e) {
            throw RenderProblems.explained(e, List.of(), xmlBytes);
        }
        try {
            List<Map<String, Object>> withoutAddress = dropImagesWithoutAddress(runnable);
            if (guard != null) withoutAddress.addAll(dropUntrustedImages(runnable, baseName));
            if ("PDF".equals(format) && Boolean.TRUE.equals(body.get("pdfUa"))) makeAccessible(runnable, baseName, AxelorRender.language(xmlBytes, asked, body.get("locale")), body.get("appLocale"));
            Map<String, Object> params = new HashMap<>(asked);
            if (runnable.getDesignHandle() instanceof ReportDesignHandle copy) params.putAll(DataService.useConnection(copy, body.get("connection")));
            if (!params.isEmpty()) {
                for (Map.Entry<String, Object> e : params.entrySet()) {
                    if (!ParameterList.given(e.getValue())) continue;
                    Object value = ParameterList.typed(runnable.getDesignHandle(), e.getKey(), e.getValue());
                    if (value instanceof Object[] several) task.setParameterValue(e.getKey(), several);
                    else task.setParameterValue(e.getKey(), value);
                }
            }
            Limits.Output out = new Limits.Output(Limits.RENDER_BYTES, task::cancel);
            List<long[]> areas = new ArrayList<>();
            if ("HTML".equals(format)) {
                HTMLRenderOption opt = new HTMLRenderOption();
                opt.setOutputFormat("html");
                opt.setOutputStream(out);
                opt.setEmbeddable(false);
                opt.setEnableInlineStyle(true);
                opt.setImageHandler(new InlineImages(guard != null, ReportResources.reportDir(baseName)));
                // Writes an `iid` on each item, so that the preview can tell which element was clicked
                opt.setEnableMetadata(true);
                opt.setMetadataFilter(element -> {
                    HashMap<String, Object> wanted = new HashMap<>();
                    wanted.put(IMetadataFilter.KEY_OUTPUT_IID, Boolean.TRUE);
                    return wanted;
                });
                task.setRenderOption(opt);
            } else if (!"PDF".equals(format)) {
                // The writers of BIRT with their usual settings, as when Axelor or a server makes the file
                RenderOption opt = new RenderOption();
                opt.setOutputFormat(format.toLowerCase(Locale.ROOT));
                opt.setOutputStream(out);
                // Otherwise each page break of the report starts a sheet
                if ("XLSX".equals(format) && Boolean.TRUE.equals(body.get("singleSheet"))) opt.setOption("ExcelEmitter.SingleSheet", Boolean.TRUE);
                task.setRenderOption(opt);
            } else {
                PDFRenderOption opt = new PDFRenderOption();
                opt.setOutputFormat("pdf");
                opt.setOutputStream(out);
                opt.setEmitterID(MappedPdfEmitter.ID);
                opt.setOption(MappedPdfEmitter.AREAS, areas);
                opt.setOption(MappedPdfEmitter.JOB, job);
                task.setRenderOption(opt);
            }

            AxelorRender.prepare(task, task.getRenderOption(), xmlBytes, params, body.get("locale"), body.get("timeZone"));
            job.follow(task);
            try {
                ScriptLimit.run(guard, job::stopped, () -> {
                    task.run();
                    return null;
                });
            } catch (Throwable e) {
                // The cause, not one of the many errors that follow from it
                out.check();
                if (e instanceof EngineException failed) throw RenderProblems.explained(failed, task.getErrors(), xmlBytes);
                throw e;
            } finally {
                if (guard != null) ReportTrust.require(List.of(), guard, xmlBytes);
            }
            out.check();
            long elapsed = System.currentTimeMillis() - t0;
            List<?> errors = task.getErrors();
            String errSummary = "";
            if (errors != null && !errors.isEmpty()) {
                StringBuilder sb = new StringBuilder();
                for (int i = 0; i < Math.min(errors.size(), 5); i++) {
                    if (i > 0) sb.append(" | ");
                    Object err = errors.get(i);
                    sb.append(err instanceof Throwable t && t.getMessage() != null ? t.getMessage() : String.valueOf(err));
                }
                errSummary = DataService.redactAddress(sb.toString()).replace('\n', ' ').replace('\r', ' ');
                if (errSummary.length() > 600) errSummary = errSummary.substring(0, 600) + "...";
            }

            List<Map<String, Object>> problems = new ArrayList<>(withoutAddress);
            if (errors != null) problems.addAll(RenderProblems.of(errors, xmlBytes));
            if (errSummary.isEmpty() && !problems.isEmpty()) errSummary = String.valueOf(problems.get(0).get("message"));

            job.done();
            ex.getResponseHeaders().set("Content-Type", RENDER_TYPES.get(format));
            ex.getResponseHeaders().set("X-Render-Ms", String.valueOf(elapsed));
            if (guard == null) ex.getResponseHeaders().set("X-Render-Trusted", "1");
            // Encoded: a header refuses most characters, and one accent would lose the whole preview
            ex.getResponseHeaders().set("X-Render-Errors", URLEncoder.encode(errSummary, StandardCharsets.UTF_8).replace("+", "%20"));
            if (!errSummary.isEmpty()) {
                ex.getResponseHeaders().set("X-Render-Problems",
                    URLEncoder.encode(Json.stringify(problems), StandardCharsets.UTF_8).replace("+", "%20"));
            }
            List<String> fonts = !"PDF".equals(format) ? List.of() : FontService.missing(xmlBytes);
            if (!fonts.isEmpty()) {
                ex.getResponseHeaders().set("X-Render-Missing-Fonts",
                    URLEncoder.encode(Json.stringify(fonts), StandardCharsets.UTF_8).replace("+", "%20"));
            }
            if (!areas.isEmpty()) ex.getResponseHeaders().set("X-Render-Map", rememberAreas(areas));
            if ("PDF".equals(format)) ex.getResponseHeaders().set("X-Render-Source", rememberSource(baseName, xmlBytes));
            ex.sendResponseHeaders(200, out.size());
            try (OutputStream os = ex.getResponseBody()) {
                // Without a second copy
                out.writeTo(os);
            }
        } finally {
            task.close();
        }
    }

    /**
     * Asks BIRT for a tagged PDF (PDF/UA-1), which screen readers can follow. It needs a language and a title: those the
     * report does not have are filled in, the language with that of the app when nothing else says it. This copy of the report is only for the render.
     */
    private static void makeAccessible(IReportRunnable runnable, String path, Locale language, Object appLocale) throws Exception {
        if (!(runnable.getDesignHandle() instanceof ReportDesignHandle design)) return;
        try {
            // An older engine without it must say so, not give a plain PDF under this name
            design.getClass().getMethod("setPdfUAConformance", String.class).invoke(design, "PDF.UA-1");
        } catch (NoSuchMethodException old) {
            throw new IllegalArgumentException("This version of BIRT cannot make an accessible PDF (PDF/UA).");
        }
        if (language != null || design.getLocale() == null) {
            design.setLocale(com.ibm.icu.util.ULocale.forLocale(language != null ? language
                : ElementEdits.isBlank(appLocale) ? Locale.getDefault() : Locale.forLanguageTag(String.valueOf(appLocale).trim().replace('_', '-'))));
        }
        if (ElementEdits.isBlank(design.getStringProperty("title"))) {
            String name = ElementEdits.isBlank(design.getDisplayName()) ? new File(String.valueOf(path)).getName().replaceFirst("\\.[^.]+$", "") : design.getDisplayName();
            design.setStringProperty("title", name);
        }
    }

    /**
     * BIRT gives up the whole report for one image whose address is still empty: render without it, and say which one.
     * This copy of the report is only for the render. An image with a script may get its address there: it stays.
     */
    private static List<Map<String, Object>> dropImagesWithoutAddress(IReportRunnable runnable) {
        List<Map<String, Object>> out = new ArrayList<>();
        if (!(runnable.getDesignHandle() instanceof ReportDesignHandle design)) return out;
        for (DesignElementHandle h : References.everything(design)) {
            if (!(h instanceof ImageHandle image) || !ElementEdits.isBlank(image.getOnPrepare()) || !ElementEdits.isBlank(image.getOnCreate()) || !ElementEdits.isBlank(image.getOnRender())) continue;
            String address = switch (String.valueOf(image.getSource())) {
                case DesignChoiceConstants.IMAGE_REF_TYPE_EMBED -> image.getImageName();
                case DesignChoiceConstants.IMAGE_REF_TYPE_EXPR -> image.getValueExpression();
                default -> image.getURI();
            };
            if (!ElementEdits.isBlank(address)) continue;
            try {
                image.drop();
            } catch (Exception partOfALibrary) {
                continue;
            }
            Map<String, Object> problem = new LinkedHashMap<>();
            problem.put("message", "Image " + (image.getName() == null ? "#" + image.getID() : "\"" + image.getName() + "\"") + " has no address: it is not shown.");
            problem.put("elementId", image.getID());
            problem.put("count", 1);
            out.add(problem);
        }
        return out;
    }

    /** When untrusted, drop remote URL or outside-folder images from the render copy so PDF/HTML/DOCX emitters never fetch them. */
    private static List<Map<String, Object>> dropUntrustedImages(IReportRunnable runnable, String baseName) {
        List<Map<String, Object>> out = new ArrayList<>();
        if (!(runnable.getDesignHandle() instanceof ReportDesignHandle design)) return out;
        java.nio.file.Path reportDir = ReportResources.reportDir(baseName);
        for (DesignElementHandle h : References.everything(design)) {
            if (!(h instanceof ImageHandle image)) continue;
            String source = String.valueOf(image.getSource());
            if (DesignChoiceConstants.IMAGE_REF_TYPE_EMBED.equals(source) || DesignChoiceConstants.IMAGE_REF_TYPE_EXPR.equals(source)) continue;
            String uri = image.getURI();
            if (ElementEdits.isBlank(uri)) continue;
            String cleaned = uri.trim();
            if (cleaned.length() >= 2 && ((cleaned.startsWith("\"") && cleaned.endsWith("\"")) || (cleaned.startsWith("'") && cleaned.endsWith("'")))) {
                cleaned = cleaned.substring(1, cleaned.length() - 1).trim();
            }
            if (cleaned.toLowerCase(Locale.ROOT).startsWith("data:") || ReportResources.isInsideDir(reportDir, cleaned)) continue;
            try {
                image.drop();
            } catch (Exception partOfALibrary) {
                continue;
            }
            Map<String, Object> problem = new LinkedHashMap<>();
            problem.put("message", "Image " + (image.getName() == null ? "#" + image.getID() : "\"" + image.getName() + "\"")
                + " points to a remote address or outside the report folder: trust the report to load it.");
            problem.put("elementId", image.getID());
            problem.put("count", 1);
            out.add(problem);
        }
        return out;
    }
}
