source: birt
title: Eclipse BIRT Report Object Model
licence: EPL-2.0, Copyright (c) Actuate Corporation 2005-2009 and the Eclipse BIRT contributors
from: https://github.com/eclipse-birt/birt
version: 2026-12-24, commit 28532738ba
changes: converted to Markdown, without pictures and navigation, some pages left out

%% https://github.com/eclipse-birt/birt/blob/28532738bad61cee3c31ee1a57c2f3e1af958a16/docs/org.eclipse.birt.doc.isv/doc/rom/elements/AbstractMultiViews.html

# AbstractMultiViews element

The multiviews is an element that contains report items. Each report item in multiviews can be represented as "the view" of the host element. The view element shares same data structure with the host element. The data structure properties includes: dataSet, boundDataColumns, filters, sorts and paramBindings. etc.

## Properties of AbstractMultiViews element

- `index` (integer, default `-1`): Indicates which view works. The valid value is 0 and any positive integer.

%% https://github.com/eclipse-birt/birt/blob/28532738bad61cee3c31ee1a57c2f3e1af958a16/docs/org.eclipse.birt.doc.isv/doc/rom/elements/AbstractScalarParameter.html

# AbstractScalarParameter element

Represents the abstract scalar parameter types, which defines a single-value parameter. Abstract scalar parameters can provide a selection list. The list can be static (defined by the selectionList property) or dynamic (defined by the dataSet, valueExpr and labelExpr properties.) The user can sort this list by specified key and direction(as controlled by the sortDirection, sortBy and sortByColumn properties).

## Properties of AbstractScalarParameter element

- `dataSetName` (DataSet Reference, "DataSet Name", default `None`): Refer to a data set for the dynamic selection list.
- `dataType` (choice (paramType), "Data type", default `string`): The data type for the parameter.
- `defaultValue` (list, "Default value", default `None`): The default value of the parameter.
- `distinct` (boolean, default `true`)
- `isRequired` (boolean, "Is required", default `true`): The flag that indicates whether the value of the parameter is required.
- `labelExpr` (expression, "Label expression", default `None`): The prompt for the dynamic choices.
- `listLimit` (integer, "List limit", default `None`): List limitation number.
- `selectionList` (List of SelectionChoice Structures, "Selection list", default `None`): Defines a selection list for the parameter: static list of values from which the user can choose.
- `sortBy` (choice (paramSortValues), "Sort by", default `None`): The sort key for parameter values when preview.
- `sortByColumn` (expression, "Sort by column", default `None`): The expression by which the result sorts.
- `sortDirection` (choice (sortDirection), "Sort direction", default `None`): The sort order for parameter values when preview.
- `valueExpr` (expression, "Value expression", default `None`): The expression to get the value for the choice.
- `valueType` (choice (paramValueType), "Value type", default `static`): The parameter type for this scalar parameter.

## dataSetName property of AbstractScalarParameter element

DataSet Reference, "DataSet Name", default `None`. Refer to a data set for the dynamic selection list.

Refer to a data set for the selection list. Once this property is set, the selection list is dynamic.

## dataType property of AbstractScalarParameter element

choice (paramType), "Data type", default `string`. The data type for the parameter.

The data type for the parameter. The data type controls how the Requester formats, parses and validates the parameter. Every type can optionally provide a choice list. And, the parameter can require that the user select one of the choices.

Choices: `string`, `float`, `decimal`, `dateTime` (Date Time), `boolean`, `integer`, `date`, `time`, `javaObject` (Java Object).

## defaultValue property of AbstractScalarParameter element

list, "Default value", default `None`. The default value of the parameter.

The default value for the parameter. The default value can be an expression, but cannot reference any other parameters.

## isRequired property of AbstractScalarParameter element

boolean, "Is required", default `true`. The flag that indicates whether the value of the parameter is required.

The flag indicates whether the value of the parameter is required. true if the value of the parameter is required. For string type parameter, if the value is required, it cannot be null or empty. For other type parameters, required value cannot be null.

## labelExpr property of AbstractScalarParameter element

expression, "Label expression", default `None`. The prompt for the dynamic choices.

An expression that returns the display value for each row in the dynamic list.

## listLimit property of AbstractScalarParameter element

integer, "List limit", default `None`. List limitation number.

Value for the list limitation number. If the limitation is provided, only the top-n choices will be available in the parameter request dialog.

## selectionList property of AbstractScalarParameter element

List of SelectionChoice Structures, "Selection list", default `None`. Defines a selection list for the parameter: static list of values from which the user can choose.

The parameter selection list provides a developer-defined list of choices. Every choice has two parts: a choice and a label. The label can be externalized and appears in the UI. The choice is the value passed to the report. For example, labels may be "Open" and "Closed", while the values are 0 and 1. The items in the list are of the type given by the parameter data type.

## sortBy property of AbstractScalarParameter element

choice (paramSortValues), "Sort by", default `None`. The sort key for parameter values when preview.

The sort key for parameter values when preview.Its value can be label or value.

Choices: `value`, `label` (Display Text).

## sortDirection property of AbstractScalarParameter element

choice (sortDirection), "Sort direction", default `None`. The sort order for parameter values when preview.

The sort order for parameter values when preview. Its value can be asc or desc.

Choices: `asc` (Ascending), `desc` (Descending).

## valueExpr property of AbstractScalarParameter element

expression, "Value expression", default `None`. The expression to get the value for the choice.

The expression on the data row from the dynamic list data set that returns the value for the choice.

## valueType property of AbstractScalarParameter element

choice (paramValueType), "Value type", default `static`. The parameter type for this scalar parameter.

The parameter type for this scalar parameter. Its value can be dynamic or static.

Choices: `static`, `dynamic`.

%% https://github.com/eclipse-birt/birt/blob/28532738bad61cee3c31ee1a57c2f3e1af958a16/docs/org.eclipse.birt.doc.isv/doc/rom/elements/AccessControl.html

# AccessControl element

## Properties of AccessControl element

- `permission` (choice (accessPermission), "Access permission", default `None`). Choices: `allow`, `disallow`
- `roles` (list, default `None`)
- `userNames` (list, "User names", default `None`)

%% https://github.com/eclipse-birt/birt/blob/28532738bad61cee3c31ee1a57c2f3e1af958a16/docs/org.eclipse.birt.doc.isv/doc/rom/elements/AutoText.html

# AutoText element

The autotext item can define page number or total page of the report. The developer defines pages to aid in report layout. Each autotext can show one of followings: pageNumber: the current page number. totalPage: the count of pages in the report.

## Properties of AutoText element

- `pageVariable` (string, "Page variable", default `None`)
- `type` (choice (autoTextType), "Type of autotext", default `None`): The display type of the auto text.

## Script events and methods of AutoText element

- `onCreate`
- `onPageBreak`
- `onPrepare`
- `onRender`

## type property of AutoText element

choice (autoTextType), "Type of autotext", default `None`. The display type of the auto text.

An autotext item can show either the current page number or the page count in the report.

Choices: `page-number` (Page Number), `total-page` (Total Page), `page-number-unfiltered` (Page Number unfiltered), `total-page-unfiltered` (Total Page unfiltered), `page-variable` (Page Variable).

%% https://github.com/eclipse-birt/birt/blob/28532738bad61cee3c31ee1a57c2f3e1af958a16/docs/org.eclipse.birt.doc.isv/doc/rom/elements/CascadingParameterGroup.html

# CascadingParameterGroup element

A parameter group creates a visual grouping of dynamic parameters, value of a paticular parameter depends on the value of some other value. These parameters within the group are called cascading parameters. The developer controls the order that parameters appear in the group. The values of of the cascading parameters will be displayed as dynamically populated lists, and they will be displayed in the same order in which they are defined in the group. The parameters in the cascading parameter group share a same data set.

## Properties of CascadingParameterGroup element

- `dataSet` (DataSet Reference, "Data set", default `None`): The name of the data set that provides data for the dynamic parameters within the group.
- `dataSetMode` (choice (dataSetMode), "Single or multiple data sets", default `single`). Choices: `single` (Single data set), `multiple` (Multiple data set)

## Slots of CascadingParameterGroup element

- `parameters`: The set of parameters that appear inside the cascading parameter group.

## dataSet property of CascadingParameterGroup element

DataSet Reference, "Data set", default `None`. The name of the data set that provides data for the dynamic parameters within the group.

The name of the data set that provides data for the dynamic parameters within the group. Parameters in a cascading parameter group share a same data set.

%% https://github.com/eclipse-birt/birt/blob/28532738bad61cee3c31ee1a57c2f3e1af958a16/docs/org.eclipse.birt.doc.isv/doc/rom/elements/Cell.html

# Cell element

Each grid or table row contains some number of cells. A cell can span multiple columns. The design need not specify a cell for each column; columns without cells are presumed empty. If the cell contains more than one item, the items appear vertically within the cell. The developer should generally use a container to better control the positioning of items when the cell contains multiple items. The cell height and width are optional and are seldom needed. However, they are available for situations where it is required to force a cell to a particular size.

## Properties of Cell element

- `antidiagonalColor` (color, "Antidiagonal color", default `black`). Choices: `maroon`, `red`, `orange`, `yellow`, `olive`, `purple`, `fuchsia`, `white`, `lime`, `green`, `navy`, `blue`, `aqua`, `teal`, `black`, `silver`, `gray`
- `antidiagonalNumber` (integer, "Antidiagonal number", default `0`)
- `antidiagonalStyle` (choice (lineStyle), "Antidiagonal style", default `none`). Choices: `none` (No Line Style), `solid`, `dotted`, `dashed`, `double`, `groove`, `ridge`, `inset`, `outset`
- `antidiagonalThickness` (dimension, "Antidiagonal thickness", default `medium`). Choices: `thin`, `medium`, `thick`
- `bookmark` (expression, default `None`)
- `bookmarkDisplayName` (string, "Bookmark display name", default `None`)
- `colSpan` (integer, "Column span", default `1`): The number of columns that this cell spans.
- `column` (integer, default `One after the previous column.`): The column in which the cell starts.
- `diagonalColor` (color, "Diagonal color", default `black`). Choices: `maroon`, `red`, `orange`, `yellow`, `olive`, `purple`, `fuchsia`, `white`, `lime`, `green`, `navy`, `blue`, `aqua`, `teal`, `black`, `silver`, `gray`
- `diagonalNumber` (integer, "Diagonal number", default `0`)
- `diagonalStyle` (choice (lineStyle), "Diagonal style", default `none`). Choices: `none` (No Line Style), `solid`, `dotted`, `dashed`, `double`, `groove`, `ridge`, `inset`, `outset`
- `diagonalThickness` (dimension, "Diagonal thickness", default `medium`). Choices: `thin`, `medium`, `thick`
- `drop` (choice (dropType), default `none`): Whether the cells defined in this row should expand to fill the entire table or group.
- `eventHandlerClass` (string, "Event handler class", default `None`): The full qulified name of the event handler class.
- `headers` (expression, default `None`)
- `height` (dimension, default `The height is automatically sized to its content.`): Minimum cell height.
- `newHandlerOnEachEvent` (boolean, "New handler on each event", default `false`)
- `rowSpan` (integer, "Row span", default `1`): The number of rows that this cell spans.
- `scope` (choice (scopeType), default `None`). Choices: `row`, `col` (Column), `rowgroup` (Row Group), `colgroup` (Column Group)
- `style` (Style Reference, default `None`): Name of the style applied to this cell.
- `viewAction` (choice (viewAction), "View action", default `NoChange`). Choices: `NoChange` (No Change), `Changed`, `Added`, `Deleted`
- `width` (dimension, default `Cell width will be computed by the table or grid based on contents.`): Minimum cell width.

## Script events and methods of Cell element

- `onCreate`: Script executed when the element is created in the Factory.
- `onPrepare`: It is for a script startup phase. No data binding yet. The design of an element can be changed here.
- `onRender`: Script executed when the element is prepared for rendering in the Presentation engine.

## Slots of Cell element

- `content`: Report items that appear inside the cell.

## colSpan property of Cell element

integer, "Column span", default `1`. The number of columns that this cell spans.

The number of columns that this cell spans. Defaults 1 one, meaning that the cell appears in only one column.

## column property of Cell element

integer, default `One after the previous column.`. The column in which the cell starts.

The column in which the cell starts. Columns are numbered from 1.

## drop property of Cell element

choice (dropType), default `none`. Whether the cells defined in this row should expand to fill the entire table or group.

Whether the cells defined in this row should expand to fill the entire table or group. Allows creating a "drop" header within a table. See explanation in the ROM List and Table Specification. Ignored for grids, and for cells that are not in group headers.

Choices: `none`, `detail`, `all`.

## eventHandlerClass property of Cell element

string, "Event handler class", default `None`. The full qulified name of the event handler class.

Full quilified name of the event handler class, used to specify an external Java class which define the scripting behavior that will be executed at runtime.

## height property of Cell element

dimension, default `The height is automatically sized to its content.`. Minimum cell height.

Minimum cell height. Generally omitted. The size of the cell is the minimum of the height of its contents and the minimum cell height. The final cell height is set by the overall row. A better practice is to set the height of the row instead the height of a cell.

## rowSpan property of Cell element

integer, "Row span", default `1`. The number of rows that this cell spans.

The number of rows that this cell spans. Defaults to 1, meaning the cell appears in only one row.

## style property of Cell element

Style Reference, default `None`. Name of the style applied to this cell.

Rows provide many style properties. The style properties are defined in the ROM Styles Specification. A cell can inherit its style properties from a parent element, from a named style, or from a style that identifies the context in which the item appears. This property provides the name of the shared style to use. This cell can also set the value of style properties. Properties set on this element "override" those inherited from a parent element or a shared style.

## width property of Cell element

dimension, default `Cell width will be computed by the table or grid based on contents.`. Minimum cell width.

Minimum cell width. Can be an absolute or relative width. If omitted, then BIRT or the browser computes the cell width based on content. Many users find it more intuitive to set the width on the column, rather than on individual cells. The overall column width is the minimum of the column width and the width of each cell within the column. All cells are then sized to the width of the column.

%% https://github.com/eclipse-birt/birt/blob/28532738bad61cee3c31ee1a57c2f3e1af958a16/docs/org.eclipse.birt.doc.isv/doc/rom/elements/Column.html

# Column element

The column element defines one column within a grid. If an element references a column that does not exist, then BIRT creates the column implicitly as a variable-width column. The developer defines columns to aid in report layout. Each column has the following properties: Width: a column can be variable width or fixed width. Style: a column can use the style defined for the grid as a whole, or can define a separate style. The developer uses this to create a distinct border around the column, use a different background color, etc. Alignment: how to align items with the column: left, center or right. Each column definition element defines one or more adjacent columns in the table. The column definition section is optional. If not provided, BIRT ERD computes the set of columns from the table bands, as described below.

## Properties of Column element

- `repeat` (integer, default `1`): The number of adjacent columns described by this element.
- `style` (Style Reference, default `None`): Name of the style applied to this column.
- `suppressDuplicates` (boolean, "Suppress duplicates", default `false`)
- `viewAction` (choice (viewAction), "View action", default `NoChange`). Choices: `NoChange` (No Change), `Changed`, `Added`, `Deleted`
- `visibility` (List of HideRule Structures, default `None`)
- `width` (dimension, default `None`): The width of the column.

## repeat property of Column element

integer, default `1`. The number of adjacent columns described by this element.

A table often has a series of columns with an identical format. For example, an accounting report may display debits in one column and credits in another. This property is a convenience to allow defining the column attributes once, and apply them to a set of adjacent columns.

## style property of Column element

Style Reference, default `None`. Name of the style applied to this column.

Column provides many style properties. The style properties are defined in the ROM Styles Specification. A column can inherit its style properties from a parent element, from a named style, or from a style that identifies the context in which the item appears. This property provides the name of the shared style to use. This item can also set the value of style properties. Properties set on this element "override" those inherited from a parent element or a shared style.

## width property of Column element

dimension, default `None`. The width of the column.

The width of the column. The width can be omitted. If so, BIRT automatically computes the width based on the content of the table. Widths can be absolute (1 inch) or relative (20%). Widths are entered using the CSS dimension system. See the discussion of Dimensions in the ROM Overview Specification for details.

%% https://github.com/eclipse-birt/birt/blob/28532738bad61cee3c31ee1a57c2f3e1af958a16/docs/org.eclipse.birt.doc.isv/doc/rom/elements/Cube.html

# Cube element

The cube is an abstract element that defines the basic properties of a OLAP cube element. The derived elements, tabular and ODA cube elements, provide dimension and measure group contents that are defined in this cube itself.

## Properties of Cube element

- `defaultMeasureGroup` (MeasureGroup Reference, "Default measure group", default `None`): Name of the default measure group applied to this cube element.
- `filter` (List of FilterCondition Structures, "Filter conditions", default `None`): Filter criteria to apply to query result in the cube element.

## defaultMeasureGroup property of Cube element

MeasureGroup Reference, "Default measure group", default `None`. Name of the default measure group applied to this cube element.

The cube element can define multiple measure group element. This property specified the default one to be made query and rendered. If it is not set or given the value of a non existing measure group, the first measure group element is read as the default one if existing.

## filter property of Cube element

List of FilterCondition Structures, "Filter conditions", default `None`. Filter criteria to apply to query result in the cube element.

The filter property specifies filter criteria to apply to each row in the data set. The filter can contain BIRT expressions (in JavaScript.) If you want the database to do the filtering, put the filter criteria in the WHERE clause of your query.

%% https://github.com/eclipse-birt/birt/blob/28532738bad61cee3c31ee1a57c2f3e1af958a16/docs/org.eclipse.birt.doc.isv/doc/rom/elements/Data.html

# Data element

A data element displays data from a data set, an expression, a parameter, etc. Data items display the value of a column, parameter or expression. Data items are for use with grids, containers, matrices, tables and other items that need a short, discrete data value. Data items allow Java-like multi-part formats: One of the common formats used by some people is: #,##0_);(#,##0);"---". See the Style element for a description of the available styles. BIRT applies one of the predefined styles depending on the data value of the item. If the expression returns a number, then BIRT applies the number style. If the expression returns a string, then BIRT applies the string style. And, if the expression returns a date, then BIRT applies the date style. See Also Label element Multi-line Data element Style element

## Properties of Data element

- `action` (Action Structure, default `None`): Optional hyperlink defined for the data item.
- `helpText` (string, "Help text", default `None`): Optional tool-tip text that appears when the user hovers the cursor over the item.
- `helpTextID` (resourceKey, "Help text key", default `None`)
- `resultSetColumn` (string, "Result set column", default `None`): The bound column name refers to the value to display in the item.

## Script events and methods of Data element

- `onCreate`: Script executed when the element is created in the Factory.
- `onPageBreak`
- `onPrepare`: It is for a script startup phase. No data binding yet. The design of an element can be changed here.
- `onRender`: Script executed when the element is prepared for rendering in the Presentation engine.

## action property of Data element

Action Structure, default `None`. Optional hyperlink defined for the data item.

Optional hyperlink defined for the data item. Like the value expression, the hyperlink is computed, and can link to a different resource for each data item instance.

## helpText property of Data element

string, "Help text", default `None`. Optional tool-tip text that appears when the user hovers the cursor over the item.

Reports often display large amounts of data on a single page. Data items are often short. While this works well once the user is familiar with the meaning of each data string/value, it can make the report confusing to the first-time user. Help-text helps bridge the gap. It allows the user to display a number, such as the Return on Investment (ROI) for an asset in the report. If the user needs more information, he can hover the cursor over the label and help text will appear that says something like, "Return on Investment: defined as the ratio of profit to funds invested." The help text is optional. If no text is present, then no tool-tip text will appear. The help text can be externalized. The help text is static, it cannot vary for each data item.

## resultSetColumn property of Data element

string, "Result set column", default `None`. The bound column name refers to the value to display in the item.

The bound column name refers to the value to display in the item. Through the boudn column, it can also reference a report parameter, a formula, a special value or other data item. The expression is usually evaluated when the report is rendered, not in the Factory, though it may be evaluated in the Factory also. Expressions should depend only on variables and objects available both in the Factory and Presentation Engine. See the ROM Scripting Specification for details. BIRT automatically determines the type of formatting to apply based on the actual return value of each expression. If the return value is a Number, BIRT applies numeric formatting. If the return value is a Date, BIRT applies date/time formatting. If the return value is a String, BIRT applies string formatting. The data item itself does not have a type; the type is computed independently for each and every data item based on the return value of this expression.

%% https://github.com/eclipse-birt/birt/blob/28532738bad61cee3c31ee1a57c2f3e1af958a16/docs/org.eclipse.birt.doc.isv/doc/rom/elements/DataGroup.html

# DataGroup element

An element can be divided into a number of groups. Groups often have subtotals. For example, a sales report may show totals per sales rep and region. A data group is defined by a group key. The key is a column from the query. If the group key is a time field then user often want to group on an interval such as month or quarter.

## Properties of DataGroup element

- `filter` (List of FilterCondition Structures, default `None`): A filter to apply to the each group as a whole.
- `groupName` (string, "Name", default `None`): Optional name of the group.
- `interval` (choice (interval), default `none`): When creating intervals, this property allows grouping on a range of contiguous values.
- `intervalBase` (string, "Interval base", default `None`): In conjunction with Interval and IntervalRange, determines how data is divided into groups.
- `intervalRange` (float, "Interval range", default `None`): Number of contiguous groups to merge to create a single group.
- `keyExpr` (expression, "Key expression", default `None`): The expression for the group key.
- `sort` (List of SortKey Structures, default `None`): Custom sort criteria to apply to the groups as a whole.
- `sortDirection` (choice (sortDirection), "Sort direction", default `asc`): The sort direction for the groups at this level.
- `sortType` (choice (sortType), "Sort type", default `none`): Sort type property. Choices: `none` (No Sort Type), `sort-on-group-key` (Sort on Group Key), `complex-sort` (Complex Sort)

## filter property of DataGroup element

List of FilterCondition Structures, default `None`. A filter to apply to the each group as a whole.

A filter to apply to the each group as a whole. The filter conditions should apply to values that are constant for each group. This means that the filter expressions should be functionally dependent on the group key, or should be defined on aggregates computed over the group. For example, display only customers with non-zero sales totals, or display only the top 10 customers as determined by sales.

## groupName property of DataGroup element

string, "Name", default `None`. Optional name of the group.

Optional name of the group. The group name must be unique within the list or table. The name is used to identify the group in aggregates as explained in the scripting specification.

## interval property of DataGroup element

choice (interval), default `none`. When creating intervals, this property allows grouping on a range of contiguous values.

This property allows the group to include a range of contiguous values. For example, a monthly sales report may want to summarize a list of individual transactions, each of which has a transaction date. Using the Month interval, BIRT will cause a break to occur each time the transaction dates move into a different calendar month. Use this property with the intervalRange property to select a set of contiguous values. For example, a bi-monthly report would use the Month interval with an intervalRange of 2.

Choices: `none` (No Interval), `prefix`, `year`, `quarter`, `month`, `week`, `day`, `hour`, `minute`, `second`, `interval`.

## intervalBase property of DataGroup element

string, "Interval base", default `None`. In conjunction with Interval and IntervalRange, determines how data is divided into groups.

In conjunction with Interval and IntervalRange, determines how data is divided into groups.

## intervalRange property of DataGroup element

float, "Interval range", default `None`. Number of contiguous groups to merge to create a single group.

When creating intervals, this attribute allows grouping on a range of contiguous values. For example, to show data over the span of three hours, set the grouping interval to hours and the range to 3. The user enters the interval range here. The following shows the meaning of the range for each interval type. Interval Meaning of Range None Ignored Prefix The number of characters in the prefix. Date/Time The number of the units. Interval The numeric interval

## keyExpr property of DataGroup element

expression, "Key expression", default `None`. The expression for the group key.

Gives the group key as an expression. The group key says when to cause a group break listing. For example, if the group is by state, then the group key might be " row.state ". A level break occurs each time the key changes. At each level break, the current group is ended, and a new group started. The expression most often is just a column, but can be a computed value.

## sort property of DataGroup element

List of SortKey Structures, default `None`. Custom sort criteria to apply to the groups as a whole.

Custom sort criteria to apply to the groups as a whole. For example, the report may group customers by customer ID, but sort the customers by total sales or by customer name.

## sortDirection property of DataGroup element

choice (sortDirection), "Sort direction", default `asc`. The sort direction for the groups at this level.

The sort direction applies only if the List does not have a custom sort defined using the sort property. The default group sort key is the group key.

Choices: `asc` (Ascending), `desc` (Descending).

%% https://github.com/eclipse-birt/birt/blob/28532738bad61cee3c31ee1a57c2f3e1af958a16/docs/org.eclipse.birt.doc.isv/doc/rom/elements/DataSet.html

# DataSet element

## Properties of DataSet element

- `cachedMetaData` (CachedMetaData Structure, "Cached metadata", default `None`): Cached derived data attributes of a data set.
- `columnHints` (List of ColumnHint Structures, "Column hints", default `None`): Defines the report-related data attributes of the result sets columns.
- `computedColumns` (List of ComputedColumn Structures, "Computed columns", default `None`): User-defined columns in the result set.
- `filter` (List of FilterCondition Structures, default `None`): An optional set of filters to apply to the result set before any other data transforms.
- `needsCache` (boolean, "Needs cache for data-engine", default `false`)
- `parameters` (List of DataSetParam Structures, "Data set parameters", default `None`): Defines the data access attributes of the list of input and/or output parameters.
- `resultSetHints` (List of ResultSetColumn Structures, "Result set hints", default `None`)
- `rowFetchLimit` (integer, "Max number of rows to fetch from data set", default `None`)
- `sortHints` (List of SortHint Structures, "Sort hints", default `None`): List of sort hints which support row ordering.

## cachedMetaData property of DataSet element

CachedMetaData Structure, "Cached metadata", default `None`. Cached derived data attributes of a data set.

Defines the cached derived data attributes of a data set. The BIRT designer uses the cached information until the user initiates refresh and reconciles with the latest derived data attributes provided by the connected data source. This property is used during report design time only; its content is maintained by the BIRT designer tool.

## columnHints property of DataSet element

List of ColumnHint Structures, "Column hints", default `None`. Defines the report-related data attributes of the result sets columns.

In BIRT, a result set column can be defined with an alias. Aliases are useful in cases where a column name is awkward, or is used by multiple columns in a result set. BIRT reports provide a rich viewing experience. The user can search the report, extract data to a file, export data to an OLAP system, and more. Such operations work on the actual data sets result set instead of on the presentation of the data. Column hints let the report developer customize the search and data extract experience. The column hint element provides a number of "hints" about result set columns. The hints override BIRT defaults for how columns are handled during viewing. Hints can be provided for both retrieved and computed columns. Column hints are keyed to the data sets primary result set using names. The user must understand how to keep the hints in sync with the data set when either the data set definition, or underlying data source, changes. BIRT uses the column hints in the following cases: The report references a column using the alias defined in the column hint. The report references a column (retrieved or computed) that is also referenced by the column hint. The column hint has the Export attribute set to "always". In each case, BIRT checks whether the data set provides the requested column. If so, it continues processing the report. If not, it issues a fatal runtime error.

## computedColumns property of DataSet element

List of ComputedColumn Structures, "Computed columns", default `None`. User-defined columns in the result set.

A computed column is a user-defined column produced as an expression of other columns within the data sets primary result set. It is not of the columns retrieved directly from the underlying data provider.

## filter property of DataSet element

List of FilterCondition Structures, default `None`. An optional set of filters to apply to the result set before any other data transforms.

An optional set of filters that apply to the data sets primary result set. A data sets filter is applied to each row of the retrieved result set before any other data transforms. The filter expression should thus not contain any aggregation functions. It usually references at least one column from a data row, and may also reference a report parameter or other scripting variable.

## parameters property of DataSet element

List of DataSetParam Structures, "Data set parameters", default `None`. Defines the data access attributes of the list of input and/or output parameters.

Many data sets allow parameters, which can be of input and/or output modes. For some, the user must define the parameters as part of the data set definition. For other data sets, the driver itself can provide the set of parameter definitions from the information available in a data set query. In the latter case, parameter definitions are derived data and are not stored in the parameter definition. Some drivers refer to a parameter by position. Others can refer to a parameter by name. Also, for some data sets, the data set definition can omit parameter definitions for optional parameters not used within the report. Not all parameter properties are required. If a property is omitted. BIRT assumes that the data set implementation can provide it at run time. If the driver cannot provide the information, then a runtime error occurs. This is an optional list of data set parameter definitions, used only when the underlying data provider cannot provide this information. When contradicting meta-data are found between those provided dynamically by a data provider and those specified in a data set definition, the data provider&iuml;&iquest;&frac12;s meta-data takes precedence.

## sortHints property of DataSet element

List of SortHint Structures, "Sort hints", default `None`. List of sort hints which support row ordering.

List of sort hints which support row ordering.Sort hint can be mapped to ODA corresponding values.

%% https://github.com/eclipse-birt/birt/blob/28532738bad61cee3c31ee1a57c2f3e1af958a16/docs/org.eclipse.birt.doc.isv/doc/rom/elements/DataSource.html

# DataSource element

The Data Source script methods execute as methods of a JavaScript object that represents the data source. See the Data Scripting Objects section for a description of the DataSource scripting object. See Also DataSource scripting object

## Script events and methods of DataSource element

- `afterClose`: Called just after closing the data source connection.
- `afterOpen`: Perform initialization after opening the data source connection for data access.
- `beforeClose`: Called just before closing the data source connection.
- `beforeOpen`: Perform initialization before opening the data source connection for data access.

%% https://github.com/eclipse-birt/birt/blob/28532738bad61cee3c31ee1a57c2f3e1af958a16/docs/org.eclipse.birt.doc.isv/doc/rom/elements/DerivedDataSet.html

