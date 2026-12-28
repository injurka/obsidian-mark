import { mount } from './reader.mjs'
import { navKey, navPaths } from './model.mjs'
import { paths } from './icons.mjs'
import styles from './styles.css' with { type: 'text' }

const { h, markRaw, ref, onMounted, onBeforeUnmount } = window.Vue
const id = 'frontend-roadmap'
let context

const entry = markRaw({
  setup() {
    return () => h('button', {
      type: 'button', onClick: () => context.router.push('/' + context.vaultId + '/plugin/' + id),
    }, [
      h('svg', { viewBox: '0 0 24 24', width: 18, height: 18, fill: 'none', stroke: 'currentColor',
        'stroke-width': 1.8, 'stroke-linecap': 'round', 'aria-hidden': 'true' }, [h('path', { d: paths.route })]),
      h('span', 'Карта Frontend'),
    ])
  },
})

const page = markRaw({
  inheritAttrs: false,
  setup() {
    const root = ref(null)
    let reader
    onMounted(() => {
      const ctx = context
      const metadata = new Map()
      reader = mount(root.value, {
        remote:true,
        paths: () => navPaths(ctx.navItems || [], 'Frontend', metadata),
        meta: path => metadata.get(navKey(path)),
        read: path => ctx.getFileContent('content/' + path + '.md'),
        open: path => ctx.router.push('/' + path.split('/').map(encodeURIComponent).join('/')),
        load: () => ctx.storage.get(id),
        save: data => ctx.storage.set(id, data),
      })
    })
    onBeforeUnmount(() => reader?.destroy())
    return () => h('div', { class: 'fr-wander', ref: root })
  },
})

export default {
  id, version: '1.0.0', name: 'Карта Frontend', icon: 'mdi:map-outline',
  description: 'Маршруты изучения Frontend, заметки и прогресс чтения.',
  styles,
  slots: { 'sidebar-bottom': entry },
  pages: { index: page },
  activate(ctx) { context = ctx },
  deactivate() { context = null },
}
