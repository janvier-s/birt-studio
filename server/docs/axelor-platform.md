source: axelor
title: Axelor Open Platform 8.2
licence: AGPL-3.0, Copyright (c) Axelor
from: https://github.com/axelor/axelor-open-platform
version: 2026-10-07, commit 705e2f301e
changes: converted to Markdown, without pictures and navigation, some pages left out

%% https://docs.axelor.com/adk/8.2/dev-guide/actions/action-attrs.html

# Attrs Action

The `<action-attrs>` is used to define attrs action which is used to change
attributes of view items.

```xml
<action-attrs name="order.on-confirm">
  <attribute for="orderDate" name="readonly" expr="confirmed" />
  <attribute for="name" name="hidden" expr="!id" />
</action-attrs>
```
(1) make the `orderDate` field readonly if order is `confirmed`
(2) make the `name` field hidden if the order is not saved yet

**Attributes**

- Name: Description

- *name*: name of the action

The attrs action requires following elements:

- `<attribute>` - specify the attribute to update
  - `for` - comma-separated list of target field names
  - `name` - the name of the attribute to change
  - `expr` - groovy expression to calculate attribute value
  - `if` - a groovy boolean expression against the current context

The following attributes can be changed:

- `required` - mark the field as required or not
- `readonly` - mark the field as readonly or not
- `hidden` - show/hide the field
- `domain` - change the domain filter of relational field
- `title` - change the title of the field
- `value` or `value:set` - the value to set
- `value:add` - add a new item to the multi-valued relational field
- `value:del` - remove an item from the multi-valued relational field value
- `collapse` - collapsed state of a panel
- `precision` - total number of digits of a decimal value
- `scale` - number of digits in decimal part of a decimal value
- `css` - CSS of an element
- `icon` - icon of an element
- `refresh` - refresh a dashlet
- `selection-in` - The filter on the selection
- `focus` - focus the field
- `active` - open the given panel if included in a panel-tabs
- `url` or `url:set` - change the iframe url in dashlet
- `prompt` - change prompt message of button
- `link` - change the link url of button

%% https://docs.axelor.com/adk/8.2/dev-guide/actions/action-condition.html

# Condition Action

The `<action-condition>` is used to check the validity of a field and show a
message under the field.

```xml
<action-condition name="check-order-dates">
  <check field="orderDate"/>
  <check field="createDate"/>
  <check field="createDate" if="orderDate &gt; createDate"
    error="Order creation date is in the future."/>
</action-condition>
```

The condition action requires following items:

- `<check>` - define a check
  - `field` - name of the field
  - `error` - error message
  - `if` - a boolean expression against the current context

If `if` is not specified, it checks if the field is null.

If `error` is not specified, a default message is displayed.

%% https://docs.axelor.com/adk/8.2/dev-guide/actions/action-export.html

# Export Action

The `<action-export>` can be used to export records.

```xml
<action-export name="export.sale.order">
  <export name="${name}.xml"
    template="data/ws-test/export-sale-order.tmpl"
    engine="groovy"/>
  <export name="${name}-customer-copy.xml"
    template="data/ws-test/export-sale-order.tmpl"
    engine="groovy"/>
</action-export>
```

**Attributes**

- Name: Description

- *name*: name of the action
- attachment: whether to attach the exported file to current record

NOTE: Export file will be directly downloaded by default.
If `attachment` is set to `true`, the export file will first be attached to the current record,
then the user will be prompted if they wish to download the attachement.

The export action requires one or more `<export>` tasks:

- `<export>` - specify an export task
  - `name` - output file name
  - `template` - the template to be used to generate output file
  - `engine` - the template engine to use (groovy, ST)

%% https://docs.axelor.com/adk/8.2/dev-guide/actions/action-group.html

# Group Action

The `<action-group>` can be used to gather actions.

```xml
<action-group name="action-validate-invoice">
  <action name="act1"/>
  <action name="act2"/>
  <action name="act3" if="invoiceDate"/>
</action-group>
```

**Attributes**

- Name: Description

- *name*: name of the action

The group action requires following items:

- `<action>` - define an action
  - `name` - name of the action
  - `if` - a boolean expression against the current context

%% https://docs.axelor.com/adk/8.2/dev-guide/actions/action-import.html

# Import Action

The `<action-import>` can be used to perform data import from xml data stream.

```xml
<action-import name="data.import.1" config="ws-data/xml-config.xml">
  <import file="ws-data.xml" provider="ws.1" name="titles" />
</action-import>
```

**Attributes**

- Name: Description

- *name*: name of the action
- *config*: path to data import config

The import action requires one or more `<import>` tasks:

- `<import>` - specify an import task
  - `file` - input file name as given in the config file.
  - `provider` - the stream provider (reference to an `action-ws`)
  - `name` - put the data as the given name in the result map

%% https://docs.axelor.com/adk/8.2/dev-guide/actions/action-method.html

# Method Action

The `<action-method>` can be used to call a controller method.

```xml
<action-method name="act.hello">
  <call class="com.axelor.contact.web.HelloController" method="say"/>
</action-method>
```

**Attributes**

- Name: Description

- *name*: name of the action

The method action requires following items:

- `<call>` - define a call
  - `class` - fully qualified name of the target class
  - `method` - method name

`action-method` can also be called from any objects with arbitrary arguments.
The result of the method can be assigned to any field.

Suppose the following controller:

```java
import com.axelor.meta.CallMethod;

public class Hello {

  @CallMethod
  public String say(String what) {
    return "About: " + what;
  }
}
```

We can call this method with action-method like this:

```xml
<action-method name="act.hello">
  <call class="com.axelor.contact.web.HelloController" method="say(fullName)"/>
</action-method>
```

%% https://docs.axelor.com/adk/8.2/dev-guide/actions/action-record.html

# Record Action

The `<action-record>` can be used to construct an object with some values.

```xml
<action-record name="default-order-record" model="com.axelor.sale.db.Order">
  <field name="customer" expr="action:default-customer-record" if="!_contact"/>
  <field name="customer" expr="eval: _contact" if="_contact"/>
  <field name="orderDate" expr="eval: __date__"/>
  <field name="createDate" expr="eval: __date__"/>
  <field name="items" expr="action:default-orderline-record"/>
</action-record>
```

**Attributes**

- Name: Description

- *name*: name of the action
- *model*: the domain model to construct the object of
- search: search for existing record before creating new
- ref: reference to the existing record from context, gets preference over `search`
- copy: if record is found, whether to create a copy of it
- saveIf: save if the given expression is true and `id` is `null` or `version` value is provided.

The action required `<field>` items to set object properties.

- `<field>` - define a field to update
  - `name` - name of the field
  - `expr` - expression to execute to get the value
  - `if` - a groovy boolean expression against the current context
  - `copy` - if the expression return a model object, whether to copy it

The `expr` has following format:

- `eval: ...` - evaluate as groovy expression
- `call: ...` - call a given controller method
- `action: ...` - call a given action
- `select: ...` - execute a select query and return first matched record
- `select[]: ...` - execute a select query and return all matched records
- `...` - if none of the above, consider the expression as static value

%% https://docs.axelor.com/adk/8.2/dev-guide/actions/action-script.html

# Script Action

The `<action-script>`, introduced in v5, can be used to create complex actions using scripting languages.

```xml
<action-script
  name="create.invoice"
  model="com.axelor.sale.db.Order"
  >
  <script
    language="js"
    transactional="true"
    >
  <![CDATA[
  var req = $request;
  var res = $response;
  var so = req.context;
  var invoice = new Invoice();
  invoice.date = so.confirmDate;
  // prepare invoice lines from sale order
  //TODO: invoice.invoiceLines = listOf(...);

  // if you want to save invoice
  //invoice.saleOrder = em.find(Order.class, so.id);
  //return $em.persist(invoice);

  res.setValue('invoice', invoice);
  res.setReadonly('customer', true);
  // and so on...
  ]]>
  </script>
</action-script>
```
(1) the name of the action (required)
(2) the name of the context model
(3) scripting language to use (required, currently `js` and `groovy` only)
(4) whether the code is transactional
(5) the `ActionRequest` is available as `$request`
(6) the `ActionResponse` is available as `$response`

The `action-script` is nothing but the controller method
dynamically created using a scripting language. The `$request` and `$response` variables are nothing
but the `ActionRequest` and `ActionResponse` parameters of controller method.

Following variables are available in script execution context:

- Name: Description
- `$request`: the `ActionRequest`
- `$response`: the `ActionResponse`
- `$em`: the `EntityManager` if script is `transactional`
- `$json`: instance of `MetaJsonRecordRepository` to work with custom models

The `action-script` can be used for custom models too. Here is an example:

```xml
<action-script name="create.hello" model="com.axelor.meta.db.MetaJsonRecord">
  <script language="js" transactional="true">
  <![CDATA[
    var hello = $json.create('hello');
    hello.name = "Hello!!!";

    var world = $json.all('world').by('name', '=', 'World!!!').fetchOne();
    if (world == null) {
        world = $json.create('world');
        world.name = "World!!!";
        world = $json.save(world);
        // now we can't update world, as it's converted to real instance
    }

    hello.world = world;

    // return as response values
    $response.values = hello;

  ]]>
  </script>
</action-script>
```
(1) create a new empty context for `MetaJsonRecord` for the `hello` model
(2) the context allows seamless access to custom field values
(3) find a `world` model record by field `name`
(4) record(s) intended for relational field values must be saved manually
(5) set relational value (m2o)

See available helper functions in script helper functions documentation.

%% https://docs.axelor.com/adk/8.2/dev-guide/actions/action-validate.html

# Validate Action

The `<action-validate>` is used to validate a record. It will display a dialog or a brief notification.

```xml
<action-validate name="action-sale-order-validate">
  <error message="Create Date is in future." if="confirmed &amp;&amp; createDate &gt; __date__"/>
  <error message="Order Date is in future." if="confirmed &amp;&amp; orderDate &gt; __date__"/>
  <alert message="No Sale Order Items. Would you like to continue?" if="confirmed &amp;&amp; !items"/>
</action-validate>
```

**Attributes**

- Name: Description

- *name*: name of the action

The validate action requires following items:

- `<error>` - define an error condition
  - `if` - a boolean expression against the current context
  - `message` - the message to show if condition failed
  - `action` - an action to be executed to make corrective measures
  - `title` - title of the modal/notification, default to `Error`
  - `confirm-btn-title` - title of the confirm button, default to `Ok`
- `<alert>` - define an alert condition
  - `if` - a boolean expression against the current context
  - `message` - the message to show if condition failed
  - `action` - an action to be executed to make corrective measures
  - `title` - title of the modal/notification, default to `Warning`
  - `confirm-btn-title` - title of the confirm button, default to `Ok`
  - `cancel-btn-title` - title of the cancel button, default to `Cancel`
- `<info>` - define an information condition
  - `if` - a boolean expression against the current context
  - `message` - the message to show if condition failed
  - `title` - title of the modal/notification, default to `Information`
  - `confirm-btn-title` - title of the confirm button, default to `Ok`
- `<notify>` - define a notification condition
  - `if` - a boolean expression against the current context
  - `message` - the message to show if condition failed

If the action results in an `error`, further action processing is terminated,
and an error message is shown to the user.
If provided, error action is executed to make corrective measures when error dialog is closed.

If the action results in an `alert`, further action processing is halted,
and a confirmation message is shown to the user.
If confirmed, the pending actions are executed.
If provided, alert action is executed to make corrective measures when alert dialog is canceled.

If the action results in an `info`, a message is shown to the user,
then pending actions are executed when info dialog is closed.

If the action results in a `notify`, pending actions will be executed and a
brief notification popup is shown at the bottom right corner.
The notification disappears automatically after 5 seconds if not manually closed.

%% https://docs.axelor.com/adk/8.2/dev-guide/actions/action-view.html

# Actions & Menus

The view action is used to open object views. The view actions are used to
define application menu.

## View Action

The `<action-view>` is used to define the action views.

**Attributes**

- Name: Description

- *name*: name of the action
- title: override the view title
- model: fully qualified name of the model object
- icon: icon displayed on top-level navigation tab

The action view requires the following elements:

- `<view>` - specify the view to use
  - `type` - the view type
  - `name` - the view name
- `<view-param>` - define additional view parameter
  - `name` - parameter name
  - `value` - parameter value
- `<domain>` - specify a domain filter to restrict search (jpql where clause)
- `<context>` - define the base context for the action
  - `name` - context variable name
  - `expr` - context variable value expression

The `<view-param>` parameter name accepts the following options:

- `forceEdit` - `true` to force to open in editable mode
- `forceTitle` - `true` to force to use action title instead of view title
- `showArchived` - `true` to include archived records
- `details-view` - `true` to show grid and form views side by side
- `search-filters` - name of custom search filters
- `default-search-filters` - comma-separated list of search filter names to apply by default (used in conjunction with `search-filters`)
- `limit` - maximum number of records per page (grid/cards view) or per column (kanban view)
- `popup` - `true` to open view as popup, `reload` to reload parent upon closing the popup (details)
- `popup-save` - `false` to hide OK button used to save record upon closing the popup
- `popup.maximized` - `true` to open as maximized popup
- `popup.show-header` - `false` to hide popup header
- `popup.show-footer` - `false` to hide popup footer
- `show-toolbar` - `false` to hide form toolbar
- `show-confirm` - `false` to disable dirty check
- `reload-dotted` - `true` to refresh the grid when switching back from form view
- `download` - `true` to mark view as pointing to a downloadable link
- `kanban-hide-columns` - hide specific columns in kanban (comma separated list of names)
- `kanban-column-width` - desired kanban column width
- `auto-reload` - enable view auto-reloading with value specified in seconds
- `hideActions` - `true` to hide the actions in the search view
- `target` - in case of html view, it opens the link in a new tab. `_blank` opens the url in new browser tab.

When `<view-param>` `popup` is set to `reload` on a dashlet,
there is a save confirmation dialog before opening the popup.
The parent record is then reloaded if the popup is closed via the OK button or close action.

Special context variable names

- `_showRecord` - show the record by given id in form view
- `_showSingle` - `true` to show the only record in form view
- `__check_version`- `true` to check record version in form view when tab is active

Examples:

```xml
<action-view name="contact.all" title="Contacts"
  model="com.axelor.contact.db.Contact">
  <view type="grid" name="contact-grid"/>
  <view type="form" name="contact-form"/>
</action-view>

<action-view name="contact.friends" title="My Friends"
  model="com.axelor.contact.db.Contact">
  <view type="grid" name="contact-grid"/>
  <view type="form" name="contact-form"/>
  <domain>self.circle.code = :circleCode</domain>
  <context name="circleCode" expr="friend"/>
</action-view>
```
(1) define an `action-view` for the given object
(2) use the `contact-grid` view defined for the `grid` view
(3) use the `contact-form` view defined for the `form` view
(4) define a domain filter (jpql where clause)
(5) define a context variable

You can see the `<domain>` filter uses named parameters. These parameters are
evaluated against the context.

## Application Menu

In order to access object views, we need application menu. The menu is also
defined using xml syntax along with views & view actions.

The `<menuitem>` is used to define a menu item. The application menu is
hierarchical so menu items can be organized as parent child.

**Attributes**

- Name: Description

- *name*: name of the menu item
- parent: name of the parent menu item
- *title*: display title
- icon: display icon name
- icon-background: icon background color (predefined or html hex color)
- action: the action to be executed on menu item click
- order: menu item display order sequence
- groups: comma-separated list of user groups who can see this menu item
- top: whether to show this menu on top
- left: whether to show this menu on left
- hidden: whether to hide this menu
- tag: specify a tag to show on menu item
- tag-count: specify whether to use count of menu action records as tag
- tag-get: specify a method call to get tag value
- tag-style: specify the tag display style

example:

```xml
<menuitem name="menu-contact-book"
  title="Address Book" />

<menuitem name="menu-contact-friends"
  parent="menu-contact-book"
  title="All Contact"
  action="contact.all"/> <2> <3>

<menuitem name="menu-mail-inbox"
  parent="menu-mail"
  title="Inbox"
  action="mail.inbox"
  tag-get="com.axelor.mail.web.MailController:inboxMenuTag()"
  tag-style="warning"/>

  <menuitem name="menu-mail-important"
    parent="menu-mail"
    title="Important"
    action="mail.important"
    tag="Important"
    tag-style="important"/>
```
(1) define a top-level menu with no parent
(2) define a child menu item with parent
(3) the display text of the menu item
(4) the action (of type action-view) to execute
(5) the get tag value from the given method
(6) user the given static tag

The `tag-style` can be one of the:

- `default`
- `important`
- `success`
- `warning`
- `inverse`
- `info`

The menus are displayed to users with the following rules:

- Don't allow access to root menus by default: top menus are restricted by default, so roles/groups are needed in order to be
displayed to users.
- Allow access to all non-root menus by default: if submenus have no roles nor groups assigned, they are available to all.
Or else, submenus are displayed to users belonging to the given groups/roles.

%% https://docs.axelor.com/adk/8.2/dev-guide/actions/action-ws.html

# WebService Action

The `<action-ws>` can be used to call a SOAP web services. This action is
generally used as a `provider` action to the `<action-import>`.

```xml
<action-ws name="ws.1" service="http://localhost/ws/soap/SomeService.asmx">
  <action name="SoapServiceName" template="data/ws/ws-login.tmpl" engine="groovy"/>
</action-ws>
```

**Attributes**

- Name: Description

- *name*: name of the action
- service: service url or reference to another `action-ws` with service is set
            to some url. In that case, the referenced action is called prior to
            this one. This allows to perform some initial actions like `login`.
- connect-timeout: connection timeout in seconds (default 60 seconds)
- read-timeout: read timeout in seconds (default 300 seconds).

More than one SOAP action can be called in sequence. The result is returned as
a collection string values returned by each action respectively.

The SOAP actions can be specified using:

- `<action>` - specify a soap action to call
  - `name` - name of the SOAP action
  - `template` - a template to transform the result to another format
  - `engine` - template engine (groovy, ST)

%% https://docs.axelor.com/adk/8.2/dev-guide/actions/index.html

# Actions

In previous chapter we have checked about the object views. The views however
requires actions to do something useful other than just CRUD operations.

The actions are also defined using xml and can be used to change views, objects,
call controllers or doing some specific tasks like sending email, importing
remote data etc.

In this chapter we'll see different kind of actions.

## Concepts

Actions can be used to perform some advanced operations on the view, including:

- providing default values
- changing form values
- changing field attributes
- calling controller methods
- validating current record

Actions are re-usable. So each action should be given a unique name.

## Events

Actions can be performed on various events. This includes:

- `onNew` - when creating new record
- `onLoad` - when record is loaded in form view
- `onSave` - when record is about to save
- `onChange` - when a field value is changed
- `onSelect` - when select record button is clicked (relational fields only)
- `onClick` - when a field/button is clicked

## Context

The context is a map of key-value pair of the current object being edited.
The context may contain some extra information like `\\__parent__` context.
Also, the values of multi-value fields (O2M/M2M) are marked with `selected` flag
to check whether the record is selected.

These extra attributes are available :

- `_viewName` - name of the current view
- `_viewType` - type of the current view
- `_views` - all the views defined by current action-view
- `_source` - name of the action source (field name)

## Expressions

The xml actions uses dynamic expressions to access object values or conditional
test expressions to enable/disable actions.

An expression is either a:

- groovy expression - prefixed with `eval:`
- select expression - JPQL select queries, prefixed with `select:`
- action expression - another action, prefixed with `action:`
- call expression - call a method, prefixed with `call:`
- constant expression - the expression is considered as constant value

These expressions can be defined in groovy or Java EL
syntax. The Java EL support has been added in v4.0.

We can mix both expression syntax in same action definition. The rules are:

1. the `eval:` expressions are considered groovy expressions
2. the `select:` expressions are considered Java EL expression
3. expression wrapped inside `#{...}` are considered Java EL expression

The rules in details:

- `expr="eval: ..."` - use groovy
- `expr="select: ..."` - use EL
- `expr="#{...}"` - use EL
- `expr="..."` - return as it is (constant)
- `search="..."` - search expression on `action-record` are handled with EL
- `if="#{...}"` - use EL
- `if="eval: ..."` - use groovy
- `if="select: ..."` - use EL
- `if="..."` - use groovy

### Helper functions

The following helper functions are available in all supported scripting languages:

- `\\__repo__(modelClass)` - Get a repository for a given model class.
- `\\__bean__(beanClass)` - Get a bean instance of a given type.

Additionally, the following are available in EL:

- `is(Object, Class)` - check whether the given object is instance of the class
- `as(Object, Class)` - cast the object as the given class (generally, casting is automatic in EL but useful to convert context to a model class)
- `str(Object)` - convert object to string (if null, returns empty string "")
- `imp(String)` - import a class by name
- `fmt:text(String, Object...)` - string format helper

Some examples:

```xml
<action-attrs name="action-test">
  <attribute ... if="code == 'some'" expr="eval: __self__?.customer?.fullName" />
  <attribute ... if="#{code == 'some'}" expr="#{ __self__.customer.fullName }" />
  <attribute ... expr="call: com.axelor.contact.SomeController:method" />
  <attribute ... expr="select: s.fullName from Contact s where s.code = :code" />
</action-attrs>
```
(1) standard groovy expressions
(2) Java EL expression needs to be wrapped inside `#{...}`, also no need of null value check
(3) `call:` expressions are handled with JavaEL
(4) `select:` expressions are handled with JavaEL

We are using Java EL 3.0 (from tomcat8). See the Java EL
documentation for more details.

## Built-ins variables

Some built-in variables are available to be used with expressions. This includes:

- `\\__date__` - current date as `LocalDate`
- `\\__time__` - current datetime as `LocalDateTime`
- `\\__datetime__` - current datetime as `ZonedDateTime`
- `\\__user__` - current user
- `\\__this__` - the record being edited (representing form values)
- `\\__self__` - the corresponding record from the database
- `\\__parent__` - the parent record
- `\\__ref__` - the first selected record in multi-object search view
- `\\__id__` - ID of the current record
- `\\__ids__` - list of IDs of the selected records
- `\\__config__` - global context configuration

## Special actions

The following special actions can be used to perform some special operations:

- `save` - to save record, can be used anywhere
- `new` - start a new record, can be used at the end only
- `close` - close current view, can be used at the end only
- `validate` - validate current form, can be used anywhere

For example:

```xml
<form ...>
  ...
  <!-- save current form before executing some-action,
       and save again at the end -->
  <field name="some" onChange="save,some-action,another-action,save" />
  ...
  <!-- close current view after action is complete -->
  <field name="some" onChange="some-action,close" />
</form>
```

%% https://docs.axelor.com/adk/8.2/dev-guide/application/cache.html

# Caching

The Axelor Open Platform provides a generic caching interface that wraps various cache implementations, providing a unified API for caching operations. The API aims to stay close to Google's Guava Cache and Caffeine, while adding support for potentially distributed caching.

See Global and Component-specific Cache Configurations for application configuration details.

## AxelorCache Interface

The `AxelorCache` interface offers a range of methods for managing cached data:

- Method: Description

- `get(key)` +
`get(key, mappingFunction)` +
`getAll(keys)`
- Retrieves or computes the values associated with the keys.

- `put(key, value)` +
`putAll(map)`
- Associates values with the keys.

- `invalidate(key)` +
`invalidateAll()`
- Discards cached entries.

- `estimatedSize()`
- Provides an approximate count of cache entries, accounting for concurrent and pending updates.

- `asMap()`
- Returns a thread-safe `ConcurrentMap` view of the cache, where modifications directly affect the cache.

- `getLock(key)`
- Offers a key-specific reentrant lock for managing concurrent access to cache entries.

## CacheBuilder

The `CacheBuilder` class is used to configure and construct `AxelorCache` instances.

### Builder Creation

- `newBuilder(name)`: Creates a cache builder supporting either in-memory or distributed caching, depending on application configuration. The name, combined with the caller class, forms a globally unique cache identifier that is used in case of distributed caching.
- `newInMemoryBuilder()`: Creates a `CaffeineCacheBuilder` for an in-memory cache. This is useful when you need in-memory caching while using `AxelorCache` API.

### Builder Options

- `maximumSize(size)`: Sets the maximum number of entries the cache can hold.
- `expireAfterWrite(duration)`: Configures entries to expire after a specified duration following their last write operation.
- `expireAfterAccess(duration)`: Configures entries to expire after a specified duration following their last access.
- `removalListener(listener)`: Attaches a listener to be notified when entries are removed from the cache (async).
- `nonTenantAware()`: By default, when multi-tenancy is active, the cache automatically segregates entries based on the current tenant context. This option disables this behavior and allows the cache to be shared globally across all tenants.

NOTE: Support of these various options depends on the underlying cache implementation and may be approximated or ignored if not supported at all.

#### `CaffeineCacheBuilder`-Specific Options

- `weakKeys()`: Wraps each key in a `WeakReference`, allowing garbage collection if no strong references exist.
- `weakValues()`: Wraps each value in a `WeakReference`, allowing garbage collection if no strong references exist.

### Building the Cache

- `build()`: Constructs an `AxelorCache` instance without automatic value loading.
- `build(loader)`: Constructs an `AxelorCache` instance that uses the provided cache loader to compute values for keys that are absent from the cache.

## Usage Example

```java
private static final AxelorCache<String, Action> ACTIONS =
    CacheBuilder.newBuilder("actions").maximumSize(1000).weakValues().build(XMLViews::findAction);
```

Here, the cache is configured with a maximum size of 1000 entries and uses weak references for values. The `XMLViews::findAction` loader dynamically loads actions not present in the cache.

NOTE: In case of distributed caching, you need to make sure cache keys/values are serializable by the underlying cache implementation.
For example, when using Redisson, keys/values should be serializable by its codec, the default codec being `org.redisson.codec.Kryo5Codec`.

## DistributedFactory

`DistributedFactory` is a utility class that facilitates concurrency control in distributed cache environments. It provides static methods to access distributed-aware synchronization primitives, ensuring thread safety across multiple application instances when using distributed caching systems. These primitives are scoped to the current tenant context when multi-tenancy is enabled.

- `getLock(name)`: Returns a distributed-aware reentrant lock for the specified name, prefixed with the caller class name for uniqueness. This lock can be used to synchronize access to shared resources or cache entries in a distributed setup.
- `getLockIfDistributed(name)`: Returns a lock only if the cache is configured for distribution; otherwise, it provides a no-op lock, avoiding unnecessary synchronization overhead in single-instance setups.
- `getAtomicLong(name)`: Returns a distributed-aware atomic long for the specified name, useful for maintaining counters or sequence numbers across distributed instances.
- `getTopic(name)`: Returns a publish/subscribe topic for broadcasting messages to all instances. In a single-instance setup, messages are dispatched in-process only. The current tenant context is carried with each message, so listeners observe the same tenant as the publisher.

These utilities are essential for applications leveraging distributed caches, as they ensure consistent and safe access to cached data in multi-node deployments.

%% https://docs.axelor.com/adk/8.2/dev-guide/application/cli.html

# Command line

The Axelor Open Platform can be built as a command line application.

CAUTION: CLI is in beta. Use it with caution till it is promoted GA.

## Command line app

The command line application, ie distribution contents, can be built with the following Gradle command:

```sh
  $ ./gradlew installDist
```

The distribution contents will be generated at `build/install/{project-name}` folder which includes:

- extracted war application in the `app/` directory
- launcher script dependencies in the `lib/`
- directory and executable scripts in the `bin/` directory.

The bundle also includes a `README.txt` file with usage instructions and a `LICENSE` file by default. All the files
in the `src/main/dist` directory will automatically be included in the distribution.

To package the distribution contents into a ZIP or a TAR archive, run either `distZip` or `distTar` (or `assembleDist`
for both). The files are created at `build/distributions/{project-name}-{project.version}.{ext}`.

IMPORTANT: Java 21 or higher is required to run the command line application.

## Command line tool

The `axelor` script, located in `bin/` directory, is an executable command line tool that can be used to execute various commands provided by the app:

```sh
  $ axelor --help
```

You would see something like this:

```
Usage: axelor [-hV] [-c=FILE] [COMMAND]
  -c, --config=FILE   Path to axelor config file.
  -h, --help          Show this help message and exit.
  -V, --version       Print version information and exit.
Commands:
  run       Run the application.
  database  Perform database maintenance operations.
```

To know how to use the supported commands, call the tool like this:

```sh
  $ axelor run --help
  $ axelor database --help
```

The `-c` option can be used to provide axelor config file.

```sh
  $ axelor -c /path/to/axelor-config.properties run
```

## Built-in commands

### run

Start the embedded Tomcat server.

```sh
  $ axelor run [OPTIONS]
```

- Option: Description

- `--port=<port>`
- The Tomcat port number. Defaults to `8080`.

- `--base-dir=<path>`
- The Tomcat base directory.

- `--context-path=<path>`
- The webapp context path.

- `--proxy-url=<url>`
- Set proxy URL if running behind a reverse proxy.

- `--max-threads=<n>`
- Set the maximum number of worker threads.

- `--cache-max-size=<n>`
- Set the maximum cache size for resources.

- `--tld-scan-jars=<tldScanJars>[,<tldScanJars>...]`
- Comma-separated jar name patterns (e.g. `jstl-*.jar,taglibs-*.jar`) to include when scanning for JSP taglib
descriptors (`META-INF/**/*.tld`).

- `--pluggability-scan-jars=<pluggabilityScanJars>[,<pluggabilityScanJars>...]`
- Comma-separated jar name patterns (e.g. `axelor-*.jar`) to include when scanning for Servlet 3.0 pluggability
(`META-INF/web-fragment.xm`l and `@WebServlet`/`@WebFilter`/`@WebListener` annotations).

### database

Perform database maintenance operations. Requires a subcommand.

```sh
  $ axelor database [SUBCOMMAND]
```

#### database init

Initialize the database (schema creation and demo data import).

```sh
  $ axelor database init
```

#### database update

Update the database schema. Optionally restrict the update to specific modules.

```sh
  $ axelor database update [OPTIONS]
```

- Option: Description

- `-m, --module=<module>`
- Specify the module to update. Can be repeated to update multiple modules.

Example:

```sh
  $ axelor database update --module axelor-sale --module axelor-purchase
```

#### database migrate

Run the Liquibase migration scripts.

```sh
  $ axelor database migrate
```

#### database encrypt

Encrypt or re-encrypt all encrypted field values. This command should be run in the following situations:

- **Initial encryption** - encryption settings were not configured initially, and you now want to encrypt existing
plain-text field values. No extra configuration is needed.
- **Password rotation** - set `encryption.old-password` to the previous password. `encryption.old-algorithm` is not
required and defaults to the current `encryption.algorithm`.
- **Algorithm change** - set `encryption.old-algorithm` to the previous algorithm. `encryption.old-password` is not
required and defaults to the current `encryption.password`.
- **Password and algorithm change** - set both `encryption.old-password` and `encryption.old-algorithm` to their
respective previous values.
- **Hashing algorithm upgrade** - migrating from the legacy `$AES$` format (PBKDF2WithHmacSHA1) to the new
`$AESv1$` format (PBKDF2WithHmacSHA256). No extra configuration is needed: the password and AES algorithm remain
the same, only the hashing algorithm changes.

```sh
  $ axelor database encrypt [OPTIONS]
```

- Option: Description

- `-i, --iteration=<iteration>`
- Specify the number of hash iterations used.

IMPORTANT: After the command completes successfully, remove any `encryption.old-password` or `encryption.old-algorithm`
entries from `axelor-config.properties`.

## Custom commands

The app modules can provide additional commands by implementing
`com.axelor.app.cli.CliCommand` or more conveniently by extending
`com.axelor.app.cli.AbstractCliCommand` which provide helper methods
to execute tasks inside container or persistence sessions.

The custom commands are automatically discovered using the `MetaScanner`
that efficiently scans only Axelor modules to find all implementations
of `com.axelor.app.cli.CliCommand`.

The commands should use picocli annotations:

```java
package com.axelor.some.cli;

import com.axelor.app.cli.AbstractCliCommand;
import java.util.Optional;
import picocli.CommandLine.Command;
import picocli.CommandLine.Option;

@Command(name = "hello", description = "Show hello message.")
public class HelloCommand extends AbstractCliCommand {

  @Option(names = "--message", description="Specify alternative message.")
  private String message;

  public void run() {
    String msg = Optional.ofNullable(message).orElse("Hello World!!!");
    System.out.println(msg);
  }
}
```

The `HelloCommand` will be automatically discovered at runtime using the
`MetaScanner`. No additional configuration is required - simply
implementing the `CliCommand` interface is sufficient.

The `hello` command will be available with the `axelor` tool:

```sh
  $ axelor hello --message "Awesome!"
```

The `AbstractCliCommand` class provide two helper methods:

- `withContainer(Runnable)` - run the task within the Guice container
- `withSession(Runnable)` - same as `withContainer` but persistence service is automatically started

```java
package com.axelor.some.cli;

import com.axelor.app.cli.AbstractCliCommand;
import com.axelor.inject.Beans;
import picocli.CommandLine.Command;
import picocli.CommandLine.Option;

@Command(name = "some", description = "Do something.")
public class SomeCommand extends AbstractCliCommand {

  public void run() {
    // persistence service is not started automatically
    withContainer(() -> { //
      SomeService service = Beans.get(SomeService.class);
      service.doSomeThing();
    });

    // persistence service started automatically
    withSession(() -> { //
      AnotherService service = Beans.get(AnotherService.class);
      service.doSomeThing();
    });
  }
}
```
1. use `withContainer` if you need dependency injection support
2. use `withSession` if you need persistence support

%% https://docs.axelor.com/adk/8.2/dev-guide/application/config.html

# Configurations

In this chapter we will see various configuration options available to the Axelor Open Platform
applications.

## Introduction

The application configuration is provided through various configuration files.
These are:

- `axelor-config.properties` - the application configuration
- `persistence.xml` - hibernate/jpa configuration

The most important of them is `axelor-config.properties`.

## Application Configuration

AOP reads configuration values from multiple sources (in this ascendant order):

- Internal configuration file under `src/main/resources`.
- External configuration file using `AXELOR_CONFIG` environment variable
or `axelor.config` system property.
- Environment variables prefixed with `AXELOR_CONFIG_`
- System properties prefixed with `axelor.config.`

Each of these sources overrides values of the previous. The final configuration is the
aggregation of the properties defined by all these sources.
For example, a property configured using an environment property  overrides the value
provided using the axelor-config.properties file.

### Internal configuration

The main `axelor-config.properties` provides various configuration values for the
application. It's located under `src/main/resources` directory of the
application project.

Note that this internal configuration file is optional.

YAML format is also supported. `axelor-config.properties` can be in YAML format
(`yml` or `yaml` ext). It should only have a one internal configuration file
(in properties or YAML format).

### External configuration

The external configuration file is similar to the internal configuration file.
It can a properties file or a YAML file format.

To use external configuration file, either add `AXELOR_CONFIG` environment variable
or `axelor.config` system property. Note that system properties gets preferences
over the environment variable

```sh
$ export JAVA_OPTS="-Daxelor.config=/path/to/dev.properties"
```

### Environment variables

Environment variables should be prefixed by `AXELOR_CONFIG_`.
It uses the `AXELOR_CONFIG_<key>=value` format, where `<key>` is underscored
uppercase equivalent of the configuration key. For example
`db.default.user` becomes `AXELOR_CONFIG_DB_DEFAULT_USER`.

```sh
$ export AXELOR_CONFIG_DB_DEFAULT_PASSWORD="secret"
```

### System properties

System properties can be handed to the application through the `-D` flag during startup
System properties should be prefixed by `axelor.config.`.
It uses the `axelor.config<key>=value` format, where `<key>` is a setting name.

```sh
$ export JAVA_OPTS="-Daxelor.config.db.default.password=secret"
```

### Encoded properties

Configuration values can be encrypted. Value should be wrapped in `ENC()` to indicate
that the value is encrypted: `db.default.password = ENC(<some_thing>)`

To use encrypted secrets, `config.encryptor.password` properties
should be added: this is the secret key used to encrypt/decrypt data.

Others optional properties can be added to use custom encryption:

- `config.encryptor.algorithm`:Algorithm to be used by the encryptor
- `config.encryptor.key-obtention-iterations`: Number of hashing iterations to obtain the signing key
- `config.encryptor.provider-name`: Name of the security provider to be asked for the encryption algorithm
- `config.encryptor.provider-class-name`: Security provider to be used for obtaining the encryption algorithm
- `config.encryptor.salt-generator-classname`: Salt generator to be used by the encryptor
- `config.encryptor.iv-generator-classname`: IV generator to be used by the encryptor
- `config.encryptor.string-output-type`: Sets the form in which String output will be encoded

The default algorithm is `PBEWITHHMACSHA512ANDAES_256`. Most of the time,
default encryption configuration will be enough.

For convenience, 2 Gradle task has been added to deal with encryption :

- `encryptText` : Encrypt a single given String
- `encryptFile` : Search and encrypt for values wrapped with `ENC()` in configuration file

#### Task 'encryptText'

To encrypt a single given String, run:

```bash
$ ./gradlew :encryptText --text="A secret to encode" --password="MySecureKey"

-------Configs-------
config.encryptor.password = MySecureKey

WARNING : Do not add property `config.encryptor.password` with the password in your configuration file.
Use a reference to an external file : `file:<path_to_file>` as password value.

-------OUTPUT-------
EFevga4IJ68kgt+YS8nuRXt/7TmvL94aVGCU2l5WeBLDn4ie8tZM7UjypiBZA4rCTv4VogKAB1wRAJZpa3q12w==
```

This will generate for you, the necessary properties and the
encrypted value to used inside `ENC()`.

#### Task 'encryptFile'

To search and encrypt all properties wrapped with `ENC()` in configuration file, run:

```bash
$ ./gradlew :encryptFile --password="MySecureKey"

-------Configs-------
config.encryptor.password = MySecureKey

WARNING : Do not add property `config.encryptor.password` with the password in your configuration file.
Use a reference to an external file : `file:<path_to_file>` as password value.

-------OUTPUT-------
Found and encrypt 1 setting(s) : db.default.password
```

This will encrypt all settings in the configuration file for you.
By default, it looks for a configuration file in current project. If needed,
that file can be overridden with parameter `--file="<path_to_file>"`.
Encryption settings (`algorithm`, `key-obtention-iterations`, ...) are
determinate from that configuration file. This can be overridden with
CLI arguments : `--algorithm="PBEWithMD5AndTripleDES"`, ...

## Database Settings

We can configure database connection settings with following properties:

```properties
# Database settings
# ~~~~~
# See hibernate documentation for connection parameters
db.default.ddl = update
db.default.url = jdbc:postgresql://localhost:5432/my-database
db.default.user = username
db.default.password = secret
```
(1) automatic schema generation option
(2) the jdbc url to connect to
(3) user name to be used to connect to the database server
(4) user password to authenticate the user

The `db.default.ddl` configuration property is used to customize the Hibernate database schema generation process, and
it can take the following values:

- _none_ : Does not perform any schema generation or validation
- _create_ - Creates the database schema from scratch. This will drop any existing tables and recreate them based on
the mappings defined in the Hibernate configuration.
- _create-drop_ - Creates the database schema and drops it when the SessionFactory is closed.
- _validate_ - Validates the database schema against the mappings defined in the Hibernate configuration.
This will check that the database schema is in sync with the mappings, but it will not make any changes to the schema.
- _update_ - Updates the database schema to reflect any changes made to the mappings defined in the Hibernate
configuration. This will add new tables or columns, but it will not drop any existing tables or columns.

Choose the right option by environment :

- Production: `none` or `validate` for stability.
- Development: `update` is the go-to for flexibility.
- Testing: `create` or `create-drop` gives you fresh data every test.

### Using a JNDI DataSource

By default, Axelor Open Platform applications manage their own database connection pool (HikariCP), using the above
database settings.

Alternatively, the application can use a `DataSource` managed by the servlet container and looked up by its JNDI name.

- Application configuration

First, remove the `db.default.url`, `db.default.user` and `db.default.password` settings from
`axelor-config.properties`, and set the JNDI name of the `DataSource`:

```properties
db.default.datasource = java:comp/env/ds/AxelorDS
```

Alternatively, the JNDI name can be set with the `non-jta-data-source` element  of `META-INF/persistence.xml`:

```xml
<?xml version="1.0" encoding="UTF-8" standalone="no"?>
<persistence version="3.0"
  xmlns="https://jakarta.ee/xml/ns/persistence" xmlns:xsi="http://www.w3.org/2001/XMLSchema-instance"
  xsi:schemaLocation="https://jakarta.ee/xml/ns/persistence https://jakarta.ee/xml/ns/persistence/persistence_3_0.xsd">
  <persistence-unit name="persistenceUnit" transaction-type="RESOURCE_LOCAL">
    <provider>org.hibernate.jpa.HibernatePersistenceProvider</provider>
    <non-jta-data-source>java:comp/env/ds/AxelorDS</non-jta-data-source>
    <shared-cache-mode>ENABLE_SELECTIVE</shared-cache-mode>
  </persistence-unit>
</persistence>
```

`db.default.datasource` takes precedence over `non-jta-data-source`.

IMPORTANT: When a `DataSource` is used, `db.default.ddl` is ignored. Use `hibernate.hbm2ddl.auto` instead, for example
`hibernate.hbm2ddl.auto = update` in `axelor-config.properties`. The `hibernate.hikari.*` settings don't apply either:
the connection pool is configured in the container.

- Tomcat configuration

Copy the database JDBC jar to `$CATALINA_HOME/lib`.

Then declare the `DataSource` in the context of the application, in
`$CATALINA_BASE/conf/Catalina/localhost/axelor-demo.xml` (the file name must match the context path of the application,
here `/axelor-demo`):

```xml
<Context>
  <Resource name="ds/AxelorDS" auth="Container"
      type="javax.sql.DataSource"
      factory="org.apache.tomcat.jdbc.pool.DataSourceFactory"
      maxActive="50"
      maxIdle="10"
      maxWait="10000"
      username="username"
      password="password"
      driverClassName="org.postgresql.Driver"
      url="jdbc:postgresql://localhost:5432/mydb"/>
</Context>
```

To share a `DataSource` between several applications, declare the `<Resource>` in the `<GlobalNamingResources>`
element of `conf/server.xml`, and link it in the application context with a `ResourceLink` element:

```xml
<Context>
  <ResourceLink global="ds/AxelorDS" name="ds/AxelorDS" type="javax.sql.DataSource"/>
</Context>
```

See Tomcat documentation for more details.

## Other Settings

- Key Name: Description: Default
- `application.name`: application name: My App
- `application.description`: application description:
- `application.version`: application version:
- `application.author`: application author:
- `application.copyright`: application copyright:
- `application.logo`: header logo. Should be 40px in height with transparent background: img/axelor.png
- `application.logo-dark`: (optional) dark header logo. Should be 40px in height with transparent background: `application.logo` or img/axelor-dark.png
- `application.icon`: website icon. Must be a multiple of 48px square for favicon compatibility: ico/favicon.ico
- `application.icon-dark`: (optional) dark website icon. Must be a multiple of 48px square for favicon compatibility: `application.icon` or ico/favicon.ico
- `application.home`: home website. Link to be used as home page link in user dropdown menu:
- `application.help`: online help. Link to be used in About page:
- `application.mode`: application deployment mode. Can be `prod` or `dev`: dev
- `application.theme`: CSS theme: default theme
- `application.locale`: default locale: system default
- `application.base-url`: base url of the application:
- `application.entity.sequence.default_allocation_size`: global default entity allocation size:
- `application.entity.sequence.<SEQUENCE_NAME>.allocation_size`: per-entity sequence allocation size:
- `application.polling-interval`: how often client polls in seconds (ie, menu tags fetch), < 1 means disabled: 10
- `application.multi-tenancy`: enable multi-tenancy: false
- `application.config-provider`: `if-feature` custom class:
- `application.domain-blocklist-pattern`: pattern to validate domain expressions:
- `application.script.cache.size`: Groovy scripts cache size: 500
- `application.script.cache.expire-time`: Groovy scripts cache entry expire time (in minutes): 10
- `application.script.timeout`: Groovy/JavaScript scripts execution timeout (in milliseconds): 300000
- `application.permission.disable-action`: whether to not check action permissions: false
- `application.permission.disable-relational-field`: whether to not check relational fields permissions: false
- `view.single-tab`: whether to use single tab layout: false
- `view.max-tabs`: define the maximum opened tabs allowed:
- `view.grid.selection`: set grid widget selection: `checkbox` or `none`: `checkbox`
- `view.allow-customization`: whether to disable views customization: true
- `view.adv-search.share`: whether to disable advance search sharing: true
- `view.adv-search.export-full`: whether to disable export full option in advance search: true
- `view.form.check-version`: whether to check version value for concurrent updates when switching tabs: false
- `view.collaboration.enabled`: whether to enable view collaboration (🏷️ EE only): true
- `view.collaboration.amqp.url`: AMQP 1.0 broker URL for view collaboration (🏷️ EE only):
- `view.collaboration.amqp.address`: AMQP 1.0 address for view collaboration (🏷️ EE only):
- `view.collaboration.amqp.source-address`: AMQP 1.0 source address for view collaboration (🏷️ EE only):
- `view.collaboration.amqp.target-address`: AMQP 1.0 target address for view collaboration (🏷️ EE only):
- `view.collaboration.amqp.username`: AMQP 1.0 broker username for view collaboration (🏷️ EE only):
- `view.collaboration.amqp.password`: AMQP 1.0 broker password for view collaboration (🏷️ EE only):
- `api.pagination.max-per-page`: define the maximum number of items per page, -1 means unlimited: 500
- `api.pagination.default-per-page`: define the default number of items per page: 40
- `application.openapi.enabled`: enable OpenAPI resource endpoint: true
- `application.openapi.scan.exclude.packages`: list of packages and any subpackages to exclude from OpenApi scans:
- `application.openapi.scan.exclude.classes`: list of classes to exclude from OpenApi scans:
- `application.openapi.scan.packages`: list of packages and any subpackages  to include in OpenAPI scans.|
- `application.openapi.scan.classes`: list of classes  to include in OpenAPI scans|
- `application.swagger-ui.enabled`: enable both OpenAPI resource endpoint and Swagger UI: true
- `application.swagger-ui.allow-try-it-out`: allow "Try it out" in Swagger UI: false
- `session.timeout`: session timeout (in minutes): 60
- `session.cookie.secure`: define session cookie as secure:
- `encryption.password`: encryption password : use unique, long, and complex string:
- `encryption.algorithm`: encryption algorithm (CBC or GCM): GCM
- `encryption.old-password`: old encryption password:
- `encryption.old-algorithm`: old encryption algorithm (CBC or GCM):
- `reports.design-dir`: external directory for birt report designs: {user.home}/.axelor/reports
- `reports.fonts-config`: custom fonts config path for birt report designs:
- `data.upload.dir`: storage path for upload files: {user.home}/.axelor/attachments
- `data.upload.temp-dir`: storage path for temporary files: {java.io.tmpdir}/.axelor
- `data.upload.max-size`: maximum upload size (in MB): 5
- `data.upload.filename-pattern`: upload filename pattern:
- `data.upload.allowlist.pattern`: allowlist file name pattern, only matching files will be allowed:
- `data.upload.blocklist.pattern`: blocklist file name pattern, matching files will be rejected:
- `data.upload.allowlist.types`: allowlist content type can be used to allow file upload with matching content:
- `data.upload.blocklist.types`: blocklist content type can be used to block file upload with matching content:
- `data.export.encoding`: data export encoding: UTF-8
- `data.export.max-size`: maximum number of records to export, -1 means unlimited: -1
- `data.export.fetch-size`: export fetch size: 500
- `data.export.separator`: default export separator: ';'
- `data.export.collections.enabled`: whether to export collections fields: false
- `data.export.collections.separator`: export separator for collections fields: ` \| `
- `data.export.locale`: define a fixed locale for all exports:
- `data.import.demo-data`: whether to import demo data for the application: true
- `data.store.provider`: FQN of a `Store` implementation:
- `template.search-dir`: template storage path for groovy template: {user.home}/.axelor/templates
- `cors.allow-origin`: comma-separated list of exact origins to allow (`scheme://host[:port]`) or `*`:
- `cors.allow-credentials`: whether credentials are supported (ignored with `*`): false
- `cors.allow-methods`: comma-separated list of methods to allow: GET,PUT,POST,DELETE,HEAD,OPTIONS
- `cors.allow-headers`: comma-separated list of headers to allow in a request: Origin,Accept,Authorization,X-Requested-With,X-CSRF-Token,Content-Type,Access-Control-Request-Method,Access-Control-Request-Headers
- `cors.expose-headers`: comma-separated list of headers to include in a response: X-CSRF-Token
- `cors.max-age`: how long the response from a pre-flight request can be cached by clients (in seconds): 1728000
- `quartz.enable`: whether to enable quartz scheduler: false
- `quartz.thread-count`: total number of threads in quartz thread pool: 3
- `quartz.job-store.class`: JobStore class (e.g., `org.quartz.impl.jdbcjobstore.JobStoreTX` for JDBC persistence): `org.quartz.simpl.RAMJobStore`
- `quartz.job-store.cluster-checkin-interval`: cluster check-in interval in milliseconds: `7500`
- `quartz.data-source.maximum-pool-size`: maximum number of connections for JDBC JobStore's data source: `quartz.thread-count`
- `quartz.data-source.connection-test-query`: SQL validation query for JDBC JobStore's data source:
- `quartz.data-source.idle-timeout`: idle connection discard time in milliseconds for JDBC JobStore's data source: `0` (disabled)
- `mail.smtp.host`: smtp server host:
- `mail.smtp.port`: smtp server port:
- `mail.smtp.user`: smtp login username:
- `mail.smtp.password`: smtp password:
- `mail.smtp.channel`: smtp encryption channel (starttls or ssl):
- `mail.smtp.timeout`: smtp socket read timeout: 60000
- `mail.smtp.connection-timeout`: smtp socket connection timeout: 60000
- `mail.smtp.from`: default from attribute:
- `mail.smtp.properties.<java-mail-property>`: additional java mail properties:
- `mail.imap.host`: imap server host:
- `mail.imap.port`: imap server port:
- `mail.imap.user`: imap login username:
- `mail.imap.password`: imap password:
- `mail.imap.channel`: imap encryption channel (starttls or ssl):
- `mail.imap.timeout`: imap socket read timeout: 60000
- `mail.imap.connection-timeout`: imap socket connection timeout: 60000
- `mail.imap.properties.<java-mail-property>`: additional java mail properties:

All specified path can use special variables:

- `{user.home}`: reference to the home directory, `System.getProperty("user.home")`
- `{java.io.tmpdir}`: reference to the tmp directory, `System.getProperty("java.io.tmpdir")`
- `{year}`: current year, `YYYY` format
- `{month}`: current month, from `1` to `12`
- `{day}`: current day, from `1` to `31`

The differences between `prod` and `dev` mode are:

- use minify js/css file.
- use browser cache.
- don't display technical popup.

## Example configuration

Here is a complete configuration file with default values

```properties
```

## JPA/Hibernate Configuration

The `persistence.xml` located under `src/main/resources/META-INF` provides
JPA/Hibernate configuration.

A minimal persistence xml file is required to confirm JPA requirements:

.persistence.xml
```xml
<?xml version="1.0" encoding="UTF-8" standalone="no"?>
<persistence version="3.0"
  xmlns="https://jakarta.ee/xml/ns/persistence" xmlns:xsi="http://www.w3.org/2001/XMLSchema-instance"
  xsi:schemaLocation="https://jakarta.ee/xml/ns/persistence https://jakarta.ee/xml/ns/persistence/persistence_3_0.xsd">
  <persistence-unit name="persistenceUnit" transaction-type="RESOURCE_LOCAL">
    <provider>org.hibernate.jpa.HibernatePersistenceProvider</provider>
    <shared-cache-mode>ENABLE_SELECTIVE</shared-cache-mode>
  </persistence-unit>
</persistence>
```

Some JPA/Hibernate configurations can also be set in `axelor-config.properties` file :

- `hibernate.hikari.minimumIdle`: minimum number of idle connections to maintain in the pool: 5
- `hibernate.hikari.maximumPoolSize`: maximum size that the pool is allowed to reach: 20
- `hibernate.hikari.idleTimeout`: maximum amount of time that a connection is allowed to sit idle in the pool: 300000
- `hibernate.jdbc.batch_size`: maximum number of statements batch together before asking the driver to execute the batch: 20
- `hibernate.jdbc.fetch_size`: JDBC fetch size: 20

All others `hibernate.*` properties are also passed to Hibernate.

## Persistence Cache Configuration

Property `jakarta.persistence.sharedCache.mode` can be used to enable or disable second level caching.

Following keys can be used :

- `ALL` : Entities are always cached even if marked as non-cacheable.
- `ENABLE_SELECTIVE` : Entities are not cached unless explicitly marked as cacheable
(with the `@Cacheable` annotation). This is the recommended configuration.
- `DISABLE_SELECTIVE` : Entities are cached unless explicitly marked as non-cacheable.
- `NONE` (or anything else) : Completely disable second-level cache.

`jcache` is used as second-level cache provider (default value for `hibernate.cache.region.factory_class`).

By default, the `Caffeine` implementation is used with pre-configured settings defined in `application.conf`. If you need to customize or override these settings, you can add and edit `application.conf` in your application resources.

The default configuration defines the following cache regions and settings:

- Region Name: Max Size: Expire After Write: Expire After Access

- `default` (fallback for all other regions)
- 1000
- 10m
- -

- `default-update-timestamps-region`
- Unbounded
- -
- -

- `default-query-results-region`
- 100
- -
- -

- `com.axelor.auth.db.User`
- 500
- -
- 24h

- `com.axelor.auth.db.Group`
- 200
- -
- 24h

- `com.axelor.auth.db.Role`
- 200
- -
- 24h

- `com.axelor.auth.db.Permission`
- 10000
- -
- 24h

There are also popular caching libraries such as Ehcache,
Hazelcast, Redis or Infinispan that can be used instead of
`Caffeine` by specifying properties `hibernate.cache.region.factory_class` and `hibernate.javax.cache.provider` :

*Infinispan :*
```gradle
implementation "org.infinispan:infinispan-hibernate-cache-v66:${infinispan_version}"
implementation "org.infinispan:infinispan-core:${infinispan_version}"
implementation "org.infinispan:infinispan-jcache:${infinispan_version}"
```
```properties
hibernate.cache.region.factory_class = infinispan
hibernate.cache.infinispan.cfg = org/infinispan/hibernate/cache/commons/builder/infinispan-configs-local.xml
```

*Redis :*

Redis is built-in and doesn't need external dependencies.

```properties
# Use RedissonRegionFactory/RedissonRegionNativeFactory or any subclass
hibernate.cache.region.factory_class = org.redisson.hibernate.RedissonRegionFactory

# Make sure to add `/redisson.yaml` config in classpath
# Alternatively, you can specify config file path
hibernate.cache.redisson.config = /path/to/redisson.yaml

# Optional cache settings
# Max size of cache (not supported by RedissonRegionNativeFactory)
hibernate.cache.redisson.entity.eviction.max_entries = 10000
# Time to live per cache entry in milliseconds
hibernate.cache.redisson.entity.expiration.time_to_live = 600000
# Max idle time per cache entry in milliseconds (not supported by RedissonRegionNativeFactory)
hibernate.cache.redisson.entity.expiration.max_idle_time = 300000
```

When a Redisson-based region factory is used (`RedissonRegionFactory`), default cache region settings equivalent to the Caffeine defaults above are applied.
With the native eviction version (`RedissonRegionNativeFactory`), only time-to-live settings are supported, so it is applied in place of the max idle time.
Any `hibernate.cache.redisson.*` settings defined in the application configuration take precedence over these defaults.

More details on Redisson Hibernate Cache documentation.

Instead of manually setting `hibernate.cache.region.factory_class`, you can set `application.cache.provider = redisson` or `application.cache.hibernate.provider = redisson` for better integration by reusing the same Redisson client across all the app components. See Global and Component-specific Cache Configurations.

*Hazelcast :*
```gradle
implementation "com.hazelcast:hazelcast:${hazelcast_version}"
```
```properties
hibernate.javax.cache.provider = com.hazelcast.cache.impl.HazelcastServerCachingProvider
# You may need to add `-Dhazelcast.ignoreXxeProtectionFailures=true` system property
```

*Ehcache :*
```gradle
implementation "org.ehcache:ehcache:${ehcache_version}"
```
```properties
hibernate.javax.cache.provider = org.ehcache.jsr107.EhcacheCachingProvider
```

Make sure to add required dependencies if you want to use another caching library. Refer to providers docs for
extensive configuration : all properties prefix by `hibernate.` will be used.

## Global and Component-specific Cache Configurations

The application supports different cache providers that can be applied globally or for specific components (Hibernate, Shiro).
In the default cache configuration, the application globally uses Caffeine cache.
The cache configuration allows to override those defaults, and is done through the following properties:

```properties
# Global cache configuration applied to Hibernate, Shiro and internal components
# ~~~~~
# Global cache provider: default/caffeine/redisson/redisson-native
application.cache.provider = redisson
# Global cache configuration for specified provider (if required by provider): either on filesystem or resource in classpath
application.cache.config.path = redisson.yaml

# Hibernate-specific cache configuration (takes precedence over global cache configuration)
# ~~~~~
#application.cache.hibernate.provider = redisson
#application.cache.hibernate.config.path = redisson.yaml

# Shiro-specific cache configuration (takes precedence over global cache configuration)
# ~~~~~
#application.cache.shiro.provider = redisson
#application.cache.shiro.config.path = redisson.yaml
```

The cache configuration currently supports these providers:

- `default` - Use default caching implementation
- `caffeine` - Use Caffeine caching (same as default)
- `redisson` - Use Redis/Valkey through Redisson client using scripted eviction
- `redisson-native` - Use Redis/Valkey through Redisson client using native eviction

Redisson native eviction allows to clean up expired map entries on Redis side instead of using a scheduled task.
It requires HPEXPIRE command support (Redis 7.4+ and Valkey 9.0+) and is currently supported for app-level cache and Hibernate cache, but not for Shiro cache.

For global cache configuration, using one of those names will use the appropriate internal customized providers for each component for optimal usage (such as reusing the same Redisson instance).

In the case of component-specific configurations (Hibernate, Shiro), you also have the option to specify the provider as fully-qualified class name in case you have custom requirements. For Hibernate, it can be either a `org.hibernate.cache.spi.RegionFactory` or `javax.cache.spi.CachingProvider` for JCache usage. For Shiro, it should be a `javax.cache.spi.CachingProvider` for JCache usage only.

When using Caffeine, there is no cache provider configuration to provide.

When using Redisson, there are two ways to provide Redisson configuration:

1) Specify the path to a configuration file (defaults to `redisson.yaml`).
Use `application.cache.config.path` for application-global cache configuration file, `application.cache.hibernate.config.path` for Hibernate-specific cache configuration file, and `application.cache.shiro.config.path` for Shiro-specific cache configuration file.
Make sure your configuration file exists either in classpath or on file system.

Example Redisson configuration file `redisson.yaml`:

```yaml
singleServerConfig:
  address: "redis://127.0.0.1:6379"
  idleConnectionTimeout: 10000
  connectTimeout: 10000
  timeout: 3000
  retryAttempts: 3
  retryInterval: 1500
threads: 16
nettyThreads: 32
codec: !<org.redisson.codec.SerializationCodec> {}
```

2) Specify the configuration values directly within `axelor-config.properties`.
Use `application.cache.config.` prefix for application-global cache configuration, `application.cache.hibernate.config.` prefix for Hibernate-specific cache configuration, and `application.cache.shiro.config.` prefix for Shiro-specific cache configuration.
Configuration sub-keys are used to programmatically set the Redisson configuration via Java reflection.
The syntax for values differs slightly from the YAML Redisson configuration file, such as using comma-separated strings for lists and plain fully-qualified class names for bean instances.

Example embedded Redisson configuration:

```properties
application.cache.config.single-server-config.address = redis://127.0.0.1:6379
application.cache.config.single-server-config.idle-connection-timeout = 10000
application.cache.config.single-server-config.connect-timeout = 10000
application.cache.config.single-server-config.timeout = 3000
application.cache.config.single-server-config.retry-attempts = 3
application.cache.config.single-server-config.retry-interval = 1500
application.cache.config.threads = 16
application.cache.config.netty-threads = 32
application.cache.config.codec = org.redisson.codec.SerializationCodec
```

See Redisson configuration documentation for details about Redisson configuration.

See AxelorCache for cache usage in application code.

When using a distributed cache (such as Redisson), cached entity data is stored externally in serialized form. After changing your entities (e.g. installing or upgrading modules, or adding, removing or altering fields) or after editing the database manually, previously cached data may become incompatible or stale. In such cases, you must manually clear the distributed cache (e.g. flush the Redis/Valkey instance) to avoid deserialization errors or inconsistent data.

## Global Context Configuration

Besides the static configuration values, we can also provide configuration for
the dynamic global context with `context.` prefix. It's used by actions and script
handlers when evaluating expressions and domain filters. The values can be
referenced from expressions with special variable `\\__config__`.

```properties
# Custom context
# ~~~~~

# instance
context.hello = com.axelor.script.TestContext

# instance method
context.world = com.axelor.script.TestContext:hello

# static method
context.some = com.axelor.script.TestContext:staticMethod

# static field
context.thing = com.axelor.script.TestContext:STATIC_FIELD

# static values
context.flag = true
context.string = some static text value
context.number = 100
```

Now, we can use them in expressions like this:

```xml
<field ... value="#{__config__.hello.message}" />
<field ... value="#{__config__.world}" />
<field ... value="#{__config__.some}" />
<field ... value="#{__config__.thing}" />
<field ... value="#{__config__.flag}" />
```
(1) calls getter on the instance
(2) calls an instance method
(3) calls a static method
(4) public static final field value
(5) any constant value

## Custom Logo/Icon

Special context settings `context.appLogo` and `context.appIcon` can be used to dynamically change
header logo and website icon per user. For example:

```properties
context.appLogo = com.axelor.custom.AppService:getLogo
context.appIcon = com.axelor.custom.AppService:getIcon
```

The `appLogo`/`appIcon` methods can optionally accept a `String mode` parameter : either `light` or `dark` or if null,
assuming default `light` is used. Methods should return either:

- a string, link to logo/icon file (eg. `img/my-logo.png`, `ico/my-icon.ico`)
- an instance of `MetaFile` pointing to the logo/icon file

Here is an example in case it returns a `MetaFile`:

```java
public class AppService {

  public MetaFile getLogo(String mode) {
    return Optional.ofNullable(AuthUtils.getUser())
            .map(User::getActiveCompany)
            .map(company -> "dark".equals(mode) ? company.getDarkLogo() : company.getLogo())
            .orElse(null); // Returning null will show default application logo.
  }
}
```

If return value is null, it will show default logo/icon specified
with `application.logo`/`application.logo-dark` and `application.icon`/`application.icon-dark` in configuration file.

## Custom Login Page

You can customize the login page via the properties `application.sign-in.*`.

- **logo**: Set a custom logo for the login page if you require a different one from `application.logo`.
- **logo-dark**: Set a custom dark logo for the login page if you require a different one from `application.logo-dark`.
- **title**: Add a translatable HTML title that appears after the logo.
- **footer**: Add a translatable HTML footer that appears after the form login panel.
- **username field**: Configure the username field's title, title visibility, placeholder and icon.
- **password field**: Configure the password field's title, title visibility, placeholder and icon.
- **tenant field**: Configure the tenant field's title and title visibility.
- **custom buttons**: Add extra buttons inside the form login panel with customizable titles, types, variants, icons and links.
- **submit button**: Customize the login submit button's title, type, variant, and icon.

```properties
# Absolute or relative URL to have a login logo different from `application.logo`/`application.logo-dark`.
application.sign-in.logo = url
application.sign-in.logo-dark = url
# Translatable sanitized HTML, shown after the logo in the form login panel.
application.sign-in.title = html
# Translatable sanitized HTML, shown after the form login panel.
application.sign-in.footer = html

# Show or hide the username field title.
application.sign-in.fields.username.show-title = true (default) | false
# Title for the username field, default is `Username`.
application.sign-in.fields.username.title = translatable text
# Placeholder text for the username field, default is empty.
application.sign-in.fields.username.placeholder = translatable text
# Bootstrap or Material icon name or `none` to disable, shown as start adornment.
application.sign-in.fields.username.icon = none (default)

# Show or hide the password field title.
application.sign-in.fields.password.show-title = true (default) | false
# Title for the password field, default is `Password`.
application.sign-in.fields.password.title = translatable text
# Placeholder text for the password field, default is empty.
application.sign-in.fields.password.placeholder = translatable text
# Bootstrap or Material icon name or `none` to disable, shown as start adornment.
application.sign-in.fields.password.icon = none (default)

# Show or hide the tenant field title.
application.sign-in.fields.tenant.show-title = true (default) | false
# Title for the tenant field, default is `Tenant`.
application.sign-in.fields.tenant.title = translatable text

##
# Extra buttons inside the form login panel using custom button names.
##
# Title for the custom button.
application.sign-in.buttons.<button-name>.title = text
# Use Button or Link component.
application.sign-in.buttons.<button-name>.type = button (default) | link
# Variant for button styling.
application.sign-in.buttons.<button-name>.variant = primary|secondary|success|danger|info|warning|light|dark
# Bootstrap or Material icon name, shown before the title.
application.sign-in.buttons.<button-name>.icon = icon_name
# Absolute or relative URL with `:username` support.
application.sign-in.buttons.<button-name>.link = url
# Number relative to the Login button (< 0 for before, >= 0 for after).
application.sign-in.buttons.<button-name>.order = order

##
# Use `submit` button name to customize the Login submit button.
##
# Title for the submit button.
application.sign-in.buttons.submit.title = Sign in
# Type of the submit button.
application.sign-in.buttons.submit.type = button
# Variant for the submit button styling.
application.sign-in.buttons.submit.variant = primary
# Icon for the submit button, default is none.
application.sign-in.buttons.submit.icon = none
```

Note that the properties file is not a source for extracting translations. So, for your translatable texts, you can add your translations to `custom_<language>.csv` files.

For links, you may use `:username` in the URL to have the username as a parameter.

## Password Requirements

Password policies enforce constraints on passwords when a user sets or changes their password.

### Built-in Policies

Three policies are active by default.

Two of them are *mandatory* and cannot be disabled via configuration:

`length`::
Passwords must be at least 8 characters long. Leading and trailing spaces are ignored to prevent
space-padding bypasses. The minimum length is configurable:

```properties
user.password.length.min = 8
```

NOTE: The password field in the database has a minimum column length of 4 characters. Configuring
a value below this threshold has no effect - the policy will silently enforce 4 as the minimum.
It is recommended to always keep this value at or above the default of 8.

`notSame`::
A new password must differ from the user's current password. This policy is always enforced and
has no configuration parameters.

The third default policy is active by default but can be disabled:

`notCode`::
The password must not contain the user's login code (case-insensitive substring check).

```properties
# Disable the "must not contain login code" check
user.password.notCode.enabled = false
```

### Opt-in Policies

Several additional policies are available but disabled by default. They are designed to cover
common security requirements without imposing them on all deployments. Each policy is identified
by a short ID and can be switched on with a single property:

```properties
user.password.<policy-id>.enabled = true
```

The available opt-in policies are:

`digits`::
Requires the password to contain a minimum number of digit characters.

```properties
user.password.digits.enabled = true
user.password.digits.min = 1
```

`lowerCase`::
Requires the password to contain a minimum number of lowercase letters.

```properties
user.password.lowerCase.enabled = true
user.password.lowerCase.min = 1
```

`upperCase`::
Requires the password to contain a minimum number of uppercase letters.

```properties
user.password.upperCase.enabled = true
user.password.upperCase.min = 1
```

`specialChars`::
Requires the password to contain a minimum number of special (non-alphanumeric) characters.

```properties
user.password.specialChars.enabled = true
user.password.specialChars.min = 1
```

`pattern`::
Requires the password to match a custom regular expression.

```properties
user.password.pattern.enabled = true
user.password.pattern.value = (?=.*[A-Z])(?=.*\d).+
```

`score`::
Requires the password to reach a minimum strength score (0 = very weak, 4 = very strong) as
computed by the zxcvbn library.

```properties
user.password.score.enabled = true
user.password.score.min = 2
```

### Custom Password Policy

You can provide your own password policy by implementing the `PasswordPolicy` interface :

```java
import com.axelor.auth.db.User;
import com.axelor.auth.password.PasswordPolicy;
import com.axelor.auth.password.policy.InvalidPolicy;
import com.axelor.auth.password.policy.PolicyDescription;
import jakarta.annotation.Nullable;
import jakarta.inject.Singleton;

@Singleton
public class MyCustomPasswordPolicy implements PasswordPolicy {

  private static final String ID = "my-custom";
  private static final String DESCRIPTION = "My custom password policy";
  private static final String ERROR_MESSAGE = "must meet custom requirements";

  @Override
  public String getPolicyId() {
    return ID;
  }

  @Override
  public InvalidPolicy validate(@Nullable User user, String password) {

    if (!meetsMyRequirements(password)) {
      return new InvalidPolicy(ERROR_MESSAGE);
    }
    return null;
  }

  private boolean meetsMyRequirements(String password) {
    // your logic here
    return true;
  }

  @Override
  public PolicyDescription getDescription() {
    return new PolicyDescription(ID, DESCRIPTION);
  }
}
```

The `validate` method should return `null` if the password is valid, or an `InvalidPolicy` instance carrying the error
message otherwise.

If the policy should be configurable via `user.password.<id>.enabled`, override `getPolicyId()` and optionally
`isEnabledByDefault()`:

```java
@Override
public String getPolicyId() {
  return "myPolicy"; // maps to user.password.myPolicy.enabled
}

@Override
public boolean isEnabledByDefault() {
  return false; // opt-in policy
}
```

Then, in your application's Guice module, add the policy :

```java
public class MyModule extends AxelorModule {

  @Override
  protected void configure() {
    addPasswordPolicy(MyCustomPasswordPolicy.class);
    //...
  }
}
```

The policy will be picked up automatically by the password manager alongside the built-in policies.

## Password Reset

There is built-in support for password reset functionality. This allows users to request a password reset link if they
have forgotten their password. This feature can be configured using the following properties:

- Property: Description: Default
- `application.reset-password.enabled`: Whether to enable the password reset feature from the login page: true
- `application.reset-password.max-age`: Maximum validity period of password reset tokens in minutes: 30

### User Experience

When enabled, a "Forgot password?" link appears on the login page. Users can click this link to enter their email
address and request a password reset link. The link remains valid for the duration specified by
`application.reset-password.max-age`.

### Security Considerations

In production mode, to prevent host injection attacks, the password reset feature requires a configured application
host. It will not use the request host to determine the application's base URL when creating password reset links.
This means:

- The `application.base-url` configuration is required in most cases.
- Exception: When multi-tenancy is enabled, the system uses the first host in the `hosts` configuration for each tenant
instead.

%% https://docs.axelor.com/adk/8.2/dev-guide/application/develop.html

# Development

In this chapter, we will see how to develop axelor applications effectively.

## Requirements

Please check the getting started guide for
pre-requisites and configuring your favourite IDE.

## Run the application

The embedded server is easiest way to run the application during development.

Run the following command in terminal:

```sh
$ ./gradlew --no-daemon run
```

IMPORTANT: always execute run task with gradle using `--no-daemon` to avoid application clean up issues (known gradle problem)

After a few seconds, you should see some logs and at the end something like this:

```text
...
Ready to serve...

Running at http://localhost:8080/axelor-demo
```

Open the given link in your browser and log in

The run task accepts the following command line options:

- `--port <number>` : alternative port, default to 8080
- `--debug-jvm` : start application in debug mode waiting for debugger on `5005` port. Attach your
favourite Java debugger on this port to start debugging.
- `--config <path>` : specify the application config file path

## XML Hotswap

If you run the app in debug mode as mentioned above, changes to XML views
are hot reloaded. However, you still have to refresh current view with browser refresh button.

Moreover, this feature is experimental and has limitations. For example, it can only detect
XML file changes once the application is started. Any changes done before application start
are not recognized. That issue will be resolved in upcoming releases.

%% https://docs.axelor.com/adk/8.2/dev-guide/application/file-storage.html

# Files Storage

## Upload files

Used to store uploaded files.

### File System

The file system object store is the easiest to get started with. This is also the default
implementation to store uploaded files.

It uses a file system (local or a mounted share) to store files. It can be configured using
the following property:

```properties
# Storage path for uploaded files
data.upload.dir = {user.home}/.axelor/attachments
```

### S3 Object Storage

Simple storage service (S3) is a cloud-based storage solution that can be used to store files.

It can be configured using the following properties:

```properties
data.object-storage.enabled = true
data.object-storage.endpoint = 127.0.0.1:9000
data.object-storage.path-style = true
data.object-storage.secure = true
data.object-storage.access-key = my-access-key
data.object-storage.secret-key = my-secret-key
data.object-storage.bucket = files
data.object-storage.region =
data.object-storage.encryption =
data.object-storage.encryption-kms-key-id =
data.object-storage.storage-class =

data.object-storage.cache.enabled =
data.object-storage.cache.max-entries =
data.object-storage.cache.time-to-live =
data.object-storage.cache.clean-frequency =
```

- Setting: Description: Default value

- enabled: Enable or disable object storage: false
- endpoint: URL of the S3 service such as 127.0.0.1:9000:
- path-style: Set to true to use `host/bucket/object` style paths instead of `bucket.host/object`: false
- secure: Set to true to use secure connection (`https`): true
- access-key: Access key (aka user ID) of an account in the S3 service:
- secret-key: Secret key (aka password) of an account in the S3 service:
- bucket: The bucket name; should follow these rules:
- region: S3 region:
- encryption: Encryption mode: `SSE-S3` or `SSE-KMS`:
- encryption-kms-key-id: KMS key ID. Only needed when `SSE-KMS` in `encryption`:
- cache.enabled: Enable or disable S3 cache: true
- cache.max-entries: Maximum number of entries in cache, -1 means unlimited: 2000
- cache.time-to-live: Time-to-live of a cache entry, in seconds, -1 means unlimited: 600
- cache.clean-frequency: Number of hits from which the cache is cleaned, -1 means disabled: 1000

NOTE: This is a generic implementation that supports S3 compatible object storage service only. It is built on top of
the MinIO Java Client, which implements the standard S3 API. As a result, it should work seamlessly with most object
storage providers that expose an S3-compatible interface. It is not tied to any specific cloud provider and does not
rely on proprietary extensions. It focuses on portability and standard S3 functionality such as object upload,
download, deletion. See Custom Store bellow create your own implementation of the Store interface to
integrate non-S3-compatible storage service.

#### Credentials provider chain

When `access-key` and `secret-key` are not specified, an AWS credentials provider chain will be used instead.
The following credentials will be tried in this order:

1. IAM roles for Amazon EC2 (`data.object-storage.iam-aws.custom-endpoint`)
2. Amazon AWS credentials file (`data.object-storage.aws-config.filename` and `data.object-storage.aws-config.profile`)
3. Amazon AWS environment variables

Here are the AWS-specific configuration properties:

```properties
// Optional custom endpoint to fetch IAM role credentials
data.object-storage.iam-aws.custom-endpoint =

// Optional Amazon AWS credentials file
data.object-storage.aws-config.filename =
// Optional Amazon AWS credentials profile
data.object-storage.aws-config.profile =
```

- Setting: Description

- iam-aws.custom-endpoint: Custom endpoint to fetch IAM role credentials
- aws-config.filename: AWS credentials file
- aws-config.profile: AWS credentials profile

All the AWS-specific properties are usually left empty, unless you have special requirements.

### Custom Store

`data.store.provider` property allows setting FQN of a `Store` implementation so that a custom storage system can be used. The
class should implement `com.axelor.file.store.Store` and has a no-arg constructor.

## Temp files

To deal with temporary files, the following property can be configured as a dedicated directory:

```properties
# Storage path for temp files (defaults to `{java.io.tmpdir}/.axelor`)
data.upload.temp-dir = {user.home}/.axelor-temp
```

Then use `com.axelor.file.temp.TempFiles` to deal with temporary files and directories:

```java
// Create a temporary file
Path tempFile = TempFiles.createTempFile();

// Create a temporary directory
Path tempFile = TempFiles.createTempDir();
```

Files will be created under subdirectory `tmp_files` of `data.upload.temp-dir`.

%% https://docs.axelor.com/adk/8.2/dev-guide/application/index.html

# Overview

In this chapter, we'll see about the application & module structures.

## Application

An application is nothing but a configuration of a set of modules. The modules
are built-time packages handled with Gradle build system.

Here is a directory structure of a typical axelor application:

**Directory Structure**
```text
axelor-demo
└── src
│   └── main
│       ├── java
│       └── resources
│           ├── axelor-config.properties
│           └── META-INF
│               └── persistence.xml
├── gradle
│   └── wrapper
│       ├── gradle-wrapper.jar
│       └── gradle-wrapper.properties
├── modules
├── gradlew
├── gradlew.bat
├── settings.gradle
└── build.gradle
```
(1) The application config file
(2) The minimal persistence xml file to confirm JPA requirement
(3) The directory to keep gradle wrapper files
(4) The directory to keep module projects
(5) The shell and batch scripts to execute the build with wrapper
(6) The gradle settings script
(7) The gradle build script

The `modules` directory contains application specific feature modules. First,
let's see about some important files here before checking module structure.

The `build.gradle` file is a build script used by gradle to build
the application.

.build.gradle
```gradle
plugins {
  id 'com.axelor.app' //
}

axelor { //
  title = 'Axelor DEMO'
}

allprojects {

  group = 'com.axelor'
  version = '1.0.0'

  java {
    toolchain {
      languageVersion = JavaLanguageVersion.of(21) //
    }
  }

  afterEvaluate {
    test {
      useJUnitPlatform() //
      beforeTest { descriptor ->
        logger.lifecycle('Running: ' + descriptor)
      }
    }
  }
}

dependencies {
  // add dependencies
  implementation project(':axelor-contact') //
}
```
(1) Use axelor application plugin
(2) The application project config
(3) Use Java 21
(4) Use JUnit5 for unit testing
(5) Add dependencies

The `com.axelor.app` gradle plugin defines an extension point `axelor` where
we can define various properties.

- title - display title for the application
- description - a short description of the application

Another important build script is the `settings.gradle` where we configure
the gradle build and aggregates all the feature module projects to be used
in current build process:

.settings.gradle
```gradle
pluginManagement {
  repositories {
    mavenCentral()
  }
  plugins {
    id 'com.axelor.app' version '8.0.+'
  }
}

dependencyResolutionManagement {
  repositories {
    mavenCentral()
    ivy {
      name = "Node.js"
      setUrl("https://nodejs.org/dist/")
      patternLayout {
        artifact("v[revision]/[artifact](-v[revision]-[classifier]).[ext]")
      }
      metadataSources {
        artifact()
      }
      content {
        includeModule("org.nodejs", "node")
      }
    }
  }
}

rootProject.name = 'axelor-demo'

// Include modules
include 'modules:axelor-contact'
```
(1) The axelor app gradle plugin version
(2) Use maven central
(3) The Node.js repository

The `include 'modules:axelor-contact'` line tells gradle to include the module
`axelor-contact` in current build cycle. It is required to list all the modules
used by the application in `settings.gradle` file.

### Axelor Enterprise edition usage

The application also comes with an enterprise edition that brings new features such as studio, global search support,
advance import/export, etc... Documentation for EE-specific features is marked with: `(🏷️ EE only)`

To use the enterprise edition :

1. Contact the sales team to obtain a commercial license

2. Configure the registry

.~/.gradle/gradle.properties
```properties
axelor_ee_registry_url=https://repository.axelor.com/nexus/repository/maven-enterprise/
axelor_ee_registry_user=<your-username>
axelor_ee_registry_password=<your-password>
```

3. Add EE maven repository to the project :

.settings.gradle
```gradle
pluginManagement {
  repositories {
    //...
    mavenCentral()
    maven {
      url = uri(providers.gradleProperty("axelor_ee_registry_url").get())
      credentials {
        username providers.gradleProperty("axelor_ee_registry_user").get()
        password providers.gradleProperty("axelor_ee_registry_password").get()
      }
    }
  }
}

dependencyResolutionManagement {
  repositories {
    //...
    mavenCentral()
    maven {
      url = uri(providers.gradleProperty("axelor_ee_registry_url").get())
      credentials {
        username providers.gradleProperty("axelor_ee_registry_user").get()
        password providers.gradleProperty("axelor_ee_registry_password").get()
      }
    }
  }
}
```

4. Enable enterprise edition in `gradle.properties` file:

.gradle.properties
```properties
axelor.platform.ee = true
```

5. Build the application : `./gradlew -xtest clean build`

### AOP dependencies resolution

By default, Gradle resolves dependency version conflicts by using the newest version
of the library. This is generally ok, but sometimes, depending on the modules used and
on AOP versions used when they have been published, it may use an unwanted version.

In order to avoid using an AOP version coming from transitive dependencies (selected by Gradle)
and thus using the AOP version defined in the project itself, apply the `DependenciesSupport`
plugin on the root project:

.build.gradle
```gradle
apply plugin: com.axelor.gradle.support.DependenciesSupport
```

### Changelog plugin

AOP provides a Gradle plugin to simplify changelog management.

Each entry of the `CHANGELOG.md` file is generated from files in the `changelogs/unreleased/` folder.

The file is expected to be a YAML file in the following format:

```yaml
---
title: Some text
type: feature
description: |
  some description here
  with more details.

  And some details about breaking changes
  and migrations steps.

  ```sql
  UPDATE some_table SET foo = 'bar';
  ```
```

Where:

- `title`: describe the entry. (Mandatory)
- `type`: type of the entry (feature, fix, ...). (Mandatory)
- `description`: provide detail description about the changes including
migration steps if any. (Optional)

The plugin will parse all entries in the `changelogs/unreleased/` folder to generate the changelog
of the version in `CHANGELOG.md`. The unreleased entries are also automatically removed.

To use the plugin, in your `build.gradle`:
```gradle
apply plugin: com.axelor.gradle.support.ChangelogSupport
```

Plugin can be configured with the following properties set in the `changelog` extension:

```gradle
changelog {
  version = "${project.version}"
  output.set(file("CHANGELOG.md"))
  inputPath.set(file("changelogs/unreleased"))
  types.set(["Feature", "Change", "Deprecate", "Remove", "Fix", "Security"])
  header.set("${version.get()} (${new Date().format("yyyy-MM-dd")})")
}
```

- Property: Description: Default

- `version`: Current version: current project version
- `output`: Path to the changelog file: CHANGELOG.md
- `inputPath`: Path of the unreleased entries: changelogs/unreleased/
- `types`: List of types: ["Feature", "Change", "Deprecate", "Remove", "Fix", "Security"]
- `header`: Header value when generating changelog for the current version: "${version.get()} (${new Date().format("yyyy-MM-dd")})"
- `allowNoEntry`: Whether to allow generating changelog without entries: false
- `defaultContent`: The content of the generated changelog if there is no entries (for example, `No notable changes`):

To generate the `CHANGELOG.md` with unreleased entries, run the following Gradle task:

```shell
./gradlew generateChangelog
```

NOTE: `--preview` argument can also be used to preview the generated changelog without deleting/updating files.

### Check duplicate classes plugin

Duplicate classes in classpath can cause unexpected behavior at runtime. Generally, they come from transitive
dependencies, and most of the time we want to exclude them. The plugin checks whether different artifacts in a
configuration provide the same classes.

The plugin is automatically applied by the `AxelorPlugin`. If the module isn't an Axelor module, plugin can be
manually applied : `apply plugin: com.axelor.gradle.support.DuplicatedClassSupport`

Plugin can be configured with the following properties :

```gradle
checkDuplicateClasses {
  ignoreFailures = false
  excludes = ["jakarta-action-api.*"]
  classpathToScan = configurations.runtimeClasspath
}
```

- Property: Description: Default

- `ignoreFailures`: Fails the build if any duplicate classes are found or not: false
- `excludes`: List of excluded jar name (regex): []
- `classpathToScan`: The classpath to scan: runtimeClasspath

The check is performed by the task `checkForDuplicateClasses`. In output, it will print all libraries in conflicts.

## Module

The application project generally doesn't provide any implementation logic.
The functionalities should be provided by creating modules.

A module is again a gradle sub project. Usually created inside `modules` directory.
However, you can use any directory structure. See gradle multi-project builds
documentation for more details.

Now let's see what a feature module directory structure looks like:

**Directory Structure**
```text
axelor-contact
├── build.gradle
└── src
    ├── main
    │   ├── java
    │   └── resources
    │       ├── domains
    │       ├── views
    │       └── i18n
    └── test
        ├── java
        └── resources
```
(1) The gradle build script
(2) The main sources
(3) The XML resources for domain object definitions
(4) The XML resources for object view definitions
(5) The CSV files with translations
(6) The unit test sources

You can see the module structure follows standard maven/gradle directory
structure.

Let's see the `build.gradle` script for the module.

.modules/axelor-contact/build.gradle
```groovy
plugins {
  id 'com.axelor.app' //
}

axelor { //
  title = "Axelor :: Contact"
}
```
(1) The gradle plugin for module project
(2) The module project configuration

The `com.axelor.app` plugin defines an extension point `axelor` where we
define various properties.

- title - display title for the module
- description - a short description about the module

%% https://docs.axelor.com/adk/8.2/dev-guide/application/logging.html

# Logging

Axelor Open Platform use logback as logging framework.

## Configuration

Axelor Open Platform will auto configure logging so there is no need
for any custom logging configuration file `logback.xml` unless you want
total control over how to log (it's still possible).

Generally, we will configure logging from `axelor-config.properties` files:

```properties
# Storage path of logs files
logging.path = {user.home}/.axelor/logs

# Format of file log message
logging.pattern.file = %d{yyyy-MM-dd HH:mm:ss.SSS} %5p ${PID:- } --- [%t] %-40.40logger{39} : %m%n

# Format of console log message
logging.pattern.console = %clr(%d{yyyy-MM-dd HH:mm:ss.SSS}){faint} %clr(%5p) %clr(${PID:- }){magenta} %clr(---){faint} %clr([%15.15t]){faint} %clr(%-40.40logger{39}){cyan} %clr(:){faint} %m%n

# Global logging level
logging.level.root = error

# Logging level for `com.axelor` package
logging.level.com.axelor = info

# Logging level for `org.hibernate` package
logging.level.org.hibernate = warn
```

## Customization

- If `logging.path` is given, log files will be stored under that directory
- If `logging.pattern.file = OFF` then file logging will be disabled
- If `logging.pattern.console = OFF` then console logging will be disabled

Global log level can be changed with `logging.level.root` property. Package specific log levels
can be configured with `logging.level.<package-name> = <level>` settings.

The console logger may log with colors if terminal supports colors.

We can by-pass auto configuration from `axelor-config.properties` by including `logback.xml`
under `src/main/resources`. In that case, you have to configure it on your own. We can also
specify an external config location with `logging.config = /path/to/logback.xml` if we don't
want to include the config in war package.

%% https://docs.axelor.com/adk/8.2/dev-guide/application/multi-tenancy.html

# Multi-Tenancy

Axelor Open Platform has multi-tenancy support.
The term multi-tenancy refers to a software architecture in which a single instance of software runs
on a server and serves multiple tenants. A tenant is a group of users who share common access with
specific privileges to the software instance.

So now, a single instance of Axelor app can serve multiple tenants (users, companies etc).

## Configuration

The default multi-tenancy implementation uses multiple databases per tenant and requires
configuration from `axelor-config.properties`.

The database configuration keys with format `db.<tenant-id>.<key>` is used to configure
database connections.

```properties
# enable multi-tenancy
application.multi-tenancy = true

db.default.visible = false
db.default.driver = org.postgresql.Driver
db.default.ddl = update
db.default.url = jdbc:postgresql://localhost:5432/open-platform-demo-db
db.default.user = axelor
db.default.password =

db.db1.name = DB1
db.db1.hosts = host1,host1:8080
db.db1.driver = org.postgresql.Driver
db.db1.url = jdbc:postgresql://localhost:5432/open-platform-demo-db1
db.db1.user = axelor
db.db1.password =

db.db2.name = DB2
db.db2.hosts = host2,host2:8080
db.db2.driver = org.postgresql.Driver
db.db2.url = jdbc:postgresql://localhost:5432/open-platform-demo-db2
db.db2.user = axelor
db.db2.password =

db.db3.name = DB3
db.db3.hosts = host3,host3:8080
db.db3.driver = org.postgresql.Driver
db.db3.url = jdbc:postgresql://localhost:5432/open-platform-demo-db3
db.db3.user = axelor
db.db3.password =
```
(1) required to enable multi-tenancy feature
(2) the default database should be invisible as it's a fallback
(3) only default database supports DDL operations, schema for other tenants should be created manually
(4) display name of the tenant
(5) host name based filter, users can only access one tenant in case of hosts match

The default tenant is required and used for all unauthenticated requests.

## Customization

We can override this default implementation by providing custom implementation of these two interfaces:

- `com.axelor.db.tenants.TenantConfig` - an interface to provide tenant connection config values
- `com.axelor.db.tenants.TenantConfigProvider` - an interface to obtain TenantConfig, may be from external resource

The `TenantConfigProvider` defines following methods to implement:

- `TenantConfig find(String tenantId)` - find a TenantConfig instance for the given tenant id
- `List<TenantConfig> findAll(String host)` - find all the TenantConfig for the given hostname

The custom implementation should be integrated from application module like this:

```java
public class DemoModule extends AxelorModule {

    @Override
    protected void configure() {
        bind(TenantConfigProvider.class).to(MyTenantConfigProvider.class);
    }

}
```

It's up to the `MyTenantConfigProvider` to decide how to resolve tenants (may be using jdbc connection
to some external database).

## Multi-threading

Any multithreaded or multiprocess tasks should be wrapped to enable execution within a context-aware environment.

Suppose you have the following code that executes a task using a separate background process:

.process task
```java
final ExecutorService executor = Executors.newFixedThreadPool(numWorkers);
executor.submit(() -> {
  // work with database
});
```

It will not work as expected as the current tenant context is not available outside the current thread. Also, it will
not set current admin running the process.

It can be fixed with the following changes:

.tenant aware process task
```java
final ExecutorService executor = Executors.newFixedThreadPool(numWorkers);
executor.submit(ContextAware.of().build(
  () -> {
    // work with database
  }
));
```

Now the task will have the current tenant and current user context.

IMPORTANT: The `ContextAware*` system will run the task inside a new transaction by default.
If this is not the expected behavior, you can disable it with `.withTransaction(false)`
before starting the thread.

However, if the process is not started from a web request (directly or indirectly),
you have to pass the desired tenant id and user manually. Otherwise, it will assume a default tenant and no user.

.tenant aware process task
```java
final ExecutorService executor = Executors.newFixedThreadPool(numWorkers);
executor.submit(ContextAware.of().withTenantId("some-tenant").withUser(AuthUtils.getUser("admin")).build(
  () -> {
    // work with database
  }
));
```

The same way, you have to change and tasks running in different threads:

.threaded task
```java
Thread task = new Thread(() -> {
  // work with database
});

task.start();
```

should be changed to:

.tenant aware threaded task
```java
Thread task = new Thread(ContextAware.of().build(
  () -> {
    // work with database
  }
));

task.start();
```

### Database session

A database session is bound to the tenant that was current when the session was opened. Changing the
tenant afterwards has no effect on an already opened session.

For this reason, the `ContextAware*` system runs the task inside its own database session, opened
with the tenant of the task and closed once the task is completed. This is also the case when the
task runs on a recycled thread (thread pools), so each task works on the database of its own tenant.

If the thread already has an open database session, for example when the task is run directly with
`.run()` or `.call()` from a web request, the task reuses that session. The task must then target
the same tenant as the session, otherwise an `IllegalStateException` is thrown:

.running a task for another tenant
```java
// in a web request made on tenant "tenant-a"

// fails: the task would run on the session of "tenant-a"
ContextAware.of().withTenantId("tenant-b").build(task).run();

// works: the task runs in another thread, with its own session on "tenant-b"
executor.submit(ContextAware.of().withTenantId("tenant-b").build(task));
```

To run a task for another tenant, always run it in another thread.

## Authentication

Clients without session support (e.g. direct basic auth) should provide `X-Tenant-ID` header
with every request to select a tenant.

Clients with session support should send `X-Tenant-ID` header with login request.

## Limitations

Schema generation is disabled in multi-tenancy mode.

%% https://docs.axelor.com/adk/8.2/dev-guide/application/scripting-policy.html

# Scripting Security Policy

## Overview

The Scripting Security Policy provides control over Java class accessibility
from scripts.
This prevents unauthorized access to sensitive operations while allowing
necessary business logic execution.

The policy is applied to all supported scripting engines: Groovy, JavaScript,
and Expression Language. It is also applied to Groovy template engines.

## Policy Configuration

You can configure the policy using either annotation-based whitelisting
and/or via programmatic configuration.

For best practice, you should prefer applying the rules on service
interfaces, not implementations.

You can apply rules on top-level classes and interfaces only.
Nested/inner classes are checked against rules applied to their top-level classes.

### Annotation-based Whitelisting

Use `@com.axelor.script.ScriptAllowed` annotation to allow script access.

```java
@ScriptAllowed
public interface SaleOrderService {

  void validate(Order order);

  // Other methods
}
```

```java
public class SaleOrderService implements SaleOrderService {

  @Override
  public void validate(Order order) {
    // Business code
  }

  // Other implemented methods
}
```

### Programmatic Configuration

Create a class that implements `com.axelor.script.ScriptPolicyConfigurator`
interface.
The application will scan for all classes implementing this interface and
will call them in module resolution order to configure the scripting policy.

```java
public class CustomPolicy implements ScriptPolicyConfigurator {

  @Override
  public void configure(List<String> allowPackages,
                        List<Class<?>> allowClasses,
                        List<String> denyPackages,
                        List<Class<?>> denyClasses) {
    allowPackages.add("com.axelor.sale.service.*");
    allowClasses.add(PaymentService.class);
    denyClasses.add(PaymentValidationService.class);
  }
}
```

The package name pattern can be like:

- `java.time` - match all classes in this package
- `java.time.*` - match all classes in this package and its immediate
  sub-packages

Package rules match by package name, while class rules match by inheritance.
Denied classes/packages take precedence over allowed classes/packages.

## Core Security Rules

These rules are added after any custom configuration.

### Allowed

- Java Core Packages
  ** `java.lang`
  ** `java.util`
  ** `java.time.*`
  ** `java.text`
  ** `java.math`

- Java Core Interfaces
  ** `java.util.Map`
  ** `java.util.Map.Entry`
  ** `java.util.Iterator`
  ** `java.lang.Iterable`
  ** `java.lang.CharSequence`

- Java Persistence
  ** `jakarta.persistence.Query`

- Hibernate
  ** `org.hibernate.proxy.HibernateProxy`
  ** `org.hibernate.collection.spi.PersistentCollection`
  ** `org.hibernate.collection.spi.LazyInitializable`

- Axelor Common
  ** `com.axelor.common.StringUtils`
  ** `com.axelor.common.ObjectUtils`
  ** `com.axelor.common.HtmlUtils`
  ** `com.axelor.common.Inflections`
  ** `com.axelor.common.Inflector`

- Axelor DB
  ** `com.axelor.db.Model`
  ** `com.axelor.db.Query`
  ** `com.axelor.db.Repository`
  ** `com.axelor.db.ValueEnum`
  ** `com.axelor.db.EntityHelper`

- Axelor i18n
  ** `com.axelor.i18n.I18n`
  ** `com.axelor.i18n.L10n`

- Axelor RPC
  ** `com.axelor.rpc.Context`
  ** `com.axelor.rpc.JsonContext`
  ** `com.axelor.rpc.ActionRequest`
  ** `com.axelor.rpc.ActionResponse`

### Denied (cannot be overridden)

- `java.lang.Class`
- `java.lang.ClassLoader`
- `java.lang.Process`
- `java.lang.ProcessBuilder`
- `java.lang.ProcessHandle`
- `java.lang.Runtime`
- `java.lang.System`
- `java.lang.Thread`
- `java.lang.ThreadGroup`
- `java.util.Properties`
- `java.util.ResourceBundle`
- `java.util.Timer`

## `\\__bean__` Helper

The `\\__bean__(Class<T>)` is a script safe alternative to `com.axelor.inject.Beans.get(Class<T>)`.
It ensures that the requested bean class complies with the scripting policy.
If the class is not allowed by the policy, `IllegalArgumentException` is thrown.

Example:

```groovy
def service = __bean__(com.example.MyService)
def result = service.myMethod()
```

## Application Settings

`com.axelor.app.AppSettings` is forbidden to scripts, as it allows unrestricted access to all application settings, which can include sensitive data.

You need to write your own script-allowed helper to selectively allow access to application properties.

**Example Java helper**
```java
package com.axelor.app.script;

import com.axelor.app.AppSettings;
import com.axelor.app.AvailableAppSettings;
import com.axelor.script.ScriptAllowed;

@ScriptAllowed
public class ScriptAppSettings {
  private final AppSettings settings = AppSettings.get();

  public String getApplicationMode() {
    return settings.get(AvailableAppSettings.APPLICATION_MODE, "dev");
  }
}
```

**Example usage in script**
```groovy
def mode = __bean__(com.axelor.app.script.ScriptAppSettings).getApplicationMode()
```

## Execution Timeouts

Prevent infinite loops with script execution timeouts.

Application-wide script timeout configuration:

```properties
# Groovy/JavaScript scripts execution timeout (in milliseconds)
# Defaults to 300000 ms (5 minutes)
application.script.timeout = 300000
```

Programmatic timeout configuration per script:

```java
// Set 500 ms timeout (locally overrides application-wide script timeout configuration)
ScriptHelper helper = new GroovyScriptHelper(context).withTimeout(500);
Object result = helper.eval("while (true) { /* infinite loop */ }");
```

The way timeout check is performed depends on the script type:

- Groovy: checked in loop statements only.
- JavaScript: checked before every statement.
- Expression Language: not checked, as loops are not supported.

%% https://docs.axelor.com/adk/8.2/dev-guide/data-import/adapters.html

# Adapters

The input values from CSV or XML data source are string values, so we need
type adapters to convert them to target data type.

Most of the time, the conversion is automatic but in some cases conversion is
required. For example, non-iso date format, boolean flags, numbers etc.

Following type adapters are pre-defined:

- `LocalDate` - convert date string to `LocalDate` instance
- `LocalTime` - convert time string to `LocalTime` instance
- `LocalDateTime` - convert the datetime string to `LocalDateTime` instance
- `DateTime` - convert the datetime string to `DateTime` instance (with timezone info)
- `Boolean` - convert boolean string to Boolean
- `Number` - convert integer or decimal string to respective type

You can implement your own type adapter by extending the `com.axelor.data.adapters.Adapter`
and overriding `adapt` method.

Here is an example:

```java
public class BooleanAdapter extends Adapter {

  private Pattern pattern;

  @Override
  public Object adapt(Object value, Map<String, Object> context) {

    if (value == null || "".equals(value)) {
      return Boolean.FALSE;
    }

    if (pattern == null) {
      String falsePattern = this.get("falsePattern", "(0|false|no|f|n)");
      pattern = Pattern.compile(falsePattern, Pattern.CASE_INSENSITIVE);
    }

    return !pattern.matcher((String) value).matches();
  }
}
```

The adapter then has to be registered from the mapping file like this:

```xml
<adapter name="Boolean" type="com.axelor.data.adapter.BooleanAdapter">
  <option name="falsePattern" value="(0|false|no|f|n)"/>
</adapter>
```

Once registered, it can be used like this:

```xml
<bind node="some-flag" to="active" adapter="Boolean" .../>
```

The built-in type adapters are registered like this:

```xml
<adapter name="LocalDate" type="com.axelor.data.adapter.JavaTimeAdapter">
  <option name="type" value="LocalDate"/>
  <option name="format" value="dd/MM/yyyy"/>
</adapter>

<adapter name="LocalTime" type="com.axelor.data.adapter.JavaTimeAdapter">
  <option name="type" value="LocalTime"/>
  <option name="format" value="HH:mm"/>
</adapter>

<adapter name="LocalDateTime" type="com.axelor.data.adapter.JavaTimeAdapter">
  <option name="type" value="LocalDateTime"/>
  <option name="format" value="dd/MM/yyyy HH:mm"/>
</adapter>

<adapter name="DateTime" type="com.axelor.data.adapter.JavaTimeAdapter">
  <option name="type" value="DateTime"/>
  <option name="format" value="dd/MM/yyyy HH:mm"/>
</adapter>
```

You can reconfigure them accordingly.

%% https://docs.axelor.com/adk/8.2/dev-guide/data-import/csv-import.html

# CSV DataSource

The CSV (comma-separated values) are most widely used legacy data format.

The CSV data transform requires `csv-config` files which are xml based data
mapping rules.

## Data Mapping

The CSV data mapping definitions are defined using XML syntax. A typical config
file looks like this:

```xml
<?xml version="1.0"?>
<csv-inputs xmlns="http://axelor.com/xml/ns/data-import"
    xmlns:xsi="http://www.w3.org/2001/XMLSchema-instance"
    xsi:schemaLocation="http://axelor.com/xml/ns/data-import
    https://axelor.com/xml/ns/data-import/data-import_8.2.xsd">

    <input file="titles.csv" type="com.axelor.contact.db.Title"/>
    <input file="circles.csv" type="com.axelor.contact.db.Circle"/>
    <input file="company.csv" type="com.axelor.contact.db.Company"/>
    <input file="contacts.csv" type="com.axelor.contact.db.Contact"/>

    <input file="titles.csv" type="com.axelor.contact.db.Title"
        search="self.code = :code" update="true">
        <bind to="code" column="code"></bind>
        <bind to="name" column="name" if-empty="true"></bind>
    </input>

    <input file="titles-no-header.csv" type="com.axelor.contact.db.Title"
        search="self.code = :code" update="true">
        <header>code,name</header>
        <bind to="code" column="code"></bind>
        <bind to="name" column="name" if-empty="true"></bind>
    </input>

    <input file="contacts-update.csv" type="com.axelor.contact.db.Contact"
        separator="\t"
        search="self.firstName = :firstName AND self.lastName = :lastName"
        update="true"/>

    <input file="taxes.csv" type="com.axelor.sale.db.Tax"/>

    <input file="sale-orders.csv" type="com.axelor.sale.db.Order"
        call="com.axelor.data.tests.Validators:validateSaleOrder">

        <!-- transform boolean value into 'true' or 'false' -->
        <bind column="confirmed" to="confirmed"
            eval="confirmed ==~ /^(T|Y|1)$/ ? 'true' : 'false'"/>

        <bind column="date" to="orderDate"/>
        <bind column="date" to="createDate"/>

        <!-- default value provided with eval expression -->
        <bind to="confirmDate" eval="java.time.LocalDate.now()"/>

        <bind to="customer" search="self.email = :email" if="!email.empty">
            <bind column="firstName" to="firstName"/>
            <bind column="lastName" to="lastName"/>
            <bind column="email" to="email"/>
        </bind>

        <bind to="customer" if="email.empty">
            <bind column="firstName" to="firstName"/>
            <bind column="lastName" to="lastName"/>
            <bind to="email" eval='"${firstName}.${lastName}@gmail.com".toLowerCase()'/>
        </bind>

        <bind to="items">
            <bind column="q1" to="quantity"/>
            <bind column="r1" to="price"/>
            <bind to="product" search="self.name = :p1">
                <bind column="p1" to="name"/>
                <bind column="p1" to="code"/>
            </bind>
            <bind column="t11" to="taxes" search="self.code = :t11"/>
            <bind column="t12" to="taxes" search="self.code = :t12"/>
      </bind>

      <bind to="items">
            <bind column="q2" to="quantity"/>
            <bind column="r2" to="price"/>
            <bind to="product" search="self.name = :p2">
                <bind column="p2" to="name"/>
                <bind column="p2" to="code"/>
            </bind>
            <bind column="t2" to="taxes" search="self.code in :t2"
                eval="t2.split('\\|') as List"/>
      </bind>

    </input>

</csv-input>
```

As you can see, a mapping file maps input files to target objects and binds csv
columns to target object fields. The syntax is self-explanatory and easy to understand.

Let's see the binding in details:

The `<input>` tag is used to map a source csv file to a target model type.

- Attribute: Description

- `file`: the source input file name
- `type`: the target model name
- `separator`: the separator character (default is comma `,`)
- `search`: JPQL where clause search for existing record
- `update`: `true` to only allow updating (if an existing record is not found, it will not be created)
- `call`: call a method on the transformed object before saving it to database
- `prepare-context`: call a method to prepare context before transforming the csv row
- `search-call`: call a method to return a bean. Used to search a bean in case of complex searching. `search` JPQL expression will be ignored in favor of `search-call` method.

Here is an example of java methods :

```java
public class DemoImport {

    /**
     * This method is called with `prepare-context` attribute.
     * It prepares the global context before transforming the csv row.
     */
    public void prepareData(Map context) {

        Order order = new Order();
        order.setCreateDate(new LocalDate());
        order.setOrderDate(new LocalDate());

        context.put("_saleOrder", order);
    }

    /**
     * This method is called with `search-call` attribute.
     *
     * This method is called  in favor of `search` JPQL expression.
     *
     * @param values the value map that represents the csv row being imported
     * @return the bean object to update
     */
    public Object searchData(Map values){
        Object bean = searchForRecord(values);
        return bean;
    }

    /**
     * This method is called with `call` attribute.
     *
     * This method is called for each record being imported.
     *
     * @param bean the bean instance created from the imported record
     * @param values the value map that represents the imported data
     * @return the bean object to persist (in most cases the same bean object)
     */
    public Object importData(Object bean, Map values){
        Order order = (Order) bean;
        // do something with order
        return order;
    }

}
```

The `<input>` can be used in many ways. You can see the first four inputs in the
example are very simple. This is because of automatic import as the csv header
column names matches to the target model field names. Otherwise, we need to
specify binding manually using the `<bind>` tag.

The `<bind>` tag can be used to map CSV columns to a target object field.

- Attribute: Description

- `column`: the CSV column name
- `to`: the target model field name
- `adapter`: type adapter, followed by an optional string argument separated by `{vbar}` character
- `search`: jpql where clause search for existing record
- `update`: if search returns an existing record whether to update it
- `eval`: groovy expression, to transform the value
- `if`: boolean groovy expression, only bind if condition passed
- `if-empty`: only update the target value if target field is empty (or null)

The `<bind>` tag can again have nested `<bind>` tags in case of binding
relational fields.

## Automatic Import

If the CSV data files have identical columns with the field names of the target
domain model class, it can be imported automatically with minimal configuration.

```csv
title.code,firstName,lastName,email,phone,dateOfBirth,group.code,company.code
mr,Peter,Parker,peter.parker@gmail.com,,1988-11-11,friends,
mr,John,Smith,jsmith@gmail.com,,1979-11-01,friends,my
```

The first line of the CSV file gives fields information.

The dotted fields `title.code`, `group.code` and `company.code` can be used to
related records directly.

One of the major concern of importing data from external source is to manage
relationship (data integration). As primary keys are often auto-generated values
it's not easy to map the source keys with the target key. In order to overcome
with this issue, instead of referencing the relations with primary key, we are
using one or more keys of the related object that results in unique constraint
to locate referenced record.

Here `title.code` tells the transformation engine to query the referenced
`title` record by `code` field. We can also provide multiple lookup fields like:

```csv
  orderDate,confirmed,...,customer.firstName,customer.lastName,...
```

In this case the record will be fetched by AND expression like this:

```sql
  SELECT self FROM Contact self WHERE self.firstName = :firstName AND self.lastName = :lastName
```

Similarly, `many-to-many` fields can be imported with multiple values separated
with `|` like this:

```csv
...,taxes.code
...,tax1.4|tax0.2|tax0.4
```

The many-to-many field will be set with the result of following query:

```sql
  SELECT self FROM Tax self WHERE self.code IN :code
```

The format of ``csv-config.xml` for automatic import looks like this:

```xml
<?xml version="1.0"?>
<csv-inputs xmlns="http://axelor.com/xml/ns/data-import"
  xmlns:xsi="http://www.w3.org/2001/XMLSchema-instance"
  xsi:schemaLocation="http://axelor.com/xml/ns/data-import
  https://axelor.com/xml/ns/data-import/data-import_8.2.xsd">

  <input file="titles.csv" type="com.axelor.contact.db.Title"/>
  <input file="company.csv" type="com.axelor.contact.db.Company"/>
  ...
  ...
  ...
</csv-inputs>
```

If you need to override an automatic binding, the best way to process is to bind the column
to a context value, then use that context value in the binding to the field.

Example:
```xml
<input file="contacts.csv" type="com.axelor.contact.db.Contact">
  <bind to="_lastName" column="lastName"/>
  <bind to="lastName" eval="_lastName + ..." if="..."/>
</input>
```

## Advanced Import

Sometimes it's more convenient to import complex records at once instead of
providing different CSV for each object in the object graph.

For example, sale orders, consider the following input:

```csv
confirmed,date,firstName,lastName,email,p1,q1,r1,t11,t12,p2,q2,r2,t2
T,2011-12-11,John,Smith,j.smith@gmail.com,PC1,1,200.12,vat0.4,stx,PC2,4,230.23,vat0.4|stx
1,2011-12-12,John,Smith,j.smith@gmail.com,PC1,1,200.12,vat0.4,stx,PC2,4,230.23,vat0.6|stx
F,2011-12-13,John,Smith,j.smith@gmail.com,PC1,10,200.12,vat0.4,stx,PC2,3,230.23,vat0.4|stx
F,2011-12-14,John,Smith,,L1,5,20.12,vat0.4,stx,L2,3,20.23,vat0.4|vat0.6
```

A confirmed order placed on a particular date by someone with the given items.
The columns are not matched with underlying object so can't be mapped automatically.

The manual data binding should be done from configuration like this:

```xml
<?xml version="1.0"?>
<csv-inputs xmlns="http://axelor.com/xml/ns/data-import"
  xmlns:xsi="http://www.w3.org/2001/XMLSchema-instance"
  xsi:schemaLocation="http://axelor.com/xml/ns/data-import
  https://axelor.com/xml/ns/data-import/data-import_8.2.xsd">

  ...
  ...

  <input file="sale-orders.csv" type="com.axelor.sale.db.Order"
    call="com.axelor.data.tests.Validators:validateSaleOrder">

    <!-- transform boolean value into 'true' or 'false' -->
    <bind column="confirmed" to="confirmed"
      eval="confirmed ==~ /^(T|Y|1)$/ ? 'true' : 'false'"/>

    <bind column="date" to="orderDate"/>
    <bind column="date" to="createDate"/>

    <!-- default value provided with eval expression -->
    <bind to="confirmDate" eval="java.time.LocalDate.now()"/>

    <bind to="customer" search="self.email = :email" if="!email.empty">
      <bind column="firstName" to="firstName"/>
      <bind column="lastName" to="lastName"/>
      <bind column="email" to="email"/>
    </bind>

    <bind to="customer" if="email.empty">
      <bind column="firstName" to="firstName"/>
      <bind column="lastName" to="lastName"/>
      <bind to="email" eval='"${firstName}.${lastName}@gmail.com".toLowerCase()'/>
    </bind>

    <bind to="items">
      <bind column="q1" to="quantity"/>
      <bind column="r1" to="price"/>
      <bind to="product" search="self.name = :p1">
        <bind column="p1" to="name"/>
        <bind column="p1" to="code"/>
      </bind>
      <bind column="t11" to="taxes" search="self.code = :t11"/>
      <bind column="t12" to="taxes" search="self.code = :t12"/>
   </bind>

   <bind to="items">
      <bind column="q2" to="quantity"/>
      <bind column="r2" to="price"/>
      <bind to="product" search="self.name = :p2">
        <bind column="p2" to="name"/>
        <bind column="p2" to="code"/>
      </bind>
      <bind column="t2" to="taxes" search="self.code in :t2"
        eval="t2.split('\\|') as List"/>
   </bind>

  </input>

</csv-inputs>
```

The related records can be searched using the given search query. If related
object is not found, a new record will be created.

## Conditional Binding

This feature allows you to bind columns based on some condition.
This can be done like this:

```xml
...
  <bind to="customer" search="self.email = :email" if="!email.empty">
   <bind column="firstName" to="firstName"/>
   <bind column="lastName" to="lastName"/>
   <bind column="email" to="email"/>
  </bind>

  <bind to="customer" if="email.empty">
   <bind column="firstName" to="firstName"/>
   <bind column="lastName" to="lastName"/>
   <bind to="email" eval='"${firstName}.${lastName}@gmail.com".toLowerCase()'/>
  </bind>
...
```

The first binding is applied if the given if condition `!email.empty` is
evaluated to true. In that case, the record will be searched by the given search
expression and if found will be updated with provided values. If not, a new
record will be created.

The second binding is applied if the given if condition `email.empty` is
evaluated to true. In this case, a new record is created with a calculated email address.

The if conditions should be simple groovy expressions.

## JSON models and JSON fields

You can use `json-model` instead of `type` to import json model.
In bindings, you can use `$<jsonField>.customField` to import a custom field.
Here is an example :

```xml
<input file="data.csv" json-model="ElectricityBillSubscription"
    search="json_extract_text(self.attrs, 'name') = :name">
  <bind column="name" to="$attrs.name"/>
  <bind column="startDate" to="$attrs.startDate" adapter="LocalDate"/>
  <bind column="endDate" to="$attrs.endDate" adapter="LocalDate"/>

  <bind to="$attrs.billSubscription"
      search="json_extract_text(self.attrs, 'name') = :billName">
    <bind column="billName" to="$attrs.name"/>
  </bind>
</input>
```

## Data integrity check

For a binding, you can define a boolean expression with `check`.
You can set a message to display with `check-message` if the check fails.
Here is an example :

```xml
<input file="moveline.csv" separator=";" type="com.axelor.apps.account.db.MoveLine">
    <bind to="account" column="account_code" check="account != null" check-message="The account :account_code doesn't exist"/>
    <bind to="origin" column="PieceRef"/>
    <bind to="description" column="EcritureLib"/>
  </input>
```

%% https://docs.axelor.com/adk/8.2/dev-guide/data-import/index.html

# Data Transformation

Data are essential to all the operations of every company. As businesses evolve, usage of legacy systems create loads of information stored in different forms.

Data transformation is the process of converting data from one format to another,
usually from the format of a source system into the required format of a new
destination system.

Data transformation involves two key phases:

1. Data Mapping: the assignment of data items from the source to the destination
2. Data Import: the process of importing data based on the data mapping

The Axelor Open Platform provides powerful way to achieve this with declarative manner
using xml syntax. The mapping is provided with special xml config files that
defines rules to transform the source data.

In the next few sections, we'll see built-in support for various source data formats.

%% https://docs.axelor.com/adk/8.2/dev-guide/data-import/integration.html

# Integration

The data import feature can be easily integrated in the business application.

- `com.axelor.data.Importer` - the importer api interface
- `com.axelor.data.ImportTask` - abstract class to configure import tasks
- `com.axelor.data.Listener` - data import event listener
- `com.axelor.data.Launcher` - base class to create command line task launcher
- `com.axelor.data.csv.CSVImporter` - csv data importer
- `com.axelor.data.xml.XMLImporter` - xml data importer

The `ImportTask` class can be used to advanced usages like providing input data
from arbitrary data streams.

Here is an example:

```java
package com.axelor.data;

import java.io.File;
import java.io.IOException;
import java.util.ArrayList;
import java.util.HashMap;
import java.util.List;
import java.util.Map;

import jakarta.inject.Inject;

import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;

import com.axelor.data.csv.CSVImporter;
import com.axelor.db.Model;
import com.axelor.test.GuiceModules;
import com.axelor.test.GuiceExtension;
import com.google.inject.Injector;

@ExtendWith(GuiceExtension.class)
@GuiceModules(DataModule.class)
public class CSVTest {

  @Inject private Logger log;

  private Logger log = LoggerFactory.getLogger(getClass());

  @Test
  public void testCsv() throws ClassNotFoundException {

    final Importer importer = new CSVImporter("/path/to/csv-config.xml");

    final List<Model> records = new ArrayList<>();
    final Map<String, Object> context = new HashMap<>();

    context.put("CUSTOMER_PHONE", "+3326253225");

    importer.addListener(new Listener() {
      @Override
      public void imported(Model bean) {
        log.info("Bean saved : {}(id={})",
            bean.getClass().getSimpleName(),
            bean.getId());
        records.add(bean);
      }

      @Override
      public void imported(Integer total, Integer success) {
        log.info("Record (total): " + total);
        log.info("Record (success): " + success);
      }

      @Override
      public void handle(Model bean, Exception e) {

      }
    });

    importer.runTask(new ImportTask() {

      @Override
      public void configure() throws IOException {
        // provide input data
        input("customers", new File("customers.csv"));
        input("sales", new File("sales.csv"));
      }

      @Override
      public boolean handle(ImportException exception) {
        log.error("Import error : " + exception);
        return false;
      }

      @Override
      public boolean handle(IOException e) {
        log.error("IOException error : " + e);
        return true;
      }
    });
  }
}
```
(1) create a csv importer (subject to change in v4)
(2) add a data import event listener (optional, for statistics)
(3) run a data import task with the given task instance
(4) provide data input streams
(5) handle data import error, continue data import if returns true
(6) handle input errors, continue data import if returns  true

Same way, you can use `XMLImporter` class.

%% https://docs.axelor.com/adk/8.2/dev-guide/data-import/scripting.html

# Groovy Scripting

Sometime while importing large data, it's required to process the data and
transform it according to our needs. Doing this manually on all the CSV files
is time-consuming and error-prone. However, Axelor Open Platform provides embed groovy
scripting support to process/transform the data during the import process.

You can specify inline groovy expressions to process individual field value,
provide default field value or can process the newly constructed data object.
This should be specified in the mapping file like this:

```xml
<?xml version="1.0"?>
<csv-inputs xmlns="http://axelor.com/xml/ns/data-import"
  xmlns:xsi="http://www.w3.org/2001/XMLSchema-instance"
  xsi:schemaLocation="http://axelor.com/xml/ns/data-import
  https://axelor.com/xml/ns/data-import/data-import_8.2.xsd">

  ...
  ...

  <input file="sale-orders.csv" type="com.axelor.sale.db.Order"
    call="com.axelor.data.tests.Validators:validateSaleOrder">

    <!-- transform boolean value into 'true' or 'false' -->
    <bind column="confirmed" to="confirmed"
      eval="confirmed ==~ /^(T|Y|1)$/ ? 'true' : 'false'"/>

    ...
  </input>

</csv-inputs>
```

First, we can provide any method with call attribute to input tag to post-process
the data object once it's populated but before persisting to the database.

Here is an example groovy script:

```groovy
import com.google.inject.Inject
import com.google.inject.Injector

import com.axelor.db.JpaSupport
import com.axelor.contact.db.Contact
import com.axelor.sale.service.SaleOrderService
import com.axelor.sale.db.Order

class Validators extends JpaSupport {

  @Inject
  SaleOrderService soService

  def validateSaleOrder(Object bean) {
    assert bean instanceof Order
    Order so = (Order) bean

    soService.validate(so)

    println("Date: $so.orderDate")
    println("Customer: $so.customer.firstName $so.customer.lastName")
    println("Items: $so.items.size")

    int count = all(Contact).count()
    assert count > 1

    return bean
  }
}
```

Second, you can specify simple groovy expression via `eval` attribute.
This expression will be evaluated with the context of current CSV record's
(column name -> value) map.

You can see that,

- the values of column confirmed is processed to convert in valid boolean value.
- default value for `confirmDate` is provided with groovy expression.

%% https://docs.axelor.com/adk/8.2/dev-guide/data-import/soap-import.html

# SOAP DataSource

Data import through SOAP web services is supported using xml actions:

- action-ws - is an action to configure SOAP web service
- action-import - is an action to configure & launch data import task

See the given examples for the respective actions.

%% https://docs.axelor.com/adk/8.2/dev-guide/data-import/xml-import.html

# XML DataSource

XML is another widely used format to store information.

The XML data transform requires `xml-config` files which are xml based data
mapping rules.

## Data Mapping

The XML data mapping definitions are defined using XML syntax. A typical config
file looks like this:

```xml
<?xml version="1.0"?>
<xml-inputs xmlns="http://axelor.com/xml/ns/data-import"
  xmlns:xsi="http://www.w3.org/2001/XMLSchema-instance"
  xsi:schemaLocation="http://axelor.com/xml/ns/data-import
  https://axelor.com/xml/ns/data-import/data-import_8.2.xsd">

  <input file="contacts.xml" root="address-book">

    <bind node="configs/titles/title" type="com.axelor.contact.db.Title"
      search="self.code = :code" update="false">
      <bind node="@code" to="code" />
      <bind node="text()" to="name" />
    </bind>

    <bind node="configs/country" type="com.axelor.contact.db.Country"
      search="self.code = :code" update="false">
      <bind node="@code" to="code" />
      <bind node="text()" to="name" />
    </bind>

    <bind node="contacts/contact" type="com.axelor.contact.db.Contact">
      <bind node="title" to="title" search="self.name = :title" />

      <!-- if @code of node title exist and not empty then bind to field notes -->
      <bind node="title/@code" to="notes" alias="title_code"
        if="title_code &amp;&amp; !title_code.empty" /> <!-- NOT SURE -->

      <!-- MEV_ERP_ID is provided with "context" : so here it may be null -->
      <bind eval="MEV_ERP_ID" to="notes" if="MEV_ERP_ID"/>

      <bind node="name[@type='F']" to="firstName" />
      <bind node="name[@type='L']" to="lastName" />
      <bind node="email" to="email"/>

      <!-- generate email if doesn't exist -->
      <bind to="email" eval='"${firstName}.${lastName}@gmail.com".toLowerCase()'
        if="email == null || email.empty"/>

      <!-- bind multi-value field -->
      <bind node="my/address-list/address" to="addresses">
        <bind node="line1" to="street"/>
        <bind node="line2" to="area"/>
        <bind node="city" to="city"/>
        <bind node="@zip" to="zip"/>

        <!-- find country codes and put them in the context -->
        <bind node="../../../@location" alias="location_contact"/>
        <bind node="city/@country" alias="city_country"/>

        <!--
          if location_contact exists then use it,
          if city_country exists then use it
          else use 'FR'
        -->
        <bind to="country" search="self.code = :country"
          eval="location_contact" if="location_contact != null"/>
        <bind to="country" search="self.code = :country"
          eval="city_country" if="city_country != null"/>
        <bind to="country" search="self.code = :country"
          eval="'FR'" if="location_contact == null &amp;&amp; city_country == null"/>

      </bind>
    </bind>

  </input>

</xml-inputs>
```

You can see the mapping is almost identical to CSV mapping format. The only
difference is the `<bind>` tag which required `node` attribute that tags xpath
expressions to bind a particular node to the object field.

Let's see the binding in details:

The `<input>` tag is used to map a source xml file to a target model type.

- Attribute: Description

- `file`: the source input file name
- `root`: the root element name

The `<bind>` tag can be used to map nodes to target object fields.

- Attribute: Description

- `node`: xpath expression to locate the node
- `alias`: if node is relative xpath, a simple name to be used in context
- `to`: the target model field name
- `adapter`: type adapter, followed by an optional string argument separated by `\|` character
- `search`: jpql where clause search for existing record
- `update`: `true` in order to allow updating an existing record
- `create`: `false` in order to prevent creation if an existing record is not found
- `eval`: groovy expression, to transform the value
- `if`: boolean groovy expression, only bind if condition passed
- `if-empty`: only update the target value if target field is empty (or null)

The `<bind>` tag can again have nested `<bind>` tags in case of binding
relational fields.

## Node Binding

Node binding uses xpath expressions to bind a node (element or attribute) values
to the object fields.

The xpath is relative to the parent node or the `root` node of the given `<input>`.

- attribute nodes can be located with `@attribute` syntax
- text nodes can be located with `text()` method

Some examples:

```xml

<!-- bind value of code attribute -->
<bind node="@code" to="code" />

<!-- bind text value of a node -->
<bind node="text()" to="name" />

<!-- bind name node depending on type attribute value -->
<bind node="name[@type='F']" to="firstName" />
<bind node="name[@type='L']" to="lastName" />

<!-- find country codes and put them in the context -->
<bind node="../../../@location" alias="location_contact"/>
<bind node="city/@country" alias="city_country"/>
```

%% https://docs.axelor.com/adk/8.2/dev-guide/index.html

# Introduction

The Axelor Open Platform is a business application development framework for Java.

This document provides in-depth documentation for developers. If you are new to
the Axelor Open Platform don't forget to check the Getting Started guide.

The guide is organized in following chapters:

Application::
  Documents application and module structure.
Modules::
  Documents how to organize business logic in modules.
Models::
  Documents domain models and fields in details.
Views::
  Documents different view types and how to define them.
Actions::
  Documents actions.
Data-Import::
  Documents the powerful data import feature.
Web Services::
  Documents web services.
Web Client::
  Documents web client widgets, customizing look and feel etc.

%% https://docs.axelor.com/adk/8.2/dev-guide/models/custom-fields.html

# Custom Fields

Starting from Axelor Open Platform v5, we can now add custom fields to the domain models
dynamically at runtime.

## Models

Custom fields are implemented using `JSON` data type support from underlying database.

A domain model (entity) can have custom fields if it has either `jsonAttr="true"`
attribute defined or has a `string` field with `json="true"`.

Here are some examples:

```xml
<entity name="Product" jsonAttr="true">
  <string name="name" required="true" unique="true" min="2" />
  ...
</entity>
```

or

```xml
<entity name="Product">
  <string name="name" required="true" unique="true" min="2" />
  ...
  <string name="attrs" title="Attributes" json="true" />
</entity>
```

If we provide `jsonAttr="true"`, which is default, a field `string` field
named `"attrs"` is automatically generated in entity class which is same
as second example.

IMPORTANT: The field name `attrs` is now reserved for defining json field to store custom field values.

We can also define multiple json fields in domain model:

```xml
<entity name="Contact">
  <string name="name" required="true" unique="true" min="2" />
  ...
  <string name="customAttrs" title="Custom Attributes" json="true" />
  <string name="extraAttrs" title="Extra Attributes" json="true" />
</entity>
```

## Views

If the entity has `attrs` field, the `form` and `grid` views can show custom fields automatically.
Otherwise, for differently named json fields, we have to include those fields in view:

```xml
<form ...>
  ...
  <panel title="Attributes">
    <field name="attrs" colSpan="12" />
  </panel>
</form>
```

All custom fields defined for the given json field will be visible inside this panel widget. However,
visibility in grid view is controlled by `Show in grid` flag which we will see in next section.

## Define fields

The custom fields are defined dynamically at runtime using graphical interface.
All defined fields are accessible from Model Management > Custom Fields.

The image bellow shows the grid view listing all the defined custom fields:

**Custom Fields (grid)**

The image bellow shows the form view to create/edit custom fields:

**Custom Fields (form)**

### Properties

The custom fields are saved as `com.axelor.meta.db.MetaJsonField` records. Following fields are defined:

- Name
- Description

- `name`
- name of the custom field (required)

- `title`
- the display title

- `type`
- field type, see bellow for supported types

- `defaultValue`
- default value for the field

- `model`
- fully qualified name of the model for which the field is defined

- `modelField`
- the name of the json field on which this custom field is defined (e.g. `attrs`)

- `selection`
- name of selection list if the field is selection field

- `widget`
- alternative widget to use

- `help`
- short help

- `showIf`
- conditional js expression to show/hide the field

- `hideIf`
- conditional js expression to show/hide the field

- `requiredIf`
- conditional js expression to make field required

- `readonlyIf`
- conditional js expression to make field readonly

- `includeIf`
- server expression to check whether to use this field

- `hidden`
- whether to hide the field by default`

- `required`
- whether the field is required

- `readonly`
- whether the field is readonly

- `nameField`
- whether to use this field as name field

- `visibleInGrid`
- whether the field should be visible in grid view

- `minSize`
- minimum size of value

- `maxSize`
- maximum size of value

- `scale`
- scale for decimal type fields

- `precision`
- precision for decimal type fields

- `regex`
- regular expression to validate field value

- `sequence`
- ordering in auto generated view

- `targetModel`
- if it's a relational field, the fully qualified name of the target model

- `valueExpr`
- simple js expression to compute value

- `enumType`
- fully qualified name of the enum if it's an enum type field

- `formView`
- if it's a relational field, the form view to use for popup editor

- `gridView`
- if it's a relational field, the grid view to use for list widget and selector

- `domain`
- the domain filter for relational fields

- `onChange`
- actions to call when field changes

- `onClick`
- actions to call when field is clicked (button)

### Types

Following custom field types are supported:

- Type
- Display Name
- Description

- `string`
- String
- For string fields

- `integer`
- Integer
- For integer fields

- `decimal`
- Decimal
- For decimal fields

- `boolean`
- Boolean
- For fields fields

- `date`
- Date
- For date fields

- `datetime`
- DateTime
- For datetime fields

- `time`
- Time
- For time fields

- `panel`
- Panel
- A virtual field to create a new panel widget for subsequent fields

- `enum`
- Enum
- For enum fields

- `button`
- Button
- A virtual field to create a button widget (with `onClick` action)

- `separator`
- Separator
- A virtual widget to create separator widget

- `many-to-one`
- ManyToOne
- For ManyToOne relationship

- `many-to-many`
- ManyToMany
- For ManyToMany relationship

- `one-to-many`
- OneToMany
- It's actually same as ManyToMany relationship but uses OneToMany widget

## Predefined fields

Sometimes we may have to predefine few custom fields. This can be done with data import feature.
Here is an example data import rules and input format:

**Input data**
```xml
<custom-fields for="com.axelor.sale.db.Product" on="attrs">
  <field name="color" selection="product.color.selection" />
  <field name="active" type="boolean" />
  <field name="price" type="decimal" />
  <field name="quantity" type="integer" />
  <field name="date" type="datetime" />
  <field name="seller" type="many-to-one" target="com.axelor.contact.db.Contact" />
</custom-fields>
```

**Import config**
```xml
<bind node="custom-fields/field" type="com.axelor.meta.db.MetaJsonField"
  search="self.name = :name AND self.model = :model AND self.modelField = :modelField">
  <bind node="../@for" to="model" />
  <bind node="../@on" to="modelField" />
  <bind node="@name" to="name" />
  <bind node="@type" to="type" eval="type?:'string'" />
  <bind node="@target" to="targetModel" />
  <bind node="@selection" to="selection" />
  <bind node="@widget" to="widget" />
</bind>
```

## Context-aware fields

Custom fields can be context aware, means they can be shown/hidden depending on the value
of some `ManyToOne` field of current record.

For example, if we have defined a custom field `color` for `Product` model and if `Product`
model has a `ManyToOne` field `category`, we can make `color` field contextual by setting:

- `contextField (Value if)` to `category`
- `contextFieldValue (Value)` to desired `category` value (e.g. `Computer`)

The `color` field is now contextual and will become visible only if product category is `Computer`.

## Context-aware search

In advanced search, the contextual fields can be used to search on specific context value.
If searched with context a value, corresponding contextual fields will become visible in grid view.

Following image shows a context field selection in top section of the advanced search popup.

**Contextual Advance Search**

Following image shows the contextual search result. You can see the `Color` column becomes visible:

**Contextual Search Result**

## JPQL Functions

JPQL functions can be used to extract and set values in custom fields:

- Function: Description

- `json_extract(jsonField, path...)`
`json_extract_text(jsonField, path...)`
- extract a String from specified JSON field

- `json_extract_integer(jsonField, path...)`
- extract an Integer from specified JSON field

- `json_extract_decimal(jsonField, path...)`
- extract a BigDecimal from specified JSON field

- `json_extract_boolean(jsonField, path...)`
- extract a Boolean from specified JSON field

- `json_set(jsonField, path, value)`
- set value in specified JSON field

Example:

```sql
UPDATE
  Product p
SET
  p.attrs = json_set(p.attrs, 'seller.name', :value)
WHERE
  json_extract_integer(p.attrs, 'seller', 'id') = 1
```

%% https://docs.axelor.com/adk/8.2/dev-guide/models/custom-models.html

# Custom Models

Starting from Axelor Open Platform v5, we can now add custom data models dynamically at runtime. The feature can be used
for use cases like dynamic survey forms, or preparing quick prototype etc.

## Models

The custom models can be defined from Model Management > Custom Models.

The image bellow shows the grid view listing all the defined custom models:

**Custom Models (grid)**

The image bellow shows the form view to create/edit custom models:

**Custom Models (form)**

Custom models are defined as `com.axelor.meta.db.MetaJsonModel` records with following properties:

- Name: Description
- `name`: Name of the custom model
- `title`: Display name of the custom model
- `onNew`: Action to call when creating new record
- `onLoad`: Action to call when loading record of this model
- `metaMenu`: Menu to use for this model
- `metaForm`: Form view to use for this model
- `metaGrid`: Frid view to use for this model
- `roles`: Roles who have permission to see these models

## Views

When we create custom models, `form` view and `grid` views along with a `menu` are automatically created.

The image bellow shows the grid view for a custom model `Question`.

**Grid View**

The image bellow shows the form view for a custom model `Question`.

**Form View**

%% https://docs.axelor.com/adk/8.2/dev-guide/models/index.html

# Overview

In this chapter we will see one of the main component of the modules, the domain objects.

The domain objects, also called models or entities are nothing but a representation
of data in object form used by the modules.

The domain objects are JPA pojo classes. The Axelor Open Platform uses
Hibernate as the JPA provider.

The domain objects are defined using XML in the `src/main/resources/domains`
folder. The definition is then used by code generator to generate entity and
repository classes.

The generated entity classes are JPA compatible pojo classes with some added
features to deal with collection fields & computed fields.

The generated repository classes provides methods for CRUD operations and some
finder methods. The repository class generation is configurable, we'll see
about this very soon.

%% https://docs.axelor.com/adk/8.2/dev-guide/models/models.html

# Models

## Definition

The entity classes represents domain models and are defined using xml format.

Each file should have proper declaration:

```xml
<?xml version="1.0" encoding="UTF-8"?>
<domain-models xmlns="http://axelor.com/xml/ns/domain-models"
  xmlns:xsi="http://www.w3.org/2001/XMLSchema-instance"
  xsi:schemaLocation="http://axelor.com/xml/ns/domain-models
  https://axelor.com/xml/ns/domain-models/domain-models_8.2.xsd">

  <!-- entity definitions here -->

</domain-models>
```

IMPORTANT: Java reserved keywords can't be used as field names. PostgreSQL reserved keywords can't be used as column
names.

Let's see with an example:

.axelor-contact/src/main/resources/domains/Address.xml
```xml
<module name="contact" package="com.axelor.contact.db" />

<entity name="Contact">
  <many-to-one name="title" ref="Title"/>
  <string name="firstName" required="true" />
  <string name="lastName" required="true" />

  <string name="fullName" namecolumn="true" search="firstName,lastName">
    <![CDATA[
    if (firstName == null && lastName == null)
        return null;
    if (title == null)
        return firstName + " " + lastName;
    return title.getName() + " " + firstName + " " + lastName;
  ]]></string>

  <date name="dateOfBirth"/>

  <string name="email" required="true" unique="true" max="100" />
  <string name="phone" max="20" massUpdate="true"/>
  <string name="notes" title="About me" large="true" />

  <one-to-many name="addresses" ref="Address" mappedBy="contact"/>

  <finder-method name="findByName" using="fullName" />
  <finder-method name="findByEmail" using="email" />
</entity>
```
(1) define a many-to-one field `title` referencing `Title` object
(2) define a string field `firstName`
(3) define a calculated string field `fullName`
(4) define a one-to-many field `addresses` referencing `Address` object
(5) define a custom finder method `findByName`

A domain model is defined using `<entity>` tag, it supports some attributes.

- `name` - name of the Entity (should begin with upper case letter)
- `cacheable` - whether to make this entity cacheable (default is false)
- `repository=[none|default|abstract]` - how to generate repository class
- `table` - table name for the entity
- `logUpdates` - whether to enable update logging (default is true)
- `extends` - inheritance base entity class
- `implements` - list of interfaces to implement (generally empty, or confirming the getter/setter)
- `persistable` - whether this entity is persistable (in database).
- `strategy=[SINGLE|JOINED|CLASS]` - inheritance strategy (default is SINGLE)
- `equalsIncludeAll` - whether to include all the simple non-function fields in equality test (default is false)
- `jsonAttrs` - whether to enable/disable generating "attrs" json field
- `allocationSize` - the amount to increment by when allocating sequence numbers from the sequence

### strategy

The `strategy` attribute can be used on base entity only. Each strategy results in a different database structure with
specific trade-offs regarding performance and data integrity.

- `SINGLE`: The Single table strategy creates one table for the entire class hierarchy. This is the default if it is
not explicitly specified.
- `JOINED`: The Joined strategy creates a separate table for each class, containing only its specific fields. The child
table links to the parent table via a Foreign Key. This is the most normalized approach.
- `CLASS`: The Class strategy (referring `InheritanceType.TABLE_PER_CLASS`) creates separate and independent table for
every concrete class. Each table contains all columns (inherited and specific).

**Choose your strategy carefully.**

Changing the inheritance strategy after going to production requires a complex data migration.

- **Recommended:** Use `SINGLE` for simple hierarchies or `JOINED` for complex data models requiring strict data
integrity.
- **Caution with `CLASS`:** While the `CLASS` strategy may seem convenient, it has significant drawbacks related to
performance: queries targeting the parent entity can become extremely slow as data grows (due to `UNION ALL`
operations).

### persistable

The `persistable` attribute can be used to define a non-persistable entity class
annotated with `@MappedSuperclass` that can be used as base class of other entities.

### allocationSize

The `allocationSize` attribute controls ID generation performance by determining how many IDs Hibernate pre-allocates
from the database sequence in a single call.

When Hibernate requests one value from the sequence, the database increments the sequence by the given `allocationSize`
and gives a "block" of, let's say 50 IDs (e.g., 100-149). Hibernate keeps these in RAM and assigns them instantly. It
only calls the DB again when it runs out (after the 50th insert). So with, let's say `allocationSize=50`, you save 49
database round trips per block, significantly improving insert performance in high-volume scenarios.

The default allocation size is `1` for backward compatibility, meaning every insert requires a database call. While
this ensures strict sequential IDs, it impacts performance.

Here is how to determinate the right value:

- Allocation Size: Use Case: Trade-offs

- **1**: Low-volume entities, when strict sequential IDs are required: Slowest: DB call per insert
- **10-20**: Medium-volume entities (users, products): Balanced performance and waste
- **50-100**: High-volume entities (logs, events, orders): Best performance, more wasted IDs on restart

- **ID Gaps:** IDs may not be strictly sequential, especially in multi-instance deployments
- **Wasted IDs:** Restarting an application instance loses any unused cached IDs
- **Multi-Instance:** Each application instance maintains its own independent ID cache
- **No Collisions:** Despite gaps, ID uniqueness is guaranteed across all instances

**Global Default:**

```properties
# Set default allocation size for all sequences
application.entity.sequence.default_allocation_size = 50
```

**Per-Entity Configuration:**

You can override the allocation size for specific sequences using:

```properties
# Format: application.entity.sequence.<SEQUENCE_NAME>.allocation_size
application.entity.sequence.MY_ENTITY_SEQ.allocation_size = 100
application.entity.sequence.MY_ENTITY_2_SEQ.allocation_size = 20
application.entity.sequence.MY_ENTITY_3_SEQ.allocation_size = 1
```

**Configuration Priority:**

The allocation size is determined in the following order (highest to lowest priority):

1. `allocationSize` defined in entity XML definition
2. Per-entity configuration: `application.entity.sequence.<SEQUENCE_NAME>.allocation_size`
3. Global default: `application.entity.sequence.default_allocation_size`
4. Fallback default: `1`

**Database Sequence Alignment**

The allocation size configuration must match the database sequence's `INCREMENT BY` value. Mismatches can cause
ID collisions, gaps, or other unexpected behavior. Make sure to CREATE or ALTER the database sequence with the right
increment :

```sql
-- in case of a new entity
CREATE SEQUENCE MY_ENTITY_SEQ START WITH 1 INCREMENT BY 50;
-- in case of existing entity
ALTER SEQUENCE MY_ENTITY_SEQ INCREMENT BY 50;
```

### `<module>` tag

The `<module>` tag can be used to define package names of the generated entities and repositories:

```xml
<!-- default behavior -->
<module name="contact"
  package="com.axelor.contact.db"
  repo-package="com.axelor.contact.db.repo"
  table-prefix="contact" />

<!-- custom behavior -->
<module name="contact"
  package="my.models"
  repo-package="my.repos"
  table-prefix="my" />
```

- `name` - is required, used to group entities in a logical module
- `package` - is required, used as java package name of the generated entity class
- `repo-package` - is optional, used as java package name of the generated repository class, defaults to `<package>.repo`
- `table-prefix` - is optional, used as table name prefix, defaults to module `name`

WARNING: If package name ends with .db, the second to last part of package name is used instead of module `name` for default table prefix, e.g. if package is named `com.axelor.sale.db`, `sale` will be used as default table prefix.

## Fields

Fields of different types are used to define model properties.

The following are the common attributes for all field types:

- Attribute: Description

- *`name`*: name of the field (required)
- `title`: display title of the field
- `help`: detailed help string
- `column`: database column name (if field name is reserved name in underlying database)
- `index`: whether to generate index of this field
- `default`: default value of the field
- `required`: whether the field value is required
- `readonly`: whether the field value is readonly
- `unique`: whether the field value is unique (defines unique constraint)
- `insertable`: whether the column is included in SQL INSERT statements generated by the persistence provider
- `updatable`: whether the column is included in SQL UPDATE statements generated by the persistence provider
- `hidden`: whether the field is hidden by default in user interfaces
- `transient`: whether the field is transient (can't be saved in db)
- `initParam`: whether to use the field as a contractor parameter
- `massUpdate`: whether to allow mass update on this field

Non-relational fields have the following extra attributes:

- Attribute: Description

- `nullable`: allow null value to be stored for fields that by default uses their system default when value is not given
- `selection`: selection key name
- `equalsInclude`: whether the field is included in equality test
- `formula`: whether this is a native SQL formula field

### Field types

#### String

The `<string>` field is used to define textual data fields.

The field accepts following additional attributes:

- Attribute: Description

- `min`: minimum length of the text value
- `max`: maximum length of the text value
- `large`: whether to use large text type
- `search`: comma-separated list of field names used by autocompletion UI component to search.
- `sequence`: user the specified custom sequence generator
- `multiline`: whether the string is multiline text (used by UI components)
- `translatable`: whether the field value is translatable
- `password`: whether the field is storing password text
- `encrypted`: whether the field is encrypted (learn more)
- `json`: whether the field is used to store json data
- `namecolumn`: whether this is a name column (used by UI components to display the record)

example:

```xml
<string name="firstName" min="1" />
<string name="lastName"/>
<string name="notes" large="true" multiline="true"/>
```

The `translatable` attribute can be used to mark the field values as translatable.
For example:

```xml
<entity name="Product">
  <string name="name" translatable="true" />
</entity>
```

Translated values are stored in same general translation table (no context saved).

The `encrypted` field values are stored in the database using AES-256 with `PBKDF2WithHmacSHA256`
key derivation. See Field Encryption for configuration and column size constraints.

#### Boolean

The `<boolean>` field is used to define boolean type fields.

example:

```xml
<boolean name="active" />
```

#### Integer

The `<integer>` field is used to define non-decimal numeric fields.

- Attribute: Description

- `min`: minimum value (inclusive)
- `max`: maximum value (inclusive)

example:

```xml
<integer name="quantity" min="1" max="100"/>
<integer name="count"/>
```

#### Long

The `<long>` field is used to define non-decimal numeric field where value can't
be represented by `integer` type.

- Attribute: Description

- `min`: minimum value (inclusive)
- `max`: maximum value (inclusive)

example:

```xml
<long name="counter"/>
```

#### Decimal

The `<decimal>` field is used to define decimal type fields using `java.math.BigDecimal` java type.

- Attribute: Description

- `min`: minimum value (inclusive)
- `max`: maximum value (inclusive)
- `precision`: precision of the decimal value (total number of digits)
- `scale`: scale of the decimal value (total number of digits in decimal part)

example:

```xml
<decimal name="price" precision="8" scale="2" />
```

#### UUID

The `<uuid>` field is used to define fields to store universally unique identifiers using `java.util.UUID` java type.

example:

```xml
<uuid name="productUid" />
```

#### Date

The `<date>` field is used to define fields to store date using `java.time.LocalDate` java type.

example:

```xml
<date name="orderDate" />
```

#### Time

The `<time` field is used to define fields to store time values using the
`java.time.LocalTime` java type.

example:

```xml
<time name="duration" />
```

#### DateTime

The `<datetime>` field is used to define fields to store datetime values using
the `java.time.LocalDateTime` java type.

- Attribute: Description

- `tz`: whether to use timezone info

In case of `tz` is true, the java type is `java.time.ZonedDateTime`

example:

```xml
<datetime name="startsOn" />
<datetime name="startsOn" tz="true"/>
```

#### Enum

The `<enum>` field is used to define fields with Java enumeration type.

- Attribute: Description

- `ref`: the fully qualified type name of the enumeration

example:

```xml
<enum name="status" ref="OrderStatus" />
```

The `OrderStatus` enumeration should be defined using domain xml like this:

**Enum with default values**
```xml
<enum name="OrderStatus">
  <item name="DRAFT" />
  <item name="OPEN" />
  <item name="CLOSED" />
  <item name="CANCELED" />
</enum>
```

**Enum with custom string values**
```xml
<enum name="OrderStatus">
  <item name="DRAFT" value="draft" />
  <item name="OPEN" value="open" />
  <item name="CLOSED" value="closed" />
  <item name="CANCELED" value="canceled" />
</enum>
```

**Enum with custom numeric values**
```xml
<enum name="OrderStatus" numeric="true">
  <item name="DRAFT" value="1" />
  <item name="OPEN" value="2" />
  <item name="CLOSED" value="3" />
  <item name="CANCELED" value="4" />
</enum>
```

For JPQL query on `enum` fields, we must always use query parameter.

```java
// this is a correct way
TypedQuery<Order> query = em.createQuery(
  "SELECT s FROM Order s WHERE s.status = :status");

query.setParameter("status", OrderStatus.OPEN);

// this is a wrong way
TypedQuery<Order> query = em.createQuery(
  "SELECT s FROM Order s WHERE s.status = 'OPEN'");

// using ADK query api
Query<Order> q = Query.of(Order.class)
  .filter("self.status = :status")
  .bind("status", "OPEN");

// or

Query<Order> q = Query.of(Order.class)
  .filter("self.status = :status")
  .bind("status", OrderStatus.OPEN);

// or directly as positional arguments
Query<Order> q = Query.of(Order.class)
  .filter("self.status = ?1 OR self.status = ?2", "DRAFT", OrderStatus.OPEN);
```

In scripting expressions, `enum` should be referenced using its type name. For example:

```xml
<check
  field="confirmDate"
  if="status == OrderStatus.OPEN &amp;&amp; confirmDate == null"
  error="Invalid value..." />
```

#### Binary

The `<binary>` field is used to store binary blobs.

- Attribute: Description

- `image`: if the field is intended to store image data
- `encrypted`: whether the field is encrypted
- `large`: whether the data is very large

TIP: only use this field for small or non-reusable binary data, prefer using
an `many-to-one` to `com.axelor.meta.db.MetaFile`.

By default, a binary field is mapped to a `bytea` database type. When using `large="true"`, it will map it to an `oid`
database type. It references to a large object stored in `pg_largeobject` system table. Use it only when data
stored is very large and needs streaming access but also considers the following downsides :

- Manual cleanup needed: Deleting a row doesn't delete the Large Object. You need to call `lo_unlink()` or use the `lo`
extension with triggers to avoid orphaned data.
- Harder to backup/restore: Since OIDs are stored in a global system table (`pg_largeobject`), they can complicate
backups.

example:

```xml
<binary name="photo" image="true" />
<binary name="report" />
```

#### ManyToOne

The `<many-to-one>` field is used to define a single value reference field using
many-to-one relationship.

- Attribute: Description

- `ref`: name of the reference entity class (FQN if not in same package)
- `table`: specify the join table name.
- `column2`: name of the foreign key column in the underlying database table referring the non-owning table.

example:

```xml
<many-to-one name="customer" ref="com.axelor.contact.db.Contact" />
```

#### OneToOne

The `<one-to-one>` field is used to define a single value reference field using
one-to-one relationship.

- Attribute: Description

- `ref`: name of the reference entity class (FQN if not in same package)
- `mappedBy`: for bidirectional fields, name of the owner side field
- `orphanRemoval`: specify whether to remove orphaned records if they have been removed from the relationship.
- `table`: specify the join table name.
- `column2`: name of the foreign key column in the underlying database table referring the non-owning table.

```xml
<!-- defined in Engine object -->
<one-to-one name="car" ref="com.axelor.cars.db.Car" />

<!-- defined in Cat object -->
<one-to-one name="engine" ref="com.axelor.cars.db.Engine" mappedBy="car"/>
```

#### OneToMany

The `<one-to-many>` field is used to define multi-value fields using one-to-many
relationship.

- Attribute: Description

- `ref`: name of the reference entity class (FQN if not in same package)
- `mappedBy`: for bidirectional fields, name of the inverse many-to-one field
- `orphanRemoval`: whether to remove orphaned records (default true)
- `orderBy`: specify the ordering of the collection value by the given field
- `table`: specify the join table name.
- `column2`: name of the foreign key column in the underlying database table referring the non-owning table.

```xml
<one-to-many name="items" ref="OrderItem" mappedBy="order" />
<one-to-many name="addresses" ref="Address" mappedBy="contact" />
```

#### ManyToMany

The `<many-to-many>` field is used to define multi-value fields using many-to-many
relationship.

- Attribute: Description

- `ref`: name of the reference entity class (FQN if not in same package)
- `mappedBy`: for bidirectional fields, name of the owner side field
- `orderBy`: specify the ordering of the collection value by the given field.
- `table`: specify the join table name.
- `column2`: name of the foreign key column in the underlying database table referring the non-owning table.

```xml
<many-to-many name="taxes" ref="Tax" />
```

### Other usages

#### Formula

The `formula="true"` on a field is used to define a SQL fragment (aka formula) instead of mapping a property into a column.
This kind of property is read-only (its value is calculated by your formula fragment). This field will not be created/saved
in database.

The SQL fragment defined can be as complex as you want, and it can even include subselects.

WARNING: You should be aware that the formula field usage takes a native SQL clause which may affect database portability.

```xml
<string name="fullName" namecolumn="true" search="firstName,lastName" formula="true">
  <![CDATA[
        CASE
            WHEN title IS NULL THEN first_name || ' ' || last_name
            ELSE (SELECT contact_title.name FROM contact_title WHERE contact_title.id = title) || ' ' || first_name || ' ' || last_name
        END
  ]]>
</string>

<string name="owner" formula="true">
  <![CDATA[
        ( SELECT CASE WHEN c.type = 'owner' THEN c.firstname + ' ' + c.lastname END FROM contacts c where c.folder_id = id )
  ]]>
</string>
```

## Index

The `<index>` tag can be used to define a composite index.

- `columns` : comma-separated list of field names (database column name from field `column` attribute can also be used)
- `name` : and optional name for the unique constraint.

```xml
<index columns="firstName,lastName,fullName" name="idx_names"/>
```

An index can be defined on a field using `index` attribute.
A custom index name can be provided (starting with 'idx_' prefix), else default
index name is generated using table name and column name.
By default, all reference fields, namecolumn, name, and code are automatically indexed.

```xml
<string name="firstName" required="true" index="true"/>
<string name="lastName" required="true" index="idx_contact_last_name"/>
```

## Unique Constraint

The `<unique-constraint>` tag can be used to define a composite unique constraint.

It is defined by specifying :

- `columns` : comma-separated list of field names (database column name from field `column` attribute can also be used)
- `name` : and optional name for the unique constraint.

```xml
<unique-constraint columns="firstName,lastName" />
<unique-constraint columns="firstName,lastName" name="uni_contact_first_name_last_name"/>
```

## Field Encryption

Field encryption stores sensitive values in the database using AES-256. The encryption key is derived from a password
using `PBKDF2WithHmacSHA256` with 600,000 iterations.

The default operation mode is *AES/GCM* (authenticated encryption), which provides both confidentiality and integrity - any tampering with the stored value is detected on decryption. The mode can be changed to `CBC` via
`encryption.algorithm`, but GCM is strongly recommended.

The ciphertext is self-describing: the iteration count, salt size, and IV size are embedded in the payload. This means
that changing the `encryption.password` or `encryption.algorithm` settings in the future does not break existing stored
values, as long as the old password is provided via `encryption.old-password` during migration.

```properties
# Encryption
# ~~~~~
# Set encryption password
# change this password to a unique, long, and complex string
encryption.password = MySuperSecretKey

# Set encryption algorithm: CBC or GCM (default)
#encryption.algorithm = GCM
```

Mark `<string>` and `<binary>` fields as encrypted in the model definition:

```xml
<string name="myEmail" encrypted="true" />
<binary name="myPicture" encrypted="true" />
```

Encrypted values are Base64-encoded in the database and are longer than the original plaintext. The table below gives
the maximum plaintext size that fits in a standard `VARCHAR(255)` column:

- Mode: Max plaintext bytes: Notes

- GCM (default): 132 B: Recommended - authenticated encryption
- CBC: 143 B: Legacy mode, no integrity check

NOTE: For single-byte encodings (ASCII, digits, symbols), bytes equal characters. Multi-byte UTF-8 characters reduce
the limit proportionally: 2-byte characters (e.g. `é`) halve it to ~66 chars, 3-byte characters (e.g. `中`) reduce it
to ~44 chars.

If 132 bytes is insufficient for a given field, increase the column size in the database schema (e.g. `VARCHAR(512)`)
rather than switching to CBC mode.

## Entity Listeners

One or more `<entity-listener>` tags can be used to define entity listeners. This would add an `@EntityListeners` annotation to the generated entity class:

```xml
<entity name="Contact">
  ...
  <entity-listener class="com.axelor.contact.db.repo.ContactListener"/>
</entity>
```

- Attribute: Description

- `class`: fully qualified name of the entity listener class

You may then define your own entity listener classes with callback methods annotated with lifecycle event annotations for which they are invoked:

```java
public class ContactListener {

  // Called upon PostPersist or PostUpdate events on Contact objects.
  @PostPersist
  @PostUpdate
  private void onPostPersistOrUpdate(Contact contact) {
    System.out.println("Contact saved");
  }
}
```

Lifecycle event annotations:

- `@PrePersist`
- `@PostPersist`
- `@PreRemove`
- `@PostRemove`
- `@PreUpdate`
- `@PostUpdate`
- `@PostLoad`

%% https://docs.axelor.com/adk/8.2/dev-guide/models/repositories.html

# Repositories

The repository classes provides data access and manipulation methods for the domain
models.

The `repository` attribute on `<entity>` can be used to customize the repository
class generation.

- `default` - generate default repository class (it's default behavior)
- `abstract` - generate abstract repository class (module may provide concrete implementation)
- `none` - do not generate repository class (if not required or module provides custom repository class)

Repository classes are further customized with `<finder>` and `<extra-code>` sections.
However, it's always advisable to generate only required repositories and if extra
features are required generate abstract repository and provide concrete implementation
with more features.

Modules can provide different implementation of a repository and configure them
using Guice module (however, only one implementation can be bound).

## Finders

The `<finder>` tag can be used to define finder methods for the repository classes.

- Attribute: Description

- *`name`*: method name, as a convention use `findBy` prefix
- *`using`*: fields to be used as method params, see bellow for custom params
- `filter`: provide custom filter expression (jpql where clause)
- `all`: whether to return all values (default false)
- `orderBy`: name of the field to order the result
- `cacheable`: whether the select query used is cacheable
- `flush`: whether the query flush mode is auto (default true)

The finder method parameters are specified by the `using` attribute value
(comma-separated list). A parameter can be a field name defined above or/and
a definition in the format `type:name` where `type` can be either of the
following type:

- `int`, `long`, `double`, `boolean`
- `Integer`, `Long`, `Double`, `Boolean`
- `String`, `BigDecimal`
- `LocalDate`, `LocalTime`, `LocalDateTime`, `DateTime`

If all the parameters are field names and `filter` is not given then an
ANDed filter on the given names is generated.

examples:

```xml
<finder name="findByName" using="fullName" />
<finder name="findByNameOrEmail" using="fullName,email" />

<finder name="findByCountry" using="String:country"
  filter="self.country.code = :country" all="true" />

<finder name="findByAnyOf" using="long:id,email,String:country"
  filter="self.id = :id or self.email = :email or self.country.code = :country"
  all="true" />
```

## Extra Code

The `<extra-import>` and `<extra-code>` tags are used to define additional code
to be included in generated repository classes.

Don't use this feature extensively. Use abstract repository class and provide
more features using concrete implementation. This is more readable and better
supported in IDE code editors.

example:

```xml
<extra-imports>
<![CDATA[
import org.slf4j.*;
import java.util.*;
]]>
</extra-imports>

<extra-code>
<![CDATA[
protected final Logger log = LoggerFactory.getLogger(getClass());

public List<String> getFooNames() {
  final List<String> names = new ArrayList<>();
  names.add("foo");
  names.add("bar");
  return names;
}

public Title saveAndLog(Title title) {
  log.info("saving Title instance: " + title.getCode());
  try {
    title = this.save(title);
  } catch (Exception e) {
    log.error("error saving Title");
  }
  return title;
}
]]>
</extra-code>
```

However, the same thing can be achieved like this:

```xml
<entity name="Title" repository="abstract">
...
</entity>
```

and a concrete implementation of generated `AbstractTitleRepository` like this:

```java
package com.axelor.contact.db.repo;

import org.slf4j.*;
import java.util.*;

public class TitleRepository extends AbstractTitleRepository {

  protected final Logger log = LoggerFactory.getLogger(getClass());

  public List<String> getFooNames() {
    final List<String> names = new ArrayList<>();
    names.add("foo");
    names.add("bar");
    return names;
  }

  public Title saveAndLog(Title title) {
    log.info("saving Title instance: " + title.getCode());
    try {
      title = this.save(title);
    } catch (Exception e) {
      log.error("error saving Title");
    }
    return title;
  }
}
```

%% https://docs.axelor.com/adk/8.2/dev-guide/models/sequences.html

# Sequences

The custom sequences can be used to generate a patterned sequential string
values. These are especially useful to generate sequences for sale order,
employee, invoice etc.

IMPORTANT: Sequences are stored as `MetaSequence` records, you must update meta
records after adding new sequences.

The sequence can be defined like this:

```xml
<domain-models ...>

  <sequence name="sale.order.seq" initial="1" increment="1" padding="5" prefix="SO"/>

  <entity name="Order">
    <many-to-one name="customer" ref="com.axelor.contact.db.Contact" required="true"/>
    <string name="name" sequence="sale.order.seq" />
    ...
  </entity>

  ...
</domain-models>
```

The `<sequence>` tag has the following attributes:

- Attribute: Description

- *`name`*: the name of the sequence (required)
- `prefix`: the prefix string (optional)
- `suffix`: the suffix string (optional)
- `padding`: the padding width of the numeric part of the sequence (optional)
- `initial`: the initial value of the numeric part (default 1)
- `increment`: the increment step for the numeric part (default 1)

So for the above example, sequences are generated like this:

```
SO00001
SO00002
SO00003
...
SO0000N
```

Sequence fields will be automatically assigned while saving new records. If you want to obtain sequence values
in some rare cases, you can do something like this:

```java
public class MyService {

  @Transactional
  public void doSomeThing() {

    Order order = new Order();

    // not required though
    order.setName(JpaSequence.nextValue("sale.order.seq"));

    ...
  }
}
```

%% https://docs.axelor.com/adk/8.2/dev-guide/modules/coding.html

# Services & Controllers

Until now, we have seen how to define objects, view, actions using xml syntax.
However, the business code has to be implemented by writing some real code.

Besides Java, the most natural candidates to write business code are pure JVM
languages like Groovy, Scala or Kotlin.
The Groovy support is built-in, just make sure to add
`apply plugin: groovy` to your modules `build.gradle` script. For other languages,
check gradle integration for them.

## Services

The actual business implementation is done at service layer. Services
are Java classes whose lifecycle is managed by Guice framework.

The pattern is something like this:

- Define a business service interface
- Provide a default implementation of the service
- Bind the service interface with the default implementation

The interface should provide the blueprint of your business requirements
that should be fulfilled.

```java
package com.axelor.contact.service;

import com.axelor.contact.db.Contact;

public interface HelloService {

  String say(Contact contact);

  String hello();
}
```

The interface defines two methods to fulfill our business requirements.
The application module that defines the interface can provide a default
implementation of this interface.

For the above example, an implementation may look like this:

```java
package com.axelor.contact.service;

import org.slf4j.Logger;
import org.slf4j.LoggerFactory;

import com.axelor.contact.db.Contact;

public class HelloServiceImpl implements HelloService {

  protected Logger log = LoggerFactory.getLogger(getClass());

  @Override
  public String say(Contact contact) {
    return String.format("Welcome, '%s!'", contact.getFullName());
  }

  @Override
  public String hello() {
    return "Hello, World!";
  }
}
```

You can mark the implementation with appropriate scope
if required (read the docs carefully before using them).

Now the business service should be utilized somewhere to fulfill the business
requirement. Generally, use web controllers to expose services.

## Controllers

The controllers are intermediary between views & service layer.

```java
package com.axelor.contact.web;

import jakarta.inject.Inject;
import com.google.inject.servlet.RequestScoped;

import com.axelor.contact.db.Contact;
import com.axelor.contact.service.HelloService;

import com.axelor.meta.CallMethod;

import com.axelor.rpc.ActionRequest;
import com.axelor.rpc.ActionResponse;
import com.axelor.rpc.Response;

@RequestScope
public class HelloController {

  @Inject private HelloService service;

  public void say(ActionRequest request, ActionResponse response) {

    Contact contact = request.getContext().asType(Contact.class);
    String message = service.say(contact);

    response.setFlash(message);
  }

  @CallMethod
  public Response validate(String email) {

    Response response = new ActionResponse();

    // validate email & set response properties
    // logic can be moved to service layer

    if (email == null) {
      response.addError("email", "Email required");
    } else if (!email.matches("\w+@\w+")) {
      response.addError("email", "Invalid email.");
    }

    return response;
  }
}
```
(1) controller lifecycle
(2) inject a service
(3) controller method
(4) get the view context and convert to business object
(5) call service method
(6) mark the response to flash the message on client
(7) free form controller method should be annotated with `@CallMethod`
(8) free form controller method

The `ActionRequest` and `ActionResponse` are special classes to deal with
action requests and responses. For more details see the API documentation.

### Response Signals

`ActionResponse.setSignal(signal, data)` is used to send any arbitrary signal to the client. Here are a couple of them that might be of interest:

- `refresh-app`
- refresh browser tab (send null data)

- `refresh-tab`
- refresh current tab in the application (send null data)

The free form controller methods can accept any parameter. The views/actions
can pass the param values from the current context.

Controllers generally don't implement business logic, but deal with RPC requests only.

The controller methods can be used from XML actions and views:

```xml
<button name="greet" title="Greet" onClick="com.axelor.contact.web.HelloController:say" />
```

Or a free form controller method

```xml
<form name="contact-form" model="com.axelor.contact.db.Contact">
  ...
  <field name="email" onChange="com.axelor.contact.web.HelloController:validate(email)"/>
  ...
</form>
```

The format of using controller method is like this:

  :[(var1,var2[,...])]

where `fqn` is fully qualified name of the controller, followed by a colon `:`
followed by `method` name and optionally parameter values from current context
if the method is a free form method.

## Configuration

The services should be configured with a special class called Guice module but
in our case should be derived from the `com.axelor.app.AxelorModule`.

```java
package com.axelor.contact;

import com.axelor.app.AxelorModule;
import com.axelor.contact.service.HelloService;
import com.axelor.contact.service.HelloServiceImpl;

public class ContactModule extends AxelorModule {

  @Override
  protected void configure() {
    bind(HelloService.class).to(HelloServiceImpl.class);
  }
}
```

(1) The guice module class used to configure services
(2) Bind the service with desired implementation

The `bind(HelloService.class).to(HelloServiceImpl.class);` tells the application
that "bind HelloService interface to HelloServiceImpl".

See Guice documentation for more details on dependency injection and bindings.

## Overriding

For some different business requirements, we may have to provide some different
implementation.

For example, here the default implementation of say method returns
`"Welcome 'Some Name!'"`` message. If we want to replace this message with say
`"You are welcome 'Some Name!'"` without changing the original code, we provide
a new implementation.

The pattern is like this:

- Override the default implementation in another module
- Chain bind the default implementation with new implementation
- The service interface now binds to the new implementation

```java
package com.axelor.sale.service;

import com.axelor.contact.db.Contact;
import com.axelor.contact.service.HelloServiceImpl;

public class HelloServiceSaleImpl extends HelloServiceImpl {

  @Override
  public String say(Contact contact) {
    log.info("Overriding the default HelloService.say ...");
    String message = super.say(contact);
    log.info("The default message was: {}", message);
    message = String.format("You are welcome '%s!'", contact.getFullName());
    log.info("I would say: {}", message);
    return message;
  }
}
```

Technically, we can provide pure implementation of `HelloService` other then
extending the default implementation but that requires much more efforts to
configure the application. In that case, the main application module should
exclusively bind the business services.

However, in most cases the scheme described here works just fine.

The `HelloServiceSaleImpl` extends the `HelloServiceImpl` and overrides
the `say` method with different message.

Now the new implementation must be configured so that the application can know
about it. This should be again done from the configuration module.

```java
package com.axelor.sale;

import com.axelor.app.AxelorModule;
import com.axelor.contact.service.HelloServiceImpl;
import com.axelor.sale.service.HelloServiceSaleImpl;

public class SaleModule extends AxelorModule {

  @Override
  protected void configure() {
    bind(HelloServiceImpl.class).to(HelloServiceSaleImpl.class);
  }
}
```

Here you can see, we are not binding `HelloService` interface but the default
implementation with the new one. This is called chain binding. It is because,
we can't bind same interface/implementation more then once in the application.

If we have to do that in some case, the binding should be done from the main
application module exclusively.

Now, the application will pick up the `HelloServiceSaleImpl`
for the `HelloService` interface and wherever you inject the `HelloService`, you
will get an instance of the `HelloServiceSaleImpl` class.

See Guice Documentation for more details.

## Maintenance Service

You can define maintenance mode behavior by implementing `MaintenanceService`:

```java
import com.axelor.web.service.MaintenanceService;

public class ContactModule extends AxelorModule {

  @Override
  protected void configure() {
    // (...module configuration)

    // Bind the maintenance service interface to your implementation.
    bind(MaintenanceService.class).to(MyMaintenanceService.class);
  }
}
```

```java
public class MyMaintenanceService implements MaintenanceService {

  // Implement your maintenance mode logic.
  // By default, maintenance mode is never enabled.
  @Override
  public boolean isMaintenanceMode(User user, HttpServletRequest httpRequest) {
    return /*custom condition*/;
  }
}
```

Default maintenance page is `error-503.html`.
Note that you are free to override it if needed, by putting your own `error-503.html`
in the `src/main/webapp` directory of your module.

%% https://docs.axelor.com/adk/8.2/dev-guide/modules/events.html

# Events

The Axelor Open Platform implements a subset of the CDI 2.0 event notification model.
Event observer classes need to be bound and have observer methods, ie. methods that take an event as parameter, annotated with `@Observes`, optional `@Priority` (observer methods are called in ascending order of priority) and other optional qualifiers in order to narrow down which events to observe. Observer methods are called whenever the corresponding event is fired.

## Built-in Events

All built-in events are located inside the `com.axelor.events` package.

### Login Events

These events are fired during user login process.

- `PreLogin(AuthenticationToken token)` - fired before user login
- `PostLogin(AuthenticationToken token, User user, Throwable error)` - fired after user login

- Field: Description

- `token`: authentication token
- `user`: authenticated user
- `error`: exception that caused login failure

`PostLogin` observer methods may use a `@Named` qualifier with either `PostLogin.SUCCESS` or `PostLogin.FAILURE`.

```java
import com.axelor.event.Observes;
import com.axelor.events.PostLogin;

import jakarta.inject.Inject;
import jakarta.inject.Named;
import jakarta.servlet.http.HttpServletRequest;

@RequestScoped
public class LoginObserver {

  @Inject private HttpServletRequest request;

  // Observes successful login.
  void onLoginSuccess(@Observes @Named(PostLogin.SUCCESS) PostLogin event) {
    final String userCode = event.getUser().getCode();
    final String userAgent = request.getHeader("User-Agent");
    System.out.printf("User: %s, User-Agent: %s%n", userCode, userAgent);
  }
}

```

If you want to redirect the current request to a new URL, you may use `WebUtils.issueRedirect`.

### Action Events

These events are fired when actions are called.

- `PreAction(String name, Context context)` - fired before action execution
- `PostAction(String name, Context context, Object result)` - fired after action execution

- Field: Description

- `name`: name of the action
- `context`: context of the action
- `result`: object returned by the action

Observer methods may use the `@Named` qualifier with the name of the action to observe.

```java
import com.axelor.event.Observes;
import com.axelor.events.PostAction;

import jakarta.inject.Named;

public class SaleOrderObserver {

  // Observes built-in post-action event by its name.
  void onConfirmed(@Observes @Named("action-sale-order-confirm") PostAction event) {
    System.out.println(event.getName());
  }
}
```

### Request Events

These events are fired during server requests (REST service).

- `PreRequest(Object source, Request request)` - fired before a request
- `PostRequest(Object source, Request request, Response response)` - fired after a request

- Field: Description

- `source`: source of the event
- `request`: request object
- `response`: response object

Observer methods may use the `@Named` qualifier with the name of the request to observe:

- `RequestEvent.SEARCH`
- `RequestEvent.EXPORT`
- `RequestEvent.READ`
- `RequestEvent.FETCH`
- `RequestEvent.SAVE`
- `RequestEvent.MASS_UPDATE`
- `RequestEvent.REMOVE`
- `RequestEvent.COPY`
- `RequestEvent.FETCH_NAME`

Observer methods may also use the built-in `@EntityType` qualifier to select which entity type to observe.

```java
import com.axelor.event.Observes;
import com.axelor.event.Priority;

import com.axelor.events.PostRequest;
import com.axelor.events.RequestEvent;
import com.axelor.events.qualifiers.EntityType;

import jakarta.inject.Named;

public class ContactObserver {

  void onExport(@Observes @Priority(0)
      @Named(RequestEvent.EXPORT) @EntityType(Contact.class) PostRequest event) {
    System.out.println(event.getSource());
  }
}
```

#### Workflow Status Tags

Observing fetch events, it is possible to add workflow status as tags in the form view.

```java
  public void onFetch(@Observes @Named(RequestEvent.FETCH) PostRequest event) {
    @SuppressWarnings("unchecked")
    final Map<String, Object> values = (Map<String, Object>) event.getResponse().getItem(0);
    if (values != null) {
      final List<Map<String, Object>> status = new ArrayList<>();
      status.add(Map.of("name", "s1", "title", "Status 1", "color", "red"));
      values.put("$wkfStatus", status);
    }
  }
```

`status` should be a list of maps with the following keys:

- name - name of the node
- title - display title
- color - background HTML color

### Application Events

These events are fired during application startup and shutdown.

- `StartupEvent()` - fired after application initialization
- `ShutdownEvent()` - fired before application shutdown

## Custom Events

### Event Object

You can create your own events. An event object can be any kind of POJO:

```java
public class ContactSaved {
  private final Contact contact;

  public ContactSaved(Contact contact) {
    this.contact = contact;
  }

  public Contact getContact() {
    return contact;
  }
}
```

### Event Source

A service firing an event is an event source. To fire an event, a service needs to inject a parameterized Event object and invoke its `fire` method with an instance of the event object as parameter:

```java
import com.axelor.event.Event;
import jakarta.inject.Inject;

public class ContactService {

  @Inject private Event<ContactSaved> contactSavedEvent;

  // Probably should be called from entity listener.
  public void fireContactSavedEvent(Contact contact) {
    contactSavedEvent.fire(new ContactSaved(contact));
  }
}
```

(1) See entity listeners.

### Event Observer

You can observe your custom events in an event observer. Remember that the observer class needs to be bound and consists of observer methods.

```java
import com.axelor.event.Observes;

public class ContactObserver {

  void onContactChanged(@Observes ContactSaved event) {
    Contact contact = event.getContact();
    System.out.println(contact);
  }
}
```

### Qualifiers

When firing your events, you can also `select` your own qualifiers in order to narrow down which observer methods to call:

```java
import com.axelor.event.Event;
import com.axelor.event.NamedLiteral;
import jakarta.inject.Inject;

public class ContactService {

  @Inject private Event<ContactSaved> contactSavedEvent;

  public void fireContactSavedEvent(Contact contact) {
    contactSavedEvent.fire(new ContactSaved(contact));
  }

  public void fireContactSavedEventSuccess(Contact contact) {
    contactSavedEvent.select(NamedLiteral.of("success")).fire(new ContactSaved(contact));
  }

  public void fireContactSavedEventFailure(Contact contact) {
    contactSavedEvent.select(NamedLiteral.of("failure")).fire(new ContactSaved(contact));
  }
}
```

```java
public class ContactObserver {

  void onContactChanged(@Observes ContactSaved event) {
    // Called by fireContactSavedEvent,
    // fireContactSavedEventSuccess, and fireContactSavedEventFailure.
  }

  void onContactChangedSuccess(@Observes @Named("success") ContactSaved event) {
    // Called by fireContactSavedEventSuccess.
  }

  void onContactChangedFailure(@Observes @Named("failure") ContactSaved event) {
    // Called by fireContactSavedEventFailure.
  }
}
```

%% https://docs.axelor.com/adk/8.2/dev-guide/modules/global-search.html

# Global Search

> 🏷️ Available in Axelor Enterprise edition

The Global Search feature provides a powerful, system-wide full-text search capability, allowing users to quickly find information across different types of records in the application. It is built on top of Hibernate Search and backed by Elasticsearch or OpenSearch.

TIP: For detailed information about Hibernate Search capabilities, see the Hibernate Search Reference Documentation.

NOTE: Both Elasticsearch and OpenSearch are supported as backend search engines. This documentation uses "Elasticsearch" for simplicity, but all features apply to OpenSearch as well.

## Configuration

To enable and configure the Global Search feature, you need to set several properties in your `axelor-config.properties` file.

### Enabling Global Search

Global Search is enabled by setting the Hibernate Search backend to Elasticsearch. The same configuration works for both Elasticsearch and OpenSearch.

.axelor-config.properties
```properties
# Enable Elasticsearch backend for Hibernate Search
# Works for both Elasticsearch and OpenSearch
hibernate.search.backend.type = elasticsearch

# Backend host configuration
# For Elasticsearch: default port 9200
# For OpenSearch: default port 9200
hibernate.search.backend.hosts = localhost:9200
```

IMPORTANT: The `elasticsearch` backend type is used for both Elasticsearch and OpenSearch. Hibernate Search's Elasticsearch backend is compatible with OpenSearch.

### Backend Connection Settings

Configure connection parameters for the Elasticsearch/OpenSearch backend.

```properties
# Protocol (http or https)
hibernate.search.backend.protocol = https

# Authentication
hibernate.search.backend.username = elastic
hibernate.search.backend.password = changeme

# Connection timeout in milliseconds
hibernate.search.backend.connection_timeout = 3000

# Read timeout in milliseconds
hibernate.search.backend.read_timeout = 60000

# Request timeout in milliseconds (for index/search operations)
hibernate.search.backend.request_timeout = 60000
```

NOTE: For production deployments, use HTTPS and proper authentication credentials.

For additional configuration options including schema management, automatic indexing strategies, and performance tuning, see the Hibernate Search Configuration Reference.

### Version Compatibility

Hibernate Search 7.2 supports the following backend versions:

- **Elasticsearch**: 7.10 - 8.18
- **OpenSearch**: 1.3 - 2.16

NOTE: Using versions outside this range may result in compatibility issues or unsupported features. For the latest compatibility information, see Hibernate Search 7.2 Release Notes.

For more configuration options, refer to:

- Hibernate Search - Elasticsearch Backend Configuration
- Elasticsearch Settings Reference
- OpenSearch Configuration Guide

### Indexing Configuration

The indexing process can be tuned for performance.

```properties
# Number of entities to fetch and process in each batch during mass indexing.
global-search.indexer.batch-size = 100

# Number of parallel threads to use for loading entities from the database.
global-search.indexer.threads = 4

# Transaction timeout in seconds for the mass indexer.
global-search.indexer.timeout = 600
```

### File Indexing

The content of attached files can also be indexed. You can configure the maximum file size and the types of files to be indexed.

```properties
# Maximum size of files (in MB) to be considered for content indexing.
global-search.file.max-size = 5

# Comma-separated list of additional MIME types to be indexed.
# By default, common document types (pdf, doc, xls, etc.) are supported.
global-search.file.type.custom = application/json,application/javascript
```

## Indexing

Before you can use the search, you need to build the search index.

### Mass Indexing

The initial index for all entities is created using a mass indexer. This process can be started via the command-line interface.

**CLI Command**
```sh
$ ./bin/axelor search index
```

This command will find all entities configured for indexing and process them.

You can use the following options:

- `--drop`: Drops the existing index and schema before starting.
- `--tenant <tenant_id>`: If multi-tenancy is enabled, you can specify which tenant to index.

```sh
# Re-index everything from scratch
$ ./bin/axelor search index --drop

# Index a specific tenant
$ ./bin/axelor search index --tenant my_tenant
```

### Automatic Indexing

Once the initial index is created, Hibernate Search automatically keeps the index synchronized with database changes. Any creation, update, or deletion of an indexed entity will trigger a corresponding update in the search index.

## Mapping Configuration

You define which entities and fields should be indexed in a YAML configuration file. By default, the application looks for a file named `axelor-search.yaml` in the classpath. You can specify a different file using the `global-search.mapping-file` property.

.axelor-config.properties
```properties
global-search.mapping-file = /path/to/my-search-mapping.yaml
```

### YAML Mapping Example

Here is an example configuration for indexing different types of entities.

.axelor-search.yaml
```yaml
indexes:
  - entity: com.axelor.contact.db.Country
    fields:
      - field: code
      - field: name
  - entity: com.axelor.contact.db.Address
    fields:
      - field: street
      - field: area
      - field: city
      - field: zip
      - field: country
        depth: 2
        include:
          - name
          - code
  - entity: com.axelor.contact.db.Contact
    index: Contact
    fields:
      - field: fullName
      - field: addresses
        depth: 2
      - field: title
        depth: 1
  - entity: com.axelor.sale.db.Product
    fields:
      - field: name
      - field: code
      - field: attrs
  - entity: com.axelor.meta.db.MetaJsonRecord
    fields:
      - field: jsonModel
      - field: name
      - field: attrs
```
(1) Index related entity fields up to depth 2
(2) Only include specific paths from the related entity
(3) Optional custom index name - makes this entity directly searchable
(4) JSON field - content indexed automatically

**Configuration Options:**

-   `entity`: The fully qualified name of the entity to configure
-   `index`: (Optional) Index name - when specified, the entity becomes directly searchable. When omitted, the entity's field configuration is used only when it's embedded in other indexed entities
-   `fields`: List of fields to be indexed
    *   `field`: The name of the property in the entity
    *   `depth`: (For related entities) How deep to index the related entity's fields
    *   `include`/`exclude`: (For related entities) Explicitly include or exclude specific paths

**Special Field Types:**

- **Translatable fields**: Translatable values are automatically indexed in all available languages
- **File fields**: File content is automatically extracted and indexed
- **Custom fields**: Custom fields are automatically indexed

## Search Usage

The global search feature provides a simple yet powerful interface for finding information across your entire application.

### Accessing Global Search

There are two ways to access the global search:

1. **Click the search icon** in the top navigation bar:

2. **Use the keyboard shortcut**: Press Ctrl+/ from anywhere in the application

### Using the Search Interface

Once activated, the search interface provides:

- A search input field where you can type your query
- An optional filter dropdown (labeled "All...") to narrow results to specific entity types
- A results area displaying matching records with highlighted search terms

Search results display:

- **Entity type badge**: Shows the type of record (e.g., "Product")
- **Record details**: Key fields from the matching record
- **Highlighted matches**: Search terms are highlighted in yellow to show where matches occurred

Click on any search result to open the corresponding record.

### Search Syntax

The search supports a rich query syntax:

-   **Multiple keywords**: Use `|` to search for multiple terms. Example: `invoice|customer`
-   **Phrase search**: Use double quotes to search for an exact phrase. Example: `"blue shirt"`
-   **Wildcard search**: Use `*` at the end of a word for prefix queries. Example: `comp*` will match `computer` and `company`.
-   **Fuzzy search**: Use `~` followed by a number (1, 2, or 3) to find similar words. `1` is the most similar. Example: `fast~1` might match `fact`.

The search syntax is based on the Simple Query String query (also supported in OpenSearch).

IMPORTANT: Wildcard queries (`*`) can be slow on large datasets. Use them sparingly for better performance.

## Multi-Language Search

Global Search automatically supports translatable fields, allowing users to search content in their preferred language.

### How It Works

When a field is marked as translatable, its translations are automatically indexed alongside the original value.

**Example Entity**
```xml
<entity name="Product">
  ...
  <string name="description" translatable="true"/>
</entity>
```

When this product is indexed with description "Red Laptop" and translations exist in the `MetaTranslation`:

- Original: "Red Laptop"
- French: "Ordinateur Rouge"
- German: "Roter Laptop"

All these values are automatically indexed and searchable.

### Language-Specific Search

Search queries automatically filter results based on the user's current language preference:

- Searches both original field values and translations for the user's language
- Original values are always searched regardless of user language

**Example**
```
User language: French
Search query: "ordinateur"
Result: Finds "Red Laptop" product via its French translation
```

## Performance Best Practices

### Indexing Performance

- **Batch size**: Adjust `global-search.indexer.batch-size` based on available memory (default: 100)
- **Thread count**: Set `global-search.indexer.threads` based on CPU cores (default: 4)
- **Schedule mass indexing**: Run during off-peak hours for large datasets

See Hibernate Search Mass Indexer documentation for advanced tuning.

### Search Performance

- Avoid wildcard queries at the beginning of terms (e.g., `*term`)
- Use phrase queries sparingly
- Consider adding specific fields to search instead of searching all fields
- Monitor cluster health via Elasticsearch Cluster Health API or OpenSearch Cluster Health API

### Cluster Sizing

For production deployments, consider:

- **Heap size**: Set to 50% of available RAM (max 32GB)
- **Sharding**: Start with 1 shard per index, adjust based on data size
- **Replicas**: Use at least 1 replica for high availability

For sizing guidance, see:

- Elasticsearch Shard Sizing Guide
- OpenSearch Cluster Tuning

## Troubleshooting

### Translations Not Appearing in Search

If translated values are not being found:

1. **Check META_TRANSLATION table**: Ensure translations exist with key format `value:OriginalValue`
2. **Verify field is translatable**: Check that `@Widget(translatable=true)` is set on the entity field
3. **Reindex after adding translations**: Run `./bin/axelor search index --drop` to rebuild the index
4. **Check indexed data**: Query Elasticsearch directly to verify translations are present in the index
5. **Verify user language**: Ensure the user's language preference matches available translations

### Connection Issues

If search is not working at all:

1. **Verify backend is running**: Check `http://localhost:9200/_cluster/health`
2. **Check configuration**: Verify `hibernate.search.backend.type` and `hibernate.search.backend.hosts` in `axelor-config.properties`
3. **Review logs**: Check both application and backend logs
4. **Network**: Ensure firewall allows connection to backend port

For more troubleshooting tips, see:

- Hibernate Search Troubleshooting
- Elasticsearch Troubleshooting Guide
- OpenSearch Troubleshooting

### Index Corruption

If you encounter index corruption or inconsistencies:

```sh
# Drop and recreate the entire index
$ ./bin/axelor search index --drop

# For specific tenant
$ ./bin/axelor search index --drop --tenant my_tenant
```

WARNING: Dropping the index will require rebuilding it completely, which can take significant time for large datasets.

## Additional Resources

### Documentation

- Hibernate Search Documentation
- Hibernate Search 7.2 Compatibility - Version requirements and supported backends
- Elasticsearch Reference Documentation
- OpenSearch Documentation
- Elasticsearch Query DSL
- OpenSearch Query DSL

### Tools

**Elasticsearch:**

- Kibana - Elasticsearch management and visualization
- ElasticVue - Browser extension for Elasticsearch

**OpenSearch:**

- OpenSearch Dashboards - OpenSearch management and visualization
- OpenSearch Clients - Various client libraries

**Multi-Backend:**

- ElasticVue Desktop - Desktop application supporting both Elasticsearch and OpenSearch

### Community

- Hibernate Search Forum
- Elastic Community Forum
- OpenSearch Community Forum

%% https://docs.axelor.com/adk/8.2/dev-guide/modules/hibernate-listeners.html

# Hibernate Event Listeners

The Axelor Open Platform provides a mechanism for registering custom listeners for various Hibernate events, such as pre-insert, pre-update, post-insert, etc.

## Usage

To add a custom Hibernate event listener, you need to follow these steps:

1.  Create a listener class.
2.  Create a configurator class that implements `HibernateListenerConfigurator`.
3.  Bind the configurator in your `AxelorModule`.

### Create a Listener

Implement one of Hibernate's event listener interfaces.
For example, to execute logic before an entity is inserted, you would implement `org.hibernate.event.spi.PreInsertEventListener`.

```java
public class MyPreInsertEventListener implements PreInsertEventListener {

  private static final Logger log = LoggerFactory.getLogger(MyPreInsertEventListener.class);

  @Override
  public boolean onPreInsert(PreInsertEvent event) {
    if (event.getEntity() instanceof Product) {
      log.info("A new Product is about to be inserted: {}", event.getEntity());
    }

    // Return false to allow the insertion to proceed.
    return false;
  }
}
```

### Implement a Configurator

Create a class that implements `com.axelor.db.audit.HibernateListenerConfigurator`. This class is responsible for registering your listeners with Hibernate's `EventListenerRegistry`. You can inject your listener instances directly into the configurator.

```java
public class MyHibernateListenerConfigurator implements HibernateListenerConfigurator {

  private final MyPreInsertEventListener myPreInsertEventListener;
  // Possibly declare more listeners...

  @Inject
  public MyHibernateListenerConfigurator(MyPreInsertEventListener myPreInsertEventListener) {
    this.myPreInsertEventListener = myPreInsertEventListener;
  }

  @Override
  public void registerListeners(EventListenerRegistry registry) {
    registry.appendListeners(EventType.PRE_INSERT, myPreInsertEventListener);
    // Possibly register more listeners...
  }
}
```

### Bind a Configurator

Finally, bind your configurator in your module's `configure()` method using helper method `addHibernateListenerConfigurator()`
that uses Guice's `Multibinder` to be able to bind multiple configurators.

```java
public class MyModule extends AxelorModule {

  @Override
  protected void configure() {
    // Other configurations...

    // Bind the configurator.
    // You can add multiple configurators from different modules.
    addHibernateListenerConfigurator(MyHibernateListenerConfigurator.class);
  }
}
```

## Supported Event Types

You can register listeners for any event type defined in the `org.hibernate.event.spi.EventType` enum. Common event types include:

- `PRE_INSERT`
- `PRE_UPDATE`
- `PRE_DELETE`
- `POST_INSERT`
- `POST_UPDATE`
- `POST_DELETE`
- `POST_LOAD`
- And others...

You can register listeners for any of these event types using the `EventListenerRegistry` provided in the `registerListeners` method.

## Performance Considerations

Hibernate event listeners should be used sparingly because of performance concerns. Each listener adds overhead to database operations, and excessive or poorly optimized listeners can significantly impact application performance. Consider the necessity of each listener and optimize their logic to minimize processing time.

%% https://docs.axelor.com/adk/8.2/dev-guide/modules/i18n.html

# Internationalization

Internationalization, often referred to as i18n, is a very important feature
of any business application in today's globalized economy.

The Axelor Open Platform provides a very efficient way to make your application multilingual.

## Translations

Unlike the standard Java practice to provide translations catalogs with
properties files, the translations are stored in separate CSV files for each language.
This is because the Axelor Open Platform stores and loads translations from database
to allow live update of translations by end-users.

The structure of the translation files in an Axelor module looks like this:

```
src/main/resources/i18n/messages.csv
src/main/resources/i18n/messages_en.csv
src/main/resources/i18n/messages_fr.csv
```

The `messages.csv` is the template from which we have to create language specific
`messages_<language>.csv` files. The template should not be updated manually as
it's automatically generated using the string extraction utility.

The language part in the filename should follow the IETF BCP 47 language tag standard (e.g. `en`, `en-US`, `fr`, `fr-CA`). The language tags are case-insensitive, but it is recommended to use the canonical form (e.g. `en-US` instead of `en-us`). Once loaded into the database, the language tags are normalized to the canonical form.

The following Gradle task can be used to extract and update message files:

```sh
  $ ./gradlew i18n [--with-context] [--languages <comma-separated language tags>]
```

By default, initial messages files are generated for `en` and `fr` languages.
Use the `--languages` option to generate messages for additional languages.

The CSV files have four columns:

- `key` - the original string
- `message` - the translated string
- `comment` - some comments for/by language translator
- `context` - a list of file names with line numbers where the text can be found

The `context` column is populated only if `--with-context` option is used.

The translation messages are imported in the database during the db initialization.
The corresponding database table only stores `key` and `message`.

The key is the original text extracted from the Java, Groovy or XML files. In case
of fields where title is not given, the field name is automatically converted to
human-readable form.

```xml
<entity name="Contact">
  ...
  <string name="fullName" help="true" />
  ...
</entity>
```

In this case, as there is no title given, a human-readable text `Full name` is
generated and used as the key. Also, the `help="true"` is used to automatically
generate key for help attribute. The format of auto generate help key is
`help:<entity>.<field>` so in this case a key `help:Contact.fullName` is
generated.

The context is a list of file name + line number where the key is found:

```
main/resources/domains/Contact.xml:100
main/resources/domains/Contact.xml:150
main/java/com/axelor/contact/controller/HelloController.java:57
```

It means the key is found in those files on the given line. This allows
translators to locate the text and understand the context to provide correct
translation or suggest changes in case of conflicting meanings. In that case, we
can choose to use some logical non-human readable keys and provide readable text
from the translation.

Because of the context column being a multiline value, it's difficult to edit
the CSV files in plain text editors. So always prefer editing with some
spreadsheet editors (Excel or LibreOffice).

## Custom translations

Some words/sentences that need to be translated may not be scanned and extracted from the source code due to how they
are used/coded.

Examples:

- A translation already provided in another module (through dependencies) which you need to override
- A translation key present in a file not scanned by `./gradlew i18n` task (e.g. _.rptdesign_ files used to design BIRT reports)

For that, you can create manually a file `src/main/resources/i18n/custom_<language>.csv`. It should follow the same
format as `messages_<language>.csv`.

**Example: custom_fr.csv**
```csv
"key","message","comment","context"
"email","Courriel","Custom translation",
```

The translations defined over there will take precedence over `messages_<language>.csv` as they are loaded after.

## Supported Languages

Default supported languages are `en` and `fr`. To add more languages, you need to enrich the `select.language` selection.

Example:

```xml
  <!-- This adds options to the default language selection of "en", "fr" -->
  <selection name="select.language" id="select.language.extra">
    <option value="en-US">English (United States)</option>
    <option value="en-GB">English (United Kingdom)</option>
    <option value="fr-CA">French (Canada)</option>
  </selection>
```

## Strings

The string values from XML sources don't require any special treatment, but
translatable strings in you code must be wrapped with a special method `I18n.get(...)`.

The `I18n` is defined under `com.axelor.i18n` package and provides static
methods to get translations and custom ResourceBundle which can be used with
standard Java translation API.

```java
// get the translation for the given text
I18n.get("Full name");

// get the translation for the given key
I18n.get("so.customer.title");

// get singular or plural translation based on the given number
I18n.get("{0} record selected.", "{0} records selected.", selected.size());
```

The `I18n.get` only works when JPA context is started as the translation is
loaded from the database table (which is imported from the CSV files during
database initialization).

So the `I18n.get` should not be called if the code is executed before the
JPA context is initialized (like static variables).

## Translation Fallback

There is a translation fallback mechanism that ensures that if an exact match for a translation is not found, the translation for the primary language is used instead. This is particularly useful for avoiding duplicate translation effort for languages with regional variations, as well as for maintaining a consistent user experience even when some translations are missing.

For example, if a user selects `fr-CA` (Canadian French) as their language and a specific translation is not available in `messages_fr-CA.csv`, the translation will fall back to `messages_fr.csv` (French). If the translation is still not found, the original translation key is used, which is typically the message for the default language, `en` (English).

This fallback mechanism is used in translated messages, as well as in translated search results.

## Value Translation

The value translation feature allows translating record values.

```xml
<entity name="Product">
  <string name="name" translatable="true" />
  ...
</entity>
```
(1) the field is marked as translatable

The value translations are stored with key in `value:<value>` format. For example, `value:Laptop` or
`value:Hard Disk` etc.

The field values can be translated by clicking on a flag icon visible on that field:

**Translate icon**

The translation dialog looks like this:

**Translation dialog**

%% https://docs.axelor.com/adk/8.2/dev-guide/modules/index.html

# Overview

The Axelor Open Platform applications generally implements all business logic using
modules. As we have seen earlier, a typical
business module consists:

Models::
  defines domain data
Views::
  defines views for the domain objects
Actions::
  defines actions to interact with services from views
Services::
  provides business services
Controllers::
  provides glue layer between views and services
Reports::
  define various reports
Schedules::
  provide scheduled job implementation
i18n::
  provides i18n catalogues
Security::
  define security
Change tracking::
  define change tracking and notifications

%% https://docs.axelor.com/adk/8.2/dev-guide/modules/kotlin.html

# Kotlin Support

Kotlin is a new statically typed programming language for modern
multiplatform applications. It's 100% interoperable with Java and Android and
gaining in popularity in recent time.

Starting with v5, Axelor Open Platform now officially support Kotlin to create
app modules.

TIP: We can use Eclipse for Kotlin development,
     but for best experience, use IntelliJ IDEA.

## Create Kotlin module

You can create a new application module using kotlin with following `build.gradle`:

```gradle
buildscript {
    ext.kotlin_version = '1.2.10'
    repositories {
        mavenCentral()
    }
    dependencies {
        classpath "org.jetbrains.kotlin:kotlin-gradle-plugin:$kotlin_version"
    }
}

apply plugin: 'java'
apply plugin: 'kotlin'
apply plugin: 'com.axelor.app-module'

axelor {
    title = "Axelor :: Hello"
}

sourceCompatibility = 1.8

repositories {
    mavenCentral()
}

dependencies {
    compile "org.jetbrains.kotlin:kotlin-stdlib-jdk8:$kotlin_version"
}

compileKotlin {
    kotlinOptions.jvmTarget = "1.8"
}
compileTestKotlin {
    kotlinOptions.jvmTarget = "1.8"
}
```

That's it. Your app module can now use Kotlin to implement business logic.

## Create Services

Let's create a simple HelloService using Kotlin:

**HelloService.kt**
```kotlin
package com.axelor.hello.service

interface HelloService {

    fun say(what: String): Unit
}
```

and an implementation:

**HelloServiceImpl.kt**
```kotlin
package com.axelor.hello.service

open class HelloServiceImpl : HelloService {

    override fun say(what: String) {
        println("Say: ${what}")
    }
}
```

## Create Controllers

Let's create a controller class `HelloController` that uses the above `HelloService`:

**HelloController.kt**
```kotlin
package com.axelor.hello.web

import com.axelor.hello.db.Hello
import com.axelor.hello.service.HelloService
import com.axelor.rpc.ActionRequest
import com.axelor.rpc.ActionResponse
import jakarta.inject.Inject

open class HelloController @Inject constructor(val service: HelloService) {

    fun say(req: ActionRequest, res: ActionResponse) {
        val ctx = req.context.asType(Hello::class.java)
        service.say(ctx.message)
        res.status = ActionResponse.STATUS_SUCCESS
    }
}
```

## Configure

Now it's time to configure our kotlin services. Create a Guice module:

**HelloModule.kt**
```kotlin
package com.axelor.hello

import com.axelor.app.AxelorModule
import com.axelor.hello.service.DefaultHelloService
import com.axelor.hello.service.HelloService

class HelloModule : AxelorModule() {

    override fun configure() {
        bind(HelloService::class.java).to(DefaultHelloService::class.java)
    }
}
```

That's it...

%% https://docs.axelor.com/adk/8.2/dev-guide/modules/messaging.html

# Messaging

The Axelor Open Platform provides integrated messaging & stream features:

- change tracking
- document discussions
- group discussions
- email integration

## Change Tracking

The change tracking feature can be used to record audit trail in the form of
stream of messages when document/record gets changed.

To enable change tracking on an object, the object definition has to provide
tracking details.

Here is an example:

```xml
<entity name="SaleOrder">
  <string name="name" ... />
  ...
  ...

  <track>
    <field name="name" />
    <field name="createDate" on="CREATE" />
    <field name="customer" />
    <field name="confirmDate" on="UPDATE" if="status == 'confirmed'" />
    <field name="totalAmount" />
    <message if="true" on="CREATE">Order created.</message>
    <message if="status == 'confirmed'" on="UPDATE">Order confirmed.</message>
    <message if="status == 'draft'" tag="important">Draft</message>
    <message if="status == 'confirmed'" tag="success" fields="status">Confirmed</message>
  </track>

</entity>
```

The `track` messages are generated `on` the following operations:

- `CREATE` - generate when record is created
- `UPDATE` - generate when record is updated
- `ALWAYS` - generate in all cases

Other `track` attributes:

- `files` - specify whether to track attached files
- `subscribe` - specify whether to auto subscribe for change notifications
- `replace` - specify whether to replace original change track config

The `track` information is provided with:

- `<field>` - specify which field to track
- *`name`* - name of the field to track
- `on` - on which event this field should be tracked
- `if` - a boolean expression to test before tracking the field (JEL)
- `<message>` - specify messages to display
- `if` - a boolean expression to test before using the message
- `on` - on which event this messages should be used
- `tag` - specify predefined tag class if this message is a tag
- `fields` - only use this message as tag if any of the given field is changed

If a `<message>` is supposed to be used as a `tag`, following predefined css
class names should be used:

- `important` - important style (red)
- `success` - success style (green)
- `warning` - warning style (yellow)
- `info` - information style (blue)

The `if` expressions are simple JEL boolean expressions evaluated against current
values of the record.

By default, `<field>` are tracked only if it's value is changed and given `if`
expression evaluates to `true`.

A root message is created when record is created. All the followup messages are
considered as replies to this root message. This done to keep change tracking
messages in threaded format.

**Excluded Fields**

For security and performance reasons, certain field types are automatically excluded from audit tracking:

- **Security Sensitive**: Passwords and encrypted fields are never tracked.
- **Large Data**: Binary fields (files, images) are excluded.
- **Collections**: One-to-Many and Many-to-Many relationships are not supported.
- **Transient**: Fields that are not persisted to the database.

### Asynchronous Processing

The audit tracking system processes tracking messages asynchronously after the user transaction.
This allows improving application responsiveness when creating many tracking messages.

**Adaptive Back-Pressure**

To balance the system's resources between user experience (foreground tasks) and data consistency (background audit
processing), an adaptive Back-Pressure mechanism is implemented. The following properties control how AuditLog records
are managed and ensure the audit processor is "polite" when users are active but "persistent" enough to never fall too
far behind.

- **application.audit.logs.flush-threshold**: Maximum number of AuditLog entries buffered in memory before triggering
an automatic flush to the database. Default to the JDBC batch size value where the default value is `20`.
- **application.audit.logs.max-retry**: Limit how many times the processor will attempt to handle a specific group
of logs before giving up. Default to `3`.
- **application.audit.processor.batch-delay**: An interval in milliseconds. The pause taken after successfully
processing a batch and before starting the next one. Default to `5`. Prevent consuming 100% of resources in case of
massive audit log records to process.
- **application.audit.processor.activity-window**: An interval in milliseconds. Defines the time window to consider
the system "Busy" after a user action. Default to `200`.
- **application.audit.processor.busy-backoff-interval**: An interval in milliseconds. The amount of time the processor
sleeps when it detects the system is "Busy". Default to `200`.
- **application.audit.processor.busy-backoff-max-retries**: A number. The maximum number of retries the audit processor
will pause and retry when the system is detected as "Busy". Default to `3`. Prevents the audit processor from being
permanently blocked during periods of sustained high load.
- **application.audit.processor.batch-size**: AuditProcessor batch size. Defines the number of audit log groups fetched
and processed in a single transaction. Default to `100`.

**Delayed Feedback**

Tracking messages are not created immediately when a record is created/updated. Instead, they appear in the stream
after a brief delay.

## Streams & Discussions

The change tracking streams can be shown on any form views with following
markups:

```xml
<form name="sale-order-form" title="Sale Order" ....>
  ...
  ...
  <panel-mail>
    <mail-messages limit="4" />
    <mail-followers />
  </panel-mail>
</form>
```

The `<panel-mail>` can be used to show change tracking streams or discussion
messages in threaded layout.

- `<mail-messages>` - shows the messages in threaded layout
- `<mail-followers>` - shows the list of followers/subscribers

The messages are shown according to the `<mail-messages>` with following attributes :

- `limit` : maximum number of messages to display. Default to 10 messages.
- `filter` : messages type to show : `all` (default), `comment`, `notification`.

The most recent messages are shown first. More messages can be loaded with a link
provided at the end of message list (if there are more messages).

## Discussion Groups

Discussion groups can be used to create messaging groups where users can subscribe
and post messages.

## Messaging Menu

The messaging menu provides quick links to see the messages.

- _Messaging -> Inbox_ - shows all the non-archived messages
- _Messaging -> Important_ - shows all the messages marked as important
- _Messaging -> Archived_ - shows all the archived messages
- _Messaging -> Groups -> All Groups_ - show all the available groups

Besides theses, when user subscribes to a messaging group, a personal menu is
added as _Messaging -> Groups -> Group Name_

## Email integration

The messaging & stream feature can be configured to send/receive email messages
from SMTP/IMAP servers.

The default implementation would configure mail sender and fetches from the
application configuration settings:

```properties
# Quartz Scheduler
# ~~~~~
# quartz job scheduler

# Specify whether to enable quartz scheduler
quartz.enable = true

# SMPT configuration
# ~~~~~
# SMTP server configuration
#mail.smtp.host = smtp.gmail.com
#mail.smtp.port = 587
#mail.smtp.channel = starttls
#mail.smtp.user = user@gmail.com
#mail.smtp.password = secret
#mail.smtp.from =
#mail.smtp.properties.<java-mail-property> =

# timeout settings
#mail.smtp.timeout = 60000
#mail.smtp.connection-timeout = 60000

# IMAP configuration
# ~~~~~
# IMAP server configuration
# (quartz scheduler should be enabled for fetching stream replies)
#mail.imap.host = imap.gmail.com
#mail.imap.port = 993
#mail.imap.channel = ssl
#mail.imap.user = user@gmail.com
#mail.imap.password = secret
#mail.imap.properties.<java-mail-property> =

# timeout settings
#mail.imap.timeout = 60000
#mail.imap.connection-timeout = 60000
```

`mail.smtp.properties.*` and `mail.imap.properties.*` can be used to add additional java mail properties. For example,
if mail server use a test certificate or a self-signed certificate instead of a certificate signed by a commercial
Certificate Authority, add `mail.smtp.properties.mail.smtp.ssl.trust = <host-name-of-mail-server>`.

The `quartz` scheduler should be enabled to fetch incoming messages from the
configured `IMAP` server.

The default implementation sends email notifications to the followers of a
record/document.

The mail service can be extended by providing alternative implementation
of mail service api:

```java
public interface MailService {

  void send(MailMessage message) throws MailException;

  void fetch() throws MailException;

  Model resolve(String email);

  List<InternetAddress> findEmails(String matching, List<String> selected, int maxResults);
}
```
(1) send an email for the given message
(2) fetch email messages
(3) resolve the given email address to it's associated record
(4) find email addresses for the matching string

The API is designed to work with any kind of contact models. The implementation
should provide a way to list email addresses and resolve an email address to
it's associated record.

The default implementation provides email addresses of users and resolves email
address to user records only.

The default implementation `MailServiceImpl` provides some additional overridable
methods to customize default implementation.

For example:

```java
public class MyMailService extends MailServiceImpl {

  public Model resolve(String email) {
    // find contact by the email
    // if not found, find another contact like object (depends on your requirements)
    // if not found, find with default implementation
  }

  public List<InternetAddress> findEmails(String matching, List<String> selected, int maxResults) {
    // search all contacts matching the given email pattern
    // prepare list of InternetAddress and return
  }
}
```

See javadocs, for other overridable methods of the default implementation.

%% https://docs.axelor.com/adk/8.2/dev-guide/modules/reports.html

# Reports

The Axelor Open Platform integrates powerful BIRT reports for reporting.

## Configuration

Following configuration settings should be provided via `axelor-config.properties`.

```properties
# The external report design directory
# ~~~~~
# this directory is searched for the rptdesign files
# (fallbacks to designs provided by modules)
reports.design-dir = {user.home}/axelor/reports

```

- `reports.design-dir` - the external directory of design files and related resources

## Directory Structure

The reports directory structure should be as follows:

- `reports` - contains design files (`.rptdesign`)
- `reports/lib` - contains library files (`.rptlibrary`)
- `reports/img` - contains images
- `reports/css` - contains style sheets

The reports can also be provided from modules itself from the `src/main/resources/reports`
directory which follows same structure.

If `reports.design-dir` configuration is given, the resource locator first
searches design files and related resources from that directory and fallbacks
to the module provided resources.

## Report Data Source

The reports should only use `JDBC Data Source` to create data sets for the report.

The Axelor Open Platform applications utilizes the internal hibernate connection to
configure the report data sources.

## Files storage

To support any file storage system (local, s3, ...), a utility function has been created to deal with files included in
reports (images, etc...).

Use dynamic images to allow blob images to be inserted into the report. With the onCreate event script, set the image
data.

```js
var imgData = com.axelor.report.tool.ImageTool.getImageBytes(row["<my_file_id>"], true);

this.altText = "";
if (imgData != null) {
  this.data = imgData;
}
```

`com.axelor.report.tool.ImageTool.getImageBytes(Long metaFileId, boolean cache)` accept as first
parameter the id of the `MetaFile` and as second parameter whether to cache the file (see `data.object-storage.cache.*`
properties).

## Action Report

Reports can be executed using a special xml action `action-report`.

The `<action-report>` is used to define the action reports.

**Attributes**

- Name: Description

- *`name`*: name of the action
- *`design`*: the design file name (.rptdesign file)
- *`output`*: name of the output file (can use `${name}`, `${date}`, `${time}` to provide dynamic name)
- `format`: output format: `pdf` (default), `docx`, `xlsx`, `doc`, `xsl`, `odt`, `ods`, `html`
- `attachment`: boolean, whether to attach the generated report to current object

The action report can have the following elements:

- `<param>` - the report parameter
  - `name` - name of the parameter
  - `expr` - expression to provide parameter value
  - `if` - condition to check before preparing the value

example:

```xml
<action-report name="action-report-invoice"
    design="invoice.rptdesign"
    output="invoice-${date}${time}"
    format="pdf">
    <param name="some" expr="eval: expression" if="confirmed"/>
    <param name="thing" expr="constant" />
</action-report>
```

The `action-report` must be the last action in the group of actions. For example:

```xml
<button ... onClick="action-report-invoice" />
<button ... onClick="save,action-some,action-report-invoice" />
<button ... onClick="save,action-some,action-report-invoice,action-another" />
```
(1) valid, only one action
(2) valid, action-report is last action
(3) invalid, action-report is not last action

## Integration

The Axelor Open Platform provides easy to use API to handle report generation.

- `com.axelor.report.ReportGenerator` - provides methods to generate reports
- `com.axelor.report.ReportEngineProvider` - provides a preconfigured singleton instance of `IReportEngine`

You can generate reports from your code like this:

```java
public class PrintService {

    @Inject private ReportGenerator generator;

    public void print(String design, String format, Map<String, Object> params) throws IOException, BirtException {

        try (OutputStream output = new FileOutputStream(...)) {
            generator.generate(output, design, format, params, Locale.getDefault());
        }
    }
}
```

You can also work with `IReportEngine` instance directly (not recommended though) like this:

```java
public class PrintService {

    @Inject private IReportEngine engine;

    public void print(String design, Map<String, Object> params) throws IOException {

        IResourceLocator locator = engine.getConfig().getResourceLocator();
        URL found = locator.findResource(null, design, IResourceLocator.OTHERS);

        if (found == null) {
            return;
        }

        // TODO: open the design
        // TODO: create render tasks
        // TODO: provide task options
        // TODO: run the task
    }
}
```

%% https://docs.axelor.com/adk/8.2/dev-guide/modules/scala.html

# Scala Support

Scala is a general-purpose programming language providing support for functional
programming and a strong static type system. Designed to be concise,[10] many of Scala's design
decisions aimed to address criticisms of Java.

You can use Scala to create app modules.

TIP: We can use Eclipse for Scala, but for best experience, use IntelliJ IDEA.

## Create Scala module

You can create a new application module using scala with following `build.gradle`:

```gradle
apply plugin: 'scala'
apply plugin: 'com.axelor.app-module'

dependencies {
    compile 'org.scala-lang:scala-library:2.11.8'
    testCompile 'org.scalatest:scalatest_2.11:3.0.0'
}
```

That's it. Your app module can now use Scala to implement business logic.

## Create Services

Let's create a simple HelloService using Scala:

**HelloService.scala**
```scala
package com.axelor.hello.service

trait HelloService {

  def say(what: String): Unit
}
```

and an implementation:

**HelloServiceImpl.scala**
```scala
package com.axelor.hello.service

class HelloServiceImpl extends HelloService {

  override def say(what: String): Unit = {
    println(s"Say: ${what}")
  }
}
```

## Create Controllers

Let's create a controller class `HelloController` that uses the above `HelloService`:

**HelloController.scala**
```scala
package com.axelor.hello.web

import jakarta.inject.Inject

import com.axelor.hello.db.Hello

import com.axelor.hello.service.HelloService
import com.axelor.rpc.{Response, ActionRequest, ActionResponse}

class HelloController @Inject() (service: HelloService) {

  def say(req: ActionRequest, res: ActionResponse): Unit = {
    val ctx = req.getContext.asType(classOf[Hello])
    service.say(ctx.getMessage)
    res.setStatus(Response.STATUS_SUCCESS)
  }
}
```

## Configure

Now it's time to configure our scala services. Create a Guice module:

**HelloModule.scala**
```scala
package com.axelor.hello

import com.axelor.app.AxelorModule
import com.axelor.hello.service.{HelloService, HelloServiceImpl}

class HelloModule extends AxelorModule {

  override protected def configure(): Unit = {
    bind(classOf[HelloService]).to(classOf[HelloServiceImpl])
  }
}
```

That's it...

%% https://docs.axelor.com/adk/8.2/dev-guide/modules/scheduler.html

# Job Scheduling

The Axelor Open Platform integrates a feature rich quartz scheduler library
for job scheduling.

Jobs are executed by a separate process running under an admin session. The
services executed can be transactional. All database operations will be executed
using the admin access.

## Configuration

The scheduler is disabled by default. It can be enabled with the following
configuration:

```properties
# Quartz Scheduler
# ~~~~~
# quartz job scheduler

# Specify whether to enable quartz scheduler
quartz.enable = false

# total number of threads in quartz thread pool
# the number of jobs that can run simultaneously
quartz.thread-count = 3
```

### JobStore

When the scheduler is enabled, `RAMJobStore` is used by default, which stores job and trigger information within memory. For persistence, you can configure Quartz to use a JDBC JobStore, which stores that information in the database. This is required for multi-instance deployments, but can also be useful for single-instance deployments to ensure missed jobs during downtime are executed at the next application startup.

The Axelor Open Platform automatically configures the JDBC JobStore to use the application's main database and creates the necessary Quartz tables (`qrtz_*`) if they don't exist on application startup.

To enable persistence using the `JobStoreTX`, set the following property:

```properties
# Use JobStoreTX for persistence instead of default RAMJobStore
quartz.job-store.class = org.quartz.impl.jdbcjobstore.JobStoreTX
```

NOTE: Any extra `quartz.job-store.*` properties are passed and used to configure the job store via reflection in case you need advanced configuration.
If you do that, make sure the appropriate setters exist on the job store.

#### JDBC JobStore Clustering

Quartz `JobStoreTX` job store with clustering features are automatically enabled when setting `application.cache.provider` to a distributed cache provider such as `redisson` or `redisson-native`. This is required for proper scheduling in multi-instance deployments.

Quartz clustering is further tunable with the following optional property:

```properties
# Frequency (in milliseconds) at which an instance "checks-in" with the other instances of the cluster
quartz.job-store.cluster-checkin-interval = 7500
```

#### JDBC JobStore Data Source

When using a JDBC JobStore (`JobStoreTX` whether clustered or not), an underlying `HikariDataSource` connection pool is configured to use the application's main database settings and can be tuned with these optional properties:

```properties
# Maximum number of connections that the DataSource can create in its pool of connections (defaults to `quartz.thread-count`)
quartz.data-source.maximum-pool-size = 3

# Optional SQL query string that the DataSource can use to detect and replace failed/corrupt connections
quartz.data-source.connection-test-query =

# Discards connections after they have been idle this many milliseconds (disabled by default)
quartz.data-source.idle-timeout = 0
```

NOTE: All `quartz.data-source.*` properties are passed and used to configure the data source via reflection in case you need advanced configuration.
If you do that, make sure the appropriate setters exist on the data source.

## Jobs

Scheduled jobs can be configured from `Administration -> Jobs -> Schedules` menu.
The schedule configuration data requires:

- `name` - name of the job
- `job` - the job class implementing `org.quartz.Job` interface
- `cron` - the cron string to schedule the job
- `active` - whether the job is enabled

Additionally, job configuration can have parameter values (list of key -> value pairs).

Here is an example job implementation:

```java
package com.axelor.contact.jobs;

import org.quartz.Job;
import org.quartz.JobDataMap;
import org.quartz.JobDetail;
import org.quartz.JobExecutionContext;
import org.quartz.JobExecutionException;

public class HelloJob implements Job {

  @Override
  public void execute(JobExecutionContext context) throws JobExecutionException {
    JobDetail detail = context.getJobDetail();
    JobDataMap data = context.getJobDetail().getJobDataMap();

    String name = detail.getKey().getName();
    String desc = detail.getDescription();

    System.err.println("Job fired: " + name + " (" + desc + ")");
    if (data != null && data.size() > 0) {
      for (String key : data.keySet()) {
        System.err.println("    " + key + " = " + data.getString(key));
      }
    }
  }
}
```

%% https://docs.axelor.com/adk/8.2/dev-guide/modules/security.html

# Security

Authentication is the process of identity verification and authorization is the
process of determining access rights to resources in an application.

The authentication and authorization support in Axelor Open Platform is based on Apache Shiro, while the different kinds of authentications mechanisms are implemented with the PAC4J security engine.

In the next few sections, we will see how authentication and authorization are
supported in Axelor Open Platform.

## Authentication

Authentication is the process of identity verification, i.e. allowing users
to log in into to the system to use it.

Axelor Open Platform is a web application framework used to create web applications.
So by default, it provides form-based user authentication.

User information is backed by the application database and it's also possible
to integrate LDAP backend.

*User*

The User object has various properties, most important of them are:

- `code` - the user login name
- `name` - the display name
- `password` - the password (stored encrypted in database)
- `blocked` - whether the user is blocked
- `activateOn` - the time from when access should be activated
- `expiresOn` - the time from when access should expire
- `groups` - the groups assigned to the user
- `roles` - the roles assigned to the user
- `permissions` - explicit permissions granted to the user

The `groups`, `roles`, and `permissions` are associated with authorization which
we will see in next section.

## Authorization

Authorization, also called access control, is the process of determining access
rights to resources in an application.

Authorization is a critical element of any application, but it can quickly
become very complex. Based on the simplicity of Apache Shiro, the Axelor Open Platform provides
very simple yet powerful way to define authorization rules.

IMPORTANT: Special user `admin` and members of group `admins` have
full access to all the resources.

*Features*

- Role based permissions
- Permission defines single access rule (finer granularity)
- Groups are for organizational structure but also supports roles & permissions
- Deny all, grant selectively (proven most secure as all permissions are denied by default)
- Package level permission rules

Authorization has four core elements permissions, roles, groups and users. They
are represented by corresponding backing domain objects `Permission`, `Role`,
`Group` and `User` respectively.

*Objects*

- `User` has one `Group`
- `User` has many `Role`
- `User` has many `Permission`
- `Group` has many `Role`
- `Group` has many `Permission`
- `Role` has many `Permission`

The relationship between the authorization objects allows to achieve finer level
of granularity on access control.

*Permission*

The permission object defines the access rule. It has the following properties:

- `name` - permission name
- `object` - the object name (class name or wild card package name)
- `canRead` - whether to grant read permission
- `canWrite` - whether to grant update permission
- `canCreate` - whether to grant create permission
- `canRemove` - whether to grant delete permission
- `canExport` - whether to grant export data permission
- `condition` - permission condition (JPQL where clause with positional parameters)
- `conditionParams` - comma-separated list of condition params (evaluates against current context)

The `condition` is optional and the boolean flags are grant only, that is, `false`
value doesn't mean deny.

Some permission examples (pseudocode):

```
name: perm.sale.read.all
object: com.axelor.sale.db.*
canRead: true
```

```
name: perm.sale.create.all
object: com.axelor.sale.db.*
canCreate: true
```

```
name: perm.sale.self
object: com.axelor.sale.db.Order
canRead: true
canWrite: true
canRemove: true
canExport: true
condition: self.createdBy = ?
conditionParams: __user__
```

The first rule grants readonly permission to all the objects under `com.axelor.sale.db` package.
The second rule grants create permission to all the objects under `com.axelor.sale.db` package.
The third rule grants read, write, delete, export permission on `com.axelor.sale.db.Order` to the creator user.

The permission resolution is done in this order:

- check for permissions assigned to the user object
- check for permissions assigned to the roles of the user
- check for the permissions assigned to the group of the user
- check for the permissions assigned to the group's roles

## View Access

Similar to the object authorization, view access permissions can be used to
control object view fields for users, groups and roles.

The `Permission (fields)` defined on `User`, `Group` and `Role` objects can be
used to define permission rules for view item.

The permission rules are applied to all the views associated with the given
object. The view items should have a name in order to define a rule for them.

The rule also allows setting client side conditions (js expressions) to control
readonly/visibility of the fields/items.

Some examples (pseudo code):

**Define a rule to hide total amount**
```
name: perm.sales.hide-total
object: com.axelor.sale.db.Order
rules:
  field: totalAmount
  canRead: false
  canWrite: false
  canExport: false
```

**Define a rule to control customer field**
```
name: perm.sales.customer-change
object: com.axelor.sale.db.Order
rules:
  field: customer
  canRead: true
  canWrite: true
  canExport: true
  readonlyIf: confirmed && __group__ == 'manager'
  hideIf: __group__ == 'user'
```

The first rule hides the `totalAmount` field from the views.
The second rule defines how the `customer` field should behave depending on user group.

Unlike the object permission rules, view permission rules follows `Grant all -> Deny Selectively` strategy.

## Single Sign-On

> 🏷️ Available in Axelor Enterprise edition

### Common Configuration

Single sign-on in Axelor Open Platform relies on the various clients from the PAC4J security engine. There are two kinds of clients: direct and indirect clients.

For indirect clients, the user is redirected to an external identity provider for login and then back to the application.
If no callback URL is configured, it defaults to `application.base-url` + "/callback".

.axelor-config.properties
```properties
# Single sign-on common configuration
#
# callback URL for all indirect clients (defaults to application.base-url + "/callback")
auth.callback-url = http://localhost:8080/open-platform-demo/callback
```

You can define how users provided by central authentication should be dealt with. You can choose between `create` (create and update users), `link` (only update users), and `none` (do nothing). You can also specify the default group for new users. If you need anything more advanced, you may redefine `AuthPac4jUserService`.

.axelor-config.properties
```properties
# user provisioning: create / link / none
auth.user.provisioning = create
# default group for created users
auth.user.default-group = users
```

You can define what logout URL to use when no `url` request parameter is provided to the logout endpoint.
You can also define the logout URL pattern that the `url` parameter must match (only relative URLs are allowed by default).
By default, only local logout is performed, but you may choose whether central logout should be performed as well (needs to be supported by the configured central authentication).

.axelor-config.properties
```properties
# logout URL
auth.logout.default-url =
# logout URL pattern
auth.logout.url-pattern =
# remove profiles from session
auth.logout.local = true
# call identity provider logout endpoint
auth.logout.central = false
```

Reflection is used to configure authentication clients. The syntax for the property keys is `auth.provider.<provider-name>.<setting-name>`. Kebab case and camel case are both supported for setting names. There are a few built-in providers described below with default settings that are overridable. For special needs, you can manually configure any other clients supported by pac4j using your own custom provider name. You may even create and use your own custom authentication clients.

An authentication provider usually consists of a client and its configuration. There are a few base settings common to all the providers. All non-base settings are passed to the client configuration or the client itself.

Base authentication provider settings:

- Setting: Description
- `client`: client class name
- `title`: title displayed on login page
- `icon`: icon displayed on login page
- `exclusive`: if there is only one provider, specify whether it is exclusive, meaning we don't show the default login page (defaults to false)

Example custom configuration:

.axelor-config.properties
```properties
auth.provider.my-provider.client = org.pac4j.oidc.client.GoogleOidcClient
auth.provider.my-provider.title = My Google Provider
auth.provider.my-provider.icon = img/signin/google.svg
auth.provider.my-provider.exclusive = false
auth.provider.my-provider.client-id = 127736102816-tc5mmsfaasa399jhqkfbv48nftoc55ft.apps.googleusercontent.com
auth.provider.my-provider.secret = qySuozNl72zzM5SKW-0kczwV
```

Here, the client is `org.pac4j.oidc.client.GoogleOidcClient` and its configuration is `org.pac4j.oidc.config.OidcConfiguration` (automatically determined from the client).
`client-id` and `secret` are set on the configuration if the properties exist. Otherwise, we try to set them on the client itself. That is done using Java reflection.

Configuration via reflection supports setting strings, primitive/boxed types, class names, comma-separated lists of strings, and string-object maps.

If configuration properties have either a `valueOf` or a `parse` method, they will also be tried to set the settings.

.axelor-config.properties
```properties
# class name
auth.provider.oidc.state-generator = com.axelor.myapp.MyStateGenerator

# list of strings
auth.provider.saml.supported-protocols = urn:oasis:names:tc:SAML:2.0:protocol, urn:oasis:names:tc:SAML:1.1:protocol

# string-object map
auth.provider.oidc.custom-params.display = popup
auth.provider.oidc.custom-params.prompt = none

# use ClientAuthenticationMethod#parse
auth.provider.oidc.client-authentication-method = client_secret_basic

# Set of ClientAuthenticationMethod objects using ClientAuthenticationMethod#parse
auth.provider.oidc.supported-client-authentication-methods = client_secret_basic, private_key_jwt
```

If you need more flexibility, you may define your own client and do the configuration in Java:

```java
public class MyOidcClient extends OidcClient {
  public MyOidcClient() {
    OidcConfiguration config = new OidcConfiguration();
    config.setStateGenerator(new MyStateGenerator());
    config.setCustomParams(Map.of("display", "popup", "prompt", "none"));
    config.setClientAuthenticationMethod(ClientAuthenticationMethod.CLIENT_SECRET_BASIC);
    config.setSupportedClientAuthenticationMethods(
        Set.of(
            ClientAuthenticationMethod.CLIENT_SECRET_BASIC,
            ClientAuthenticationMethod.CLIENT_SECRET_JWT));
    // etc.

    setConfiguration(config);
  }
}
```

### Provider Order

Each client needs to have a unique name. The provider names in the property keys are only used to group settings.
If you want to use the same client for multiple providers, you have to make sure they have different names.

Also, when you have several authentication providers, you can use the `auth.provider-order` property to specify the order in which they are displayed on the login page.

.axelor-config.properties
```properties
# My OIDC 1
auth.provider.my-oidc1.client = org.pac4j.oidc.client.OidcClient
# name defaults to client's simple class name, ie. "OidcClient"
auth.provider.my-oidc1.name = MyOidcClient1
# ...

# My OIDC 2
auth.provider.my-oidc2.client = org.pac4j.oidc.client.OidcClient
# name defaults to client's simple class name, ie. "OidcClient"
auth.provider.my-oidc2.name = MyOidcClient2
# ...

# comma-separated list of provider names
auth.provider-order = my-oidc1, my-oidc2
```

### Default Provider

Normally, form client is the default client used for authentication.
When an authentication provider is defined as exclusive, form client is not loaded at all.

However, with `auth.provider-default` configuration, you can specify another non-exclusive client as default.

Example:

.axelor-config.properties
```properties
# google auth provider is used by default
auth.provider-default = google
```

You can specify another client via the `client_name` query parameter in login URL.

Examples:

- URL: Description
- \http://localhost:8080/open-platform-demo/: default client is used
- \http://localhost:8080/open-platform-demo/?client_name=form: another client is specified

NOTE: `auth.provider-default` is ignored if there is an exclusive provider configured.

### OpenID Connect

The client ID and the client secret settings are required. Some providers may require more settings.

#### Built-in OpenID Connect providers

.axelor-config.properties
```properties
# Keycloak OpenID Connect
# Client: org.pac4j.oidc.client.KeycloakOidcClient
#
# Keycloak client ID
auth.provider.keycloak.client-id = demo-app
# Keycloak client secret
auth.provider.keycloak.secret = 233d1690-4498-490c-a60d-5d12bb685557
# provider authentication realm
auth.provider.keycloak.realm = demo-app
# Keycloak server base URI
auth.provider.keycloak.base-uri = http://localhost:8083/

# Google
# Client: org.pac4j.oidc.client.GoogleOidcClient
#
# Google client ID
auth.provider.google.client-id = 127736102816-tc5mmsfaasa399jhqkfbv48nftoc55ft.apps.googleusercontent.com
# Google client secret
auth.provider.google.secret = qySuozNl72zzM5SKW-0kczwV

# Azure Active Directory
# Client: org.pac4j.oidc.client.AzureAd2Client
#
# Azure Active Directory client ID
auth.provider.azure.client-id = 53baf26b-526d-4f5c-e08a-dc207a808854
# Azure Active Directory client secret
auth.provider.azure.secret = NMubGVqkcDwwGs6fa01tBBqlkTisfUd4nCpYgcxxx=
# Azure Active Directory tenant ID
auth.provider.azure.tenant = 491caf37-da1b-774c-b91f-f428b77d5055

# Apple
# Client: org.pac4j.oidc.client.AppleClient
#
# Apple client ID
auth.provider.apple.client-id =
# Apple client secret
auth.provider.apple.secret =
```

#### Generic OpenID Connect provider

You need to specify the discovery URI, ie. the URI to the document that provides details about the OpenID Connect provider's configuration.

You can reinforce security by using the `nonce` parameter, which is a random value generated by your application that enables replay protection when present.

You can define the flow you want to use by defining the response type and the response mode. For the response type, if the value is `code`, launches a Basic flow, requiring a `POST` to the token endpoint to obtain the tokens. If the value is `token id_token` or `id_token token`, launches an Implicit flow, requiring the use of JavaScript at the redirect URI to retrieve tokens from the URI `#fragment`. If response mode is set to `form_post`, Authorization Response parameters are encoded as HTML form values that are auto-submitted in the User Agent.

You can customize the scope. In that case, the value must begin with the string `openid` and then include `profile`, `email`, and/or any other user details supported by your configured OpenID Connect client.

.axelor-config.properties
```properties
# Client: org.pac4j.oidc.client.OidcClient
#
# title
auth.provider.oidc.title = My OpenID Connect
# icon URL (a default one is used if not specified)
auth.provider.oidc.icon = img/signin/openid.svg

auth.provider.oidc.client-id = 788339d7-1c44-4732-97c9-134cb201f01f
auth.provider.oidc.secret = we/31zi+JYa7zOugO4TbSw0hzn+hv2wmENO9AS3T84s=

auth.provider.oidc.discovery-uri = https://login.microsoftonline.com/38c46e5a-21f0-46e5-940d-3ca06fd1a330/.well-known/openid-configuration
#auth.provider.oidc.use-nonce = true
#auth.provider.oidc.response-type = id_token
#auth.provider.oidc.response-mode = form_post
#auth.provider.oidc.scope = openid email profile phone
```

#### Advanced OpenId Connect configuration

Those advanced settings are available to all OpenID Connect providers.

You can define how the client credentials (clientId and secret) are passed to the token endpoint:

.axelor-config.properties
```properties
# client_secret_basic / client_secret_post / private_key_jwt / none
auth.provider.keycloak.client-authentication-method = client_secret_basic
```

You can also use the `private_key_jwt` authentication method by providing the PrivateKeyJWTClientAuthnMethodConfig component:

.axelor-config.properties
```properties
# client authentication method
auth.provider.keycloak.client-authentication-method = private_key_jwt

# PrivateKeyJWTClientAuthnMethodConfig component
auth.provider.keycloak.private-key-jwt-client-authn-method-config.jws-algorithm = RS256
auth.provider.keycloak.private-key-jwt-client-authn-method-config.private-key.path = private-key.pem
auth.provider.keycloak.private-key-jwt-client-authn-method-config.private-key.algorithm = RSA
auth.provider.keycloak.private-key-jwt-client-authn-method-config.key-id = 12345
```

NOTE: To set the `PrivateKeyJWTClientAuthnMethodConfig` component, a custom converter is used instead of reflection.
You need to specify the setting names as mentioned in the example above.

When validating the ID token in the login process, you can set a clock skew:

.axelor-config.properties
```properties
# 1 minute
auth.provider.oidc.max-clock-skew = 60
```

You can also choose your preferred algorithm to sign the JSON web tokens:

.axelor-config.properties
```properties
auth.provider.oidc.preferred-jws-algorithm = RS256
```

You can set additional parameters by setting custom params:

.axelor-config.properties
```properties
# select display mode: page, popup, touch, and wap
auth.provider.oidc.custom-params.display = popup
# select prompt mode: none, consent, select_account
auth.provider.oidc.custom-params.prompt = none
```

Custom state values may be defined:

.axelor-config.properties
```properties
auth.provider.oidc.with-state = true

# custom class that implements org.pac4j.core.util.generator.ValueGenerator
auth.provider.oidc.state-generator = com.axelor.myapp.MyStateGenerator
```

By default, the local session expires when the access token does, but this can be disabled using:

.axelor-config.properties
```properties
auth.provider.oidc.expire-session-with-token = false
```

The additional param TokenExpirationAdvance allows to set the time in seconds, previous to the token expiration, in which the expiration is advanced. By default, it is 0 seconds.

.axelor-config.properties
```properties
auth.provider.oidc.token-expiration-advance = 10
```

By default, ID tokens must be signed. The none algorithm for ID tokens (meaning no signature validation) can be explicitly accepted by using:

.axelor-config.properties
```properties
auth.provider.oidc.allow-unsigned-id-tokens = true
```

### OAuth

#### Built-in OAuth providers

The client key and the client secret settings are required. Some providers may require more settings.

.axelor-config.properties
```properties
# OAuth

# Client: org.pac4j.oauth.client.FacebookClient
#
# Facebook client key
auth.provider.facebook.key =
# Facebook client secret
auth.provider.facebook.secret =

# Client: org.pac4j.oauth.client.GitHubClient
#
# GitHub client key
auth.provider.oauth.github.key =
# GitHub client secret
auth.provider.oauth.github.secret =
```

#### Generic OAuth 2.0 provider

You may configure an authentication URL (where clients authenticate), a token URL (where clients obtain identity and access tokens), and a profile attribute mapper.

.axelor-config.properties
```properties
# Generic OAuth 2.0
# Client: org.pac4j.oauth.client.GenericOAuth20Client
#
# title
auth.provider.oauth.title = My OAuth 2.0
# icon URL (a default one is used if not specified)
auth.provider.oauth.icon = img/signin/oauth.svg

# client key
auth.provider.oauth.key =
# client secret
auth.provider.oauth.secret =

# authentication URL
auth.provider.oauth.auth-url =
# token URL
auth.provider.oauth.token-url =
# profile attributes: map of key: type|tag
# supported types: Integer, Boolean, Color, Gender, Locale, Long, URI, String (default)
auth.provider.oauth.profile-attrs.age = Integer|age
auth.provider.oauth.profile-attrs.is_admin = Boolean|is_admin
```

### SAML

You can configure login with any SAML identity provider using the SAML v2.0 protocol. Basic configuration consists of the path to the keystore, the keystore password, the private key password, the path to the identity provider metadata, and the path to the service provider metadata. You must also specify full callback URL to the SAML client for proper SP metadata generation. This provider is exclusive by default.

.axelor-config.properties
```properties
# SAML
# Client: org.pac4j.saml.client.SAML2Client

# Basic configuration
#
# path to keystore
auth.provider.saml.keystore-path = path/to/samlKeystore.jks
# value of the -storepass option for the keystore
auth.provider.saml.keystore-password = open-platform-demo-passwd
# value of the -keypass option
auth.provider.saml.private-key-password = open-platform-demo-passwd
# path to IdP metadata
auth.provider.saml.identity-provider-metadata-path = http://localhost:9012/simplesaml/saml2/idp/metadata.php
# path to SP metadata
auth.provider.saml.service-provider-metadata-path = path/to/sp-metadata.xml
# SP entity ID
auth.provider.saml.service-provider-entity-id = sp.test.pac4j
```

NOTE: Proper SP metadata generation requires a full callback URL. This means you must set either `application.base-url` (so that callback URL can be computed as `application.base-url` + "/callback") or `auth.callback-url`.

By default, the SAML client will accept assertions based on a previous authentication for one hour, but you can change that behavior.

.axelor-config.properties
```properties
# Additional configuration
#
# accept assertions based on a previous authentication for one hour by default
auth.provider.saml.maximum-authentication-lifetime = 3600
```

You can control aspects of the authentication request such as forced and/or passive authentication.

.axelor-config.properties
```properties
# Advanced configuration
#
# forced authentication
auth.provider.saml.force-auth = false
# passive authentication
auth.provider.saml.passive = false
```

You can define the binding type for the authentication request.

.axelor-config.properties
```properties
# binding type for the authentication request: "urn:oasis:names:tc:SAML:2.0:bindings:HTTP-POST" /
# "urn:oasis:names:tc:SAML:2.0:bindings:HTTP-POST-SimpleSign" / "urn:oasis:names:tc:SAML:2.0:bindings:HTTP-Redirect"
auth.provider.saml.authn-request-binding-type = "urn:oasis:names:tc:SAML:2.0:bindings:HTTP-POST"
```

You can define the binding type for the authentication response.

.axelor-config.properties
```properties
# binding type for the authentication response: "urn:oasis:names:tc:SAML:2.0:bindings:HTTP-POST" / "urn:oasis:names:tc:SAML:2.0:bindings:HTTP-Artifact"
auth.provider.saml.response-binding-type = "urn:oasis:names:tc:SAML:2.0:bindings:HTTP-POST"
```

By SAML specification, the authentication request must not contain a NameQualifier, if the SP entity is in the format nameid-format:entity. However, some IdP require that information to be present. You can force a NameQualifier in the request.

.axelor-config.properties
```properties
# force a NameQualifier in the request (defaults to false)
auth.provider.saml.use-name-qualifier = true
```

You can allow the authentication request sent to the identity provider to specify an attribute consuming index and an assertion consumer service index.

.axelor-config.properties
```properties
# attribute consuming index
auth.provider.saml.attribute-consuming-service-index = -1
# assertion consumer service index
auth.provider.saml.assertion-consumer-service-index = -1
```

You can configure the supported algorithms and digest methods for the initial authentication request.

.axelor-config.properties
```properties
# list of blacklisted signature signing algorithms
auth.provider.saml.blacklisted-signature-signing-algorithms =
# list of signature algorithms
auth.provider.saml.signature-algorithms =
# list of signature reference digest methods
auth.provider.saml.signature-reference-digest-methods =
# signature canonicalization algorithm
auth.provider.saml.signature-canonicalization-algorithm =
```

By default, assertions must be signed, but this may be disabled. You may also want to enable signing of the authentication and logout requests.

.axelor-config.properties
```properties
# whether assertions must be signed (defaults to true)
auth.provider.saml.wants-assertions-signed = true
# enable signing of authentication requests (defaults to false)
auth.provider.saml.authn-request-signed = true
# enable signing of logout requests sent to the IdP (defaults to false)
auth.provider.saml.sp-logout-request-signed = true
```

### CAS

To log in with a CAS server, you need to configure the CAS login URL and/or the CAS prefix URL (when different URLs are required). You can define the CAS protocol you want to support (CAS30 by default).

This provider is exclusive by default.

.axelor-config.properties
```properties
# CAS
# Client: org.pac4j.cas.client.CasClient

# Application configuration
#
# login URL of CAS server
auth.provider.cas.login-url = https://localhost:8443/cas/login
# CAS prefix URL
auth.provider.cas.prefix-url = https://localhost:8443/cas
# CAS protocol: CAS10 / CAS20 / CAS20_PROXY / CAS30 (default) / CAS30_PROXY / SAML
auth.provider.cas.protocol = CAS30
```

Various parameters are available.

.axelor-config.properties
```properties
# Various parameters
#
# encoding used for parsing the CAS responses
auth.provider.cas.encoding = UTF-8
# whether the renew parameter will be used
auth.provider.cas.renew = false
# whether the gateway parameter will be used
auth.provider.cas.gateway = false
# time tolerance for the SAML ticket validation
auth.provider.cas.time-tolerance = 1000
# class name for specific UrlResolver
auth.provider.cas.url-resolver =
# class name for default TicketValidator
auth.provider.cas.default-ticket-validator =
```

You can enable proxy support.

.axelor-config.properties
```properties
# proxy support by specifying a CasProxyReceptor
auth.provider.cas.proxy-receptor = org.pac4j.cas.client.CasProxyReceptor
```

You can specify your own implementation of the LogoutHandler interface.

.axelor-config.properties
```properties
# class name for specific `LogoutHandler`
auth.provider.cas.logout-handler =
```

#### Other CAS clients

Only `CasClient` support is built in. If you want to use another kind CAS client, you need to configure it manually:

.axelor-config.properties
```properties
auth.provider.direct-cas.client = org.pac4j.cas.client.direct.DirectCasClient
auth.provider.direct-cas.login-url = https://localhost:8443/cas/login
auth.provider.direct-cas.prefix-url = https://localhost:8443/cas
```

## LDAP

In order to enable LDAP authentication, you typically need at least this kind of configuration:

.axelor-config.properties
```properties
# LDAP

# server URL (SSL is automatically enabled with ldaps protocol)
auth.ldap.server.url = ldap://localhost:389

# search base suffix for the users
auth.ldap.user.base = ou=users,dc=example,dc=com

# search base suffix for the groups
auth.ldap.group.base = ou=groups,dc=example,dc=com
```

You may tweak user and group search if needed for your LDAP server.

.axelor-config.properties
```properties
# template to search users by user identifier
auth.ldap.user.filter = (uid={0})

# define the user DN format
auth.ldap.user.dn-format =

# user identifier attribute: uid / cn (default to `uid`)
auth.ldap.user.id-attribute = uid

# define the username attribute (default to `uid`)
auth.ldap.user.username-attribute = uid

# Enable subtree search for users (true by default)
auth.ldap.user.search.subtree = true

# template to search groups by user identifier
auth.ldap.group.filter = (uniqueMember=uid={0},ou=users,dc=example,dc=com)

# Enable subtree search for groups (true by default)
auth.ldap.group.search.subtree = true
```

NOTE: Perform DN resolution for users by specifying either `auth.ldap.user.filter` _or_ `auth.ldap.user.dn-format`.
If you specify neither, it will fall back to formatter built from `auth.ldap.user.id-attribute` and `auth.ldap.user.base`
(e.g., `uid=%s,ou=users,dc=example,dc=com`) where `%s` will be assigned the user identifier value.
Also, `auth.ldap.user.search.subtree` is applicable when using `auth.ldap.user.filter` only.

If you configure the system user, the LdapProfileService will be able to create, update, and remove profiles.

.axelor-config.properties
```properties
# system user
auth.ldap.server.auth.user = uid=admin,ou=system
# system password
auth.ldap.server.auth.password = secret
```

User creation/update on the application side is controlled by the `auth.user.provisioning` configuration. With the base implementation, the LDAP server is accessed as read-only. If you want to achieve full synchronization, you need to configure the system user and implement your own synchronization logic.

Simple example updating user e-mail address:

```java
public class MyUserRepository extends UserRepository {
  @Inject private AxelorLdapProfileService axelorLdapProfileService;

  @Override
  public User save(User user) {
    final LdapProfile profile = axelorLdapProfileService.findById(user.getCode());

    if (profile != null) {
      profile.addAttribute(AxelorLdapProfileDefinition.EMAIL, user.getEmail());
      axelorLdapProfileService.update(profile, null);
    }

    return super.save(user);
  }
}
```

You may configure the SASL mechanism and the connection security.

.axelor-config.properties
```properties
# SASL authentication type: simple (default) / CRAM-MD5 / DIGEST-MD5 / EXTERNAL / GSSAPI
auth.ldap.server.auth.type = simple

# use StartTLS (defaults to false)
auth.ldap.server.starttls = true
```

For SSL and startTLS configuration, you can configure either a truststore, a keystore, or trust certificates.

.axelor-config.properties
```properties
# truststore
auth.ldap.server.ssl.trust-store.path =
auth.ldap.server.ssl.trust-store.password =
auth.ldap.server.ssl.trust-store.type =
auth.ldap.server.ssl.trust-store.aliases =

# keystore
auth.ldap.server.ssl.key-store.path =
auth.ldap.server.ssl.key-store.password =
auth.ldap.server.ssl.key-store.type =
auth.ldap.server.ssl.key-store.aliases =

# trust certificates
auth.ldap.server.ssl.cert.trust-path =
# authentication certificate
auth.ldap.server.ssl.cert.auth-path =
# authentication key
auth.ldap.server.ssl.cert.key-path =
```

You may set the timeouts.

.axelor-config.properties
```properties
# time that connections will block in seconds
auth.ldap.server.connect-timeout =
# time to wait for responses in seconds
auth.ldap.server.response-timeout =
```

## Basic Authentication

You can enable basic authentication, which is a method to provide username and password when making a request (disabled by default).
There are two kinds of basic authentication: `indirect` and `direct`.

- Indirect basic authentication: user has to provide username and password to the callback url before making further requests.
When the user is done, they may call the logout endpoint.
- Direct basic authentication: user has to provide username and password in each request.

.axelor-config.properties
```properties
# Basic authentication
auth.local.basic-auth = indirect, direct
```

## Emergency Password Reset

In a disaster or recovery scenario - for example, when an administrator has lost their credentials and cannot log in - it is not possible to reset the password through the application UI. Instead, a system administrator can generate a
new password hash and update the user record directly in the database.

Axelor uses Apache Shiro with Argon2id for password hashing. The `shiro-tools-hasher` command-line tool, provided by
the Shiro project, can generate a compatible hash for any plain-text password.

### Generate a password hash

Download the `shiro-tools-hasher` jar and run:

```bash
(cd /tmp && curl -sSL -O https://repo1.maven.org/maven2/org/apache/shiro/tools/shiro-tools-hasher/2.1.0/shiro-tools-hasher-2.1.0-cli.jar)
java -jar /tmp/shiro-tools-hasher-2.1.0-cli.jar -a argon2id -p
```

The tool will prompt for the password interactively (input is not echoed). It outputs a hash string  in the format
`$shiro2$argon2id$...`, which is the value to store in the database.

### Update the user record

Once you have the hash, update the user's password directly in the database:

```sql
UPDATE auth_user SET password = '$shiro2$argon2id$...' WHERE code = 'my_user';
```

Replace `$shiro2$argon2id$...` with the hash generated in the previous step and `my_user` with the actual login code of
the user to recover.

This is a low-level operation that bypasses all application-level password policies. It should only be performed by a
trusted system administrator as part of a controlled recovery procedure.

%% https://docs.axelor.com/adk/8.2/dev-guide/views/calendar.html

# Calendar View

The calendar view shows data with schedule/agenda like interface with drag and
drop support.

```xml
<calendar name="project-task-calendar-my"
  title="My Tasks"
  model="com.axelor.project.db.ProjectTask"
  colorBy="project"
  eventStart="startDate"
  eventStop="endDate"
  eventLength="1">
  <hilite if="state === 'todo'" styles="outline" />
  <hilite if="state === 'progress'" styles="stripe" />
  <hilite if="state === 'complete'" styles="strike" />
  <hilite if="$moment().isAfter(endDate ?? startDate)" styles="fade" />
  <field name="name" />
  <field name="createDate" />
  <field name="user" />
  <field name="state" />
  <template>
    <![CDATA[
    <>
      <ul>
        <li>{$fmt("createDate")}</li>
        <li>{$fmt("user")}</li>
      </ul>
    </>
    ]]>
  </template>
</calendar>
```

The calendar view attributes are:

- Attribute: Description

- *`name`*: name of the calendar view
- `model`: fully qualified name of the domain model
- `eventStart`: name of the field of type date/datetime to be used as event start time
- `eventStop`: name of the field of type date/datetime to be used as event stop time
- `eventLength`: if eventStop is not given, the length of an event in hour (default is 1)
- `dayLength`: working hours per day (default is 8)
- `colorBy`: name of the field to be used to colorize the events (colors are used consistently according to the field and there is a maximum of 30 different colors)
- `mode`: default view mode (month, week or day)
- `onChange`: action to call when event is changed (with drag or resize)
- `onDelete`: action to call when deleting an event

The calendar data shows records as events.

## Hilite

`<hilite>` items can be used to conditionally apply styles to events.
All hilites that match their `if` conditions are applied.

The `<hilite>` attributes are:

- Attribute: Description
- *`if`*: boolean expression
- `styles`: comma-separated list of styles to apply: `fill` (default), `outline`, `stripe`, `strike`, `fade`

## Template

First `<field>` item is used as event title.
More `<field>` items can be specified for usage in the `<template>`.

Optional `<template>` element is used to define the event popover content.

%% https://docs.axelor.com/adk/8.2/dev-guide/views/cards.html

# Cards View

The cards view can be used to show related data like photo, text and a link about
a single subject as cards.

```xml
<cards name="contact-cards" title="Contacts" model="com.axelor.contact.db.Contact" orderBy="fullName">
  <field name="fullName" />
  <field name="phone" />
  <field name="email" />
  <field name="address" />
  <field name="hasImage" />
  <template><![CDATA[
    <>
      <Box d="flex" flexDirection="row">
        <Box d="flex" flexDirection="column" alignItems="center" flex={1}>
          <img src={hasImage ? $image(null, 'image') : "img/user.png"}/>
          <Box textAlign="center" fontWeight="bold" p={1}>{fullName}</Box>
        </Box>
        <Box d="flex" flex={2}>
          <address>
            <strong>{address.street} {address.area}</strong><br/>
            {address.city}{address.state && <span>, {address.state}</span>}{address.zip && <span> - {address.zip}</span>}<br/>
            {address.country.name}<br/>
            {phone && <span><abbr title="Phone">P:</abbr> {phone}</span>}<br/>
            {email && <span><abbr title="Email">E:</abbr> {email}</span>}
          </address>
        </Box>
      </Box>
    </>
  ]]></template>
</cards>
```

The cards view attributes are:

- Attribute: Description
- *`name`*: name of the view
- *`model`*: fully qualified name of the domain model
- `orderBy`: a field to use to order cards
- `cardWidth`: specify the widget of a card (default 33.33%)
- `onDelete`: action to call when deleting a card

You can use `ui-action-click` directive in template to execute any action on click event.

For example:

```xml
<template><![CDATA[
<button type="button" class="btn" ui-action-click="some.action" />
]]>
</template>
```

## Template

The `<template>` should be used to provide template to prepare the
context of cards. It can use only the defined `<field>` values.

A template helper function `$image(field, image)` can be used to put an image.

```xml
<!-- if image is binary field -->
<img src={$image(null, 'image')}>

<!-- if image is m2o to MetaFile -->
<img src={$image('image', 'content')}>

<!-- show binary field image of custom in sale order card -->
<img src={$image('customer', 'image')}>
```

The field must be included in card view definition with `<field>` tag.

Following helpers are provided

- `$image(field, image)` - show image for the given field
- `$fmt(field)` - show the formatted value of the given field

%% https://docs.axelor.com/adk/8.2/dev-guide/views/charts.html

# Chart View

The chart view shows data as 2D graphs and is powered by Apache ECharts.

```xml
<chart name="chart.sales.per.month" title="Sales per month">
  <search-fields>
     <field type="datetime" name="fromDateTime" title="From Date"/>
     <field type="datetime" name="toDateTime" title="To Date"/>
  </search-fields>
  <dataset type="jpql">
  <![CDATA[
  SELECT
      SUM(self.totalAmount) AS amount,
      MONTH(self.orderDate) AS month,
      _customer.fullName AS customer
  FROM
      Order self
  LEFT JOIN
      self.customer AS _customer
  WHERE
      YEAR(self.orderDate) = YEAR(current_date)
      AND self.orderDate > :fromDateTime
      AND self.orderDate < :toDateTime
  GROUP BY
      _customer,
      MONTH(self.orderDate)
  ORDER BY
      month
  ]]>
  </dataset>
  <category key="month" type="month"/>
  <series key="amount" groupBy="customer" type="bar"/>
</chart>
```
(1) define a chart view
(2) define search fields (the input values can be used as query params)
(3) define the data source for the chart (jpql, sql or rpc)
(4) define the category axis
(5) define the series for the chart

The chart view is not bound to any object but depends on dataset retrieved with
JPQL/SQL queries or the given rpc (method call).

The optional `<search-fields>` can be used to define input fields to provide
query parameter values or context for the rpc calls.

## Chart types

Following chart types are supported:

- pie
- bar
- hbar
- line
- area
- donut
- radar
- gauge
- scatter
- funnel

A chart view requires following information:

- `name` - unique name for the chart
- `title` - chart title
- `stacked` - whether to create stacked chart
- `onInit` - action to call during chart init
- `<dataset>` - JPQL/SQL select query with select name aliases
- `<category>` - defines the X-Axis of the chart with
  - `key` - the dataset field to be used to categorize the data (used as X-Axis data points)
  - `type` - category type can be, numeric, date, time, month, year or text
  - `title` - category title displayed on X-Axis
- `<series>` - list of data series defines the Y-Axis (for the moment only one series is allowed)
  - `key` - the dataset field to be used as Y-Axis data points
  - `groupBy` - the dataset field use to group the related data
  - `title` - the title for the Y-Axis
  - `type` - graph type, (pie, bar, hbar, line, area)
  - `side` - Y-Axis side (left or right)
- `<config>` - custom configuration data
  - `name` - name of the configuration item
  - `value` - configuration value
- `<actions>` - add actions on chart menu

## Config

Charts can be configured with specific config values. These configurations may
not be applicable to all chart types.

Most important config values are:

- `width` - width of the chart
- `height` - height of the chart
- `xFormat` - custom x-axis format, like `MM-YYYY` or `DD/MM/YYYY`
- `percent` - used with pie chart, show labels in percent
- `colors` - specify base colors for charts, each color is used to provide 4 gradient shades
- `shades` - number of gradient shades used for colors
- `hideLegend` - show/hide the legend
- `axisScale` - used with radar chart, define the axis scales. Values can be :
- `fixed` : use a fixed scale for all axis. Value should be provided by `max` config.
- `distinct` : use a distinct scale by axis, based on the series values. This is the default.
- `unique` : use a unique scale for all axis, based on the series values.
- `maxSeries` - maximum number of series (dimensions) to display. When the dataset produces more
  series than this limit, only the top N series by value are shown. Pie, donut, radar, line,
  area, and scatter charts aggregate the remaining series into an "Others" bucket; bar and
  horizontal bar charts drop tail series to preserve scale accuracy. Defaults to `200`. Set to
  `0` to disable the limit. This is useful for charts with large datasets to prevent excessive
  memory consumption.
- `zoomThreshold` - controls the data zoom slider for x-axis categories (or y-axis for horizontal
  bar charts). Defaults to `50`. Use a positive value as a threshold, `0` to show zoom controls
  fully zoomed out (all data visible), or a negative value to disable zoom entirely.
- `min/max` -  used with gauge and radar chart(max support), define the minimum and maximum values.
- `onClick` - call specified action with clicked data in context

## Colors

Colors can be specified with `colors` config value. It can be either :

- a pre-defined palette name : `material`, `roma`, `chartjs`, `roma` or `macarons`
- comma-separated list of named and/or hex colors

If `shades` config value is provided (should be greater than `1`), it will generate a smooth range of variations for
each color by adjusting the brightness.

```xml
<chart ...>
  ...
  ...
  <!-- named and/or colors -->
  <config name="colors" value="red,green" />
  <config name="colors" value="#f44336,#4caf50" />
  <config name="colors" value="#f44336,green" />

  <!-- or pre-defined palette name -->
  <config name="colors" value="roma" />

  <!-- with custom shades -->
  <config name="shades" value="10" />

</chart>
```

## Series limit

When a chart dataset produces a large number of series (e.g. thousands of distinct products),
the browser may consume excessive memory. The `maxSeries` config limits the number of displayed
series by keeping the top N by value. Pie, donut, radar, line, area, and scatter charts
aggregate the remaining series into an "Others" bucket; bar and horizontal bar charts drop tail
series to preserve scale accuracy.

```xml
<chart name="chart.sale.turnover.by.product" title="Turnover by product">
  ...
  <!-- Show only the top 20 products, aggregate the rest into "Others" -->
  <config name="maxSeries" value="20" />
</chart>
```

The default value is `200`. To disable the limit entirely, set it to `0`:

```xml
<config name="maxSeries" value="0" />
```

## Data zoom threshold

When a chart has many x-axis categories (or y-axis categories for horizontal bar charts), a data
zoom slider is automatically enabled to let users pan and zoom without overwhelming the view. The
`zoomThreshold` config controls this behaviour:

- *Positive value* - zoom slider is enabled only when the number of data points exceeds the value.
  The initial view shows the first N items. Defaults to `50`.
- *Zero* - zoom slider is always shown, fully zoomed out (all data visible). Useful when you want
  precise zoom controls regardless of how many data points are present.
- *Negative value* - zoom is disabled entirely; no zoom controls are rendered.

```xml
<chart name="chart.sale.per.day" title="Sales per day">
  ...
  <!-- Enable zoom slider only when more than 20 data points are present -->
  <config name="zoomThreshold" value="20" />

  <!-- Always show zoom controls, fully zoomed out -->
  <config name="zoomThreshold" value="0" />

  <!-- Disable zoom controls entirely -->
  <config name="zoomThreshold" value="-1" />
</chart>
```

## Actions

Adding actions on chart menu (gear icon on the top right) is supported using
following syntax :

```xml
<chart ...>
  ...
  <actions>
    <action name="myBtn1" title="Act1" action="com.axelor.Hello:myAction1"/>
    <action name="myBtn2" title="Act2" action="some-action2"/>
  </actions>
</chart>
```
where :

- `name` : Name of the action
- `title` : Title of the button displayed on chart menu
- `action` : Action to execute.

`<actions>` should have at least one `<action>`.
The action will get current chart name and data in context. Example :

```json
{
  "_chart": "chart.sales.per.month.pie",
  "_data": [{...}, ...],
  "_domainAction": "chart:chart.sales.per.month.pie",
  "_parent": {...},
  "fromDate": "2022-04-20",
  "_signal": "myBtn1"
}
```
(1) : Name of the chart
(2) : Dataset of the chart
(3) : Dashlet action
(4) : Parent context
(5) : Fields data defined in `<search-fields>`
(6) : Action signal (ie, the name)

%% https://docs.axelor.com/adk/8.2/dev-guide/views/custom.html

# Custom View

## Usage

The custom view allows to show arbitrary data using templates. This view
is generally useful for creating readonly reports.

The custom view definition is:

```xml
<custom name="view-name" title="View Title">

  <!-- dataset fields (optional) -->
  <field name="some" type="integer" />
  <field name="total" type="decimal" scale="4"/>

  <!-- dataset is required -->
  <dataset type="jpql|sql|rpc">
  <![CDATA[
  // jpql or sql or method call
  ]]>
  </dataset>

  <!-- template is require -->
  <template>
  <![CDATA[
  // template, data can be accessed using `data`, and first data item
  // is accessible as `first`.
  ]]>
  </template>
</custom>
```

Example usage with a custom template:

```xml
<!-- Dashboard box with custom template -->
<custom name="report.total.sale" title="Total sale" css="report-box">
  <dataset type="jpql">
  <![CDATA[
  select sum(self.totalAmount) as total from Order self
  ]]>
  </dataset>
  <template>
  <![CDATA[
  <>
    <Box d="flex" flexDirection="column" flex={1}>
        <h1>{first.total}</h1>
        <Box d="flex" flexDirection="row" justifyContent="space-between">
            <small>Total sale</small>
            <Box d="flex" alignItems="center" style={{fontWeight: "bold", color: "red"}}>
                20% <Icon icon="trending_down"/>
            </Box>
        </Box>
    </Box>
  </>
  ]]>
  </template>
</custom>
```

The attributes are:

- Attribute: Description
- *`name`*: name of the view
- *`title`*: display title of the view

The elements are:

- Element: Description
- `<field>`: field definitions for the dataset (optional, can be multiple)
- *`<dataset>`*: dataset definition
- *`<template>`*: a template

### Field

The `<field>` element can be used to provide metadata information about a dataset
item. This is the same as fields in `grid` view.

### DataSet

The `<dataset>` element is used to define a dataset.

- `type` - dataset type (`jpql`, `sql` or `rpc`)
- `limit` - query result limit (in case of `jpql` and `sql`)

### Template

The `<template>` element is used to define a template to render the data.

The dataset result is available as `data` and the first result of the data is
available as `first`.

## Built-in templates

NOTE: React template support for the following templates has been added in version _7.4.3_. If you use a previous
version, use the legacy templates.

Two template tags are built in:

### report-box

This template renders data as a small and simple report box (useful in dashboard).

Static attributes:

- `icon` - icon name
- `label` - a label to describe the value

Dynamic expressions:

- `value` - a number value in dataset
- `percent` - a percent value in dataset (formatted with `percent` filter)
- `up` - boolean expression for the up or down icon beside the percent value (or no icon if null)
- `tag` - a tag to show on title area of the box
- `tag-css` - CSS class to apply to tag

Example usage:

```xml
<!-- Sample custom view definition using report-box template -->
<custom name="report-box-sales-month" title="Sales this month">
  <dataset type="rpc">com.axelor.sale.web.SaleOrderController:reportMonthly</dataset>
  <template>
  <![CDATA[
  <>
  <ReportBox icon="search" label="Total sales" value="first.total"
    percent="first.percent" up="first.up" tag="first.tag" tag-css="first.tagCss"/>
  </>
  ]]>
  </template>
</custom>
```

```java
public class SaleOrderController {

  public void reportMonthly(ActionRequest request, ActionResponse response) {
    // ...

    Map<String, Object> data = new HashMap<>();
    data.put("total", total);
    data.put("percent", percent);
    data.put("up", total.compareTo(last) > 0);
    data.put("tag", I18n.get("Monthly"));
    data.put("tagCss", "label-bg-success");

    // This data will be put into dataset.
    // For report-box, we send a list with a single item accessible as `first`.
    response.setData(List.of(data));
  }
}
```

**Sample report box**

### report-table

This template renders the dataset as a table. It uses field metadata for formatting and can use any widgets supported
on `grid` view. It also supports sorting by columns.

Static attributes:

  * `columns` - comma-separated list of dataset fields as table columns (if not specified, uses keys from dataset items)
  * `sums` - comma-separated list of dataset fields to show sums

Example usage:

```xml
<!-- Sample custom view definition using report-table template -->
<custom name="report-table-order-lines" title="Order lines">
  <field name="name" title="Order name"/>
  <field name="statusSelect" title="Status" type="integer"
    selection="selection-order-status" widget="single-select"/>
  <field name="productName" title="Product" type="string" x-translatable="true"/>
  <field name="total" type="decimal" x-scale="2"/>
  <dataset type="jpql" limit="40">
  <![CDATA[
  SELECT self.name AS name, self.statusSelect AS statusSelect,
    item.product.name as productName, item.quantity * item.price AS total
  FROM Order self
  JOIN self.items item
  ORDER BY self.name
  ]]>
  </dataset>
  <template>
  <![CDATA[
  <>
  <ReportTable sums="total"/>
  </>
  ]]>
  </template>
</custom>
```

**Sample report table**

%% https://docs.axelor.com/adk/8.2/dev-guide/views/dashboard.html

# Dashboard

The dashboard is used to provide overviews. The dashboard view is composed of dashlets and optional search fields.

```xml
<dashboard name="welcome.dashboard" title="Welcome!">
  <search-fields>
    <field name="fromDate" type="date" title="From date"/>
    <field name="toDate" type="date" title="To date"/>
  </search-fields>
  <dashlet action="chart:chart.sales.per.month"/>
  <dashlet action="chart:chart.sales.per.month.pie"/>
  <dashlet colSpan="12" action="sale.orders"/>
</dashboard>
```

Dashlets are nothing but embedded views. The following view types are supported:
`grid`, `chart`, `custom`, `cards`, `kanban`, `calendar`, `tree`, `gantt`, `html`.

The dashlet `action` can be either:

- an `action-view`. The first view of that action-view will be used in dashlet.
- `<view-type>:<view-name>` value where `<view-type>` is one of the supported view types
and `<view-name>`, the name of the view.

The recommended way is to use an `action-view` instead of `<view-type>:<view-name>`. It
provides more controls and configuration of what is displayed.

The search fields will be added on top of the dashboard. They can be filled with `onInit` event
on dashboard. As soon they are filled or/and changed, dashboard dashlets will use the values
in their respective context.

%% https://docs.axelor.com/adk/8.2/dev-guide/views/details.html

# Details View

The details view shows grid and form views side-by-side as a single view. It can be defined
using `action-view` using a view parameter `details-view`.

```xml
<action-view name="team.tasks.all" model="com.axelor.team.db.TeamTask" title="Tasks">
  <view name="team-task-grid" type="grid" />
  <view name="team-task-form" type="form" />
  <view-param name="details-view" value="true" />
  <view-param name="details-view-mode" value="overlay" />
</action-view>
```
(1) the grid view used by this action
(2) the form view used by this action
(3) `details-view` params configures the grid view to show details view on the right side
(4) `details-view-mode` params configures how to show details view either as `overlay` (default - in form of popup)
or `inline` (it will show side by side to grid)

## Alternative form view

We can also provide alternative form view by specifying view name as `details-view` param value, like:

```xml
<view-param name="details-view" value="another-form-view" />
```

## Grid width

When `details-view-mode` is set to `inline`, you can also customize the grid width by adding the `grid-width` param value:

```xml
<view-param name="details-view-mode" value="inline" />
<view-param name="grid-width" value="25%" />
```

%% https://docs.axelor.com/adk/8.2/dev-guide/views/extensions.html

# Extension Views

Form and grid views can be altered by defining a new view that has the same `name`, a unique `id` defined, and `extension="true"`. That kind of view is called an _extension view_.

## Example

```xml
<form name="contact-form" title="Contact" model="com.axelor.contact.db.Contact"
  id="sale-contact-form" extension="true">

  <!-- Insert a dashlet after Contacts panel. -->
  <extend target="panel[@title='Contacts']">
    <insert position="after">
      <panel-dashlet action="action-view-orders-by-contact" title="Orders"/>
    </insert>
  </extend>

  <!-- Replace fullName field by firstName and lastName fields. -->
  <extend target="//field[@name='fullName']">
    <replace>
      <field name="firstName"/>
      <field name="lastName"/>
    </replace>
  </extend>

  <!-- Move Extra panel before first sidebar panel. -->
  <extend target="panel[@sidebar='true']">
    <move position="before" source="panel[@title='Extra']"/>
  </extend>

  <!-- Change widget attribute on notes field. -->
  <extend target="//field[@name='notes']">
    <attribute name="widget" value="html"/>
  </extend>

  <!-- Change attributes on the root element. -->
  <extend target="/">
    <attribute name="canAttach" value="false"/>
    <attribute name="width" value="large"/>
  </extend>

</form>
```

Defining extension views causes computed views to be generated (views with `computed="true"`) with a priority higher than the original views'. Those computed views are regenerated whenever the extension views or the original views are updated.

## Tags

### extend

Extension views have one or more `<extend>` tags defining the extensions:

```xml
<extend target="<XPath expression>" if-feature="<feature name>" if-module="<module name>">
  <!-- One or more extension operations -->
</extend>
```

- Attribute: Description

- `target`: XPath expression to select the target element of the extension operation (extend operation is performed on the first match only)
- `if-feature`: name of a feature and only apply this extension if this feature is enabled _(optional)_
- `if-module`: name of a module and only apply this extension if this module is installed _(optional)_

The `if-feature` attribute works with a class extending `com.axelor.app.AppConfig` and specified by `application.config-provider` configuration in `axelor-config.properties` file:

```java
import com.axelor.app.AppConfig;

public class AppService implements AppConfig {

  @Override
  public boolean hasFeature(String featureName) {
    // Return whether the feature is enabled.
  }
}
```

An `<extend>` tag is composed of one or more extension operations, among `insert`, `replace`, `move`, and `attribute`.

### insert

Insert specified elements at a position relative to the target element.

```xml
<insert position="before|after|inside">
  <!-- Elements to insert -->
</insert>
```

- Attribute: Description

- `position`: position where to insert these elements, relative to the target element: `before`, `after`, or `inside`

### replace

Replace the target element by the specified elements. Only one `replace` operation may be applied to one target element.

```xml
<replace>
  <!-- Elements to replace the target element with -->
</replace>
```

If no elements are specified, the target element is removed.

### move

Move a specified source element to a position relative to the target element.

```xml
<move position="before|after|inside" source="<XPath expression>"/>
```

- Attribute: Description

- `position`: position where to move this source element, relative to the target element: `before`, `after`, or `inside`
- `source`: XPath expression to select the source element of the `move` operation

### attribute

Change a specified attribute on the target element.

```xml
<attribute name="<attribute name>" value="<attribute value>"/>
```

- Attribute: Description

- `name`: name of the attribute to change
- `value`: new value of the attribute

If the value is empty, the attribute is removed from the element.

## Positioning

Normally, `before` means before the target element, and `after` means after the target element.

However, when the target element is `"/"` (root element of the view), the meaning is altered: `before` means before first child element, and `after` means after last child element:
Special cases where some elements such as `<toolbar>` and `<menubar>` that need to stay on top are dealt with automatically:

```xml
<!-- Insert a dashlet as first element inside the view. -->
<!-- If a toolbar and/or a menubar already exist, -->
<!-- the dashlet is inserted after those. -->
<extend target="/">
  <insert position="before">
    <panel-dashlet action="action-view-orders-by-contact" title="Orders"/>
  </insert>
</extend>
```

%% https://docs.axelor.com/adk/8.2/dev-guide/views/form.html

# Form View

The form view shows a single record in form layout. It's the main view to see
a record with details.

Form view has two modes:

- `readonly` - mode shows fields values as html text
- `editable` - mode shows field editors with values

A form view is defined like this:

```xml
<form name="contact-form"
      title="Contact"
      model="com.axelor.contact.db.Contact">
  <panel name="overviewPanel" title="Overview">
    <field name="fullName" readonly="false">
      <editor>
        <field name="title" colSpan="3"/>
        <field name="firstName" colSpan="4"/>
        <field name="lastName" colSpan="5"/>
      </editor>
    </field>
    <field name="dateOfBirth" />
    <field name="email">
      <viewer><![CDATA[
      <>
        <a href={`mailto:${email}`}>{email}</a>
      </>
      ]]></viewer>
    </field>
    <field name="phone">
      <viewer><![CDATA[
        <>
          <a href={`tel:${phone}`}>{phone}</a>
        </>
      ]]></viewer>
    </field>
  </panel>
  <panel name="aboutMePanel" title="About me">
      <field name="notes" showTitle="false" colSpan="12"/>
  </panel>
  <panel-related name="addressesPanel" field="addresses">
      <field name="street"/>
      <field name="area"/>
      <field name="city"/>
      <field name="state"/>
      <field name="zip"/>
      <field name="country"/>
  </panel-related>
  <panel name="sidebarPanel" sidebar="true">
    <field name="createdOn"/>
    <field name="createdBy"/>
    <field name="updatedOn"/>
    <field name="updatedBy"/>
  </panel-side>
</form>
```
(1) form view for the given domain model
(2) panel to group relevant fields
(3) an input field bound to the given model
(4) an editor can be used to define custom editor for the field
(5) a viewer can be used to define custom template to display field value
(6) a panel-related can be used to show o2m/m2m fields
(7) a panel to show in the right sidebar

Form view can have the following attributes:

- Attribute: Description

- *`name`*: name of the view, duplicates are considered overriding
- *`model`*: fully qualified name of the domain model
- *`title`*: the form view title
- `id`: If overriding some existing one, provide a unique id to identify this one.
- `editable`: whether the form is editable
- `readonlyIf`: boolean expression to make form readonly
- `onNew`: action to call on creating new record
- `onLoad`: action call when record is loaded
- `onCopy`: action call when record is copied
- `onDelete`: action to call when deleting record
- `onSave`: action to call on saving this form
- `canNew`: whether to allow creating new record (JavaScript expression)
- `canEdit`: whether to allow editing record (JavaScript expression)
- `canDelete`: whether to allow deleting record (JavaScript expression)
- `canCopy`: whether to allow copying record (JavaScript expression)
- `canArchive`: whether to allow archiving/unarchiving record (JavaScript expression)
- `canSave`: whether to allow saving record (JavaScript expression)
- `canAttach`: whether to allow attaching files to record (JavaScript expression)
- `width`: The preferred width style of the view: `mini`, `mid`, `large` or `*` (occupy all the available width).

The form uses responsive layout that adjusts according to the available screen
size. The form is divided into 12 columns. The first 8 columns are used to place
main panels and the rest 4 columns are used to place the sidebar panels.
If sidebar panels are not provided the normal panels will occupy all the 12
columns.

## Panels

Let's see each type of panel.

- `panel` - panel with 12 columns, generally used to put simple fields
- `panel-tabs` - contains other panels which are shown as notebook tabs
- `panel-stack` - contains other panels which are attached
- `panel-related` - a panel to put o2m/m2m fields
- `panel-include` - include another panel form
- `panel-dashlet` - dashlet panel can be used to embed other views

### Panel

A `panel` can have the following attributes:

- Attribute: Description

- *`title`*: title of the panel
- `name`: name of the panel
- `colSpan`: number of columns taken by the widget
- `itemSpan`: default span for child items
- `hidden`: whether to hide the widget
- `hideIf`: boolean expression to hide the panel
- `readonly`: whether the widget should be considered readonly
- `readonlyIf`: boolean expression to mark the panel readonly
- `showIf`: boolean expression to show the panel
- `onTabSelect`: an action to execute when the panel tab is selected (if it's top-level in panel-tabs)
- `showFrame`: whether to show frame around the panel
- `showTitle`: whether to show the panel title
- `sidebar`: whether to show this panel in sidebar
- `attached`: whether to attach the panel with previous one
- `stacked`: whether the stack panel items
- `if-module`: use the widget if the given module is installed
- `canCollapse`: specify whether the panel is collapsible
- `collapseIf`: specify a boolean expression to collapse/expend this panel
- `help`: help text displayed on mouse hover

```xml
<panel title="Overview">
  <!-- widgets -->
</panel-tabs>
```

### Panel Tabs

A `panel-tabs` contains other panels which are shown as notebook tabs. It includes
all `panel` attributes except for `itemSpan`, `title` and `showTitle`.

```xml
<panel-tabs>
  <panel-related field="relatedField"/>
  <panel title="Notes">
    <!-- widgets -->
  </panel>
</panel-tabs>
```

### Panel Stack

A `panel-stack` contains other panels. It is a stack of panels and child panels
are placed one by one.

It include all `panel` attributes except for `itemSpan`, `title` and `showTitle`.

```xml
<panel-stack showIf="color">
  <panel title="Page 1" showIf="color == 'black'"/>
  <panel title="Page 2" showIf="color == 'white'"/>
  <panel title="Page 3" showIf="color == 'gray'"/>
</panel-stack>
```

### Panel Related

A `panel-related` is used to put o2m/m2m fields. It shows a separate panel bellow
the normal panels with a grid widget having fields defined inside.

It includes all `panel` and `relational` attributes except for `itemSpan`.
A `panel-related` includes the following attributes:

- Attribute: Description

- *`field`*: title of the panel
- `editable`: whether the grid is inline editable
- `orderBy`: comma-separated list of field names to sort the records
- `onNew`: action to call on creating new record
- `onChange`: action to call when field value is changed
- `canMove`: whether to allow re-ordering of rows with drag & drop
- `height`: number of rows (not pixel height)
- `x-selector`: specify the row selection control: `checkbox` (default) to show checkbox selection, `none` to disable it.
- `edit-window`: display mode of edit window for relational fields. Can be `self`, `blank` or `popup` (default value).
- `widget`: name of the widget to be used on the collection field: `tags`, `master-detail`, `expandable`, `tree-grid`

IMPORTANT: With `canMove`, sequencing is done on field specified by `orderBy`, and it must be only one integer field. If not specified, not sequencing is done.
On one-to-many/many-to-many grids, `orderBy` is required with `canMove`, except for dummy fields.

```xml
<panel-related field="addresses">
  <!-- grid widgets -->
</panel-related>
```

NOTE: See widgets Tags, MasterDetail, Expandable and TreeGrid for usage and available widget attributes.

### Panel Include

A `panel-include` includes another panel form.

A `panel-include` can have following attributes:

- Attribute: Description

- *`view`*: Name of an existing view
- `from`: Name of the module from which the view should be included
- `if-module`: use the widget if the given module is installed

```xml
<panel-include view="product-from" from="axelor-sale"/>
```

### Panel Dashlet

A `panel-dashlet` can be used to embed other views like chart, cards, iframe...

A `panel-dashlet` can have the following attributes:

- Attribute: Description

- *`action`*:
- `name`: name of the panel
- `title`: title of the panel
- `canSearch`: enable search header (for grid views) or search box (for card views)
- `canEdit`: whatever we can edit dashlet records even if the dashlet is in readonly
- `canDelete`: whatever we can delete dashlet records
- `canNew`: whatever we can create dashlet records
- `height`: height taken by the widget
- `colSpan`: number of columns taken by the widget
- `hidden`: whether to hide the widget
- `hideIf`: boolean expression to hide the panel
- `readonly`: whether the widget should be considered readonly
- `readonlyIf`: boolean expression to mark the panel readonly
- `showIf`: boolean expression to show the panel
- `showTitle`: whether to show the panel title
- `if-module`: use the widget if the given module is installed
- `x-show-bars`: whether to show the related grid toolbar and menubar in header

```xml
<!-- Display a chart -->
<panel-dashlet action="chart:chart.sales.per.month"/>
<!-- Display a grid -->
<panel-dashlet action="sale.category.link.products" />
```

#### Search request

The domain context of the search request is the main top record.

```xml
<panel-dashlet action="sale.category.link.products" />

<action-view name="sale.category.link.products" model="com.axelor.sale.db.Product" title="Related products">
    <view type="grid"/>
    <view type="form"/>
    <domain>self.category.id = :_categoryId</domain>
    <!-- id is the id of the main top record (ie, the category) -->
    <context name="_categoryId" expr="eval: id"/>
</action-view>
```

#### Toolbar and menubar actions

The grid toolbar and menubar actions context is the dashlet context containing :

- the action view context
- the main top record in `_parent`
- if any records are selected, the selected line ids are available in `_ids`

Since these actions run in the grid context, the action response behaves as follows:

- `response.setReload(true)` reloads the dashlet only.
- `response.setSignal("refresh-tab", null)` refreshes the active tab.
- `response.setValue(...)` has no effect, as there is no record to update in the
  grid context.
- `response.setAttr(...)` currently has no effect.

## Panel Widgets

The `panel` can use the following widgets:

- `menu` - define a custom menu for the panel
- `field` - binds a model field, automatically selects appropriate widget
- `spacer` - can be used to skip a cell
- `separator` - can be used to define a boundary
- `label` - can be used to set a static label (prefer `static`)
- `static` - can be used to show static text (preferred over `label`)
- `help` - can be used to show static help information
- `button` - a button widget that executes some action
- `button-group` - group of buttons
- `panel` - an embedded panel
- `panel-dashlet` - an embedded panel-dashlet
- `panel-include` - an embedded panel-include
- `panel-related` - an embedded panel-related

The field has few properties, but most common of them are:

- `name` - name of the widget
- `hidden` - whether the widget is hidden
- `readonly` - whether the widget is readonly
- `required` - whether the field is required

## Dummy fields

Form view can have dummy fields. These fields are not bound to any of the model
fields but used to provide additional context.

Dummy fields can be specified like:

```xml
<!-- string field if type is not specified -->
<field name="some" />
<!-- integer field, prefixed with $ to avoid dirty flag -->
<field name="$another" type="integer" min="1" max="100" />

<!-- relational fields -->
<field name="some" type="many-to-one"
  x-target="com.axelor.contact.db.Contact"
  x-target-name="fullName" />
```

Dummy field can also have `x-dirty="false` attribute to avoid dirty flag on the form when
that field is updated.

The legacy way is to prefix field name with `$`. The rules are :

- in server side, setting the dummy field value, use `$` prefix but when accessing the dummy field value,
don't use `$` prefix.
- in client side, always accessing the dummy field value with the `$` prefix.

```xml
<!-- avoid dirty flag, using `x-dirty="false"` attribute
or prefix the field name with `$` -->
<field name="some" x-dirty="false"/>
<field name="$another" type="integer"/>
```

NOTE: The legacy dirty checking behavior of the `$` prefixed fields is now deprecated and is scheduled to be removed.

## Field editor

We can define custom editor for fields using `<editor>` child element on a field.

```xml
<!-- editor for a computed field -->
<field name="fullName">
  <editor>
    <field name="title" />
    <field name="firstName" />
    <field name="lastName" />
  </editor>
</field>

<!-- editor for a many-to-one field -->
<field name="customer">
  <editor x-viewer="true">
    <field name="firstName" />
    <field name="lastName" />
    <field name="email" />
  </editor>
</field>

<!-- editor for a one-to-many field -->
<field name="emails">
  <editor layout="table" onNew="compute-default-email">
    <field name="email" />
    <field name="primary" widget="toggle" x-icon="star" x-icon-active="star-fill" x-exclusive="true" />
    <field name="optOut" widget="toggle" x-icon="ban" />
    <field name="invalid" widget="toggle" x-icon="exclamation-circle-fill" />
  </editor>
</field>

```

The `editor` can have the following properties:

- `layout` - alternative layout (`panel` (default) or `table`)
- `onNew` - an action to call when creating new record (only for one-to-many editors)
- `x-viewer` - can be used to consider editor as viewer
- `x-show-titles` - whether to show titles on editor fields
- `x-show-on-new` - whether to show the editor when creating new record

The `toggle` widget is specifically created for one-to-many editors to set boolean flags on the record.
The `toggle` widget has following attributes:

- `x-icon` - the icon to show when field value is not set or `false`
- `x-icon-ative` - the icon to show when field value is `true`
- `x-exclusive` - if `true` than the field of only this line of o2m list can be `true`

The `editor` can use the following widgets:

- `field` - binds a model field, automatically selects appropriate widget
- `button` - a button widget that executes some action
- `spacer` - can be used to skip a cell
- `separator` - can be used to define a boundary
- `label` - can be used to set a static label
- `panel` - an embedded panel

## Field viewer

We can define custom viewer for fields using `<viewer>` child element on a field.

```xml
<!-- custom viewer on a normal field -->
<field name="customer">
  <viewer><![CDATA[
    <>
      <strong>{fullName}</strong>
    </>
  ]]></viewer>
</field>

<!-- custom viewer on a many-to-one field -->
<field name="customer">
  <viewer depends="fullName,email"><![CDATA[
    <>
      <a href=`mailto:${email}`>{email}</a>
    </>
  ]]></viewer>
</field>

<!-- customer viewer on a one-to-many field -->
<field name="emails">
  <viewer><![CDATA[
    <>
      <a href={`mailto:${email}`}>{email}</a>
    </>
  ]]></viewer>
</field>
```

The viewer uses template to render the values.

If viewer uses fields not in current form view, they should be listed as a comma
seperated list of fields with `depends=""` attribute.

The viewer template can have following helper functions to render values:

- `$get(name)` - get the nested value
- `$moment(date)` - covert date value to `moment.js` instance
- `$number(value)` - convert text value to number
- `$image(fieldName)` - get image url for the given image field
- `$fmt(fieldName)` - get formated value of the given field

## Field tooltip

We can define a details template on a field to show extra information about the cell with mouse over.

```xml
<field name="customer">
  <tooltip depends="fullName">
  <![CDATA[
    <>
      <strong>Name: </strong><span>{fullName}</span>
    </>
  ]]>
  </tooltip>
</field>
```

%% https://docs.axelor.com/adk/8.2/dev-guide/views/gantt.html

# Gantt View

The Gantt view shows data in a Gantt chart:

```xml
  <gantt name="project-task-gantt" title="Task Planning" model="com.axelor.project.db.ProjectTask"
    mode="year"
    taskStart="plannedStartDate"
    taskDuration="plannedDuration"
    taskParent="parentTask"
    taskSequence="sequence"
    taskProgress="plannedProgress"
    x-finish-to-start="finishToStartTaskSet"
    x-start-to-start="startToStartTaskSet"
    x-finish-to-finish="finishToFinishTaskSet"
    x-start-to-finish="startToFinishaskSet">
    <field name="name" />
    <field name="project" />
    <field name="user" />
  </gantt>
```

Gantt view attributes:

- Attribute: Description
- `name`: name of the Gantt view
- `title`: title of the Gantt view
- `model`: fully qualified name of the domain model
- `mode`: view mode, between `year`, `month`, `week`, or `day` (default to `month`)
- `taskStart`: name of the field of type date/datetime to be used as start time
- `taskDuration`: name of the duration field
- `taskEnd`: name of the field of type date/datetime to be used as end time
- `taskParent`: name of the parent field
- `taskProgress`: name of the progress field
- `taskSequence`: name of a field to order tasks in sequence
- `taskUser`: name of the user field related to task
- `x-finish-to-start`: name of the M2M field containing tasks to finish before starting current task
- `x-start-to-start`: name of the M2M field containing tasks to start before starting current task
- `x-finish-to-finish`: name of the M2M field containing tasks to finish before finishing current task
- `x-start-to-finish`: name of the M2M field containing tasks to start before finishing current task

%% https://docs.axelor.com/adk/8.2/dev-guide/views/grid.html

# Grid View

The grid view shows data in a list with several columns.

As the grid views fetch many records to display in as list, it's important to
show only important information.

A grid view can be defined like this:

```xml
<grid name="contact-grid" title="Contacts"
  model="com.axelor.contact.db.Contact">
  <field name="fullName" />
  <field name="email" />
  <field name="phone" />
  <field name="dateOfBirth" />
</grid>
```
(1) define a grid view for the given domain model
(2) define a column bound to a field of the domain model

The `<field>` tags can be used to define columns that bind to model fields.

The grid view has the following attributes:

- Attribute: Description

- *`name`*: name of the view, duplicate name is considered as overriding
- *`model`*: the fully qualified name of the domain model this view belongs to
- *`title`*: the grid title
- `id`: if overriding some existing one, provide a unique id to identify this one
- `editable`: whether the grid is inline editable
- `orderBy`: comma-separated list of field names to sort the records
- `groupBy`: comma-separated list of field names to group the records
- `edit-icon`: whether to show edit icon in first column (default true)
- `customSearch`: whether advanced custom search is enabled
- `freeSearch`: specify the free-search mode: 'all' (default), 'none', or comma-separated list of field names
- `canNew`: whether to allow creating new records
- `canEdit`: whether to allow editing records
- `canDelete`: whether to allow deleting records
- `canSave`: whether to allow saving records
- `canMove`: whether to allow re-ordering of rows with drag & drop
- `canArchive`: whether to allow archiving/unarchiving records
- `widget`: name of the widget to be used in the grid: `expandable`/`tree-grid`
- `x-no-fetch`: whether to fetch initial records
- `x-selector`: specify the row selection control: `checkbox` (default) to show checkbox selection, `none` to disable it.
- `onSave`: action to call on saving form in editable grid
- `onDelete`: action to call when deleting selected records

IMPORTANT: With `canMove`, sequencing is done on field specified by `orderBy`, and it must be only one integer field. If not specified, not sequencing is done.
On top-level grid, `orderBy` is required with `canMove`.

NOTE: With `editable="true"` (inline edit), pressing `Enter` commits the current row, but when it is the last row of the grid, it will also add a new row.

See Expandable and TreeGrid for usage and available widget attributes.
On top-level grid, `x-expand-all` is not supported.

With TreeGrid widget, there are some additional limitations:

- On first-level rows, you can add a row to the bottom only, not between existing rows.
- On first-level rows, `Ctrl+Enter` to add subitem is not supported.
- On subitems, grid `onSave` is not supported.

The grid view has the following child items:

- `field` - define a column bound to the model fields
- `button` - define a button to execute an action
- `toolbar` - define custom toolbar buttons
- `menubar` - define custom menubar
- `hilite` - define rules to highlight rows/cells

Let's see them in details:

## Field

The `<field>` is the most important and required item in a grid view definition.
It defines a column that binds to some field of the given domain object.

It has the following attributes:

- Attribute: Description

- *`name`*: name of the field
- `title`: title to be shown as column header, calculated if not provided

Besides these attributes, fields can also have other attributes supported by
form view fields. These attributes are used by the inline editors.

## Button

The `<button>` item can be used to put buttons at any row.

- Attribute: Description

- *`name`*: name of the button
- `title`: title text for the button
- `icon`: name of the icon to show
- `prompt`: text to show if confirmation is required when button is clicked
- *`onClick`*: the name of the action to execute when button is clicked
- `css`: custom CSS class to apply

## Toolbar

The `<toolbar>` item can be used to define custom toolbar buttons. These buttons
are shown along with the top toolbar.

```xml
<toolbar>
  <button name="btnPrint" icon="printer" title="Print" onClick="act1"/>
  <button name="btnExport" icon="rocket-takeoff-fill" title="Export" onClick="act2"/>
</toolbar>
```

In the case of grid view displayed as child of a form view or as a dashlet, first three buttons will be displayed.

## Menubar

The `<menubar>` item can be used to define custom menus. These menus are also
shown in the top toolbar.

```xml
<menubar>
  <menu title="Actions" icon="img/address-book.png" showTitle="false">
    <item title="Send Greetings" action="act1"/>
    <item title="Home Page" action="act2"/>
    <divider/>
    <item title="Test" action="act3"/>
  </menu>
  ...
</menubar>
```

In the case of grid view displayed as child of a form view or as a dashlet, first menu will be displayed.

## Hilite

The `<hilite>` item should be applied on the grid view to highlight whole rows
and on fields to highlight those specific cells.

example:

```xml
<grid ...>
  <hilite background="warning" if="$contains(email, 'gmeil.com')"/>
  ...
</grid>
```

The attributes are:

- Attribute: Description

- *`if`*: boolean expression
- `color`: name of the text color style
- `background`: name of the background color style
- `strong`: whether to show text in bold fonts

The following color & background styles are defined:

- Style: Description

- `default`: do not highlight
- `primary`: highlight style to show some importance
- `warning`: highlight style to show warning
- `success`: highlight style to indicate success
- `danger`: highlight style to show criticality
- `info`: highlight style to indicate information

Besides those styles, these colors are also available:

- `red`
- `pink`
- `purple`
- `deeppurple`
- `indigo`
- `blue`
- `lightblue`
- `cyan`
- `teal`
- `green`
- `lightgreen`
- `lime`
- `yellow`
- `amber`
- `orange`
- `deeporange`
- `brown`
- `grey`
- `bluegrey`
- `black`
- `white`

The `<hilite>` item if applied on grid view it highlights the rows.
The `<hilite>` item if applied on fields it highlights the cells.

## Summary bar

The `<summary-bar>` item can be used to show a summary row at the bottom of the grid view
and should be specified after all grid `<field>` and `<button>` items.

Example:

```xml
<summary-bar>
  <field name="totalAmount" aggregate="sum" title="All sum" on="page" />
  <field name="totalAmount" aggregate="sum" title="Selected sum" on="selection" align="end" />

  <field name="totalAmount" aggregate="avg" title="All avg" on="page" />
  <field name="totalAmount" aggregate="avg" title="Selected avg" on="selection" align="end" />

  <call action="com.axelor.sale.web.SaleOrderController:fetchSummary">
    <field name="allTotal" type="decimal" title="All total" align="end" />
  </call>
</summary-bar>
```

The attributes are:

- Attribute: Description

- `hint`: Optional placeholder text displayed when no summary values are available
(for example, when no rows are selected)

### Field

The `<field>` item on which to perform an aggregation in the summary bar.

- Attribute: Description

- *`name`*: Name of the field to aggregate. Used for value formatting based on grid field metadata
- *`aggregate`*: Aggregation function to apply: sum \| min \| max \| avg \| count \| median
- *`on`*: Defines the aggregation scope: selection \| page (selection - summary based on selected records, page - summary of currently displayed records)
- *`title`*: Label shown in the summary bar
- `align`: Horizontal alignment of the summary block: start \| end. (Default: start)

### Call

The `<call>` item can be used to specify a summary block whose values are computed on the server.
This can be typically used for computation based on the entire dataset.
It is only supported with main grid view, so when a grid view configured with summary-bar
is used for a collection field, it will skip action call.

- Attribute: Description

- *`action`*: Action method used to retrieve summary values

Example action method:

```java
public void fetchSummary(ActionRequest request, ActionResponse response) {
    var allTotal =
        JPA.em()
            .createQuery("SELECT SUM(self.totalAmount) FROM Order AS self", BigDecimal.class)
            .getSingleResult();
    response.setValue("allTotal", allTotal); // Response can set several values
}
```

#### Field

The `<field>` defines a summary value returned by a  action.

- Attribute: Description

- *`name`*: key used to retrieve the value from the action result
- *`title`*: label shown in the summary bar
- `type`: type hint for formatting when the field does not exist in the grid. (Default: string)
- `align`: Horizontal alignment of the summary block: start \| end. (Default: start)

## Advanced search

The advanced search on grid view can be customized to search on nested fields
or on o2m/m2m fields.

```xml
<search-filters name="filter-sales" title="Filter Sale Orders" model="com.axelor.sale.db.Order">
  <!-- change title -->
  <field name="name" title="Order Ref." />

  <!-- include nested field -->
  <field name="customer.addresses.city" title="Customer city" />

  <!-- include nested field, but only if the condition is true -->
  <field name="items.product.name" title="Product Name" if="some condition" />

  <!-- hide the field from advanced search -->
  <field name="items" hidden="true" />

  <!-- optionally -->
  <filter title="Confirmed" name="confirmed">
    <domain>self.confirmed = true</domain>
  </filter>

</search-filters>
```

The `<field>` and `<filter>` elements are optional but at least one element
should be present in `<search-filters>`.

The `<filter>` element can have a `name` attribute to be used in the list of names for the `default-search-filters` `view-param`.

IMPORTANT: Searching on o2m/m2m fields may result in duplicate records in view.
There is no generic optimal way to prevent this.

## Example

Here is a more complete example:

```xml
<grid name="contact-grid" title="Contacts" model="com.axelor.contact.db.Contact" editable="true">
  <toolbar>
    <button name="btnGreetAll" title="Greet" onClick="action.contact.greet.all"/>
  </toolbar>
  <menubar>
    <menu title="Actions">
      <item title="Action 1" action="action.some" />
      <item title="Action 2" action="action.thing" />
    </menu>
  </menubar>
  <hilite background="warning" if="$contains(email, 'gmeil.com')"/>
  <field name="fullName"/>
  <field name="firstName"/>
  <field name="lastName" onChange="com.axelor.contact.web.HelloController:guessEmail"/>
  <field name="email">
    <hilite strong="true" if="$contains(email, 'gmeil.com')"/>
  </field>
  <field name="phone"/>
  <field name="company"/>
  <field name="dateOfBirth">
    <hilite color="danger" strong="true" if="$moment().diff(dateOfBirth, 'years') &lt; 18"/>
  </field>
  <button name="btnGreet" title="Greet" onClick="action.contact.greet" />
</grid>
```

%% https://docs.axelor.com/adk/8.2/dev-guide/views/index.html

# Object Views

In this chapter we will see the object views. The object views are xml definitions
about the user interface to represent the object models to the end users.

The Axelor Open Platform support several kind of views for an object. This includes:

- Grid - shows the data list in as columns
- Form - shows a single record in a form layout
- Tree - shows data in hierarchical manner
- Chart - shows data as 2D graphs
- Calendar - shows data in schedule like view
- Kanban - shows data as agile kanban board
- Cards - shows data list as cards
- Custom - shows data using custom templates
- Gantt - shows data using a Gantt chart
- Search - shows multi-object search view

The Grid & Form views are the main views. If these
views are not provided for model, a set of default views are generated automatically.
However, they may not produce good-looking interface, it's always advised to
provide views for domain models.

Like the object models, views are also defined using xml format.

Each file should have proper declaration:

```xml
<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<object-views xmlns="http://axelor.com/xml/ns/object-views"
  xmlns:xsi="http://www.w3.org/2001/XMLSchema-instance"
  xsi:schemaLocation="http://axelor.com/xml/ns/object-views
  https://axelor.com/xml/ns/object-views/object-views_8.2.xsd">

  <!-- views definitions here -->

</object-views>
```

%% https://docs.axelor.com/adk/8.2/dev-guide/views/kanban.html

# Kanban View

The kanban view is a agile dashboard like view.

```xml
<kanban name="project-task-kanban" title="Project Tasks" model="com.axelor.project.db.ProjectTask"
  columnBy="state" sequenceBy="priority" onNew="project.task.kanban.on.new" limit="10">
  <field name="name"/>
  <field name="notes" />
  <field name="progress"/>
  <field name="startDate"/>
  <field name="endDate"/>
  <field name="user"/>
  <hilite color="danger" if="progress == 0" />
  <hilite color="success" if="progress == 100" />
  <hilite color="info" if="progress &gt;= 50" />
  <hilite color="warning" if="progress &gt; 0" />
  <template><![CDATA[
    <>
      <Box as="strong">
          {name}
      </Box>
      <Box d="flex" mt={2}>
          {notes}
      </Box>
      <Box d="grid" gridTemplateColumns="auto auto" style={{ fontSize: "0.85rem", color: "grey" }} mt={2}>
          <Box d="flex" g={2}>
            <Icon icon={"clock"} />
            {startDate && <span>{$moment(startDate).format('LLL')}</span>}
          </Box>
          <Box d="flex" justifyContent="flex-end">
            {user && <Image src={$image('user', 'image')} style={{ width: "1.5rem", height: "1.5rem", borderRadius: "100%" }}/>}
          </Box>
      </Box>
    </>
  ]]></template>
</kanban>
```

The kanban view attributes are:

- Attribute: Description
- *`name`*: name of the view
- *`model`*: fully qualified name of the domain model
- *`columnBy`*: a field to create columns. Can be an enum, selection or a reference field.
- *`sequenceBy`*: a field to use to re-order the cards (numeric fields only)
- `onNew`: a field to use when creating record on the fly
- `onMove`: action to call when moving a kanban card
- `onDelete`: action to call when deleting a card
- `limit`: pagination limit per column
- `x-collapse-columns`: comma-separated list of column names that should be collapsed by default (reference fields not supported)

## Template

The `<template>` should be used to provide template to prepare the
context of cards. It can use only the defined `<field>` values.

A template helper function `$image(field, image)` can be used to put an image.

%% https://docs.axelor.com/adk/8.2/dev-guide/views/search.html

# Search View

The Search view can be used to search on multiple objects:

```xml
  <search name="sale-order-search" title="Sales Search" limit="100">

    <search-fields>
      <field name="partner" type="reference" target="com.axelor.contact.db.Contact"/>
      <field name="product" type="reference" target="com.axelor.sale.db.Product" widget="SuggestBox"/>
      <field name="customer" type="string" />
      <field name="date" type="date"/>
      <field name="value" type="decimal" />
      <field name="orderStatus" type="string" widget="single-select" selection="order.status.selection"/>
    </search-fields>

    <result-fields>
      <hilite if="value &gt; 100" color="red"/>
      <field name="customer" type="string">
        <hilite if="_model == 'com.axelor.contact.db.Contact'" color="brown"/>
      </field>
      <field name="product" type="string"/>
      <field name="date" type="date"/>
      <field name="value" type="decimal"/>
      <field name="state" title="Status" type="string" widget="single-select" selection="order.status.selection"/>
      <field name="color" type="string"/>
      <button name="showMeBtn" onClick="call-an-action" title="Show me" icon="question-circle-fill"/>
    </result-fields>

    <select model="com.axelor.contact.db.Contact" orderBy="company.name" limit="5">
      <field name="fullName" as="customer"/>
      <field name="dateOfBirth" as="date"/>
      <where match="any">
        <input name="customer" field="fullName" matchStyle="contains"/>
        <input name="partner.fullName" field="fullName"/>
        <input name="date" field="dateOfBirth"/>
      </where>
    </select>

    <select model="com.axelor.sale.db.Order" title="Sale Order" orderBy="orderDate,-amount" distinct="true">
      <field name="customer.fullName" as="customer"/>
      <field name="items.product.name" as="product"/>
      <field name="items.product.color" as="color" selection="product.color.selection"/>
      <field name="orderDate" as="date"/>
      <field name="amount" as="value"/>
      <field name="status" as="state"/>
      <where>
        <input name="orderStatus" field="status"/>
        <where match="any">
          <input name="customer" field="customer.fullName" matchStyle="contains"/>
          <input name="partner" field="customer"/>
          <input name="date" field="orderDate"/>
          <input name="value" field="amount" matchStyle="greaterOrEqual"/>
          <input name="product" field="items.product"/>
        </where>
      </where>
    </select>

  </search>
```

The `<search-fields>` defines fields to be used to provide search criteria (inputs).

The `<result-fields>` defines the possible result fields which can be mapped with actual object fields.

The `<select>` tag defines search criteria per object and maps the object fields to the result fields.

The `<where>` tag defines the conditions (it can be recursive). You can use FQN to match against any field value from the object graph.

The matchStyle can be used to tell how to match the inputs. Possible value can be:

- `contains` - if the field value contains the given input value
- `startsWith` - if field value starts with the given input value
- `endsWith` - if the field value ends with the given input value
- `equals` - if the field value equals the input value (default matchStyle)
- `notEquals` - if the field value is not equal to the input value
- `lessThan` - if field value is less than the input value
- `lessOrEqual` - if field value is less then or equal to the input value
- `greaterOrEqual` - if field value is greater than or equal to the input value

The select and input tags can have optional `if` condition taking any boolean expression in Groovy that evaluates
against the input values. If the result of the expression is false then those elements are skipped.

The `where` condition is determined from `match="any|all"` attribute that corresponds to the `OR` and `AND`
respectively.

By default, the search is done on all objects (defined by the `<select>` tags). It is possible to select on which the
search is carried out.

Some `<action-menu>` can be defined in order to run quick actions. The `Launch` button with trigger the given
`action-menu#action` with the given context :

```json
{
    "_searchContext": {

        "code": "A",
        "product": {
          "id": 1,
          "name": "P1",
          "version": 1
        },

        "_results": [
          {
            "model": "com.axelor.contact.db.Contact",
            "ids": [1, 2, 3]
          },
          {
           "model": "com.axelor.sale.db.Product",
           "ids": [1, 2, 3]
          }
        ]
    }
}
```
(1) : All not null search fields
(2) : Selected search result ids group by model

a special `\\__ref__` built-in variable can be used in expression. It will refer to the first selected record in
multi-object search view.

%% https://docs.axelor.com/adk/8.2/dev-guide/views/tree.html

# Tree View

The tree view shows data in hierarchical tree list with several columns.

A tree view can be defined like this:

```xml
<tree name="project-task-tree" title="Project Tasks">

  <!-- define tree columns -->
  <column name="title" type="string" />
  <column name="progress" type="integer" />

  <!-- define 1st level node -->
  <node model="com.axelor.project.db.Project">
    <field name="name" as="title" />
  </node>

  <!-- define 2nd level node -->
  <node model="com.axelor.project.db.ProjectTask" parent="project"
    draggable="true" onClick="project.task.add">
    <field name="name" as="title" />
    <field name="progress" as="progress" />
  </node>

</tree>
```
(1) define a tree column with the given name and type
(2) define the root node data source
(3) define 2nd level node data source with root node as parent

## Column

The `<column>` items are used to define display columns for the tree view.

- Attribute: Description

- *`name`*: name of the node
- *`type`*: data type of the column
- `title`: column title

The columns are bound to node fields described below.

## Node

Tree view requires `<node>` items to define data sources for the tree nodes.

The `<node>` item can have the following attributes:

- Attribute: Description

- *`model`*: name of the data source model
- `parent`: name of the parent field
- `domain`: domain filter to restrict node data
- `orderBy`: comma-separated list of field name to order the node data
- `draggable`: whether the node is draggable
- `onClick`: action to execute when double-click on a node
- `onMove`: action to call when moving a node

The first node item should define data source of the type referenced by the
`parent` attribute of the next node item. Subsequent nodes should follow the
same rule.

If a node is `draggable` it can be dropped on any of the parent node to change
the parent of the dragged node.

%% https://docs.axelor.com/adk/8.2/dev-guide/web-client/advanced.html

# Advanced Customization

## Per module web resources

Modules can include web resources from `src/main/webapp folder`. Make sure to run `./gradlew copyWebapp` whenever the web resources are changed.

The `src/main/webapp` from modules will be copied in this dependency order:

- copy webapp from axelor-web
- copy webapp from all other modules in dependency order
- finally, copy own webapp

Depending on the structure of the webapp folder, it may overwrite resources of dependency modules.

%% https://docs.axelor.com/adk/8.2/dev-guide/web-client/collaboration.html

# Views Collaboration

> 🏷️ Available in Axelor Enterprise edition

Views collaboration allows to see users that are seeing/editing/updating the current opened record.

## Overview

If you open a record at the same time as another user, their profile picture will appear to the right
of the record's toolbar.

By default, a green border surrounds the profile picture. This means that the user is simply consulting the record.

If the user is editing the record, the border turns orange.

If the user saves their changes, the border turns red: the data on your page is no longer
up to date with the database and you may need to refresh your page.

## Options

Feature can be disabled with `view.collaboration.enabled` property. By default, it is enabled.
On groups, there is a boolean `canViewCollaboration` to determine whether members
can view collaboration (`true` by default).

### Multi-instance

When using a multi-instance configuration with `application.cache.provider = redisson`, Redis/Valkey Publish-Subscribe messaging is used for view collaboration communication between instances.

Alternatively, you can opt for an AMQP 1.0 message broker (RabbitMQ, ActiveMQ Artemis, etc.) by configuring the `view.collaboration.amqp.*` properties. In this case, ensure the specified address supports publish-subscribe behavior (often referred to as a fanout exchange type, multicast routing type, or similar, depending on your broker).

View collaboration AMQP properties:

- Key Name: Description
- `view.collaboration.amqp.url`: AMQP 1.0 broker URL for view collaboration (🏷️ EE only)
- `view.collaboration.amqp.address`: AMQP 1.0 address for view collaboration (🏷️ EE only)
- `view.collaboration.amqp.source-address`: AMQP 1.0 source address for view collaboration (🏷️ EE only)
- `view.collaboration.amqp.target-address`: AMQP 1.0 target address for view collaboration (🏷️ EE only)
- `view.collaboration.amqp.username`: AMQP 1.0 broker username for view collaboration (🏷️ EE only)
- `view.collaboration.amqp.password`: AMQP 1.0 broker password for view collaboration (🏷️ EE only)

Use `source-address` and `target-address` if separate addresses are needed for consumers and producers.
If the same address can be used for both, configure only the `address` property.

Each broker has its own address format, so refer to your broker's documentation for guidance.
Below are links to addressing documentation for some popular brokers:

- RabbitMQ Addressing
- ActiveMQ Artemis Addressing

Example AMQP 1.0 configuration for view collaboration using pre-declared RabbitMQ fanout exchange:

```properties
view.collaboration.amqp.url = amqp://localhost:5672
view.collaboration.amqp.address = /exchange/amq.fanout
view.collaboration.amqp.username = guest
view.collaboration.amqp.password = guest
```

## Limitation

Only records displayed on top form are supported. Popup and others record rendering aren't supported.

%% https://docs.axelor.com/adk/8.2/dev-guide/web-client/index.html

# Web Client

The web client is developed using the following web technologies:

1. react - modern JavaScript framework
1. bootstrap - CSS framework

The Axelor Open Platform web is the only and official frontend application included with
the Axelor Open Platform.

The web app is generic enough to cover most needs.
Most of the time, developers only need to work on XML views, actions, and server-side Java code.

%% https://docs.axelor.com/adk/8.2/dev-guide/web-client/quick-menu.html

# Quick Menus

Quick Menus allow running some actions or/and add some shortcuts directly
accessing on the default page.

There is no restriction of the number of allowed quick menus displayed.
For better readability and user experience, be sure to add only the necessary things.

Menus are located in the toolbar top right corner of default page :

A quick menu have a title, a position in the top bar (the biggests on the right)
and a list of items.
Each item have a title, and a selected flag, an action that will be executed when
clicking on that item and a context. The items are displayed according to their
order of insertion in the list.

The action can be an action-view or a rpc method. That action will take the item
context as context. If the action is an action-view, a new tab will be opened.

First, register the quick menu in module class :

```java
public class MyModule extends AxelorModule {

  @Override
  protected void configure() {
    addQuickMenu(MyQuickMenu.class);
  }
}
```

then, to define the quick menu, create a class that implements `QuickMenuCreator` :

```java
public class MyQuickMenu implements QuickMenuCreator {

  @Override
  public QuickMenu create() {
    return new QuickMenu(
            "My projects",
            0,
            true,
            getItems());
  }

  public List<QuickMenuItem> getItems() {
    String action = ProjectController.class.getName() + ":updateDefaultProject";
    List<QuickMenuItem> items = new ArrayList<>();
    for (Project project :
        Query.of(Project.class).filter("?1 MEMBER OF self.members", user).fetch(10)) {
      boolean isDefaultProject = project.equals(user.getDefaultProject());
      QuickMenuItem item =
          new QuickMenuItem(
              project.getName(),
              action,
              new Context(project.getId(), Project.class),
              isDefaultProject);
      items.add(item);
    }
    return items;
  }
}
```
(1) Name of the QuickMenu
(2) Order of the QuickMenu
(3) Whether to show selected state on items
(4) List of QuickMenuItem associated to the QuickMenu
(5) Title of the QuickMenuItem
(6) Action of the QuickMenuItem
(7) Context associated to the QuickMenuItem
(8) selected state of the QuickMenuItem

Makes sure to add the necessary permissions check to display or not the QuickMenu
and the items. If returning _null_ in `create()` method or if the QuickMenu has no items,
the quick menu will not be displayed.

%% https://docs.axelor.com/adk/8.2/dev-guide/web-client/shortcuts.html

# Keyboard Shortcuts

- Description: Windows/Linux: macOS
- create new record: Ctrl+Insert: ⌘Сmd+Insert
- edit selected record: Ctrl+E: ⌘Сmd+E
- save current record: Ctrl+S: ⌘Сmd+S
- duplicate current record: Ctrl+D: ⌘Сmd+D
- delete current/selected record(s): Ctrl+Delete: ⌘Сmd+Delete
- refresh current view: Ctrl+R: ⌘Сmd+R
- close the current view tab: Ctrl+Q: ⌘Сmd+Q
- search for records: Alt+F: ⌘Сmd+⌥Opt+F
- focus first or selected item in view: Alt+G: ⌘Сmd+⌥Opt+G
- navigate to previous page/record: Alt+Page Up: ⌥Opt+Page Up
- navigate to next page/record: Alt+Page Down: ⌥Opt+Page Down
- focus left menu search box: Ctrl+M: ⌘Сmd+M
- toggle left menu: F9: F9

%% https://docs.axelor.com/adk/8.2/dev-guide/web-client/themes.html

# Themes

Custom themes can be defined within the application. You can customize the existing ones but also create new themes
according to your requirements.

## Overview

Themes can be configured from `Administration → Theme management → All themes` menu. The theme requires:

- *name* - name of the theme
- *label* - label/description of the theme
- *content* - the json content (see bellow)

On the toolbar, the designer icon will open theme designer popup allow you to update the base theme through multiple
properties.

By default, themes aren't available for users. To allow a theme to be selected by users from their preferences, click
on `Make theme available`. When making the theme available to users, make sure that the name is unique. To undo, click
on `Do not make the theme available`. This will revert any users having this theme with the default theme

By default, all applications comes with a default theme and a dark mode. There is also a special theme "Auto", that
will use either the default light or the dark theme depending on your system settings.

## Json content

## Advance configuration

In case of advance requirements, you can provide an implementation of `MetaThemeService`. This will allow to define which
themes are available for users, by also force the specific theme depending on user context (ie, provides themes by
companies, themes by groups, ...).

```java
public class MyMetaThemeService implements MetaThemeService {

  @Override
  public MetaTheme getTheme(String name, User user) {
    // Retrieve the theme content depending on the given name.
    // The current user can be used to retrieve theme depending on user context.
  }

  @Override
  public List<MetaTheme> getAvailableThemes(User user) {
    // Retrieve the available themes for the user.
  }

}
```

%% https://docs.axelor.com/adk/8.2/dev-guide/web-client/view-attributes.html

# View Attributes

View attributes are usually set directly in the XML of the view. Some of them can also be updated thanks to Attrs Actions.

But we can also configure view attributes directly from the UI for and even more advanced configuration.

## Overview

The configuration of these enhanced view attributes is done from the application UI, in the menu _Administration -> View Management -> View Attributes_.

They are evaluated on form view events `onNew` and `onLoad`, even if these attributes are not defined explicitly in the form view.
These attributes take the precedence over the ones defined on the XML view and in the _action-attrs_ (only during `onNew` and `onLoad` events for this latter).

## Available Fields

- *Model* _(Required)_ - The FQN of the name on which the view attribute should be applied.
- *View* _(Optional)_ - The name of the form view on which the view attribute should be applied. If empty, the attribute will be applied on all the form views representing the given model.
- *Field* _(Required)_ - The field on which the attribute should be applied. Custom fields are supported (example: _attrs.myCustomField_).
- *Order* _(Optional)_ - If several records set the same view attribute, define which one has the priority.
- *Name* _(Required)_ - The name of the attribute we want to set. Can be any value handled by usual Attrs Actions.
- *Name* _(Required)_ - The value of the attribute we want to set.
- *Condition* _(Optional)_ - A JS expression to set the attribute value if and only if the expression evaluates to true.
- *Roles* _(Optional)_ - A set of user roles on which this view attribute will be applied. If empty, the view attribute will be applied to all the users.

%% https://docs.axelor.com/adk/8.2/dev-guide/web-client/view-processor.html

# View Processors

View processors allow to programmatically add view elements. They are automatically discovered on application startup,
and they are executed in module resolution order, after finding view in `MetaService::findView`, which is used by
`view` API endpoint.

WARNING: You manipulate the view structure at this point. It is important to understand and validate each changes
depending on object manipulated in order to avoid unexpected behavior during the rendering. Use it with caution.

Example:

```java
public class MyViewProcessor implements ViewProcessor {

  @Override
  public void process(AbstractView view) {
    // Do something to the `view`.
  }
}
```

%% https://docs.axelor.com/adk/8.2/dev-guide/web-client/views.html

# Views

The views represent the information to the users.

- Grid View - represents data in tabular (list) form
- Form View - represents data in html form
- Tree View - represents data in hierarchical format
- Chart View - represents data as 2D graphs
- Calendar View - represents data as agenda/schedule based on date/time information
- Search View - multi-object search view where search can be done on multiple objects

%% https://docs.axelor.com/adk/8.2/dev-guide/web-client/widgets.html

# Widgets

The Axelor Open Platform web application provides some built-in widgets. These widgets are
used to represent data in form view.

All the widgets represents a domain object field and can override all the
properties (min, max, required, readonly etc.) of underlying fields.

Following widgets have been implemented:

## String

The string widget represents the `string` data type. It's used for simple string
fields.

```xml
<field name="code"/>
```

## Email

This widget can be used for `string` fields to enter email address. The input value will be validated to ensure user
provides a valid email id. Clicking on the icon opens your default email client with the destination email pre-filled.

```xml
<field name="email" widget="email" />
```

## Url

This widget can be used for `string` fields to enter url value. The input value will be validated to ensure user
provides a valid url. Clicking on the icon opens the url on a new tab.

```xml
<field name="url" widget="url" />
```

## Phone

The phone widget can be used for `string` fields to enter and formats phone numbers.
It renders the field as a phone number link in readonly mode, and as a phone number input with a country/region selector in edit mode.

The default country is locale aware and is based on user language. If user language doesn't contain country code,
a matching country is searched in user's browser locales. In case of no country match in browser locales, there is some fallback behavior. For example, if user language is `fr`, and browser locales are `fr`, `fr-CA`, `en`, `en-US`, then country would be `ca`. if user language is `ja`, country would fallback to `jp`.

```xml
<field name="phone" widget="phone" />
```

The following attributes are supported:

- `x-placeholder-number-type`: country-dependent number type to use for the placeholder: `FIXED_LINE` (default) or `MOBILE`
- `x-initial-country`: initial country selection by specifying its two-letter country code (defaults to user/browser locale)
- `x-preferred-countries`: countries to appear at the top of the list (comma-separated list of two-letter country codes) (defaults to user/browser locales)
- `x-only-countries`: in the country dropdown, only display the specified countries (comma-separated list of two-letter country codes)

## Password

This widget can be used for `string` fields to securely enter password values. It replaces each character with a dot symbol
unless you click on the eye icon which toggles field input visibility.

```xml
<field name="password" widget="password" />
```

## Integer

The `Integer` widget is used for `integer` data fields.

```xml
<field name="quantity" widget="Integer"/>
```

The following attributes are supported:

- `min`: lowest bound of the value
- `max`: upper bound of the value
- `x-step`: amount to increment or decrement on each step. Accept negative and integer values. Default to `1`.

## Decimal

The `Decimal` widget is used for `decimal` data fields and works similarly to `Integer` widget.

```xml
<field name="price" widget="Decimal" x-scale="2" x-precision="18"/>
<field name="decimal" widget="Decimal" x-scale="currency.decimalPlaces" x-precision="18" x-step="2.5" />
```

The following attributes are supported:

- `min`: lowest bound of the value
- `max`: upper bound of the value
- `x-scale`: scale of the decimal value (total number of digits in decimal part). It accepts an integer
for a fix scale, or a field name for a dynamic evaluation.
- `x-precision`: precision of the decimal value (total number of digits).
- `x-step`: amount to increment or decrement on each step. Accept negative and decimal/integer values. Default to `1`.

## UUID

The `Uuid` widget is used for `uuid` data fields. The input provides a mask for user guidance, helping to format
the value correctly.

```xml
<field name="productUid" widget="Uuid"/>
```

## Slider

The `Slider` widget works on `integer` and `decimal` fields. It provides the ability to select a value within a range.

```xml
<field name="price" widget="Slider" x-step="10" />
<field name="price" widget="Slider" min="1" max="10" x-scale="currency.decimalPlaces" x-slider-show-min-max="true" />
```

The following attributes are supported:

- `x-step`: slider's step value. Default to `1` for `integer` fields type and to scale value for `decimal` fields type.
- `x-slider-show-min-max`: display min and max values below slider. Default to `false`.

## ColorPicker

The color picker widget is used for `string` data fields. It provides the ability to pick a color in a popper.
The value is stored in hexadecimal.

```xml
<field name="color" widget="ColorPicker"/>
<field name="color" widget="ColorPicker" x-lite="true"/>
```

a|
a|

The following attributes are supported:

- `x-lite`: change color picker popper to a basic palette. Default to `false`.
- `x-color-picker-show-alpha`: whether to accept color with alpha (ie, opacity). Not supported with `x-lite` attribute.
Default to `true`.

By default, it returns hex code format `#RRGGBB`. When alpha is enabled, it returns hex code format `#RRGGBBAA`, where
alpha is `A`.

## Rating

The rating widget is used for `integer`/`long`/`decimal` data fields. It provides ability to collect measurable
opinions/experiences/feedbacks/...

By default, `star` icon will be colored in yellow when checked and `heart` in pink. The record value of the first icon
is `1`, the last is the one defined in `max` attribute. By clicking on the last checked icon, it reset the value to `0`.

Widget support partial rating on decimal fields but only for display purpose (for example, an average).

```xml
<field name="fidelity" type="Integer" widget="Rating"/>
<field name="myRating" type="Integer" widget="Rating" x-rating-icon="heart"/>
<field name="myRating" type="Integer" widget="Rating" max="8" x-rating-icon="airplane"/>
<field name="myRating" type="Integer" widget="Rating" x-rating-icon="1-square,2-square,3-square,4-square,5-square"/>
<field name="satisfaction" type="Integer" widget="Rating" x-rating-icon="emoji-angry,emoji-frown,emoji-neutral,emoji-smile,emoji-laughing" x-rating-color="#d32f2f,#d32f2f,#ed6c02,#2e7d32,#2e7d32" x-rating-highlight-selected="true" x-rating-fill="false"/>
```

The following attributes are supported:

- `max`: the number of icon to display. Default to `5`.
- `x-rating-icon`: Bootstrap icon to use. It also supports comma-separated list of icons. Default to `star`.
- `x-rating-color`: color to use when checked. It also supports comma-separated list of colors.
- `x-rating-fill`: whether the icon should use fill style when checked. Defaults to `true`.
- `x-rating-highlight-selected`: whether to highlight only the selected icon. Defaults to `false`.

## Date

The date widget is used for `Date` data fields. Clicking on the icon opens a calendar popper to select a date easily in edit mode.

```xml
<field name="date" widget="Date" />
```

## Time

The time widget is used for `Time` data fields.

```xml
<field name="time" widget="Time" />
```

The following attribute is supported:

- `x-seconds`: Show seconds. Default to false.

## DateTime

The date time widget is used for `DateTime` data fields.
The field is rendered as a `Date` widget but also accepts hours and minutes.

```xml
<field name="dateTime" widget="DateTime" />
```

The following attribute is supported:

- `x-seconds`: Show seconds. Default to false.

## RelativeTime

The relative time widget is used for `Date` and `DateTime` data fields. The field renders relative time from now.

```xml
<field name="updatedOn" widget="RelativeTime" />
```

On a `datetime` field type, here is the output depending on the range :

- Range: Sample Output

- 0 to 44 seconds
- `A few seconds ago`

- 45 to 89 seconds
- `A minute ago`

- 90 seconds to 44 minutes
- `2 minutes ago ... 44 minutes ago`

- 45 to 89 minutes
- `An hour ago`

- 90 minutes to 21 hours
- `2 hours ago ... 21 hours ago`

- 22 to 35 hours
- `A day ago`

- 36 hours to 25 days
- `2 days ago ... 25 days ago`

- 26 to 45 days
- `A month ago`

- 46 days to 10 months
- `2 months ago ... 10 months ago`

- 11 months to 17months
- `A year ago`

- 18 months+
- `2 years ago ... 20 years ago`

On a `date` field type, it will handle special cases depending on following conditions :

- if date is today : `Today`
- if date is tomorrow : `Tomorrow`
- if date is yesterday : `Yesterday`
- if date is within next week : `Monday ... Sunday` (name of the day of the week)
- if date is within last week : `Last Monday ... Sunday` (name of the day of the week)

## Duration

The duration widget is used for `integer`/`long` data fields.

```xml
<field name="duration" widget="Duration" />
```

The following attributes are supported:

- `x-big`: If expected duration is more than 100 hours. Default to false.
- `x-seconds`: Show seconds. Default to false.

## Boolean

The widget is used for `boolean` data fields.

```xml
<field name="boolean" widget="boolean" />
```

## BooleanSelect

The widget is used for `boolean` data fields. The field is rendered as a combo box with yes/no selection.

```xml
<field name="booleanSelect" widget="BooleanSelect" />
<field name="booleanSelect" widget="BooleanSelect" x-true-text="On" x-false-text="Off" />
```

The following attributes are supported:

- `x-true-text`: Change true text. Default to "Yes".
- `x-false-text`: Change false text. Default to "No".

## BooleanRadio

The widget is used for `boolean` data fields. The field is rendered as a group of two radio boxes with
yes/no text.

```xml
<field name="booleanRadio" widget="boolean-radio" />
<field name="booleanRadio" widget="boolean-radio" x-true-text="On" x-false-text="Off" />
```

The following attributes are supported:

- `x-true-text`: Change true text. Default to "Yes".
- `x-false-text`: Change false text. Default to "No".
- `x-direction`: If value is "vertical", renders the radio list vertically. Default to horizontal.

## BooleanSwitch

The widget is used for `boolean` data fields. The field is rendered as a switching selector.

```xml
<field name="booleanSwitch" widget="boolean-switch" />
```

## Toggle

The widget is used for `boolean` data fields. The field is rendered as a two state toggle button.
By default, the toggle button icon is a `square` for unchecked state and `square-fill` for checked state.

```xml
<field name="confirmed" widget="toggle" />
<field name="confirmed" type="Boolean" widget="Toggle" x-icon="star" x-icon-active="star-fill"/>
```

The following attributes are supported:

- `x-icon`: specify an icon for unchecked state
- `x-icon-hover`: specify an icon for hover state
- `x-icon-active`: specify an icon for checked state

## InlineCheckbox

The widget is used for `boolean` data fields. The field is rendered as default boolean widget but with
the title on right.

```xml
<field name="inlineCheckbox" widget="InlineCheckbox" />
```

## Text

The text widget is used for multiline or large `string` data fields.

```xml
<field name="description" widget="Text"/>
```

The following attribute is supported:

- `height`: specify the visible height of the text area, in lines. Default to 5.

## Label

This widget is used to display static text.

```xml
<label title="Some help text goes here...."/>
```

## Help

This widget is used to show static help information in form view.

```xml
<help variant="info">
<![CDATA[
<>
Some help text goes here....
</>
]]>
</help>
```

The following attribute is supported:

- `variant`: Style variant. Supported values are `info`, `success`, `warning` and `danger`. Default to `info`.

WARNING: "variant" is replacing "css" attribute, making it deprecated since 7.3.

## Static

This widget is similar to help widget but doesn't apply any specific style

```xml
<static>
<![CDATA[
Some static text goes here....
]]>
</static>
```

## ManyToOne

The widget is used for `many-to-one` fields.

```xml
<field name="customer" /> <!-- assuming it's m2o field -->
<field name="some" x-type="many-to-one"
  x-target="com.axelor.contact.db.Contact"
  x-target-name="fullName" /> <!-- dummy m2o field -->
```

The `viewer` and `editor` for this field refers to the linked record.

```xml
<field name="contact">
  <viewer>
  <![CDATA[
    <>
      <strong>{fullName}</strong>
    </>
  ]]>
  </viewer>
  <editor>
    <field name="firstName" />
    <field name="lastName" />
  </editor>
</field>
```

## OneToOne

The widget is used for `one-to-one` fields. This is same `many-to-one` widget.

## OneToMany

The widget is used for `one-to-many` fields.

```xml
<panel-related field="items" /> <!-- assuming it's o2m field -->
<panel-related field="some" x-type="one-to-many"
  x-target="com.axelor.sale.db.OrderItem" /> <!-- dummy o2m field -->
```

The default widget uses a grid widget to show linked records. You can specify
field names to show in the list:

```xml
<panel-related field="items">
  <field name="product" />
  <field name="quantity" />
  <field name="price" />
  <field name="taxes" />
</panel-related>
```

You can also display the values as repeated `viewer` or `editor` using normal
`field` widget:

```xml
<field name="addresses" colSpan="12">
  <viewer><![CDATA[
  <>
    <Box>{street} {area}</Box>
    <Box>{city}, {state} - {zip}</Box>
    <Box>{country.name}</Box>
  </>
]]></viewer>
  <editor x-show-titles="false">
    <field name="street" colSpan="12" />
    <field name="area" colSpan="12" />
    <field name="city" colSpan="4" />
    <field name="state" colSpan="4" />
    <field name="zip" colSpan="4" />
    <field name="country" colSpan="12" widget="SuggestBox" />
  </editor>
</field>
```

## ManyToMany

The widget is used for `many-to-many` fields. This is same widget as `one-to-many`
but one additional icon to select existing records.

## MasterDetail

This widget is supported on `one-to-many` and `many-to-many` fields. It allows to show a form view below the grid view for the currently selected row.

```xml
<panel-related
  field="items"
  readonlyIf="confirmed"
  editable="true"
  orderBy="sequence"
  onChange="com.axelor.sale.web.SaleOrderController:calculate"
  widget="MasterDetail"
>
  <field name="product" onChange="action-order-line-change-product" />
  <field name="price" />
  <field name="quantity" />
  <field name="taxes" />
</panel-related>
```

The following attribute is supported:

- `summary-view`: (optional) used to define the form view shown below the grid view. If not specified, the view specified by `form-view` attribute is used instead.

NOTE: If grid is editable, summary form view stays readonly.

## Expandable

This widget is supported on `one-to-many` fields and top-level grids. It allows to show an expandable form view below each row.

```xml
<panel-related
  field="items"
  readonlyIf="confirmed"
  editable="true"
  orderBy="sequence"
  onChange="com.axelor.sale.web.SaleOrderController:calculate"
  widget="Expandable"
>
  <field name="product" onChange="action-order-line-change-product"/>
  <field name="price"/>
  <field name="quantity"/>
  <field name="taxes"/>
</panel-related>
```

The following attributes are supported:

- `summary-view`: (optional) used to define the expandable form view. If not specified, the view specified by `form-view` attribute is used instead.
- `x-expand-all`: (optional) to enable expand all feature, you have to specify a comma-separated list of nested expandable collection fields, if any. Supported on form field only, not on top-level grid.

## TreeGrid

This widget is supported on `one-to-many` fields. It allows to show a tree-like structure in a grid view.
With `editable="true"` (inline edit), when you edit a row at any nesting level, you can press `Ctrl+Enter` to add a subitem.

```xml
    <panel-related
      title="Items (Tree)"
      readonlyIf="confirmed"
      field="items"
      form-view="order-line-form"
      grid-view="order-line-grid"
      editable="true"
      onChange="com.axelor.sale.web.SaleOrderController:computeItems"
      widget="TreeGrid"
      x-tree-field="items"
      x-tree-limit="2"
      x-tree-field-title="Add subline"
    >
      <field name="product" onChange="action-order-line-change-product"/>
      <field name="price" width="200" />
      <field name="quantity" width="150" />
    </panel-related>
```

The following attributes are supported:

- `x-tree-field`: (optional) used to define the nested o2m field, defaults to panel-related/field name.
- `x-tree-limit`: (optional) used to specify limit to support nested tree structure.
- `x-tree-field-title`: (optional) title used for add subitem button, defaults to "Add subitem" (button is shown only when item contains no subitems).
- `x-expand-all`: (optional) it's enabled by default with tree-grid, it uses `x-tree-field` value as `x-expand-all` value. To disable it, we can set it to `"false"`
- `summary-view`: (optional) used to define the extended form view, which will be displayed along with sub-lines view.

NOTE: Only `onChange` action on root collection is performed. Actions defined on sub-items are not supported.

## Binary

The binary widget is file upload widget used with `binary` fields.

```xml
<field name="file" widget="binary" />
```

The following attribute is supported:

- `x-accept`: Specify the file types the file input should accept. Can be a filename extension or a MIME type
(see MDN doc)

## BinaryLink

This widget can be used with `many-to-one` fields referencing `com.axelor.meta.db.MetaFile` records. It allows
single click download and upload.

```xml
<field name="metaFile" widget="binary-link" />
```

The following attribute is supported:

- `x-accept`: Specify the file types the file input should accept. Can be a filename extension or a MIME type
(see MDN doc)

## Image

The image widget is used with `binary` fields that stores image data or
`many-to-one` fields referencing `com.axelor.meta.db.MetaFile` records.

```xml
<field name="picture" widget="image" />
```

The following attribute is supported:

- `x-accept`: Specify the file types the file input should accept. Can be a filename extension or a MIME type
(see MDN doc)

## Drawing

The drawing widget is used to freely draw on a pop-up canvas.
It uses `binary` fields that stores image data or `many-to-one`
fields referencing `com.axelor.meta.db.MetaFile` records.

```xml
<field name="signature" widget="drawing" />
<field name="signature" widget="drawing" x-stroke-width="2" x-stroke-color="red" />
<field name="signature" widget="drawing" x-stroke-width="1.5" x-stroke-color="aqua" x-drawing-height="800" x-drawing-width="700" />
```

The following attributes are supported:

- `x-stroke-width`: The stroke width. Default to 0.5.
- `x-stroke-color`: The stroke color. Can be any color name. Default to black.
- `x-drawing-height`: The drawing height in px. Default to 200.
- `x-drawing-width`: The drawing width in px. Default to 500.

## Barcode

The `Barcode` widget is used on `string` data field and display them as a barcode in readonly mode.

```xml
<field name="name" widget="Barcode" />
<field name="gtin" widget="Barcode" x-barcode-format="EAN13" />
<field name="codabar" widget="Barcode" height="50" x-barcode-line-color="red" x-barcode-width="3" x-barcode-background-color="#ccffff" x-barcode-format="codabar" />
```

a|
a|
a|

The following attributes are supported:

- `height`: The barcode height in px. Default to `100`.
- `x-barcode-width`: The bar width in px. Default to `2`.
- `x-barcode-line-color`: The html color of the bars and the text. Default to `#000000`.
- `x-barcode-background-color`: The html background color. Default to `#ffffff`.
- `x-barcode-display-value`: Whether to display the value under the barcode. Default to `true`.
- `x-barcode-format`: The barcode format. Accepted formats are: `CODE128`, `EAN13`, `EAN8`, `UPC`, `CODE39`, `ITF14`, `Codabar`. Default to `CODE128`.

## QrCode

The `QrCode` widget is used on `string` data field and display them as a QR Code in readonly mode.

```xml
<field name="url" widget="QrCode" height="200" />
```

The following attribute is supported:

- `height`: The QR Code height in px. Default to 140.

## Button

The button widget is used to show a clickable button on a form.

```xml
<button name="customBtn" title="Click Me!" onClick="actions"
  prompt="This is a confirmation message."
  icon="check-square" />
<button name="customBtn" title="Button" link="https://axelor.com" />
```

The following attributes are supported:

- `onClick`: action to execute on click event
- `prompt`: confirmation message before performing client action
- `link`: If specified then the button is rendered as a link.
Use empty value if you only need a link effect and perform actual action with onClick.
- `icon`: button icon (an image or an icon)
- `iconHover`: button icon on mouse hover (an image or an icon)

## Progress

The `Progress` widget is used to show a progress bar.

```xml
<field name="progress" title="Progress" widget="Progress"
  x-colors="r:24,y:49,b:74,g:100" />
```

Progress widget supports following attributes:

- `min`: number value to specify minimum range for progress (default to `0`)
- `max`: number value to specify maximum range for progress (default to `100`)
- `x-colors`: color options to configure the bar color (default to `r:24,y:49,b:74,g:100`)

Using the `x-colors` options, you can configure the bar color. Four colors can be configured. With `r:24,y:49,b:74,g:100`,
following colors will be used depending on the percentage value :

- red (r) - if percentage value in range [0, 24]
- yellow (y) - if percentage value in range [25, 49]
- blue (b) - if percentage value in range [50, 74]
- green (g) - if percentage value in range [75, 100]

## SelectProgress

Similar to the `Progress` widget, the `SelectProgress` widget can be used with a selection field to show selection in
editable mode and for readonly mode it will display as progress widget.

```xml
<selection name="select.progress.selection">
  <option value="0">None</option>
  <option value="50">Half</option>
  <option value="100">Full</option>
</selection>

<field name="selectProgress" widget="SelectProgress" selection="select.progress.selection"/>
```

## NavSelect

The `NavSelect` widget is a breadcrumb like widget and can be used with selection fields.

```xml
<field name="status" widget="NavSelect" />
```

## SwitchSelect

The `SwitchSelect` widget works on `selection`, `enum` and `many-to-one` fields. It is used to pick a choice from a multiple-choice list.

```xml
<field name="status" widget="SwitchSelect" x-direction="vertical" />
<field name="businessSector" widget="SwitchSelect" />
<field name="businessSector" widget="SwitchSelect" x-labels="false" />
```

The following attributes are supported:

- `x-labels`: Whether to display labels. Default to `true`.
- `x-direction`: If value is "vertical", renders the list vertically. Default to horizontal.

## Stepper

The `Stepper` widget works on `selection`, `enum` and `many-to-one` fields. It is used to indicate progress
through a multi-step process.

```xml
<field name="status" widget="Stepper" />
<field name="stepper" widget="Stepper" x-stepper-show-description="true" x-stepper-type="icon" x-stepper-completed="false" selection="stepper.process.selection"/>
```

The following attributes are supported:

- `x-stepper-show-description`: If true, display description below label. Not supported on reference fields. Default to `false`.
- `x-stepper-type`: If value is "icon", display icon instead of numeric indicator. Not supported on reference fields. Default to `numeric`.
- `x-stepper-completed`: If true, the current step indicator is fully colored instead of having a simple border. Default to `true`.

## RadioSelect

The `RadioSelect` widget can be used with selection fields. The field is rendered
as radio selection list.

```xml
<field name="status" widget="RadioSelect" />
```

The following attribute is supported:

- `x-direction`: If value is "vertical", renders the radio list vertically. Default to horizontal.

## CheckboxSelect

The `CheckboxSelect` is same as `RadioSelect` but uses checkbox list.

```xml
<field name="status" widget="CheckboxSelect" />
```

The following attribute is supported:

- `x-direction`: If value is "vertical", renders the checkbox list vertically. Default to horizontal.

## ImageSelect

The `ImageSelect` widget can be used with a selection field where selection `icon` is either
image urls or font icons. If no `icon` is provided, it uses the value as icon.

`x-labels` attribute can be provided to show or not the selection text (default to `true`).

```xml
<field name="IconSelect" selection="my.social.network.selection" widget="ImageSelect" title="Social network"/>

<selection name="my.social.network.selection">
   <option value="1" icon="discord">Discord</option>
   <option value="2" icon="facebook">Facebook</option>
   <option value="3" icon="instagram">Instagram</option>
   <option value="4" icon="linkedin">Linkedin</option>
   <option value="5" icon="twitter-x">X</option>
</selection>
```

## MultiSelect

The `MultiSelect` widget can be used with a selection field to select multiple values displayed as tags. Tag colors can be defined in the selection options via the `color` attribute.

```xml
<selection name="product.color.selection">
  <option value="black" color="black ">Black</option>
  <option value="white" color="white">White</option>
  <option value="gray" color="grey">Gray</option>
  <option value="red" color="red">Red</option>
  <option value="green" color="green">Green</option>
  <option value="blue" color="blue">Blue</option>
  <option value="yellow" color="yellow">Yellow</option>
  <option value="chocolate" color="brown">Brown</option>
  <option value="orange" color="orange">Orange</option>
  <option value="purple" color="purple">Purple</option>
  <option value="pink" color="pink">Pink</option>
</selection>

<field name="colorVariants" widget="MultiSelect" selection="product.color.selection" />
```

The following attribute is supported:

- `x-selection-show-checkbox`: Show checkbox. Default to false.

## SingleSelect

The `SingleSelect` widget can be used with a selection field to select a single value displayed as a tag. Tag colors can be defined in the selection options via the `color` attribute.

```xml
<selection name="order.status.selection">
  <option value="DRAFT" color="blue">Draft</option>
  <option value="OPEN" color="yellow">Open</option>
  <option value="CANCELED" color="red">Canceled</option>
  <option value="CLOSED" color="green">Closed</option>
</selection>

<field name="orderStatus" widget="SingleSelect" selection="order.status.selection"/>
```

## SuggestBox

The `SuggestBox` widget can be used with a `many-to-one` or `one-to-one` field to show suggestion list of matching records (similar to selection fields).

```xml
<field name="title" widget="SuggestBox"/>
```

## Tag

The `Tag` widget can be used with `many-to-one`/`one-to-one` fields to select a single record displayed as a tag.

```xml
<field name="category" widget="Tag"/>
```

The following attributes are supported:

- `x-color-field`: specify the tag color field that should either use selection `color.name.selection` or a hexadecimal
value.
- `x-image-field`: specify the image field to use.

The widget is also supported in grid views.

## Tags

The `Tags` widget can be used with `many-to-many` fields to select multiple values displayed as tags.

__ `TagSelect` was the former name of the widget. It is now deprecated and `Tags` should be used instead. __

```xml
<field name="circles" widget="Tags"/>
```

The following attributes are supported:

- `x-color-field`: specify the tag color field that should either use selection `color.name.selection`. From version
_7.2.1_, it also accepts a hexadecimal value.
- `x-image-field`: specify the image field to use.

The widget is also supported in grids views. The only limit is that the `x-color-field` attribute isn't supported.

CAUTION: Excessive use of `Tags` in grids views can cause performance issue during rendering due to dynamic calculation
of items depending on the available column width.

Available tag color values for `MultiSelect`, `SingleSelect`, `Tags` and `Tag`:

```xml
<selection name="color.name.selection">
  <option value="red" color="red">Red</option>
  <option value="pink" color="pink">Pink</option>
  <option value="purple" color="purple">Purple</option>
  <option value="deeppurple" color="deeppurple">Deep Purple</option>
  <option value="indigo" color="indigo">Indigo</option>
  <option value="blue" color="blue">Blue</option>
  <option value="lightblue" color="lightblue">Light Blue</option>
  <option value="cyan" color="cyan">Cyan</option>
  <option value="teal" color="teal">Teal</option>
  <option value="green" color="green">Green</option>
  <option value="lightgreen" color="lightgreen">Light Green</option>
  <option value="lime" color="lime">Lime</option>
  <option value="yellow" color="yellow">Yellow</option>
  <option value="amber" color="amber">Amber</option>
  <option value="orange" color="orange">Orange</option>
  <option value="deeporange" color="deeporange">Deep Orange</option>
  <option value="brown" color="brown">Brown</option>
  <option value="grey" color="grey">Grey</option>
  <option value="bluegrey" color="bluegrey">Blue Grey</option>
  <option value="black" color="black">Black</option>
  <option value="white" color="white">White</option>
</selection>
```

## RefSelect

Sometimes we need to reference a record from different types. For example,
in an `Email`, we may have to give reference to an `Invoice` or `SaleOrder` or
even a `Contact`. The standard `ManyToOne` field can't work here as it can
only refer single type.

The `RefSelect` widget can be used in such cases. In order to use `RefSelect`,
we require two fields in target object and a selection of types.

```xml
<entity ...>
  ...
  <string name="reference" />
  <integer name="referenceId" />
</entity>
```
(1) - will store the reference object type name
(2) - will store the reference record id

and a selection of types:

```xml
<selection name="my.reference.select">
  <option value="com.axelor.sale.db.Order">SaleOrder</option>
  <option value="com.axelor.contact.db.Contact"
    data-domain="self.email LIKE '%gmail%'"
    data-grid="my-custom-grid-view">Contact</option>
</selection>
```
(1) - define selection option with fully qualified type name as value
(2) - you can define extra attributes using `data-` prefix

and we can use the reference widget like this:

```xml
<form ...>
  ...
  <field name="reference" selection="my.reference.select" widget="RefSelect" />
</form>
```

The following attribute is supported:

- `x-related`: specify related field. Default to fieldName + "Id" concatenated (reference => referenceId).

NOTE: Use `data-grid` or `data-form` attributes to specify different views

## RefLink

In edit mode, this widget is the same as `RefSelect`. But in readonly mode, it only displays the link to the record (the type is not displayed).

Example usage from `TeamTask`:
```xml
<field name="relatedModel"
  title="Link"
  widget="RefLink"
  selection="team.task.links"
  x-related="relatedId" />
```

The following attribute is supported:

- `x-related`: specify related field. Default to fieldName + "Id" concatenated (reference => referenceId).

## ImageLink

In edit mode, this widget is used as `string` field input and we can enter interpolate string value. But in readonly mode, it displayed as Image widget with src link to that input value.

```xml
<field name="imageLink" widget="ImageLink" />
```

## EvalRefSelect

This widget can be used to select reference value depending
on dynamic target model value. The following attributes should be
provided:

- `x-eval-target`: expression to find target model
- `x-eval-target-name`: expression to find target model name field
- `x-eval-value`: expression to get/set reference value (id)
- `x-eval-title`: expression to get/set reference title (name value)

Example usage from `MetaJsonField`:
```xml
<field name="contextFieldValue"
  widget="eval-ref-select"
  x-eval-target="contextFieldTarget"
  x-eval-target-name="contextFieldTargetName"
  x-eval-value="contextFieldValue"
  x-eval-title="contextFieldTitle" />
```

## RefText

This widget can be used to select string field value of a record.

- `x-target`: target model
- `x-target-name`: target model name field
- `x-target-search`: optional additional field value in selection list, displayed as `x-target-name` (`x-target-search`)
- `x-domain`: optional domain filter on target model

Example where we select model name of meta model:
```xml
<field name="model" required="true" widget="ref-text"
  x-target="com.axelor.meta.db.MetaModel"
  x-target-name="fullName" />
```

Example where we select name of meta view, add module name in selection list, and use a domain filter:
```xml
<field name="view" widget="ref-text"
  x-target="com.axelor.meta.db.MetaView"
  x-target-name="name"
  x-target-search="module"
  x-domain="self.model = :model AND self.type IN ('form', 'grid')" />
```

## CodeEditor

The CodeEditor widget is a special widget for string data fields to use a code
editor to input the source code text.

```xml
<field name="script" widget="code-editor" x-code-syntax="xml"/>
```

The following attributes are supported:

- `x-code-syntax`: syntax highlighting
- `x-code-theme`: theme to style the editor. If not defined, use the default theme.
- `x-auto-size`: if `true`, the editor auto-sizes to fit content, growing up to the specified `height` (defaults to 360px).
- `x-lite`: if `true`, use a minimal editor with no line numbers, folding, hover, suggestions, or context menu.

WARNING: As part of the new v7 front-end built on top of React, `x-code-theme` is no more supported. It will be
re-added in a future version.

## HTML

The html editor widget is a special widget for string data fields to provide
html text.

Html widget has a special attribute `x-lite` to use a compact and
little version of the widget.

```xml
<field name="note" widget="html"/>
<field name="note" widget="html" x-lite="true"/>
```

The following attribute is supported:

- `x-lite`: Show a lighter version of the widget. Default to false.

## InfoButton

This can be used on a button to dispay data bound to a record value (real or dummy).
If the name of the button is the name of a field, it is bound to that field.
Otherwise, use the `x-field` attribute to specify the bound field.

When using `x-field`, the button and the field are 2 distinct elements. Any attributes
defined on that field will be used to format the value. Moreover, this allows to change
the button attributes without impact on the bound field.

```xml
<panel>
  <button
    name="btnTotalAmount"
    title="Total amount"
    icon="bar-chart"
    onClick="check-order-dates,com.axelor.sale.web.SaleOrderController:calculate,save"
    widget="info-button"
    x-field="totalAmount"
  />
  <field name="totalAmount" hidden="true"/>
</panel>
```

## Extra Attributes

In addition to the common properties, widgets supports the following extra properties
depending on the widget/type.

- Attribute: Description: Default

- `x-bind`: expression to bind to the field value:
- `x-dirty`: whether the field contributes to the record dirty check: `true`
- `x-create`: the names of required fields to be used for quick record creation from `select` widget:
- `x-icon`: specify an icon:
- `x-icon-hover`: specify an icon for hover state:
- `x-exclusive`: whether the boolean field used inside the o2m repeat editor should be exclusive: `false`
- `x-show-icons` a| comma-separated list of names of icons to show, or `false` to hide them all :

- editor: `edit`, `view`, `select`, `clear`
- multirelational field: `select`, `new`, `edit`, `view`, `remove` |
- `x-reset-state`: whether to reset dummy field value on form save: `false`
- `x-can-copy`: whether to allow copy of o2m/m2m field items: `false`
- `onCopy`: action to call after duplicating record in o2m/m2m grid, used when `x-can-copy` is `true`:
- `onDelete`: action to call when deleting record in o2m/m2m grid:
- `x-direction`: layout direction (horizontal, vertical) of some widgets (e.g. `radio-select`): `horizontal`
- `x-code-syntax`: syntax highlighting for the code editor widget:
- `x-order`: specify the order of suggest box list:
- `x-limit`: specify the maximum number of items in suggest box list: `10`
- `x-search-limit`: specify the default page limit of search popup: `40`
- `x-precision`: precision of the decimal value (total number of digits):
- `x-scale`: scale of the decimal value (total number of digits in decimal part).

It accepts an integer for a fix scale, or a field name for a dynamic evaluation. | `2`
- `x-accept`: specify the file types the file input should accept:
- `x-image-field`: specify the image field to use with `m2o` and `tags`/`tag` widget:
- `x-popup-maximized`: specify whether to open the `editor`, `selector`, or `all` popups as maximized:

## Expressions

The form view widget's states can be set using boolean expressions from the xml views.

These are:

- `showIf` - show the widget
- `hideIf` - hide the widget
- `requiredIf` - mark the widget as required
- `readonlyIf` - mark the widget as readonly
- `validIf` - validate the field

The boolean expressions are evaluated against current form values. The following
special variables can be used:

- `$moment(d)` - a helper to convert date to moment.js object
- `$number(d)` - a helper to convert text to number
- `$contains(list, item)` - a helper to check whether list contains the item
- `$readonly()` - whether the widget is readonly
- `$required()` - whether the widget is required
- `$valid([name])` - whether the widget is valid
- `$invalid([name])` - whether the widget is invalid
- `$get(path)` - get the value with dotted path
- `$popup()` - whether the form is a popup
- `$user` - login of current user
- `$group` - group code of current user

Examples:

```xml
<field name="createDate" readonlyIf="confirmed"/>

<field name="amount" validIf="$number(amount) &gt;= 100" />

<field name="password" validIf="password.length &gt; 5" />
<field name="confirmPassword" validIf="password === confirmPassword" />
```

%% https://docs.axelor.com/adk/8.2/dev-guide/web-services/advanced.html

# Advanced Services

The REST services strictly follows traditional rules for restful api. However,
there are few cases which are difficult to achieve with pure REST.

The Axelor Open Platform provides some additional non-standard api for such cases:

## Advanced Read

This is a specialized `read` service besides the standard REST service to
partially read record.

The web service is accessible with following url pattern:

  POST /ws/rest/:model/:id/fetch

**Request**
```
POST /ws/rest/com.axelor.contact.db.Contact/1/fetch HTTP/1.1
Accept: application/json
Content-Type: application/json
```

```json
{
  "fields": ["fullName"],
  "related": {
    "user": ["name", "email"],
    "parent": ["fullName"]
  }
}
```

**Response:**
```json
{
  "status": 0,
  "data": [{
    "id": 1,
    "version": 1,
    "fullName": "John Smith",
    "user": {
      "name": "j.smith",
      "email": "j.smith@example.com",
      "id": 123,
      "version": 0
    },
    "parent": {
      "fullName": "Thomas Smith",
      "id": 12,
      "version": 0
    }
  }]
}
```

## Advanced Delete

This is a specialized `delete` service besides the standard REST service to
delete records in bulk.

The web service is accessible with following url pattern:

  POST /ws/rest/:model/removeAll

**Request**
```
POST /ws/rest/com.axelor.contact.db.Contact/removeAll HTTP/1.1
Accept: application/json
Content-Type: application/json
```

```json
{
  "records": [{
    "id": 1,
    "version": 1
  }, {
    "id": 2,
    "version": 0
  }]
}
```

**Response:**
```json
{
  "status": 0,
  "data": [{
    "id": 1,
    "version": 1
  }, {
    "id": 2,
    "version": 0
  }]
}
```

## Advanced Search

The advanced search service allows searching for records with advanced search criteria.

The web service is accessible with following url pattern:

  POST /ws/rest/:model/search

Some examples:

**Search using domain filter**
```
POST /ws/rest/com.axelor.contact.db.Contact/search HTTP/1.1
Accept: application/json
Content-Type: application/json
```

```json
{
  "offset": 0,
  "limit": 10,
  "fields": ["fullName", "email"],
  "sortBy": ["fullName", "-createdOn"],
  "data": {
    "_domain": "self.email like :email",
    "_domainContext": {
      "email": "%gmail.com"
    },
    "_archived": true
  }
}
```

The `_domain` is a simple JPQL `where` clause with `self.` as object prefix.
The named parameter values can be provided with `_domainContext`.

The `_archived` can be used to search on archived records. By default, archived records are not returned.

**Search using advanced criteria**
```
POST /ws/rest/com.axelor.contact.db.Contact/search HTTP/1.1
Accept: application/json
Content-Type: application/json
```

```json
{
  "offset": 0,
  "limit": 10,
  "fields": ["fullName", "email"],
  "sortBy": ["fullName", "-createdOn"],
  "data": {
    "criteria": [{
      "operator": "or",
      "criteria": [{
        "fieldName": "email",
        "operator": "like",
        "value": "%gmail.com"
      }, {
        "fieldName": "lang",
        "operator": "=",
        "value": "FR"
      }, {
        "fieldName": "age",
        "operator": "between",
        "value": 18,
        "value2": 40
      }, {
        "operator": "and",
        "criteria": [{
          "fieldName": "firstName",
          "operator": "like",
          "value": "j%"
        }, {
          "fieldName": "lastName",
          "operator": "like",
          "value": "s%"
        }]
      }]
    }]
  }
}
```

You can see the `criteria` can be nested, to create complex search filters:

Criteria has the following attributes:

- Attribute: Meaning

- *`operator`*: matching operator (see bellow)
- `criteria`: list of criteria (for `OR`, `AND` or `NOT` operator only)
- `fieldName`: name of the field to check
- `value`: value to match
- `value2`: second value for bounding check (for between, notBetween)

Criteria `operator` can be:

- Operator: Meaning

- `and`: `AND` nested criteria list
- `or`: `OR` nested criteria list
- `not`: negate the nested criteria list
- `=`: equal to
- `!=`: not equal to
- `>`: greater than
- `<`: less than
- `>=`: greater or equal to
- `\<=`: less or equal to
- `like`: search for values like
- `notLike`: search for values not like
- `between`: search in range
- `notBetween`: search not in range
- `isNull`: search for null values
- `notNull`: search for non-null values

In case of operator `OR`, `AND` and `NOT` the other property `criteria` is a
list of one or more criteria. It can be nested to create complex search filters.

Also, both `_domain` and `criteria` can be used for search.

**Response:**
```json
{
  "status": 0,
  "offset": 0,
  "total": 120,
  "data": [{
    "id": 1,
    "fullName": "John Smith",
    "email": "j.smith@gmail.com",
    "version": 1
  }, {
    "id": 9,
    "fullName": "Tom Boy",
    "email": "tom.boy@gmail.com",
    "version": 0
  }, "..."]
}
```

## Action Service

The action service allows executing one or more actions.

The web service is accessible with following url pattern:

  POST /ws/action/

Some examples:

**Execute an action**
```
POST /ws/action HTTP/1.1
Accept: application/json
Content-Type: application/json
```

```json
{
  "action": "check-order-dates,com.axelor.sale.web.SaleOrderController:calculate",
  "data": {
    "context":  {
      "id": 1,
      ...
    },
  }
}
```

The `action` can be single or list of comma-separated actions. An action can be either
an xml action or a method call.

**Response:**
```json
{
  "status": 0,
  "data": [
    { ... },
    { ... }
  ]
}
```

The result of the actions are returned as data array.

%% https://docs.axelor.com/adk/8.2/dev-guide/web-services/auth.html

# Auth Services

Web services support two authentication methods:

1. Session-based authentication
2. API key authentication

## Session-based authentication

Session-based authentication requires the client application to keep track of session ID and cookies between requests.

The session can be established with login services:

## Login

**Request**
```
POST /callback HTTP/1.1
```

**Header**
```
Content-Type: application/json
```

**Body**
```json
{
  "username": "admin",
  "password" : "secret"
}
```

The authentication data is sent in the body of the request.

Returns response with HTTP status `200` if login success otherwise returns
HTTP status `401`.

Only relevant headers and request body is shown.

## Logout

**Request**
```
GET /logout HTTP/1.1
```

The login response returns session cookies which should be tracked by client
application.

Some libraries that can keep track of sessions:

- Request for PHP
- Request for Python
- Request for NodeJS
- Apache HTTP Client (Java)

## API key authentication

API key authentication allows clients to authenticate API requests without maintaining a session. This is particularly useful for server-to-server communication and automated scripts.

### Managing API keys

API keys are managed by the `com.axelor.auth.db.UserToken` object. Each user can have multiple API keys with different names and expiration dates.

#### Creating API keys

API keys can be created from the User Preference form. To create a new API key:

1. Checkout "Manage API key?"
2. Click "Add" to create a new API key
3. Provide a name
4. Set an expiration date (default is one month from creation)
5. Click "Create API key"

IMPORTANT: When a new API key is created, it will be displayed only once. Make sure to copy and store it securely as you won't be able to view it again later.

#### Managing existing API keys

The API Keys tab displays a list of all tokens for the user with the following information:

- Name: A descriptive name for the token
- Expiration date: When the token will expire
- Last used: The last time the token was used for authentication

The system provides visual indicators for token expiration:
- *Red highlight*: For expired tokens
- *Yellow highlight*: For tokens expiring within 7 days

#### Token operations

For each token, you can perform the following operations:

- *Revoke*: Permanently disables the token. Any services using this token will immediately lose access.
- *Rotate*: Replaces the token with a new one while maintaining the same name and expiration date. This is useful when you suspect a token might have been compromised.

IMPORTANT: API keys should be treated as sensitive information. Do not share your API keys and store them securely.

### Using API keys for authentication

To authenticate using an API key, include the API key in the `API-KEY` HTTP header with each request:

**Request with API Key Authentication**
```
GET /ws/path
```

**Header**
```
API-KEY: <your-api-key>
```

The API key authentication does not create a session, so each request must include the API-KEY header.

### API key validation

All API requests are authenticated through the following security checks:

1. Key validation
- Verifies the structure and presence of the API key
- Authenticates the key against stored credentials

2. Validity checks
- Checks if the API key hasn't expired
- Confirms the associated user account is active

If any of these checks fail, the request is rejected with HTTP status `401 Unauthorized`.

## Multi-Factor Authentication (MFA)

Multi-Factor Authentication (MFA) is an optional feature that enhances account security by requiring users to verify their identity using a second factor in addition to their password.

### Supported MFA methods

The following MFA methods are supported :

- *TOTP (Time-based One-Time Password)*:  A 6-digit code generated by an authenticator app (e.g., Google Authenticator). The code refreshes every 30 seconds and is valid only during that short window.
- *Email verification*: A 6-digit code sent to the user's registered email address. The code is typically valid for 5 minutes.
- *Recovery codes*: A set of 10 backup codes that can be used when primary MFA methods are unavailable.

Users can enable either method based on their preference.

### Managing MFA configuration

MFA settings are managed through the MFA Configuration form in user preferences.

Each user can:

- *Choose their preferred MFA method*: Select between the two supported methods (TOTP or Email).
- *Generate recovery codes*: After enabling MFA, a set of 10 recovery codes is generated automatically.
- *Configure and test the setup before enabling it*: Before activating MFA, users are guided through a setup process to register their chosen method and confirm that it's working correctly by entering a test code.
- *Set a default MFA method*: users can designate the default MFA method by clicking the star button next to it. This method will then be used during login.
- *Enable/Disable MFA*:MFA is optional and can be turned on or off from the settings page.

IMPORTANT: Users must validate the configuration before it becomes active and ready to use as the default second authentication method.

### MFA verification flow

Once MFA is enabled, the authentication process follows these steps:

1. The user enters their valid username and password.
2. If MFA is active:
  - For TOTP: The user is prompted to enter the current code from their authenticator app.
  - For Email: A verification code is automatically sent to their registered email.
  - For Recovery: The user can enter a recovery code if other methods are unavailable.
3. Access is granted only after successful verification.

%% https://docs.axelor.com/adk/8.2/dev-guide/web-services/dms.html

# Document Services

These services provide basic access to various DMS features.

## File listing

This service can be used to find list of files under a specific directory.

The web service is accessible with following url pattern:

  GET /ws/dms/files?parent=id&pattern=matching

**Request**
```
GET /ws/dms/files
Accept: application/json
```

**Request**
```
GET /ws/dms/files?parent=2
Accept: application/json
```

**Request**
```
GET /ws/dms/files?parent=2&pattern=some
Accept: application/json
```

The request also accepts query params:

- `parent` - id of parent directory
- `pattern` - file name match pattern

Both params are optional and in that case lists root directory.

**Response:**
```json
{
  "total": 2,
  "data": [{
    "id": 1,
    "version": 1,
    "fileName": "some.pdf",
    "isDirectory": false
  }, {
    "id": 2,
    "version": 0,
    "fileName": "Some Folder",
    "isDirectory": true
  }]
}
```

The response data represents `DMSFile` records.

## File download

This service can be used to download a file. It should be used as normal
http request.

  GET /ws/dms/download/:id

The `id` should be a `DMSFile` record id.

**Request**
```
GET /ws/dms/download/1
```

**Response:**
```
Content-Disposition -> attachment; filename="some.pdf"
Content-Length -> 7296
Content-Transfer-Encoding -> binary
Content-Type -> application/octet-stream
```

## File upload

The upload service doesn't include file to DMS directly, but creates `MetaFile`
records pointing to the uploaded file. The `MetaFile` record can be used later
to create a `DMSFile` record (normal or attachment).

The upload service allows to upload files in chunk. This is useful to upload
large files effectively.

**Request**
```
POST /ws/files/upload
Content-Length:148009
Content-Type:application/octet-stream
X-File-Name:some.tar.gz
X-File-Offset:0
X-File-Size:148009
X-File-Type:application/gzip
```

The request body should be chunk of file data. The `Content-Length`,
`X-File-Offset` and `X-File-Size` headers should be used to provide details
about chunk so that:

  X-File-Offset + Content-Length <= X-File-Size

The headers are:

- `X-File-Id` - the file id returned by the first chunk upload request
- `X-File-Name` - the name of the file being uploaded
- `X-File-Offset` - the chunk offset
- `X-File-Size` - actual file size
- `X-File-Type` - file mime type

If uploaded in chunk, first upload request with offset `0` returns a unique
file id. This file id should be passed as `X-File-Id` header on subsequent
chunk uploads for remaining content.

The last upload request returns following response:

**Response**
```json
{
  "id": 1,
  "fileName": "some.tar.gz",
  "filePath": "some.tar.gz",
  ...
}
```

The response record represents a `MetaFile` record.

## List attachments

This service can be used to find list of files attached to some specific
record.

The web service is accessible with following url pattern:

  GET /ws/dms/attachments/:model/:id

**Request**
```
GET /ws/dms/attachments/com.axelor.sale.db.Order/1
Accept: application/json
```

**Response:**
```json
{
  "total": 2,
  "data": [{
    "id": 1,
    "version": 1,
    "fileName": "some.pdf"
  }, {
    "id": 2,
    "version": 0,
    "fileName": "another.pdf"
  }]
}
```

The response data represents `DMSFile` records.

## Add attachment

The `MetaFile` record obtained with upload service can be used to create
attachments.

**Request**
```
PUT /ws/dms/attachments/com.axelor.sale.db.Order/1
Accept: application/json
Content-Type: application/json
```

```json
{
  "records": [{
      "id": 1
  }]
}
```

The records array are `MetaFile` records (obtained with upload service).

**Resource**
```json
{
  "data": [{
      "id": 101,
      "fileName": "some.tar.gz"
  }]
}
```

The response data represents `DMSFile` records.

## Delete attachment

Just perform delete request on
`com.axelor.dms.db.DMSFile` to delete the attachment represented by the file.

%% https://docs.axelor.com/adk/8.2/dev-guide/web-services/index.html

# Web Services

The Axelor Open Platform provides REST like JSON web services.

The web services are accessible `/ws/` endpoint, for example:

  http://localhost:8080/open-platform-demo/ws/

Every web service returns JSON data in a specific format. Also, some web
services requires JSON data as request body.

## Request

```json
{
  "model"   : "",
  "offset"  : 0,
  "limit"   : 40,
  "sortBy"  : [],
  "data"    : {},
  "records" : [],
  "fields"  : []
}
```
(1) `model` - resource model name
(2) `offset` - pagination offset
(3) `limit` - pagination limit
(4) `sortBy` - list of fields to sort the result
(5) `data` - json map, varies on web service
(6) `records` - list of json maps or record ids
(7) `fields` - name of the fields

These request attributes are service dependent, only the required attributes
have to be provided.

## Response

```json
{
  "status"  : 0,
  "offset"  : 0,
  "total"   : 0,
  "errors"  : {},
  "data"    : {},
  "data"    : []
}
```
(1) `status` - response status
(2) `offset` - current pagination offset
(3) `total` - total number of records matched
(4) `errors` - validation errors (key is field name, value is error message)
(5) `data` - json map or array depending on the service type

The response attributes are service dependent, only the specific attributes may
be returned by the service.

The `status` attribute can have the following values:

- Code: Reason

- 0: success
- -1: failure
- -4: validation error

## CORS

The Axelor Open Platform supports CORS, generally required for calling
web services from mobile applications.

It can be controlled with following settings:

```properties
# CORS configuration
# ~~~~~
# CORS settings to allow cross origin requests

# comma-separated list of exact origins (scheme://host[:port]) or * to allow all
#cors.allow-origin = https://example.com
#cors.allow-credentials = false
#cors.allow-methods = GET,PUT,POST,DELETE,HEAD,OPTIONS
#cors.allow-headers = Origin,Accept,Authorization,X-Requested-With,X-CSRF-Token,Content-Type,Access-Control-Request-Method,Access-Control-Request-Headers
#cors.expose-headers = X-CSRF-Token
#cors.max-age = 1728000
```

Configure `cors.allow-origin` with a comma-separated list of exact origins (`scheme://host[:port]`).
Configured values are lowercased, and trailing slashes and default ports (`:443` for `https`,
`:80` for `http`) are removed, as browsers never send them in the `Origin` header.
Invalid entries, such as regular expressions or wildcard hosts, are ignored with a warning.
If no valid origin remains, all cross-origin requests are rejected.
When set to `*`, the filter ignores `cors.allow-credentials` and never allows credentials.
The `null` origin cannot be listed explicitly: it is only accepted with `*`, without credentials.

To avoid preflight cors requests, do not add `X-Requested-With` header and
provide `Accept: application/json` header for `GET` and `POST` requests and
use `Content-Type: text/plain;json` header for `POST` methods.

## CSRF Protection

The Axelor Open Platform has CSRF protection enabled using pac4j. If you want to call web services from a browser client, you need to make sure you handle the CSRF token:

- read the cookie named `CSRF-TOKEN`
- when performing your request, pass the value of that cookie in a header named `X-CSRF-Token`

Example:
```html
  <ul id="product-list"></ul>

  <script src="https://ajax.googleapis.com/ajax/libs/jquery/3.5.1/jquery.min.js"></script>
  <script type="text/javascript">
    function getCookies() {
      return decodeURIComponent(document.cookie)
        .split('; ')
        .reduce((acc, cur) => { const [k, v] = cur.split('='); return {...acc, [k]: v}; }, {});
    }

    const cookies = getCookies();

    $.ajax({
      url: 'ws/rest/com.axelor.sale.db.Product/search',
      type: 'POST',
      headers: { 'X-CSRF-Token': cookies['CSRF-TOKEN'] },
      data: JSON.stringify({
        fields: ['name'],
        sortBy: ['name'],
        limit: 20
      }),
      contentType: 'application/json'
    }).done(response => {
      const productNames = response.data.map(e => e.name);
      const productList = $('#product-list');
      productNames.forEach(name => {
        $(`<li>${name}</li>`).appendTo(productList);
      });
    });
  </script>
```

%% https://docs.axelor.com/adk/8.2/dev-guide/web-services/meta.html

# MetaData Services

Following are the services to get metadata of domain models.

## Get models

This service returns list of all domain models

**Request**
```
GET /ws/meta/models HTTP/1.1
Accept: application/json
```

**Response:**
```json
{
  "status"  : 0,
  "total"   : 32,
  "data"    : ["com.axelor.contact.db.Contact", "..."]
}
```

## Get model properties

This service can be used to get properties of a domain model.

**Request**
```
GET /ws/meta/fields/com.axelor.contact.db.Contact HTTP/1.1
Accept: application/json
```

**Response:**
```json
{
  "status": 0,
  "data": {
    "model": "com.axelor.contact.db.Contact",
    "fields": [{
      "name": "firstName",
      "type": "STRING",
      "required": true
    }, {
      "name": "lastName",
      "type": "STRING"
    }, "..."]
  }
}
```

%% https://docs.axelor.com/adk/8.2/dev-guide/web-services/rest.html

# REST Services

The REST like services for common search, create, read, update, delete operations.

## Find records

The web service is accessible with following url pattern:

  GET /ws/rest/:model

**Request**
```
GET /ws/rest/com.axelor.contact.db.Contact?offset=0&limit=10 HTTP/1.1
Accept: application/json
```

**Response:**
```json
{
  "status": 0,
  "offset": 0,
  "total": 120,
  "data": [{
    "id": 1,
    "fullName": "John Smith",
    "email": "j.smith@gmail.com",
    "version": 1
  }, {
    "id": 9,
    "fullName": "Tom Boy",
    "email": "tom.boy@gmail.com",
    "version": 0
  }, "..."]
}
```

## Read a record

The web service is accessible with following url pattern:

  GET /ws/rest/:model/:id

**Request**
```
GET /ws/rest/com.axelor.contact.db.Contact/1 HTTP/1.1
Accept: application/json
```

**Response:**
```json
{
  "status": 0,
  "data": [{
    "id": 1,
    "version": 0,
    "fullName": "John Smith",
    "firstName": "John",
    "..."
  }]
}
```

## Create a record

The web service is accessible with following url pattern:

  PUT /ws/rest/:model

**Request**
```
PUT /ws/rest/com.axelor.contact.db.Contact HTTP/1.1
Accept: application/json
Content-Type: application/json
```

```json
{
  "data": {
    "firstName": "John",
    "lastName": "Smith",
    "email": "j.smith@gmail.com",
    "..."
  }
}
```

**Response:**
```json
{
  "status": 0,
  "data": [{
    "id": 1,
    "version": 0,
    "fullName": "John Smith",
    "firstName": "John",
    "..."
  }]
}
```

## Update a record

The web service is accessible with following url pattern:

  POST /ws/rest/:model/:id

**Request**
```
POST /ws/rest/com.axelor.contact.db.Contact/1 HTTP/1.1
Accept: application/json
Content-Type: application/json
```

```json
{
  "data": {
    "id": 1,
    "version": 1,
    "firstName": "John",
    "lastName": "SMITH"
    "..."
  }
}
```

**Response:**
```json
{
  "status": 0,
  "data": [{
    "id": 1,
    "version": 2,
    "fullName": "John SMITH",
    "firstName": "John",
    "lastName": "SMITH",
    "..."
  }]
}
```

Version number is used in order to ensure non-conflicting modifications of the record, and thus must be specified.

## Delete a record

The web service is accessible with following url pattern:

  DELETE /ws/rest/:model/:id

**Request**
```
DELETE /ws/rest/com.axelor.contact.db.Contact/1 HTTP/1.1
Accept: application/json
```

**Response:**
```json
{
  "status": 0,
  "data": [1]
}
```

The `data` is an array with id of deleted record as only element.

%% https://docs.axelor.com/adk/8.2/tutorial/index.html

# Quick Tutorial

In this tutorial we will learn how to create a simple Axelor application
step by step.

Step 1: Create a Project::
  Describes how to create a new application project
Step 2: Create a Module::
  Describes how to create application module
Step 3: Define Models::
  Describes how to define domain models
Step 4: Define Views::
  Describes how to define object views
Step 5: Define Actions::
  Describes how to define actions
Step 6: Configuration::
  Describes how to configure the app
Step 7: Start the Server::
  Describes how to start the application using embedded server

%% https://docs.axelor.com/adk/8.2/tutorial/step1.html

# Step 1: Create a Project

The Axelor Open Platform uses Gradle to manage application project and it's
modules.

## Directory structure

The directory structure of a typical Axelor Open Platform application
project is something like this:

**Directory Structure**
```text
axelor-demo
└── src
│   └── main
│       ├── java
│       └── resources
│           ├── axelor-config.properties
│           └── META-INF
│               └── persistence.xml
├── gradle
│   └── wrapper
│       ├── gradle-wrapper.jar
│       └── gradle-wrapper.properties
├── modules
├── gradlew
├── gradlew.bat
├── settings.gradle
└── build.gradle
```
(1) The application config file
(2) The minimal persistence xml file to confirm JPA requirement
(3) The directory to keep gradle wrapper files
(4) The directory to keep module projects
(5) The shell and batch scripts to execute the build with wrapper
(6) The gradle settings script
(7) The gradle build script

## Create build.gradle

Create the application build script like this:

.build.gradle
```gradle
plugins {
  id 'com.axelor.app' //
}

axelor { //
  title = 'Axelor DEMO'
}

allprojects {

  group = 'com.axelor'
  version = '1.0.0'

  java {
    toolchain {
      languageVersion = JavaLanguageVersion.of(21) //
    }
  }

  afterEvaluate {
    test {
      useJUnitPlatform() //
      beforeTest { descriptor ->
        logger.lifecycle('Running: ' + descriptor)
      }
    }
  }
}

dependencies {
  // add dependencies
}
```
(1) Use axelor application plugin
(2) The application project config
(3) Use Java 21
(4) Use JUnit5 for unit testing

The `com.axelor.app` gradle plugin defines an extension point `axelor` where
we can define various properties.

- title - display title for the application
- description - a short description about the application

## Create settings.gradle

Create the `settings.gradle` like this:

.settings.gradle
```gradle
pluginManagement {
  repositories {
    mavenCentral()
  }
  plugins {
    id 'com.axelor.app' version '8.0.+'
  }
}

dependencyResolutionManagement {
  repositories {
    mavenCentral()
    ivy {
      name = "Node.js"
      setUrl("https://nodejs.org/dist/")
      patternLayout {
        artifact("v[revision]/[artifact](-v[revision]-[classifier]).[ext]")
      }
      metadataSources {
        artifact()
      }
      content {
        includeModule("org.nodejs", "node")
      }
    }
  }
}

rootProject.name = 'axelor-demo'
```
(1) The axelor app gradle plugin version
(2) Use maven central
(3) The Node.js repository

The `include "modules:axelor-contact"` line tells gradle to include the module
`axelor-contact` in current build cycle. It is required to list all the modules
in `settings.gradle` file.

To check whether application project is configured properly, issue the following
command:

```sh
$ gradle build
```

The build process should finish without any error.

## Generate Gradle wrapper

The recommended way to execute gradle build is with the help of Gradle Wrapper.
Run the following command from terminal to generate wrapper:

```sh
$ gradle wrapper
```

Now onward, you can use either @gradlew@ shell script or @gradlew.bat@ batch script to execute build. Like:

```sh
$ ./gradlew build
```

## Create config files

We also need to create following configuration files:

1. `src/main/resources/axelor-config.properties` - the application config file
1. `src/main/resources/META-INF/persistence.xml` - the jpa configuration file

Please follow the app configuration guide for more details.

%% https://docs.axelor.com/adk/8.2/tutorial/step2.html

# Step 2: Create a Module

We have created the application project successfully in previous step.
Now the real functionalities should be added by creating modules.

## Create a module

A module is again a gradle sub project. Typically created inside `modules` directory.
However, you can use any directory structure. See gradle multi-project builds
documentation for more details.

In this section, we will see how to create a simple `axelor-contact` module.
This demo module defines some objects for managing contacts.

Create a new directory `modules/axelor-contact` inside application project and create module
build script like this:

.modules/axelor-contact/build.gradle
```gradle
plugins {
  id 'com.axelor.app' //
}

axelor { //
  title = 'Axelor Contact'
}
```
(1) The gradle plugin for module project
(2) The module project configuration

That's it. You have successfully created your first module.

Let's check the `build.gradle` script:

The `com.axelor.app` plugin defines an extension point `axelor` where we
can define various properties.

- title - display title for the module
- description - a short description about the module

## Update application project

Now as we have the module ready, we have to utilize it in the build process.
So we have to include the module to the `settings.gradle` of the application
project.

.settings.gradle
```gradle
// Include modules
include "modules:axelor-contact"
```

And the application is using this module, so the `build.gradle` has to be
updated like this:

.build.gradle
```gradle
...
dependencies {
  compile project(':modules:axelor-contact')
}
```

Now check whether the project is configured properly, build it again:

```sh
$ ./gradlew build
```

The build should complete without any error.

## What's next?

Still we have only created bare module and it doesn't provide any functionalities yet.
In the next step, we'll see how to add domain entities.

%% https://docs.axelor.com/adk/8.2/tutorial/step3.html

# Step 3: Define Models

Now we have created the application project and a module, it's time to add some
functionality to it. In this chapter, we'll see how to add new domain models
(data entities).

## Define a domain entity

The Axelor Open Platform uses xml definitions to define the data models. The code
generator than generates JPA compatible Java POJO classes with some additional
helper methods and meta data used by the framework for UI purpose.

Let's create some address book objects:

TIP: We can define multiple models in single xml file but it's recommended to
create separate xml file for each model, this allows the build system to
re-generate code for only modified files.

.axelor-contact/src/main/resources/domains/Title.xml
```xml
<?xml version="1.0" encoding="UTF-8"?>
<domain-models xmlns="http://axelor.com/xml/ns/domain-models"
  xmlns:xsi="http://www.w3.org/2001/XMLSchema-instance"
  xsi:schemaLocation="http://axelor.com/xml/ns/domain-models
  https://axelor.com/xml/ns/domain-models/domain-models_8.2.xsd">

  <module name="contact" package="com.axelor.contact.db"/>

  <entity name="Title">
    <string name="code" required="true" unique="true" min="2" />
    <string name="name" required="true" unique="true" min="2" />
  </entity>

</domain-models>
```

.axelor-contact/src/main/resources/domains/Address.xml
```xml
<?xml version="1.0" encoding="UTF-8"?>
<domain-models xmlns="http://axelor.com/xml/ns/domain-models"
  xmlns:xsi="http://www.w3.org/2001/XMLSchema-instance"
  xsi:schemaLocation="http://axelor.com/xml/ns/domain-models
  https://axelor.com/xml/ns/domain-models/domain-models_8.2.xsd">

  <module name="contact" package="com.axelor.contact.db" />

  <entity name="Address">
    <many-to-one name="contact" ref="Contact" required="true" />
    <string name="street" required="true" max="255" />
    <string name="area" max="255" />
    <string name="city" />
    <string name="zip" />
    <string name="state" />
    <string name="country" />
  </entity>

</domain-models>
```

.axelor-contact/src/main/resources/domains/Contact.xml
```xml
<?xml version="1.0" encoding="UTF-8"?>
<domain-models xmlns="http://axelor.com/xml/ns/domain-models"
  xmlns:xsi="http://www.w3.org/2001/XMLSchema-instance"
  xsi:schemaLocation="http://axelor.com/xml/ns/domain-models
  https://axelor.com/xml/ns/domain-models/domain-models_8.2.xsd">

  <module name="contact" package="com.axelor.contact.db"/>

  <entity name="Contact">
    <many-to-one name="title" ref="Title"/>
    <string name="firstName" required="true" />
    <string name="lastName" required="true" />

    <string name="fullName" namecolumn="true" search="firstName,lastName">
    <![CDATA[
    if (firstName == null && lastName == null) {
        return null;
    }
    if (title == null) {
        return firstName + " " + lastName;
    }
    return title.getName() + " " + firstName + " " + lastName;
    ]]></string>

    <date name="dateOfBirth" />

    <string name="email" required="true" unique="true" max="100" />
    <string name="phone" max="20" massUpdate="true" />
    <string name="notes" title="About me" large="true" />

    <one-to-many name="addresses" ref="Address" mappedBy="contact" />

    <finder-method name="findByName" using="fullName" />
    <finder-method name="findByEmail" using="email" />
  </entity>
</domain-models>
```
(1) define a many-to-one field `title`
(2) define a string field `firstName`
(3) define a calculated string field `fullName`
(4) define a one-to-many field `addresses`
(5) define a custom finder method `findByName`

A domain model is defined using `<entity>` tag, it supports some attributes.

- `cacheable` - whether to make this entity cacheable
- `repository=[none|default|abstract]` - how to generate repository class

And we define model fields as the child nodes. Following fields are supported:

- Field type: Description

- string: String type field
- integer: Integer type field
- long: Long type field
- decimal: Decimal type field (BigDecimal)
- boolean: Boolean type field
- date: Date type field (uses LocalDate)
- time: Time type field (uses LocalTime)
- datetime: DateTime type field (uses LocalDateTime)
- enum: Enumeration type field
- binary: Binary type field
- many-to-one: The ManyToOne field
- one-to-many: The OneToMany field
- many-to-many: The ManyToMany field
- one-to-one: The OneToOne field

Each field type supports some attributes. Here are few of them:

- Attribute: Description

- name: name of the field
- title: display name of the field (used by UI layer)
- help: help string (used by UI layer)
- column: database column name
- required: whether the field is required
- unique: whether the field is unique
- readonly: whether the field is readonly (used by UI layer)
- hidden: whether the field is hidden (used by UI layer)
- min: minimum size of data (depends on field type)
- max: maximum size of data (depends on field type)
- index: whether to generate index on this field
- transient: whether the field is transient
- initParam: whether the field can be used for a contructor
- equalsInclude: whether the field is included in equality test
- massUpdate: whether to allow mass update on this field
- formula: sql formula if this is a formula field
- ref: referenced object (relational fields)
- mappedBy: used with bi-directional relation fields to name the reverse field
- orphanRemoval: whether to remove orphaned records if parent record is deleted
- large: whether the string field should use large type (text or clob)

The code generator also generates a repository class per model. The repository
class provides methods for CRUD operations and some finder methods.

The code generator can be invoked with following command.

```sh
$ ./gradlew generateCode
```

However, the build task or any other tasks that requires compiled classes automatically
invokes the `generateCode` task.

For more details and advanced features on the object definition, please see
the Developer Guide.

## What's Next?

In this chapter we have seen how to create domain models. In the next chapter
we will see how to define views for the model entities.

%% https://docs.axelor.com/adk/8.2/tutorial/step4.html

# Step 4: Define Views

Now we have some models defined, it's time to define views for them.

## Define views

The Axelor Open Platform uses xml definition to define the views. In this section,
we'll see how to create `grid` and `form` views for the `Contact` model:

.axelor-contact/src/main/resources/views/Contact.xml
```xml
<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<object-views xmlns="http://axelor.com/xml/ns/object-views"
  xmlns:xsi="http://www.w3.org/2001/XMLSchema-instance"
  xsi:schemaLocation="http://axelor.com/xml/ns/object-views
  https://axelor.com/xml/ns/object-views/object-views_8.2.xsd">

  <grid name="contact-grid"
        title="Contacts"
        model="com.axelor.contact.db.Contact">
    <field name="fullName" />
    <field name="email" />
    <field name="phone" />
    <field name="dateOfBirth" />
  </grid>

  <form name="contact-form"
        title="Contact"
        model="com.axelor.contact.db.Contact">
    <panel name="overviewPanel" title="Overview">
      <field name="fullName" readonly="false">
        <editor>
          <field name="title" colSpan="3"/>
          <field name="firstName" colSpan="4"/>
          <field name="lastName" colSpan="5"/>
        </editor>
      </field>
      <field name="dateOfBirth" />
      <field name="email">
        <viewer><![CDATA[
          <>
            <a href={`mailto:${email}`}>{email}</a>
          </>
        ]]></viewer>
      </field>
      <field name="phone">
        <viewer><![CDATA[
          <>
            <a href={`tel:${phone}`}>{phone}</a>
          </>
        ]]></viewer>
      </field>
    </panel>
    <panel name="aboutMePanel" title="About me">
        <field name="notes" showTitle="false" colSpan="12"/>
    </panel>
    <panel-related name="addressesPanel
                   field="addresses"
                   form-view="address-form-popup">
        <field name="street"/>
        <field name="area"/>
        <field name="city"/>
        <field name="state"/>
        <field name="zip"/>
        <field name="country"/>
    </panel-related>
    <panel name="sidePanel" sidebar="true">
      <field name="createdOn"/>
      <field name="createdBy"/>
      <field name="updatedOn"/>
      <field name="updatedBy"/>
    </panel>
  </form>

  <form name="address-form-popup"
        title="Address"
        model="com.axelor.contact.db.Address">
    <panel title="Overview">
      <field name="street" />
      <field name="area" />
      <field name="city" />
      <field name="zip" />
      <field name="state" />
      <field name="country" />
    </panel>
  </form>

</object-views>
```
(1) The grid view with the give fields are grid columns
(2) The form view is used to view/edit a record
(3) The panel that can be used to group relevant fields
(4) The editor can be used to define custom editor for the field
(5) The viewer can be used to define custom template to display field value
(6) The panel-related can be used to show o2m/m2m fields
(7) The form view to edit the address in popup
(8) The panel to show in the right sidebar

Views are generally mapped to some domain object, here the `grid` and `form`
view are defined for the `Contact` object.

The view definition is minimal and you only have to define layout of fields.
The fields defined in the view binds to the object fields, if a corresponding
field doesn't exist in the object it's considered as dummy field and values
from dummy fields has to be handled manually.

Let's see these views in some more details:

## Grid  view

The grid view is used to show the record list. Grid view has following properties:

- `name` - unique name of the view
- `model` - fully qualified model name
- `editable` - whether the grid is editable
- `orderBy` - order by the given field

An `editable` grid allows to update records inline. This can be used for quick
data updates.

Grid view has some advanced features, like grouping, row/cell highlight, buttons etc.

## Form View

The form view is used to show/edit a single record. This is the most important
view for an object and provide rich set of widgets.

Form view has the following properties:

- `name` - unique name of the view
- `model` - fully qualified model name
- `editable` - whether the form is editable
- `onNew` - action to execute when creating new record
- `onLoad` - action to execute when loading a record
- `onSave` - action to execute when saving the record

The form uses responsive layout that adjusts according to the available screen size.
The form is divided into 12 columns. The first 8 columns are used to place the normal
`panel` and `panel-related` panels and the rest 4 columns are used to place the
`sidebar` panels. If sidebar panels are not provided the normal panels will occupy
all the 12 columns.

Let's see each type of panel.

- `panel` - panel with 12 columns, generally used to put simple fields
- `panel-related` - a panel to put o2m/m2m fields
- `panel-tabs` - holds another panels which are shown as notebook tabs
- `panel-include` - include another panel form
- `panel-dashlet` - dashlet panel can be used to embed another views

The `panel` can use following widgets:

- `field` - binds a model field, automatically selects appropriate widget
- `spacer` - can be used to skip a cell
- `label` - can be used to set a static label
- `button` - a button widget that executes some action
- `button-group` - group of buttons
- `panel` - nested panel to fine tune the layout, with `stacked="true"` the contents
   can be stacked vertically (useful when showing widgets using `showIf/hideIf` expressions or by other means)

The field has few properties, but most common of them are:

- `name` - name of the widget
- `hidden` - whether the widget is hidden
- `readonly` - whether the widget is readonly
- `required` - whether the field is required

Form view also supports some advanced features like dynamic expressions.
See the Developer Guide for more details.

## Update views

If you change the view xml file, you have to re-import the views in database. Use the button:[Restore All...]
on View Management > All Views to re-import all the views.

CAUTION: All the changes applied directly to views in the database (through web ui) will be lost

## What's Next?

In this chapter we seen how to define views. In the next chapter
we will see how to create actions and menu items.

%% https://docs.axelor.com/adk/8.2/tutorial/step5.html

# Step 5: Define Actions

Now the view have to be made available to the UI. This is done using menus.

## Define menus

The application menu is also defined using xml definition. A menu item when
clicked executes an action. The actions again have to be defined using xml.

The Axelor Open Platform supports several action types. The `action-view` can be
used to define menu actions.

Let's create an action and a menu item for the Contact object:

.axelor-contact/src/main/resources/views/Menu.xml
```xml
<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<object-views xmlns="http://axelor.com/xml/ns/object-views"
  xmlns:xsi="http://www.w3.org/2001/XMLSchema-instance"
  xsi:schemaLocation="http://axelor.com/xml/ns/object-views
  https://axelor.com/xml/ns/object-views/object-views_8.2.xsd">

  <menuitem name="menu-contact-book"
            title="Address Book" />

  <menuitem name="menu-contact-friends"
            parent="menu-contact-book"
            title="All Contact"
            action="contact.all"/> <2> <3>

  <action-view name="contact.all"
               title="Contacts"
               model="com.axelor.contact.db.Contact">
    <view type="grid" name="contact-grid"/>
    <view type="form" name="contact-form"/>
  </action-view>

</object-views>
```
(1) define a top-level menu with no parent
(2) define a child menu item with parent
(3) the display text of the menu item
(4) the action (of type action-view) to execute
(5) define an `action-view` for the given object
(6) use the `contact-grid` view defined for the `grid` view
(7) use the `contact-form` view defined for the `form` view

For more information on `action-view` see the Developer Guide.

## What's Next?

In this chapter we seen how to define menus. In the next chapter we will see how to
configure the application properties like database connection etc.

%% https://docs.axelor.com/adk/8.2/tutorial/step6.html

# Step 6: Configuration

At this stage, our first application is now ready. However, before we run the application, we have
to provide some configuration details like database connection etc.

Open the `src/main/resources/axelor-config.properties` file and set the database
configuration as described bellow.

.src/main/resources/axelor-config.properties
```properties
# Database settings
# ~~~~~
db.default.ddl = update
db.default.url = jdbc:postgresql://localhost:5432/axelor-demo
db.default.user = user
db.default.password = secret
```
(1) use the database `axelor-demo`
(2) the postgresql user
(3) the postgresql user's password

TIP: You can also provide external config file with `-Daxelor.config=/path/to/dev.properties`

TIP: You can also provide config value with system properties `-Daxelor.config.db.default.password=secret`

Create the database using the postgresql's `createdb` utility:

```sh
$ createdb axelor-demo
```

The `axelor-config.properties` has few more settings that you can adjust if you wish.

## What's Next?

In this chapter we seen how to provide application configure. In the
next chapter we will see how to run the application and access
the web frontend.

%% https://docs.axelor.com/adk/8.2/tutorial/step7.html

# Step 7: Start the Server

Now it's time to test the application. The application can be tested either by
creating a war package and deploying on a tomcat server or by using the embedded
tomcat server.

## Run the application

Run the following command in the terminal to run the application :

```sh
  $ ./gradlew --no-daemon run
```

More details here

## What's Next?

Congratulations! You have learned how to create simple axelor application.
Follow the Developer Guide for more detailed documentation.

%% https://docs.axelor.com/adk/8.2/getting-started/closing.html

# What's Next?

Follow the Tutorial to create your first application using the Axelor Open Platform.

For more detailed documentation, check the Developer Guide.

## Links

- http://axelor.com
- https://github.com/axelor/axelor-open-platform/releases
- https://github.com/axelor/axelor-open-platform

%% https://docs.axelor.com/adk/8.2/getting-started/eclipse.html

# Eclipse

The application project can be imported in eclipse as buildship project.

From the eclipse, import the project using Import... > Gradle > Existing Gradle Project

- repeat `./gradlew generateCode` whenever you add/change any domain model definitions
- repeat `./gradlew copyWebapp` if you run gradle clean task or delete build directory

The application project is configured to be eclipse webtool compatible.
Create a tomcat 10.1 server, add the `open-platform-demo` module and run the server.

%% https://docs.axelor.com/adk/8.2/getting-started/idea.html

# IntelliJ IDEA

The application project can be imported in IntelliJ IDEA as gradle project.

From the startup dialog, click on Import Project and select the project directory. From next dialog,
select Import project from external model and select Gradle. From next dialog, click on finish button.

- repeat `./gradlew generateCode` whenever you add/change any domain model definitions
- repeat `./gradlew copyWebapp` if you run gradle clean task or delete build directory

%% https://docs.axelor.com/adk/8.2/getting-started/index.html

# Introduction

The Axelor Open Platform is a business application development framework for Java.

This document provides details on quickly getting started with the Axelor Open Platform,
running a demo application, etc. For more detailed documentation please see
the Developer Guide.

In this guide, you will see:

Installation::
  Describes how to install prerequisites to get started with Axelor Open Platform.
Eclipse::
  Describes how to configure Eclipse IDE.
IntelliJ IDEA::
  Describes how to configure IntelliJ IDEA.
VSCode::
  Describes how to configure VSCode.

%% https://docs.axelor.com/adk/8.2/getting-started/install.html

# Installation

In this chapter we will see how to prepare the development environment on Linux and Windows
operating systems for working with Axelor Open Platform sources.

## Prerequisite

- OpenJDK 21
- PostgreSQL 12.0 or later
- Your favourite IDE
  ** Eclipse 2021-06 or later
  ** Intellij IDEA 2021.2 or later

## OpenJDK

On Linux/MacOS, install OpenJDK 21 and make sure JDK command line tools are in your path.
If you use distribution provided OpenJDK, they are already available in `PATH` otherwise do this:

```sh
$ export JAVA_HOME=/path/to/jdk
$ export PATH=$JAVA_HOME/bin:$PATH
```

On Windows, the JDK installer generally configures `PATH` environment.
However, you can do following to setup `PATH` manually.

```batch
$ set JAVA_HOME=\path\to\jdk
$ set PATH=%JAVA_HOME%\bin;%PATH%
```

To ensure, JDK is installed properly, try this command from console:

```sh
$ javac -version
```

NOTE: See the list of well known JDK distributions.

## PostgreSQL

See PostgreSQL download page for more detailed information about installation process.

You may also require to configure postgresql server to allow
password authentication.

**Example pg_hba.conf**
```apache
# TYPE  DATABASE        USER            ADDRESS                 METHOD

# "local" is for Unix domain socket connections only
local   all             all                                     trust
# IPv4 local connections:
host    all             all             127.0.0.1/32            md5
# IPv6 local connections:
host    all             all             ::1/128                 md5
```

%% https://docs.axelor.com/adk/8.2/getting-started/vscode.html

# VSCode

The application project can be imported in VSCode as Java project.

From the vscode, open the project folder using Open Folder.

## Debug

Run the following task to generate a `Run` launcher:

```shell
./gradlew generateLauncher
```

This will generate `.vscode/launch.json`.
Switch to "Run and Debug" CTRL+SHIFT+D panel
and debug with the `Run` task.

Whenever the sources are changed, re-run following task:

```shell
./gradlew classes
```

This task will re-compile updated classes and the debugger
will try to hot reload the changes.

- repeat `./gradlew generateCode` whenever you add/change any domain model definitions
- repeat `./gradlew generateLauncher` if you run gradle clean task or delete build directory
