import { useState, useEffect, useCallback, useRef } from 'react'
import type { FileNode } from './../../../preload/index.d'

interface UseFilesReturn {
  files: FileNode[]
  loading: boolean
  error: Error | null
  refresh: () => Promise<void>
  readFile: (path: string) => Promise<string>
  writeFile: (path: string, content: string) => Promise<void>
  deleteFile: (path: string) => Promise<void>
  createDirectory: (path: string) => Promise<void>
  fileExists: (path: string) => Promise<boolean>
  getLanguage: (path: string) => Promise<string>
}

export function useFiles(directory: string | null): UseFilesReturn {
  const [files, setFiles] = useState<FileNode[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<Error | null>(null)

  const directoryRef = useRef(directory)
  directoryRef.current = directory

  const refresh = useCallback(async () => {
    if (!directoryRef.current) {
      setFiles([])
      setLoading(false)
      return
    }

    try {
      setLoading(true)
      setError(null)
      const data = await window.api.files.list(directoryRef.current)
      setFiles(data)
    } catch (err) {
      setError(err instanceof Error ? err : new Error('Failed to list files'))
    } finally {
      setLoading(false)
    }
  }, [])

  const readFile = useCallback(async (path: string): Promise<string> => {
    if (!directoryRef.current) throw new Error('No directory set')
    return window.api.files.read(path, directoryRef.current)
  }, [])

  const writeFile = useCallback(async (path: string, content: string): Promise<void> => {
    if (!directoryRef.current) throw new Error('No directory set')
    await window.api.files.write(path, content, directoryRef.current)
    // Refresh after write
    refresh()
  }, [refresh])

  const deleteFile = useCallback(async (path: string): Promise<void> => {
    if (!directoryRef.current) throw new Error('No directory set')
    await window.api.files.delete(path, directoryRef.current)
    // Refresh after delete
    refresh()
  }, [refresh])

  const createDirectory = useCallback(async (path: string): Promise<void> => {
    if (!directoryRef.current) throw new Error('No directory set')
    await window.api.files.mkdir(path, directoryRef.current)
    // Refresh after create
    refresh()
  }, [refresh])

  const fileExists = useCallback(async (path: string): Promise<boolean> => {
    if (!directoryRef.current) return false
    return window.api.files.exists(path, directoryRef.current)
  }, [])

  const getLanguage = useCallback(async (path: string): Promise<string> => {
    return window.api.files.getLanguage(path)
  }, [])

  // Initial load
  useEffect(() => {
    refresh()
  }, [directory, refresh])

  // Watch for file changes
  useEffect(() => {
    if (!directory) return

    // Start watching
    window.api.files.watch(directory)

    // Listen for changes
    const cleanup = window.api.files.onChange((data) => {
      if (data.directory === directoryRef.current) {
        // Refresh on any change
        refresh()
      }
    })

    return () => {
      cleanup()
      if (directory) {
        window.api.files.unwatch(directory)
      }
    }
  }, [directory, refresh])

  return {
    files,
    loading,
    error,
    refresh,
    readFile,
    writeFile,
    deleteFile,
    createDirectory,
    fileExists,
    getLanguage
  }
}
