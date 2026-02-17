import { contextBridge, ipcRenderer } from 'electron'
import { electronAPI } from '@electron-toolkit/preload'

// Types for the API
type Framework = 'nextjs' | 'expo'

interface Project {
  id: string
  name: string
  workingDirectory: string
  framework: Framework
  hasAuth: boolean
  hasDatabase: boolean
  supabaseProjectId: string | null
  createdAt: number
  updatedAt: number
}

interface Chat {
  id: string
  projectId: string
  title: string
  sessionId: string | null
  status: 'idle' | 'working' | 'asking' | 'error'
  isBackground: boolean
  createdAt: number
  updatedAt: number
}

interface Message {
  id: string
  chatId: string
  role: 'user' | 'assistant' | 'tool'
  content: string
  toolCalls: string | null
  createdAt: number
}

interface FileNode {
  name: string
  path: string
  type: 'file' | 'directory'
  children?: FileNode[]
}

interface DevServerStatus {
  running: boolean
  url: string | null
  port: number | null
  directory: string | null
  framework?: Framework
  expoQrUrl?: string | null
}

interface AnalysisResult {
  projectName: string
  needsAuth: boolean
  needsDatabase: boolean
}

interface ActiveSession {
  chatId: string
  projectId: string
  projectName: string
  status: 'working' | 'asking'
  progressMessage: string
  startedAt: number
}

interface QuestionOption {
  label: string
  description: string
}

interface AskUserQuestion {
  question: string
  header: string
  options: QuestionOption[]
  multiSelect: boolean
}

interface QuestionData {
  id: string
  questions: AskUserQuestion[]
}

interface ImageAttachment {
  data: string        // base64 encoded image data (without data URL prefix)
  mediaType: string   // e.g., "image/png", "image/jpeg"
  name?: string       // optional filename
}

interface AgentEvent {
  type: 'text' | 'tool_start' | 'tool_end' | 'thinking' | 'question' | 'done' | 'error'
  chatId: string
  data: unknown
}

interface RunOptions {
  projectId: string
  projectName: string
  workingDirectory: string
  framework: Framework
  initialPrompt?: string
  initialImages?: ImageAttachment[]
  isInitialBuild?: boolean
  hasAuth?: boolean
  hasDatabase?: boolean
}

type CreateProject = Omit<Project, 'createdAt' | 'updatedAt'>
type UpdateProject = Partial<Omit<Project, 'id' | 'createdAt' | 'updatedAt'>>
type CreateChat = Omit<Chat, 'createdAt' | 'updatedAt'>
type UpdateChat = Partial<Omit<Chat, 'id' | 'projectId' | 'createdAt' | 'updatedAt'>>
type CreateMessage = Omit<Message, 'createdAt'>

interface ProjectSetupOptions {
  projectName: string
  framework: Framework
  needsAuth: boolean
  needsDatabase: boolean
  workingDirectory?: string
}

interface ProjectSetupResult {
  workingDirectory: string
  templateType: 'nextjs' | 'nextjs-fullstack' | 'expo' | 'expo-supabase'
  filesWritten: number
  framework: Framework
}

interface SupabaseConnection {
  id: string
  projectId: string
  supabaseProjectRef: string | null
  supabaseProjectName: string | null
  supabaseUrl: string | null
  anonKey: string | null
  serviceRoleKey: string | null
  region: string | null
  isCloudManaged: boolean
  connectionStatus: 'not_connected' | 'connected_no_project' | 'configured'
  accessToken: string | null
  refreshToken: string | null
  expiresAt: string | null
  organizationId: string | null
  createdAt: number
  updatedAt: number
}

interface ProvisionOptions {
  projectId: string
  projectName: string
  workingDirectory: string
}

interface ProvisionResult {
  success: boolean
  projectRef?: string
  projectName?: string
  supabaseUrl?: string
  anonKey?: string
  error?: string
}

interface SupabaseCredentials {
  projectRef: string | null
  supabaseUrl: string | null
  anonKey: string | null
}

