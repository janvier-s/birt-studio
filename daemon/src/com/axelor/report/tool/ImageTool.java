package com.axelor.report.tool;

import java.awt.BasicStroke;
import java.awt.Color;
import java.awt.Font;
import java.awt.FontMetrics;
import java.awt.Graphics2D;
import java.awt.RenderingHints;
import java.awt.image.BufferedImage;
import java.io.ByteArrayOutputStream;
import java.io.IOException;
import javax.imageio.ImageIO;

/**
 * Stands in for the class of the same name in Axelor, which reads a picture from its own file store. BIRT Studio has no
 * such store: the report shows a grey box with the number of the file, at the right place and size. Opens no file.
 */
public class ImageTool {
    public static byte[] getImageBytes(Long id) {
        return getImageBytes(id, false);
    }

    /** `original`: Axelor gives nothing or a grey picture when the file is missing. Here the box is the same. */
    public static byte[] getImageBytes(Long id, boolean original) {
        if (id == null) return null;
        BufferedImage picture = new BufferedImage(360, 180, BufferedImage.TYPE_INT_RGB);
        Graphics2D g = picture.createGraphics();
        try {
            g.setRenderingHint(RenderingHints.KEY_ANTIALIASING, RenderingHints.VALUE_ANTIALIAS_ON);
            g.setColor(new Color(0xEEEEEE));
            g.fillRect(0, 0, 360, 180);
            g.setColor(new Color(0xAAAAAA));
            g.setStroke(new BasicStroke(4));
            g.drawRect(2, 2, 355, 175);
            g.setColor(new Color(0x555555));
            g.setFont(new Font(Font.SANS_SERIF, Font.PLAIN, 34));
            String text = "Image Axelor " + id;
            FontMetrics size = g.getFontMetrics();
            g.drawString(text, (360 - size.stringWidth(text)) / 2, 90 + size.getAscent() / 2 - 4);
        } finally {
            g.dispose();
        }
        try (ByteArrayOutputStream out = new ByteArrayOutputStream()) {
            ImageIO.write(picture, "png", out);
            return out.toByteArray();
        } catch (IOException e) {
            return null;
        }
    }
}
