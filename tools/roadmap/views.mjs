import { picker } from './picker.mjs'
import { el, button, marker } from './graph.mjs'
import { icon, subject } from './icons.mjs'
import { LEVELS, USAGE } from './atlas.mjs'
import { TIERS } from './model.mjs'

export const MODES = [
  ['road', 'Маршрут', 'route'], ['tree', 'Дерево', 'tree'], ['graph', 'Связи', 'graph'],
  ['levels', 'Уровни', 'levels'], ['compare', 'Сравнение', 'compare'],
  ['audit', 'Проверка', 'audit'],
]

export function heading(root, title, caption) {
  const header = el('div','explorer-head')
  const label = el('div','view-title',title)
  label.append(el('div','view-caption',caption))
  const bar = el('div','options')
  header.append(label,bar)
  root.append(header)
  return bar
}

function openNote(item, ctx) {
  if (!item.node.path) return []
  return [button('external','Открыть заметку «'+item.node.title+'»',()=>ctx.open(item.node.path),'out',true)]
}

function action(item, ctx) {
  return button('view-action','На карте',()=>ctx.visit(item),'route')
}

function filterField(placeholder, change) {
  const filter = el('input','filter')
  filter.type = 'search'
  filter.placeholder = placeholder
  filter.setAttribute('aria-label',placeholder)
  filter.oninput = () => change(filter.value.toLocaleLowerCase().trim())
  return filter
}

function matches(item, query) {
  return (item.node.title+' '+(item.node.path?.split('/').pop() || '')).toLocaleLowerCase().includes(query)
}

function roots(ctx) {
  if (ctx.state.all) return ctx.atlas.roots
  if (ctx.scope) return ctx.scope.children.map(n=>ctx.atlas.record(n,ctx.active))
  if (ctx.active) return ctx.atlas.record(ctx.active,ctx.active)?.children || []
  if (ctx.track) return ctx.track.nodes.map(n => ({...n.origin, node:n}))
  return ctx.atlas.roots
}

function scopedHeading(root,ctx,title,description) {
  const bar = heading(root,title,(ctx.state.all ? 'Все направления' : ctx.caption)+' · '+description)
  if (ctx.active || ctx.track) bar.append(button('view-action',ctx.state.all ? 'Текущая ветка' : 'Все направления',ctx.switchScope,'layers'))
  return bar
}

export function treeView(root, ctx) {
  const list = roots(ctx)
  const bar = scopedHeading(root,ctx,'Дерево тем','Раскрой несколько веток или найди нужную заметку')
  const tree = el('div','hierarchy')
  root.append(tree)
  const state = ctx.state
  state.opened ??= new Set()
  const toggle = button('view-action','',()=>{
    state.expanded = !state.expanded
    state.opened.clear()
    paint()
  })
  const filter = filterField('Поиск по дереву',s=>{state.query=s;paint()})
  filter.value = state.query || ''
  bar.append(filter,toggle)
  function branch(item, all, filter) {
    const {node,children} = item
    const self = !filter || matches(item,filter)
    const descendants = self ? null : children.map(n=>branch(n,true,filter)).filter(Boolean)
    if (!self && !descendants.length) return null
    const group = children.length > 0
    const box = el(group ? 'details' : 'div','limb')
    const row = el(group ? 'summary' : 'div','tree-row')
    row.dataset.tier = node.tier
    if (group) row.append(icon('right',14))
    row.append(icon(node.steps ? subject(node) : group ? 'layers':'note',16))
    const name = group ? el('span','tree-name',node.title) : button('tree-name',node.title,()=>ctx.visit(item))
    row.append(name)
    if (group) row.append(el('span','counter',node.course?.count ?? node.count))
    const go = button('external', 'Показать на карте · '+node.title,()=>ctx.visit(item),'route',true)
    go.onclick = e=>{e.preventDefault(); ctx.visit(item)}
    row.append(el('span','tree-level',ctx.atlas.grade(node,item.topic).level),marker(node.tier),go,...openNote(item,ctx))
    box.append(row)
    if (group) {
      function fill() {
        if (box.childElementCount > 1) return
        const body = el('div','twigs')
        body.append(...(descendants || children.map(child=>branch(child,all,''))))
        box.append(body)
      }
      const key = item.topic.id+'|'+node.id
      if (all || state.opened.has(key)) { fill(); box.open = true }
      box.ontoggle = () => {
        if (box.open) fill()
        if (!all && box.isConnected) {
          if (box.open) state.opened.add(key)
          else state.opened.delete(key)
        }
      }
    }
    return box
  }
  function paint() {
    toggle.textContent = state.expanded ? 'Свернуть всё' : 'Развернуть всё'
    toggle.hidden = !!state.query
    tree.replaceChildren(...list.map(item=>branch(item,state.expanded || !!state.query,state.query)).filter(Boolean))
    if (!tree.childElementCount) tree.append(el('div','empty','Нет совпадений в этой ветке'))
  }
  paint()
}

