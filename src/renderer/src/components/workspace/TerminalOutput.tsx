// Terminal output - collapsible panel showing dev server logs and browser console

import { useRef, useEffect, useState } from 'react'
import {
  ArrowUp01Icon,
  Delete02Icon,
  CommandIcon,
  BrowserIcon
} from '@hugeicons/core-free-icons'
import { HugeiconsIcon } from '@hugeicons/react'
import Ansi from 'ansi-to-react'
import { ScrollArea } from '@renderer/components/ui/scroll-area'
import { cn } from '@renderer/lib/utils'

export interface ConsoleLine {
  id: string
  level: 'log' | 'warn' | 'error' | 'debug' | 'info'
  text: string
  timestamp: number
  source?: string
  line?: number
}

interface TerminalOutputProps {
  logs: string[]
  consoleLogs: ConsoleLine[]
  onClear: () => void
  isCollapsed: boolean
  onToggleCollapse: () => void
}

type TabType = 'server' | 'console'

export function TerminalOutput({
  logs,
  consoleLogs,
  onClear,
  isCollapsed,
  onToggleCollapse
}: TerminalOutputProps): React.JSX.Element {
  const scrollRef = useRef<HTMLDivElement>(null)
  const [activeTab, setActiveTab] = useState<TabType>('server')

  // Auto-scroll to bottom when new logs arrive
  useEffect(() => {
    if (scrollRef.current && !isCollapsed) {
      scrollRef.current.scrollTop = scrollRef.current.scrollHeight
    }
  }, [logs, consoleLogs, isCollapsed])

  const errorCount = consoleLogs.filter((l) => l.level === 'error').length
  const warnCount = consoleLogs.filter((l) => l.level === 'warn').length

  return (
    <div
      className={cn(
        'flex flex-col border-t border-border/50 bg-card/30 transition-all duration-200',
        isCollapsed ? 'h-8' : 'h-48'
      )}
    >
      {/* Header */}
      <div className="flex h-8 shrink-0 items-center justify-between border-b border-border/50 px-2">
        <div className="flex items-center gap-1">
          {/* Tabs */}
          <button
            type="button"
            onClick={() => setActiveTab('server')}
            className={cn(
              'flex items-center gap-1.5 rounded px-2 py-1 text-xs transition-colors',
              activeTab === 'server'
                ? 'bg-accent text-accent-foreground'
                : 'text-muted-foreground hover:text-foreground'
            )}
          >
            <HugeiconsIcon icon={CommandIcon} className="size-3" />
            Server
            {logs.length > 0 && (
              <span className="rounded-full bg-muted px-1.5 text-[10px]">
                {logs.length}
              </span>
            )}
          </button>
          <button
            type="button"
            onClick={() => setActiveTab('console')}
            className={cn(
              'flex items-center gap-1.5 rounded px-2 py-1 text-xs transition-colors',
              activeTab === 'console'
                ? 'bg-accent text-accent-foreground'
                : 'text-muted-foreground hover:text-foreground'
            )}
          >
            <HugeiconsIcon icon={BrowserIcon} className="size-3" />
            Console
            {errorCount > 0 && (
              <span className="rounded-full bg-destructive/20 px-1.5 text-[10px] text-destructive">
                {errorCount}
              </span>
            )}
            {warnCount > 0 && errorCount === 0 && (
              <span className="rounded-full bg-warning/20 px-1.5 text-[10px] text-warning">
                {warnCount}
              </span>
            )}
          </button>
        </div>

        <div className="flex items-center gap-0.5">
          {/* Clear button */}
          <button
            type="button"
            onClick={onClear}
            className="flex size-6 items-center justify-center rounded text-muted-foreground hover:bg-accent hover:text-foreground transition-colors"
            title="Clear"
          >
            <HugeiconsIcon icon={Delete02Icon} className="size-3" />
          </button>
          {/* Collapse toggle */}
          <button
            type="button"
            onClick={onToggleCollapse}
            className="flex size-6 items-center justify-center rounded text-muted-foreground hover:bg-accent hover:text-foreground transition-colors"
            title={isCollapsed ? 'Expand' : 'Collapse'}
          >
            <HugeiconsIcon
              icon={ArrowUp01Icon}
              className={cn(
                'size-3 transition-transform',
                isCollapsed && 'rotate-180'
              )}
            />
          </button>
        </div>
      </div>

      {/* Content */}
      {!isCollapsed && (
        <ScrollArea className="flex-1" ref={scrollRef}>
          <div className="p-2 font-mono text-xs">
            {activeTab === 'server' ? (
              logs.length === 0 ? (
                <div className="flex h-full items-center justify-center py-8 text-muted-foreground/50">
                  No server output yet
                </div>
              ) : (
                logs.map((log, idx) => (
                  <div
                    key={`log-${idx}`}
                    className="whitespace-pre-wrap break-all py-0.5 text-foreground/70 leading-relaxed"
                  >
                    <Ansi>{log}</Ansi>
                  </div>
                ))
              )
            ) : consoleLogs.length === 0 ? (
              <div className="flex h-full items-center justify-center py-8 text-muted-foreground/50">
                No console messages yet
              </div>
            ) : (
              consoleLogs.map((line) => (
                <div
                  key={line.id}
                  className={cn(
                    'flex items-start gap-2 py-0.5 leading-relaxed',
                    line.level === 'error' && 'text-red-400',
                    line.level === 'warn' && 'text-yellow-400',
                    line.level === 'debug' && 'text-muted-foreground/50',
                    line.level === 'info' && 'text-blue-400',
                    line.level === 'log' && 'text-foreground/70'
                  )}
                >
                  <span className="shrink-0 text-muted-foreground/40 w-12">
                    {new Date(line.timestamp).toLocaleTimeString('en-US', {
                      hour12: false,
                      hour: '2-digit',
                      minute: '2-digit',
                      second: '2-digit'
                    })}
                  </span>
                  <span className="whitespace-pre-wrap break-all flex-1">
                    {line.text}
                  </span>
                </div>
              ))
            )}
          </div>
        </ScrollArea>
      )}
    </div>
  )
}
