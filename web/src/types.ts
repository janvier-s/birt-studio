import type { ChatRef } from './lib/chat-refs';
import type { ConnectionProblem } from './lib/connection-problem';
import type { ChatFile } from './lib/chat-files';
import type { TurnStep } from './lib/turn-work';

export interface DataSetColumn {
  name: string;
  dataType: string;
  displayName?: string | null;
  isComputed?: boolean;
  expression?: string | null;
}

export interface BoundColumnInfo {
  name: string;
  displayName?: string | null;
  dataType?: string | null;
  expression?: string | null;
  /** Field of the binding that holds `expression`: its argument for an aggregation */
  expressionField?: string;
  aggregateFunction?: string | null;
  /** Of joined texts; null when it is a formula or not set */
  separator?: string | null;
  /** Of a rank */
  ascending?: boolean | null;
  aggregateOn?: string | null;
  filterExpr?: string | null;
}

export interface TableGroupInfo {
  id: number;
  name: string;
  keyExpr?: string | null;
  sortDirection?: string | null;
  interval?: string | null;
  intervalRange?: number | null;
  pageBreakBefore?: string | null;
  pageBreakAfter?: string | null;
  repeatHeader?: boolean;
  hasHeader?: boolean;
  hasFooter?: boolean;
}

export interface SortKeyInfo {
  key: string;
  direction?: string | null;
}

export interface FilterCondInfo {
  expr: string;
  operator: string;
  value1?: string | null;
  value2?: string | null;
}

/** A column that a data set computes after its query */
export interface ComputedColumnInfo {
  name: string;
  dataType: string;
  expression?: string | null;
  aggregateFunction?: string | null;
  aggregateOn?: string | null;
  filterExpression?: string | null;
}

/** Read everywhere as vars["name"] */
export interface PageVariable {
  id: number;
  name: string;
  type: 'page' | 'report';
  value?: string | null;
}

export interface DatabaseTable {
  schema: string | null;
  name: string;
  type: 'TABLE' | 'VIEW';
  /** Missing until the table is opened, in a big database */
  columns?: { name: string; typeName: string; nullable: boolean; primaryKey: boolean }[];
}

export interface DatabaseSchema {
  ok: true;
  productName: string;
  schemas: string[];
  defaultSchema: string | null;
  /** The sign around a name, '' for none */
  quote: string;
  nameCase: 'upper' | 'lower' | 'mixed';
  truncated: boolean;
  tables: DatabaseTable[];
}

export interface DataPreviewResult {
  ok: boolean;
  mode: 'live' | 'mock';
  ddlBlocked?: boolean;
  code?: string | null;
  error?: string | null;
  warning?: string | null;
  warnings?: string[];
  fallbackReason?: string | null;
  columns: { name: string; dataType: string; displayName?: string | null }[];
  rows: (Record<string, unknown> | unknown[])[];
  rowCount?: number;
  elapsedMs?: number;
  /** Result of `expression` on the first row, when one was sent */
  value?: unknown;
}

export interface CreateDataSourcePayload {
  kind: 'jdbc' | 'flatfile' | 'xml' | 'script';
  name: string;
  odaDriverClass?: string;
  odaURL?: string;
  odaUser?: string;
  odaPassword?: string;
  homeFolder?: string;
  xmlFile?: string;
}

export type ConnectionLogin = Pick<CreateDataSourcePayload, 'odaDriverClass' | 'odaURL' | 'odaUser' | 'odaPassword'>;
export type ConnectionAnswer = { connected: true; database: string } | { connected: false; code: ConnectionProblem; detail: string };

export interface CreateDataSetPayload {
  kind: 'oda' | 'script';
  name: string;
  dataSource: string;
  queryText?: string;
  columns?: { name: string; dataType: string; displayName?: string }[];
}

/** Changes an existing data set. `columns` is left out for a query whose columns must be read again. */
export interface UpdateDataSetPayload {
  name: string;
  dataSource: string;
  queryText?: string;
  columns?: { name: string; dataType: string; displayName?: string }[];
}

