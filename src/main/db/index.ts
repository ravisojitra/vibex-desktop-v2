import Database from 'better-sqlite3'
import { app } from 'electron'
import { join } from 'path'
import { readFileSync } from 'fs'

// ============================================================================
// Types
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

export type CreateProject = Omit<Project, 'createdAt' | 'updatedAt'>
export type UpdateProject = Partial<Omit<Project, 'id' | 'createdAt' | 'updatedAt'>>

export type CreateChat = Omit<Chat, 'createdAt' | 'updatedAt'>
export type UpdateChat = Partial<Omit<Chat, 'id' | 'projectId' | 'createdAt' | 'updatedAt'>>

export type CreateMessage = Omit<Message, 'createdAt'>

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

export type CreateSupabaseConnection = Omit<SupabaseConnection, 'id' | 'createdAt' | 'updatedAt' | 'connectionStatus'> & {
  connectionStatus?: SupabaseConnection['connectionStatus']
}
export type UpdateSupabaseConnection = Partial<Omit<SupabaseConnection, 'id' | 'projectId' | 'createdAt' | 'updatedAt'>>

// ============================================================================
// Database Row Types (SQLite uses snake_case)
// ============================================================================

interface ProjectRow {
  id: string
  name: string
  working_directory: string
  framework: string
  has_auth: number
  has_database: number
  supabase_project_id: string | null
  created_at: number
  updated_at: number
}

interface ChatRow {
  id: string
  project_id: string
  title: string
  session_id: string | null
  status: string
  is_background: number
  created_at: number
  updated_at: number
}

interface MessageRow {
  id: string
  chat_id: string
  role: string
  content: string
  tool_calls: string | null
  created_at: number
}

interface SupabaseConnectionRow {
  id: string
  project_id: string
  supabase_project_ref: string | null
  supabase_project_name: string | null
  supabase_url: string | null
  anon_key: string | null
  service_role_key: string | null
  region: string | null
  is_cloud_managed: number
  connection_status: string
  access_token: string | null
  refresh_token: string | null
  expires_at: string | null
  organization_id: string | null
  created_at: number
  updated_at: number
}

// ============================================================================
// Row Mappers
// ============================================================================

function mapProjectRow(row: ProjectRow): Project {
  return {
    id: row.id,
    name: row.name,
    workingDirectory: row.working_directory,
    framework: (row.framework || 'nextjs') as Framework,
    hasAuth: row.has_auth === 1,
    hasDatabase: row.has_database === 1,
    supabaseProjectId: row.supabase_project_id,
    createdAt: row.created_at,
    updatedAt: row.updated_at
  }
}

function mapChatRow(row: ChatRow): Chat {
  return {
    id: row.id,
    projectId: row.project_id,
    title: row.title,
    sessionId: row.session_id,
    status: row.status as Chat['status'],
    isBackground: row.is_background === 1,
    createdAt: row.created_at,
    updatedAt: row.updated_at
  }
}

function mapMessageRow(row: MessageRow): Message {
  return {
    id: row.id,
    chatId: row.chat_id,
    role: row.role as Message['role'],
    content: row.content,
    toolCalls: row.tool_calls,
    createdAt: row.created_at
  }
}

function mapSupabaseConnectionRow(row: SupabaseConnectionRow): SupabaseConnection {
  return {
    id: row.id,
    projectId: row.project_id,
    supabaseProjectRef: row.supabase_project_ref,
    supabaseProjectName: row.supabase_project_name,
    supabaseUrl: row.supabase_url,
    anonKey: row.anon_key,
    serviceRoleKey: row.service_role_key,
    region: row.region,
    isCloudManaged: row.is_cloud_managed === 1,
    connectionStatus: row.connection_status as SupabaseConnection['connectionStatus'],
    accessToken: row.access_token,
    refreshToken: row.refresh_token,
    expiresAt: row.expires_at,
    organizationId: row.organization_id,
    createdAt: row.created_at,
    updatedAt: row.updated_at
  }
}

// ============================================================================
// Database Class
// ============================================================================

export class DatabaseService {
  private db: Database.Database

  constructor() {
    const dbPath = join(app.getPath('userData'), 'vibex.db')
    this.db = new Database(dbPath)
    this.db.pragma('journal_mode = WAL')
    this.db.pragma('foreign_keys = ON')
    this.init()
  }

