/**
 * IPC Handlers - All IPC communication in one place
 */

import { ipcMain } from 'electron'
import { getDatabase, type CreateProject, type UpdateProject, type CreateChat, type UpdateChat, type CreateMessage } from './db'
import { getAgent, analyzeRequest, type RunOptions } from './agent'
import { listFiles, readFile, writeFile, fileExists, createDirectory, deleteFile, watchDirectory, unwatchDirectory, getLanguageId } from './workspace/files'
import { devServer } from './workspace/dev-server'
import { setupProject, getDefaultProjectDir, type ProjectSetupOptions } from './workspace/project'
import { autoProvisionSupabase, hasSupabaseConfigured, getSupabaseCredentials, type ProvisionOptions } from './services/supabase'

/**
 * Register all IPC handlers
 */
export function registerIpcHandlers(): void {
  const db = getDatabase()
  const agent = getAgent()

  // ==========================================================================
  // Database: Projects
  // ==========================================================================

  ipcMain.handle('db:projects:list', () => {
    return db.listProjects()
  })

  ipcMain.handle('db:projects:get', (_, id: string) => {
    return db.getProject(id)
  })

  ipcMain.handle('db:projects:create', (_, data: CreateProject) => {
    return db.createProject(data)
  })

  ipcMain.handle('db:projects:update', (_, id: string, data: UpdateProject) => {
    return db.updateProject(id, data)
  })

  ipcMain.handle('db:projects:delete', (_, id: string) => {
    return db.deleteProject(id)
  })

  // ==========================================================================
  // Database: Chats
  // ==========================================================================

  ipcMain.handle('db:chats:list', (_, projectId: string) => {
    return db.listChats(projectId)
  })

  ipcMain.handle('db:chats:get', (_, id: string) => {
    return db.getChat(id)
  })

  ipcMain.handle('db:chats:create', (_, data: CreateChat) => {
    return db.createChat(data)
  })

  ipcMain.handle('db:chats:update', (_, id: string, data: UpdateChat) => {
    return db.updateChat(id, data)
  })

  ipcMain.handle('db:chats:delete', (_, id: string) => {
    return db.deleteChat(id)
  })

  ipcMain.handle('db:chats:active', () => {
    return db.getActiveChats()
  })

  ipcMain.handle('db:chats:active-by-project', (_, projectId: string) => {
    return db.getActiveChatByProject(projectId)
  })

  // ==========================================================================
  // Database: Messages
  // ==========================================================================

  ipcMain.handle('db:messages:list', (_, chatId: string) => {
    return db.listMessages(chatId)
  })

  ipcMain.handle('db:messages:create', (_, data: CreateMessage) => {
    return db.createMessage(data)
  })

  // ==========================================================================
  // Agent
  // ==========================================================================

  ipcMain.handle('agent:analyze', async (_, prompt: string) => {
    return analyzeRequest(prompt)
  })

  ipcMain.handle('agent:run', async (_, chatId: string, options: RunOptions) => {
    return agent.run(chatId, options)
  })

  ipcMain.handle('agent:continue', async (_, chatId: string, message: string, images?: Array<{ data: string; mediaType: string; name?: string }>, targetAgent?: string) => {
    return agent.continue(chatId, message, images, targetAgent)
  })

  ipcMain.handle('agent:answer', (_, chatId: string, answers: Record<string, string>) => {
    agent.answer(chatId, answers)
  })

  ipcMain.handle('agent:abort', (_, chatId: string) => {
    agent.abort(chatId)
  })

  ipcMain.handle('agent:is-running', (_, chatId: string) => {
    return agent.isRunning(chatId)
  })

  ipcMain.handle('agent:sessions', () => {
    return agent.getActiveSessions()
  })

  ipcMain.handle('agent:session-by-project', (_, projectId: string) => {
    return agent.getActiveSessionByProject(projectId)
  })

  // ==========================================================================
  // Files
  // ==========================================================================

  ipcMain.handle('files:list', (_, directory: string) => {
    return listFiles(directory)
  })

  ipcMain.handle('files:read', (_, filePath: string, directory: string) => {
    return readFile(filePath, directory)
  })

  ipcMain.handle('files:write', (_, filePath: string, content: string, directory: string) => {
    writeFile(filePath, content, directory)
  })

  ipcMain.handle('files:exists', (_, filePath: string, directory: string) => {
    return fileExists(filePath, directory)
  })

  ipcMain.handle('files:mkdir', (_, dirPath: string, directory: string) => {
    createDirectory(dirPath, directory)
  })

  ipcMain.handle('files:delete', (_, filePath: string, directory: string) => {
    deleteFile(filePath, directory)
  })

  ipcMain.handle('files:language', (_, filePath: string) => {
    return getLanguageId(filePath)
  })

  ipcMain.handle('files:watch', (_, directory: string) => {
    watchDirectory(directory)
  })

  ipcMain.handle('files:unwatch', (_, directory: string) => {
    unwatchDirectory(directory)
  })

  // ==========================================================================
  // Project Setup
  // ==========================================================================

  ipcMain.handle('project:setup', async (_, options: ProjectSetupOptions) => {
    return setupProject(options)
  })

  ipcMain.handle('project:get-default-dir', (_, projectName: string) => {
    return getDefaultProjectDir(projectName)
  })

  // ==========================================================================
  // Dev Server
  // ==========================================================================

  ipcMain.handle('devserver:start', async (_, directory: string) => {
    return devServer.start(directory)
  })

  ipcMain.handle('devserver:stop', async () => {
    return devServer.stop()
  })

  ipcMain.handle('devserver:status', () => {
    return devServer.getStatus()
  })

  ipcMain.handle('devserver:output', () => {
    return devServer.getOutput()
  })

  ipcMain.handle('devserver:launch-simulator', async (_, platform: 'ios' | 'android', directory: string) => {
    const { spawn } = await import('child_process')
    const args = platform === 'ios' ? ['expo', 'start', '--ios'] : ['expo', 'start', '--android']
    spawn('npx', args, { cwd: directory, shell: true, detached: true, stdio: 'ignore' })
  })

  // ==========================================================================
  // Supabase
  // ==========================================================================

  ipcMain.handle('supabase:provision', async (_, options: ProvisionOptions) => {
    return autoProvisionSupabase(options)
  })

  ipcMain.handle('supabase:is-configured', (_, projectId: string) => {
    return hasSupabaseConfigured(projectId)
  })

  ipcMain.handle('supabase:get-credentials', (_, projectId: string) => {
    return getSupabaseCredentials(projectId)
  })

  ipcMain.handle('supabase:get-connection', (_, projectId: string) => {
    return db.getSupabaseConnection(projectId)
  })
}