export function levelsView(root, ctx) {
  const bar = scopedHeading(root,ctx,'Уровни','Сложность и частота применения — ориентиры для выбранного стека')
  const lanes = el('div','lanes')
  root.append(lanes)
  const state = ctx.state
  const unique = new Map()
  function collect(item) {
    if (item.children.length) item.children.forEach(collect)
    else if (item.node.path && !unique.has(item.node.path)) unique.set(item.node.path,item)
  }
  roots(ctx).forEach(collect)
  const cards = [...unique.values()].map(item => ({ item, ...ctx.atlas.grade(item.node,item.topic) }))
  const filter = filterField('Название материала',s=>{state.query=s;paint()})
  filter.value = state.query || ''
  bar.append(filter,
    picker('Применимость',['Любая частота',...USAGE],n=>{state.usage=n;paint()},state.usage),
    picker('Важность',['Любой приоритет',...TIERS],n=>{state.tier=n;paint()},state.tier))
  function paint() {
    const {usage, tier, query=''} = state
    lanes.replaceChildren()
    const matchesFilter = cards.filter(entry=>(!usage || USAGE[usage-1]===entry.usage) &&
      (!tier || tier-1===entry.item.node.tier) && matches(entry.item, query))
    for (const level of LEVELS) {
      const col = el('div','lane')
      const subset = matchesFilter.filter(c=>c.level===level)
      const title = el('div','lane-title',level)
      title.append(el('span','total',subset.length))
      col.append(title)
      let n = 0
      function batch() {
        for (const {item,usage,source} of subset.slice(n,n+35)) {
          const row = button('study','',()=>ctx.visit(item))
          row.dataset.tier = item.node.tier
          row.title = TIERS[item.node.tier]+' · '+source
          row.append(el('span','study-group',item.parent?.node.title || item.topic.title),
            el('strong','study-title',item.node.title), el('small','study-meta',TIERS[item.node.tier]+' · '+usage))
          col.append(row)
        }
        n += 35
        if (n < subset.length) {
          const more = button('view-action','Ещё '+Math.min(35,subset.length-n),()=>{more.remove(); batch()},'plus')
          col.append(more)
        }
      }
      batch()
      if (!subset.length) col.append(el('div','empty','Нет материалов'))
      lanes.append(col)
    }
  }
  paint()
}

function networkEdges(body) {
  const svg = document.createElementNS('http://www.w3.org/2000/svg','svg')
  svg.setAttribute('class','fr-net-lines')
  svg.setAttribute('aria-hidden','true')
  body.prepend(svg)
  function draw() {
    const center = body.querySelector('.fr-hub')
    const main = center.getBoundingClientRect(), box = body.getBoundingClientRect()
    svg.replaceChildren()
    if (!main.width || main.width > box.width*.55) return
    const startY = main.y + main.height/2 - box.y
    for (const [i, link] of body.querySelectorAll('.fr-neighbor').entries()) {
      const r = link.getBoundingClientRect()
      const left = r.x < main.x
      const x1 = (left ? main.left : main.right)-box.x, x2 = (left ? r.right : r.left)-box.x
      const y2 = r.y + r.height/2 - box.y, xm=(x1+x2)/2
      const path = document.createElementNS(svg.namespaceURI,'path')
      path.setAttribute('d','M'+x1+' '+startY+' C'+xm+' '+startY+' '+xm+' '+y2+' '+x2+' '+y2)
      path.setAttribute('data-tier',link.dataset.tier)
      path.dataset.key = link.dataset.key = i
      svg.append(path)
    }
  }
  const obs = new ResizeObserver(draw)
  obs.observe(body)
  for (const column of body.querySelectorAll('.fr-nearby,.fr-hub')) obs.observe(column)
  body.onpointerover = e=>{
    const over = e.target.closest('.fr-neighbor')
    if (!over) return
    body.classList.add('fr-follow')
    for (const el of body.querySelectorAll('[data-key]')) el.classList.toggle('fr-lit',el.dataset.key===over.dataset.key)
  }
  body.onpointerout = e=>{if (!e.relatedTarget?.closest?.('.fr-neighbor')) body.classList.remove('fr-follow')}
  return () => obs.disconnect()
}

