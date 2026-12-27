import { cp, mkdir, rm } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const rootDirectory = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const outputDirectory = path.join(rootDirectory, 'dist-kotai');

const siteFiles = [
  '_headers',
  'product-click-tracking.js',
  'kotai-appcast.xml',
  'kotai.html',
  'sasu-common.css',
];

await rm(outputDirectory, { force: true, recursive: true });
await mkdir(outputDirectory, { recursive: true });

await Promise.all(
  siteFiles.map((file) =>
    cp(path.join(rootDirectory, file), path.join(outputDirectory, file)),
  ),
);

await cp(
  path.join(rootDirectory, 'assets'),
  path.join(outputDirectory, 'assets'),
  { recursive: true },
);

// The one at the root is Karui's bell, for onemorething.tokyo and karui.jp.
await cp(
  path.join(rootDirectory, 'assets/kotai-favicon.ico'),
  path.join(outputDirectory, 'favicon.ico'),
);

await cp(
  path.join(rootDirectory, 'kotai.html'),
  path.join(outputDirectory, 'index.html'),
);

console.log(`Built Kotai Pages site in ${outputDirectory}`);