  private init(): void {
    const schemaPath = join(__dirname, 'schema.sql')
    try {
      const schema = readFileSync(schemaPath, 'utf-8')
      this.db.exec(schema)
      this.runMigrations()
    } catch {
      // Schema file not found in production, use inline schema
      this.db.exec(`
        CREATE TABLE IF NOT EXISTS projects (
          id TEXT PRIMARY KEY,
          name TEXT NOT NULL,
          working_directory TEXT NOT NULL,
          framework TEXT NOT NULL DEFAULT 'nextjs',
          has_auth INTEGER DEFAULT 0,
          has_database INTEGER DEFAULT 0,
          supabase_project_id TEXT,
          created_at INTEGER DEFAULT (unixepoch()),
          updated_at INTEGER DEFAULT (unixepoch())
        );

        CREATE TABLE IF NOT EXISTS chats (
          id TEXT PRIMARY KEY,
          project_id TEXT NOT NULL REFERENCES projects(id) ON DELETE CASCADE,
          title TEXT NOT NULL,
          session_id TEXT,
          status TEXT DEFAULT 'idle',
          is_background INTEGER DEFAULT 0,
          created_at INTEGER DEFAULT (unixepoch()),
          updated_at INTEGER DEFAULT (unixepoch())
        );

        CREATE TABLE IF NOT EXISTS messages (
          id TEXT PRIMARY KEY,
          chat_id TEXT NOT NULL REFERENCES chats(id) ON DELETE CASCADE,
          role TEXT NOT NULL,
          content TEXT NOT NULL,
          tool_calls TEXT,
          created_at INTEGER DEFAULT (unixepoch())
        );

        CREATE TABLE IF NOT EXISTS supabase_connections (
          id TEXT PRIMARY KEY,
          project_id TEXT NOT NULL UNIQUE,
          supabase_project_ref TEXT,
          supabase_project_name TEXT,
          supabase_url TEXT,
          anon_key TEXT,
          service_role_key TEXT,
          region TEXT,
          is_cloud_managed INTEGER DEFAULT 1,
          connection_status TEXT NOT NULL DEFAULT 'not_connected',
          access_token TEXT,
          refresh_token TEXT,
          expires_at TEXT,
          organization_id TEXT,
          created_at INTEGER DEFAULT (unixepoch()),
          updated_at INTEGER DEFAULT (unixepoch()),
          FOREIGN KEY (project_id) REFERENCES projects(id) ON DELETE CASCADE
        );

        CREATE INDEX IF NOT EXISTS idx_chats_project ON chats(project_id);
        CREATE INDEX IF NOT EXISTS idx_chats_status ON chats(status);
        CREATE INDEX IF NOT EXISTS idx_messages_chat ON messages(chat_id);
        CREATE INDEX IF NOT EXISTS idx_messages_created ON messages(created_at);
        CREATE INDEX IF NOT EXISTS idx_supabase_connections_project ON supabase_connections(project_id);
      `)
      this.runMigrations()
    }
  }

  private runMigrations(): void {
    // Migration: Add framework column to existing projects table
    try {
      this.db.exec(`ALTER TABLE projects ADD COLUMN framework TEXT NOT NULL DEFAULT 'nextjs'`)
    } catch {
      // Column already exists, ignore the error
    }
  }

  // ==========================================================================
  // Projects
  // ==========================================================================

  listProjects(): Project[] {
    const rows = this.db
      .prepare('SELECT * FROM projects ORDER BY updated_at DESC')
      .all() as ProjectRow[]
    return rows.map(mapProjectRow)
  }

  getProject(id: string): Project | null {
    const row = this.db
      .prepare('SELECT * FROM projects WHERE id = ?')
      .get(id) as ProjectRow | undefined
    return row ? mapProjectRow(row) : null
  }

  createProject(data: CreateProject): Project {
    const now = Math.floor(Date.now() / 1000);

    console.log("adding working directory in database => ", data.workingDirectory)
    this.db
      .prepare(
        `INSERT INTO projects (id, name, working_directory, framework, has_auth, has_database, supabase_project_id, created_at, updated_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`
      )
      .run(
        data.id,
        data.name,
        data.workingDirectory,
        data.framework || 'nextjs',
        data.hasAuth ? 1 : 0,
        data.hasDatabase ? 1 : 0,
        data.supabaseProjectId,
        now,
        now
      )
    return this.getProject(data.id)!
  }

