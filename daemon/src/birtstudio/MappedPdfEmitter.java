package birtstudio;

import java.util.List;

import org.eclipse.birt.report.engine.api.EngineException;
import org.eclipse.birt.report.engine.content.IContent;
import org.eclipse.birt.report.engine.content.IPageContent;
import org.eclipse.birt.report.engine.content.IReportContent;
import org.eclipse.birt.report.engine.emitter.IEmitterServices;
import org.eclipse.birt.report.engine.emitter.pdf.PDFEmitter;
import org.eclipse.birt.report.engine.emitter.pdf.PDFRender;
import org.eclipse.birt.report.engine.layout.emitter.PageDeviceRender;
import org.eclipse.birt.report.engine.nLayout.area.IContainerArea;
import org.eclipse.birt.report.engine.nLayout.area.impl.ContainerArea;
import org.eclipse.birt.report.engine.nLayout.area.impl.PageArea;

/**
 * The standard PDF emitter, which also notes where each report element is drawn.
 * Registered in daemon/resources/plugin.xml. The PDF itself is unchanged.
 */
public class MappedPdfEmitter extends PDFEmitter {
    public static final String ID = "birtstudio.emitter.pdf";
    /** Render option holding the List that receives {page, element ID, x, y, width, height}, in 1/1000 pt from the top left. */
    public static final String AREAS = "birtstudio.areas";
    /** Render option holding the RenderJob to tell about each page. */
    public static final String JOB = "birtstudio.job";

    @Override
    public PageDeviceRender createRender(IEmitterServices services) throws EngineException {
        @SuppressWarnings("unchecked")
        List<long[]> areas = (List<long[]>) services.getRenderOption().getOption(AREAS);
        RenderJob job = (RenderJob) services.getRenderOption().getOption(JOB);
        return areas == null ? new PDFRender(services) : new MappedRender(services, areas, job);
    }

    private static final class MappedRender extends PDFRender {
        private final List<long[]> areas;
        private final RenderJob job;
        private int page;
        private IContainerArea sheet;

        MappedRender(IEmitterServices services, List<long[]> areas, RenderJob job) throws EngineException {
            super(services);
            this.areas = areas;
            this.job = job;
        }

        @Override
        protected void newPage(IContainerArea area) {
            page++;
            sheet = area;
            job.laidOut(page);
            super.newPage(area);
        }

        @Override
        public void end(IReportContent report) {
            job.writing();
            super.end(report);
        }

        @Override
        protected void startContainer(IContainerArea area) {
            if (!(area instanceof PageArea) && area instanceof ContainerArea box) {
                IContent content = box.getContent();
                long id = content == null || content.getInstanceID() == null ? -1 : content.getInstanceID().getComponentID();
                if (id > 0 && content instanceof IPageContent) {
                    // The page model is the whole sheet, not the space left for the body
                    areas.add(new long[] {page, id, 0, 0, getWidth(sheet), getHeight(sheet)});
                } else if (id > 0) {
                    areas.add(new long[] {page, id, currentX + getX(area), currentY + getY(area), getWidth(area), getHeight(area)});
                }
            }
            super.startContainer(area);
        }
    }
}
