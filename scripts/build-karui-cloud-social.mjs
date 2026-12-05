import { readFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import sharp from 'sharp';

// A card for sharing Karui Private Cloud: Karui's icon, the name, what it does, the
// one number worth quoting, the 通知をかるく seal, and the History screen. In the family of karui-social.png
// (build-karui-social.mjs), for a post about Karui Private Cloud, not the site's default.
const rootDirectory = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const iconPath = path.join(rootDirectory, 'assets', 'karui-glass-icon.png');
const screenPath = path.join(rootDirectory, 'assets', 'karui-demo-en-1.jpg');
const sealPath = path.join(rootDirectory, 'assets', 'karui-seal-tagline-large.png');
const outputPath = path.join(rootDirectory, 'assets', 'karui-cloud-social.png');
const width = 1200;
const height = 630;
const iconSize = 88;
const iconCornerRadius = 20;
const iconTop = 132;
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

// The screen runs off the bottom edge.
const screen = await sharp(await readFile(screenPath)).resize({ width: screenWidth }).toBuffer();
const { height: screenHeight } = await sharp(screen).metadata();
const croppedScreen = await sharp(screen)
  .extract({ left: 0, top: 0, width: screenWidth, height: Math.min(screenHeight, height - screenTop) })
  .toBuffer();

// The 通知をかるく seal, as on the site's card. Multiplied so its white paper drops out
// and only the ink shows.
const seal = await sharp(await readFile(sealPath)).resize({ height: sealHeight }).png().toBuffer();

const background = Buffer.from(`
<svg width="${width}" height="${height}" viewBox="0 0 ${width} ${height}" xmlns="http://www.w3.org/2000/svg">
  <rect width="${width}" height="${height}" fill="#ffffff"/>
  <text x="${80 + iconSize + 24}" y="${iconTop + 58}" font-family="Verdana" font-weight="bold" font-size="38" fill="${ink}">Karui Private Cloud</text>
  <text x="82" y="${iconTop + iconSize + 50}" font-family="Verdana" font-size="21" fill="${navy}">An open model in a verified enclave</text>
  <text x="82" y="${iconTop + iconSize + 78}" font-family="Verdana" font-size="21" fill="${navy}">categorizes your notifications.</text>
  <text x="80" y="${iconTop + iconSize + 150}" font-family="Verdana" font-weight="bold" font-size="40" fill="${navy}">30% fewer mistakes</text>
  <text x="82" y="${iconTop + iconSize + 212}" font-family="Verdana" font-size="20" fill="${muted}">Optional. Off by default.</text>
  <text x="82" y="${iconTop + iconSize + 240}" font-family="Verdana" font-size="20" fill="${muted}">Free for now, up to 300 a day.</text>
</svg>
`);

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
