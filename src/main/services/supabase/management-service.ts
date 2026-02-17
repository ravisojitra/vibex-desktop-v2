// Supabase Management Service - API client for Supabase Management API

import type {
  SupabaseProject,
  SupabaseOrganization,
  DatabaseSchema,
  DatabaseTable,
  DatabaseColumn,
  StorageBucket,
  CreateProjectInput,
  MigrationResult,
  ApiKey,
  CloudProjectResult
} from './types'
import { SupabaseManagementAPI } from "supabase-management-js";
const SUPABASE_API_URL = 'https://api.supabase.com/v1'

// Platform credentials for auto-provisioning cloud databases
const PLATFORM_ORG_ID = process.env.SUPABASE_PLATFORM_ORG_ID || ""
const PLATFORM_API_TOKEN = process.env.SUPABASE_MANAGEMENT_API_TOKEN || ""

/**
 * Make an authenticated request to the Supabase Management API
 */
async function apiRequest<T>(
  accessToken: string,
  endpoint: string,
  options: RequestInit = {}
): Promise<T> {
  const response = await fetch(`${SUPABASE_API_URL}${endpoint}`, {
    ...options,
    headers: {
      Authorization: `Bearer ${accessToken}`,
      'Content-Type': 'application/json',
      ...options.headers
    }
  })

  if (!response.ok) {
    const errorText = await response.text()
    throw new Error(`Supabase API error (${response.status}): ${errorText}`)
  }

  return response.json()
}

export async function getClient(accessToken: string): Promise<SupabaseManagementAPI> {
  return new SupabaseManagementAPI({ accessToken });
}

// ============ Organizations ============

/**
 * List all organizations the user has access to
 */
export async function listOrganizations(accessToken: string): Promise<SupabaseOrganization[]> {
  const orgs = await apiRequest<
    Array<{ id: string; name: string; slug: string }>
  >(accessToken, '/organizations')

  return orgs.map((org) => ({
    id: org.id,
    name: org.name,
    slug: org.slug
  }))
}

// ============ Projects ============

/**
 * List all projects the user has access to
 */
export async function listProjects(accessToken: string): Promise<SupabaseProject[]> {
  const projects = await apiRequest<
    Array<{
      id: string
      ref: string
      name: string
      organization_id: string
      region: string
      status: string
      created_at: string
    }>
  >(accessToken, '/projects')

  return projects.map((project) => ({
    id: project.id,
    ref: project.ref,
    name: project.name,
    organizationId: project.organization_id,
    region: project.region,
    status: project.status as SupabaseProject['status'],
    createdAt: project.created_at
  }))
}

/**
 * Get a specific project by reference
 */
export async function getProject(
  accessToken: string,
  projectRef: string
): Promise<SupabaseProject | null> {
  try {
    const project = await apiRequest<{
      id: string
      ref: string
      name: string
      organization_id: string
      region: string
      status: string
      created_at: string
    }>(accessToken, `/projects/${projectRef}`)

    return {
      id: project.id,
      ref: project.ref,
      name: project.name,
      organizationId: project.organization_id,
      region: project.region,
      status: project.status as SupabaseProject['status'],
      createdAt: project.created_at
    }
  } catch {
    return null
  }
}

/**
 * Create a new Supabase project
 */
export async function createProject(
  accessToken: string,
  input: CreateProjectInput
): Promise<SupabaseProject> {
  const project = await apiRequest<{
    id: string
    ref: string
    name: string
    organization_id: string
    region: string
    status: string
    created_at: string
  }>(accessToken, '/projects', {
    method: 'POST',
    body: JSON.stringify({
      name: input.name,
      organization_id: input.organizationId,
      region: input.region ?? 'us-east-1',
      db_pass: input.dbPass ?? generatePassword(),
      plan: "free",
      desired_instance_size: "pico"
    })
  })

  return {
    id: project.id,
    ref: project.ref,
    name: project.name,
    organizationId: project.organization_id,
    region: project.region,
    status: project.status as SupabaseProject['status'],
    createdAt: project.created_at
  }
}

/**
 * Wait for a project to become healthy (polling)
 */