export interface ParameterChoice {
  value: string;
  label: string;
}

/** The answer to a parameter. Several answers are a list */
export type ParamValue = string | string[];

export interface PreviewDataSetPayload {
  mode?: 'auto' | 'live' | 'mock';
  maxRows?: number;
  allowDdl?: boolean;
  params?: Record<string, ParamValue>;
  expression?: string;
  elementId?: number;
  property?: string;
}

export interface BindTableColumnPayload {
  columnName: string;
  bindingName?: string;
  displayName?: string;
  dataType?: string;
  expression?: string;
  dataSetName?: string;
  targetCellId?: number;
  /** A list has parts instead of cells: the list or one of its groups, and the part */
  targetParentId?: number;
  targetSlotName?: string;
  createHeaderLabel?: boolean;
  /** Show the total at the end of the table or of its group, with `totalLabel` on its left */
  showTotal?: boolean;
  totalLabel?: string;
  aggregateFunction?: string;
  separator?: string;
  ascending?: boolean;
  aggregateOn?: string;
  filterExpr?: string;
}

export interface ManageTableGroupPayload {
  action: 'add' | 'update' | 'remove';
  groupId?: number;
  name?: string;
  keyExpr?: string | ExpressionEdit;
  sortDirection?: 'asc' | 'desc';
  addHeaderRow?: boolean;
  addFooterRow?: boolean;
  pageBreakBefore?: string;
  pageBreakAfter?: string;
  repeatHeader?: boolean;
}

export interface DraggedColumnData {
  dataSetName: string;
  columnName: string;
  displayName: string;
  dataType: string;
}

export interface ElementSlot {
  slotId: number;
  name: string;
  displayName: string;
  children: ElementNode[];
}

export interface ElementNode {
  id: number;
  type: string;
  displayType?: string;
  name?: string | null;
  comments?: string | null;
  displayLabel?: string | null;
  supportsRomName?: boolean;
  text?: string | null;
  contentType?: string | null;
  resultSetColumn?: string | null;
  imageName?: string | null;
  uri?: string | null;
  source?: string | null;
  hasPreviewImage?: boolean;
  autoTextType?: string | null;
  colSpan?: number;
  rowSpan?: number;
  column?: number;
  width?: string | null;
  height?: string | null;
  repeat?: number;
  dataType?: string | null;
  promptText?: string | null;
  /** A parameter inside a group of the BIRT */
  group?: { id: number; name: string; label: string; cascading: boolean };
  defaultValue?: string | null;
  isRequired?: boolean;
  /** Values of a parameter with a fixed list */
  choices?: ParameterChoice[];
  /** A list read by a query. A null column is a formula written by hand */
  list?: { dataSet: string; valueColumn: string | null; labelColumn?: string | null };
  /** The parameter answered before this one, when its list depends on it */
  after?: string;
  /** Several answers at once */
  multiple?: boolean;
  defaultValues?: string[];
  /** The program that runs the BIRT gives the value */
  notAsked?: boolean;
  /** A password: its value is not shown */
  concealed?: boolean;
  dataSource?: string | null;
  queryText?: string | null;
  extensionId?: string | null;
  odaDriverClass?: string | null;
  odaURL?: string | null;
  odaUser?: string | null;
  hasPropertyBindings?: boolean;
  columns?: DataSetColumn[];
  hasBeforeOpenScript?: boolean;
  /** Code in any script event. Missing from an older daemon */
  hasScript?: boolean;
  hasDdlStatements?: boolean;
  computedColumns?: ComputedColumnInfo[];
  /** Of a data set. Those of a table are `filterConds` */
  filters?: FilterCondInfo[];
  /** How many values the query waits for (its "?"), and how many nothing gives yet */
  inputCount?: number;
  missingInputs?: number;
  /** The parameters that fill a "?" of the query */
  inputParameters?: string[];
  boundDataColumns?: BoundColumnInfo[];
  tableGroups?: TableGroupInfo[];
  sortKeys?: SortKeyInfo[];
  filterConds?: FilterCondInfo[];
  pageType?: string | null;
  orientation?: string | null;
  topMargin?: string | null;
  bottomMargin?: string | null;
  leftMargin?: string | null;
  rightMargin?: string | null;
  extensionName?: string | null;
  hasVisibility?: boolean;
  visibilitySummary?: string;
  /** Never shown: "No Display", or a rule that is always true */
  hidden?: boolean;
  bindingHint?: string;
  /** Part of a crosstab: it can be selected and edited, not moved or copied */
  fixed?: boolean;
  dataSet?: string | null;
  styleName?: string | null;
  style?: Record<string, string>;
  slots?: ElementSlot[];
}

