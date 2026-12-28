import { FolderOpen } from 'lucide-react';
import { Button } from './ui/button';
import { Dialog } from './ui/dialog';
import { Field, Input } from './ui/field';
import { InlineAlert } from './ui/inline-alert';
import { FolderPicker, folderText } from './FolderPicker';
import { reportFolders } from '../lib/settings';
import { folderOf, type Studio } from '../hooks/useStudio';

export function SaveAsDialog({ studio }: { studio: Studio }) {
  const {
    lang, savedFolders, t, saving, saveAs, changeSaveAs, saveAsPath, defaultWorkspaceDir, recentFiles, handleSave,
  } = studio;
  if (!saveAs) return null;
  const { name, folder, browse, error } = saveAs;
  return (
    <Dialog
      title={t.saveAsTitle}
      closeLabel={t.closeDialog}
      closeDisabled={saving}
      onClose={() => changeSaveAs(null)}
      footer={
        <>
          <Button variant="ghost" size="sm" disabled={saving} onClick={() => changeSaveAs(null)}>
            {t.cancel}
          </Button>
          <Button variant="primary" size="sm" disabled={!saveAsPath || saving} onClick={() => handleSave(saveAsPath)}>
            {saving ? t.saving : t.save}
          </Button>
        </>
      }
    >
      <div className="flex flex-col gap-3">
        <Field label={t.saveAsName}>
          {(id) => <Input disabled={saving} id={id} autoFocus value={name} onChange={(e) => changeSaveAs({ name: e.target.value })} onKeyDown={(e) => { if (e.key === 'Enter' && saveAsPath) handleSave(saveAsPath); }} />}
        </Field>
        <Field label={t.saveAsFolder}>
          {(id) => (
            <>
              <div className="flex gap-2">
                <Input disabled={saving} id={id} className="flex-1" list="save-folders" value={folder} onChange={(e) => changeSaveAs({ folder: e.target.value })} onKeyDown={(e) => { if (e.key === 'Enter' && saveAsPath) handleSave(saveAsPath); }} />
                <Button disabled={saving} variant="outline" size="sm" aria-expanded={browse} onClick={() => changeSaveAs({ browse: !browse })}>
                  <FolderOpen aria-hidden />
                  {folderText(lang).browse}
                </Button>
              </div>
              <datalist id="save-folders">
                {[...new Set([...reportFolders(savedFolders, defaultWorkspaceDir), ...recentFiles.map(folderOf)])].map((dir) => (
                  <option key={dir} value={dir} />
                ))}
              </datalist>
              {browse && <FolderPicker dir={folder} onPick={(dir) => changeSaveAs({ folder: dir })} lang={lang} />}
            </>
          )}
        </Field>
      </div>
      {error && <InlineAlert className="mt-2" title={error} />}
    </Dialog>
  );
}