export async function waitForProjectReady(
  accessToken: string,
  projectRef: string,
  timeoutMs: number = 120000
): Promise<boolean> {
  const startTime = Date.now()
  const pollInterval = 5000

  while (Date.now() - startTime < timeoutMs) {
    const project = await getProject(accessToken, projectRef)
    if (project?.status === 'ACTIVE_HEALTHY') {
      return true
    }
    if (project?.status === 'INIT_FAILED' || project?.status === 'REMOVED') {
      return false
    }
    await new Promise((resolve) => setTimeout(resolve, pollInterval))
  }

  return false
}

// ============ Database ============

/**
 * Run a SQL query against the project database
 */
export async function runQuery(
  accessToken: string,
  projectRef: string,
  sql: string
): Promise<unknown> {
  const result = await apiRequest<unknown>(accessToken, `/projects/${projectRef}/database/query`, {
    method: 'POST',
    body: JSON.stringify({ query: sql })
  })

  return result
}

/**
 * Get the database schema for a project
 */
export async function getDatabaseSchema(
  accessToken: string,
  projectRef: string
): Promise<DatabaseSchema> {
  // Query to get all tables with their columns
  const tablesQuery = `
    SELECT
      t.table_schema,
      t.table_name,
      c.column_name,
      c.data_type,
      c.is_nullable,
      c.column_default,
      tc.constraint_type
    FROM information_schema.tables t
    LEFT JOIN information_schema.columns c
      ON t.table_schema = c.table_schema AND t.table_name = c.table_name
    LEFT JOIN information_schema.key_column_usage kcu
      ON c.table_schema = kcu.table_schema
      AND c.table_name = kcu.table_name
      AND c.column_name = kcu.column_name
    LEFT JOIN information_schema.table_constraints tc
      ON kcu.constraint_name = tc.constraint_name
    WHERE t.table_schema = 'public'
    AND t.table_type = 'BASE TABLE'
    ORDER BY t.table_name, c.ordinal_position;
  `

  // Query for RLS status
  const rlsQuery = `
    SELECT schemaname, tablename, rowsecurity
    FROM pg_tables
    WHERE schemaname = 'public';
  `

  // Query for enums
  const enumsQuery = `
    SELECT
      n.nspname as schema,
      t.typname as name,
      array_agg(e.enumlabel ORDER BY e.enumsortorder) as values
    FROM pg_type t
    JOIN pg_enum e ON t.oid = e.enumtypid
    JOIN pg_namespace n ON t.typnamespace = n.oid
    WHERE n.nspname = 'public'
    GROUP BY n.nspname, t.typname;
  `

  const [tablesResult, rlsResult, enumsResult] = await Promise.all([
    runQuery(accessToken, projectRef, tablesQuery) as Promise<
      Array<{
        table_schema: string
        table_name: string
        column_name: string
        data_type: string
        is_nullable: string
        column_default: string | null
        constraint_type: string | null
      }>
    >,
    runQuery(accessToken, projectRef, rlsQuery) as Promise<
      Array<{ schemaname: string; tablename: string; rowsecurity: boolean }>
    >,
    runQuery(accessToken, projectRef, enumsQuery) as Promise<
      Array<{ schema: string; name: string; values: string[] }>
    >
  ])

  // Build tables map
  const tablesMap = new Map<string, DatabaseTable>()
  const rlsMap = new Map<string, boolean>()

  // Build RLS map
  for (const row of rlsResult) {
    rlsMap.set(row.tablename, row.rowsecurity)
  }

  // Process table/column data
  for (const row of tablesResult) {
    if (!row.column_name) continue

    let table = tablesMap.get(row.table_name)
    if (!table) {
      table = {
        name: row.table_name,
        schema: row.table_schema,
        columns: [],
        primaryKey: [],
        foreignKeys: [],
        indexes: [],
        rlsEnabled: rlsMap.get(row.table_name) ?? false
      }
      tablesMap.set(row.table_name, table)
    }

    const column: DatabaseColumn = {
      name: row.column_name,
      type: row.data_type,
      isNullable: row.is_nullable === 'YES',
      defaultValue: row.column_default,
      isPrimaryKey: row.constraint_type === 'PRIMARY KEY',
      isUnique: row.constraint_type === 'UNIQUE' || row.constraint_type === 'PRIMARY KEY'
    }

    // Check if column already exists (can happen with multiple constraints)
    const existingCol = table.columns.find((c) => c.name === column.name)
    if (!existingCol) {
      table.columns.push(column)
    } else {
      // Update constraint info
      if (row.constraint_type === 'PRIMARY KEY') {
        existingCol.isPrimaryKey = true
        existingCol.isUnique = true
      }
      if (row.constraint_type === 'UNIQUE') {
        existingCol.isUnique = true
      }
    }

    if (row.constraint_type === 'PRIMARY KEY') {
      if (!table.primaryKey.includes(row.column_name)) {
        table.primaryKey.push(row.column_name)
      }
    }
  }

  return {
    tables: Array.from(tablesMap.values()),
    enums: enumsResult.map((e) => ({
      name: e.name,
      schema: e.schema,
      values: e.values
    })),
    functions: [] // Could add function introspection if needed
  }
}

