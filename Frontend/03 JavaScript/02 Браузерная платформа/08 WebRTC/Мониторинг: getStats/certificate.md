# Как читать certificate в отчёте WebRTC

В [[getStats]] объект типа `certificate` описывает сертификат, связанный с транспортом. В одном отчёте может быть несколько таких объектов. Чтобы выбрать нужный, начните со ссылки в конкретной записи [[transport]].

```js
async function listCertificates(pc) {
  const report = await pc.getStats()
  for (const transport of report.values()) {
    if (transport.type !== 'transport') continue
    for (const side of ['localCertificateId', 'remoteCertificateId']) {
      const cert = report.get(transport[side])
      if (cert?.type !== 'certificate') continue
      console.log(transport.id, side, cert.fingerprintAlgorithm)
    }
  }
}
```

| Поле | Что содержит |
|---|---|
| `fingerprint` | Представление отпечатка сертификата |
| `fingerprintAlgorithm` | Название алгоритма, которым получен отпечаток |
| `base64Certificate` | Сам сертификат в представлении Base64 |
| `issuerCertificateId` | Ссылку на следующую запись цепочки в отчёте, если она есть |

Отсутствие `issuerCertificateId` у последнего элемента допустимо. Если нужного объекта пока нет, проверьте фазу соединения и повторите сбор после установления транспорта. По одной записи статистики нельзя сделать вывод о личности собеседника или качестве медиапотока.

[W3C · RTCCertificateStats](https://www.w3.org/TR/webrtc-stats/)
