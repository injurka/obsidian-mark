---
type: note
tags:
  - vue/ecosystem
  - vue/ecosystem/cross-platform
level: middle
status: stable
verified: 2026-12-13
vue_version: "3.5.47"
---

# Tauri & Electron (Desktop)

Оба фреймворка показывают Vue-приложение в нативном окне, но платят за это по-разному: Electron везёт с собой Chromium и Node, Tauri использует системный WebView и ядро на Rust. Выбор между ними — выбор между «одинаково везде, но тяжело» и «легко, но с оглядкой на WebView пользователя».

> [!info] Актуально на декабрь 2026: Tauri **2.13.0** (`@tauri-apps/api` 2.13.0, CLI 2.13.1) и Electron **45.7.0**. Оба стабильны; Tauri 2 умеет ещё iOS/Android, Electron — только десктоп.

## Сравнение

| | Tauri 2 | Electron 45 |
|---|---|---|
| Рендеринг | системный WebView (WKWebView, WebView2, WebKitGTK) | встроенный Chromium |
| Ядро | Rust | Node.js + C++ |
| Размер установщика | ~3–10 МБ | ~80–150 МБ |
| Память на процесс | ~30–80 МБ | ~150–300 МБ |
| Доступ к ОС | плагины + команды на Rust | любой npm-пакет с нативным модулем |
| Безопасность | capabilities/permissions, нет Node в окне | contextIsolation, sandbox, CSP |
| Автообновление | `tauri-plugin-updater` + подпись | `electron-updater` + feed |
| Мобильные платформы | iOS/Android из той же кодовой базы | нет |
| Экосистема | молодая, растёт быстро | огромная |

Цифры — порядки величин и зависят от платформы. На Linux Tauri тянет WebKitGTK, и он бывает медленнее Chromium.

## Как устроен Tauri

Схема: Rust-ядро держит окно и команды, Vue живёт в системном WebView.

```mermaid
flowchart LR
    subgraph FRONT["Frontend: Vue + Vite"]
        UI["компоненты"]
        INV["invoke('command')"]
    end
    subgraph CORE["Rust core (src-tauri)"]
        HANDLER["#[tauri::command]"]
        PERM["capabilities"]
        PLUG["плагины: fs, dialog, updater"]
    end
    subgraph OS["ОС"]
        WEBVIEW["системный WebView"]
        FS["файлы, сеть, процессы"]
    end
    UI --> INV
    INV -->|"IPC JSON"| HANDLER
    PERM --> HANDLER
    HANDLER --> PLUG
    PLUG --> FS
    HANDLER -->|"Result"| INV
    UI --> WEBVIEW
```

У фронтенда нет прямого доступа к ОС — только к объявленным командам и разрешениям.

Ключевые поля `src-tauri/tauri.conf.json`: `identifier` (bundle id), `build.devUrl` и `build.frontendDist` (куда смотрит Vite), `bundle.targets` (какие форматы собирать).

## Команда на Rust + вызов из Vue

```rust
// src-tauri/src/lib.rs
#[tauri::command]
async fn save_note(title: String, body: String) -> Result<String, String> {
    if title.trim().is_empty() {
        return Err("пустой заголовок".into());
    }
    // здесь была бы запись в SQLite или файл
    Ok(format!("note-{}-{}", title.len(), body.len()))
}

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    tauri::Builder::default()
        .invoke_handler(tauri::generate_handler![save_note])
        .run(tauri::generate_context!())
        .expect("error while running tauri application");
}
```

```ts
// src/composables/useNotes.ts
import { ref } from 'vue'
import { invoke } from '@tauri-apps/api/core'

export function useNotes() {
  const saving = ref(false)
  const error = ref<string | null>(null)

  async function save(title: string, body: string) {
    saving.value = true
    error.value = null
    try {
      // аргументы — объект с camelCase-ключами, имя команды — snake_case
      return await invoke<string>('save_note', { title, body })
    } catch (e) {
      error.value = String(e)
      return null
    } finally {
      saving.value = false
    }
  }

  return { saving, error, save }
}
```

```json
// src-tauri/capabilities/default.json
{
  "identifier": "default",
  "windows": ["main"],
  "permissions": ["core:default", "dialog:default", "opener:default"]
}
```

`Result<_, String>` из Rust превращается в reject промиса — `try/catch` вокруг `invoke` обязателен. Отказ в capability отсекает вызов ещё до Rust: ошибка «command not allowed» лечится не кодом команды, а списком разрешений.

