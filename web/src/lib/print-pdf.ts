let frame: HTMLIFrameElement | null = null;

/** Prints the PDF itself, from a hidden frame of its own: the pages on screen are not what is printed. */
export function printPdf(url: string) {
  frame?.remove();
  const next = document.createElement('iframe');
  next.dataset.print = 'pdf';
  next.setAttribute('aria-hidden', 'true');
  next.tabIndex = -1;
  // Not display:none: some browsers then print nothing
  next.style.cssText = 'position:fixed;right:0;bottom:0;width:0;height:0;border:0;opacity:0';
  next.onload = () => {
    try {
      next.contentWindow!.focus();
      next.contentWindow!.print();
    } catch {
      // A browser that cannot print from a frame shows the PDF, to be printed from there
      window.open(url, '_blank', 'noopener');
    }
  };
  next.src = url;
  document.body.append(next);
  frame = next;
}
