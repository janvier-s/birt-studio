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
  defaultValue?: string | null;
  isRequired?: boolean;
  dataSource?: string | null;
  queryText?: string | null;
  pageType?: string | null;
  orientation?: string | null;
  topMargin?: string | null;
  bottomMargin?: string | null;
  leftMargin?: string | null;
  rightMargin?: string | null;
  extensionName?: string | null;
  dataSet?: string | null;
  styleName?: string | null;
  style?: Record<string, string>;
  slots?: ElementSlot[];
}

export interface ReportSnapshot {
  path: string;
  fileName: string;
  id: number;
  title?: string | null;
  units?: string | null;
  needsSave?: boolean;
  canUndo: boolean;
  canRedo: boolean;
  undoLabel?: string | null;
  redoLabel?: string | null;
  masterPages: ElementNode[];
  body: ElementNode[];
  dataSources: ElementNode[];
  dataSets: ElementNode[];
  parameters: ElementNode[];
  styles: ElementNode[];
  xml: string;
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
  defaultValue?: string | null;
  choices?: RomChoice[];
  units?: string[];
  structName?: string;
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

export interface DesignFileEntry {
  name: string;
  path: string;
  relPath: string;
}

export interface ChatModelOption {
  id: string;
  label: string;
  group?: string;
  efforts?: string[];
}

export interface ChatProvider {
  id: string;
  label: string;
  available: boolean;
  bin: string | null;
  defaultModel?: string;
  models: ChatModelOption[];
  efforts: string[];
}

export interface ChatMessage {
  id: string;
  role: 'user' | 'assistant';
  content: string;
  status?: string;
  error?: string;
}