export interface ReportSnapshot {
  revision: string;
  path: string;
  fileName: string;
  id: number;
  title?: string | null;
  units?: string | null;
  needsSave?: boolean;
  trusted?: boolean;
  /** The file on disk has XML comments: BIRT does not keep them, the next save removes them */
  hadXmlComments?: boolean;
  canUndo: boolean;
  canRedo: boolean;
  undoLabel?: string | null;
  redoLabel?: string | null;
  masterPages: ElementNode[];
  body: ElementNode[];
  dataSources: ElementNode[];
  dataSets: ElementNode[];
  parameters: ElementNode[];
  pageVariables?: PageVariable[];
  styles: ElementNode[];
  /** The styles of the linked CSS files: they apply, but are changed in their file */
  cssStyles?: { name: string; file: string }[];
  cubes: ElementNode[];
  /** Made for Axelor, as far as its XML says */
  isAxelor?: boolean;
  /** The logins an Axelor report must not contain: their place, never their value */
  axelorLogins?: { place: string; elementId: number }[];
  xml: string;
}

export type Severity = 'error' | 'warning' | 'info';

/** One thing to correct before delivery, found by the daemon */
export interface DiagnosticFinding {
  id: string;
  severity: Severity;
  category: string;
  elementId?: number;
  elementName?: string;
  messageFr: string;
  messageEn: string;
  fixPromptFr: string;
  fixPromptEn: string;
}

export interface Diagnostics {
  isAxelor: boolean;
  counts: Record<Severity, number>;
  findings: DiagnosticFinding[];
}

export interface RomChoice {
  name: string;
  label: string;
}

export interface RomStructMember {
  name: string;
  displayName: string;
  type: string;
  choices?: string[];
}

/** Where a look setting comes from. `over`: what the value of the element itself replaces */
export interface ValueOrigin {
  from: 'own' | 'style' | 'by_name' | 'parent' | 'column' | 'container' | 'default';
  name?: string;
  type?: string;
  id?: number;
  value?: string;
  over?: ValueOrigin;
}

export interface RomProperty {
  name: string;
  displayName: string;
  type: string;
  typeCode: number;
  isStyle: boolean;
  isList: boolean;
  isReadOnly: boolean;
  allowExpression: boolean;
  isLocal: boolean;
  isSet: boolean;
  group: string;
  origin?: ValueOrigin;
  defaultValue?: string | null;
  choices?: RomChoice[];
  units?: string[];
  structName?: string;
  /** False when only BIRT's own tools can fill this property */
  canAdd?: boolean;
  structMembers?: RomStructMember[];
  value: unknown;
  localValue?: string | null;
}

export interface ElementInspector {
  id: number;
  type: string;
  displayType?: string;
  name?: string | null;
  comments?: string | null;
  displayLabel?: string | null;
  supportsRomName?: boolean;
  properties: RomProperty[];
  scripts: RomProperty[];
  slots: { slotId: number; name: string; displayName: string }[];
}

export type ExpressionType = 'javascript' | 'constant';

/** One thing the expression can use: `insert` is the code to write. */
export interface ExpressionItem {
  name: string;
  displayName?: string | null;
  dataType?: string | null;
  insert: string;
}

