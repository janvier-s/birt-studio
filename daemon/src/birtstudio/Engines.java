package birtstudio;

import com.ibm.icu.util.ULocale;
import org.eclipse.birt.core.framework.Platform;
import org.eclipse.birt.report.engine.api.*;
import org.eclipse.birt.report.model.api.*;

import java.util.logging.Level;

/** The engines of BIRT: one to read and change reports, one to make files of them. */
final class Engines {
    static IDesignEngine designEngine;
    static SessionHandle session;
    static IReportEngine reportEngine;

    static void start(String birtHome) throws Exception {
        EngineConfig engineConfig = new EngineConfig();
        if (!birtHome.isEmpty()) {
            engineConfig.setBIRTHome(birtHome);
        }
        engineConfig.setLogConfig(null, Level.WARNING);
        FontService.configure(engineConfig);
        Platform.startup(engineConfig);

        IDesignEngineFactory dFactory = (IDesignEngineFactory) Platform.createFactoryObject(
            IDesignEngineFactory.EXTENSION_DESIGN_ENGINE_FACTORY);
        DesignConfig dConfig = new DesignConfig();
        designEngine = dFactory != null ? dFactory.createDesignEngine(dConfig) : new DesignEngine(dConfig);
        session = designEngine.newSessionHandle(ULocale.ENGLISH);

        IReportEngineFactory rFactory = (IReportEngineFactory) Platform.createFactoryObject(
            IReportEngineFactory.EXTENSION_REPORT_ENGINE_FACTORY);
        reportEngine = rFactory.createReportEngine(engineConfig);

        FontService.start();
    }

    static void stop() {
        if (reportEngine != null) reportEngine.destroy();
        Platform.shutdown();
    }
}
