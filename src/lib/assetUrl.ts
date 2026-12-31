import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';

const hashCache = new Map<string, string>();

/**
 * Append a short SHA-256 content hash (`?v=<hash>`) to a `public/` asset URL
 * so reverse proxies (Caddy/Nginx) can serve it with `immutable` caching
 * without breaking unversioned external links.
 */
export function versionedPublicUrl(publicPath: string, base = ''): string {
  const cleanPath = publicPath.startsWith('/') ? publicPath : `/${publicPath}`;
  const normalizedBase = base.replace(/\/+$/, '');

  let hash = hashCache.get(cleanPath);
  if (hash === undefined) {
    const absPath = path.resolve('public', cleanPath.slice(1));
    hash = fs.existsSync(absPath)
      ? crypto.createHash('sha256').update(fs.readFileSync(absPath)).digest('hex').slice(0, 8)
      : '';
    hashCache.set(cleanPath, hash);
  }

  return hash ? `${normalizedBase}${cleanPath}?v=${hash}` : `${normalizedBase}${cleanPath}`;
}