# DerivedDataSet element

The Derived Data Set represents an extended data set that defines query text which is managed by an extension driver. The Derived Data Set element defines a series of sub data set elements that are referred in their query text. The item in the list can be any type of data set Model supports, such as script data set, ODA data set, joint data set and another derived data set.

## Properties of DerivedDataSet element

- `extensionID` (string, "Extension ID", default `None`): The ID of a data set type supported by the ODA data source extension.
- `inputDataSets` (list, "Input data sets", default `None`): The sub data set elements that the query text refer.
- `queryText` (xml, "Query", default `None`): The static query text to execute.

## extensionID property of DerivedDataSet element

string, "Extension ID", default `None`. The ID of a data set type supported by the ODA data source extension.

The fully qualified ID that uniquely identifies the type of ODA data set definition in the BIRT environment. It is defined in the ODA data source extension plug-in manifest (plugin.xml) in the dataSet.id attribute. Its value is optional if the ODA extension supports only one type of data set.

## inputDataSets property of DerivedDataSet element

list, "Input data sets", default `None`. The sub data set elements that the query text refer.

List of the name of the sub data sets that this element refers.

## queryText property of DerivedDataSet element

xml, "Query", default `None`. The static query text to execute.

The query text used in opening a data set. Specific ODA driver defines the format of this string. The query text is passed through to the ODA run-time driver to prepare a query for execution.

%% https://github.com/eclipse-birt/birt/blob/28532738bad61cee3c31ee1a57c2f3e1af958a16/docs/org.eclipse.birt.doc.isv/doc/rom/elements/DesignElement.html

# DesignElement element

The design element is an internal, abstract element used to implement basic features of ROM elements. It provides the following: User-defined property definitions Property values as name/value pairs Customization of which properties can appear in the UI Methods Custom XML The design element provides a framework for customizing properties. The developer can add application-specific properties. These properties appear in the JRP ERD property sheet identically to ROM-defined properties. The developer can identify the property type using a wide variety of choices. JRP ERD automatically displays a property builder UI based on the property type. The developer can also hide JRP ERD or custom-defined properties. The developer can add custom properties to a component, and can hide ROM-defined properties. Together, these help the developer create highly customized, reusable components tailored to the needs of a given application. The DesignElementDefn object is available to your scripts. It provides the information about the design of an object. Every ROM element has design information, and many have separate run-time information. The design object provides access to the information defined in the XML schema file. It is most useful to get access to user-defined properties and property values so that scripts can customize report behavior. Not all properties are available for all kinds of elements. See the derived element definitions for details. Some of the elements derived from this one support inheritance. If so, then the value of the above properties include values inherited up the inheritance chain.

## Properties of DesignElement element

- `customXml` (xml, "Custom XML", default `None`): Custom XML associated with an element.
- `propertyMasks` (List of PropertyMask Structures, "Property masks", default `None`): List of user-defined property masks.
- `userProperties` (List of UserProperty Structures, "User properties", default `None`): List of user-defined properties for the element.

## customXml property of DesignElement element

xml, "Custom XML", default `None`. Custom XML associated with an element.

Applications can associate their own XML with any ROM report element. BIRT ignores this XML other than to make it available to user scripts. User scripts can use this XML to provide custom report behavior. The XML must be valid. XML elements must be balanced. The XML should use a third-party name space, but the name space is not required.

## propertyMasks property of DesignElement element

List of PropertyMask Structures, "Property masks", default `None`. List of user-defined property masks.

Property masks allow the user to customize the set of properties available for a reusable component. Null if no masks are defined. Each item in the array is a PropertyMask object.

## userProperties property of DesignElement element

List of UserProperty Structures, "User properties", default `None`. List of user-defined properties for the element.

The list of user-defined properties defined for this element. Null if no user-defined properties are available. Each item in the array is a UserProperty object. As noted above, JRP ERD elements can define custom properties. A property has two parts: a definition and a value. The definition provides the name, type and other descriptive information. The value is something that another developer enters to set the property. For example, suppose the developer defines an "AlertColor" property for a library component. A developer who uses this element might set the value of the property to "Red."

%% https://github.com/eclipse-birt/birt/blob/28532738bad61cee3c31ee1a57c2f3e1af958a16/docs/org.eclipse.birt.doc.isv/doc/rom/elements/Dimension.html

# Dimension element

The dimension is an abstract element that defines the basic properties of a OLAP dimension element. The derived elements, tabular and ODA dimension elements, provide hierarchy contents that are defined in this dimension itself.

## Properties of Dimension element

- `defaultHierarchy` (Hierarchy Reference, "Default hierarchy", default `None`): Name of the default hierarchy applied to this dimension.
- `isTimeType` (boolean, "Is time type", default `false`): Indicates whether the data type of the dimension is time.

## defaultHierarchy property of Dimension element

Hierarchy Reference, "Default hierarchy", default `None`. Name of the default hierarchy applied to this dimension.

The hierarchy element can define multiple hierarchy element. This property specified the default one to be made query and rendered. If you don't set the value or give the value of a non existing hierarchy, the first hierarchy element is read as the default one if existing.

## isTimeType property of Dimension element

boolean, "Is time type", default `false`. Indicates whether the data type of the dimension is time.

This property indicates whether this dimension is a special type of Time. This is used to speed up the performance. True if the dimension is time type; otherwise false. By default, the value is FALSE.

%% https://github.com/eclipse-birt/birt/blob/28532738bad61cee3c31ee1a57c2f3e1af958a16/docs/org.eclipse.birt.doc.isv/doc/rom/elements/DynamicFilterParameter.html

# DynamicFilterParameter element

This element supports dynamic ad hoc parameter feature.

## Properties of DynamicFilterParameter element

- `column` (string, default `None`): Refers to the data set column.
- `displayType` (choice (dynamicFilterChoice), "Display type", default `simple`): The display type for the parameter.. Choices: `simple`, `advanced`
- `filterOperator` (list, "Filter operator", default `None`): Contains a set of operators.

%% https://github.com/eclipse-birt/birt/blob/28532738bad61cee3c31ee1a57c2f3e1af958a16/docs/org.eclipse.birt.doc.isv/doc/rom/elements/ExtendedItem.html

# ExtendedItem element

Represents an extended item element. The extended report item allows third-party developers to create report items that work within BIRT virtually identically to BIRT-defined items. Extended items can use the user-properties discussed above to define properties. Extended items are defined in a Java plug-in that contributes behavior to the Eclipse Report Developer, to the Factory and to the Presentation Engine. The extended item can fully participate with the other BIRT extension facilities, meaning that report developers can add properties and scripts to an extended item, providing a very powerful way to create application-specific functionality. An extended item is defined by a plug-in. The plug-in is specific to BIRT, and is different from an Eclipse plug-in. Each item plug-in has four parts: Design: handles the model that describes the report item. User Interface: the UI displayed for the item. This is in the form of an Eclipse plug-in. Factory: how to gather the data for the extended item, and compute its default size in the Factory. Presentation: how to render the extended item when rendering the report to HTML, PDF or other formats.

## Properties of ExtendedItem element

- `altText` (string, "Alternative text", default `None`)
- `altTextID` (resourceKey, "Alternative text key", default `None`)
- `extensionName` (string, "Extension name", default `None`): A unique extension name to identify the extension
- `extensionVersion` (string, "Extension version", default `None`)
- `filter` (List of FilterCondition Structures, default `None`): A list of filter conditions that can be applied to the extended item

## Script events and methods of ExtendedItem element

- `onCreate`: Script executed when the element is created in the Factory.
- `onPageBreak`
- `onPrepare`: It is for a script startup phase. No data binding yet. The design of an element can be changed here.
- `onRender`: Script executed when the element is prepared for rendering in the Presentation engine.

## extensionName property of ExtendedItem element

string, "Extension name", default `None`. A unique extension name to identify the extension

Indicates which extension this extended item is extended from. Using this name, BIRT can get the extension definition. The name is an internal name for an implementation of extension.

## filter property of ExtendedItem element

List of FilterCondition Structures, default `None`. A list of filter conditions that can be applied to the extended item

A list of filter conditions that can be applied to the extended item

%% https://github.com/eclipse-birt/birt/blob/28532738bad61cee3c31ee1a57c2f3e1af958a16/docs/org.eclipse.birt.doc.isv/doc/rom/elements/FilterConditionElement.html

# FilterConditionElement element

The filter criteria defines a filter to apply to a List, Table, Group or other element. Expressions are of the form "expression op value" or "expression op value 1, value 2". A special case is "expression is true" in which the expression itself is a Boolean expression. The simplest expression is comparison with a column in the data row: row.State = "CA" A slightly more complex comparison is to use a report parameter: row.State = params.StateParam Some conditions may require conditional logic: ( row.Balance < 0 || row.Status = "Suspended") is true Note that the "is true" is present just to say that the entire expression should, itself, be treated as a complete condition. Ranking expressions let the report choose only the most interesting rows: row.Balance Top 10 Which means to display the ten customers with the highest balances. When used with groups, a filter can refer to total computed over the group: Total.sum( row.InvoiceAmt) > 1000 The filter can also refer to totals computed over the entire data set, or a higher level group. To display only customers whose sales account for at least 5% of total sales: Total.sum( row.InvoiceAmt) >= Total.sum_overall( row.InvoiceAmt) * 0.05

## Properties of FilterConditionElement element

- `dynamicFilterParameter` (string, "Dynamic Filter Parameter", default `None`)
- `expr` (expression, "Expression", default `None`): The name of a data row column or an aggregate expression.
- `extensionExprId` (string, "Extension Expression Id", default `None`)
- `extensionName` (string, "Extension Name", default `None`)
- `filterTarget` (choice (filterTarget), "Filter target", default `DataSet`). Choices: `DataSet` (Data Set), `ResultSet` (Result Set), `OdaDataSet` (ODA Data Set)
- `isOptional` (boolean, "Is optional", default `false`)
- `member` (contentElement, default `None`)
- `operator` (choice (filterOperator), default `None`): The operator to apply to the expression.
- `pushDown` (boolean, "Push Down", default `false`)
- `value1` (list, default `None`): The first (or only) operand.
- `value2` (expression, default `None`): The second operator for between & not between operators.

## expr property of FilterConditionElement element

expression, "Expression", default `None`. The name of a data row column or an aggregate expression.

The filter expression is the name of a data row column or an aggregate expression. A filter only makes sense when computed using a data row column. BIRT accepts a value such as 1 or "hello, world", but then the same filter criteria will be applied to every row. Such behavior may be useful when testing, but seldom in a production report.

## operator property of FilterConditionElement element

choice (filterOperator), default `None`. The operator to apply to the expression.

A filter criteria is of the form: expr op value1 (value2) The operator says how to test the expression. It can be a simple relational operator: expr = 10 Or one of the other operations shown above. The ranking operators (Top N, Bottom N, Top Percent and Bottom Percent) can include ties. For example, suppose we want the top three customers by sales. Suppose we have the following customers and sales: A, 100 B, 200 C, 300 D, 100 E, 50 F, 0 A top-3 ranking would include customers C, B, A and D because A and D both have the same sales amount.

Choices: `eq` (Equal to), `ne` (Not Equal to), `lt` (Less than), `le` (Less than or Equal), `ge` (Greater than or Equal), `gt` (Greater than), `between`, `not-between` (Not Between), `is-null` (Is Null), `is-not-null` (Is Not Null), `is-true` (Is True), `is-false` (Is False), `like`, `top-n` (Top n), `bottom-n` (Bottom n), `top-percent` (Top Percent), `bottom-percent` (Bottom Percent), `match`, `not-like` (Not Like), `not-match` (Not Match), `in`, `not-in` (Not In).

## value1 property of FilterConditionElement element

list, default `None`. The first (or only) operand.

The value for simple conditions with the operators: <, <=, =, <>, >=, >, between, not between, like. Gives the "N" for the top N, Bottom N conditions. Gives the "percent" for the Top Percent and Bottom Percent conditions. The value1 property for a ranking operator must be constant with respect to the data set. For example, it can reference a report parameter, but not (normally) a column. The result is undefined when used with a value that varies within the data set. Operator Value 1 <, <=, =, <>, >=, > X is null, is not null between, not between X (lower bound) is true, is false like X (the regular expression) any top N, bottom N X (the n value) top percent, bottom percent X (the % value)

## value2 property of FilterConditionElement element

expression, default `None`. The second operator for between & not between operators.

The value for conditions with the operators between and not between. Gives the upper value of the range. Operator Value 2 <, <=, =, <>, >=, > is null, is not null between, not between X (upper bound) is true, is false like any top N, bottom N top percent, bottom percent

%% https://github.com/eclipse-birt/birt/blob/28532738bad61cee3c31ee1a57c2f3e1af958a16/docs/org.eclipse.birt.doc.isv/doc/rom/elements/FreeForm.html

# FreeForm element

The simplest form of report layout is free-form. Free-form layout is best for layouts that do not have a regular structure, such as a header for a tabular report. This layout option needs little explanation. A container item holds a collection of other report items. Every item in the container is positioned at an (x, y) location relative to the top left corner of the container. Free-form layout is very much like the layout in e.RD-Pro: elements can be positioned anywhere. A drawback of free-form layout is that items are not automatically repositioned depending on the size of other elements. For example, if a large block of text is followed by another data item, the data item may be hidden if the block of text becomes too large.

## Slots of FreeForm element

- `reportItems`: The report items that appear inside the free-form container.

%% https://github.com/eclipse-birt/birt/blob/28532738bad61cee3c31ee1a57c2f3e1af958a16/docs/org.eclipse.birt.doc.isv/doc/rom/elements/GraphicMasterPage.html

# GraphicMasterPage element

A graphic master page describes a physical page free-form page "decoration". The decoration can include simple headers and footers, but can also include content within the left and right margins, as well as watermarks under the content area. The page can contain multiple columns. In a multi-column report, the content area is the area inside the margins defined by each column. Note that each page has only one content area, though that content area can be divided into multiple columns. That is, a page has one content area. If a page has multiple columns, the column layout is "overlaid" on top of the content area. Graphic Pages in HTML and FO Output. Graphic pages contain free-form content. However, simple HTML output, and FO output do not support arbitrary free-form items on a page. If a graphic master page is used for such formats, BIRT will automatically convert the graphic page to a simple page at run time, following these rules: A header area is defined above the content area of the page.Any elements entirely within this header appear in the printed page header. A footer area is defined below the content area of the page. Any elements entirely within this footer appear in the printed page footer. Any element that appears outside the header or footer areas is ignored for the simple HTML and FO formats.

## Slots of GraphicMasterPage element

- `contents`

%% https://github.com/eclipse-birt/birt/blob/28532738bad61cee3c31ee1a57c2f3e1af958a16/docs/org.eclipse.birt.doc.isv/doc/rom/elements/Grid.html

# Grid element

A grid item contains a set of report items, and the items are arranged into a grid. Each cell in the grid can contain a single item. However, the user can easily add multiple items by placing a container into a cell, and placing other items into the container. Grid layout is familiar to anyone who has used HTML tables, Word tables or Excel: data is divided into a series of rows and columns. Items can span both rows and columns. The grid layout is ideal for many simple reports and dashboards. Grids help align report items for a clean layout. The "Grids" section below explains how this feature works in BIRT. The grid section is divided into rows and columns. Rows grow or shrink depending on content. Columns ensure that items line up vertically. Columns can also grow or shrink depending on their contents. The following terminology applies to grids: Grid: a tabular layout with a fixed set of columns and variable number of rows. (Contrast this with a matrix that can have a variable set of columns.) Column: a vertical slice though the grid. Columns help organize the layout, but do not represent a specific bit of data as they do in matrices. Row: a horizontal slice through the grid. Cell: a point at which a row and column intersect. A cell can span rows and columns. The grid layout is ideal for reports that will be exported to Excel or shown on the web. The grid layout can be applied to a list to align column headings with detail rows. It can be applied to a dashboard to create a clean, organized layout. It can also be applied to the entire report to align data in a group of dashboards and lists. Benefits Grid layout is a well-understood, powerful way to simplify the layout of some or all of the report. To understand why, simply consider a tool that provides only free-form layout. The simplest report layout is to place text onto lines, and fields into columns. A layout that supports just (x, y) positioning forces the user to manually align controls vertically and horizontally. Typical tools provide an align option to help with this ? the user can select a set of elements and cause them to be aligned with the same left or right side, or the same top or bottom position. However, manual alignment is not "sticky." If the user decides to move the line or column position, he must manually move all the affected elements to the new location. The user must determine the affected controls manually. Baseline alignment is very difficult with free-form layout. The developer must create the alignment manually though visual inspection and trial-and-error. Another key limitation of free-form layout is the difficulty of aligning text along a baseline. Typical reporting elements are sized to a box that encloses the entire text, hence the baseline is somewhere in the middle of the element. The actual position depends on the specific font, font size, and the output device. Therefore, baseline alignment is virtually impossible using free-form layout. The best the developer

## Properties of Grid element

- `caption` (string, default `None`)
- `captionID` (resourceKey, "Caption key", default `None`)
- `summary` (string, default `None`)

## Script events and methods of Grid element

- `onCreate`: Script executed when the element is created in the Factory.
- `onPageBreak`
- `onPrepare`: It is for a script startup phase. No data binding yet. The design of an element can be changed here.
- `onRender`: Script executed when the element is prepared for rendering in the Presentation engine.

## Slots of Grid element

- `columns`: Describes the columns that make up the grid.
- `rows`: Any number of row entries.

%% https://github.com/eclipse-birt/birt/blob/28532738bad61cee3c31ee1a57c2f3e1af958a16/docs/org.eclipse.birt.doc.isv/doc/rom/elements/Hierarchy.html

# Hierarchy element

The hierarchy is an abstract element that defines the basic properties of a OLAP hierarchy element. The derived elements, tabular and ODA hierarchy elements, provide level contents that are defined in this hierarchy itself.

## Properties of Hierarchy element

- `filter` (List of FilterCondition Structures, "Filter conditions", default `None`): Filter criteria to apply to query result in the hierarchy element.

## filter property of Hierarchy element

List of FilterCondition Structures, "Filter conditions", default `None`. Filter criteria to apply to query result in the hierarchy element.

The filter property specifies filter criteria to apply to each row in the data set. The filter can contain BIRT expressions (in JavaScript.) If you want the database to do the filtering, put the filter criteria in the WHERE clause of your query.

%% https://github.com/eclipse-birt/birt/blob/28532738bad61cee3c31ee1a57c2f3e1af958a16/docs/org.eclipse.birt.doc.isv/doc/rom/elements/Image.html

# Image element

Reports often display images in various formats: corporate logos, product images, icons, and so on. Popular image formats are JPEG for photographs, and GIF, PNG and SVG for computer-generated graphics such as logos. The image item provides an image in one of a number of formats. The image can come from a number of sources. The image item can be sized to the image (in which case the height and width attributes are ignored), or the image can be sized or clipped to fit the item. Images are always scaled proportionately. The image item is similar to the Image report element in RDL, the image control in AFC and the picture item in Crystal. Key features include: Store the image as part of the report design, obtain the image at run time, or reference the image at view time. Allow the image to come from a BLOB field in the query. Associate a hyperlink with the image. Support line images. This is an image that is repeated to form a line. For example, a slice of an image can repeat to form a custom border along the top or side of a report. Allow repetition across or down. The image element should provide a number of options for handling images that are larger or smaller than the size of the element itself: Clip the image to fit the element. Provide options of clipping all four edges so the image remains centered in the element, or clipping the bottom and left edges. Expand or shrink the element to fit the image size. This is the default, and works well for reports that use the power-assist form of layout (see below.) Adjust the element size to fit the image. The following table shows which properties are used for each image source type. Property Embedded File URL Computed Image Name X URI X X Value Expression X Type Expression X Size X X X X

## Properties of Image element

- `action` (Action Structure, default `None`): An optional hyperlink for this image.
- `altText` (string, "Alternative text", default `None`): An optional text message to display in place of the image in a web browser.
- `altTextID` (resourceKey, "Alternative text key", default `None`): Resource key for the altText property.
- `fitToContainer` (boolean, "Fit to container", default `false`)
- `helpText` (string, "Help text", default `None`): An optional help text for the image.
- `helpTextID` (resourceKey, "Help text key", default `None`)
- `imageName` (structRef, "Image name", default `None`): The name of an embedded image if the Source type is Embedded.
- `scale` (float, default `1.0`)
- `size` (choice (imageSize), default `size-to-image`): How to manage the relationship between image and item size.. Choices: `size-to-image` (Size to Image), `scale-to-item` (Scale to Item), `clip`
- `source` (choice (imageRefType), default `none`): The kind of image reference.
- `typeExpr` (expression, "Type expression", default `None`): An expression that returns the type of the image expressed as a MIME type.
- `uri` (expression, default `None`): The identifier for the image if the type is File or URL.
- `valueExpr` (expression, "Value expression", default `None`): An expression which returns the image contents.

## Script events and methods of Image element

- `onCreate`: Script executed when the element is created in the Factory.
- `onPageBreak`
- `onPrepare`: It is for a script startup phase. No data binding yet. The design of an element can be changed here.
- `onRender`: Script executed when the element is prepared for rendering in the Presentation engine.

## altText property of Image element

string, "Alternative text", default `None`. An optional text message to display in place of the image in a web browser.

An optional text message to display in place of the image in a web browser.

## altTextID property of Image element

resourceKey, "Alternative text key", default `None`. Resource key for the altText property.

Resource key that allows externalizing and localizing the value of the altText property.

## helpText property of Image element

string, "Help text", default `None`. An optional help text for the image.

An optional help text for the image. The help text can contain HTML formatting and can be externalized. The web viewer shows this as "balloon help."

## imageName property of Image element

structRef, "Image name", default `None`. The name of an embedded image if the Source type is Embedded.

The name of an embedded image if the Source type is Embedded.

## source property of Image element

choice (imageRefType), default `none`. The kind of image reference.

The image can be provided in a number of formats. The choice here determines which of the other properties that BIRT will consider when obtaining the image value. The expr option is not available in Release 1.0. That is, the image cannot be retrieved from a database in Release 1.0.

Choices: `none` (No image), `url`, `file`, `expr` (Expression), `embed` (Embedded Image).

## typeExpr property of Image element

expression, "Type expression", default `None`. An expression that returns the type of the image expressed as a MIME type.

An expression that returns the type of the image expressed as a MIME type: image/jpeg, image/png, image/gif, etc. If omitted, BIRT will attempt to infer the image type from the data in the image itself.

## uri property of Image element

expression, default `None`. The identifier for the image if the type is File or URL.

The identifier for the image if the type is File or URL. The type of image is inferred from the image file content or HTTP response.

%% https://github.com/eclipse-birt/birt/blob/28532738bad61cee3c31ee1a57c2f3e1af958a16/docs/org.eclipse.birt.doc.isv/doc/rom/elements/JointDataSet.html

# JointDataSet element

The name of the data sets by which this joint data set is joined. These data sets are defined by DataSet element. See Also DataSet element in the ROM Styles Specification. -->

## Properties of JointDataSet element

- `dataSets` (list, "Data sets", default `None`)
- `joinConditions` (List of JoinCondition Structures, "Join conditions", default `None`): The join conditions on which the source data sets joined.
- `resultSet` (List of ResultSetColumn Structures, "Result set columns", default `None`): Defines the columns of the expected result set.

## joinConditions property of JointDataSet element

List of JoinCondition Structures, "Join conditions", default `None`. The join conditions on which the source data sets joined.

The join conditions on which the source data sets joined. Each join condition specify two data sets, which join on this condition, and the type of this join. The left expression, right expression and operator constitute the condition.

## resultSet property of JointDataSet element

List of ResultSetColumn Structures, "Result set columns", default `None`. Defines the columns of the expected result set.

Defines the data access attributes of the list of columns in the expected primary result set. This is an optional list of result set column definitions, used only when the underlying data provider cannot provide this information. When contradicting meta-data are found between those provided dynamically by a data provider and those specified in a data set definition, the data provider&iuml;&iquest;&frac12;s meta-data takes precedence.

%% https://github.com/eclipse-birt/birt/blob/28532738bad61cee3c31ee1a57c2f3e1af958a16/docs/org.eclipse.birt.doc.isv/doc/rom/elements/Label.html

# Label element

A label is just that: a static piece of text displayed in the report. In the simplest case, the label directly contains the text. Label items are for use with grids, free-form containers, matrices, tables and other items that need a short, discrete block of text. The text in the label does not normally contain multiple lines. However, if the text provided is too long to fit into the available width, BIRT will automatically break the text into multiple lines. However, one would normally want to use the Text element if the intent is to display multiple lines, especially if control over the indentation, line spacing and formatting is needed. The Label element is a kind of Report Item and inherits the dataSet property. However, labels display static text, so no data set should be associated with a label. See Also Text Item element Data Item element

## Properties of Label element

- `action` (Action Structure, default `None`): Optional hyperlink defined for the label.
- `helpText` (string, "Help text", default `None`): Optional tool-tip text that appears when the user hovers the cursor over the item.
- `helpTextID` (resourceKey, "Help text key", default `None`)
- `text` (literalString, "Content", default `None`): The text to display in the label. The text can be externalized.
- `textID` (resourceKey, "Content key", default `None`)

## Script events and methods of Label element

- `onCreate`: Script executed when the element is created in the Factory.
- `onPageBreak`
- `onPrepare`: It is for a script startup phase. No data binding yet. The design of an element can be changed here.
- `onRender`: Script executed when the element is prepared for rendering in the Presentation engine.

## action property of Label element

Action Structure, default `None`. Optional hyperlink defined for the label.

Optional hyperlink defined for the label. Like the label itself, the hyperlink is static. Use the Data Item to create a hyperlink that varies depending on the value of data rows.

## helpText property of Label element

string, "Help text", default `None`. Optional tool-tip text that appears when the user hovers the cursor over the item.

Reports often display large amounts of data on a single page. Labels are often short: acronyms, single words and so on. While this works well once the user is familiar with the labels, it can make the report confusing to the first-time user. Help-text helps bridge the gap. It allows the user to us a label such as "ROI" in the report. If the user needs more information, he can hover the cursor over the label and help text will appear that says something like, "Return on Investment: defined as the ratio of profit to funds invested." The help text is optional. If no text is present, then no tool-tip text will appear. The help text can be externalized.

## text property of Label element

literalString, "Content", default `None`. The text to display in the label. The text can be externalized.

The text to display in the label. The text can be externalized. The text cannot contain internal formatting.

%% https://github.com/eclipse-birt/birt/blob/28532738bad61cee3c31ee1a57c2f3e1af958a16/docs/org.eclipse.birt.doc.isv/doc/rom/elements/Level.html

# Level element

The Level is an abstract element that defines the basic properties of a OLAP level element. It has two derived classes, one is tabular level and another is ODA level. Level is the real element which defined the column expression from the dataset. You can set sort, filter, TOC on the level. The column expression defined on the level could be dynamic reference to a dataset, also it could be static that user defined on the level by a value list.

## Properties of Level element

- `dataType` (choice (columnDataType), "Data type", default `None`): Level data type property.
- `dateTimeFormat` (string, "Date time format", default `None`): Date time format applied on this level element.
- `dateTimeLevelType` (choice (dateTimeLevelType), "Date time level type", default `None`): Date time type.
- `defaultValue` (expression, "Default value", default `None`): Default value expression applied on this level.
- `interval` (choice (intervalType), default `none`): When creating intervals, this property allows grouping on a range of contiguous values.
- `intervalBase` (string, "Interval base", default `None`): In conjunction with Interval and IntervalRange, determines how data is divided into groups.
- `intervalRange` (float, "Interval range", default `None`): Number of contiguous groups to merge to create a single group.
- `levelType` (choice (levelType), "Level type", default `None`): Type of the level.
- `staticValues` (List of Rule Structures, "Static values", default `None`): Series of rules applied on this level.

## dataType property of Level element

choice (columnDataType), "Data type", default `None`. Level data type property.

This property gives out the data type of the level resulting data.

Choices: `integer`, `string`, `date-time` (Date Time), `decimal`, `float`, `boolean`, `date`, `time`, `blob`, `javaObject` (Java Object).

## dateTimeFormat property of Level element

string, "Date time format", default `None`. Date time format applied on this level element.

This property defines how to format the value if the data type of the level is date time.It contains the format pattern, category and locale. If the the data type of the level is date time and you don't set this property, the output is the general string calling toString method in Object.

## dateTimeLevelType property of Level element

choice (dateTimeLevelType), "Date time level type", default `None`. Date time type.

This property specifies the detail type if the level is date time. This is used to speed up the performance.

Choices: `year`, `quarter`, `month`, `week-of-month` (Week Of Month), `week-of-year` (Week Of Year), `day-of-week` (Day Of Week), `day-of-month` (Day Of Month), `day-of-year` (Day Of Year), `hour`, `minute`, `second`.

## interval property of Level element

choice (intervalType), default `none`. When creating intervals, this property allows grouping on a range of contiguous values.

This property allows the level element to include a range of contiguous values. For example, a monthly sales report may want to summarize a list of individual transactions, each of which has a transaction date. Using the Month interval, BIRT will cause a break to occur each time the transaction dates move into a different calendar month. Use this property with the intervalRange property to select a set of contiguous values. For example, a bi-monthly report would use the Month interval with an intervalRange of 2.

Choices: `none` (No Interval), `prefix`, `interval`.

## intervalBase property of Level element

string, "Interval base", default `None`. In conjunction with Interval and IntervalRange, determines how data is divided into groups.

In conjunction with Interval and IntervalRange, determines how data is divided into groups.

## intervalRange property of Level element

float, "Interval range", default `None`. Number of contiguous groups to merge to create a single group.

