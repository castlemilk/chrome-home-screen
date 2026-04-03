/**
 * Chat Service - Handles communication with different chat providers
 * Supports both OpenRouter (cloud) and local models (Ollama, LM Studio, etc.)
 */

const DEFAULT_OPENROUTER_API_KEY =
  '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'
const DEFAULT_LOCAL_MODEL_URL = 'http://localhost:11434' // Default Ollama URL

type ChatProvider = 'openrouter' | 'local'

type ChatConfig = {
  provider: ChatProvider
  openrouterApiKey: string
  localModelUrl: string
  localModelName: string
  temperature: number
  maxTokens: number
}

type ChatMessage = {
  role: string
  content: string
}

type ChunkCallback = ((chunk: string) => void) | null

type LocalModelConnectionResult =
  | { success: true; models: string[] }
  | { success: false; error: string }

const DEFAULT_CHAT_CONFIG: ChatConfig = {
  provider: 'openrouter',
  openrouterApiKey: DEFAULT_OPENROUTER_API_KEY,
  localModelUrl: DEFAULT_LOCAL_MODEL_URL,
  localModelName: 'llama2',
  temperature: 0.7,
  maxTokens: 2000,
}

/**
 * Get chat configuration from storage
 */
async function getChatConfig(): Promise<ChatConfig> {
  return new Promise<ChatConfig>((resolve) => {
    if (typeof chrome !== 'undefined' && chrome.storage) {
      chrome.storage.sync.get(['chatConfig'], (result) => {
        const config = {
          ...DEFAULT_CHAT_CONFIG,
          ...(result.chatConfig as Partial<ChatConfig> | undefined),
        }
        resolve(config)
      })
    } else {
      // Fallback for non-Chrome environments
      const saved = localStorage.getItem('chatConfig')
      if (saved) {
        try {
          resolve({ ...DEFAULT_CHAT_CONFIG, ...(JSON.parse(saved) as Partial<ChatConfig>) })
        } catch {
          resolve(DEFAULT_CHAT_CONFIG)
        }
      } else {
        resolve(DEFAULT_CHAT_CONFIG)
      }
    }
  })
}

/**
 * Save chat configuration to storage
 */
async function saveChatConfig(config: ChatConfig): Promise<void> {
  if (typeof chrome !== 'undefined' && chrome.storage) {
    return new Promise<void>((resolve) => {
      chrome.storage.sync.set({ chatConfig: config }, () => {
        resolve()
      })
    })
  } else {
    localStorage.setItem('chatConfig', JSON.stringify(config))
    return Promise.resolve()
  }
}

/**
 * Send message to OpenRouter API
 */