export interface ExpressionFunction {
  group: string;
  name: string;
  signature: string;
  description: string;
  insert: string;
  /** Provided by Axelor: the preview may not have it */
  axelorOnly?: boolean;
}

/** What BIRT accepts at one place of the report */
export interface ExpressionContext {
  type: ExpressionType;
  value: string | null;
  prefix: string | null;
  /** Data set whose preview gives the value on the first row */
  dataSetId: number | null;
  columns: (ExpressionItem & { origin: string })[];
  parameters: ExpressionItem[];
  variables: ExpressionItem[];
  functions: ExpressionFunction[];
}

export interface ExpressionCheck {
  valid: boolean;
  line?: number;
  column?: number;
  message?: string;
}

/** Where an expression is stored */
export interface ExpressionPlace {
  elementId: number;
  property: string;
  /** For an entry of a list: its field and its position */
  member?: string;
  index?: number;
}

/** Plain text keeps the stored type; the object form changes it */
/** An edit made in the builder. The daemon refuses it when the text is no longer `was`, or another report is open. */
export interface ExpressionEdit {
  value: string;
  /** Only when the user changed it */
  type?: ExpressionType;
  was?: string;
  report?: string;
}

export interface DesignFileEntry {
  name: string;
  path: string;
  relPath: string;
  /** When the file last changed, in milliseconds */
  modified?: number;
}

export interface ChatModelOption {
  id: string;
  label: string;
  group?: string;
  efforts?: string[];
  free?: boolean;
  /** false: this model does not read pictures */
  pictures?: boolean;
  source?: ChatSource;
}

/** OpenCode: Go subscription, free models, or the other connected providers */
export type ChatSource = 'go' | 'free' | 'api';

export interface ChatProvider {
  id: string;
  label: string;
  available: boolean;
  bin: string | null;
  defaultModel?: string;
  models: ChatModelOption[];
  efforts: string[];
  setupHint?: { fr: string; en: string };
  sources?: Record<ChatSource, { count: number; defaultModel: string; hint?: { fr: string; en: string } }>;
  /** Cannot answer inside the panel */
  terminalOnly?: boolean;
  /** Why it cannot be chosen: not proven to stay away from the files and the terminal */
  hidden?: { fr: string; en: string };
  /** Takes pictures with a message. A model can still say no */
  pictures?: boolean;
  /** Can search the web for a message (globe) */
  web?: boolean;
  /** May change BIRT Studio itself */
  appMode?: boolean;
}

export interface ChatTestResult {
  ok: boolean;
  ms?: number;
  reply?: string;
  error?: string;
  kind?: 'free-limit' | 'limit' | 'auth' | 'model' | 'terminal' | 'hidden' | 'other';
  setupHint?: { fr: string; en: string };
}

/** Counted by BIRT Studio over the last 7 days */
export interface UsageRow {
  id: string;
  label: string;
  messages: number;
  changes: number;
}

/** One limit of a subscription. `minutes`: its length, null for a month. `scope`: the models that share it, empty for all. */
export interface QuotaWindow {
  minutes: number | null;
  used: number;
  resets: number | null;
  scope: string;
}

export interface AgentQuota {
  id: string;
  label: string;
  state: 'ok' | 'none';
  plan: string;
  windows: QuotaWindow[];
  at: number;
}

export type AiLevel = 'read' | 'ask' | 'apply';

export interface AiSettings {
  reportLevel: AiLevel;
  externalLevel: AiLevel;
  appMode: boolean;
  /** Opened as an app, not from its source: there is no developer mode */
  packaged?: boolean;
  /** Where the AI works in developer mode. Absent while that mode is off */
  appFolder?: string;
  /** Added to every request */
  instructions: string;
  /** The settings file is damaged: read only until a level is chosen again */
  problem?: boolean;
}

type ApprovalTarget = { id: number; type: string; name: string } | null;
export type ApprovalKind = 'save' | 'delete' | 'sql' | 'run-script' | 'script' | 'file' | 'connection' | 'unknown' | 'web';
export type ApprovalDecision = 'allow' | 'allow-all' | 'refuse';

