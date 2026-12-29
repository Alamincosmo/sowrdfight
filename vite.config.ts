import { createHash } from 'node:crypto';
import { readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { join, relative, resolve } from 'node:path';
import { defineConfig, type Plugin } from 'vite';

/** After a build: puts the styles into the page, so that the first screen needs no second request, and writes the list of files to keep for offline play. */
function finish(): Plugin {
  let dir = '';
  return {
    name: 'finish', apply: 'build',
    configResolved(c) { dir = resolve(c.root, c.build.outDir); },
    closeBundle() {
      const page = join(dir, 'index.html'); let html = readFileSync(page, 'utf8');
      html = html.replace(/<link rel="stylesheet"[^>]*href="\.\/(assets\/[^"]+\.css)"[^>]*>/g, (_, file: string) => {
        const css = readFileSync(join(dir, file), 'utf8').replace(/url\((['"]?)\.\//g, 'url($1./assets/').replace(/url\((['"]?)\.\.\//g, 'url($1./'); rmSync(join(dir, file));
        return `<style>${css}</style>`;
      });
      writeFileSync(page, html);
      const files = readdirSync(dir, { recursive: true, withFileTypes: true }).filter((f) => f.isFile()).map((f) => relative(dir, join(f.parentPath, f.name)).replaceAll('\\', '/')).filter((f) => f !== 'sw.js' && !f.endsWith('.woff'));
      const list = Object.fromEntries(files.sort().map((f) => [f, createHash('sha256').update(readFileSync(join(dir, f))).digest('hex').slice(0, 10)]));
      writeFileSync(join(dir, 'sw.js'), readFileSync(resolve('tools/sw.template.js'), 'utf8').replace('__FILES__', JSON.stringify(list)));
    },
  };
}
// Relative base so the build runs from any folder or static host.
export default defineConfig({ base: './', build: { chunkSizeWarningLimit: 900 }, plugins: [finish()] });
