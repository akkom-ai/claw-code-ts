import type Anthropic from '@anthropic-ai/sdk'
import type { MessageCreateParamsBase } from '@anthropic-ai/sdk/resources/messages.js'
import { getUserAgent } from 'src/utils/http.js'

/**
 * Ollama adapter that translates between Anthropic Messages API and Ollama's OpenAI-compatible API
 * 
 * Environment variables:
 * - OLLAMA_BASE_URL: The Ollama server URL (default: http://localhost:11434)
 * - OLLAMA_MODEL: The default model to use (e.g., 'llama3.2', 'codellama', 'qwen2.5-coder')
 */

interface OllamaMessage {
  role: 'system' | 'user' | 'assistant'
  content: string
}

interface OllamaRequest {
  model: string
  messages: OllamaMessage[]
  stream: boolean
  options?: {
    temperature?: number
    top_p?: number
    max_tokens?: number
  }
}

interface OllamaStreamChunk {
  model: string
  created_at: string
  message: {
    role: string
    content: string
  }
  done: boolean
}

interface OllamaNonStreamResponse {
  model: string
  created_at: string
  message: {
    role: string
    content: string
  }
  done: boolean
}

/**
 * Anthropic-like client wrapper for Ollama
 */
export class AnthropicOllama {
  private baseUrl: string
  private defaultModel: string
  private defaultHeaders: Record<string, string>
  private timeout: number

  constructor(options: {
    baseUrl?: string
    defaultModel?: string
    defaultHeaders?: Record<string, string>
    timeout?: number
  } = {}) {
    this.baseUrl = options.baseUrl || process.env.OLLAMA_BASE_URL || 'http://localhost:11434'
    this.defaultModel = options.defaultModel || process.env.OLLAMA_MODEL || 'qwen2.5-coder:14b'
    this.defaultHeaders = {
      'Content-Type': 'application/json',
      'User-Agent': getUserAgent(),
      ...options.defaultHeaders,
    }
    this.timeout = options.timeout || 600000
  }

  /**
   * Mimics the Anthropic SDK's beta.messages interface
   */
  get beta() {
    return {
      messages: {
        create: async (
          params: MessageCreateParamsBase & { stream?: boolean },
          options?: { signal?: AbortSignal; headers?: Record<string, string> },
        ) => {
          if (params.stream) {
            return this.createStream(params, options)
          }
          return this.createNonStream(params, options)
        },
      },
    }
  }

  private async createNonStream(
    params: MessageCreateParamsBase,
    options?: { signal?: AbortSignal; headers?: Record<string, string> },
  ): Promise<Anthropic.Message> {
    const ollamaRequest = this.convertToOllamaRequest(params, false)
    const requestHeaders = { ...this.defaultHeaders, ...options?.headers }

    // biome-ignore lint/suspicious/noConsole: debug logging for Ollama requests
    console.error('[Ollama] Sending non-streaming request to:', `${this.baseUrl}/api/chat`)
    // biome-ignore lint/suspicious/noConsole: debug logging for Ollama requests
    console.error('[Ollama] Model:', ollamaRequest.model)

    const controller = new AbortController()
    const timeoutId = setTimeout(() => controller.abort(), this.timeout)

    // Chain signals: both user-provided and timeout
    if (options?.signal) {
      options.signal.addEventListener('abort', () => controller.abort())
    }

    try {
      const response = await fetch(`${this.baseUrl}/api/chat`, {
        method: 'POST',
        headers: requestHeaders,
        body: JSON.stringify(ollamaRequest),
        signal: controller.signal,
      })

      clearTimeout(timeoutId)

      if (!response.ok) {
        throw new Error(`Ollama API error: ${response.status} ${response.statusText}`)
      }

      const data: OllamaNonStreamResponse = await response.json()
      return this.convertToAnthropicMessage(data, params)
    } catch (error) {
      clearTimeout(timeoutId)
      if (error instanceof Error && error.name === 'AbortError') {
        throw new Error('Ollama request timed out or was aborted')
      }
      throw error
    }
  }

