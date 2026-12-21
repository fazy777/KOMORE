// Usage: node generate-icons.js komore_icon.png <path to android/app/src/main/res>
const sharp = require('sharp');
const path = require('path');
const fs = require('fs');

const [src, resDir] = process.argv.slice(2);
if (!src || !resDir) {
  console.error('Usage: node generate-icons.js <icon.png> <res folder>');
  process.exit(1);
}

const sizes = { mdpi: 48, hdpi: 72, xhdpi: 96, xxhdpi: 144, xxxhdpi: 192 };

(async () => {
  for (const [name, size] of Object.entries(sizes)) {
    const dir = path.join(resDir, `mipmap-${name}`);
    fs.mkdirSync(dir, { recursive: true });
    const square = await sharp(src).resize(size, size).png().toBuffer();
    fs.writeFileSync(path.join(dir, 'ic_launcher.png'), square);
    const mask = Buffer.from(
      `<svg width="${size}" height="${size}"><circle cx="${size / 2}" cy="${size / 2}" r="${size / 2}"/></svg>`
    );
    await sharp(square)
      .composite([{ input: mask, blend: 'dest-in' }])
      .png()
      .toFile(path.join(dir, 'ic_launcher_round.png'));
    console.log('Created', dir);
  }
})();
