import { Plugin, ItemView, TFile, debounce } from 'obsidian'
import { bindBack, mount } from './reader.mjs'
import { SOURCE } from './model.mjs'

const VIEW = 'frontend-roadmap'

class RoadmapView extends ItemView {
  constructor(leaf, plugin) {
    super(leaf)
    this.plugin = plugin
  }
  getViewType() { return VIEW }
  getDisplayText() { return 'Карта Frontend' }
  getIcon() { return 'route' }

  async onOpen() {
    this.contentEl.classList.add('fr-obsidian')
    const { vault, workspace } = this.app
    const fileFor = path => {
      const file = vault.getAbstractFileByPath(path + '.md')
      if (!(file instanceof TFile)) throw new Error('Не найдена заметка «' + path + '».')
      return file
    }
    // A note opens in a new tab, so it has no native Back entry for this map.
    // Release the temporary return action as soon as the user moves on.
    let opened
    const resetReturn = () => {
      opened?.release()
      opened = null
    }
    this.register(resetReturn)
    this.registerEvent(workspace.on('active-leaf-change', leaf => {
      if (opened && leaf !== opened.tab) resetReturn()
    }))
    this.registerEvent(workspace.on('file-open', file => {
      if (opened && file !== opened.file) resetReturn()
    }))
    const bindNote = (tab,file) => {
      if (!this.reader || workspace.getMostRecentLeaf() !== tab || tab.view.file !== file) return
      resetReturn()
      const release = bindBack(tab.view.containerEl, () => tab.view.file === file, () => {
        resetReturn()
        workspace.setActiveLeaf(this.leaf, { focus: true })
        this.reader?.returnedFromNote(() => {
          // Forward should only return to this same, still-open note.
          if (tab.view.file !== file || !workspace.getLeavesOfType(tab.view.getViewType()).includes(tab)) return
          workspace.setActiveLeaf(tab, { focus: true })
          bindNote(tab,file)
        })
      })
      opened = { tab, file, release }
    }
    this.reader = mount(this.contentEl, {
      paths: () => vault.getMarkdownFiles().filter(file => file.path.startsWith('Frontend/'))
        .map(file => file.path.slice(0, -3)),
      read: async path => vault.cachedRead(fileFor(path)),
      meta: path => this.app.metadataCache.getCache(path + '.md')?.frontmatter,
      open: async path => {
        const file = fileFor(path)
        const tab = workspace.getLeaf('tab')
        await tab.openFile(file)
        bindNote(tab,file)
      },
      load: () => this.plugin.loadData(),
      save: data => this.plugin.saveData(data),
    })
    const refresh = debounce(() => this.reader?.refresh(), 400, true)
    this.registerEvent(vault.on('modify', file => {
      if (file.path.startsWith('Frontend/')) this.reader?.invalidate(file.path.slice(0, -3))
      if (file.path === SOURCE + '.md' || this.reader?.usesPlan(file.path.slice(0, -3))) refresh()
    }))
    for (const event of ['create', 'delete', 'rename']) {
      this.registerEvent(vault.on(event, (file, oldPath) => {
        if (file.path.startsWith('Frontend/') || oldPath?.startsWith('Frontend/')) refresh()
      }))
    }
  }
  async onClose() {
    this.reader?.destroy()
    this.reader = null
  }
}

export default class FrontendRoadmap extends Plugin {
  onload() {
    this.registerView(VIEW, leaf => new RoadmapView(leaf, this))
    const show = async () => {
      const ws = this.app.workspace
      let [leaf] = ws.getLeavesOfType(VIEW)
      if (!leaf) {
        leaf = ws.getLeaf('tab')
        await leaf.setViewState({ type: VIEW, active: true })
      }
      await ws.revealLeaf(leaf)
    }
    this.addRibbonIcon('route', 'Карта Frontend', show)
    this.addCommand({ id: 'open', name: 'Карта Frontend', callback: show })
    this.registerObsidianProtocolHandler(VIEW, show)
  }
}
