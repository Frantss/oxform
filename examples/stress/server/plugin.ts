import { readFile } from 'node:fs/promises';
import type { Plugin } from 'vite-plus';

type Draft = { values: unknown; step: string };

/**
 * The dev server of the stress app. `/api/draft` keeps one draft in memory, and `/?ssr` renders that draft on the
 * server (R5). The specs replace every other request with a test double.
 */
export const stressServer = (): Plugin => ({
  name: 'stress-server',
  configureServer(server) {
    let draft: Draft | undefined;

    server.middlewares.use(async (request, response, next) => {
      const url = new URL(request.url ?? '/', 'http://localhost');

      if (url.pathname === '/api/draft') {
        if (request.method === 'PUT') {
          let body = '';
          for await (const chunk of request) body += chunk;
          const parsed: unknown = JSON.parse(body);
          // The app saves the values; a spec seeds a whole draft with its step.
          draft =
            parsed && typeof parsed === 'object' && 'step' in parsed
              ? (parsed as Draft)
              : { values: parsed, step: draft?.step ?? 'loan' };
          response.statusCode = 204;
          return response.end();
        }
        if (!draft) {
          response.statusCode = 404;
          return response.end();
        }
        response.setHeader('content-type', 'application/json');
        return response.end(JSON.stringify(draft));
      }

      if (url.pathname !== '/' || !url.searchParams.has('ssr') || !draft) return next();

      const template = await server.transformIndexHtml(
        request.url ?? '/',
        await readFile(new URL('../index.html', import.meta.url), 'utf8'),
      );
      const { render } = (await server.ssrLoadModule('/src/server.tsx')) as { render: (draft: Draft) => string };
      const html = template
        .replace('<!--app-html-->', render(draft))
        .replace(
          '<!--app-draft-->',
          `<script>window.__DRAFT__=${JSON.stringify(draft).replace(/</gu, '\\u003c')}</script>`,
        );
      response.setHeader('content-type', 'text/html');
      response.end(html);
    });
  },
});
