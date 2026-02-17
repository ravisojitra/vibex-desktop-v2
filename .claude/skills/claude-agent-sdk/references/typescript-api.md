# TypeScript API Reference

Complete type definitions for the Claude Agent SDK.

## Query Function

```typescript
function query({
  prompt,
  options
}: {
  prompt: string | AsyncIterable<SDKUserMessage>;
  options?: Options;
}): Query
```

## Options Interface

```typescript
interface Options {
  // AbortController for cancelling operations
  abortController?: AbortController;

  // Additional directories Claude can access
  additionalDirectories?: string[];

  // Programmatically define subagents
  agents?: Record<string, AgentDefinition>;

  // Required when using permissionMode: 'bypassPermissions'
  allowDangerouslySkipPermissions?: boolean;

  // List of allowed tool names
  allowedTools?: string[];

  // Enable beta features
  betas?: SdkBeta[];  // e.g., ['context-1m-2025-08-07']

  // Custom permission function
  canUseTool?: CanUseTool;

  // Continue most recent conversation
  continue?: boolean;

  // Current working directory
  cwd?: string;

  // List of disallowed tool names
  disallowedTools?: string[];

  // Enable file change tracking for rewinding
  enableFileCheckpointing?: boolean;

  // Environment variables
  env?: Record<string, string>;

  // JavaScript runtime to use
  executable?: 'bun' | 'deno' | 'node';

  // Arguments to pass to the executable
  executableArgs?: string[];

  // Additional arguments
  extraArgs?: Record<string, string | null>;

  // Model to use if primary fails
  fallbackModel?: string;

  // Fork to new session when resuming
  forkSession?: boolean;

  // Hook callbacks for events
  hooks?: Partial<Record<HookEvent, HookCallbackMatcher[]>>;

  // Include partial message events
  includePartialMessages?: boolean;

  // Maximum budget in USD
  maxBudgetUsd?: number;

  // Maximum tokens for thinking process
  maxThinkingTokens?: number;

  // Maximum conversation turns
  maxTurns?: number;

  // MCP server configurations
  mcpServers?: Record<string, McpServerConfig>;

  // Claude model to use
  model?: string;

  // Define output format for structured results
  outputFormat?: { type: 'json_schema'; schema: JSONSchema };

  // Path to Claude Code executable
  pathToClaudeCodeExecutable?: string;

  // Permission mode
  permissionMode?: PermissionMode;

  // MCP tool name for permission prompts
  permissionPromptToolName?: string;

  // Load custom plugins
  plugins?: SdkPluginConfig[];

  // Session ID to resume
  resume?: string;

  // Resume at a specific message UUID
  resumeSessionAt?: string;

  // Sandbox configuration
  sandbox?: SandboxSettings;

  // Control which filesystem settings to load
  settingSources?: SettingSource[];

  // Callback for stderr output
  stderr?: (data: string) => void;

  // Enforce strict MCP validation
  strictMcpConfig?: boolean;

  // System prompt configuration
  systemPrompt?: string | { type: 'preset'; preset: 'claude_code'; append?: string };

  // Tool configuration
  tools?: string[] | { type: 'preset'; preset: 'claude_code' };
}
```

## Query Object

```typescript
interface Query extends AsyncGenerator<SDKMessage, void> {
  // Interrupt the query (streaming input mode only)
  interrupt(): Promise<void>;

  // Restore files to checkpoint state
  rewindFiles(userMessageUuid: string): Promise<void>;

  // Change permission mode mid-session
  setPermissionMode(mode: PermissionMode): Promise<void>;

  // Change model mid-session
  setModel(model?: string): Promise<void>;

  // Change max thinking tokens
  setMaxThinkingTokens(maxThinkingTokens: number | null): Promise<void>;

  // Get available slash commands
  supportedCommands(): Promise<SlashCommand[]>;

  // Get available models
  supportedModels(): Promise<ModelInfo[]>;

  // Get MCP server connection status
  mcpServerStatus(): Promise<McpServerStatus[]>;

  // Get account information
  accountInfo(): Promise<AccountInfo>;
}
```

## Message Types

