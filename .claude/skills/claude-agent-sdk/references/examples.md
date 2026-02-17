# Complete Working Examples

Practical examples for building applications with the Claude Agent SDK.

## Basic Agent

Simple agent that can read, edit, and run commands:

```typescript
import { query } from "@anthropic-ai/claude-agent-sdk";

async function runAgent(userRequest: string) {
  const messages: any[] = [];

  for await (const message of query({
    prompt: userRequest,
    options: {
      allowedTools: ["Read", "Edit", "Write", "Bash", "Glob", "Grep"],
      maxTurns: 10
    }
  })) {
    messages.push(message);

    // Log assistant responses
    if (message.type === "assistant") {
      for (const block of message.message.content) {
        if (block.type === "text") {
          console.log(block.text);
        }
        if (block.type === "tool_use") {
          console.log(`Using tool: ${block.name}`);
        }
      }
    }

    // Return final result
    if ("result" in message && message.subtype === "success") {
      return { success: true, result: message.result, messages };
    }
  }

  return { success: false, messages };
}

// Usage
const result = await runAgent("Find all TODO comments and list them");
console.log(result);
```

## Interactive Chat Application

Desktop app with continuous conversation:

```typescript
import { query } from "@anthropic-ai/claude-agent-sdk";
import readline from "readline";

class ChatAgent {
  private sessionId: string | undefined;

  async chat(userMessage: string): Promise<string> {
    let response = "";

    for await (const message of query({
      prompt: userMessage,
      options: {
        resume: this.sessionId,
        allowedTools: ["Read", "Edit", "Bash", "Glob", "Grep", "WebSearch"],
        permissionMode: "acceptEdits"
      }
    })) {
      // Capture session ID for continuity
      if (message.type === "system" && message.subtype === "init") {
        this.sessionId = message.session_id;
      }

      // Collect text responses
      if (message.type === "assistant") {
        for (const block of message.message.content) {
          if (block.type === "text") {
            response += block.text;
          }
        }
      }

      // Final result
      if ("result" in message && message.result) {
        response = message.result;
      }
    }

    return response;
  }
}

// Interactive CLI
const agent = new ChatAgent();
const rl = readline.createInterface({
  input: process.stdin,
  output: process.stdout
});

function prompt() {
  rl.question("\nYou: ", async (input) => {
    if (input.toLowerCase() === "exit") {
      rl.close();
      return;
    }

    const response = await agent.chat(input);
    console.log(`\nClaude: ${response}`);
    prompt();
  });
}

console.log("Chat with Claude (type 'exit' to quit)");
prompt();
```

## Code Review Agent

Specialized agent for reviewing code changes:

```typescript
import { query } from "@anthropic-ai/claude-agent-sdk";
import { z } from "zod";

const ReviewSchema = z.object({
  summary: z.string(),
  issues: z.array(z.object({
    severity: z.enum(["critical", "warning", "suggestion"]),
    file: z.string(),
    line: z.number().optional(),
    description: z.string(),
    suggestion: z.string().optional()
  })),
  approved: z.boolean(),
  score: z.number().min(0).max(10)
});

async function reviewCode(diffOrFiles: string): Promise<z.infer<typeof ReviewSchema>> {
  for await (const message of query({
    prompt: `Review the following code changes for:
- Security vulnerabilities
- Performance issues
- Code quality and best practices
- Potential bugs

Changes:
${diffOrFiles}`,
    options: {
      allowedTools: ["Read", "Glob", "Grep"],
      outputFormat: {
        type: "json_schema",
        schema: z.toJSONSchema(ReviewSchema)
      },
      systemPrompt: {
        type: "preset",
        preset: "claude_code",
        append: `You are a senior code reviewer. Be thorough but constructive.