export function graphView(root,ctx) {
  const item = ctx.item || ctx.atlas.roots[0]
  const {node,topic} = item
  const bar = heading(root, 'Связи', 'Выбери соседнюю тему, чтобы переместить её в центр')
  bar.append(action(item,ctx))
  const body = el('div','network')
  const before = el('div','nearby'), after = el('div','nearby')
  const hub = el('div','hub')
  hub.dataset.tier = node.tier
  const { level, usage } = ctx.atlas.grade(node,topic)
  hub.append(el('div','hub-section',[topic !== node && topic.title,level,usage].filter(Boolean).join(' · ')),
    el('strong','hub-title',node.title))
  const text = el('div','hub-intro',node.hint || node.goal || '')
  hub.append(text)
  if (node.path) hub.append(button('view-action',item.children.length ? 'Оглавление' : 'Открыть заметку',()=>ctx.open(node.path),'out'))
  body.append(before,hub,after)
  root.append(body)
  const stop = networkEdges(body)
  function paint(info) {
    const groups = ctx.atlas.relations(item,info)
    if (item.parent) groups.set('В разделе',new Map([[item.parent,item.parent.node.title]]))
    if (item.children.length) groups.set('Внутри',new Map(item.children.map(c=>[c,c.node.title])))
    if (!text.textContent && info?.summary) text.textContent = info.summary
    before.replaceChildren()
    after.replaceChildren()
    const first = ['Сначала','В разделе','Использует','Альтернатива','Сравнение','Объясняет']
    const labels = [...first,...[...groups.keys()].filter(l=>!first.includes(l))]
    const additional = new Map()
    // Keep a single tile when one neighbor has multiple relationship types.
    for (const label of labels) {
      for (const other of groups.get(label)?.keys() || []) {
        if (additional.has(other)) {
          additional.get(other).push(label.toLowerCase())
          groups.get(label).delete(other)
        } else additional.set(other,[])
      }
    }
    for (const label of labels) {
      const list = groups.get(label)
      if (!list?.size) continue
      const col = first.includes(label) ? before : after
      const group = el('div','neighborhood')
      const head = el('div','label-small',label+' · '+list.size)
      group.append(head)
      const pairs = [...list]
      let offset = 0
      function more() {
        for (const [other,title] of pairs.slice(offset,offset+5)) {
          const link = button('neighbor','',()=>ctx.follow(other))
          link.dataset.tier = other.node.tier
          link.append(el('strong','neighbor-name',title))
          const meta = [other.topic !== topic && other.topic.title,...additional.get(other)].filter(Boolean)
          if (meta.length) link.append(el('span','neighbor-meta',meta.join(' · ')))
          group.append(link)
        }
        offset += 5
        if (offset < pairs.length) {
          const next = button('text','Ещё '+(pairs.length-offset),()=>{next.remove();more()},'down')
          group.append(next)
        }
      }
      more()
      col.append(group)
    }
  }
  paint()
  if (node.path && !item.children.length) ctx.notes.get(node.path).then(info=>{ if (root.contains(body)) paint(info) })
  return stop
}

export function compareView(root, ctx) {
  const {comparisons, records, grade} = ctx.atlas
  const bar = heading(root, 'Сравнение', 'Нажми на название, чтобы перейти к теме на карте. В «Своей паре» можно выбрать любые две заметки.')
  const rows = el('div','pairs')
  root.append(rows)
  function side(item, label, custom = false) {
    const {node,topic} = item
    const box = el('div','pair-side')
    const name = button('pair-title',label,()=>ctx.visit(item))
    const { level, usage } = grade(node,topic)
    box.append(el('div','pair-topic',topic.title),name,...openNote(item,ctx),
      el('small','pair-info',[level,usage,TIERS[node.tier]].join(' · ')))
    if (custom) ctx.notes.get(node.path).then(info => {
      if (!info || !root.contains(box)) return
      box.append(el('div','pair-copy',info.summary),el('small','pair-info','≈ '+info.minutes+' мин чтения · Ссылок '+info.refs.length))
      const links = ctx.atlas.relations(item,info)
      for (const [label, refs] of links) {
        box.append(el('div','label-small',label))
        for (const [target,title] of refs) box.append(button('edge-link',title,()=>ctx.visit(target)))
      }
    })
    return box
  }
  function customPair() {
    const choices = records.filter(n=>!n.children.length && n.node.path)
    const pair = el('div','pair')
    rows.append(pair)
    const first = comparisons[0]?.rows[0]
    const selected = ctx.item && choices.includes(ctx.item) ? ctx.item : first?.from || choices[0]
    const items = ctx.state.pair ||= [selected,first?.to === selected ? first.from : first?.to || choices[1]]
    for (const [position,initial] of items.entries()) {
      const col = el('div','pick-side')
      const results = el('div','suggestions')
      const picked = el('div','picked')
      const field = filterField('Выбрать заметку',query=>{
        results.replaceChildren()
        if (!query) return
        const options = choices.filter(n=>matches(n,query))
        options.sort((a,b)=>Number(b.node.title.toLowerCase()===query)-Number(a.node.title.toLowerCase()===query))
        for (const item of options.slice(0,12)) {
          results.append(button('edge-link',item.node.title+' · '+item.topic.title,()=>choose(item)))
        }
        if (!options.length) results.append(el('div','empty','Ничего не найдено'))
      })
      function choose(item) {
        items[position] = item
        field.value = ''
        results.replaceChildren()
        picked.replaceChildren(side(item,item.node.title,true))
      }
      col.append(field,results,picked)
      pair.append(col)
      if (initial) choose(initial)
    }
  }
  function paint(i) {
    ctx.state.choice = i
    rows.replaceChildren()
    const table = comparisons[i]
    if (!table) return customPair()
    for (const {from,to,left,right,text} of table.rows) {
      const row = el('div','pair')
      row.append(side(from,left),side(to,right),el('div','pair-note',text))
      rows.append(row)
    }
  }
  bar.append(picker('Сравнить',[...comparisons.map(n=>n.title),'Своя пара'],paint,ctx.state.choice))
  paint(ctx.state.choice || 0)
}
