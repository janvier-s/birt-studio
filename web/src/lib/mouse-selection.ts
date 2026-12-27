/** Wait for the browser to finalize selection even if the pointer left the panel. */
export function afterMouseUp(read: () => void, target: Window | Document = window) {
  let timer: ReturnType<typeof setTimeout> | undefined;
  const released = () => { timer = setTimeout(read); };
  target.addEventListener('mouseup', released, { once: true });
  return () => {
    target.removeEventListener('mouseup', released);
    clearTimeout(timer);
  };
}