Focus on actionable feedback. Score from 0-10 where 10 is perfect.`
      }
    }
  })) {
    if (message.type === "result" && message.structured_output) {
      return ReviewSchema.parse(message.structured_output);
    }
  }

  throw new Error("Review failed");
}

// Usage
const review = await reviewCode(await exec("git diff HEAD~1"));
console.log(`Score: ${review.score}/10`);
console.log(`Approved: ${review.approved}`);
review.issues.forEach(issue => {
  console.log(`[${issue.severity}] ${issue.file}: ${issue.description}`);
});
```

## Task Automation Agent

Agent that handles complex multi-step tasks:

```typescript
import { query, HookCallback } from "@anthropic-ai/claude-agent-sdk";

interface TaskProgress {
  step: string;
  status: "pending" | "running" | "completed" | "failed";
  details?: string;
}

async function automateTask(
  task: string,
  onProgress: (progress: TaskProgress) => void
): Promise<{ success: boolean; result: string }> {

  // Track tool usage for progress
  const trackProgress: HookCallback = async (input, toolUseID, ctx) => {
    onProgress({
      step: input.tool_name,
      status: "running",
      details: JSON.stringify(input.tool_input).slice(0, 100)
    });
    return {};
  };

  const trackCompletion: HookCallback = async (input, toolUseID, ctx) => {
    onProgress({
      step: input.tool_name,
      status: "completed"
    });
    return {};
  };

  for await (const message of query({
    prompt: task,
    options: {
      allowedTools: ["Read", "Write", "Edit", "Bash", "Glob", "Grep", "Task"],
      permissionMode: "acceptEdits",
      maxTurns: 20,
      hooks: {
        PreToolUse: [{ matcher: ".*", hooks: [trackProgress] }],
        PostToolUse: [{ matcher: ".*", hooks: [trackCompletion] }]
      },
      agents: {
        "researcher": {
          description: "Research and gather information",
          prompt: "You research topics and gather relevant information",
          tools: ["Read", "Glob", "Grep", "WebSearch"]
        },
        "implementer": {
          description: "Implement code changes",
          prompt: "You implement code changes following best practices",
          tools: ["Read", "Write", "Edit"]
        }
      }
    }
  })) {
    if ("result" in message) {
      return {
        success: message.subtype === "success",
        result: message.result ?? "Completed"
      };
    }
  }

  return { success: false, result: "Task did not complete" };
}

// Usage
await automateTask(
  "Add comprehensive error handling to all API endpoints",
  (progress) => console.log(`[${progress.status}] ${progress.step}`)
);
```

## Vibe Coding App Pattern

Pattern for a Lovable-style visual coding application:

```typescript
import { query, tool, createSdkMcpServer } from "@anthropic-ai/claude-agent-sdk";
import { z } from "zod";

// Custom tools for visual editing
const uiTools = createSdkMcpServer({
  name: "ui-tools",
  version: "1.0.0",
  tools: [
    tool(
      "preview_component",
      "Generate a preview of a React component",
      { componentPath: z.string() },
      async (args) => {
        // Render component preview
        const preview = await renderPreview(args.componentPath);
        return {
          content: [{
            type: "text",
            text: JSON.stringify({ previewUrl: preview.url, html: preview.html })
          }]
        };
      }
    ),
    tool(
      "apply_style",
      "Apply CSS styles to a component",
      {
        componentPath: z.string(),
        styles: z.record(z.string())
      },
      async (args) => {
        // Apply styles
        await updateStyles(args.componentPath, args.styles);
        return {
          content: [{ type: "text", text: "Styles applied successfully" }]
        };
      }
    )
  ]
});

interface UIEvent {
  type: "message" | "tool_call" | "preview" | "file_change" | "error";
  data: any;
}

async function* vibeCodeAgent(
  userRequest: string,
  onEvent: (event: UIEvent) => void
) {
  async function* messages() {
    yield {
      type: "user" as const,
      message: { role: "user" as const, content: userRequest }
    };
  }

  for await (const message of query({
    prompt: messages(),
    options: {
      cwd: process.cwd(),
      allowedTools: [
        "Read", "Write", "Edit", "Glob", "Grep", "Bash",
        "mcp__ui-tools__*"
      ],
      mcpServers: { "ui-tools": uiTools },
      permissionMode: "acceptEdits",
      enableFileCheckpointing: true,
      systemPrompt: {
        type: "preset",
        preset: "claude_code",
        append: `You are a visual coding assistant. When building UI:
