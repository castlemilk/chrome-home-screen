import type { ChatTransport, UIMessage, UIMessageChunk } from 'ai'
import {
  CHAT_STREAM_PORT_NAME,
  type ChatStreamClientRequest,
  type ChatStreamServerEvent,
} from './protocol'

function nextId(prefix: string): string {
  return `${prefix}-${Date.now()}-${Math.random().toString(36).slice(2, 10)}`
}

function createNoopStream(errorText: string): ReadableStream<UIMessageChunk> {
  return new ReadableStream<UIMessageChunk>({
    start(controller) {
      controller.enqueue({ type: 'error', errorText })
      controller.close()
    },
  })
}

export function createChromeRuntimeChatTransport(): ChatTransport<UIMessage> {
  return {
    async sendMessages({ chatId, messageId, messages, abortSignal, body }) {
      if (typeof chrome === 'undefined' || !chrome.runtime?.connect) {
        return createNoopStream('Chrome runtime is unavailable')
      }

      const requestId = nextId('chat-request')

      return new ReadableStream<UIMessageChunk>({
        start(controller) {
          const port = chrome.runtime.connect({ name: CHAT_STREAM_PORT_NAME })
          const textPartId = nextId('text')
          let started = false
          let closed = false

          const closeStream = (): void => {
            if (closed) {
              return
            }
            closed = true
            try {
              port.disconnect()
            } catch {
              // Ignore disconnection race.
            }
            controller.close()
          }

          const ensureStart = (assistantMessageId?: string): void => {
            if (started) {
              return
            }
            started = true
            controller.enqueue({ type: 'start', messageId: assistantMessageId ?? nextId('assistant') })
            controller.enqueue({ type: 'text-start', id: textPartId })
          }

          const handleEvent = (event: ChatStreamServerEvent): void => {
            if (event.requestId !== requestId || closed) {
              return
            }

            switch (event.type) {
              case 'CHAT_STREAM_START': {
                ensureStart(event.assistantMessageId)
                return
              }
              case 'CHAT_STREAM_DELTA': {
                ensureStart()
                controller.enqueue({ type: 'text-delta', id: textPartId, delta: event.delta })
                return
              }
              case 'CHAT_STREAM_DONE': {
                ensureStart()
                controller.enqueue({ type: 'text-end', id: textPartId })
                controller.enqueue({ type: 'finish' })
                closeStream()
                return
              }
              case 'CHAT_STREAM_ERROR': {
                controller.enqueue({ type: 'error', errorText: event.error })
                closeStream()
                return
              }
              default:
                return
            }
          }

          const handleDisconnect = (): void => {
            if (closed) {
              return
            }
            controller.enqueue({ type: 'error', errorText: 'Chat stream disconnected unexpectedly' })
            closeStream()
          }

          port.onMessage.addListener(handleEvent)
          port.onDisconnect.addListener(handleDisconnect)

          const startRequest: ChatStreamClientRequest = {
            type: 'CHAT_STREAM_START',
            requestId,
            chatId,
            messageId,
            messages,
            requestBody: (body as Record<string, unknown> | undefined) ?? undefined,
          }

          port.postMessage(startRequest)

          if (abortSignal) {
            abortSignal.addEventListener(
              'abort',
              () => {
                const cancelRequest: ChatStreamClientRequest = {
                  type: 'CHAT_STREAM_CANCEL',
                  requestId,
                }
                port.postMessage(cancelRequest)
                closeStream()
              },
              { once: true },
            )
          }
        },
      })
    },

    async reconnectToStream() {
      return null
    },
  }
}
