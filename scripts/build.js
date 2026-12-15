import * as esbuild from 'esbuild'
import sharp from 'sharp'
import { cpSync, readFileSync, writeFileSync } from 'node:fs'
import { pathToFileURL } from 'node:url'

export async function build(watch = false) {
  cpSync('public', 'dist', { recursive: true })
  await sharp('public/assets/hero.webp')
    .resize(1200, 630, { fit: 'cover', position: 'right' })
    .jpeg({ quality: 87, mozjpeg: true })
    .toFile('dist/assets/share.jpg')
  const modules = [
    'react',
    'react-dom',
    'lucide-react',
    ...['dm-sans', 'fraunces', 'noto-naskh-arabic', 'noto-sans-arabic'].map(
      (name) => '@fontsource-variable/' + name,
    ),
  ]
  writeFileSync(
    'dist/licenses.txt',
    modules
      .map((name) => name + '\n' + readFileSync('node_modules/' + name + '/LICENSE', 'utf8'))
      .join('\n\n'),
  )
  const options = {
    entryPoints: { app: 'src/main.jsx' },
    bundle: true,
    format: 'esm',
    splitting: true,
    chunkNames: 'chunks/[name]-[hash]',
    outdir: 'dist',
    jsx: 'automatic',
    target: 'es2022',
    minify: !watch,
    assetNames: 'fonts/[name]-[hash]',
    loader: { '.woff2': 'file' },
    logLevel: 'info',
    define: { 'process.env.NODE_ENV': JSON.stringify(watch ? 'development' : 'production') },
  }
  const serverOptions = {
    entryPoints: ['server/render.jsx'],
    outfile: 'dist/render.cjs',
    platform: 'node',
    target: 'node24',
    packages: 'external',
    jsx: 'automatic',
    bundle: true,
  }
  const builds = [options, serverOptions]
  if (!watch) return Promise.all(builds.map((config) => esbuild.build(config)))
  const contexts = await Promise.all(builds.map((config) => esbuild.context(config)))
  await Promise.all(
    contexts.map(async (context) => {
      await context.rebuild()
      await context.watch()
    }),
  )
  return contexts
}
if (import.meta.url === pathToFileURL(process.argv[1]).href) await build()
