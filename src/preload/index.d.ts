import { ElectronAPI } from '@electron-toolkit/preload'

// ============================================================================
// Core Types
// ============================================================================

export type Framework = 'nextjs' | 'expo'

export interface Project {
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

export interface Chat {
    id: string
    projectId: string
    title: string
    sessionId: string | null
    status: 'idle' | 'working' | 'asking' | 'error'
    isBackground: boolean
    createdAt: number
    updatedAt: number
}

export interface Message {
    id: string
    chatId: string
    role: 'user' | 'assistant' | 'tool'
    content: string
    toolCalls: string | null
    createdAt: number
}

export interface FileNode {
    name: string
    path: string
    type: 'file' | 'directory'
    children?: FileNode[]
}

export interface DevServerStatus {
    running: boolean
    url: string | null
    port: number | null
    directory: string | null
    framework?: Framework
    expoQrUrl?: string | null
}

export interface AnalysisResult {
    projectName: string
    needsAuth: boolean
    needsDatabase: boolean
}

export interface ActiveSession {
    chatId: string
    projectId: string
    projectName: string
    status: 'working' | 'asking'
    progressMessage: string
    startedAt: number
}

export interface QuestionOption {
    label: string
    description: string
}

export interface AskUserQuestion {
    question: string
    header: string
    options: QuestionOption[]
    multiSelect: boolean
}

export interface QuestionData {
    id: string
    questions: AskUserQuestion[]
}

export interface ImageAttachment {
    data: string        // base64 encoded image data (without data URL prefix)
    mediaType: string   // e.g., "image/png", "image/jpeg"
    name?: string       // optional filename
}

export interface AgentEvent {
    type: 'text' | 'tool_start' | 'tool_end' | 'thinking' | 'question' | 'done' | 'error' | 'message_complete'
    chatId: string
    data: unknown
}

export interface RunOptions {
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

export type CreateProject = Omit<Project, 'createdAt' | 'updatedAt'>
export type UpdateProject = Partial<Omit<Project, 'id' | 'createdAt' | 'updatedAt'>>
export type CreateChat = Omit<Chat, 'createdAt' | 'updatedAt'>
export type UpdateChat = Partial<Omit<Chat, 'id' | 'projectId' | 'createdAt' | 'updatedAt'>>
export type CreateMessage = Omit<Message, 'createdAt'>

export interface ProjectSetupOptions {
    projectName: string
    framework: Framework
    needsAuth: boolean
    needsDatabase: boolean
    workingDirectory?: string
}

export interface ProjectSetupResult {
    workingDirectory: string
    templateType: 'nextjs' | 'nextjs-fullstack' | 'expo' | 'expo-supabase'
    filesWritten: number
    framework: Framework
}

export interface SupabaseConnection {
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

export interface ProvisionOptions {
    projectId: string
    projectName: string
    workingDirectory: string
}

export interface ProvisionResult {
    success: boolean
    projectRef?: string
    projectName?: string
    supabaseUrl?: string
    anonKey?: string
    error?: string
}

export interface SupabaseCredentials {
    projectRef: string | null
    supabaseUrl: string | null
    anonKey: string | null
}

// ============================================================================
// API Interface
// ============================================================================

export interface Api {
    db: {
        projects: {
            list: () => Promise<Project[]>
            get: (id: string) => Promise<Project | null>
            create: (data: CreateProject) => Promise<Project>
            update: (id: string, data: UpdateProject) => Promise<Project | null>
            delete: (id: string) => Promise<boolean>
        }
        chats: {
            list: (projectId: string) => Promise<Chat[]>
            get: (id: string) => Promise<Chat | null>
            create: (data: CreateChat) => Promise<Chat>
            update: (id: string, data: UpdateChat) => Promise<Chat | null>
            delete: (id: string) => Promise<boolean>
            getActive: () => Promise<Chat[]>
            getActiveByProject: (projectId: string) => Promise<Chat | null>
        }
        messages: {
            list: (chatId: string) => Promise<Message[]>
            create: (data: CreateMessage) => Promise<Message>
        }
    }
    agent: {
        analyze: (prompt: string) => Promise<AnalysisResult>
        run: (chatId: string, options: RunOptions) => Promise<void>
        continue: (chatId: string, message: string, images?: ImageAttachment[], targetAgent?: string) => Promise<void>
        answer: (chatId: string, answers: Record<string, string>) => Promise<void>
        abort: (chatId: string) => Promise<void>
        isRunning: (chatId: string) => Promise<boolean>
        getSessions: () => Promise<ActiveSession[]>
        getSessionByProject: (projectId: string) => Promise<ActiveSession | null>
        onEvent: (callback: (event: AgentEvent) => void) => () => void
    }
    files: {
        list: (directory: string) => Promise<FileNode[]>
        read: (filePath: string, directory: string) => Promise<string>
        write: (filePath: string, content: string, directory: string) => Promise<void>
        exists: (filePath: string, directory: string) => Promise<boolean>
        mkdir: (dirPath: string, directory: string) => Promise<void>
        delete: (filePath: string, directory: string) => Promise<void>
        getLanguage: (filePath: string) => Promise<string>
        watch: (directory: string) => Promise<void>
        unwatch: (directory: string) => Promise<void>
        onChange: (
            callback: (data: { directory: string; event: { type: string; path: string } }) => void
        ) => () => void
    }
    devServer: {
        start: (directory: string) => Promise<DevServerStatus>
        stop: () => Promise<void>
        getStatus: () => Promise<DevServerStatus>
        getOutput: () => Promise<string[]>
        onEvent: (callback: (event: { type: string; data: unknown }) => void) => () => void
        launchSimulator: (platform: 'ios' | 'android', directory: string) => Promise<void>
    }
    project: {
        setup: (options: ProjectSetupOptions) => Promise<ProjectSetupResult>
        getDefaultDir: (projectName: string) => Promise<string>
    }
    supabase: {
        provision: (options: ProvisionOptions) => Promise<ProvisionResult>
        isConfigured: (projectId: string) => Promise<boolean>
        getCredentials: (projectId: string) => Promise<SupabaseCredentials>
        getConnection: (projectId: string) => Promise<SupabaseConnection | null>
    }
}

declare global {
    interface Window {
        electron: ElectronAPI
        api: Api
    }
}
