import assert from 'node:assert/strict'
import { readFileSync, readdirSync } from 'node:fs'
import { Script, createContext } from 'node:vm'
import { fileURLToPath } from 'node:url'

const root = new URL('../', import.meta.url)
const read = file => readFileSync(new URL(file, root), 'utf8')
const config = JSON.parse(read('vercel.json'))
assert.equal(config.outputDirectory, 'dist')
const site = new URL('dist/', root)
const files = readdirSync(site)
const html = read('dist/index.html')
const css = read('dist/style.css')
const guide = read('dist/AGENTS.md')
const scripts = Array.from(html.matchAll(/<script\s+src="([^"]+)"/g), m => m[1])
assert.deepEqual(scripts, [
  'icons.js', 'brush.js', 'separate.js', 'reveal.js',
  'studio.js', 'replay.js', 'export.js', 'projects.js'
])
const assets = new Set(['index.html', 'AGENTS.md', 'skyline.png'])
for (const [, path] of html.matchAll(/(?:src|href)="([^"]+)"/g)) {
  if (!path.startsWith('data:')) assets.add(path)
}
for (const [, path] of css.matchAll(/url\(["']?([^"')]+)["']?\)/g)) assets.add(path)
assert.deepEqual(files.sort(), [...assets].sort(), 'Check referenced and unexpected public files')
for (const asset of assets) assert(readFileSync(new URL(asset, site)).length > 0, asset)
const source = scripts.map(name => read('dist/' + name))
new Script(source.join('\n;\n'), { filename: 'studio-scripts.js' })
for (const name of scripts) new Script(read('dist/' + name), { filename: name })
console.log('Verified ' + files.length + ' public files and ' + scripts.length + ' scripts.')

// Exercise the actual project loader and serializer without starting the browser UI.
// The inert database leaves the startup callback waiting for a browser session.
const example = JSON.parse(guide.match(/```json\n([\s\S]*?)\n```/)[1])
const context = createContext({
  indexedDB: { open: () => ({}) },
  window: { addEventListener() {} },
  $: () => ({ options: [{ value: 'source-over' }] }),
  clamp: (v, min, max) => Math.min(max, Math.max(min, v)),
  reconstitute() {},
  setColor(c) { context.color = c },
  W: 0, H: 0, palette: undefined, color: '', duration: 0, outro: true
})
new Script(read('dist/projects.js'), { filename: fileURLToPath(new URL('projects.js', site)) }).runInContext(context)
context.begin = (layers, title, current) => Object.assign(context, { layers, title, current })
const roundtrip = async project => {
  await context.loadProject(structuredClone(project))
  assert.deepEqual(JSON.parse(JSON.stringify(context.pack())), project)
}
await roundtrip(example)
const second = structuredClone(example.layers[0])
second.id = 'second'
second.strokes[0].seq = 2
await roundtrip({ ...example, layers: [...example.layers, second], current: second.id })
await assert.rejects(context.loadProject({ ...example, width: 4097 }), /Invalid project/)
await assert.rejects(context.loadProject({ ...example, layers: [...example.layers, ...example.layers] }), /Invalid layer/)
console.log('Project examples round-trip. Oversized projects and duplicate layer IDs are rejected.')
