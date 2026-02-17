// File tree - sidebar showing project files with refresh and loading states

import { useState, useCallback, memo } from 'react'
import {
  Folder02Icon,
  FileCode,
  FileEditIcon,
  Image03Icon,
  ArrowRight01Icon,
  RefreshIcon,
  Loading03Icon
} from '@hugeicons/core-free-icons'
import { HugeiconsIcon } from '@hugeicons/react'
import { ScrollArea } from '@renderer/components/ui/scroll-area'
import { cn } from '@renderer/lib/utils'
import type { FileNode } from './../../../../preload/index.d'

interface FileTreeProps {
  files: FileNode[]
  loading: boolean
  selectedFile: string | null
  onSelectFile: (path: string) => void
  onRefresh: () => void
}

export function FileTree({
  files,
  loading,
  selectedFile,
  onSelectFile,
  onRefresh
}: FileTreeProps): React.JSX.Element {
  // Show loading state
  if (loading && files.length === 0) {
    return (
      <div className="flex h-full w-full flex-col">
        <FileTreeHeader onRefresh={onRefresh} isRefreshing={loading} />
        <div className="flex flex-1 items-center justify-center">
          <div className="flex items-center gap-2 text-xs text-muted-foreground">
            <HugeiconsIcon icon={Loading03Icon} className="size-4 animate-spin" />
            <span>Loading files...</span>
          </div>
        </div>
      </div>
    )
  }

  // Show empty state
  if (files.length === 0) {
    return (
      <div className="flex h-full w-full flex-col">
        <FileTreeHeader onRefresh={onRefresh} isRefreshing={loading} />
        <div className="flex flex-1 flex-col items-center justify-center gap-2 p-4">
          <HugeiconsIcon
            icon={Folder02Icon}
            className="size-8 text-muted-foreground/50"
          />
          <p className="text-xs text-muted-foreground text-center">
            No files found
          </p>
        </div>
      </div>
    )
  }

  return (
    <div className="flex h-full w-full flex-col overflow-hidden border-r border-border/50">
      <FileTreeHeader onRefresh={onRefresh} isRefreshing={loading} />
      <ScrollArea className="flex-1">
        <div className="py-1">
          {files.map((node) => (
            <FileTreeNode
              key={node.path}
              node={node}
              depth={0}
              selectedFile={selectedFile}
              onSelectFile={onSelectFile}
            />
          ))}
        </div>
      </ScrollArea>
    </div>
  )
}

interface FileTreeHeaderProps {
  onRefresh: () => void
  isRefreshing: boolean
}

function FileTreeHeader({ onRefresh, isRefreshing }: FileTreeHeaderProps): React.JSX.Element {
  return (
    <div className="flex h-10 shrink-0 items-center justify-between border-b border-border/50 px-3">
      <span className="text-xs font-medium uppercase tracking-wider text-muted-foreground">
        Files
      </span>
      <button
        type="button"
        onClick={onRefresh}
        disabled={isRefreshing}
        className="flex size-6 items-center justify-center rounded text-muted-foreground hover:bg-accent hover:text-foreground transition-colors disabled:opacity-50"
        title="Refresh"
      >
        <HugeiconsIcon
          icon={isRefreshing ? Loading03Icon : RefreshIcon}
          className={cn('size-3.5', isRefreshing && 'animate-spin')}
        />
      </button>
    </div>
  )
}

interface FileTreeNodeProps {
  node: FileNode
  selectedFile: string | null
  onSelectFile: (path: string) => void
  depth: number
}

const FileTreeNode = memo(function FileTreeNode({
  node,
  selectedFile,
  onSelectFile,
  depth
}: FileTreeNodeProps): React.JSX.Element {
  const [isExpanded, setIsExpanded] = useState(depth < 2)
  const isDirectory = node.type === 'directory'
  const isSelected = selectedFile === node.path

  const handleClick = useCallback(() => {
    if (isDirectory) {
      setIsExpanded((prev) => !prev)
    } else {
      onSelectFile(node.path)
    }
  }, [isDirectory, node.path, onSelectFile])

  const icon = getFileIcon(node)

  return (
    <div>
      <button
        type="button"
        onClick={handleClick}
        className={cn(
          'flex w-full items-center gap-1.5 rounded px-2 py-1 text-left text-sm transition-colors hover:bg-accent/50',
          isSelected && 'bg-accent text-accent-foreground'
        )}
        style={{ paddingLeft: `${depth * 12 + 8}px` }}
      >
        {isDirectory && (
          <HugeiconsIcon
            icon={ArrowRight01Icon}
            className={cn(
              'size-3 shrink-0 text-muted-foreground transition-transform',
              isExpanded && 'rotate-90'
            )}
          />
        )}
        {!isDirectory && <span className="w-3" />}
        <HugeiconsIcon
          icon={icon}
          className={cn(
            'size-4 shrink-0',
            isDirectory
              ? 'text-amber-500'
              : isSelected
                ? 'text-accent-foreground'
                : 'text-muted-foreground'
          )}
        />
        <span className="truncate">{node.name}</span>
      </button>

      {isDirectory && isExpanded && node.children && (
        <div>
          {node.children.map((child) => (
            <FileTreeNode
              key={child.path}
              node={child}
              selectedFile={selectedFile}
              onSelectFile={onSelectFile}
              depth={depth + 1}
            />
          ))}
        </div>
      )}
    </div>
  )
})

function getFileIcon(node: FileNode): typeof Folder02Icon {
  if (node.type === 'directory') {
    return Folder02Icon
  }

  const ext = node.name.split('.').pop()?.toLowerCase() || ''

  switch (ext) {
    case 'ts':
    case 'tsx':
    case 'js':
    case 'jsx':
      return FileCode
    case 'json':
    case 'yaml':
    case 'yml':
      return FileCode
    case 'md':
    case 'mdx':
      return FileEditIcon
    case 'png':
    case 'jpg':
    case 'jpeg':
    case 'gif':
    case 'svg':
    case 'webp':
      return Image03Icon
    default:
      return FileCode
  }
}
