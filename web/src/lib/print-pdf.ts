import { apiFetch } from './page-key.ts';

/** What the reader sees: the print dialog, the PDF in the system viewer, in a new tab, or nothing (blocked everywhere) */
export type PrintResult = 'dialog' | 'viewer' | 'tab' | 'blocked';

let frame: HTMLIFrameElement | null = null;

const FRAME_WAIT_MS = 8000;

/**
 * Some browsers inside other apps, Orca's for one, put their own function in place of print() and may ignore the call
 * without an error: only the browser's own function is trusted to open the dialog.
 */
export const isOwnPrint = (print: unknown) =>
  typeof print === 'function' && /\{\s*\[native code\]\s*\}\s*$/.test(Function.prototype.toString.call(print));

/** Prints the PDF itself, from a hidden frame of its own: the pages on screen are not what is printed. */
function printFromFrame(url: string): Promise<boolean> {
  frame?.remove();
  const next = document.createElement('iframe');
  next.dataset.print = 'pdf';
  next.setAttribute('aria-hidden', 'true');
  next.tabIndex = -1;
  // Not display:none: some browsers then print nothing
  next.style.cssText = 'position:fixed;right:0;bottom:0;width:0;height:0;border:0;opacity:0';
  frame = next;
  return new Promise((resolve) => {
    const timer = setTimeout(() => {
      next.remove();
      resolve(false);
    }, FRAME_WAIT_MS);
    next.onload = () => {
      clearTimeout(timer);
      try {
        const win = next.contentWindow!;
        if (!isOwnPrint(win.print)) return resolve(false);
        win.focus();
        win.print();
        resolve(true);
      } catch {
        resolve(false);
      }
    };
    next.src = url;
    document.body.append(next);
  });
}

async function openInViewer(url: string, name: string): Promise<boolean> {
  try {
    const pdf = await (await fetch(url)).blob();
    const res = await apiFetch(`/api/open-pdf?name=${encodeURIComponent(name)}`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/pdf' },
      body: pdf,
    });
    return res.ok && (await res.json()).opened === true;
  } catch {
    return false;
  }
}

export async function printPdf(url: string, name = 'report'): Promise<PrintResult> {
  if (navigator.pdfViewerEnabled !== false && isOwnPrint(window.print) && (await printFromFrame(url))) return 'dialog';
  if (await openInViewer(url, name)) return 'viewer';
  return window.open(url, '_blank') ? 'tab' : 'blocked';
}
