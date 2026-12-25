import type { Messages } from '../i18n';

/** The server or BIRT itself does not answer */
export const isEngineDown = (message: string) => /failed to fetch|load failed|networkerror|fetch failed|econnrefused|bad gateway|unreachable|unexpected token|unexpected end of json|HTTP 50[234]/i.test(message);

/** What went wrong with a render, in one sentence. The words of BIRT stay one click away. */
export function renderProblem(message: string, t: Messages): string {
  if (isEngineDown(message)) return t.engineDown;
  if (/connection|jdbc|driver|connect to|communications link/i.test(message)) return t.renderNoDatabase;
  if (/data ?set|sql|query|column|result set/i.test(message)) return t.renderBadData;
  if (/script|javascript|ReferenceError|TypeError/i.test(message)) return t.renderBadScript;
  return t.renderBroken;
}

/** Why a report did not open */
export function openProblem(message: string, t: Messages): string {
  if (isEngineDown(message)) return t.engineDown;
  if (/this is a library/i.test(message)) return t.data.isLibrary;
  if (/invalid xml|not well-formed|parse|sax/i.test(message)) return t.openBadXml;
  if (/not found|no such file|does not exist|cannot find/i.test(message)) return t.openNoFile;
  if (/permission|denied|not permitted/i.test(message)) return t.openDenied;
  return t.openBroken;
}