// API object exposed to renderer
const api = {
  db: {
    projects: {
      list: (): Promise<Project[]> => ipcRenderer.invoke('db:projects:list'),
      get: (id: string): Promise<Project | null> => ipcRenderer.invoke('db:projects:get', id),
      create: (data: CreateProject): Promise<Project> => ipcRenderer.invoke('db:projects:create', data),
      update: (id: string, data: UpdateProject): Promise<Project | null> =>
        ipcRenderer.invoke('db:projects:update', id, data),
      delete: (id: string): Promise<boolean> => ipcRenderer.invoke('db:projects:delete', id)
    },
    chats: {
      list: (projectId: string): Promise<Chat[]> => ipcRenderer.invoke('db:chats:list', projectId),
      get: (id: string): Promise<Chat | null> => ipcRenderer.invoke('db:chats:get', id),
      create: (data: CreateChat): Promise<Chat> => ipcRenderer.invoke('db:chats:create', data),
      update: (id: string, data: UpdateChat): Promise<Chat | null> =>
        ipcRenderer.invoke('db:chats:update', id, data),
      delete: (id: string): Promise<boolean> => ipcRenderer.invoke('db:chats:delete', id),
      getActive: (): Promise<Chat[]> => ipcRenderer.invoke('db:chats:active'),
      getActiveByProject: (projectId: string): Promise<Chat | null> =>
        ipcRenderer.invoke('db:chats:active-by-project', projectId)
    },
    messages: {
      list: (chatId: string): Promise<Message[]> => ipcRenderer.invoke('db:messages:list', chatId),
      create: (data: CreateMessage): Promise<Message> => ipcRenderer.invoke('db:messages:create', data)
    }
  },
  agent: {
    analyze: (prompt: string): Promise<AnalysisResult> => ipcRenderer.invoke('agent:analyze', prompt),
    run: (chatId: string, options: RunOptions): Promise<void> =>
      ipcRenderer.invoke('agent:run', chatId, options),
    continue: (chatId: string, message: string, images?: ImageAttachment[], targetAgent?: string): Promise<void> =>
      ipcRenderer.invoke('agent:continue', chatId, message, images, targetAgent),
    answer: (chatId: string, answers: Record<string, string>): Promise<void> =>
      ipcRenderer.invoke('agent:answer', chatId, answers),
    abort: (chatId: string): Promise<void> => ipcRenderer.invoke('agent:abort', chatId),
    isRunning: (chatId: string): Promise<boolean> => ipcRenderer.invoke('agent:is-running', chatId),
    getSessions: (): Promise<ActiveSession[]> => ipcRenderer.invoke('agent:sessions'),
    getSessionByProject: (projectId: string): Promise<ActiveSession | null> =>
      ipcRenderer.invoke('agent:session-by-project', projectId),
    onEvent: (callback: (event: AgentEvent) => void): (() => void) => {
      const handler = (_: Electron.IpcRendererEvent, event: AgentEvent): void => callback(event)
      ipcRenderer.on('agent:event', handler)
      return () => ipcRenderer.off('agent:event', handler)
    }
  },
  files: {
    list: (directory: string): Promise<FileNode[]> => ipcRenderer.invoke('files:list', directory),
    read: (filePath: string, directory: string): Promise<string> =>
      ipcRenderer.invoke('files:read', filePath, directory),
    write: (filePath: string, content: string, directory: string): Promise<void> =>
      ipcRenderer.invoke('files:write', filePath, content, directory),
    exists: (filePath: string, directory: string): Promise<boolean> =>
      ipcRenderer.invoke('files:exists', filePath, directory),
    mkdir: (dirPath: string, directory: string): Promise<void> =>
      ipcRenderer.invoke('files:mkdir', dirPath, directory),
    delete: (filePath: string, directory: string): Promise<void> =>
      ipcRenderer.invoke('files:delete', filePath, directory),
    getLanguage: (filePath: string): Promise<string> => ipcRenderer.invoke('files:language', filePath),
    watch: (directory: string): Promise<void> => ipcRenderer.invoke('files:watch', directory),
    unwatch: (directory: string): Promise<void> => ipcRenderer.invoke('files:unwatch', directory),
    onChange: (
      callback: (data: { directory: string; event: { type: string; path: string } }) => void
    ): (() => void) => {
      const handler = (
        _: Electron.IpcRendererEvent,
        data: { directory: string; event: { type: string; path: string } }
      ): void => callback(data)
      ipcRenderer.on('files:change', handler)
      return () => ipcRenderer.off('files:change', handler)
    }
  },
  devServer: {
    start: (directory: string): Promise<DevServerStatus> =>
      ipcRenderer.invoke('devserver:start', directory),
    stop: (): Promise<void> => ipcRenderer.invoke('devserver:stop'),
    getStatus: (): Promise<DevServerStatus> => ipcRenderer.invoke('devserver:status'),
    getOutput: (): Promise<string[]> => ipcRenderer.invoke('devserver:output'),
    onEvent: (
      callback: (event: { type: string; data: unknown }) => void
    ): (() => void) => {
      const handler = (
        _: Electron.IpcRendererEvent,
        event: { type: string; data: unknown }
      ): void => callback(event)
      ipcRenderer.on('devserver:event', handler)
      return () => ipcRenderer.off('devserver:event', handler)
    },
    launchSimulator: (platform: 'ios' | 'android', directory: string): Promise<void> =>
      ipcRenderer.invoke('devserver:launch-simulator', platform, directory)
  },
  project: {
    setup: (options: ProjectSetupOptions): Promise<ProjectSetupResult> =>
      ipcRenderer.invoke('project:setup', options),
    getDefaultDir: (projectName: string): Promise<string> =>
      ipcRenderer.invoke('project:get-default-dir', projectName)
  },
  supabase: {
    provision: (options: ProvisionOptions): Promise<ProvisionResult> =>
      ipcRenderer.invoke('supabase:provision', options),
    isConfigured: (projectId: string): Promise<boolean> =>
      ipcRenderer.invoke('supabase:is-configured', projectId),
    getCredentials: (projectId: string): Promise<SupabaseCredentials> =>
      ipcRenderer.invoke('supabase:get-credentials', projectId),
    getConnection: (projectId: string): Promise<SupabaseConnection | null> =>
      ipcRenderer.invoke('supabase:get-connection', projectId)
  }
}

// Use `contextBridge` APIs to expose Electron APIs to
// renderer only if context isolation is enabled
if (process.contextIsolated) {
  try {
    contextBridge.exposeInMainWorld('electron', electronAPI)
    contextBridge.exposeInMainWorld('api', api)
  } catch (error) {
    console.error(error)
  }
} else {
  // @ts-ignore (define in dts)
  window.electron = electronAPI
  // @ts-ignore (define in dts)
  window.api = api
}
