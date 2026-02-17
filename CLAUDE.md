# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## Commands

```bash
# Development
npm run dev           # Start Electron app in dev mode with HMR

# Build & Package
npm run build         # Typecheck then build for production
npm run build:mac     # Build and package for macOS
npm run build:win     # Build and package for Windows
npm run build:linux   # Build and package for Linux

# Code Quality
npm run lint          # ESLint with cache
npm run typecheck     # Run both node and web typechecks
npm run format        # Prettier formatting
```

## Architecture

This is an Electron desktop app ("VibeX") that uses AI agents to build software projects. It integrates the Claude Agent SDK and OpenAI Codex SDK.

### Process Structure

The app follows standard Electron architecture with three processes:

- **Main Process** (`src/main/`): Node.js runtime, handles system operations, database, AI agent execution
- **Preload** (`src/preload/`): Bridge between main and renderer, exposes `window.api` with typed IPC methods
- **Renderer** (`src/renderer/`): React app with Tailwind CSS, handles UI

### IPC Communication

All main↔renderer communication goes through IPC handlers registered in [src/main/ipc.ts](src/main/ipc.ts). The preload script exposes a typed API at `window.api` with namespaces: `db`, `agent`, `files`, `devServer`, `project`, `supabase`.

### Agent System

The VibexAgent (`src/main/agent/index.ts`) orchestrates AI-powered project building:

- Uses `@anthropic-ai/claude-agent-sdk` with `query()` for agentic loops
- Provides MCP tools: `vibex-tools` (design inspiration) and `supabase-tools` (database operations)
- Supports a `backend` subagent for auth/database setup tasks
- Streams events to renderer via `BrowserWindow.webContents.send('agent:event', ...)`
- State tracked per-chat with abort controllers and question resolvers

### Database

SQLite via `better-sqlite3` stored at `app.getPath('userData')/vibex.db`. Tables: `projects`, `chats`, `messages`, `supabase_connections`. The schema uses snake_case columns mapped to camelCase TypeScript interfaces.

### Key Patterns

**Renderer hooks** (`src/renderer/src/hooks/`):
- `useAgent`: Agent state, event handling, run/continue/abort operations
- `useProjects`, `useChats`, `useMessages`: Database CRUD via IPC
- `useFiles`: File tree and content with watch/unwatch
- `useDevServer`: Dev server lifecycle and log streaming

**Real-time updates**: Agent events stream via IPC events (`agent:event`), file changes via chokidar (`files:change`), dev server via spawn stdout (`devserver:event`).

### UI Components

- Uses shadcn/ui components (`src/renderer/src/components/ui/`)
- Workspace components (`src/renderer/src/components/workspace/`) handle chat, code editor (Monaco), preview panel
- Two pages: Dashboard (project list) and Workspace (main IDE view)

### Path Aliases

```typescript
@renderer/ → src/renderer/src/
@/         → src/renderer/src/
@preload/  → src/preload/
```
