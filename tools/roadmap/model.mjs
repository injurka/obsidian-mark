export const SOURCE = 'Frontend/Маршрут Frontend'
export const TIERS = ['Основа', 'Полезно', 'По выбору', 'Углубление', 'Справочник']
export const PURPOSES = [
  'Основной порядок изучения на этом уровне.',
  'Частый сценарий. Его можно пройти вместе с основным шагом.',
  'Выбирай, если технология или сценарий нужны в твоём проекте.',
  'Устройство механизма и сложные случаи. Начни с предыдущего шага.',
  'Открывай, когда понадобится сверить детали.',
]

// Index only notes in this collection. A short name must have one unambiguous owner.
export function library(paths) {
  const files = new Set(paths.filter(path => path.startsWith('Frontend/')))
  const index = new Map()
  for (const path of files) {
    const parts = path.split('/')
    for (let i = 0; i < parts.length; i++) {
      const suffix = parts.slice(i).join('/')
      index.set(suffix, index.has(suffix) ? null : path)
    }
  }
  function resolve(target) {
    let path = target.trim().replace(/#.*$/, '').replace(/^\/+|\.md$/gi, '')
    try { path = decodeURIComponent(path) } catch { /* a literal percent in a title */ }
    if (!path || path.split('/').some(part => part === '..' || part === '.')) return null
    return files.has(path) ? path : index.get(path) || null
  }
  return { files, resolve }
}

export function navPaths(items, root = 'Frontend', metadata) {
  return items.flatMap(item => {
    const path = root + '/' + item.sysname
    if (item.type === 'directory') return navPaths(item.children || [], path, metadata)
    if (item.meta) metadata?.set(path, item.meta)
    return [path]
  })
}

// Directory extensions are missing from Wander Mark's nav.json, but the
// exported Markdown URLs and the files on disk retain them.
export function navKey(path) {
  return path.replace(/\.[^/.]+(?=\/)/g, '')
}

// The CLI turns wikilinks into [label](/Frontend/path (with parentheses)).
export function links(line, index) {
  const out = []
  const pattern = /(?<!!)\[\[([^\]|]+)(?:\|([^\]]+))?\]\]|(?<!!)\[([^\]]+)\]\((\/Frontend\/)/g
  let match
  while ((match = pattern.exec(line))) {
    let target = match[1]
    if (match[4]) {
      let depth = 1
      const start = pattern.lastIndex - match[4].length
      for (let i = pattern.lastIndex; i < line.length; i++) {
        if (line[i] === '(') depth++
        if (line[i] === ')' && --depth === 0) {
          target = line.slice(start, i)
          pattern.lastIndex = i + 1
          break
        }
      }
    }
    if (!target) continue
    const title = match[2] || match[3] || target.split('/').at(-1)
    let path = index.resolve(target)
    if (!path && match[4]) {
      const actual = target.slice(1).split('#')[0]
      if (index.files.has(navKey(actual)) && !actual.split('/').some(s => s === '.' || s === '..')) path = actual
    }
    out.push({ path, title: title.trim(), target, start: match.index, end: pattern.lastIndex })
  }
  return out
}

function prose(text) {
  return text.replace(/^(?:\uFEFF)?---\r?\n[\s\S]*?\n---\s*\n/, '')
    .replace(/^(\x60{3,}|~{3,})[^\n]*\n[\s\S]*?^\1\s*$/gm, '')
    .replace(/\x60([^\x60\n]+)\x60/g, (_, code) => code.replace(/[\[\]]/g, '')).split(/\r?\n/)
}

