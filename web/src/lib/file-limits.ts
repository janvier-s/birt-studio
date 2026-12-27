// What a joined file may weigh, and why one is refused. Apart from chat-files.ts: pdf-file.ts needs them too.

/** The same limits as the server */
export const FILE_LIMITS = { files: 8, size: 20_000_000, textSize: 2_000_000, picture: 3_500_000, side: 2000, pages: 5, textPages: 50, pictures: 10, text: 40_000 };

export type FileProblem = 'kind' | 'office' | 'size' | 'empty' | 'picture' | 'pdf' | 'locked' | 'many' | 'chatFull' | 'gone' | 'chat' | 'failed';

export class FileError extends Error {
  readonly code: FileProblem;
  readonly limit: number;
  constructor(code: FileProblem, limit = 0) {
    super(code);
    this.code = code;
    this.limit = limit;
  }
}
