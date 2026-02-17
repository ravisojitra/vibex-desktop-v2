---
name: claude-agent-sdk
description: Build production AI agents using the Claude Agent SDK (TypeScript). Use this skill when building desktop apps, web apps, or services that integrate Claude Code as a library. Covers query(), streaming, sessions, file checkpointing, permissions, hooks, MCP servers, custom tools, subagents, structured outputs, and system prompts. Trigger on questions about agent SDK, building agents programmatically, or integrating Claude Code into applications.
---

# Claude Agent SDK (TypeScript)

Build AI agents that autonomously read files, run commands, search the web, edit code, and more using the same tools and agent loop that power Claude Code.

## Installation

```bash
# Install Claude Code runtime (required)
curl -fsSL https://claude.ai/install.sh | bash

# Install the SDK
npm install @anthropic-ai/claude-agent-sdk
```

## Quick Start

```typescript
import { query } from "@anthropic-ai/claude-agent-sdk";

for await (const message of query({
  prompt: "Find and fix the bug in auth.py",
  options: { allowedTools: ["Read", "Edit", "Bash"] }
})) {
  if ("result" in message) console.log(message.result);
}
```

## Core Concepts

### The query() Function

The primary entry point - creates an async generator that streams messages as Claude works.

```typescript
const response = query({
  prompt: string | AsyncIterable<SDKUserMessage>,  // Your request
  options?: Options                                  // Configuration
});

for await (const message of response) {
  // Process streamed messages
}
```

### Built-in Tools

| Tool | Description |
|------|-------------|
| `Read` | Read any file in the working directory |
| `Write` | Create new files |
| `Edit` | Make precise edits to existing files |
| `Bash` | Run terminal commands, scripts, git operations |
| `Glob` | Find files by pattern (`**/*.ts`, `src/**/*.py`) |
| `Grep` | Search file contents with regex |
| `WebSearch` | Search the web for current information |
| `WebFetch` | Fetch and parse web page content |
| `AskUserQuestion` | Ask clarifying questions with multiple choice |
| `Task` | Spawn subagents for focused tasks |
| `TodoWrite` | Track task progress |

### Message Types

```typescript
type SDKMessage =
  | SDKAssistantMessage    // Claude's responses and tool calls
  | SDKUserMessage         // User input
  | SDKResultMessage       // Final result (success/error)
  | SDKSystemMessage       // System init with session_id, tools, etc.
  | SDKPartialAssistantMessage  // Streaming partial (if enabled)
```

## Key Options

```typescript
interface Options {
  // Tools
  allowedTools?: string[];           // Tools Claude can use
  disallowedTools?: string[];        // Tools to block
  tools?: string[] | { type: 'preset'; preset: 'claude_code' };

  // Permissions
  permissionMode?: 'default' | 'acceptEdits' | 'bypassPermissions' | 'plan';
  canUseTool?: CanUseTool;           // Custom approval callback

  // Session
  resume?: string;                   // Session ID to resume
  forkSession?: boolean;             // Fork instead of continue
  cwd?: string;                      // Working directory

  // Model
  model?: string;                    // Claude model to use
  maxTurns?: number;                 // Max conversation turns
  maxThinkingTokens?: number;        // Extended thinking tokens

  // System Prompt
  systemPrompt?: string | { type: 'preset'; preset: 'claude_code'; append?: string };
  settingSources?: ('user' | 'project' | 'local')[];  // Load CLAUDE.md, skills

  // Advanced
  enableFileCheckpointing?: boolean; // Track file changes for rewind
  hooks?: Partial<Record<HookEvent, HookCallbackMatcher[]>>;
  mcpServers?: Record<string, McpServerConfig>;
  agents?: Record<string, AgentDefinition>;
  outputFormat?: { type: 'json_schema'; schema: JSONSchema };
  includePartialMessages?: boolean;  // Stream partial responses
}
```

## Streaming Input Mode (Recommended)

Use async generators for interactive sessions with full capabilities:

```typescript
async function* generateMessages() {
  yield {
    type: "user" as const,
    message: {
      role: "user" as const,
      content: "Analyze this codebase"
    }
  };

  // Wait for user input, events, etc.
  await new Promise(resolve => setTimeout(resolve, 2000));

  // Send follow-up with image
  yield {
    type: "user" as const,
    message: {
      role: "user" as const,
      content: [
        { type: "text", text: "Review this diagram" },
        { type: "image", source: { type: "base64", media_type: "image/png", data: imageBase64 } }
      ]
    }
  };
}

for await (const message of query({
  prompt: generateMessages(),
  options: { maxTurns: 10 }
})) {
  // Full streaming capabilities
}
```

## Sessions

### Capture and Resume Sessions

```typescript
let sessionId: string | undefined;

// First query - capture session ID
for await (const message of query({
  prompt: "Read the auth module",
  options: { allowedTools: ["Read", "Glob"] }
})) {
  if (message.type === "system" && message.subtype === "init") {
    sessionId = message.session_id;
  }
}

// Resume with full context
for await (const message of query({
  prompt: "Now find all places that call it",
  options: { resume: sessionId }
})) {
  if ("result" in message) console.log(message.result);
}
```

