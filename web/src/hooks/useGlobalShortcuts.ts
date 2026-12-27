import { useEffect } from 'react';
import { actionFor, PAGE_ACTION } from '../lib/shortcuts';
import type { Studio } from './useStudio';

export function useGlobalShortcuts(studio: Studio) {
  const {
    selectedIds, deletable, handleDeleteMany, selectedId, report, inspector, handleDeleteElement,
    askRender, searchAll, handleSave, handleUndo, handleRedo, handleDuplicateElement, handleCopyElement,
    handleCutElement, copied, handlePasteElement,
  } = studio;
  useEffect(() => {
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
      } else if (action === 'copy' && !inEditable && !window.getSelection()?.toString() && selectedId && report && selectedId !== report.id) {
        e.preventDefault();
        void handleCopyElement(selectedId);
      } else if (action === 'cut' && !inEditable && !window.getSelection()?.toString() && selectedId && report && selectedId !== report.id && inspector?.id === selectedId && !['Cell', 'Row', 'Column', 'SimpleMasterPage'].includes(inspector.type)) {
        e.preventDefault();
        void handleCutElement(selectedId);
      } else if (action === 'paste' && !inEditable && copied && report) {
        e.preventDefault();
        handlePasteElement(selectedId ?? report.id);
      }
    };
    const onPageAction = (e: Event) => {
      const { detail } = e as CustomEvent;
      if (detail === 'save') void handleSave();
      else if (detail === 'searchAll') searchAll();
      else askRender();
    };
    window.addEventListener('keydown', onKey);
    window.addEventListener(PAGE_ACTION, onPageAction);
    return () => {
      window.removeEventListener('keydown', onKey);
      window.removeEventListener(PAGE_ACTION, onPageAction);
    };
  });
}
