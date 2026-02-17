/**
 * Subagent Registry - Shared between main and renderer processes
 * Defines all available subagents and their mention triggers
 */

export interface SubagentInfo {
  id: string           // Internal ID used in agents config (e.g., 'designer')
  name: string         // Display name (e.g., 'Designer')
  mention: string      // The @mention trigger (e.g., '@designer')
  description: string  // Short description for autocomplete
  icon: string         // Emoji icon
}

export const SUBAGENTS: SubagentInfo[] = [
  {
    id: 'backend',
    name: 'Backend',
    mention: '@backend',
    description: 'Database schemas, migrations, server actions, and Supabase operations',
    icon: '🗄️'
  },
  {
    id: 'designer',
    name: 'Designer',
    mention: '@designer',
    description: 'UI/UX design, design systems, components, accessibility, and animations',
    icon: '🎨'
  },
  {
    id: 'product-growth',
    name: 'Product Growth',
    mention: '@growth',
    description: 'Analytics, A/B testing, feature flags, onboarding, and conversion optimization',
    icon: '📈'
  },
  {
    id: 'debugger',
    name: 'Debugger',
    mention: '@debugger',
    description: 'Error analysis, stack traces, bug fixes, and performance optimization',
    icon: '🐛'
  },
  {
    id: 'security-analyst',
    name: 'Security Analyst',
    mention: '@security',
    description: 'Security audits, vulnerability detection, XSS/CSRF protection, and secure coding',
    icon: '🔒'
  }
]

// Map mention text to subagent ID
export const MENTION_TO_SUBAGENT: Record<string, string> = {
  '@backend': 'backend',
  '@designer': 'designer',
  '@growth': 'product-growth',
  '@debugger': 'debugger',
  '@security': 'security-analyst'
}

// Get all mention triggers for regex matching
export const MENTION_TRIGGERS = Object.keys(MENTION_TO_SUBAGENT)

// Get subagent by mention text or ID
export function getSubagentByMention(mentionOrId: string): SubagentInfo | undefined {
  return SUBAGENTS.find(s => s.mention === mentionOrId || s.id === mentionOrId)
}

// Get subagent ID from mention text
export function getSubagentId(mention: string): string | undefined {
  return MENTION_TO_SUBAGENT[mention.toLowerCase()]
}
