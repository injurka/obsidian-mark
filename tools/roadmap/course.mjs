import { ancestors, links, TIERS } from './model.mjs'

// A list's indentation describes containment. Within one list the main items
// form a sequence, and each other item branches from the preceding main item.
export function parseCourse(text, index, topic) {
  const root = { title: topic.title, children: [], byId: new Map(), problems: [] }
  const stack = [{ owner: root, indent: 0 }]
  let started = false
  let previous
  for (const [i, line] of text.split(/\r?\n/).entries()) {
    if (/^##\s+Карта\s*$/.test(line)) { started = true; continue }
    if (!started || !line.trim()) continue
    if (/^##? /.test(line)) break
    const fail = why => { throw new Error(topic.title + ', строка ' + (i + 1) + ' — ' + why) }
    const hint = /^\s*>\s+(.+)$/.exec(line)
    if (hint && previous) {
      previous.hint = [previous.hint, hint[1]].filter(Boolean).join(' ')
      continue
    }
    const parts = /^(\s*)[-*]\s+([^·]+?)\s*·\s*(.+?)\s*$/.exec(line)
    if (!parts) fail('ожидается пункт с приоритетом')
    const indent = parts[1].replaceAll('\t', '    ').length
    const tier = TIERS.indexOf(parts[2])
    if (tier < 0) fail('неизвестный приоритет «' + parts[2] + '»')
    if (indent > stack.at(-1).indent) {
      if (!previous) fail('нет родительского раздела')
      previous.children = []
      stack.push({ owner: previous, indent })
    }
    while (indent < stack.at(-1).indent) stack.pop()
    const frame = stack.at(-1)
    if (frame.indent !== indent) fail('проверь отступ')
    if (tier && !frame.main) fail('начни уровень с основы')
    const [ref, other] = links(parts[3], index)
    if (other || (ref && (ref.start || ref.end !== parts[3].length))) fail('для пункта нужна одна ссылка')
    const title = ref?.title || parts[3]
    const id = ref?.path || ref?.target || (frame.owner.id || '') + '/' + title
    if (root.byId.has(id)) fail('повторяется пункт «' + title + '»')
    if (ref && !ref.path) root.problems.push(ref.target)
    const node = {
      id, title, path: ref?.path, target: ref?.target, tier, depth: tier ? 1 : 0,
      group: frame.owner.title, section: frame.owner.id, parent: frame.main,
    }
    frame.owner.children.push(node)
    if (!tier) frame.main = id
    root.byId.set(id, node)
    previous = node
  }
  if (!root.children.length) throw new Error('В карте «' + topic.title + '» нет раздела «Карта» с пунктами')
  function count(group) {
    group.count = 0
    for (const child of group.children) {
      if (child.children) count(child)
      else if (!child.target) throw new Error('Нужны ссылка или подпункты для «' + child.title + '»')
      group.count += child.count ?? 1
    }
  }
  count(root)
  return root
}

export function sections(course, node) {
  const path = []
  for (let section = course.byId.get(node.section); section; section = course.byId.get(section.section)) {
    path.unshift(section)
  }
  return path
}

// Collapse each preceding chapter to one step. Do not mix in parallel branches.
export function coursePath(course, node) {
  const result = []
  for (const target of [...sections(course, node), node]) {
    const siblings = (course.byId.get(target.section) || course).children
    const keep = ancestors(siblings, target.id)
    for (const item of siblings) {
      if (keep.has(item.id)) result.push({ ...item, depth: 0, parent: result.at(-1)?.id })
    }
  }
  return result
}

export function byPriority(nodes, filter) {
  if (filter == null) return nodes
  const keep = new Set()
  for (const node of nodes) {
    if (node.tier === filter) for (const id of ancestors(nodes, node.id)) keep.add(id)
  }
  return nodes.filter(node => keep.has(node.id))
}

export function noteInfo(text) {
  const metadata = /^---\r?\n([\s\S]*?)\r?\n---/.exec(text || '')?.[1]
  if (!metadata) return ''
  const level = /^level: *(\w+)/m.exec(metadata)?.[1]
  const status = /^status: *(\w+)/m.exec(metadata)?.[1]
  const levels = { basic: 'Базовый', middle: 'Middle', senior: 'Senior', internals: 'Исходный код' }
  const statuses = { experimental: 'Экспериментально', legacy: 'Устаревшее' }
  return [levels[level], statuses[status]].filter(Boolean).join(' · ')
}
