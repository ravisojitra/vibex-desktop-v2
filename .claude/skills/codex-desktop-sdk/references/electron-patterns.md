# Electron Integration Patterns

## Table of Contents

- [Architecture Overview](#architecture-overview)
- [Main Process Service](#main-process-service)
- [Preload Bridge](#preload-bridge)
- [Renderer Hooks](#renderer-hooks)
- [Complete Example](#complete-example)

---

## Architecture Overview

```
┌─────────────────────────────────────────────────────────────┐
│                      Renderer Process                        │
│  ┌─────────────────────────────────────────────────────┐    │
│  │  React Components                                    │    │
│  │  - useCodex() hook                                   │    │
│  │  - Event handlers                                    │    │
│  │  - UI state                                          │    │
│  └─────────────────────────────────────────────────────┘    │
│                           │                                  │
│                    window.codexAPI                           │
└───────────────────────────┼─────────────────────────────────┘
                            │ IPC (contextBridge)
┌───────────────────────────┼─────────────────────────────────┐
│                      Preload Script                          │
│  - Exposes codexAPI via contextBridge                       │
│  - Handles IPC communication                                 │
└───────────────────────────┼─────────────────────────────────┘
                            │ ipcRenderer/ipcMain
┌───────────────────────────┼─────────────────────────────────┐
│                      Main Process                            │
│  ┌─────────────────────────────────────────────────────┐    │
│  │  CodexService                                        │    │
│  │  - Codex instance                                    │    │
│  │  - Thread management                                 │    │
│  │  - Event streaming                                   │    │
│  └─────────────────────────────────────────────────────┘    │
│                           │                                  │
│                    Codex SDK (spawns CLI)                    │
└─────────────────────────────────────────────────────────────┘
```

---

## Main Process Service

### src/main/codex-service.ts

```typescript
import { Codex, Thread, ThreadEvent, ThreadItem } from "@openai/codex-sdk";
import { ipcMain, BrowserWindow } from "electron";

class CodexService {
  private codex: Codex;
  private threads: Map<string, Thread> = new Map();
  private mainWindow: BrowserWindow | null = null;

  constructor() {
    this.codex = new Codex();
    this.setupIpcHandlers();
  }

  setMainWindow(window: BrowserWindow) {
    this.mainWindow = window;
  }

  private setupIpcHandlers() {
    // Start a new thread
    ipcMain.handle("codex:startThread", async (_, options?: {
      workingDirectory?: string;
      skipGitRepoCheck?: boolean;
    }) => {
      const thread = this.codex.startThread(options);
      // Thread ID is null until first turn, use temp ID
      const tempId = `temp_${Date.now()}`;
      this.threads.set(tempId, thread);
      return { tempId };
    });

    // Resume existing thread
    ipcMain.handle("codex:resumeThread", async (_, threadId: string) => {
      const thread = this.codex.resumeThread(threadId);
      this.threads.set(threadId, thread);
      return { threadId };
    });

    // Run prompt (buffered)
    ipcMain.handle("codex:run", async (_, {
      threadKey,
      prompt,
      options
    }: {
      threadKey: string;
      prompt: string;
      options?: { outputSchema?: object };
    }) => {
      const thread = this.threads.get(threadKey);
      if (!thread) throw new Error(`Thread not found: ${threadKey}`);

      const turn = await thread.run(prompt, options);

      // Update thread key if we now have real ID
      if (thread.id && threadKey.startsWith("temp_")) {
        this.threads.delete(threadKey);
        this.threads.set(thread.id, thread);
      }

      return {
        threadId: thread.id,
        items: turn.items,
        finalResponse: turn.finalResponse,
        usage: turn.usage
      };
    });

    // Run prompt (streaming)
    ipcMain.handle("codex:runStreamed", async (_, {
      threadKey,
      prompt,
      options
    }: {
      threadKey: string;
      prompt: string;
      options?: { outputSchema?: object };
    }) => {
      const thread = this.threads.get(threadKey);
      if (!thread) throw new Error(`Thread not found: ${threadKey}`);

      const { events } = await thread.runStreamed(prompt, options);

      // Stream events to renderer
      (async () => {
        try {
          for await (const event of events) {
            this.sendToRenderer("codex:event", { threadKey, event });

            // Update thread key on thread.started
            if (event.type === "thread.started" && threadKey.startsWith("temp_")) {
              this.threads.delete(threadKey);
              this.threads.set(event.thread_id, thread);
            }
          }
          this.sendToRenderer("codex:streamEnd", { threadKey });
        } catch (error) {
          this.sendToRenderer("codex:streamError", {
            threadKey,
            error: error instanceof Error ? error.message : String(error)
          });
        }
      })();

      return { started: true };
    });

    // Get thread info
    ipcMain.handle("codex:getThreadId", async (_, threadKey: string) => {
      const thread = this.threads.get(threadKey);
      return thread?.id ?? null;
    });

    // Clean up thread
    ipcMain.handle("codex:closeThread", async (_, threadKey: string) => {
      this.threads.delete(threadKey);
      return { closed: true };
    });
  }

  private sendToRenderer(channel: string, data: unknown) {
    this.mainWindow?.webContents.send(channel, data);
  }
}

export const codexService = new CodexService();
```

### src/main/index.ts

```typescript
import { app, BrowserWindow } from "electron";
import { codexService } from "./codex-service";

function createWindow() {
  const mainWindow = new BrowserWindow({
    width: 1200,
    height: 800,
    webPreferences: {
      preload: join(__dirname, "../preload/index.js"),
      sandbox: false
    }
  });

  codexService.setMainWindow(mainWindow);

  // ... rest of window setup
}

app.whenReady().then(createWindow);
```

---

## Preload Bridge

### src/preload/index.ts

```typescript
import { contextBridge, ipcRenderer } from "electron";

export interface CodexAPI {
  startThread: (options?: {
    workingDirectory?: string;
    skipGitRepoCheck?: boolean;
  }) => Promise<{ tempId: string }>;

  resumeThread: (threadId: string) => Promise<{ threadId: string }>;

  run: (params: {
    threadKey: string;
    prompt: string;
    options?: { outputSchema?: object };
  }) => Promise<{
    threadId: string | null;
    items: unknown[];
    finalResponse: string;
    usage: { input_tokens: number; output_tokens: number };
  }>;

  runStreamed: (params: {
    threadKey: string;
    prompt: string;
    options?: { outputSchema?: object };
  }) => Promise<{ started: boolean }>;

  getThreadId: (threadKey: string) => Promise<string | null>;

  closeThread: (threadKey: string) => Promise<{ closed: boolean }>;

  onEvent: (callback: (data: { threadKey: string; event: unknown }) => void) => () => void;

  onStreamEnd: (callback: (data: { threadKey: string }) => void) => () => void;

  onStreamError: (callback: (data: { threadKey: string; error: string }) => void) => () => void;
}

const codexAPI: CodexAPI = {
  startThread: (options) => ipcRenderer.invoke("codex:startThread", options),
  resumeThread: (threadId) => ipcRenderer.invoke("codex:resumeThread", threadId),
  run: (params) => ipcRenderer.invoke("codex:run", params),
  runStreamed: (params) => ipcRenderer.invoke("codex:runStreamed", params),
  getThreadId: (threadKey) => ipcRenderer.invoke("codex:getThreadId", threadKey),
  closeThread: (threadKey) => ipcRenderer.invoke("codex:closeThread", threadKey),

  onEvent: (callback) => {
    const handler = (_: unknown, data: { threadKey: string; event: unknown }) => callback(data);
    ipcRenderer.on("codex:event", handler);
    return () => ipcRenderer.removeListener("codex:event", handler);
  },

  onStreamEnd: (callback) => {
    const handler = (_: unknown, data: { threadKey: string }) => callback(data);
    ipcRenderer.on("codex:streamEnd", handler);
    return () => ipcRenderer.removeListener("codex:streamEnd", handler);
  },

  onStreamError: (callback) => {
    const handler = (_: unknown, data: { threadKey: string; error: string }) => callback(data);
    ipcRenderer.on("codex:streamError", handler);
    return () => ipcRenderer.removeListener("codex:streamError", handler);
  }
};

contextBridge.exposeInMainWorld("codexAPI", codexAPI);
```

### src/preload/index.d.ts

```typescript
import type { CodexAPI } from "./index";

declare global {
  interface Window {
    codexAPI: CodexAPI;
  }
}
```

---

## Renderer Hooks

### src/renderer/src/hooks/useCodex.ts

```typescript
import { useState, useEffect, useCallback, useRef } from "react";

interface ThreadItem {
  type: string;
  text?: string;
  command?: string;
  status?: string;
  exit_code?: number;
  changes?: Array<{ kind: string; path: string }>;
  items?: Array<{ text: string; completed: boolean }>;
}

interface ThreadEvent {
  type: string;
  item?: ThreadItem;
  thread_id?: string;
  usage?: { input_tokens: number; output_tokens: number };
  error?: { message: string };
}

interface UseCodexOptions {
  workingDirectory?: string;
  skipGitRepoCheck?: boolean;
  onEvent?: (event: ThreadEvent) => void;
}

interface UseCodexReturn {
  isReady: boolean;
  isStreaming: boolean;
  threadId: string | null;
  items: ThreadItem[];
  error: string | null;
  run: (prompt: string) => Promise<void>;
  runStreamed: (prompt: string) => void;
  clear: () => void;
}

export function useCodex(options: UseCodexOptions = {}): UseCodexReturn {
  const [isReady, setIsReady] = useState(false);
  const [isStreaming, setIsStreaming] = useState(false);
  const [threadId, setThreadId] = useState<string | null>(null);
  const [items, setItems] = useState<ThreadItem[]>([]);
  const [error, setError] = useState<string | null>(null);

  const threadKeyRef = useRef<string | null>(null);
  const cleanupRef = useRef<(() => void)[]>([]);

  // Initialize thread
  useEffect(() => {
    const init = async () => {
      try {
        const { tempId } = await window.codexAPI.startThread({
          workingDirectory: options.workingDirectory,
          skipGitRepoCheck: options.skipGitRepoCheck
        });
        threadKeyRef.current = tempId;
        setIsReady(true);
      } catch (err) {
        setError(err instanceof Error ? err.message : String(err));
      }
    };

    init();

    return () => {
      if (threadKeyRef.current) {
        window.codexAPI.closeThread(threadKeyRef.current);
      }
      cleanupRef.current.forEach(fn => fn());
    };
  }, [options.workingDirectory, options.skipGitRepoCheck]);

  // Set up event listeners
  useEffect(() => {
    const unsubEvent = window.codexAPI.onEvent(({ threadKey, event }) => {
      if (threadKey !== threadKeyRef.current) return;

      const typedEvent = event as ThreadEvent;
      options.onEvent?.(typedEvent);

      if (typedEvent.type === "thread.started" && typedEvent.thread_id) {
        setThreadId(typedEvent.thread_id);
        threadKeyRef.current = typedEvent.thread_id;
      }

      if (typedEvent.type === "item.completed" && typedEvent.item) {
        setItems(prev => [...prev, typedEvent.item!]);
      }
    });

    const unsubEnd = window.codexAPI.onStreamEnd(({ threadKey }) => {
      if (threadKey === threadKeyRef.current) {
        setIsStreaming(false);
      }
    });

    const unsubError = window.codexAPI.onStreamError(({ threadKey, error }) => {
      if (threadKey === threadKeyRef.current) {
        setError(error);
        setIsStreaming(false);
      }
    });

    cleanupRef.current = [unsubEvent, unsubEnd, unsubError];

    return () => {
      unsubEvent();
      unsubEnd();
      unsubError();
    };
  }, [options.onEvent]);

  const run = useCallback(async (prompt: string) => {
    if (!threadKeyRef.current) return;

    setError(null);
    try {
      const result = await window.codexAPI.run({
        threadKey: threadKeyRef.current,
        prompt
      });

      if (result.threadId) {
        setThreadId(result.threadId);
        threadKeyRef.current = result.threadId;
      }

      setItems(prev => [...prev, ...result.items as ThreadItem[]]);
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
    }
  }, []);

  const runStreamed = useCallback((prompt: string) => {
    if (!threadKeyRef.current) return;

    setError(null);
    setIsStreaming(true);

    window.codexAPI.runStreamed({
      threadKey: threadKeyRef.current,
      prompt
    }).catch(err => {
      setError(err instanceof Error ? err.message : String(err));
      setIsStreaming(false);
    });
  }, []);

  const clear = useCallback(() => {
    setItems([]);
    setError(null);
  }, []);

  return {
    isReady,
    isStreaming,
    threadId,
    items,
    error,
    run,
    runStreamed,
    clear
  };
}
```

---

## Complete Example

### src/renderer/src/components/CodexChat.tsx

```tsx
import { useState } from "react";
import { useCodex } from "../hooks/useCodex";

export function CodexChat({ projectPath }: { projectPath: string }) {
  const [input, setInput] = useState("");

  const {
    isReady,
    isStreaming,
    items,
    error,
    runStreamed
  } = useCodex({
    workingDirectory: projectPath,
    skipGitRepoCheck: true,
    onEvent: (event) => {
      console.log("Event:", event);
    }
  });

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (input.trim() && isReady && !isStreaming) {
      runStreamed(input.trim());
      setInput("");
    }
  };

  return (
    <div className="flex flex-col h-full">
      {/* Messages */}
      <div className="flex-1 overflow-auto p-4 space-y-4">
        {items.map((item, i) => (
          <div key={i} className="p-3 rounded-lg bg-muted">
            {item.type === "agent_message" && (
              <p>{item.text}</p>
            )}
            {item.type === "reasoning" && (
              <p className="text-muted-foreground italic">{item.text}</p>
            )}
            {item.type === "command_execution" && (
              <code className="block bg-black text-green-400 p-2 rounded">
                $ {item.command} ({item.status})
              </code>
            )}
            {item.type === "file_change" && item.changes?.map((c, j) => (
              <p key={j} className="font-mono text-sm">
                {c.kind}: {c.path}
              </p>
            ))}
            {item.type === "todo_list" && (
              <ul className="list-none">
                {item.items?.map((t, j) => (
                  <li key={j}>
                    [{t.completed ? "x" : " "}] {t.text}
                  </li>
                ))}
              </ul>
            )}
          </div>
        ))}

        {isStreaming && (
          <div className="animate-pulse">Thinking...</div>
        )}

        {error && (
          <div className="text-destructive">Error: {error}</div>
        )}
      </div>

      {/* Input */}
      <form onSubmit={handleSubmit} className="p-4 border-t">
        <div className="flex gap-2">
          <input
            value={input}
            onChange={(e) => setInput(e.target.value)}
            placeholder={isReady ? "Ask Codex..." : "Initializing..."}
            disabled={!isReady || isStreaming}
            className="flex-1 px-3 py-2 border rounded"
          />
          <button
            type="submit"
            disabled={!isReady || isStreaming || !input.trim()}
            className="px-4 py-2 bg-primary text-primary-foreground rounded"
          >
            {isStreaming ? "..." : "Send"}
          </button>
        </div>
      </form>
    </div>
  );
}
```
