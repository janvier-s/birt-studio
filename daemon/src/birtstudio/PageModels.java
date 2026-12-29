package birtstudio;

import org.eclipse.birt.report.model.api.*;
import org.eclipse.birt.report.model.api.elements.DesignChoiceConstants;
import org.eclipse.birt.report.model.elements.interfaces.IStyleModel;

import java.util.List;
import java.util.Map;

/** New master pages: for example a landscape one, for an annex after portrait pages. */
final class PageModels {
    /** Kept from the page it starts from: a new page otherwise has the margins of BIRT, not those of the report */
    private static final List<String> KEPT = List.of("type", "width", "height", "orientation", "topMargin", "bottomMargin", "leftMargin", "rightMargin");
    private static final List<String> ORIENTATIONS = List.of(
        DesignChoiceConstants.PAGE_ORIENTATION_AUTO, DesignChoiceConstants.PAGE_ORIENTATION_PORTRAIT, DesignChoiceConstants.PAGE_ORIENTATION_LANDSCAPE);

    private PageModels() {}

    /**
     * One undo step. `from`: the item that starts the new pages; what follows it stays on them.
     * `like`: the page whose size and margins are taken, by default the first of the report.
     */
    static long add(ReportDesignHandle design, Map<String, Object> body) throws Exception {
        String name = body.get("name") == null ? "" : String.valueOf(body.get("name")).strip();
        if (name.isEmpty()) throw new IllegalArgumentException("Give the master page a name.");
        if (design.findMasterPage(name) != null) throw new ExpressionService.Conflict("PAGE_NAME", "A master page is already named \"" + name + "\".");
        String orientation = body.get("orientation") == null ? null : String.valueOf(body.get("orientation"));
        if (orientation != null && !ORIENTATIONS.contains(orientation)) throw new IllegalArgumentException("Unknown orientation: " + orientation);
        DesignElementHandle start = body.get("from") instanceof Number id ? inBody(design, id.longValue()) : null;
        DesignElementHandle like = body.get("like") instanceof Number id ? design.getElementByID(id.longValue()) : design.getMasterPages().get(0);
        if (like != null && !(like instanceof MasterPageHandle)) throw new IllegalArgumentException("Not a master page: #" + like.getID());

        CommandStack cs = design.getCommandStack();
        cs.startTrans("Add master page");
        try {
            SimpleMasterPageHandle page = design.getElementFactory().newSimpleMasterPage(name);
            design.getMasterPages().add(page);
            if (like != null) {
                for (String property : KEPT) {
                    Object value = like.getProperty(property);
                    if (value != null && like.getPropertyHandle(property).isLocal()) page.setProperty(property, value);
                }
            }
            if (orientation != null) turn(page, orientation);
            if (start != null) {
                start.setProperty(IStyleModel.MASTER_PAGE_PROP, name);
                start.setProperty(IStyleModel.PAGE_BREAK_BEFORE_PROP, DesignChoiceConstants.PAGE_BREAK_BEFORE_ALWAYS);
            }
            cs.commit();
            return page.getID();
        } catch (Throwable t) {
            cs.rollback();
            if (t instanceof Error err) throw err;
            if (t instanceof Exception ex) throw ex;
            throw new RuntimeException(t);
        }
    }

    /** A page with its own size does not turn with its orientation: its sides are exchanged. */
    private static void turn(SimpleMasterPageHandle page, String orientation) throws Exception {
        page.setOrientation(orientation);
        if (!DesignChoiceConstants.PAGE_SIZE_CUSTOM.equals(page.getPageType())) return;
        String width = page.getStringProperty("width");
        String height = page.getStringProperty("height");
        if (width == null || height == null) return;
        double w = page.getWidth().getMeasure();
        double h = page.getHeight().getMeasure();
        boolean sameUnit = String.valueOf(page.getWidth().getUnits()).equals(page.getHeight().getUnits());
        boolean wide = DesignChoiceConstants.PAGE_ORIENTATION_LANDSCAPE.equals(orientation);
        boolean tall = DesignChoiceConstants.PAGE_ORIENTATION_PORTRAIT.equals(orientation);
        if (sameUnit && (wide && w < h || tall && w > h)) {
            page.setProperty("width", height);
            page.setProperty("height", width);
        }
    }

    /** BIRT changes the page only between the items of the body: inside a cell, the item around it starts the page. */
    private static DesignElementHandle inBody(ReportDesignHandle design, long id) {
        DesignElementHandle h = design.getElementByID(id);
        while (h != null && h.getContainer() != null && !(h.getContainer() instanceof ReportDesignHandle)) h = h.getContainer();
        if (h == null || h.getContainerSlotHandle() == null || h.getContainerSlotHandle().getSlotID() != ReportDesignHandle.BODY_SLOT) {
            throw new IllegalArgumentException("Choose an item of the body of the report: #" + id + " is not in it.");
        }
        return h;
    }
}
