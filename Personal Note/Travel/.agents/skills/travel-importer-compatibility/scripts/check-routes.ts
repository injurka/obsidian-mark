// Проверяет дневники через тот же парсер, что и CLI. Без API, LLM и записи кешей.
import { homedir } from 'node:os'
import { resolve } from 'node:path'
import { isDeepStrictEqual as same } from 'node:util'

const [, , trip, date, planPath] = process.argv
if (!trip || !/^\d{4}-\d{2}-\d{2}$/.test(date ?? '') || process.argv.length > 5)
  throw Error('check-routes.ts <папка поездки> YYYY-MM-DD [полный план.json]')
const root = resolve(trip)
const src = resolve(process.env.OBSIDIAN_IMPORTER_DIR || resolve(homedir(), 'my/trip-scheduler/tools/obsidian-importer'), 'src')
const { parseObsidianTripFolder } = await import(resolve(src, 'parsers/vault.ts'))
const { parseActivitiesFromMarkdown } = await import(resolve(src, 'parsers/activity.ts'))
const { extractGpxReferences, haversineMeters, resolveGpxFile, parseGpxFile } = await import(resolve(src, 'parsers/gpx.ts'))
const { buildGpxIndex } = await import(resolve(src, 'lib/gpx-indexer.ts'))
const { enrichActivityWithMediaAndLocation } = await import(resolve(src, 'lib/enricher.ts'))
const { loadImporterConfig } = await import(resolve(src, 'config/loader.ts'))
loadImporterConfig(resolve(root, 'importer.config.json'))
const { days } = parseObsidianTripFolder(root, date)
const index = buildGpxIndex(root)
const plan = planPath ? await Bun.file(planPath).json() : null
if (!days.length || (planPath && (plan?.days?.length !== days.length || plan.trip?.startDate?.slice(0, 10) !== date)))
  throw Error('Проверьте дни, дату начала и формат полного плана импорта')

let errors = 0, warnings = 0, metro = 0, tracks = 0, routes = 0, activities = 0
let context = ''
function error(message: string) { errors++; console.error('ОШИБКА', context, message) }
function review(message: string) { warnings++; console.warn('СВЕРИТЬ', context, message) }
function valid(p: number[]) {
  return Array.isArray(p) && p.length === 2 && p.every(Number.isFinite) && Math.abs(p[0]) <= 180 && Math.abs(p[1]) <= 90
}
function station(s = '') {
  return (s ?? '').toLowerCase().replace(/\([^)]*\)|\b(mrt|metro|station)\b/g, '').replace(/\s+/g, ' ').trim()
}

