// Expo Preview Panel - QR code + phone-frame webview + simulator buttons

import { useState, useCallback, useRef, useEffect } from 'react'
import { QRCodeSVG } from 'qrcode.react'
import {
  Loading03Icon,
  RefreshIcon,
  PlayIcon,
  SmartPhone01Icon,
  AppleIcon,
  AndroidIcon
} from '@hugeicons/core-free-icons'
import { HugeiconsIcon } from '@hugeicons/react'
import { TerminalOutput, type ConsoleLine } from './TerminalOutput'
import { Button } from '@renderer/components/ui/button'
import type { ServerStatus } from '@renderer/hooks'

interface ExpoPreviewPanelProps {
  serverStatus: ServerStatus
  webUrl: string | null
  expoQrUrl: string | null
  logs: string[]
  error: string | null
  workingDirectory: string | null
  onStart: () => void
  onClearLogs: () => void
  onLaunchSimulator: (platform: 'ios' | 'android') => void
}

export function ExpoPreviewPanel({
  serverStatus,
  webUrl,
  expoQrUrl,
  logs,
  error,
  workingDirectory,
  onStart,
  onClearLogs,
  onLaunchSimulator
}: ExpoPreviewPanelProps): React.JSX.Element {
  const [terminalCollapsed, setTerminalCollapsed] = useState(false)
  const webviewRef = useRef<Electron.WebviewTag | null>(null)
  const [isLoading, setIsLoading] = useState(false)
  const [consoleLogs, setConsoleLogs] = useState<ConsoleLine[]>([])

  const isRunning = serverStatus === 'running'
  const isStarting = serverStatus === 'starting'

  // Callback ref that loads URL when webview is mounted
  const setWebviewRef = useCallback(
    (el: HTMLElement | null) => {
      const webview = el as unknown as Electron.WebviewTag | null
      webviewRef.current = webview

      if (webview && webUrl) {
        const onDomReady = (): void => {
          if (typeof webview.loadURL === 'function') {
            webview.loadURL(webUrl)
          }
          webview.removeEventListener('dom-ready', onDomReady)
        }
        webview.addEventListener('dom-ready', onDomReady)
      }
    },
    [webUrl]
  )

  // Attach webview event listeners
  useEffect(() => {
    const webview = webviewRef.current
    if (!webview) return

    const onDidStartLoading = (): void => {
      setIsLoading(true)
    }

    const onDidStopLoading = (): void => {
      setIsLoading(false)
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

    webview.addEventListener('did-start-loading', onDidStartLoading)
    webview.addEventListener('did-stop-loading', onDidStopLoading)
    webview.addEventListener('console-message', onConsoleMessage)

    return () => {
      webview.removeEventListener('did-start-loading', onDidStartLoading)
      webview.removeEventListener('did-stop-loading', onDidStopLoading)
      webview.removeEventListener('console-message', onConsoleMessage)
    }
  }, [webUrl, isRunning])

  // Reset state when server stops
  useEffect(() => {
    if (!isRunning) {
      setIsLoading(false)
    }
  }, [isRunning])

  const clearConsoleLogs = useCallback(() => {
    setConsoleLogs([])
  }, [])

  const handleClearAll = useCallback(() => {
    onClearLogs()
    clearConsoleLogs()
  }, [onClearLogs, clearConsoleLogs])

  const copyToClipboard = useCallback((text: string) => {
    navigator.clipboard.writeText(text)
  }, [])

  return (
    <div className="flex h-full w-full flex-col overflow-hidden">

      {/* Main content area */}
      <div className="flex-1 relative min-h-0 overflow-hidden bg-muted/10">
        {isRunning && webUrl ? (
          <div className="h-full w-full flex items-stretch">
            {/* Phone frame with webview */}
            <div className="flex-1 flex items-center justify-center p-4 bg-neutral-900/50">
              {/* iPhone 14 Pro style frame - scaled to fit */}
              <div className="relative flex-shrink-0" style={{ width: '300px', height: '620px' }}>
                {/* Phone outer shell */}
                <div className="absolute inset-0 bg-[#1a1a1a] rounded-[10px] ">
                  {/* Side buttons - left */}
                  <div className="absolute -left-[3px] top-[120px] w-[3px] h-[30px] bg-[#333] rounded-l-sm" />
                  <div className="absolute -left-[3px] top-[170px] w-[3px] h-[55px] bg-[#333] rounded-l-sm" />
                  <div className="absolute -left-[3px] top-[240px] w-[3px] h-[55px] bg-[#333] rounded-l-sm" />
                  {/* Side button - right */}
                  <div className="absolute -right-[3px] top-[160px] w-[3px] h-[80px] bg-[#333] rounded-r-sm" />
                </div>

                {/* Screen area with bezel */}
                <div className="absolute inset-[10px] bg-black rounded-[10px] overflow-hidden">

                  {/* Screen content - webview with proper scaling */}
                  <div className="absolute inset-0 overflow-hidden bg-black">
                    {isLoading && (
                      <div className="absolute inset-0 flex items-center justify-center bg-black/80 z-40">
                        <HugeiconsIcon icon={Loading03Icon} className="size-6 animate-spin text-white" />
                      </div>
                    )}
                    {/* Webview scaled to fit - renders at 393x852 (iPhone 15 Pro) then scales down */}
                    <div
                      style={{
                        width: '393px',
                        height: '852px',
                        transform: 'scale(0.714)',
                        transformOrigin: 'top left'
                      }}
                    >
                      <webview
                        ref={setWebviewRef}
                        src={webUrl}
                        partition="persist:expo-preview"
                        className="border-0"
                        style={{
                          display: 'flex',
                          width: '393px',
                          height: '852px'
                        }}
                      />
                    </div>
                  </div>

                </div>
              </div>
            </div>

            {/* Right panel - QR code and simulator buttons */}
            <div className="w-80 border-l border-border/50 flex flex-col p-4 gap-6">
              {/* QR Code section */}
              <div className="flex flex-col items-center gap-3">
                <h3 className="text-sm font-medium text-foreground">Expo Go</h3>
                {expoQrUrl ? (
                  <>
                    <div className="bg-white p-3 rounded-xl shadow-md">
                      <QRCodeSVG value={expoQrUrl} size={160} level="H" />
                    </div>
                    <p className="text-xs text-muted-foreground text-center max-w-[200px]">
                      Scan with Expo Go app on your device
                    </p>
                    <button
                      type="button"
                      onClick={() => copyToClipboard(expoQrUrl)}
                      className="text-xs text-primary hover:underline"
                    >
                      Copy URL
                    </button>
                  </>
                ) : (
                  <div className="w-[160px] h-[160px] bg-muted/50 rounded-xl flex items-center justify-center">
                    <p className="text-xs text-muted-foreground text-center px-4">
                      QR code will appear when Expo tunnel is ready
                    </p>
                  </div>
                )}
              </div>

              {/* Separator */}
              <div className="h-px bg-border/50" />

              {/* Simulator buttons */}
              <div className="flex flex-col gap-3">
                <h3 className="text-sm font-medium text-foreground">Simulators</h3>
                <Button
                  variant="outline"
                  size="sm"
                  onClick={() => onLaunchSimulator('ios')}
                  className="justify-start"
                  disabled={!workingDirectory}
                >
                  <HugeiconsIcon icon={AppleIcon} className="size-4 mr-2" />
                  Open iOS Simulator
                </Button>
                <Button
                  variant="outline"
                  size="sm"
                  onClick={() => onLaunchSimulator('android')}
                  className="justify-start"
                  disabled={!workingDirectory}
                >
                  <HugeiconsIcon icon={AndroidIcon} className="size-4 mr-2" />
                  Open Android Emulator
                </Button>
                <p className="text-xs text-muted-foreground">
                  Requires Xcode / Android Studio installed
                </p>
              </div>
            </div>
          </div>
        ) : isStarting ? (
          <div className="flex h-full flex-col items-center justify-center gap-3 text-muted-foreground">
            <HugeiconsIcon icon={Loading03Icon} className="size-8 animate-spin" />
            <p className="text-sm">Starting Expo dev server...</p>
            <p className="text-xs text-muted-foreground/70">This may take a moment</p>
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
          <div className="flex h-full flex-col items-center justify-center gap-4 text-muted-foreground">
            <HugeiconsIcon
              icon={SmartPhone01Icon}
              className="size-16 text-muted-foreground/30"
            />
            <div className="text-center">
              <p className="text-sm font-medium">Mobile Preview</p>
              <p className="text-xs mt-1">
                Start the dev server to preview your Expo app
              </p>
            </div>
            <Button onClick={onStart} size="sm">
              <HugeiconsIcon icon={PlayIcon} className="size-3.5 mr-2" />
              Start Dev Server
            </Button>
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
    </div >
  )
}
