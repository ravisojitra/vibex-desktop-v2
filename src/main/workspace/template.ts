/**
 * Template Service - Fetches and applies project boilerplates
 */

import { writeFileSync, mkdirSync, existsSync } from 'fs'
import { join, dirname } from 'path'
import { spawn } from 'child_process'

// ============================================================================
// Types
// ============================================================================

export type Framework = 'nextjs' | 'expo'
export type TemplateType = 'nextjs' | 'nextjs-fullstack' | 'expo' | 'expo-supabase'

interface TemplateFile {
  content: string
  encoding: 'base64' | 'utf-8'
}

type TemplateStructure = Record<string, TemplateFile>

// ============================================================================
// Constants
// ============================================================================

const TEMPLATE_URLS: Record<TemplateType, string> = {
  nextjs: 'https://vghovygstyglkwteiaqp.supabase.co/storage/v1/object/public/test/nextjs.json',
  'nextjs-fullstack': 'https://vghovygstyglkwteiaqp.supabase.co/storage/v1/object/public/test/nextjs-fullstack.json',
  expo: 'https://vghovygstyglkwteiaqp.supabase.co/storage/v1/object/public/test/expo.json',
  'expo-supabase': 'https://vghovygstyglkwteiaqp.supabase.co/storage/v1/object/public/test/expo-supabase.json'
}

// ============================================================================
// Template Service
// ============================================================================

/**
 * Fetch a template JSON from the remote URL
 */
async function fetchTemplate(templateType: TemplateType): Promise<TemplateStructure> {
  const url = TEMPLATE_URLS[templateType]
  const response = await fetch(url)

  if (!response.ok) {
    throw new Error(`Failed to fetch template: ${response.status} ${response.statusText}`)
  }

  const template = await response.json() as TemplateStructure
  return template
}

/**
 * Write a single file from the template to disk
 */
function writeTemplateFile(
  filePath: string,
  file: TemplateFile,
  workingDirectory: string
): void {
  const fullPath = join(workingDirectory, filePath)
  const dir = dirname(fullPath)

  // Create directory if it doesn't exist
  if (!existsSync(dir)) {
    mkdirSync(dir, { recursive: true })
  }

  // Decode content based on encoding
  let content: string | Buffer
  if (file.encoding === 'base64') {
    content = Buffer.from(file.content, 'base64')
  } else {
    content = file.content
  }

  writeFileSync(fullPath, content)
}

/**
 * Apply a template to a working directory
 */
async function applyTemplate(
  templateType: TemplateType,
  workingDirectory: string
): Promise<void> {
  const template = await fetchTemplate(templateType)

  // Create the working directory if it doesn't exist
  if (!existsSync(workingDirectory)) {
    mkdirSync(workingDirectory, { recursive: true })
  }

  // Write all files from the template
  for (const [filePath, file] of Object.entries(template)) {
    writeTemplateFile(filePath, file, workingDirectory)
  }
}

/**
 * Determine which template to use based on framework and analysis results
 */
function getTemplateType(framework: Framework, needsAuth: boolean, needsDatabase: boolean): TemplateType {
  if (framework === 'expo') {
    return (needsAuth || needsDatabase) ? 'expo-supabase' : 'expo'
  }
  return (needsAuth || needsDatabase) ? 'nextjs-fullstack' : 'nextjs'
}

// ============================================================================
// Dependency Installation
// ============================================================================

/**
 * Check if a command is available on the system
 */
function isCommandAvailable(command: string): Promise<boolean> {
  return new Promise((resolve) => {
    const child = spawn(process.platform === 'win32' ? 'where' : 'which', [command], {
      stdio: 'pipe',
      shell: true
    })

    child.on('close', (code) => {
      resolve(code === 0)
    })

    child.on('error', () => {
      resolve(false)
    })
  })
}

/**
 * Run a package manager install command
 */
function runInstall(
  packageManager: 'bun' | 'npm',
  cwd: string,
  timeout = 120_000
): Promise<void> {
  return new Promise((resolve, reject) => {
    let timedOut = false

    const args = packageManager === 'bun' ? ['install'] : ['install', '--legacy-peer-deps']
    const child = spawn(packageManager, args, {
      cwd,
      stdio: 'pipe',
      shell: true
    })

    const timeoutId = setTimeout(() => {
      timedOut = true
      child.kill('SIGTERM')
      reject(new Error(`${packageManager} install timed out after ${timeout / 1000} seconds`))
    }, timeout)

    let stderr = ''

    child.stderr?.on('data', (data) => {
      stderr += data.toString()
    })

    child.on('close', (code) => {
      clearTimeout(timeoutId)
      if (timedOut) return

      if (code === 0) {
        resolve()
      } else {
        reject(new Error(`${packageManager} install failed with code ${code}: ${stderr}`))
      }
    })

    child.on('error', (err) => {
      clearTimeout(timeoutId)
      if (timedOut) return
      reject(err)
    })
  })
}

/**
 * Install dependencies using bun (preferred) or npm (fallback)
 */
async function installDependencies(cwd: string): Promise<{ packageManager: 'bun' | 'npm' }> {
  const hasBun = await isCommandAvailable('bun')

  if (hasBun) {
    await runInstall('bun', cwd)
    return { packageManager: 'bun' }
  }

  // Fallback to npm
  const hasNpm = await isCommandAvailable('npm')
  if (!hasNpm) {
    throw new Error('Neither bun nor npm is available. Please install bun or Node.js.')
  }

  await runInstall('npm', cwd)
  return { packageManager: 'npm' }
}

/**
 * Set up boilerplate for a project based on framework and analysis results
 */
export async function setupBoilerplate(
  workingDirectory: string,
  framework: Framework,
  needsAuth: boolean,
  needsDatabase: boolean
): Promise<{ templateType: TemplateType; filesWritten: number; packageManager: 'bun' | 'npm'; framework: Framework }> {
  const templateType = getTemplateType(framework, needsAuth, needsDatabase)
  const template = await fetchTemplate(templateType)

  // Create the working directory if it doesn't exist
  if (!existsSync(workingDirectory)) {
    mkdirSync(workingDirectory, { recursive: true })
  }

  // Write all files from the template
  let filesWritten = 0
  for (const [filePath, file] of Object.entries(template)) {
    writeTemplateFile(filePath, file, workingDirectory)
    filesWritten++
  }

  // Install dependencies (bun preferred, npm fallback)
  const { packageManager } = await installDependencies(workingDirectory)

  return { templateType, filesWritten, packageManager, framework }
}

export { applyTemplate, fetchTemplate, getTemplateType }