// Сверяем одноимённый терминал в соседних активностях. Разные входы допустимы.
function terminal(label = '') {
  return (label ?? '').match(/(?:^|[^\p{L}\d])(?:terminal|терминал|[TТ])\s*(\d+[A-Z]?)(?![\p{L}\d])/iu)?.[1]?.toUpperCase()
}
for (const day of days) {
  let arrival: { number: string, coords: number[] } | undefined
  const raw = parseActivitiesFromMarkdown(day.rawContent)
  const saved = plan?.days.find(d => d.date.slice(0, 10) === day.date.slice(0, 10))
  context = 'День ' + day.dayNumber
  if (plan && !saved?.activities) { error('Нет дня в плане'); continue }
  if (saved && saved.activities.length !== raw.length) review('Число активностей изменилось')
  for (const a of raw) {
    activities++
    context = 'День ' + day.dayNumber + ' ' + a.startTime + ' ' + a.title + ' —'
    const text = a.sections.filter(s => s.type === 'description').map(s => s.text).join('\n')
    const refs = extractGpxReferences(text)
    const native = a.sections.filter(s => s.type === 'metro')
    if (native.length) metro++
    let act = a
    if (saved) {
      let matches = saved.activities.filter(b => b.startTime === a.startTime)
      if (matches.length > 1) matches = matches.filter(b => b.title === a.title)
      if (matches.length !== 1) { error('Нет однозначного соответствия в плане'); continue }
      act = matches[0]
      for (const type of ['metro', 'bus']) {
        const before = a.sections.filter(s => s.type === type)
        const after = act.sections.filter(s => s.type === type)
        if (!same(before.map(s => s.rides.length), after.map(s => s.rides.length)))
          error('Изменилось число секций или пересадок ' + type)
        if (type === 'metro' && before.some((s, i) => s.showMap !== after[i]?.showMap))
          error('Изменилась видимость метро')
      }
    } else {
      act = await enrichActivityWithMediaAndLocation(a, new Map(), null, null, new Map(), new Map(),
        { dayDate: day.date, gpxIndex: index, geocode: false, uploadImages: false })
    }
    const geo = act.sections.filter(s => s.type === 'geolocation')
    const lines = geo.flatMap(s => s.routes ?? [])
    routes += lines.length
    if (geo.some(s => s.points.some(p => !valid(p.coordinates)))) error('Координаты места вне диапазона')
    const places = geo.flatMap(s => s.points)
    if (arrival) {
      for (const p of places) {
        if (terminal(p.address) === arrival.number && valid(p.coordinates) && haversineMeters(arrival.coords, p.coordinates) > 500)
          review('Между высадкой и следующей точкой T' + arrival.number + ' больше 500 м. Сверьте терминал и вход')
      }
    }
    arrival = undefined
    if (act.tag === 'food' && lines.length) review('Маршрут привязан к еде. Проверьте границы активности')
    if ((saved || /\/maps\/dir\/[-\d.]+,[-\d.]+\/[-\d.]+,[-\d.]+/.test(text))
      && /_Маршрут на карте/i.test(text) && !lines.length && !native.length)
      review('Маршрут не попал в план. Проверьте геокодирование')
    if (!native.length && /^(?:🚆\s*)?(?:поезд\s|синкансэн|ETS\b|аэроэкспресс|KTM\b)/i.test(a.title)
      && !lines.some(r => r.transportMode === 'transit')) review('У поезда нет транспортного пути')
    if (/шаттл|shuttle/i.test(a.title) && /[ТT]\s*\d.*[ТT]\s*\d/i.test(a.title) && lines.length)
      review('Похоже на внутренний шаттл между терминалами')
    for (const r of lines) {
      const pts = r.points ?? []
      if (pts.length < 2 || pts.some(p => !valid(p.coordinates))) { error('Неверные точки ' + r.title); continue }
      if (r.transportMode === 'transit') {
        const number = terminal(pts.at(-1).address)
        if (number) arrival = { number, coords: pts.at(-1).coordinates }
        const buses = act.sections.filter(s => s.type === 'bus').flatMap(s => s.rides)
        if (buses.length === 1 && lines.filter(l => l.transportMode === 'transit').length === 1) {
          const expected = terminal(buses[0].to)
          if (expected && expected !== number && (number || terminal(pts[0].address) === expected))
            review('Проверьте направление и терминал высадки автобуса — ' + r.title)
        }
        const from = station(pts[0].address), to = station(pts.at(-1).address)
        const duplicate = act.sections.some(s => s.type === 'metro' && s.showMap !== false &&
          s.rides.some((ride, i) => station(ride.startStation) === from
            && s.rides.slice(i).some(last => station(last.endStation) === to)))
        if (from && to && duplicate) review('Возможный дубль метро. Сверьте привязку к сети — ' + r.title)
        if (!r.geometry?.length || r.isDirect) review('Только схема или нет геометрии — ' + r.title)
      }
      if (r.transportMode === 'cable') {
        if (!r.geometry?.length || typeof r.isDirect !== 'boolean') error('Нет линии или признака схемы канатного транспорта — ' + r.title)
        if (r.isDirect && r.distance) review('У схемы указана дистанция — ' + r.title)
      }
      if (!r.geometry) continue
      const g = r.geometry
      if (g.length < 2 || !g.every(valid)) { error('Неверная геометрия ' + r.title); continue }
      if (g.every(p => same(p, g[0]))) error('Путь схлопнулся в точку — ' + r.title)
      if (!same(g[0], pts[0].coordinates) || !same(g.at(-1), pts.at(-1).coordinates))
        review('Концы линии расходятся с точками посадки или высадки — ' + r.title)
      if (r.transportMode === 'transit' && !r.isDirect) {
        const gaps = g.slice(1).map((p, i) => haversineMeters(g[i], p))
        if (g.length === 2 || gaps.some(m => m > 5000))
          review('Прямая или разрыв свыше 5 км. Сверьте путь с сетью — ' + r.title)
      }
    }
    const remaining = lines.filter(r => r.geometry)
    for (const ref of refs) {
      tracks++
      const path = resolveGpxFile(ref.fileName, index)
      const track = path && parseGpxFile(path)
      if (!track) { error('GPX не найден, неоднозначен или пуст — ' + ref.fileName); continue }
      const i = remaining.findIndex(r => same(r.geometry, track.coordinates))
      if (i < 0) { error('Пропал или изменился путь GPX — ' + ref.fileName); continue }
      const [r] = remaining.splice(i, 1)
      const mode = track.transit?.transportMode ?? (ref.isBike ? 'bike' : 'foot')
      if (r.transportMode !== mode || r.isVisible === false || (track.transit &&
        (r.isDirect !== track.transit.isDirect || r.color !== track.transit.color)))
        error('Изменились режим, цвет, видимость или тип линии — ' + ref.fileName)
      if (!same(r.points.map(p => p.coordinates), track.checkpoints.map(p => p.coordinates)))
        error('Изменился порядок или состав остановок — ' + ref.fileName)
      if (!track.transit && /🚆|🚍|🚌|🚡|🚞|фуникул[её]р|наклонный лифт|канатная дорога|поезд|автобус|\b(train|bus|ETS|ferry|funicular|ropeway|cable)\b/i.test(ref.fileName + ' ' + r.title))
        review('Проверьте <type> транспорта в GPX — ' + ref.fileName)
    }
  }
}
if (!activities) error('Нет разобранных активностей')
console.log(plan ? 'Карта плана' : 'Карта без сетевого геокодирования', '· дней', days.length, '· активностей', activities,
  '· с метро', metro, '· линий', routes, '· GPX', tracks, '· сверить', warnings, '· ошибок', errors)
if (errors) process.exitCode = 1