async function sendToOpenRouter(
  messages: ChatMessage[],
  config: ChatConfig,
  onChunk?: ChunkCallback
): Promise<string> {
  const response = await fetch('https://openrouter.ai/api/v1/chat/completions', {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${config.openrouterApiKey || DEFAULT_OPENROUTER_API_KEY}`,
      'HTTP-Referer': window.location.origin,
      'X-Title': 'Chrome Home Extension',
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({
      model: 'deepseek/deepseek-chat',
      messages: messages.map((m) => ({
        role: m.role,
        content: m.content,
      })),
      stream: true,
      temperature: config.temperature || 0.7,
      max_tokens: config.maxTokens || 2000,
    }),
  })

  if (!response.ok) {
    throw new Error(`OpenRouter API error: ${response.status} ${response.statusText}`)
  }

  const reader = response.body.getReader()
  const decoder = new TextDecoder()
  let fullContent = ''

  while (true) {
    const { done, value } = await reader.read()
    if (done) break

    const chunk = decoder.decode(value)
    const lines = chunk.split('\n')

    for (const line of lines) {
      if (line.startsWith('data: ')) {
        const data = line.slice(6)
        if (data === '[DONE]') continue

        try {
          const parsed = JSON.parse(data) as {
            choices?: Array<{ delta?: { content?: string } }>
          }
          const content = parsed.choices?.[0]?.delta?.content || ''
          if (content) {
            fullContent += content
            if (onChunk) {
              onChunk(content)
            }
          }
        } catch {
          // Skip invalid JSON
        }
      }
    }
  }

  return fullContent
}

/**
 * Send message to local model (Ollama-compatible API)
 */
async function sendToLocalModel(
  messages: ChatMessage[],
  config: ChatConfig,
  onChunk?: ChunkCallback
): Promise<string> {
  const modelUrl = config.localModelUrl || DEFAULT_LOCAL_MODEL_URL
  const modelName = config.localModelName || 'llama2'

  // Ensure URL doesn't end with slash
  const baseUrl = modelUrl.replace(/\/$/, '')
  const apiUrl = `${baseUrl}/api/chat`

  try {
    const response = await fetch(apiUrl, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        model: modelName,
        messages: messages.map((m) => ({
          role: m.role,
          content: m.content,
        })),
        stream: true,
        options: {
          temperature: config.temperature || 0.7,
          num_predict: config.maxTokens || 2000,
        },
      }),
    })

    if (!response.ok) {
      // Try to get error message
      let errorMsg = `Local model error: ${response.status}`
      try {
        const errorData = await response.json()
        errorMsg = errorData.error?.message || errorMsg
      } catch {
        // Use default error message
      }
      throw new Error(errorMsg)
    }

    const reader = response.body.getReader()
    const decoder = new TextDecoder()
    let fullContent = ''

    while (true) {
      const { done, value } = await reader.read()
      if (done) break

      const chunk = decoder.decode(value)
      const lines = chunk.split('\n')

      for (const line of lines) {
        if (line.trim() === '') continue

        try {
          const parsed = JSON.parse(line) as {
            message?: { content?: string }
            done?: boolean
          }
          const content = parsed.message?.content || ''
          if (content) {
            fullContent += content
            if (onChunk) {
              onChunk(content)
            }
          }

          // Check if done
          if (parsed.done) {
            break
          }
        } catch {
          // Skip invalid JSON
        }
      }
    }

    return fullContent
  } catch (error) {
    // Provide helpful error messages
    const errorMessage = error instanceof Error ? error.message : String(error)
    if (errorMessage.includes('Failed to fetch') || errorMessage.includes('NetworkError')) {
      throw new Error(
        `Cannot connect to local model at ${modelUrl}. ` +
          `Make sure your local model server (e.g., Ollama) is running and accessible.`
      )
    }
    throw error
  }
}

/**
 * Test connection to local model
 */
async function testLocalModelConnection(config: ChatConfig): Promise<LocalModelConnectionResult> {
  const modelUrl = config.localModelUrl || DEFAULT_LOCAL_MODEL_URL
  const baseUrl = modelUrl.replace(/\/$/, '')

  try {
    // Try to list models first (Ollama API)
    const listResponse = await fetch(`${baseUrl}/api/tags`, {
      method: 'GET',
      headers: {
        'Content-Type': 'application/json',
      },
    })

    if (!listResponse.ok) {
      return {
        success: false,
        error: `Connection failed: ${listResponse.status} ${listResponse.statusText}`,
      }
    }

    const data = (await listResponse.json()) as {
      models?: Array<{ name?: string; model?: string } | string>
    }
    const models = data.models || []

    return {
      success: true,
      models: models.map((model) =>
        typeof model === 'string' ? model : model.name || model.model || 'unknown-model'
      ),
    }
  } catch (error) {
    return {
      success: false,
      error: error instanceof Error ? error.message : 'Connection failed',
    }
  }
}

/**
 * Main function to send a chat message
 * @param {Array} messages - Array of message objects with role and content
 * @param {Function} onChunk - Optional callback for streaming chunks
 * @returns {Promise<string>} - Full response content
 */
export async function sendChatMessage(
  messages: ChatMessage[],
  onChunk: ChunkCallback = null
): Promise<string> {
  const config = await getChatConfig()

  if (config.provider === 'local') {
    return await sendToLocalModel(messages, config, onChunk)
  } else {
    return await sendToOpenRouter(messages, config, onChunk)
  }
}

/**
 * Get available models from local server
 */
export async function getLocalModels(): Promise<string[]> {
  const config = await getChatConfig()
  const result = await testLocalModelConnection(config)

  if (result.success) {
    return result.models || []
  }

  return []
}

/**
 * Update chat configuration
 */
export async function updateChatConfig(newConfig: Partial<ChatConfig>): Promise<ChatConfig> {
  const currentConfig = await getChatConfig()
  const updatedConfig = { ...currentConfig, ...newConfig }
  await saveChatConfig(updatedConfig)
  return updatedConfig
}

/**
 * Get current chat configuration
 */
export async function getChatConfiguration(): Promise<ChatConfig> {
  return await getChatConfig()
}

/**
 * Test local model connection
 */
export async function testConnection(): Promise<LocalModelConnectionResult> {
  const config = await getChatConfig()
  return await testLocalModelConnection(config)
}

export default {
  sendChatMessage,
  getLocalModels,
  updateChatConfig,
  getChatConfiguration,
  testConnection,
}