When creating intervals, this attribute allows grouping on a range of contiguous values. For example, to show data over the span of three hours, set the grouping interval to hours and the range to 3. The user enters the interval range here. The following shows the meaning of the range for each interval type. Interval Meaning of Range None Ignored Prefix The number of characters in the prefix. Date/Time The number of the units. Interval The numeric interval

## levelType property of Level element

choice (levelType), "Level type", default `None`. Type of the level.

This property indicates whether this level is dynamic or mirrored. If the level is dynamic, you can define a list of level attribute on it to do filter operation on the query result from data base. If the level is mirrored, you can define a list of rules as static values to do mirroring and set an BIRT expression as the default value, which is used as default during mirroring.

Choices: `dynamic`, `mirrored`.

## staticValues property of Level element

List of Rule Structures, "Static values", default `None`. Series of rules applied on this level.

This property defines a list of rules. If the level type is mirrored, you can add a list of rule structures as the static values to do mirroring.

%% https://github.com/eclipse-birt/birt/blob/28532738bad61cee3c31ee1a57c2f3e1af958a16/docs/org.eclipse.birt.doc.isv/doc/rom/elements/Library.html

# Library element

A BIRT report library is a collection of report components that can be used in a report design. Report components include reusable visual report items, data sources, data sets, parameters, translations and more. A library is a customizable, pre-defined set of rules that helps a user quickly create a report with a specific look. A BIRT library includes both formatting information and rules that help you the developer create a report. A library is like a "skin" for a report; it takes the data, structure and layout of a report and applies formatting defined in the library to transform the report's appearance. A library may start with a "style sheet": a set of common styles to apply to all reports within an application. The library can then add commonly-used data sources, reusable components, translated text, images and more.

## Slots of Library element

- `themes`: Contains a number of themes. Theme is a container for styles
- `parameters`: A list of resuable Parameter elements that describe the data that the user can enter when running the report.
- `dataSources`: Reusable connections that can be used a report.
- `dataSets`: Reusable Data sets (queries).
- `pageSetup`: Master pages are reusable components available to report designs.
- `components`: Reusable report items defined in this design. Report items can extend these items. Defines a "private library" for this design.
- `cubes`

%% https://github.com/eclipse-birt/birt/blob/28532738bad61cee3c31ee1a57c2f3e1af958a16/docs/org.eclipse.birt.doc.isv/doc/rom/elements/Line.html

# Line element

Customers often use lines and rectangles to add graphical interest to a report. For example, the customer may draw a box around certain fields to group them. Or, the customer may use alternating background colors to improve report legibility. Most reports are intended for viewing on the web. Web browsers generally support only horizontal and vertical, but not diagonal lines. Diagonal lines require an image which imposes extra cost and is difficult to correctly format. So, BRD limits support to horizontal and vertical lines, but not diagonal lines. The user can set the line size, line color and line pattern using the item's style. A line item describes a line along the edge of a rectangle. If orientation is vertical, the line is along the left edge of the bounding box. If the line is horizontal, the line is along the top edge of the bounding box. That is, the X and Y properties give the line origin. The Width property gives the length of horizontal lines, the Height property gives the width of vertical lines.

## Properties of Line element

- `orientation` (choice (lineOrientation), default `horizontal`): The orientation of the line: Horizontal (default) or Vertical.. Choices: `horizontal`, `vertical`

%% https://github.com/eclipse-birt/birt/blob/28532738bad61cee3c31ee1a57c2f3e1af958a16/docs/org.eclipse.birt.doc.isv/doc/rom/elements/List.html

# List element

The list item creates a banded presentation of a set of data rows. The data in each band can be in any of the supported section types: grid, free-form, text, chart and so on. A list is composed of a series of bands. Each band can contain any number of sections. The sections print sequentially. Or, the user can attach conditions so that only one of the sections prints for any given list or row. A list can appear as a top-level section (or as a subsection within another top-level list). If so, then the bands fill the entire width of the page. A list can also appear within a container (grid, table cell, free-form, etc.). In this case, the list width is fixed. The list height will grow as large as needed to display the list contents. See Also Table element

## Script events and methods of List element

- `onCreate`: Script executed when the element is created in the Factory.
- `onPageBreak`
- `onPrepare`: It is for a script startup phase. No data binding yet. The design of an element can be changed here.
- `onRender`: Script executed when the element is prepared for rendering in the Presentation engine.

## Slots of List element

- `header`: Sections that appears before the first row of the list.
- `groups`: Groups for the report.
- `detail`: Sections to print for every row in the query.
- `footer`: A section that appears after the last row of the report.

%% https://github.com/eclipse-birt/birt/blob/28532738bad61cee3c31ee1a57c2f3e1af958a16/docs/org.eclipse.birt.doc.isv/doc/rom/elements/ListGroup.html

# ListGroup element

A list is most often divided into a number of groups. Groups provide a way of showing common headings for a group of related rows. Groups often have subtotals. For example, a sales report may show totals per sales rep and region. A group is defined by a group key. The key is a column from the query. If the group key is a time field then user often want to group on an interval such as month or quarter.

## Script events and methods of ListGroup element

- `onPageBreak`
- `onPrepare`: It is for a script startup phase. No data binding yet. The design of an element can be changed here.

## Slots of ListGroup element

- `header`: The header band for this group.
- `footer`: The footer band for this group.

%% https://github.com/eclipse-birt/birt/blob/28532738bad61cee3c31ee1a57c2f3e1af958a16/docs/org.eclipse.birt.doc.isv/doc/rom/elements/Listing.html

# Listing element

The listing element is an abstract base element that captures the commonality between the List and Table element. Both elements support a data set, filtering, sorting, methods, and so on. See the List and Table items for the specific visual differences between the two items. See Also Report Item for information on the data set, input parameter bindings, and so on.

## Properties of Listing element

- `filter` (List of FilterCondition Structures, default `None`): Filter criteria to apply to each row in the List.
- `pageBreakInterval` (integer, "Page break interval", default `40`)
- `repeatHeader` (boolean, "Repeat header", default `true`): Whether to repeat the headings at the top of each page.
- `sort` (List of SortKey Structures, "Sorting", default `None`): The sort order for detail rows in the List.
- `sortByGroups` (boolean, "Sort by groups", default `true`)

## filter property of Listing element

List of FilterCondition Structures, default `None`. Filter criteria to apply to each row in the List.

The filter property specifies filter criteria to apply to each row in the data set. The filter can contain BIRT expressions (in JavaScript.) If you want the database to do the filtering, put the filter criteria in the WHERE clause of your query.

## repeatHeader property of Listing element

boolean, "Repeat header", default `true`. Whether to repeat the headings at the top of each page.

This property specifies whether to repeat the headings at the top of each page. If true (the default), the headings repeat. If false, the header appears only on the first page.

## sort property of Listing element

List of SortKey Structures, "Sorting", default `None`. The sort order for detail rows in the List.

Specifies the sorting of the rows within the detail band. This sorting is done within BIRT. If you want the database to do the sorting, specify the sort within the ORDER BY clause of your query.

%% https://github.com/eclipse-birt/birt/blob/28532738bad61cee3c31ee1a57c2f3e1af958a16/docs/org.eclipse.birt.doc.isv/doc/rom/elements/ListingGroup.html

# ListingGroup element

A list or table is most often divided into a number of groups. Groups provide a way of showing common headings for a group of related rows. Groups often have subtotals. For example, a sales report may show totals per sales rep and region. A group is defined by a group key. The key is a column from the query. If the group key is a time field then user often want to group on an interval such as month or quarter.

## Properties of ListingGroup element

- `ACLExpression` (expression, "ACL expression", default `None`)
- `bookmark` (expression, default `None`)
- `bookmarkDisplayName` (string, "Bookmark display name", default `None`)
- `cascadeACL` (boolean, "Cascade ACL", default `true`)
- `eventHandlerClass` (string, "Event handler class", default `None`): The full qulified name of the event handler class.
- `filter` (List of FilterCondition Structures, default `None`): A filter to apply to the each group as a whole.
- `groupName` (string, "Name", default `None`): Optional name of the group.
- `hideDetail` (boolean, "Hide detail", default `false`)
- `interval` (choice (interval), default `none`): When creating intervals, this property allows grouping on a range of contiguous values.
- `intervalBase` (string, "Interval base", default `None`): In conjunction with Interval and IntervalRange, determines how data is divided into groups.
- `intervalRange` (float, "Interval range", default `None`): Number of contiguous groups to merge to create a single group.
- `keyExpr` (expression, "Key expression", default `None`): The expression for the group key.
- `newHandlerOnEachEvent` (boolean, "New handler on each event", default `false`)
- `pageBreakAfter` (choice (pageBreakAfter), "Page break after", default `auto`). Choices: `auto`, `always`, `avoid`, `always-excluding-last` (Always Excluding Last)
- `pageBreakBefore` (choice (pageBreakBefore), "Page break before", default `auto`). Choices: `auto`, `always`, `avoid`, `always-excluding-first` (Always Excluding First)
- `pageBreakInside` (choice (pageBreakInside), "Page break inside", default `auto`). Choices: `avoid`, `auto`
- `repeatHeader` (boolean, "Repeat header", default `true`)
- `sort` (List of SortKey Structures, default `None`): Custom sort criteria to apply to the groups as a whole.
- `sortDirection` (choice (sortDirection), "Sort direction", default `asc`): The sort direction for the groups at this level.
- `sortType` (choice (sortType), "Sort type", default `none`): Sort type property. Choices: `none` (No Sort Type), `sort-on-group-key` (Sort on Group Key), `complex-sort` (Complex Sort)
- `toc` (TOCStructure Structure, default `None`): The table of contents expression for this group.
- `viewAction` (choice (viewAction), "View action", default `NoChange`). Choices: `NoChange` (No Change), `Changed`, `Added`, `Deleted`

## Script events and methods of ListingGroup element

- `onCreate`
- `onRender`

## eventHandlerClass property of ListingGroup element

string, "Event handler class", default `None`. The full qulified name of the event handler class.

Full quilified name of the event handler class, used to specify an external Java class which define the scripting behavior that will be executed at runtime.

## filter property of ListingGroup element

List of FilterCondition Structures, default `None`. A filter to apply to the each group as a whole.

A filter to apply to the each group as a whole. The filter conditions should apply to values that are constant for each group. This means that the filter expressions should be functionally dependent on the group key, or should be defined on aggregates computed over the group. For example, display only customers with non-zero sales totals, or display only the top 10 customers as determined by sales.

## groupName property of ListingGroup element

string, "Name", default `None`. Optional name of the group.

Optional name of the group. The group name must be unique within the list or table. The name is used to identify the group in aggregates as explained in the scripting specification.

## interval property of ListingGroup element

choice (interval), default `none`. When creating intervals, this property allows grouping on a range of contiguous values.

This property allows the group to include a range of contiguous values. For example, a monthly sales report may want to summarize a list of individual transactions, each of which has a transaction date. Using the Month interval, BIRT will cause a break to occur each time the transaction dates move into a different calendar month. Use this property with the intervalRange property to select a set of contiguous values. For example, a bi-monthly report would use the Month interval with an intervalRange of 2.

Choices: `none` (No Interval), `prefix`, `year`, `quarter`, `month`, `week`, `day`, `hour`, `minute`, `second`, `interval`.

## intervalBase property of ListingGroup element

string, "Interval base", default `None`. In conjunction with Interval and IntervalRange, determines how data is divided into groups.

In conjunction with Interval and IntervalRange, determines how data is divided into groups.

## intervalRange property of ListingGroup element

float, "Interval range", default `None`. Number of contiguous groups to merge to create a single group.

When creating intervals, this attribute allows grouping on a range of contiguous values. For example, to show data over the span of three hours, set the grouping interval to hours and the range to 3. The user enters the interval range here. The following shows the meaning of the range for each interval type. Interval Meaning of Range None Ignored Prefix The number of characters in the prefix. Date/Time The number of the units. Interval The numeric interval

## keyExpr property of ListingGroup element

expression, "Key expression", default `None`. The expression for the group key.

Gives the group key as an expression. The group key says when to cause a group break listing. For example, if the group is by state, then the group key might be " row.state ". A level break occurs each time the key changes. At each level break, the current group is ended, and a new group started. The expression most often is just a column, but can be a computed value.

## sort property of ListingGroup element

List of SortKey Structures, default `None`. Custom sort criteria to apply to the groups as a whole.

Custom sort criteria to apply to the groups as a whole. For example, the report may group customers by customer ID, but sort the customers by total sales or by customer name.

## sortDirection property of ListingGroup element

choice (sortDirection), "Sort direction", default `asc`. The sort direction for the groups at this level.

The sort direction applies only if the List does not have a custom sort defined using the sort property. The default group sort key is the group key.

Choices: `asc` (Ascending), `desc` (Descending).

## toc property of ListingGroup element

TOCStructure Structure, default `None`. The table of contents expression for this group.

The table of contents (TOC) expression for the group. The value of the expression appears for the table of contents for the report.

%% https://github.com/eclipse-birt/birt/blob/28532738bad61cee3c31ee1a57c2f3e1af958a16/docs/org.eclipse.birt.doc.isv/doc/rom/elements/MasterPage.html

# MasterPage element

The master page is an abstract element that defines the basic properties of a page. The derived elements, Simple and Graphic Master Pages, provide content that appears on the page itself. The simple master page is best for use with simple reports, or reports targeted for the web. Graphic master pages provide a robust set of formatting capabilities and are ideal for sophisticated web layouts or printed reports. The master page element is a kind of Report Element. Some of the inherited attributes have a special meaning. The Name property provides the name of the master page and is required. The page name must be unique within the design. The name is used to create a page sequence, and to associate master pages with report elements. Master pages cannot extend another master page, and so the extends property is ignored. The master page implicitly defines a content area. In a single-column report, the content area is the area inside the margins.

## Properties of MasterPage element

- `bottomMargin` (dimension, "Bottom margin", default `0.25in`): The amount of white space at the bottom of each page.
- `columnSpacing` (dimension, "Column spacing", default `12pt`): The amount of space between columns.
- `columns` (integer, default `1`): The number of columns on the page
- `height` (dimension, default `None`): The height of a custom-sized page.
- `leftMargin` (dimension, "Left margin", default `0.25in`): The amount of white space at the left side of each page.
- `orientation` (string, default `auto`): The page orientation. Portrait, Landscape or Auto (default).
- `rightMargin` (dimension, "Right margin", default `0.25in`): The amount of white space at the right side of each page.
- `style` (Style Reference, default `None`): Name of the style applied to this item.
- `topMargin` (dimension, "Top margin", default `0.25in`): The amount of white space at the top of each page.
- `type` (string, default `us-letter`): One of the standard page types: Custom, US Letter, US Legal or A4.
- `width` (dimension, default `None`): The width of a page. (Set only for a custom page size.)

## Script events and methods of MasterPage element

- `onPageEnd`
- `onPageStart`

## bottomMargin property of MasterPage element

dimension, "Bottom margin", default `0.25in`. The amount of white space at the bottom of each page.

The amount of white space at the margins of each page. Each dimension must be in physical units. The dimension cannot use relative units (percent, em, or ex.) The size also cannot be in pixels.

## columns property of MasterPage element

integer, default `1`. The number of columns on the page

The number of columns on the page. A multi-column page prints like a phone book or a dictionary: the left column is filled from top to bottom, then the next column, and so on until all columns are full.

## height property of MasterPage element

dimension, default `None`. The height of a custom-sized page.

Required if the page type is Custom.The height of a page. (Set only for a custom page size.) The dimension must be in physical units. The dimension cannot use relative units (percent, em, or ex.) The size also cannot be in pixels.

## leftMargin property of MasterPage element

dimension, "Left margin", default `0.25in`. The amount of white space at the left side of each page.

The amount of white space at the margins of each page. Each dimension must be in physical units. The dimension cannot use relative units (percent, em, or ex.) The size also cannot be in pixels.

## orientation property of MasterPage element

string, default `auto`. The page orientation. Portrait, Landscape or Auto (default).

The page orientation. Used only if pageType is set to one of the standard types; ignored if Type is set to Custom.

Choices: `auto`, `portrait`, `landscape`.

## rightMargin property of MasterPage element

dimension, "Right margin", default `0.25in`. The amount of white space at the right side of each page.

The amount of white space at the margins of each page. Each dimension must be in physical units. The dimension cannot use relative units (percent, em, or ex.) The size also cannot be in pixels.

## style property of MasterPage element

Style Reference, default `None`. Name of the style applied to this item.

Master pages provide many style properties. The style properties are defined in the ROM Styles Specification. An element can inherit its style properties from a parent element (which does not apply to master pages), from a named style, or from a style that identifies the context in which the item appears. This property provides the name of the shared style to use. This item can also set the value of style properties. Properties set on this element "override" those inherited from a parent element or a shared style.

## topMargin property of MasterPage element

dimension, "Top margin", default `0.25in`. The amount of white space at the top of each page.

The amount of white space at the margins of each page. Each dimension must be in physical units. The dimension cannot use relative units (percent, em, or ex.) The size also cannot be in pixels.

## type property of MasterPage element

string, default `us-letter`. One of the standard page types: Custom, US Letter, US Legal or A4.

One of the standard page types: Custom, US Letter, US Legal or A4. (Others may be added in the future.) The default is locale-dependent, usually US Letter for the US locale, A4 for the rest of the world. The default is set when a new page is created in the report designer; a page in the design file must supply a page type, which could however, be Custom.

Choices: `custom`, `us-letter` (US Letter), `us-legal` (US Legal), `a4`.

## width property of MasterPage element

dimension, default `None`. The width of a page. (Set only for a custom page size.)

Required if the page type is Custom.The width of a page. (Set only for a custom page size.) The dimension must be in physical units. The dimension cannot use relative units (percent, em, or ex.) The size also cannot be in pixels.

%% https://github.com/eclipse-birt/birt/blob/28532738bad61cee3c31ee1a57c2f3e1af958a16/docs/org.eclipse.birt.doc.isv/doc/rom/elements/Measure.html

# Measure element

The measure is an abstract element that defines the basic properties of a measure element. It has two derived elements: tabular and ODA measure elements. Measure is the quantity that you are interested in measuring, for example, unit sales of a product, or cost price of inventory items.

## Properties of Measure element

- `dataType` (choice (columnDataType), "Data type", default `decimal`): Measure data type property.
- `function` (choice (aggregationFunction), default `sum`): The aggregation function applied to this measure.
- `isCalculated` (boolean, "Is calculated", default `false`): Indicate whether this measure is computed by other measures.
- `measureExpression` (expression, "Measure expression", default `None`): The BIRT expression that defines the value of the measure element.

## dataType property of Measure element

choice (columnDataType), "Data type", default `decimal`. Measure data type property.

This property gives out the data type of the measure resulting data.

Choices: `integer`, `string`, `date-time` (Date Time), `decimal`, `float`, `boolean`, `date`, `time`, `blob`, `javaObject` (Java Object).

## function property of Measure element

choice (aggregationFunction), default `sum`. The aggregation function applied to this measure.

This property gives out the function that user wants to apply on this measure.

Choices: `sum`, `count`, `min`, `max`, `average`, `weighted-avg` (WEIGHTEDAVG), `stddev`, `first`, `last`, `mode`, `moving-ave` (MOVINGAVE), `median`, `variance`, `running-sum` (RUNNINGSUM), `irr`, `mirr`, `npv`, `running-npv` (RUNNINGNPV), `count-distinct` (COUNTDISTINCT), `running-count` (RUNNINGCOUNT), `is-top-n`, `is-bottom-n`, `is-top-n-percent`, `is-bottom-n-percent`, `percent-rank`, `percentile`, `quartile`, `percent-sum`, `rank`.

## isCalculated property of Measure element

boolean, "Is calculated", default `false`. Indicate whether this measure is computed by other measures.

This property indicates whether this measure is computed by other measures. True if it is calculated by other measures; otherwise false. By default, its value is FALSE.

## measureExpression property of Measure element

expression, "Measure expression", default `None`. The BIRT expression that defines the value of the measure element.

The expression that gets evaluated and its resulting value assigned to the measure element. If the isCalculated is false, then the value of this property should be a column name. If it is true, the value of this property should be an expression for the computed measure.

%% https://github.com/eclipse-birt/birt/blob/28532738bad61cee3c31ee1a57c2f3e1af958a16/docs/org.eclipse.birt.doc.isv/doc/rom/elements/MeasureGroup.html

# MeasureGroup element

The measure group is an abstract element that defines the basic properties of a measure group element. The derived elements, tabular and ODA measure groups, provide measure contents that are defined in this measure group itself. A measure group creates a visual grouping of measure elements. The developer controls the order that groups appear in the UI, and the order in which measure appear in the group. A runtime UI may choose to allow the user to expand & collapse measure groups independently.

%% https://github.com/eclipse-birt/birt/blob/28532738bad61cee3c31ee1a57c2f3e1af958a16/docs/org.eclipse.birt.doc.isv/doc/rom/elements/MemberValue.html

# MemberValue element

The measure is an abstract element that defines the basic properties of a measure element. It has two derived elements: tabular and ODA measure elements. Measure is the quantity that you are interested in measuring, for example, unit sales of a product, or cost price of inventory items.

## Properties of MemberValue element

- `level` (Level Reference, default `None`): Name of the level element in cube that this member value is applied on.
- `memberValues` (List of contentElement s, "Member values", default `None`): Series of nested member value.
- `value` (literalString, default `None`): Value constant of one level output row.

## level property of MemberValue element

Level Reference, default `None`. Name of the level element in cube that this member value is applied on.

This property gives out the name of the level element in the cube that this member value is applied on.

## memberValues property of MemberValue element

List of contentElement s, "Member values", default `None`. Series of nested member value.

This property gives out the nested member value list applied on the cascading levels of the level element that this member value is applied one.

## value property of MemberValue element

literalString, default `None`. Value constant of one level output row.

This property gives out the constant value if you want the level data base row with your specified value is output to be rendered.

%% https://github.com/eclipse-birt/birt/blob/28532738bad61cee3c31ee1a57c2f3e1af958a16/docs/org.eclipse.birt.doc.isv/doc/rom/elements/Module.html

# Module element

The module element describes the common characteristics between libraries and designs. It provides a wide variety of properties to help people understand the module, and provide lists of most components: page setup, data sources, data sets, reusable report items, and so on. It also provides a list of custom color definitions. Name Spaces ROM defines a number of name spaces within a report design. A name space holds a set of named components. Each name space is independent of the other. ROM name spaces are: Name Space Contents Styles Shared styles Data Sources Data sources (database connections) Data Sets Queries and other data sources Master Pages Page definitions. Layout Elements All visual elements such as lists, tables, etc. Parameters Report parameters The name is optional for elements that can appear in the Layout Elements name space. The name is required for all other elements. See Also Report Design element Library element

## Properties of Module element

- `author` (string, default `None`): The person who created the report.
- `base` (string, default `None`): A base directory to use when computing relative links from this report.
- `colorPalette` (List of CustomColor Structures, "Color palette", default `None`): A set of custom color names.
- `comments` (html, default `None`): Text that describes the report design.
- `configVars` (List of ConfigVar Structures, "Config variables", default `None`): List of configuration variables.
- `createdBy` (string, "Created by", default `None`): Name of the tool that created the design.
- `description` (html, default `None`): A description presented to the end user of report when it is deployed.
- `descriptionID` (resourceKey, "Description key", default `None`): The resource key for the description.
- `helpGuide` (uri, "Help guide", default `None`): External file that provides help information for the report.
- `images` (List of EmbeddedImage Structures, default `None`): A list of images embedded in this report.
- `includeResource` (list, "Include resource", default `None`): Resource file name which stores the externalized strings.
- `includeScripts` (List of IncludeScript Structures, "Include scripts", default `None`): The name(s) of JavaScript files to include into this report.
- `libraries` (List of IncludedLibrary Structures, default `None`): Libraries that are included by this module.
- `propertyBindings` (List of PropertyBinding Structures, "Property bindings", default `None`): Binds a property from an element to an expression.
- `scriptLibs` (List of ScriptLib Structures, "Script libraries", default `None`)
- `subject` (string, default `None`)
- `theme` (Theme Reference, default `None`): Specify the theme that is to be used by the design or library.
- `title` (string, default `None`): A short description of the report presented to the user when the report is deployed.
- `titleID` (resourceKey, "Title key", default `None`): The resource key for the title
- `units` (choice (units), default `None`): Default units to be used for the report design.

## author property of Module element

string, default `None`. The person who created the report.

The person who created the report. The user can fill this in to keep track of the person who wrote the report, or is responsible for maintaining the report. This is purely documentation; BIRT does not use this property at runtime.

## base property of Module element

string, default `None`. A base directory to use when computing relative links from this report.

A base directory to use when computing relative links from this report. Most often used for reports created externally to the server and submitted on the fly. Used when computing hyperlinks, library includes, image includes and other relative file references. See the W3C XML Base standard for background: http://www.w3.org/TR/2001/REC-xmlbase-20010627/.

## colorPalette property of Module element

List of CustomColor Structures, "Color palette", default `None`. A set of custom color names.

The developer can define a set of custom color names as part of the design. The developer can then reference these names within properties. Defining the colors in the palette helps the developer achieve a consistent look throughout the report, and allows colors to be refined by changing just one place. Every custom color has three parts: a display name, an internal name and an RGB value. The display name is what the developer sees. If the palette will be used by people in different countries, then the display name can be externalized and translated. The internal name identifies the color within the design and in the XML design file. The internal name cannot be localized. Finally, the RGB value gives the actual color.

## comments property of Module element

html, default `None`. Text that describes the report design.

Text that describes the report design. It can contain embedded HTML. The comments are notes for the people who develop and maintain the report. Comments cannot be externalized. BIRT does not use this information at runtime, it is purely documentation for the report developer.

## configVars property of Module element

List of ConfigVar Structures, "Config variables", default `None`. List of configuration variables.

Reports frequently have deployment-specific dependencies. For example, developers often use a test database during development, but target a production database once the report is deployed. Or, an OEM may use a different company name in report titles for each of their customers. BIRT provides configuration variables to support such cases. A configuration variable is a name/value pair.

## createdBy property of Module element

string, "Created by", default `None`. Name of the tool that created the design.

Name of the tool that created the design. Designs created by BIRT will contain the text "BIRT Version xxx". Customers or third parties who generate designs can insert their product name here. This is purely a documentation property; BIRT does not use it at runtime.

## description property of Module element

html, default `None`. A description presented to the end user of report when it is deployed.

A description presented to the end user of report when it is deployed. Can contain HTML. Can be externalized. This is a full description, and can be shown to the user when using the report in the UI. The actual use of this property is determined by the application UI.

## descriptionID property of Module element

resourceKey, "Description key", default `None`. The resource key for the description.

Localization resource key for the description presented to the end user of report.

## helpGuide property of Module element

uri, "Help guide", default `None`. External file that provides help information for the report.

The help guide is an external file that provides help information for the report. Help information can include detailed information about parameters, report content or other information. The file can be in any format supported by the browser. The help guide will open in a separate popup window.

## images property of Module element

List of EmbeddedImage Structures, default `None`. A list of images embedded in this report.

A design often uses images. Most images in a report will be accessed via a URL, or a file deployed externally to the report. However, some reports may want to embed an image directly into the report design. Embedded images are especially helpful if a report design is generated in a custom application and sent to the server for one-time execution. Images have a name. The name allows an image item to reference the embedded image. Scripts can use the image name to retrieve the image from the images array: var img = report.design.images["MyImage"]

## includeResource property of Module element

list, "Include resource", default `None`. Resource file name which stores the externalized strings.

Report designs support externalized strings by storing the resource keys; which are stored in the resource file. This property stores the resource file name.

## includeScripts property of Module element

List of IncludeScript Structures, "Include scripts", default `None`. The name(s) of JavaScript files to include into this report.

The name(s) of JavaScript files to include into this report. BIRT reads and executes these scripts before calling the initialize method for the design. The scripts can define reusable variables, functions, objects, Java imports and so on. The design can contain any number of script includes.

## propertyBindings property of Module element

List of PropertyBinding Structures, "Property bindings", default `None`. Binds a property from an element to an expression.

There is requirement that a property value for an elemenet can be overridden at runtime. This list is used to bind a property of an element to an expression, user can override the value if expression bind to an parameter.

## theme property of Module element

Theme Reference, default `None`. Specify the theme that is to be used by the design or library.

When a report/library include another library, it can use one of the theme provided by the included library. When a theme is applied, the report/library is able to reuse all the styles contained in this theme.

## title property of Module element

string, default `None`. A short description of the report presented to the user when the report is deployed.

A short description of the report presented to the user when the report is deployed. The string can be externalized. The use of the string depends on the application UI used at deployment.

%% https://github.com/eclipse-birt/birt/blob/28532738bad61cee3c31ee1a57c2f3e1af958a16/docs/org.eclipse.birt.doc.isv/doc/rom/elements/MultiViews.html

# MultiViews element

Report items like table, cross-tab can be the host of the multiviews element. The multiview element itself contains multiple "view" extension report items. Each time, only one "view" element is active. All "view" elements share the same data structure with the host element. The data structure properties includes: dataSet, boundDataColumns, filters, sorts and paramBindings. etc.

## Properties of MultiViews element

- `views` (List of element s, default `None`): Holds a list of extension elements.

%% https://github.com/eclipse-birt/birt/blob/28532738bad61cee3c31ee1a57c2f3e1af958a16/docs/org.eclipse.birt.doc.isv/doc/rom/elements/OdaCube.html

# OdaCube element

The ODA cube is an element that provides dimension and measure group contents that are defined by ODA.

## Properties of OdaCube element

- `dimensions` (List of element s, default `None`): Dimensions defined in this cube element.
- `measureGroups` (List of element s, "Measure groups", default `None`): Measure groups defined in this cube element.
- `nativeName` (string, "Native name", default `None`): The ODA defined cube name.

