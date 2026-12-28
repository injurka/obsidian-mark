import { el, button } from './graph.mjs'
import { icon } from './icons.mjs'

let serial = 0
const active = new WeakMap()

function symbol(name,size) {
  if (!name.startsWith('tier-')) return icon(name,size)
  const swatch = el('span','tier')
  swatch.dataset.tier = name.slice(5)
  return swatch
}

export function closePicker(app, focus = false) {
  return active.get(app)?.(focus)
}

export function picker(name, choices, change, value = 0, glyphs = []) {
  const trigger = button('picker','',()=>open())
  const label = el('span','choice')
  const glyph = i => Array.isArray(glyphs) ? glyphs[i] : glyphs[choices[i]] || 'route'
  const id = 'fr-options-'+(++serial)
  trigger.setAttribute('aria-haspopup','listbox')
  trigger.setAttribute('aria-expanded','false')
  trigger.setChoice = (i, options = choices) => {
    choices = options
    value = Math.max(0,i)
    trigger.disabled = !choices.length
    label.textContent = choices[value] || name
    trigger.title = name+' · '+label.textContent
    trigger.setAttribute('aria-label',trigger.title)
    trigger.replaceChildren(...(glyph(value) ? [symbol(glyph(value),16)] : []),label,icon('down',15))
  }
  trigger.setChoice(value)
  trigger.onkeydown = e=>{
    if (['ArrowDown','ArrowUp','Home','End'].includes(e.key)) {
      e.preventDefault()
      e.stopPropagation()
      open(e.key==='Home' ? 0 : e.key==='End' ? choices.length-1 : value)
    }
  }
  function open(start = value) {
    const app = trigger.closest('.fr-app')
    if (!app || trigger.disabled) return
    closePicker(app)
    const doc = app.ownerDocument
    const abort = new AbortController()
    const shade = el('div','shade')
    const panel = el('div','pop')
    const top = el('div','pop-top',name)
    const list = el('div','listbox')
    list.id = id
    list.setAttribute('role','listbox')
    list.setAttribute('aria-label',name)
    list.tabIndex = 0
    const area = app.getBoundingClientRect()
    const small = area.width <= 580 || area.height < 440
    if (small) {
      shade.classList.add('fr-sheet')
      top.append(button('pop-close','Закрыть',()=>close(true),'close',true))
    }
    function close(focus) {
      abort.abort()
      observer.disconnect()
      active.delete(app)
      shade.remove()
      trigger.removeAttribute('aria-controls')
      trigger.setAttribute('aria-expanded','false')
      if (focus) trigger.focus({preventScroll:true})
      return true
    }
    function choose(i) {
      close(true)
      if (i===value) return
      trigger.setChoice(i)
      change(i)
    }
    const rows = choices.map((title,i)=>{
      const row = el('div','option')
      row.id = id+'-'+i
      row.setAttribute('role','option')
      row.setAttribute('aria-selected',String(i===value))
      if (glyph(i)) row.append(symbol(glyph(i),17))
      row.append(el('span','option-name',title))
      if (i===value) row.append(icon('check',17))
      row.onclick = ()=>choose(i)
      row.onpointermove = event=>{ if (event.pointerType==='mouse') highlight(i,false) }
      return row
    })
    list.append(...rows)
    panel.append(top,list)
    shade.append(panel)
    app.append(shade)
    if (!small) {
      const box = trigger.getBoundingClientRect()
      const below = area.bottom-box.bottom-14, above = box.top-area.top-14
      const flip = below < panel.offsetHeight && above > below
      panel.style.minWidth = Math.min(area.width-20,box.width)+'px'
      panel.style.maxHeight = Math.max(0,flip ? above : below)+'px'
      panel.style.left = Math.max(10,Math.min(box.left-area.left,area.width-panel.offsetWidth-10))+'px'
      panel.style[flip?'bottom':'top'] = (flip ? area.bottom-box.top+6 : box.bottom-area.top+6)+'px'
    }
    trigger.setAttribute('aria-expanded','true')
    trigger.setAttribute('aria-controls',id)
    const observer = new ResizeObserver(()=>{
      if (!trigger.isConnected || Math.abs(app.clientWidth-area.width)>1 || Math.abs(app.clientHeight-area.height)>1) close(false)
    })
    observer.observe(app)
    active.set(app,close)
    let cursor = start, prefix = '', last = 0
    function highlight(i,scroll = true) {
      rows[cursor].classList.remove('fr-pointed')
      cursor = (i+rows.length)%rows.length
      const row = rows[cursor]
      row.classList.add('fr-pointed')
      list.setAttribute('aria-activedescendant',row.id)
      if (scroll) {
        const pos = row.getBoundingClientRect(), frame = list.getBoundingClientRect()
        if (pos.top < frame.top) list.scrollTop += pos.top-frame.top
        if (pos.bottom > frame.bottom) list.scrollTop += pos.bottom-frame.bottom
      }
    }
    list.focus({preventScroll:true})
    highlight(start)
    shade.onclick = e=>{ if (e.target===shade) close(true) }
    shade.onkeydown = e=>{
      if (e.key==='Tab') { close(true); return }
      if (e.key==='Escape') { e.stopPropagation(); e.preventDefault(); close(true); return }
      if (e.target!==list || e.metaKey || e.ctrlKey || e.altKey) return
      e.stopPropagation()
      e.preventDefault()
      if (e.key==='Enter'||e.key===' ') choose(cursor)
      else if (e.key==='ArrowDown') highlight(cursor+1)
      else if (e.key==='ArrowUp') highlight(cursor-1)
      else if (e.key==='Home') highlight(0)
      else if (e.key==='End') highlight(rows.length-1)
      else if (e.key.length===1) {
        prefix = (e.timeStamp-last<650 ? prefix : '')+e.key.toLowerCase()
        last = e.timeStamp
        const match = choices.findIndex(text=>text.toLowerCase().startsWith(prefix))
        if (match>=0) highlight(match)
      }
    }
    doc.addEventListener('pointerdown',e=>{ if (!app.contains(e.target)) close(false) },{capture:true,signal:abort.signal})
    doc.addEventListener('focusin',e=>{ if (!shade.contains(e.target)) close(false) },{signal:abort.signal})
  }
  return trigger
}
