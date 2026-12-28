import { test } from 'node:test'
import assert from 'node:assert/strict'
import { existsSync, readFileSync, readdirSync } from 'node:fs'
import { resolve } from 'node:path'
import { ancestors, completed, catalog, guides, lessonMap, library, links, navPaths, nextStep, parseRoute, rowsFor, SOURCE, studyPaths } from './model.mjs'
import { byPriority, coursePath, noteInfo, parseCourse, sections } from './course.mjs'
import { bindBack } from './reader.mjs'
import { createAtlas, ATLAS, LEVELS, USAGE } from './atlas.mjs'
import { analyze, coverage, inspectPlan, prerequisiteCycles } from './audit.mjs'
import { summarize, noteStore } from './notes.mjs'
import { zoomLayer } from './canvas.mjs'
import { branchLayout } from './graph.mjs'

const root = resolve(import.meta.dirname, '../..')
const source = path => readFileSync(resolve(root, path + '.md'), 'utf8')
const index = library(readdirSync(resolve(root, 'Frontend'), { recursive: true, withFileTypes: true })
  .filter(f => f.isFile() && f.name.endsWith('.md')).map(f => f.parentPath.slice(root.length + 1) + '/' + f.name.slice(0, -3)))
const { topics, problems } = parseRoute(source(SOURCE), index)
const byTitle = name => topics.find(topic => topic.title === name)
for (const topic of topics) topic.course = parseCourse(source(topic.plan.path), index, topic)

test('Боковая кнопка возвращает на один уровень и оставляет навигацию хосту на верхнем уровне', () => {
  const view = new EventTarget()
  let depth = 2
  const release = bindBack(view, () => depth > 0, () => { depth-- })
  const send = (type, button) => view.dispatchEvent(Object.assign(new Event(type, { cancelable: true }), { button }))
  for (const button of [0, 1, 2, 4]) assert.ok(send('mouseup', button))
  assert.equal(depth, 2)
  assert.equal(send('mousedown', 3), false)
  assert.equal(send('mouseup', 3), false)
  assert.equal(depth, 1)
  assert.equal(send('mouseup', 3), false)
  assert.ok(send('mouseup', 3))
  assert.equal(depth, 0)
  release()
  depth = 1
  assert.ok(send('mouseup', 3))
  assert.equal(depth, 1)
})

test('Все ссылки маршрута ведут к существующим заметкам, у каждой темы есть цель и шаги', () => {
  assert.deepEqual(problems, [])
  assert.ok(topics.every(n => n.goal && n.steps.length))
  const refs = topics.flatMap(t => [t, t.plan, ...t.guides, ...lessonMap(t)])
  const allLinks = links(source(SOURCE), index)
  assert.equal(allLinks.length, refs.length + 2)
  assert.ok(allLinks.some(r=>r.path===ATLAS))
  assert.ok(refs.every(n => source(n.path).trim().length > 0))
  const sections = new Set(refs.map(ref => ref.path.split('/')[1].slice(0,2)))
  for (let i=0; i<=11; i++) assert.ok(sections.has(String(i).padStart(2, '0')))
})

test('Узлы появляются по одному разу, родители всегда предшествуют потомкам', () => {
  const groups = topics.flatMap(t => [t.course, ...t.course.byId.values()].filter(n => n.children))
  for (const nodes of [topics, ...topics.map(lessonMap), ...groups.map(g => g.children)]) {
    const ids = nodes.map(n => n.id)
    const shown = rowsFor(nodes).flatMap(row => row.nodes.filter(Boolean)).map(n => n.id)
    assert.equal(new Set(ids).size, ids.length)
    assert.deepEqual(shown.sort(), [...ids].sort())
    for (const node of nodes.slice(1)) assert.ok(ids.slice(0, ids.indexOf(node.id)).includes(node.parent))
  }
})

test('Каждая подробная карта достижима, считает материалы без оглавлений и не теряет файлы', () => {
  const all = new Set()
  for (const { course, steps } of topics) {
    assert.deepEqual(course.problems, [])
    for (const step of steps) assert.ok(course.byId.has(step.path), step.title)
    const leaves = [...course.byId.values()].filter(n => !n.children)
    assert.equal(course.count, leaves.length)
    for (const n of leaves) {
      assert.ok(index.files.has(n.path), n.title)
      assert.ok(coursePath(course, n).at(-1).id === n.id)
      all.add(n.path)
    }
  }
  assert.ok(all.size >= 2019)
  assert.ok(byTitle('Архитектура').course.count >= 736)
  assert.ok(byTitle('TypeScript').course.count >= 174)
  const vue = byTitle('Vue 3').course
  assert.ok(vue.count >= 382)
  assert.ok(vue.children.length >= 15)
  for (const path of index.files) {
    if (!path.includes('/Vue/') || /\/(_meta|00 MOC)\/|\/Vue$|Prompt/.test(path)) continue
    assert.ok(vue.byId.has(path), path)
  }
})