export interface Approval {
  id: string;
  tool: string;
  target: ApprovalTarget;
  changes: { field: string; before: string; after: string }[];
  /** What always needs an agreement */
  reasons: { kind: ApprovalKind; text: string; source?: string; computed?: boolean; force?: boolean }[];
  /** The report changed since the last question */
  again?: boolean;
}

export interface PermissionNote {
  tool: string;
  target: ApprovalTarget;
}

export interface AppChanges {
  turnId: string;
  files: { path: string; status: string; additions?: number; deletions?: number }[];
  /** What a build or an install made: not in `files` */
  generated?: { count: number; folders: string[] };
  areas: { web?: boolean; server?: boolean; daemon?: boolean };
  /** The code of the protections changed */
  permissions?: boolean;
  error?: string;
}

/** One property of an element the AI changed. No `from` or `to`: it was not, or is no longer, set */
export interface TurnProperty { name: string; part?: string; script?: boolean; from?: string; to?: string; hidden?: boolean; long?: boolean }
export interface TurnChange {
  what: 'changed' | 'added' | 'removed' | 'moved';
  id: number;
  type: string;
  name: string;
  extension?: string;
  /** Header, detail or footer, for a row or a cell */
  slot?: string;
  properties?: TurnProperty[];
  more?: number;
}
/** What an answer changed in the report (server/turn-changes.mjs) */
export interface TurnChanges {
  turnId: string;
  path: string;
  /** The name Git gives to the report before and after: they tell if it can be reverted */
  before: string;
  after: string;
  /** The user changed the report too, during the answer */
  mixed: boolean;
  items: TurnChange[];
  more: number;
  other?: boolean;
  large?: boolean;
  /** The user took it back */
  reverted?: boolean;
}

export interface ChatMessage {
  /** Questions to go on with, under a message written by BIRT Studio */
  suggestions?: string[];
  id: string;
  role: 'user' | 'assistant';
  /** Agent and model that produced this answer */
  author?: string;
  content: string;
  /** The request behind a command such as /check */
  request?: string;
  /** What the user pointed at with this message */
  refs?: ChatRef[];
  /** The files joined to it, kept by the server */
  files?: ChatFile[];
  status?: string;
  error?: string;
  errorKind?: ChatTestResult['kind'];
  turnId?: string;
  /** Who answers, for its logo */
  agent?: { id: string; label: string };
  /** While it answers: `working` from its first sign of life */
  phase?: 'starting' | 'working';
  /** The tools it used, in their order */
  steps?: TurnStep[];
  /** How long it worked, without the time the questions waited for an answer */
  ms?: number;
  reportChanges?: TurnChanges;
  /** The user stopped this answer */
  stopped?: boolean;
  /** Asked with the web on: the words searched and the pages opened */
  web?: { words: string[]; pages: string[] };
  /** The AI asks for the globe, or for the report after its search */
  webMark?: 'wanted' | 'next';
  /** What to ask next, offered under the latest answer. `act`: it changes the report, so it goes to an Act tab */
  next?: { title: string; prompt: string; act?: boolean }[];
  /** Questions waiting for a click */
  approvals?: Approval[];
  permissions?: { applied: PermissionNote[]; refused: PermissionNote[] };
  /** Set while a Developer turn has not reported its file changes yet */
  awaitingChanges?: boolean;
  changes?: AppChanges;
  rollback?: { restored: string[]; conflicts: string[] };
}

/** Undo and redo of the report, shown in the panel toolbars. */
export interface ReportHistory {
  canUndo: boolean;
  canRedo: boolean;
  undoLabel: string;
  redoLabel: string;
  onUndo: () => void;
  onRedo: () => void;
}

/** What the AI receives besides the message, for the settings */
export interface AiContext {
  parts: { id: 'rules' | 'guides' | 'wishes' | 'report'; text: string }[];
  tools: { name: string; description: string }[];
  /** Length of the definitions of the tools, in characters */
  toolsSize: number;
}