%% https://github.com/eclipse-birt/birt/blob/28532738bad61cee3c31ee1a57c2f3e1af958a16/docs/org.eclipse.birt.doc.isv/doc/rom/elements/OdaDataSet.html

# OdaDataSet element

The ODA Data Set represents an extended data set that implements the Open Data Access (ODA) interfaces. The ODA interface defines a rich set of meta-data attributes available to the BIRT Designer to help the user build the report. The ODA Data Set definition contains the minimum amount of information necessary to access the desired data source. The rest of the available meta-data information is obtained from the ODA driver when needed. The ODA Data Set element defines a single ODA data set of a specific type. An ODA Data Source may support one or more types of ODA data sets. Both the data set element and the ODA driver can provide column definition and hints. Data-access attributes, such as name and type, are typical derived attributes. They are defined in the inherited resultSet definition, and are used only if the run-time driver cannot provide such meta-data. An ODA driver may statically define driver-specific data set query properties by defining the property element in the ODA data source extension point ( org.eclipse.birt.data.oda.dataSource). See the BIRT Extensions functional specification document for more detail description. By implementing the extension point, an ODA driver's extension plug-in manifest (plugin.xml) could define static driver-specific data set query properties. BIRT uniquely identifies each extension-defined property within the scope of its ODA extension. BIRT supports these properties as extended ROM properties with all their built-in features, such as direct editing from the BIRT designer's property sheet. For ease of segregating these driver-specific properties in the property sheet, one could define them within a propertyGroup element with a group display name like "Query Properties". Such grouping is purely for display in a property sheet. Each property in a display group is treated as a top-level property, whose grouping is not visible, when it is accessed programmatically. At Factory time, these static extension-defined properties are passed in name-value pairs to the ODA driver as a query's run-time properties. See the Description of the ODA Data Source element for an example of the ODA data source extension plug-in manifest. See Also OdaDataSource element DataSet element DataSet scripting object

## Properties of OdaDataSet element

- `dataSource` (DataSource Reference, "Data source", default `None`): The database connection that the data set is used.
- `designerState` (OdaDesignerState Structure, "Designer state", default `None`)
- `designerValues` (xml, "Designer values", default `None`)
- `extensionID` (string, "Extension ID", default `None`): The ID of a data set type supported by the ODA data source extension.
- `privateDriverProperties` (List of ExtendedProperty Structures, "Private driver properties", default `None`): A dynamic list of name-value structures that specify private data or attributes specific to the ODA data set query.
- `queryText` (xml, "Query", default `None`): The static query text to execute.
- `resultSet` (List of OdaResultSetColumn Structures, "Result set columns", default `None`): Defines the columns of the expected result set.
- `resultSetName` (string, "Result set name", default `None`): Identifies which result set to access if a query returns multiple result sets.
- `resultSetNumber` (integer, "Result set number", default `1`)

## dataSource property of OdaDataSet element

DataSource Reference, "Data source", default `None`. The database connection that the data set is used.

Name of the data source, that is the database connection this data set is using.

## extensionID property of OdaDataSet element

string, "Extension ID", default `None`. The ID of a data set type supported by the ODA data source extension.

The fully qualified ID that uniquely identifies the type of ODA data set definition in the BIRT environment. It is defined in the ODA data source extension plug-in manifest (plugin.xml) in the dataSet.id attribute. Its value is optional if the ODA extension supports only one type of data set.

## privateDriverProperties property of OdaDataSet element

List of ExtendedProperty Structures, "Private driver properties", default `None`. A dynamic list of name-value structures that specify private data or attributes specific to the ODA data set query.

A dynamic list of name-value structures ( ExtendedProperty structures) that specify private run-time data or attributes specific to the ODA data set. This is an optional element that an ODA driver may use to store and pass pertinent driver-specific attributes from its designer tool to the run-time driver. The content of this element is specific and private to an ODA driver, whose designer tool can dynamically define and update them as appropriate. These name-value pairs are stored in the report design file as a persistent service, and are passed to the ODA driver at Factory time as a query's run-time properties.

## queryText property of OdaDataSet element

xml, "Query", default `None`. The static query text to execute.

The query text used in opening a data set. Specific ODA driver defines the format of this string. The query text is passed through to the ODA run-time driver to prepare a query for execution.

## resultSet property of OdaDataSet element

List of OdaResultSetColumn Structures, "Result set columns", default `None`. Defines the columns of the expected result set.

Defines the data access attributes of the list of columns in the expected primary result set. This is an optional list of result set column definitions, used only when the underlying data provider cannot provide this information. When contradicting meta-data are found between those provided dynamically by a data provider and those specified in a data set definition, the data provider&iuml;&iquest;&frac12;s meta-data takes precedence.

## resultSetName property of OdaDataSet element

string, "Result set name", default `None`. Identifies which result set to access if a query returns multiple result sets.

Some ODA drivers provide multiple named result sets from a single query. In the first release, BIRT can access only one of these result sets. This property identifies which named result set to access. The inherited resultSet definition, if specified, is for this result set. Required if multiple result sets are available, and a result set must be accessed by name. This property is not applicable when multiple result sets are returned in sequence; the first result set is treated as the primary result set.

%% https://github.com/eclipse-birt/birt/blob/28532738bad61cee3c31ee1a57c2f3e1af958a16/docs/org.eclipse.birt.doc.isv/doc/rom/elements/OdaDataSource.html

# OdaDataSource element

The ODA Data Source element represents a type of Open Data Access (ODA) connection. It is described by an extension ID and optional set of driver-specific connection properties. An ODA driver may support one or more ODA data source extensions. An ODA data source extension may statically define driver-specific connection properties by defining the property element in the ODA data source extension point ( org.eclipse.birt.data.oda.dataSource). See the BIRT Extensions functional specification document for more detail description. By implementing the extension point, an ODA driver's extension plug-in manifest (plugin.xml) could define static driver-specific connection properties. BIRT uniquely identifies each extension-defined property within the scope of its ODA extension. BIRT supports these properties as extended ROM properties with all their built-in features, such as direct editing from the BIRT designer's property sheet. For ease of segregating these driver-specific properties in the property sheet, one could define them within a propertyGroup element with a group display name like "Connection Properties". Such grouping is purely for display in a property sheet. Each property in a display group is treated as a top-level property, whose grouping is not visible, when it is accessed programmatically. At Factory time, these static extension-defined properties are passed to the ODA run-time driver as connection properties to open a data source. The following plug-in manifest segment demonstrates a simple example of such static property definitions.              See Also OdaDataSet element DataSource element DataSource scripting object

## Properties of OdaDataSource element

- `designerState` (OdaDesignerState Structure, "Designer state", default `None`)
- `extensionID` (string, "Extension ID", default `None`): The ID of an ODA data source extension that implements the ODA public interfaces to access an external data provider.
- `privateDriverProperties` (List of ExtendedProperty Structures, "Private driver properties", default `None`): A dynamic list of name-value structures for specifying private data or attributes specific to the ODA connection.

## extensionID property of OdaDataSource element

string, "Extension ID", default `None`. The ID of an ODA data source extension that implements the ODA public interfaces to access an external data provider.

The fully qualified ID that uniquely identifies an ODA data source extension in the BIRT environment. It is defined in the ODA data source extension plug-in manifest (plugin.xml) in the dataSource.id attribute.

## privateDriverProperties property of OdaDataSource element

List of ExtendedProperty Structures, "Private driver properties", default `None`. A dynamic list of name-value structures for specifying private data or attributes specific to the ODA connection.

A dynamic list of name-value structures ( ExtendedProperty structures) that specify private run-time data or attributes specific to the ODA connection. This is an optional element that an ODA driver may use to store and pass pertinent driver-specific attributes from its designer tool to the run-time driver for the connection. The content of this element is specific and private to an ODA driver, whose designer tool can dynamically define and update them as appropriate. These name-value pairs are stored in the report design file as a persistent service, and are passed to the ODA run-time driver at Factory time as connection properties.

%% https://github.com/eclipse-birt/birt/blob/28532738bad61cee3c31ee1a57c2f3e1af958a16/docs/org.eclipse.birt.doc.isv/doc/rom/elements/OdaDimension.html

# OdaDimension element

The ODA dimension is an element that defines the properties of a OLAP dimension element by ODA.

## Properties of OdaDimension element

- `hierarchies` (List of element s, default `None`): Hierarchies defined in this this dimension.
- `nativeName` (string, "Native name", default `None`): The ODA defined dimension name.

## hierarchies property of OdaDimension element

List of element s, default `None`. Hierarchies defined in this this dimension.

Hierarchies defined in this this dimension. An dimension can define multiple hierarchy element.

%% https://github.com/eclipse-birt/birt/blob/28532738bad61cee3c31ee1a57c2f3e1af958a16/docs/org.eclipse.birt.doc.isv/doc/rom/elements/OdaHierarchy.html

# OdaHierarchy element

The ODA hierarchy is an element that defines the properties of a OLAP hierarchy element by ODA.

## Properties of OdaHierarchy element

- `levels` (List of element s, default `None`): Levels defined in this hierarchy elements.
- `nativeName` (string, "Native name", default `None`): The ODA defined hierarchy name.

## levels property of OdaHierarchy element

List of element s, default `None`. Levels defined in this hierarchy elements.

Levels defined in this hierarchy elements.A hierarchy can define multiple level elements.

%% https://github.com/eclipse-birt/birt/blob/28532738bad61cee3c31ee1a57c2f3e1af958a16/docs/org.eclipse.birt.doc.isv/doc/rom/elements/OdaLevel.html

# OdaLevel element

The ODA level is an element that defined the column expression from the ODA dataset.You can also set sort, filter, TOC on the level. The column expression defined on the level could be dynamic reference to a dataset, also it could be static that user defined on the level by a value list.

## Properties of OdaLevel element

- `attributes` (List of OdaLevelAttribute Structures, default `None`): List of attributes defined for this level element.

## attributes property of OdaLevel element

List of OdaLevelAttribute Structures, default `None`. List of attributes defined for this level element.

List of attributes defined for this level element. Each attribute inside is a string which refer to an ODA dataset column name.

%% https://github.com/eclipse-birt/birt/blob/28532738bad61cee3c31ee1a57c2f3e1af958a16/docs/org.eclipse.birt.doc.isv/doc/rom/elements/OdaMeasure.html

# OdaMeasure element

The ODA measure is an element that defines the properties of a measure element by ODA. Measure is the quantity that you are interested in measuring, for example, unit sales of a product, or cost price of inventory items. All ODA measure properties are inherited from its super class.

%% https://github.com/eclipse-birt/birt/blob/28532738bad61cee3c31ee1a57c2f3e1af958a16/docs/org.eclipse.birt.doc.isv/doc/rom/elements/OdaMeasureGroup.html

# OdaMeasureGroup element

An ODA measure group creates a visual grouping of ODA measure elements. The developer controls the order that groups appear in the UI, and the order in which measure appear in the group. A runtime UI may choose to allow the user to expand & collapse measure groups independently.

## Properties of OdaMeasureGroup element

- `measures` (List of element s, default `None`): ODA measures grouping by this group.

## measures property of OdaMeasureGroup element

List of element s, default `None`. ODA measures grouping by this group.

ODA measures grouping by this group.It holds a list of Oda measure elements.

%% https://github.com/eclipse-birt/birt/blob/28532738bad61cee3c31ee1a57c2f3e1af958a16/docs/org.eclipse.birt.doc.isv/doc/rom/elements/Parameter.html

# Parameter element

The base parameter element defines properties common to all types of parameters. Parameters can be hidden, meaning that they will not appear in the UI. Parameters also provide additional pop-up help text that can explain the use of the parameter to the end user.

## Properties of Parameter element

- `helpText` (string, "Help text", default `None`): Additional text to display for the parameter to explain how to use the parameter.
- `helpTextID` (resourceKey, "Help text Key", default `None`): Resource key for the helpText
- `hidden` (boolean, default `false`): Hides the parameter from the parameter UI.
- `promptText` (string, "Prompt text", default `None`)
- `promptTextID` (resourceKey, "Prompt text key", default `None`)

## Script events and methods of Parameter element

- `validate`: Validation method associated with the parameter

## helpText property of Parameter element

string, "Help text", default `None`. Additional text to display for the parameter to explain how to use the parameter.

Additional text to display for the parameter to explain how to use the parameter. The string can be externalized.

## helpTextID property of Parameter element

resourceKey, "Help text Key", default `None`. Resource key for the helpText

helpText can be externalized. helpTextId is the resource key for the helpText.

## hidden property of Parameter element

boolean, default `false`. Hides the parameter from the parameter UI.

If true, the parameter will not appear in the Requester page. Allows the developer to create parameters for internal use, or for use by scripts. Parameters are visible by default.

%% https://github.com/eclipse-birt/birt/blob/28532738bad61cee3c31ee1a57c2f3e1af958a16/docs/org.eclipse.birt.doc.isv/doc/rom/elements/ParameterGroup.html

# ParameterGroup element

A parameter group creates a visual grouping of parameters. The developer controls the order that groups appear in the UI, and the order in which parameters appear in the group. A runtime UI may choose to allow the user to expand & collapse parameter groups independently.

## Properties of ParameterGroup element

- `helpText` (string, "Help text", default `None`): Additional pop-up help text associated with the group.
- `helpTextID` (resourceKey, "Help text key", default `None`): Resource key for the help text.
- `promptText` (string, "Prompt text", default `None`)
- `promptTextID` (resourceKey, "Prompt text key", default `None`)
- `startExpanded` (boolean, "Start expanded", default `true`): Whether the group should start expanded in the UI, or start collapsed.

## Slots of ParameterGroup element

- `parameters`: The set of parameters that appear inside the group.

## helpText property of ParameterGroup element

string, "Help text", default `None`. Additional pop-up help text associated with the group.

Additional pop-up help text associated with the group. This text can explain the purpose of the group, or provide overall explanation of how a set of parameters work together. The help text can be localized.

## startExpanded property of ParameterGroup element

boolean, "Start expanded", default `true`. Whether the group should start expanded in the UI, or start collapsed.

If the UI can expand and collapse groups, then the UI should assume that groups appear in "collapsed" form by default. Use this attribute to cause the group to appear expanded by default instead. Ignored if the UI does not support group expand/collapse.

%% https://github.com/eclipse-birt/birt/blob/28532738bad61cee3c31ee1a57c2f3e1af958a16/docs/org.eclipse.birt.doc.isv/doc/rom/elements/Rectangle.html

# Rectangle element

The Rectangle element describes a simple rectangle. The user can set the line size, line color, line pattern and fill color using style properties. The rectangle element adds no properties beyond those inherited from the base graphic item.

%% https://github.com/eclipse-birt/birt/blob/28532738bad61cee3c31ee1a57c2f3e1af958a16/docs/org.eclipse.birt.doc.isv/doc/rom/elements/ReportDesign.html

# ReportDesign element

The report design element contains the information about a report design. It represents the entire set of design information stored in a BIRT report design file. The report design defines properties that describe the design as a whole. Report design properties do not inherit because a design cannot extend another design. Scripting Summary Runtime object: report (global variable) Design object: report.design See Also Library element

## Properties of ReportDesign element

- `ACLExpression` (expression, "ACL expression", default `None`)
- `bidiLayoutOrientation` (choice (bidiDirection), "Report orientation", default `ltr`). Choices: `ltr` (Left To Right), `rtl` (Right To Left)
- `cascadeACL` (boolean, "Cascade ACL", default `true`)
- `cheatSheet` (string, "Cheat sheet", default `None`): A string containing the file name of the cheat sheet.
- `cssStyleSheets` (List of IncludedCssStyleSheet Structures, "Css style sheets", default `None`)
- `dataObjects` (List of contentElement s, "Data objects", default `None`)
- `displayName` (string, "Display name", default `None`): Display name of the report design
- `displayNameID` (resourceKey, "Display name key", default `None`): Resource key for the localizable display name property.
- `enableACL` (boolean, "Enable ACL", default `false`)
- `eventHandlerClass` (string, "Event handler class", default `None`): The full qulified name of the event handler class.
- `iconFile` (string, "Icon file", default `None`): The design icon/thumbnail file path
- `imageDPI` (integer, "Image DPI", default `None`)
- `layoutPreference` (choice (reportLayoutPreference), "Layout preference", default `fixed layout`). Choices: `fixed layout`, `auto layout`
- `locale` (locale, default `None`)
- `newHandlerOnEachEvent` (boolean, "New handler on each event", default `false`)
- `pageVariables` (List of contentElement s, "Page variables", default `None`)
- `refreshRate` (integer, "Refresh rate", default `0 (the report does not refresh)`): The refresh rate when viewing the report.
- `thumbnail` (literalString, default `None`)

## Script events and methods of ReportDesign element

- `afterFactory`: Perform initialization before opening the report document for writing.
- `afterRender`: Called after completing a presentation time action.
- `beforeFactory`: Perform initialization before opening the report document for writing.
- `beforeRender`: Called before starting a presentation time action.
- `initialize`: Called when the report starts executing in either the Factory or Presentation engine.
- `onContentUpdate`
- `onPageEnd`
- `onPageStart`

## Slots of ReportDesign element

- `styles`: List of user-defined styles used to format elements in the report.
- `parameters`: A list of Parameter elements that describe the data that the user can enter when running the report.
- `dataSources`: The connections used by the report.
- `dataSets`: Data sets (queries) defined in the design.
- `pageSetup`: The layout of the master pages within the report.
- `components`: Reusable report items defined in this design. Report items can extend these items. Defines a "private library" for this design.
- `body`: The visual layout sections within the report.
- `scratchPad`: TBD
- `templateParameterDefinitions`: Stores the reusable template definitions.
- `cubes`

## cheatSheet property of ReportDesign element

string, "Cheat sheet", default `None`. A string containing the file name of the cheat sheet.

A string containing the file name of the cheat sheet used with this design.

## displayNameID property of ReportDesign element

resourceKey, "Display name key", default `None`. Resource key for the localizable display name property.

Resource bundle key for the display name property, the localized display name value will be looked up from a resource file relating to the current locale.

## eventHandlerClass property of ReportDesign element

string, "Event handler class", default `None`. The full qulified name of the event handler class.

Full quilified name of the event handler class, used to specify an external Java class which define the scripting behavior that will be executed at runtime.

## refreshRate property of ReportDesign element

integer, "Refresh rate", default `0 (the report does not refresh)`. The refresh rate when viewing the report.

The refresh rate when viewing the report. The viewer will automatically rerun and redisplay the report. The rate is given in seconds. A rate of 0 means no refresh.

%% https://github.com/eclipse-birt/birt/blob/28532738bad61cee3c31ee1a57c2f3e1af958a16/docs/org.eclipse.birt.doc.isv/doc/rom/elements/ReportElement.html

# ReportElement element

The abstract report element represents anything that can be named and customized. Most of the major components in ROM derive from the Report Element. These are the elements visible in the GUI: data sets, styles, master pages, report items and so on. See Also ReportItem element

## Properties of ReportElement element

- `comments` (string, default `None`): Information about this element for people who work on the design.
- `displayName` (string, "Display name", default `None`): Provides a user-friendly name for the element.
- `displayNameID` (resourceKey, "Display name key", default `None`): Message ID property for the display name.
- `eventHandlerClass` (string, "Event handler class", default `None`): The full qulified name of the event handler class.
- `extends` (extends, default `None`): Allows an element to extend another element of the same type.
- `name` (name, default `None`): Internal element name used to reference the element within the report design and in scripts.
- `newHandlerOnEachEvent` (boolean, "New handler on each event", default `false`)
- `viewAction` (choice (viewAction), "View action", default `NoChange`). Choices: `NoChange` (No Change), `Changed`, `Added`, `Deleted`

## comments property of ReportElement element

string, default `None`. Information about this element for people who work on the design.

The comments provide information about this element for people who work on the design. This text can contain embedded HTML formatting tags; but cannot be localized.

## displayName property of ReportElement element

string, "Display name", default `None`. Provides a user-friendly name for the element.

The name to show for this element in the UI. Display names are most often used for components put into libraries, or that will be used for the future web reporting tool. The name can be externalized. The display name is most often provided for reusable components, especially those to be used by casual users within the web report designer.

## displayNameID property of ReportElement element

resourceKey, "Display name key", default `None`. Message ID property for the display name.

The display name of the element can be externalized, the ID property will link to an external message key where the user put his message files.

## eventHandlerClass property of ReportElement element

string, "Event handler class", default `None`. The full qulified name of the event handler class.

Full quilified name of the event handler class, used to specify an external Java class which define the scripting behavior that will be executed at runtime.

## extends property of ReportElement element

extends, default `None`. Allows an element to extend another element of the same type.

Most elements can inherit properties, styles and behavior from another element of the same type. For example, a label can inherit from another label. This property identifies the "parent" element by name. The parent must exist. If it does not, the ERD will display an error and the report won't run. ROM uses prototype-based inheritance, much like JavaScript. Suppose derived element D extends parent element P. The effective value of the property of element D is found by first looking for the property value in the definition of element D. If the property is not set in element D, then BIRT repeats the search in element P. P may in turn extend yet another element, and the search repeats for P's parent. The search terminates if when there are no more parent elements to search. In this case, the property takes its default value as defined in this specification. Style properties use an additional level of search as defined in the style specification. Some properties do not inherit. These include the Extends property itself, and the Name property. The specification for each property identifies whether or not it inherits. In Release 1.0, the model and schema supports the extends property, but the GUI does not. XML Summary < elementName extends=" value" ...>

## name property of ReportElement element

name, default `None`. Internal element name used to reference the element within the report design and in scripts.

ROM report elements can have a name. The name is required for some elements, but is optional for most others. Items that require a name are those that exist to be referenced elsewhere: parameters, data sources, data sets, styles, and so on. Other elements are generally not referenced. The developer provides a name only if the s/he finds it convenient to do so. Names also make it easier to work with components in custom scripts. If the name is omitted, the component is anonymous but can still be found in code by traversing the design hierarchy. See the description of the derived concrete elements for details. This property provides the name for the element used internally in designer and in user scripts. The name cannot be localized. As noted above, the name is optional for most elements. If the name is provided, it must be unique with its name space (as defined for each element.) Names can contain any character from any language, including spaces, punctuation and so on. ROM names are case-sensitive. XML Summary < elementName name=" value" ...>

%% https://github.com/eclipse-birt/birt/blob/28532738bad61cee3c31ee1a57c2f3e1af958a16/docs/org.eclipse.birt.doc.isv/doc/rom/elements/ReportItem.html

# ReportItem element

ReportItem is the common base element for all visual report elements. Report items include a style. The style provides visual characteristics for anything that prints in a report: a section or report item. Report items are positioned within the report based on a series of rules described in the ROM Layout Specification. The free-form item provides absolute (x, y) positioning, but most other containers provide some kinds of automated positioning. The report item provides properties for each kind of layout, but the properties are used only when appropriate. For example, every item can have an (x, y) position, but the position is ignored unless the item appears within a free-form container. Each report item also has a private style. The private style is a separate element in the XML definition. However, within the UI and scripting, the style properties appear as though they were properties of this item itself. Report Item Inheritance Report items can extend other report items. However, to keep the system manageable, ROM allows a report item to extend only those items defined in a library. (Libraries are not yet available in Release 1.0.) A report item cannot extend another report item that appears in the Body area of the report design. These rules avoid complex designs such as having a container extend the container that contains itself. (A determined user can still create this scenario within a library, however.)

## Properties of ReportItem element

- `ACLExpression` (expression, "ACL expression", default `None`)
- `allowExport` (boolean, "Allow export", default `true`)
- `bookmark` (expression, default `None`): Defines this item as a hyperlink target.
- `bookmarkDisplayName` (string, "Bookmark display name", default `None`)
- `boundDataColumns` (List of ComputedColumn Structures, "Bound data columns", default `None`): Bindings the data set column and expressions with the property values..
- `cascadeACL` (boolean, "Cascade ACL", default `true`)
- `cube` (Cube Reference, "Data cube", default `None`)
- `dataBindingRef` (ReportItem Reference, "Data binding reference", default `None`)
- `dataSet` (DataSet Reference, "Data set", default `None`): The name of the data set that provides data for this item.
- `height` (dimension, default `None`): Height of the item.
- `multiViews` (element, "Multiple views", default `None`)
- `paramBindings` (List of ParamBinding Structures, "Parameter bindings", default `None`): Bindings between input parameters in the included design and values in the main design.
- `pushDown` (boolean, "Push down", default `true`)
- `refTemplateParameter` (TemplateParameterDefinition Reference, "Referred template parameter definition", default `None`): Name of the template parameter definition.
- `style` (Style Reference, default `None`): Name of the style applied to this item.
- `toc` (TOCStructure Structure, default `None`): A table of contents entry for this item.
- `visibility` (List of HideRule Structures, default `None`): A list of visibility rules that determines when the item appears.
- `width` (dimension, default `None`): Width of the item.
- `x` (dimension, default `None`): The x (horizontal) position of the item.
- `y` (dimension, default `None`): The y (vertical) position of the item.
- `zIndex` (integer, "Z index", default `0`)

## bookmark property of ReportItem element

expression, default `None`. Defines this item as a hyperlink target.

Many report items can be the target of hyperlinks. The bookmark is a string that uniquely identifies the item instance within the report. This property is an expression that evaluates to a string. If the string is blank or null, then the item has no bookmark. Bookmarks should be unique. If there are duplicates, the behavior of the hyperlink is undefined: it may jump to the first item with that name.

## boundDataColumns property of ReportItem element

List of ComputedColumn Structures, "Bound data columns", default `None`. Bindings the data set column and expressions with the property values..

Property values of a report item can bind to a data set column or other expressions through bound data columns' names. If a data set column or expression are not bound in the data columns, the exeuction of the expression fails.

## dataSet property of ReportItem element

DataSet Reference, "Data set", default `None`. The name of the data set that provides data for this item.

Reference to the data set to use for this component. If blank, the data set is that defined for the enclosing list, table or other element. See derived elements for the use of the data set for that element. The data set name is optional. If none is provided, then the report item "inherits" a data set. A report item used as a section automatically uses the first data set defined in the report design. This convenience exists to simplify the tasks for customers to create simple reports using the XML design format. A report item nested inside a container uses the data set for the container.

## height property of ReportItem element

dimension, default `None`. Height of the item.

Height of the item. Some items have a dynamic size. In this case, this is the minimum height, or may be ignored altogether. The actual size in the printed report usually depends on the content, and may be larger than the height set here. For example, a data, label or text item will grow as tall as required to display its content.

## paramBindings property of ReportItem element

List of ParamBinding Structures, "Parameter bindings", default `None`. Bindings between input parameters in the included design and values in the main design.

A report item can bind to a data set as described in the data set property. A report item can pass information to the data set by providing bindings to input parameters of the data set. Each binding identifies an input parameter by name, and provides an expression that gives the value of the parameter.

## refTemplateParameter property of ReportItem element

TemplateParameterDefinition Reference, "Referred template parameter definition", default `None`. Name of the template parameter definition.

when a report item is created from an template element, this property will reference to the base template element definition.

## style property of ReportItem element

Style Reference, default `None`. Name of the style applied to this item.

Report items provide many style properties. The style properties are defined in the ROM Styles Specification. An element can inherit its style properties from a parent element, from a named style, or from a style that identifies the context in which the item appears. This property provides the name of the shared style to use. This item can also set the value of style properties. Properties set on this element "override" those inherited from a parent element or a shared style.

## toc property of ReportItem element

TOCStructure Structure, default `None`. A table of contents entry for this item.

A table of contents entry for this item. The TOC property defines an expression that returns a string that is to appear in the Table of Contents for this item or its container.

## visibility property of ReportItem element

List of HideRule Structures, default `None`. A list of visibility rules that determines when the item appears.

The visibility rules control when the item appears in the report. An item can be completely hidden, in which case it wont even be created in the Factory. For example, perhaps the Country item should appear for international customers, but not domestic customers. An item can also be hidden conditionally depending on the output format. For example, perhaps a hyperlink should appear when the report is viewed on the web, but not when it is printed.

## width property of ReportItem element

dimension, default `None`. Width of the item.

Width of the item. When an item appears as a section (a top-level bit of content within the report), the width property is often ignored, and is taken to be the width of the page. See the derived elements for details.

## x property of ReportItem element

dimension, default `None`. The x (horizontal) position of the item.

The x position of the item. This is an absolute dimension relative to from the left of the container. Dimensions include both a measure and units: "10in" or "5cm". The position can also be relative: "10%". The position is used only for containers that provide absolute positioning. Such containers include the free-form container and the graphic master page. Otherwise, the position is computed automatically by the container, and this property is ignored.

## y property of ReportItem element

dimension, default `None`. The y (vertical) position of the item.

The x position of the item. This is an absolute dimension relative to from the top of the container. Dimensions include both a measure and units: "10in" or "5cm". The position can also be relative: "10%". The position is used only for containers that provide absolute positioning. Such containers include the free-form container and the graphic master page. Otherwise, the position is computed automatically by the container, and this property is ignored.

%% https://github.com/eclipse-birt/birt/blob/28532738bad61cee3c31ee1a57c2f3e1af958a16/docs/org.eclipse.birt.doc.isv/doc/rom/elements/Row.html

# Row element

A row element describes one row in a grid or table. A row is composed of a list of cells. Rows can set style properties to affect all cells within the row.

## Properties of Row element

- `bookmark` (expression, default `None`): A bookmark to use as a target of links within this report.
- `bookmarkDisplayName` (string, "Bookmark display name", default `None`)
- `eventHandlerClass` (string, "Event handler class", default `None`): The full qulified name of the event handler class.
- `height` (dimension, default `None`): Minimum height of the row.
- `newHandlerOnEachEvent` (boolean, "New handler on each event", default `false`)
- `repeatable` (boolean, default `true`)
- `style` (Style Reference, default `None`): Name of the style applied to this row.
- `suppressDuplicates` (boolean, "Suppress Duplicates", default `false`)
- `viewAction` (choice (viewAction), "View action", default `NoChange`). Choices: `NoChange` (No Change), `Changed`, `Added`, `Deleted`
- `visibility` (List of HideRule Structures, default `None`): A list of rules for hiding and displaying this row in various output formats.

