// Designer Agent - Specialized for UI/UX design and visual consistency
// Handles design systems, component architecture, accessibility, and visual polish

import { DESIGNER_SYSTEM_PROMPT } from '../prompts/designer'

/**
 * Designer Agent definition
 * Specializes in UI/UX design, design systems, and visual consistency
 */
export const designerAgent = {
  description:
    'UI/UX design specialist for visual and interaction design. Use when designing components, creating or updating design systems, improving accessibility, implementing responsive layouts, adding animations/micro-interactions, or ensuring visual consistency across the application.',

  prompt: DESIGNER_SYSTEM_PROMPT,

  model: 'sonnet' as const
}
