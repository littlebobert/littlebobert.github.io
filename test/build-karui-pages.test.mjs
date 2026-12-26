import assert from 'node:assert/strict';
import { access, readFile, readdir } from 'node:fs/promises';
import path from 'node:path';
import test from 'node:test';
import { fileURLToPath } from 'node:url';

const rootDirectory = path.resolve(
  path.dirname(fileURLToPath(import.meta.url)),
  '..',
);
const outputDirectory = path.join(rootDirectory, 'dist-karui');

await import('../scripts/build-karui-pages.mjs');

async function readOutputFile(relativePath) {
  return readFile(path.join(outputDirectory, relativePath), 'utf8');
}

test('builds every Karui clean route', async () => {
  const [homePage, privacyPage, supportPage, acknowledgementsPage] =
    await Promise.all([
      readOutputFile('index.html'),
      readOutputFile('privacy/index.html'),
      readOutputFile('support/index.html'),
      readOutputFile('acknowledgements/index.html'),
    ]);

  assert.match(acknowledgementsPage, /<h1[^>]*>Acknowledgements<\/h1>/);
  assert.notEqual(acknowledgementsPage, homePage);

  for (const page of [homePage, privacyPage, supportPage]) {
    assert.match(page, /href="\/acknowledgements"/);
    assert.doesNotMatch(page, /href="karui-acknowledgements\.html"/);
  }

  assert.match(acknowledgementsPage, /href="\/sasu-common\.css\?v=\d+"/);
  assert.match(acknowledgementsPage, /href="\/assets\/karui-bell-favicon\.png\?v=\d+"/);
  assert.match(acknowledgementsPage, /src="\/assets\/karui-icon-bell\.jpg\?v=\d+"/);
  assert.match(acknowledgementsPage, /href="\/"/);
  assert.match(acknowledgementsPage, /href="\/privacy"/);
  assert.match(acknowledgementsPage, /href="\/support"/);
});

