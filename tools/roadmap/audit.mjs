import { guides, links, navKey, SOURCE, TIERS } from './model.mjs'
import { ATLAS } from './atlas.mjs'
import { button, el } from './graph.mjs'
import { heading } from './views.mjs'

const base = path => path.split('/').pop()
const folder = path => path.slice(0,path.lastIndexOf('/'))
const service = path => /^Frontend\/(?:Карты обучения\/|Frontend$)|\/_meta\/|\/(?:Правила (?:именования|оформления)|00 MOC$)|(?:^|[ /])Promp?t(?:[ (]|$)|\.excalidraw$/i.test(path)

// Give each note one entry, even when multiple courses teach the same topic.
export function coverage(index, atlas) {
  const materials = new Set(), navigation = new Set([SOURCE, ATLAS])
  const plans = new Set()
  for (const {node, children} of atlas.records) {
    if (node.path) (children.length || node.steps ? navigation : materials).add(node.path)
    if (node.plan?.path) plans.add(node.plan.path)
    if (node.steps) for (const guide of guides(node)) if (guide.path) navigation.add(guide.path)
  }
  const actual = new Map()
  for (const path of [...navigation,...plans,...materials]) {
    if (!index.files.has(path)) actual.set(navKey(path),path)
  }
  const files = [...index.files].map(p=>actual.get(p) || p)
  const outside = files.filter(p=>!materials.has(p) && !navigation.has(p) && !plans.has(p) && !service(p))
  return { materials, navigation, plans, files, outside }
}

// Only ordering edges constrain prerequisites. Alternatives, cross-references
// and containment can point both ways without preventing study.
export function prerequisiteCycles(atlas) {
  const adj = new Map()
  const edge = (a,b) => {
    if (!a || !b) return
    if (!adj.has(a)) adj.set(a,new Set())
    adj.get(a).add(b)
  }
  for (const item of atlas.records) {
    const parent = item.items.find(n=>n.id===item.node.parent)
    if (parent) edge(atlas.record(parent,item.topic),item)
  }
  for (const {kind,from,to} of atlas.edges) if (kind === 'Нужно') edge(from,to)
  const seen = new Set(), stack = new Map(), cycles = []
  function dfs(v) {
    if (stack.has(v)) {
      cycles.push([...stack.keys()].slice(stack.get(v)).concat(v))
      return
    }
    if (seen.has(v)) return
    seen.add(v)
    stack.set(v,stack.size)
    for (const w of adj.get(v) || []) dfs(w)
    stack.delete(v)
  }
  for (const v of adj.keys()) dfs(v)
  return cycles
}

export function inspectPlan(text, path, index) {
  const priority = [], repeats = [], seen = new Set()
  let active = false
  for (const [i,line] of text.split(/\r?\n/).entries()) {
    if (line.startsWith('## ')) {
      active = path === ATLAS ? line.startsWith('## Маршрут · ') : line.trim() === '## Карта'
      seen.clear()
      continue
    }
    const main = path === SOURCE && /^#{3,5} /.test(line)
    if (!main && (!active || !/^\s*[-*] /.test(line))) continue
    const name = main ? line.split('·').pop().trim() : line.trim().slice(2).split('·')[0].trim()
    const ref = links(line,index)[0]
    const entry = {path, text:'Строка '+(i+1)+' · '+(ref?.title || line.trim())}
    if (!TIERS.includes(name)) priority.push(entry)
    if (ref?.path && seen.has(ref.path)) repeats.push(entry)
    if (ref?.path) seen.add(ref.path)
  }
  return {priority,repeats}
}

const tokens = s => new Set(s.toLowerCase().match(/[\p{L}\d]{3,}/gu) || [])
export function suggest(path, atlas, info) {
  const refs = new Set(info.get(path)?.refs || [])
  const words = tokens(base(path))
  const scores = new Map()
  for (const {node,parent,children} of atlas.records) {
    if (!node.path || children.length || !parent) continue
    const same = folder(path) === folder(node.path)
    const close = refs.has(node.path) || info.get(node.path)?.refs.includes(path)
    const overlap = [...tokens(parent.node.title+' '+node.title)].filter(w=>words.has(w)).length
    const distance = same ? 6 : node.path.startsWith(folder(folder(path))+'/') && path.split('/').length > 3 ? 1 : 0
    const score = (close ? 10 : 0) + overlap*3 + distance
    if (score) {
      const group = scores.get(parent) || { best:0, count:0 }
      group.best = Math.max(group.best,score)
      group.count++
      scores.set(parent,group)
    }
  }
  const sorted = [...scores].sort(([,a],[,b])=>b.best-a.best || b.count-a.count)
  const parent = sorted[0]?.[0]
  if (!parent) return
  const trail = []
  for (let p = parent; p; p = p.parent) trail.unshift(p.node.title)
  const line = '    '.repeat(trail.length-1)+'- Полезно · [['+path+'|'+base(path)+']]'
  return { parent, trail:trail.join(' › '), line }
}

export function analyze(coverage, atlas, info, plans, index) {
  const {materials, outside} = coverage
  const incoming = new Set(), related = new Set(), missing = [], priority = [], duplicates = [], failed = []
  const byTitle = new Map()
  const articles = new Set([...materials,...outside])
  for (const [path,article] of info) {
    if (!article) { failed.push({path}); continue }
    for (const target of article.missing) missing.push({path,text:target})
    if (coverage.plans.has(path) || path === SOURCE || path === ATLAS || service(path)) continue
    for (const target of article.refs) incoming.add(target)
    if (!articles.has(path)) continue
    for (const target of article.refs) related.add(target)
    const key = base(path).replace(/^\d+[ ._-]+/,'').trim().toLowerCase()
    if (!byTitle.has(key)) byTitle.set(key,[])
    byTitle.get(key).push(path)
  }
  for (const paths of byTitle.values()) if (paths.length > 1) duplicates.push({path:paths[0],others:paths.slice(1)})
  for (const [path,text] of plans) {
    const scan = inspectPlan(text,path,index)
    priority.push(...scan.priority)
    duplicates.push(...scan.repeats)
  }
  const cycles = prerequisiteCycles(atlas).map(items=>({item:items[0],text:items.map(i=>i.node.title).join(' → ')}))
  return {
    outside: outside.map(path=>({path,suggestion:suggest(path,atlas,info)})),
    missing, priority, cycles, duplicates, failed,
    orphans:[...articles].filter(p=>!incoming.has(p)).map(path=>({path})),
    indexed:[...articles].filter(p=>incoming.has(p) && !related.has(p)).map(path=>({path})),
  }
}

const categories = [
  ['outside','Вне карты','Возможное место определено по папке, заголовку и связям. Проверь приоритет и вставь строку в конец выбранного раздела.'],
  ['missing','Битые ссылки','Не удалось найти однозначную цель в Frontend. Здесь учитываются внутренние ссылки на заметки.'],
  ['priority','Без приоритета','В строке плана нет одного из пяти известных приоритетов.'],
  ['cycles','Циклы','Цепочка зависимостей «Нужно» и шагов карты возвращается к началу.'],
  ['duplicates','Возможные повторы','Совпадают названия файлов без номера или ссылка повторяется в одном плане. Совпадение названий не означает одинаковое содержание.'],
  ['orphans','Без входящих','На эти материалы не ссылаются другие статьи и оглавления. Учебные планы и служебные файлы исключены из подсчёта.'],
  ['indexed','Только в оглавлениях','На заметку ведут ссылки из оглавлений, но нет ссылок из других статей. Это повод проверить связи, если материал нужен в нескольких темах.'],
  ['failed','Не прочитано','Проверь доступ к этим файлам и обнови карту.'],
]

export function auditView(root, ctx) {
  const {files,materials,outside} = ctx.coverage
  const bar = heading(root,'Проверка базы','На карте '+materials.size+' уникальных материалов · Вне карты '+outside.length+' · Всего файлов Markdown '+files.length)
  const status = el('div','audit-status')
  status.setAttribute('role','status')
  const tabs = el('div','audit-tabs')
  const body = el('div','audit-body')
  root.append(status,tabs,body)
  let stopped = false
  function render(report) {
    const visible = categories.filter(([id])=>id !== 'failed' || report.failed.length)
    function choose(id) {
      const rows = report[id]
      for (const tab of tabs.children) tab.setAttribute('aria-pressed',String(tab.dataset.key === id))
      const caption = visible.find(([key])=>key===id)[2]
      body.replaceChildren(el('div','view-caption',caption))
      if (!rows.length) body.append(el('div','empty','Замечаний нет'))
      let offset = 0
      function batch() {
        for (const {path,others,text,item,suggestion} of rows.slice(offset,offset+40)) {
          const row = el('div','audit-row')
          for (const p of path ? [path,...others || []] : []) {
            const entry = button('edge-link',base(p),()=>ctx.open(p),'out')
            row.append(entry,el('small','muted',folder(p)))
          }
          if (item) row.append(button('edge-link',item.node.title,()=>ctx.visit(item),'route'))
          if (text) row.append(el('div','audit-copy',text))
          if (suggestion) {
            const {parent,trail,line} = suggestion
            row.append(button('edge-link',trail,()=>ctx.visit(parent),'tree'))
            const field = el('input','filter')
            field.readOnly = true
            field.value = line
            field.setAttribute('aria-label','Строка для вставки в Markdown')
            field.onclick = () => field.select()
            const actions = el('div','options')
            const copy = button('view-action','Скопировать строку', async ()=>{
              try { await navigator.clipboard.writeText(line); copy.textContent = 'Скопировано' }
              catch { field.focus(); field.select(); copy.textContent = 'Нажми Ctrl+C' }
            })
            actions.append(copy,button('view-action','Открыть план',()=>ctx.open(parent.topic.plan.path),'book'))
            row.append(field,actions)
          }
          body.append(row)
        }
        offset+=40
        if (offset < rows.length) {
          const more = button('view-action','Ещё '+Math.min(rows.length-offset,40),()=>{
            const previous = more.previousElementSibling
            more.remove()
            batch()
            previous.nextElementSibling.querySelector('button')?.focus({preventScroll:true})
          },'plus')
          body.append(more)
        }
      }
      batch()
    }
    for (const [id,label] of visible) {
      const tab = button('view-action',label,()=>choose(id))
      tab.dataset.key = id
      tab.append(el('span','audit-count',report[id].length))
      tabs.append(tab)
    }
    choose(visible.find(([id])=>report[id].length)?.[0] || 'outside')
  }
  async function run() {
    bar.replaceChildren()
    const info = new Map()
    let i = 0
    status.textContent = 'Проверяю заметки…'
    async function read() {
      while (!stopped && i < files.length) {
        const path = files[i++]
        info.set(path,await ctx.notes.get(path))
        if (info.size%100 === 0) {
          status.textContent = 'Прочитано '+info.size+' из '+files.length
          await new Promise(resolve=>setTimeout(resolve,0))
        }
      }
    }
    await Promise.all(Array.from({length:6},read))
    if (stopped) return
    const report = analyze(ctx.coverage,ctx.atlas,info,ctx.plans,ctx.index)
    status.textContent = report.failed.length ? 'Проверка неполная. Не прочитано '+report.failed.length+' файлов.' : 'Проверено '+files.length+' файлов. Изменения в заметки не вносились.'
    render(report)
  }
  function start() {
    run().catch(()=>{status.textContent = 'Не удалось завершить проверку. Обнови карту и попробуй снова.'})
  }
  if (ctx.remote) {
    status.textContent = 'Для проверки потребуется загрузить файлы Frontend из читалки. Можно остановить проверку, переключив вид.'
    bar.append(button('view-action','Проверить файлы',start,'audit'))
  } else start()
  return () => { stopped = true }
}