  updateProject(id: string, data: UpdateProject): Project | null {
    const fields: string[] = []
    const values: unknown[] = []

    if (data.name !== undefined) {
      fields.push('name = ?')
      values.push(data.name)
    }
    if (data.workingDirectory !== undefined) {
      fields.push('working_directory = ?')
      values.push(data.workingDirectory)
    }
    if (data.framework !== undefined) {
      fields.push('framework = ?')
      values.push(data.framework)
    }
    if (data.hasAuth !== undefined) {
      fields.push('has_auth = ?')
      values.push(data.hasAuth ? 1 : 0)
    }
    if (data.hasDatabase !== undefined) {
      fields.push('has_database = ?')
      values.push(data.hasDatabase ? 1 : 0)
    }
    if (data.supabaseProjectId !== undefined) {
      fields.push('supabase_project_id = ?')
      values.push(data.supabaseProjectId)
    }

    if (fields.length === 0) return this.getProject(id)

    fields.push('updated_at = ?')
    values.push(Math.floor(Date.now() / 1000))
    values.push(id)

    this.db.prepare(`UPDATE projects SET ${fields.join(', ')} WHERE id = ?`).run(...values)
    return this.getProject(id)
  }

  deleteProject(id: string): boolean {
    const result = this.db.prepare('DELETE FROM projects WHERE id = ?').run(id)
    return result.changes > 0
  }

  // ==========================================================================
  // Chats
  // ==========================================================================

  listChats(projectId: string): Chat[] {
    const rows = this.db
      .prepare('SELECT * FROM chats WHERE project_id = ? ORDER BY updated_at DESC')
      .all(projectId) as ChatRow[]
    return rows.map(mapChatRow)
  }

  getChat(id: string): Chat | null {
    const row = this.db.prepare('SELECT * FROM chats WHERE id = ?').get(id) as ChatRow | undefined
    return row ? mapChatRow(row) : null
  }

  createChat(data: CreateChat): Chat {
    const now = Math.floor(Date.now() / 1000)
    this.db
      .prepare(
        `INSERT INTO chats (id, project_id, title, session_id, status, is_background, created_at, updated_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?)`
      )
      .run(
        data.id,
        data.projectId,
        data.title,
        data.sessionId,
        data.status,
        data.isBackground ? 1 : 0,
        now,
        now
      )
    return this.getChat(data.id)!
  }

  updateChat(id: string, data: UpdateChat): Chat | null {
    const fields: string[] = []
    const values: unknown[] = []

    if (data.title !== undefined) {
      fields.push('title = ?')
      values.push(data.title)
    }
    if (data.sessionId !== undefined) {
      fields.push('session_id = ?')
      values.push(data.sessionId)
    }
    if (data.status !== undefined) {
      fields.push('status = ?')
      values.push(data.status)
    }
    if (data.isBackground !== undefined) {
      fields.push('is_background = ?')
      values.push(data.isBackground ? 1 : 0)
    }

    if (fields.length === 0) return this.getChat(id)

    fields.push('updated_at = ?')
    values.push(Math.floor(Date.now() / 1000))
    values.push(id)

    this.db.prepare(`UPDATE chats SET ${fields.join(', ')} WHERE id = ?`).run(...values)
    return this.getChat(id)
  }

  deleteChat(id: string): boolean {
    const result = this.db.prepare('DELETE FROM chats WHERE id = ?').run(id)
    return result.changes > 0
  }

  getActiveChats(): Chat[] {
    const rows = this.db
      .prepare("SELECT * FROM chats WHERE status IN ('working', 'asking') ORDER BY updated_at DESC")
      .all() as ChatRow[]
    return rows.map(mapChatRow)
  }

  getActiveChatByProject(projectId: string): Chat | null {
    const row = this.db
      .prepare(
        "SELECT * FROM chats WHERE project_id = ? AND status IN ('working', 'asking') ORDER BY updated_at DESC LIMIT 1"
      )
      .get(projectId) as ChatRow | undefined
    return row ? mapChatRow(row) : null
  }

  // ==========================================================================
  // Messages
  // ==========================================================================

  listMessages(chatId: string): Message[] {
    const rows = this.db
      .prepare('SELECT * FROM messages WHERE chat_id = ? ORDER BY created_at ASC')
      .all(chatId) as MessageRow[]
    return rows.map(mapMessageRow)
  }

  createMessage(data: CreateMessage): Message {
    const now = Math.floor(Date.now() / 1000)
    this.db
      .prepare(
        `INSERT INTO messages (id, chat_id, role, content, tool_calls, created_at)
         VALUES (?, ?, ?, ?, ?, ?)`
      )
      .run(data.id, data.chatId, data.role, data.content, data.toolCalls, now)

    // Update chat's updated_at
    this.db.prepare('UPDATE chats SET updated_at = ? WHERE id = ?').run(now, data.chatId)

    const row = this.db.prepare('SELECT * FROM messages WHERE id = ?').get(data.id) as MessageRow
    return mapMessageRow(row)
  }

