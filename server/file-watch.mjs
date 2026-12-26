// Asks the daemon every few seconds whether another program changed the open report, and tells the pages.
// Asking works everywhere; a watch of the folder misses the network drives and the files replaced by a new one.

/** `read`: gives { path, changed, mark }. `listening`: false while no page is open, and nothing is asked. */
export function watchFile({ read, listening, tell, everyMs = 2000 }) {
  let last = '';
  let busy = false;
  async function look() {
    if (busy || !listening()) return;
    busy = true;
    try {
      const { path, changed, mark } = await read();
      const now = JSON.stringify([path, changed, changed ? mark : '']);
      if (now !== last) tell({ path, changed, mark });
      last = now;
    } catch {
      // The daemon starts, or is busy: the next turn asks again
    } finally {
      busy = false;
    }
  }
  const timer = setInterval(look, everyMs);
  timer.unref?.();
  return {
    look,
    /** A page has just opened: it knows nothing yet */
    again() {
      last = '';
      void look();
    },
    stop: () => clearInterval(timer),
  };
}
