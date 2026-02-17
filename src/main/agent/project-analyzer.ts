/**
 * Project Analyzer - Analyzes user requests to determine project requirements
 */

import { z } from 'zod'

// ============================================================================
// Types
// ============================================================================

export const AnalysisSchema = z.object({
  projectName: z.string(),
  needsAuth: z.boolean(),
  needsDatabase: z.boolean()
})

export type AnalysisResult = z.infer<typeof AnalysisSchema>

// ============================================================================
// Helpers
// ============================================================================

/**
 * Derive a fallback project name from the prompt
 */
function deriveProjectNameFallback(prompt: string): string {
  // Extract key nouns/concepts from the prompt
  const words = prompt
    .toLowerCase()
    .replace(/[^\w\s]/g, '')
    .split(/\s+/)
    .filter((w) => w.length > 3)

  // Common words to exclude
  const stopWords = new Set([
    'want',
    'need',
    'make',
    'build',
    'create',
    'that',
    'with',
    'have',
    'this',
    'will',
    'should',
    'would',
    'could',
    'please',
    'help',
    'like',
    'using',
    'application',
    'website',
    'system'
  ])

  const meaningfulWords = words.filter((w) => !stopWords.has(w)).slice(0, 2)

  if (meaningfulWords.length === 0) {
    return 'New Project'
  }

  // Title case the words
  return meaningfulWords.map((w) => w.charAt(0).toUpperCase() + w.slice(1)).join(' ')
}

// ============================================================================
// Main Analyzer
// ============================================================================

/**
 * Analyze a user's project request to determine requirements
 */
export async function analyzeRequest(prompt: string): Promise<AnalysisResult> {
  try {
    const { query } = await import('@anthropic-ai/claude-agent-sdk')

    const schema = {
      type: 'object' as const,
      properties: {
        projectName: {
          type: 'string' as const,
          description:
            'A concise, memorable project name (max 3 words). Should be catchy and describe the core purpose. Examples: "Task Manager", "Recipe Finder", "Budget Tracker"'
        },
        needsAuth: {
          type: 'boolean' as const,
          description:
            'True if the project requires user authentication (login, signup, user accounts, sessions, protected routes)'
        },
        needsDatabase: {
          type: 'boolean' as const,
          description:
            'True if the project requires persistent data storage (saving user data, posts, comments, products, orders, etc.)'
        }
      },
      required: ['projectName', 'needsAuth', 'needsDatabase'] as const
    }

    for await (const message of query({
      prompt: `Analyze this app request and provide a project name and requirements analysis.

Request: "${prompt}"

Analyze and respond with:

1. Project Name (IMPORTANT):
   - Create a concise, memorable name (MAX 3 words)
   - Should capture the core purpose of the app
   - Use title case (e.g., "Task Manager", "Recipe Finder")
   - Avoid generic names like "My App" or "New Project"

2. Does it need authentication?
   - Login, signup, user accounts, sessions, protected routes

3. Does it need a database?
   - Saving user data, posts, comments, products, orders, etc.

Output JSON only.`,
      options: {
        outputFormat: {
          type: 'json_schema',
          schema
        }
      }
    })) {
      if (message.type === 'result' && 'structured_output' in message && message.structured_output) {
        console.log('====== got structured output => ', message.structured_output)
        const result = AnalysisSchema.parse(message.structured_output)
        // Ensure project name is max 3 words
        const words = result.projectName.trim().split(/\s+/)
        if (words.length > 3) {
          result.projectName = words.slice(0, 3).join(' ')
        }
        return result
      }
    }

    // Default if check fails - generate a basic name from prompt
    return {
      projectName: deriveProjectNameFallback(prompt),
      needsAuth: false,
      needsDatabase: false
    }
  } catch (error) {
    console.error('Analysis failed:', error)
    return {
      projectName: deriveProjectNameFallback(prompt),
      needsAuth: false,
      needsDatabase: false
    }
  }
}
