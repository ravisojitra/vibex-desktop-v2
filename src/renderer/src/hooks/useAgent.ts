import { useState, useEffect, useCallback, useRef } from 'react'
import type { AnalysisResult, AgentEvent, ActiveSession, RunOptions, QuestionData, Message, ImageAttachment } from './../../../preload/index.d'

interface UseAgentReturn {
  // Analysis
  analyze: (prompt: string) => Promise<AnalysisResult>
  isAnalyzing: boolean

  // Running state for current chat
  status: 'idle' | 'working' | 'asking' | 'error'
  streamingText: string
  currentToolCall: { name: string; input: unknown } | null
  currentQuestion: QuestionData | null

  // Real-time messages from agent events (tool calls, assistant responses)
  agentMessages: Message[]

  // Actions (fire-and-forget, status updates come via events)
  run: (chatId: string, options: RunOptions) => void
  continueChat: (chatId: string, message: string, images?: ImageAttachment[], targetAgent?: string) => void
  answer: (chatId: string, answers: Record<string, string>) => void
  abort: (chatId: string) => void

  // Sessions
  activeSessions: ActiveSession[]
  refreshSessions: () => Promise<void>
  getSessionByProject: (projectId: string) => Promise<ActiveSession | null>
}

export function useAgent(currentChatId: string | null): UseAgentReturn {
  const [isAnalyzing, setIsAnalyzing] = useState(false)
  const [status, setStatus] = useState<'idle' | 'working' | 'asking' | 'error'>('idle')
  const [streamingText, setStreamingText] = useState('')
  const [currentToolCall, setCurrentToolCall] = useState<{ name: string; input: unknown } | null>(null)
  const [currentQuestion, setCurrentQuestion] = useState<QuestionData | null>(null)
  const [activeSessions, setActiveSessions] = useState<ActiveSession[]>([])
  const [agentMessages, setAgentMessages] = useState<Message[]>([])

  // Track which chat we're listening to
  const currentChatIdRef = useRef(currentChatId)
  currentChatIdRef.current = currentChatId

  // Analyze a prompt
  const analyze = useCallback(async (prompt: string): Promise<AnalysisResult> => {
    setIsAnalyzing(true)
    try {
      return await window.api.agent.analyze(prompt)
    } finally {
      setIsAnalyzing(false)
    }
  }, [])

  // Run agent for a chat (fire-and-forget, status updates come via events)
  const run = useCallback((chatId: string, options: RunOptions): void => {
    if (chatId === currentChatIdRef.current) {
      setStatus('working')
      setStreamingText('')
      setCurrentToolCall(null)
    }
    // Don't await - let events handle status updates
    window.api.agent.run(chatId, options).catch((err) => {
      console.error('Agent run failed:', err)
      if (chatId === currentChatIdRef.current) {
        setStatus('error')
      }
    })
  }, [])

  // Continue existing chat (fire-and-forget, status updates come via events)
  const continueChat = useCallback((chatId: string, message: string, images?: ImageAttachment[], targetAgent?: string): void => {
    if (chatId === currentChatIdRef.current) {
      setStatus('working')
      setStreamingText('')
      setCurrentToolCall(null)
    }
    // Don't await - let events handle status updates
    window.api.agent.continue(chatId, message, images, targetAgent).catch((err) => {
      console.error('Agent continue failed:', err)
      if (chatId === currentChatIdRef.current) {
        setStatus('error')
      }
    })
  }, [])

  // Answer a question
  const answer = useCallback((chatId: string, answers: Record<string, string>): void => {
    if (chatId === currentChatIdRef.current) {
      // Format answers for display
      const answerPairs = Object.entries(answers)
        .map(([questionText, answerValue]) => `"${questionText}" = "${answerValue}"`)
        .join(', ')
      const formattedAnswers = `User answered: ${answerPairs}`

      // Add user's answer as a message to agentMessages for immediate display
      // This keeps it in the correct order with streaming messages
      setAgentMessages((prev) => [
        ...prev,
        {
          id: `answer_${Date.now()}`,
          chatId,
          role: 'user' as const,
          content: formattedAnswers,
          toolCalls: null,
          createdAt: Date.now()
        }
      ])

      setStatus('working')
      setCurrentQuestion(null)
    }
    window.api.agent.answer(chatId, answers)
  }, [])

  // Abort running agent
  const abort = useCallback((chatId: string): void => {
    window.api.agent.abort(chatId)
    if (chatId === currentChatIdRef.current) {
      setStatus('idle')
      setCurrentToolCall(null)
    }
  }, [])

  // Refresh active sessions
  const refreshSessions = useCallback(async (): Promise<void> => {
    const sessions = await window.api.agent.getSessions()
    setActiveSessions(sessions)
  }, [])

  // Get session by project
  const getSessionByProject = useCallback(async (projectId: string): Promise<ActiveSession | null> => {
    return window.api.agent.getSessionByProject(projectId)
  }, [])

  // Listen for agent events
  useEffect(() => {
    const cleanup = window.api.agent.onEvent((event: AgentEvent) => {
      // Only process events for the current chat
      if (event.chatId !== currentChatIdRef.current) {
        // But still refresh sessions for any event
        refreshSessions()
        return
      }

      switch (event.type) {
        case 'text': {
          const data = event.data as { text: string; full: string }
          setStreamingText(data.full)
          break
        }
        case 'message_complete': {
          // Complete assistant message - add to messages and clear streaming
          const data = event.data as { id: string; content: string }
          setStreamingText('')
          setAgentMessages(prev => [...prev, {
            id: data.id,
            chatId: currentChatIdRef.current!,
            role: 'assistant' as const,
            content: data.content,
            toolCalls: null,
            createdAt: Date.now()
          }])
          break
        }
        case 'tool_start': {
          const data = event.data as { name: string; input: unknown; toolId: string; messageId?: string }
          setCurrentToolCall({ name: data.name, input: data.input })
          const toolMessageId = data.messageId || `tool_${data.toolId}`
          const incomingToolInput =
            data.input && typeof data.input === 'object' && !Array.isArray(data.input)
              ? (data.input as Record<string, unknown>)
              : {}

          // Upsert tool message (we may receive multiple tool_start events as inputs stream)
          setAgentMessages((prev) => {
            const existingIndex = prev.findIndex((m) => m.id === toolMessageId)
            if (existingIndex >= 0) {
              const existing = prev[existingIndex]
              if (!existing.toolCalls) return prev

              try {
                const metadata = JSON.parse(existing.toolCalls) as Record<string, unknown>
                const existingStatus = metadata.status as string | undefined
                if (existingStatus && existingStatus !== 'running') return prev

                const existingInput =
                  metadata.toolInput && typeof metadata.toolInput === 'object' && !Array.isArray(metadata.toolInput)
                    ? (metadata.toolInput as Record<string, unknown>)
                    : {}

                const mergedToolInput = { ...existingInput, ...incomingToolInput }
                const next = [...prev]
                next[existingIndex] = {
                  ...existing,
                  toolCalls: JSON.stringify({
                    ...metadata,
                    toolName: data.name,
                    toolId: data.toolId,
                    toolInput: mergedToolInput,
                    status: 'running'
                  })
                }
                return next
              } catch {
                return prev
              }
            }

            // Add tool message to show in chat with metadata
            // Use the messageId from the event (matches the ID saved to DB) for deduplication
            return [
              ...prev,
              {
                id: toolMessageId,
                chatId: currentChatIdRef.current!,
                role: 'tool' as const,
                content: `Using ${data.name}`,
                toolCalls: JSON.stringify({
                  toolName: data.name,
                  toolInput: incomingToolInput,
                  toolId: data.toolId,
                  status: 'running'
                }),
                createdAt: Date.now()
              }
            ]
          })
          break
        }
        case 'tool_end': {
          const data = event.data as {
            toolId: string
            name?: string
            messageId?: string
            output?: unknown
            toolUseResult?: unknown
            isError?: boolean
          }
          const toolMessageId = data.messageId || `tool_${data.toolId}`

          setCurrentToolCall(null)
          setAgentMessages((prev) => {
            let found = false
            const next = prev.map((m) => {
              if (m.id !== toolMessageId) return m
              found = true
              if (!m.toolCalls) return m
              try {
                const metadata = JSON.parse(m.toolCalls) as Record<string, unknown>
                return {
                  ...m,
                  toolCalls: JSON.stringify({
                    ...metadata,
                    status: data.isError ? 'error' : 'complete',
                    output: data.output,
                    toolUseResult: data.toolUseResult,
                    isError: data.isError
                  })
                }
              } catch {
                return m
              }
            })

            if (found) return next

            // Safety: if we somehow missed tool_start, still show a completed tool call
            return [
              ...prev,
              {
                id: toolMessageId,
                chatId: currentChatIdRef.current!,
                role: 'tool' as const,
                content: `Using ${data.name ?? 'tool'}`,
                toolCalls: JSON.stringify({
                  toolName: data.name ?? 'tool',
                  toolInput: {},
                  toolId: data.toolId,
                  status: data.isError ? 'error' : 'complete',
                  output: data.output,
                  toolUseResult: data.toolUseResult,
                  isError: data.isError
                }),
                createdAt: Date.now()
              }
            ]
          })
          break
        }
        case 'question': {
          const questionData = event.data as QuestionData
          setCurrentQuestion(questionData)
          setStatus('asking')
          break
        }
        case 'done': {
          setStatus('idle')
          setStreamingText('')
          setCurrentToolCall(null)
          setCurrentQuestion(null)
          setAgentMessages([]) // Clear agent messages - they're now in DB
          refreshSessions()
          break
        }
        case 'error': {
          setStatus('error')
          setStreamingText('')
          setCurrentToolCall(null)
          setCurrentQuestion(null)
          setAgentMessages([]) // Clear agent messages on error
          refreshSessions()
          break
        }
      }
    })

    return cleanup
  }, [refreshSessions])

  // Initial session fetch
  useEffect(() => {
    refreshSessions()
  }, [refreshSessions])

  // Check current chat status on mount/change
  useEffect(() => {
    if (!currentChatId) {
      setStatus('idle')
      setStreamingText('')
      setCurrentToolCall(null)
      setAgentMessages([]) // Clear agent messages when no chat
      return
    }

    // Clear agent messages when switching chats
    setAgentMessages([])

    // Check if the current chat is running
    window.api.agent.isRunning(currentChatId).then((running) => {
      if (running) {
        setStatus('working')
      } else {
        setStatus('idle')
      }
    })
  }, [currentChatId])

  return {
    analyze,
    isAnalyzing,
    status,
    streamingText,
    currentToolCall,
    currentQuestion,
    agentMessages,
    run,
    continueChat,
    answer,
    abort,
    activeSessions,
    refreshSessions,
    getSessionByProject
  }
}
