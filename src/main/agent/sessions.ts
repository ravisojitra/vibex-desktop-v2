/**
 * Session Tracker - Tracks active agent sessions for background builds
 */

export interface ActiveSession {
  chatId: string
  projectId: string
  projectName: string
  status: 'working' | 'asking'
  progressMessage: string
  startedAt: number
}

class SessionTracker {
  private sessions: Map<string, ActiveSession> = new Map()

  add(session: ActiveSession): void {
    this.sessions.set(session.chatId, session)
  }

  remove(chatId: string): void {
    this.sessions.delete(chatId)
  }

  get(chatId: string): ActiveSession | null {
    return this.sessions.get(chatId) ?? null
  }

  getByProject(projectId: string): ActiveSession | null {
    for (const session of this.sessions.values()) {
      if (session.projectId === projectId) {
        return session
      }
    }
    return null
  }

  getAll(): ActiveSession[] {
    return Array.from(this.sessions.values())
  }

  updateStatus(chatId: string, status: 'working' | 'asking', progressMessage?: string): void {
    const session = this.sessions.get(chatId)
    if (session) {
      session.status = status
      if (progressMessage !== undefined) {
        session.progressMessage = progressMessage
      }
    }
  }

  updateProgress(chatId: string, progressMessage: string): void {
    const session = this.sessions.get(chatId)
    if (session) {
      session.progressMessage = progressMessage
    }
  }

  isRunning(chatId: string): boolean {
    return this.sessions.has(chatId)
  }

  clear(): void {
    this.sessions.clear()
  }
}

// Singleton instance
export const sessionTracker = new SessionTracker()