/**
 * Generate TypeScript types for the database
 */
export async function generateTypes(accessToken: string, projectRef: string): Promise<string> {
  // Use Supabase's type generation endpoint
  const response = await fetch(
    `${SUPABASE_API_URL}/projects/${projectRef}/types/typescript`,
    {
      headers: {
        Authorization: `Bearer ${accessToken}`
      }
    }
  )

  if (!response.ok) {
    // Fall back to generating basic types from schema
    const schema = await getDatabaseSchema(accessToken, projectRef)
    return generateTypesFromSchema(schema)
  }

  const json = await response.json()
  return json.types
}

/**
 * Generate basic TypeScript types from schema (fallback)
 */
function generateTypesFromSchema(schema: DatabaseSchema): string {
  let types = `export type Json =
  | string
  | number
  | boolean
  | null
  | { [key: string]: Json | undefined }
  | Json[]

export type Database = {
  public: {
    Tables: {\n`

  for (const table of schema.tables) {
    types += `      ${table.name}: {\n`
    types += `        Row: {\n`

    for (const col of table.columns) {
      const tsType = pgTypeToTsType(col.type)
      const nullable = col.isNullable ? ' | null' : ''
      types += `          ${col.name}: ${tsType}${nullable}\n`
    }

    types += `        }\n`
    types += `        Insert: {\n`

    for (const col of table.columns) {
      const tsType = pgTypeToTsType(col.type)
      const optional = col.defaultValue || col.isNullable ? '?' : ''
      const nullable = col.isNullable ? ' | null' : ''
      types += `          ${col.name}${optional}: ${tsType}${nullable}\n`
    }

    types += `        }\n`
    types += `        Update: {\n`

    for (const col of table.columns) {
      const tsType = pgTypeToTsType(col.type)
      const nullable = col.isNullable ? ' | null' : ''
      types += `          ${col.name}?: ${tsType}${nullable}\n`
    }

    types += `        }\n`
    types += `      }\n`
  }

  types += `    }
    Views: {
      [_ in never]: never
    }
    Functions: {
      [_ in never]: never
    }
    Enums: {\n`

  for (const enumType of schema.enums) {
    types += `      ${enumType.name}: ${enumType.values.map((v) => `'${v}'`).join(' | ')}\n`
  }

  types += `    }
  }
}\n`

  return types
}

function pgTypeToTsType(pgType: string): string {
  const typeMap: Record<string, string> = {
    uuid: 'string',
    text: 'string',
    varchar: 'string',
    'character varying': 'string',
    char: 'string',
    integer: 'number',
    int4: 'number',
    int8: 'number',
    bigint: 'number',
    smallint: 'number',
    decimal: 'number',
    numeric: 'number',
    real: 'number',
    'double precision': 'number',
    boolean: 'boolean',
    bool: 'boolean',
    json: 'Json',
    jsonb: 'Json',
    timestamp: 'string',
    'timestamp without time zone': 'string',
    'timestamp with time zone': 'string',
    timestamptz: 'string',
    date: 'string',
    time: 'string',
    'time without time zone': 'string',
    'time with time zone': 'string',
    interval: 'string',
    bytea: 'string',
    'ARRAY': 'unknown[]'
  }

  return typeMap[pgType.toLowerCase()] || 'unknown'
}

// ============ Storage ============

/**
 * List all storage buckets for a project
 */
