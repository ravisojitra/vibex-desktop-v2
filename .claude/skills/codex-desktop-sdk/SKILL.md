---
name: codex-desktop-sdk
description: Build desktop AI coding applications using OpenAI Codex SDK with Electron. Use when building vibe-coding tools, AI code assistants, or Lovable/v0-style desktop apps that leverage user's Codex subscription. Covers SDK initialization, streaming events, thread management, Electron IPC patterns, and real-time UI updates.
---

# Codex Desktop SDK

Build Electron desktop apps with OpenAI's Codex SDK for AI-powered coding assistants.

## Installation

```bash
npm install @openai/codex-sdk
```

Requires Node.js 18+. The SDK wraps the bundled `codex` binary, communicating via JSONL events over stdin/stdout.

## Quick Start

```typescript
import { Codex } from "@openai/codex-sdk";

const codex = new Codex();
const thread = codex.startThread({ workingDirectory: "/path/to/project" });

// Buffered (waits for completion)
const turn = await thread.run("Fix the TypeScript errors");
console.log(turn.finalResponse);

// Streaming (real-time events)
const { events } = await thread.runStreamed("Implement the feature");
for await (const event of events) {
  handleEvent(event);
}
```

## Core Concepts

### Codex Client

```typescript
const codex = new Codex({
  env: { PATH: "/usr/local/bin" },  // Environment for CLI
  config: {
    show_raw_agent_reasoning: true,
    sandbox_workspace_write: { network_access: true }
  }
});
```

### Thread (Conversation Session)

```typescript
// New thread
const thread = codex.startThread({
  workingDirectory: "/path/to/project",
  skipGitRepoCheck: true  // Skip Git repo requirement
});

// Resume existing thread (persisted in ~/.codex/sessions)
const thread = codex.resumeThread(savedThreadId);
```

### Events (what happens during execution)

| Event | Description |
|-------|-------------|
| `thread.started` | Thread created, contains `thread_id` for resuming |
| `turn.started` | Prompt sent to model |
| `turn.completed` | Turn finished, contains `usage` (tokens) |
| `turn.failed` | Error occurred |
| `item.started/updated/completed` | Item lifecycle |

### Items (what the agent produces)

| Item Type | Fields | Description |
|-----------|--------|-------------|
| `agent_message` | `text` | Assistant response |
| `reasoning` | `text` | Agent thinking |
| `command_execution` | `command`, `status`, `exit_code` | Shell commands |
| `file_change` | `changes[]` with `kind`, `path` | File modifications |
| `todo_list` | `items[]` with `text`, `completed` | Task tracking |
| `mcp_tool_call` | Tool invocation data | MCP tool calls |
| `web_search` | Search results | Web searches |

## Streaming Pattern

```typescript
import type { ThreadEvent, ThreadItem } from "@openai/codex-sdk";

const handleItem = (item: ThreadItem): void => {
  switch (item.type) {
    case "agent_message":
      console.log(`Assistant: ${item.text}`);
      break;
    case "reasoning":
      console.log(`Thinking: ${item.text}`);
      break;
    case "command_execution":
      console.log(`Command: ${item.command} (${item.status})`);
      break;
    case "file_change":
      item.changes.forEach(c => console.log(`${c.kind}: ${c.path}`));
      break;
    case "todo_list":
      item.items.forEach(t => console.log(`[${t.completed ? "x" : " "}] ${t.text}`));
      break;
  }
};

const handleEvent = (event: ThreadEvent): void => {
  switch (event.type) {
    case "item.completed":
      handleItem(event.item);
      break;
    case "turn.completed":
      console.log(`Tokens: ${event.usage.input_tokens} in, ${event.usage.output_tokens} out`);
      break;
    case "turn.failed":
      console.error(`Error: ${event.error.message}`);
      break;
  }
};

const { events } = await thread.runStreamed(prompt);
for await (const event of events) {
  handleEvent(event);
}
```

## Structured Output

```typescript
// JSON Schema
const turn = await thread.run("Summarize status", {
  outputSchema: {
    type: "object",
    properties: {
      summary: { type: "string" },
      status: { type: "string", enum: ["ok", "action_required"] }
    },
    required: ["summary", "status"],
    additionalProperties: false
  }
});

// With Zod
import { z } from "zod";
import zodToJsonSchema from "zod-to-json-schema";

const schema = z.object({
  summary: z.string(),
  status: z.enum(["ok", "action_required"])
});

const turn = await thread.run("Summarize status", {
  outputSchema: zodToJsonSchema(schema, { target: "openAi" })
});
```

## Image Input

```typescript
const turn = await thread.run([
  { type: "text", text: "Describe these screenshots" },
  { type: "local_image", path: "./screenshot1.png" },
  { type: "local_image", path: "./screenshot2.jpg" }
]);
```

## Electron Integration

See [references/electron-patterns.md](references/electron-patterns.md) for complete Electron IPC patterns including:
- Main process Codex service
- Preload bridge API
- Renderer React hooks
- Real-time streaming to UI

## API Reference

See [references/api.md](references/api.md) for complete type definitions and configuration options.
