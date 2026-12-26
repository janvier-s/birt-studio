export interface OwnTemplate {
  id: string;
  name: string;
  description: string;
  picture: boolean;
}

export interface TemplateList {
  /** The ids of the templates of BIRT Studio: their names are in template-text.ts */
  ours: string[];
  own: OwnTemplate[];
}

/** `secrets`: the connections and parameters with a password, '' for a script. `files`: what the report reads from beside it */
export interface TemplateCheck {
  secrets: string[];
  files: string[];
}

const PICTURE_WIDTH = 480;

/** The first page of the PDF on screen, made small. Null when it is not drawn. */
export function firstPagePicture(): string | null {
  const page = document.querySelector<HTMLCanvasElement>('[data-panel="preview"] [data-page="1"] canvas');
  if (!page?.width) return null;
  const small = document.createElement('canvas');
  small.width = PICTURE_WIDTH;
  small.height = Math.round((page.height / page.width) * PICTURE_WIDTH);
  const pen = small.getContext('2d')!;
  pen.fillStyle = '#fff';
  pen.fillRect(0, 0, small.width, small.height);
  pen.imageSmoothingQuality = 'high';
  pen.drawImage(page, 0, 0, small.width, small.height);
  return small.toDataURL('image/jpeg', 0.85);
}