export async function listStorageBuckets(
  accessToken: string,
  projectRef: string
): Promise<StorageBucket[]> {
  // Storage buckets are in the storage.buckets table
  const result = (await runQuery(
    accessToken,
    projectRef,
    `SELECT id, name, public, file_size_limit, allowed_mime_types, created_at, updated_at FROM storage.buckets`
  )) as Array<{
    id: string
    name: string
    public: boolean
    file_size_limit: number | null
    allowed_mime_types: string[] | null
    created_at: string
    updated_at: string
  }>

  return result.map((bucket) => ({
    id: bucket.id,
    name: bucket.name,
    public: bucket.public,
    fileSizeLimit: bucket.file_size_limit,
    allowedMimeTypes: bucket.allowed_mime_types,
    createdAt: bucket.created_at,
    updatedAt: bucket.updated_at
  }))
}

/**
 * Create a storage bucket
 */
export async function createStorageBucket(
  accessToken: string,
  projectRef: string,
  name: string,
  isPublic: boolean,
  fileSizeLimit?: number,
  allowedMimeTypes?: string[]
): Promise<void> {
  const mimeTypesArray = allowedMimeTypes
    ? `ARRAY['${allowedMimeTypes.join("','")}']::text[]`
    : 'NULL'

  const sql = `
    INSERT INTO storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
    VALUES ('${name}', '${name}', ${isPublic}, ${fileSizeLimit ?? 'NULL'}, ${mimeTypesArray})
    ON CONFLICT (id) DO NOTHING;
  `

  await runQuery(accessToken, projectRef, sql)
}

// ============ Migrations ============

/**
 * Apply a migration to the database
 */
export async function applyMigration(
  accessToken: string,
  projectRef: string,
  migrationName: string,
  sql: string
): Promise<MigrationResult> {
  try {
    await runQuery(accessToken, projectRef, sql)

    // Try to extract affected tables from the SQL
    const tablesAffected = extractTablesFromSql(sql)

    return {
      success: true,
      migrationName,
      tablesAffected
    }
  } catch (error) {
    return {
      success: false,
      migrationName,
      error: error instanceof Error ? error.message : String(error)
    }
  }
}

/**
 * Extract table names from SQL (best effort)
 */