## Script events and methods of Row element

- `onCreate`: Script executed when the element is created in the Factory.
- `onPrepare`: It is for a script startup phase. No data binding yet. The design of an element can be changed here.
- `onRender`: Script executed when the element is prepared for rendering in the Presentation engine.

## Slots of Row element

- `cells`: Any number of cell entries for the row.

## bookmark property of Row element

expression, default `None`. A bookmark to use as a target of links within this report.

Many report items can be the target of hyperlinks. The bookmark is a string that uniquely identifies the item instance within the report. This property is an expression that evaluates to a string. If the string is blank or null, then the item has no bookmark. Bookmarks should be unique. If there are duplicates, the behavior of the hyperlink is undefined: it may jump to the first item with that name.

## eventHandlerClass property of Row element

string, "Event handler class", default `None`. The full qulified name of the event handler class.

Full quilified name of the event handler class, used to specify an external Java class which define the scripting behavior that will be executed at runtime.

## height property of Row element

dimension, default `None`. Minimum height of the row.

Minimum height of the row. Some items have a dynamic size. The actual size of row is computed as the minimum of the tallest cell within the row, or the row height.

## style property of Row element

Style Reference, default `None`. Name of the style applied to this row.

Rows provide many style properties. The style properties are defined in the ROM Styles Specification. An element can inherit its style properties from a parent element, from a named style, or from a style that identifies the context in which the item appears. This property provides the name of the shared style to use. This item can also set the value of style properties. Properties set on this element "override" those inherited from a parent element or a shared style. All properties defined for a style appear as properties on report items also. See the Style element for the list of properties that appear here.

## visibility property of Row element

List of HideRule Structures, default `None`. A list of rules for hiding and displaying this row in various output formats.

The visibility rules control when the row appears in the report. A row can be completely hidden, in which case it won't even be created in the Factory. A row can also be hidden conditionally depending on the output format.

%% https://github.com/eclipse-birt/birt/blob/28532738bad61cee3c31ee1a57c2f3e1af958a16/docs/org.eclipse.birt.doc.isv/doc/rom/elements/ScalarParameter.html

# ScalarParameter element

The data type for the parameter. The data type controls how the Requester formats, parses and validates the parameter. Every type can optionally provide a choice list. And, the parameter can require that the user select one of the choices. See Also selectionList property defaultValue property

## Properties of ScalarParameter element

- `alignment` (choice (scalarParamAlign), default `auto`): How the items should appear in the UI. Choices are auto (default), left, center or right.
- `autoSuggestThreshold` (integer, "Auto suggest threshold", default `1`)
- `boundDataColumns` (List of ComputedColumn Structures, "Bound data columns", default `None`): Bindings the data set column and expressions with the property values..
- `concealValue` (boolean, "Conceal value", default `false`): Hides the user's entry by displaying asterisks or similar characters. Often used for passwords.
- `controlType` (choice (paramControl), "Control type", default `None`): The suggested type of UI control to use when displaying the parameter.
- `fixedOrder` (boolean, "Fixed order", default `true`): Whether to display the list sorted in unsorted (fixed) order.
- `format` (ParameterFormatValue Structure, default `None`): Formatting pattern for showing the parameter in the UI.
- `mustMatch` (boolean, "Must match", default `true`): If true, then the value that the user provides must match one of the values in the static or dynamic selection list.
- `paramType` (choice (scalarParamType), "Scalar parameter type", default `simple`). Choices: `simple`, `multi-value` (Multi Value)

## Script events and methods of ScalarParameter element

- `getDefaultValueList`
- `getSelectionValueList`

## alignment property of ScalarParameter element

choice (scalarParamAlign), default `auto`. How the items should appear in the UI. Choices are auto (default), left, center or right.

The parameter selection list provides a developer-defined list of choices. Every choice has two parts: a choice and a label. The label can be externalized and appears in the UI. The choice is the value passed to the report. For example, labels may be "Open? and "Closed?, while the values are ?0? and ?1?. The items in the list are of the type given by the parameter data type.

Choices: `auto`, `left`, `center`, `right`.

## boundDataColumns property of ScalarParameter element

List of ComputedColumn Structures, "Bound data columns", default `None`. Bindings the data set column and expressions with the property values..

Property values of a scalar parameter can bind to a data set column through bound data columns' names. If a data set column or expression are not bound in the data columns, the exeuction of the expression fails.

## controlType property of ScalarParameter element

choice (paramControl), "Control type", default `None`. The suggested type of UI control to use when displaying the parameter.

The suggested type of UI control to use when displaying the parameter. The default depends on the parameter properties: text-box ? Default for non-Boolean values when no choices are available. list-box ? Default for parameters with choices. check-box ? Default for Boolean values. The list-box control is rendered in the UI depending on the value of the mustMatch property. If mustMatch is true, then the user much choose a value from the list, and the control is rendered as a UI list box. However, if mustMatch is false, then the user can chose an item from the list, or type in a different value, and the control is rendered as a UI combo box.

Choices: `text-box` (Text Box), `list-box` (Combo/List Box), `radio-button` (Radio Button), `check-box` (Check Box), `auto-suggest` (Text Box - Auto Suggest).

## fixedOrder property of ScalarParameter element

boolean, "Fixed order", default `true`. Whether to display the list sorted in unsorted (fixed) order.

An expression on the data row from the dynamic list data set that returns the prompt for the choice. If omitted, then BIRT uses the value as the label.

## format property of ScalarParameter element

ParameterFormatValue Structure, default `None`. Formatting pattern for showing the parameter in the UI.

Formatting instructions for the parameter value within the parameter UI. For UIs that are able to show formatted parameter values, provides a BIRT format used to display the value. The format is dropped, and the unformatted value presented, when the user edits the parameter value. Formatting instructions for the parameter value within the parameter UI. By default the UI should use the following rules: Text ? No formatting. Number, Float, Date-Time ? Default locale formatting. The format string must be one of the valid BIRT format strings (see the Style element for a list.) The format is used by the UI to display the value after the user moves away from a field. For example, to format a number as a dollar amount.

## mustMatch property of ScalarParameter element

boolean, "Must match", default `true`. If true, then the value that the user provides must match one of the values in the static or dynamic selection list.

If true, then the value that the user provides must match one of the values in the list. If false, then the values in the list are a reference; the use can enter additional values as well. Ignored if the property does not have a selection list.

%% https://github.com/eclipse-birt/birt/blob/28532738bad61cee3c31ee1a57c2f3e1af958a16/docs/org.eclipse.birt.doc.isv/doc/rom/elements/ScriptDataSet.html

# ScriptDataSet element

Represents a data set defined in JavaScript code, providing methods for opening, fetching and closing the data set. It defines the overall properties of the scripted data set including the JavaScript methods themselves and an optional result set definition.

## Properties of ScriptDataSet element

- `dataSource` (DataSource Reference, "Data source", default `None`): The database connection that the data set is used.

## Script events and methods of ScriptDataSet element

- `close`: Called by BIRT to close the data set.
- `describe`: Dynamically describes the result set definition in JavaScript.
- `fetch`: Fetches a row from the data set.
- `open`: Opens the data set.

## dataSource property of ScriptDataSet element

DataSource Reference, "Data source", default `None`. The database connection that the data set is used.

Name of the data source, that is the database connection this data set is using.

%% https://github.com/eclipse-birt/birt/blob/28532738bad61cee3c31ee1a57c2f3e1af958a16/docs/org.eclipse.birt.doc.isv/doc/rom/elements/ScriptDataSource.html

# ScriptDataSource element

A scripted data source is one that is defined in JavaScript. The actual implementation can also be in Java, with a JavaScript wrapper. The application is responsible for implementing two operations: Open: connect to the external data source. Report an error if the connection fails. Close: release the connection to the external data source. A scripted data source may use user-defined properties to define connection-specific properties. Doing so allows the developer to put the data source into a library, and use it in many reports. For example, the developer may define a SOAP data source with properties for the server name, port number and so on. The scripts associated with the data source use the ROM scripting objects to access the value of these custom properties. See Also ScriptDataSet element DataSource scripting object

## Script events and methods of ScriptDataSource element

- `close`: Releases the connection to the external data source.
- `open`: Establishes a connection to the external data source.

%% https://github.com/eclipse-birt/birt/blob/28532738bad61cee3c31ee1a57c2f3e1af958a16/docs/org.eclipse.birt.doc.isv/doc/rom/elements/SimpleDataSet.html

# SimpleDataSet element

The Data Set element is an abstract element that includes data-access and report-related properties and other content common to all kinds of data sets. Its script methods execute as methods of a JavaScript object that represents the data set. See the Data Scripting Objects section for a description of the DataSet scripting object. See Also DataSet scripting object

## Properties of SimpleDataSet element

- `dataSetRowLimit` (integer, "Data set row limit", default `None`): Number of rows that will be cached when the data rows are retrieved from DB.
- `paramBindings` (List of ParamBinding Structures, "Parameter bindings", default `None`): A list of data set parameter binding elements that bind data set input parameters to BIRT expressions.
- `refTemplateParameter` (TemplateParameterDefinition Reference, "Referred Template Parameter Definition", default `None`): Name of the template parameter definition.

## Script events and methods of SimpleDataSet element

- `afterClose`: Called just after BIRT closes the data set. Allows the application to perform code-based cleanup.
- `afterOpen`: Called just after BIRT opens the data set. Allows the application to perform any code-based initialization required for the data set.
- `beforeClose`: Called just before BIRT closes the data set. Allows the application to perform code-based cleanup.
- `beforeOpen`: Called just before BIRT opens the data set. Allows the application to customize the data set properties.
- `onFetch`: Called just after fetching each row before applying filters or calculating computed columns.

## dataSetRowLimit property of SimpleDataSet element

integer, "Data set row limit", default `None`. Number of rows that will be cached when the data rows are retrieved from DB.

Number of rows that will be cached when the data rows are first time retrieved from DB, the cached data will be used after that unless user choose to flush the cache. This will speed up the report developing.

## paramBindings property of SimpleDataSet element

List of ParamBinding Structures, "Parameter bindings", default `None`. A list of data set parameter binding elements that bind data set input parameters to BIRT expressions.

A list of data set parameter binding elements that bind data set input parameters to BIRT expressions. Each ParamBinding structure associates a parameter name with an expression. BIRT differentiates between data set parameters and report parameters. Data set input parameters are not automatically exposed as report parameters. However, the report developer can define report parameters that match data set input parameters. In this case, data set input parameter binding associates data set input parameters with the values of report parameters. The Data Set element provides a list of parameter binding elements that bind a value to each query parameter. The bind expression frequently includes a reference to a report parameter, configuration variable, or a row in an outer query. However, the expression can include any valid JavaScript expression.

## refTemplateParameter property of SimpleDataSet element

TemplateParameterDefinition Reference, "Referred Template Parameter Definition", default `None`. Name of the template parameter definition.

when a data set is created from an template data set, this property will reference to the base data set.

%% https://github.com/eclipse-birt/birt/blob/28532738bad61cee3c31ee1a57c2f3e1af958a16/docs/org.eclipse.birt.doc.isv/doc/rom/elements/SimpleMasterPage.html

# SimpleMasterPage element

The page margins define the position of the content area on the page. The page header and footer reside within the content area. The page header is at the top on each page, and the page footer is at the bottom. The following crude picture gives an idea of the parts of a simple master page: Page Header and Footer The page header and footer can include any element except the following: Any element is bound to a data set. The header and footer do not have visibility to any data set. A list, table, matrix or other item that is normally driven by a data set. The header and footer can display data from global variables, from report parameters or other sources. Such expressions are evaluated once early in the report, and the same values will be used on all subsequent pages. The one exception is the page number, which is shown as expected on each page. BIRT FO output format maps page header to region-before, and page footer to region-after. Common Left/Center/Right Layout A very common construction for a page header or footer is to include a three-cell grid in which the first cell is left-aligned, the second cell is centered and the third is right-aligned. For example: ABC Corp. Sales Summary Report &nbsp Page 1 of 4 Or, Sales Summary Report - 1 - &nbsp Run Date: 12/13/04 Style Page header and page footer are elements, and each element defines its own style. So, to set the style of the page header or footer, set the style on the page header or footer element itself.

## Properties of SimpleMasterPage element

- `floatingFooter` (boolean, "Floating footer", default `false`): If true, the footer "floats" after the last content on each page.
- `footerHeight` (dimension, "Footer height", default `0.5in`): Height of the page footer.
- `headerHeight` (dimension, "Header height", default `0.5in`): Height of the page header.
- `showFooterOnLast` (boolean, "Show footer on last page", default `true`): Whether to show the page footer on the last page of the report.
- `showHeaderOnFirst` (boolean, "Show header on first page", default `true`): Whether to show the page header on the first page of the report.

## Slots of SimpleMasterPage element

- `pageHeader`: Element to display at the top of each page.
- `pageFooter`: Element to display at the bottom of each page.

## floatingFooter property of SimpleMasterPage element

boolean, "Floating footer", default `false`. If true, the footer "floats" after the last content on each page.

If true, the footer "floats" after the last content on each page. If false, the footer is always at the bottom of the content area. Default is false.

## showFooterOnLast property of SimpleMasterPage element

boolean, "Show footer on last page", default `true`. Whether to show the page footer on the last page of the report.

Whether to show the page footer on the last page of the report. Default is true.

## showHeaderOnFirst property of SimpleMasterPage element

boolean, "Show header on first page", default `true`. Whether to show the page header on the first page of the report.

Whether to show the page header on the first page of the report. Default is true.

%% https://github.com/eclipse-birt/birt/blob/28532738bad61cee3c31ee1a57c2f3e1af958a16/docs/org.eclipse.birt.doc.isv/doc/rom/elements/SortElement.html

# SortElement element

Report sorting and group sorting is defined as a series of column, sort direction pairs. Each pair is a Sort Criteria structure.

## Properties of SortElement element

- `direction` (choice (sortDirection), default `asc`): The sort direction: Ascending (the default) or Descending.. Choices: `asc` (Ascending), `desc` (Descending)
- `key` (expression, default `None`): An expression that gives the sort key on which to sort.
- `locale` (locale, "Sort locale", default `None`): The locale for this sort.
- `member` (contentElement, default `None`)
- `strength` (integer, "Sort strength", default `-1`): The strength of this sort collation.

## key property of SortElement element

expression, default `None`. An expression that gives the sort key on which to sort.

An expression that gives the sort key on which to sort. The simplest case is the name of a column. The expression can also be an expression that includes columns. When used for a group, the expression can contain an aggregate computed over the group. Expressions that include only a column name are candidates for "pushing" into the data set. However, sort keys that are expressions must be evaluated within BIRT, and so the sorting itself must occur within BIRT.

## strength property of SortElement element

integer, "Sort strength", default `-1`. The strength of this sort collation.

The strength of this sort collation. The default value is -1.

%% https://github.com/eclipse-birt/birt/blob/28532738bad61cee3c31ee1a57c2f3e1af958a16/docs/org.eclipse.birt.doc.isv/doc/rom/elements/Style.html

# Style element

Refer to ROM Styles Specification for detailed information..

## Properties of Style element

- `backgroundAttachment` (choice (backgroundAttachment), "Background attachment", default `scroll`)
- `backgroundColor` (color, "Background color", default `None`)
- `backgroundImage` (uri, "Background image", default `None`)
- `backgroundPositionX` (dimension, "Horizontal position", default `0%`)
- `backgroundPositionY` (dimension, "Vertical position", default `0%`)
- `backgroundRepeat` (choice (backgroundRepeat), "Background repeat", default `repeat`)
- `backgroundSizeHeight` (dimension, "Background size height", default `auto`)
- `backgroundSizeWidth` (dimension, "Background size width", default `auto`)
- `bidiTextDirection` (choice (bidiDirection), "Text direction", default `None`)
- `borderBottomColor` (color, "Border bottom color", default `black`)
- `borderBottomStyle` (choice (lineStyle), "Border bottom style", default `none`)
- `borderBottomWidth` (dimension, "Border bottom width", default `medium`)
- `borderLeftColor` (color, "Border left color", default `black`)
- `borderLeftStyle` (choice (lineStyle), "Border left style", default `none`)
- `borderLeftWidth` (dimension, "Border left width", default `medium`)
- `borderRightColor` (color, "Border right color", default `black`)
- `borderRightStyle` (choice (lineStyle), "Border right style", default `none`)
- `borderRightWidth` (dimension, "Border right width", default `medium`)
- `borderTopColor` (color, "Border top color", default `black`)
- `borderTopStyle` (choice (lineStyle), "Border top style", default `none`)
- `borderTopWidth` (dimension, "Border top width", default `medium`)
- `canShrink` (boolean, "Shrink", default `false`)
- `color` (color, "Font color", default `black`)
- `dateFormat` (DateFormatValue Structure, "Date format", default `None`)
- `dateTimeFormat` (DateTimeFormatValue Structure, "Date Time format", default `None`)
- `display` (choice (display), default `block`)
- `fontFamily` (string, "Font family", default `serif`)
- `fontSize` (dimension, "Font size", default `medium`)
- `fontStyle` (choice (fontStyle), "Font style", default `normal`)
- `fontVariant` (choice (fontVariant), "Font variant", default `normal`)
- `fontWeight` (choice (fontWeight), "Font weight", default `normal`)
- `highlightRules` (List of HighlightRule Structures, "Highlight rules", default `None`)
- `letterSpacing` (dimension, "Letter spacing", default `normal`)
- `lineHeight` (dimension, "Line height", default `normal`)
- `mapRules` (List of MapRule Structures, "Map rules", default `None`)
- `marginBottom` (dimension, "Margin bottom", default `0pt`)
- `marginLeft` (dimension, "Margin left", default `0pt`)
- `marginRight` (dimension, "Margin right", default `0pt`)
- `marginTop` (dimension, "Margin top", default `0pt`)
- `masterPage` (name, "Master page", default `None`)
- `numberAlign` (choice (textAlign), "Number alignment", default `None`)
- `numberFormat` (NumberFormatValue Structure, "Number format", default `None`)
- `orphans` (integer, default `2`)
- `paddingBottom` (dimension, "Padding bottom", default `0pt`)
- `paddingLeft` (dimension, "Padding left", default `0pt`)
- `paddingRight` (dimension, "Padding right", default `0pt`)
- `paddingTop` (dimension, "Padding top", default `0pt`)
- `pageBreakAfter` (choice (pageBreakAfter), "Page break after", default `auto`)
- `pageBreakBefore` (choice (pageBreakBefore), "Page break before", default `auto`)
- `pageBreakInside` (choice (pageBreakInside), "Page break inside", default `auto`)
- `showIfBlank` (boolean, "Show if blank", default `false`)
- `stringFormat` (StringFormatValue Structure, "String format", default `None`)
- `textAlign` (choice (textAlign), "Text alignment", default `None`)
- `textIndent` (dimension, "Text indent", default `0em`)
- `textLineThrough` (choice (textLineThrough), "Line-through", default `none`)
- `textOverline` (choice (textOverline), "Overline", default `none`)
- `textTransform` (choice (transform), "Text transform", default `none`)
- `textUnderline` (choice (textUnderline), "Underline", default `none`)
- `timeFormat` (TimeFormatValue Structure, "Time format", default `None`)
- `verticalAlign` (string, "Vertical alignment", default `None`)
- `whiteSpace` (choice (whiteSpace), default `normal`)
- `widows` (integer, default `2`)
- `wordSpacing` (dimension, "Word spacing", default `normal`)

## backgroundAttachment property of Style element

choice (backgroundAttachment), "Background attachment", default `scroll`.

Choices: `scroll`, `fixed`.

## backgroundColor property of Style element

color, "Background color", default `None`.

Choices: `maroon`, `red`, `orange`, `yellow`, `olive`, `purple`, `fuchsia`, `white`, `lime`, `green`, `navy`, `blue`, `aqua`, `teal`, `black`, `silver`, `gray`.

## backgroundPositionX property of Style element

dimension, "Horizontal position", default `0%`.

Choices: `left`, `center`, `right`.

## backgroundPositionY property of Style element

dimension, "Vertical position", default `0%`.

Choices: `top`, `center`, `bottom`.

## backgroundRepeat property of Style element

choice (backgroundRepeat), "Background repeat", default `repeat`.

Choices: `repeat`, `repeat-x` (Repeat X), `repeat-y` (Repeat Y), `no-repeat` (No Repeat).

## backgroundSizeHeight property of Style element

dimension, "Background size height", default `auto`.

Choices: `auto`, `contain`, `cover`.

## backgroundSizeWidth property of Style element

dimension, "Background size width", default `auto`.

Choices: `auto`, `contain`, `cover`.

## bidiTextDirection property of Style element

choice (bidiDirection), "Text direction", default `None`.

Choices: `ltr` (Left To Right), `rtl` (Right To Left).

## borderBottomColor property of Style element

color, "Border bottom color", default `black`.

Choices: `maroon`, `red`, `orange`, `yellow`, `olive`, `purple`, `fuchsia`, `white`, `lime`, `green`, `navy`, `blue`, `aqua`, `teal`, `black`, `silver`, `gray`.

## borderBottomStyle property of Style element

choice (lineStyle), "Border bottom style", default `none`.

Choices: `none` (No Line Style), `solid`, `dotted`, `dashed`, `double`, `groove`, `ridge`, `inset`, `outset`.

## borderBottomWidth property of Style element

dimension, "Border bottom width", default `medium`.

Choices: `thin`, `medium`, `thick`.

## borderLeftColor property of Style element

color, "Border left color", default `black`.

Choices: `maroon`, `red`, `orange`, `yellow`, `olive`, `purple`, `fuchsia`, `white`, `lime`, `green`, `navy`, `blue`, `aqua`, `teal`, `black`, `silver`, `gray`.

## borderLeftStyle property of Style element

choice (lineStyle), "Border left style", default `none`.

Choices: `none` (No Line Style), `solid`, `dotted`, `dashed`, `double`, `groove`, `ridge`, `inset`, `outset`.

## borderLeftWidth property of Style element

dimension, "Border left width", default `medium`.

Choices: `thin`, `medium`, `thick`.

## borderRightColor property of Style element

color, "Border right color", default `black`.

Choices: `maroon`, `red`, `orange`, `yellow`, `olive`, `purple`, `fuchsia`, `white`, `lime`, `green`, `navy`, `blue`, `aqua`, `teal`, `black`, `silver`, `gray`.

## borderRightStyle property of Style element

choice (lineStyle), "Border right style", default `none`.

Choices: `none` (No Line Style), `solid`, `dotted`, `dashed`, `double`, `groove`, `ridge`, `inset`, `outset`.

## borderRightWidth property of Style element

dimension, "Border right width", default `medium`.

Choices: `thin`, `medium`, `thick`.

## borderTopColor property of Style element

color, "Border top color", default `black`.

Choices: `maroon`, `red`, `orange`, `yellow`, `olive`, `purple`, `fuchsia`, `white`, `lime`, `green`, `navy`, `blue`, `aqua`, `teal`, `black`, `silver`, `gray`.

## borderTopStyle property of Style element

choice (lineStyle), "Border top style", default `none`.

Choices: `none` (No Line Style), `solid`, `dotted`, `dashed`, `double`, `groove`, `ridge`, `inset`, `outset`.

## borderTopWidth property of Style element

dimension, "Border top width", default `medium`.

Choices: `thin`, `medium`, `thick`.

## color property of Style element

color, "Font color", default `black`.

Choices: `maroon`, `red`, `orange`, `yellow`, `olive`, `purple`, `fuchsia`, `white`, `lime`, `green`, `navy`, `blue`, `aqua`, `teal`, `black`, `silver`, `gray`.

## display property of Style element

choice (display), default `block`.

Choices: `block`, `inline`, `none` (No Display).

## fontFamily property of Style element

string, "Font family", default `serif`.

Choices: `serif`, `sans-serif` (Sans Serif), `cursive`, `fantasy`, `monospace`.

## fontSize property of Style element

dimension, "Font size", default `medium`.

Choices: `xx-small` (XX Small), `x-small` (X Small), `small`, `medium`, `large`, `x-large` (X Large), `xx-large` (XX Large), `larger`, `smaller`.

## fontStyle property of Style element

choice (fontStyle), "Font style", default `normal`.

Choices: `normal`, `italic`, `oblique`.

## fontVariant property of Style element

choice (fontVariant), "Font variant", default `normal`.

Choices: `normal`, `small-caps` (Small Caps).

## fontWeight property of Style element

choice (fontWeight), "Font weight", default `normal`.

Choices: `normal`, `bold`, `bolder`, `lighter`, `100`, `200`, `300`, `400`, `500`, `600`, `700`, `800`, `900`.

## letterSpacing property of Style element

dimension, "Letter spacing", default `normal`.

Choices: `normal`.

## lineHeight property of Style element

dimension, "Line height", default `normal`.

Choices: `normal`.

## marginBottom property of Style element

dimension, "Margin bottom", default `0pt`.

Choices: `auto`.

## marginLeft property of Style element

dimension, "Margin left", default `0pt`.

Choices: `auto`.

## marginRight property of Style element

dimension, "Margin right", default `0pt`.

Choices: `auto`.

## marginTop property of Style element

dimension, "Margin top", default `0pt`.

Choices: `auto`.

## numberAlign property of Style element

choice (textAlign), "Number alignment", default `None`.

Choices: `left`, `center`, `right`, `justify`.

## orphans property of Style element

integer, default `2`.

Choices: `inherit`.

## pageBreakAfter property of Style element

choice (pageBreakAfter), "Page break after", default `auto`.

Choices: `auto`, `always`, `avoid`, `always-excluding-last` (Always Excluding Last).

## pageBreakBefore property of Style element

choice (pageBreakBefore), "Page break before", default `auto`.

Choices: `auto`, `always`, `avoid`, `always-excluding-first` (Always Excluding First).

## pageBreakInside property of Style element

choice (pageBreakInside), "Page break inside", default `auto`.

Choices: `avoid`, `auto`.

## textAlign property of Style element

choice (textAlign), "Text alignment", default `None`.

Choices: `left`, `center`, `right`, `justify`.

## textLineThrough property of Style element

choice (textLineThrough), "Line-through", default `none`.

Choices: `none` (No Line Through Text), `line-through`.

## textOverline property of Style element

choice (textOverline), "Overline", default `none`.

Choices: `none` (No Line Over Text), `overline`.

## textTransform property of Style element

choice (transform), "Text transform", default `none`.

Choices: `capitalize`, `uppercase` (Upper Case), `lowercase` (Lower Case), `none` (No Transformation).

## textUnderline property of Style element

choice (textUnderline), "Underline", default `none`.

Choices: `none` (No Underline), `underline`.

## verticalAlign property of Style element

string, "Vertical alignment", default `None`.

Choices: `top`, `middle`, `bottom`.

## whiteSpace property of Style element

choice (whiteSpace), default `normal`.

Choices: `normal`, `pre` (Preformatted), `nowrap` (No Wrapping).

## widows property of Style element

integer, default `2`.

Choices: `inherit`.

## wordSpacing property of Style element

dimension, "Word spacing", default `normal`.

Choices: `normal`.

%% https://github.com/eclipse-birt/birt/blob/28532738bad61cee3c31ee1a57c2f3e1af958a16/docs/org.eclipse.birt.doc.isv/doc/rom/elements/Table.html

# Table element

A table presents the rows from a data set in a tabular arrangement. The columns property is optional and defines the columns. The header appears at the top of the table, and on each new page. The table can contain groups. The footer displays totals and appears at the bottom of the table. The detail appears for every row in the data set. A table can omit the data set. In this case, it displays a set of rows defined by its container. See the "Combining a List and a Table with a Single Data Set" section below for details.

## Properties of Table element

- `caption` (string, default `None`): Text to appear as a table caption in HTML.
- `captionID` (resourceKey, "Caption key", default `None`)
- `isSummaryTable` (boolean, "Is summary table", default `false`)
- `summary` (string, default `None`)

## Script events and methods of Table element

- `onCreate`: Script executed when the element is created in the Factory.
- `onPageBreak`
- `onPrepare`: It is for a script startup phase. No data binding yet. The design of an element can be changed here.
- `onRender`: Script executed when the element is prepared for rendering in the Presentation engine.

## Slots of Table element

- `header`: Rows to appear at the top of the table, and optionally at the top of each page.
- `groups`: Level breaks within the data. Each has its own header & footer.
- `detail`: Rows to display for each row in the data set.
- `footer`: Rows to appear at the bottom of the table.
- `columns`: A list of Column elements that describe the table columns.

## caption property of Table element

string, default `None`. Text to appear as a table caption in HTML.

This property provides text to appear as the table caption in HTML. The text can be localized. From the HTML 4.0 spec: When present, the CAPTION element's text should describe the nature of the table. ? Visual user agents allow sighted people to quickly grasp the structure of the table from the headings as well as the caption. A consequence of this is that captions will often be inadequate as a summary of the purpose and structure of the table from the perspective of people relying on non-visual user agents.

%% https://github.com/eclipse-birt/birt/blob/28532738bad61cee3c31ee1a57c2f3e1af958a16/docs/org.eclipse.birt.doc.isv/doc/rom/elements/TableGroup.html

# TableGroup element

A table is often divided into a number of groups. Groups provide a way of showing common headings for a group of related rows. Groups often have subtotals. For example, a sales report may show totals per sales rep and region. A group is defined by a group key. The key is a column from the query. If the group key is a time field then user often want to group on an interval such as month or quarter.

## Script events and methods of TableGroup element

