source: axelor
title: BIRT Studio notes on Axelor Open Suite reports
licence: AGPL-3.0-or-later, written for BIRT Studio from the public source code of Axelor Open Suite
from: https://github.com/axelor/axelor-open-suite
version: Axelor Open Suite 9.1.15
changes: written by hand, not touched by scripts/refresh-docs.mjs

%% https://github.com/axelor/axelor-open-suite/blob/v9.1.15/axelor-base/src/main/java/com/axelor/apps/base/service/birt/template/BirtTemplateReportSettingsBuilder.java

# Birt Templates in Axelor Open Suite

## What a Birt Template record holds

A Birt Template tells Axelor Open Suite which report to print for a model, and with which parameters. Its fields:

- Name: `name`, required.
- Template file name: `templateLink`, the name of the design, such as `SaleOrder.rptdesign`.
- An uploaded design: `templateMetaFile`. When there is one, it is used instead of the template file name.
- Model: `metaModel`, the kind of record the report prints.
- Template engine: how the values of the parameters are computed, Groovy or String Template.
- Format: pdf, xlsx, doc and others. One design can have several Birt Templates, one per format.
- Attach: the printed file is attached to the record.
- Parameters: a list of name, value and type.

## Pass the id of the record and other parameters to the report (Birt Template parameters)

Each parameter of a Birt Template has a name, a value and a type. The name must be exactly the name of the report parameter in the design. The value is a template computed with the record, whose name starts with a small letter:

```
SaleOrderId   $saleOrder.id                       decimal
Timezone      ${saleOrder.company?.timezone}      string
__locale      ${com.axelor.apps.report.engine.ReportSettings.getPrintingLocale(saleOrder.clientPartner)}   string
```

These examples are for the Groovy engine. The String Template engine writes values between two dollar signs, as in `$saleOrder.id$`.

Types: string, integer, decimal, float, boolean, date, dateTime, time. A value that gives the text `null` is passed as null.

In the design, the query of the data set then uses the parameter, for example `WHERE sale_order.id = ?` with a data set parameter linked to the report parameter `SaleOrderId`.

%% https://github.com/axelor/axelor-open-suite/blob/v9.1.15/axelor-base/src/main/java/com/axelor/apps/report/engine/ReportSettings.java

# Parameters that Axelor Open Suite always sends to a report

## Database connection: DBName, UserName, Password, DefaultDriver

Axelor gives every report the connection of the application, from `axelor-config.properties`:

- `DBName`: the JDBC address (`db.default.url`).
- `UserName`: the user (`db.default.user`).
- `Password`: the password (`db.default.password`).
- `DefaultDriver`: the driver class (`db.default.driver`).

The design must declare these report parameters and link its JDBC data source to them, with property bindings:

```xml
<list-property name="propertyBindings">
  <structure>
    <property name="name">odaURL</property>
    <property name="id">209</property>
    <expression name="value" type="javascript">params["DBName"].value</expression>
  </structure>
</list-property>
```

`odaUser`, `odaPassword` and `odaDriverClass` are linked the same way. The `id` is the one of the data source. Do not write a real user or password in the design.

## Images and attached files: AttachmentPath

`AttachmentPath` is the folder of the uploaded files (`data.upload.dir`), with a slash at the end. Newer reports read a file with `com.axelor.report.tool.ImageTool.getImageBytes(id, true)` in the `onCreate` script of a dynamic image.

## Name of the printed file

`${date}` and `${time}` in the name of the output are replaced with the date (yyyyMMdd) and the time (HHmmss) of the print. The format is pdf when none is given.

%% https://github.com/axelor/axelor-open-suite/blob/v9.1.15/axelor-base/src/main/java/com/axelor/apps/base/service/BaseReportGenerator.java

# How Axelor Open Suite runs a report

## Language and time zone of the printed report: __locale and Timezone

The language of the print comes from the parameter `__locale` (for example the language of the customer). Without it, the language of the company is used. The time zone comes from the parameter `Timezone`; without it, the one of the active company of the user.

## A required parameter is missing

Before the print, Axelor looks for the required parameters of the design that have no value, and stops with an error that names them. Add the parameter to the Birt Template, or make it optional in the design.

## Change the height of the header or footer from a parameter

Reports of Axelor Open Suite, such as `SaleOrder.rptdesign`, set the size of the page in the `beforeFactory` script of the report. The master page must keep the name used there:

```javascript
if (params["HeaderHeight"].value != 0) {
  reportContext.getDesignHandle().findMasterPage("Simple MasterPage").setProperty("headerHeight", params["HeaderHeight"].value + "cm");
}
```
