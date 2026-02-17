import { cn } from '@/lib/utils'
import { getSubagentByMention } from '@shared/subagents'

interface MentionChipProps {
  mention: string
  className?: string
}

export function MentionChip({ mention, className }: MentionChipProps) {
  const agent = getSubagentByMention(mention)
  if (!agent) return <span className={className}>{mention}</span>

  return (
    <span
      className={cn(
        'inline-flex items-center gap-1 px-1.5 py-0.5 rounded-md',
        'bg-primary/10 text-primary text-sm font-medium',
        'border border-primary/20',
        className
      )}
    >
      <span className="text-xs">{agent.icon}</span>
      <span>{agent.mention}</span>
    </span>
  )
}

/**
 * Render text with mentions highlighted as chips
 */
export function renderTextWithMentions(text: string): React.ReactNode[] {
  const mentionRegex = /@(backend|designer|growth|debugger|security)\b/gi
  const parts: React.ReactNode[] = []
  let lastIndex = 0
  let match

  while ((match = mentionRegex.exec(text)) !== null) {
    // Add text before the mention
    if (match.index > lastIndex) {
      parts.push(text.substring(lastIndex, match.index))
    }

    // Add the mention chip
    const mentionText = '@' + match[1].toLowerCase()
    parts.push(<MentionChip key={match.index} mention={mentionText} />)

    lastIndex = match.index + match[0].length
  }

  // Add remaining text
  if (lastIndex < text.length) {
    parts.push(text.substring(lastIndex))
  }

  return parts
}
