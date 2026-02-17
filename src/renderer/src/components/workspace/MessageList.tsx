import { memo, useMemo } from 'react'
import { motion, AnimatePresence } from 'framer-motion'
import { UserIcon, Sparkles } from '@hugeicons/core-free-icons'
import { HugeiconsIcon } from '@hugeicons/react'
import type { Message } from './../../../../preload/index.d'
import ReactMarkdown from 'react-markdown'
import { ToolCallDisplay, parseToolMetadata } from './ToolCallDisplay'

interface MessageListProps {
  messages: Message[]
  streamingText: string
  currentToolCall: { name: string; input: unknown } | null
  workingDirectory?: string
}

// Group consecutive non-user messages into turns
interface MessageGroup {
  type: 'user' | 'turn'
  messages: Message[]
}

function groupMessagesIntoTurns(messages: Message[]): MessageGroup[] {
  const groups: MessageGroup[] = []
  let currentTurn: Message[] = []

  const flushTurn = () => {
    if (currentTurn.length > 0) {
      groups.push({ type: 'turn', messages: currentTurn })
      currentTurn = []
    }
  }

  for (const message of messages) {
    if (message.role === 'user') {
      flushTurn()
      groups.push({ type: 'user', messages: [message] })
    } else {
      currentTurn.push(message)
    }
  }

  flushTurn()
  return groups
}

export function MessageList({ messages, streamingText, currentToolCall, workingDirectory }: MessageListProps) {
  const messageGroups = useMemo(() => groupMessagesIntoTurns(messages), [messages])
  const hasRunningToolMessage = useMemo(() => {
    return messages.some((m) => {
      if (m.role !== 'tool') return false
      const metadata = parseToolMetadata(m.toolCalls)
      return metadata?.status === 'running'
    })
  }, [messages])
  return (
    <div className="space-y-4">
      <AnimatePresence mode="popLayout">
        {messageGroups.map((group, idx) => {
          const key = group.messages[0]?.id || `group-${idx}`

          if (group.type === 'user') {
            return <UserMessage key={key} message={group.messages[0]} />
          }

          // Agent turn (assistant + tools grouped)
          return (
            <AgentTurn
              key={key}
              messages={group.messages}
              workingDirectory={workingDirectory}
            />
          )
        })}
      </AnimatePresence>

      {/* Streaming content with current tool */}
      {(streamingText || (currentToolCall && !hasRunningToolMessage)) && (
        <motion.div
          initial={{ opacity: 0, y: 8 }}
          animate={{ opacity: 1, y: 0 }}
          className="flex gap-3"
        >
          <div className="flex size-7 shrink-0 items-center justify-center rounded-full bg-primary/10">
            <HugeiconsIcon icon={Sparkles} className="size-4 text-primary" />
          </div>
          <div className="min-w-0 flex-1 space-y-2">
            {streamingText && (
              <div>
                <div className="prose prose-sm max-w-none">
                  <ReactMarkdown>{streamingText}</ReactMarkdown>
                </div>
                <span className="inline-block w-1 h-4 bg-primary/70 animate-pulse" />
              </div>
            )}
            {currentToolCall && !streamingText && !hasRunningToolMessage && (
              <ToolCallDisplay
                toolName={currentToolCall.name}
                toolInput={(currentToolCall.input ?? undefined) as Record<string, unknown> | undefined}
                isComplete={false}
                workingDirectory={workingDirectory}
              />
            )}
          </div>
        </motion.div>
      )}
    </div>
  )
}

// User message component
const UserMessage = memo(function UserMessage({ message }: { message: Message }) {
  return (
    <motion.div
      initial={{ opacity: 0, x: 20 }}
      animate={{ opacity: 1, x: 0 }}
      className="flex justify-end"
    >
      <div className="flex gap-3 flex-row-reverse max-w-[80%]">
        <div className="flex size-7 shrink-0 items-center justify-center rounded-full bg-accent">
          <HugeiconsIcon icon={UserIcon} className="size-4 text-accent-foreground" />
        </div>
        <div className="rounded-lg bg-accent text-accent-foreground px-3 py-2">
          <p className="text-sm whitespace-pre-wrap">{message.content}</p>
        </div>
      </div>
    </motion.div>
  )
})

// Agent turn component - groups assistant activity
interface AgentTurnProps {
  messages: Message[]
  workingDirectory?: string
}

const AgentTurn = memo(function AgentTurn({ messages, workingDirectory }: AgentTurnProps) {
  // If only one simple assistant message, render simply
  if (messages.length === 1 && messages[0].role === 'assistant') {
    return (
      <motion.div
        initial={{ opacity: 0, y: 8 }}
        animate={{ opacity: 1, y: 0 }}
        className="flex gap-3"
      >
        <div className="flex size-7 shrink-0 items-center justify-center rounded-full bg-primary/10">
          <HugeiconsIcon icon={Sparkles} className="size-4 text-primary" />
        </div>
        <div className="min-w-0 flex-1">
          <div className="prose prose-sm max-w-none">
            <ReactMarkdown>{messages[0].content}</ReactMarkdown>
          </div>
        </div>
      </motion.div>
    )
  }

  return (
    <motion.div
      initial={{ opacity: 0, y: 8 }}
      animate={{ opacity: 1, y: 0 }}
      className="flex gap-3"
    >
      <div className="flex size-7 shrink-0 items-center justify-center rounded-full bg-primary/10">
        <HugeiconsIcon icon={Sparkles} className="size-4 text-primary" />
      </div>
      <div className="min-w-0 flex-1 space-y-2">
        {/* Render messages in order */}
        {messages.map((message, idx) => {
          if (message.role === 'tool') {
            const metadata = parseToolMetadata(message.toolCalls)
            if (metadata) {
              return (
                <ToolCallDisplay
                  key={message.id || `tool-${idx}`}
                  toolName={metadata.toolName}
                  toolInput={metadata.toolInput}
                  isComplete={metadata.status !== 'running'}
                  workingDirectory={workingDirectory}
                />
              )
            }
            // Fallback for tool messages without metadata
            return (
              <div
                key={message.id || `tool-${idx}`}
                className="rounded-md bg-muted/30 px-3 py-1.5 text-xs text-muted-foreground"
              >
                {message.content}
              </div>
            )
          }

          // Assistant message
          return (
            <div
              key={message.id || `assistant-${idx}`}
            >
              <div className="prose prose-sm max-w-none">
                <ReactMarkdown>{message.content}</ReactMarkdown>
              </div>
            </div>
          )
        })}
      </div>
    </motion.div>
  )
})
