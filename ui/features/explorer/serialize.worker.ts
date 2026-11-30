type SerializeRequest = { value: unknown; pretty: boolean }
self.addEventListener('message', ({ data }: MessageEvent<SerializeRequest>) => {
  self.postMessage(JSON.stringify(data.value, null, data.pretty ? 2 : undefined))
})