- `onPageBreak`
- `onPrepare`: It is for a script startup phase. No data binding yet. The design of an element can be changed here.

## Slots of TableGroup element

- `header`: The header band for this group.
- `footer`: The footer rows for this group.

%% https://github.com/eclipse-birt/birt/blob/28532738bad61cee3c31ee1a57c2f3e1af958a16/docs/org.eclipse.birt.doc.isv/doc/rom/elements/TabularCube.html

# TabularCube element

Represents a derived element of Cube element. Cube is collection of dimensions and measures. This element specifies a dataSet to refer to an outside dataSet element.

## Properties of TabularCube element

- `dataSet` (DataSet Reference, "Data set", default `None`): The dataSet of this cube.
- `dimensionConditions` (List of DimensionCondition Structures, "Dimension conditions", default `None`): A list of DimensionConditions.
- `dimensions` (List of element s, default `None`): A list of dimensions of this cube.
- `measureGroups` (List of element s, "Measure groups", default `None`): Identifier of the slot that holds measure group list in cube element.

## dimensionConditions property of TabularCube element

List of DimensionCondition Structures, "Dimension conditions", default `None`. A list of DimensionConditions.

A list of DimensionConditions. This property specifies a list of joints with some hierarchies.

## measureGroups property of TabularCube element

List of element s, "Measure groups", default `None`. Identifier of the slot that holds measure group list in cube element.

Identifier of the slot that holds measure group list in cube element.

%% https://github.com/eclipse-birt/birt/blob/28532738bad61cee3c31ee1a57c2f3e1af958a16/docs/org.eclipse.birt.doc.isv/doc/rom/elements/TabularDimension.html

# TabularDimension element

Represents a derived element of Dimension element. TabularDimension contains a list of hierarchy elements and a foreign key.

## Properties of TabularDimension element

- `hierarchies` (List of element s, default `None`): Identifier of the slot that holds a list of Hierarchy elements.

## hierarchies property of TabularDimension element

List of element s, default `None`. Identifier of the slot that holds a list of Hierarchy elements.

Identifier of the slot that holds a list of Hierarchy elements.

%% https://github.com/eclipse-birt/birt/blob/28532738bad61cee3c31ee1a57c2f3e1af958a16/docs/org.eclipse.birt.doc.isv/doc/rom/elements/TabularHierarchy.html

# TabularHierarchy element

Represents a derived element of Hierarchy element. Hierarchy contains list of Level elements. Hierarchy also can define its own dataSet which can join with the outer dataSet defined on the cube by the foreign key defined on dimension.

## Properties of TabularHierarchy element

- `dataSet` (DataSet Reference, "Data set", default `None`): A dataSet of the tabular hierarchy element.
- `levels` (List of element s, default `None`): Identifier of the slot that holds all the level elements.
- `primaryKeys` (list, "Primary key", default `None`): A list of primary keys.

## dataSet property of TabularHierarchy element

DataSet Reference, "Data set", default `None`. A dataSet of the tabular hierarchy element.

A dataSet of the tabular hierarchy element. This property specifies the dataSet in cube element.

## primaryKeys property of TabularHierarchy element

list, "Primary key", default `None`. A list of primary keys.

A list of primary keys. This property refers a list of column name from the dataSets defined in this hierarchy.

%% https://github.com/eclipse-birt/birt/blob/28532738bad61cee3c31ee1a57c2f3e1af958a16/docs/org.eclipse.birt.doc.isv/doc/rom/elements/TabularLevel.html

# TabularLevel element

Represents a derived element of Level element. Level is the real element which defines the column expression from the dataSet.

## Properties of TabularLevel element

- `attributes` (List of LevelAttribute Structures, default `None`): A list of attributes defined for this level element.
- `columnName` (string, "Column name", default `None`): Refers a column name in the dataSet.
- `displayColumnName` (expression, "Display column name", default `None`): Defines the display column expression.

## attributes property of TabularLevel element

List of LevelAttribute Structures, default `None`. A list of attributes defined for this level element.

A list of attributes defined for this level element. Each attribute inside is a string which refers to a dataSet column name.

%% https://github.com/eclipse-birt/birt/blob/28532738bad61cee3c31ee1a57c2f3e1af958a16/docs/org.eclipse.birt.doc.isv/doc/rom/elements/TabularMeasure.html

# TabularMeasure element

Represents a derived element of Measure element. Measure is a quantity that you are interested in measures.

%% https://github.com/eclipse-birt/birt/blob/28532738bad61cee3c31ee1a57c2f3e1af958a16/docs/org.eclipse.birt.doc.isv/doc/rom/elements/TabularMeasureGroup.html

# TabularMeasureGroup element

Represents a derived element of TabularMeasureGroup. TabularMeasureGroup is a group for list of Measure elements. A measure group creates a visual grouping of measure elements. The developer controls the order that groups appear in the UI, and the order in which measure appear in the group. A runtime UI may choose to allow the user to expand & collapse measure groups independently.

## Properties of TabularMeasureGroup element

- `measures` (List of element s, default `None`): A list of TabularMeasures.

%% https://github.com/eclipse-birt/birt/blob/28532738bad61cee3c31ee1a57c2f3e1af958a16/docs/org.eclipse.birt.doc.isv/doc/rom/elements/TemplateDataSet.html

# TemplateDataSet element

A template data set is a place holder to generate a real data set element, its part of BIRT Template Support. User can create a template data set witproviding most properties and convert it into a template data set, it can be transformed into a real data set in later use.

%% https://github.com/eclipse-birt/birt/blob/28532738bad61cee3c31ee1a57c2f3e1af958a16/docs/org.eclipse.birt.doc.isv/doc/rom/elements/TemplateElement.html

# TemplateElement element

The base class for template elements. A template element is a place holder for a real report item or data set element. Application can create a template element for an existing data set or a report item, and later transform it to the real element/data set, do some required modifications and add it to a report.

## Properties of TemplateElement element

- `displayName` (string, "Display name", default `None`)
- `displayNameID` (resourceKey, "Display name ID", default `None`)
- `name` (name, default `None`): name of the template element
- `refTemplateParameter` (TemplateParameterDefinition Reference, "Reference template parameter", default `None`): Reference to the template element definition.

%% https://github.com/eclipse-birt/birt/blob/28532738bad61cee3c31ee1a57c2f3e1af958a16/docs/org.eclipse.birt.doc.isv/doc/rom/elements/TemplateParameterDefinition.html

# TemplateParameterDefinition element

Represents a template parameter definition element. A template parameter definition gives a definition of a template element. It can be referred by one template report item or one template data set. The template parameter definition has the following properties: A required and unique name for this template parameter definition. A type for this template parameter definition. It is a the enumeration of Table,Grid, Label, Text, ExtendedItem or other kind of report items and Dataset. A static description message that will be show to the client user.

## Properties of TemplateParameterDefinition element

- `allowedType` (choice (templateElementType), "Allowed type", default `None`): Name of the element type that is allowed in the definition.
- `description` (string, default `None`): Description for this template definition.
- `descriptionID` (resourceKey, "Description ID", default `None`): Resource key for the description text.
- `name` (name, default `None`): Unique name of the template definition.

## Slots of TemplateParameterDefinition element

- `default`: Slot that holds the default element of the TemplateParameterDefinition.

## allowedType property of TemplateParameterDefinition element

choice (templateElementType), "Allowed type", default `None`. Name of the element type that is allowed in the definition.

Name of the property that defines the allowed element type of this TemplateParameterDefinition. It is enumeration of Table,Grid, Label, Text, ExtendedItem, other kind of report items and Dataset.

Choices: `Table`, `FreeForm`, `Data`, `Grid`, `Image`, `Label`, `List`, `Text`, `ExtendedItem`, `TextData`, `DataSet`.

## description property of TemplateParameterDefinition element

string, default `None`. Description for this template definition.

Externalizable text giving a description for this template definition

%% https://github.com/eclipse-birt/birt/blob/28532738bad61cee3c31ee1a57c2f3e1af958a16/docs/org.eclipse.birt.doc.isv/doc/rom/elements/TemplateReportItem.html

# TemplateReportItem element

Represents a template report item, its a placeholder to generate a real report item.

## Properties of TemplateReportItem element

- `visibility` (List of HideRule Structures, default `None`)

%% https://github.com/eclipse-birt/birt/blob/28532738bad61cee3c31ee1a57c2f3e1af958a16/docs/org.eclipse.birt.doc.isv/doc/rom/elements/Text.html

# Text element

The text item allows the developer to provide the text as part of the report design. The text can be localized. Text can be in HTML or plain text format. HTML text can contain placeholders for data and expressions: something line the mail merge feature of a word processing program. "Mail merge" is feature in which a standard block of text contains "place holders" for data retrieved from a database. It is often used to create form letters, or to format specific blocks of text within a report. For example, a report can use the text item to display a single line with the US-style city/state/zip address line: row.city, row.state row.zipcode Which might appear as: South San Francisco, CA 94080 Another example is "mail-merge", i.e., to incorporate personalized data into a block of text. Mail-merge is especially powerful when combined with sections to create conditional paragraphs that further customize each letter. The Text item provides many powerful features: Ability to enter formatted text that contains markers for data fields, expressions, and so on. When run, the value of each field is concatenated with any static text to produce the final output. Control text formatting on a character-by-character basis within a single text control. For example, displaying one word in a paragraph in a different font and color from the rest. Automatically adjust element size based on content. A single text element can span multiple pages to accommodate large amounts of text. Specify formatting using embedded HTML. The text object is designed to allow continuous flow of text. Creating the same effect with a set of report items (such as labels and data items) has the well-known problems that the appearance varies depending on characteristics of the printer or display format. (Font widths & heights vary across presentation formats, making it difficult to align free-form labels and data items.) The user can combine a series of text elements, each in a separate section, to create conditional blocks of text. BIRT leverages HTML and other open standards for rendering. For the most part, formatting within a block of text is simply passed to the browser or other formatting engine for processing. A text item can be used to create report headings and other textual content. Using a text item is often easier than using a grid, free-form or other container. With text, the item contains text instead of rectangular report items. Text is placed onto lines. Lines grow and shrink depending on the size of their contents just as in Word or HTML. Text can be centered, or can be left or right justified. ROM provides control over line spacing, paragraph spacing and similar properties. For example:  Monthly Sales Summary For the month of: Date.monthName( params.MonthParam), Date.year( params.MonthParam) <\b> Displays a repo

## Properties of Text element

- `content` (literalString, default `None`): The text for the item.
- `contentID` (resourceKey, "Content key", default `None`): Resource key for the content.
- `contentType` (choice (textContentType), "Content type", default `auto`): The formatting within the text: HTML or plain text.
- `hasExpression` (boolean, "Has expression", default `true`)

## Script events and methods of Text element

- `onCreate`: Script executed when the element is created in the Factory.
- `onPageBreak`
- `onPrepare`: It is for a script startup phase. No data binding yet. The design of an element can be changed here.
- `onRender`: Script executed when the element is prepared for rendering in the Presentation engine.

## content property of Text element

literalString, default `None`. The text for the item.

The text for the item. See the contentType property for how to identify the text formatting. The text can be externalized.

## contentType property of Text element

choice (textContentType), "Content type", default `auto`. The formatting within the text: HTML or plain text.

The user can explicitly identify the format of the text using the Content Type property. Or, the user can set the property to "auto", (or omit the property) and BIRT will infer the format from the text itself. BIRT determines the text format by examining the first few characters of the string. If the first characters are "" (in either upper case or lower case), then the string is assumed to be HTML. Otherwise, the text is plain text. Any white space before these characters is ignored. That is, "" and " " are both taken to indicate that the text is formatted in HTML.

Choices: `auto`, `plain`, `html`.

%% https://github.com/eclipse-birt/birt/blob/28532738bad61cee3c31ee1a57c2f3e1af958a16/docs/org.eclipse.birt.doc.isv/doc/rom/elements/TextData.html

# TextData element

The text item allows the developer to provide the text as part of the report design. The multi-line data item displays blocks of text retrieved from the database, from a file, or from an expression. The text can be plain text, HTML. The format of the text can be fixed at design time, or can be dynamically selected at run time to match the format of the incoming text. See Also Text element

## Properties of TextData element

- `contentType` (choice (textDataContentType), "Content type", default `None`): The formatting within the text: HTML / plain text
- `hasExpression` (boolean, "Has expression", default `true`)
- `valueExpr` (expression, "Value expression", default `None`): An expression that provides the text

## Script events and methods of TextData element

- `onCreate`: Script executed when the element is created in the Factory.
- `onPageBreak`
- `onPrepare`: It is for a script startup phase. No data binding yet. The design of an element can be changed here.
- `onRender`: Script executed when the element is prepared for rendering in the Presentation engine.

## contentType property of TextData element

choice (textDataContentType), "Content type", default `None`. The formatting within the text: HTML / plain text

The user can explicitly identify the format of the text using the Content Type property. Or, the user can set the property to "auto", (or omit the property) and BIRT will infer the format from the text itself. BIRT determines the text format by examining the first few characters of the string. If the first characters are "" (in either upper case or lower case), then the string is assumed to be HTML. Otherwise, the text is plain text. Any white space before these characters is ignored. That is, "" and " " are both taken to indicate that the text is formatted in HTML.

Choices: `auto`, `plain`, `html`, `rtf`.

## valueExpr property of TextData element

expression, "Value expression", default `None`. An expression that provides the text

The value expression provides the text to display. The expression is most often simply a reference to a query column. But, it can also reference a report parameter, a formula, a special value, a file, or other data item.

%% https://github.com/eclipse-birt/birt/blob/28532738bad61cee3c31ee1a57c2f3e1af958a16/docs/org.eclipse.birt.doc.isv/doc/rom/elements/Theme.html

# Theme element

Theme is a container for a collection of Styles.A library can define a number of theme, themes in a library share "theme" namespace. When a report use a libary with themes, report can specify one theme. In that, all the styles within the theme is availble to the report, and the selectors within the theme is put in the search path for a style property.

## Properties of Theme element

- `cssStyleSheets` (List of IncludedCssStyleSheet Structures, "Css style sheets", default `None`)

## Slots of Theme element

- `styles`: A collection of styles within the theme.

%% https://github.com/eclipse-birt/birt/blob/28532738bad61cee3c31ee1a57c2f3e1af958a16/docs/org.eclipse.birt.doc.isv/doc/rom/elements/VariableElement.html

# VariableElement element

The variable can be defined in the report. There are two types of variable: report variable and page variable. Report variable means the variable is finalized at the end of report. Page variable means the variable is finalized for each page. The variable can be used in onPageStart/onPageEnd scripts.

## Properties of VariableElement element

- `name` (name, default `None`): The name for the variable.
- `type` (choice (variableType), default `None`): The type for the variable.. Choices: `report` (Report Variable), `page` (Page Variable)
- `value` (expression, default `None`): The value for the variable.

%% https://github.com/eclipse-birt/birt/blob/28532738bad61cee3c31ee1a57c2f3e1af958a16/docs/org.eclipse.birt.doc.isv/doc/rom/structs/Action.html

# Action structure

The Action structure defines a hyperlink. There are five major kinds of actions: Hyperlink: To an external web site, e-mail system, etc. Bookmark Link: To a location within this report as specified by a bookmark. Drill-though: To a location within another report as specified by a bookmark. The drill-though link can link to an existing report, or request to run a new report. It can optionally include: Parameters to pass when creating a new report. A location within the target report as specified by a search. A location within the target report as specified by a bookmark. The Hyperlink property returns a standard web-style link with "http:" or "mailto:" prefix. Expression hyperlinks can include special BIRT features (search and so on), but only as encoded into a URL. If the link wants to jump to a specific target within the document, encode that target within the URL as defined by target document type. (For example: http://foo.com/docs/myDoc.html#myTarget.) If the user provides a relative URL, it is assumed to be relative to the same web server that is being used to view the report. The exact semantics are implementation-specific in the open source release. In the commercial release, the URL is relative to the web server that hosts ActivePortal. A bookmark link simply identifies a bookmark identified within this report. Use the Bookmark property of a report item to create the target bookmark. Property Usage Property Link Type Hyperlink Bookmark Link Drill-through targetWindow X X hyperlink X bookmarkLink X drillThroughBookmarkLink X reportName X drillThroughParamBindings X drillThroughSearch X

## Properties of Action structure

- `formatType` (string, "Format Type", default `None`): Format of the target link.. Choices: `html`, `pdf`
- `linkType` (choice (actionLinkType), "Link type", default `hyperlink`): The kind of link: hyperlink, bookmark link or drill-though.
- `paramBindings` (List of ParamBinding Structures, "Parameter Bindings", default `None`): Optional list of parameter bindings for the target. Used when the hyperlink is used to run a report.
- `reportName` (string, "Report Name", default `None`): Name of the target report for a drill-through link.
- `search` (List of SearchKey Structures, "Search Keys", default `None`): An optional set of search criteria for the target report for a drill-though link.
- `targetBookmark` (expression, "Bookmark link", default `None`): Target bookmark defined within this same report, or another report for a drill-though link.
- `targetBookmarkType` (choice (actionBookmarkType), "Target Bookmark Type", default `None`). Choices: `bookmark`, `toc` (Table of Content)
- `targetFileType` (choice (actionTargetFileType), "Target File Type", default `None`). Choices: `report-design` (Report Design), `report-document` (Report Document)
- `targetWindow` (string, "Target", default `_blank`): The name of the target browser window for the link.
- `toolTip` (string, "Tool Tip", default `None`)
- `uri` (expression, "Location", default `None`): Expression that provides the web URL.

## linkType property of Action structure

choice (actionLinkType), "Link type", default `hyperlink`. The kind of link: hyperlink, bookmark link or drill-though.

This property identifies the kind of link. The link type determines which link properties to use as shown above. The default is a hyperlink. A drill-through is a link to another report. The report name is given as a relative or absolute name. If the name is relative, then the target document is on the same web (application) server as the current report. For example: report1: in the same virtual directory as this report.../report2: Up one virtual directory from this report.../summary/report3: In a sibling directory to this report. /reports/summary/report4: In an absolute location on this web server. The destination can be any type of report as supported by the web server interface that receives the link commands. If the destination is a BIRT design, the report will be run.

Choices: `none` (No Action Link Type), `hyperlink`, `drill-through` (Drill Through), `bookmark-link` (Bookmark Link).

## paramBindings property of Action structure

List of ParamBinding Structures, "Parameter Bindings", default `None`. Optional list of parameter bindings for the target. Used when the hyperlink is used to run a report.

Optional list of parameter bindings for the target. Used when the hyperlink is used to run a report. The bindings evaluate an expression within the current report, and bind that value to a report parameter in the target report. For example, if the current report is a list of customers, the report can include a hyperlink that runs a report that shows any open orders for that customer. In this case, the parameter bindings pass the customer ID to the target report.

## reportName property of Action structure

string, "Report Name", default `None`. Name of the target report for a drill-through link.

The name of a document on the same server as this report. Can include relative or absolute names. If the suffix is omitted, it is assumed to be 1) a BIRT document or 2) a BIRT design. If the report name is blank, then the no hyperlink is defined even if the link type is set to Drill-though.

## search property of Action structure

List of SearchKey Structures, "Search Keys", default `None`. An optional set of search criteria for the target report for a drill-though link.

Optional list of search criteria. The report is run (if needed) or an existing report is opened. Then, BIRT performs a search on the target report based on the search criteria entered here. For example, if the current report is a list of customers, the report can include a hyperlink that links to a report that shows open orders for all customer, then search for the customer's orders. In this case, the search criteria look for the customer's ID within the target report.

## targetBookmark property of Action structure

expression, "Bookmark link", default `None`. Target bookmark defined within this same report, or another report for a drill-though link.

The target bookmark within this report. If the link type is bookmark link then the value here must match a bookmark defined within the report. If the bookmark target is not defined, then the link will do nothing. If link type is drill-though link then the value here must match a bookmark defined within the target report. If the bookmark target is not defined, then the drill-though link will display the first page of the report.

## targetWindow property of Action structure

string, "Target", default `_blank`. The name of the target browser window for the link.

The name of the target browser window for the link. Used only for the Hyperlink and Drill-Through options, ignored for the Bookmark Link option. This property is optional.

Choices: `_blank` (Blank), `_self` (Self), `_parent` (Parent), `_top` (Top).

## uri property of Action structure

expression, "Location", default `None`. Expression that provides the web URL.

The expression that provides the actual link. This is a Web-style hyperlink and includes http:, mailto: and other URLs. Both relative and absolute URLs are allowed. The meaning of relative URL depends on the deployment environment. If the property is not set, then no link is defined, even if the link type is set to "Hyperlink."

%% https://github.com/eclipse-birt/birt/blob/28532738bad61cee3c31ee1a57c2f3e1af958a16/docs/org.eclipse.birt.doc.isv/doc/rom/structs/AggregationArgument.html

# AggregationArgument structure

A column binding can define with the aggregation. For example, one binding can aggregate on the specified table group or directly on a table.

## Properties of AggregationArgument structure

- `name` (string, "Argument Name", default `None`): Name of the argument.
- `value` (expression, "Argument Value", default `None`): Value of the argument.

%% https://github.com/eclipse-birt/birt/blob/28532738bad61cee3c31ee1a57c2f3e1af958a16/docs/org.eclipse.birt.doc.isv/doc/rom/structs/CachedMetaData.html

# CachedMetaData structure

Cached derived data attributes of a data set. The BIRT designer uses the cached information until the user initiates refresh and reconciles with the latest derived data attributes provided by the connected data source. This property is used during report design time only; its content is maintained by the BIRT designer tool.

## Properties of CachedMetaData structure

- `parameters` (List of DataSetParam Structures, default `None`): Provides the input parameters definition obtained from a data extension.
- `resultSet` (List of ResultSetColumn Structures, "Result set columns", default `None`): Provides the columns definition in the expected result set. Its definition is obtained from a data extension.

## parameters property of CachedMetaData structure

List of DataSetParam Structures, default `None`. Provides the input parameters definition obtained from a data extension.

Derived input and/or output parameters definition provided by the underlying data provider.

## resultSet property of CachedMetaData structure

List of ResultSetColumn Structures, "Result set columns", default `None`. Provides the columns definition in the expected result set. Its definition is obtained from a data extension.

Derived result set columns definition provided by the underlying data provider.

%% https://github.com/eclipse-birt/birt/blob/28532738bad61cee3c31ee1a57c2f3e1af958a16/docs/org.eclipse.birt.doc.isv/doc/rom/structs/ColumnHint.html

# ColumnHint structure

A column hint defines report-related data attributes about a retrieved column or a computed column.

## Properties of ColumnHint structure

- `alias` (string, default `None`): Provides an "alias" name to the column for use within the report.
- `analysis` (choice (analysisType), default `None`): Determines how the column is used when exporting the data to an OLAP cube.
- `columnName` (string, "Column Name", default `None`): The name of the result set column for which hints are defined.
- `displayName` (string, "Display Name", default `None`): The optional localizable display name for the column.
- `displayNameID` (resourceKey, "Display Name Resource Key", default `None`)
- `export` (choice (exportType), default `if-realized`): Determines how the column will be used when exporting data.. Choices: `none` (No Export Type), `if-realized` (If Realized), `always`
- `format` (string, default `None`): The format string used to format the column data when displaying the value in the search result UI.
- `helpText` (string, "Help Text", default `None`): The optional localizable descriptive text that explains the column to the end user.
- `helpTextID` (resourceKey, "Help Text Resource Key", default `None`)
- `onColumnLayout` (boolean, "On Column Layout", default `None`)
- `parentLevel` (string, "Parent Level", default `None`): Specifies the parent of the column when exporting the data to an OLAP cube.
- `searching` (choice (searchType), default `any`): Indicates how the column will be used when searching.. Choices: `any`, `indexed`, `none` (No Search Type)

## alias property of ColumnHint structure

string, default `None`. Provides an "alias" name to the column for use within the report.

Provides an "alias" name to the column for use within the report. Useful if the column names are awkward. Optional.

## analysis property of ColumnHint structure

choice (analysisType), default `None`. Determines how the column is used when exporting the data to an OLAP cube.

Determines how the column is used when exporting the data to an OLAP cube. OLAP cubes require that the columns be structured into dimension hierarchies. Such hierarchies are formed though a sequence of dimensions. The intersection of hierarchies has one or more numeric measures. Columns that are neither dimensions nor measures can be detail attributes associated with a dimension. Whether any given column is actually available for use with analysis depends on the Export property above.

Choices: `dimension`, `attribute`, `measure`.

## columnName property of ColumnHint structure

string, "Column Name", default `None`. The name of the result set column for which hints are defined.

This property keys the column hint to a column within the result set. The name is defined either by the data provider, a result set column definition, or a computed column definition.

## displayName property of ColumnHint structure

string, "Display Name", default `None`. The optional localizable display name for the column.

The name displayed to the end-user for the column. The display name can be localized. If the display name is omitted, the column name itself is displayed instead.

## format property of ColumnHint structure

string, default `None`. The format string used to format the column data when displaying the value in the search result UI.

An optional BIRT format string used to format the column data when displaying the value in the viewing UI, especially within the search results.

## helpText property of ColumnHint structure

string, "Help Text", default `None`. The optional localizable descriptive text that explains the column to the end user.

Additional pop-up help text associated with the column. This descriptive text can explain the purpose of the column to the end user. The help text can be localized.

## parentLevel property of ColumnHint structure

string, "Parent Level", default `None`. Specifies the parent of the column when exporting the data to an OLAP cube.

Used when a column's Analysis property is set to Dimension or Detail. For Dimensions, this property establishes the dimension hierarchy. Lower (more detailed) dimensions identify their parent (more general) dimensions. For details, this property identifies the dimension for which this column is a detail attribute.

%% https://github.com/eclipse-birt/birt/blob/28532738bad61cee3c31ee1a57c2f3e1af958a16/docs/org.eclipse.birt.doc.isv/doc/rom/structs/ComputedColumn.html

# ComputedColumn structure

A computed column is a user-defined column produced as an expression of other columns within the data set. It is not one of the columns retrieved directly from the underlying data provider.

## Properties of ComputedColumn structure

- `aggregateFunction` (string, "AggregateOn Function", default `None`)
- `aggregateOn` (list, "AggregateOn Expression", default `None`)
- `arguments` (List of AggregationArgument Structures, "AggregateOn Function Arguments", default `None`)
- `dataType` (choice (columnDataType), "Data Type", default `None`): Column data type property.. Choices: `integer`, `string`, `date-time` (Date Time), `decimal`, `float`, `boolean`, `date`, `time`, `blob`, `javaObject` (Java Object)
- `displayName` (string, "Column Display Name", default `None`)
- `displayNameID` (resourceKey, "Column Display Name ID", default `None`)
- `expression` (expression, default `None`): The BIRT expression that defines the value of the computed column.
- `filterExpr` (expression, "Filter Expression", default `None`)
- `name` (memberKey, "Column Name", default `None`): The name of the computed column.

## expression property of ComputedColumn structure

expression, default `None`. The BIRT expression that defines the value of the computed column.

The expression that gets evaluated and its resulting value assigned to the computed column.

## name property of ComputedColumn structure

memberKey, "Column Name", default `None`. The name of the computed column.

The name of the computed column and is required. The name must be unique within the result set.

%% https://github.com/eclipse-birt/birt/blob/28532738bad61cee3c31ee1a57c2f3e1af958a16/docs/org.eclipse.birt.doc.isv/doc/rom/structs/ConfigVar.html

# ConfigVar structure

A report can have deployment-specific dependencies. For example, report developers ofen use a test database during development, but target a production database once the report is deployed online. Or, an OEM company may use a different company name in report titiles for each of their customers. Experiences suggest that changing the report design to reflect these changes is both tedious and error-prone. We need a simple solution. Therefore, BIRT provides configuration variables. A configuration variable is simply a name/value pair very similar to an environment variable in Unix. Indeed, configuration variables include environment variables, along with BIRT-specific values.

## Properties of ConfigVar structure

- `name` (name, default `None`): Name of the variable.
- `value` (literalString, default `None`): Value of the configuration variable.

## name property of ConfigVar structure

name, default `None`. Name of the variable.

A configuration variable has a unique and required name, report use the name to references a configuration variable.

## value property of ConfigVar structure

literalString, default `None`. Value of the configuration variable.

Value of the configuration variable, report can override this value to provide a default value.

%% https://github.com/eclipse-birt/birt/blob/28532738bad61cee3c31ee1a57c2f3e1af958a16/docs/org.eclipse.birt.doc.isv/doc/rom/structs/CustomColor.html

# CustomColor structure

The developer can define a set of custom color names as part of the design. The developer can then reference these names within properties. Defining the colors in the palette helps the developer achieve a consistent look throughout the report, and allows colors to be refined by changing just one place. Every custom color has three parts: a display name, an internal name and an RGB value. The display name is what the developer sees. If the palette will be used by people in different countries, then the display name can be externalized and translated. The internal name identifies the color within the design and in the XML design file. The internal name cannot be localized. Finally, the RGB value gives the actual color.

## Properties of CustomColor structure

- `color` (string, default `None`): The RGB value of the color.
- `displayName` (string, "Display Name", default `None`): The user-visible, translatable name of the color
- `displayNameID` (resourceKey, "Display Name Key", default `None`)
- `name` (name, default `None`): The internal, non-translated name of the color.

## color property of CustomColor structure

string, default `None`. The RGB value of the color.

Defines the color. The color can be defined using any of the following formats: CSS absolute: rgb( R, G, B), with each value in decimal CSS relative: rgb( R%, G%, B%) HTML-style: #RRGGBB Java-style: 0xRRGGBB Decimal

## displayName property of CustomColor structure

string, "Display Name", default `None`. The user-visible, translatable name of the color