test('Путь к watchEffect проходит через реактивность и watch, без соседних ветвей', () => {
  const course = byTitle('Vue 3').course
  const item = course.byId.get(index.resolve('watchEffect'))
  assert.deepEqual(sections(course, item).map(n => n.title), ['Реактивность', 'Наблюдатели и эффекты'])
  assert.deepEqual(coursePath(course, item).map(n => n.title), [
    'Основы и компоненты', 'Реактивность', 'Composition API', 'Состояние и computed',
    'Наблюдатели и эффекты', 'watch', 'watchEffect',
  ])
  assert.match(item.hint, /watch/)
  assert.equal(noteInfo(source(item.path)), 'Middle')
})

test('Приоритет действует локально, выбор сохраняет предпосылки, изучение учитывает только основу', () => {
  const vue = byTitle('Vue 3')
  const { children } = vue.course
  assert.equal(vue.tier, 2)
  assert.equal(children.find(n => n.title === 'Реактивность').tier, 0)
  assert.equal(byPriority(children, 0).length, 7)
  assert.deepEqual(byPriority(children, 3).map(n => n.title), ['Основы и компоненты', 'Реактивность', 'Устройство Vue'])
  assert.deepEqual(byPriority(children, null), children)
  const watchers = sections(vue.course, vue.course.byId.get(index.resolve('watchEffect'))).at(-1)
  const core = watchers.children.filter(n => n.tier === 0)
  assert.ok(!completed(watchers, new Set(core.slice(1).map(n => n.path))))
  assert.ok(completed(watchers, new Set(core.map(n => n.path))))
  const quick = lessonMap(vue)
  assert.equal(quick.find(n => n.title === 'Карта тестов').tier, 4)
  assert.equal(quick.find(n => n.title === 'computed').tier, 1)
})

test('Редактирование обычного списка добавляет уровни и меняет ветки без привязки к позиции', () => {
  const parse = lines => parseCourse('## Карта\n' + lines, index, byTitle('HTML'))
  const course = parse('- Основа · Раздел\n  - Основа · Ветка\n    - Основа · [[HTML]]\n    - Углубление · [[CSS]]\n    - Полезно · [[Списки]]')
  assert.equal(course.count, 3)
  assert.equal(course.byId.get(index.resolve('CSS')).tier, 3)
  assert.equal(course.byId.get(index.resolve('Списки')).parent, index.resolve('HTML'))
  assert.throws(() => parse('- Полезно · [[CSS]]'), /начни уровень/)
  assert.throws(() => parse('- Основа · Нет ссылки'), /ссылка/)
  assert.throws(() => parse('- Основа · [[HTML]]\n- Основа · [[HTML]]'), /повторяется/)
  assert.throws(() => parse('- Основа · Раздел\n    - Основа · [[HTML]]\n  - Основа · [[CSS]]'), /отступ/)
  assert.deepEqual(parse('- Основа · [[Нет файла]]').problems, ['Нет файла'])
})

test('Nuxt следует за Vue, соседние ветки не становятся обязательными', () => {
  const path = ancestors(topics, byTitle('Nuxt').id)
  assert.ok(path.has(byTitle('Vue 3').id))
  assert.ok(path.has(byTitle('Компоненты').id))
  for (const name of ['React', 'Тестирование', 'TypeScript', 'GPS и трекинг']) assert.ok(!path.has(byTitle(name).id))
  assert.equal(nextStep(topics, byTitle('Vue 3'), new Set()).title, 'Nuxt')
  assert.equal(nextStep(topics, byTitle('Компоненты'), new Set()).title, 'Тестирование')
})

test('Тема завершается сразу после последнего основного материала', () => {
  const web = topics[0]
  const done = new Set(web.steps.map(s => s.path))
  assert.ok(completed(web, done))
  assert.ok(!completed(lessonMap(web)[1], done))
  done.delete(web.steps.at(-1).path)
  done.add('task:' + web.id)
  assert.ok(!completed(web, done))
})

