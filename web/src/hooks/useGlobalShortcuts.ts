import { useEffect, useRef } from 'react';
import { copiedFiles, pastePlace } from '../lib/picture-place';
import { actionFor, PAGE_ACTION } from '../lib/shortcuts';
import type { Studio } from './useStudio';

export function useGlobalShortcuts(studio: Studio) {
  const {
    selectedIds, deletable, handleDeleteMany, selectedId, report, inspector, handleDeleteElement,
    askRender, searchAll, handleSave, handleUndo, handleRedo, handleDuplicateElement, handleCopyElement,
    handleCutElement, copied, handlePasteElement, handlePictures,
  } = studio;
  /** The keys of paste were pressed: the copied element is pasted unless the clipboard holds a picture */
  const waiting = useRef(0);
  // A delayed paste belongs only to the selection that asked for it.
  useEffect(() => () => {
    window.clearTimeout(waiting.current);
    waiting.current = 0;
  }, [report, selectedId, copied]);
  useEffect(() => {
    // Let dialogs, fields, the code editor and the terminal handle their own clipboard.
    const hasOwnClipboard = (e: Event) =>
      !!document.querySelector('[role="dialog"]') ||
      [e.target, document.activeElement].some((el) => el instanceof Element && el.closest('input, textarea, select, [contenteditable="true"], .monaco-editor, .xterm'));
    const onKey = (e: KeyboardEvent) => {
      const inEditable =
        document.activeElement?.tagName === 'INPUT' ||
        document.activeElement?.tagName === 'TEXTAREA' ||
        (document.activeElement as HTMLElement)?.isContentEditable;

      if (e.defaultPrevented) return;
      const action = actionFor(e, 'visual');
      if (action === 'remove' && !inEditable && selectedIds.length > 1) {
        if (deletable.length) {
          e.preventDefault();
          void handleDeleteMany(deletable);
        }
        return;
      }
      if (action === 'remove' && !inEditable && selectedId && report && selectedId !== report.id) {
        if (inspector?.id === selectedId && !['Cell', 'Row', 'Column', 'SimpleMasterPage'].includes(inspector.type)) {
          e.preventDefault();
          handleDeleteElement(selectedId);
        }
        return;
      }

      // The code editor, the chat and the dialogs give Cmd+Enter their own meaning
      if (action === 'render') {
        if (!document.querySelector('[role="dialog"]')) {
          e.preventDefault();
          askRender();
        }
        return;
      }
      if (action === 'searchAll') {
        e.preventDefault();
        if (!document.querySelector('[role="dialog"]')) searchAll();
      } else if (action === 'save') {
        e.preventDefault();
        handleSave();
      } else if (action === 'undo') {
        if (inEditable) return;
        e.preventDefault();
        handleUndo();
      } else if (action === 'redo') {
        if (inEditable) return;
        e.preventDefault();
        handleRedo();
      } else if (action === 'duplicate' && !inEditable && selectedId && report && selectedId !== report.id) {
        e.preventDefault();
        handleDuplicateElement(selectedId);
      } else if (action === 'copy' && !hasOwnClipboard(e) && !window.getSelection()?.toString() && selectedId && report && selectedId !== report.id) {
        e.preventDefault();
        void handleCopyElement(selectedId);
      } else if (action === 'cut' && !hasOwnClipboard(e) && !window.getSelection()?.toString() && selectedId && report && selectedId !== report.id && inspector?.id === selectedId && !['Cell', 'Row', 'Column', 'SimpleMasterPage'].includes(inspector.type)) {
        e.preventDefault();
        void handleCutElement(selectedId);
      } else if (action === 'paste' && !hasOwnClipboard(e) && copied && report) {
        const paste = () => {
          window.clearTimeout(waiting.current);
          waiting.current = 0;
          if (!hasOwnClipboard(e)) void handlePasteElement(selectedId ?? report.id);
        };
        // Only the paste event may read the clipboard, and it comes only for the usual keys, left to the browser
        if ((e.metaKey || e.ctrlKey) && !e.altKey && !e.shiftKey && e.key.toLowerCase() === 'v') {
          // Some windows send no paste event outside a text field
          if (!waiting.current) waiting.current = window.setTimeout(paste, 300);
        } else {
          e.preventDefault();
          paste();
        }
      }
    };
    const onPaste = (e: ClipboardEvent) => {
      const asked = waiting.current;
      window.clearTimeout(asked);
      waiting.current = 0;
      if (e.defaultPrevented || !report || hasOwnClipboard(e)) return;
      const files = e.clipboardData ? copiedFiles(e.clipboardData) : [];
      if (files.length) {
        e.preventDefault();
        void handlePictures(files, pastePlace(report, selectedId));
      } else if (asked && copied) {
        e.preventDefault();
        void handlePasteElement(selectedId ?? report.id);
      }
    };
    // Safari and the Mac app send the paste event outside a text field only when this one is taken
    const onBeforePaste = (e: Event) => {
      if (report && !hasOwnClipboard(e)) e.preventDefault();
    };
    const onPageAction = (e: Event) => {
      const { detail } = e as CustomEvent;
      if (detail === 'save') void handleSave();
      else if (detail === 'searchAll') searchAll();
      else askRender();
    };
    window.addEventListener('keydown', onKey);
    window.addEventListener(PAGE_ACTION, onPageAction);
    window.addEventListener('paste', onPaste);
    window.addEventListener('beforepaste', onBeforePaste);
    return () => {
      window.removeEventListener('keydown', onKey);
      window.removeEventListener(PAGE_ACTION, onPageAction);
      window.removeEventListener('paste', onPaste);
      window.removeEventListener('beforepaste', onBeforePaste);
    };
  });
}
