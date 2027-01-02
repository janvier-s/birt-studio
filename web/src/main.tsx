import './lib/page-key';
import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import './index.css';
import { startLook } from './lib/look';
import { isDetached } from './lib/preview-channel';

startLook();

// The separate preview window loads its own part only, without the editors. The splash stays until the page is there.
async function start() {
  const Page = isDetached(location.search)
    ? (await import('./components/DetachedPreview')).DetachedPreview
    : (await import('./App')).default;
  createRoot(document.getElementById('root')!).render(
    <StrictMode>
      <Page />
    </StrictMode>,
  );
}

void start();
