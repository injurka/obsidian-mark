# Демонстрация экрана в браузере

Видеозвонок уже начался. Пользователь выбирает вкладку для демонстрации, проверяет локальный предпросмотр и может завершить показ через интерфейс браузера. Для этого нужны поток экрана и обработка его остановки. Отправка потока собеседнику — отдельная часть [[WebRTC]].

## Предпросмотр без передачи по сети

```html
<button id="share">Выбрать экран</button>
<button id="end" disabled>Завершить</button>
<video id="preview" autoplay muted playsinline></video>
<p id="status" role="status"></p>
```

```js
const start = document.querySelector('#share')
const finish = document.querySelector('#end')
const preview = document.querySelector('#preview')
const statusText = document.querySelector('#status')
let current = null

function stopSharing() {
  const stream = current
  current = null
  preview.srcObject = null
  stream?.getTracks().forEach(track => track.stop())
  start.disabled = false
  finish.disabled = true
  statusText.textContent = 'Показ завершён'
}

finish.addEventListener('click', stopSharing)
start.addEventListener('click', async () => {
  if (!navigator.mediaDevices?.getDisplayMedia) {
    statusText.textContent = 'Захват экрана недоступен'
    return
  }
  start.disabled = true
  try {
    const stream = await navigator.mediaDevices.getDisplayMedia({ video: true, audio: false })
    current = stream
    const [video] = stream.getVideoTracks()
    video.addEventListener('ended', () => {
      if (current === stream) stopSharing()
    }, { once: true })
    preview.srcObject = stream
    finish.disabled = false
    statusText.textContent = 'Открыт локальный предпросмотр'
  } catch (error) {
    stopSharing()
    statusText.textContent = error.name === 'NotAllowedError'
      ? 'Разрешение на показ не получено' : 'Не удалось начать показ'
  }
})
```

## Что произойдёт при остановке

- **Кнопка браузера.** Завершение захвата источником вызывает `ended`. Очистка сбрасывает предпросмотр и возвращает кнопку запуска.
- **Кнопка страницы.** Явный `track.stop()` сам по себе не вызывает `ended`. Поэтому код страницы сразу выполняет всю очистку.
- **Уход со страницы приложения.** Если пример становится компонентом, при размонтировании снимите обработчики и остановите треки. Если диалог выбора ещё открыт, проверьте актуальность компонента после `await` и сразу остановите поздно полученный поток.

Для запуска нужен безопасный контекст и недавнее действие пользователя. Браузер показывает диалог выбора источника. Убедитесь, что видимой остаётся только нужная вкладка. Пример не запрашивает звук. Для звонка, уже отправляющего камеру, отдельно решите, заменять ли исходящий видеотрек или передавать демонстрацию параллельно.

[[Ограничение доступа и разрешения]] · [[Архитектура и составляющие WebRTC]] · [MDN · getDisplayMedia](https://developer.mozilla.org/en-US/docs/Web/API/MediaDevices/getDisplayMedia) · [MDN · ended](https://developer.mozilla.org/en-US/docs/Web/API/MediaStreamTrack/ended_event)

## Дополнительные примеры

- [Схема с Ant Media Server](https://github.com/ant-media/Ant-Media-Server/wiki/WebRTC-Screen-Sharing-without-Plugin)
- [Демонстрация через WebRTC](https://github.com/taherfattahi/WebRTC-Screen-Sharing)
