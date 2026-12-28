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
    lang, savedFolders, t, saving, setSaveAsOpen, saveAsName, setSaveAsName, saveAsFolder,
    setSaveAsFolder, saveAsBrowse, setSaveAsBrowse, saveAsPath, saveError, defaultWorkspaceDir, recentFiles,
    handleSave,
  } = studio;
  return (
    <Dialog
      title={t.saveAsTitle}
      closeLabel={t.closeDialog}
      closeDisabled={saving}
      onClose={() => setSaveAsOpen(false)}
      footer={
        <>
          <Button variant="ghost" size="sm" disabled={saving} onClick={() => setSaveAsOpen(false)}>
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
          {(id) => <Input disabled={saving} id={id} autoFocus value={saveAsName} onChange={(e) => setSaveAsName(e.target.value)} onKeyDown={(e) => { if (e.key === 'Enter' && saveAsPath) handleSave(saveAsPath); }} />}
        </Field>
        <Field label={t.saveAsFolder}>
          {(id) => (
            <>
              <div className="flex gap-2">
                <Input disabled={saving} id={id} className="flex-1" list="save-folders" value={saveAsFolder} onChange={(e) => setSaveAsFolder(e.target.value)} onKeyDown={(e) => { if (e.key === 'Enter' && saveAsPath) handleSave(saveAsPath); }} />
                <Button disabled={saving} variant="outline" size="sm" aria-expanded={saveAsBrowse} onClick={() => setSaveAsBrowse(!saveAsBrowse)}>
                  <FolderOpen aria-hidden />
                  {folderText(lang).browse}
                </Button>
              </div>
              <datalist id="save-folders">
                {[...new Set([...reportFolders(savedFolders, defaultWorkspaceDir), ...recentFiles.map(folderOf)])].map((dir) => (
                  <option key={dir} value={dir} />
                ))}
              </datalist>
              {saveAsBrowse && <FolderPicker dir={saveAsFolder} onPick={setSaveAsFolder} lang={lang} />}
            </>
          )}
        </Field>
      </div>
      {saveError && <InlineAlert className="mt-2" title={saveError} />}
    </Dialog>
  );
}
