import { cp, mkdir, readFile, rm, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

// Builds the sasu.jp site into dist-sasu/: Sasu for Mac's page at the root, its invite
// page, and Sasu for iPhone's pages at /iphone, /iphone/privacy and /iphone/support.
const rootDirectory = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const outputDirectory = path.join(rootDirectory, 'dist-sasu');

const siteFiles = [
  '_headers',
  'product-click-tracking.js',
  'appcast.xml',
  'sasu-common.css',
  'sasu-common.js',
  'sasu-animated-icon.css',
  'sasu-animated-icon.js',
  'sasu-invite.html',
  'style.css',
  // The iPhone page's header icon. The files keep the app's first name, Yubi.
  'yubi-animated-icon.css',
  'yubi-animated-icon.js',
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

// Browsers ask for this one by name on pages that don't say where the icon is.
await cp(
  path.join(rootDirectory, 'assets/sasu-favicon.ico'),
  path.join(outputDirectory, 'favicon.ico'),
);

// The Mac page, at the root and under its file name. Only its link to the iPhone page
// changes; everything else in it is relative to the root already.
const macPage = (await readFile(path.join(rootDirectory, 'sasu.html'), 'utf8'))
  .replaceAll('href="sasu-iphone.html"', 'href="/iphone"');
await Promise.all([
  writeFile(path.join(outputDirectory, 'index.html'), macPage),
  writeFile(path.join(outputDirectory, 'sasu.html'), macPage),
]);

// The iPhone pages sit under /iphone, so what they load and link to is made absolute.
function createDeployedIPhonePage(source) {
  return source
    .replaceAll('href="sasu-common.css', 'href="/sasu-common.css')
    .replaceAll('href="yubi-animated-icon.css', 'href="/yubi-animated-icon.css')
    .replaceAll('src="yubi-animated-icon.js', 'src="/yubi-animated-icon.js')
    .replaceAll('src="product-click-tracking.js"', 'src="/product-click-tracking.js"')
    .replaceAll('href="assets/', 'href="/assets/')
    .replaceAll('src="assets/', 'src="/assets/')
    .replaceAll('srcset="assets/', 'srcset="/assets/')
    .replaceAll('href="sasu-iphone-privacy.html"', 'href="/iphone/privacy"')
    .replaceAll('href="sasu-iphone-support.html"', 'href="/iphone/support"')
    .replaceAll('href="sasu-iphone.html"', 'href="/iphone"')
    .replaceAll('href="sasu.html"', 'href="/"');
}

const iPhonePages = [
  ['sasu-iphone.html', ['iphone.html', 'iphone/index.html']],
  ['sasu-iphone-privacy.html', ['iphone/privacy.html', 'iphone/privacy/index.html']],
  ['sasu-iphone-support.html', ['iphone/support.html', 'iphone/support/index.html']],
];
await Promise.all(
  iPhonePages.map(async ([source, outputs]) => {
    const page = createDeployedIPhonePage(
      await readFile(path.join(rootDirectory, source), 'utf8'),
    );
    await Promise.all(
      outputs.map(async (output) => {
        const target = path.join(outputDirectory, output);
        await mkdir(path.dirname(target), { recursive: true });
        await writeFile(target, page);
      }),
    );
  }),
);

console.log(`Built Sasu Pages site in ${outputDirectory}`);
