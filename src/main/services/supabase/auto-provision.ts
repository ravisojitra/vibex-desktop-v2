// Auto-provision Supabase - Creates a Supabase project automatically when database is needed
// This is called after analysis determines needsDatabase: true

import { writeFileSync, existsSync, readFileSync } from 'fs'
import { join } from 'path'
import { getDatabase } from '../../db'
import { createCloudProject } from './management-service'

export interface ProvisionResult {
  success: boolean
  projectRef?: string
  projectName?: string
  supabaseUrl?: string
  anonKey?: string
  error?: string
}

export interface ProvisionOptions {
  projectId: string
  projectName: string
  workingDirectory: string
}

/**
 * Auto-provision a Supabase project for a VibeX project
 * This is called automatically after analysis when needsDatabase is true
 */
export async function autoProvisionSupabase(options: ProvisionOptions): Promise<ProvisionResult> {
  const { projectId, projectName, workingDirectory } = options
  const db = getDatabase()

  // Check if already provisioned
  const existing = db.getSupabaseConnection(projectId)
  if (existing?.supabaseProjectRef && existing?.anonKey) {
    return {
      success: true,
      projectRef: existing.supabaseProjectRef,
      projectName: existing.supabaseProjectName || undefined,
      supabaseUrl: existing.supabaseUrl || undefined,
      anonKey: existing.anonKey
    }
  }

  // Create cloud project
  console.log("creating cloud project");
  console.time("createCloudProject")
  const result = await createCloudProject(projectName)
  console.timeEnd("createCloudProject")

  if (!result.success) {
    return {
      success: false,
      error: result.error
    }
  }

  // Store in database
  const existingConn = db.getSupabaseConnection(projectId);
  if (existingConn) {
    db.updateSupabaseConnection(projectId, {
      supabaseProjectRef: result.projectRef,
      supabaseProjectName: result.projectName,
      supabaseUrl: result.supabaseUrl,
      anonKey: result.anonKey,
      serviceRoleKey: result.serviceRoleKey,
      region: result.region,
      isCloudManaged: true,
      connectionStatus: 'configured'
    })
  } else {
    db.createSupabaseConnection({
      projectId,
      supabaseProjectRef: result.projectRef,
      supabaseProjectName: result.projectName,
      supabaseUrl: result.supabaseUrl,
      anonKey: result.anonKey,
      serviceRoleKey: result.serviceRoleKey || null,
      region: result.region,
      isCloudManaged: true,
      connectionStatus: 'configured',
      accessToken: null,
      refreshToken: null,
      expiresAt: null,
      organizationId: null
    })
  }

  // Write .env.local file
  writeEnvFile(workingDirectory, result.supabaseUrl, result.anonKey)

  return {
    success: true,
    projectRef: result.projectRef,
    projectName: result.projectName,
    supabaseUrl: result.supabaseUrl,
    anonKey: result.anonKey
  }
}

/**
 * Write Supabase credentials to .env.local file
 */
function writeEnvFile(workingDirectory: string, supabaseUrl: string, anonKey: string): void {
  const envPath = join(workingDirectory, '.env.local')
  let envContent = ''

  // Read existing .env.local if it exists
  if (existsSync(envPath)) {
    const existingContent = readFileSync(envPath, 'utf-8')
    // Remove existing Supabase vars if present
    envContent = existingContent
      .split('\n')
      .filter(line => !line.startsWith('NEXT_PUBLIC_SUPABASE_URL=') && !line.startsWith('NEXT_PUBLIC_SUPABASE_ANON_KEY='))
      .join('\n')
    if (envContent && !envContent.endsWith('\n')) {
      envContent += '\n'
    }
  }

  // Add Supabase credentials
  envContent += `NEXT_PUBLIC_SUPABASE_URL=${supabaseUrl}\n`
  envContent += `NEXT_PUBLIC_SUPABASE_ANON_KEY=${anonKey}\n`
  envContent += `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY=${anonKey}\n`

  writeFileSync(envPath, envContent, 'utf-8')
}

/**
 * Check if a project has Supabase configured
 */
export function hasSupabaseConfigured(projectId: string): boolean {
  const db = getDatabase()
  const connection = db.getSupabaseConnection(projectId)
  return !!(connection?.supabaseProjectRef && connection?.anonKey)
}

/**
 * Get Supabase credentials for a project
 */
export function getSupabaseCredentials(projectId: string): {
  projectRef: string | null
  supabaseUrl: string | null
  anonKey: string | null
} {
  const db = getDatabase()
  const connection = db.getSupabaseConnection(projectId)
  return {
    projectRef: connection?.supabaseProjectRef ?? null,
    supabaseUrl: connection?.supabaseUrl ?? null,
    anonKey: connection?.anonKey ?? null
  }
}
