package birtstudio;

import org.eclipse.birt.report.model.api.DesignElementHandle;
import org.eclipse.birt.report.model.api.metadata.IElementPropertyDefn;
import org.eclipse.birt.report.model.core.DesignElement;
import org.eclipse.birt.report.model.core.Module;
import org.eclipse.birt.report.model.core.PropertySearchStrategy;
import org.eclipse.birt.report.model.core.StyleElement;
import org.eclipse.birt.report.model.elements.Cell;
import org.eclipse.birt.report.model.elements.GridItem;
import org.eclipse.birt.report.model.elements.TableItem;
import org.eclipse.birt.report.model.elements.TableRow;
import org.eclipse.birt.report.model.elements.strategy.CellPropSearchStrategy;
import org.eclipse.birt.report.model.metadata.ElementPropertyDefn;

import java.util.*;

/** Tells where the value of a look setting comes from, in the order BIRT looks for it. */
final class StyleOrigin {
    private StyleOrigin() {}

    enum From { OWN, STYLE, BY_NAME, PARENT, COLUMN, CONTAINER, DEFAULT }

    /** `source` is the style, the column or the element around that holds the value. */
    record Origin(From from, DesignElement source, Object value) {}

    static Origin of(DesignElementHandle h, IElementPropertyDefn defn) {
        Module module = h.getModuleHandle().getModule();
        Object own = h.getElement().getLocalProperty(module, (ElementPropertyDefn) defn);
        if (own != null) return new Origin(From.OWN, h.getElement(), own);
        Origin found = under(h, defn);
        // BIRT has rules of its own, such as centred titles in the header of a table: nothing in the report says so
        Object real = h.getElement().getProperty(module, (ElementPropertyDefn) defn);
        return text(module, defn, real).equals(text(module, defn, found.value())) ? found : new Origin(From.DEFAULT, null, real);
    }

    private static String text(Module module, IElementPropertyDefn defn, Object value) {
        String text = value == null ? null : ((ElementPropertyDefn) defn).getStringValue(module, value);
        return text == null ? "" : text;
    }

    /** What the element would show without a setting of its own. */
    static Origin under(DesignElementHandle h, IElementPropertyDefn defn) {
        return inherited(h.getModuleHandle().getModule(), h.getElement(), (ElementPropertyDefn) defn);
    }

    private static Origin inherited(Module module, DesignElement e, ElementPropertyDefn defn) {
        Origin none = new Origin(From.DEFAULT, null, defn.getDefault());
        if (e instanceof StyleElement) return none;
        StyleElement style = e.getStyle(module);
        if (style != null) {
            Object value = style.getLocalProperty(module, defn);
            if (value != null) return new Origin(From.STYLE, style, value);
        }
        PropertySearchStrategy search = e.getStrategy();
        Object parent = search.getPropertyFromParent(module, e, defn);
        if (parent != null) return new Origin(From.PARENT, e.getExtendsElement(), parent);

        PropertySearchStrategy.PropertyValueInfo info = search.createPropertyValueInfo();
        Object named = search.getPropertyFromSelfSelector(module, e, defn, info);
        if (named == null) named = search.getPropertyFromSlotSelector(module, e, defn, info);
        if (named != null) {
            StyleElement found = null;
            for (StyleElement s : info.getSelectorStyles()) if (found == null && s.getLocalProperty(module, defn) != null) found = s;
            return new Origin(From.BY_NAME, found, named);
        }
        DesignElement around = e.getContainer();
        if (e instanceof Cell cell && search instanceof CellPropSearchStrategy cells) {
            // The row may be in a group of the table
            DesignElement table = around;
            while (table != null && !(table instanceof TableItem) && !(table instanceof GridItem)) table = table.getContainer();
            Object column = table == null ? null : cells.getColumnProperty(module, table, cell, defn);
            if (column != null) return new Origin(From.COLUMN, null, column);
        }
        boolean fromRow = e instanceof Cell && around instanceof TableRow && "verticalAlign".equals(defn.getName());
        if (!defn.canInherit() && !fromRow || around == null) return none;
        Object held = around.getLocalProperty(module, defn);
        if (held != null) return new Origin(From.CONTAINER, around, held);
        return inherited(module, around, defn);
    }

    static Map<String, Object> describe(DesignElementHandle h, IElementPropertyDefn defn) {
        Origin origin = of(h, defn);
        Map<String, Object> out = describe(origin, h, defn);
        if (origin.from() == From.OWN) {
            Origin under = under(h, defn);
            // "Inherited from X, changed here": only worth telling when something is really covered
            if (under.from() != From.DEFAULT) out.put("over", describe(under, h, defn));
        }
        return out;
    }

    private static Map<String, Object> describe(Origin origin, DesignElementHandle h, IElementPropertyDefn defn) {
        Map<String, Object> out = new LinkedHashMap<>();
        out.put("from", origin.from().name().toLowerCase(Locale.ROOT));
        if (origin.source() != null && origin.from() != From.OWN) {
            DesignElement source = origin.source();
            out.put("name", source.getName());
            out.put("type", source.getDefn().getName());
            // Only an element of this report can be selected
            if (source.getID() > 0 && h.getModuleHandle().getElementByID(source.getID()) != null
                && h.getModuleHandle().getElementByID(source.getID()).getElement() == source) out.put("id", source.getID());
        }
        if (origin.value() != null && origin.from() != From.OWN) {
            Object value = ((ElementPropertyDefn) defn).getStringValue(h.getModuleHandle().getModule(), origin.value());
            out.put("value", value);
        }
        return out;
    }
}
