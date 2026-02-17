import { useState, useEffect, useRef, useCallback } from 'react'
import { SUBAGENTS, type SubagentInfo } from '@shared/subagents'
import { cn } from '@/lib/utils'

interface MentionAutocompleteProps {
  query: string
  position: { top: number; left: number }
  onSelect: (subagent: SubagentInfo) => void
  onClose: () => void
  visible: boolean
}

export function MentionAutocomplete({
  query,
  position,
  onSelect,
  onClose,
  visible
}: MentionAutocompleteProps) {
  const [selectedIndex, setSelectedIndex] = useState(0)
  const containerRef = useRef<HTMLDivElement>(null)

  // Filter subagents based on query
  const filteredAgents = SUBAGENTS.filter((agent) => {
    const searchText = query.toLowerCase()
    return (
      agent.name.toLowerCase().includes(searchText) ||
      agent.mention.toLowerCase().includes('@' + searchText) ||
      agent.id.toLowerCase().includes(searchText) ||
      agent.description.toLowerCase().includes(searchText)
    )
  })

  // Reset selection when filtered list changes
  useEffect(() => {
    setSelectedIndex(0)
  }, [query])

  // Handle keyboard navigation
  const handleKeyDown = useCallback(
    (e: KeyboardEvent) => {
      if (!visible || filteredAgents.length === 0) return

      switch (e.key) {
        case 'ArrowDown':
          e.preventDefault()
          e.stopPropagation()
          setSelectedIndex((i) => Math.min(i + 1, filteredAgents.length - 1))
          break
        case 'ArrowUp':
          e.preventDefault()
          e.stopPropagation()
          setSelectedIndex((i) => Math.max(i - 1, 0))
          break
        case 'Enter':
        case 'Tab':
          e.preventDefault()
          e.stopPropagation()
          if (filteredAgents[selectedIndex]) {
            onSelect(filteredAgents[selectedIndex])
          }
          break
        case 'Escape':
          e.preventDefault()
          e.stopPropagation()
          onClose()
          break
      }
    },
    [visible, filteredAgents, selectedIndex, onSelect, onClose]
  )

  useEffect(() => {
    if (visible) {
      window.addEventListener('keydown', handleKeyDown, true)
      return () => window.removeEventListener('keydown', handleKeyDown, true)
    }
  }, [visible, handleKeyDown])

  // Scroll selected item into view
  useEffect(() => {
    if (containerRef.current && visible) {
      const selectedEl = containerRef.current.querySelector(`[data-index="${selectedIndex}"]`)
      selectedEl?.scrollIntoView({ block: 'nearest' })
    }
  }, [selectedIndex, visible])

  if (!visible || filteredAgents.length === 0) return null

  return (
    <div
      ref={containerRef}
      className="absolute z-50 w-72 bg-popover border border-border rounded-lg shadow-lg overflow-hidden"
      style={{
        bottom: position.top,
        left: position.left
      }}
    >
      <div className="px-3 py-2 border-b border-border bg-muted/50">
        <span className="text-xs text-muted-foreground font-medium">Tag an agent</span>
      </div>
      <div className="max-h-64 overflow-y-auto">
        {filteredAgents.map((agent, index) => (
          <button
            key={agent.id}
            data-index={index}
            className={cn(
              'w-full px-3 py-2.5 flex items-start gap-3 text-left transition-colors',
              index === selectedIndex ? 'bg-accent' : 'hover:bg-accent/50'
            )}
            onClick={() => onSelect(agent)}
            onMouseEnter={() => setSelectedIndex(index)}
          >
            <span className="text-lg shrink-0">{agent.icon}</span>
            <div className="flex-1 min-w-0">
              <div className="flex items-center gap-2">
                <span className="font-medium text-sm">{agent.name}</span>
                <span className="text-xs text-muted-foreground font-mono">{agent.mention}</span>
              </div>
              <p className="text-xs text-muted-foreground line-clamp-2 mt-0.5">
                {agent.description}
              </p>
            </div>
          </button>
        ))}
      </div>
      <div className="px-3 py-1.5 border-t border-border bg-muted/50">
        <span className="text-[10px] text-muted-foreground">
          <kbd className="px-1 py-0.5 bg-background rounded text-[10px]">↑↓</kbd> navigate
          <span className="mx-2">·</span>
          <kbd className="px-1 py-0.5 bg-background rounded text-[10px]">↵</kbd> select
          <span className="mx-2">·</span>
          <kbd className="px-1 py-0.5 bg-background rounded text-[10px]">esc</kbd> close
        </span>
      </div>
    </div>
  )
}
