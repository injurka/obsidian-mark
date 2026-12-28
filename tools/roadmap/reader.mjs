import { ancestors, catalog, completed, guides, lessonMap, library, links, navKey, nextStep, parseRoute, PURPOSES, SOURCE, studyPaths, TIERS } from './model.mjs'
import { byPriority, coursePath, parseCourse, sections } from './course.mjs'
import { ATLAS, createAtlas } from './atlas.mjs'
import { button, el, graph, marker } from './graph.mjs'
import { icon, subject } from './icons.mjs'
import { canvas } from './canvas.mjs'
import { noteStore } from './notes.mjs'
import { overlays } from './overlays.mjs'
import { picker, closePicker } from './picker.mjs'
import { MODES, treeView, graphView, levelsView, compareView } from './views.mjs'
import { auditView, coverage } from './audit.mjs'

const plurals = new Intl.PluralRules('ru')
function quantity(count, one, few, many) {
  return count + ' ' + ({ one, few, many })[plurals.select(count)]
}
function volume(section) {
  const { count, children } = section
  const total = quantity(count, 'материал', 'материала', 'материалов')
  if (!children.every(n => n.children)) return total
  return quantity(children.length, 'раздел', 'раздела', 'разделов') + ' · ' + total
}

// Chromium navigates on release. Consume the gesture only inside the view
// that can handle it, leaving the host's own history intact at the root.
export function bindBack(element, available, back, forward) {
  function handle(event) {
    const key = event.type === 'keydown'
    const next = key ? event.key === 'BrowserForward' : event.button === 4
    if (!next && (key ? event.key !== 'BrowserBack' : event.button !== 3)) return
    if (next ? !forward?.available() : !available()) return
    event.preventDefault()
    event.stopPropagation()
    if (event.type !== 'mousedown' && !event.repeat) next ? forward.go() : back()
  }
  const events = ['mousedown', 'mouseup', 'keydown']
  const options = { capture: true }
  for (const type of events) element.addEventListener(type, handle, options)
  return () => {
    for (const type of events) element.removeEventListener(type, handle, options)
  }
}

