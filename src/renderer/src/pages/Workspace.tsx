import { useState, useEffect, useCallback, useMemo, useRef } from 'react'
import { useParams, useNavigate, useLocation } from 'react-router-dom'
import {
  ArrowLeft01Icon,
  Loading03Icon,
  CodeFolderIcon,
  Globe02Icon
} from '@hugeicons/core-free-icons'
import { HugeiconsIcon } from '@hugeicons/react'
import {
  ResizablePanelGroup,
  ResizablePanel,
  ResizableHandle
} from '@renderer/components/ui/resizable'
import { Tabs, TabsContent } from '@renderer/components/ui/tabs'
import { useProjects, useChats, useMessages, useAgent, useFiles, useDevServer } from '@renderer/hooks'
import { ChatPanel } from '@renderer/components/workspace/ChatPanel'
import { ChatSelector } from '@renderer/components/workspace/ChatSelector'
import { CodePanel } from '@renderer/components/workspace/CodePanel'
import { PreviewPanel, type PreviewPanelRef } from '@renderer/components/workspace/PreviewPanel'
import type { Project, QuestionData, ImageAttachment } from './../../../preload/index.d'
import { nanoid } from 'nanoid'
import { cn } from '@renderer/lib/utils'

type ActiveTab = 'code' | 'preview'

