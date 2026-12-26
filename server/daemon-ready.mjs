// In the app, the page shows before BIRT is ready: what is asked of BIRT waits here until then.
// In the browser version, the two start on their own and nothing waits.
let wait = async () => {};

/** @param {(retry: boolean) => Promise<void>} how fails with the reason when BIRT did not start */
export function waitForDaemon(how) {
  wait = how;
}
export const daemonReady = (retry = false) => wait(retry);
