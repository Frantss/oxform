import { renderToString } from 'react-dom/server';
import { App, type Draft } from './app';

/** R5: the HTML of a saved draft, which `main.tsx` hydrates. */
export const render = (draft: Draft) => renderToString(<App draft={draft} />);