## Как устроен Electron

Здесь три процесса: main (Node, окна и IPC), preload (мост), renderer (Vue в Chromium). Изоляция — единственное, что отделяет XSS в приложении от выполнения кода на машине.

```ts
// electron/main.ts — существенное
const win = new BrowserWindow({
  width: 1200,
  height: 800,
  webPreferences: {
    preload: path.join(__dirname, 'preload.js'),
    contextIsolation: true, // мир страницы изолирован от preload
    nodeIntegration: false, // в окне нет require
    sandbox: true,
  },
})
win.loadFile('dist/index.html')

ipcMain.handle('notes:save', async (_e, p: { title: string, body: string }) => {
  if (!p.title.trim()) throw new Error('пустой заголовок')
  return `note-${p.title.length}`
})
```

```ts
// electron/preload.ts
import { contextBridge, ipcRenderer } from 'electron'

contextBridge.exposeInMainWorld('desktop', {
  saveNote: (p: { title: string, body: string }) => ipcRenderer.invoke('notes:save', p),
})
```

В компоненте вызывается `window.desktop?.saveNote(...)`: в браузере объекта нет, поэтому опциональная цепочка — не украшение, а проверка среды.

## Упаковка

| | Tauri | Electron |
|---|---|---|
| Команда | `npm run tauri build` | `electron-builder` / `electron-forge` |
| Форматы | `.deb`, `.AppImage`, `.rpm`, `.dmg`, `.msi`, NSIS | те же плюс `.snap`, portable `.exe` |
| Кросс-сборка | на целевой ОС или в CI-матрице | так же |
| Артефакт | бинарь + ассеты, десятки МБ | asar + Chromium |

Сборка: `npm run tauri build` (артефакты в `src-tauri/target/release/bundle`) или `npx electron-builder --mac --win --linux`.
## Автообновление

**Tauri:** `tauri-plugin-updater` + пара ключей (`tauri signer generate`); обновление подписано, приложение проверяет подпись перед установкой.

```json
// tauri.conf.json
{
  "bundle": { "createUpdaterArtifacts": true },
  "plugins": {
    "updater": {
      "endpoints": ["https://updates.example.com/{{target}}/{{arch}}/{{current_version}}"],
      "pubkey": "ПУБЛИЧНЫЙ_КЛЮЧ"
    }
  }
}
```

**Electron:** `electron-updater` + `publish`-конфиг (GitHub Releases, S3, свой сервер); на macOS подпись обязательна, иначе обновление не установится.

В обоих случаях обновление — отдельный канал доверия: компромисс приватного ключа означает выполнение чужого кода у пользователя. Ключ живёт только в CI-секретах.

## Когда что

Схема: главные развилки — мобильная цель, вес, нативные зависимости и готовность поддерживать Rust.

```mermaid
flowchart TD
    A{"Нужен мобильный клиент тоже?"} -->|"да"| T1["Tauri 2"]
    A -->|"нет"| B{"Критичен размер и память?"}
    B -->|"да"| T2["Tauri 2"]
    B -->|"нет"| C{"Нужны нативные npm-модули в рендерере?"}
    C -->|"да"| E1["Electron"]
    C -->|"нет"| D{"Команда готова к Rust?"}
    D -->|"да"| T2
    D -->|"нет"| E2["Electron + electron-vite"]
```

> [!warning] `nodeIntegration: true` плюс XSS = произвольный код на машине пользователя. Держи `contextIsolation: true`, `sandbox: true`, `nodeIntegration: false` и CSP — см. [[Security: XSS, CSRF & CSP]].

## Границы IPC

- **Tauri:** аргументы идут JSON-ом, типы Rust → JS должны реализовывать `serde::Serialize`; мегабайты лучше отдавать файлом, а не строкой через мост.
- **Electron:** `ipcRenderer.invoke`/`ipcMain.handle` — пара с ответом, `send`/`on` — без. В `contextBridge` — конкретные методы, а не весь `ipcRenderer`.
- Валидируй вход на нативной стороне: IPC — граница доверия не слабее HTTP-эндпоинта.

## Связанное

- [[Capacitor & Ionic Vue (Mobile)]]
- [[Service Workers & PWA (Vite PWA)]]
- [[Security: XSS, CSRF & CSP]]
- [[Vite & Rolldown]]
