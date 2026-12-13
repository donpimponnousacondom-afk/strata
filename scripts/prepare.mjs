import { createHash } from 'node:crypto'
import { readFileSync, writeFileSync, readdirSync } from 'node:fs'

// Rebuild the two original demo images from small, ordered binary files.
// Never publish a partial image or silently replace a locally edited copy.
const assets = new URL('../assets/', import.meta.url)
const manifest = JSON.parse(readFileSync(new URL('manifest.json', assets), 'utf8'))
const digest = data => createHash('sha256').update(data).digest('hex')
for (const name of ['first.webp', 'skyline.png']) {
  const { sha256, parts } = manifest[name]
  const files = readdirSync(assets).filter(s => s.startsWith(name + '.part')).sort()
  if (files.length !== parts) throw Error('Missing or extra parts for ' + name)
  const data = Buffer.concat(files.map(f => readFileSync(new URL(f, assets))))
  if (digest(data) !== sha256) throw Error('Damaged source asset: ' + name)
  const target = new URL('../dist/' + name, import.meta.url)
  try {
    if (digest(readFileSync(target)) !== sha256)
      throw Error('Local edits detected. Move dist/' + name + ' aside before preparing the demo.')
  } catch (error) {
    if (error.code !== 'ENOENT') throw error
    writeFileSync(target, data)
  }
  console.log('Verified ' + name + ' (' + data.length + ' bytes)')
}
