import { useRef, useEffect, useCallback } from 'react'
import { ScrollArea } from '@renderer/components/ui/scroll-area'
import { MessageList } from './MessageList'
import { AskUserQuestion } from './AskUserQuestion'
import { PromptInputBox, type AgentProvider } from '../shared/chat-input'
import type { Message, QuestionData, ImageAttachment } from './../../../../preload/index.d'

/**
 * Convert a File to base64 string (without data URL prefix)
 */
const fileToBase64 = (file: File): Promise<string> => {
  return new Promise((resolve, reject) => {
    const reader = new FileReader()
    reader.onload = () => {
      const result = reader.result as string
      // Remove the data URL prefix (e.g., "data:image/png;base64,")
      const base64 = result.split(',')[1]
      resolve(base64)
    }
    reader.onerror = reject
    reader.readAsDataURL(file)
  })
}

const SCROLL_THRESHOLD = 100 // pixels from bottom to consider "at bottom"

interface ChatPanelProps {
  messages: Message[]
  streamingText: string
  status: 'idle' | 'working' | 'asking' | 'error'
  currentToolCall: { name: string; input: unknown } | null
  currentQuestion: QuestionData | null
  workingDirectory?: string
  onSendMessage: (content: string, images?: ImageAttachment[], targetAgent?: string) => void
  onAnswer: (answers: Record<string, string>) => void
  onAbort: () => void
}

export function ChatPanel({
  messages,
  streamingText,
  status,
  currentToolCall,
  currentQuestion,
  workingDirectory,
  onSendMessage,
  onAnswer,
  onAbort
}: ChatPanelProps) {
  const scrollRef = useRef<HTMLDivElement>(null)
  const isUserScrolledUp = useRef(false)

  const isWorking = status === 'working'

  // Check if user is near the bottom
  const isNearBottom = useCallback(() => {
    const viewport = scrollRef.current
    if (!viewport) return true
    const { scrollTop, scrollHeight, clientHeight } = viewport
    return scrollHeight - scrollTop - clientHeight <= SCROLL_THRESHOLD
  }, [])

  // Handle scroll events to detect manual scrolling
  const handleScroll = useCallback(() => {
    isUserScrolledUp.current = !isNearBottom()
  }, [isNearBottom])

  // Auto-scroll to bottom only if user hasn't scrolled up
  useEffect(() => {
    if (scrollRef.current && !isUserScrolledUp.current) {
      scrollRef.current.scrollTop = scrollRef.current.scrollHeight
    }
  }, [messages, streamingText])

  // Reset scroll state when user sends a new message
  useEffect(() => {
    if (messages.length > 0) {
      const lastMessage = messages[messages.length - 1]
      if (lastMessage.role === 'user') {
        isUserScrolledUp.current = false
        if (scrollRef.current) {
          scrollRef.current.scrollTop = scrollRef.current.scrollHeight
        }
      }
    }
  }, [messages])

  const handleSend = useCallback(
    async (message: string, _provider: AgentProvider, files?: File[]) => {
      if (message.trim() || (files && files.length > 0)) {
        let images: ImageAttachment[] | undefined

        // Convert files to base64 ImageAttachment array
        if (files && files.length > 0) {
          images = await Promise.all(
            files.map(async (file) => ({
              data: await fileToBase64(file),
              mediaType: file.type,
              name: file.name
            }))
          )
        }

        onSendMessage(message.trim(), images)
      }
    },
    [onSendMessage]
  )

  return (
    <div className="flex h-full flex-col">
      {/* Messages */}
      <ScrollArea className="flex-1 p-4" viewportRef={scrollRef} onScroll={handleScroll}>
        <MessageList
          messages={messages}
          streamingText={streamingText}
          currentToolCall={currentToolCall}
          workingDirectory={workingDirectory}
        />

        {/* Question UI */}
        {currentQuestion && status === 'asking' && (
          <div className="mt-4">
            <AskUserQuestion questionData={currentQuestion} onAnswer={onAnswer} />
          </div>
        )}
      </ScrollArea>

      {/* Input */}
      <div className="shrink-0 border-t border-border/50 p-4">
        <PromptInputBox
          variant="simple"
          placeholder="Type a message..."
          isLoading={isWorking}
          onSend={handleSend}
          onStop={onAbort}
        />
      </div>
    </div>
  )
}
