import { PURPOSES, rowsFor, TIERS } from './model.mjs'
import { icon, subject } from './icons.mjs'

export function el(tag, cls, text) {
  const item = document.createElement(tag)
  item.className = 'fr-' + cls
  if (text != null) item.textContent = text
  return item
}

export function button(cls, label, action, glyph, iconOnly = false) {
  const control = el('button', cls)
  control.type = 'button'
  if (glyph) control.append(icon(glyph))
  if (iconOnly) {
    control.setAttribute('aria-label', label)
    control.title = label
  } else control.append(label)
  control.onclick = action
  return control
}

export function marker(tier) {
  const mark = el('span', 'tier', TIERS[tier])
  mark.dataset.tier = tier
  mark.title = PURPOSES[tier]
  return mark
}

// A side panel can share vertical space with the next steps, up to the
// next card in its column. Phase headings and full-width panels stop all spans.
export function branchLayout(rows, expanded, headings = true) {
  const slots = new Map(), pending = new Map()
  let line = 1
  function close(columns) {
    // Reserve a track when two consecutive cards occupy the same column.
    if (columns.some(col => pending.get(col)?.start === line)) line++
    for (const col of columns) {
      const slot = pending.get(col)
      if (slot) slot.end = line
      pending.delete(col)
    }
  }
  for (const row of rows) {
    if (headings && row.group) {
      close([0,1,2])
      line++
    }
    const wide = expanded.has(row.nodes[0].id) && !row.nodes.slice(1).some(n => expanded.has(n.id))
    const lines = []
    row.cells.forEach(([col, pos], i) => {
      lines[pos - 1] ??= []
      lines[pos - 1].push([col, row.nodes[i].id])
    })
    for (const cells of lines) {
      close(cells.map(([col]) => col))
      for (const [col, id] of cells) {
        const slot = { line, col }
        slots.set(id, slot)
        if (!wide && expanded.has(id)) {
          slot.start = line + 1
          pending.set(col, slot)
        }
      }
      line++
    }
    if (wide) {
      close([0,1,2])
      slots.get(row.nodes[0].id).start = line++
    }
  }
  close([0,1,2])
  return slots
}

function draw(board, edges, targets, branches) {
  const svg = board.querySelector('svg.fr-lines')
  const base = board.getBoundingClientRect()
  if (!base.width) return
  svg.setAttribute('viewBox', '0 0 '+base.width+' '+base.height)
  svg.setAttribute('preserveAspectRatio', 'none')
  const boxes = new Map()
  targets.forEach((card, id) => {
    const rect = card.getBoundingClientRect()
    boxes.set(id, {
      x: rect.left - base.left, y: rect.top - base.top,
      cx: rect.left - base.left + rect.width / 2, cy: rect.top - base.top + rect.height / 2,
      right: rect.right - base.left, bottom: rect.bottom - base.top,
    })
  })
  const paths = []
  let destination
  function line(d, tier, cap = false) {
    const path = document.createElementNS(svg.namespaceURI, 'path')
    path.setAttribute('d', d)
    path.setAttribute('data-tier', tier)
    path.dataset.to = destination
    if (cap) path.classList.add('fr-tip')
    paths.push(path)
  }
  for (const { id, parent, tier } of edges) {
    destination = id
    const panel = branches.get(id)?.panel
    if (panel) {
      const card = boxes.get(id)
      const rect = panel.getBoundingClientRect()
      if (Math.abs(rect.x - base.x + rect.width / 2 - card.cx) < 1) {
        line('M' + card.cx + ' ' + card.bottom + ' V' + (rect.top - base.top), tier, true)
      }
    }
    const a = boxes.get(parent), b = boxes.get(id)
    if (!a || !b) continue
    if (Math.abs(a.cx - b.cx) < 1) {
      const x = b.cx, y = b.y - 5
      line('M' + x + ' ' + a.bottom + ' V' + y, tier)
      line('M' + (x-4) + ' ' + (y-5) + ' l4 5 4-5', tier, true)
    } else {
      const dir = b.cx > a.cx ? 1 : -1
      const x = (dir === 1 ? b.x : b.right) - 5 * dir
      const start = dir === 1 ? a.right : a.x
      let d = 'M' + start + ' ' + a.cy
      if (Math.abs(a.cy - b.cy) > 1) {
        const mx = (start+x)/2, r = Math.min(7, Math.abs(mx-x)*0.7, Math.abs(b.cy-a.cy)/2)
        d += ' H' + (mx-r*dir) + ' Q' + mx + ' ' + a.cy + ' ' + mx + ' ' + (a.cy+r)
          + ' V' + (b.cy-r) + ' Q' + mx + ' ' + b.cy + ' ' + (mx+r*dir) + ' ' + b.cy
      }
      line(d + ' H' + x, tier)
      line('M' + (x-5*dir) + ' ' + (b.cy-4) + ' l' + (5*dir) + ' 4 ' + (-5*dir) + ' 4', tier, true)
    }
  }
  svg.replaceChildren(...paths)
}