  private async createStream(
    params: MessageCreateParamsBase,
    options?: { signal?: AbortSignal; headers?: Record<string, string> },
  ) {
    const ollamaRequest = this.convertToOllamaRequest(params, true)
    const requestHeaders = { ...this.defaultHeaders, ...options?.headers }

    // biome-ignore lint/suspicious/noConsole: debug logging for Ollama requests
    console.error('[Ollama] Sending streaming request to:', `${this.baseUrl}/api/chat`)
    // biome-ignore lint/suspicious/noConsole: debug logging for Ollama requests
    console.error('[Ollama] Model:', ollamaRequest.model)

    const response = await fetch(`${this.baseUrl}/api/chat`, {
      method: 'POST',
      headers: requestHeaders,
      body: JSON.stringify(ollamaRequest),
      signal: options?.signal,
    })

    if (!response.ok) {
      const errorText = await response.text()
      // biome-ignore lint/suspicious/noConsole: debug logging for Ollama errors
      console.error('[Ollama] API error:', response.status, errorText)
      throw new Error(`Ollama API error: ${response.status} ${response.statusText}`)
    }
    
    // biome-ignore lint/suspicious/noConsole: debug logging for Ollama responses
    console.error('[Ollama] Received response, starting stream...')

    // Create async generator that mimics Anthropic's stream
    const self = this
    const messageId = `ollama-${Date.now()}`
    let hasStarted = false
    
    const stream = {
      async *[Symbol.asyncIterator]() {
        if (!response.body) {
          throw new Error('No response body')
        }

        const reader = response.body.getReader()
        const decoder = new TextDecoder()
        let buffer = ''
        let accumulatedContent = ''

        try {
          while (true) {
            const { done, value } = await reader.read()
            if (done) break

            buffer += decoder.decode(value, { stream: true })
            const lines = buffer.split('\n')
            buffer = lines.pop() || ''

            for (const line of lines) {
              if (!line.trim()) continue

              try {
                const chunk: OllamaStreamChunk = JSON.parse(line)
                const content = chunk.message?.content || ''
                
                // Emit start events on first content
                if (!hasStarted && content) {
                  hasStarted = true
                  
                  // Emit message_start event
                  yield {
                    type: 'message_start',
                    message: {
                      id: messageId,
                      type: 'message',
                      role: 'assistant',
                      content: [],
                      model: params.model,
                      stop_reason: null,
                      stop_sequence: null,
                      usage: {
                        input_tokens: 0,
                        output_tokens: 0,
                      },
                    },
                  }
                  
                  // Emit content_block_start event
                  yield {
                    type: 'content_block_start',
                    index: 0,
                    content_block: {
                      type: 'text',
                      text: '',
                    },
                  }
                }
                
                if (content) {
                  accumulatedContent += content
                  
                  // Emit content_block_delta events (Anthropic format)
                  yield {
                    type: 'content_block_delta',
                    index: 0,
                    delta: {
                      type: 'text_delta',
                      text: content,
                    },
                  }
                }

                if (chunk.done) {
                  // Emit content_block_stop event
                  yield {
                    type: 'content_block_stop',
                    index: 0,
                  }
                  
                  // Emit message_delta event with stop reason
                  yield {
                    type: 'message_delta',
                    delta: {
                      stop_reason: 'end_turn',
                      stop_sequence: null,
                    },
                    usage: {
                      output_tokens: 0,
                    },
                  }
                  
                  // Emit message_stop event
                  yield {
                    type: 'message_stop',
                  }
                }
              } catch (parseError) {
                // Skip malformed JSON lines
                console.error('Failed to parse Ollama stream chunk:', parseError)
              }
            }
          }
        } finally {
          reader.releaseLock()
        }
      },
      
      async withResponse() {
        return {
          data: this as any,
          request_id: messageId,
          response: response,
        }
      },
    }

    return stream
  }

  private convertToOllamaRequest(
    params: MessageCreateParamsBase,
    stream: boolean,
  ): OllamaRequest {
    const messages: OllamaMessage[] = []

    // Convert system prompt
    if (params.system) {
      const systemText = Array.isArray(params.system)
        ? params.system
            .filter((block) => block.type === 'text')
            .map((block) => (block as Anthropic.TextBlockParam).text)
            .join('\n')
        : params.system

      if (systemText) {
        messages.push({
          role: 'system',
          content: systemText,
        })
      }
    }

    // Convert conversation messages
    for (const msg of params.messages) {
      if (typeof msg.content === 'string') {
        messages.push({
          role: msg.role === 'assistant' ? 'assistant' : 'user',
          content: msg.content,
        })
      } else if (Array.isArray(msg.content)) {
        // Extract text content from content blocks
        const textContent = msg.content
          .filter((block) => block.type === 'text')
          .map((block) => (block as Anthropic.TextBlock).text)
          .join('\n')

        if (textContent) {
          messages.push({
            role: msg.role === 'assistant' ? 'assistant' : 'user',
            content: textContent,
          })
        }
      }
    }

    // Map model name - use the model from params or fall back to default
    // Ollama models are typically: llama3.2, codellama, qwen2.5-coder, etc.
    const modelName = this.mapModelName(params.model)

    return {
      model: modelName,
      messages,
      stream,
      options: {
        temperature: params.temperature,
        max_tokens: params.max_tokens,
      },
    }
  }

  private mapModelName(anthropicModel: string): string {
    // If OLLAMA_MODEL is set, use that
    if (process.env.OLLAMA_MODEL) {
      return process.env.OLLAMA_MODEL
    }

    // Otherwise try to map Anthropic model names to reasonable Ollama equivalents
    // Users should really set OLLAMA_MODEL explicitly
    const modelMap: Record<string, string> = {
      'claude-3-5-sonnet': 'qwen2.5-coder:14b',
      'claude-3-5-haiku': 'qwen2.5-coder:14b',
      'claude-opus': 'qwen2.5-coder:14b',
      'claude-sonnet': 'qwen2.5-coder:14b',
      'claude-haiku': 'qwen2.5-coder:14b',
    }

    // Check for partial matches
    for (const [anthropicPrefix, ollamaModel] of Object.entries(modelMap)) {
      if (anthropicModel.includes(anthropicPrefix)) {
        return ollamaModel
      }
    }

    // Default fallback
    return this.defaultModel
  }

  private convertToAnthropicMessage(
    ollamaResponse: OllamaNonStreamResponse,
    originalParams: MessageCreateParamsBase,
  ): Anthropic.Message {
    return {
      id: `ollama-${Date.now()}`,
      type: 'message',
      role: 'assistant',
      content: [
        {
          type: 'text',
          text: ollamaResponse.message.content,
          citations: [],
        },
      ],
      model: originalParams.model,
      stop_reason: 'end_turn',
      stop_sequence: null,
      usage: {
        input_tokens: 0, // Ollama doesn't provide token counts
        output_tokens: 0,
        cache_creation_input_tokens: 0,
        cache_read_input_tokens: 0,
      },
    }
  }
}
