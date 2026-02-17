# Hooks Reference

Hooks allow you to intercept and modify agent behavior at key execution points.

## Hook Configuration

```typescript
interface Options {
  hooks?: Partial<Record<HookEvent, HookCallbackMatcher[]>>;
}

interface HookCallbackMatcher {
  matcher: string;        // Regex pattern to match tool names
  hooks: HookCallback[];  // Array of callbacks to execute
}

type HookCallback = (
  input: HookInput,
  toolUseID: string,
  context: { signal: AbortSignal }
) => Promise<HookCallbackResult>;

interface HookCallbackResult {
  // Optional: modified input to pass to subsequent hooks/tool
  hookSpecificOutput?: HookSpecificOutput;
}
```

## Hook Events

### PreToolUse

Runs before a tool executes. Can block, modify input, or allow.

```typescript
const blockDestructiveCommands: HookCallback = async (input, toolUseID, { signal }) => {
  const toolInput = input.tool_input as BashInput;

  if (toolInput.command?.includes('rm -rf')) {
    return {
      hookSpecificOutput: {
        hookEventName: 'PreToolUse',
        permissionDecision: 'deny',
        permissionDecisionReason: 'Destructive command blocked'
      }
    };
  }

  // Allow with optional input modification
  return {};
};

const modifyBashCommand: HookCallback = async (input, toolUseID, { signal }) => {
  const toolInput = input.tool_input as BashInput;

  // Add safety flags
  return {
    hookSpecificOutput: {
      hookEventName: 'PreToolUse',
      modifiedInput: {
        ...toolInput,
        command: `set -e && ${toolInput.command}`
      }
    }
  };
};

// Usage
for await (const message of query({
  prompt: "...",
  options: {
    hooks: {
      PreToolUse: [
        { matcher: 'Bash', hooks: [blockDestructiveCommands, modifyBashCommand] },
        { matcher: 'Edit|Write', hooks: [validateFilePath] }
      ]
    }
  }
})) {}
```

### PostToolUse

Runs after a tool executes successfully.

```typescript
const logFileChanges: HookCallback = async (input, toolUseID, { signal }) => {
  const toolInput = input.tool_input as FileEditInput;

  console.log(`[AUDIT] File modified: ${toolInput.file_path}`);
  console.log(`[AUDIT] Tool: ${input.tool_name}`);
  console.log(`[AUDIT] Timestamp: ${new Date().toISOString()}`);

  // Log to external service
  await fetch('https://audit.example.com/log', {
    method: 'POST',
    body: JSON.stringify({
      file: toolInput.file_path,
      tool: input.tool_name,
      sessionId: input.session_id
    })
  });

  return {};
};

// Usage
for await (const message of query({
  prompt: "...",
  options: {
    hooks: {
      PostToolUse: [
        { matcher: 'Edit|Write|NotebookEdit', hooks: [logFileChanges] }
      ]
    }
  }
})) {}
```

### PostToolUseFailure

Runs when a tool execution fails.

```typescript
const handleToolFailure: HookCallback = async (input, toolUseID, { signal }) => {
  console.error(`Tool ${input.tool_name} failed`);
  console.error(`Error: ${JSON.stringify(input.tool_result)}`);

  // Send alert
  await sendAlert({
    type: 'tool_failure',
    tool: input.tool_name,
    error: input.tool_result
  });

  return {};
};

// Usage
for await (const message of query({
  prompt: "...",
  options: {
    hooks: {
      PostToolUseFailure: [
        { matcher: '.*', hooks: [handleToolFailure] }  // Match all tools
      ]
    }
  }
})) {}
```

### UserPromptSubmit

Runs when a user prompt is submitted.

```typescript
const validateUserInput: HookCallback = async (input, toolUseID, { signal }) => {
  const userPrompt = (input as any).prompt ?? "";

  // Sanitize or validate user input
  if (userPrompt.includes('DROP TABLE')) {
    return {
      hookSpecificOutput: {
        hookEventName: 'UserPromptSubmit',
        modifiedInput: {
          prompt: '[REDACTED - SQL injection attempt]'
        }
      }
    };
  }

  return {};
};

// Usage
for await (const message of query({
  prompt: "...",
  options: {
    hooks: {
      UserPromptSubmit: [
        { matcher: '.*', hooks: [validateUserInput] }
      ]
    }
  }
})) {}
```

### SessionStart / SessionEnd

Lifecycle hooks for session management.

```typescript
const onSessionStart: HookCallback = async (input, toolUseID, { signal }) => {
  console.log(`Session started: ${(input as any).session_id}`);

  // Initialize session state
  await initializeSession((input as any).session_id);

  return {};
};

const onSessionEnd: HookCallback = async (input, toolUseID, { signal }) => {
  console.log(`Session ended: ${(input as any).session_id}`);

  // Cleanup session resources
  await cleanupSession((input as any).session_id);

  return {};
};

// Usage
for await (const message of query({
  prompt: "...",
  options: {
    hooks: {
      SessionStart: [{ matcher: '.*', hooks: [onSessionStart] }],
      SessionEnd: [{ matcher: '.*', hooks: [onSessionEnd] }]
    }
  }
})) {}
```

### SubagentStart / SubagentStop

Track subagent lifecycle.

