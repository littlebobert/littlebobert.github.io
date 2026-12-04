import { readFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import sharp from 'sharp';

// Cards for sharing KN010, one for the English page and one for the Japanese: Karui's
// icon, the note's title read down the card (Karui Cloud / is switching to / the name), the 通知をかるく seal, and the History screen in that
// language. In the family of karui-social.png (build-karui-social.mjs). Tinfoil is named
// in words only; the cards carry none of its marks.
const rootDirectory = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const iconPath = path.join(rootDirectory, 'assets', 'karui-glass-icon.png');
const sealPath = path.join(rootDirectory, 'assets', 'karui-seal-tagline-large.png');
const width = 1200;
const height = 630;
const iconSize = 88;
const iconCornerRadius = 20;
const iconTop = 104;
const screenWidth = 440;
const screenTop = 70;
const sealHeight = 300;
const ink = '#0E1530';
const navy = '#1B2A5C';
const muted = '#5A6380';

const roundedCornerMask = Buffer.from(`
<svg width="${iconSize}" height="${iconSize}" viewBox="0 0 ${iconSize} ${iconSize}" xmlns="http://www.w3.org/2000/svg">
  <rect width="${iconSize}" height="${iconSize}" rx="${iconCornerRadius}" fill="#ffffff"/>
</svg>
`);
const icon = await sharp(await readFile(iconPath))
  .resize(iconSize, iconSize, { fit: 'cover' })
  .composite([{ input: roundedCornerMask, blend: 'dest-in' }])
  .png()
  .toBuffer();

// The 通知をかるく seal, as on the site's card. Multiplied so its white paper drops out
// and only the ink shows.
const seal = await sharp(await readFile(sealPath)).resize({ height: sealHeight }).png().toBuffer();

const japaneseFont = 'Hiragino Sans, Hiragino Kaku Gothic ProN';
const textTop = iconTop + iconSize;
const cards = [
  {
    screen: 'karui-demo-en-1.jpg',
    output: 'karui-kn010-social.png',
    text: `
  <text x="82" y="${textTop + 76}" font-family="Verdana" font-size="34" fill="${navy}">is switching to</text>
  <text x="80" y="${textTop + 144}" font-family="Verdana" font-weight="bold" font-size="50" fill="${ink}">Tinfoil Private</text>
  <text x="80" y="${textTop + 204}" font-family="Verdana" font-weight="bold" font-size="50" fill="${ink}">Intelligence</text>
  <text x="82" y="${textTop + 286}" font-family="Verdana" font-size="20" fill="${muted}">Technical Note KN010</text>`,
  },
  {
    // Japanese puts the verb last, so the small line follows the name.
    screen: 'karui-demo-ja-1.jpg',
    output: 'karui-kn010-social-ja.png',
    text: `
  <text x="80" y="${textTop + 90}" font-family="Verdana" font-weight="bold" font-size="50" fill="${ink}">Tinfoil Private</text>
  <text x="80" y="${textTop + 150}" font-family="Verdana" font-weight="bold" font-size="50" fill="${ink}">Intelligence</text>
  <text x="82" y="${textTop + 212}" font-family="${japaneseFont}" font-size="34" fill="${navy}">に切り替えます</text>
  <text x="82" y="${textTop + 286}" font-family="${japaneseFont}" font-size="20" fill="${muted}">技術ノート KN010</text>`,
  },
];

for (const card of cards) {
  // The screen runs off the bottom edge.
  const screen = await sharp(await readFile(path.join(rootDirectory, 'assets', card.screen))).resize({ width: screenWidth }).toBuffer();
  const { height: screenHeight } = await sharp(screen).metadata();
  const croppedScreen = await sharp(screen)
    .extract({ left: 0, top: 0, width: screenWidth, height: Math.min(screenHeight, height - screenTop) })
    .toBuffer();

  const background = Buffer.from(`
<svg width="${width}" height="${height}" viewBox="0 0 ${width} ${height}" xmlns="http://www.w3.org/2000/svg">
  <rect width="${width}" height="${height}" fill="#ffffff"/>
  <text x="${80 + iconSize + 24}" y="${iconTop + 60}" font-family="Verdana" font-weight="bold" font-size="50" fill="${ink}">Karui Cloud</text>${card.text}
</svg>
`);

  const outputPath = path.join(rootDirectory, 'assets', card.output);
  await sharp(background)
    .composite([
      { input: icon, left: 80, top: iconTop },
      { input: croppedScreen, left: width - screenWidth - 50, top: screenTop },
      // Where the site's card has it; the text keeps to the left of it.
      { input: seal, left: 580, top: 200, blend: 'multiply' },
    ])
    .png({ compressionLevel: 9 })
    .toFile(outputPath);

  console.log(`Created ${outputPath}`);
}