export function parseRoute(text, index) {
  const topics = []
  const problems = []
  const stack = []
  const seen = new Set()
  let group, current, previous
  function fail(line, why) { throw new Error(why + ' — ' + line.slice(0, 100)) }
  for (const raw of prose(text)) {
    const line = raw.trim()
    const heading = /^(#{2,5})\s+(.+)$/.exec(line)
    if (heading) {
      const depth = heading[1].length - 3
      if (depth < 0) {
        group = heading[2].trim()
        current = null
        stack.length = 0
        continue
      }
      const [moc] = links(line, index)
      const tier = TIERS.indexOf(heading[2].split('·').at(-1).trim())
      if (!moc || !group || tier < 0 || (depth === 0) !== (tier === 0)) {
        fail(line, 'Проверь заголовок, ссылку и приоритет')
      }
      const parent = depth ? stack[depth - 1] : previous
      if (depth && !parent) fail(line, 'У ветки нет родительской темы')
      const id = moc.path || moc.target
      if (seen.has(id)) fail(line, 'Тема повторяется')
      seen.add(id)
      current = { ...moc, id, group, tier, parent: parent?.id, depth, steps: [], guides: [], goal: '' }
      if (!moc.path) problems.push(moc.target)
      if (!depth) previous = current
      stack.length = depth
      stack.push(current)
      topics.push(current)
    } else if (current && line) {
      if (/^\d+\.\s/.test(line)) {
        const [step, ...more] = links(line, index)
        if (!step || more.length > 2) fail(line, 'Для шага нужны от одной до трёх ссылок')
        for (const ref of [step, ...more]) {
          if (!ref.path) problems.push(ref.target)
        }
        current.steps.push({ ...step, more })
      } else if (/^Подробно\s*·/.test(line)) {
        const [plan] = links(line, index)
        if (!plan || current.plan) fail(line, 'Нужна одна подробная карта на тему')
        current.plan = plan
        if (!plan.path) problems.push(plan.target)
      } else if (!line.startsWith('>')) {
        // A soft line break before «Карты» can become a space on export.
        const start = line.search(/(?:^|\s)Карты\s*·\s*(?=\[)/)
        const description = start < 0 ? line : line.slice(0, start).trimEnd()
        if (description) current.goal = [current.goal, description].filter(Boolean).join(' ')
        if (start < 0) continue
        for (const ref of links(line.slice(start), index)) {
          if (!ref.path) problems.push(ref.target)
          current.guides.push(ref)
        }
      }
    }
  }
  if (!topics.length) throw new Error('В маршруте пока нет тем')
  for (const topic of topics) {
    if (!topic.steps.length) fail(topic.title, 'Нет шагов для изучения')
  }
  return { topics, problems }
}

// Do not turn arbitrary cross-references into prerequisites. Preserve the order
// of the originating MOC, including material added since the route was written.
export function catalog(text, index, topic) {
  const groups = new Map()
  const seen = new Set([topic.path, SOURCE])
  let section = 'Обзор'
  for (const line of prose(text)) {
    const refs = links(line, index)
    if (/^#{2,6} /.test(line)) {
      section = refs[0]?.title || line.replace(/^#+\s+/, '').replaceAll('**', '')
    }
    for (const ref of refs) {
      if (!ref.path || seen.has(ref.path)) continue
      seen.add(ref.path)
      if (!groups.has(section)) groups.set(section, [])
      groups.get(section).push(ref)
    }
  }
  return [...groups]
}

export function lessonMap(topic) {
  const result = []
  let previous
  topic.steps.forEach((step, i) => {
    const id = String(i)
    result.push({ ...step, id, parent: previous, tier: 0, depth: 0, group: topic.title })
    previous = id
    step.more.forEach((ref, j) => {
      const match = topic.course?.byId.get(ref.path)
      const tier = match?.children || /\bMOC\b/.test(ref.target) ? 4 : match?.tier || 1
      result.push({ ...ref, id: id + '-' + j, parent: id, tier, depth: 1, group: topic.title })
    })
  })
  return result
}

export function ancestors(nodes, id) {
  const byId = new Map(nodes.map(node => [node.id, node]))
  const ids = new Set()
  while (byId.has(id) && !ids.has(id)) {
    ids.add(id)
    id = byId.get(id).parent
  }
  return ids
}

export function completed(node, done) {
  if (node.children) return node.children.every(child => child.depth || completed(child, done))
  if (!node.steps) return done.has(node.path)
  return node.steps.every(step => done.has(step.path)) || (!!node.course && completed(node.course, done))
}

export function nextStep(nodes, node, done) {
  if (node.depth) {
    const child = nodes.find(n => n.parent === node.id && !completed(n, done))
    if (child) return child
  }
  const rest = nodes.slice(nodes.indexOf(node) + 1)
  return rest.find(n => !n.depth && !completed(n, done))
    || nodes.find(n => !n.depth && n !== node && !completed(n, done))
}

// One grid per trunk node. Keep each branch and its continuation adjacent in
// DOM order, including when both branches share a column on a small screen.
export function rowsFor(nodes) {
  const rows = []
  let group, single = 0
  for (const core of nodes.filter(n => !n.depth)) {
    const branches = nodes.filter(n => n.depth === 1 && n.parent === core.id)
    const columns = [0, 0, 0]
    const row = { group: group === core.group ? null : core.group, nodes: [core], cells: [[1, 1]] }
    branches.forEach((branch, i) => {
      const side = (branches.length === 1 ? ++single % 2 : i % 2) * 2
      for (const member of [branch, ...nodes.filter(n => n.parent === branch.id)]) {
        row.nodes.push(member)
        row.cells.push([side, ++columns[side]])
      }
    })
    rows.push(row)
    group = core.group
  }
  return rows
}

// In existing MOCs only follow actual arrows, ordered instructions and
// "С чего начать" lists. Adjacent links in the directory are not a syllabus.
export function guides(topic) {
  const nested = topic.steps.flatMap(step => step.more)
    .filter(ref => /\bMOC\b/i.test(ref.path?.split('/').at(-1)))
  return [topic, ...topic.guides, ...nested].filter(ref => ref.path)
}

export function studyPaths(text, index, source) {
  const routes = []
  let section = source.title, ordered = []
  function add(label, steps) {
    if (steps.length < 2 || steps.some(step => !step.path)) return
    const key = steps.map(s => s.path).join('|')
    if (!routes.some(route => route.key === key)) {
      routes.push({ key, title: label, steps, source: source.path })
    }
  }
  function finish() {
    add(section === 'С чего начать' ? source.title : section, ordered)
    ordered = []
  }
  for (const line of prose(text)) {
    if (!line.trim()) continue
    if (/^#{1,6} /.test(line)) {
      finish()
      section = line.replace(/^#+\s+/, '').replaceAll('**', '')
      continue
    }
    const refs = links(line, index)
    const chains = []
    for (let i = 1; i < refs.length; i++) {
      if (line.slice(refs[i - 1].end, refs[i].start).trim() !== '→') continue
      if (chains.at(-1)?.at(-1) !== refs[i - 1]) chains.push([refs[i - 1]])
      chains.at(-1).push(refs[i])
    }
    const numbered = /^(\d+)\.\s+/.exec(line)
    const starter = section === 'С чего начать' && /^[-*]\s+/.test(line)
    if (!chains.length && refs.length && (numbered || starter)) {
      if (numbered?.[1] === '1') finish()
      ordered.push({ ...refs[0], more: refs.slice(1).filter(ref => ref.path) })
      continue
    }
    finish()
    for (const chain of chains) {
      const prefix = line.slice(0, refs[0].start).replace(/^(?:[-*]|\d+\.)\s+/, '')
        .replace(/[|*]/g, '').replace(/[.\s—]+$/, '').trim()
      const title = prefix || section
      add(chains.length > 1 ? title + ' · ' + chain[0].title : title,
        chain.map(ref => ({ ...ref, more: [] })))
    }
  }
  finish()
  return routes
}