export function graph(board, nodes, choose, activate, options = {}) {
  const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg')
  svg.setAttribute('class', 'fr-lines')
  svg.setAttribute('aria-hidden', 'true')
  board.replaceChildren(svg)
  const targets = new Map()
  const branches = new Map()
  const rows = rowsFor(nodes)
  const headings = new Map()
  const nested = board.classList.contains('fr-branch-body')
  function arrange() {
    const spread = [...branches.values()].some(({ panel }) => panel.dataset.col !== '1')
    board.classList.toggle('fr-spread', spread)
    if (!spread) return
    for (const [id, slot] of branchLayout(rows, branches, !nested)) {
      targets.get(id).parentElement.style.setProperty('--track', slot.line)
      headings.get(id)?.style.setProperty('--track', slot.line - 1)
      const panel = branches.get(id)?.panel
      if (!panel) continue
      panel.style.setProperty('--track', slot.end ? slot.start + ' / ' + slot.end : slot.start)
      panel.style.setProperty('--column', slot.end ? slot.col + 1 : '1 / -1')
    }
  }
  board.classList.remove('fr-spread')
  let group = 0, order = 0
  for (const row of rows) {
    if (row.group) {
      const heading = el('div', 'phase')
      heading.append(el('span', 'phase-id', String(++group).padStart(2, '0')), row.group)
      board.append(heading)
      headings.set(row.nodes[0].id, heading)
    }
    const grid = el('div', 'row')
    board.append(grid)
    // Keep keyboard order parent-first, independent of which side a branch sits on.
    for (const [i, node] of row.nodes.entries()) {
      const [column, line] = row.cells[i]
      const cell = el('div', 'cell')
      cell.dataset.col = column
      cell.dataset.tier = node.tier
      cell.style.setProperty('--pos', line)
      const card = button('node', '', event => {
        if (event.detail < 2) choose(node, event, card)
      })
      card.ondblclick = event => {
        if (event.button !== 0) return
        event.preventDefault()
        event.stopPropagation()
        activate(node, card)
      }
      cell.append(card)
      const glyph = el('span', 'glyph')
      if (node.steps) {
        glyph.dataset.brand = subject(node)
        glyph.append(icon(glyph.dataset.brand, 21))
      }
      else if (!node.depth) glyph.textContent = String(++order).padStart(2, '0')
      else glyph.append(icon(node.children ? 'layers' : 'note', 16))
      card.dataset.tier = node.tier
      card.dataset.col = column
      card.dataset.depth = node.depth
      card.setAttribute('aria-label', node.title + ' · ' + TIERS[node.tier])
      card.append(glyph, el('span', 'label', node.title))
      const count = node.course?.count ?? node.count
      if (count) {
        const drill = button('expand', String(count), () => activate(node, card))
        drill.append(icon('right', 14))
        drill.title = 'Открыть раздел «' + node.title + '». Материалов — ' + count
        drill.setAttribute('aria-label', drill.title)
        cell.append(drill)
        if (options.branch) {
          const fold = button('fold', '', toggle)
          function label(open) {
            fold.replaceChildren(icon(open ? 'minus' : 'plus', 15))
            fold.setAttribute('aria-expanded', String(open))
            fold.title = (open ? 'Свернуть' : 'Раскрыть') + ' на карте · ' + node.title
            fold.setAttribute('aria-label', fold.title)
          }
          function toggle(event) {
            const branch = branches.get(node.id)
            const before = card.getBoundingClientRect()
            if (branch) {
              branch.destroy()
              branches.delete(node.id)
            } else {
              const panel = el('div', 'branch')
              panel.dataset.col = column
              panel.dataset.tier = node.tier
              const caption = button('branch-title', node.title, toggle, 'minus')
              caption.setAttribute('aria-label', 'Свернуть раздел «' + node.title + '»')
              const inside = el('div','branch-body')
              panel.append(caption, inside)
              cell.after(panel)
              const inner = options.branch(inside, node, card)
              branches.set(node.id, { panel, destroy() { inner.destroy(); panel.remove() } })
            }
            label(!branch)
            arrange()
            redraw()
            options.changed(card, before, !branch, event.isTrusted)
          }
          label(false)
          cell.append(fold)
        }
      }
      options.register?.(card, node, nodes)
      grid.append(cell)
      targets.set(node.id, card)
    }
  }
  const redraw = () => draw(board, nodes, targets, branches)
  const observer = new ResizeObserver(redraw)
  observer.observe(board)
  for (const card of targets.values()) observer.observe(card)
  return {
    targets,
    highlight(selected) {
      for (const [id, card] of targets) card.setAttribute('aria-pressed', String(id === selected.id))
    },
    destroy() {
      observer.disconnect()
      for (const branch of branches.values()) branch.destroy()
    },
  }
}
