source: birt
title: Eclipse BIRT website
licence: EPL-2.0, Copyright (c) the Eclipse BIRT contributors
from: https://github.com/eclipse-birt/birt-website
version: 2026-08-24, commit e323e7ec92
changes: converted to Markdown, without pictures and navigation, some pages left out

%% https://eclipse-birt.github.io/birt-website/docs/basic-tutorial/

# Basic Tutorial

## Basic Overview

The following videos walks you though the steps to build a basic listing report and introduces the basic BIRT concepts. This is the place to start.

$$$Video Tutorials Video is to be updated.

*    Youtube -BIRT Report Designer Tutorial Part-1

*   Youtube -BIRT Report Designer Tutorial Part-2

## Introduction

The following introduction walks you through building a simple report with BIRT. It introduces the major UI features, and many of the BIRT reporting elements. At the completion of this tutorial, you should be able to start building your own reports using your own database.

We'll create a simple customer listing report, with the customers grouped by state and city. For each customer, we'll display a name and phone number.

## Install BIRT

If you have not yet done so, install Eclipse, GEF, EMF and BIRT. You'll find complete instructions for doing so on the BIRT Install page.
Open BIRT

BIRT is a perspective within Eclipse. To open it, use the Window item on the Eclipse main menu. Choose Open Perspective, then Report Design. If report Design does not appear directly in the Open Perspective window, then choose Other... A list of perspectives will appear. Choose Report Design.

Eclipse will switch to display the BIRT perspective.

## Example Report

If you get stuck as you work through the tutorial, or if you want to see the finished report right away, simply download it:

*    Use your browser to download the report: customers.rptdesign.

