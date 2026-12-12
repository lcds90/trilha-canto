// Gera public/icon.svg (a arte do 🎶, de src/lib/logoArt.ts), os PNGs do PWA e o favicon.ico
// usando o Chromium do Playwright. Uso: npm run icons
import { chromium } from 'playwright'
import { writeFile } from 'node:fs/promises'
import { fileURLToPath } from 'node:url'
import path from 'node:path'
import { INSTALL_ICON_OPTS, renderLogoSvg } from '../src/lib/logoArt.ts'

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')
const svg = renderLogoSvg('base', INSTALL_ICON_OPTS)
await writeFile(path.join(root, 'public/icon.svg'), svg)
console.log('✔ icon.svg')

const targets = [
  { file: 'pwa-64x64.png', size: 64 },
  { file: 'pwa-192x192.png', size: 192 },
  { file: 'pwa-512x512.png', size: 512 },
  { file: 'maskable-icon-512x512.png', size: 512 },
  { file: 'apple-touch-icon-180x180.png', size: 180 },
]

/** ICO com um único payload PNG (48x48). */
function pngToIco(png, size) {
  const head = Buffer.alloc(22)
  head.writeUInt16LE(0, 0); head.writeUInt16LE(1, 2); head.writeUInt16LE(1, 4)
  head[6] = size; head[7] = size; head[8] = 0; head[9] = 0
  head.writeUInt16LE(1, 10); head.writeUInt16LE(32, 12)
  head.writeUInt32LE(png.length, 14); head.writeUInt32LE(22, 18)
  return Buffer.concat([head, png])
}

const browser = await chromium.launch()
const page = await browser.newPage()
async function shot(size) {
  await page.setViewportSize({ width: size, height: size })
  await page.setContent(
    `<html><body style="margin:0;background:#080816"><div style="width:${size}px;height:${size}px">${svg.replace('<svg ', `<svg width="${size}" height="${size}" `)}</div></body></html>`,
  )
  return page.screenshot({ omitBackground: false })
}
for (const { file, size } of targets) {
  await writeFile(path.join(root, 'public', file), await shot(size))
  console.log('✔', file)
}
await writeFile(path.join(root, 'public/favicon.ico'), pngToIco(await shot(48), 48))
console.log('✔ favicon.ico')
await browser.close()
