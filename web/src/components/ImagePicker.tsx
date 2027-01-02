// The button that puts a picture file into the BIRT, for the canvas and for the properties
import { useRef } from 'react';
import { ImageUp } from 'lucide-react';
import type { Messages } from '../i18n';
import { Button } from './ui/button';

/** What BIRT can print */
export const PICTURE_FILES = '.png,.jpg,.jpeg,.gif,.svg,.bmp';

export const readFile = (file: File) =>
  new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result).split(',')[1] ?? '');
    reader.onerror = () => reject(reader.error);
    reader.readAsDataURL(file);
  });

/** The engine looks at the content of the file, whatever its name says */
export const notAPicture = (t: Messages) =>
  t.imageType;

export function ImagePicker({ t, onPick, disabled }: { t: Messages; onPick: (picture: { name: string; data: string }) => Promise<unknown>; disabled?: boolean }) {
  const input = useRef<HTMLInputElement>(null);
  return (
    // On the canvas a click selects what is under it
    <span className="inline-flex min-w-0" onClick={(e) => e.stopPropagation()}>
      <Button size="sm" variant="outline" className="font-sans" tooltip={t.chooseImageHint} disabled={disabled} onClick={() => input.current?.click()}>
        <ImageUp aria-hidden />
        {t.chooseImage}
      </Button>
      <input
        ref={input}
        type="file"
        accept={PICTURE_FILES}
        hidden
        onChange={async (e) => {
          const file = e.target.files?.[0];
          // Else the same file could not be chosen twice in a row
          e.target.value = '';
          if (file) await onPick({ name: file.name, data: await readFile(file) });
        }}
      />
    </span>
  );
}