```typescript
type SDKMessage =
  | SDKAssistantMessage
  | SDKUserMessage
  | SDKUserMessageReplay
  | SDKResultMessage
  | SDKSystemMessage
  | SDKPartialAssistantMessage
  | SDKCompactBoundaryMessage;

interface SDKAssistantMessage {
  type: 'assistant';
  uuid: string;
  session_id: string;
  message: APIAssistantMessage;  // From Anthropic SDK
  parent_tool_use_id: string | null;
}

interface SDKUserMessage {
  type: 'user';
  uuid?: string;
  session_id: string;
  message: APIUserMessage;
  parent_tool_use_id: string | null;
}

interface SDKResultMessage {
  type: 'result';
  subtype: 'success' | 'error_max_turns' | 'error_during_execution' |
           'error_max_budget_usd' | 'error_max_structured_output_retries';
  uuid: string;
  session_id: string;
  duration_ms: number;
  duration_api_ms: number;
  is_error: boolean;
  num_turns: number;
  result?: string;
  total_cost_usd: number;
  usage: NonNullableUsage;
  modelUsage: Record<string, ModelUsage>;
  permission_denials: SDKPermissionDenial[];
  structured_output?: unknown;  // When using outputFormat
  errors?: string[];  // When is_error is true
}

interface SDKSystemMessage {
  type: 'system';
  subtype: 'init';
  uuid: string;
  session_id: string;
  apiKeySource: ApiKeySource;
  cwd: string;
  tools: string[];
  mcp_servers: { name: string; status: string }[];
  model: string;
  permissionMode: PermissionMode;
  slash_commands: string[];
  output_style: string;
}

interface SDKPartialAssistantMessage {
  type: 'stream_event';
  event: RawMessageStreamEvent;
  parent_tool_use_id: string | null;
  uuid: string;
  session_id: string;
}

interface SDKCompactBoundaryMessage {
  type: 'system';
  subtype: 'compact_boundary';
  uuid: string;
  session_id: string;
  compact_metadata: {
    trigger: 'manual' | 'auto';
    pre_tokens: number;
  };
}
```

## Permission Types

```typescript
type PermissionMode =
  | 'default'           // Standard permission behavior
  | 'acceptEdits'       // Auto-accept file edits
  | 'bypassPermissions' // Bypass all permission checks
  | 'plan';             // Planning mode - no execution

type CanUseTool = (
  toolName: string,
  input: ToolInput,
  options: {
    signal: AbortSignal;
    suggestions?: PermissionUpdate[];
  }
) => Promise<PermissionResult>;

type PermissionResult =
  | {
      behavior: 'allow';
      updatedInput: ToolInput;
      updatedPermissions?: PermissionUpdate[];
    }
  | {
      behavior: 'deny';
      message: string;
      interrupt?: boolean;
    };
```

## Agent Definition

```typescript
interface AgentDefinition {
  // Natural language description of when to use this agent
  description: string;

  // Array of allowed tool names (inherits all if omitted)
  tools?: string[];

  // The agent's system prompt
  prompt: string;

  // Model override for this agent
  model?: 'sonnet' | 'opus' | 'haiku' | 'inherit';
}
```

## MCP Server Configuration

```typescript
type McpServerConfig =
  | McpStdioServerConfig
  | McpSSEServerConfig
  | McpHttpServerConfig
  | McpSdkServerConfigWithInstance;

interface McpStdioServerConfig {
  type?: 'stdio';
  command: string;
  args?: string[];
  env?: Record<string, string>;
}

interface McpSSEServerConfig {
  type: 'sse';
  url: string;
  headers?: Record<string, string>;
}

interface McpHttpServerConfig {
  type: 'http';
  url: string;
  headers?: Record<string, string>;
}

interface McpSdkServerConfigWithInstance {
  type: 'sdk';
  name: string;
  instance: McpServer;
}
```

## Setting Sources

```typescript
type SettingSource = 'user' | 'project' | 'local';

// 'user'    - Global: ~/.claude/settings.json
// 'project' - Shared: .claude/settings.json (version controlled)
// 'local'   - Local: .claude/settings.local.json (gitignored)
```

## Tool Input Types

```typescript
interface BashInput {
  command: string;
  timeout?: number;
  description?: string;
  run_in_background?: boolean;
}

interface FileReadInput {
  file_path: string;
  offset?: number;
  limit?: number;
}

interface FileWriteInput {
  file_path: string;
  content: string;
}

interface FileEditInput {
  file_path: string;
  old_string: string;
  new_string: string;
  replace_all?: boolean;
}

interface GlobInput {
  pattern: string;
  path?: string;
}

interface GrepInput {
  pattern: string;
  path?: string;
  glob?: string;
  type?: string;
  output_mode?: 'content' | 'files_with_matches' | 'count';
  '-i'?: boolean;
  '-n'?: boolean;
  '-B'?: number;
  '-A'?: number;
  '-C'?: number;
  head_limit?: number;
  multiline?: boolean;
}

interface AskUserQuestionInput {
  questions: Array<{
    question: string;
    header: string;
    options: Array<{ label: string; description: string }>;
    multiSelect: boolean;
  }>;
  answers?: Record<string, string>;
}

interface AgentInput {
  description: string;
  prompt: string;
  subagent_type: string;
}

interface WebFetchInput {
  url: string;
  prompt: string;
}

interface WebSearchInput {
  query: string;
  allowed_domains?: string[];
  blocked_domains?: string[];
}

interface TodoWriteInput {
  todos: Array<{
    content: string;
    status: 'pending' | 'in_progress' | 'completed';
    activeForm: string;
  }>;
}
```

## Usage Statistics

```typescript
interface ModelUsage {
  inputTokens: number;
  outputTokens: number;
  cacheReadInputTokens: number;
  cacheCreationInputTokens: number;
  webSearchRequests: number;
  costUSD: number;
  contextWindow: number;
}

interface NonNullableUsage {
  input_tokens: number;
  output_tokens: number;
  cache_creation_input_tokens: number;
  cache_read_input_tokens: number;
}
```
