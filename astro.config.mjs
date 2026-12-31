// @ts-check
import { defineConfig } from 'astro/config';
import versionManifest from './src/lib/versionManifest.mjs';

export default defineConfig({
  site: 'https://er.zct-studio.cn',
  integrations: [versionManifest],
});