test('builds the Karui for Mac page at /mac and links it from the home page', async () => {
  const [homePage, macPage] = await Promise.all([readOutputFile('index.html'), readOutputFile('mac/index.html')]);
  // Out of beta: the title alone.
  assert.match(macPage, /<h1[^>]*><span[^>]*>Karui for Mac<\/span><\/h1>/);
  assert.doesNotMatch(macPage, /beta-badge/);
  assert.match(macPage, /href="\/"/);
  assert.match(macPage, /href="\/privacy"/);
  assert.match(macPage, /src="\/assets\/karui-icon-bell\.jpg\?v=\d+"/);
  assert.doesNotMatch(macPage, /href="karui\.html"/);
  assert.match(homePage, /href="\/mac"/);
  // The Mac demo: two screens of the window, in English and Japanese.
  assert.match(macPage, /<img class="karui-demo-shot is-current" src="\/assets\/karui-mac-demo-en-1\.jpg\?v=\d+" data-src-en="\/assets\/karui-mac-demo-en-1\.jpg\?v=\d+" data-src-ja="\/assets\/karui-mac-demo-ja-1\.jpg\?v=\d+"/);
  assert.strictEqual(macPage.match(/class="karui-demo-shot/g).length, 2);
  await Promise.all(['en', 'ja'].flatMap((language) => [1, 2].map((screen) => readOutputFile(`assets/karui-mac-demo-${language}-${screen}.jpg`))));
  assert.doesNotMatch(homePage, /href="karui-mac\.html"/);
});

test('builds the changelog page and links to it from every page', async () => {
  const pages = await Promise.all(
    ['index.html', 'privacy/index.html', 'support/index.html', 'acknowledgements/index.html'].map(readOutputFile),
  );
  const changelogPage = await readOutputFile('changelog/index.html');
  assert.equal(await readOutputFile('changelog.html'), changelogPage);

  assert.match(changelogPage, /<h1[^>]*>Changelog<\/h1>/);
  assert.match(changelogPage, /<!-- karui-changelog:start -->[\s\S]*data-karui-build=[\s\S]*<!-- karui-changelog:end -->/);
  assert.match(changelogPage, /<link rel="canonical" href="https:\/\/karui\.jp\/changelog">/);
  for (const route of ['/', '/privacy', '/support', '/acknowledgements']) {
    assert.match(changelogPage, new RegExp(`href="${route}"`));
  }

  for (const page of pages) {
    assert.match(page, /href="\/changelog"/);
    assert.doesNotMatch(page, /href="karui-changelog\.html"/);
  }
  // The landing page shows no version (the App Store does); entries live on /changelog.
  assert.doesNotMatch(pages[0], /karui-changelog:start/);
  assert.doesNotMatch(pages[0], /data-karui-current-version/);
  // Downloads are counted by App Store Connect, so the site doesn't track clicks.
  assert.doesNotMatch(pages[0], /product-click-tracking|data-product=/);
  // Tapping the icon opens a full-screen QR code for showing the site in person, on its
  // own page, /qr; old karui.jp/#qr links are sent there.
  assert.match(pages[0], /<a href="\/qr" class="karui-qr-trigger"/);
  // The demo: four screens from the iPhone Duo recording, each with its caption below, the
  // first with a clip over its still; no label above it and no App Store screenshots.
  assert.doesNotMatch(pages[0], /karui-demo-label/);
  // Nothing beside the Download buttons: with Karui Private Cloud, any iPhone that runs Karui can filter
  // spam, and the full requirements are in Tech Specs. No header under the first screen:
  // its icon moved up above the first badge.
  assert.doesNotMatch(pages[0], /karui-requirements/);
  assert.doesNotMatch(pages[0], /sasu-hero|<h1>Karui<\/h1>|No account and no analytics/);
  // Download on the first screen, under the seal, and again at the end, after Privacy.
  // As Apple's App Store badge, in the page's language.
  assert.strictEqual(pages[0].match(/<a class="karui-app-store-badge" href="https:\/\/apps\.apple\.com\/app\/karui-notifications\/id6814134614"><img src="\/assets\/karui-app-store-badge-en\.svg\?v=\d+"[^>]*data-src-de="\/assets\/karui-app-store-badge-de\.svg\?v=\d+"[^>]*alt="Download on the App Store"/g).length, 2);
  assert.doesNotMatch(pages[0], /<a class="download-link"/);
  for (const [file, language] of [['ja/index.html', 'ja'], ['ko/index.html', 'ko'], ['de/index.html', 'de']]) {
    assert.strictEqual((await readOutputFile(file)).match(new RegExp(`<img src="/assets/karui-app-store-badge-${language}\\.svg\\?v=\\d+"`, 'g')).length, 2, file);
  }
  assert.match(pages[0], /<div class="karui-demo" role="group" aria-roledescription="carousel"/);
  assert.match(pages[0], /<img class="karui-demo-shot is-current" src="\/assets\/karui-demo-en-1\.jpg\?v=\d+" data-src-en="\/assets\/karui-demo-en-1\.jpg\?v=\d+" data-src-ja="\/assets\/karui-demo-ja-1\.jpg\?v=\d+"/);
  assert.strictEqual(pages[0].match(/class="karui-demo-shot/g).length, 4);
  assert.strictEqual(pages[0].match(/<p class="karui-demo-caption/g).length, 4);
  assert.strictEqual(pages[0].match(/<video/g).length, 2);
  assert.match(pages[0], /<span class="karui-icon-shape"><img src="\/assets\/karui-icon-bell\.jpg\?v=\d+"[^>]*><video src="\/assets\/karui-icon-bell\.mp4\?v=\d+" muted loop playsinline/);
  assert.match(pages[0], /<video class="karui-demo-clip" src="\/assets\/karui-demo-en-sort\.mp4\?v=\d+" data-src-en="\/assets\/karui-demo-en-sort\.mp4\?v=\d+" data-src-ja="\/assets\/karui-demo-ja-sort\.mp4\?v=\d+"[^>]* muted loop playsinline/);
  assert.doesNotMatch(pages[0], /karui-shot-|shot-viewer/);
  assert.match(pages[0], /data-src-ko="\/assets\/karui-demo-ko-1\.jpg\?v=\d+"/);
  await Promise.all(['en', 'ja', 'ko'].map((language) => readFile(path.join(outputDirectory, 'assets', `karui-demo-${language}-sort.mp4`))));
  for (const language of ['en', 'ja', 'ko']) {
    for (const screen of [1, 2, 3, 4]) await readFile(path.join(outputDirectory, 'assets', `karui-demo-${language}-${screen}.jpg`));
  }
  assert.match(pages[0], /location\.hash === '#qr'/);
  assert.doesNotMatch(pages[0], /karui-qr-morph/);
  const qrPage = await readOutputFile('qr/index.html');
  assert.match(qrPage, /<link rel="canonical" href="https:\/\/karui\.jp\/qr">/);
  assert.match(qrPage, /<section class="karui-qr" id="qr"/);
  assert.match(qrPage, /<img src="\/assets\/karui-qr\.png\?v=2"/);
  assert.match(qrPage, /<a class="karui-qr-close" href="\/"/);
  // It opens on the 通知をかるく seal that turns into a code, then swipes to the
  // ガルシア one, then the icon code.
  assert.equal(qrPage.match(/<div class="karui-qr-morph">/g).length, 2);
  assert.ok(qrPage.indexOf('karui-qr-seal-tagline-name.png') < qrPage.indexOf('karui-qr-seal-name.png'));
  assert.ok(qrPage.indexOf('karui-qr-seal-name.png') < qrPage.indexOf('karui-qr.png'));
  assert.match(qrPage, /src="\/assets\/karui-qr-seal-tagline-name\.png\?v=6"/);
  assert.match(qrPage, /src="\/assets\/karui-qr-seal-name\.png\?v=6"/);
  assert.match(qrPage, /src="\/assets\/karui-qr-seal\.png\?v=4"/);
  assert.doesNotMatch(qrPage, /karui-qr-hanko/);
  assert.match(pages[0], /class="karui-maker-seal" src="\/assets\/karui-seal\.png/);
  // Tapping the seal opens it large with an explanation on its own page, /seal.
  assert.match(pages[0], /<a href="\/seal" class="karui-seal-trigger"/);
  const sealPage = await readOutputFile('seal/index.html');
  assert.match(sealPage, /<link rel="canonical" href="https:\/\/karui\.jp\/seal">/);
  assert.match(sealPage, /src="\/assets\/karui-seal-large\.png/);
  assert.match(sealPage, /<a class="karui-hanko-close" href="\/"/);
  assert.doesNotMatch(pages[0], /karui-seal-view/);
  // The home page opens on the 通知をかるく seal, large and inking in, over a short
  // pitch, the price and privacy, who carved it, the animated icon over the App Store badge, and More, which leads to the rest
  // of the page, in each of the page's languages.
  const intro = pages[0].slice(pages[0].indexOf('<section class="karui-intro">'), pages[0].indexOf('<section class="sasu-section" id="app">'));
  assert.match(intro, /<img class="karui-intro-seal" src="\/assets\/karui-seal-tagline-large\.png/);
  assert.match(intro, /<script src="\/karui-seal-ink\.js\?v=1"><\/script>\s*<script>[^<]*karuiInkIn\(/);
  assert.match(intro, /<select id="language-select"/);
  assert.match(intro, /<h1 class="karui-intro-title"[^>]*>See unsent messages\. Silence unimportant notifications\.<\/h1>/);
  // It is the page's only h1.
  assert.strictEqual(pages[0].match(/<h1[\s>]/g).length, 1);
  // The three questions about filtering sit under one label; the Mac and Privacy don't.
  assert.match(pages[0], /<div class="karui-group">\s*<h2 class="karui-group-label"[^>]*>Notification Filtering<\/h2>[\s\S]*?<section class="karui-detail">\s*<h3[^>]*>Already keep notifications off\?<\/h3>[\s\S]*<h3[^>]*>How good is Karui’s filtering\?<\/h3>\s*<p>[\s\S]*?<\/section>\s*<\/div>\s*<section class="karui-detail">\s*<h2[^>]*>On your Mac too<\/h2>/);
  // The first screen runs icon, download button, headline, note, then what the seal is, over the seal.
  assert.match(intro, /<a href="\/qr" class="karui-qr-trigger"[^>]*><span class="karui-icon">.*?<\/a>\s*<a class="karui-app-store-badge"[^>]*>.*?<\/a>\s*<h1 class="karui-intro-title"/);
  assert.match(intro, /<p class="karui-intro-credit"><span[^>]*>The stamp below was hand-carved by <\/span><a href="https:\/\/www\.instagram\.com\/tae___art">@tae___art<\/a><span[^>]*>\. It says “Lighten your notifications”\. And she created the animation above with her own acorn ink and handmade paper\.<\/span><\/p>\s*<img class="karui-intro-seal"/);
  assert.match(intro, /<a class="karui-intro-more" href="#app"><span[^>]*>More<\/span>/);
  assert.doesNotMatch(intro, /karui-requirements/);
  for (const [file, title, more] of [['ja/index.html', '送信取り消しされても、読める。大事でない通知は、鳴らない。', 'もっと見る'], ['ko/index.html', '전송 취소된 메시지도 확인\\. 중요하지 않은 알림은 조용히\\.', '더 보기'], ['de/index.html', 'Widerrufene Nachrichten lesen\\. Unwichtige Mitteilungen stummschalten\\.', 'Mehr']]) {
    const localized = await readOutputFile(file);
    // Japanese keeps each phrase whole with word joiners, so a narrow screen breaks only at 、 and 。.
    assert.match(localized.replaceAll('\u2060', ''), new RegExp(`<h1 class="karui-intro-title"[^>]*>${title}</h1>`), file);
    assert.match(localized, new RegExp(`<a class="karui-intro-more" href="#app"><span[^>]*>${more}</span>`), file);
  }
  // More goes away once the page has scrolled a little.
  assert.match(pages[0], /classList\.toggle\('is-scrolled', window\.scrollY > 24\)/);
  // On a phone the first screen runs to the bottom of the screen, under Safari's toolbar.
  assert.match(pages[0], /setProperty\('--karui-screen-height', `\$\{Math\.max\(screen\.width, screen\.height\)\}px`\)/);
  assert.match(pages[0], /--karui-intro-under: max\(var\(--karui-screen-height, 0px\) - 100svh, 100lvh - 100svh\)/);
  assert.match(pages[0], /\.karui-intro::after \{ content: ""; flex: none; height: var\(--karui-intro-under\); \}/);
  // The seal is on the first screen only: the hero below no longer has a small one.
  // /hanko, with the longer explanation, is still there and inks in the same way.
  assert.doesNotMatch(pages[0], /karui-hero-seal|karui-hero-stamped|karui-seal-tagline\.png/);
  const hankoPage = await readOutputFile('hanko/index.html');
  assert.match(hankoPage, /<link rel="canonical" href="https:\/\/karui\.jp\/hanko">/);
  assert.match(hankoPage, /src="\/assets\/karui-seal-tagline-large\.png/);
  assert.match(hankoPage, /<script src="\/karui-seal-ink\.js\?v=1"><\/script>/);
  assert.match(hankoPage, /<a class="karui-hanko-close" href="\/"/);
  assert.match(await readOutputFile('karui-seal-ink.js'), /window\.karuiInkIn = /);
  assert.doesNotMatch(qrPage, /data-label-en="QR Code"/);
});

test('publishes llms.txt with links to pages that exist', async () => {
  const llms = await readOutputFile('llms.txt');
  assert.match(llms, /^# Karui\n\n> /);
  const routes = [...llms.matchAll(/\]\(https:\/\/karui\.jp\/([a-z0-9/-]*)\)/g)].map((match) => match[1]);
  assert.deepEqual(routes, ['guides/unwanted-notifications', 'guides/unsent-messages', 'guides/notification-history', 'specs', 'technotes/kn001', 'technotes/kn002', 'technotes/kn004', 'technotes/kn005', 'technotes/kn006', 'technotes/kn007', 'technotes/kn008', 'technotes/kn009', 'technotes/kn010', 'technotes/kn011', '', 'cloud', 'changelog', 'support', 'known-issues', 'privacy', 'technotes', 'guides', 'acknowledgements']);
  for (const route of routes) {
    await readOutputFile(route ? `${route}/index.html` : 'index.html');
  }
  assert.match(await readOutputFile('_headers'), /\/llms\.txt\n\s+Content-Type: text\/plain; charset=utf-8/);
});

test('builds Tech Specs and the Technical Notes, linked from every page', async () => {
  const specsPage = await readOutputFile('specs/index.html');
  const technotesPage = await readOutputFile('technotes/index.html');
  const kn001Page = await readOutputFile('technotes/kn001/index.html');
  const kn002Page = await readOutputFile('technotes/kn002/index.html');
  const kn004Page = await readOutputFile('technotes/kn004/index.html');
  const kn005Page = await readOutputFile('technotes/kn005/index.html');
  const kn006Page = await readOutputFile('technotes/kn006/index.html');
  const kn007Page = await readOutputFile('technotes/kn007/index.html');
  const kn008Page = await readOutputFile('technotes/kn008/index.html');
  const kn009Page = await readOutputFile('technotes/kn009/index.html');
  const kn010Page = await readOutputFile('technotes/kn010/index.html');
  const kn011Page = await readOutputFile('technotes/kn011/index.html');

  assert.match(specsPage, /<h1[^>]*>Tech Specs<\/h1>/);
  assert.match(technotesPage, /<h1[^>]*>Technical Notes<\/h1>/);
  assert.match(kn001Page, /<h1[^>]*>KN001: Apple’s On-Device Model Refuses Most of Karui’s Background Requests Unless the iPhone Is Plugged In<\/h1>/);
  assert.match(kn001Page, /<link rel="canonical" href="https:\/\/karui\.jp\/technotes\/kn001">/);
  assert.match(kn001Page, /src="\/assets\/karui-icon-bell\.jpg\?v=\d+"/);
  assert.match(technotesPage, /href="\/technotes\/kn001"/);
  assert.match(technotesPage, /href="\/technotes\/kn002"/);
  assert.match(kn002Page, /<h1[^>]*>KN002: Get a Second Private Cloud Compute Budget With a Shortcut<\/h1>/);
  assert.match(kn002Page, /<link rel="canonical" href="https:\/\/karui\.jp\/technotes\/kn002">/);
  assert.match(kn001Page, /href="\/technotes\/kn002"/);
  assert.doesNotMatch(technotesPage, /kn003/);
  assert.match(technotesPage, /href="\/technotes\/kn004"/);
  assert.match(kn004Page, /<h1[^>]*>KN004: Karui Connects Only to Apple by Default, and You Can Check It Yourself<\/h1>/);
  assert.match(kn004Page, /<link rel="canonical" href="https:\/\/karui\.jp\/technotes\/kn004">/);
  assert.match(kn004Page, /href="\/technotes\/kn002"/);
  assert.match(technotesPage, /href="\/technotes\/kn005"/);
  assert.match(kn005Page, /<h1[^>]*>KN005: Only Apple’s Fast Translation Model Is Quick Enough for Notifications<\/h1>/);
  assert.match(kn005Page, /<link rel="canonical" href="https:\/\/karui\.jp\/technotes\/kn005">/);
  assert.match(technotesPage, /href="\/technotes\/kn006"/);
  assert.match(kn006Page, /<h1[^>]*>KN006: Frontier Models Beat Private Cloud Compute at Categorizing Notifications<\/h1>/);
  assert.match(kn006Page, /<link rel="canonical" href="https:\/\/karui\.jp\/technotes\/kn006">/);
  assert.match(kn006Page, /href="\/technotes\/kn004"/);
  assert.match(technotesPage, /href="\/technotes\/kn007"/);
  assert.match(kn007Page, /<h1[^>]*>KN007: While Using Karui, I Picked Up My iPhone to Glance a Third Less Often<\/h1>/);
  assert.match(kn007Page, /<link rel="canonical" href="https:\/\/karui\.jp\/technotes\/kn007">/);
  assert.match(kn007Page, /<figure class="karui-viz" id="kn007-chart">/);
  assert.match(kn007Page, /<noscript><img src="\/assets\/karui-kn007-phone-checks-en\.png"/);
  assert.match(technotesPage, /href="\/technotes\/kn008"/);
  assert.match(kn008Page, /<h1[^>]*>KN008: Six Times Faster On-Device Categorization With a Yes\/No Question<\/h1>/);
  assert.match(kn008Page, /<link rel="canonical" href="https:\/\/karui\.jp\/technotes\/kn008">/);
  assert.match(kn008Page, /href="\/technotes\/kn006"/);
  assert.match(kn008Page, /href="\/technotes\/kn009"/);
  assert.match(technotesPage, /href="\/technotes\/kn009"/);
  assert.match(kn009Page, /<h1[^>]*>KN009: Apple’s On-Device Model Catches More Important Notifications Than Three Larger Open Models<\/h1>/);
  assert.match(kn009Page, /<link rel="canonical" href="https:\/\/karui\.jp\/technotes\/kn009">/);
  assert.match(kn009Page, /href="\/technotes\/kn008"/);
  assert.match(technotesPage, /href="\/technotes\/kn010"/);
  assert.match(technotesPage, /href="\/technotes\/kn011"/);
  assert.match(kn011Page, /<h1[^>]*>KN011: Apple’s On-Device Model isn’t Strong Enough for Some Karui Features<\/h1>/);
  assert.match(kn011Page, /<link rel="canonical" href="https:\/\/karui\.jp\/technotes\/kn011">/);
  assert.match(kn011Page, /href="\/technotes\/kn010"/);
  assert.match(await readOutputFile('ja/technotes/kn011/index.html'), /<h1[^>]*>KN011：/);
  assert.match(kn010Page, /<h1[^>]*>KN010: Karui Private Cloud Has Switched to Tinfoil Private Intelligence<\/h1>/);
  assert.match(kn010Page, /<link rel="canonical" href="https:\/\/karui\.jp\/technotes\/kn010">/);
  assert.match(kn010Page, /href="\/technotes\/kn006"/);
  assert.match(kn010Page, /href="\/cloud"/);
  // Its own card when shared, in each language, not the site's.
  assert.match(kn010Page, /<meta property="og:image" content="https:\/\/karui\.jp\/assets\/karui-kn010-social\.png\?v=\d+"/);
  assert.match(kn010Page, /<meta name="twitter:image" content="https:\/\/karui\.jp\/assets\/karui-kn010-social\.png\?v=\d+"/);
  assert.match(await readOutputFile('ja/technotes/kn010/index.html'), /<meta property="og:image" content="https:\/\/karui\.jp\/assets\/karui-kn010-social-ja\.png\?v=\d+"/);
  await access(path.join(outputDirectory, 'assets', 'karui-kn010-social.png'));
  await access(path.join(outputDirectory, 'assets', 'karui-kn010-social-ja.png'));
  assert.match(specsPage, /href="\/technotes\/kn001"/);

  // The lightning talk lives beside the notes, linked from the notes' page only.
  const talkPage = await readOutputFile('technotes/lightning-talk/index.html');
  assert.match(talkPage, /<h1[^>]*>Lightning Talk: Apple Intelligence in the Background<\/h1>/);
  assert.match(talkPage, /<link rel="canonical" href="https:\/\/karui\.jp\/technotes\/lightning-talk">/);
  assert.equal([...talkPage.matchAll(/class="karui-slide"/g)].length, 4);
  // Projected, a link does nothing: the slides name their sources without linking them.
  const slidesStart = talkPage.indexOf('class="karui-talk"');
  assert.doesNotMatch(talkPage.slice(slidesStart, talkPage.indexOf('</section>', slidesStart)), /<a /);
  assert.match(technotesPage, /href="\/technotes\/lightning-talk"[^>]*>Lightning Talk: Apple Intelligence in the Background</);
  for (const page of [kn001Page, kn005Page, talkPage]) {
    assert.doesNotMatch(page, /href="\/technotes\/lightning-talk"/);
  }

  const pages = await Promise.all(
    ['index.html', 'privacy/index.html', 'support/index.html', 'acknowledgements/index.html', 'changelog/index.html'].map(readOutputFile),
  );
  for (const page of pages) {
    assert.match(page, /href="\/specs"/);
    assert.match(page, /href="\/technotes"/);
    assert.doesNotMatch(page, /href="\/technotes\/lightning-talk"/);
    assert.doesNotMatch(page, /href="karui-(specs|technotes|technote-kn001)\.html"/);
  }
  for (const page of [specsPage, technotesPage, kn001Page, kn002Page, kn004Page, kn005Page, kn006Page, kn007Page, kn008Page, kn009Page, kn010Page, kn011Page, talkPage]) {
    assert.doesNotMatch(page, /href="karui-[a-z0-9-]+\.html"/);
  }
});

test('copies every asset a built page refers to', async () => {
  const files = await readdir(outputDirectory, { recursive: true });
  const pages = await Promise.all(files.filter((file) => file.endsWith('.html')).map(readOutputFile));
  const assets = new Set(pages.flatMap((page) => [...page.matchAll(/"\/assets\/([^"?]+)/g)].map((match) => match[1])));
  assert.ok(assets.has('karui-glass-icon.png'));
  assert.ok(assets.has('karui-bell-favicon.png'));
  assert.ok(assets.has('karui-bell-icon.png'));
  for (const asset of assets) {
    await access(path.join(outputDirectory, 'assets', asset));
  }
});

test('publishes robots.txt, a sitemap of built pages, and a real 404 page', async () => {
  const robots = await readOutputFile('robots.txt');
  assert.match(robots, /^User-agent: \*\nAllow: \/$/m);
  assert.match(robots, /^Sitemap: https:\/\/karui\.jp\/sitemap\.xml$/m);
  assert.doesNotMatch(robots, /Disallow/);

  const sitemap = await readOutputFile('sitemap.xml');
  assert.match(sitemap, /^<\?xml version="1\.0" encoding="UTF-8"\?>\n<urlset xmlns="http:\/\/www\.sitemaps\.org\/schemas\/sitemap\/0\.9">/);
  const routes = [...sitemap.matchAll(/<loc>https:\/\/karui\.jp\/([a-z0-9/-]*)<\/loc>/g)].map((match) => match[1]);
  assert.ok(routes.includes('') && routes.includes('specs') && routes.includes('technotes/kn007'));
  assert.ok(!routes.includes('qr'));
  for (const route of routes) {
    await readOutputFile(route ? `${route}/index.html` : 'index.html');
  }

  const notFound = await readOutputFile('404.html');
  assert.match(notFound, /<meta name="robots" content="noindex">/);
  assert.match(notFound, /href="\/"/);
  assert.match(notFound, /href="\/sasu-common\.css\?v=\d+"/);
});

test('describes Karui in schema.org structured data on the home page', async () => {
  const homePage = await readOutputFile('index.html');
  const blocks = [...homePage.matchAll(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/g)];
  assert.equal(blocks.length, 1);
  const data = JSON.parse(blocks[0][1]);
  assert.equal(data['@type'], 'SoftwareApplication');
  assert.equal(data.name, 'Karui');
  assert.equal(data.url, 'https://karui.jp/');
  assert.equal(data.offers.price, '0');
  assert.match(data.downloadUrl, /^https:\/\/apps\.apple\.com\/app\/karui-notifications\/id6814134614$/);
});

// The labeled elements of a built page, as [opening tag, text or content].
function labeledElements(page) {
  return [...page.matchAll(/<([a-zA-Z][a-zA-Z0-9-]*)\b[^>]*\bdata-label-en="[^"]*"[^>]*>/g)].map((match) => {
    const [tag, name] = match;
    if (name.toLowerCase() === 'meta') return [tag, tag.match(/\scontent="([^"]*)"/)[1]];
    const rest = page.slice(match.index + tag.length);
    return [tag, rest.slice(0, rest.indexOf(`</${name}>`))];
  });
}

test('builds a page per language with every label translated ahead of time', async () => {
  const pages = [
    ['ja/index.html', 'ja'], ['ko/index.html', 'ko'], ['de/index.html', 'de'],
    ['ja/specs/index.html', 'ja'], ['ja/privacy/index.html', 'ja'], ['ja/changelog/index.html', 'ja'],
    ['ja/technotes/kn006/index.html', 'ja'], ['ja/mac/index.html', 'ja'],
  ];
  for (const [file, language] of pages) {
    const page = await readOutputFile(file);
    assert.match(page, new RegExp(`<html lang="${language}">`), file);
    const elements = labeledElements(page);
    assert.ok(elements.length > 0, file);
    for (const [tag, text] of elements) {
      const label = tag.match(new RegExp(`\\sdata-label-${language}="([^"]*)"`))?.[1];
      if (label === undefined) continue;
      assert.equal(text, tag.startsWith('<meta') ? label : label.replaceAll('<', '&lt;').replaceAll('>', '&gt;'), `${file}: ${tag.slice(0, 80)}`);
    }
    assert.match(page, new RegExp(`setLanguage\\('${language}', false\\);`), file);
    assert.doesNotMatch(page, /setLanguage\(localStorage\.getItem\('karui-language'\)/, file);
  }
  const japaneseHome = await readOutputFile('ja/index.html');
  assert.match(japaneseHome, /<title>Karui：送信取り消しされたメッセージも読める。迷惑通知は消音。<\/title>/);
  assert.match(japaneseHome, /<option value="ja" selected>/);
  assert.match(await readOutputFile('ja/specs/index.html'), /aria-label="Switch to English">English<\/button>/);
});

test('links every language version with hreflang, its own canonical URL, and the switch', async () => {
  const englishHome = await readOutputFile('index.html');
  for (const [code, href] of [['en', '/'], ['ja', '/ja'], ['ko', '/ko'], ['de', '/de'], ['x-default', '/']]) {
    assert.match(englishHome, new RegExp(`<link rel="alternate" hreflang="${code}" href="https://karui\\.jp${href}">`));
  }
  assert.match(englishHome, /<link rel="canonical" href="https:\/\/karui\.jp\/">/);
  assert.match(englishHome, /setLanguage\(localStorage\.getItem\('karui-language'\) \|\| preferredLanguage\(\), false\);/);
  assert.match(englishHome, /languageSelect\.addEventListener\('change', \(\) => switchLanguage\(languageSelect\.value\)\);/);

  const japaneseSpecs = await readOutputFile('ja/specs/index.html');
  assert.match(japaneseSpecs, /<link rel="canonical" href="https:\/\/karui\.jp\/ja\/specs">/);
  assert.match(japaneseSpecs, /<meta property="og:url" content="https:\/\/karui\.jp\/ja\/specs"/);
  assert.match(japaneseSpecs, /<link rel="alternate" hreflang="en" href="https:\/\/karui\.jp\/specs">/);
  assert.match(japaneseSpecs, /const languagePages = \{"en":"\/specs","ja":"\/ja\/specs"\};/);
  assert.match(japaneseSpecs, /href="\/ja\/privacy"/);
  assert.doesNotMatch(japaneseSpecs, /href="\/privacy"/);

  // Korean and German exist only for the home page, so its links go to the English pages.
  const koreanHome = await readOutputFile('ko/index.html');
  assert.match(koreanHome, /href="\/privacy"/);
  assert.doesNotMatch(koreanHome, /href="\/ko\/privacy"/);

  const sitemap = await readOutputFile('sitemap.xml');
  for (const loc of ['https://karui.jp/ja', 'https://karui.jp/ko', 'https://karui.jp/de', 'https://karui.jp/ja/technotes/kn007']) {
    assert.match(sitemap, new RegExp(`<loc>${loc.replaceAll('.', '\\.')}</loc>`));
  }
});

test('builds the guides in English and Japanese, linked from every page footer', async () => {
  for (const [route, title, japaneseTitle] of [
    ['guides/unwanted-notifications', 'How to Stop Unwanted Notifications on iPhone', 'iPhoneの迷惑通知を止める方法'],
    ['guides/unsent-messages', 'How to See Unsent Messages on iPhone (iOS 27)', 'iPhoneで送信取り消しされたメッセージを見る方法（iOS 27）'],
    ['guides/notification-history', 'How to See Your Notification History on iPhone', 'iPhoneで通知の履歴を見る方法'],
  ]) {
    const english = await readOutputFile(`${route}/index.html`);
    const japanese = await readOutputFile(`ja/${route}/index.html`);
    assert.match(english, new RegExp(`<h1[^>]*>${title.replace(/[()]/g, '\\$&')}</h1>`));
    assert.match(japanese, new RegExp(`<title>${japaneseTitle}</title>`));
    assert.match(japanese, new RegExp(`<h1[^>]*>${japaneseTitle}</h1>`));
    assert.match(english, /href="https:\/\/apps\.apple\.com\/app\/karui-notifications\/id6814134614"/);
    assert.match(english, /href="\/guides"/);
    assert.match(japanese, /href="\/ja\/guides"/);
  }
  assert.match(await readOutputFile('guides/index.html'), /href="\/guides\/unsent-messages"/);
  // The home page links straight to the two guides people search for.
  for (const guide of ['unsent-messages', 'notification-history']) {
    assert.match(await readOutputFile('index.html'), new RegExp(`href="/guides/${guide}"`));
    assert.match(await readOutputFile('ja/index.html'), new RegExp(`href="/ja/guides/${guide}"`));
  }
  for (const file of ['index.html', 'specs/index.html', 'support/index.html', 'technotes/kn007/index.html']) {
    assert.match(await readOutputFile(file), /<p class="footer-links">.*href="\/guides"/, file);
  }
  assert.match(await readOutputFile('ja/index.html'), /href="\/ja\/guides"/);
  assert.match(await readOutputFile('ko/index.html'), />가이드</);
});

test('builds the Karui Private Cloud page in English and Japanese, linked from every page footer', async () => {
  const page = await readOutputFile('cloud/index.html');
  assert.match(page, /<h1[^>]*>Karui Private Cloud<\/h1>/);
  assert.match(page, /<link rel="canonical" href="https:\/\/karui\.jp\/cloud">/);
  // Its own card when shared, not the site's.
  assert.match(page, /<meta property="og:image" content="https:\/\/karui\.jp\/assets\/karui-cloud-social\.png\?v=\d+">/);
  await access(path.join(outputDirectory, 'assets', 'karui-cloud-social.png'));
  // The three things it's for, and where the first two are measured.
  assert.match(page, />About 30% fewer mistakes than Apple Intelligence</);
  assert.match(page, /<a href="\/technotes\/kn010"[^>]*>KN010: /);
  // An open model in an enclave the iPhone verifies; OpenAI's is named only for the
  // versions that still ask it.
  assert.match(page, /hardware enclave operated by <\/span><a href="https:\/\/tinfoil\.sh"[^>]*>Tinfoil<\/a>/);
  assert.match(page, /Karui 1\.3\.1 and earlier, and Karui for Mac 1\.3\.0 and earlier, send the same data through Karui’s server to OpenAI’s decision model/);
  // The privacy policy says the same, links the note that lists the limits, and
  // still says what versions from before the change send.
  const privacyPage = await readOutputFile('privacy/index.html');
  assert.match(privacyPage, /hardware enclave operated by Tinfoil/);
  // The opening names the enclave; OpenAI comes up only for earlier versions.
  assert.doesNotMatch(privacyPage, /sends limited data through a server of ours to OpenAI, as described below/);
  assert.match(privacyPage, /Karui Private Cloud encrypts your notifications on your iPhone to be categorized in a hardware enclave operated by Tinfoil, as described below/);
  assert.match(privacyPage, /<a href="\/technotes\/kn010"[^>]*>Technical Note KN010<\/a>/);
  assert.match(privacyPage, />Karui 1\.3\.1 and earlier, and Karui for Mac 1\.3\.0 and earlier, send/);
  assert.match(page, />Keeps categorizing when your iPhone is unplugged and Karui is in the background</);
  assert.match(page, /<a href="\/technotes\/kn001"[^>]*>KN001: /);
  assert.match(page, />Free for now, up to 500 notifications a day</);
  assert.match(page, /<a href="\/privacy"[^>]*>Privacy Policy<\/a>/);

  const japanesePage = await readOutputFile('ja/cloud/index.html');
  assert.match(japanesePage, />当面は無料、1日500件の通知まで</);
  assert.doesNotMatch(japanesePage, />Free for now, up to 500 notifications a day</);

  for (const route of ['index.html', 'mac/index.html', 'privacy/index.html', 'changelog/index.html', 'support/index.html', 'specs/index.html', 'technotes/index.html', 'technotes/kn009/index.html', 'guides/index.html', 'acknowledgements/index.html']) {
    assert.match(await readOutputFile(route), /<p class="footer-links">.*<a href="\/cloud"[^>]*>Karui Private Cloud<\/a>/, route);
  }
  // Not a link to itself.
  assert.doesNotMatch(page, /<p class="footer-links">.*<a href="\/cloud"/);
});

test('publishes latest-release.json for the portfolio desk accessory without pending builds or no-changes lines', async () => {
  const [distRaw, rootRaw, headers] = await Promise.all([
    readOutputFile('latest-release.json'),
    readFile(path.join(rootDirectory, 'data', 'karui-latest.json'), 'utf8'),
    readOutputFile('_headers'),
  ]);
  assert.equal(distRaw, rootRaw);
  const release = JSON.parse(distRaw);
  assert.match(release.version, /^\d+\.\d+(?:\.\d+)?$/);
  assert.ok(release.date.length > 0);
  assert.ok(release.notes.en.length > 0);
  assert.equal(release.notes.en.length, release.notes.ja.length);
  for (const note of [...release.notes.en, ...release.notes.ja]) {
    assert.doesNotMatch(note, /No changes since the previous build|前のビルドからの変更はありません/);
    assert.doesNotMatch(note, /&(?:quot|apos|amp|lt|gt|#x?[0-9a-f]+);/i);
  }
  assert.match(headers, /\/latest-release\.json[\s\S]*Access-Control-Allow-Origin: \*/);
});

test('lists Apple Intelligence’s tight quotas on Known Issues, with what to do about them', async () => {
  const [english, japanese] = await Promise.all([readOutputFile('known-issues/index.html'), readOutputFile('ja/known-issues/index.html')]);
  // First on the page, since it affects every notification a model would have categorized.
  assert.match(english, /Karui 1\.3\.1<\/p>\s*<\/section>\s*<section class="karui-section">\s*<h2[^>]*>Apple Intelligence’s quotas are tight, so some notifications may be categorized by simple rules<\/h2>/);
  assert.match(english, /<a href="\/technotes\/kn001"[^>]*>KN001: [^<]*<\/a>/);
  assert.match(english, /<li><span[^>]*>Turn on <\/span><a href="\/cloud"[^>]*>Karui Private Cloud<\/a>/);
  assert.match(japanese, /<h2[^>]*>Apple Intelligenceの利用上限が厳しく、一部の通知は簡単なルールで分類されることがある<\/h2>/);
  assert.match(japanese, /<a href="\/ja\/technotes\/kn001"[^>]*>KN001：[^<]*<\/a><span[^>]*>にあります。<\/span>/);
  assert.match(japanese, /<li><span[^>]*><\/span><a href="\/ja\/cloud"[^>]*>Karui Private Cloud<\/a><span[^>]*>をKaruiの設定でオンにする。/);
});
