import { createRoot, hydrateRoot } from 'react-dom/client';
import { App, type Draft } from './app';

declare global {
  interface Window {
    __DRAFT__?: Draft;
  }
}

const container = document.getElementById('root')!;

// R5: a draft rendered on the server hydrates. Else the app asks for the saved draft first.
if (window.__DRAFT__) hydrateRoot(container, <App draft={window.__DRAFT__} />);
else {
  const response = await fetch('/api/draft');
  const draft = response.ok ? ((await response.json()) as Draft) : null;
  createRoot(container).render(<App draft={draft} />);
}