export function Workspace(): React.JSX.Element {
  const { projectId } = useParams<{ projectId: string }>()
  const navigate = useNavigate()
  const location = useLocation()

  // State from location (from init flow)
  // We capture this once on mount and then clear the location state to prevent re-triggers
  const locationState = location.state as { fromInit?: boolean; initialImages?: ImageAttachment[] } | null
  const [shouldStartInitialBuild, setShouldStartInitialBuild] = useState(locationState?.fromInit ?? false)
  const [initialImages] = useState<ImageAttachment[] | undefined>(locationState?.initialImages)

  // Clear location state immediately after capturing it to prevent re-triggers on navigation
  useEffect(() => {
    if (locationState?.fromInit) {
      // Replace current history entry without the fromInit state
      navigate(location.pathname, { replace: true, state: {} })
    }
  }, []) // Run only once on mount

  // UI state
  const [activeTab, setActiveTab] = useState<ActiveTab>('preview')

  // Data hooks
  const { getProject } = useProjects()
  const { chats, createChat, updateChat } = useChats(projectId ?? null)
  const [project, setProject] = useState<Project | null>(null)
  const [currentChatId, setCurrentChatId] = useState<string | null>(null)
  const { messages, refresh: refreshMessages } = useMessages(currentChatId)

  // Agent hook
  const {
    status,
    streamingText,
    currentToolCall,
    currentQuestion,
    agentMessages,
    run,
    continueChat,
    answer,
    abort,
    getSessionByProject
  } = useAgent(currentChatId)

  // Files hook
  const {
    files,
    loading: filesLoading,
    refresh: refreshFiles,
    readFile,
    writeFile
  } = useFiles(project?.workingDirectory ?? null)

  // Dev server hook
  const {
    status: serverStatus,
    url: serverUrl,
    expoQrUrl: serverExpoQrUrl,
    framework: serverFramework,
    logs: serverLogs,
    error: serverError,
    start: startDevServer,
    stop: stopDevServer,
    clearLogs
  } = useDevServer()

  // Editor state
  const [selectedFile, setSelectedFile] = useState<string | null>(null)
  const [fileContent, setFileContent] = useState<string>('')
  const [isLoadingFile, setIsLoadingFile] = useState(false)

  // Preview panel ref for navigation control
  const previewRef = useRef<PreviewPanelRef>(null)

  // Load project
  useEffect(() => {
    if (!projectId) return
    getProject(projectId).then((p) => {
      if (p) {
        setProject(p)
      } else {
        navigate('/')
      }
    })
  }, [projectId, getProject, navigate])

  // Select initial chat
  useEffect(() => {
    if (chats.length === 0 || currentChatId) return

    // Priority: active session chat > most recent chat
    const selectChat = async () => {
      if (projectId) {
        const activeSession = await getSessionByProject(projectId)
        if (activeSession) {
          setCurrentChatId(activeSession.chatId)
          return
        }
      }
      // Otherwise select most recent
      setCurrentChatId(chats[0].id)
    }
    selectChat()
  }, [chats, currentChatId, projectId, getSessionByProject])

  // Start dev server when workspace loads
  useEffect(() => {
    if (!project?.workingDirectory) return
    // Always start/restart the dev server - main process handles stopping any existing server
    startDevServer(project.workingDirectory)
    return () => {
      stopDevServer()
    }
  }, [project?.workingDirectory])

  // Auto-start build for new projects from init flow
  // This effect only runs once when shouldStartInitialBuild is true
  useEffect(() => {
    // Only run if we came from init flow and haven't started yet
    if (!shouldStartInitialBuild || !project || !currentChatId) return
    if (status !== 'idle') return

    // Mark as triggered immediately (state update prevents re-runs)
    setShouldStartInitialBuild(false)

    // Get the initial prompt from the first message (created by Dashboard)
    const startInitialBuild = async () => {
      const chatMessages = await window.api.db.messages.list(currentChatId)

      // Check if build already happened (has assistant/tool messages)
      const hasAgentMessages = chatMessages.some(
        (m) => m.role === 'assistant' || m.role === 'tool'
      )
      if (hasAgentMessages) {
        // Build already completed, don't restart
        return
      }

      const firstUserMessage = chatMessages.find((m) => m.role === 'user')
      const initialPrompt = firstUserMessage?.content || 'Build the project'

      // Refresh to show the user message immediately
      refreshMessages()

      run(currentChatId, {
        projectId: project.id,
        projectName: project.name,
        workingDirectory: project.workingDirectory,
        framework: project.framework,
        initialPrompt,
        initialImages,
        isInitialBuild: true,
        hasAuth: project.hasAuth,
        hasDatabase: project.hasDatabase
      })
    }

    startInitialBuild()
  }, [shouldStartInitialBuild, project, currentChatId, status, run, refreshMessages])

  // Load file content when selected
  useEffect(() => {
    if (!selectedFile) {
      setFileContent('')
      return
    }
    setIsLoadingFile(true)
    readFile(selectedFile)
      .then(setFileContent)
      .catch(() => setFileContent(''))
      .finally(() => setIsLoadingFile(false))
  }, [selectedFile, readFile])

  // Refresh messages when agent status changes to idle (done processing)
  const prevStatusRef = useRef(status)
  useEffect(() => {
    if (prevStatusRef.current === 'working' && status === 'idle') {
      // Agent just finished - refresh messages to get the assistant response
      refreshMessages()
    }
    prevStatusRef.current = status
  }, [status, refreshMessages])

  // Handle sending a message
  const handleSendMessage = useCallback(
    (content: string, images?: ImageAttachment[], targetAgent?: string) => {
      if (!currentChatId || !project) return

      // Auto-rename chat on first message
      const currentChat = chats.find((c) => c.id === currentChatId)
      if (currentChat && /^Chat \d+$/.test(currentChat.title)) {
        const hasUserMessages = messages.some((m) => m.role === 'user')
        if (!hasUserMessages) {
          const newTitle = content.trim().slice(0, 40)
          updateChat(currentChatId, { title: newTitle })
        }
      }

      // Continue the chat with images and optional target agent (fire-and-forget)
      continueChat(currentChatId, content, images, targetAgent)

      // Refresh messages after a short delay to show the user message
      // (the main process saves it synchronously at the start of continue())
      setTimeout(() => refreshMessages(), 100)
    },
    [currentChatId, project, chats, messages, updateChat, continueChat, refreshMessages]
  )

  // Handle creating a new chat
  const handleCreateChat = useCallback(async () => {
    if (!projectId) return
    const chatNumber = chats.length + 1
    const chat = await createChat({
      id: nanoid(),
      projectId,
      title: `Chat ${chatNumber}`,
      sessionId: null,
      status: 'idle',
      isBackground: false
    })
    setCurrentChatId(chat.id)
  }, [projectId, chats.length, createChat])

  // Handle switching chats
  const handleSwitchChat = useCallback(
    (chatId: string) => {
      // If current chat is busy, abort it first
      if (currentChatId && status !== 'idle') {
        abort(currentChatId)
      }
      setCurrentChatId(chatId)
    },
    [currentChatId, status, abort]
  )

  // Handle file save
  const handleSaveFile = useCallback(
    async (content: string) => {
      if (!selectedFile) return
      await writeFile(selectedFile, content)
      setFileContent(content)
    },
    [selectedFile, writeFile]
  )

  // Handle dev server controls
  const handleStartServer = useCallback(() => {
    if (project?.workingDirectory) {
      startDevServer(project.workingDirectory)
    }
  }, [project?.workingDirectory, startDevServer])

  // Handle launching simulator for Expo projects
  const handleLaunchSimulator = useCallback(
    (platform: 'ios' | 'android') => {
      if (project?.workingDirectory) {
        window.api.devServer.launchSimulator(platform, project.workingDirectory)
      }
    },
    [project?.workingDirectory]
  )

  // Handle answering questions
  // This needs to handle two cases:
  // 1. Live question (currentQuestion from events): agent is running, use answer()
  //    - The answer is provided via updatedInput in canUseTool callback
  //    - No separate user message needed - the tool call completes with answers embedded
  // 2. Historical question (pendingQuestionFromHistory): agent is NOT running, use continueChat()
  const handleAnswer = useCallback(
    async (answers: Record<string, string>) => {
      if (!currentChatId || !project) return

      // Check if this is a live question (agent is running and waiting) or historical
      const isLiveQuestion = currentQuestion !== null

      if (isLiveQuestion) {
        // Live question: agent is running and waiting for answer
        // Just resolve the promise - no need to add a user message
        // The answer is provided via updatedInput in the canUseTool callback
        // and the AskUserQuestion tool will complete with the answers embedded
        answer(currentChatId, answers)
      } else {
        // Historical question: agent is NOT running, need to continue chat with the answer
        // This happens when user navigated away and came back
        // Format answers with question text for display
        const answerPairs = Object.entries(answers)
          .map(([questionText, answerValue]) => {
            return `"${questionText}" = "${answerValue}"`
          })
          .join(', ')

        const formattedAnswers = `User answered: ${answerPairs}. Please continue with these answers.`

        continueChat(currentChatId, formattedAnswers)

        // Refresh messages after a short delay to show the user message
        setTimeout(() => refreshMessages(), 100)
      }
    },
    [currentChatId, project, currentQuestion, answer, continueChat, refreshMessages]
  )

  // Combine database messages with real-time agent messages
  // agentMessages contains messages added during the current session (tool calls, assistant responses)
  // These will be cleared when the agent completes and DB is refreshed
  const allMessages = useMemo(() => {
    // Get IDs from DB messages to avoid duplicates
    const dbMessageIds = new Set(messages.map((m) => m.id))
    // Filter out any agentMessages that are already in DB (shouldn't happen, but safety check)
    const newAgentMessages = agentMessages.filter((m) => !dbMessageIds.has(m.id))
    return [...messages, ...newAgentMessages]
  }, [messages, agentMessages])

  // Detect unanswered questions from message history (for when user navigates away and back)
  const pendingQuestionFromHistory = useMemo(() => {
    if (currentQuestion) return null // Already have an active question from events

    // Find the last tool message with AskUserQuestion that is still running (not completed)
    for (let i = allMessages.length - 1; i >= 0; i--) {
      const msg = allMessages[i]
      // If we hit a user message, no pending question
      if (msg.role === 'user') return null

      if (msg.role === 'tool' && msg.toolCalls) {
        try {
          const toolData = JSON.parse(msg.toolCalls)
          if (toolData.toolName === 'AskUserQuestion' && toolData.toolInput?.questions) {
            // Check if this tool has completed - if so, the question was already answered
            const toolStatus = toolData.status as string | undefined
            if (toolStatus === 'complete' || toolStatus === 'error') {
              // This question was already answered, no pending question
              return null
            }
            // Found an unanswered AskUserQuestion (status is 'running' or undefined)
            return {
              id: toolData.toolId || msg.id,
              questions: toolData.toolInput.questions
            } as QuestionData
          }
        } catch {
          // Invalid JSON, skip
        }
      }
    }
    return null
  }, [allMessages, currentQuestion])

  // Effective question to show (from events or from history)
  const effectiveQuestion = currentQuestion || pendingQuestionFromHistory
  const effectiveStatus = effectiveQuestion && !currentQuestion ? 'asking' : status

  // Loading state
  if (!project) {
    return (
      <div className="flex h-screen items-center justify-center bg-background">
        <HugeiconsIcon icon={Loading03Icon} className="size-6 animate-spin text-muted-foreground" />
      </div>
    )
  }

  return (
    <Tabs
      value={activeTab}
      onValueChange={(v) => setActiveTab(v as ActiveTab)}
      className="h-screen bg-background"
    >
      {/* Two-panel layout - no page header */}
      <ResizablePanelGroup direction="horizontal" className="h-full">
        {/* ===== LEFT PANEL - Chat ===== */}
        <ResizablePanel defaultSize={30} minSize={20}>
          <div className="flex h-full flex-col">
            {/* Left panel header: Back ... ChatSelector */}
            <header className="flex h-10 shrink-0 items-center justify-between border-b border-border/40 px-3">
              <button
                type="button"
                onClick={() => navigate('/')}
                className="flex size-8 items-center justify-center rounded-md text-muted-foreground hover:bg-accent/50 hover:text-foreground transition-colors"
              >
                <HugeiconsIcon icon={ArrowLeft01Icon} className="size-4" />
              </button>

              <ChatSelector
                chats={chats}
                currentChatId={currentChatId}
                onSelect={handleSwitchChat}
                onCreateNew={handleCreateChat}
              />
            </header>

            {/* Chat content */}
            <div className="flex-1 min-h-0">
              <ChatPanel
                messages={allMessages}
                streamingText={streamingText}
                status={effectiveStatus}
                currentToolCall={currentToolCall}
                currentQuestion={effectiveQuestion}
                workingDirectory={project?.workingDirectory}
                onSendMessage={handleSendMessage}
                onAnswer={handleAnswer}
                onAbort={() => currentChatId && abort(currentChatId)}
              />
            </div>
          </div>
        </ResizablePanel>

        <ResizableHandle withHandle />

        {/* ===== RIGHT PANEL - Preview/Code ===== */}
        <ResizablePanel defaultSize={70} minSize={40}>
          <div className="flex h-full flex-col">
            {/* Right panel header: Tabs ... URL bar (preview only) ... Status */}
            <header className="flex h-10 shrink-0 items-center justify-between border-b border-border/40 px-3">
              {/* Left: Tab switchers */}
              <div className="flex items-center rounded-lg bg-muted/40 p-0.5">
                <button
                  type="button"
                  onClick={() => setActiveTab('preview')}
                  className={cn(
                    'flex items-center gap-1.5 rounded-md px-3 py-1 text-xs font-medium transition-all',
                    activeTab === 'preview'
                      ? 'bg-background text-foreground shadow-sm'
                      : 'text-muted-foreground hover:text-foreground'
                  )}
                >
                  <HugeiconsIcon icon={Globe02Icon} className="size-3.5" />
                  Preview
                </button>
                <button
                  type="button"
                  onClick={() => setActiveTab('code')}
                  className={cn(
                    'flex items-center gap-1.5 rounded-md px-3 py-1 text-xs font-medium transition-all',
                    activeTab === 'code'
                      ? 'bg-background text-foreground shadow-sm'
                      : 'text-muted-foreground hover:text-foreground'
                  )}
                >
                  <HugeiconsIcon icon={CodeFolderIcon} className="size-3.5" />
                  Code
                </button>
              </div>

              {/* Center: URL bar with nav controls - only in Preview tab, not for Expo */}
              {activeTab === 'preview' && serverFramework !== 'expo' && (
                <div className="flex items-center gap-1 rounded-lg bg-muted/30 px-1 py-0.5">
                  <button
                    type="button"
                    onClick={() => previewRef.current?.goBack()}
                    className="flex size-6 items-center justify-center rounded text-muted-foreground hover:bg-accent/50 transition-colors disabled:opacity-30"
                    title="Back"
                  >
                    <HugeiconsIcon icon={ArrowLeft01Icon} className="size-3" />
                  </button>
                  <button
                    type="button"
                    onClick={() => previewRef.current?.goForward()}
                    className="flex size-6 items-center justify-center rounded text-muted-foreground hover:bg-accent/50 transition-colors disabled:opacity-30"
                    title="Forward"
                  >
                    <svg className="size-3" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                      <path d="M9 18l6-6-6-6" />
                    </svg>
                  </button>
                  <button
                    type="button"
                    onClick={() => previewRef.current?.reload()}
                    className="flex size-6 items-center justify-center rounded text-muted-foreground hover:bg-accent/50 transition-colors disabled:opacity-30"
                    title="Reload"
                  >
                    <svg className="size-3" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                      <path d="M23 4v6h-6M1 20v-6h6M3.51 9a9 9 0 0114.85-3.36L23 10M1 14l4.64 4.36A9 9 0 0020.49 15" />
                    </svg>
                  </button>
                  <div className="flex items-center gap-1.5 px-2 min-w-[120px] max-w-[200px]">
                    <HugeiconsIcon icon={Globe02Icon} className="size-3 text-muted-foreground/50 shrink-0" />
                    <span className="text-[11px] text-muted-foreground/70 font-mono truncate">
                      {previewRef.current?.getCurrentUrl() || serverUrl || 'localhost'}
                    </span>
                  </div>
                </div>
              )}

              {/* Right: Status indicator */}
              <div className="flex items-center gap-1.5 rounded-full bg-muted/30 px-2.5 py-1">
                <span
                  className={cn(
                    'size-1.5 rounded-full',
                    serverStatus === 'running' && 'bg-emerald-500',
                    serverStatus === 'starting' && 'bg-amber-500 animate-pulse',
                    serverStatus === 'error' && 'bg-red-500',
                    serverStatus === 'idle' && 'bg-muted-foreground/40'
                  )}
                />
                <span className="text-[11px] text-muted-foreground capitalize">
                  {serverStatus}
                </span>
              </div>
            </header>

            {/* Content area */}
            <div className="flex-1 min-h-0">
              <TabsContent value="preview" className="h-full m-0 data-[state=inactive]:hidden">
                <PreviewPanel
                  ref={previewRef}
                  serverStatus={serverStatus}
                  url={serverUrl}
                  logs={serverLogs}
                  error={serverError}
                  framework={project?.framework}
                  expoQrUrl={serverExpoQrUrl}
                  workingDirectory={project?.workingDirectory}
                  onStart={handleStartServer}
                  onClearLogs={clearLogs}
                  onLaunchSimulator={handleLaunchSimulator}
                />
              </TabsContent>

              <TabsContent value="code" className="h-full m-0 data-[state=inactive]:hidden">
                <CodePanel
                  files={files}
                  filesLoading={filesLoading}
                  selectedFile={selectedFile}
                  fileContent={fileContent}
                  isLoadingFile={isLoadingFile}
                  onSelectFile={setSelectedFile}
                  onSaveFile={handleSaveFile}
                  onRefreshFiles={refreshFiles}
                />
              </TabsContent>
            </div>
          </div>
        </ResizablePanel>
      </ResizablePanelGroup>
    </Tabs>
  )
}
