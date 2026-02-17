// Supabase Service Types

export type SupabaseConnectionState = 'not_connected' | 'connected_no_project' | 'configured'

export interface SupabaseConnection {
    id: string
    projectId: string // VibeX project ID
    supabaseProjectRef: string | null
    supabaseProjectName: string | null
    connectionStatus: SupabaseConnectionState
    accessToken: string | null
    refreshToken: string | null
    expiresAt: string | null
    organizationId: string | null
    createdAt: string
    updatedAt: string
}

export interface SupabaseProject {
    id: string
    ref: string
    name: string
    organizationId: string
    region: string
    status: 'ACTIVE_HEALTHY' | 'ACTIVE_UNHEALTHY' | 'COMING_UP' | 'GOING_DOWN' | 'INACTIVE' | 'INIT_FAILED' | 'REMOVED' | 'RESTORING' | 'UNKNOWN' | 'UPGRADING' | 'PAUSING' | 'PAUSED'
    createdAt: string
}

export interface SupabaseOrganization {
    id: string
    name: string
    slug: string
}

export interface DatabaseTable {
    name: string
    schema: string
    columns: DatabaseColumn[]
    primaryKey: string[]
    foreignKeys: ForeignKey[]
    indexes: TableIndex[]
    rlsEnabled: boolean
}

export interface DatabaseColumn {
    name: string
    type: string
    isNullable: boolean
    defaultValue: string | null
    isPrimaryKey: boolean
    isUnique: boolean
}

export interface ForeignKey {
    columnName: string
    referencedTable: string
    referencedColumn: string
    onDelete: string
    onUpdate: string
}

export interface TableIndex {
    name: string
    columns: string[]
    isUnique: boolean
}

export interface DatabaseSchema {
    tables: DatabaseTable[]
    enums: DatabaseEnum[]
    functions: DatabaseFunction[]
}

export interface DatabaseEnum {
    name: string
    schema: string
    values: string[]
}

export interface DatabaseFunction {
    name: string
    schema: string
    returnType: string
    arguments: string
}

export interface StorageBucket {
    id: string
    name: string
    public: boolean
    fileSizeLimit: number | null
    allowedMimeTypes: string[] | null
    createdAt: string
    updatedAt: string
}

export interface MigrationResult {
    success: boolean
    migrationName: string
    error?: string
    tablesAffected?: string[]
}

export interface CreateProjectInput {
    name: string
    organizationId: string
    region?: string
    dbPass?: string
}

export interface CreateBucketInput {
    name: string
    isPublic: boolean
    fileSizeLimit?: number
    allowedMimeTypes?: string[]
}

// API Key types
export interface ApiKey {
    id: string
    name: string
    type: string
    api_key: string
    prefix: string
    description: string
    secret_jwt_template?: {
        role: string
    }
    inserted_at: string
    updated_at: string
    hash: string
}

// Cloud project provisioning result
export interface CloudProjectResult {
    success: boolean
    projectRef: string
    projectName: string
    supabaseUrl: string
    anonKey: string
    serviceRoleKey?: string
    dbPassword: string
    region: string
    error?: string
}

// OAuth types
export interface OAuthTokenResponse {
    access_token: string
    refresh_token: string
    expires_in: number
    token_type: string
}

export interface OAuthState {
    projectId: string
    redirectUri: string
    timestamp: number
}