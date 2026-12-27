// What a Developer turn changed, for its card: the files someone wrote first, and what a build or an install made
// counted apart. Undoing a turn still puts all of them back.

/** Made by a program from the sources. Most are ignored by Git, but the snapshot also reads server/node_modules. */
const GENERATED = /(^|\/)(node_modules|dist|\.vite)\/|^daemon\/build\/|^desktop\/src-tauri\/(target|gen)\/|\.tsbuildinfo$/;

/** The protections themselves: the user must look at a change there */
const PERMISSION_CODE = /^(server\/(ai-|app-|index\.mjs|mcp-stdio|studio-home|open-link|terminal|opencode-live|node_modules)|daemon\/src\/|web\/src\/components\/(ApprovalCard|TrustDialog)|scripts\/)/;

export const isGenerated = (path) => GENERATED.test(path);

/** `files`: the sources. `generated`: how many others changed, and the folders they are in. */
export function describeChanges(all) {
  const files = all.filter((f) => !isGenerated(f.path));
  const made = all.filter((f) => isGenerated(f.path));
  const touches = (dir) => files.some((f) => f.path.startsWith(dir));
  return {
    files,
    generated: { count: made.length, folders: [...new Set(made.map((f) => folderOf(f.path)))].sort() },
    // A package that changed runs with the server: it counts as the server too
    areas: { web: touches('web/'), server: touches('server/') || made.some((f) => f.path.startsWith('server/')), daemon: touches('daemon/') },
    // Looked for in every file: a package can also change what the protections do
    permissions: all.some((f) => PERMISSION_CODE.test(f.path)),
  };
}

const folderOf = (path) => /^(.*?(?:^|\/)(?:node_modules|dist|\.vite|build|target|gen))\//.exec(path)?.[1] ?? path;
