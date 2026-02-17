// Tool call display - minimal design with expandable details
// Icon | Action | Target pill | Chevron

import { useState } from 'react'
import { motion, AnimatePresence } from 'framer-motion'
import {
  File01Icon,
  CommandIcon,
  Search01Icon,
  Folder02Icon,
  Edit02Icon,
  Globe02Icon,
  AiCloud02Icon,
  CheckListIcon,
  ArrowDown01Icon,
  CodeIcon,
  Loading03Icon,
  PaintBoardIcon,
} from '@hugeicons/core-free-icons'
import { HugeiconsIcon } from '@hugeicons/react'
import type { IconSvgElement } from '@hugeicons/react'
import { cn } from '@renderer/lib/utils'

interface ToolCallDisplayProps {
  toolName: string
  toolInput?: Record<string, unknown>
  isComplete?: boolean
  className?: string
  workingDirectory?: string
}

interface ToolConfig {
  icon: IconSvgElement
  action: string
  inProgressAction: string
  getTarget: (input?: Record<string, unknown>, workingDir?: string) => string | null
}

const toolConfigs: Record<string, ToolConfig> = {
  Read: {
    icon: File01Icon,
    action: 'Read',
    inProgressAction: 'Reading',
    getTarget: (input, wd) => getFilename(input?.file_path, wd)
  },
  Write: {
    icon: File01Icon,
    action: 'Created',
    inProgressAction: 'Writing',
    getTarget: (input, wd) => getFilename(input?.file_path, wd)
  },
  Edit: {
    icon: Edit02Icon,
    action: 'Edited',
    inProgressAction: 'Editing',
    getTarget: (input, wd) => getFilename(input?.file_path, wd)
  },
  MultiEdit: {
    icon: Edit02Icon,
    action: 'Edited',
    inProgressAction: 'Editing',
    getTarget: (input, wd) => getFilename(input?.file_path, wd)
  },
  Glob: {
    icon: Folder02Icon,
    action: 'Found files',
    inProgressAction: 'Finding files',
    getTarget: (input) => input?.pattern as string | null
  },
  Grep: {
    icon: Search01Icon,
    action: 'Searched',
    inProgressAction: 'Searching',
    getTarget: (input) => input?.pattern as string | null
  },
  Bash: {
    icon: CommandIcon,
    action: 'Ran',
    inProgressAction: 'Running',
    getTarget: (input) => truncate(input?.command as string, 40)
  },
  WebSearch: {
    icon: Globe02Icon,
    action: 'Searched',
    inProgressAction: 'Searching',
    getTarget: (input) => truncate(input?.query as string, 40)
  },
  WebFetch: {
    icon: Globe02Icon,
    action: 'Fetched',
    inProgressAction: 'Fetching',
    getTarget: (input) => getDomain(input?.url as string)
  },
  Task: {
    icon: AiCloud02Icon,
    action: 'Ran agent',
    inProgressAction: 'Running agent',
    getTarget: (input) => input?.subagent_type as string | null
  },
  TodoWrite: {
    icon: CheckListIcon,
    action: 'Updated todos',
    inProgressAction: 'Updating todos',
    getTarget: (input) => {
      const todos = input?.todos as unknown[]
      return todos ? `${todos.length} items` : null
    }
  }
}

const defaultConfig: ToolConfig = {
  icon: CodeIcon,
  action: 'Used',
  inProgressAction: 'Using',
  getTarget: () => null
}

function getFilename(path: unknown, workingDirectory?: string): string | null {
  if (typeof path !== 'string') return null

  // If we have a working directory, compute relative path
  if (workingDirectory && path.startsWith(workingDirectory)) {
    const relativePath = path.slice(workingDirectory.length)
    return relativePath.startsWith('/') ? relativePath.slice(1) : relativePath
  }

  // Fallback to just the filename
  const parts = path.split('/')
  return parts[parts.length - 1] || null
}

function getDomain(url: unknown): string | null {
  if (typeof url !== 'string') return null
  try {
    return new URL(url).hostname.replace('www.', '')
  } catch {
    return null
  }
}

function truncate(str: unknown, max: number): string | null {
  if (typeof str !== 'string') return null
  return str.length > max ? str.slice(0, max) + '...' : str
}

