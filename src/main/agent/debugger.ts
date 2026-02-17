// Debugger Agent - Specialized for error analysis and debugging
// Handles stack trace analysis, bug fixes, performance optimization, and error handling

import { DEBUGGER_SYSTEM_PROMPT } from '../prompts/debugger'

/**
 * Debugger Agent definition
 * Specializes in debugging, error analysis, and performance optimization
 */
export const debuggerAgent = {
  description:
    'Debugging specialist for error analysis and bug fixes. Use when analyzing stack traces, debugging runtime errors, fixing React/Next.js specific issues, resolving TypeScript errors, optimizing performance bottlenecks, fixing memory leaks, or adding error handling and defensive coding patterns.',

  prompt: DEBUGGER_SYSTEM_PROMPT,

  model: 'sonnet' as const
}
