// Preview panel - Electron webview for web preview

import { useState, useCallback, useRef, useEffect, forwardRef, useImperativeHandle } from 'react'
import {
  Loading03Icon,
  RefreshIcon,
  Globe02Icon,
  PlayIcon,
  SmartPhone01Icon,
  LaptopIcon,
  ComputerIcon
} from '@hugeicons/core-free-icons'
import { HugeiconsIcon } from '@hugeicons/react'
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger
} from '@renderer/components/ui/dropdown-menu'
import { TerminalOutput, type ConsoleLine } from './TerminalOutput'
import { ExpoPreviewPanel } from './ExpoPreviewPanel'
import { cn } from '@renderer/lib/utils'
import type { ServerStatus } from '@renderer/hooks'

type Framework = 'nextjs' | 'expo'
type ViewportSize = 'desktop' | 'tablet' | 'mobile'

interface ViewportConfig {
  name: string
  icon: typeof ComputerIcon
  width: string | null
  height: string | null
}

const viewports: Record<ViewportSize, ViewportConfig> = {
  desktop: { name: 'Desktop', icon: ComputerIcon, width: null, height: null },
  tablet: { name: 'Tablet', icon: LaptopIcon, width: '768px', height: '1024px' },
  mobile: { name: 'Mobile', icon: SmartPhone01Icon, width: '375px', height: '667px' }
}

// Ref handle for external control
export interface PreviewPanelRef {
  goBack: () => void
  goForward: () => void
  reload: () => void
  canGoBack: () => boolean
  canGoForward: () => boolean
  getCurrentUrl: () => string | null
}

interface PreviewPanelProps {
  serverStatus: ServerStatus
  url: string | null
  logs: string[]
  error: string | null
  framework?: Framework
  expoQrUrl?: string | null
  workingDirectory?: string | null
  onStart: () => void
  onClearLogs: () => void
  onLaunchSimulator?: (platform: 'ios' | 'android') => void
}

