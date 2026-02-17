import { tool, createSdkMcpServer } from "@anthropic-ai/claude-agent-sdk"
import { z } from "zod"
import { existsSync, mkdirSync, writeFileSync } from "fs"
import { join, dirname } from "path"
import { getDatabase } from "../db"
import {
  getDatabaseSchema,
  applyMigration,
  generateTypes
} from "../services/supabase"

// Platform token for cloud-managed projects
const PLATFORM_API_TOKEN = process.env.SUPABASE_MANAGEMENT_API_TOKEN || ""

export interface SupabaseToolContext {
  projectId: string
  workingDirectory: string
}

/**
 * Get Supabase credentials for a project
 * For cloud-managed projects, uses the platform token
 */
function getSupabaseCredentials(projectId: string): {
  projectRef: string | null
  anonKey: string | null
  accessToken: string | null
  supabaseUrl: string | null
} {
  const db = getDatabase()
  const connection = db.getSupabaseConnection(projectId)
  return {
    projectRef: connection?.supabaseProjectRef ?? null,
    anonKey: connection?.anonKey ?? null,
    supabaseUrl: connection?.supabaseUrl ?? null,
    accessToken: connection?.isCloudManaged ? PLATFORM_API_TOKEN : connection?.accessToken ?? null
  }
}

/**
 * Create Supabase MCP server with project context
 */
export function createSupabaseMCPServer(context: SupabaseToolContext) {
  const { projectId, workingDirectory } = context

  return createSdkMcpServer({
    name: "supabase-tools",
    version: "1.0.0",
    tools: [
      // ========================================================================
      // get_database_schema
      // ========================================================================
      tool(
        "get_database_schema",
        `Get the current database schema from Supabase. Call this first to understand existing tables.`,
        {},
        async () => {
          const { projectRef, accessToken } = getSupabaseCredentials(projectId)
          console.log("calling get database schema tool => ", {
            projectRef,
            accessToken
          })
          if (!accessToken || !projectRef) {
            return {
              content: [
                {
                  type: 'text',
                  text: 'Supabase not configured for this project. Database auto-provisioning may have failed.'
                }
              ]
            }
          }

          try {
            const schema = await getDatabaseSchema(accessToken, projectRef)
            console.log("we got the project schema => ", schema.tables.length)
            if (schema.tables.length === 0) {
              return {
                content: [
                  {
                    type: 'text',
                    text: 'Database is empty. No tables found in the public schema. Use apply_migration to create tables.'
                  }
                ]
              }
            }

            const tablesInfo = schema.tables
              .map((t) => {
                const cols = t.columns
                  .map(
                    (c) =>
                      `    - ${c.name}: ${c.type}${c.isPrimaryKey ? ' (PK)' : ''}${c.isNullable ? '' : ' NOT NULL'}`
                  )
                  .join('\n')
                return `  ${t.name}${t.rlsEnabled ? ' [RLS]' : ''}:\n${cols}`
              })
              .join('\n\n')

            return {
              content: [
                {
                  type: 'text',
                  text: `Database Schema:\n\n${tablesInfo}`
                }
              ]
            }
          } catch (error) {
            return {
              content: [
                {
                  type: 'text',
                  text: `Failed to get schema: ${error instanceof Error ? error.message : String(error)}`
                }
              ]
            }
          }
        }
      ),

      // ========================================================================
      // apply_migration
      // ========================================================================
      tool(
        "apply_migration",
        `Apply a SQL migration to the Supabase database. This executes SQL DIRECTLY on the database.
Use for: Creating tables, Adding columns, Creating indexes, Setting up RLS policies, Creating storage buckets (via INSERT INTO storage.buckets), Any schema changes.
The SQL is executed immediately - no .sql files are created.`,
        {
          migrationName: z.string().describe('Short name for this migration (e.g., create_tasks_table)'),
          sql: z.string().describe('The SQL to execute. Can include multiple statements.'),
          description: z.string().describe('Human-readable description of what this migration does')
        },
        async (args) => {
          const { projectRef, accessToken } = getSupabaseCredentials(projectId)
          const { migrationName, sql } = args

          console.log("calling get database apply migration tool => ", {
            projectRef,
            accessToken,
            migrationName
          })

          if (!accessToken || !projectRef) {
            return {
              content: [{ type: 'text', text: 'Supabase not configured for this project.' }]
            }
          }

          try {
            const result = await applyMigration(accessToken, projectRef, migrationName, sql)

            if (!result.success) {
              console.log("database apply migration tool failed => ", {
                error: result.error
              })
              return {
                content: [{ type: 'text', text: `Migration failed: ${result.error}` }]
              }
            }

            // Generate and write TypeScript types
            try {
              const types = await generateTypes(accessToken, projectRef)
              const typesPath = join(workingDirectory, 'lib/supabase/database.types.ts')
              const typesDir = dirname(typesPath)

              if (!existsSync(typesDir)) {
                mkdirSync(typesDir, { recursive: true })
              }
              writeFileSync(typesPath, types, 'utf-8')
            } catch (typeError) {
              console.error('Failed to generate types:', typeError)
            }

            return {
              content: [
                {
                  type: 'text',
                  text: `Migration "${migrationName}" applied successfully.\nTables affected: ${result.tablesAffected?.join(', ') || 'none detected'}\nTypeScript types have been regenerated.`
                }
              ]
            }
          } catch (error) {
            return {
              content: [
                {
                  type: 'text',
                  text: `Migration failed: ${error instanceof Error ? error.message : String(error)}`
                }
              ]
            }
          }
        }
      ),

      // ========================================================================
      // deploy_edge_function
      // ========================================================================
      tool(
        "deploy_edge_function",
        `Deploy a Supabase Edge Function. Edge functions are serverless functions that run on the edge.
Use for: Custom API endpoints, Webhook handlers, Background processing, External API integrations`,
        {
          functionName: z.string().describe('Name of the edge function (will be the URL path)'),
          functionCode: z.string().describe('The Deno/TypeScript code for the function'),
          description: z.string().describe('What this function does')
        },
        async (args) => {
          const { projectRef, accessToken, supabaseUrl } = getSupabaseCredentials(projectId)
          const { functionName, functionCode } = args

          if (!accessToken || !projectRef) {
            return {
              content: [{ type: 'text', text: 'Supabase not configured for this project.' }]
            }
          }

          try {
            const response = await fetch(
              `https://api.supabase.com/v1/projects/${projectRef}/functions/${functionName}`,
              {
                method: 'POST',
                headers: {
                  Authorization: `Bearer ${accessToken}`,
                  'Content-Type': 'application/json'
                },
                body: JSON.stringify({
                  name: functionName,
                  body: functionCode,
                  verify_jwt: false
                })
              }
            )

            if (!response.ok) {
              const errorText = await response.text()
              return {
                content: [{ type: 'text', text: `Failed to deploy edge function: ${errorText}` }]
              }
            }

            const functionUrl = supabaseUrl
              ? `${supabaseUrl}/functions/v1/${functionName}`
              : `https://${projectRef}.supabase.co/functions/v1/${functionName}`

            return {
              content: [
                {
                  type: 'text',
                  text: `Edge function "${functionName}" deployed successfully.\nURL: ${functionUrl}`
                }
              ]
            }
          } catch (error) {
            return {
              content: [
                {
                  type: 'text',
                  text: `Failed to deploy edge function: ${error instanceof Error ? error.message : String(error)}`
                }
              ]
            }
          }
        }
      )
    ]
  })
}
