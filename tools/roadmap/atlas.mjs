import { links, TIERS } from './model.mjs'

export const ATLAS = 'Frontend/Карты обучения/Ориентиры Frontend'
export const LEVELS = ['Junior', 'Middle', 'Senior', 'Senior+']
export const USAGE = ['Ежедневно', 'Часто', 'Иногда', 'Редко', 'Специализация']

function normalize(value, choices, aliases) {
  const key = String(value).toLowerCase()
  return choices.find(name => name.toLowerCase() === key) || choices[aliases[key]]
}

export function createAtlas(text, index, topics, notes) {
  const records = [], byPath = new Map(), byNode = new WeakMap(), problems = []
  function add(topic, node, items, parent) {
    const item = { node, topic, items, parent, children: [] }
    records.push(item)
    byNode.set(node, item)
    if (node.path && !byPath.has(node.path)) byPath.set(node.path, item)
    if (node.plan?.path) byPath.set(node.plan.path,item)
    const children = node.course?.children || node.children || []
    item.children = children.map(child => add(topic, child, children, item))
    return item
  }
  const roots = topics.map(t => add(t,t,topics))
  function record(node, topic) {
    return node.origin || byNode.get(node) || byNode.get(topic?.course?.byId.get(node.path || node.id)) || byPath.get(node.path)
  }
  const ratings = new Map(), named = new Map(), routes = [], comparisons = [], edges = []
  let section, plan, route, pair, main
  for (const [i, line] of text.split(/\r?\n/).entries()) {
    if (line.startsWith('## ')) {
      const [kind, title] = line.slice(3).trim().split(' · ')
      section = kind
      plan = route = pair = main = null
      if (section === 'Маршрут' && title) {
        route = { title, goal:'', nodes:[] }
        routes.push(route)
      } else if (section === 'Сравнение' && title) {
        pair = { title, rows:[] }
        comparisons.push(pair)
      }
      continue
    }
    if (route && line.trim() && !line.startsWith('- ')) { route.goal = line.trim(); continue }
    if (!/^\s*- /.test(line)) continue
    const refs = links(line, index)
    const fail = reason => problems.push('Ориентиры, строка '+(i+1)+' — '+reason)
    if (refs.some(n => !n.path)) { fail('не найдена ссылка'); continue }
    if (route) {
      const origin = byPath.get(refs[0]?.path)
      const tier = TIERS.indexOf(line.slice(2).split(' · ')[0])
      if (!origin || tier < 0 || (tier && !main)) { fail('проверь шаг и его приоритет'); continue }
      const id = origin.node.id
      if (route.nodes.some(n => n.id === id)) { fail('повтор шага'); continue }
      route.nodes.push({...origin.node, origin, title: refs[0].title, parent:main, tier, depth:tier ? 1 : 0, group:route.title })
      if (!tier) main = id
    } else if (section === 'Связи' || pair) {
      const [from, to] = refs.map(n => byPath.get(n.path))
      const kind = pair ? 'Сравнение' : line.slice(2).split(' · ')[0]
      if (!from || !to || !['Нужно','Применение','Устройство','Альтернатива','Сравнение'].includes(kind)) {
        fail('проверь тип связи и материалы'); continue
      }
      const edge = { kind, from, to, left:refs[0].title, right:refs[1].title }
      if (pair) {
        edge.text = line.slice(refs[1].end).replace(/^\s*·\s*/, '')
        pair.rows.push(edge)
      }
      edges.push(edge)
    } else if (section === 'Разделы' || section === 'Материалы') {
      const [name, level, usage] = line.trim().slice(2).split(' · ')
      if (!LEVELS.includes(level) || !USAGE.includes(usage)) { fail('проверь уровень и частоту'); continue }
      if (section === 'Материалы') {
        if (refs[0]) ratings.set(refs[0].path, {level,usage})
        else fail('нужна ссылка на материал')
      } else {
        if (line.startsWith('- ')) plan = byPath.get(refs[0]?.path)
        const target = refs[0] ? plan : plan?.children.find(n => n.node.title === name)
        if (target) named.set(target,{level,usage})
        else fail('нет раздела «'+name+'»')
      }
    }
  }
  function grade(node, topic) {
    const item = record(node, topic)
    const meta = notes.meta(node.path)
    const explicit = ratings.get(node.path) || named.get(item)
    let base = explicit
    for (let p = item?.parent; p && !base; p = p.parent) base = named.get(p)
    const level = normalize(meta.level, LEVELS, { basic:0, internals:3, advanced:2 })
    const usage = normalize(meta.usage || meta.frequency, USAGE, { daily:0, frequent:1, often:1, sometimes:2, rare:3, specialized:4 })
    return {
      level: level || base?.level || 'Middle',
      usage: usage || (level === 'Senior+' ? 'Специализация' : base?.usage || 'Иногда'),
      status: ({ legacy:'Устаревшее', experimental:'Экспериментально' })[meta.status],
      source: [level ? 'Уровень из свойств заметки' : 'Ориентир по '+(explicit ? 'материалу' : 'разделу'),
        usage ? 'частота из свойств заметки' : 'частота ориентировочная'].join(', '),
    }
  }
  function relations(item, article) {
    const groups = new Map()
    if (!item) return groups
    function link(label, target, title = target?.node.title) {
      if (!target || target === item) return
      if (!groups.has(label)) groups.set(label, new Map())
      groups.get(label).set(target, title)
    }
    const { node, items } = item
    link('Сначала', byNode.get(items.find(n => n.id === node.parent)))
    for (const n of items) if (n.parent === node.id) link(n.depth ? 'Ответвления' : 'Дальше', byNode.get(n))
    for (const edge of edges) {
      const {kind, from, to, left, right} = edge
      if (to.node.path === node.path && node.path) link(({Нужно:'Сначала',Применение:'Использует',Устройство:'Объясняет'})[kind] || kind, from, left)
      if (from.node.path === node.path && node.path) link(({Нужно:'Дальше',Применение:'Где применяется',Устройство:'Как устроено'})[kind] || kind, to, right)
    }
    const existing = new Set([...groups.values()].flatMap(list => [...list.keys()].map(n => n.node.path)))
    for (const path of article?.refs || []) if (!existing.has(path)) link('В заметке',byPath.get(path))
    return groups
  }
  return { roots, records, byPath, record, problems, grade, routes: routes.filter(r=>r.nodes.length), comparisons, edges, relations }
}
