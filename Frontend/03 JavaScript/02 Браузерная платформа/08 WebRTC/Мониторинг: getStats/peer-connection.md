# Сколько каналов данных действительно открыто

У звонка есть текстовый чат и совместная доска. Оба канала открылись, затем доску закрыли. В разделе `peer-connection` отчёта [[getStats]] останутся два накопительных счётчика.

| Поле | В примере | Смысл |
|---|---|---|
| `dataChannelsOpened` | 2 | Сколько каналов достигли открытого состояния |
| `dataChannelsClosed` | 1 | Сколько из открытых каналов закрылось |

```js
async function countOpenChannels(pc) {
  const report = await pc.getStats()
  const state = [...report.values()].find(s => s.type === 'peer-connection')
  if (typeof state?.dataChannelsOpened !== 'number' ||
      typeof state.dataChannelsClosed !== 'number') return null
  return state.dataChannelsOpened - state.dataChannelsClosed
}
```

В примере результат равен единице. Это количество открытых каналов данных в пределах данного соединения. По нему нельзя судить о наличии аудио или видео. При создании нового `RTCPeerConnection` ведите новый ряд наблюдений. Если отчёт не содержит счётчиков, `null` отличает отсутствие данных от нуля.

Для анализа входящего видео см. [[inbound-rtp]], для выбранного пути передачи — [[candidate-pair]]. Устаревшие поля `dataChannelsRequested` и `dataChannelsAccepted` не входят в используемый здесь словарь статистики.

[W3C · RTCPeerConnectionStats](https://www.w3.org/TR/webrtc-stats/)