### Fork Sessions

```typescript
// Fork to explore alternatives without modifying original
for await (const message of query({
  prompt: "Try a different approach",
  options: { resume: sessionId, forkSession: true }
})) {
  // New session ID, original preserved
}
```

## Permissions

### Permission Modes

| Mode | Behavior |
|------|----------|
| `default` | No auto-approvals; unmatched tools trigger `canUseTool` |
| `acceptEdits` | Auto-approve file edits (Edit, Write, mkdir, rm, etc.) |
| `bypassPermissions` | All tools run without prompts (use with caution) |
| `plan` | No execution; Claude plans without making changes |

### Custom Approval with canUseTool

```typescript
for await (const message of query({
  prompt: "Deploy the application",
  options: {
    canUseTool: async (toolName, input) => {
      // Handle AskUserQuestion specially
      if (toolName === "AskUserQuestion") {
        const answers = await promptUserForAnswers(input.questions);
        return { behavior: "allow", updatedInput: { ...input, answers } };
      }

      // Approve with modifications
      if (toolName === "Bash") {
        const approved = await askUser(`Run: ${input.command}?`);
        if (approved) {
          return { behavior: "allow", updatedInput: input };
        }
        return { behavior: "deny", message: "User rejected" };
      }

      return { behavior: "allow", updatedInput: input };
    }
  }
})) {
  // Process messages
}
```

## File Checkpointing

Track file changes and rewind to previous states:

```typescript
const opts = {
  enableFileCheckpointing: true,
  permissionMode: "acceptEdits" as const,
  extraArgs: { 'replay-user-messages': null },
  env: { ...process.env, CLAUDE_CODE_ENABLE_SDK_FILE_CHECKPOINTING: '1' }
};

let checkpointId: string | undefined;
let sessionId: string | undefined;

for await (const message of query({ prompt: "Refactor auth", options: opts })) {
  if (message.type === 'user' && message.uuid) checkpointId = message.uuid;
  if ('session_id' in message) sessionId = message.session_id;
}

// Later: rewind to checkpoint
const rewindQuery = query({ prompt: "", options: { ...opts, resume: sessionId } });
for await (const msg of rewindQuery) {
  await rewindQuery.rewindFiles(checkpointId);
  break;
}
```

## Hooks

Intercept agent execution at key points:

```typescript
import { query, HookCallback } from "@anthropic-ai/claude-agent-sdk";

const logFileChanges: HookCallback = async (input, toolUseID, { signal }) => {
  const filePath = (input as any).tool_input?.file_path ?? "unknown";
  console.log(`File modified: ${filePath}`);
  return {};  // Allow operation
};

const blockDangerousCommands: HookCallback = async (input, toolUseID, { signal }) => {
  const command = (input as any).tool_input?.command ?? "";
  if (command.includes("rm -rf /")) {
    return {
      hookSpecificOutput: {
        hookEventName: input.hook_event_name,
        permissionDecision: 'deny',
        permissionDecisionReason: 'Dangerous command blocked'
      }
    };
  }
  return {};
};

for await (const message of query({
  prompt: "Clean up the codebase",
  options: {
    hooks: {
      PreToolUse: [{ matcher: 'Bash', hooks: [blockDangerousCommands] }],
      PostToolUse: [{ matcher: 'Edit|Write', hooks: [logFileChanges] }]
    }
  }
})) {
  // Process messages
}
```

### Available Hooks

| Hook | Trigger |
|------|---------|
| `PreToolUse` | Before tool execution (can block/modify) |
| `PostToolUse` | After tool execution |
| `PostToolUseFailure` | After tool failure |
| `UserPromptSubmit` | User prompt submission |
| `SessionStart` | Session initialization |
| `SessionEnd` | Session termination |
| `Stop` | Agent execution stop |
| `SubagentStart` | Subagent initialization |
| `SubagentStop` | Subagent completion |
| `PreCompact` | Before conversation compaction |
| `Notification` | Agent status messages |
| `PermissionRequest` | Permission dialog display |

## MCP Servers

Connect external tools via Model Context Protocol:

```typescript
// Stdio server (local process)
for await (const message of query({
  prompt: "List issues from my repo",
  options: {
    mcpServers: {
      github: {
        command: "npx",
        args: ["-y", "@modelcontextprotocol/server-github"],
        env: { GITHUB_TOKEN: process.env.GITHUB_TOKEN }
      }
    },
    allowedTools: ["mcp__github__*"]  // Wildcard for all github tools
  }
})) {
  // Process messages
}

// HTTP/SSE server (remote)
for await (const message of query({
  prompt: "Query the docs",
  options: {
    mcpServers: {
      docs: {
        type: "http",
        url: "https://api.example.com/mcp",
        headers: { Authorization: `Bearer ${token}` }
      }
    },
    allowedTools: ["mcp__docs__*"]
  }
})) {
  // Process messages
}
```

