import crypto from 'node:crypto';
import fs from 'node:fs';
import { readdir, readFile, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const SKIP_FILES = new Set(['/version.json', '/sw.js', '/CNAME', '/LICENSE.md']);

function normalizeRouteKey(relPosix) {
  const withSlash = `/${relPosix}`;
  if (withSlash === '/index.html') return '/';
  if (withSlash.endsWith('/index.html')) {
    return withSlash.slice(0, -'index.html'.length);
  }
  return withSlash;
}

/**
 * Generates `dist/version.json` with a global build hash and per-file SHA-256 hashes
 * so the Service Worker only invalidates entries whose content actually changed.
 */
export default {
  name: 'erbium-version-manifest',
  hooks: {
    'astro:build:done': async ({ dir }) => {
      const distDir = fileURLToPath(dir);
      if (!fs.existsSync(distDir)) return;

      const entries = await readdir(distDir, { recursive: true, withFileTypes: true });
      const files = {};

      const paths = entries
        .filter((e) => e.isFile())
        .map((e) => path.join(e.parentPath ?? e.path ?? distDir, e.name))
        .sort();

      for (const absPath of paths) {
        const relPosix = path.relative(distDir, absPath).replaceAll('\\', '/');
        const key = normalizeRouteKey(relPosix);
        if (SKIP_FILES.has(key) || SKIP_FILES.has(`/${relPosix}`)) continue;
        const buf = await readFile(absPath);
        const sha = crypto.createHash('sha256').update(buf).digest('hex').slice(0, 12);
        files[key] = sha;
      }

      const sortedKeys = Object.keys(files).sort();
      const sortedFiles = {};
      const digest = crypto.createHash('sha256');
      for (const k of sortedKeys) {
        sortedFiles[k] = files[k];
        digest.update(`${k}:${files[k]}\n`);
      }

      const manifest = {
        hash: digest.digest('hex').slice(0, 12),
        files: sortedFiles,
      };

      await writeFile(path.join(distDir, 'version.json'), JSON.stringify(manifest), 'utf-8');
    },
  },
};
