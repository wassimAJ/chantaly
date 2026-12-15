// Run "node scripts/icons.js" after changing public/favicon.svg.
import { readFile, writeFile } from 'node:fs/promises'
import sharp from 'sharp'

const asset = (name) => new URL('../public/' + name, import.meta.url)
const source = await readFile(asset('favicon.svg'))
const render = (size) => sharp(source, { density: 288 }).resize(size, size).ensureAlpha()

for (const size of [96, 192, 512]) {
  const name = size === 96 ? 'favicon-96x96.png' : 'icon-' + size + '.png'
  await writeFile(asset(name), await render(size).png().toBuffer())
}

// iOS applies its own corner mask.
await writeFile(
  asset('apple-touch-icon.png'),
  await render(180).flatten({ background: '#8c1d28' }).png().toBuffer(),
)

// Small ICO entries use bottom-up, 32-bit BGRA with a separate 1-bit transparency mask.
async function bitmap(size) {
  const pixels = await render(size).raw().toBuffer()
  const stride = Math.ceil(size / 32) * 4
  const bitmap = Buffer.alloc(40 + pixels.length + stride * size)
  bitmap.writeUInt32LE(40, 0)
  bitmap.writeUInt32LE(size, 4)
  bitmap.writeUInt32LE(size * 2, 8) // Color plane and mask.
  bitmap.writeUInt16LE(1, 12)
  bitmap.writeUInt16LE(32, 14)
  bitmap.writeUInt32LE(pixels.length, 20)
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const input = ((size - 1 - y) * size + x) * 4
      const output = 40 + (y * size + x) * 4
      bitmap[output] = pixels[input + 2]
      bitmap[output + 1] = pixels[input + 1]
      bitmap[output + 2] = pixels[input]
      bitmap[output + 3] = pixels[input + 3]
      if (pixels[input + 3] === 0) {
        bitmap[40 + pixels.length + stride * y + (x >> 3)] |= 128 >> (x % 8)
      }
    }
  }
  return bitmap
}

const sizes = [16, 32, 48, 64, 256]
const directory = Buffer.alloc(6 + sizes.length * 16)
directory.writeUInt16LE(1, 2)
directory.writeUInt16LE(sizes.length, 4)
const frames = [directory]
let offset = directory.length
for (const [index, size] of sizes.entries()) {
  const frame = size === 256 ? await render(size).png().toBuffer() : await bitmap(size)
  const entry = 6 + index * 16
  directory[entry] = directory[entry + 1] = size % 256
  directory.writeUInt16LE(1, entry + 4)
  directory.writeUInt16LE(32, entry + 6)
  directory.writeUInt32LE(frame.length, entry + 8)
  directory.writeUInt32LE(offset, entry + 12)
  frames.push(frame)
  offset += frame.length
}
await writeFile(asset('favicon.ico'), Buffer.concat(frames))
