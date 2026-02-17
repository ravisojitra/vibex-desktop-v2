/**
 * Project Service - Handles project directory creation and setup
 */

import { app } from 'electron'
import { join } from 'path'
import { mkdirSync, existsSync } from 'fs'
import { setupBoilerplate, type TemplateType, type Framework } from './template'

// ============================================================================
// Helpers
// ============================================================================

/**
 * Convert a string to a URL-friendly slug
 */
function slugify(text: string): string {
  return text
    .toLowerCase()
    .trim()
    .replace(/[^\w\s-]/g, '')
    .replace(/[\s_-]+/g, '-')
    .replace(/^-+|-+$/g, '')
}

/**
 * Generate a short unique ID for folder names
 */
function generateShortId(): string {
  return Date.now().toString(36) + Math.random().toString(36).slice(2, 6)
}

/**
 * Get the default project directory path with unique suffix
 */
export function getDefaultProjectDir(projectName: string): string {
  const homeDir = app.getPath('home')
  const slug = slugify(projectName)
  const uniqueId = generateShortId()
  return join(homeDir, 'vibex-projects', `${slug}-${uniqueId}`)
}

/**
 * Get the vibex projects root directory
 */
export function getProjectsRootDir(): string {
  return join(app.getPath('home'), 'vibex-projects')
}

// ============================================================================
// Project Setup
// ============================================================================

export interface ProjectSetupOptions {
  projectName: string
  framework: Framework
  needsAuth: boolean
  needsDatabase: boolean
  workingDirectory?: string // Optional: if not provided, will use default
}

export interface ProjectSetupResult {
  workingDirectory: string
  templateType: TemplateType
  filesWritten: number
  framework: Framework
}

/**
 * Set up a new project directory with boilerplate
 */
export async function setupProject(options: ProjectSetupOptions): Promise<ProjectSetupResult> {
  const { projectName, framework, needsAuth, needsDatabase } = options

  // Determine working directory
  const workingDirectory = options.workingDirectory || getDefaultProjectDir(projectName)

  // Ensure the vibex-projects root directory exists
  const rootDir = getProjectsRootDir()
  if (!existsSync(rootDir)) {
    mkdirSync(rootDir, { recursive: true })
  }

  // Create the project directory
  if (!existsSync(workingDirectory)) {
    mkdirSync(workingDirectory, { recursive: true })
  }

  // Set up the boilerplate
  const { templateType, filesWritten } = await setupBoilerplate(
    workingDirectory,
    framework,
    needsAuth,
    needsDatabase
  )

  return {
    workingDirectory,
    templateType,
    filesWritten,
    framework
  }
}
