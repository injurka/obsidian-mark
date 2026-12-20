import { resolve, relative } from 'node:path'
import { homedir } from 'node:os'
import { readFileSync, statSync } from 'node:fs'
import { createHash } from 'node:crypto'

const [, , trip, importer = resolve(homedir(), 'my/trip-scheduler/tools/obsidian-importer')] = process.argv
if (!trip || !statSync(trip).isDirectory()) throw Error('Expected trip directory')
const root = resolve(trip)
const { buildImageIndex } = await import(resolve(importer, 'src/lib/image-indexer.ts'))
const { extractGalleryBlocks } = await import(resolve(importer, 'src/parsers/gallery.ts'))
const { parseActivitiesFromMarkdown } = await import(resolve(importer, 'src/parsers/activity.ts'))
const index: Map<string, string> = buildImageIndex(root)
const used = new Set<string>()
let errors = 0
function issue(file: string, reason: string) {
  console.error(file, reason)
  errors++
}
function check(file: string, name: string) {
  if (/^https?:/i.test(name)) return
  const path = index.get(name) ?? index.get(name.toLowerCase())
  if (!path) issue(file, 'Нет файла или неоднозначное имя — ' + name)
  else used.add(path)
}
for (const file of [...new Bun.Glob('**/*.md').scanSync({cwd: root})].sort()) {
  const md = readFileSync(resolve(root, file), 'utf8')
  // Примеры кода, вставки заметок и PDF не являются изображениями.
  let fence = ''
  for (const [i, line] of md.split(/\r?\n/).entries()) {
    const marker = line.match(/^\s*(`{3,}|~{3,})/)?.[1]
    if (fence) {
      if (marker?.startsWith(fence) && line.trim() === marker) fence = ''
      continue
    }
    if (marker) {
      fence = marker
      continue
    }
    const text = line.replace(/(`+)[^`]*?\1/g, '')
    const wiki = /!\[\[[^\]\n|]+\.(?:png|jpe?g|webp|gif|heic|heif|svg|bmp|avif)(?:[|#][^\]]*)?\]\]/i
    const inline = /!\[(?!\[)[^\]]*\]\s*(?:\(|\[)|<img\b/i
    if (wiki.test(text) || inline.test(text))
      issue(file + ':' + (i + 1), 'Изображение вне gallery — используй блок даже для одного файла')
  }
  const cover = md.match(/^cover:\s*["']?([^"'\n]+)["']?\s*$/m)
  if (cover) check(file, cover[1].trim())
  const { galleries } = extractGalleryBlocks(md)
  if ((md.match(/^\s*```gallery\s*$/gm) ?? []).length !== galleries.length) issue(file,'Ошибка разбора gallery')
  for (const gallery of galleries) {
    if (!gallery.title.trim()) issue(file, 'В gallery нужен непустой title')
    for (const name of gallery.images) {
      if (/^https?:/i.test(name)) issue(file, 'В gallery требуется локальный файл')
      else check(file, name)
    }
  }
  if (!/^02[^/]*\/\d/.test(file)) continue
  const activities = parseActivitiesFromMarkdown(md)
  let count = 0
  for (const activity of activities) {
    const matches = activity.sections.flatMap(section =>
      typeof section.text === 'string' ? extractGalleryBlocks(section.text).galleries : [])
    count += matches.length
    if (matches.length) console.log(activity.title, matches.map(g => g.title))
  }
  console.log(file, activities.length, 'активностей, галерей',galleries.length)
  if (count !== galleries.length) issue(file,'Проверь привязку галерей или повторное использование снимков')
}
const hashes = new Map<string,string>()
for (const path of new Set(index.values())) {
  if (!path || relative(root,path).startsWith('..')) continue
  const hash = createHash('sha256').update(readFileSync(path)).digest('hex')
  if (hashes.has(hash)) console.warn('Одинаковые файлы',hashes.get(hash),path)
  hashes.set(hash,path)
  if (!used.has(path)) console.warn('Вне проверенных ссылок',relative(root,path))
}
console.log('Уникальных файлов по ссылкам',used.size,'ошибок',errors)
if (errors) process.exitCode = 1