  deleteMessage(id: string): boolean {
    const result = this.db.prepare('DELETE FROM messages WHERE id = ?').run(id)
    return result.changes > 0
  }

  // ==========================================================================
  // Supabase Connections
  // ==========================================================================

  getSupabaseConnection(projectId: string): SupabaseConnection | null {
    const row = this.db
      .prepare('SELECT * FROM supabase_connections WHERE project_id = ?')
      .get(projectId) as SupabaseConnectionRow | undefined
    return row ? mapSupabaseConnectionRow(row) : null
  }

  getSupabaseConnectionById(id: string): SupabaseConnection | null {
    const row = this.db
      .prepare('SELECT * FROM supabase_connections WHERE id = ?')
      .get(id) as SupabaseConnectionRow | undefined
    return row ? mapSupabaseConnectionRow(row) : null
  }

  createSupabaseConnection(data: CreateSupabaseConnection): SupabaseConnection {
    const now = Math.floor(Date.now() / 1000)
    const id = `supaconn_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`

    this.db
      .prepare(
        `INSERT INTO supabase_connections (
          id, project_id, supabase_project_ref, supabase_project_name, supabase_url,
          anon_key, service_role_key, region, is_cloud_managed, connection_status,
          access_token, refresh_token, expires_at, organization_id, created_at, updated_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
      )
      .run(
        id,
        data.projectId,
        data.supabaseProjectRef,
        data.supabaseProjectName,
        data.supabaseUrl,
        data.anonKey,
        data.serviceRoleKey,
        data.region,
        data.isCloudManaged ? 1 : 0,
        data.connectionStatus || 'not_connected',
        data.accessToken,
        data.refreshToken,
        data.expiresAt,
        data.organizationId,
        now,
        now
      )
    return this.getSupabaseConnectionById(id)!
  }

  updateSupabaseConnection(projectId: string, data: UpdateSupabaseConnection): SupabaseConnection | null {
    const fields: string[] = []
    const values: unknown[] = []

    if (data.supabaseProjectRef !== undefined) {
      fields.push('supabase_project_ref = ?')
      values.push(data.supabaseProjectRef)
    }
    if (data.supabaseProjectName !== undefined) {
      fields.push('supabase_project_name = ?')
      values.push(data.supabaseProjectName)
    }
    if (data.supabaseUrl !== undefined) {
      fields.push('supabase_url = ?')
      values.push(data.supabaseUrl)
    }
    if (data.anonKey !== undefined) {
      fields.push('anon_key = ?')
      values.push(data.anonKey)
    }
    if (data.serviceRoleKey !== undefined) {
      fields.push('service_role_key = ?')
      values.push(data.serviceRoleKey)
    }
    if (data.region !== undefined) {
      fields.push('region = ?')
      values.push(data.region)
    }
    if (data.isCloudManaged !== undefined) {
      fields.push('is_cloud_managed = ?')
      values.push(data.isCloudManaged ? 1 : 0)
    }
    if (data.connectionStatus !== undefined) {
      fields.push('connection_status = ?')
      values.push(data.connectionStatus)
    }
    if (data.accessToken !== undefined) {
      fields.push('access_token = ?')
      values.push(data.accessToken)
    }
    if (data.refreshToken !== undefined) {
      fields.push('refresh_token = ?')
      values.push(data.refreshToken)
    }
    if (data.expiresAt !== undefined) {
      fields.push('expires_at = ?')
      values.push(data.expiresAt)
    }
    if (data.organizationId !== undefined) {
      fields.push('organization_id = ?')
      values.push(data.organizationId)
    }

    if (fields.length === 0) return this.getSupabaseConnection(projectId)

    fields.push('updated_at = ?')
    values.push(Math.floor(Date.now() / 1000))
    values.push(projectId)

    this.db.prepare(`UPDATE supabase_connections SET ${fields.join(', ')} WHERE project_id = ?`).run(...values)
    return this.getSupabaseConnection(projectId)
  }

  deleteSupabaseConnection(projectId: string): boolean {
    const result = this.db.prepare('DELETE FROM supabase_connections WHERE project_id = ?').run(projectId)
    return result.changes > 0
  }

  // ==========================================================================
  // Cleanup
  // ==========================================================================

  close(): void {
    this.db.close()
  }
}

// Singleton instance
let dbInstance: DatabaseService | null = null

export function getDatabase(): DatabaseService {
  if (!dbInstance) {
    dbInstance = new DatabaseService()
  }
  return dbInstance
}

export function closeDatabase(): void {
  if (dbInstance) {
    dbInstance.close()
    dbInstance = null
  }
}
