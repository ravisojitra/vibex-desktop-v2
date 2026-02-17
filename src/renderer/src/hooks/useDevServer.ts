import { useState, useEffect, useCallback, useRef } from 'react'
import type { Framework } from './../../../preload/index.d'

export type ServerStatus = 'idle' | 'starting' | 'running' | 'error'

interface UseDevServerReturn {
  status: ServerStatus
  url: string | null
  expoQrUrl: string | null
  framework: Framework | null
  logs: string[]
  error: string | null
  start: (directory: string) => Promise<void>
  stop: () => Promise<void>
  clearLogs: () => void
}

export function useDevServer(): UseDevServerReturn {
  const [serverStatus, setServerStatus] = useState<ServerStatus>('idle')
  const [url, setUrl] = useState<string | null>(null)
  const [expoQrUrl, setExpoQrUrl] = useState<string | null>(null)
  const [framework, setFramework] = useState<Framework | null>(null)
  const [logs, setLogs] = useState<string[]>([])
  const [error, setError] = useState<string | null>(null)

  const directoryRef = useRef<string | null>(null)

  const clearLogs = useCallback(() => {
    setLogs([])
  }, [])

  const start = useCallback(async (directory: string): Promise<void> => {
    directoryRef.current = directory
    setServerStatus('starting')
    setError(null)
    setLogs([])
    setUrl(null)
    setExpoQrUrl(null)

    try {
      const result = await window.api.devServer.start(directory);
      if (result.running && result.url) {
        setServerStatus('running')
        setUrl(result.url)
        setFramework(result.framework ?? null)
        setExpoQrUrl(result.expoQrUrl ?? null)
      }
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Failed to start dev server'
      setError(message)
      setServerStatus('error')
    }
  }, [])

  const stop = useCallback(async (): Promise<void> => {
    try {
      await window.api.devServer.stop()
      setServerStatus('idle')
      setUrl(null)
      setExpoQrUrl(null)
      setFramework(null)
      directoryRef.current = null
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Failed to stop dev server'
      setError(message)
    }
  }, [])

  // Listen for dev server events
  useEffect(() => {
    const cleanup = window.api.devServer.onEvent((event) => {
      switch (event.type) {
        case 'start':
          setServerStatus('starting')
          break
        case 'ready': {
          const data = event.data as { url: string; expoQrUrl?: string; framework?: Framework }
          setServerStatus('running')
          setUrl(data.url)
          setExpoQrUrl(data.expoQrUrl ?? null)
          setFramework(data.framework ?? null)
          setError(null)
          break
        }
        case 'output': {
          const data = event.data as { text?: string; expoQrUrl?: string }
          if (data.text) {
            setLogs((prev) => [...prev.slice(-499), data.text || ""])
          }
          // QR URL may arrive in output events after the ready event
          if (data.expoQrUrl) {
            setExpoQrUrl(data.expoQrUrl)
          }
          break
        }
        case 'error': {
          const data = event.data as { message: string }
          setError(data.message)
          // Only set to error status if we're not already running
          setServerStatus((prev) => (prev === 'running' ? prev : 'error'))
          break
        }
        case 'exit':
          setServerStatus('idle')
          setUrl(null)
          setExpoQrUrl(null)
          setFramework(null)
          break
      }
    })

    return cleanup
  }, [])

  // Check initial status on mount
  useEffect(() => {
    const checkStatus = async () => {
      try {
        const currentStatus = await window.api.devServer.getStatus()
        if (currentStatus.running) {
          setServerStatus('running')
          setUrl(currentStatus.url)
          setFramework(currentStatus.framework ?? null)
          setExpoQrUrl(currentStatus.expoQrUrl ?? null)
          directoryRef.current = currentStatus.directory
          // Get existing output
          const existingOutput = await window.api.devServer.getOutput()
          setLogs(existingOutput)
        }
      } catch {
        // Ignore errors on initial status check
      }
    }
    checkStatus()
  }, [])

  return {
    status: serverStatus,
    url,
    expoQrUrl,
    framework,
    logs,
    error,
    start,
    stop,
    clearLogs
  }
}