A custom color can contain a localizable display name. This is most useful for colors defined in a library and that will be used within the web report designer. If the design does not provide a display name, then the color name appears in the UI.

## name property of CustomColor structure

name, default `None`. The internal, non-translated name of the color.

Each color requires an internal name. This is the name used in a color property when referencing the custom color. Color names must be unique, and must be unique with respect to the 17 standard CSS color names.

%% https://github.com/eclipse-birt/birt/blob/28532738bad61cee3c31ee1a57c2f3e1af958a16/docs/org.eclipse.birt.doc.isv/doc/rom/structs/DataSetParam.html

# DataSetParam structure

The data set parameter definition element describes the parameters of the data set query. A parameter can be input only, output only, or both. See Also The Parameter Definitions section above for the rules to identify a parameter by name vs. position

## Properties of DataSetParam structure

- `allowNull` (boolean, "Allow Null", default `false`): Whether a null value is allowed for this parameter.
- `dataType` (choice (paramType), "Data Type", default `string`): The optional data type of the parameter.
- `defaultValue` (expression, "Default Value", default `None`): The BIRT expression that defines the default value of the input parameter.
- `isInput` (boolean, "Is Input Parameter", default `false`): Whether the parameter is of input mode.
- `isOptional` (boolean, "Is Optional", default `false`): Whether the report must provide a value for the input parameter.
- `isOutput` (boolean, "Is Output Parameter", default `false`): Whether the parameter is of output mode.
- `name` (string, default `None`): The name of the parameter.
- `nativeDataType` (integer, "Native data type code", default `None`)
- `position` (integer, default `None`): The 1-based position of the parameter, as defined by the underlying driver.

## allowNull property of DataSetParam structure

boolean, "Allow Null", default `false`. Whether a null value is allowed for this parameter.

If true, the parameter value can be null. If false, the value cannot be null.

## dataType property of DataSetParam structure

choice (paramType), "Data Type", default `string`. The optional data type of the parameter.

The optional data type of the parameter. Required only for data sets that require this information. Complex data set parameter data types, such as structure or table parameters of a query, are reserved for future releases, and are not listed in the Choices specification.

Choices: `string`, `float`, `decimal`, `dateTime` (Date Time), `boolean`, `integer`, `date`, `time`, `javaObject` (Java Object).

## defaultValue property of DataSetParam structure

expression, "Default Value", default `None`. The BIRT expression that defines the default value of the input parameter.

The expression that gets evaluated and its resulting value assigned as default value of the input parameter. The default value expression, if defined, is automatically bound to the parameter only if no explicit parameter binding is defined in the data set and its corresponding report parameter.

## isInput property of DataSetParam structure

boolean, "Is Input Parameter", default `false`. Whether the parameter is of input mode.

Indicates whether the parameter is of input mode. If true, this is an input parameter; if false, this is not an input parameter.

## isOptional property of DataSetParam structure

boolean, "Is Optional", default `false`. Whether the report must provide a value for the input parameter.

If false, the report must provide a value for the input parameter. If true, the value is optional. This property value is not relevant if the defaultValue property is defined with a value.

## isOutput property of DataSetParam structure

boolean, "Is Output Parameter", default `false`. Whether the parameter is of output mode.

Indicates whether the parameter is of output mode. If true, this is an output parameter; if false, this is not an output parameter.

## name property of DataSetParam structure

string, default `None`. The name of the parameter.

The name of the parameter. Required. Must be unique within a data set definition.

## position property of DataSetParam structure

integer, default `None`. The 1-based position of the parameter, as defined by the underlying driver.

The 1-based position of the parameter, as defined by the underlying driver. Required for data sets that identify input parameters by position instead of name. Ignored otherwise.

%% https://github.com/eclipse-birt/birt/blob/28532738bad61cee3c31ee1a57c2f3e1af958a16/docs/org.eclipse.birt.doc.isv/doc/rom/structs/DateFormatValue.html

# DateFormatValue structure

Provides a set of pre-defined date formatter, or user can define a customized formatter given a pattern.

## Properties of DateFormatValue structure

- `category` (choice (dateFormat), default `None`): Provides a list of pre-defined date formatter, Unformatted, General Date, Long Date, Medium Date,etc.
- `locale` (locale, default `None`): Locale of the formatter.
- `pattern` (string, default `None`): Pattern of the formatter.

## category property of DateFormatValue structure

choice (dateFormat), default `None`. Provides a list of pre-defined date formatter, Unformatted, General Date, Long Date, Medium Date,etc.

Allow user to choose from a list of pre-defined date formatter. Use a certain formatter to convert a "date" typed value using the given formatter.

Choices: `Unformatted`, `General Date`, `Long Date`, `Medium Date`, `Short Date`, `Custom`.

%% https://github.com/eclipse-birt/birt/blob/28532738bad61cee3c31ee1a57c2f3e1af958a16/docs/org.eclipse.birt.doc.isv/doc/rom/structs/DateTimeFormatValue.html

# DateTimeFormatValue structure

Provides a set of pre-defined date time formatter, or user can define a customized formatter given a pattern.

## Properties of DateTimeFormatValue structure

- `category` (choice (dateTimeFormat), default `None`): Provides a list of pre-defined datetime formatter, SHORT, LONG, MEDIUM, etc.
- `locale` (locale, default `None`)
- `pattern` (string, default `None`): Pattern of the formatter.

## category property of DateTimeFormatValue structure

choice (dateTimeFormat), default `None`. Provides a list of pre-defined datetime formatter, SHORT, LONG, MEDIUM, etc.

Allow user to choose from a list of pre-defined datetime formatter. Use a certain formatter to convert a "datetime" typed value using the given formatter.

Choices: `Unformatted`, `General Date`, `Long Date`, `Medium Date`, `Short Date`, `Long Time`, `Medium Time`, `Short Time`, `Custom`.

%% https://github.com/eclipse-birt/birt/blob/28532738bad61cee3c31ee1a57c2f3e1af958a16/docs/org.eclipse.birt.doc.isv/doc/rom/structs/DimensionCondition.html

# DimensionCondition structure

The dimension condition defines a condition to apply to a tabular cube element.

## Properties of DimensionCondition structure

- `hierarchy` (Hierarchy Reference, default `None`): The name of hierarchy element of which joint condition is defined for the dimension children.
- `joinConditions` (List of DimensionJoinCondition Structures, "Join Conditions", default `None`): Provides conditions for dimension elements in the hierarchy.

## hierarchy property of DimensionCondition structure

Hierarchy Reference, default `None`. The name of hierarchy element of which joint condition is defined for the dimension children.

This property gives the name of the tabular hierarchy to define some join condition for the dimension element in it. Required.

## joinConditions property of DimensionCondition structure

List of DimensionJoinCondition Structures, "Join Conditions", default `None`. Provides conditions for dimension elements in the hierarchy.

Provides a required list of condition for dimension elements in the tabular hierarchy. Required.

%% https://github.com/eclipse-birt/birt/blob/28532738bad61cee3c31ee1a57c2f3e1af958a16/docs/org.eclipse.birt.doc.isv/doc/rom/structs/DimensionJoinCondition.html

# DimensionJoinCondition structure

The dimension join condition defines a condition to make a join query for two dimension level elements.

## Properties of DimensionJoinCondition structure

- `cubeKey` (string, "Cube Key", default `None`): The name of key in tabular cube element.
- `hierarchyKey` (string, "Hierarchy Key", default `None`): The name of key in tabular hierarchy element.
- `level` (Level Reference, default `None`): Provides the name of the level element.

## cubeKey property of DimensionJoinCondition structure

string, "Cube Key", default `None`. The name of key in tabular cube element.

This property gives the column name in the tabular cube that wants to make join query and is considered as the key.

## hierarchyKey property of DimensionJoinCondition structure

string, "Hierarchy Key", default `None`. The name of key in tabular hierarchy element.

This property gives the column name in the tabular hierarchy that wants to make join query and is considered as the key.

## level property of DimensionJoinCondition structure

Level Reference, default `None`. Provides the name of the level element.

This property gives the name of the tabular level name that is in the hierarchy element and wants to make join query.

%% https://github.com/eclipse-birt/birt/blob/28532738bad61cee3c31ee1a57c2f3e1af958a16/docs/org.eclipse.birt.doc.isv/doc/rom/structs/EmbeddedImage.html

# EmbeddedImage structure

BIRT allows images to be embedded within the design file. This is most useful for reports created in an external application and submitted to a server for immediate, one-time execution. If report designs are created with the BIRT designer, and are saved on disk, the developer will probably find it easier to use external images referenced with a file name or URL.

## Properties of EmbeddedImage structure

- `data` (literalString, default `None`): The binary data for the image.
- `libReference` (structRef, "Library Reference", default `None`): Property that holds a reference to an embbeded image in a target library.
- `name` (memberKey, default `None`): Name of the embbed image.
- `type` (choice (imageType), default `None`): Format type of the image.

## data property of EmbeddedImage structure

literalString, default `None`. The binary data for the image.

This property contains the image itself as an array of bytes. Data is store in the XML design file using base-64 encoding.

## libReference property of EmbeddedImage structure

structRef, "Library Reference", default `None`. Property that holds a reference to an embbeded image in a target library.

When reuse an embedded image from a library, a local embbeded image is created which has a reference to the base image in the target library. That's very similar to element extends, which has a child-parent relationship

## name property of EmbeddedImage structure

memberKey, default `None`. Name of the embbed image.

Name is required for an embedded image, and it should be unique within all the embedded images.

## type property of EmbeddedImage structure

choice (imageType), default `None`. Format type of the image.

Defines the type of the image using MIME types. Many image formats provides a unique "Magic Number" at the first few bytes of the image raw data. However, this solution is not guaranteed to work for all images and all image formats. To avoid problems, the application should specify the image type whenever possible.

Choices: `image/bmp`, `image/gif`, `image/png`, `image/x-png`, `image/jpeg`, `image/ico`, `image/tiff`, `image/svg+xml`.

%% https://github.com/eclipse-birt/birt/blob/28532738bad61cee3c31ee1a57c2f3e1af958a16/docs/org.eclipse.birt.doc.isv/doc/rom/structs/ExtendedProperty.html

# ExtendedProperty structure

Stores a extended property mostly used for ODA properties.

## Properties of ExtendedProperty structure

- `name` (memberKey, default `None`): Name of the extended property.
- `value` (string, default `None`): Value of the extended property.

%% https://github.com/eclipse-birt/birt/blob/28532738bad61cee3c31ee1a57c2f3e1af958a16/docs/org.eclipse.birt.doc.isv/doc/rom/structs/FilterCondition.html

# FilterCondition structure

The filter criteria defines a filter to apply to a List, Table, Group or other element. Expressions are of the form "expression op value" or "expression op value 1, value 2". A special case is "expression is true" in which the expression itself is a Boolean expression. The simplest expression is comparison with a column in the data row: row.State = "CA" A slightly more complex comparison is to use a report parameter: row.State = params.StateParam Some conditions may require conditional logic: ( row.Balance < 0 || row.Status = "Suspended") is true Note that the "is true" is present just to say that the entire expression should, itself, be treated as a complete condition. Ranking expressions let the report choose only the most interesting rows: row.Balance Top 10 Which means to display the ten customers with the highest balances. When used with groups, a filter can refer to total computed over the group: Total.sum( row.InvoiceAmt) > 1000 The filter can also refer to totals computed over the entire data set, or a higher level group. To display only customers whose sales account for at least 5% of total sales: Total.sum( row.InvoiceAmt) >= Total.sum_overall( row.InvoiceAmt) * 0.05

## Properties of FilterCondition structure

- `dynamicFilterParameter` (string, "Dynamic Filter Parameter", default `None`)
- `expr` (expression, "Expression", default `None`): The name of a data row column or an aggregate expression.
- `extensionExprId` (string, "Extension Expression Id", default `None`)
- `extensionName` (string, "Extension Name", default `None`)
- `filterTarget` (choice (filterTarget), "Filter Target", default `DataSet`). Choices: `DataSet` (Data Set), `ResultSet` (Result Set), `OdaDataSet` (ODA Data Set)
- `isOptional` (boolean, "Is Optional", default `false`)
- `operator` (choice (filterOperator), default `eq`): The operator to apply to the expression.
- `pushDown` (boolean, "Push Down", default `false`)
- `value1` (list, "Value 1", default `None`): The first (or only) operand.
- `value2` (expression, "Value 2", default `None`): The second operator for between & not between operators.

## expr property of FilterCondition structure

expression, "Expression", default `None`. The name of a data row column or an aggregate expression.

The filter expression is the name of a data row column or an aggregate expression. A filter only makes sense when computed using a data row column. BIRT accepts a value such as 1 or "hello, world", but then the same filter criteria will be applied to every row. Such behavior may be useful when testing, but seldom in a production report.

## operator property of FilterCondition structure

choice (filterOperator), default `eq`. The operator to apply to the expression.

A filter criteria is of the form: expr op value1 (value2) The operator says how to test the expression. It can be a simple relational operator: expr = 10 Or one of the other operations shown above. The ranking operators (Top N, Bottom N, Top Percent and Bottom Percent) can include ties. For example, suppose we want the top three customers by sales. Suppose we have the following customers and sales: A, 100 B, 200 C, 300 D, 100 E, 50 F, 0 A top-3 ranking would include customers C, B, A and D because A and D both have the same sales amount.

Choices: `eq` (Equal to), `ne` (Not Equal to), `lt` (Less than), `le` (Less than or Equal), `ge` (Greater than or Equal), `gt` (Greater than), `between`, `not-between` (Not Between), `is-null` (Is Null), `is-not-null` (Is Not Null), `is-true` (Is True), `is-false` (Is False), `like`, `top-n` (Top n), `bottom-n` (Bottom n), `top-percent` (Top Percent), `bottom-percent` (Bottom Percent), `match`, `not-like` (Not Like), `not-match` (Not Match), `in`, `not-in` (Not In).

## value1 property of FilterCondition structure

list, "Value 1", default `None`. The first (or only) operand.

The value for simple conditions with the operators: <, <=, =, <>, >=, >, between, not between, like. Gives the "N" for the top N, Bottom N conditions. Gives the "percent" for the Top Percent and Bottom Percent conditions. The value1 property for a ranking operator must be constant with respect to the data set. For example, it can reference a report parameter, but not (normally) a column. The result is undefined when used with a value that varies within the data set. Operator Value 1 <, <=, =, <>, >=, > X is null, is not null between, not between X (lower bound) is true, is false like X (the regular expression) any top N, bottom N X (the n value) top percent, bottom percent X (the % value)

## value2 property of FilterCondition structure

expression, "Value 2", default `None`. The second operator for between & not between operators.

The value for conditions with the operators between and not between. Gives the upper value of the range. Operator Value 2 <, <=, =, <>, >=, > is null, is not null between, not between X (upper bound) is true, is false like any top N, bottom N top percent, bottom percent

%% https://github.com/eclipse-birt/birt/blob/28532738bad61cee3c31ee1a57c2f3e1af958a16/docs/org.eclipse.birt.doc.isv/doc/rom/structs/HideRule.html

# HideRule structure

The visibility rule says when a report item should be hidden. It can be hidden based on the output type, an expression, or both. For example, the browser control is normally hidden in all output formats except HTML. A past-due item might be hidden if the account is not past due. An item can be completely hidden (hidden in all formats), or hidden only in selected formats. An item hidden in all formats is never actually created in the Factory. An item hidden in selected formats is created, but will be omitted when rendered to the format for which it is hidden.

## Properties of HideRule structure

- `format` (string, default `all`): Identifies the format in which the element should be hidden.
- `valueExpr` (expression, "Expression", default `None`): A boolean expression that determines whether to hide the element or not.

## format property of HideRule structure

string, default `all`. Identifies the format in which the element should be hidden.

This property identifies the output format in which to hide the element. The element can be hidden in all output formats (using the "All" choice), or in a specific format. If the element is hidden in all formats, then it is not created in the Factory. Otherwise, is created, but is removed before rendering in the Presentation engine when converted to the target output format.

Choices: `all`, `viewer`, `pdf`, `reportlet`.

## valueExpr property of HideRule structure

expression, "Expression", default `None`. A boolean expression that determines whether to hide the element or not.

The boolean expression to evaluate. If the expression evaluates to true, then the element is hidden; Otherwise, the element is not hidden. Default to true if no expression is given.

%% https://github.com/eclipse-birt/birt/blob/28532738bad61cee3c31ee1a57c2f3e1af958a16/docs/org.eclipse.birt.doc.isv/doc/rom/structs/HighlightRule.html

# HighlightRule structure

A highlight rule gives a set of conditional style properties. The style is applied only if the rule fires.

## Properties of HighlightRule structure

- `backgroundColor` (color, "Background Color", default `None`). Choices: `maroon`, `red`, `orange`, `yellow`, `olive`, `purple`, `fuchsia`, `white`, `lime`, `green`, `navy`, `blue`, `aqua`, `teal`, `black`, `silver`, `gray`
- `bidiTextDirection` (choice (bidiDirection), "Text direction", default `None`). Choices: `ltr` (Left To Right), `rtl` (Right To Left)
- `borderBottomColor` (color, "Color", default `None`). Choices: `maroon`, `red`, `orange`, `yellow`, `olive`, `purple`, `fuchsia`, `white`, `lime`, `green`, `navy`, `blue`, `aqua`, `teal`, `black`, `silver`, `gray`
- `borderBottomStyle` (choice (lineStyle), "Style", default `None`). Choices: `none` (No Line Style), `solid`, `dotted`, `dashed`, `double`, `groove`, `ridge`, `inset`, `outset`
- `borderBottomWidth` (dimension, "Width", default `None`). Choices: `thin`, `medium`, `thick`
- `borderLeftColor` (color, "Color", default `None`). Choices: `maroon`, `red`, `orange`, `yellow`, `olive`, `purple`, `fuchsia`, `white`, `lime`, `green`, `navy`, `blue`, `aqua`, `teal`, `black`, `silver`, `gray`
- `borderLeftStyle` (choice (lineStyle), "Style", default `None`). Choices: `none` (No Line Style), `solid`, `dotted`, `dashed`, `double`, `groove`, `ridge`, `inset`, `outset`
- `borderLeftWidth` (dimension, "Width", default `None`). Choices: `thin`, `medium`, `thick`
- `borderRightColor` (color, "Color", default `None`). Choices: `maroon`, `red`, `orange`, `yellow`, `olive`, `purple`, `fuchsia`, `white`, `lime`, `green`, `navy`, `blue`, `aqua`, `teal`, `black`, `silver`, `gray`
- `borderRightStyle` (choice (lineStyle), "Style", default `None`). Choices: `none` (No Line Style), `solid`, `dotted`, `dashed`, `double`, `groove`, `ridge`, `inset`, `outset`
- `borderRightWidth` (dimension, "Width", default `None`). Choices: `thin`, `medium`, `thick`
- `borderTopColor` (color, "Color", default `None`). Choices: `maroon`, `red`, `orange`, `yellow`, `olive`, `purple`, `fuchsia`, `white`, `lime`, `green`, `navy`, `blue`, `aqua`, `teal`, `black`, `silver`, `gray`
- `borderTopStyle` (choice (lineStyle), "Style", default `None`). Choices: `none` (No Line Style), `solid`, `dotted`, `dashed`, `double`, `groove`, `ridge`, `inset`, `outset`
- `borderTopWidth` (dimension, "Width", default `None`). Choices: `thin`, `medium`, `thick`
- `color` (color, default `None`). Choices: `maroon`, `red`, `orange`, `yellow`, `olive`, `purple`, `fuchsia`, `white`, `lime`, `green`, `navy`, `blue`, `aqua`, `teal`, `black`, `silver`, `gray`
- `dateTimeFormat` (DateTimeFormatValue Structure, "Date Time Format", default `None`)
- `fontFamily` (string, "Font", default `None`). Choices: `serif`, `sans-serif` (Sans Serif), `cursive`, `fantasy`, `monospace`
- `fontSize` (dimension, "Font size", default `None`). Choices: `xx-small` (XX Small), `x-small` (X Small), `small`, `medium`, `large`, `x-large` (X Large), `xx-large` (XX Large), `larger`, `smaller`
- `fontStyle` (choice (fontStyle), "Font style", default `None`). Choices: `normal`, `italic`, `oblique`
- `fontVariant` (choice (fontVariant), "Font variant", default `None`). Choices: `normal`, `small-caps` (Small Caps)
- `fontWeight` (choice (fontWeight), "Font weight", default `None`). Choices: `normal`, `bold`, `bolder`, `lighter`, `100`, `200`, `300`, `400`, `500`, `600`, `700`, `800`, `900`
- `isDesignTime` (boolean, "Is Design Time", default `true`)
- `numberAlign` (choice (textAlign), "Number Alignment", default `None`). Choices: `left`, `center`, `right`, `justify`
- `numberFormat` (NumberFormatValue Structure, "Number Format", default `None`)
- `operator` (choice (mapOperator), default `eq`): The operator for a simple condition. Choices: `eq` (Equal to), `ne` (Not Equal to), `lt` (Less than), `le` (Less than or Equal), `ge` (Greater than or Equal), `gt` (Greater than), `between`, `not-between` (Not Between), `is-null` (Is Null), `is-not-null` (Is Not Null), `is-true` (Is True), `is-false` (Is False), `like`, `match`, `top-n` (Top n), `bottom-n` (Bottom n), `top-percent` (Top percent), `bottom-percent` (Bottom percent), `not-like` (Not Like), `not-match` (Not Match), `not-in` (Not In), `in`
- `stringFormat` (StringFormatValue Structure, "String Format", default `None`)
- `style` (Style Reference, default `None`)
- `testExpr` (expression, "TestExpression", default `None`): An expression used to apply a particular format style
- `textAlign` (choice (textAlign), "Text alignment", default `None`). Choices: `left`, `center`, `right`, `justify`
- `textIndent` (dimension, "Text indent", default `None`)
- `textLineThrough` (choice (textLineThrough), "Line-through", default `None`). Choices: `none` (No Line Through Text), `line-through`
- `textOverline` (choice (textOverline), "Overline", default `None`). Choices: `none` (No Line Over Text), `overline`
- `textTransform` (choice (transform), "Text transform", default `None`). Choices: `capitalize`, `uppercase` (Upper Case), `lowercase` (Lower Case), `none` (No Transformation)
- `textUnderline` (choice (textUnderline), "Underline", default `None`). Choices: `none` (No Underline), `underline`
- `value1` (list, "Value 1", default `None`): The value for simple conditions with the operators: <, <=, =, <>, >=, >, between, not between, like
- `value2` (expression, "Value 2", default `None`): The value for simple conditions with the operators: between, not between

%% https://github.com/eclipse-birt/birt/blob/28532738bad61cee3c31ee1a57c2f3e1af958a16/docs/org.eclipse.birt.doc.isv/doc/rom/structs/IncludeScript.html

# IncludeScript structure

Report design can include a number of script files. Location of the script files is stored using this structure. Each IncludeScript provides a file name value, it can either be an absolue path or a relative path(relates to the report file or the report base location).

## Properties of IncludeScript structure

- `fileName` (string, default `None`): Path of the script file.

## fileName property of IncludeScript structure

string, default `None`. Path of the script file.

Path of the script file. It can either be an absolute path or a relative path that relates to either the report file or the report base location.

%% https://github.com/eclipse-birt/birt/blob/28532738bad61cee3c31ee1a57c2f3e1af958a16/docs/org.eclipse.birt.doc.isv/doc/rom/structs/IncludedCssStyleSheet.html

# IncludedCssStyleSheet structure

The report design or a theme can use the CSS style sheet in 2 ways: 1. links to an external CSS. That is, the CSS styles sheet directly outputs in the preview html pages. 2. include a CSS file and parse CSS styles into BIRT style elements.

## Properties of IncludedCssStyleSheet structure

- `externalCssURI` (uri, "External CSS URI", default `None`): The external CSS file used in the output html.
- `fileName` (memberKey, "File name", default `None`): To include a set of CSS styles in the given file into the BIRT.

## externalCssURI property of IncludedCssStyleSheet structure

uri, "External CSS URI", default `None`. The external CSS file used in the output html.

The CSS styles are transparent to BIRT. This file name outputs in the generated html directly.

%% https://github.com/eclipse-birt/birt/blob/28532738bad61cee3c31ee1a57c2f3e1af958a16/docs/org.eclipse.birt.doc.isv/doc/rom/structs/IncludedDataMart.html

# IncludedDataMart structure

## Properties of IncludedDataMart structure

- `fileName` (string, "File Name", default `None`)
- `namespace` (string, default `None`)

%% https://github.com/eclipse-birt/birt/blob/28532738bad61cee3c31ee1a57c2f3e1af958a16/docs/org.eclipse.birt.doc.isv/doc/rom/structs/IncludedLibrary.html

# IncludedLibrary structure

Report design can include a number of libraries, library is a reusable component with a number of predefined elements or resources. Included library structure is used to supply a link to the library file and a namespace that is unique to each included libraries. Elements from the library is referenced using the library namespace. For example, report includes a library, file name is "/library1.rptlibrary"; namespace is "lib1". Report design references a table(t1) from the library using "lib1.t1"

## Properties of IncludedLibrary structure

- `fileName` (string, default `None`): File name of the library.
- `namespace` (string, default `None`): Namespace of the library.

## fileName property of IncludedLibrary structure

string, default `None`. File name of the library.

File name of the library that is included, it can either in absolute or relative path.

## namespace property of IncludedLibrary structure

string, default `None`. Namespace of the library.

Namespace is unique to each included library, elements or resources(image, dataset or datasource) inside a library is referenced using the namespace prefix.

%% https://github.com/eclipse-birt/birt/blob/28532738bad61cee3c31ee1a57c2f3e1af958a16/docs/org.eclipse.birt.doc.isv/doc/rom/structs/JoinCondition.html

# JoinCondition structure

User can define a joint data set which is a data set joined by several data sets on some join conditions, The join condition is whether two expressions,left expression and right expression, satisfy a relationship defined by the join operator which can be equality, less than or greater than. Left expression is an expression of fields from left dataset, right expression is an expression of fields from right dataset. For example, a condition can be: dataSet1 inner join dataSet2 on 2 * column1 = 3 * column2 "column1" is from the data set named "dataSet1", "coloumn2" is from "dataSet2". This condition is defined by JoinCondition with following members: joinType = inner join joinOperator = eq leftDataSet = "dataSet1" rightDataSet = "dataSet2" leftExpression = "2 * column1" rightExpression = "3 * column2"

## Properties of JoinCondition structure

- `joinOperator` (choice (joinOperator), "Join operator", default `eq`): The comparator of the condition.
- `joinType` (choice (joinType), "Join type", default `inner`): The join type.. Choices: `inner` (Inner Join), `left-out` (Left Out Join), `right-out` (Right Out Join), `full-out` (Full Out Join)
- `leftDataSet` (string, "Left data set", default `None`): The name of left data set of the condition.
- `leftExpression` (expression, "Left expression", default `None`): The left expression of the condition.
- `rightDataSet` (string, "Right data set", default `None`): The name of right data set of the condition.
- `rightExpression` (expression, "Right expression", default `None`): The right expression of the condition.

## joinOperator property of JoinCondition structure

choice (joinOperator), "Join operator", default `eq`. The comparator of the condition.

The comparator of the condition: equals, less than or greater than.

Choices: `eq` (Equals).

%% https://github.com/eclipse-birt/birt/blob/28532738bad61cee3c31ee1a57c2f3e1af958a16/docs/org.eclipse.birt.doc.isv/doc/rom/structs/LevelAttribute.html

# LevelAttribute structure

If a level element is defined as 'dynamic' by setting property 'levelType', you can add level attributes applied to it to filter some query result.

## Properties of LevelAttribute structure

- `dataType` (choice (columnDataType), "Data Type", default `string`): Data type of the attribute.
- `name` (string, default `None`): Name of the attribute.

## dataType property of LevelAttribute structure

choice (columnDataType), "Data Type", default `string`. Data type of the attribute.

This property gives out the data type of the level attribute. If you don't set the value, string is read as the default.

Choices: `integer`, `string`, `date-time` (Date Time), `decimal`, `float`, `boolean`, `date`, `time`, `blob`, `javaObject` (Java Object).

## name property of LevelAttribute structure

string, default `None`. Name of the attribute.

This property gives out the name of the level attribute. A level attribute has a unique and required name.

%% https://github.com/eclipse-birt/birt/blob/28532738bad61cee3c31ee1a57c2f3e1af958a16/docs/org.eclipse.birt.doc.isv/doc/rom/structs/MapRule.html

# MapRule structure

A map rule is part of the map rules. Each map rule contains a condition that matches the value, and a value to display when the rule "triggers." For example, a set of map rules for a "gender" database column may map the values null, M, F into the display values "No data", "Male" and "Female".

## Properties of MapRule structure

- `display` (string, default `None`): The value to display when the map rule "triggers."
- `displayID` (resourceKey, default `None`): Resource key for the display value.
- `isDesignTime` (boolean, "Is Design Time", default `true`)
- `operator` (choice (mapOperator), default `eq`): The operator for a simple condition. Choices: `eq` (Equal to), `ne` (Not Equal to), `lt` (Less than), `le` (Less than or Equal), `ge` (Greater than or Equal), `gt` (Greater than), `between`, `not-between` (Not Between), `is-null` (Is Null), `is-not-null` (Is Not Null), `is-true` (Is True), `is-false` (Is False), `like`, `match`, `top-n` (Top n), `bottom-n` (Bottom n), `top-percent` (Top percent), `bottom-percent` (Bottom percent), `not-like` (Not Like), `not-match` (Not Match), `not-in` (Not In), `in`
- `testExpr` (expression, "TestExpression", default `None`): An expression used to map internal values to display values
- `value1` (list, default `None`): The value for simple conditions with the operators: <, <=, =, <>, >=, >, between, not between, like
- `value2` (expression, default `None`): The value for simple conditions with the operators: between, not between

