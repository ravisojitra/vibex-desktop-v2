// Agent constants - shared between agent modules

// Tools for subagents (no Task - subagents shouldn't spawn other subagents)
export const CLAUDE_CODE_NATIVE_TOOLS = [
  'Read',
  'AskUserQuestion',
  'Edit',
  'Write',
  'Glob',
  'Grep',
  'Bash'
]
