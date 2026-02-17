// Backend Agent - Specialized for Supabase database operations
// Handles database schemas, migrations, server actions, and authentication

import { CLAUDE_CODE_NATIVE_TOOLS } from './constants'
import { BACKEND_SYSTEM_PROMPT } from '../prompts/backend'
import { BACKEND_EXPO_SYSTEM_PROMPT } from '../prompts/backend-expo'

export type Framework = 'nextjs' | 'expo'

/**
 * Backend Agent definition for Next.js projects
 * Specializes in Supabase operations: database, auth, storage, server actions
 */
export const backendAgent = {
    description:
        'Backend development specialist for Supabase operations. Use when setting up database tables, migrations, server actions, authentication middleware, Row Level Security (RLS) policies, or storage buckets. The Supabase database is already auto-provisioned.',

    prompt: BACKEND_SYSTEM_PROMPT,

    model: 'sonnet' as const
}

/**
 * Backend Agent definition for Expo/React Native projects
 * Specializes in Supabase operations: database, auth, storage, data hooks
 */
export const backendAgentExpo = {
    description:
        'Backend development specialist for Supabase operations in React Native. Use when setting up database tables, migrations, data hooks, authentication context, Row Level Security (RLS) policies, or storage buckets. The Supabase database is already auto-provisioned.',

    prompt: BACKEND_EXPO_SYSTEM_PROMPT,

    model: 'sonnet' as const
}

/**
 * Get the appropriate backend agent based on framework
 */
export function getBackendAgent(framework: Framework) {
    return framework === 'expo' ? backendAgentExpo : backendAgent
}
