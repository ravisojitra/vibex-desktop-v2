import { useState, useEffect, useCallback } from 'react'
import type { Project, CreateProject, UpdateProject } from './../../../preload/index.d'

interface UseProjectsReturn {
  projects: Project[]
  loading: boolean
  error: Error | null
  refresh: () => Promise<void>
  createProject: (data: CreateProject) => Promise<Project>
  updateProject: (id: string, data: UpdateProject) => Promise<Project | null>
  deleteProject: (id: string) => Promise<boolean>
  getProject: (id: string) => Promise<Project | null>
}

export function useProjects(): UseProjectsReturn {
  const [projects, setProjects] = useState<Project[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<Error | null>(null)

  const refresh = useCallback(async () => {
    try {
      setLoading(true)
      setError(null)
      const data = await window.api.db.projects.list()
      setProjects(data)
    } catch (err) {
      setError(err instanceof Error ? err : new Error('Failed to fetch projects'))
    } finally {
      setLoading(false)
    }
  }, [])

  const createProject = useCallback(async (data: CreateProject): Promise<Project> => {
    const project = await window.api.db.projects.create(data)
    setProjects((prev) => [project, ...prev])
    return project
  }, [])

  const updateProject = useCallback(
    async (id: string, data: UpdateProject): Promise<Project | null> => {
      const updated = await window.api.db.projects.update(id, data)
      if (updated) {
        setProjects((prev) => prev.map((p) => (p.id === id ? updated : p)))
      }
      return updated
    },
    []
  )

  const deleteProject = useCallback(async (id: string): Promise<boolean> => {
    const success = await window.api.db.projects.delete(id)
    if (success) {
      setProjects((prev) => prev.filter((p) => p.id !== id))
    }
    return success
  }, [])

  const getProject = useCallback(async (id: string): Promise<Project | null> => {
    return window.api.db.projects.get(id)
  }, [])

  useEffect(() => {
    refresh()
  }, [refresh])

  return {
    projects,
    loading,
    error,
    refresh,
    createProject,
    updateProject,
    deleteProject,
    getProject
  }
}
