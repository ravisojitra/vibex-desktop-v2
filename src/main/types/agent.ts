
/**
 * Context passed to subagents for generating system prompts
 * and determining availability
 */
export interface SubagentContext {
    /** Project ID */
    projectId: string

    /** Project name for personalization */
    projectName: string

    /** Working directory */
    workingDirectory: string

    /** Analysis results from init flow */
    analysisResult?: {
        needsAuth: boolean
        needsDatabase: boolean
    }

    /** Custom context data */
    custom?: Record<string, unknown>
}

/**
 * Definition for a subagent that can be registered and invoked
 */
export interface SubagentDefinition {
    /** Unique identifier (used in @mentions and Task delegation) */
    id: string

    /** Human-readable name */
    name: string

    /**
     * Description of when the SDK should delegate to this subagent.
     * This is shown to the main agent to help it decide when to use this subagent.
     */
    description: string

    /**
     * Generate the system prompt for this subagent.
     * Can be dynamic based on context.
     */
    prompt: string

    /**
     * Tools this subagent is allowed to use.
     * MCP tools should be prefixed: mcp__serverId__toolName
     */
    tools: string[]

    /**
     * Model to use for this subagent.
     * Defaults to 'sonnet' if not specified.
     */
    model?: 'haiku' | 'sonnet' | 'opus'

    /**
     * MCP servers this subagent needs access to.
     * The servers must be enabled in the main agent config.
     */
    mcpServers?: string[]

    /**
     * Subagent IDs this agent can delegate to.
     * Note: Subagents cannot have nested subagents in Claude SDK,
     * so this is for documentation purposes only.
     */
    canDelegateToAgents?: string[]

    /**
     * Optional function to determine if this subagent is available
     * in the given context. If not specified, subagent is always available.
     */
    isAvailable?: (context: SubagentContext) => boolean
}

/**
 * SDK-compatible agent definition format
 * This is what gets passed to the Claude SDK query() options
 */
export interface SDKAgentDefinition {
    description: string
    prompt: string
    tools?: string[]
    model?: 'haiku' | 'sonnet' | 'opus'
}
