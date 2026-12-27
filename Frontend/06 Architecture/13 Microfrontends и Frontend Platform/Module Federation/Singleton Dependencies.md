# Общие singleton-зависимости в Module Federation

В Webpack Module Federation `singleton: true` ограничивает выбор версии пакета в рамках **share scope**. Это важно, например, когда компонент remote рендерится тем же React DOM и использует общий контекст. Согласуй диапазоны версий и изоляцию отдельно для каждого scope. Независимые runtime и iframe имеют собственные экземпляры. [Webpack ModuleFederationPlugin](https://webpack.js.org/plugins/module-federation-plugin/)

```js
shared: {
  react: { singleton: true, requiredVersion: deps.react, strictVersion: true },
  'react-dom': {
    singleton: true,
    requiredVersion: deps['react-dom'],
    strictVersion: true,
  },
}
```

Выбранная версия зависит от инициализации scope, уже загруженных модулей и настроек провайдеров. При строгой проверке несовместимость может привести к отказу загрузки, поэтому хосту нужен fallback. Другие реализации Module Federation могут отличаться параметрами и правилами выбора. [Module Federation shared](https://module-federation.io/configure/shared.html)

Проверь новый host со старым remote и старый host с новым remote. Включи запуск remote отдельно, отсутствие манифеста, дубликат библиотеки в итоговой сборке и совместимость общей темы и контекста.

[[Module Federation]] · [[Shared Dependencies]] · [[Version Compatibility]] · [[Error Isolation]]
