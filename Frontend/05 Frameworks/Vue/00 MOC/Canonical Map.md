---
type: moc
tags:
  - vue/moc
  - vue/meta/canon
level: meta
status: meta
verified: 2026-12-13
vue_version: "3.5.47"
---

# Canonical Map: одна тема — одно место

Правило: **пользовательская семантика, API и примеры** живут в канонической заметке. Заметки в `99 Internals` объясняют устройство исходников и ссылаются на канон, а не пересказывают его.

| Каноническая заметка | Внутренности (разбор исходников) |
|---|---|
| [[Compiler Optimizations & Static Hoisting]] | [[00 compiler pipeline]]<br>[[02 ast node types reference]]<br>[[block tracking logic]]<br>[[cache handlers v memo]]<br>[[error recovery]]<br>[[expression transformation]]<br>[[handling html entities]]<br>[[module vs function mode]]<br>[[patch flags generation]]<br>[[preamble and helpers]]<br>[[source map generation]]<br>[[static hoisting analysis]]<br>[[structural directives v if v for]]<br>[[tokenizer state machine]]<br>[[transform context and traversal]] |
| [[Performance Optimization]] | [[00 performance cost model]]<br>[[01 memory management profiling]]<br>[[02 vdom diffing benchmarks]]<br>[[03 security xss v html]]<br>[[04 prototype pollution guards]] |
| [[Pinia]] | [[01 pinia integration]] |
| [[Reactivity in Depth]] | [[00 framework philosophy]]<br>[[00 reactivity architecture]]<br>[[01 proxies and reflect]]<br>[[01 reactivity first design]]<br>[[02 compiler informed runtime]]<br>[[02 dependency tracking v3.4+]]<br>[[03 linked list subscribers]]<br>[[03 platform agnostic design]]<br>[[04 tree shaking mechanisms]]<br>[[04 version counting]]<br>[[05 dev vs prod builds]]<br>[[05 dirty levels]]<br>[[06 feature flags architecture]]<br>[[10 effect scopes]]<br>[[11 reactivity transform legacy]]<br>[[12 memory leaks prevention]]<br>[[array instrumentations]]<br>[[base handlers]]<br>[[collection handlers]]<br>[[computed in vue 3.4]]<br>[[custom ref]]<br>[[deep traversal perf]]<br>[[lazy evaluation caching]]<br>[[on cleanup]]<br>[[ref vs reactive internals]]<br>[[watch api scheduler]] |
| [[Rendering Mechanism]] | [[00 dom renderer architecture]]<br>[[00 runtime architecture]]<br>[[01 node ops implementation]]<br>[[03 event delegation and invokers]]<br>[[04 dom directives v show v model]]<br>[[05 provide inject chain]]<br>[[05 web components custom elements]]<br>[[06 transition css animations]]<br>[[08 async components loader]]<br>[[09 error handling boundaries]]<br>[[10 custom renderer api]]<br>[[block tree and dynamic children]]<br>[[boolean attributes casting]]<br>[[class and style]]<br>[[create app context]]<br>[[create renderer factory]]<br>[[diffing algorithms]]<br>[[dom properties vs attributes]]<br>[[emits and event handling]]<br>[[instance creation lifecycle]]<br>[[job queue microtasks]]<br>[[keep alive lru cache]]<br>[[keyed children lis algorithm]]<br>[[mount vs patch]]<br>[[normalize vnode]]<br>[[plugin system internals]]<br>[[pre flush vs post flush]]<br>[[props initialization and updates]]<br>[[public instance proxy]]<br>[[recursive updates guard]]<br>[[render effect setup]]<br>[[setup stateful component]]<br>[[shape flags bitwise ops]]<br>[[slots normalization]]<br>[[suspense state machine]]<br>[[teleport target resolution]]<br>[[transition state hooks]]<br>[[unmount and teardown]]<br>[[vnode shape and types]] |
| [[SFC]] | [[00 sfc architecture]]<br>[[01 parsing sfc blocks]]<br>[[04 sfc dev tooling hmr]]<br>[[babel ast integration]]<br>[[css modules]]<br>[[define model macro internals]]<br>[[define props emits macros]]<br>[[generic components types]]<br>[[reactive destructure macro]]<br>[[scoped css rewrite]]<br>[[v bind in css vars]] |
| [[Server-Side Rendering (SSR)]] | [[00 ssr architecture]]<br>[[01 compiler ssr transforms]]<br>[[02 render to string stream]]<br>[[03 ssr context and teleports]]<br>[[05 use id ssr stable ids]]<br>[[hydrate node element]]<br>[[lazy hydration vue 3.5+]]<br>[[mismatch recovery strategy]]<br>[[suspense hydration]] |
| [[TypeScript with Vue]] | [[00 type system architecture]]<br>[[02 tsx jsx typings]]<br>[[03 volar language tools integration]]<br>[[04 internal utility types]]<br>[[define component inference]]<br>[[generic slots inference]]<br>[[props type extraction]] |
| [[Vapor Mode (No Virtual DOM)]] | [[00 vapor architecture]]<br>[[03 vapor components and props]]<br>[[04 vapor ssr]]<br>[[05 interop vdom and vapor]]<br>[[compile template to dom ops]]<br>[[dom operations direct]]<br>[[effect vs rendereffect]]<br>[[event delegation vapor]]<br>[[ir intermediate representation]]<br>[[reactivity bindings no vdom]]<br>[[static html hoisting]] |
| [[Vite Plugins (unplugin-auto-import, unplugin-vue-components)]] | [[03 bundler plugins unplugin]] |
| [[Vue 2 to Vue 3 Migration]] | [[00 vue2 architecture recap]]<br>[[01 object defineproperty vs proxy]]<br>[[02 migration build internals]]<br>[[03 why features were dropped]] |
| [[Vue DevTools (Standalone & Vite Plugin)]] | [[02 vue devtools hooks]] |
| [[Vue Internals]] | [[00 how to debug vue core]]<br>[[00 ideas and hypotheses]]<br>[[00 learning roadmap]]<br>[[00 pnpm workspaces graph]]<br>[[01 mental model]]<br>[[01 package boundaries]]<br>[[01 reproducing core bugs]]<br>[[01 trace create app to mount]]<br>[[02 glossary]]<br>[[02 pr drafts]]<br>[[02 rollup build pipeline]]<br>[[02 trace reactivity trigger]]<br>[[03 architecture map]]<br>[[03 bundle formats esm cjs iife]]<br>[[03 trace sfc compile to js]]<br>[[04 my benchmarks]]<br>[[04 source code navigation]]<br>[[04 trace hydration mismatch]]<br>[[04 typescript internal setup]]<br>[[05 build your own mini vue]]<br>[[05 rfc and prs index]]<br>[[05 vitest testing setup]]<br>[[06 ecosystem ci]]<br>[[07 size regression checks]]<br>[[vs react fiber]]<br>[[vs solid signals]]<br>[[vs svelte runes]] |
| [[Vue Router 5]] | [[00 vue router integration]] |

## Запрос: все внутренности с каноном

```dataview
TABLE canonical AS "Канон"
FROM #vue/internals
WHERE canonical
SORT canonical ASC
```

## Каноны без внутренностей

```dataview
LIST
FROM #vue
WHERE !canonical AND type = "note" AND !contains(string(file.folder), "99 Internals")
LIMIT 20
```

## Связанное

- [[00 MOC]]
- [[SCHEMA]]
- [[Vue Internals]]
