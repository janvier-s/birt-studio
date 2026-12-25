import type { ElementNode } from '../types';
import { shownText, translationKey } from './canvas.ts';

/** The part of the messages that names the elements */
interface Names {
  canvasTypes: Record<string, string>;
}

/** The kind of an element in the language of the interface: never the raw name BIRT gives it */
export function typeName(t: Names, type: string, extension?: string | null): string {
  if (type === 'ExtendedItem' && extension) return t.canvasTypes[extension] || extension;
  return t.canvasTypes[type] || type;
}

type Named = Pick<ElementNode, 'id' | 'type'> &
  Partial<Pick<ElementNode, 'displayLabel' | 'name' | 'text' | 'resultSetColumn' | 'dataSet' | 'extensionName' | 'bindingHint'>>;

/** The one name of an element, in the paths above the panels: its own name, or its kind and what tells it apart */
export function elementName(t: Names, node: Named): string {
  const own = node.displayLabel || node.name;
  if (own) return own;
  const kind = typeName(t, node.type, node.extensionName);
  const text = (translationKey(node) == null ? node.text : shownText(node))?.replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 30);
  const detail = node.resultSetColumn || text || node.dataSet;
  return detail ? `${kind} · ${detail}` : `${kind} #${node.id}`;
}

/** The first text, column or picture found inside, to tell a row or a cell from the next one */
export function firstContent(node: ElementNode): string {
  for (const slot of node.slots || []) {
    for (const child of slot.children) {
      const text = (translationKey(child) == null ? child.text : shownText(child))?.replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim();
      const own = child.displayLabel || text || (child.resultSetColumn && `[${child.resultSetColumn}]`) || child.imageName || firstContent(child);
      if (own) return own.slice(0, 60);
    }
  }
  return '';
}
