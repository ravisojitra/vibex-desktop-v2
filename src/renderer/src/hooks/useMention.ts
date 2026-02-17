import { useState, useCallback, RefObject } from 'react'
import { MENTION_TO_SUBAGENT, type SubagentInfo } from '@shared/subagents'

interface MentionState {
  isActive: boolean
  query: string
  startIndex: number
  position: { top: number; left: number }
}

interface UseMentionOptions {
  textareaRef: RefObject<HTMLTextAreaElement | null>
  value: string
  onChange: (value: string) => void
}

export function useMention({ textareaRef, value, onChange }: UseMentionOptions) {
  const [mentionState, setMentionState] = useState<MentionState>({
    isActive: false,
    query: '',
    startIndex: -1,
    position: { top: 0, left: 0 }
  })

  // Calculate dropdown position (show above the textarea)
  const getDropdownPosition = useCallback(() => {
    const textarea = textareaRef.current
    if (!textarea) return { top: 0, left: 0 }

    // Position above the textarea input area
    return {
      top: 8, // offset from bottom of input container
      left: 0
    }
  }, [textareaRef])

  // Handle input changes - detect "@" trigger
  const handleInput = useCallback(
    (newValue: string, cursorPosition: number) => {
      const textBeforeCursor = newValue.substring(0, cursorPosition)

      // Find the last "@" before cursor
      const lastAtIndex = textBeforeCursor.lastIndexOf('@')

      if (lastAtIndex !== -1) {
        const textAfterAt = textBeforeCursor.substring(lastAtIndex + 1)

        // Check if there's a space after the @ (mention completed or cancelled)
        if (textAfterAt.includes(' ')) {
          setMentionState((s) => ({ ...s, isActive: false }))
          return
        }

        // Check if @ is at start or preceded by whitespace (valid mention start)
        const charBeforeAt = lastAtIndex > 0 ? newValue[lastAtIndex - 1] : ' '
        if (charBeforeAt === ' ' || charBeforeAt === '\n' || lastAtIndex === 0) {
          setMentionState({
            isActive: true,
            query: textAfterAt,
            startIndex: lastAtIndex,
            position: getDropdownPosition()
          })
          return
        }
      }

      setMentionState((s) => ({ ...s, isActive: false }))
    },
    [getDropdownPosition]
  )

  // Handle mention selection from autocomplete
  const handleSelectMention = useCallback(
    (agent: SubagentInfo) => {
      const textarea = textareaRef.current
      if (!textarea) return

      const { startIndex } = mentionState
      const beforeMention = value.substring(0, startIndex)
      const afterCursor = value.substring(textarea.selectionStart)

      // Replace @query with the full mention + space
      const newValue = beforeMention + agent.mention + ' ' + afterCursor.trimStart()
      onChange(newValue)

      // Close autocomplete
      setMentionState((s) => ({ ...s, isActive: false }))

      // Focus and set cursor position after mention
      setTimeout(() => {
        textarea.focus()
        const newCursorPos = startIndex + agent.mention.length + 1
        textarea.setSelectionRange(newCursorPos, newCursorPos)
      }, 0)
    },
    [textareaRef, value, onChange, mentionState]
  )

  // Close autocomplete
  const closeMention = useCallback(() => {
    setMentionState((s) => ({ ...s, isActive: false }))
  }, [])

  return {
    mentionState,
    handleInput,
    handleSelectMention,
    closeMention
  }
}

/**
 * Extract mentions from text and return clean text + mentioned agent IDs
 */
export function extractMentions(text: string): { cleanText: string; mentions: string[] } {
  // Match all valid mentions
  const mentionRegex = /@(backend|designer|growth|debugger|security)\b/gi
  const mentions: string[] = []

  let match
  while ((match = mentionRegex.exec(text)) !== null) {
    const mentionText = '@' + match[1].toLowerCase()
    const subagentId = MENTION_TO_SUBAGENT[mentionText]
    if (subagentId && !mentions.includes(subagentId)) {
      mentions.push(subagentId)
    }
  }

  // Remove mentions from text, clean up extra spaces
  const cleanText = text
    .replace(mentionRegex, '')
    .replace(/\s+/g, ' ')
    .trim()

  return { cleanText, mentions }
}
