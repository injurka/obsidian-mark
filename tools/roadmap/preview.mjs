import { readFile, writeFile } from 'node:fs/promises'
import { basename, resolve } from 'node:path'
import { guides, library, parseRoute, SOURCE } from './model.mjs'
import { parseCourse } from './course.mjs'
import { summarize } from './notes.mjs'
import { ATLAS } from './atlas.mjs'
import { bundle } from './build.mjs'

const root = resolve(import.meta.dirname, '../..')
const output = process.argv[2]
if (!output) throw new Error('Укажи путь для HTML-превью.')
const paths = [...new Bun.Glob('Frontend/**/*.md').scanSync({cwd: root})].map(name => name.slice(0, -3)).sort()
const read = path => readFile(resolve(root, path + '.md'), 'utf8')
const text = await read(SOURCE)
const index = library(paths)
const { topics, problems } = parseRoute(text, index)
if (problems.length) throw new Error(problems.join(', '))
const notes = { [SOURCE]: text }
if (index.files.has(ATLAS)) notes[ATLAS] = await read(ATLAS)
for (const guide of topics.flatMap(guides)) notes[guide.path] = await read(guide.path)
const summaries = {}
for (const topic of topics) {
  if (!topic.plan) continue
  const plan = notes[topic.plan.path] = await read(topic.plan.path)
  const course = parseCourse(plan, index, topic)
  if (course.problems.length) throw new Error(course.problems.join(', '))
}
for (const path of paths) summaries[path] = summarize(notes[path] ?? await read(path), index, path)
const json = JSON.stringify({ notes, paths, summaries, vault: basename(root) }).replaceAll('<', '\\u003c')
const css = await readFile(resolve(import.meta.dirname, 'styles.css'), 'utf8')
const script = await bundle('preview','iife')
await writeFile(output, `<!doctype html>
<html lang="ru"><meta charset="utf-8"><title>Карта Frontend</title>
<meta name="viewport" content="width=device-width, initial-scale=1">
<style>
body{margin:0;background:#f6f7fb}#root{height:100dvh;max-width:1600px;margin:auto}
${css}
</style>
<body><main id="root"></main>
<script type="application/json" id="notes">${json}</script>
<script>${script}</script>
</body></html>`)
console.log('Готово', output, topics.length, 'тем')