1. Create clean, responsive React components
2. Use Tailwind CSS for styling
3. Preview components after creating them
4. Explain changes clearly to the user`
      },
      hooks: {
        PostToolUse: [{
          matcher: "Edit|Write",
          hooks: [async (input) => {
            const filePath = (input.tool_input as any).file_path;
            onEvent({ type: "file_change", data: { path: filePath } });
            return {};
          }]
        }]
      }
    }
  })) {
    // Stream events to UI
    if (message.type === "assistant") {
      for (const block of message.message.content) {
        if (block.type === "text") {
          onEvent({ type: "message", data: { text: block.text } });
        }
        if (block.type === "tool_use") {
          onEvent({ type: "tool_call", data: { tool: block.name, input: block.input } });
        }
      }
    }

    if ("result" in message) {
      yield message;
    }
  }
}

// Usage in Electron app
const events: UIEvent[] = [];
for await (const result of vibeCodeAgent(
  "Create a beautiful login page with email and password fields",
  (event) => {
    events.push(event);
    // Update UI in real-time
    mainWindow.webContents.send("agent:event", event);
  }
)) {
  mainWindow.webContents.send("agent:complete", result);
}
```

## File Rewind System

Implement undo/redo for file changes:

```typescript
import { query } from "@anthropic-ai/claude-agent-sdk";

class RewindableAgent {
  private sessionId: string | undefined;
  private checkpoints: Map<string, string> = new Map(); // uuid -> description

  async execute(task: string) {
    const opts = {
      resume: this.sessionId,
      enableFileCheckpointing: true,
      permissionMode: "acceptEdits" as const,
      extraArgs: { 'replay-user-messages': null },
      env: {
        ...process.env,
        CLAUDE_CODE_ENABLE_SDK_FILE_CHECKPOINTING: '1'
      },
      allowedTools: ["Read", "Edit", "Write", "Bash", "Glob"]
    };

    for await (const message of query({ prompt: task, options: opts })) {
      // Track session and checkpoints
      if (message.type === "system" && message.subtype === "init") {
        this.sessionId = message.session_id;
      }

      if (message.type === "user" && message.uuid) {
        this.checkpoints.set(message.uuid, task.slice(0, 50));
      }

      if ("result" in message) {
        return {
          success: message.subtype === "success",
          result: message.result,
          checkpoints: Array.from(this.checkpoints.entries())
        };
      }
    }
  }

  async rewindTo(checkpointUuid: string) {
    if (!this.sessionId) throw new Error("No active session");

    const q = query({
      prompt: "",
      options: {
        resume: this.sessionId,
        enableFileCheckpointing: true,
        extraArgs: { 'replay-user-messages': null },
        env: {
          ...process.env,
          CLAUDE_CODE_ENABLE_SDK_FILE_CHECKPOINTING: '1'
        }
      }
    });

    for await (const msg of q) {
      await q.rewindFiles(checkpointUuid);
      break;
    }

    // Remove checkpoints after this point
    let found = false;
    for (const [uuid] of this.checkpoints) {
      if (found) this.checkpoints.delete(uuid);
      if (uuid === checkpointUuid) found = true;
    }

    return { rewound: true, currentCheckpoint: checkpointUuid };
  }

  getCheckpoints() {
    return Array.from(this.checkpoints.entries()).map(([uuid, desc]) => ({
      id: uuid,
      description: desc
    }));
  }
}

// Usage
const agent = new RewindableAgent();

await agent.execute("Add a new user settings page");
await agent.execute("Add dark mode toggle to settings");
await agent.execute("Break something");  // Oops

// Undo last change
const checkpoints = agent.getCheckpoints();
await agent.rewindTo(checkpoints[checkpoints.length - 2].id);
```