export const PreviewPanel = forwardRef<PreviewPanelRef, PreviewPanelProps>(function PreviewPanel(
  {
    serverStatus,
    url,
    logs,
    error,
    framework = 'nextjs',
    expoQrUrl,
    workingDirectory,
    onStart,
    onClearLogs,
    onLaunchSimulator
  },
  ref
) {
  // For Expo projects, render the ExpoPreviewPanel
  if (framework === 'expo') {
    return (
      <ExpoPreviewPanel
        serverStatus={serverStatus}
        webUrl={url}
        expoQrUrl={expoQrUrl ?? null}
        logs={logs}
        error={error}
        workingDirectory={workingDirectory ?? null}
        onStart={onStart}
        onClearLogs={onClearLogs}
        onLaunchSimulator={onLaunchSimulator ?? (() => {})}
      />
    )
  }

  // For Next.js projects, render the web preview
  const [terminalCollapsed, setTerminalCollapsed] = useState(false)
  const [viewport, setViewport] = useState<ViewportSize>('desktop')
  const webviewRef = useRef<Electron.WebviewTag | null>(null)
  const [consoleLogs, setConsoleLogs] = useState<ConsoleLine[]>([])

  // Navigation state
  const [currentUrl, setCurrentUrl] = useState<string | null>(null)
  const [canGoBack, setCanGoBack] = useState(false)
  const [canGoForward, setCanGoForward] = useState(false)

  const isRunning = serverStatus === 'running'
  const isStarting = serverStatus === 'starting'
  const currentViewport = viewports[viewport]

  // Expose navigation methods via ref
  useImperativeHandle(ref, () => ({
    goBack: () => webviewRef.current?.goBack(),
    goForward: () => webviewRef.current?.goForward(),
    reload: () => webviewRef.current?.reload(),
    canGoBack: () => canGoBack,
    canGoForward: () => canGoForward,
    getCurrentUrl: () => currentUrl
  }), [canGoBack, canGoForward, currentUrl])

  // Callback ref that loads URL when webview is mounted
  const setWebviewRef = useCallback(
    (el: HTMLElement | null) => {
      const webview = el as unknown as Electron.WebviewTag | null
      webviewRef.current = webview

      if (webview && url) {
        const onDomReady = (): void => {
          if (typeof webview.loadURL === 'function') {
            webview.loadURL(url)
          }
          webview.removeEventListener('dom-ready', onDomReady)
        }
        webview.addEventListener('dom-ready', onDomReady)
      }
    },
    [url]
  )

  // Attach webview event listeners
  useEffect(() => {
    const webview = webviewRef.current
    if (!webview) return

    const updateNavState = (): void => {
      setCanGoBack(webview.canGoBack())
      setCanGoForward(webview.canGoForward())
    }

    const onDidNavigate = (e: Event): void => {
      const event = e as Event & { url: string }
      setCurrentUrl(event.url)
      updateNavState()
    }

    const onDidNavigateInPage = (e: Event): void => {
      const event = e as Event & { url: string }
      setCurrentUrl(event.url)
      updateNavState()
    }

    const onDidStopLoading = (): void => {
      updateNavState()
    }

    let consoleCounter = 0
    const onConsoleMessage = (e: Event): void => {
      const event = e as Event & {
        level: number
        message: string
        sourceId: string
        line: number
      }
      const levelMap: Record<number, ConsoleLine['level']> = {
        0: 'debug',
        1: 'log',
        2: 'warn',
        3: 'error'
      }
      setConsoleLogs((prev) =>
        [
          ...prev,
          {
            id: `console-${Date.now()}-${consoleCounter++}`,
            level: levelMap[event.level] ?? 'log',
            text: event.message,
            timestamp: Date.now(),
            source: event.sourceId,
            line: event.line
          }
        ].slice(-500)
      )
    }

    webview.addEventListener('did-navigate', onDidNavigate)
    webview.addEventListener('did-navigate-in-page', onDidNavigateInPage)
    webview.addEventListener('did-stop-loading', onDidStopLoading)
    webview.addEventListener('console-message', onConsoleMessage)

    return () => {
      webview.removeEventListener('did-navigate', onDidNavigate)
      webview.removeEventListener('did-navigate-in-page', onDidNavigateInPage)
      webview.removeEventListener('did-stop-loading', onDidStopLoading)
      webview.removeEventListener('console-message', onConsoleMessage)
    }
  }, [url, isRunning])

  // Reset navigation state when server stops
  useEffect(() => {
    if (!isRunning) {
      setCurrentUrl(null)
      setCanGoBack(false)
      setCanGoForward(false)
    }
  }, [isRunning])

  const clearConsoleLogs = useCallback(() => {
    setConsoleLogs([])
  }, [])

  const handleClearAll = useCallback(() => {
    onClearLogs()
    clearConsoleLogs()
  }, [onClearLogs, clearConsoleLogs])

  return (
    <div className="flex h-full w-full flex-col overflow-hidden">
      {/* Toolbar with viewport selector */}
      <div className="flex h-9 shrink-0 items-center justify-end gap-1 border-b border-border/40 px-2">
        {/* Viewport selector */}
        <DropdownMenu>
          <DropdownMenuTrigger asChild>
            <button
              type="button"
              className="flex h-7 items-center gap-1.5 rounded-md px-2 text-muted-foreground hover:bg-accent/50 transition-colors"
              title={`Viewport: ${currentViewport.name}`}
            >
              <HugeiconsIcon icon={currentViewport.icon} className="size-3.5" />
              <span className="text-xs">{currentViewport.name}</span>
            </button>
          </DropdownMenuTrigger>
          <DropdownMenuContent align="end" className="w-28">
            {(Object.keys(viewports) as ViewportSize[]).map((key) => (
              <DropdownMenuItem
                key={key}
                onClick={() => setViewport(key)}
                className="flex items-center gap-2 text-xs"
              >
                <HugeiconsIcon icon={viewports[key].icon} className="size-3.5 text-muted-foreground" />
                <span>{viewports[key].name}</span>
                {viewport === key && <span className="ml-auto text-primary">•</span>}
              </DropdownMenuItem>
            ))}
          </DropdownMenuContent>
        </DropdownMenu>
      </div>

      {/* Webview / Empty state */}
      <div className="flex-1 relative min-h-0 overflow-hidden bg-muted/10">
        {isRunning && url ? (
          <div className="h-full w-full flex items-center justify-center">
            <div
              className={cn(
                'h-full bg-white transition-all duration-200',
                viewport === 'desktop' && 'w-full',
                viewport === 'tablet' && 'w-[768px] max-w-full rounded-lg shadow-lg',
                viewport === 'mobile' && 'w-[375px] max-w-full rounded-lg shadow-lg'
              )}
              style={{ maxHeight: currentViewport.height || '100%' }}
            >
              <webview
                ref={setWebviewRef}
                src={url}
                partition="persist:preview"
                className="h-full w-full border-0"
                style={{ display: 'flex', height: '100%', width: '100%' }}
              />
            </div>
          </div>
        ) : isStarting ? (
          <div className="flex h-full flex-col items-center justify-center gap-3 text-muted-foreground">
            <HugeiconsIcon icon={Loading03Icon} className="size-8 animate-spin" />
            <p className="text-sm">Starting dev server...</p>
          </div>
        ) : error ? (
          <div className="flex h-full flex-col items-center justify-center gap-3 px-6">
            <div className="rounded-lg border border-destructive/50 bg-destructive/10 px-4 py-3 text-sm text-destructive max-w-md text-center">
              {error}
            </div>
            <button
              type="button"
              onClick={onStart}
              className="flex items-center gap-1.5 rounded-md border border-border/50 px-3 py-1.5 text-xs text-muted-foreground hover:text-foreground transition-colors"
            >
              <HugeiconsIcon icon={RefreshIcon} className="size-3" />
              Retry
            </button>
          </div>
        ) : (
          <div className="flex h-full flex-col items-center justify-center gap-3 text-muted-foreground">
            <HugeiconsIcon
              icon={Globe02Icon}
              className="size-12 text-muted-foreground/30"
            />
            <div className="text-center">
              <p className="text-sm font-medium">No preview available</p>
              <p className="text-xs mt-1">
                Click the play button to start the dev server
              </p>
            </div>
            <button
              type="button"
              onClick={onStart}
              className="flex items-center gap-1.5 mt-2 rounded-md bg-primary px-4 py-2 text-sm text-primary-foreground hover:bg-primary/80 transition-colors"
            >
              <HugeiconsIcon icon={PlayIcon} className="size-3.5" />
              Start Server
            </button>
          </div>
        )}
      </div>

      {/* Terminal output */}
      <TerminalOutput
        logs={logs}
        consoleLogs={consoleLogs}
        onClear={handleClearAll}
        isCollapsed={terminalCollapsed}
        onToggleCollapse={() => setTerminalCollapsed(!terminalCollapsed)}
      />
    </div>
  )
})
