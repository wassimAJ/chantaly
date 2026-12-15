import sharp from 'sharp'
import { readFileSync, writeFileSync } from 'node:fs'

await sharp('public/assets/hero.webp')
  .resize(1200, 630, { fit: 'cover', position: 'right' })
  .jpeg({ quality: 87, mozjpeg: true })
  .toFile('public/assets/share.jpg')

const libraries = [
  'react',
  'react-dom',
  'lucide-react',
  ...['dm-sans', 'fraunces', 'noto-naskh-arabic', 'noto-sans-arabic'].map(
    (name) => '@fontsource-variable/' + name,
  ),
]
writeFileSync(
  'public/licenses.txt',
  libraries
    .map((name) => name + '\n' + readFileSync('node_modules/' + name + '/LICENSE', 'utf8'))
    .join('\n\n'),
)