## display property of MapRule structure

string, default `None`. The value to display when the map rule "triggers."

The display value appears when the map rule triggers. The value is a string and is not further formatted

%% https://github.com/eclipse-birt/birt/blob/28532738bad61cee3c31ee1a57c2f3e1af958a16/docs/org.eclipse.birt.doc.isv/doc/rom/structs/NumberFormatValue.html

# NumberFormatValue structure

Provides a set of pre-defined number formatter, or user can define a customized formatter given a pattern.

## Properties of NumberFormatValue structure

- `category` (choice (numberFormat), default `None`): Provides a list of pre-defined number formatter, General Number, Currency, Fixed, etc.
- `locale` (locale, default `None`)
- `pattern` (string, default `None`): Pattern of the number formatter.

## category property of NumberFormatValue structure

choice (numberFormat), default `None`. Provides a list of pre-defined number formatter, General Number, Currency, Fixed, etc.

Allow user to choose from a list of pre-defined number formatter. Use a certain formatter to convert a "number" typed value using the given formatter.

Choices: `Unformatted`, `General Number`, `Currency`, `Fixed`, `Percent`, `Scientific`, `Standard`, `Custom`.

%% https://github.com/eclipse-birt/birt/blob/28532738bad61cee3c31ee1a57c2f3e1af958a16/docs/org.eclipse.birt.doc.isv/doc/rom/structs/OdaDataSetParam.html

# OdaDataSetParam structure

The data set parameter definition element describes the parameters of the data set query. A parameter can be input only, output only, or both. See Also The Parameter Definitions section above for the rules to identify a parameter by name vs. position

## Properties of OdaDataSetParam structure

- `allowNull` (boolean, "Allow Null", default `false`): Whether a null value is allowed for this parameter.
- `dataType` (choice (paramType), "Data Type", default `string`): The optional data type of the parameter.
- `defaultValue` (expression, "Default Value", default `None`): The BIRT expression that defines the default value of the input parameter.
- `isInput` (boolean, "Is Input", default `false`): Whether the parameter is of input mode.
- `isOptional` (boolean, "Is Optional", default `false`): Whether the report must provide a value for the input parameter.
- `isOutput` (boolean, "Is Output", default `false`): Whether the parameter is of output mode.
- `name` (string, default `None`): The name of the parameter.
- `nativeDataType` (integer, "Native Data Type Code", default `None`): The data type know to an ODA user.
- `nativeName` (literalString, "Native Name", default `None`): The name known to an ODA user.
- `paramName` (string, "Parameter Name", default `None`): The name of the report parameter that the parameter refers to.
- `position` (integer, default `None`): The 1-based position of the parameter, as defined by the underlying driver.

## allowNull property of OdaDataSetParam structure

boolean, "Allow Null", default `false`. Whether a null value is allowed for this parameter.

If true, the parameter value can be null. If false, the value cannot be null.

## dataType property of OdaDataSetParam structure

choice (paramType), "Data Type", default `string`. The optional data type of the parameter.

The optional data type of the parameter. Required only for data sets that require this information. Complex data set parameter data types, such as structure or table parameters of a query, are reserved for future releases, and are not listed in the Choices specification.

Choices: `string`, `float`, `decimal`, `dateTime` (Date Time), `boolean`, `integer`, `date`, `time`, `javaObject` (Java Object).

## defaultValue property of OdaDataSetParam structure

expression, "Default Value", default `None`. The BIRT expression that defines the default value of the input parameter.

The expression that gets evaluated and its resulting value assigned as default value of the input parameter. The default value expression, if defined, is automatically bound to the parameter only if no explicit parameter binding is defined in the data set and its corresponding report parameter.

## isInput property of OdaDataSetParam structure

boolean, "Is Input", default `false`. Whether the parameter is of input mode.

Indicates whether the parameter is of input mode. If true, this is an input parameter; if false, this is not an input parameter.

## isOptional property of OdaDataSetParam structure

boolean, "Is Optional", default `false`. Whether the report must provide a value for the input parameter.

If false, the report must provide a value for the input parameter. If true, the value is optional. This property value is not relevant if the defaultValue property is defined with a value.

## isOutput property of OdaDataSetParam structure

boolean, "Is Output", default `false`. Whether the parameter is of output mode.

Indicates whether the parameter is of output mode. If true, this is an output parameter; if false, this is not an output parameter.

## name property of OdaDataSetParam structure

string, default `None`. The name of the parameter.

The name of the parameter. Required. Must be unique within a data set definition.

## nativeDataType property of OdaDataSetParam structure

integer, "Native Data Type Code", default `None`. The data type know to an ODA user.

This is the data type known to an ODA custom designer and runtime driver, and is provided by a custom ODA designer in an oda.design.ParameterDefinition.

## nativeName property of OdaDataSetParam structure

literalString, "Native Name", default `None`. The name known to an ODA user.

This is the name known to an ODA custom designer and runtime driver, and is provided by a custom ODA designer in an oda.design.ParameterDefinition.

## paramName property of OdaDataSetParam structure

string, "Parameter Name", default `None`. The name of the report parameter that the parameter refers to.

The parameter can explicitly link to a report parameter. Once this explicit link is applied, the defaultValue is then ignored and overriden by the defaultValue in the linked report parameter.

## position property of OdaDataSetParam structure

integer, default `None`. The 1-based position of the parameter, as defined by the underlying driver.

The 1-based position of the parameter, as defined by the underlying driver. Required for data sets that identify input parameters by position instead of name. Ignored otherwise.

%% https://github.com/eclipse-birt/birt/blob/28532738bad61cee3c31ee1a57c2f3e1af958a16/docs/org.eclipse.birt.doc.isv/doc/rom/structs/OdaDesignerState.html

# OdaDesignerState structure

The oda designer state definition describes the state of oda data designer. Each BIRT ODA data source/data set can link with a corresponding Open Data Access (ODA) data source/data set. And this definition to save states of Open Data Access (ODA) data source/data set.

## Properties of OdaDesignerState structure

- `stateContentAsBlob` (literalString, "State content as Blob", default `None`): The designer content saved as a binary array.
- `stateContentAsString` (string, "State content as string", default `None`): The designer content saved as a string.
- `version` (string, default `None`): The version of the oda data designer.

## version property of OdaDesignerState structure

string, default `None`. The version of the oda data designer.

The version of ODA designer. The state content should be consistent with the version.

%% https://github.com/eclipse-birt/birt/blob/28532738bad61cee3c31ee1a57c2f3e1af958a16/docs/org.eclipse.birt.doc.isv/doc/rom/structs/OdaLevelAttribute.html

# OdaLevelAttribute structure

If an ODA level element is defined as 'dynamic' by setting property 'levelType', you can add level attributes applied to it to filter some query result.

## Properties of OdaLevelAttribute structure

- `dataType` (choice (columnDataType), "Data Type", default `string`): Data type of the attribute.
- `name` (string, default `None`): Name of the attribute.
- `nativeDataType` (integer, "Native Data Type Code", default `None`): The native data type code of the attribute.
- `nativeName` (string, "Native Name", default `None`): The native name of the attribute.

## dataType property of OdaLevelAttribute structure

choice (columnDataType), "Data Type", default `string`. Data type of the attribute.

This property gives out the data type of the ODA level attribute. If you don't set the value, string is read as the default.

Choices: `integer`, `string`, `date-time` (Date Time), `decimal`, `float`, `boolean`, `date`, `time`, `blob`, `javaObject` (Java Object).

## name property of OdaLevelAttribute structure

string, default `None`. Name of the attribute.

This property gives out the name of the ODA level attribute. A level attribute has a unique and required name.

%% https://github.com/eclipse-birt/birt/blob/28532738bad61cee3c31ee1a57c2f3e1af958a16/docs/org.eclipse.birt.doc.isv/doc/rom/structs/OdaResultSetColumn.html

# OdaResultSetColumn structure

The column definition element describes a column within a result set.

## Properties of OdaResultSetColumn structure

- `dataType` (choice (columnDataType), "Data Type", default `string`): The optional data type of the column.
- `name` (string, default `None`): The name of the column.
- `nativeDataType` (integer, "Native Data Type Code", default `None`): The data type know to an ODA user.
- `nativeName` (literalString, "Native Name", default `None`): The name known to an ODA user.
- `position` (integer, default `None`): The 1-based position of the column, as defined by the driver of underlying data provider.

## dataType property of OdaResultSetColumn structure

choice (columnDataType), "Data Type", default `string`. The optional data type of the column.

The optional data type. Required only for data sets that require this information.

Choices: `integer`, `string`, `date-time` (Date Time), `decimal`, `float`, `boolean`, `date`, `time`, `blob`, `javaObject` (Java Object).

## name property of OdaResultSetColumn structure

string, default `None`. The name of the column.

The name of a result set column. Required. This is the column name referenced by report elements.

## nativeDataType property of OdaResultSetColumn structure

integer, "Native Data Type Code", default `None`. The data type know to an ODA user.

This is the data type known to an ODA custom designer and runtime driver, and is provided by a custom ODA designer.

## nativeName property of OdaResultSetColumn structure

literalString, "Native Name", default `None`. The name known to an ODA user.

This is the name known to an ODA custom designer and runtime driver, and is provided by a custom ODA designer.

## position property of OdaResultSetColumn structure

integer, default `None`. The 1-based position of the column, as defined by the driver of underlying data provider.

The optional 1-based position of the column, as defined by the driver of underlying data provider. Required for data sets that identify columns by position instead of name; ignored otherwise.

%% https://github.com/eclipse-birt/birt/blob/28532738bad61cee3c31ee1a57c2f3e1af958a16/docs/org.eclipse.birt.doc.isv/doc/rom/structs/ParamBinding.html

# ParamBinding structure

The bindings allow a report item to pass data into its data set. For example, a report design may have a customer query from a personal database. For each customer, it wants to create a table of open orders from a sales database. The bindings allow the inner table item to pass values into the input parameters of the inner data set. A data set parameter binding element that binds a data set input parameter to a BIRT expression. See the Binding Input Parameters section in this document for how a data set parameter binding is applied in relationship with report parameter binding. See Also Report Item bindings Property

## Properties of ParamBinding structure

- `expression` (expression, default `None`): An expression used to compute the value of the parameter.
- `paramName` (name, "Parameter Name", default `None`): The name of an input parameter in the data set.

## expression property of ParamBinding structure

expression, default `None`. An expression used to compute the value of the parameter.

Provides the value to bind to the input parameter. The expression executes in Factory context. The value of the expression must be legal for the associated input parameter, or a runtime error may occur. If the expression refers to a data row, the row is that of the outer report item (if any). No data row is available yet for this report item (because the data set has not yet been opened.)

## paramName property of ParamBinding structure

name, "Parameter Name", default `None`. The name of an input parameter in the data set.

This property identifies an input parameter within a data set or included report. The name must match a parameter defined in the data set or nested report. The reference name of a data set input parameter and is required. Each data set parameter must have at most one binding expression defined within the paramBindings property of a data set.

%% https://github.com/eclipse-birt/birt/blob/28532738bad61cee3c31ee1a57c2f3e1af958a16/docs/org.eclipse.birt.doc.isv/doc/rom/structs/ParameterFormatValue.html

# ParameterFormatValue structure

Provides a set of pre-defined parameter formatter, or user can define a customized formatter given a pattern.

## Properties of ParameterFormatValue structure

- `category` (string, default `None`): Provides the format category.
- `locale` (locale, default `None`)
- `pattern` (string, default `None`): Pattern of the formatter.

%% https://github.com/eclipse-birt/birt/blob/28532738bad61cee3c31ee1a57c2f3e1af958a16/docs/org.eclipse.birt.doc.isv/doc/rom/structs/PropertyBinding.html

# PropertyBinding structure

Use the property binding structure to bind a value expression to a given property, so that user can override a property value at runtime.

## Properties of PropertyBinding structure

- `id` (number, "Element id", default `None`): id of the element which defines the property.
- `name` (name, default `None`): Name of the binding property.
- `value` (expression, default `None`): Overriden value expression

## id property of PropertyBinding structure

number, "Element id", default `None`. id of the element which defines the property.

Each element has a unique "id" attribute. User defines a property binding for a property on an element. ID is used to specify the element.

## name property of PropertyBinding structure

name, default `None`. Name of the binding property.

Name of the property that user want to define a property binding, the property should be defined on the element.

## value property of PropertyBinding structure

expression, default `None`. Overriden value expression

Value expression, user can link the value to a parameter, so that the property value can be changed at runtime.

%% https://github.com/eclipse-birt/birt/blob/28532738bad61cee3c31ee1a57c2f3e1af958a16/docs/org.eclipse.birt.doc.isv/doc/rom/structs/PropertyMask.html

# PropertyMask structure

A property mask says how to hide or lock a property. Applies to any kind of property: ROM-defined, user-defined, or extension-defined. The mask is used when creating a reusable component, it allows the developer to hide properties that the consumer does not need or should not change. The mask is not meant to be a security rule; it is instead designed to help a component designer customize the property sheet UI. Because of this, a mask on a derived element can hide a mask on a base element: element A can lock a property. Element B can derive from A and unlock the property.

## Properties of PropertyMask structure

- `mask` (choice (propertyMaskType), default `hide`): The action to take for the property.. Choices: `change`, `lock`, `hide`
- `name` (string, default `None`): The name of a property.

## name property of PropertyMask structure

string, default `None`. The name of a property.

The name of the property to mask. The name must match an existing property.

%% https://github.com/eclipse-birt/birt/blob/28532738bad61cee3c31ee1a57c2f3e1af958a16/docs/org.eclipse.birt.doc.isv/doc/rom/structs/ResultSetColumn.html

# ResultSetColumn structure

The column definition element describes a column within a result set.

## Properties of ResultSetColumn structure

- `dataType` (choice (columnDataType), "Data Type", default `string`): The optional data type of the column.
- `name` (string, default `None`): The name of the column.
- `nativeDataType` (integer, "Native data type code", default `None`)
- `position` (integer, default `None`): The 1-based position of the column, as defined by the driver of underlying data provider.

## dataType property of ResultSetColumn structure

choice (columnDataType), "Data Type", default `string`. The optional data type of the column.

The optional data type. Required only for data sets that require this information.

Choices: `integer`, `string`, `date-time` (Date Time), `decimal`, `float`, `boolean`, `date`, `time`, `blob`, `javaObject` (Java Object).

## name property of ResultSetColumn structure

string, default `None`. The name of the column.

The name of a result set column. Required. This is the column name referenced by report elements.

## position property of ResultSetColumn structure

integer, default `None`. The 1-based position of the column, as defined by the driver of underlying data provider.

The optional 1-based position of the column, as defined by the driver of underlying data provider. Required for data sets that identify columns by position instead of name; ignored otherwise.

%% https://github.com/eclipse-birt/birt/blob/28532738bad61cee3c31ee1a57c2f3e1af958a16/docs/org.eclipse.birt.doc.isv/doc/rom/structs/Rule.html

# Rule structure

Represents one rule.

## Properties of Rule structure

- `displayExpre` (expression, "Display Expression", default `None`): Represents the display value of the rule.
- `ruleExpre` (expression, "Rule Expression", default `None`): Represents the static value of the rule.

%% https://github.com/eclipse-birt/birt/blob/28532738bad61cee3c31ee1a57c2f3e1af958a16/docs/org.eclipse.birt.doc.isv/doc/rom/structs/ScriptLib.html

# ScriptLib structure

Report design can use scripts. Location of the possible classes files that may be used by scripts. Each ScriptLib provides a file name value, it can either be an absolue path or a relative path(relates to the report file or the report base location).

## Properties of ScriptLib structure

- `name` (memberKey, "Name of script lib", default `None`): Path of the classes files.

## name property of ScriptLib structure

memberKey, "Name of script lib", default `None`. Path of the classes files.

Path of the class file. It can either be an absolute path or a relative path that relates to either the report file or the report base location.

%% https://github.com/eclipse-birt/birt/blob/28532738bad61cee3c31ee1a57c2f3e1af958a16/docs/org.eclipse.birt.doc.isv/doc/rom/structs/SearchKey.html

# SearchKey structure

This element binds a data value in the report to a parameter to pass along with a request to view another document. Parameters are bound exactly. That is: ParameterName = Expression ParameterName < Expression And so on.

## Properties of SearchKey structure

- `expression` (expression, default `None`): The value for which to search.

%% https://github.com/eclipse-birt/birt/blob/28532738bad61cee3c31ee1a57c2f3e1af958a16/docs/org.eclipse.birt.doc.isv/doc/rom/structs/SelectionChoice.html

# SelectionChoice structure

A static selection list defines a set of property choice values. Each choice provides two values: an internal value and a display value. For example, the display values might be "Residential", "Commercial", and "Government" while the corresponding parameter values are "R", "C", and "G". Display values can be localized.

## Properties of SelectionChoice structure

- `label` (string, default `None`): An externalizable label for the choice.
- `labelID` (string, "Label Resource Key", default `None`)
- `value` (literalString, default `None`): The parameter value for this choice.

## label property of SelectionChoice structure

string, default `None`. An externalizable label for the choice.

An externalizable label for the choice. If omitted, then the internal value is shown as the label.

## value property of SelectionChoice structure

literalString, default `None`. The parameter value for this choice.

The parameter value for this choice. This is the value passed to the report when the user selects this choice. The value must agree with the parameter data type. The value cannot be localized.

%% https://github.com/eclipse-birt/birt/blob/28532738bad61cee3c31ee1a57c2f3e1af958a16/docs/org.eclipse.birt.doc.isv/doc/rom/structs/SortHint.html

# SortHint structure

Supports row ordering. Its properties can be mapped to ODA corresponding values.

## Properties of SortHint structure

- `columnName` (string, "Column Name", default `None`): Name of the result set column for which hints are defined.
- `direction` (choice (sortDirection), "Sort Direction", default `asc`): The sort direction of this result set column.. Choices: `asc` (Ascending), `desc` (Descending)
- `isOptional` (boolean, "Optional", default `false`): Indicates whether this sort key can be excluded at runtime.
- `nullValueOrdering` (choice (nullValueOrderingType), "Null Value Ordering", default `unknown`): The ordering of null vs. non-null values in the sort order.. Choices: `unknown`, `nullIsFirst`, `nullIsLast`
- `position` (integer, "Column Position", default `None`): The 1-based index position of a result set column.

## columnName property of SortHint structure

string, "Column Name", default `None`. Name of the result set column for which hints are defined.

Name of the result set column for which hints are defined. If a column can only be identified by position, the name may be empty.

%% https://github.com/eclipse-birt/birt/blob/28532738bad61cee3c31ee1a57c2f3e1af958a16/docs/org.eclipse.birt.doc.isv/doc/rom/structs/SortKey.html

# SortKey structure

Report sorting and group sorting is defined as a series of column, sort direction pairs. Each pair is a Sort Criteria structure.

## Properties of SortKey structure

- `direction` (choice (sortDirection), "Sort Direction", default `asc`): The sort direction: Ascending (the default) or Descending.. Choices: `asc` (Ascending), `desc` (Descending)
- `key` (expression, "Sort Key", default `None`): An expression that gives the sort key on which to sort.
- `locale` (locale, "Sort Locale", default `None`)
- `strength` (integer, "Sort Strength", default `-1`)

## key property of SortKey structure

expression, "Sort Key", default `None`. An expression that gives the sort key on which to sort.

An expression that gives the sort key on which to sort. The simplest case is the name of a column. The expression can also be an expression that includes columns. When used for a group, the expression can contain an aggregate computed over the group. Expressions that include only a column name are candidates for "pushing" into the data set. However, sort keys that are expressions must be evaluated within BIRT, and so the sorting itself must occur within BIRT.

%% https://github.com/eclipse-birt/birt/blob/28532738bad61cee3c31ee1a57c2f3e1af958a16/docs/org.eclipse.birt.doc.isv/doc/rom/structs/StringFormatValue.html

# StringFormatValue structure

Provides a set of pre-defined string formatter, or user can define a customized formatter given a pattern.

## Properties of StringFormatValue structure

- `category` (choice (stringFormat), default `None`): Provides a list of pre-defined string formatter, upper, lower, zipCode, etc.
- `locale` (locale, default `None`)
- `pattern` (string, default `None`): Pattern of the formatter.

## category property of StringFormatValue structure

choice (stringFormat), default `None`. Provides a list of pre-defined string formatter, upper, lower, zipCode, etc.

Allow user to choose from a list of pre-defined string formatter. Use a certain formatter to convert a "string" typed value using the given formatter.

Choices: `Unformatted`, `>` (Uppercase), `<` (Lowercase), `Zip Code`, `Zip Code + 4`, `Phone Number`, `Social Security Number`, `Custom`.

%% https://github.com/eclipse-birt/birt/blob/28532738bad61cee3c31ee1a57c2f3e1af958a16/docs/org.eclipse.birt.doc.isv/doc/rom/structs/TOCStructure.html

# TOCStructure structure

A table of contents entry for this item

## Properties of TOCStructure structure

- `TOCStyle` (Style Reference, "Style of TOC", default `None`): style for toc
- `backgroundColor` (color, "Background Color", default `None`). Choices: `maroon`, `red`, `orange`, `yellow`, `olive`, `purple`, `fuchsia`, `white`, `lime`, `green`, `navy`, `blue`, `aqua`, `teal`, `black`, `silver`, `gray`
- `bidiTextDirection` (choice (bidiDirection), "Text Direction", default `None`). Choices: `ltr` (Left To Right), `rtl` (Right To Left)
- `borderBottomColor` (color, "Border Bottom Color", default `None`). Choices: `maroon`, `red`, `orange`, `yellow`, `olive`, `purple`, `fuchsia`, `white`, `lime`, `green`, `navy`, `blue`, `aqua`, `teal`, `black`, `silver`, `gray`
- `borderBottomStyle` (choice (lineStyle), "Border Bottom Style", default `None`). Choices: `none` (No Line Style), `solid`, `dotted`, `dashed`, `double`, `groove`, `ridge`, `inset`, `outset`
- `borderBottomWidth` (dimension, "Border Bottom Width", default `None`). Choices: `thin`, `medium`, `thick`
- `borderLeftColor` (color, "Border Left Color", default `None`). Choices: `maroon`, `red`, `orange`, `yellow`, `olive`, `purple`, `fuchsia`, `white`, `lime`, `green`, `navy`, `blue`, `aqua`, `teal`, `black`, `silver`, `gray`
- `borderLeftStyle` (choice (lineStyle), "Border Left Style", default `None`). Choices: `none` (No Line Style), `solid`, `dotted`, `dashed`, `double`, `groove`, `ridge`, `inset`, `outset`
- `borderLeftWidth` (dimension, "Border Left Width", default `None`). Choices: `thin`, `medium`, `thick`
- `borderRightColor` (color, "Border Right Color", default `None`). Choices: `maroon`, `red`, `orange`, `yellow`, `olive`, `purple`, `fuchsia`, `white`, `lime`, `green`, `navy`, `blue`, `aqua`, `teal`, `black`, `silver`, `gray`
- `borderRightStyle` (choice (lineStyle), "Border Right Style", default `None`). Choices: `none` (No Line Style), `solid`, `dotted`, `dashed`, `double`, `groove`, `ridge`, `inset`, `outset`
- `borderRightWidth` (dimension, "Border Right Width", default `None`). Choices: `thin`, `medium`, `thick`
- `borderTopColor` (color, "Border Top Color", default `None`). Choices: `maroon`, `red`, `orange`, `yellow`, `olive`, `purple`, `fuchsia`, `white`, `lime`, `green`, `navy`, `blue`, `aqua`, `teal`, `black`, `silver`, `gray`
- `borderTopStyle` (choice (lineStyle), "Border Top Style", default `None`). Choices: `none` (No Line Style), `solid`, `dotted`, `dashed`, `double`, `groove`, `ridge`, `inset`, `outset`
- `borderTopWidth` (dimension, "Border Top Width", default `None`). Choices: `thin`, `medium`, `thick`
- `color` (color, "Font Color", default `None`). Choices: `maroon`, `red`, `orange`, `yellow`, `olive`, `purple`, `fuchsia`, `white`, `lime`, `green`, `navy`, `blue`, `aqua`, `teal`, `black`, `silver`, `gray`
- `dateTimeFormat` (DateTimeFormatValue Structure, "Date Time Format", default `None`)
- `expressionValue` (expression, "Expression", default `None`): An expression that returns a string that is to appear in the Table of Contents for this item or its container
- `fontFamily` (string, "Font Family", default `None`). Choices: `serif`, `sans-serif` (Sans Serif), `cursive`, `fantasy`, `monospace`
- `fontSize` (dimension, "Font Size", default `None`). Choices: `xx-small` (XX Small), `x-small` (X Small), `small`, `medium`, `large`, `x-large` (X Large), `xx-large` (XX Large), `larger`, `smaller`
- `fontStyle` (choice (fontStyle), "Font Style", default `None`). Choices: `normal`, `italic`, `oblique`
- `fontVariant` (choice (fontVariant), "Font Variant", default `None`). Choices: `normal`, `small-caps` (Small Caps)
- `fontWeight` (choice (fontWeight), "Font Weight", default `None`). Choices: `normal`, `bold`, `bolder`, `lighter`, `100`, `200`, `300`, `400`, `500`, `600`, `700`, `800`, `900`
- `numberAlign` (choice (textAlign), "Number Align Format", default `None`). Choices: `left`, `center`, `right`, `justify`
- `numberFormat` (NumberFormatValue Structure, "Number Format", default `None`)
- `stringFormat` (StringFormatValue Structure, "String Format", default `None`)
- `textAlign` (choice (textAlign), "Text Align", default `None`). Choices: `left`, `center`, `right`, `justify`
- `textIndent` (dimension, "Text Indent", default `None`)
- `textLineThrough` (choice (textLineThrough), "Font Text Linethrough", default `None`). Choices: `none` (No Line Through Text), `line-through`
- `textOverline` (choice (textOverline), "Font Text Overline", default `None`). Choices: `none` (No Line Over Text), `overline`
- `textTransform` (choice (transform), "Text Transform", default `None`). Choices: `capitalize`, `uppercase` (Upper Case), `lowercase` (Lower Case), `none` (No Transformation)
- `textUnderline` (choice (textUnderline), "Font Text Underline", default `None`). Choices: `none` (No Underline), `underline`

%% https://github.com/eclipse-birt/birt/blob/28532738bad61cee3c31ee1a57c2f3e1af958a16/docs/org.eclipse.birt.doc.isv/doc/rom/structs/TimeFormatValue.html

# TimeFormatValue structure

Provides a set of pre-defined time formatter, or user can define a customized formatter given a pattern.

## Properties of TimeFormatValue structure

- `category` (choice (timeFormat), default `None`): Provides a list of pre-defined datetime formatter, Long Time, Medium Time, Short Time and Custom Time
- `locale` (locale, default `None`): Locale of the formatter.
- `pattern` (string, default `None`): Pattern of the formatter.

## category property of TimeFormatValue structure

choice (timeFormat), default `None`. Provides a list of pre-defined datetime formatter, Long Time, Medium Time, Short Time and Custom Time

Allow user to choose from a list of pre-defined datetime formatter. Use a certain formatter to convert a "time" typed value using the given formatter.

Choices: `Unformatted`, `Long Time`, `Medium Time`, `Short Time`, `Custom`.

%% https://github.com/eclipse-birt/birt/blob/28532738bad61cee3c31ee1a57c2f3e1af958a16/docs/org.eclipse.birt.doc.isv/doc/rom/structs/UserProperty.html

# UserProperty structure

This structure defines a user-defined property. The user defined property acts just like a system-defined property. It appears in the ERD's property sheet, and it is available at runtime for use in scripts. A property has an internal name, which is used in the property element in the XML file, and is used in scripting. It also has an optional display name that appears in the GUI. The display name can be externalized and translated. If no display name is provided, then the internal name is shown to the user. A user-defined property also has a type. The available types are shown below. If the type is "Choice", then a list of available choices is also required. Set an optional default value using the property value element. Supported in ROM in the first release, but not in the BIRT Report Designer.

## Properties of UserProperty structure

- `displayName` (string, "Display Name", default `None`): The display name of the user-defined property. Can be externalized.
- `displayNameID` (resourceKey, "Display Name Key", default `None`)
- `isVisible` (boolean, "Is Visible", default `true`)
- `name` (string, default `None`): The internal name of the property.
- `type` (string, default `None`): The data type of a user-defined property.

## displayName property of UserProperty structure

string, "Display Name", default `None`. The display name of the user-defined property. Can be externalized.

The name to show for this element in the UI. Display names are most often used for components put into libraries or templates, or that will be used for the future web reporting tool. The name can be externalized.

## name property of UserProperty structure

string, default `None`. The internal name of the property.

Each property has an internal name. This is the name used when saving the property to the XML file, and when accessing the property though scripts. The name must be unique within the properties for this element. The name must be a valid JavaScript identifier; it cannot contain spaces or punctuation.

## type property of UserProperty structure

string, default `None`. The data type of a user-defined property.

The type of property. The default is String. Must be one of the defined ROM property types. Display Name XML Name JavaScript Type of Property Value Description String string String Simple data types Number number Number Integer integer Number Float float Number Date-Time date-time Date Boolean boolean Boolean Expression expression any A ROM expression. Can reference columns, aggregates and so on. Choice choice String A fixed set of choices defined by the developer. See the ChoiceDefn structure below. Text text TextDefn An externalized string. The property value contains the resource key. Dimension dimension String A ROM dimension with optional type suffix. Color color String A value that is an RGB color value in CSS, XML or Java format, or one of the recognized CSS or report-defined color names. HTML html TextDefn Text with embedded HTML formatting. URI uri String A string that gives a Uniform Resource Indicator (URI). XML xml String