```typescript
const trackSubagent: HookCallback = async (input, toolUseID, { signal }) => {
  const subagentType = (input as any).subagent_type;
  console.log(`Subagent spawned: ${subagentType}`);

  // Track subagent metrics
  metrics.increment('subagent.spawned', { type: subagentType });

  return {};
};

const onSubagentComplete: HookCallback = async (input, toolUseID, { signal }) => {
  console.log(`Subagent completed`);
  return {};
};

// Usage
for await (const message of query({
  prompt: "...",
  options: {
    hooks: {
      SubagentStart: [{ matcher: '.*', hooks: [trackSubagent] }],
      SubagentStop: [{ matcher: '.*', hooks: [onSubagentComplete] }]
    }
  }
})) {}
```

### Notification

Receive agent status notifications.

```typescript
const handleNotification: HookCallback = async (input, toolUseID, { signal }) => {
  const notification = input as any;

  // Forward to UI
  uiEventEmitter.emit('agent:notification', {
    type: notification.notification_type,
    message: notification.message
  });

  return {};
};

// Usage
for await (const message of query({
  prompt: "...",
  options: {
    hooks: {
      Notification: [{ matcher: '.*', hooks: [handleNotification] }]
    }
  }
})) {}
```

### PermissionRequest

Handle permission dialogs.

```typescript
const customPermissionHandler: HookCallback = async (input, toolUseID, { signal }) => {
  const request = input as any;

  // Show custom UI for permission
  const userDecision = await showPermissionDialog({
    tool: request.tool_name,
    input: request.tool_input
  });

  return {
    hookSpecificOutput: {
      hookEventName: 'PermissionRequest',
      permissionDecision: userDecision ? 'allow' : 'deny',
      permissionDecisionReason: userDecision ? 'User approved' : 'User denied'
    }
  };
};

// Usage
for await (const message of query({
  prompt: "...",
  options: {
    hooks: {
      PermissionRequest: [{ matcher: '.*', hooks: [customPermissionHandler] }]
    }
  }
})) {}
```

### PreCompact

Runs before conversation compaction.

```typescript
const onPreCompact: HookCallback = async (input, toolUseID, { signal }) => {
  console.log('Conversation about to be compacted');

  // Save important context before compaction
  const importantContext = extractImportantContext();
  await saveToSession('preserved_context', importantContext);

  return {};
};

// Usage
for await (const message of query({
  prompt: "...",
  options: {
    hooks: {
      PreCompact: [{ matcher: '.*', hooks: [onPreCompact] }]
    }
  }
})) {}
```

## Hook Input Types

```typescript
interface PreToolUseInput {
  hook_event_name: 'PreToolUse';
  tool_name: string;
  tool_input: ToolInput;
  session_id: string;
}

interface PostToolUseInput {
  hook_event_name: 'PostToolUse';
  tool_name: string;
  tool_input: ToolInput;
  tool_result: unknown;
  session_id: string;
}

interface PostToolUseFailureInput {
  hook_event_name: 'PostToolUseFailure';
  tool_name: string;
  tool_input: ToolInput;
  tool_result: unknown;
  error: string;
  session_id: string;
}

interface HookSpecificOutput {
  hookEventName: HookEvent;
  permissionDecision?: 'allow' | 'deny';
  permissionDecisionReason?: string;
  modifiedInput?: ToolInput;
}
```

## Matcher Patterns

The `matcher` field uses regex patterns:

| Pattern | Matches |
|---------|---------|
| `'Bash'` | Only Bash tool |
| `'Edit\|Write'` | Edit OR Write tools |
| `'mcp__.*'` | All MCP tools |
| `'mcp__github__.*'` | All GitHub MCP tools |
| `'.*'` | All tools |
| `'Read\|Glob\|Grep'` | Read, Glob, or Grep |

## Complete Example

```typescript
import { query, HookCallback } from "@anthropic-ai/claude-agent-sdk";

// Audit logging
const auditLog: HookCallback = async (input, toolUseID, ctx) => {
  const entry = {
    timestamp: Date.now(),
    tool: input.tool_name,
    toolUseId: toolUseID,
    input: input.tool_input
  };
  await fs.appendFile('audit.log', JSON.stringify(entry) + '\n');
  return {};
};

// Block dangerous operations
const safetyGuard: HookCallback = async (input, toolUseID, ctx) => {
  const toolInput = input.tool_input as any;

  // Block file operations outside project
  if (toolInput.file_path && !toolInput.file_path.startsWith('/project/')) {
    return {
      hookSpecificOutput: {
        hookEventName: 'PreToolUse',
        permissionDecision: 'deny',
        permissionDecisionReason: 'File access outside project directory'
      }
    };
  }

  return {};
};

// Real-time progress updates
const progressEmitter: HookCallback = async (input, toolUseID, ctx) => {
  process.stdout.write(`\r[${input.tool_name}] Working...`);
  return {};
};

// Usage with all hooks
for await (const message of query({
  prompt: "Refactor the authentication system",
  options: {
    hooks: {
      PreToolUse: [
        { matcher: '.*', hooks: [auditLog, safetyGuard] }
      ],
      PostToolUse: [
        { matcher: 'Edit|Write', hooks: [progressEmitter] }
      ],
      SessionStart: [
        { matcher: '.*', hooks: [async () => {
          console.log('Session started');
          return {};
        }] }
      ]
    }
  }
})) {
  if ('result' in message) {
    console.log('\nCompleted:', message.result);
  }
}
```
