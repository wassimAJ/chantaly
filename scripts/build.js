import * as esbuild from 'esbuild'
import { cpSync, readFileSync, writeFileSync } from 'node:fs'
import { pathToFileURL } from 'node:url'

export async function build(watch = false) {
  cpSync('public', 'dist', { recursive: true })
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
  if (!watch) return esbuild.build(options)
  const context = await esbuild.context(options)
  await context.rebuild()
  await context.watch()
  return context
}
if (import.meta.url === pathToFileURL(process.argv[1]).href) await build()
