import { readFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import sharp from 'sharp';

// The card, laid out as KN010's is (build-karui-kn010-social.mjs): the icon beside the
// name, the site's headline as the title, one line under it, the
// 通知をかるく seal and the History screen, since X no longer shows a link's title
// under the image.
const rootDirectory = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
// The app's icon, the ink-printed bell; the pages' own karui-icon.png stays the flat one.
const iconPath = path.join(rootDirectory, 'assets', 'karui-bell-icon.png');
const screenPath = path.join(rootDirectory, 'assets', 'karui-demo-en-1.jpg');
const sealPath = path.join(rootDirectory, 'assets', 'karui-seal-tagline-large.png');
const outputPath = path.join(rootDirectory, 'assets', 'karui-social.png');
const width = 1200;
const height = 630;
const iconSize = 88;
const iconCornerRadius = 20;
const iconTop = 92;
const screenWidth = 440;
const screenTop = 70;
const sealHeight = 300;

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

// The screen runs off the bottom edge.
const screen = await sharp(await readFile(screenPath)).resize({ width: screenWidth }).toBuffer();
const { height: screenHeight } = await sharp(screen).metadata();
const croppedScreen = await sharp(screen)
  .extract({ left: 0, top: 0, width: screenWidth, height: Math.min(screenHeight, height - screenTop) })
  .toBuffer();

// Multiplied so the seal's white paper drops out and only the ink shows.
const seal = await sharp(await readFile(sealPath)).resize({ height: sealHeight }).png().toBuffer();

const ink = '#0E1530';
const navy = '#1B2A5C';
const textTop = iconTop + iconSize;
// The headline keeps to the left of the seal: three lines at 38.
const background = Buffer.from(`
<svg width="${width}" height="${height}" viewBox="0 0 ${width} ${height}" xmlns="http://www.w3.org/2000/svg">
  <rect width="${width}" height="${height}" fill="#ffffff"/>
  <text x="${80 + iconSize + 24}" y="${iconTop + 60}" font-family="Verdana" font-weight="bold" font-size="50" fill="${ink}">Karui</text>
  <text x="80" y="${textTop + 88}" font-family="Verdana" font-weight="bold" font-size="38" fill="${ink}">See unsent messages.</text>
  <text x="80" y="${textTop + 138}" font-family="Verdana" font-weight="bold" font-size="38" fill="${ink}">Silence unimportant</text>
  <text x="80" y="${textTop + 188}" font-family="Verdana" font-weight="bold" font-size="38" fill="${ink}">notifications.</text>
  <text x="82" y="${textTop + 244}" font-family="Verdana" font-size="22" fill="${navy}">Free, private, and no sign-up.</text>
</svg>
`);

await sharp(background)
  .composite([
    { input: icon, left: 80, top: iconTop },
    { input: croppedScreen, left: width - screenWidth - 50, top: screenTop },
    { input: seal, left: 580, top: 200, blend: 'multiply' },
  ])
  .png({ compressionLevel: 9 })
  .toFile(outputPath);

console.log(`Created ${outputPath}`);
