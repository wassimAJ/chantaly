import { build } from './build.js'
import { start } from '../server/index.js'

await build(true)
await start({ development: true })