test('Полная основа засчитывает тему даже при отдельных примерах в краткой версии', () => {
  const topic = byTitle('Архитектура')
  const core = [...topic.course.byId.values()].filter(node =>
    !node.children && !node.tier && sections(topic.course, node).every(group => !group.tier))
  const done = new Set(core.map(node => node.path))
  assert.ok(topic.steps.some(n => !done.has(n.path)))
  assert.ok(completed(topic, done))
  done.delete(core.at(-1).path)
  assert.ok(!completed(topic, done))
})

test('Цитаты из старого плана не попадают в описание темы', () => {
  const text = '## Страница\n### [[HTML]] · Основа\nРазметка\n1. [[Списки]]\n> Старое задание'
  const [topic] = parseRoute(text, index).topics
  assert.equal(topic.goal, 'Разметка')
  assert.ok(completed(topic, new Set([topic.steps[0].path])))
})

test('Карты Vue вынесены из описания и открывают девять оглавлений по псевдонимам', () => {
  const vue = byTitle('Vue 3')
  assert.ok(topics.every(n => !/\[\[|Карты\s*·/.test(n.goal)))
  assert.equal(vue.guides.length, 9)
  assert.equal(vue.guides[0].title, 'Асинхронный интерфейс и SSR')
  assert.equal(vue.guides[0].path, index.resolve('MOC 03 Async UI & SSR'))
  assert.equal(vue.guides.at(-1).title, 'Решения по стеку Vue')
  assert.equal(vue.guides.at(-1).path, index.resolve('Decisions'))
})

test('Отступы, неразрывные пробелы и склейка строк не превращают карты в текст описания', () => {
  const plan = '## Страница\n### [[HTML]] · Основа\nРазметка.'
  const maps = 'Карты\u00a0· [[HTML|Страница]] · [[CSS|Стили]]\n  Карты · [Сценарии](/' + byTitle('JavaScript').path + ')'
  for (const separator of [' ', '\n\n  ', '\r\n\t']) {
    const [topic] = parseRoute(plan + separator + maps + '\n1. [[Списки]]', index).topics
    assert.equal(topic.goal, 'Разметка.')
    assert.deepEqual(topic.guides.map(ref => ref.title), ['Страница', 'Стили', 'Сценарии'])
  }
})

test('Вики-ссылки, псевдонимы, пробелы, вложенные скобки и недоступные цели', () => {
  const test = library(['Frontend/a/Link (a (b))', 'Frontend/a/one', 'Frontend/b/one', 'Personal Note/one'])
  const raw = links('[[Link (a (b))|A]] · [[a/one|B]]', test)
  const exported = links('[A](/Frontend/a/Link%20(a (b))) · [B](/Frontend/a/one)', test)
  assert.deepEqual(raw.map(n => n.path), exported.map(n => n.path))
  assert.equal(exported[0].path, 'Frontend/a/Link (a (b))')
  for (const name of ['one', 'Personal Note/one', '../one', 'Missing']) assert.equal(test.resolve(name), null)
  assert.deepEqual(links('[label](https://example.com) ![[a/one]]', test), [])
})

test('Изменения оглавления видны без добавления ложных связей из примеров', () => {
  const text = '## Добавлено\n[[HTML]] · [[CSS]]\n~~~text\n[[Vue]]\n~~~\n## Ещё\n[[HTML]] и [[Nuxt]]'
  const groups = catalog(text, index, topics[0])
  assert.deepEqual(groups.map(([key, refs]) => [key, refs.map(r => r.title)]), [
    ['Добавлено', ['HTML','CSS']], ['Ещё', ['Nuxt']],
  ])
  assert.ok(catalog(source(byTitle('Архитектура').path), index, byTitle('Архитектура')).length > 10)
})

test('Отсутствующая статья видна, неверная иерархия отклоняется', () => {
  const text = '## Группа\n### [[HTML]] · Основа\n1. [[Пока нет]]'
  assert.deepEqual(parseRoute(text, index).problems, ['Пока нет'])
  assert.throws(() => parseRoute(text.replace('### ', '#### ').replace('Основа','Полезно'), index), /родительской/)
  assert.throws(() => parseRoute('', index), /нет тем/)
})

test('Проверка экспорта Wander Mark', {skip: !process.env.FRONTEND_EXPORT}, () => {
  const dir = process.env.FRONTEND_EXPORT
  const get = path => readFileSync(resolve(dir, path), 'utf8')
  const exportedIndex = library(navPaths(JSON.parse(get('Frontend/nav.json'))))
  const exported = parseRoute(get(SOURCE + '.md'), exportedIndex)
  assert.deepEqual(exported.problems, [])
  const summary = nodes => nodes.map(n => [n.path, n.title, n.parent, n.tier, n.goal,
    n.guides.map(s => [s.title, s.path]), lessonMap(n).map(s => [s.title, s.path])])
  assert.deepEqual(summary(exported.topics), summary(topics))
})

test('Экспорт сохраняет вложенность, порядок и приоритеты всех карт и файлы заметок', {skip: !process.env.FRONTEND_EXPORT}, () => {
  const dir = process.env.FRONTEND_EXPORT
  const get = path => readFileSync(resolve(dir, path), 'utf8')
  const exportedIndex = library(navPaths(JSON.parse(get('Frontend/nav.json'))))
  const exported = parseRoute(get(SOURCE + '.md'), exportedIndex)
  const outline = course => Array.from(course.byId.values(), n => [n.title, n.group, n.tier, n.count, n.hint])
  for (const topic of exported.topics) {
    const course = parseCourse(get(topic.plan.path + '.md'), exportedIndex, topic)
    assert.deepEqual(course.problems, [])
    assert.deepEqual(outline(course), outline(byTitle(topic.title).course))
    for (const n of course.byId.values()) {
      if (n.path) assert.ok(existsSync(resolve(dir, n.path + '.md')), n.path)
    }
  }
})

test('Цепочки в оглавлении отделяют разные решения и не собирают связи из текста', () => {
  const cases = studyPaths('## Выбор\n| Карточка | [[Vue]] → [[watch]] или [[React]] → [[02 useEffect & useLayoutEffect]] |\n[[HTML]] и [[CSS]]', index, byTitle('Компоненты'))
  assert.deepEqual(cases.map(r => r.steps.map(step => step.title)), [['Vue','watch'], ['React','02 useEffect & useLayoutEffect']])
  const html = byTitle('HTML')
  const [route] = studyPaths(source(html.path), index, html)
  assert.equal(route.steps[0].title, 'Структура HTML документа')
  assert.ok(route.steps.length >= 4)
})

test('Порядок Vue → Nuxt остаётся явным при мобильной раскладке', () => {
  const row = rowsFor(topics).find(r => r.nodes[0].title === 'Компоненты')
  assert.deepEqual(row.nodes.map(n => n.title), ['Компоненты', 'Vue 3', 'Nuxt', 'React'])
  assert.deepEqual(row.cells, [[1,1],[0,1],[0,2],[2,1]])
})

test('Боковые разделы архитектора занимают свободные колонки рядом с основным маршрутом', () => {
  const { nodes } = atlas.routes.find(r => r.title === 'Frontend Architect')
  const id = title => nodes.find(n => n.title === title).id
  const opened = ['Структура проекта', 'Дизайн-система', 'Компоненты и UI']
  const slots = branchLayout(rowsFor(nodes), new Set(opened.map(id)))
  const [right, left, center] = opened.map(title => slots.get(id(title)))
  assert.deepEqual([left.col, center.col, right.col], [0, 1, 2])
  assert.equal(left.start, center.start)
  assert.equal(left.start, left.line + 1)
  assert.equal(right.start, slots.get(id('Архитектурные стили')).line)
  assert.equal(right.end, slots.get(id('Офлайн и кэш')).line)
  assert.equal(center.end, slots.get(id('Данные и состояние')).line)
})

test('Ветки освобождают место перед соседней карточкой, широкой панелью и заголовком этапа', () => {
  const layout = (...titles) => branchLayout(rowsFor(topics), new Set(titles.map(t => byTitle(t).id)))
  const slots = layout('Vue 3', 'Nuxt', 'React', 'Тестирование')
  const get = title => slots.get(byTitle(title).id)
  assert.equal(get('Vue 3').end, get('Nuxt').line)
  assert.ok(get('Vue 3').start < get('Vue 3').end)
  assert.equal(get('Nuxt').end, get('Быстродействие').line)
  assert.equal(get('React').end, get('Тестирование').start)
  const css = layout('Движение в UI')
  assert.equal(css.get(byTitle('Движение в UI').id).end, css.get(byTitle('JavaScript').id).line - 1)
})

test('Дополнительные карты из MOC существуют и переживают конвертацию ссылок', () => {
  const sources = topics.flatMap(guides)
  const auto = sources.flatMap(guide => studyPaths(source(guide.path), index, guide))
  assert.ok(auto.some(n => n.title === 'Карта реактивности'))
  assert.ok(auto.some(n => n.title === 'Разобрать чужой код'))
  for (const route of auto) {
    for (const node of lessonMap(route)) assert.ok(node.path && node.tier <= 2)
  }
  if (process.env.FRONTEND_EXPORT) {
    const get = path => readFileSync(resolve(process.env.FRONTEND_EXPORT, path), 'utf8')
    const exportedIndex = library(navPaths(JSON.parse(get('Frontend/nav.json'))))
    const result = sources.flatMap(guide => studyPaths(get(guide.path + '.md'), exportedIndex, guide))
    const summary = paths => paths.map(p => [p.title, p.key, lessonMap(p).map(n => n.path)])
    assert.deepEqual(summary(result), summary(auto))
  }
})

const atlas = createAtlas(source(ATLAS),index,topics,{ meta:()=>({}) })

test('Открытая ветка остаётся на схеме при любом масштабе, включая 25 %', () => {
  for (const k of [.25,.37,.38,.5,.75,.9,1,1.31,1.32,1.5,2]) {
    assert.equal(zoomLayer(k,true), k >= 1.32 ? 'rich' : 'map')
    assert.equal(zoomLayer(k,false), k < .38 ? 'overview' : zoomLayer(k,true))
  }
})

test('У разных целей свой порядок и приоритет без перезаписи подробных карт', () => {
  assert.deepEqual(atlas.problems,[])
  assert.equal(atlas.routes.length,7)
  const vue = byTitle('Vue 3')
  const reactivity = vue.course.children.find(n=>n.title==='Реактивность')
  for (const {nodes,goal} of atlas.routes) {
    assert.ok(goal && nodes.length>=14)
    assert.equal(nodes[0].tier,0)
    for (const n of nodes) {
      assert.equal(atlas.record(n),n.origin)
      assert.ok(n.origin.node.path)
    }
    assert.equal(rowsFor(nodes).flatMap(r=>r.nodes.filter(Boolean)).length,nodes.length)
  }
  assert.equal(vue.tier,2)
  assert.equal(atlas.routes.find(r=>r.title==='Vue-разработчик').nodes.find(n=>n.id===reactivity.id).tier,0)
  assert.equal(atlas.routes[0].nodes.find(n=>n.title==='Адаптивность').tier,0)
  assert.equal(byTitle('Адаптивность').tier,1)
  assert.deepEqual(atlas.comparisons.map(p=>p.rows.length),[8,5])
  assert.ok(atlas.comparisons.every(p=>p.rows.every(r=>r.text && r.left && r.right)))
})

test('Важность, сложность и частота независимы, свойства статьи имеют приоритет', () => {
  const item = atlas.byPath.get(index.resolve('watchEffect'))
  const custom = createAtlas(source(ATLAS),index,topics,{meta:path=>path===item.node.path ? {level:'internals',usage:'rare'} : {}})
  const grade = custom.grade(item.node,item.topic)
  assert.equal(item.node.tier,0)
  assert.equal(grade.level,'Senior+')
  assert.equal(grade.usage,'Редко')
  for (const {node,topic} of atlas.records) {
    const {level,usage} = atlas.grade(node,topic)
    assert.ok(LEVELS.includes(level))
    assert.ok(USAGE.includes(usage))
  }
})

test('У watchEffect есть предпосылки из JavaScript, применение, реализация и альтернативы', () => {
  const item = atlas.byPath.get(index.resolve('watchEffect'))
  const groups = atlas.relations(item)
  assert.ok([...groups.get('Сначала').keys()].some(n=>n.topic.title==='JavaScript' && n.node.title==='Замыкания'))
  assert.ok(groups.has('Как устроено') && groups.has('Где применяется') && groups.has('Альтернатива'))
  assert.ok([...groups.get('Сравнение').values()].includes('useEffect'))
  assert.deepEqual(prerequisiteCycles(atlas),[])
  const edge = atlas.edges.find(e=>e.kind==='Нужно' && e.to===item)
  const cycle = {kind:'Нужно',from:edge.to,to:edge.from}
  const cycles = prerequisiteCycles({...atlas,edges:[...atlas.edges,cycle]})
  assert.ok(cycles.some(items=>items.includes(edge.from)&&items.includes(edge.to)&&items.at(-1)===items[0]))
})

test('Превью использует текст заметки, псевдонимы, относительные ссылки и исключает код и вложения', async () => {
  const i = library(['Frontend/a/Here','Frontend/b/There'])
  let reads = 0
  const store = noteStore({read:async()=>{
    reads++
    return ['---','level: middle','usage: Часто','---','# Пример','~~~text','[[Code]]','~~~',
      'Как перейти к [[../b/There|другой заметке]] и выбрать нужное решение.','[[Missing]] [[#Тут]] [[book.pdf]]','`[[Code]]`'].join('\n')
  }},i)
  const path = 'Frontend/a/Here'
  const [article] = await Promise.all([store.get(path),store.get(path)])
  assert.equal(reads,1)
  assert.equal(article.heading,'Пример')
  assert.equal(article.meta.usage,'Часто')
  assert.equal(article.summary,'Как перейти к другой заметке и выбрать нужное решение.')
  assert.deepEqual(article.refs,['Frontend/b/There'])
  assert.deepEqual(article.missing,['Missing'])
  store.invalidate(path)
  await store.get(path)
  assert.equal(reads,2)
})

test('Проверка замечает пропущенную заметку, предлагает ветку и обнаруживает ошибки плана', () => {
  const watch = index.resolve('watchEffect')
  const path = watch.replace(/watchEffect$/, 'Тестовый наблюдатель')
  const extended = library([...index.files,path])
  const data = coverage(extended,atlas)
  assert.ok(data.outside.includes(path))
  assert.ok(!data.outside.includes(ATLAS) && !data.outside.includes(SOURCE))
  const info = new Map([[path,summarize('[[watchEffect]] · [[Не существует]]',extended,path)]])
  const report = analyze(data,atlas,info,new Map(),extended)
  const addition = report.outside.find(r=>r.path===path)
  assert.equal(addition.suggestion.trail,'Vue 3 › Реактивность › Наблюдатели и эффекты')
  assert.ok(addition.suggestion.line.startsWith('        - Полезно · [['))
  assert.ok(report.orphans.some(row=>row.path===path))
  assert.deepEqual(report.missing,[{path,text:'Не существует'}])
  const wrong = '## Карта\n- Основа · [[watchEffect]]\n- [[watchEffect]]\n- Неизвестно · [[HTML]]'
  const issues = inspectPlan(wrong,'some-plan',index)
  assert.equal(issues.priority.length,2)
  assert.equal(issues.repeats.length,1)
})

test('Ориентиры, маршруты и связи совпадают после экспорта в читалку', {skip:!process.env.FRONTEND_EXPORT},()=>{
  const read = p=>readFileSync(resolve(process.env.FRONTEND_EXPORT,p),'utf8')
  const i = library(navPaths(JSON.parse(read('Frontend/nav.json'))))
  const exported = parseRoute(read(SOURCE+'.md'),i)
  for (const topic of exported.topics) topic.course = parseCourse(read(topic.plan.path+'.md'),i,topic)
  const other = createAtlas(read(ATLAS+'.md'),i,exported.topics,{meta:()=>({})})
  assert.deepEqual(other.problems,[])
  const profiles = a => a.routes.map(r=>[r.title,r.goal,r.nodes.map(n=>[n.id,n.title,n.tier,n.parent])])
  const edges = a => a.edges.map(e=>[e.kind,e.from.node.id,e.to.node.id,e.left,e.right,e.text])
  assert.deepEqual(profiles(other),profiles(atlas))
  assert.deepEqual(edges(other),edges(atlas))
  assert.deepEqual(other.records.map(({node,topic})=>other.grade(node,topic)),atlas.records.map(({node,topic})=>atlas.grade(node,topic)))
  // Wander Mark honours the sysname property when writing note URLs.
  const expected = new Set([...coverage(index,atlas).materials].map(path=>{
    const sysname = /^---\r?\n(?:(?!^---)[^])*?^sysname:\s*([^\r\n]+)/m.exec(source(path))?.[1]
    return sysname ? path.slice(0,path.lastIndexOf('/')+1)+sysname.trim() : path
  }))
  assert.deepEqual(coverage(i,other).materials,expected)
})
