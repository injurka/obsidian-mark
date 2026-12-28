import { button, el } from './graph.mjs'
import { icon } from './icons.mjs'

const clamp = (x, min, max) => Math.min(max, Math.max(min, x))
const ZOOMS = [.25, .5, .75, .9, 1, 1.15, 1.3, 1.5, 1.75, 2]
export function zoomLayer(k, expanded) {
  if (k < .38 && !expanded) return 'overview'
  return k >= 1.32 ? 'rich' : 'map'
}

// Card positions are in world coordinates. Only the plane moves. SVG links,
// the minimap and pointer hit testing use the same transform.
export function canvas(app, viewport, board, actions) {
  const plane = el('div', 'plane')
  viewport.tabIndex = 0
  viewport.setAttribute('role','region')
  viewport.setAttribute('aria-label','Схема. Стрелки перемещают карту, плюс и минус меняют масштаб, 0 возвращает к теме.')
  plane.append(board)
  const bar = el('div', 'camera')
  const mini = el('div', 'mini')
  const atlas = el('div', 'overview')
  atlas.hidden = true
  const screen = button('cam', 'Во весь экран', fullscreen, 'fullscreen', true)
  const percent = button('percent', '100%', () => zoom(1))
  percent.title = 'Вернуть масштаб 100%'
  const toggleMini = button('cam', 'Мини-карта', () => {
    showMini = mini.hidden
    updateMini()
  }, 'map', true)
  const fold = button('cam', 'Свернуть все ветки', () => actions.collapse(), 'collapse', true)
  function increment(dir) {
    zoom(dir > 0 ? ZOOMS.find(z => z > k + .005) ?? 2 : ZOOMS.findLast(z => z < k - .005) ?? .25)
  }
  bar.append(button('cam', 'Отдалить', () => increment(-1), 'minus', true), percent,
    button('cam', 'Приблизить', () => increment(1), 'plus', true), el('span','divider'),
    button('cam', 'В центр к выбранной теме', () => center(actions.current()), 'crosshair', true),
    fold, toggleMini, screen)
  viewport.append(plane, mini, atlas, bar)
  let x = 0, y = 0, k = 1, showMini, frame, lastWidth = 0
  let miniX = 0, miniY = 0, miniScale = 1
  const points = new Map()
  const abort = new AbortController()
  const on = (target, type, fn, options) => target.addEventListener(type, fn, { ...options, signal: abort.signal })
  const rect = () => viewport.getBoundingClientRect()
  const position = target => {
    const b = target.getBoundingClientRect(), v = rect()
    return { x: b.left + b.width / 2 - v.left, y: b.top + b.height / 2 - v.top }
  }
  function updateMini() {
    const { width, height } = rect()
    const useful = width >= 740 && height >= 410 && (board.offsetHeight*k > height + 86 || k > 1 || Math.abs(x)+Math.abs(y) > 85)
    mini.hidden = !(showMini ?? useful) || !atlas.hidden || !width
    toggleMini.setAttribute('aria-pressed', String(!mini.hidden))
    if (mini.hidden) return
    const w = mini.clientWidth, h = mini.clientHeight
    const bw = board.offsetWidth, bh = board.offsetHeight
    const c = mini.firstChild
    if (!c || !bh || !w) return
    miniScale = Math.min((w-10) / bw, (h-10) / bh)
    miniX = (w-bw*miniScale)/2
    miniY = (h-bh*miniScale)/2
    Object.assign(c.style, { width: bw*miniScale+'px', height: bh*miniScale+'px', left: miniX+'px', top: miniY+'px' })
    const marker = mini.lastChild
    Object.assign(marker.style, { left: miniX-x*miniScale/k+'px', top: miniY-y*miniScale/k+'px',
      width: width*miniScale/k+'px', height: height*miniScale/k+'px' })
  }
  function measure() {
    const base = board.getBoundingClientRect()
    if (!base.width) return
    const c = el('canvas', 'mini-drawing')
    const ratio = Math.min(1, 360 / Math.max(board.offsetWidth, board.offsetHeight))
    c.width = Math.max(1, Math.round(board.offsetWidth * ratio))
    c.height = Math.max(1, Math.round(board.offsetHeight * ratio))
    const g = c.getContext('2d')
    for (const card of board.querySelectorAll('.fr-node')) {
      const r = card.getBoundingClientRect()
      if (!r.width) continue
      g.fillStyle = card.matches('[aria-pressed=true]') ? '#5542cf' : ['#a09ae7','#52b5a2','#dfa25c','#6a9eda','#95a3ba'][card.dataset.tier]
      g.fillRect((r.x-base.x)*ratio/k, (r.y-base.y)*ratio/k, r.width*ratio/k, Math.max(1, r.height*ratio/k))
    }
    mini.replaceChildren(c, el('div', 'mini-frame'))
    updateMini()
  }
  function refresh() {
    cancelAnimationFrame(frame)
    frame = requestAnimationFrame(measure)
    fold.disabled = !board.querySelector('.fr-fold[aria-expanded=true]')
  }
  function move(dx, dy) {
    x += dx
    y += dy
    plane.style.transform = 'translate3d('+x+'px,'+y+'px,0) scale('+k+')'
    viewport.style.backgroundPosition = x+'px '+y+'px'
    viewport.style.backgroundSize = 17*k+'px '+17*k+'px'
    updateMini()
  }
  function center(target) {
    if (!atlas.hidden) zoom(1)
    if (!target?.isConnected || !target.offsetWidth) target = actions.current()
    if (!target?.offsetWidth) return
    const p = position(target), v = rect()
    move(v.width/2-p.x, v.height/2-p.y)
  }
  function reveal(card) {
    if (!card?.offsetWidth || !atlas.hidden) return
    const b = card.getBoundingClientRect(), v = rect()
    const overlaps = control => {
      if (control.hidden) return false
      const rect = control.getBoundingClientRect()
      return rect.left < b.right && b.left < rect.right && rect.top < b.bottom && b.top < rect.bottom
    }
    const dx = b.left < v.left || b.right > v.right ? v.left + (v.width - b.width)/2 - b.left : 0
    const dy = b.top < v.top + 6 || b.bottom > v.bottom - 8 || overlaps(mini) || overlaps(bar)
      ? v.top + (v.height - b.height)/2 - b.top : 0
    if (dx || dy) move(dx, dy)
  }
  // When the text inside cards changes their height, anchor the closest
  // visible card rather than an old selection far outside the viewport.
  function closestCard(point) {
    let best, distance = Infinity
    for (const card of board.querySelectorAll('.fr-node')) {
      const pos = position(card)
      const d = (pos.x-point.x)**2 + (pos.y-point.y)**2
      if (d < distance) { distance = d; best = card }
    }
    return best
  }
  function zoom(next, point, target, restoring = false) {
    const v = rect(), old = k, layer = viewport.dataset.zoom
    k = clamp(next, .25, 2)
    const p = point || { x: v.width/2, y: v.height/2 }
    const level = zoomLayer(k,!!board.querySelector('.fr-branch'))
    const reflow = level !== layer && (level === 'rich' || layer === 'rich')
    const anchor = !restoring && reflow && (target || closestCard(p))
    const before = anchor && position(anchor)
    percent.textContent = Math.round(k * 100)+'%'
    viewport.dataset.zoom = level
    move((p.x-x)*(1-k/old), (p.y-y)*(1-k/old))
    if (level !== layer) {
      atlas.hidden = level !== 'overview'
      plane.inert = !atlas.hidden
      if (!atlas.hidden) {
        atlas.replaceChildren()
        actions.overview(atlas, target => { zoom(1); reveal(target) })
      } else {
        if (level === 'rich') actions.enrich()
        if (before) {
          const after = position(anchor)
          move(p.x+(before.x-p.x)*k/old-after.x, p.y+(before.y-p.y)*k/old-after.y)
        }
        if (layer === 'overview') center(actions.current())
      }
    }
    refresh()
  }
  function reset() {
    x = y = 0
    k = 1
    atlas.hidden = true
    plane.inert = false
    viewport.dataset.zoom = zoomLayer(k,false)
    percent.textContent = '100%'
    move(0,0)
    refresh()
  }
  function restore(state) {
    if (!state || lastWidth !== state.width) return
    zoom(state.k,null,null,true)
    move(state.x-x,state.y-y)
  }
  on(viewport, 'keydown', e => {
    if (e.altKey || e.ctrlKey || e.metaKey || e.target.closest('.fr-overview')) return
    const commands = {
      '+':()=>increment(1), '=':()=>increment(1), '-':()=>increment(-1),
      '0':()=>{zoom(1); center(actions.current())},
      ArrowLeft:()=>move(90,0), ArrowRight:()=>move(-90,0),
      ArrowUp:()=>move(0,90), ArrowDown:()=>move(0,-90),
      PageDown:()=>move(0,-viewport.clientHeight*.75), PageUp:()=>move(0,viewport.clientHeight*.75),
    }
    if (!Object.hasOwn(commands,e.key)) return
    e.preventDefault()
    e.stopPropagation()
    actions.hide()
    commands[e.key]()
  })
  on(viewport, 'wheel', e => {
    if (e.target.closest('.fr-overview') && atlas.scrollHeight > atlas.clientHeight && !e.ctrlKey) return
    e.preventDefault()
    actions.hide()
    if (e.shiftKey || Math.abs(e.deltaX) > Math.abs(e.deltaY)) return move(-e.deltaX, -e.deltaY)
    const v = rect()
    const d = e.deltaY * (e.deltaMode ? 30 : 1)
    zoom(k * Math.exp(-clamp(d, -180, 180) * .0018), {x:e.clientX-v.x,y:e.clientY-v.y}, e.target.closest('.fr-node'))
  }, { passive: false })
  let drag = false, moved = false, distance
  on(viewport, 'pointerdown', e => {
    if (e.target.closest('.fr-mini,.fr-overview,.fr-camera')) return
    if (e.button !== 0 && e.button !== 1) return
    points.set(e.pointerId, {x:e.clientX,y:e.clientY})
    if (points.size === 1) { moved = false; distance = 0 }
    if (e.button === 1) e.preventDefault()
  })
  on(viewport, 'pointermove', e => {
    const prev = points.get(e.pointerId)
    if (!prev) return
    const dx = e.clientX-prev.x, dy = e.clientY-prev.y
    if (!drag && Math.hypot(dx,dy) < 5 && points.size === 1) return
    viewport.setPointerCapture(e.pointerId)
    drag = moved = true
    viewport.classList.add('fr-panning')
    actions.hide()
    points.set(e.pointerId, {x:e.clientX,y:e.clientY})
    if (points.size === 1) move(dx,dy)
    else {
      const [a,b] = points.values()
      const v = rect(), size = Math.hypot(a.x-b.x,a.y-b.y)
      if (distance) zoom(k * size/distance, {x:(a.x+b.x)/2-v.x,y:(a.y+b.y)/2-v.y})
      distance = size
    }
  })
  function end(e) {
    points.delete(e.pointerId)
    distance = 0
    if (!points.size) {
      drag = false
      viewport.classList.remove('fr-panning')
    }
  }
  for (const type of ['pointerup','pointercancel']) on(viewport.ownerDocument, type, end, { capture: true })
  on(plane, 'click', e => {
    if (moved && e.detail) { e.preventDefault(); e.stopPropagation() }
    moved = false
  }, { capture: true })
  function navigate(e) {
    const r = mini.getBoundingClientRect(), v = rect()
    move(v.width/2-x-(e.clientX-r.left-miniX)*k/miniScale, v.height/2-y-(e.clientY-r.top-miniY)*k/miniScale)
  }
  on(mini, 'pointerdown', e => {
    if (e.button !== 0) return
    mini.setPointerCapture(e.pointerId)
    navigate(e)
  })
  on(mini, 'pointermove', e => { if (mini.hasPointerCapture(e.pointerId)) navigate(e) })
  const doc = app.ownerDocument
  async function fullscreen() {
    try {
      if (doc.fullscreenElement === app) await doc.exitFullscreen()
      else if (app.classList.contains('fr-max')) app.classList.remove('fr-max')
      else await app.requestFullscreen()
    } catch { app.classList.toggle('fr-max') }
    syncFullscreen()
  }
  function syncFullscreen() {
    const full = doc.fullscreenElement === app || app.classList.contains('fr-max')
    screen.replaceChildren(icon(full ? 'restore' : 'fullscreen'))
    screen.setAttribute('aria-label', screen.title = full ? 'Выйти из полноэкранного режима' : 'Во весь экран')
  }
  on(doc, 'fullscreenchange', syncFullscreen)
  on(plane, 'focusin', e => {
    if (e.target.matches(':focus-visible')) reveal(e.target)
  })
  const observer = new ResizeObserver(() => {
    if (!viewport.clientWidth) return
    if (lastWidth && lastWidth !== viewport.clientWidth) reveal(actions.current())
    lastWidth = viewport.clientWidth
    refresh()
  })
  observer.observe(board)
  observer.observe(viewport)
  reset()
  return { reveal, center, refresh, reset, position, move, zoom, restore,
    dock(parent,before = null) {
      if (bar.parentElement !== parent) parent.insertBefore(bar,before)
    },
    snapshot:()=>({x,y,k,width:lastWidth}),
    get rich() { return viewport.dataset.zoom === 'rich' },
    get overview() { return !atlas.hidden },
    destroy() { abort.abort(); observer.disconnect(); cancelAnimationFrame(frame) },
  }
}
