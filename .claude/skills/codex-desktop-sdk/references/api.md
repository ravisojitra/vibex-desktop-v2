# Codex SDK API Reference

## Table of Contents

- [Codex Class](#codex-class)
- [Thread Class](#thread-class)
- [Event Types](#event-types)
- [Item Types](#item-types)
- [Configuration Options](#configuration-options)
- [Input Types](#input-types)

---

## Codex Class

Main client for initializing the Codex agent system.

```typescript
import { Codex } from "@openai/codex-sdk";

const codex = new Codex(options?: CodexOptions);
```

### CodexOptions

```typescript
interface CodexOptions {
  // Custom path to codex binary
  codexPathOverride?: string;

  // Environment variables passed to CLI
  // SDK injects required vars like OPENAI_BASE_URL, CODEX_API_KEY
  env?: Record<string, string>;

  // CLI configuration overrides (converted to TOML)
  config?: Record<string, unknown>;
}
```

### Methods

#### `startThread(options?: ThreadOptions): Thread`

Starts a new conversation with an agent.

```typescript
const thread = codex.startThread({
  workingDirectory: "/path/to/project",
  skipGitRepoCheck: true
});
```

#### `resumeThread(threadId: string, options?: ThreadOptions): Thread`

Resumes a previously initiated conversation. Threads are persisted in `~/.codex/sessions`.

```typescript
const thread = codex.resumeThread("thread_abc123");
```

---

## Thread Class

Represents a conversation session that maintains context across multiple interactions.

### Properties

#### `id: string | null`

Thread identifier. Populated after the first turn starts.

### Methods

#### `run(input: Input, options?: TurnOptions): Promise<RunResult>`

Buffers events until completion, returning a single turn result.

```typescript
interface RunResult {
  items: ThreadItem[];      // All items produced
  finalResponse: string;    // Final assistant message
  usage: Usage;             // Token consumption
}

interface Usage {
  input_tokens: number;
  cached_input_tokens: number;
  output_tokens: number;
}
```

#### `runStreamed(input: Input, options?: TurnOptions): Promise<RunStreamedResult>`

Returns an async generator yielding structured events as they occur.

```typescript
interface RunStreamedResult {
  events: AsyncGenerator<ThreadEvent>;
}

const { events } = await thread.runStreamed("Build the feature");
for await (const event of events) {
  // Handle event
}
```

---

## Event Types

All events emitted during execution. Union type: `ThreadEvent`

### ThreadStartedEvent

Emitted when a new thread is started as the first event.

```typescript
{
  type: "thread.started";
  thread_id: string;  // Use for resuming later
}
```

### TurnStartedEvent

Emitted when a turn is started by sending a new prompt.

```typescript
{
  type: "turn.started";
}
```

### TurnCompletedEvent

Emitted when a turn completes successfully.

```typescript
{
  type: "turn.completed";
  usage: {
    input_tokens: number;
    cached_input_tokens: number;
    output_tokens: number;
  };
}
```

### TurnFailedEvent

Indicates that a turn failed with an error.

```typescript
{
  type: "turn.failed";
  error: {
    message: string;
  };
}
```

### ItemStartedEvent

Emitted when a new item is added (initially "in progress").

```typescript
{
  type: "item.started";
  item: ThreadItem;
}
```

### ItemUpdatedEvent

Emitted when an item is updated.

```typescript
{
  type: "item.updated";
  item: ThreadItem;
}
```

### ItemCompletedEvent

Signals that an item has reached a terminal state.

```typescript
{
  type: "item.completed";
  item: ThreadItem;
}
```

### ThreadErrorEvent

Represents an unrecoverable error from the event stream.

```typescript
{
  type: "thread.error";
  error: {
    message: string;
  };
}
```

---

## Item Types

All item types produced by the agent. Union type: `ThreadItem`

### AgentMessageItem

Assistant text response.

```typescript
{
  type: "agent_message";
  text: string;
}
```

### ReasoningItem

Agent's reasoning/thinking process.

```typescript
{
  type: "reasoning";
  text: string;
}
```

### CommandExecutionItem

Shell command execution.

```typescript
{
  type: "command_execution";
  command: string;
  status: "running" | "completed" | "failed";
  exit_code?: number;
}
```

### FileChangeItem

File modifications.

```typescript
{
  type: "file_change";
  changes: Array<{
    kind: "create" | "modify" | "delete";
    path: string;
  }>;
}
```

### TodoListItem

Task tracking.

```typescript
{
  type: "todo_list";
  items: Array<{
    text: string;
    completed: boolean;
  }>;
}
```

### McpToolCallItem

MCP tool invocations.

```typescript
{
  type: "mcp_tool_call";
  // Tool-specific data
}
```

### WebSearchItem

Web search results.

```typescript
{
  type: "web_search";
  // Search result data
}
```

### ErrorItem

Error information.

```typescript
{
  type: "error";
  message: string;
}
```

---

## Configuration Options

### ThreadOptions

```typescript
interface ThreadOptions {
  // Working directory for execution
  // Defaults to current directory
  // Must be a Git repository unless skipGitRepoCheck is true
  workingDirectory?: string;

  // Skip Git repository requirement
  skipGitRepoCheck?: boolean;
}
```

### TurnOptions

```typescript
interface TurnOptions {
  // JSON Schema for structured output validation
  outputSchema?: object;
}
```

### CLI Config Options

Passed via `CodexOptions.config`, converted to TOML:

```typescript
{
  show_raw_agent_reasoning: boolean;
  sandbox_workspace_write: {
    network_access: boolean;
  };
  // Additional CLI config options
}
```

---

## Input Types

### String Input

Simple text prompt.

```typescript
await thread.run("Fix the bug in auth.ts");
```

### Structured Input

Array of text and/or images.

```typescript
type UserInput =
  | { type: "text"; text: string }
  | { type: "local_image"; path: string };

type Input = string | UserInput[];

await thread.run([
  { type: "text", text: "Analyze these screenshots" },
  { type: "local_image", path: "./screen1.png" },
  { type: "local_image", path: "./screen2.png" }
]);
```