// Check if a tool has expandable content to show
function hasExpandableDetails(toolName: string, input?: Record<string, unknown>): boolean {
  if (!input) return false

  switch (toolName) {
    case 'Read':
      return input.offset != null || input.limit != null
    case 'Write':
      return !!input.content
    case 'Edit':
      return !!input.old_string || !!input.new_string
    case 'MultiEdit':
      return Array.isArray(input.edits) && input.edits.length > 0
    case 'Bash':
      return (String(input.command ?? '')).length > 40 || !!input.description
    case 'Grep':
      return input.path != null || input.glob != null
    case 'Glob':
      return input.path != null
    case 'WebSearch':
      return false
    case 'WebFetch':
      return input.prompt != null
    case 'Task':
      return input.description != null
    case 'TodoWrite':
      return Array.isArray(input.todos) && input.todos.length > 0
    case 'mcp__vibex-tools__get_design_inspiration':
      return false
    default:
      return Object.keys(input).length > 0
  }
}

export function ToolCallDisplay({
  toolName,
  toolInput,
  isComplete,
  className,
  workingDirectory
}: ToolCallDisplayProps): React.JSX.Element {
  const [isExpanded, setIsExpanded] = useState(false)
  const complete = isComplete ?? true

  // For AskUserQuestion: show loading state while streaming, hide when questions are available (form takes over)
  if (toolName === 'AskUserQuestion') {
    // Hide loader once questions are available or tool is complete
    if (complete || toolInput?.questions) return <></>
    // Show preparing state while tool input is being streamed
    return (
      <div className={cn('group overflow-hidden min-w-0', className)}>
        <div className="flex items-center gap-3 py-1.5 text-sm min-w-0">
          <HugeiconsIcon
            icon={Loading03Icon}
            className="size-4 shrink-0 text-muted-foreground animate-spin"
          />
          <span className="text-muted-foreground shrink-0">Preparing questions</span>
        </div>
      </div>
    )
  }

  // Special handling for GetDesignInspiration - show loading/complete state
  if (toolName === 'mcp__vibex-tools__get_design_inspiration') {
    return (
      <div className={cn('group overflow-hidden min-w-0', className)}>
        <div className="flex items-center gap-3 py-1.5 text-sm min-w-0">
          <HugeiconsIcon
            icon={complete ? PaintBoardIcon : Loading03Icon}
            className={cn(
              'size-4 shrink-0 text-muted-foreground',
              complete ? '' : ' animate-spin'
            )}
          />
          <span className="text-muted-foreground shrink-0">
            {complete ? 'Found design inspiration' : 'Getting design inspiration'}
          </span>
        </div>
      </div>
    )
  }

  const config = toolConfigs[toolName] || { ...defaultConfig, action: toolName, inProgressAction: toolName }
  const actionLabel = complete ? config.action : config.inProgressAction
  const icon = complete ? config.icon : Loading03Icon
  const target = config.getTarget(toolInput, workingDirectory)
  const hasExpandableContent = hasExpandableDetails(toolName, toolInput)

  return (
    <div className={cn('group overflow-hidden min-w-0', className)}>
      {/* Main row */}
      <div
        className={cn(
          'flex items-center gap-3 py-1.5 text-sm min-w-0',
          hasExpandableContent && 'cursor-pointer'
        )}
        onClick={() => hasExpandableContent && setIsExpanded(!isExpanded)}
      >
        {/* Icon */}
        <HugeiconsIcon
          icon={icon}
          className={cn(
            'size-4 shrink-0',
            complete ? 'text-muted-foreground/60' : 'text-muted-foreground animate-spin'
          )}
        />

        {/* Action */}
        <span className="text-muted-foreground shrink-0">{actionLabel}</span>

        {/* Target pill */}
        {target && (
          <span className="rounded bg-muted/50 px-2 py-0.5 text-xs font-medium text-foreground/80 truncate min-w-0 max-w-[50%]">
            {target}
          </span>
        )}

        {/* Spacer */}
        <div className="flex-1 min-w-0" />

        {/* Chevron */}
        {hasExpandableContent && (
          <HugeiconsIcon
            icon={ArrowDown01Icon}
            className={cn(
              'size-4 text-muted-foreground/40 transition-transform shrink-0',
              isExpanded && 'rotate-180'
            )}
          />
        )}
      </div>

      {/* Expanded content */}
      <AnimatePresence>
        {isExpanded && hasExpandableContent && (
          <motion.div
            initial={{ height: 0, opacity: 0 }}
            animate={{ height: 'auto', opacity: 1 }}
            exit={{ height: 0, opacity: 0 }}
            transition={{ duration: 0.15 }}
            className="overflow-hidden"
          >
            <div className="pb-2 pl-7 overflow-hidden">
              <ExpandedDetails toolName={toolName} input={toolInput} workingDirectory={workingDirectory} />
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  )
}

// Git-like unified diff viewer
function DiffView({ oldString, newString }: { oldString: string; newString: string }): React.JSX.Element {
  const oldLines = oldString.split('\n')
  const newLines = newString.split('\n')

  // Simple diff: show removed lines then added lines (like git diff)
  const maxLines = 20
  const truncatedOld = oldLines.length > maxLines
  const truncatedNew = newLines.length > maxLines
  const displayOldLines = truncatedOld ? oldLines.slice(0, maxLines) : oldLines
  const displayNewLines = truncatedNew ? newLines.slice(0, maxLines) : newLines

  return (
    <div className="rounded border border-border/50 overflow-hidden font-mono text-xs">
      {/* Removed lines */}
      {displayOldLines.map((line, i) => (
        <div
          key={`old-${i}`}
          className="flex bg-red-500/10 border-l-2 border-red-500/50"
        >
          <span className="w-8 shrink-0 text-right pr-2 text-muted-foreground/40 select-none border-r border-border/30 bg-red-500/5">
            {i + 1}
          </span>
          <span className="w-5 shrink-0 text-center text-red-400/70 select-none">−</span>
          <span className="flex-1 text-red-400/90 whitespace-pre-wrap break-all pr-2">
            {line || ' '}
          </span>
        </div>
      ))}
      {truncatedOld && (
        <div className="flex bg-red-500/5 text-muted-foreground/50 text-center py-0.5 justify-center">
          ... {oldLines.length - maxLines} more lines removed
        </div>
      )}

      {/* Added lines */}
      {displayNewLines.map((line, i) => (
        <div
          key={`new-${i}`}
          className="flex bg-green-500/10 border-l-2 border-green-500/50"
        >
          <span className="w-8 shrink-0 text-right pr-2 text-muted-foreground/40 select-none border-r border-border/30 bg-green-500/5">
            {i + 1}
          </span>
          <span className="w-5 shrink-0 text-center text-green-400/70 select-none">+</span>
          <span className="flex-1 text-green-400/90 whitespace-pre-wrap break-all pr-2">
            {line || ' '}
          </span>
        </div>
      ))}
      {truncatedNew && (
        <div className="flex bg-green-500/5 text-muted-foreground/50 text-center py-0.5 justify-center">
          ... {newLines.length - maxLines} more lines added
        </div>
      )}
    </div>
  )
}

function ExpandedDetails({
  toolName,
  input,
  workingDirectory
}: {
  toolName: string
  input?: Record<string, unknown>
  workingDirectory?: string
}): React.JSX.Element | null {
  if (!input) return null

  // Helper to get relative path
  const getRelativePath = (absolutePath: string): string => {
    if (workingDirectory && absolutePath.startsWith(workingDirectory)) {
      const rel = absolutePath.slice(workingDirectory.length)
      return rel.startsWith('/') ? rel.slice(1) : rel
    }
    return absolutePath
  }

  const renderRow = (label: string, value: string | null | undefined, mono = false) => {
    if (!value) return null
    return (
      <div className="flex gap-2 text-xs py-0.5 min-w-0 overflow-hidden">
        <span className="text-muted-foreground/60 w-16 shrink-0">{label}</span>
        <span className={cn('text-foreground/70 truncate min-w-0', mono && 'font-mono')}>{value}</span>
      </div>
    )
  }

  const renderCode = (label: string, value: string | null | undefined, variant?: 'destructive' | 'success') => {
    if (!value) return null
    return (
      <div className="py-1 overflow-hidden">
        <span className="text-xs text-muted-foreground/60">{label}</span>
        <pre className={cn(
          'mt-1 text-xs font-mono p-2 rounded max-h-24 overflow-auto whitespace-pre-wrap break-all',
          variant === 'destructive' && 'bg-red-500/5 text-red-400/80',
          variant === 'success' && 'bg-green-500/5 text-green-400/80',
          !variant && 'bg-muted/30 text-foreground/70'
        )}>
          {value.length > 300 ? value.slice(0, 300) + '...' : value}
        </pre>
      </div>
    )
  }

  switch (toolName) {
    case 'Read': {
      if (input?.offset == null && input?.limit == null) return null
      return (
        <div className="space-y-1">
          {input?.offset != null ? renderRow('From', `Line ${String(input.offset)}`) : null}
          {input?.limit != null ? renderRow('Lines', String(input.limit)) : null}
        </div>
      )
    }

    case 'Write':
      return renderCode('Content', String(input.content ?? ''))

    case 'Edit':
      return (
        <DiffView
          oldString={String(input.old_string ?? '')}
          newString={String(input.new_string ?? '')}
        />
      )

    case 'MultiEdit':
      if (!Array.isArray(input.edits) || input.edits.length === 0) return null
      return (
        <div className="space-y-3">
          {(input.edits as Array<{ old_string?: string; new_string?: string }>).slice(0, 3).map((edit, i) => (
            <div key={i} className="space-y-1">
              <span className="text-xs text-muted-foreground/60 block mb-1">Change {i + 1}</span>
              <DiffView
                oldString={String(edit.old_string ?? '')}
                newString={String(edit.new_string ?? '')}
              />
            </div>
          ))}
          {input.edits.length > 3 && (
            <span className="text-xs text-muted-foreground/50">+{input.edits.length - 3} more changes</span>
          )}
        </div>
      )

    case 'Bash': {
      const cmd = String(input.command ?? '')
      if (cmd.length <= 40 && !input.description) return null
      return (
        <div className="space-y-1">
          {cmd.length > 40 ? renderCode('Command', cmd) : null}
          {input.description != null ? renderRow('Description', String(input.description)) : null}
        </div>
      )
    }

    case 'Grep':
      if (input.path == null && input.glob == null) return null
      return (
        <div className="space-y-0.5">
          {input.path != null ? renderRow('In', getRelativePath(String(input.path)), true) : null}
          {input.glob != null ? renderRow('Files', String(input.glob)) : null}
        </div>
      )

    case 'Glob':
      if (input.path == null) return null
      return renderRow('In', getRelativePath(String(input.path)), true)

    case 'WebFetch':
      if (input.prompt == null) return null
      return renderRow('Prompt', String(input.prompt))

    case 'Task':
      if (input.description == null) return null
      return (
        <div className="text-xs text-foreground/60">
          {String(input.description)}
        </div>
      )

    case 'TodoWrite':
      if (!Array.isArray(input.todos) || input.todos.length === 0) return null
      return (
        <div className="space-y-1">
          {(input.todos as Array<{ content?: string; status?: string }>).map((todo, i) => (
            <div key={i} className="flex items-start gap-2 text-xs">
              <span className={cn(
                'mt-0.5',
                todo.status === 'completed' && 'text-green-500',
                todo.status === 'in_progress' && 'text-blue-500',
                todo.status === 'pending' && 'text-muted-foreground/50'
              )}>
                {todo.status === 'completed' ? '✓' : todo.status === 'in_progress' ? '→' : '○'}
              </span>
              <span className={cn(
                'text-foreground/70',
                todo.status === 'completed' && 'line-through text-muted-foreground/50'
              )}>
                {todo.content}
              </span>
            </div>
          ))}
        </div>
      )

    default:
      // Unknown tools - show JSON
      const keys = Object.keys(input)
      if (keys.length === 0) return null
      return (
        <pre className="text-xs font-mono text-foreground/50 p-2 bg-muted/20 rounded max-h-32 overflow-auto whitespace-pre-wrap break-all">
          {JSON.stringify(input, null, 2)}
        </pre>
      )
  }
}

// Helper to parse tool metadata from message
export function parseToolMetadata(toolCalls: string | null): {
  toolName: string
  toolInput: Record<string, unknown>
  toolId?: string
  status?: 'running' | 'complete' | 'error'
  output?: unknown
  toolUseResult?: unknown
  isError?: boolean
} | null {
  if (!toolCalls) return null
  try {
    return JSON.parse(toolCalls)
  } catch {
    return null
  }
}
