import { button, el, marker } from './graph.mjs'
import { ancestors } from './model.mjs'

export function overlays(app, board, cards, actions) {
  const panel = el('div', 'float')
  panel.hidden = true
  app.append(panel)
  let timer, anchor, menu = false
  const abort = new AbortController()
  function on(target, type, fn) {
    target.addEventListener(type, fn, {signal: abort.signal, capture: true})
  }
  function hide() {
    clearTimeout(timer)
    anchor = null
    menu = false
    panel.hidden = true
    board.classList.remove('fr-tracing')
    for (const n of board.querySelectorAll('.fr-trace')) n.classList.remove('fr-trace')
  }
  function place(x,y) {
    const b = app.getBoundingClientRect()
    panel.hidden = false
    panel.style.left = Math.max(8,Math.min(x-b.x,b.width-panel.offsetWidth-8))+'px'
    panel.style.top = Math.max(8,Math.min(y-b.y,b.height-panel.offsetHeight-8))+'px'
  }
  function trace(record) {
    board.classList.add('fr-tracing')
    for (let r = record; r; r = r.outer) {
      const ids = ancestors(r.items,r.node.id)
      for (const child of r.items) if (child.parent === r.node.id) ids.add(child.id)
      const group = r.card.closest('.fr-branch-body,.fr-board')
      for (const target of group.querySelectorAll(':scope > .fr-row > .fr-cell > .fr-node')) {
        if (ids.has(cards.get(target)?.node.id)) target.parentElement.classList.add('fr-trace')
      }
      for (const edge of group.querySelectorAll(':scope > .fr-lines path')) {
        if (ids.has(edge.dataset.to)) edge.classList.add('fr-trace')
      }
    }
  }
  async function preview(record) {
    const { card, node } = record
    const info = await actions.summary(record)
    if (anchor !== card || menu || !card.isConnected) return
    const top = el('div','top')
    top.append(marker(node.tier), el('span','muted', info.time))
    panel.className = 'fr-float fr-preview'
    panel.replaceChildren(top, el('strong','peek-title',node.title))
    if (info.intro) panel.append(el('div','peek-text',info.intro))
    panel.append(el('div','peek-meta',info.meta), el('div','peek-links',info.links))
    const b = card.getBoundingClientRect()
    place(b.left,b.bottom+10)
    if (panel.getBoundingClientRect().top < b.bottom) place(b.left,b.top-panel.offsetHeight-10)
  }
  function context(record, x, y, keyboard = false) {
    hide()
    menu = true
    anchor = record.card
    panel.className = 'fr-float fr-context'
    panel.replaceChildren(el('strong','menu-caption',record.node.title))
    for (const [label, glyph, action] of actions.commands(record)) {
      panel.append(button('command', label, () => { hide(); action() }, glyph))
    }
    place(x,y)
    if (keyboard) panel.querySelector('button')?.focus()
  }
  on(board, 'pointerover', e => {
    const card = e.target.closest('.fr-node')
    if (!card || card === anchor || menu || e.pointerType === 'touch' || e.buttons) return
    const record = cards.get(card)
    if (!record) return
    hide()
    anchor = card
    timer = setTimeout(() => {
      if (!card.isConnected) return
      trace(record)
      timer = setTimeout(() => preview(record), 300)
    }, 140)
  })
  on(board, 'pointerout', e => {
    if (!menu && anchor && !anchor.contains(e.relatedTarget)) hide()
  })
  on(board, 'contextmenu', e => {
    const card = e.target.closest('.fr-cell')?.querySelector('.fr-node')
    const record = cards.get(card)
    if (!record) return
    e.preventDefault()
    e.stopPropagation()
    const b = card.getBoundingClientRect()
    context(record,e.clientX || b.left,e.clientY || b.bottom, !e.clientX)
  })
  on(app.ownerDocument,'pointerdown', e => { if (!panel.contains(e.target)) hide() })
  on(app, 'keydown', e => {
    if (!menu) return
    if (e.key === 'Escape') {
      e.stopPropagation()
      e.preventDefault()
      anchor?.focus({preventScroll:true})
      hide()
    }
  })
  return { hide, get open() { return menu }, destroy() { hide(); abort.abort(); panel.remove() } }
}