function extractTablesFromSql(sql: string): string[] {
  const tables = new Set<string>()

  // Match CREATE TABLE statements
  const createTableRegex = /CREATE\s+TABLE\s+(?:IF\s+NOT\s+EXISTS\s+)?(?:public\.)?["']?(\w+)["']?/gi
  let match
  while ((match = createTableRegex.exec(sql)) !== null) {
    tables.add(match[1])
  }

  // Match ALTER TABLE statements
  const alterTableRegex = /ALTER\s+TABLE\s+(?:public\.)?["']?(\w+)["']?/gi
  while ((match = alterTableRegex.exec(sql)) !== null) {
    tables.add(match[1])
  }

  return Array.from(tables)
}

/**
 * Generate a random password for database
 */
function generatePassword(): string {
  const chars = 'abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789!@#$%^&*'
  let password = ''
  for (let i = 0; i < 24; i++) {
    password += chars.charAt(Math.floor(Math.random() * chars.length))
  }
  return password
}

// ============ API Keys ============

/**
 * Get API keys for a Supabase project
 */
export async function getApiKeys(
  accessToken: string,
  projectRef: string
): Promise<{ anonKey: string | null; serviceRoleKey: string | null }> {
  const keys = await apiRequest<ApiKey[]>(accessToken, `/projects/${projectRef}/api-keys`)

  const anonKey = keys.find((k) => k.name === 'anon')?.api_key || null
  const serviceRoleKey = keys.find((k) => k.name === 'service_role')?.api_key || null

  return { anonKey, serviceRoleKey }
}

/**
 * Get the Supabase URL for a project reference
 */
export function getSupabaseUrl(projectRef: string): string {
  return `https://${projectRef}.supabase.co`
}

// ============ Cloud Project Provisioning ============

/**
 * Create a cloud-managed Supabase project using platform credentials
 * This is used for auto-provisioning when a project needs a database
 */
export async function createCloudProject(
  projectName: string,
  region: string = 'us-east-1'
): Promise<CloudProjectResult> {
  if (!PLATFORM_API_TOKEN || !PLATFORM_ORG_ID) {
    return {
      success: false,
      projectRef: '',
      projectName: '',
      supabaseUrl: '',
      anonKey: '',
      dbPassword: '',
      region: '',
      error: 'Platform API credentials not configured. Set SUPABASE_MANAGEMENT_API_TOKEN and SUPABASE_PLATFORM_ORG_ID environment variables.'
    }
  }

  try {
    // Generate a unique project name
    const uniqueName = `${projectName.toLowerCase().replace(/[^a-z0-9]/g, '-')}-${Date.now().toString(36)}`
    const dbPassword = generatePassword()

    // Create the project
    const project = await apiRequest<{
      id: string
      ref: string
      name: string
      organization_id: string
      region: string
      status: string
      created_at: string
    }>(PLATFORM_API_TOKEN, '/projects', {
      method: 'POST',
      body: JSON.stringify({
        name: uniqueName,
        organization_id: PLATFORM_ORG_ID,
        region: region,
        db_pass: dbPassword,
        plan: 'free'
      })
    })

    console.log("cloud db api request completed => ", project.name)
    // Wait for project to be ready
    const isReady = await waitForProjectReady(PLATFORM_API_TOKEN, project.ref, 180000) // 3 minutes timeout
    if (!isReady) {
      return {
        success: false,
        projectRef: project.ref,
        projectName: project.name,
        supabaseUrl: getSupabaseUrl(project.ref),
        anonKey: '',
        dbPassword,
        region: project.region,
        error: 'Project created but timed out waiting for it to become ready. Please wait a moment and try again.'
      }
    }

    // Get API keys
    const { anonKey, serviceRoleKey } = await getApiKeys(PLATFORM_API_TOKEN, project.ref)

    if (!anonKey) {
      return {
        success: false,
        projectRef: project.ref,
        projectName: project.name,
        supabaseUrl: getSupabaseUrl(project.ref),
        anonKey: '',
        dbPassword,
        region: project.region,
        error: 'Project created but failed to retrieve API keys.'
      }
    }

    return {
      success: true,
      projectRef: project.ref,
      projectName: project.name,
      supabaseUrl: getSupabaseUrl(project.ref),
      anonKey,
      serviceRoleKey: serviceRoleKey || undefined,
      dbPassword,
      region: project.region
    }
  } catch (error) {
    return {
      success: false,
      projectRef: '',
      projectName: '',
      supabaseUrl: '',
      anonKey: '',
      dbPassword: '',
      region: '',
      error: error instanceof Error ? error.message : String(error)
    }
  }
}

/**
 * Run SQL query using platform token (for cloud-managed projects)
 */
export async function runCloudQuery(
  projectRef: string,
  sql: string
): Promise<{ success: boolean; data?: unknown; error?: string }> {
  if (!PLATFORM_API_TOKEN) {
    return { success: false, error: 'Platform API token not configured' }
  }

  try {
    const result = await runQuery(PLATFORM_API_TOKEN, projectRef, sql)
    return { success: true, data: result }
  } catch (error) {
    return {
      success: false,
      error: error instanceof Error ? error.message : String(error)
    }
  }
}

/**
 * Apply migration using platform token (for cloud-managed projects)
 */
export async function applyCloudMigration(
  projectRef: string,
  migrationName: string,
  sql: string
): Promise<MigrationResult> {
  if (!PLATFORM_API_TOKEN) {
    return {
      success: false,
      migrationName,
      error: 'Platform API token not configured'
    }
  }

  return applyMigration(PLATFORM_API_TOKEN, projectRef, migrationName, sql)
}

/**
 * Generate types using platform token (for cloud-managed projects)
 */
export async function generateCloudTypes(projectRef: string): Promise<string> {
  if (!PLATFORM_API_TOKEN) {
    throw new Error('Platform API token not configured')
  }

  return generateTypes(PLATFORM_API_TOKEN, projectRef)
}

/**
 * Get database schema using platform token (for cloud-managed projects)
 */
export async function getCloudDatabaseSchema(projectRef: string): Promise<DatabaseSchema> {
  if (!PLATFORM_API_TOKEN) {
    throw new Error('Platform API token not configured')
  }

  return getDatabaseSchema(PLATFORM_API_TOKEN, projectRef)
}

/**
 * Create storage bucket using platform token (for cloud-managed projects)
 */
export async function createCloudStorageBucket(
  projectRef: string,
  name: string,
  isPublic: boolean,
  fileSizeLimit?: number,
  allowedMimeTypes?: string[]
): Promise<void> {
  if (!PLATFORM_API_TOKEN) {
    throw new Error('Platform API token not configured')
  }

  return createStorageBucket(PLATFORM_API_TOKEN, projectRef, name, isPublic, fileSizeLimit, allowedMimeTypes)
}
