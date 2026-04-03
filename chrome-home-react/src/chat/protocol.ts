import type { UIMessage } from 'ai'

export const CHAT_STREAM_PORT_NAME = 'chat-stream'

export type ChatStreamStartRequest = {
  type: 'CHAT_STREAM_START'
  requestId: string
  chatId: string
  messageId?: string
  messages: UIMessage[]
  requestBody?: Record<string, unknown>
}

export type ChatStreamCancelRequest = {
  type: 'CHAT_STREAM_CANCEL'
  requestId: string
}

export type ChatStreamClientRequest = ChatStreamStartRequest | ChatStreamCancelRequest

export type ChatStreamStartedEvent = {
  type: 'CHAT_STREAM_START'
  requestId: string
  assistantMessageId: string
}

export type ChatStreamDeltaEvent = {
  type: 'CHAT_STREAM_DELTA'
  requestId: string
  delta: string
}

export type ChatStreamDoneEvent = {
  type: 'CHAT_STREAM_DONE'
  requestId: string
}

export type ChatStreamErrorEvent = {
  type: 'CHAT_STREAM_ERROR'
  requestId: string
  error: string
}

export type ChatStreamServerEvent =
  | ChatStreamStartedEvent
  | ChatStreamDeltaEvent
  | ChatStreamDoneEvent
  | ChatStreamErrorEvent
