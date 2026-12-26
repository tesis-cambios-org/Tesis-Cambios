import { readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { resolve, relative } from 'node:path';
import { createHash } from 'node:crypto';

// Inventario estático de las referencias; no ejecuta los scripts del ZIP.
const root = resolve(import.meta.dirname, '..');
const source = resolve(root, 'docs/sources/stitch_veterinaria_el_flaco_ui_ux');
const digest = (value) => createHash('sha256').update(value).digest('hex');
const matches = (value, pattern) => [...value.matchAll(pattern)];
const screens = readdirSync(source, { withFileTypes: true })
  .filter((entry) => entry.isDirectory())
  .map((entry) => {
    const file = resolve(source, entry.name, 'code.html');
    const html = readFileSync(file, 'utf8');
    const ids = matches(html, /\bid="([^"]+)"/g).map((m) => m[1]);
    const links = matches(html, /\bhref="#([^"]*)"/g).map((m) => m[1]);
    const scripts = matches(html, /<script\b[^>]*>([\s\S]*?)<\/script>/gi).map((m) => m[1]);
    const configs = scripts.filter((s) => s.includes('globalThis.tailwind.config'));
    return {
      screen: entry.name,
      file: relative(root, file).replaceAll('\\', '/'),
      bytes: Buffer.byteLength(html),
      sha256: digest(html),
      title: html.match(/<title>(.*?)<\/title>/s)?.[1],
      dmSans: html.includes('family=DM+Sans'),
      configHashes: configs.map(digest),
      headings: matches(html, /<h[1-3]\b[^>]*>([\s\S]*?)<\/h[1-3]>/gi).map((m) =>
        m[1].replace(/<[^>]*>/g, '').trim(),
      ),
      unresolvedFragments: [...new Set(links.filter((id) => !ids.includes(id)))],
      duplicateIds: [...new Set(ids.filter((id, i) => ids.indexOf(id) !== i))],
      externalHosts: [
        ...new Set(
          matches(html, /(?:src|href)="(https?:\/\/[^" ]+)"/g).map(
            (m) => new URL(m[1].replaceAll('&amp;', '&')).host,
          ),
        ),
      ],
      images: matches(html, /<img\b[^>]*>/g).length,
      imagesWithoutAlt: matches(html, /<img\b[^>]*>/g).filter((m) => !/\balt=/.test(m[0])).length,
      forms: matches(html, /<form\b/g).length,
      hasNetworkDataCall: /\bfetch\s*\(|XMLHttpRequest|axios\./.test(html),
      hasBrowserStorage: /localStorage|sessionStorage|indexedDB/.test(html),
      responsivePrefixes: [...new Set(matches(html, /\b(sm|md|lg|xl|2xl):/g).map((m) => m[1]))],
      reducedMotion: html.includes('prefers-reduced-motion'),
      scriptLines: scripts
        .filter((s) => !configs.includes(s))
        .flatMap((s) =>
          s
            .split('\n')
            .map((line) => line.trim())
            .filter(Boolean),
        ),
    };
  })
  .sort((a, b) => a.screen.localeCompare(b.screen));
const report = {
  method:
    'Lectura estática completa de 40 HTML; métricas por expresiones regulares, no auditoría DOM ni prueba visual.',
  totals: {
    screens: screens.length,
    dmSans: screens.filter((s) => s.dmSans).length,
    uniqueTailwindConfigs: new Set(screens.flatMap((s) => s.configHashes)).size,
    networkDataCalls: screens.filter((s) => s.hasNetworkDataCall).length,
    browserStorage: screens.filter((s) => s.hasBrowserStorage).length,
    unresolvedFragments: screens.reduce((n, s) => n + s.unresolvedFragments.length, 0),
    imagesWithoutAlt: screens.reduce((n, s) => n + s.imagesWithoutAlt, 0),
  },
  screens,
};
writeFileSync(resolve(root, 'docs/REFERENCE_AUDIT.json'), JSON.stringify(report, null, 2) + '\n');
console.log(JSON.stringify(report.totals, null, 2));