*    Save the file into an Eclipse project directory. (See the next page if you don't yet have a project.)

*    Your browser may store this as an XML file. If so, rename it back the the name above.

*    Within Eclipse, select your project in the Navigator view and choose Refresh from the right-click context menu.

*    Double-click the report to open it in the BIRT report designer.

%% https://eclipse-birt.github.io/birt-website/docs/create-a-report/

# Create a Report

## Create a Project

Eclipse uses projects to organize your files. So, the first step is to create a new project. For this demo, let's create a project called "My Reports":

*    Choose File->New->Project. The new project dialog appears.

*    Open the "Business Intelligence and Reporting Tools" group and choose "Report Project".

*    Click Next.

*    Type "My Reports" (without the quotes) as the project name.

*    Click Finish.

*    Click OK if asked to switch to the Report Design perspective. (This occurs if you create a BIRT project while in a perspective other than Report Design.)

## Create a Report

We're now ready to create our first report:

*    Choose File->New->Report. The new report dialog appears.

*    In the tree view, choose the project we just created: My Reports.

*    Enter the following in the file name field: Customers.rptdesign.

*    Click Next.

You can create a report in three ways: as a blank report, by using a BIRT-defined template, or by copying one of your report designs. In this tutorial we will use a Template descibed in the next section.

## Choose a Template

The next page of the New Report dialog presents a selection of report templates. Before we choose the one we want, let's walk though what's available.

*    My First Report - Starts a report template that takes you through a tutorial using on-line help. (That tutorial will eventually replace this one.)

*    Blank Report - Creates a blank report with no predefined content.

*    Simple Listing - A tabular listing with no grouping.

*    Grouped Listing - A tabular listing with grouping. Grouping shows repeated values just once. Grouping also allows you to create subtotals.

*    Dual Column Listing - Produces a listing with two columns side-by-side.

*    Chart & Listing - A tabular listing that adds a chart to the top of the report.

*    Dual Column Chart & Listing - Combines charts and tables so you can display two sets of related data in a single report.

*    Side by Side Chart & Listing - Creates a grouped report where each group contains a chart and a listing side by side.

We're now ready to choose our template:

*    Select the Grouped Listing.

*    Click Finish.

BIRT opens your new report in the Eclipse workspace.

%% https://eclipse-birt.github.io/birt-website/docs/installation/

# Installation

## Download

BIRT has a design and runtime component. Both can be found in several different forms and versions. The BIRT download site is here:

**Jump to the Downloads**

## Sources

:::tip
** Find what you need at: github.com/eclipse/birt.**
:::

Once you've downloaded your BIRT component, you need to install it. For instructions please continue reading...

If you have not yet done so, install Eclipse, GEF, EMF and BIRT. You'll find complete instructions for doing so on the BIRT Install page.
Open BIRT

BIRT is a perspective within Eclipse. To open it, use the Window item on the Eclipse main menu. Choose Open Perspective, then Report Design. If report Design does not appear directly in the Open Perspective window, then choose Other... A list of perspectives will appear. Choose Report Design.

Eclipse will switch to display the BIRT perspective.

## Designer Install

BIRT can be downloaded and installed in different ways:

*    The complete BIRT designer or RCP Designer can be installed by downloading the required package here.

*    or by downloading the Eclipse IDE for Java and Report Developers Package.

*    or through the update manager as described here. Make sure to use the latest Update Site. Update Manager URLs as a package that only contains the BIRT plugins (Framework) from the download page. Note additional requirements are located on the download page as well. These include dependencies on other Eclipse projects. These dependencies are listed on the download page for the specific build.

All of the above downloads contain the BIRT designer. The BIRT project has many additional downloads, including a runtime for deploying the BIRT engine in a web application or standalone Java application. The additional downloads are available for any build of BIRT by selecting the appropriate build here.

Once you have downloaded one of the above packages, unzip the package into your chosen directory. This will create an eclipse directory that contains eclipse.exe. Run eclipse.exe to start the designer.
Create a Windows Shortcut

*    From the desktop, right click, choose New -> Shortcut.

*    For location, enter "C:\Program Files\eclipse\eclipse.exe" (without quotes)

*   Click Next

*   Enter "Eclipse" for the shortcut name.

## Framework Designer Install

As stated above, the framework install only contains the required BIRT plugins. The Framework install requires that you already have the Eclipse Platform, GEF, EMF, DTP and WTP packages. The specific version of each, is listed on the specific build's download page. Unzip each package into your eclipse directory.
Optional Eclipse Link File

If you are installing the framework, you can download the BIRT framework and unzip the contents to any directory.

*    After doing this, create a links directory in your installed Eclipse location (ie C:\eclipse\links).

*    Within this directory create a file with a unique name like birt.link.

*    Open the file you just created and enter path=drive:/pathtobirt (ie path=c:/birt)

## JDBC Drivers

You will likely want to use your own JDBC driver with BIRT. Use the data source editor's JDBC driver management wizard. To start the wizard, open a BIRT report design, go to the Data Explorer view, right click on "Data Sources" and select "New Data Source". Choose "JDBC Data Source" and click "Next". In the next dialog, choose "Manage Drivers..." to bring up the "Manage JDBC Drivers" dialog.

In the "JAR Files" tab, click on "Add..." to add the JAR file required by your JDBC driver. Then go to the "Driver" tab to confirm that the list of drivers includes the new drivers added. You may also want to assign a display name and URL template for the new drivers in this tab.
Updating a BIRT Installation

If you have a version of BIRT installed, and want to install a newer version, do the following:

*    Close Eclipse.

*    Locate your Eclipse plugins directory. If you installed on Windows in the default location, this is "C:\program files\eclipse\plugins".

*   Delete all directories that start with "org.eclipse.birt".

*    Download and install BIRT as described in the BIRT section above.

*    Restart Eclipse with the -clean option: eclipse -clean

## Deploying to a Java Sever

Please see Setting up the BIRT Viewer.
Installing BIRT Language Packs on Windows

BIRT can be downloaded and installed in different ways:

*    Download the Language Pack for the desired product and extract into your eclipse install.

*    Open the Regional and Language Options in the Control Panel and switch to the advanced tab.

*    Select the group 1 language you desire from the drop-down combo box.

*    Save changes and restart the system.

*    Launch Eclipse and select Window->Preferences->Report Design->Preview. Select the desired language from the drop-down combo box.

*    Restart Eclipse.

## Common Problems

Some problems are due to cached information within Eclipse. Eclipse caches information about plugins for faster startup. Adding BIRT as we did above may result in stale cached information. Symptoms of this problem include:

*    The BIRT perspective does not appear in Eclipse.

*    You receive "An error occurred" dialogs when opening reports or using the BIRT UI.

Cleaning Cached Plugin Information

The solution is to clean up the cached information. The recommended practice is to start Eclipse with the -clean option:

  **Enter:**

  ```javascript
   cd "\Program Files\eclipse"
   eclipse -clean
  ````

Cleaning the Cache on Windows

If you are on Windows, and are not familiar with how to invoke Eclipse from the command line, do the following:

*    Choose Start->All Programs->Accessories->Command Prompt

*    Move to the directory where you installed eclipse. If you installed Eclipse in the standard location, enter:

  **Enter:**

  ```javascript
   cd "\Program Files\eclipse"
   eclipse -clean
  ````

Eclipse will restart. Again check for the BIRT perspective.

%% https://eclipse-birt.github.io/birt-website/docs/integrating/deapi/

# Design Engine API

### Concepts

#### Birt POJO Runtime Note:

If you are installing BIRT 3.7 or later See BIRT 3.7 Migration Guide.
It is no longer necessary to set BIRT Home in the DesignConfig class. Just add the BIRT jars to your classpath/buildpath.

#### A report design consist of three key concepts:

* Elements
An "object" within the design such as the report itself, a data set, a style, a table, a label, etc.

* Property
Properties customize an element. For example, a data set has a name and a query. A style has CSS-like style properties. A label has style properties and display text. Properties further divide into property definitions provided by BIRT's Report Object Model (ROM), and property values set by you as you create a report design.

* Slots
A slot describes how elements assemble to form a report. A slot is a place where one element can contain other elements. For example, a report has slots for data sources, data sets, styles and the report body. A table has slots for the header, detail, footer and groups.

### API Services

The BIRT Design Engine API (DEAPI) provides a number of services to applications that work with report designs:

*    Create report designs

*    Read and write report design files

*    Create and delete report elements

*    Put report elements into a slot, or move them from slot to slot

*    Get and set the value of parameters

*    Retrieve metadata about report elements, properties and slots

*    Support undo/redo of changes

*    Perform semantic checks of report designs

### DEAPI SDK

To create an application that uses the DEAPI, you'll need the design engine SDK which can be downloaded from the BIRT downloads pages. Information is on the main README.

This API is described in Javadoc in the org.eclipse.birt.report.model.api package within the org.eclipse.birt.report.model project. Read the package overview for general information about getting started with this API.

### Example

The following code shows a simple example that creates a working report design. Here are the files you'll need:

*    Sample Java code

*    Report produced by the example

*    HTML output of the above report

The first step is to create an instance of the design engine.

    SessionHandle session = DesignEngine.newSession( null );

Then, create a new report design.

    ReportDesignHandle design = session.createDesign( );

Next, get the "element factory" that creates new elements within your design:

    ElementFactory factory = design.getElementFactory( );

Next, we add a page master that determines how the report will appear when printed:

    DesignElementHandle element = factory.newSimpleMasterPage( "Page Master" );
    design.getMasterPages( ).add( element );

This design will contain a grid that contains an image and a label. Let's first create the grid and add it to the report's body slot.

    GridHandle grid = factory.newGridItem( null, 2 /* cols */, 1 /* row */ );
    design.getBody( ).add( grid );
    grid.setWidth( "100%" );

Next, create the image and add it to the first cell within the grid.

    RowHandle row = (RowHandle) grid.getRows( ).get( 0 );
    ImageHandle image = factory.newImage( null );
    CellHandle cell = (CellHandle) row.getCells( ).get( 0 );
    cell.getContent( ).add( image );
    image.setURI( "http://www.eclipse.org/birt/resources/documentation/tutorial/multichip-4.jpg");

Then, create a label and add it to the second cell.

    LabelHandle label = factory.newLabel( null );
    cell = (CellHandle) row.getCells( ).get( 1 );
    cell.getContent( ).add( label );
    label.setText( "Hello, world!" );

Finally, save and close the report design.

    design.saveAs( "sample.rptdesign" );
    design.close( );

You can now open the design within BIRT and preview it.

%% https://eclipse-birt.github.io/birt-website/docs/integrating/

# Integrating BIRT

### Integration Points
BIRT supplies several APIs and an Example Java EE application for generating and viewing reports. The major APIs are the Design Engine API(DE API), Report Engine API(RE API) and the Chart Engine API (CE API). These pages describe the various APIs and illustrate examples on their usage. In addition to the APIs, BIRT supports scripting using Rhino within report designs. A primer is available to get started scripting.

### Example Report Viewer (Java EE App/Plugin)
The BIRT Viewer can be used in a variety of ways:
Note that the BIRT Viewer requires that cookies be enabled.

* As a stand-alone, pre-built web application for running and viewing reports.
* As a starter web application that you can customize to your needs.
* Called through the BIRT tag library.
* As a plugin in existing RCP applications.

#### Web Viewer Links
Integrating the BIRT Viewer explains how to deploy the BIRT viewer onto your own application server. The explanation uses Apache Jakarta Tomcat as the sample deployment target.

Using the BIRT Viewer discusses the viewer operation URLs, parameters and settings.

Using the Viewer from PHP discusses how to run BIRT reports from a non-Java scripting environment such as PHP.

Viewer Tag Library discusses how to integrate BIRT using the Tag Libraries.

The viewer code is available in the BIRT source repository in the org.eclipse.birt.report.viewer project. See the BIRT build instructions for information on how to access the sources and build the viewer.

%% https://eclipse-birt.github.io/birt-website/docs/integrating/reapi/

# Report Engine API

### Background

The BIRT Report Engine API (RE API) allows you to integrate the run-time part of BIRT into your application. This may mean integrating into a stand alone Java application, deploying as part of a servlet or embedding it within an RCP application. The engine supports the following operations:

*    Discover the set of parameters defined for a report.

*    Get the default values for parameters.

*    Run a report to produce HTML/Paginated HTML, WORD, XLS, PS, ODT, ODS, ODP or PDF output.

*    Fetch an image or chart for a report.

*    Export Report data to CSV

*    Retrieve TOCs, Bookmarks, etc

The report engine supports extensions for custom report items, data access, and custom output formats. Extensions are discussed elsewhere. This section will focus on how your application integrates with the report engine.

### Installing the Engine

The first step is to download, install, and configure the BIRT engine. The engine is more than just a simple JAR file; it also includes a set of extensions (plug-ins), and a set of data drivers.

*    First download the Report Engine from the BIRT download site.

*    This file will be named birt-runtime-version.zip.

*    Unzip this file into a directory, such as _c:\birtruntime_.

*    When you set the Engine Home, which is explained later, use _C:/birtruntime/birt-runtime-version/ReportEngine_ as the value.

*    Add the jars in the _ReportEngine/lib_ directory to your _classpath/buildpath_.

**Note** that if you are using the RE API within an RCP/Eclipse application these steps are not needed. Just add the RE API plugins to your application and call the needed functions.

The BIRT Viewer sample is also bundled with the Report Engine download. It is located under the WebViewerExample directory. If you decide to use this example, see Viewer Setup for an explanation. The Viewer uses the RE API to generate reports within the context of a servlet. It provides additional features, such as printing, TOCs, Page controls, etc. Before using the RE API, verify that the Viewer is not applicable to your application.

### Engine Source

If you prefer to work directly with the BIRT source code, the Engine API is in the _org.eclipse.birt.report.engine_ project within our Git repository. The source is also available from the BIRT site in one package (the BIRT Source Code Package), which can be downloaded from the BIRT download site.

### Javadoc

This page provides an overview of the engine. To do actual development, consult the Engine Javadoc. These docs are available within BIRT Help.

### Configuring JDBC Drivers

You must configure the engine to include any JDBC drivers that you need.

#### Birt POJO Runtime Note:
Add the driver jar to your classpath.
To do this, copy the driver jar file to the R_eportEngineInstall/birt-runtime-version/ReportEngine/plugins/org.eclipse.birt.report.data.oda.jdbc_version/drivers_ Directory.

### API Overview

The following are the key steps to use the API, identifying the classes and interfaces you use for each step.

*    Create an instance of EngineConfig to set options for the report engine.

*    Set the Engine Home and start the Platform (Loads the plug-ins). If you are using the RE API in plugin format there is no need to set BIRT Home. If you are using the RE API from within a servlet, be sure to read about PlatformServletContext later on this page.

*    Create an instance of the ReportEngine class. You can use this object to perform multiple tasks.

*    Open a report design using one of the openReport( ) methods of ReportEngine.

*    Obtain information about report parameters using IGetParameterDefinitionTask. This is only needed if you want to build a custom parameter page or collect parameter definition information. The IRunTask and the IRunAndRenderTask interfaces have methods for setting parameter values.

*    Run and render a report using IRunAndRenderReportTask or IRunTask and IRenderTask.

*    Repeat steps 4-6 for the next report.

*    When done, call shutdown( ) on your engine instance. If using the engine in a servlet shudown the engine when the servlet shuts down.

The following sections describe the primary Engine classes in detail. The Engine API includes a number of secondary helper classes referenced within each description. The diagram below, serves as an overview of the classes needed to accomplish a given task.

### EngineConfig

Use the EngineConfig class to set global options for the report engine as a whole. Use it to specify the location of engine plug-ins, the location of data drivers, and to add application-wide scriptable objects.

					EngineConfig config = new EngineConfig( );
					config.setEngineHome( "put engine path here" );

The engine home should be set to installedlocation/birt-runtime-version/ReportEngine when deployed as a stand alone Java Application. See the wiki examples for Servlet and RCP deployment.

Other functions of interest within this class are:

*   setLogConfig(String directoryName, Level level)
    This call sets the Log directory name and level (OFF, SEVERE, WARNING, INFO, CONFIG, FINE, FINER, FINEST and ALL)
    Setting directoryName to null will log to stdout.

### ReportEngine

The ReportEngine class represents the BIRT Report Engine. There is a significant cost associated with creating an engine instance, due primarily to the cost of loading extensions. Therefore, each application should create just one ReportEngine instance and use it to run multiple reports. This is important to remember when deploying the engine in a servlet as well.

The report engine is created through a factory supplied by the Platform. Before creating the engine, you should start the Platform, which will load the appropriate plug-ins. This is done by calling Platform.startup(config) that takes an EngineConfig object as argument. After using the engine, call Plaform.shutdown() function to do clean up work, which includes unloading the extensions. When shutting down the engine in some environments, it may also be required to call:
RegistryProviderFactory.releaseDefault();

This should be added after the Platform.shutdown() method is called. You will need to import the org.eclipse.core.internal.registry.RegistryProviderFactory package. See Bugzilla 351052 for more details.

```java
try{
	final config = new EngineConfig( );
	//delete the following line if using BIRT 3.7 (or later) POJO runtime
	//As of 3.7.2, BIRT now provides an OSGi and a POJO Runtime.

	config.setEngineHome( "C:\\birt-runtime-2_6_2\\birt-runtime-2_6_2\\ReportEngine" );
	config.setLogConfig("c:/temp", Level.FINE);

	Platform.startup( config );
	//If using RE API in Eclipse/RCP application this is not needed.
	IReportEngineFactory factory = (IReportEngineFactory) Platform
			.createFactoryObject( IReportEngineFactory.EXTENSION_REPORT_ENGINE_FACTORY );
	IReportEngine engine = factory.createReportEngine( config );
	engine.changeLogLevel( Level.WARNING );
}catch( Exception ex){
	ex.printStackTrace();
}
// Run reports, etc.
...

// destroy the engine.
try {
	engine.destroy();
	Platform.shutdown();
	//Bugzilla 351052
	RegistryProviderFactory.releaseDefault();
} catch ( EngineException e1 ) {
	// Ignore
}
```

Other functions of interest within this class are:

_engine.changeLogLevel(java.util.logging.Level.FINE);_

Change engine log level (OFF, SEVERE, WARNING, INFO, CONFIG, FINE, FINER, FINEST and ALL)

### IReportRunnable

BIRT report designs are stored as XML files. By default the extension is rptdesign.
To work with the report design in the engine, you must first load the report using one of the openDesign( ) methods in the ReportEngine class.

The report design open methods returns a IReportRunnable instance that represents the engine's view of the report design.

		IReportRunnable report = engine.openReportDesign( name );

Note that BIRT supplies many options for opening reports such as the filename or an input stream. Use the returned object to obtain parameter data or run the report.
The class provides methods for getting report properties such as the title, author and so on. It also provides methods for getting images embedded (stored) within the report design. If your application requires more information about the design, you can obtain a Design Engine report handle, then use the BIRT Design Engine API to traverse the report design.

### IReportDocument

BIRT optionally can store reports in an intermediate format, after generation and before rendering. This document, with the default extension rptdocument, can be manipulated with the IReportDocument interface. The Engine will create this document when the runTask is used. The BIRT viewer uses this format to do pagination, TOCs, CSV extraction, bookmarks, etc. When finished with a IReportDocument, be sure to close it, with the close() method.

The Engine's openDocument method returns a IReportDocument that represents the intermediate report document.

The example below illustrates getting the TOC from the report document, after the runTask is used to generate the report.

```java
IReportDocument ird = engine.openReportDocument("c:/work/test/TOCTest.rptdocument");
//get root node
TOCNode td = ird.findTOC(null);
List children = td.getChildren( );
//Loop through Top Level Children
if ( children != null && children.size( ) > 0 ){
	for ( int i = 0; i < children.size( ); i++ ){
		TOCNode child = ( TOCNode ) children.get( i );
		System.out.println( "Node ID " + child.getNodeID());
		System.out.println( "Node Display String " + child.getDisplayString());
		System.out.println( "Node Bookmark " + child.getBookmark());
	}
}
```

### IEngineTask

BIRT reports support scripting. Operations that execute scripts require a scripting context. Report operations also require a locale. BIRT Engine tasks provide the framework for managing the scripting context, report locales and so on. In general, if an operation requires neither a script context nor a locale, it will appear as a method on the engine or the report design. However, if the operation does require these items, then a task class represents the operation.

For example, opening a design file or retrieving an image in the design file does not require setting up a scripting context. Other operations, such as retrieving default parameters, retrieving a dynamic selection list, and running and rendering a report, all support scripting, require a scripting context, and are represented as tasks.

Create tasks using the factory methods on the ReportEngine class. The supported Tasks are shown below:

*    engine.createDataExtractionTask();

*    engine.createGetParameterDefinitionTask();

*    engine.createRenderTask();

*    engine.createRunTask();

*    engine.createRunAndRenderTask();

### IDataExtractionTask

Use this task to extract data from a report document. The BIRT viewer uses this class to extract report data into CSV format. This class supports extracting data from the report document by specifying the result set and columns you would like to have extracted.
From the Viewer code

```java
dataTask.selectResultSet( resultSetName );
dataTask.selectColumns( columnNames );
dataTask.setLocale( locale );
```

Below is an example that uses the Data Extraction Task to extract the first two columns of data.

```java
//Open previously created report document
IReportDocument iReportDocument = engine
     .openReportDocument("c:/work/test/TOCTest.rptdocument");

//Create Data Extraction Task
IDataExtractionTask iDataExtract = engine.createDataExtractionTask(iReportDocument);

//Get list of result sets
ArrayList resultSetList = (ArrayList)iDataExtract.getResultSetList( );

//Choose first result set
IResultSetItem resultItem = (IResultSetItem)resultSetList.get( 0 );
String dispName = resultItem.getResultSetName( );
iDataExtract.selectResultSet( dispName );

IExtractionResults iExtractResults = iDataExtract.extract();
IDataIterator iData = null;
try{
    if ( iExtractResults != null ){
        iData = iExtractResults.nextResultIterator( );
        //iterate through the results
        if ( iData != null  ){
            while ( iData.next( ) ){
                Object objColumn1;
                Object objColumn2;
                try{
                    objColumn1 = iData.getValue(0);
                }catch(DataException e){
                    objColumn1 = new String("");
                }
                try{
                    objColumn2 = iData.getValue(1);
                }catch(DataException e){
                    objColumn2 = new String("");
                }
                System.out.println( objColumn1 + " , " + objColumn2 );
            }
            iData.close();
        }
    }
}catch( Exception e){
    e.printStackTrace();
}

iDataExtract.close();
```

### IGetParameterDefinitionTask

Use this task to obtain information about parameters. Parameter default values are expressions, and so a scripting context (represented by the task) is required. Parameter definitions provide access to the parameter definition information that the report designer entered at design time. If a parameter has custom XML or user-defined properties defined, then these are also available. Parameters can be organized into groups. Your application has the choice of retrieving the parameters organized by group (as they should be displayed to the user), or in ungrouped form (useful for creating a programmatic interface.)

The _IParameterGroupDefn_ and _IScalarParameterDefn_ interfaces provide information about parameter groups and individual parameters.

The following example opens a report design and iterates through the parameters and parameter groups. If a List Box parameter is found, which is not in a group, the selection values are retrieved.

```java
// Open a report design
IReportRunnable design = engine.openReportDesign("C:/work/test/parameters.rptdesign");

IGetParameterDefinitionTask task = engine.createGetParameterDefinitionTask(design);
Collection params = task.getParameterDefns(true);

Iterator iter = params.iterator( );
// Iterate over all parameters
while(iter.hasNext())
{
    IParameterDefnBase param = (IParameterDefnBase) iter.next();
    // Group section found
    if (param instanceof IParameterGroupDefn) {
        // Get Group Name
        IParameterGroupDefn group = (IParameterGroupDefn) param;
        System.out.println("Parameter Group: " + group.getName());
        // Get the parameters within a group
        Iterator i2 = group.getContents().iterator();
        while (i2.hasNext()) {
            IScalarParameterDefn scalar = (IScalarParameterDefn) i2.next();
            System.out.println("\t" + scalar.getName());
        }
    } else {
        // Parameters are not in a group
        IScalarParameterDefn scalar = (IScalarParameterDefn) param;
        System.out.println(param.getName());
        // Parameter is a List Box
        if (scalar.getControlType() == IScalarParameterDefn.LIST_BOX) {
            Collection selectionList = task.getSelectionList(param.getName());
            // Selection contains data
            if (selectionList != null) {
                for (Iterator sliter = selectionList.iterator(); sliter.hasNext();) {
                    // Print out the selection choices
                    IParameterSelectionChoice selectionItem = (IParameterSelectionChoice) sliter.next();
                    String value = (String) selectionItem.getValue();
                    String label = selectionItem.getLabel();
                    System.out.println(label + "--" + value);
                }
            }
        }
    }
}

task.close();
```

Use the _IGetParameterDefinitionTask_ class to evaluate the default value for a parameter. The parameter default value is an expression, and the task provides the required execution context.

```java
IScalarParameterDefn param = ...;
IGetParameterDefinitionTask task = ...;
Object value = task.getDefaultValue(param);
```

### IRenderTask

Use this task to render a report document to a specific output (eg, HTML, PDF, ...). This task expects the document to exist, which means it has been generated with the RunTask engine task. This class renders the report, based on the supplied page range, page number or all if no page is specified.

The following example renders the first two pages of the "Pages" report document. You will notice that it renders the two pages as one page of HTML.

	//Open a report document
	IReportDocument iReportDocument = engine.openReportDocument("c:/work/test/Pages.rptdocument");
	//Create Render Task
	IRenderTask task = engine.createRenderTask(iReportDocument);
	//Set parent classloader report engine
	task.getAppContext().put(EngineConstants.APPCONTEXT_CLASSLOADER_KEY,
	     RenderTaskExample.class.getClassLoader());
	IRenderOption options = new RenderOption();
	options.setOutputFormat("html");
	options.setOutputFileName("output/resample/eventorder.html");
	if( options.getOutputFormat().equalsIgnoreCase("html")){
		HTMLRenderOption htmlOptions = new HTMLRenderOption( options);
		htmlOptions.setImageDirectory("output/image");
		htmlOptions.setHtmlPagination(false);
		//set this if you want your image source url to be altered
		//If using the setBaseImageURL, make sure
		//to set image handler to HTMLServerImageHandler
		htmlOptions.setBaseImageURL("http://myhost/prependme?image=");
		htmlOptions.setHtmlRtLFlag(false);
		htmlOptions.setEmbeddable(false);
	}else if( options.getOutputFormat().equalsIgnoreCase("pdf") ){
		PDFRenderOption pdfOptions = new PDFRenderOption( options );
		pdfOptions.setOption( IPDFRenderOption.FIT_TO_PAGE, new Boolean(true) );
		pdfOptions.setOption( IPDFRenderOption.PAGEBREAK_PAGINATION_ONLY, new Boolean(true) );
	}
	//Use this method if you want to provide your own action handler
	options.setActionHandler(new MyActionHandler());
	//file based images
	//options.setImageHandler(new HTMLCompleteImageHandler())
	//Web based images.  Allows setBaseImageURL to prepend to img src tag
	options.setImageHandler(new HTMLServerImageHandler());
	IRenderTask task = engine.createRenderTask(document);
	task.setRenderOption(options);
	task.setPageRange("1-2");
	task.render();
	iReportDocument.close();

### IRunTask

Use this task to run a report and generate a report document, which is saved to disk. The report document can then be used with the _IRenderTask_ to support features such as paging.

The following example simply creates a report document and saves it to disk.

	//Open a report design
	IReportRunnable design = engine.openReportDesign("C:/work/test/MyOrders.rptdesign");

	//Create task to run the report - use the task to execute the report and save to disk.
	IRunTask task = engine.createRunTask(design);

	//Set parent classloader for engine
	task.getAppContext().put(EngineConstants.APPCONTEXT_CLASSLOADER_KEY,
	     RunTaskExample.class.getClassLoader());

	//run the report and destroy the engine
	task.run("c:/work/test/MyOrders.rptdocument");
	task.close();

### IRunAndRenderTask

Use this task to run a report and output it to one of the supported output formats. This task does not create a report document. Create a new task for each report that you run.

Reports may take parameters. The _IRunAndRenderReportTask_ takes parameter values as a HashMap or you can set them individually. The _IRunAndRenderReportTask_ provides the _validateParameters(...)_ method to validate the parameter values before you run the report.

	//Open the report design
	ReportRunnable design = engine.openReportDesign("Reports/TopNPercent.rptdesign");

	//Create task to run and render the report,
	IRunAndRenderTask task = engine.createRunAndRenderTask(design);

	//Set parent classloader for engine
	task.getAppContext().put(EngineConstants.APPCONTEXT_CLASSLOADER_KEY,
	     RunAndRenderTaskExample.class.getClassLoader());

	//Set parameter values and validate
	task.setParameterValue("Top Percentage", (new Integer(3)));
	task.setParameterValue("Top Count", (new Integer(5)));
	task.validateParameters();

	//Setup rendering to HTML
	HTMLRenderOption options = new HTMLRenderOption();
	options.setOutputFileName("output/resample/TopNPercent.html");
	options.setOutputFormat("html");

	//Setting this to true removes html and body tags
	options.setEmbeddable(false);
	task.setRenderOption(options);
	//run and render report
	task.run();
	task.close();

### Miscellaneous

Described below are some miscellaneous items that bear mentioning when using the BIRT Report Engine API

#### Adding Script Objects

BIRT's script engine supports adding Java objects at the API level. If you wish the Java object to be available to the Report, retrieve the application context at the EngineConfig or Task level and add the object to the Map. For example, adding a Java object to the task.

Add the following code to your task.

    MyJavaObject jo = new MyJavaObject();
	task.getAppContext().put("MyJavaScriptItem", jo);

Now within the the script editor, you can reference your Java Object as follows:

	testMyJavaObject = MyJavaScriptItem.getMyMethod();

#### Rendering to an Output Stream

When rendering a report it may be desirable to output the report to an output stream, such as _HttpServletResponse_. To do this modify your RenderOption instance to use _setOutputStream_ instead of _setOutputFileName_. For example,

	public void webReport( HttpServletResponse response ){
	.
	.
	.
	//Set rendering options
	HTMLRenderOption options = new HTMLRenderOption();
	options.setOutputStream(response);
	task.setRenderOption(options);
	//run the report
	task.run();
	}

#### IPlatformContext - Web Based Plugin Loading

#### Birt POJO Runtime Note:
This section can be ignored if your are installing BIRT 3.7 or later. Just add the BIRT plugins to the Web Application classpath.

By default BIRT loads plug-ins located in the BIRT_HOME/plugins directory. The plug-ins loaded provide functionality for connecting to data sources, emitters (eg, PDF, WORD, XLS, HTML ...), and chart rendering. BIRT_HOME in the examples on this page is set using the setEngineHome method of the EngineConfig class. BIRT loads these plug-ins using the Java File API.

This method is usually sufficient. If deployed to a web application, the developer can usually call ServletContext.getRealPath to retrieve the real path and set the BIRT_HOME accordingly. This can present a problem when deploying to a war file. Certain application servers will return null when getRealPath is called. This will result in the plug-ins not getting loaded.

The IPlatformContext interface describes the methods needed to load the resources required by the BIRT runtime. Within BIRT there are two implementations of this interface, PlatformFileContext() and PlatformServletContext(). The Platform Context is set using the setEngineContext method of the EngineConfig class. If this method is not called it defaults to PlaformFileContext() and uses the Java File API to load the resources. The PlatformServletContext class uses Resource based operations. So if you are deploying an application to the Web that uses the BIRT API and it is not contained in a war you can use the default and set your engine home to something similar to:

	config.setEngineHome( servletContext.getRealPath("/WEB-INF"));

The BIRT Viewer application will load the plug-ins from /WEB-INF/Plugins directory. If you deploy your application in a war, setup your code like:

	//this causes the plug-in loader to look in the current directory.
	config.setEngineHome("");

	//Using the PlatformServletContext will cause the OSGi loader to look for the
	//plug-ins in the WEB-INF/Platform directory.  If this directory
	//does not exist create it.
	//Next copy the plug-ins directory from the ReportEngine directory to
	//the WEB-INF/Platform/ directory.
	IPlatformContext context = new PlatformServletContext( sc );
	config.setPlatformContext( context );

#### Embedding Report Output

If you need to embed your report output into an existing web page you can use the _options.setEmbeddable(true);_ method. This will remove the \ and \ tags in the generated report. For example,

	public void embedReport( HttpServletResponse response ){
	.
	.
	.
	//Set rendering options
	HTMLRenderOption options = new HTMLRenderOption();
	options.setOutputStream(response);
	options.setEmbeddable(true);
	task.setRenderOption(options);

	//run the report
	task.run();
	}

### Emitter Configuration

An "emitter" is the component of the report engine that produces output. BIRT provides many emitters such as HTML, XLS and PDF. To configure emitter options you need to use the RenderOption class. In some of the examples above this was done, with code similar to the following:

	IRenderOption options = new RenderOption();
	options.setOutputFormat("html");
	options.setOutputFileName("output/resample/eventorder.html");

BIRT also provides an extended RenderOption class for the PDF and HTML emitters (PDFRenderOption and HTMLRenderOption). The PDFRenderOption class provides methods for handling fonts and the HTMLRenderOption class provides methods for handling images, url encoding, and other html specific settings. You may need to configure the HTML emitter to manage images.
BIRT supports several image types:

*    Images referenced using a URL

*    Embedded images

*    Images created to represent charts

*    Images from BLOB types

Your application must have a policy for handling images in HTML. URL-based images are usually no problem. However, you'll need to handle the others. The _IHTMLImageHandler_ interface defines the policy. The BIRT Engine provides two default implementations:

*    _HTMLCompleteImageHandler_: used to write images to disk when rendering a report to produce an HTML file on disk.

*    _HTMLServerImageHandler_: used to handle images for an engine running in an app server. This class is used by the BIRT example web viewer.

When you instantiate a _EngineConfig_ class the _HTMLCompleteImageHandler_ class is used by default. Images will be created in your temporary files location (ie C:\Documents and Settings\User\Local Settings\Temp). If this is not desired you can use the HTMLRenderOption class to change this location.

	HTMLRenderOption htmlOptions = new HTMLRenderOption( options);
	htmlOptions.setImageDirectory("output/image");

Setting the Image Directory instructs the RE API to store images, used within the report output, in that directory. If your emitter is setup with the standard _HTMLCompleteImageHandler_, the output image src attribute will point to this directory using the File protocol. If your emitter is configured with the _HTMLServerImageHandler_, you can specify an image base URL using the _HTMLRenderOption_ class. The engine will prepend all images with this URL in the src attribute of the report output.

	HTMLRenderOption options = new HTMLRenderOption();
	options.setOutputFileName("output/resample/TopNPercent.html");
	options.setOutputFormat("html");
	options.setImageDirectory("C:\\apps\\apache-tomcat-5.5.20\\webapps\\2.2\\images");
	options.setBaseImageURL("http://localhost:8080/2.2/images/");
	options.setImageHandler(new HTMLServerImageHandler());
	task.setRenderOption(options);

You can also create your own implementation of _IHTMLImageHandler_ if the above don't meet your needs.

If your code is going to be run in a servlet, please review the ReportEngineService.java code in Git. The BIRT Viewer uses this class to configure the engine. The constructor for the _ReportEngineService_ uses the _HTMLServerImageHandler_ class, which in turn reads Image locations from the web.xml file.

%% https://eclipse-birt.github.io/birt-website/docs/integrating/scripting/

# Scripting

### Background

BIRT provides a rich scripting model based on the Mozilla Rhino engine. The processes that the Report engine uses to create reports can be classified in two phases, Report Generation and Presentation. The Generation phase consumes the report design and creates an intermediate file, called the report document. The Presentation phase uses the report document to render to HTML or PDF. The report creation pipeline can execute these phases as one task or in two tasks. If executed in one phase the report document is created in memory. This is the default behavior of the designer when "Preview as HTML" is chosen. If executed in two phases the report document is created and stored to disk. This is the default behavior of the designer when "Preview in Web Viewer" is selected.

Events within each phase can be overridden, by creating event handlers, to alter report content. BIRT allows these event handlers to be written in either JavaScript or Java. If you code your event handler in both Java and JavaScript the JavaScript version will be executed by default.

### Events

Script events are defined for three objects, Report Object, Report Elements, and Data Source(Sets). The phase the engine is processing determines what events and which properties of the object are available for customization. The diagram below illustrates what Script Events are available in a particular phase, for a given object.

Pictured below is a representation of the event firing order for a simple report containing a table and a data element. The event order is shown for separate generation and presentation phases.

### Generation phase.

### Presentation phase.

### reportContext and _this_

Selecting the Palette view while in the Script editor will display functions and variables that are available in the given event for the selected report element. For example the screenshot below is for the **onCreate** event handler of a data element.

Using the _this_ operator list available methods and properties for the element in the given event and is used to view or alter styles, values etc. See examples illustrated later.

Use of reportContext allows accessing or modifying of report wide properties. Using reportContext a developer can set global variables to share between elements. For example:

					onInitialize of the report
					reportContext.setPersistentGlobalVariable("testglobal", "test global string");

use of the Persistent version allows the variable to be persisted across generation and presentation. Also note that the variable is an Object type allowing greater flexibility.

					onPrepare of a label element in a table
					this.text = reportContext.getPersistentGlobalVariable('testglobal');

This global variable can be assigned to a data element using the binding editor. Simply reference the variable in the expression builder for the desired column. For example, if a column exist in the binding editor that retrieves a string from a data base, you could append your global variable to the value by entering the following expression:

					dataSetRow["MyString"] + "-" + reportContext
					     .getPersistentGlobalVariable('testglobal');

The reportContext also allows access to session variables.

					//attributeBean is a Birt Viewer supplied session variable
					myAttributeBean = reportContext.getHttpServletRequest()
					     .getAttribute('attributeBean');
					reportDoc = myAttributeBean.getReportDocumentName( );
					this.text = reportDoc;

The reportContext allows reading and modifying the context for use within scripts. For example:

					onInitialize of the report
					appContext = reportContext.getAppContext();
					importPackage(Packages.java.util)
					myArrList = new ArrayList();
					myArrList.add("one");
					myArrList.add("two");
					appContext.put("AppContextTest", myArrList);

This loads the current application context and modifies it for later use. Within a label element's onPrepare event handler, it could then be used as follows:

					appContext = reportContext.getAppContext();
					myObject = appContext.get("AppContextTest");
					this.text = myObject.size();

The above example could have also been implemented using:

					reportContext.setPersistentGlobalVariable("testglobal", myArrList);

The reportContext can also be used to retrieve the current locale and messages stored within a resource file.

### Report Level Events

* afterFactory - The afterFactory event executes upon terminating the generation phase.

* afterRender - The afterRender event executes at the end of the presentation phase.

* beforeFactory - The beforeFactory event executes prior to beginning the generation phase.

* beforeRender - The beforeRender event executes just prior to beginning the presentation phase.

* initialize - A script that executes before the report begins to execute in both the generation or presentation phase.

Within the initialize event you can define global functions, variables and objects. For example to create a global JavaScript function:

```javascript
function gTest(v){
  return "Global Function:" + v;
}
//this line is only required if using the function within Chart Scripts
reportContext.setPersistentGlobalVariable("gTest", gTest);
```

To use this function just call

```javascript
gTest("MyTest");
// or
gTest = reportContext.getPersistentGlobalVariable("gTest");
val = gTest("Use Persistent");
```

To access the reportContext object within a chart script use the following:

```javascript
context.getExternalContext().getScriptable()
```

To illustrate, the chart title could be altered with the following chart script:

```javascript
function beforeGeneration( chart, context ){
  importPackage(Packages.org.eclipse.birt.chart.model.type.impl);
  newChartTitle = context.getExternalContext().getScriptable()
      .getPersistentGlobalVariable("testglobal");
  chart.getTitle().getLabel().getCaption().setValue(newChartTitle);
}
```

In the beforeFactory event there are several methods that allow accessing elements within the report. The elements usually require a name. For example, using a Data Set named "orders", I want to display the query that was executed in a dynamic text element named "TestHeader". This can be achieved by entering the following script in beforeFactory

					query = this.getDataSet("orders").queryText
					this.getDynamicText("TestHeader").valueExpr = "query;";

### Report Element Events

*    onPrepare: This event gets called in the report generation phase. It is called once for each report element in the design. This is an opportunity to change the element design. The changes will affect all instances of the element, i.e. all table rows.

*    onCreate: Also a generation phase event. Here, the instance of the element can be modified and accessed. For example, an instance of a table row might be changed (setting every 10th rows background to red for example).

*    onRender: Presentation phase event. Similar to onCreate in that the instance is modifiable. Access to data is not available.

Here is a very simple scripting example for a detail row in a table:

					onPrepare:
					this.getStyle().backgroundColor = "red";//This would change all row instances

					onCreate:
					if (this.getRowData().getExpressionValue(3) > 100)
					this.getStyle().backgroundColor="red";//This will only change the row instance

					For a table with 100 rows, onPrepare will be called once (to change the
					design), and onCreate and onRender will be called 100 times (to change the
					instance).

### Report Element Event Examples

#### Setting Label, Text, Dynamic Text and Data Element values

Setting the value of a label element can be achieved by writting an event handler for the onPrepare or onCreate event and entering similar code presented below:

					this.text = "My New Label"

Obviously this is a simple example and the value could be set simply by double clicking on the text element. Using the JavaScript editor allows complex logic to be implemented.
Setting the value of a text element can be done in the onPrepare event by entering the following code in your event handler:

					this.content= = "My New Text"

When setting the value of a dynamic text element you will need to specify a value expression. This value expression gets evaluated when generating the report. Creating an event handler for the onPrepare event allows changing the value expression.

					this.valueExpr = "row['CITY']";

It is important to note that valueExpr expects a string. This is similar to what you would enter in the Expression Builder, but wrapped in quotes. So if you want to enter a string or partial string use single quotes.

					this.valueExpr = this.valueExpr = "'my row count: ' + (row[0] + 1)";

Setting values for data elements is accomplished by using the binding editor. If you wish to change this value in script you can set the value in the binding editor to a JavaScript variable. This variable can then be changed within script. If you use this method remember that order of execution is important. Changing the variable after the element is created will not change the data element value.

#### Setting TOC Entries in Script

The TOC expression is similar to value expressions in that it expects a string.

					this.tocExpression=this.tocExpression = "'tocbyrownumber: ' + row[0]";

#### Using row data within scripts

Row data is available in the onCreate event. This allows you to examine the values that will be used on the current row of a table or list.

					this.getRowData().getExpressionValue(int)

should give you the value of the expression in the i:th column in your table.

					this.getRowData().getExpressionValue("some_expression")

should give you the value of the provided expression for the row. This expression has to be defined on the table.

Examples:

					Table(2 columns):
					row["product"]    |    row["price"]

					Result:
					product1    |    $20
					product2    |    $30

					Script on row.onCreate:
					if (this.getRowData().getExpressionValue(1) == "product1")
					    this.getStyle().backgroundColor = "red";

					if (this.getRowData().getExpressionValue("row[price]") == "$30")
					    this.getStyle().backgroundColor = "blue";

Result of script:

First row should be red, second row should be blue. Remember that the the expressions are the ones defined on the table using the binding editor, not the dataset. Using the row[name] syntax corresponds to the name field defined in the binding editor.

#### Modifying Hyperlinks

The hyperlink for a data element can be modified in the onPrepare by using code similar to:

					this.getAction().URI = "'http://www.google.com'";

Notice the single quotes within the double quotes.

#### Using getStyle

Using the getStyle method allows customizing properties for a given element.

for example to bold a particular element:

					this.getStyle().fontWeight = "bold";

#### Using getParent

The getParent method allows access to elements that contain the element you are currently working with. If you were scripting an onPrepare event handler for a table row, getParent would return a handle to the table. If you were scripting an onPrepare event handler for a data element, to access the table you will need to call getParent several times.

					this.getParent().getParent().getParent()

					This corresponds to
					dataElement->Cell->Row->Table

So to change the color of the table background from a data element would look like this:

					this.getParent().getParent().getParent().getStyle().backgroundColor = "Silver";

#### Using getValue

Often it is required to alter the visual appearance of an element based on its value. This can be usually done within the mapping or highlights tab. When more complex logic is required it can be accomplished by using the getValue method within the onCreate of a row or data element.

On the data element

```javascript
if( this.getValue() > 30 ){
  this.getStyle().fontFamily = "Arial"
  this.getStyle().backgroundColor = "Yellow"
}
```

On the row

```javascript
if (this.getRowData().getExpressionValue("row[QtyOrdered]") > 30){
  this.getStyle().fontFamily = "Arial"
  this.getStyle().backgroundColor = "Yellow"
}
```

#### Using Named Expressions

A named expression is an expression that is created on an element and given a name. The expression definition can be edited in onPrepare, and the value of the evaluated expression can be accessed in onCreate and onRender. These are often useful when scripting in Java and use of a function like Total is needed. For example a named expression my be defined as totalCreditValue and it's value set to Total.sum(row["CREDITLIMIT"]). The named expression would then be available to other elements in JavaScript as well as Java.
So if you define a Named Expression on a table named 'RWC' and set it's value to row[0], you would access it on the row like:

					rc = this.parent.getNamedExpressionValue("RWC");

### Report Data Source(Set) Events

The events available with Data Source and Data Sets will depend on the type of source that is being used.
Data Source Events
The common events for the Data Source are:

* afterClose - A script that executes after BIRT closes the data source connection.

* afterOpen - A script that executes after BIRT opens the data source connection for data access.

* beforeClose - A script that executes before BIRT closes the data source connection.

* beforeOpen - A script that executes before BIRT opens the data source connection for data access.

If you are building a Scripted Data Source, two additional events are available:

* Open - A script that executes to open the Data Source.

* Close - A script that executes to close the Data Source.

With the property binding editor now available, setting properties using script is not always necessary. An example of setting the password for the Data Source is as follows:

					Data Source beforeOpen
					currentPassword = this.getExtensionProperty("odaPassword");
					DataSourceClass = new Packages.myExternalSecurity();
					this.setExtensionProperty("odaPassword", DataSourceClass.getPassword());

#### Data Set Events
The common events for the Data Sets are:

*    afterClose - A script that executes after BIRT closes the data set.

*    afterOpen - A script that executes after BIRT opens the data set.

*    beforeClose - A script that executes before BIRT closes the data set.

*    beforeOpen - A script that executes before BIRT opens the data set.

*    onFetch - A script that executes after fetching each row and before applying filters or calculating computed fields

If you are building a Scripted Data Source, four additional events are available:

*    describe - A script that is used to create the columns of a Scripted Data Source dynamically.

*    open - A script that executes upon opening the data set.

*    close - A script that executes after the fetch event returns false.

*    fetch - A script that executes to retrieve the data.

With the property binding editor now available, setting Data Set properties can usually be done in the properites editor.
An example of changing the query with JavaScript is presented below.

```javascript
// beforeOpen of the Data Set
this.queryText = "SELECT * FROM Customers where CustomerID IN (" + params["customersInClause"] +")";
```

When implementing a Scripted Data Set, use the open event to initialize variables, classes etc. Use the Fetch event to load your row data. Remember to return false when your data set is finished. Use close to close any external objects.

To illustrate a Scripted Data Set, assume that you have an external Java Object that returns an ArrayList. To use this with the scripted data set do the following.

```javascript
// open event of the Data Set
importPackage(Packages.test.my.ds)
myDataSet = new DS();
myArrayList = myDataSet.getList();
myIter = myArrayList.iterator();

// fetch event of the Data Set
if( !myIter.hasNext() ){
  return false;
}
//myOnlyColumn must be manually defined or defined in the describe event
row["myOnlyColumn"] = iter.next();
return true;
```

### Writting Events in Java

BIRT event handlers can be written in Java. This section will describe setting up a Birt Events Java project, assigning the event handlers to elements and finally debugging the report.

When writing Java event handlers remember that a new event handler instance will be created for each invocation. The implication of this is that you can not use class data member to pass information between methods. For example, if you want to pass information from "onPrepare()" to "onCreate()", you need to use the reportContext to hold the shared information.

#### Setting up the Java Project

Within Eclipse, open your workspace that contains the reports that will use the Java event handlers. Create a new Java project and add scriptapi.jar from the Report Engine download.

#### Birt POJO Runtime Note:

If you are using BIRT 3.7 or later See BIRT 3.7 Migration Guide.
Add org.eclipse.birt.runtime_version.jar to the project instead of scriptapi.jar.

The scriptapi.jar file includes the event adapters that are needed to implement event handlers.

Create a new class, specifying TableEventAdapter as the super class.

Enter the following code for the class.

					package my.test.events;

					import org.eclipse.birt.report.engine.api.script.eventadapter.TableEventAdapter;
					import org.eclipse.birt.report.engine.api.script.element.ITable;
					import org.eclipse.birt.report.engine.api.script.IReportContext;

					public class TableEH extends TableEventAdapter {

					     /* table onPrepare event */
					     public void onPrepare( ITable table, IReportContext reportContext ){
					         	try {
					         	    table.setNamedExpression( "total_limit_avg",
					         	         "Total.ave(row[\"CREDITLIMIT\"])" );
					         	} catch ( Exception e ) {
					         	    e.printStackTrace( );
					         	}
					     }
					}

This code will add a named expression on a table. The value of the named expression is set to Total.ave(row["CREDITLIMIT"]). In order for this to work there must be a column on the table with a value of row["CREDITLIMIT"].

Repeat the process above for the class RowEH which extends RowEventAdapter and enter the following code.

					package my.test.events;

					import org.eclipse.birt.report.engine.api.script.eventadapter.RowEventAdapter;
					import org.eclipse.birt.report.engine.api.script.IReportContext;
					import org.eclipse.birt.report.engine.api.script.instance.IRowInstance;
					import org.eclipse.birt.report.engine.api.script.IRowData;

					public class RowEH extends RowEventAdapter {
						public void onCreate(IRowInstance row, IReportContext context) {
							IRowData data = row.getRowData();
							double avgCreditLimit = ((Double) row.getParent()
							     .getNamedExpressionValue("total_limit_avg")).doubleValue();
							try {
								if (((Double) data.getExpressionValue("row[\"CREDITLIMIT\"]"))
								     .doubleValue() > avgCreditLimit ) {
									row.getStyle( ).setFontWeight( "bolder" );
									row.getStyle( ).setFontSize( "larger" );
									row.getStyle( ).setColor( "olive" );
								}
							} catch (Exception e) {
								e.printStackTrace();
							}
						}
					}

This event handler is executed on every row and looks for a column named "CREDITLIMIT". If this credit limit is above the average for all entries in the table, the font weight and size are changed and the color is changed to olive.

#### Adding the event handler to the Report

Now that the Java classes are built we can create a simple report and apply the event handler.

Build a listing report using the sample database "Classic Models". Enter the following query.

					select CLASSICMODELS.CUSTOMERS.CUSTOMERNUMBER,
					CLASSICMODELS.CUSTOMERS.CUSTOMERNAME,
					CLASSICMODELS.CUSTOMERS.CREDITLIMIT
					from CLASSICMODELS.CUSTOMERS

Drag the data set to the report view and a table should be created automatically. Select the newly created table and enter my.test.events.TableEH in the Event Handler entry on the Properties tab.

Repeat the process for the row event handler, by selecting the row and entering my.test.events.RowEH in the Event Handler entry on the Properties tab.

Selecting Preview should result in the following output.

### Debugging a Report

#### Debugging Java Event Handlers

Switch to the Java Perspective and select the Java class that implements the event handler. Add breakpoints as usual and select the run->debug menu. Select BIRT Report under Configurations and click the new button. Check Java under debug type. Select the Classpath tab add the project that impements the event handler using the Add Projects button. Click on debug. The breakpoints in your code will halt report generation. You can now use the standard Eclipse Java Debugger features to diagnose your code.

#### Debugging JavaScript Event Handlers

If you are only using JavaScript event handlers the JavaScript debugger can be used to debug your report. Click Window->Open Perspective->Other and choose the debug Perspective. Once the debug Perspective is open select Run->Debug Configurations. You can create a new BIRT Report debug launch configuration that will use the currently opened report. In addition you specify which Report Engine Task to run while debugging. These include the Run, RunAndRender, and the RenderTask. You can also set the debugger to do a Run and then a Render Task. These options allow you to recreate the deployed environment. For example when using the frameset servlet mapping in the example Web Viewer, the engine performs a Run Task to generate the report document and then performs a Render Task on the report document. When debugging a report you can specify the Run+Render option to reproduce this behavior in the debugger. The debugger also includes breakpoints, expressions, and variables and supports stepping through either Java or JavaScript event handlers.

#### Deploying Java Event Handlers

To deploy the Java Event Handlers you can place the jar containing the event handler in the SCRIPTLIB directory of the web application. The SCRIPTLIB directory is defined in the web.xml of the Viewer application. By default this directory is BIRTViewer/scriptlib. To change this directory set the BIRT_VIEWER_SCRIPTLIB_DIR entry in the web.xml.

						BIRT_VIEWER_SCRIPTLIB_DIR

#### BIRT POJO Viewer Note:

If you are installing BIRT 3.7 or higher, the event handler jar can be placed in the WebViewer's classpath (eg WEB-INF/lib).

If you are testing the event handler in the designer add the Java project that contains the event handler to the workspace which contains your BIRT report project. Use the Window-Preferences-Report Design-Classpath to configure the BIRT Project Classpath so it has access to the Java Project. Additionally you can select the report, click the properties tab, select the resources property and add the jar. When using this method import the jar to the BIRT Project workspace before adding the resource.

### Additional Resources

* YouTube

%% https://eclipse-birt.github.io/birt-website/docs/integrating/viewer-setup/

# Viewer Setup

## BIRT POJO Viewer
The Viewer is POJO based.

### Using Tomcat

This page explains how to deploy the BIRT viewer to a Java EE container. We'll use Apache Tomcat, since it is open source and readily available. The same concepts, perhaps with different details, apply to other app servers. These instructions assume you'll install Tomcat on your own machine using the default port number of 8080.

If you don't have Tomcat installed on your system you can download it from http://tomcat.apache.org/

See BIRT POJO Viewer Tomcat Deployment.

### Install the Viewer

Deploy the BIRT Viewer application. Follow these steps:

* Download the zip file with the BIRT report engine runtime. The file is named birt-runtime-version#.zip.

* Unzip the file in a staging area.

* Look under the birt-runtime- directory and locate the "Web Viewer Example" directory.

* Copy the Web Viewer Example directory to the webapps directory of your Tomcat installation. For ease of reference, rename the directory to "birt-viewer".

* Stop, then restart Tomcat.

* Display the Tomcat manager application to check that the viewer is deployed: http://localhost:8080/manager/html.

* Verify that birt-viewer is listed as an application, then click on the birt-viewer link.

* A page confirming that the BIRT viewer has been installed should be displayed. Click on the link labeled "View Example" to confirm that your installation is working properly.

* The BIRT Viewer requires that cookies be enabled.

If you choose to put the Viewer into some other location, you'll need to use a context entry within the server.xml file to indicate the deployment location. See Tomcat documentation for details.

### Install your JDBC Drivers

Add the jar files for your JDBC drivers to the Viewer. Copy the driver the following directory:

#### BIRT JDBC Driver Location Note:

If you are installing BIRT 2 series the driver needs to be copied to birt-viewer\WEB-INF\platform\plugins\org.eclipse.birt.report.data.oda.jdbc\drivers directory.
If you are installing BIRT 3.7 or higher, the jdbc driver should be placed in the WebViewer's classpath (eg WEB-INF/lib).

### Testing a More Complex Report

We'll test the viewer further using one of the example reports created for the "Classic Models" database. Note that Classic Models database is included in the birt runtime distribution so no further set-up is required. Follow these steps:

* Download the zip file with the BIRT report engine runtime. The file is named birt-runtime-.zip.

* Click on the following link to download the example report design, SalesInvoice.rptdesign into another browser window. Use the "Save as..." command from the file menu to save the report into the birt-viewer/report directory.

* If you've installed everything in its default location, then click on the following link. If you've changed anything, then copy the following URL into your browser and make the needed changes.

        http://localhost:8080/birt-viewer/run?__report=Report\SalesInvoice.rptdesign

    or

        http://localhost:8080/birt-viewer/frameset?__report=Report\SalesInvoice.rptdesign

The report should run and appear in your browser. See Viewer Usage for information on the Viewer Operations.

### Deploying to JBoss

If you are deploying BIRT version 2 series to JBoss use the following steps:

* Download the zip file with the BIRT report engine runtime. The file is named birt-runtime-version#.zip.

* Unzip the file in a staging area.

* Look under the birt-runtime- directory and locate the "WebViewerExample" directory.

* Copy the "WebViewerExample" directory to your JBoss installation, under the deploy directory for your configuration. (eg) C:\jboss-4.0.3SP1\server\default\deploy.

* Rename the WebViewerExample directory to birt.war, so it will deploy in place.

* Start up JBoss and enter the URL to BIRT (ie http://localhost:8080/birt) and run the test report.

If you are deploying the BIRT Viewer version 3.7 or later to JBoss use the directions supplied on the following link:

BIRT POJO Viewer JBoss Deployment

### Other Java EE Servers
BIRT FAQ has instructions for many other deployement options.

If you are installing BIRT 3.7 or later see these pages:
* BIRT POJO Viewer Websphere Deployment
* BIRT POJO Viewer WebLogic Deployment
* BIRT POJO Viewer JBoss Deployment
* BIRT POJO Viewer Tomcat Deployment

%% https://eclipse-birt.github.io/birt-website/docs/integrating/viewer-usage/

# Viewer Usage

## Viewer Usage

### Overview

This Viewer is an AJAX based Java EE application that illustrates using the BIRT engine to generate and render report content.

The Web Viewer can be used to generate and render reports, and also supports more interactive features such as table of contents, exporting report content to several formats, client and server side printing, as well as report pagination. The features available will depend on what servlet mapping is used, the settings available in the web.xml file and what values are passed as parameters.

The Example Viewer can also be deployed as an Eclipse plugin in an RCP application.

The Example Viewer also ships with a tag library which can be used to provide report functionality within your existing web applications.

### Servlet Mappings

The BIRT Web Viewer consist of two main Servlets, the ViewerServlet and the BirtEngineServlet. These Servlets handle three mappings: ( /frameset, /run, and /preview).

The **/frameset** mapping renders the report in the full AJAX viewer complete with toolbar, navigation bar and table of contents features. This mapping also generates an intermediate report document from the report design file to support the AJAX based features.
eg http://localhost:8080/viewer/frameset?__report=myreport.rptdesign&parm1=value1

The **/run** mapping runs and renders the report but does not create a report document. This mapping does not supply HTML pagination, TOC or toolbar features, but does use the AJAX framework to collect parameters, support report canceling and retrieve the report output in HTML format.
eg http://localhost:8080/viewer/run?__report=myreport.rptdesign&parm1=value1

The **/preview** mapping runs and renders the report and does not generate a report document, although an existing report document can be used in which case just the render operation occurs. The output from the run and render operation is sent directly to the browser.
eg http://localhost:8080/viewer/preview?__report=myreport.rptdesign&parm1=value1

### Web Viewer Web.xml Settings

The web.xml file contains many settings used to configure the Viewer. These settings are illustrated below.

      Attribute

      Description

      BIRT_VIEWER_LOCALE

      This setting sets the default locale for the Web Viewer.

      BIRT_VIEWER_WORKING_FOLDER

      This is the default location for report designs. If the report design specified in a URL parameter is relative, this path is pre-pended to the report name.

      BIRT_VIEWER_DOCUMENT_FOLDER

      If a report document parameter (__document) is not used, this is the location that report documents will be generated in. If this setting is left blank, the default value "webapp/documents" will be used. If the__document URL parameter is used and the value is relative the report document will be created in the working folder.

      WORKING_FOLDER_ACCESS_ONLY

      If this value is set to true, reports will only be searched for, relative to the working folder. This prevents a user from entering a full path to a report. Relative paths below the working folder are accessible.

      BIRT_VIEWER_IMAGE_DIR

      Specifies the default location to store temporary images generated by the report engine. If this setting is left blank, the default location of webapp/report/images is used.

      BIRT_VIEWER_LOG_DIR

      Specifies the default location to store report engine log files. If this setting is left blank, the default location of webapp/logs is used.

      BIRT_VIEWER_LOG_LEVEL

      Sets the report engine log level. Valid values are: OFF SEVERE WARNING INFO CONFIG FINE FINER FINEST

      BIRT_VIEWER_SCRIPTLIB_DIR

      Specifies the default location to place Jar files used by the script engine. These can be Jars used by script engine or jars containing event handlers written in Java. These Jars are appended to the classpath. If this setting is left blank the default value of webapp/scriptlib will be used.

      BIRT_RESOURCE_PATH

      This setting specifies the resource path used by report engine. The resource path is used to search for libraries, images, and properties files used by a report. If this setting is left blank, resources will be searched for in the same directory as the report.

      BIRT_VIEWER_MAX_ROWS

      Specifies the maximum number of rows to retrieve from a dataset.

      BIRT_OVERWRITE_DOCUMENT

      Specifies whether to overwrite the report document every time a report is executed. The default is set to true. Valid values are true and false.

      BIRT_VIEWER_CONFIG_FILE

      Specifies the location of the viewer.properties file. This file contains various settings used by the viewer.

      BIRT_VIEWER_PRINT_SERVERSIDE

      This setting specifies whether server side printing is supported. If set to OFF the toolbar icon used for server side printing will be removed automatically. Valid values are ON and OFF.

      HTML_ENABLE_AGENTSTYLE_ENGINE

      This setting determines how BIRT styles are handled with the HTML emitter. If set to TRUE, the BIRT engine will output the styles directly to the report and depends on the browser to implement the style calculations. If set to FALSE the emitter will use the BIRT style engine to calculate the styles and will output the results directly to the report.

### Parameters

The example viewer has a distinction between report parameters and viewer configuration parameters. Report parameters are used by the report designs and configuration parameters affect the appearance and features available to the example Viewer application. In either case these parameters can be passed as URL parameters by entering the &parmname=value syntax, passed in a html form, or passed using the jsp:parm tag. Configuration parameters by default start with two underscore characters "__" prefixed to the parameter name.

Report parameters that are designated in the design as required and are not entered in one of the above methods will cause the viewer to launch a parameter entry dialog box. Additionally the example Viewer tag library contains tags to configure and set parameters as well.

      Attribute

      Description

      __id

      A unique identifier for the viewer.

      __title

      Sets the report title.

      __showtitle

      Determines if the report title is shown in the frameset viewer. Defaults to true. Valid values are true and false.

      __toolbar

      Determines if the report toolbar is shown in the frameset viewer. Defaults to true. Valid values are true and false.

      __navigationbar

      Determines if the navigation bar is shown in the frameset viewer. Defaults to true. Valid values are true and false.

      __parameterpage

      Determines if the parameter page is displayed. By default the frameset, run and preview mappings will automatically determine if the parameter page is required. This setting will override this behavior. Valid values are true and false.

      __report

      Sets the name of the report design to process. This can be an absolute path or relative to the working folder (See web.xml settings).

      __document

      Sets the name for the rptdocument. The document is created when the report engine separates run and render tasks, and is used to support features like table of contents and pagination. This setting can be an absolute path or relative to the working folder (See web.xml settings). If no document parameter is used, a unique document is created in the document folder (see web.xml settings).

      __format

      Specifies the desired output format, such as pdf, html, doc, ppt, or xls.

      __locale

      Specifies the locale for the specific operation. Note that this will override the default locale. Order of precedence is as follows:
      __locale parameter.
      Locale from client browser.
      Locale web.xml setting.
      Locale for the application server.

      __svg

      Specifies whether SVG is supported.

      __page

      Specifies specific page to render.

      __pagerange

      Specifies page range to render. Eg 1-4,7.

      __isnull

      Specifies that a report parameter has a null value. Eg __isnull=Myparameter.

      __islocale

      Specifies whether the parameter is localized.

      __masterpage

      Indicates that the report master page should be used or not. Valid values are true and false.

      __overwrite

      This setting if set to true will force an overwrite of the existing report document. This setting will override the initial setting in the web.xml. By default the report document is overwritten anytime the report design is changed.

      __bookmark

      Specifies a specific bookmark within the report to load. The viewer will automatically load the appropriate page.

      __rtl

      Specifies whether to display the report in right to left format. This setting defaults to false.

      __fittopage

      Specifies whether PDF generation should fit content to a page. Valid values are true and false.

      __resourceFolder

      Specifies the resource folder to use. This setting will override the default setting in the web.xml. The resource folder is used to locate libraries, images, and resource files.

### Viewer Directory Structure

The Example Web Viewer has the following directory structure.

### BIRT POJO Viewer:

If you are installing BIRT 3.7 or higher, The platform, configuration, and plugin directories has been removed from the Viewer. See the BIRT 3.7 Migration Guide for more details.

Most of the directories are configurable using variables set within web.xml. The **WEB-INF/platform**, webcontent, and **WEB-INF/lib** directories are exceptions.

The BIRT plugins and associated OSGi configuration files are located in the **WEB-INF/platform** directory. This directory is hard coded in the Viewer, but allows the application to be deployed in WAR format. When deployed in this manner the Viewer source will create a copy of the platform directory in a directory that is set with the system variable **javax.servlet.context.tempdir**. Once the platform directory is created the BIRT plugins will be copied to the tempdir and the Platform is then started.

The webcontent directory contains the JavaScript files used for AJAX communications, the JSP fragments used to construct the Viewer instance, image files used by the Viewer, and the cascading style sheets used within the Viewer.

The **WEBINF/lib** directory contains the required Jars for the Viewer to operate.

Additional Jar files that are used by deployed reports can be placed in the **WEB-INF/lib** or the scriptlib directories. See the web.xml settings section for additional details.

### Viewer Tag Library

The Web Viewer now contains a tag library that can be used to customize the behavior of the Viewer. This tag library can be deployed by either deploying the viewer as normal or by using the BIRT Web Deployment project wizard. In addition, if you desire to have BIRT deployed in one context and include the tag library in a separate context this can be done by copying the birt.tld file to your **WEB-INF/tlds** directory and copying coreapi.jar, modelapi,jar, viewerservlets.jar, engineapi.jar, and com.ibm.icu_version.jar from the Viewer libs directory to the new context/web-inf/lib directory. Add the following reference to your web.xml

					/birt.tld
					/WEB-INF/tlds/birt.tld

Using this approach reports are referenced in relation to the BIRT Viewer not the new context.

The Viewer tag library contains five tags param, paramDef, parameterPage, report and viewer. Each tag has multiple attributes that control the behavior of the Viewer.

Example JSP

```jsp
<%@ page language="java" contentType="text/html; charset=ISO-8859-1"
    pageEncoding="ISO-8859-1"%>
<%@ taglib uri="/birt.tld" prefix="birt" %>
<!DOCTYPE html PUBLIC "-//W3C//DTD HTML 4.01 Transitional//EN"
   "http://www.w3.org/TR/html4/loose.dtd">
<html>
<head>
<meta http-equiv="Content-Type" content="text/html; charset=ISO-8859-1">
<title>Insert title here</title>
</head>
<body>
<birt:viewer id="birtViewer" reportDesign="TopNPercent.rptdesign"
    pattern="frameset"
    height="450"
    width="700"
    format="html">
</birt:viewer>
</body>
</html>
```

### The viewer Tag Attributes

Attribute

Description

id

A unique identifier for the viewer.

pattern

The Viewer tag supports either run or frameset, which matches the standard viewer servlet mappings. Frameset is used by default.

baseURL

The baseURL is used to determine the location of the Viewer application. If the tags are used in the same context as the BIRT viewer this attribute is not required. If the tag library is used in a separate context but in the same application server, this setting may contain a value such as baseURL="/ WebViewerExample".

title

Sets the title for the report container page.

isHostPage

If this value is set to true the viewer tag will occupy the entire page. The default value is false, which allows multiple reports to be contained in one JSP Page.

scrolling

Sets the IFRAME scrolling style attribute. Valid values are auto, yes, and no. If isHostPage is true these values are ignored.

position

Sets the IFRAME position style attribute. Valid values are static, absolute, relative and fixed. If isHostPage is true these values are ignored.

style

Sets the style for the report container. If isHostPage is true this value is ignored.

height

Sets the Height of the IFRAME in pixels. If isHostPage is true this value is ignored.

width

Sets the Width of the IFRAME in pixels. If isHostPage is true this value is ignored.

top

Sets the top of the IFRAME in pixels. If isHostPage is true this value is ignored.

left

Sets the left of the IFRAME in pixels. If isHostPage is true this value is ignored.

frameborder

Specifies whether or not to display a border around the IFRAME. Valid values are yes or no. If isHostPage is true this value is ignored.

reportDesign

Specifies the name of the report design file. This setting can be relative or set to a full path, or a URL.

reportDocument

Sets the name of the report document file. This setting can be relative or set to a full path, or a URL. If using a URL it must be a file URL. File://.

reportletId

Specifies the instance id of the portion of the report to be displayed. Note this only works with the run pattern and a reportDocument setting.

bookmark

Specifies which bookmark to load within the report. For example, adding a table of contents and specifying the TOC entry will load the page containing that entry.

locale

Specifies the locale for the report.

svg

Specifies where SVG for charts is supported.

format

Specifies the output format, such as pdf, html, or xls.

rtl

Sets the right to left flag. By default this is false.

pageNum

Displays a specific page within the report.

pageRange

Displays a specific page range within the report. For example 2-5, 12.

resourceFolder

Specifies the resource folder, which contains libraries and images. This is usually specified in the Web.xml, but this parameter will override that value.

forceOverwriteDocument

Specifies whether the report document that is created is overwritten. Only valid with the frameset mapping.

showToolBar

When using the Viewer tag with the frameset pattern, this setting determines if the toolbar is displayed.

showNavigationBar

When using the Viewer tag with the frameset pattern, this setting determines if the navigation bar is displayed.

showTitle

When using the Viewer tag with the frameset pattern, this setting determines if the report title is displayed.

showParameterPage

When using the Viewer tag, this setting determines if the parameter page is displayed.

### The report Tag Attributes

      Attribute

      Description

      id

      A unique identifier for the viewer.

      baseURL

      The baseURL is used to determine the location of the Viewer application. If the tags are used in the same context as the BIRT viewer this attribute is not required. If the tag library is used in a separate context but in the same application server, this setting may contain a value such as baseURL="/ WebViewerExample". The reportContainer attribute must be set to iframe if this attribute is used.

      isHostPage

      If this value is set to true the viewer tag will occupy the entire page. The default value is false, which allows multiple reports to be contained in one JSP Page.

      scrolling

      Sets the DIV/IFRAME scrolling style attribute. Valid values are auto, yes, and no. If isHostPage is true these values are ignored.

      position

      Sets the DIV/IFRAME position style attribute. Valid values are static, absolute, relative and fixed. If isHostPage is true these values are ignored.

      style

      Sets the style for the report container. If isHostPage is true this value is ignored.

      height

      Sets the Height of the IFRAME in pixels. If isHostPage is true this value is ignored.

      width

      Sets the Width of the IFRAME in pixels. If isHostPage is true this value is ignored.

      top

      Sets the top of the IFRAME in pixels. If isHostPage is true this value is ignored.

      left

      Sets the left of the IFRAME in pixels. If isHostPage is true this value is ignored.

      frameborder

      Specifies whether or not to display a border around the IFRAME. Valid values are yes or no. If isHostPage is true this value is ignored. reportContainer must be set to iframe.

      reportDesign

      Specifies the name of the report design file. This setting can be relative or set to a full path, or a URL.

      reportDocument

      Sets the name of the report document file. This setting can be relative or set to a full path, or a URL. If using a URL it must be a file URL. File://. Note that a report document will not be created, but if the reportDocument exist it will be rendered.

      reportletId

      Specifies the instance id of the portion of the report to be displayed. Note this only works with the run pattern and a reportDocument setting.

      bookmark

      Specifies which bookmark to load within the report. For example, adding a table of contents and specifying the TOC entry will load the page containing that entry.

      locale

      Specifies the locale for the report.

      svg

      Specifies where SVG for charts is supported.

      format

      Specifies the output format, such as pdf, html, or xls.

      rtl

      Sets the right to left flag. By default this is false.

      pageNum

      Displays a specific page within the report. Report document must already exist.

      pageRange

      Displays a specific page range within the report. For example 2-5, 12. Report Document must already exist.

      resourceFolder

      Specifies the resource folder, which contains libraries and images. This is usually specified in the Web.xml, but this parameter will override that value.

      showParameterPage

      When using the report tag, this setting determines if the parameter page is displayed. If reportContainer is set to div, this setting is ignored and the parameter page is not displayed.

      reportContainer

      Specifies if the report is rendered in an IFRAME or a DIV element. This attribute affects other attributes.

### The param Tag Attributes

      Attribute

      Description

      id

      A unique identifier for the viewer.

      name

      Specifies the report parameter name. This must match the design file.

      pattern

      Specifies the report parameter pattern format. If isLocale is false, this value is ignored.

      isLocale

      Specifies whether the report parameter value is a locale/format related string. Valid values are true or false.

      value

      Sets the value for the report parameter. If this is left blank the default value for the parameter is used.

      displaytext

      Set the display text for the parameter.

### The parameterPage Tag Attributes

      Attribute

      Description

      id

      A unique identifier for the viewer.

      name

      Specifies the report parameter page name. This attribute is used to create a form and is required if using the isCustom attribute. This attribute must be unique.

      isCustom

      Indicates whether the default BIRT parameter page is used or a custom page. Valid values are true and false.

      pattern

      The parameterPage tag supports run, frameset, and preview mappings. Frameset is used by default.

      baseURL

      The baseURL is used to determine the location of the Viewer application. If the tags are used in the same context as the BIRT viewer this attribute is not required. If the tag library is used in a separate context but in the same application server, this setting may contain a value such as baseURL="/ WebViewerExample".

      target

      Specifies the target window for the form submit. For example: _blank or parent

      title

      Sets the title for the report container page.

      scrolling

      Sets the IFRAME scrolling style attribute. Valid values are auto, yes, and no

      position

      Sets the IFRAME position style attribute. Valid values are static, absolute, relative and fixed.

      style

      Sets the style for the report container

      height

      Sets the Height of the IFRAME in pixels.

      width

      Sets the Width of the IFRAME in pixels.

      top

      Sets the top of the IFRAME in pixels.

      left

      Sets the left of the IFRAME in pixels.

      frameborder

      Specifies whether or not to display a border around the IFRAME. Valid values are yes or no. If isCustom is true this value is ignored.

      reportDesign

      Specifies the name of the report design file. This setting can be relative or set to a full path, or a URL.

      reportDocument

      Sets the name of the report document file. This setting can be relative or set to a full path, or a URL. If using a URL it must be a file URL. File://.

      reportletId

      Specifies the instance id of the portion of the report to be displayed. Note this only works with the run pattern and a reportDocument setting.

      bookmark

      Specifies which bookmark to load within the report. For example, adding a table of contents and specifying the TOC
      entry will load the page containing that entry.

      locale

      Specifies the locale for the report.

      svg

      Specifies where SVG for charts is supported.

      format

      Specifies the output format, such as pdf, html, or xls.

      rtl

      Sets the right to left flag. By default this is false.

      resourceFolder

      Specifies the resource folder, which contains libraries and images. This is usually specified in the Web.xml, but this parameter will override that value.

      forceOverwriteDocument

      Specifies whether the report document that is created is overwritten. Only valid with the frameset mapping.

      showToolBar

      When using the Viewer tag with the frameset pattern, this setting determines if the toolbar is displayed.

      showNavigationBar

      When using the Viewer tag with the frameset pattern, this setting determines if the navigation bar is displayed.

      showTitle

      When using the Viewer tag with the frameset pattern, this setting determines if the report title is displayed.

The paramDef Tag Attributes

      id

      A unique identifier for the parameter control.

      name

      Specifies the report parameter name. This must match the parameter name in the report.

      isCustom

      Indicates whether the default BIRT parameter page is used or a custom page. Valid values are true and false.

      pattern

      Specifies the report parameter pattern format. If isLocale is false, this value is ignored.

      value

      Sets the value for the report parameter. If this is left blank the default value for the parameter is used.

      displaytext

      Set the display text for the parameter.

      isLocale

      Specifies whether the report parameter value is a locale/format related string. Valid values are true or false.

      title

      Specifies the title attribute of the parameter control.

      cssClass

      Sets the CSS class attribute of the parameter control.

      style

      Specifies the style for the parameter control.

%% https://eclipse-birt.github.io/birt-website/docs/my-first-report/

# My first Report

## Introduction

The following introduction walks you through building a simple report with BIRT. It introduces the major UI features, and many of the BIRT reporting elements. At the completion of this tutorial, you should be able to start building your own reports using your own database.

We'll create a simple customer listing report, with the customers grouped by state and city. For each customer, we'll display a name and phone number.

## Tutorial

The following two video tutorial walks you through building a simple report with BIRT. It introduces the major UI features, and many of the BIRT reporting elements. At the completion of this tutorial, you should be able to start building your own reports using your own database.

In these tutorials, you'll create a simple customer listing report, with the customers grouped by state and city. For each customer, you'll display a name and phone number.## Basic Overview

The following videos walks you though the steps to build a basic listing report and introduces the basic BIRT concepts. This is right the place to start.

+ Watch Getting Started

## Templates and Examples

Now that you've learned the basics of creating a BIRT design, check out some templates and use them as examples of what you can do with BIRT.

  *    Templates and examples

## Documentation

Now that you know enough about BIRT, you'll probably want to see some documentation:

  *  Documentation

%% https://eclipse-birt.github.io/birt-website/docs/overview-architecture/

# Architecture

## Architecture Overview of BIRT

BIRT has two main components:

+ a report designer based on Eclipse, and
+ a runtime component that you can add to your app server.

## The Anatomy of a Report

BIRT reports consist of four main parts: data, data transforms, business logic and presentation.

+ Data - Databases, web services, Java objects all can supply data to your BIRT report. BIRT provides JDBC, XML, Web Services, and Flat File support, as well as support for using code to get at other sources of data. BIRT's use of the Open Data Access (ODA) framework allows anyone to build new UI and runtime support for any kind of tabular data. Further, a single report can include data from any number of data sources. BIRT also supplies a feature that allows disparate data sources to be combined using inner and outer joins.

+ Data Transforms - Reports present data sorted, summarized, filtered and grouped to fit the user's needs. While databases can do some of this work, BIRT must do it for "simple" data sources such as flat files or Java objects. BIRT allows sophisticated operations such as grouping on sums, percentages of overall totals and more.

+ Business Logic - Real-world data is seldom structured exactly as you'd like for a report. Many reports require business-specific logic to convert raw data into information useful for the user. If the logic is just for the report, you can script it using BIRT's JavaScript support. If your application already contains the logic, you can call into your existing Java code.

+ Presentation - Once the data is ready, you have a wide range of options for presenting it to the user. Tables, charts, text and more. A single data set can appear in multiple ways, and a single report can present data from multiple data sets.

## BIRT Components

The BIRT project delivers many components. These are listed below with a brief description. More information about BIRT components and architecture is available in the documentation section.

+ BIRT Report Designer - The BIRT Report Designer is an Eclipse perspective that is used to create BIRT report designs. These designs are stored in an open XML format. The Designer can be downloaded as a Rich Client Platform (RCP) application, a set of plug-ins to enable the Designer perspective within an existing Eclipse build or as an all in one download that includes Eclipse.

+ Design Engine - This engine is responsible for creating and modifying report designs. The Design Engine API (DE API) wraps the functionality of the design engine and is available for use within any Java/Java EE project. The BIRT Report Designer uses this API internally to construct the XML designs.

+ Report Engine - The Report Engine uses the report design files to generate and render reports. Using the Report Engine API (RE API) the engine can be embedded within any Java/Java EE application. The BIRT Web Viewer uses this API to execute and display reports.

+ Charting Engine - The Charting Engine is used to design and generate Charts either in standalone or embedded within BIRT reports. The Charting Engine API (CE API) allows Java/Java EE developers to add charting capabilities to their applications. The Design and Report Engines make use of this API to deliver Charts.

+ BIRT Viewer - The BIRT project provides a sample "viewer" that is used to preview reports within Eclipse. BIRT includes an Apache Tomcat server invoked each time you preview your report. In addition to being packaged as an Eclipse Plug-in, the Viewer is also available as a standalone Java EE application, which can be used in any JSP-compliant Java EE server. The Viewer Plug-in can also be embedded within a Rich Client Platform (RCP) application. BIRT provides web output as a single HTML document, paginated HTML, PDF, XLS, DOC, PPT, and Postscript. Additionally the viewer allows exporting the data to CSV, printing, and Table of Contents functionality.

%% https://eclipse-birt.github.io/birt-website/docs/overview-customization/

# Customization

## Data Customization
Reports often require additional business logic to prepare data for presentation. BIRT provides a number of tools to help:

+ Computed Columns - Databases organize data for storage, but often data must be combined to prepare it for presentation. Computed columns let you define additional data set columns based on business logic. The logic can be a simple expression, a script, or a call to existing Java logic.

+ Input and Output Parameters - Many data sources support parameters: the ability to pass data into or out of a query. For example, SQL Select statements can include input parameters. Stored procedures can have both input and output parameters.

+ Column Meta-data - You can provide column aliases when the names provided by the data source are unintuitive.

+ Filtering - Some data sources, especially SQL, provide excellent built-in filtering features. However, some data sources (flat files, application objects) may not provide filtering. In other cases, the filter conditions are defined in scripts or Java code. You can define such filters as part of the report, and the BIRT engine will apply them automatically.

+ Scripted Data Sets - Some reports require access to specialized or unusual data. You can create such access in Java or scripts and use the scripted data set to integrate that logic into your report.

## Conditional Formatting

While some reports have a fixed format, others require conditional formatting. For example, a report that lists transactions may want to present a sale differently than a return. Or, a customer service report may want to show colors that indicate which metrics are above, at or below plan. BIRT provides several conditional formatting features:

+ Conditional Visibility - You can hide report elements based on data. In the transaction report above, you can create sections for both sales and return transactions, then hide the one that is not required for a given record.

+ Value Mapping - Database data often uses code values: M/F for male or female, 1/2 for sales and returns, etc. Value mapping lets you define a mapping from database value to display value. For example, we can map the value "1" to "Sale" and the value "2" to "Return."

+ Highlighting - Simple expressions let you select the style to apply to a given report item. For example, in the customer service report, we can use green to show metrics above plan, and red to show those below plan.

## Scripting

BIRT provides scripting based on JavaScript (formally known as ECMAScript). JavaScript is often thought of as a client-side scripting language, but it works just as well on a server for expressing report logic. In particular, JavaScript provides excellent integration with your existing Java logic, making it very simple to call your logic from BIRT reports.

BIRT provides a complete set of JavaScript objects to access the Report Object Model: a representation of both the design and runtime aspects of your report, allowing complete control of the report to handle even the most complex report formatting tasks.

## Java Event Coding
In addition to JavaScript, event handlers can be coded in Java. BIRT supplies a set of interfaces for report item creation and data collection. Once the event handler is written in Java and associated with a report element, the report can be debugged through the Eclipse Java Development Tools.

## Project Management
BIRT integrates with the Eclipse project management features to organize related reports. BIRT also works with Eclipse CVS support for source management. BIRT's XML report design format makes it easy to compare two reports, or two versions of the same report, to track changes.

## Styles
Anyone who has designed a web page knows that the same visual styles get used over and over. Cascading Style Sheets (CSS) allow web designers to extract style information from content, and to reuse style over and over.

BIRT provides a similar style feature. Indeed, BIRT styles are based on CSS styles, making BIRT's visual properties familiar to web application developers. BIRT styles cascade, allowing you to set a style in one place and have it affect the entire report, a section of the report, or a single report item. BIRT also allows importing or referencing of existing Cascading Style Sheets.

## Libraries
Typical applications include many related reports. A simple customer application may include an alphabetical customer listing, customers sorted by geography, customers assigned to specific sales reps, customers filtered by status and more. In general, users frequently want another variation to solve specific business needs.

The result is that reporting applications consist of suites of closely related reports. The same data sources, styles, business logic, report items and more are used across many reports.

BIRT supports libraries that organize these shared resources. Libraries can contain any report element including styles, data sources, report items, scripts and so on.

## Internationalization
The web allows worldwide access to your application. BIRT provides excellent support for internationalization and localization.

+ Text Localization - You can create a single report that automatically displays strings in the user's language. All labels and report text can be externalized and translated using the standard Java localization rules. At runtime, BIRT uses resource keys to locate the correct translations of your text.

+ Language Packs - Language Packs are available to translate the BIRT offerings into many different languages.

+ Localization - BIRT provides locale-aware data formatting, meaning that a date can appear in mm/dd/yy format for US users, and dd-mm-yy format for Europeans.

+ Dynamic Formatting - Chinese text is very compact, German is often quite lengthy, and English of medium size. BIRT automatically adjusts the size of report items to fit their content to avoid the need to test the report with every possible translation. BIRT works like HTML in this regard: the size of content expands as needed to hold its data.

+ Bidirectional Support - BIRT supports bidirectional(BIDI) formatting for report content. No only can content be formatted RTL or LTR, this feature supports combining both within a single report.

%% https://eclipse-birt.github.io/birt-website/docs/overview-design/

# Design

With BIRT, you can add a rich variety of reports to your application. Find a few examples below:

Reports can go from simple lists to highly complex BI or dashboards. Find some typical applications below:

+ Lists - The simplest reports are lists of data. As the lists get longer, you can add grouping to organize related data together (orders grouped by customer, products grouped by supplier). If your data is numeric, you can easily add totals, averages and other summaries.

+ Charts - Numeric data is much easier to understand when presented as a chart. BIRT provides pie charts, line & bar charts and many more. BIRT charts can be rendered in SVG and support events to allow user interaction.

+ Crosstabs - Crosstabs (also called a cross-tabulation or matrix) shows data in two dimensions: sales per quarter or hits per web page.

+ Letters & Documents - Notices, form letters, and other textual documents are easy to create with BIRT. Documents can include text, formatting, lists, charts and more.

+ Compound Reports - Many reports need to combine the above into a single document. For example, a customer statement may list the information for the customer, provide text about current promotions, and provide side-by-side lists of payments and charges. A financial report may include disclaimers, charts, tables all with extensive formatting that matches corporate color schemes.

%% https://eclipse-birt.github.io/birt-website/docs/overview-designer/

# Designer

## Report Designer
Application development with BIRT starts with the report designer. This Eclipse-based set of plug-ins offers a variety of tools to build reports quickly. Some of these are listed below.

+ Data Explorer - Organizes your data sources (connections) and data sets (queries). The data set editor allows you to test your data set to ensure the report receives the correct data. Within this view multi dimensional cubes can be created using existing data sets. Cubes are currently used when building dynamic cross tables. This view also is used to design report parameters.

+ Navigator - Shows the projects and files that are in your workspace. You can also create projects, designs, and other BIRT files here.

+ Layout View - WYSIWYG editor that provides drag & drop creation of the presentation portion of your report.

+ Palette - Contains the standard BIRT report elements such as labels, tables, and charts and is used in conjunction with the Layout View to design reports.

+ Property Editor - Presents the most commonly used properties in a convenient format that makes editing quick and easy. BIRT also integrates with the standard Eclipse property view to provide a detailed listing of all properties for an item.

+ + Script Editor - Scripting adds business logic to reports during data access, during report generation, or during viewing. The code editor provides standard Eclipse features for editing your scripts: syntax coloring, auto-complete and more. An interesting new feature, for BIRT 2.3 is the ability to debug scripts while the report is running.

+ + Outline - BIRT reports are organized as a tree structure with the overall report as the root, and separate categories for styles, report content, data sources, data sets, report parameters and more. The Outline view provides a compact overview of your entire report structure.

+ Cheat Sheets - Learning a new tool is always a challenge, but Eclipse offers an innovative solution: cheat sheets. These are short bits of documentation that walk you through new tasks.

+ Resource Explorer - BIRT allows the reuse of report objects, such as tables, data sources and styles. Objects created for reuse are stored in a library file. To browse the contents of report libraries BIRT supplies a Resource Explorer view. This view list all libraries within the resource folder, in addition other shared content such as images and JavaScript files.

+ Chart Builder - Adding Charts to BIRT designs is expedited with the Chart Builder. Chart creation is separated into three phases: Select Chart Type, Select Data, and Format Chart.

+ Expression Builder - BIRT expressions are really just simple scripts that return a value. Expressions are used for assigning data values to report elements, building image locations, hyperlinks, parameter default values and many other places. Expressions are constructed within BIRT using the Expression Builder.

%% https://eclipse-birt.github.io/birt-website/docs/overview-extensibility/

# Extensibility

## Extensibility
The spectrum of reporting applications is enormous, and the BIRT team can never provide every feature needed by every application. BIRT's scripting support is one way to extend BIRT. Another is to create BIRT extensions that plug into BIRT. The project provides many extension points that can be used to extend BIRT. Some of the more common ones are listed below.

## Data Access
BIRT uses the Data Tools Open Data Access (ODA) framework for adding custom data access methods. Data access extensions include a runtime component for getting the data. They can also include custom design-time UI for building a custom query. For example, a packaged application vendor can use ODA to build data access UI that works with the vendor's own data model.

## Report Items
BIRT provides a solid set of report items for presenting data. Applications that have specific needs can create additional report items that work within the designer and engine just like BIRT's own report items. For example, a performance management application might add report items that display stop lights, gauges and other visual indications of performance metrics.

## Chart Types
The BIRT chart package provides a wide variety of chart types. However, some industries have developed very specific chart formats. Developers can create chart plug-ins that add these chart types into the BIRT charting engine.

## Output Formats
BIRT provides output in HTML, Paginated HTML, PDF, XLS, DOC, PPT, ODS, ODP, ODT, and Postscript. Many other types of output are possible: ERich Text Format (RTF), Scalable Vector Graphic (SVG), images, and more. While BIRT will add some of these over time, others may have a more limited audience. Developers can use BIRT engine interfaces to add additional converters, including those specific to a given application.

%% https://eclipse-birt.github.io/birt-website/docs/overview/

# Overview

### Installation Guide

This guide will take you through the BIRT installation process. The topics included in this guide include:

*   Designer Install

*   Framework Designer Install

*   JDBC Drivers

*   Updating a BIRT Installation

*   Deploying to a Java EE Server

*   Installing BIRT Language Packs on Windows

*   Common Problems

Learn More

## Design Tutorial

If you're new to BIRT, this tutorial is a good place to start.
The Tutorial walks you though the steps to build a basic listing report
and introduces the basic BIRT concepts. The topics include:

*   Introduction

*   Creating a Report

*   Brief UI Tour

*   Building a Data Source

*   Building a Data Set

*   Building a Table

*   Testing Your Report

*   Setting Visual Properties

*   Setting Data Properties

*   Using Styles

*   Cascading Styles

*   Using a Grid

*   Using a Text Item

*   Next Steps

Get Started

## Integrating BIRT

This guide takes you through what you'll need to know to get
started with integrating BIRT into your application. The topics include:

*   Viewer Setup

*   Viewer Usage

*   Using PHP

*   Report Scripting

*   Design Engine API

*   Report Engine API

Learn More

## Sample Database

The BIRT sample database provides a simple set of tables and
data that form the basis for BIRT sample reports. The schema is for
Classic Models, a retailer of scale models of classic cars. The database
contains typical business data such as customers, orders, order line
items, products and so on. It was designed to illustrate many of the
features of the BIRT report designer. The sections included in this guid
are:

*   Introduction

*   Schema

*   Install

*   Apache Derby Version

*   MySQL Version

Learn More

## Technical Reference

The topics in this guide include:

*   Report Object Model Documentation

*   Report Object Model Specification Suite

*   BIRT Project Specifications

Learn More

## Building BIRT

This guide describes how to get the BIRT source and build it
under Eclipse. If you simply want to use BIRT, it is easier to simply download an existing build. The topics included are:

*   Introduction

*   Requirements

*   Configuring Eclipse

*   Understanding the CVS Structure

*   Checking out Code from CVS

*   Checking out the Data Tools Projects

*   Import Additional Files

*   Preparing the Viewer

*   Running BIRT

*   Instructions for Running JUnit Tests

Learn More

%% https://eclipse-birt.github.io/birt-website/docs/report-generation/

# Report Generation

This sections explains how to generate reports and how to influence the output using the report attributes.

## How to generate reports
There are many ways to generate a report
1. Run a report from the Report Designer
2. Run a report programmatically from the command line
3. Run a report from Java
4. Run a report from a BIRT Report Server

%% https://eclipse-birt.github.io/birt-website/docs/t_brief-editor-tour/

# Brief Editor Tour

Before we start work on the report, let's take a quick tour of the UI. We'll be looking at most of the UI in detail as we build our report.

## Cheat Sheets

Notice at the right of your Eclipse workspace (for the default configuration) is a view called "Cheat Sheets." This view walks you though the process of building a report based on the template you selected.

For now, let's go ahead and close that view by clicking on the X (close) button in the upper left corner of the view, since we'll be following the steps in this tutorial.
## Layout Editor

The central area is the Layout Editor. This is the place where you create your report design. The editor has five tabs:

*    Layout - Where you edit your report design.

*    Preview - Runs your report and shows the output.

*    Script - Where you add JavaScript to your report to customize its behavior.

*    XML Source - You can view and modify the XML source of a report from here.

*    Master Page - Used to format page data such as page headers.

## Views

Around the editor are a number of views: The views below can be arranged to the left, right or bottom of the Layout Editor

*    Palette - BIRT View that shows the standard report items you can add to your report using drag & drop.

*    Outline - BIRT View that shows the structure of your report as a tree view.

*    Navigator - Standard Eclipse view that shows your projects, and the reports within your projects.

*    Data Explorer - BIRT View that shows your data sources (connections), data sets (queries) and report parameters. You also use this view to add data set columns to your report layout.

*    Property Editor - BIRT View that displays properties for many report items. It has tabs and groupings that organize properties into categories.

*    Properties View - Standard Eclipse view that shows all properties for a report item as a simple list. This view is optional, and we will not use it in this tutorial.

*    Library Explorer View - BIRT allows the reuse of report objects, such as tables, data sources and styles. Objects created for reuse are stored in a library file. The Library Explorer will display Libraries that exist in the resource folder. Developed libraries can be added to the resource folder by selecting File->Publish Library to Resource Folder or by right clicking in Library Explorer and selecting add. The resource folder location can be configured at Window->Preferences->Report Design->Resource.

## Displaying Views

You can arrange your views any way you like. You can also hide them by clicking the "X" button next to the view tab. If you accidentally hide a view, you can display it again by using the Window->Show View menu item.

Many people find that a convenient layout is to have the Palette, Navigator, Outline and Data Explorer docked at the left edge of your workspace, and the Property Editor and Properties view docked at the bottom of the workspace.

%% https://eclipse-birt.github.io/birt-website/docs/t_cascading-styles/

# Cascading Styles

## About Style Cascade

We've mentioned that BIRT uses CSS to define the styles for report items, and we saw how to define and apply our own style. BIRT also follows the "cascade" part of Cascading Style Sheets: you can set a property once for the report, or a container, and have that value cascade down through the contents of the container.

In BIRT, Grid, List and Table items are containers: they can hold other report items. The report itself is the ultimate container for all report items.
Setting Report-Wide Properties

Our report currently uses the default font: a serif style. (Actually, by default BIRT uses the font set in your browser. Many browsers use a serif style by default, but if you've changed your default browser font, that is how the report will appear.)

Let's use a sans-serif style instead. We do this by using a pre-defined BIRT style called report, which specifies the default style for report items. If you are familiar with CSS, this is like defining a style that selects the HTML body tag.

*   Open or locate the Outline view.

*   Scroll down to the bottom to find the Styles node.

*   Open the Styles node.

*   Right-click and select New Style.

*   From the General page, check the Predefined Style radio button and select "report" from the associated drop down list.

*   Click OK

*   Go to the Styles node in the Outline view and find the style named "report". Double-click it to open the Style editor.

*   In the Font page, choose "sans serif" as the font type.

*   Click OK.

All items in your report will change to sans-serif font.

The names "serif" and "sans-serif" are defined by CSS: they are generic font styles that don't depend on the specific fonts installed on a machine. CSS generic font names avoid dependencies on specific fonts installed on the browser machine; something that is important if your reports will be appear as part of a public web site. You can also use font lists as in CSS. For example: "Helvetica, Arial, sans-serif".

## Other Default Styles

BIRT defines default styles for most report items and for list and table bands. See the ROM Styles Specification for the complete list.

The Styles node displays the styles that apply to each of the report items. However, there are additional styles that apply to grouping levels and other contexts. If you wish to use one of these, simply create a style with the required name.
Check the Reporte

Let's click the preview tab to see how our report looks after the formatting. Not bad, but we still need a better report heading.

%% https://eclipse-birt.github.io/birt-website/docs/t_create-a-report/

# Create a Report

## Create a Project

Eclipse uses projects to organize your files. So, the first step is to create a new project. For this demo, let's create a project called "My Reports":

*    Choose File->New->Project. The new project dialog appears.

*    Open the "Business Intelligence and Reporting Tools" group and choose "Report Project".

*    Click Next.

*    Type "My Reports" (without the quotes) as the project name.

*    Click Finish.

*    Click OK if asked to switch to the Report Design perspective. (This occurs if you create a BIRT project while in a perspective other than Report Design.)

## Create a Report

We're now ready to create our first report:

*    Choose File->New->Report. The new report dialog appears.

*    In the tree view, choose the project we just created: My Reports.

*    Enter the following in the file name field: Customers.rptdesign.

*    Click Next.

You can create a report in three ways: as a blank report, by using a BIRT-defined template, or by copying one of your report designs. In this tutorial we will use a Template descibed in the next section.

## Choose a Template

The next page of the New Report dialog presents a selection of report templates. Before we choose the one we want, let's walk though what's available.

*    My First Report - Starts a report template that takes you through a tutorial using on-line help. (That tutorial will eventually replace this one.)

*    Blank Report - Creates a blank report with no predefined content.

*    Simple Listing - A tabular listing with no grouping.

*    Grouped Listing - A tabular listing with grouping. Grouping shows repeated values just once. Grouping also allows you to create subtotals.

*    Dual Column Listing - Produces a listing with two columns side-by-side.

*    Chart & Listing - A tabular listing that adds a chart to the top of the report.

*    Dual Column Chart & Listing - Combines charts and tables so you can display two sets of related data in a single report.

*    Side by Side Chart & Listing - Creates a grouped report where each group contains a chart and a listing side by side.

We're now ready to choose our template:

*    Select the Grouped Listing.

*    Click Finish.

BIRT opens your new report in the Eclipse workspace.

%% https://eclipse-birt.github.io/birt-website/docs/t_data-properties/

# Data Properties

In addition to the visual properties we just saw, BIRT provides a set of data-related properties for each report item. We'll use these to control the sort order of the customers within our report.

Data sets in BIRT are reusable: you can use the same data set multiple times. For example, suppose you want to show year-to-date (YTD) sales three ways: by month, by sales rep, and as a chart. With BIRT, you define the data set once, but present it three times. Each use of the data set can provide data properties that customize the data set to that particular use.

## Data properties include:

*   Data set binding: lets you specify the data set to use with any given report item.

*   Parameter binding: you can pass data into the data set. For example, you can create a "master/detail" subreport by using data set parameters to pass data from the current row in the master report to the detail for the subreport. Or as another example, you can obtain a list of customers from one database, then have the subreport display orders from a different database.

*   Filters: provide filter conditions unique to a given presentation. For example, a list of transactions might list all transactions, but then use filters to display sales in one chart, returns in another.

*   Groups: provide ability to create subtotals as we have already seen.

*   Sorting: controls the order of the detail rows within a table. This is the property we'll use.

## Setting the Detail Sort

We're ready to specify the sort order for customers within our report.

*   Select the table. (by clicking on the table tab in the Layout Editor.)

*   Choose the Sorting tab within the Property Editor. (Note: Sorting is a tab on the top of the Property Editor and not a page on the left as we've used thus far.)

*   Click the Add button to add a new sort condition.

*   Use the pull-down under Sort Key to choose "CUSTOMERNAME".

*   Leave the Sort Direction at Ascending.

%% https://eclipse-birt.github.io/birt-website/docs/t_data-sets/

# Data Sets

## Build a Data Set

Now we're ready to build and test our data set.

*   Find or open the Data Explorer view.

*   Select the Data Sets node in the tree view.

*   Right-click to open the context menu. (We'll just say "open the context menu" or "choose x from the context menu" from now on.)

*   Select New Data Set. The New Data Set dialog will appear.

*   Enter "Customers" for the Data Set Name field.

*   Ensure that the Data Source field shows the Sample data source created above.

*   Ensure that the Data Set Type field shows "SQL Select Query".

*   Click Next.

*   Enter the following Query: SELECT *
*   FROM CUSTOMERS
*   WHERE COUNTRY = 'USA'

*   Click Finish.

## Data Set Editor Pages

The data set editor now opens. Let's take a look at the pages within this editor. The data set editor provides the following pages:

*   Query - Displays your SQL SELECT statement. This is where you create and change your SQL query. Once you have the basic query, you can add a WHERE clause, adjust the set of selected columns, and more. Use the SQL editor to add computed columns that are to be calculated by the database engine. Give such columns a name using the SQL ALIAS clause.

*   Data Source - Displays the name of the data source for this data set so you can view or change it.

*   Preview Results - Lets you test your query and see the output. Very handy to make sure that the data is right before you proceed with report design.

*   Computed Columns - Computed columns are calculated by BIRT and appear to the rest of the report just like any other column. You can use JavaScript expressions, and even call into Java for advanced business logic.

*   Parameters - SQL SELECT statements can include input parameters that pass data into the query. They are marked using the SQL "?" symbol in the query. This page lets you give the parameters a name, a default value, and so on. There must be a one-to-one correspondence between entries on this page and the "?" symbols in your query.

*   Filters - Additional filters that BIRT applies to your data. Filters restrict the data passed to the report. The WHERE clause is also a filter: one executed by the database. This tab lets you define additional filters using BIRT (JavaScript) scripting.

*   Output Columns - Shows the columns within the query, and lets you define a column alias for use in the report. Note that this view shows the columns as the report will see them. The Query page shows the columns as selected from the database.

## Database Browser

Switch to the Query page if you're not already there. This page provides a simple database browser.

*   Expand the Sample data source to see the schemas within this database. There is only one: "CLASSICMODELS".

*   Expand "CLASSICMODELS" to see the list of tables in the database.

*   Expand a table to see its columns.

*   This editor supports drag and drop.

## Test the Query

With the data set editor open, do the following:

*   Click on the Preview Results item.

The preview page appears. This page shows the columns selected in your query listed across the top. The actual rows in your query appear down the page.

*   Verify that the list of customers appears.

*   Click OK to close the data set editor.

If an error dialog appears, check the following:

*   Your Eclipse is installed in a directory without spaces.

*   You have typed the SQL statement as shown above.

*   You have not put a semi-colon at the end of your statement.

## Edit a Data Set

Your new data set appears in the Data Explorer along with your data source. We can use the data set editor to change the data set, and to test it to make sure it returns the correct data.

*   Find or open the Data Explorer.

*   Open the Data Sets node.

*   Double-click the Customers data set. The Data Set editor opens.

%% https://eclipse-birt.github.io/birt-website/docs/t_data-sources/

# Data Sources

## About Data Sources and Data Sets

BIRT reports use a data source element to connect to a database or other data provider. BIRT uses a data set element to retrieve data from the data provider. Think of the data source as a connection, and the data set as a query.

## Build a Data Source

Let's build our data source:

*    Open the Data Explorer View, if it is not already visible.

*    Select the Data Sources node within the tree view.

*    Right-click to open the context menu.

*    Choose New Data Source. The New Data Source dialog appears.

*    Choose Classic Models Inc. Sample Database.

*    In the Data Source Name field, enter "Sample".

*    Click Next.

*    Click Finish.

Your new data source appears within the Data Sources node in the Data Explorer.

## Edit a Data Source

For future reference, let's review how you would go about changing the data source:

*    Find or open the Data Explorer View.

*    Open the Data Sources node.

*    Double-click the data source.

*    The Data Source editor opens. You can make any needed changes.

*    Click OK to save your changes.

BIRT reports use a data source element to connect to a database or other data provider. BIRT uses a data set element to retrieve data from the data provider. Think of the data source as a connection, and the data set as a query.

%% https://eclipse-birt.github.io/birt-website/docs/t_grids/

# Grids

## Create a Grid

Let's add a suitable heading to our report. It will use the classic "left/center/right" layout: a logo on the left, the report title in the center, and the run date on the right. Before you do this you may want to remove the current basic heading, which simply says "Report Header". To do this:

*   Select the Grid item containing the "Report Header" which is located above your table.

*   Delete it by right-clicking on it and selecting the delete option from the context menu.

The easiest way to create such a layout is to use a grid. A grid is like an HTML table, it tells BIRT the desired layout, and BIRT does the work to make it happen. In this case, we want a one-row grid with three columns each 1/3 the width of the page.

*   Drag a Grid item from the palette into your report above your table. The Insert Grid dialog appears.

*   Choose 3 columns and 2 rows.

*   Click OK.

## Row Properties

We want the contents of the header to be top-aligned. And we'll use the second row as a spacer between the header proper and the report body:

*   Select the entire first row of the Grid that you just added.

*   In the General page of the Property Editor, set the vertical alignment to Top.

*   Select the second row.

*   In the General page of the Property Editor, set the height to 0.25 in.

## Column Properties

We want each of the three columns to be 1/3 the width of the page, and we want them to be left, center and right aligned:

*   Select the first column header.

*   Switch to the General tab in the Property Editor. Notice that the width is unset. As in HTML, if the column width is not set, BIRT will size the column to its content.

*   Set the column widths to 33%. Do this by typing "33" in the width field, then selecting "%" from the adjacent pull-down.s

*   Select the middle column.

*   Repeat the step above to set the width to 33%.

*   In the General page of the Property Editor, set the text alignment to Center.

*   Select the rightmost column.

*   Repeat the step above to set the width to 33%.

*   In the General page of the Property Editor, set the text alignment to Right.

## Insert an Image

Let's click the preview tab to see how our report looks after the formatting. Not bad, but we still need the report heading. To do this:

*   Drag an Image item from the palette into the left-most cell of your grid.

*   The Image Builder dialog appears.

*   Ensure that the URL radio button is selected.

*   Enter the following URL: "http://www.eclipse.org/birt/resources/documentation/tutorial/multichip-4.jpg". (don't forget to add the quotes.)

*   Click the Preview button to ensure that the URL is correct.

*   Click Insert to add the image to your report.

You can also embed an image from your local disk. Embedding the image copies the image into the report design. Using a URL is more efficient.

## Insert a Run Date

Next, let's display the current date in the right-most cell in the heading. To do this:

*   Drag a Data item from the Palette into the right-most cell of your grid.

*   The New Data Item dialog will be displayed. Change the name to current_date.

*   Set the Data Type column to Date Time. Select the ellipse next to the Expression. The expression builder will appear.

*   Type "new Date( )" (without the quotes) to display the current date.

*   Click OK.

*   Set the date format. Select the Format DateTime page within the Property Editor.

*   Choose the date format that looks like this: May 12, 2005. (The actual date will be today's date.) This is the BIRT "Medium Date" date format.

BIRT uses Java formatting for dates, numbers and strings. In addition, BIRT adds a number of specialized, locale-aware date formats described in the ROM Styles Specification.

%% https://eclipse-birt.github.io/birt-website/docs/t_styles/

# Styles

## About Styles

We mentioned that BIRT uses CSS to define the styles for report items. BIRT also allows you to define the properties in a style sheet, then to apply the style to a report item, just as in HTML. The result is that you create the style once and use it multiple times. If you need to change the look of a report, you can change the style in one place rather then in many different report items. If you've defined your own styles when creating HTML pages, you're well on your way to understanding the BIRT style system. Styles can also be placed into BIRT libraries (Using Themes) and shared across reports.
Creating a Style

Let's use the style feature to format the table header. Let's make the table header a blue bar with contrasting text. Instead of formatting each label one-by-one, we'll define a style, then apply it. To do this:

*   Select the first label (State label) in the Table Header band.

*   Right-click and select Style->New Style from the context menu.

*   The Style Properties dialog appears.

*   Enter "Header" in the Custom Style (Name) field on the General page and make sure that the Custom Style radio button is selected.

*   Switch to the Background page from the left most column of the New Style dialog.

*   Click the Background color button and choose the same blue: third from the right in the top row.

*   Switch to the Font page.

*   Set the Color to white.

*   Set the Weight to Bold.

*   Click OK.

Notice that the new style has been applied to the label.

## Applying a Style

Next, let's apply the style to the other three header labels. (We could have done this in a single step by selecting all four when we defined the style. We're doing it in two steps just to show how it's done.)

*   Select the other three labels: click on the City label, then use Ctrl+click to add the other two to the selection.

*   Choose Style->Apply Style->Header from the context menu.

The other three cells are now also formatted.

## Editing a Style

Suppose we wanted to change the style we just created. Here's how we find and change it.

*   Find or open the Outline view.

*   Scroll down to the bottom and find the Styles node.

*   Open the Styles node to reveal our styles.

*   Double-click the style you want to edit.

*   You can also edit a style by selecting Style->Edit Style->Style Name from the context menu when a report item is selected.

%% https://eclipse-birt.github.io/birt-website/docs/t_tables/

# Tables

##  Layout

Our customer listing report will display customer information in the form of a table: just like an HTML table, with the added ability to iterate over report data. The Grouped Listing template we chose earlier created the table for us, we just need to fill in the details. Before we do, let's introduce the various BIRT report items.
Report Items (Elements)

BIRT provides a variety of report items or Elements for use when creating your report. Report items appear in the Palette view. Report items include:

*   Label - Displays a simple piece of text such as "Customer Name".

*   Text - Text that can include HTML formatting and computed values. Used to create headings, form letters, "mail-merge" effects, etc.

*   Dynamic Text - Displays a database column that can contain HTML formatted (CLOB) data. Allows for advanced CLOB data manipulation through expressions.

*   Data - Displays a database column or a computed value. Provides formatting.

*   Image - Any kind of image supported by a web browser. Images can be embedded in the report, referenced through a URI, read from the resource folder or retrieved from a BLOB field in a data set.

*   Grid - Provides a tabular arrangement of report items, much like an HTML table. This element doesnt iterate over data sets like a List or a Table.

*   List - Presents data from a data set in any kind of format. Used when the layout for each row is more sophisticated than a simple table row. This Element will iterate over a bound Data Set.

*   Table - Presents data from a data set in the form of a table. Can contain grouping levels. Like an HTML table that has a table row for each data set row. This Element, like a list will iterate over a bound Data Set.

*   Chart - Displays a business chart such as a pie chart, line chart, etc.

This tutorial will use all the elements except for List, Chart and Dynamic Text.

## Create the Table Detail

The New Report dialog created a starter report that contains a table item with one level of grouping. If we'd chosen a blank report, we could create the table simply by dragging it from the palette.

The next step is to add content to the table. We'll start with the detail band which repeats to display each row from our data set. Here's how:

*   Display the Data Explorer if it's not already visible.

*   Expand the Data Sets node of the tree.

*   Expand the entry for the Customers data set that we created. This will display the columns available from the data set.

*   Select the CUSTOMERNAME column.

*   Locate the detail band within the table. (It is has a gray "Detail Row" label.)

*   Drag the CUSTOMERNAME column into the detail band cell second from the left. This operation adds a Data Element and a Label Element to the Table Element. The Binding Editor maps the Data Element to the Data Set row column CUSTOMERNAME. The Binding Editor is available by selecting the Binding tab in the Property Editor for the Table. You can change this value by selecting the ellipse next to the expression within the Binding Editor. You will now see that the Table Element contains the new Label Element and the new Data Element.

*   Drag the PHONE column into the rightmost cell of the detail band.

## Create the State Group

We want our customer listing to be grouped by state, then city. Using a group causes all rows within the same state to appear together. Let's create the group header for states:

*   Locate the group header row in your table. It has a light gray "Group Header Row" label.

*   Drag the STATE column into the leftmost cell within the Group Header row.

## Creating Groups on your Own

We are using the group created for us by the New Report dialog. If we'd started by dragging the table from the palette, we'd create this first group as we'll explain in the next section.

You must bind (associate) the table to a data set before you can create a group. The binding happened automatically when we dropped the first data set column into the table. However, if you build a table on your own, you can use the Binding tab in the Property Editor to bind the table to a data set.
Create the City Group

Next, we'll create a city group within the state. This groups customers first by state, then by city.

*   Hover the cursor over the table and a Table tab will be displayed.

*   Click on the Table tab to display the table scaffolding.

*   Select the Property Editor->Binding Tab. You will see that the Table is bound to the Customers Data Set. Under Data Column Binding you will notice the three Table columns that have already been created.

*   Select Add. Then Data Binding dialog will be displayed.

*   Enter City in the Name field and select ellipse next to Expression. The BIRT Expression Builder will be displayed.

*   Select Available Data Sets under Category, Customers under Sub-Category and then double-click on the CITY column.

*   Select OK and change the Binding name from New Binding to CITY. The Data Set Row column CITY is now available to be used within the Table.

*   Right-click on the row header for the state group header and a context menu will be displayed.

*   From the context menu choose Insert Group->Below. The Group Details dialog appears.

*   Chose the CITY column in the Group On field and type City in the Name field.

*   Click OK.

Notice that BIRT automatically inserted a Data element for the city group.

## Add a Table Column

We need another table column to display our group heading:

*   Ensure the table scaffolding appears. Right-click on the shaded column header for the first column.

*   Choose Insert->Column to the Right from the context menu. A new column appears.

*   Move the CITY Data Element (the Element in the first column of the second group header) to the second column of the second group header by dragging it.

## Create Column Headings

We're almost done with the basic setup of our table. We just need to refine our column headings. BIRT added headings for us for each column we added to the table.

*   Double-click on the first column header text to change it. Type "State" and press Enter.

*   Drag a label from the palette into the second column heading, type "City" and press Enter.

*   Change the third column header to "Name".

*   Change the last column header to "Phone".

%% https://eclipse-birt.github.io/birt-website/docs/t_testing-reports/

# Testing Reports

We're now ready to test the report layout. We verified the data set earlier, so now we want to verify that the report is presenting the data as we expect.

We preview the report by clicking on the Preview tab in the lower left corner of the report editor. This report has no parameters, but if it did, they could be modified by selecting the Show Report Parameters button.

The window that appears is an embedded web browser, which displays the report in HTML format. The report appears as a single page. This works best for smaller data sets. Since the sample database has quite a bit of data, we used a WHERE clause to limit the results. We could also use a report parameter or a data set filter to limit the amount of data displayed at any one time.

There are a number of ways we can improve the report's appearance:

*   Add a title to the top of the report.

*   Add some color to enhance the column headings.

*   Shrink the size of the city and state columns.

*   Add some color to make the state and city group headers stand out.

*   Format the phone numbers.

*   Sort customers by name.

Before we apply these aesthetic enhancements, let's look at other ways to preview the report.

## Preview as HTML

The Preview tab is handy for a quick review of your report. BIRT runs the report each time you switch to Preview. However, you can have either the Layout or the Preview tab open, but not both.

Instead, we can preview the report in a separate window. Find the Preview button in the toolbar. Use the little arrow next to it to open the pull-down. You can then Preview as HTML in a separate window. This allows you to switch back and forth between your layout editor and your preview without rerunning the report.
Preview in Web Viewer

This option is similar to the one above. It allows the report to be previewed as HTML in a separate browser window using the BIRT Web Viewer. The viewer provides powerful navigation capabilities such as TOC, Previous Page, Next Page, Goto Page as well as search and export capabilities.

To preview the report in the Web Viewer use the toolbar Preview button and select the Web Viewer option or alternatively invoke File->Preview in Web Viewer.

## Preview as PDF

You can also choose Preview as PDF. This converts the layout to a multi-page PDF format.

%% https://eclipse-birt.github.io/birt-website/docs/t_text-item/

# Text Item

the final step in our report is to create the actual header text. We want it to look something like this:

```
        <CENTER>
        <FONT size="6" color=blue>
        Customer Listing
        </FONT>
        <BR>
        <I>For internal use only</I>
        </CENTER>
```

## Customer Listing

For internal use only

We could create this with two labels. But, we'll take this opportunity to try out the Text element which allows us to use HTML formatting within the text.

## Create a Text Item

Let's create our text item. To do this:

*   Drag a Text Element from the palette and drop it into the center cell within our grid.

*   The Edit Text Item dialog appears.

*   In the top combo box, choose HTML/Dynamic Text. The dialog displays a variety of HTML tags we can insert.

*   Using the button next to Formatting, pull down the list and choose Layout.

*   Click the \ tag to add it.

*   From the list near the top of the dialog, insert a \ element.

*   In the attributes provided, set the size to 6 and the color to blue. Erase the face attribute. The text should now look like this:

```
        <CENTER>
        <FONT size="6" color=blue>

        </FONT>
        </CENTER>
```

*   Continue using the editor to create the text below:

```
        <CENTER>
        <FONT size="6" color=blue>
        Customer Listing
        </FONT>
        <BR>
        <I>For internal use only</I>
        </CENTER>
```

*   Click OK and save your changes.

## Dynamic Text

While we won't use it in this tutorial, there is one other feature of Text Elements to note. Select the Dynamic Text category and you'll see a tag. This allows you to insert expressions directly into your HTML. For example, to display an address line in US format, we could type:

```xml
<value-of>row["city"]</value-of>,
<value-of>row["state"]</value-of>
<value-of format="@@@@@-@@@@">row["zip"]</value-of>
```

The row values correspond to the name column within the Binding Editor for the given report container element. So for example if we added a Text Element to our Table, we could use row["CUSTOMERNAME"] within the value-of tag.

## Final Test

We're now ready to give the report a final test. Click the Preview tab to see the report with formatting applied.

%% https://eclipse-birt.github.io/birt-website/docs/t_tools/

# Tools

### Installation Guide

This guide will take you through the BIRT installation process. The topics included in this guide include:

*   Designer Install

*   Framework Designer Install

*   JDBC Drivers

*   Updating a BIRT Installation

*   Deploying to a Java EE Server

*   Installing BIRT Language Packs on Windows

*   Common Problems

Learn More

## Design Tutorial

If you're new to BIRT, this tutorial is a good place to start.
The Tutorial walks you though the steps to build a basic listing report
and introduces the basic BIRT concepts. The topics include:

*   Introduction

*   Creating a Report

*   Brief UI Tour

*   Building a Data Source

*   Building a Data Set

*   Building a Table

*   Testing Your Report

*   Setting Visual Properties

*   Setting Data Properties

*   Using Styles

*   Cascading Styles

*   Using a Grid

*   Using a Text Item

*   Next Steps

Get Started

## Integrating BIRT

This guide takes you through what you'll need to know to get
started with integrating BIRT into your application. The topics include:

*   Viewer Setup

*   Viewer Usage

*   Using PHP

*   Report Scripting

*   Design Engine API

*   Report Engine API

Learn More

## Sample Database

The BIRT sample database provides a simple set of tables and
data that form the basis for BIRT sample reports. The schema is for
Classic Models, a retailer of scale models of classic cars. The database
contains typical business data such as customers, orders, order line
items, products and so on. It was designed to illustrate many of the
features of the BIRT report designer. The sections included in this guid
are:

*   Introduction

*   Schema

*   Install

*   Apache Derby Version

*   MySQL Version

Learn More

## Technical Reference

The topics in this guide include:

*   Report Object Model Documentation

*   Report Object Model Specification Suite

*   BIRT Project Specifications

Learn More

## Building BIRT

This guide describes how to get the BIRT source and build it
under Eclipse. If you simply want to use BIRT, it is easier to simply download an existing build. The topics included are:

*   Introduction

*   Requirements

*   Configuring Eclipse

*   Understanding the CVS Structure

*   Checking out Code from CVS

*   Checking out the Data Tools Projects

*   Import Additional Files

*   Preparing the Viewer

*   Running BIRT

*   Instructions for Running JUnit Tests

Learn More

%% https://eclipse-birt.github.io/birt-website/docs/t_visual-properties/

# Visual Properties

## Resizing Table Columns

Let's adjust the size of the table columns. Tables & columns can be sized using absolute sizes (inches, centimeters), or relative sizes (percentage of the width of the page.) Here, we'll adjust the column widths by directly changing them in the report layout. To do this:

*   Click the Layout tab to switch back to the report layout.

*   Display, then click on the table tab to display the "scaffolding."

*   Find the black line that separates the "City" and "State" column headings.

*   With the cursor over this line, hold down the left mouse button and resize the column to be about big enough to hold the two-letter state code and label.

*   Repeat the above to resize the city column.

## Setting the Background Color

Let's dress up the state heading by setting the row's background color. To do this:

*   Select the state group header row (first group header) by clicking on the shaded box to the left of the row. (Remember to display, then click on the table tab to display the scaffolding.)

*   Locate or open the Property Editor.

*   A list of property types appears at the left of the view. Click on the General group.

*   Find the Background color field. Click on the empty gray button to display the color picker.

*   Pick the blue color third from the right in the top row. This is a standard color, but is a bit too dark for our needs.

*   Click on the "Define Custom Colors" button.

*   Take the right-most slider (saturation) and move it up to produce a very light blue.

*   Click OK.

## Setting the Font

Now, let's give the state a bold font. We'll also dress up the city group heading by giving it a dark blue, bold, larger font. To do this:

*   Select the state Data Element. (it's located below the state label.)

*   Switch to the General property group in the Property Editor.

*   Find the Font size field. Change the size to "Large".

*   Click the [B] (bold) button to make the font bold.

*   Select the city Data Element.

*   Again, switch to the General property group.

*   Set the font size to Large.

*   Click on the Font Color button.

*   The color chooser again opens. Again choose the blue that is third from the right in the top row.

*   Click OK.

## Formatting Data

We want to format the phone numbers so that they have correct North American format: (123) 555-1212. We do this by applying a string format to the phone number field. Formats are also available for dates and numbers.

*   Select the phone number Data Element.

*   Switch to the Format String page in the Property Editor.

*   Choose Custom for Format String as.

*   Choose Phone Number from the list.

*   In the Format Code field, add a space after the closing parenthesis to produce the following:

*   (@@@) @@@-@@@@

## Setting a Border

Next, let's put a "drop shadow" border around our table.

*   Click on the table tab.

*   Select the Borders page in the Property Editor.

*   Set the Style field to a solid line. (This is the default.)

*   Set the Color field to a black. (Use the color name pull-down, or choose the bottom left color in the color picker.) (This is the default.)

*   Set the Width property to the thinnest line.

*   Click the top, bottom, left and right border buttons. A thin border appears around the table.

*   Switch to the Properties view (Window->Show View->Properties) to specify that a wider border should be used for the bottom and right sides.

*   Click on the table tab to initialize the Properties view with the table's properties.

*   Expand the Box node in the Properties View and set the Border bottom width and Border left width fields to medium.

## More on Properties

BIRT provides a wide variety of properties for formatting report items. The properties are based on the W3C CSS (Cascading Style Sheet) standard. If you've ever used CSS to format HTML, you are well on your way to understanding formatting in BIRT.

%% https://eclipse-birt.github.io/birt-website/docs/template-introduction/

# Templates & Examples

Welcome to the example and template section of the BIRT site. Here you will find examples and templates that illustrate some of the features of BIRT.

## How to proceed

If you get stuck as you work through the tutorials, or if you want to see the finished report and its template right away,

:::tip
** you can simply download all reports and their templates here.**
:::

After you have downloaded the reports and tempates, you can see them by clicking on corresponding html-file.

To try a report for yourself, save it to disk and then use File-->Import to bring the file into your Eclipse workspace. If the report uses the Classic Models database, you should be able to run the report immediately. If the report uses another database, follow the instructions provided in the "Other Notes" section of its description.

## Solution Reports

The example reports here show just a few of the things you can do with BIRT. Unless otherwise noted, the reports are meant to be run against the "Classic Models Inc." **sample database that is included on the BIRT download page here.**

### Product Catalog

**View Product Catalog here.**

Prints the Classic Models product catalog, grouped by product category. Provides product name, cost and description. Demonstrates one level grouping and using a grid within a table row to structure spacing. Also shows image inclusion and use of the tag in text item to include the content of a database column. Finally, the report makes use of styles to simplify maintenance and achieve a consistent look.

### Top Selling Products

**View Product Catalog here.**

Displays a pie chart showing revenue by product line. Lists the top selling products, sorted by revenue. Demonstrates use of a chart and sorting a result set. It also shows image inclusion and use of grid and tables to organize report content. Finally, the report makes use of styles to simplify maintenance and achieve a consistent look.

### Top N / Top M% Customers

**View Top N / Top M% Customers here.**

Making use of the top n and top precent filter capabilities added in BIRT 2.0, this report shows a bar chart with the top N customers by revenue, followed by a listing of the top M% customers by revenue sorted by customer name. This requires multiple passes over the data, but it is all done "under the covers" by the BIRT report engine. N and M are passed into the report as parameters to allow report users to select the number and percentage at run time.

### Annual Sales By Product Lines

**Annual Sales By Product Lines here.**

This example illustrates building a static crosstab report using the BIRT Total function. The report presents annual sales revenue by quarter for each of the product lines that Classic Models Inc currently sales. In addition totals are aggregated across horizontal and vertical dimensions. The BIRT Total function can accept a second parameter that filters the aggregate data. In this example this feature is used to only display values that pertain to a product offering, such as Trains. The first parameter in the Total function is the value to aggregate, and in this example it is set to quantity sold multiplied by price each. The second parameter is the filter. So if the filter where specified as dataSetRow["Products::PRODUCTLINE"]=="Motorcycles", only the Motorcycles product line would be aggregated.

### Sales Invoice

**Sales Invoice here.**

Prints an invoice for the selected order, including customer and invoice details and products ordered. Demonstrates use of a parameter to select the order to invoice and expressions for several calculated fields, including discount and order total. Uses expression to build customer address string and illustrates suppression of nulls in database fields with javascript function replace. Also shows image inclusion and sophisticated use of grids and tables to organize report content. Finally, the report makes use of styles to simplify maintenance and achieve a consistent look.

## Reporting Features

This section of Examples focuses on the feature set within BIRT. Simple reports are used to illustrate a function within BIRT. Most examples will have a before and after report that can be downloaded. In addition, the example is illustrated in a Flash presentation. The examples use popups to explain the process and provide no sound.

### XML Data Source

**View XML Data Source here.**

 This example demonstrates how BIRT can be used to build reports on XML data sources. An XML file or an URI can serve as data sources for a BIRT report. In this example, we utilize URI's to the Eclipse RSS Newsfeed as the data source for a report.

### Libraries

**View Newsfeeds After rptdesign-file here.**

 This example demonstrates how BIRT can be used to build reusable component report libraries. In this example, we start by creating a library. We utilize URI's to the Eclipse RSS Newsfeed as the data source for a report and store it in the library. We then publish the library to a resource folder. This example demonstrates the creation of non-visual items in a library. It is important to note that visual items can also be created and stored in a library.

### Combination Chart

**View Combination Chart here.**

This example demonstrates how a Combination Chart can be created within BIRT. In addition this example also demonstrates how to add drill to details, using internal bookmarks and the Chart Interactivity Editor. The combination chart presents the outstanding debt for the top 5 customers in Bar Chart format with a Line series representing each customers credit limit superimposed. The bars within the chart are then linked to order details for each customer.

### Cascaded Parameter

**View Cascaded Parameter rptdesign-file here.**

This example demonstrates how to build a BIRT report that uses a cascaded parameter group. A cascaded parameter group allows a group of parameters to be interlinked, where selecting a value for the first parameter affects the choices available in the subsequent parameters. Cascaded parameters can be tied to one or more Data Sets. The Data Sets populate each level of the cascade. Combined with Data Set parameters this offers very good flexibility for culling of returned data for a report.

In this particular example we demonstrate cascading parameters by producing a order details report. The user of the report is presented with a cascaded parameter group that contains customers and orders. When a customer is selected the orders for the customer is updated in the parameter selection. After the order is selected a order detail report is generated for the selected order. This report contains three Data Sets. The customers Data Set is used to retrieve customers for the first level of the cascade. The orders Data Set is used to display orders in the parameter cascade for the selected customer. This Data Set uses the customer selected as part of the where clause and demonstrates tying a report parameter to a Data Set parameter. The final Data Set is orderdetails and uses the order report parameter in its where clause to retrieve the details about the selected order. This is the only Data Set used in the actual output of the report.

### Query Modifications

**View Query Modifications rptdesign-file here.**

This example demonstrates how to modify a JDBC query using Property Binding or Script. Property Binding is a feature within BIRT that allows run time modification of Data Source and Data Set public properties. This can be useful to add context sensitive information to either element. As an example, the where clause can be modified to retrieve the user name from session or the database URL can be switched between development and production based on a report parameter.

### Drill to Details

**View Drill to Details master-rptdesign-file here.**

**View Drill to Details detail-rptdesign-file here.**

 This example demonstrates building a master report and a detail report. The master report list orders and allows the report user to click on a particular order number to drill into a detail report for the selected order. This example illustrates using a simple parameter to cull results in the detail report and the hyperlink property within the master report to pass this parameter to the detail report. The hyperlink property within the master report is generated dynamically based on results retrieved from a query.

### Report Elements

**View Report Elements rptdesign-file here.**

This example demonstrates using Label, Text, Dynamic Text, Data, and Image elements within a report design. Some key features and differences between the elements are also identified. This example also illustrates retrieving BLOB and CLOB data from a datasource.

### Sub Reports

**View Sub Reports rptdesign-file here.**

This example demonstrates building a report that uses nested tables. The query that is bound to the inner table is parameterized to return order details for a given order number in the outer table. This example also illustrates referencing outer table columns within a nested table. This allows BIRT reports to be designed with master detail information contained within th same report. As the outer table is processing its rows the inner table query is re-executed based on information from the outer table.

### Mapping and Sorting

**View Mapping and Sorting  rptdesign-file here.**

This example demonstrates using the Mapping and Sorting features of BIRT. Mapping allows a BIRT report element to display a different value based on an expression. For example if a query returns a numerical field for month (1-12) the mapping feature can be used to present January - December. In this example we use mapping to display a credit rank for Classic Models customers. Sorting is used in many places in BIRT and is very flexible. In this example we demonstrate adding a sort expression to a Table element that is tied to a report parameter. The parameter allows entering a search string, which is then used in the sort expression to set the sort order for the table.

### Parallel Report

**View Parallel Report  rptdesign-file here.**

This example demonstrates how to build a report with parallel sections. It also illustrates using table filters to cull the data displayed. The report uses a grid element to layout two columns. In each column a set of nested tables are added to retrieve employee information and group by position hierarchy. The tables are filtered by office code.

### Highlighting and Conditional Formatting

**View Highlighting and Conditional Formatting rptdesign-file here.**

This example demonstrates how to add highlighting and conditional formatting to a BIRT report. A Products list report is developed that displays all company products. The example report uses alternating row colors and highlights rows that represent a product that is low in quantity. This report also illustrates adding a script to the onCreate event of a row to modify the row style to italics for products with high markup values.

### Grouping

**View Grouping rptdesign-file here.**

This example demonstrates building a grouped report in BIRT. The example report shows a list of customers and groups these by country. Key BIRT features that are covered in this demonstration are grouping, page breaks, table of contents, and aggregrating data per group or as a total.

## Scripting

This section of Examples focuses on scripting within BIRT. Simple reports are used to illustrate scripting functionallity. Most examples will have a before and after report that can be downloaded. In addition, the example is illustrated in a Flash presentation.

## Scripted Data Source

**View Scripted Data Source here.**

This example is intended to illustrate using BIRT's Scripted Data Source. This example simulates retrieving results from an online survey. The results of the survey are accessed using a Java Object, which is called from a BIRT Scripted Data Source.

### Integrating BIRT

You can find examples which focuses on integrating BIRT and demonstrating the design engine API and the report engine API in the Eclipse **wiki**

These examples focus on using the BIRT APIs to embed or integrate BIRT.

### Extending BIRT

This section of Examples focuses on Extending BIRT. The examples here focus on implementing BIRT supplied extension points, giving the BIRT developer the capability to add to, or change the default behavior of the designer or runtime engine. This includes adding Chart Types, aggregate functions, Data Sources and Report Items.

### Aggregate Function Extension Point

**View Aggregate rptdesign-file here.**

This example shows how to create a BIRT Aggregate Data Extension. Imagine your manager wants you to create a new more optimistic way to sum up data in a report. Is there a way that you can create a common solution that can be consistently re-used across all of your reports? Through the Birt Aggregate Data Extension you can create new custom functions that show up as native BIRT functions.

%% https://eclipse-birt.github.io/birt-website/docs/what-is-birt/

# What is BIRT?

## The Project
BIRT means Business Intelligence Reporting Tool, and that sums it up quite nicely. BIRT can pull and combine data from many different data sources (Databases, files, Java, Javascript, web services, etc..) and use this data for reporting (textual) and charting (visual).

BIRT is an open-source software project that provides the BIRT technology platform to create data visualizations. Users can embed reports into desktop and web applications, especially those based on Java and Jakarta EE. BIRT is a top-level software project within the Eclipse Foundation.

The BIRT project addresses a wide range of reporting needs. Reporting capabilities in an application are often implemented in an ad hoc fashion by the application developer, using technology that is not ideal for developing a one-off solution for that application. This is expensive and time-consuming and provides limited reporting capabilities for the end-users of the application. BIRT addresses this problem by delivering Eclipse-based open source and extensible tools and frameworks that allow developers to incorporate reporting functionality within their applications easily.

BIRT is supported by an active community of committers, contributors, and users here at Eclipse.org. The Open Standard Business Platform Project (OSBP) and its Open Standard Business Application Working Group (OSbea) also support BIRT.

The project is driven by a team of committers, contributors, and companies. BIRT was originally initiated and sponsored by Actuate with contributions from IBM and Innovent Solutions.  BIRT is licensed under the Eclipse Public License (EPL).

## The Groundswell

Today, the BIRT technology platform is one of the most widely
adopted data visualization and reporting technologies, with over 12
million downloads and around 2.5M report developers across 157 countries. BIRT
also has a growing developer community representing
all types of organizations. Major technology companies such as IBM,
Cisco, S1 and ABS Nautical Systems as well as Eclipse projects like OSBP have incorporated BIRT into their
product lines.

## The Technology Platform

BIRT has two main components: a visual report designer for
creating BIRT Designs and a runtime component for running them. The BIRT project
also includes a charting engine that is both fully integrated into the
BIRT designer and can be used standalone to incorporate charts into an
application.

BIRT designs are persisted as XML and can access many
different data sources, including JDO datastores, JFire Scripting
Objects, POJOs, SQL databases, Web Services, and XML.

Learn more about BIRT Architecture

## The Philosophy

BIRT is about open standards (see also the Eclipse project Open Standard Business Platform). It integrates with any data source in any
environment. BIRT represents a commitment to the highest standards in
software design and quality.

## Design Overview

In this section, you'll get an overview of what a BIRT design is, including:

*   Report Introduction

*   The Anatomy of a Report

Learn More

## Architecture Overview

In this section, you'll get an overview of the BIRT architecture. Topics included:

*   BIRT Components

*   Architecture Diagram

Learn More

## Designer Overview

This section will take you through a quick tour of the BIRT Designer.

Learn More

## Customization Overview

In this section, you'll get an overview of some different ways to customize your report design, including:

*   Data Customization

*   Conditional Formatting

*   Scripting

*   Java Event Coding

*   Project Management

*   Styles

*   Libraries

*   Internationalization

Learn More

## Extensibility Overview

Since BIRT cannot contain every feature needed for all
applications, it is very extendible. This section gives an overview of
what parts of BIRT can be extended. The topics included are:

*   Extensibility

*   Data Access

*   Report Items

*   Chart Types

*   Output Formats

Learn More