## Custom Tools

Create in-process tools with type safety:

```typescript
import { query, tool, createSdkMcpServer } from "@anthropic-ai/claude-agent-sdk";
import { z } from "zod";

const customServer = createSdkMcpServer({
  name: "my-tools",
  version: "1.0.0",
  tools: [
    tool(
      "get_weather",
      "Get current temperature for a location",
      {
        latitude: z.number().describe("Latitude coordinate"),
        longitude: z.number().describe("Longitude coordinate")
      },
      async (args) => {
        const response = await fetch(`https://api.open-meteo.com/v1/forecast?latitude=${args.latitude}&longitude=${args.longitude}&current=temperature_2m`);
        const data = await response.json();
        return {
          content: [{ type: "text", text: `Temperature: ${data.current.temperature_2m}°C` }]
        };
      }
    )
  ]
});

// Use with streaming input (required for MCP)
async function* messages() {
  yield { type: "user" as const, message: { role: "user" as const, content: "What's the weather in NYC?" } };
}

for await (const message of query({
  prompt: messages(),
  options: {
    mcpServers: { "my-tools": customServer },
    allowedTools: ["mcp__my-tools__*"]
  }
})) {
  // Process messages
}
```

## Subagents

Spawn specialized agents for focused tasks:

```typescript
for await (const message of query({
  prompt: "Review the authentication module for security issues",
  options: {
    allowedTools: ["Read", "Grep", "Glob", "Task"],  // Task required for subagents
    agents: {
      "security-reviewer": {
        description: "Security code review specialist. Use for security audits.",
        prompt: `You are a security reviewer. Analyze code for:
- SQL injection
- XSS vulnerabilities
- Authentication bypasses
- Sensitive data exposure`,
        tools: ["Read", "Grep", "Glob"],  // Read-only
        model: "sonnet"
      },
      "test-runner": {
        description: "Test execution specialist. Use for running and analyzing tests.",
        prompt: "Run tests and analyze failures. Suggest fixes.",
        tools: ["Bash", "Read", "Grep"]
      }
    }
  }
})) {
  // Claude automatically delegates to subagents based on descriptions
}
```

## Structured Outputs

Get validated JSON from agent workflows:

```typescript
import { z } from "zod";

const TodoSchema = z.object({
  todos: z.array(z.object({
    text: z.string(),
    file: z.string(),
    line: z.number(),
    author: z.string().optional()
  })),
  total_count: z.number()
});

for await (const message of query({
  prompt: "Find all TODO comments and who added them",
  options: {
    outputFormat: {
      type: "json_schema",
      schema: z.toJSONSchema(TodoSchema)
    }
  }
})) {
  if (message.type === "result" && message.structured_output) {
    const data = TodoSchema.parse(message.structured_output);
    console.log(`Found ${data.total_count} TODOs`);
  }
}
```

## System Prompts

### Using Claude Code's System Prompt

```typescript
for await (const message of query({
  prompt: "Help me build a feature",
  options: {
    systemPrompt: { type: "preset", preset: "claude_code" },
    settingSources: ["project"]  // Load CLAUDE.md
  }
})) {
  // Uses full Claude Code system prompt + project context
}
```

### Append to System Prompt

```typescript
for await (const message of query({
  prompt: "Write a Python function",
  options: {
    systemPrompt: {
      type: "preset",
      preset: "claude_code",
      append: "Always include type hints and docstrings."
    }
  }
})) {
  // Augmented system prompt
}
```

### Custom System Prompt

```typescript
for await (const message of query({
  prompt: "Analyze the data",
  options: {
    systemPrompt: `You are a data analysis specialist.
Focus on patterns, anomalies, and actionable insights.`
  }
})) {
  // Completely custom behavior
}
```

## Query Object Methods

```typescript
const q = query({ prompt: "...", options: { ... } });

// Available methods
await q.interrupt();                          // Interrupt execution
await q.rewindFiles(userMessageUuid);         // Restore files to checkpoint
await q.setPermissionMode("acceptEdits");     // Change permission mode
await q.setModel("claude-sonnet-4-5");        // Change model
await q.setMaxThinkingTokens(8000);           // Change thinking tokens
const commands = await q.supportedCommands(); // Get slash commands
const models = await q.supportedModels();     // Get available models
const mcpStatus = await q.mcpServerStatus();  // Check MCP connections
const account = await q.accountInfo();        // Get account info
```

## Resources

- **[references/typescript-api.md](references/typescript-api.md)** - Complete TypeScript API types and interfaces
- **[references/hooks-reference.md](references/hooks-reference.md)** - Detailed hooks documentation with examples
- **[references/mcp-patterns.md](references/mcp-patterns.md)** - MCP server configuration patterns
- **[references/examples.md](references/examples.md)** - Complete working examples
