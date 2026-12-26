/// <reference types="vite/client" />

declare module '*/hunspell.js' {
  const start: (options: { onAbort?: (reason: unknown) => void }) => any;
  export default start;
}