## Multi-Agent Orchestration

Coordinate multiple specialized agents:

```typescript
import { query } from "@anthropic-ai/claude-agent-sdk";

interface AgentResult {
  agent: string;
  success: boolean;
  output: string;
}

async function orchestrate(
  task: string,
  agents: string[]
): Promise<AgentResult[]> {
  const results: AgentResult[] = [];

  for await (const message of query({
    prompt: `Coordinate the following task across specialized agents: ${task}

Available agents: ${agents.join(", ")}

1. Analyze the task
2. Delegate subtasks to appropriate agents
3. Combine their outputs
4. Report the final result`,
    options: {
      allowedTools: ["Read", "Glob", "Grep", "Task"],
      maxTurns: 30,
      agents: {
        "frontend-dev": {
          description: "Frontend development expert. Use for React, CSS, UI work.",
          prompt: "Expert in React, TypeScript, and modern CSS. Build beautiful UIs.",
          tools: ["Read", "Write", "Edit", "Glob"],
          model: "sonnet"
        },
        "backend-dev": {
          description: "Backend development expert. Use for API, database, server work.",
          prompt: "Expert in Node.js, databases, and API design. Build robust backends.",
          tools: ["Read", "Write", "Edit", "Bash", "Glob"],
          model: "sonnet"
        },
        "tester": {
          description: "QA and testing expert. Use for writing and running tests.",
          prompt: "Expert in testing strategies. Write comprehensive tests.",
          tools: ["Read", "Write", "Edit", "Bash", "Glob"],
          model: "haiku"
        },
        "reviewer": {
          description: "Code review expert. Use for reviewing code quality.",
          prompt: "Senior engineer reviewing for quality, security, and best practices.",
          tools: ["Read", "Glob", "Grep"],
          model: "opus"
        }
      }
    }
  })) {
    // Track subagent invocations
    if (message.type === "assistant") {
      for (const block of message.message.content) {
        if (block.type === "tool_use" && block.name === "Task") {
          results.push({
            agent: (block.input as any).subagent_type,
            success: true,
            output: "Delegated"
          });
        }
      }
    }

    if ("result" in message) {
      return results;
    }
  }

  return results;
}

// Usage
const results = await orchestrate(
  "Build a user dashboard with charts showing activity metrics",
  ["frontend-dev", "backend-dev", "tester", "reviewer"]
);
```

## Real-time Streaming to UI

Stream agent output to a frontend:

```typescript
import { query } from "@anthropic-ai/claude-agent-sdk";
import { WebSocket } from "ws";

function streamToWebSocket(ws: WebSocket, userPrompt: string) {
  (async () => {
    try {
      for await (const message of query({
        prompt: userPrompt,
        options: {
          allowedTools: ["Read", "Edit", "Write", "Bash", "Glob", "Grep"],
          includePartialMessages: true,
          permissionMode: "acceptEdits"
        }
      })) {
        // Stream different message types
        if (message.type === "stream_event") {
          ws.send(JSON.stringify({
            type: "stream",
            event: message.event
          }));
        }

        if (message.type === "assistant") {
          ws.send(JSON.stringify({
            type: "assistant",
            content: message.message.content
          }));
        }

        if ("result" in message) {
          ws.send(JSON.stringify({
            type: "result",
            success: message.subtype === "success",
            result: message.result,
            usage: message.usage,
            cost: message.total_cost_usd
          }));
        }
      }
    } catch (error) {
      ws.send(JSON.stringify({
        type: "error",
        message: error.message
      }));
    }
  })();
}

// WebSocket server
const wss = new WebSocketServer({ port: 8080 });
wss.on("connection", (ws) => {
  ws.on("message", (data) => {
    const { prompt } = JSON.parse(data.toString());
    streamToWebSocket(ws, prompt);
  });
});
```