export function mount(container, host) {
  const app = el('div', 'app')
  const header = el('div', 'header')
  const home = button('home', 'Карта Frontend', showHome, 'route')
  const progress = el('div', 'progress')
  const finder = el('div', 'finder')
  const input = el('input', 'search')
  input.type = 'search'
  input.placeholder = 'Найти тему или заметку'
  input.setAttribute('aria-label', input.placeholder)
  input.autocomplete = 'off'
  finder.append(icon('search'), input)
  const reload = button('icon', 'Обновить карту', refresh, 'refresh', true)
  const planButton = button('icon', 'Открыть план обучения', () => open(active?.plan?.path || (track ? ATLAS : SOURCE)), 'book', true)
  header.append(home, progress, finder, planButton)
  if (!host.snapshot) header.append(reload)
  const info = el('div', 'notice')
  info.setAttribute('role', 'status')
  const work = el('div', 'work')
  const stage = el('div', 'stage')
  const crumbs = el('nav', 'crumbs')
  crumbs.setAttribute('aria-label', 'Разделы карты')
  const toolbar = el('div', 'toolbar')
  const scroller = el('div', 'scroll')
  const board = el('div', 'board')
  const density = { overview: true, topic: false, path: true }
  const view = () => goal ? 'path' : active ? 'topic' : 'overview'
  function updateDensity() {
    const enabled = density[view()]
    board.classList.toggle('fr-compact', enabled)
    compact.setAttribute('aria-pressed', String(enabled))
    compact.title = enabled ? 'Обычный вид' : 'Компактный вид'
    compact.replaceChildren(icon(enabled ? 'expand' : 'fit'))
  }
  const compact = button('icon', 'Компактный вид', () => {
    const current = view()
    density[current] = !density[current]
    updateDensity()
    reveal(map.targets.get(selected.id))
  }, 'fit', true)
  const pane = el('div', 'pane')
  pane.setAttribute('role', 'region')
  pane.setAttribute('aria-label', 'Выбранная тема')
  const results = el('div', 'results')
  results.hidden = true
  stage.append(crumbs, toolbar, scroller)
  const explorer = el('div','explorer')
  explorer.hidden = true
  work.append(stage, pane, explorer, results)
  const strip = el('div', 'strip')
  const historyBack = button('nav', 'Назад', () => back(), 'previous', true)
  const historyNext = button('nav', 'Вперёд', () => nextPage(), 'right', true)
  const trackBox = picker('Цель обучения',[],i=>setTrack(atlas.routes[i-1]?.title),0,{
    'Все направления':'target', 'Frontend с нуля':'globe', 'Vue-разработчик':'vue',
    'Nuxt-разработчик':'nuxt', 'Middle → Senior':'levels', 'Подготовка к собеседованию':'book',
    'Vue Internals':'layers', 'Frontend Architect':'blocks',
  })
  trackBox.classList.add('fr-profile')
  const displays = el('div','displays')
  const views = { tree: treeView, graph: graphView, levels: levelsView, compare: compareView, audit:auditView }
  let mode = 'road', modeItem, modeState, disposeView, report, plans
  for (const [name,label,glyph] of MODES) {
    const btn = button('display',label,()=>{ if (mode !== name) setMode(name) },glyph,true)
    btn.dataset.mode = name
    btn.setAttribute('aria-pressed',String(name === mode))
    btn.append(el('span','display-name',label))
    displays.append(btn)
  }
  const modeBox = picker('Вид карты',MODES.map(entry=>entry[1]),i=>setMode(MODES[i][0]),0,MODES.map(entry=>entry[2]))
  modeBox.classList.add('fr-mode-picker')
  let collapsed = false
  const panelToggle = button('panel-toggle','Свернуть панель темы',togglePanel,'hidePanel',true)
  panelToggle.disabled = true
  strip.append(historyBack, historyNext, el('span','divider'), trackBox, displays, modeBox, panelToggle)
  app.append(header, strip, info, work)
  container.replaceChildren(app)

  let index, topics, active, selected, nodes, map, goal, visible, extra, scope, priority
  let pendingDetails
  let done = new Set()
  let disposed = false, loading = false, saves = Promise.resolve()
  let warning = '', saveWarning = '', readOnly = false
  let lists = new Map()
  const narrow = () => getComputedStyle(work).getPropertyValue('--single').trim() === '1'
  const cards = new WeakMap()
  let inspected, notes, atlas, track
  const past = [], future = []
  const popup = overlays(app, board, cards, { summary: previewInfo, commands })
  const currentCard = () => inspected?.card || map?.targets.get(selected?.id)
  const camera = canvas(app, scroller, board, {
    current: currentCard,
    collapse, overview, hide: popup.hide,
    enrich: () => board.querySelectorAll('.fr-node').forEach(enrich),
  })
  const sizeObserver = new ResizeObserver(()=>{
    app.classList.toggle('fr-short',app.clientHeight < 510)
    app.classList.toggle('fr-landscape',app.clientHeight < 410 && app.clientWidth >= 500)
    dockCamera()
    input.placeholder = app.clientHeight < 510 ? 'Поиск' : 'Найти тему или заметку'
    if (!narrow()) app.classList.remove('fr-show')
    syncPanel()
    updateNavigation()
  })
  sizeObserver.observe(app)
  function dockCamera() {
    if (app.classList.contains('fr-landscape') && toolbar.lastChild) camera.dock(toolbar,toolbar.lastChild)
    else camera.dock(app.clientWidth <= 740 && app.clientHeight >= 410 ? stage : scroller)
  }
  function syncPanel() {
    const expanded = narrow() ? app.classList.contains('fr-show') : !collapsed
    panelToggle.hidden = mode !== 'road'
    panelToggle.disabled = !topics
    if (panelToggle.getAttribute('aria-expanded') === String(expanded)) return
    panelToggle.setAttribute('aria-expanded',String(expanded))
    panelToggle.title = expanded ? 'Свернуть панель темы' : 'Показать панель темы'
    panelToggle.setAttribute('aria-label',panelToggle.title)
    panelToggle.replaceChildren(icon(expanded ? 'hidePanel' : 'showPanel'))
  }
  function togglePanel() {
    closePicker(app)
    clearSearch()
    cancelDetails()
    popup.hide()
    if (narrow()) {
      if (app.classList.contains('fr-show')) return closeDetails()
      app.classList.add('fr-show')
    } else {
      collapsed = !collapsed
      app.classList.toggle('fr-collapsed',collapsed)
      save()
    }
    syncPanel()
    updateNavigation()
    camera.refresh()
  }
  function notify(message = '') {
    info.textContent = [message, warning, saveWarning].filter(Boolean).join(' ')
  }
  async function open(path) {
    if (!path) return
    try { await host.open(path) }
    catch { notify('Не удалось открыть «' + path.split('/').at(-1) + '».') }
  }
  function save() {
    if (readOnly) return
    const state = {
      collapsed,
      done: [...done], topic: (inspected?.topic || active || selected).id, lesson: active && !scope ? selected.path : null,
      detail: inspected?.node.id || (scope ? selected.id : null), brief: !!active && !scope && !extra,
      track: track?.title, milestone: !active && track ? selected.id : null,
      guide: extra?.source, route: extra?.key,
    }
    saves = saves.then(() => host.save(state)).then(() => {
      if (saveWarning) { saveWarning = ''; notify() }
    }).catch(() => {
      saveWarning = 'Не удалось сохранить прогресс. Изменения пока видны только на этом экране.'
      notify()
    })
  }
  async function refresh() {
    if (loading || disposed) return
    loading = reload.disabled = true
    app.setAttribute('aria-busy', 'true')
    notify(topics ? 'Обновляю данные. Пока видна предыдущая карта.' : 'Читаю маршрут Frontend…')
    try {
      const [text, paths] = await Promise.all([host.read(SOURCE), host.paths()])
      if (!text) throw new Error('Не найдена заметка «Маршрут Frontend».')
      const nextIndex = library(paths)
      let route
      try { route = parseRoute(text, nextIndex) }
      catch (error) {
        // Keep the last working diagram, but inspect the actual edited plan.
        if (plans) {
          plans.set(SOURCE,text)
          notes.invalidate(SOURCE)
          if (mode === 'audit') setMode('audit',null,false)
        }
        throw error
      }
      const nextPlans = new Map([[SOURCE,text]])
      const failures = []
      await Promise.all(route.topics.map(async topic => {
        if (!topic.plan?.path) return
        try {
          const plan = await host.read(topic.plan.path)
          if (plan) nextPlans.set(topic.plan.path,plan)
          if (!plan) throw new Error('Не удалось прочитать карту «' + topic.title + '»')
          topic.course = parseCourse(plan, nextIndex, topic)
          route.problems.push(...topic.course.problems)
        } catch (error) {
          const previous = topics?.find(n => n.id === topic.id)?.course
          if (previous) topic.course = previous
          failures.push(error.message + (previous ? '. Осталась прежняя карта.' : '. Доступен короткий маршрут.'))
        }
      }))
      let saved
      if (!topics || readOnly) {
        try {
          saved = await host.load()
          collapsed = saved?.collapsed === true
          app.classList.toggle('fr-collapsed',collapsed)
          if (Array.isArray(saved?.done)) done = new Set(saved.done)
          readOnly = false
          saveWarning = ''
        } catch {
          readOnly = true
          saveWarning = 'Не удалось прочитать прогресс. Запись отключена до успешного обновления.'
        }
      }
      if (disposed) return
      const oldMode = mode, oldItem = modeItem
      const old = inspected?.topic || active || selected
      const current = route.topics.find(n => n.id === (old?.id || saved?.topic))
        || route.topics.find(n => !n.depth && !completed(n, done)) || route.topics[0]
      const source = guides(current).find(ref => ref.path === (extra?.source || saved?.guide))
      let restored
      if (source) {
        const content = await host.read(source.path).catch(() => null)
        if (disposed) return
        if (content) restored = studyPaths(content, nextIndex, source).find(r => r.key === (extra?.key || saved?.route))
      }
      const guide = nextIndex.files.has(ATLAS) ? await host.read(ATLAS).catch(() => '') : ''
      if (disposed) return
      index = nextIndex
      notes = noteStore(host, index)
      topics = route.topics
      atlas = createAtlas(guide || '',index,topics,notes)
      plans = nextPlans
      if (guide) plans.set(ATLAS,guide)
      report = coverage(index,atlas)
      const audit = displays.querySelector('[data-mode=audit]')
      const count = report.outside.length
      audit.querySelector('.fr-display-name').textContent = count ? 'Вне карты '+count : 'Проверка'
      audit.title = count ? 'Проверка базы · Вне карты '+count : 'Проверка базы'
      audit.setAttribute('aria-label',audit.title)
      const step = !active && track ? selected?.id : saved?.milestone
      track = atlas.routes.find(r=>r.title === (track?.title || saved?.track))
      trackBox.setChoice(atlas.routes.indexOf(track)+1,['Все направления',...atlas.routes.map(r=>r.title)])
      past.length = future.length = 0
      failures.push(...atlas.problems.slice(0,3))
      lists = new Map()
      if (route.problems.length) failures.push('Проверь ссылки в плане — ' + route.problems.join(', '))
      warning = failures.join(' ')
      notify()
      const detail = current.course?.byId.get(inspected?.node.id || (scope ? selected.id : saved?.detail))
      const lesson = active && !scope ? selected.path : saved?.lesson
      if (detail) renderMap(current, detail.id, false, null, owner(current, detail))
      else if (lesson && current.course && !active && !restored && !saved?.brief) {
        const previous = current.course.byId.get(lesson)
        const first = previous && (sections(current.course, previous)[0] || previous)
        renderMap(current, first?.id, false, null, current.course)
      } else renderMap(lesson ? current : null, lesson || step || current.id, false, restored)
      if (oldMode !== 'road') setMode(oldMode,atlas.records.find(item=>
        item.node.id === oldItem?.node.id && item.topic.id === oldItem.topic.id),false)
      search()
    } catch (error) {
      notify((topics ? 'Обновление не удалось. Показана предыдущая карта. ' : '') + error.message)
      if (!topics) {
        toolbar.replaceChildren(button('soft', 'Повторить', refresh, 'refresh'))
      }
    } finally {
      loading = reload.disabled = false
      app.removeAttribute('aria-busy')
    }
  }

  function updateProgress() {
    if (goal || priority != null) {
      const label = goal ? 'Путь · ' + quantity(visible.length, 'шаг', 'шага', 'шагов')
        : 'Показано ' + visible.length + ' / ' + nodes.length
      progress.replaceChildren(el('span', 'count', label))
      progress.title = goal ? 'От начала маршрута до выбранной цели'
        : 'Пункты выбранного приоритета и шаги, которые к ним ведут'
      return
    }
    const core = nodes.filter(n => !n.depth)
    const total = core.filter(n => completed(n, done)).length
    const bar = el('span', 'track')
    const fill = el('span', 'fill')
    fill.style.width = (100 * total / core.length) + '%'
    bar.append(fill)
    progress.replaceChildren(el('span', 'count', (active && !scope ? 'Шаги' : 'Основа') + '  ' + total + ' / ' + core.length), bar)
    progress.title = scope ? 'Заверши основные материалы внутри каждого шага'
      : active ? 'Шаги текущего маршрута' : 'Основные темы, пройденные по короткому или подробному маршруту'
  }

  function reveal(card, focus = false) {
    if (!card || disposed) return
    camera.reveal(card)
    if (focus) card.focus({ preventScroll: true })
  }
  function cancelDetails() {
    clearTimeout(pendingDetails)
    pendingDetails = null
  }
  function closeDetails(focus = true) {
    cancelDetails()
    app.classList.remove('fr-show')
    syncPanel()
    updateNavigation()
    if (focus) reveal(currentCard(), true)
  }
  function setTrack(name) {
    track = atlas.routes.find(r => r.title === name)
    trackBox.setChoice(atlas.routes.indexOf(track)+1)
    showHome()
  }
  function setMode(name, item, push = true, state = {}) {
    if (!atlas) return
    closePicker(app)
    if (push) remember()
    const current = cards.get(currentCard())
    modeItem = item || modeItem || atlas.record(current?.node || selected,current?.topic || active)
    mode = name
    modeState = state
    popup.hide()
    closeDetails(false)
    clearSearch()
    disposeView?.()
    disposeView = null
    explorer.replaceChildren()
    explorer.hidden = name === 'road'
    work.classList.toggle('fr-alternate',!explorer.hidden)
    for (const btn of displays.children) btn.setAttribute('aria-pressed', String(btn.dataset.mode === name))
    const activeMode = displays.querySelector('[aria-pressed=true]')
    modeBox.setChoice(MODES.findIndex(([id])=>id===name))
    if (push || !explorer.hidden) (activeMode.offsetWidth ? activeMode : modeBox).focus({preventScroll:true})
    if (explorer.hidden) {
      modeItem = null
      camera.refresh()
    } else {
      const caption = [active?.title, scope?.id && scope.title].filter(Boolean).join(' › ') || track?.title || 'Все направления'
      disposeView = views[name](explorer, { atlas, notes, active, scope, track, caption, index, item:modeItem, state,
        coverage:report, plans, remote:host.remote,
        visit, open, follow:other=>setMode('graph',other), switchScope:()=>setMode(name,modeItem,true,{all:!state.all}) })
      explorer.scrollTop = 0
    }
    updateNavigation()
  }
  function updateNavigation() {
    historyBack.disabled = !(past.length || mode !== 'road' || app.classList.contains('fr-show') || active || goal || priority != null)
    historyNext.disabled = !future.length
  }
  function snapshot() {
    const expanded = [...board.querySelectorAll('.fr-fold[aria-expanded=true]')].map(button =>
      cards.get(button.parentElement.querySelector('.fr-node'))?.node)
    return { active, selected, scope, extra, track, expanded, inspected:inspected?.node, priority, goal,
      mode, modeItem, modeState, scroll:explorer.scrollTop, camera:camera.snapshot() }
  }
  function remember() {
    if (!selected) return
    past.push(snapshot())
    if (past.length > 50) past.shift()
    future.length = 0
  }
  function restore(page) {
    track = page.track
    trackBox.setChoice(atlas.routes.indexOf(track)+1)
    clearSearch()
    renderMap(page.active,page.selected.id,true,page.extra,page.scope)
    if (page.goal || page.priority != null) {
      priority = page.priority
      goal = page.goal
      selected = page.selected
      paint(true)
    }
    for (const n of page.expanded) {
      const card = [...board.querySelectorAll('.fr-node')].find(el => cards.get(el)?.node === n)
      card?.parentElement.querySelector('.fr-fold')?.click()
    }
    if (page.inspected) {
      const target = [...board.querySelectorAll('.fr-node')].find(el => cards.get(el)?.node === page.inspected)
      if (target) { inspect(target); closeDetails() }
    }
    reveal(currentCard(),true)
    camera.restore(page.camera)
    if (page.mode !== 'road') {
      setMode(page.mode,page.modeItem,false,page.modeState)
      explorer.scrollTop = page.scroll
    }
    save()
  }
  function back() {
    if (closePicker(app,true)) return
    if (!results.hidden || mode === 'road' && (popup.open || camera.overview || pendingDetails != null ||
        app.classList.contains('fr-show') || goal || priority != null)) return goBack()
    if (past.length) {
      future.push(snapshot())
      restore(past.pop())
    } else if (mode !== 'road') {
      future.push(snapshot())
      setMode('road',null,false)
    } else if (active) {
      const page = snapshot()
      up()
      past.length = 0
      future.push(page)
      updateNavigation()
    }
  }
  function nextPage() {
    if (!future.length) return
    if (future.at(-1).reopen) {
      const {reopen} = future.pop()
      updateNavigation()
      reopen()
      return
    }
    past.push(snapshot())
    restore(future.pop())
  }
  function showHome() {
    if (!topics) return
    clearSearch()
    past.length = future.length = 0
    renderMap(null, active?.id || (track?.nodes || topics)[0].id, true)
    save()
  }
  function renderMap(topic, desired, focus = false, route = null, section = null) {
    closePicker(app)
    if (mode !== 'road') setMode('road',null,false)
    active = topic
    extra = route
    scope = section
    priority = null
    nodes = scope?.children || (active ? lessonMap(extra ? { ...extra, course: active.course } : active) : track?.nodes || topics)
    planButton.title = active?.plan ? 'Открыть план «' + active.title + '» в Markdown' : track ? 'Открыть цели и связи' : 'Открыть план обучения'
    planButton.setAttribute('aria-label', planButton.title)
    goal = null
    selected = nodes.find(n => n.id === desired || n.path === desired)
      || nodes.find(n => !n.depth && !completed(n, done)) || nodes[0]
    closeDetails(false)
    paint(focus)
  }
  function owner(topic, item) {
    return topic.course.byId.get(item.section) || topic.course
  }
  function expand(item, topic = active) {
    if (item.origin) { topic = item.origin.topic; item = item.origin.node }
    if (item.steps) drill(item, null, null, item.course)
    else drill(topic, null, null, topic.course.byId.get(item.id))
  }
  function activate(node, card) {
    cancelDetails()
    const topic = node.origin?.topic || cards.get(card)?.topic || active
    // The count button skips the first click. Remember its node on return.
    if (!cards.get(card)?.outer && (node.children || node.steps)) { selected = node; inspected = null }
    if (node.steps || node.children) return expand(node, topic)
    const section = topic?.course?.byId.get(node.path)
    if (section?.children) return expand(section, topic)
    if (node.path) open(node.path)
    else select(node, false)
  }
  function up() {
    if (goal || priority != null) {
      if (scope) renderMap(active, selected.id, true, null, owner(active, selected))
      else { goal = priority = null; closeDetails(false); paint(true) }
    } else if (scope?.id) drill(active, scope.id, null, owner(active, scope))
    else if (active) showHome()
  }
  function toggleGoal() {
    if (goal) return up()
    if (inspected) visit(inspected)
    priority = null
    goal = selected
    closeDetails(false)
    paint(true)
  }
  function breadcrumbs() {
    crumbs.hidden = !active
    crumbs.replaceChildren()
    if (!active) return
    const path = el('div', 'trail')
    path.append(button('text', track ? 'К маршруту' : 'Все темы', showHome, 'back'))
    const trail = scope ? sections(active.course, goal || selected) : []
    const chain = [active, ...trail]
    for (const [i, node] of chain.entries()) {
      path.append(icon('right', 14))
      if (i === chain.length - 1) path.append(el('strong', 'current', node.title))
      else path.append(button('text', node.title, () => drill(active, chain[i+1].id, null, i ? node : active.course)))
    }
    if (scope && !goal) path.append(el('span', 'size', volume(scope)))
    crumbs.append(path)
    const parents = [track ? 'К маршруту' : 'Все темы', ...chain.map(n=>n.title)]
    const jump = picker('Перейти к разделу',parents,i=>{
      if (!i) showHome()
      else if (i<chain.length) drill(active,chain[i].id,null,i===1 ? active.course : chain[i-1])
    },chain.length)
    jump.classList.add('fr-jump')
    crumbs.append(jump)
    if (active.course) {
      const modes = el('div', 'modes')
      const full = button('mode', 'Подробно', () => expand(active))
      const brief = button('mode', 'Кратко', () => drill(active))
      full.setAttribute('aria-pressed', String(!!scope))
      brief.setAttribute('aria-pressed', String(!scope && !extra))
      modes.append(full, brief)
      crumbs.append(modes)
    }
  }
  function filterBy(tier) {
    priority = tier === priority ? null : tier
    if (priority != null) selected = nodes.find(n => n.tier === priority)
    closeDetails(false)
    paint(true)
    save()
  }
  function controls() {
    breadcrumbs()
    const legend = el('div', 'legend')
    const tiers = []
    if (goal) {
      legend.append(el('strong', 'destination', 'Цель · ' + goal.title))
    } else {
      if (priority != null) legend.append(button('text', 'Все', () => filterBy(null), 'close'))
      for (const tier of [0, 1, 3, 2, 4]) {
        const count = nodes.filter(n => n.tier === tier).length
        if (!count) continue
        tiers.push({tier,count})
        const choice = button('tier', TIERS[tier], () => filterBy(tier))
        choice.dataset.tier = tier
        choice.append(el('span', 'total', count))
        choice.title = PURPOSES[tier] + ' Нажми, чтобы показать эти пункты и путь к ним.'
        choice.setAttribute('aria-pressed', String(priority === tier))
        legend.append(choice)
      }
    }
    const filter = button('soft', goal ? 'Вся карта' : 'Путь к теме', toggleGoal, goal ? 'close' : 'target')
    filter.setAttribute('aria-pressed', String(!!goal))
    filter.title = goal ? 'Вернуть все ветки' : 'Оставить шаги, ведущие к теме «' + selected.title + '»'
    toolbar.replaceChildren(legend, compact, filter)
    if (!goal) {
      const options = ['Все приоритеты',...tiers.map(({tier,count})=>TIERS[tier]+' · '+count)]
      const mobile = picker('Важность шага',options,i=>filterBy(tiers[i-1]?.tier ?? null),
        tiers.findIndex(n=>n.tier===priority)+1, ['list',...tiers.map(n=>'tier-'+n.tier)])
      mobile.classList.add('fr-priority')
      toolbar.prepend(mobile)
    }
    dockCamera()
  }
  function visit({ topic, node }) {
    if (node.origin) return visit(node.origin)
    if (node.steps) {
      drill(null, node.id)
    }
    else drill(topic, node.id, null, owner(topic, node))
  }
  function inspect(card, event, silent = false) {
    const record = cards.get(card)
    if (!record) return
    cancelDetails()
    inspected = record
    for (const other of board.querySelectorAll('.fr-node[aria-pressed=true]')) other.setAttribute('aria-pressed','false')
    card.setAttribute('aria-pressed','true')
    details()
    save()
    if (!silent) present(false, event)
  }
  function collapse() {
    for (const fold of board.querySelectorAll('.fr-fold[aria-expanded=true]')) {
      if (fold.isConnected) fold.click()
    }
    camera.reveal(currentCard())
  }
  async function previewInfo({node,topic,items}) {
    const branch = node.course || (node.children && node)
    const article = branch ? null : await notes.get(node.path)
    const intro = article?.summary || node.hint || node.goal || branch?.children.slice(0,4).map(n=>n.title).join(' · ') || topic?.goal
    const time = branch ? volume(branch).split(' · ').pop() : article ? '≈ '+article.minutes+' мин чтения' : ''
    const grade = atlas.grade(node, topic)
    const meta = [topic !== node && topic?.title, grade.level, grade.usage].filter(Boolean).join(' · ')
    const links = [node.parent && 'После «'+items.find(p=>p.id === node.parent)?.title+'»',
      article?.refs.length && quantity(article.refs.length,'ссылка','ссылки','ссылок')].filter(Boolean).join(' · ')
    return { intro, time, meta, links }
  }
  async function enrich(card) {
    if (card.querySelector('.fr-rich')) return
    const summary = el('span','rich')
    card.querySelector('.fr-label').append(summary)
    const info = await previewInfo(cards.get(card))
    summary.append(el('span','excerpt',info.intro),el('span','facts',[info.meta,info.time,info.links].filter(Boolean).join(' · ')))
  }
  function commands(record) {
    const { card, node } = record
    const fold = card.parentElement.querySelector('.fr-fold')
    const group = node.steps || node.children
    const list = [[group ? 'Открыть раздел' : 'Открыть заметку', group ? 'tree' : 'note', () => activate(node,card)]]
    if (fold) list.push([fold.getAttribute('aria-expanded') === 'true' ? 'Свернуть ветку' : 'Раскрыть на карте','layers',() => fold.click()])
    if (group && node.path) list.push(['Открыть оглавление','book',()=>open(node.path)])
    const item = atlas.record(node,record.topic)
    if (item) list.push(['На графе связей','graph',()=>setMode('graph',item)])
    list.push(['Путь к теме','target', () => {
      if (record.outer) visit(record)
      else { if (goal) up(); select(node,false) }
      toggleGoal()
    }], ['В центр','crosshair',()=>camera.center(card)])
    return list
  }
  function renderGraph(root, items, topic, outer) {
    const nested = root !== board
    return graph(root, items, (node,event,card) => nested ? inspect(card,event) : select(node,false,event), activate, {
      register(card, node) {
        cards.set(card, { card, node, topic: node.origin?.topic || (node.steps ? node : topic), items, outer })
        if (camera.rich) enrich(card)
      },
      branch: goal ? null : (body, node, card) => {
        const owner = node.origin?.topic || (node.steps ? node : topic)
        return renderGraph(body, (node.course || node).children, owner, cards.get(card))
      },
      changed(card, before, expanded, user) {
        if ((user && expanded) || (inspected && !inspected.card.isConnected)) {
          if (nested) inspect(card, null, true)
          else select(cards.get(card).node, false, null, true)
        }
        // Keep the clicked row under the pointer even if the surrounding grid reflows.
        const now = card.getBoundingClientRect()
        if (before.x !== now.x || before.y !== now.y) camera.move(before.x-now.x, before.y-now.y)
        camera.refresh()
      },
    })
  }
  function overview(host, focus) {
    const groups = new Map()
    for (const node of visible) {
      const group = node.group || active?.title
      if (!groups.has(group)) groups.set(group, [])
      groups.get(group).push(node)
    }
    for (const [label, items] of groups) {
      const group = el('div', 'region')
      group.append(el('strong', 'region-title', label))
      for (const node of items) {
        const link = button('region-link', node.title, () => {
          select(node, false)
          closeDetails(false)
          focus(map.targets.get(node.id))
        }, node.steps ? subject(node) : node.children ? 'layers' : 'note')
        link.dataset.tier = node.tier
        group.append(link)
      }
      host.append(group)
    }
  }
  function paint(focus = false) {
    popup.hide()
    map?.destroy()
    inspected = null
    visible = byPriority(nodes, priority)
    if (goal && scope) {
      visible = coursePath(active.course, goal)
    } else if (goal) {
      const keep = ancestors(nodes, goal.id)
      visible = nodes.filter(n => keep.has(n.id))
    }
    controls()
    updateNavigation()
    updateDensity()
    board.classList.toggle('fr-chapter', !!scope && !goal)
    board.classList.toggle('fr-linear', visible.every(node => !node.depth))
    map = renderGraph(board, visible, active)
    map.highlight(selected)
    camera.reset()
    updateProgress()
    details()
    reveal(map.targets.get(selected.id), focus)
  }
  function select(node, fromPane = true, event, silent = false) {
    if (!node) return
    if (inspected) {
      inspected.card?.setAttribute('aria-pressed','false')
      inspected = null
    }
    cancelDetails()
    selected = node
    if (!map.targets.has(node.id)) { goal = priority = null; paint() }
    else { map.highlight(selected); details() }
    if (!goal) toolbar.lastChild.title = 'Оставить шаги, ведущие к теме «' + selected.title + '»'
    save()
    if (silent) return
    if (!event?.detail) reveal(map.targets.get(node.id))
    present(fromPane, event)
  }
  function present(fromPane, event) {
    camera.refresh()
    function showDetails() {
      pendingDetails = null
      if (narrow()) app.classList.add('fr-show')
      syncPanel()
      updateNavigation()
      if (fromPane || narrow()) pane.querySelector('.fr-title').focus({ preventScroll: true })
    }
    // On a narrow screen the pane covers the target of the second click.
    // Touch and keyboard selection can still open the pane immediately.
    if (narrow() && event?.detail && event.pointerType === 'mouse') {
      pendingDetails = setTimeout(showDetails, 400)
    } else showDetails()
  }
  function drill(topic, path, route, section) {
    remember()
    if (!topic && track && !track.nodes.some(n=>n.id===path)) { track = null; trackBox.setChoice(0) }
    clearSearch()
    renderMap(topic, path, true, route, section)
    save()
  }

  function checkbox(key, title, action) {
    const box = button('box', (done.has(key) ? 'Снять отметку — ' : 'Отметить — ') + title, () => {
      if (done.has(key)) done.delete(key)
      else done.add(key)
      box.setAttribute('aria-checked', String(done.has(key)))
      const label = (done.has(key) ? 'Снять отметку — ' : 'Отметить — ') + title
      box.title = label
      box.setAttribute('aria-label', label)
      updateProgress()
      action?.()
      save()
    }, 'check', true)
    box.disabled = !key || readOnly
    box.setAttribute('role', 'checkbox')
    box.setAttribute('aria-checked', String(done.has(key)))
    return box
  }
  function note(ref, cls = 'note') {
    const item = button(cls, ref.title, () => open(ref.path))
    if (cls !== 'inline') item.append(icon('out', 15))
    item.disabled = !ref.path
    item.title = ref.path || 'Ссылка не найдена в разделе Frontend'
    return item
  }
  function description(text) {
    const block = el('div', 'goal')
    let offset = 0
    for (const ref of links(text, index)) {
      block.append(text.slice(offset, ref.start), note(ref, 'inline'))
      offset = ref.end
    }
    block.append(text.slice(offset))
    return block
  }
  function stepRow(ref, action) {
    const row = el('div', 'step')
    row.append(checkbox(ref.path, ref.title, action), note(ref))
    return row
  }
  function diveButton(node, topic) {
    const dive = button('primary', node.steps ? 'Карта темы' : 'Открыть раздел', () => expand(node, topic), 'tree')
    dive.append(icon('arrow', 17))
    return dive
  }
  function outline(group, topic) {
    const list = el('div', 'outline')
    const heading = el('div', 'subhead', 'Внутри раздела')
    heading.append(el('span', 'counter', group.children.length))
    list.append(heading)
    for (const child of group.children) {
      const link = button('entry', '', () => {
        drill(topic, child.id, null, group)
        if (narrow()) select(selected)
      })
      link.dataset.tier = child.tier
      link.title = TIERS[child.tier] + ' · ' + child.title
      link.setAttribute('aria-label', link.title)
      link.append(icon(child.children ? 'layers' : 'note', 15), el('span', 'label', child.title))
      if (child.count) link.append(el('span', 'counter', child.count))
      link.append(icon('right', 14))
      list.append(link)
    }
    return list
  }
  function rating(node, topic) {
    const grade = atlas.grade(node, topic)
    const group = el('div', 'level')
    group.title = grade.source
    group.append(icon('levels',14), grade.level, el('span','usage','≈ '+grade.usage.toLowerCase()))
    if (grade.status) group.append(el('span','muted', grade.status))
    return group
  }
  function details() {
    const node = inspected?.node || selected
    const topic = node.origin?.topic || inspected?.topic || active || node
    const localScope = inspected || node.origin ? !node.steps : scope
    const items = inspected?.items || visible
    const choose = inspected ? n => visit({ node: n, topic }) : select
    const back = el('div', 'back')
    back.append(button('text', 'К схеме', () => closeDetails(), 'back'),
      button('text', goal ? 'Вся карта' : 'Путь к теме', toggleGoal, 'target'))
    const top = el('div', 'top')
    top.append(marker(node.tier))
    const source = localScope ? (node.children && node.path) || sections(topic.course, node).reverse().find(s => s.path)?.path || topic.plan.path
      : extra?.source || topic.path
    if (source) top.append(note({ title: 'Оглавление', path: source }, 'source'))
    const title = el('div', 'title', node.title)
    title.setAttribute('role', 'heading')
    title.setAttribute('aria-level', '2')
    title.tabIndex = -1
    const body = el('div', 'body')
    body.append(top, title, rating(node,topic))
    const position = items.findIndex(item => item.id === node.id)
    const parent = items.find(n => n.id === items[position]?.parent)
    if (parent) body.append(button('previous', 'После «' + parent.title + '»', () => choose(parent), 'back'))
    body.append(description(localScope ? node.hint || PURPOSES[node.tier] : extra ? topic.title + ' · ' + extra.title : topic.goal))
    if (node.origin) body.append(el('div','route-note', track.goal))
    if (node.steps) {
      if (topic.course) body.append(el('div', 'volume', volume(topic.course)))
      body.append(diveButton(node))
      const heading = el('div', 'subhead')
      if (topic.course) heading.append(button('text', 'Краткий маршрут', () => drill(topic), 'route'))
      else heading.append('Порядок изучения')
      const count = el('span', 'counter')
      const recount = () => { count.textContent = node.steps.filter(n => done.has(n.path)).length + ' / ' + node.steps.length }
      recount()
      heading.append(count)
      body.append(heading)
      for (const step of node.steps) body.append(stepRow(step, recount))
    } else if (node.children) {
      body.append(el('div', 'volume', volume(node)), diveButton(node, topic), outline(node, topic))
    } else {
      body.append(note({ ...node, title: 'Открыть заметку' }, 'primary'))
      const row = el('div', 'confirm')
      row.append(checkbox(node.path, node.title), 'Материал изучен')
      body.append(row)
      const full = !localScope && topic.course?.byId.get(node.path)
      if (full) {
        body.append(button('related', full.children ? 'Открыть раздел' : 'На подробной карте', () => {
          if (full.children) expand(full)
          else drill(topic, full.id, null, owner(topic, full))
        }, 'layers'))
      }
      const options = items.filter(n => n.depth && n.parent === node.id)
      if (options.length) {
        body.append(el('div', 'subhead', 'Можно углубиться'))
        for (const other of options) body.append(button('related', other.title, () => choose(other), 'tree'))
      }
      if (extra) body.append(button('related', 'Карта темы «' + topic.title + '»', () => expand(topic), 'tree'))
    }
    if (topic.guides.length) {
      const maps = el('details', 'guides')
      const heading = el('summary', 'group')
      heading.append(icon('map'), 'Карты раздела', el('span', 'counter', topic.guides.length), icon('down', 16))
      maps.append(heading, ...topic.guides.map(ref => note(ref)))
      body.append(maps)
    }
    body.append(connections(node,topic),catalogPanel(topic))
    const footer = el('div', 'footer')
    const next = goal ? items[position + 1] : nextStep(items, node, done)
    if (next) {
      const forward = button('next', '', () => choose(next))
      forward.append(el('span', 'muted', 'Далее'), el('strong', 'forward', next.title), icon('arrow'))
      footer.append(forward)
    } else if (goal) footer.append(button('next', 'Показать всю карту', toggleGoal, 'tree'))
    else if (scope?.id || priority != null) footer.append(button('next', priority != null ? 'Все приоритеты' : 'На уровень выше', up, 'back'))
    else if (active) footer.append(button('next', 'К общей карте', showHome, 'back'))
    else footer.append(button('next', 'К началу маршрута', showHome, 'back'))
    pane.replaceChildren(back, body, footer)
    pane.scrollTop = 0
  }

  function connections(node,topic) {
    const list = el('details','connections')
    const summary = el('summary','group')
    summary.append(icon('graph'), 'Связи и зависимости',icon('down',16))
    list.append(summary)
    list.ontoggle = async () => {
      if (!list.open || list.childElementCount > 1) return
      const body = el('div','links-body','Загрузка…')
      list.append(body)
      const item = atlas.record(node,topic)
      const article = node.steps || node.children ? null : await notes.get(node.path)
      if (!app.contains(list)) return
      body.replaceChildren()
      const groups = atlas.relations(item,article)
      if (item) body.append(button('view-action','На графе связей',()=>setMode('graph',item),'graph'))
      for (const [label, refs] of groups) {
        body.append(el('div','label-small',label))
        for (const [target,title] of refs) {
          const link = button('edge-link',title,()=>visit(target))
          if (target.topic !== topic) link.append(el('small','muted',target.topic.title))
          link.append(icon('right',13))
          body.append(link)
        }
      }
      if (!groups.size) body.append(el('span','muted','Других связей пока нет.'))
    }
    return list
  }
  function catalogPanel(topic) {
    const panel = el('details', 'catalog')
    const summary = el('summary', 'summary')
    summary.append(icon('list'), 'Маршруты и материалы из оглавления', icon('down', 16))
    panel.append(summary)
    panel.ontoggle = async () => {
      if (!panel.open || panel.childElementCount > 1) return
      const content = el('div', 'catalog-body', 'Загрузка…')
      panel.append(content)
      try {
        if (!topic.path) throw new Error()
        const sources = guides(topic)
        const cache = lists
        const texts = await Promise.all(sources.map(ref => {
          if (!cache.has(ref.path)) cache.set(ref.path, host.read(ref.path).catch(() => null))
          return cache.get(ref.path)
        }))
        if (!app.contains(content) || cache !== lists) return
        if (!texts[0]) throw new Error()
        const groups = catalog(texts[0], index, topic)
        const routes = texts.flatMap((text, i) => text ? studyPaths(text, index, sources[i]) : [])
        content.replaceChildren()
        if (texts.some(t => !t)) {
          content.append(el('div', 'muted', 'Часть оглавлений не загрузилась. Обнови карту, чтобы повторить.'))
        }
        if (routes.length) content.append(el('div', 'subhead', 'На карте'))
        for (const route of routes) {
          const link = button('related', route.title, () => drill(topic, null, route), 'route')
          link.append(el('span', 'counter', route.steps.length))
          content.append(link)
        }
        if (groups.length) content.append(el('div', 'subhead', 'Все материалы'))
        if (!routes.length && !groups.length) content.textContent = 'В оглавлении пока нет других ссылок.'
        for (const [label, refs] of groups) {
          const section = el('details', 'section')
          const heading = el('summary', 'group')
          heading.append(label, el('span', 'counter', refs.length), icon('down', 15))
          section.append(heading)
          section.ontoggle = () => {
            if (section.open && section.childElementCount === 1) {
              for (const ref of refs) section.append(note(ref))
            }
          }
          content.append(section)
        }
      } catch {
        lists.delete(topic.path)
        content.textContent = 'Оглавление недоступно. Закрой и раскрой список ещё раз.'
        panel.addEventListener('toggle', () => content.remove(), { once: true })
      }
    }
    return panel
  }
  function clearSearch() {
    input.value = ''
    results.hidden = true
    stage.inert = pane.inert = explorer.inert = false
  }
  function search() {
    cancelDetails()
    if (!topics) return
    const query = input.value.toLocaleLowerCase().trim()
    if (!query) { clearSearch(); return }
    const match = text => text.toLocaleLowerCase().includes(query)
    results.replaceChildren()
    const matches = []
    const included = new Set()
    function add(ref, subtitle, action, glyph) {
      if (!(match(ref.title) || match(ref.path?.split('/').at(-1) || ''))) return
      if (ref.path) {
        included.add(ref.path)
        if (!index.files.has(ref.path)) included.add(navKey(ref.path))
      }
      matches.push({ ref, subtitle, action, glyph })
    }
    for (const topic of topics) {
      add(topic, topic.group, () => {
        clearSearch()
        visit({topic,node:topic})
        select(selected, false)
      }, subject(topic))
    }
    for (const topic of topics) {
      if (!topic.course) continue
      for (const item of topic.course.byId.values()) {
        const label = [topic.title, ...sections(topic.course, item).map(n => n.title)].join(' › ')
        add(item, label, () => {
          drill(topic, item.id, null, owner(topic, item))
          if (narrow()) select(selected, false)
        }, item.children ? 'layers' : 'tree')
      }
    }
    for (const topic of topics) {
      for (const step of lessonMap(topic)) {
        if (included.has(step.path)) continue
        add(step, topic.title, () => {
          drill(topic, step.path || step.id)
          select(selected, false)
        }, 'tree')
      }
    }
    for (const path of index.files) {
      if (included.has(path)) continue
      const title = path.split('/').at(-1)
      if (match(title)) add({ title, path }, path.split('/').slice(1,-1).join(' / '), () => open(path), 'note')
    }
    const exact = entry => [entry.ref.title, entry.ref.path?.split('/').at(-1)].some(s => s?.toLocaleLowerCase() === query)
    matches.sort((a, b) => Number(exact(b)) - Number(exact(a)))
    const count = el('div', 'matches', matches.length ? 'Найдено · ' + matches.length : 'Совпадений нет. Попробуй другое название.')
    count.setAttribute('role', 'status')
    count.append(button('text', 'Закрыть', () => { clearSearch(); input.focus() }, 'close'))
    results.append(count)
    let offset = 0
    function batch() {
      const start = offset
      offset += 40
      for (const { ref, subtitle, action, glyph } of matches.slice(start, offset)) {
        const link = button('match', '', action, glyph)
        const label = el('span', 'match-label', ref.title)
        label.append(el('small', 'muted', subtitle))
        link.append(label, icon(glyph === 'note' ? 'out' : 'arrow', 16))
        results.append(link)
      }
      if (start) results.children[start + 1].focus()
      if (offset < matches.length) {
        const more = button('soft', 'Ещё результаты', () => { more.remove(); batch() })
        results.append(more)
      }
    }
    batch()
    stage.inert = pane.inert = explorer.inert = true
    results.hidden = false
    results.scrollTop = 0
  }
  input.oninput = search
  input.onkeydown = event => {
    if (event.key === 'Enter' && !results.hidden) results.querySelector('.fr-match')?.click()
    if (event.key === 'ArrowDown' && !results.hidden) {
      event.preventDefault()
      results.querySelector('.fr-match')?.focus()
    }
  }
  function canGoBack() {
    if (app.querySelector('.fr-pop')) return true
    if (mode !== 'road') return true
    if (popup.open || camera.overview) return true
    return !results.hidden || pendingDetails != null || app.classList.contains('fr-show') || !!goal || priority != null || !!active
  }
  function goBack() {
    if (popup.open) return popup.hide()
    if (!results.hidden) { clearSearch(); input.focus() }
    else if (mode !== 'road') back()
    else if (camera.overview) camera.zoom(1)
    else if (pendingDetails != null || app.classList.contains('fr-show')) closeDetails()
    else if (goal || priority != null) up()
    else back()
  }
  const unbindBack = bindBack(app, () => past.length || canGoBack(), back, {
    available: () => future.length > 0, go: nextPage,
  })
  app.onkeydown = event => {
    if (event.altKey && !event.ctrlKey && !event.metaKey && !event.target.matches('input,select,textarea')) {
      if (event.key === 'ArrowLeft' && (past.length || canGoBack())) { event.preventDefault(); event.stopPropagation(); back() }
      if (event.key === 'ArrowRight' && future.length) { event.preventDefault(); event.stopPropagation(); nextPage() }
      return
    }
    if (event.key !== 'Escape' || !(past.length || canGoBack())) return
    event.preventDefault()
    event.stopPropagation()
    // Esc follows the breadcrumb hierarchy, Back follows the actual visit history.
    if (mode === 'road' && active && !goal && priority == null && results.hidden &&
        !camera.overview && !pendingDetails && !app.classList.contains('fr-show')) up()
    else goBack()
  }
  refresh()
  return {
    refresh,
    returnedFromNote(reopen) {
      future.splice(0,future.length,{reopen})
      updateNavigation()
    },
    invalidate: path => notes?.invalidate(path),
    usesPlan: path => path === ATLAS || topics?.some(topic => topic.plan?.path === path),
    destroy() {
      disposed = true
      closePicker(app)
      sizeObserver.disconnect()
      cancelDetails()
      unbindBack()
      disposeView?.()
      camera.destroy()
      popup.destroy()
      map?.destroy()
      app.remove()
    },
  }
}
