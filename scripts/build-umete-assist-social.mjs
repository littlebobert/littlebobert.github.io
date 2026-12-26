import { readFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import sharp from 'sharp';

// Link previews for umete.jp/assist, one for the English page and one for the Japanese,
// in the family of umete-social.png (build-umete-social.mjs): the glass icon, the name,
// the pitch, and Umete Assist at work on an iPhone, on a site in the other language. The
// phones are the stills of the page's own clips, running off the top edge so that
// Umete's bar is large enough to read.
//
//     node scripts/build-umete-assist-social.mjs
const rootDirectory = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const asset = (name) => path.join(rootDirectory, 'assets', name);
const width = 1200;
const height = 630;
const iconSize = 112;
const iconCornerRadius = 26;
const phoneWidth = 420;
const phoneBottom = 34;
const ink = '#28251f';
const green = '#3f4d28';
const muted = '#6b665c';
const japaneseFont = 'Hiragino Sans, Hiragino Kaku Gothic ProN';

const icon = await sharp(await readFile(asset('umete-glass-icon.png')))
  .resize(iconSize, iconSize, { fit: 'cover' })
  .composite([{ input: Buffer.from(`<svg width="${iconSize}" height="${iconSize}" xmlns="http://www.w3.org/2000/svg"><rect width="${iconSize}" height="${iconSize}" rx="${iconCornerRadius}" fill="#fff"/></svg>`), blend: 'dest-in' }])
  .png()
  .toBuffer();

const cards = [
  {
    phone: 'umete-assist-trains.jpg',
    output: 'umete-assist-social.png',
    text: `
  <text x="80" y="306" font-family="Verdana" font-weight="bold" font-size="66" fill="${ink}">Umete Assist</text>
  <text x="82" y="376" font-family="Verdana" font-size="32" fill="${green}">Completes tasks on the web</text>
  <text x="82" y="420" font-family="Verdana" font-size="32" fill="${green}">for you, privately.</text>
  <text x="82" y="516" font-family="Verdana" font-size="24" fill="${muted}">Even on foreign-language websites.</text>`,
  },
  {
    phone: 'umete-assist-shelf.jpg',
    output: 'umete-assist-social-ja.png',
    text: `
  <text x="80" y="306" font-family="${japaneseFont}" font-weight="bold" font-size="64" fill="${ink}">Umeteアシスト</text>
  <text x="82" y="376" font-family="${japaneseFont}" font-size="32" fill="${green}">Web上の作業を、プライバシーを</text>
  <text x="82" y="424" font-family="${japaneseFont}" font-size="32" fill="${green}">守って代わりに。</text>
  <text x="82" y="516" font-family="${japaneseFont}" font-size="24" fill="${muted}">外国語のサイトでも使えます。</text>`,
  },
];

for (const card of cards) {
  const phone = await sharp(await readFile(asset(card.phone))).resize({ width: phoneWidth }).png().toBuffer();
  const { height: phoneHeight } = await sharp(phone).metadata();
  const shown = height - phoneBottom;
  const cropped = await sharp(phone).extract({ left: 0, top: phoneHeight - shown, width: phoneWidth, height: shown }).toBuffer();
  const background = Buffer.from(`
<svg width="${width}" height="${height}" viewBox="0 0 ${width} ${height}" xmlns="http://www.w3.org/2000/svg">
  <rect width="${width}" height="${height}" fill="#ffffff"/>${card.text}
</svg>`);
  await sharp(background)
    .composite([
      { input: icon, left: 80, top: 96 },
      { input: cropped, left: width - phoneWidth - 60, top: 0 },
    ])
    .png({ compressionLevel: 9 })
    .toFile(asset(card.output));
  console.log(`Created ${asset(card.output)}`);
}
