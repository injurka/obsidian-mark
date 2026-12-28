import { links } from './model.mjs'

// Relative wikilinks are resolved only inside the current collection.
function relative(index, source, target) {
  const parts = source.split('/').slice(0,-1)
  for (const piece of target.split('#')[0].split('/')) {
    if (piece === '.') continue
    if (piece !== '..') parts.push(piece)
    else if (parts.length > 1) parts.pop()
    else return null
  }
  return index.resolve(parts.join('/'))
}

const front = /^(?:\uFEFF)?---\r?\n([\s\S]*?)\r?\n---\s*(?:\n|$)/
function plain(s) {
  return s.replace(/!\[\[.*?\]\]|!\[.*?\]\(.*?\)/g, '')
    .replace(/\[\[([^\]|]+)(?:\|([^\]]+))?\]\]/g, (_, name, alias) => alias || name.split('/').pop())
    .replace(/\[([^\]]+)\]\((?:[^()]|\([^()]*\))*\)/g, '$1')
    .replace(/<[^>]+>|https?:\/\/\S+|[*_`~]+/g, '').replace(/^[\s>#-]+/, '').replace(/\s+/g,' ').trim()
}

export function summarize(text, index, path) {
  const header = front.exec(text)?.[1] || ''
  const meta = {}
  for (const [,key,value] of header.matchAll(/^(level|status|usage|frequency|type):[ \t]*['"]?([\p{L}\d_+-]+)/gmu)) meta[key] = value
  const body = text.replace(front, '').replace(/<!--[^]*?-->/g, '')
    .replace(/^\s*(`{3,}|~{3,})[^\n]*\n[^]*?^\s*\1\s*$/gm, '')
  const lines = body.split(/\r?\n/)
  const heading = plain(lines.find(line => /^# /.test(line)) || '')
  const passages = lines.filter(line => !/^\s*(#|\||!|> *\[!|\[\[.*\]\]\s*$)/.test(line)).map(plain)
  const intro = passages.find(line => line.length >= 42) || passages.find(line => line.length >= 15) || ''
  const summary = intro.length > 240 ? intro.slice(0,236).replace(/\s+\S*$/,'') + '…' : intro
  const words = body.match(/[\p{L}\d]+/gu)?.length || 0
  const refs = new Set(), missing = new Set()
  for (const line of lines) {
    for (const ref of links(line.replace(/`[^`]*`/g, ''), index)) {
      const target = ref.target
      if (target.startsWith('#') || /\.(?:png|jpe?g|gif|webp|svg|pdf|mp4|mov|mp3|wav|zip|canvas)(?:#|$)/i.test(target)) continue
      const resolved = ref.path || (/^\.{1,2}\//.test(target) && relative(index,path,target))
      if (!resolved) missing.add(target)
      else if (resolved !== path) refs.add(resolved)
    }
  }
  return { meta, summary, heading, minutes: Math.max(1, Math.ceil(words/190)), refs: [...refs], missing: [...missing] }
}

export function noteStore(host, index) {
  const cache = new Map()
  function get(path) {
    if (!path) return Promise.resolve(null)
    if (!cache.has(path)) {
      const reading = host.summary ? Promise.resolve(host.summary(path)) :
        host.read(path).then(text => typeof text === 'string' ? summarize(text, index, path) : null)
      cache.set(path, reading.catch(() => { cache.delete(path); return null }))
    }
    return cache.get(path)
  }
  return { get, invalidate: path => cache.delete(path), meta: path => path && host.meta?.(path) || {} }
}
