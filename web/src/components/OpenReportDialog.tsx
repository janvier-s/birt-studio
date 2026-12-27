import { FilePlus2, FolderOpen } from 'lucide-react';
import { Badge } from './ui/badge';
import { Button } from './ui/button';
import { Dialog } from './ui/dialog';
import { Input } from './ui/field';
import { SECTION_TITLE_CLASS } from './ui/section-title';
import { cn } from '../lib/cn';
import { ReportRow } from './ReportRow';
import { EmptyState } from './ui/empty';
import { REPORT_EXT_RE } from '../lib/report-path';
import { reportFolders } from '../lib/settings';
import { folderOf, type Studio } from '../hooks/useStudio';

/** The end of a folder path says more than its start */
const shortFolder = (dir: string) => (dir.split('/').length > 4 ? `…/${dir.split('/').slice(-3).join('/')}` : dir);

export function OpenReportDialog({ studio }: { studio: Studio }) {
  const {
    lang, savedFolders, t, setPickerOpen, setTourAfterOpen, setNewBirt, defaultWorkspaceDir,
    workspaceDir, setWorkspaceDir, files, fileFilter, setFileFilter, recentFiles, recentDates, openError,
    folderError, requestOpen, submitPickerPath, shownFiles, shownRecent,
  } = studio;
  return (
    <Dialog
      title={t.modalOpenTitle}
      closeLabel={t.closeDialog}
      onClose={() => {
        setPickerOpen(false);
        setTourAfterOpen(null);
      }}
      className="max-w-xl"
    >
      <div className="flex flex-col gap-4">
        <Button variant="outline" size="sm" className="self-start" onClick={() => { setPickerOpen(false); setNewBirt({}); }}>
          <FilePlus2 aria-hidden />
          {t.templates.newBirtTip}
        </Button>
        {shownRecent.length > 0 && (
          <section className="flex flex-col gap-1.5">
            <h3 className={cn(SECTION_TITLE_CLASS, 'text-muted-foreground')}>{t.recentFiles}</h3>
            <div className="max-h-44 overflow-y-auto rounded-card border border-border p-1">
              {shownRecent.map((path) => (
                <ReportRow
                  key={path}
                  name={path.split('/').pop()!}
                  folder={shortFolder(folderOf(path))}
                  path={path}
                  time={recentDates[path]}
                  lang={lang}
                  error={openError?.path === path && openError.at === 'recent' ? openError.text : undefined}
                  detail={openError?.detail}
                  onOpen={() => requestOpen(path, 'recent')}
                />
              ))}
            </div>
          </section>
        )}

        <section className="flex flex-col gap-1.5">
          <h3 className={cn(SECTION_TITLE_CLASS, 'text-muted-foreground')}>{t.pickerFolder}</h3>
          <div className="flex gap-2">
            <Input
              type="text"
              list="report-folders"
              aria-label={t.pickerFolderPlaceholder}
              value={workspaceDir}
              onChange={(e) => setWorkspaceDir(e.target.value)}
              onFocus={(e) => e.target.select()}
              onKeyDown={(e) => {
                if (e.key === 'Enter') {
                  e.preventDefault();
                  submitPickerPath(workspaceDir);
                }
              }}
              placeholder={t.pickerFolderPlaceholder}
              className="flex-1"
            />
            <datalist id="report-folders">
              {[...new Set([...reportFolders(savedFolders, defaultWorkspaceDir), ...recentFiles.map(folderOf)])].map((dir) => (
                <option key={dir} value={dir} />
              ))}
            </datalist>
            <Button variant="outline" size="sm" disabled={!workspaceDir.trim()} onClick={() => submitPickerPath(workspaceDir)}>
              <FolderOpen aria-hidden />
              {REPORT_EXT_RE.test(workspaceDir.trim()) ? t.open : t.scan}
            </Button>
          </div>
          {folderError && <p role="alert" className="text-detail text-destructive">{folderError}</p>}
          {openError?.at === 'path' && <p role="alert" title={openError.detail} className="text-detail text-destructive">{openError.text}</p>}
        </section>

        <section className="flex flex-col gap-1.5">
          <h3 className={cn(SECTION_TITLE_CLASS, 'flex items-center gap-1.5 text-muted-foreground')}>
            {t.pickerReports}
            {files.length > 0 && <Badge>{shownFiles.length}</Badge>}
          </h3>
          <Input
            type="search"
            aria-label={t.pickerFilterPlaceholder}
            value={fileFilter}
            onChange={(e) => setFileFilter(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter' && shownFiles.length === 1) requestOpen(shownFiles[0].path, 'list');
            }}
            placeholder={t.pickerFilterPlaceholder}
          />
          <div className="max-h-60 overflow-y-auto rounded-card border border-border p-1">
            {shownFiles.map((f) => (
              <ReportRow
                key={f.path}
                name={f.name}
                folder={folderOf(f.relPath)}
                path={f.path}
                time={f.modified}
                lang={lang}
                error={openError?.path === f.path && openError.at === 'list' ? openError.text : undefined}
                detail={openError?.detail}
                onOpen={() => requestOpen(f.path, 'list')}
              />
            ))}
            {shownFiles.length === 0 && (
              <EmptyState compact icon={<FolderOpen />} title={files.length > 0 ? t.pickerNoMatch : t.noFilesFound} />
            )}
          </div>
        </section>
      </div>
    </Dialog>
  );
}
