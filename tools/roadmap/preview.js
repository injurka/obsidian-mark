import { mount } from './reader.mjs'

const data = JSON.parse(document.getElementById('notes').textContent)
const key = 'frontend-roadmap-preview-' + data.vault
mount(document.getElementById('root'), {
  paths: () => data.paths,
  open: path => { location.href = 'obsidian://open?vault=' + encodeURIComponent(data.vault) + '&file=' + encodeURIComponent(path + '.md') },
  read: async path => data.notes[path],
  summary: path => data.summaries[path],
  meta: path => data.summaries[path]?.meta,
  load: async () => JSON.parse(localStorage.getItem(key)),
  save: async state => localStorage.setItem(key, JSON.stringify(state)),
  snapshot: true,
})
