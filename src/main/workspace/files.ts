/**
 * File system operations for the workspace
 */

import {
  readFileSync,
  writeFileSync,
  readdirSync,
  statSync,
  existsSync,
  mkdirSync,
  unlinkSync,
  rmSync,
  watch,
  type FSWatcher
} from 'fs'
import { join, relative, dirname, basename, extname } from 'path'
import { BrowserWindow } from 'electron'

// ============================================================================
// Types
// ============================================================================

export interface FileNode {
  name: string
  path: string
  type: 'file' | 'directory'
  children?: FileNode[]
}

export interface FileChangeEvent {
  type: 'add' | 'change' | 'unlink'
  path: string
}

// ============================================================================
// File Operations
// ============================================================================

const IGNORED_DIRS = ['node_modules', '.git', 'dist', 'build', '.next', '.cache', '.turbo', 'out']
const IGNORED_FILES = ['.DS_Store', 'Thumbs.db']

/**
 * List files in a directory as a tree structure
 */
export function listFiles(directory: string): FileNode[] {
  if (!existsSync(directory)) {
    return []
  }

  function buildTree(dir: string): FileNode[] {
    const entries = readdirSync(dir, { withFileTypes: true })
    const nodes: FileNode[] = []

    for (const entry of entries) {
      // Skip ignored directories and files
      if (IGNORED_DIRS.includes(entry.name) || IGNORED_FILES.includes(entry.name)) {
        continue
      }

      const fullPath = join(dir, entry.name)
      const relativePath = relative(directory, fullPath)

      if (entry.isDirectory()) {
        nodes.push({
          name: entry.name,
          path: relativePath,
          type: 'directory',
          children: buildTree(fullPath)
        })
      } else {
        nodes.push({
          name: entry.name,
          path: relativePath,
          type: 'file'
        })
      }
    }

    // Sort: directories first, then alphabetically
    return nodes.sort((a, b) => {
      if (a.type !== b.type) {
        return a.type === 'directory' ? -1 : 1
      }
      return a.name.localeCompare(b.name)
    })
  }

  return buildTree(directory)
}

/**
 * Read a file's contents
 */
export function readFile(filePath: string, directory: string): string {
  const fullPath = resolveSafePath(filePath, directory)
  if (!existsSync(fullPath)) {
    throw new Error(`File not found: ${filePath}`)
  }
  const stat = statSync(fullPath)
  if (stat.isDirectory()) {
    throw new Error(`Path is a directory: ${filePath}`)
  }
  return readFileSync(fullPath, 'utf-8')
}

/**
 * Write content to a file
 */
export function writeFile(filePath: string, content: string, directory: string): void {
  const fullPath = resolveSafePath(filePath, directory)
  const dir = dirname(fullPath)
  if (!existsSync(dir)) {
    mkdirSync(dir, { recursive: true })
  }
  writeFileSync(fullPath, content, 'utf-8')
}

/**
 * Check if a file exists
 */
export function fileExists(filePath: string, directory: string): boolean {
  const fullPath = resolveSafePath(filePath, directory)
  return existsSync(fullPath)
}

/**
 * Create a directory
 */
export function createDirectory(dirPath: string, directory: string): void {
  const fullPath = resolveSafePath(dirPath, directory)
  if (!existsSync(fullPath)) {
    mkdirSync(fullPath, { recursive: true })
  }
}

/**
 * Delete a file or directory
 */
export function deleteFile(filePath: string, directory: string): void {
  const fullPath = resolveSafePath(filePath, directory)
  if (!existsSync(fullPath)) {
    return
  }
  const stat = statSync(fullPath)
  if (stat.isDirectory()) {
    rmSync(fullPath, { recursive: true })
  } else {
    unlinkSync(fullPath)
  }
}

/**
 * Get file info
 */
export function getFileInfo(
  filePath: string,
  directory: string
): { exists: boolean; type: 'file' | 'directory' | null; size: number } {
  const fullPath = resolveSafePath(filePath, directory)
  if (!existsSync(fullPath)) {
    return { exists: false, type: null, size: 0 }
  }
  const stat = statSync(fullPath)
  return {
    exists: true,
    type: stat.isDirectory() ? 'directory' : 'file',
    size: stat.size
  }
}

// ============================================================================
// File Watching
// ============================================================================

const watchers: Map<string, FSWatcher> = new Map()

/**
 * Start watching a directory for changes
 */
export function watchDirectory(directory: string): void {
  if (watchers.has(directory)) {
    return
  }

  const watcher = watch(directory, { recursive: true }, (eventType, filename) => {
    if (!filename) return

    // Skip ignored files and directories
    const parts = filename.split('/')
    if (parts.some((part) => IGNORED_DIRS.includes(part) || IGNORED_FILES.includes(part))) {
      return
    }

    const event: FileChangeEvent = {
      type: eventType === 'rename' ? 'add' : 'change',
      path: filename
    }

    // Broadcast to all windows
    BrowserWindow.getAllWindows().forEach((win) => {
      if (!win.isDestroyed()) {
        win.webContents.send('files:change', { directory, event })
      }
    })
  })

  watchers.set(directory, watcher)
}

/**
 * Stop watching a directory
 */
export function unwatchDirectory(directory: string): void {
  const watcher = watchers.get(directory)
  if (watcher) {
    watcher.close()
    watchers.delete(directory)
  }
}

/**
 * Stop all watchers
 */
export function unwatchAll(): void {
  for (const watcher of watchers.values()) {
    watcher.close()
  }
  watchers.clear()
}

// ============================================================================
// Helpers
// ============================================================================

function resolveSafePath(relativePath: string, baseDirectory: string): string {
  const resolved = join(baseDirectory, relativePath)
  // Prevent path traversal
  if (!resolved.startsWith(baseDirectory)) {
    throw new Error('Path traversal not allowed')
  }
  return resolved
}

/**
 * Get the language ID for a file based on extension
 */
export function getLanguageId(filePath: string): string {
  const ext = extname(filePath).toLowerCase()
  const languageMap: Record<string, string> = {
    '.ts': 'typescript',
    '.tsx': 'typescript',
    '.js': 'javascript',
    '.jsx': 'javascript',
    '.json': 'json',
    '.html': 'html',
    '.css': 'css',
    '.scss': 'scss',
    '.less': 'less',
    '.md': 'markdown',
    '.mdx': 'markdown',
    '.yaml': 'yaml',
    '.yml': 'yaml',
    '.xml': 'xml',
    '.sql': 'sql',
    '.sh': 'shell',
    '.bash': 'shell',
    '.zsh': 'shell',
    '.py': 'python',
    '.rb': 'ruby',
    '.go': 'go',
    '.rs': 'rust',
    '.java': 'java',
    '.kt': 'kotlin',
    '.swift': 'swift',
    '.c': 'c',
    '.cpp': 'cpp',
    '.h': 'c',
    '.hpp': 'cpp',
    '.php': 'php',
    '.vue': 'vue',
    '.svelte': 'svelte',
    '.graphql': 'graphql',
    '.gql': 'graphql',
    '.prisma': 'prisma',
    '.env': 'dotenv',
    '.gitignore': 'ignore',
    '.dockerignore': 'ignore',
    'Dockerfile': 'dockerfile',
    'Makefile': 'makefile'
  }

  // Check for exact filename matches
  const filename = basename(filePath)
  if (languageMap[filename]) {
    return languageMap[filename]
  }

  return languageMap[ext] || 'plaintext'
}
