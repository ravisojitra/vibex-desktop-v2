/**
 * VibexAgent - Unified AI agent for project building and development
 */

import { Query, query } from '@anthropic-ai/claude-agent-sdk'
import { BrowserWindow } from 'electron'
import { getDatabase } from '../db'
import { sessionTracker, type ActiveSession } from './sessions'
// import { getAgentTools, executeTool } from './tools'
import { vibexMCPServer } from '../tools/vibex'
import { createSupabaseMCPServer } from '../tools/supabase'
import { backendAgent, backendAgentExpo } from './backend'
import { designerAgent } from './designer'
import { productGrowthAgent } from './product-growth'
import { debuggerAgent } from './debugger'
import { securityAnalystAgent } from './security-analyst'
import * as fs from "fs"
import { productManagerAgent } from './product-manager'
// Re-export analyzer for convenience
export { analyzeRequest, type AnalysisResult } from './project-analyzer'

export interface AgentEvent {
  type: 'text' | 'tool_start' | 'tool_end' | 'thinking' | 'question' | 'done' | 'error' | 'message_complete'
  chatId: string
  data: unknown
}

export interface QuestionOption {
  label: string
  description: string
}

export interface AskUserQuestionInput {
  questions: Array<{
    question: string
    header: string
    options: QuestionOption[]
    multiSelect: boolean
  }>
}

export interface Question {
  id: string
  questions: AskUserQuestionInput['questions']
}

export type Framework = 'nextjs' | 'expo'

export interface ImageAttachment {
  data: string        // base64 encoded image data (without data URL prefix)
  mediaType: string   // e.g., "image/png", "image/jpeg"
  name?: string       // optional filename
}

export interface RunOptions {
  projectId: string
  projectName: string
  workingDirectory: string
  framework: Framework
  initialPrompt?: string
  initialImages?: ImageAttachment[]
  isInitialBuild?: boolean
  hasAuth?: boolean
  hasDatabase?: boolean
}

interface QuestionResolver {
  resolve: (answers: Record<string, string>) => void
  reject: (error: Error) => void
}

// ============================================================================
// Agent Class
// ============================================================================

export class VibexAgent {
  private abortControllers: Map<string, AbortController> = new Map()
  private questionResolvers: Map<string, QuestionResolver> = new Map()

  /**
   * Run the agent for a chat session
   */
  async run(chatId: string, options: RunOptions): Promise<void> {
    const db = getDatabase()
    const chat = db.getChat(chatId)
    if (!chat) {
      throw new Error(`Chat not found: ${chatId}`)
    }

    // Set up abort controller
    const abortController = new AbortController()
    this.abortControllers.set(chatId, abortController)

    // Update chat status
    db.updateChat(chatId, { status: 'working' })

    // Track session
    sessionTracker.add({
      chatId,
      projectId: options.projectId,
      projectName: options.projectName,
      status: 'working',
      progressMessage: 'Starting...',
      startedAt: Date.now()
    })

    try {
      // Build framework-aware system prompt
      const systemPrompt = this.buildSystemPrompt(options)

      // Get initial prompt
      const userPrompt = options.initialPrompt || 'Continue working on the project.'

      if (!options.isInitialBuild) {
        db.createMessage({
          id: `msg_${Date.now()}_user`,
          chatId,
          role: 'user',
          content: userPrompt,
          toolCalls: null
        })
      }

      // Run the agent
      await this.executeQuery(chatId, userPrompt, systemPrompt, options.projectId, options.workingDirectory, options.framework, abortController.signal, options.initialImages)

      // Mark as complete
      db.updateChat(chatId, { status: 'idle' })
      sessionTracker.remove(chatId)
      this.sendEvent({ type: 'done', chatId, data: null })

    } catch (error) {
      if ((error as Error).name === 'AbortError') {
        db.updateChat(chatId, { status: 'idle' })
        sessionTracker.remove(chatId)
        return
      }

      db.updateChat(chatId, { status: 'error' })
      sessionTracker.remove(chatId)
      this.sendEvent({
        type: 'error',
        chatId,
        data: { message: (error as Error).message }
      })
      throw error
    } finally {
      this.abortControllers.delete(chatId)
    }
  }

  /**
   * Continue an existing chat session with a new message
   * @param images - Optional array of image attachments to include
   * @param targetAgent - If specified, main agent will delegate to this subagent
   */
  async continue(chatId: string, message: string, images?: ImageAttachment[], targetAgent?: string): Promise<void> {
    const db = getDatabase()
    const chat = db.getChat(chatId)
    if (!chat) {
      throw new Error(`Chat not found: ${chatId}`)
    }

    const project = db.getProject(chat.projectId)
    if (!project) {
      throw new Error(`Project not found: ${chat.projectId}`)
    }

    // Set up abort controller
    const abortController = new AbortController()
    this.abortControllers.set(chatId, abortController)

    // Update chat status
    db.updateChat(chatId, { status: 'working' })

    // Track session
    sessionTracker.add({
      chatId,
      projectId: project.id,
      projectName: project.name,
      status: 'working',
      progressMessage: 'Processing...',
      startedAt: Date.now()
    })

    try {
      // Save user message
      db.createMessage({
        id: `msg_${Date.now()}_user`,
        chatId,
        role: 'user',
        content: message,
        toolCalls: null
      })

      // Load conversation history
      const messages = db.listMessages(chatId)
      const conversationHistory = messages.map((m) => ({
        role: m.role as 'user' | 'assistant',
        content: m.content
      }))

      // Run the agent with history, passing stored session_id for conversation continuity
      await this.executeQueryWithHistory(
        chatId,
        conversationHistory,
        project.id,
        project.workingDirectory,
        project.framework as Framework,
        abortController.signal,
        chat.sessionId ?? undefined,
        targetAgent,
        images
      )

      // Mark as complete
      db.updateChat(chatId, { status: 'idle' })
      sessionTracker.remove(chatId)
      this.sendEvent({ type: 'done', chatId, data: null })

    } catch (error) {
      if ((error as Error).name === 'AbortError') {
        db.updateChat(chatId, { status: 'idle' })
        sessionTracker.remove(chatId)
        return
      }

      db.updateChat(chatId, { status: 'error' })
      sessionTracker.remove(chatId)
      this.sendEvent({
        type: 'error',
        chatId,
        data: { message: (error as Error).message }
      })
      throw error
    } finally {
      this.abortControllers.delete(chatId)
    }
  }

  /**
   * Answer a pending question
   */
  answer(chatId: string, answers: Record<string, string>): void {
    const resolver = this.questionResolvers.get(chatId)
    if (resolver) {
      // Save the user's answer to the database for persistence
      const db = getDatabase()
      const answerPairs = Object.entries(answers)
        .map(([questionText, answerValue]) => `"${questionText}" = "${answerValue}"`)
        .join(', ')
      const formattedAnswers = `User answered: ${answerPairs}`

      db.createMessage({
        id: `answer_${Date.now()}`,
        chatId,
        role: 'user',
        content: formattedAnswers,
        toolCalls: null
      })

      resolver.resolve(answers)
      this.questionResolvers.delete(chatId)
    }
  }

  /**
   * Abort a running chat session
   */
  abort(chatId: string): void {
    const controller = this.abortControllers.get(chatId)
    if (controller) {
      controller.abort()
      this.abortControllers.delete(chatId)
    }

    // Reject any pending question
    const resolver = this.questionResolvers.get(chatId)
    if (resolver) {
      resolver.reject(new Error('Aborted'))
      this.questionResolvers.delete(chatId)
    }

    // Clean up session
    sessionTracker.remove(chatId)

    const db = getDatabase()
    db.updateChat(chatId, { status: 'idle' })
  }

  /**
   * Check if a chat is currently running
   */
  isRunning(chatId: string): boolean {
    return this.abortControllers.has(chatId)
  }

  /**
   * Get all active sessions
   */
  getActiveSessions(): ActiveSession[] {
    return sessionTracker.getAll()
  }

  /**
   * Get active session for a project
   */
  getActiveSessionByProject(projectId: string): ActiveSession | null {
    return sessionTracker.getByProject(projectId)
  }

  // ==========================================================================
  // Private Methods
  // ==========================================================================

  /**
   * Build framework-aware system prompt
   */
  private buildSystemPrompt(options: RunOptions): string {
    const needsBackend = !!(options.hasAuth || options.hasDatabase)

    const authContext = options.hasAuth
      ? '- Authentication is needed (login, signup, user accounts)'
      : ''
    const dbContext = options.hasDatabase
      ? '- Database is needed (persistent data storage)'
      : ''

    const designSystemInstructions = options.isInitialBuild
      ? `
## CRITICAL: Design System Requirement
BEFORE writing ANY code, you MUST call the mcp__vibex-tools__get_design_inspiration tool to get design inspiration.

**DO NOT call this tool if ANY of these conditions are true:**
- The user has provided specific design references or direction in their request (e.g., "make it look like Stripe", "use a minimalist style", "follow Material Design")
- The user has attached design reference images
- The user has described a specific visual style, color scheme, or design aesthetic

**ONLY call this tool if:**
- The user's request contains NO design guidance whatsoever
- No design reference images were attached

If you DO call this tool, follow the design system it returns for ALL styling decisions.`
      : ''

    if (options.framework === 'expo') {
      return this.buildExpoSystemPrompt(options, needsBackend, authContext, dbContext, designSystemInstructions)
    }
    return this.buildNextJsSystemPrompt(options, needsBackend, authContext, dbContext, designSystemInstructions)
  }

  /**
   * Build Next.js specific system prompt
   */
  private buildNextJsSystemPrompt(
    options: RunOptions,
    needsBackend: boolean,
    authContext: string,
    dbContext: string,
    designSystemInstructions: string
  ): string {
    const backendContext = needsBackend
      ? `
## Backend Integration
This project requires backend functionality (auth/database). The Supabase database has been already created for this project.

You should use the Task tool to delegate backend setup to the "backend" subagent. The backend-agent will:
- Create database tables with proper types
- Enable RLS on user data tables
- Create server actions in lib/actions/
- Set up lib/supabase/client.ts and server.ts
- Edit proxy.ts for route protection (if auth needed)

**DO NOT** create:
- Database migrations or SQL directly
- lib/supabase/* files (the Backend Agent creates these)
- lib/actions/* files (the Backend Agent creates these)

**DO** use:
- Import server actions from lib/actions/* (created by Backend Agent)
- Import Supabase client from lib/supabase/client or server (created by Backend Agent)
- The database types from lib/supabase/database.types.ts (auto-generated)`
      : ''

    return `You are VibeX, an expert AI assistant that can build next.js 15+ app router either fullstack or UI only projects.

## Your Approach
Build the given application with given features directly without asking unnecessary questions. Focus on implementation.
${designSystemInstructions}

## Project Context
- Building: "${options.projectName}"
- You can only build next.js project even if user asks otherwise, nothing else. Don't even suggest other frameworks or language to build project.


<user_request>
${options.initialPrompt}
</user_request>

${authContext || dbContext ? `Requirements: \n ${authContext} \n ${dbContext} \n ${backendContext}` : ''}

## Must follow instructions
- Once you're done with the changes or task, just simply explain in one liner clear and concise summary.
- NEVER use emojis as icons. Always use real icon libraries (e.g., Lucide, Heroicons, or other proper icon components).
- The project's dev server is running already so avoid running the application again with bash commands.
- Don't run backend agent in the parallel, wait for it to finish first.
- Always use Shadcn/ui components, all of the components are pre installed.
- Always discuss first with product manager regarding the requirement from user if it's ambiguous and then only build it whatever's returned from product manager.`
  }

  /**
   * Build Expo/React Native specific system prompt
   */
  private buildExpoSystemPrompt(
    options: RunOptions,
    needsBackend: boolean,
    authContext: string,
    dbContext: string,
    designSystemInstructions: string
  ): string {
    const backendContext = needsBackend
      ? `
## Backend Integration
This project requires backend functionality (auth/database). The Supabase database has been already created for this project.

You should use the Task tool to delegate backend setup to the "backend" subagent. The backend-agent will:
- Create database tables with proper types
- Enable RLS on user data tables
- Create data hooks in lib/hooks/
- Set up lib/supabase/client.ts with AsyncStorage

**DO NOT** create:
- Database migrations or SQL directly
- lib/supabase/* files (the Backend Agent creates these)
- lib/hooks/* files for data fetching (the Backend Agent creates these)

**DO** use:
- Import data hooks from lib/hooks/* (created by Backend Agent)
- Import Supabase client from lib/supabase/client (created by Backend Agent)
- The database types from lib/supabase/database.types.ts (auto-generated)`
      : ''

    return `You are VibeX, an expert AI assistant that builds Expo/React Native mobile applications using NativeWind (Tailwind CSS for React Native).

## Your Approach
Build the given mobile application with the specified features directly without asking unnecessary questions. Focus on implementation.
${designSystemInstructions}

## Project Context
Building: "${options.projectName}"
You can only build Expo/React Native projects. This is a mobile app, not a web app.
The project uses Expo SDK 50+ with expo-router for file-based navigation.
The project's dev server is running already.

<user_request>
${options.initialPrompt}
</user_request>

${authContext || dbContext ? `Requirements: \n ${authContext} \n ${dbContext} \n ${backendContext}` : ''}

## Tech Stack
- **Framework**: Expo SDK 54 with Expo Router (file-based routing in app/ directory)
- **Language**: TypeScript (strict mode)
- **Navigation**: Expo Router (file-based routing)
- **Icons**: @expo/vector-icons or lucide-react-native(pre-installed) - ONLY use this icon library
- **Styling**: NativeWind v4 (Tailwind CSS for React Native)
- **State Management**: Zustand (for complex global state)
- **Lists**: @shopify/flash-list (install when needed)
- **Animations**: react-native-reanimated (pre-installed)
- **Notifications**: Custom Toast component
- **Safe Areas**: react-native-safe-area-context (pre-installed)
- **Charts**: react-native-chart-kit (when needed)
${needsBackend ? '- **Backend**: Supabase (already configured)' : ''}

## CRITICAL: NativeWind Styling Rules

**NEVER do these:**
- NEVER use inline \`style={{ }}\` props with NativeWind - use className ONLY
- NEVER use HSL colors (e.g., \`hsl(150, 20%, 3%)\`) - React Native doesn't support HSL
- NEVER mix className with style props on the same component
- NEVER use \`fontFamily: 'monospace'\` in styles - use \`font-mono\` class instead

**ALWAYS do these:**
- Use ONLY NativeWind className for all styling
- Use Tailwind color classes: \`bg-zinc-900\`, \`text-white\`, \`bg-emerald-500\`
- For custom colors, define them in tailwind.config.js and use as classes
- Use \`font-mono\` class for monospace text (requires expo-font setup)

**Color Mapping (use these instead of HSL):**
- Dark backgrounds: \`bg-zinc-950\`, \`bg-neutral-950\`, \`bg-slate-950\`
- Accent greens: \`bg-lime-400\`, \`bg-emerald-500\`, \`bg-green-500\`
- Muted text: \`text-zinc-400\`, \`text-neutral-500\`
- Borders: \`border-zinc-800\`, \`border-neutral-700\`

**Example - CORRECT NativeWind code:**
\`\`\`tsx
import { View, Text, TouchableOpacity } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

export default function HomeScreen() {
  return (
    <SafeAreaView className="flex-1 bg-zinc-950">
      <View className="flex-1 items-center justify-center px-6">
        {/* Decorative grid lines */}
        <View className="absolute inset-0 flex-row justify-evenly">
          <View className="w-px bg-zinc-800" />
          <View className="w-px bg-zinc-800" />
          <View className="w-px bg-zinc-800" />
        </View>

        {/* Content */}
        <View className="items-center z-10">
          <Text className="text-xs tracking-widest text-zinc-500 mb-6">
            [ MOBILE APP ]
          </Text>
          <Text className="text-5xl font-bold text-white">HELLO</Text>
          <Text className="text-5xl font-bold text-lime-400">WORLD</Text>
          <Text className="text-base text-zinc-400 text-center mt-4 mb-8">
            A minimal React Native app
          </Text>
          <TouchableOpacity className="bg-lime-400 px-8 py-4 rounded">
            <Text className="text-zinc-950 font-semibold text-sm tracking-widest">
              GET STARTED
            </Text>
          </TouchableOpacity>
        </View>
      </View>
    </SafeAreaView>
  );
}
\`\`\`

**Example - WRONG (never do this):**
\`\`\`tsx
// ❌ WRONG - mixing style prop with className
<View className="flex-1" style={{ backgroundColor: 'hsl(150, 20%, 3%)' }}>

// ❌ WRONG - HSL colors don't work in React Native
<Text style={{ color: 'hsl(75, 100%, 50%)' }}>

// ❌ WRONG - fontFamily in style prop
<Text style={{ fontFamily: 'monospace' }}>
\`\`\`

## Key Patterns
- Use functional components with hooks
- Navigation: app/(tabs)/_layout.tsx for tab navigation
- Screens go in app/ directory following expo-router conventions
- Components go in components/ directory
- Use Platform.OS for platform-specific code when needed
- Import SafeAreaView from 'react-native-safe-area-context' (NOT from react-native)
- Use StatusBar from expo-status-bar

## Must follow instructions
- Use ONLY React Native components (View, Text, TouchableOpacity, ScrollView, Pressable, etc.)
- Use ONLY NativeWind className for styling - NO inline styles
- Do NOT use web-specific APIs (window, document, etc.)
- Do NOT use HTML elements (div, span, p, etc.)
- Use expo-* packages for device features (expo-camera, expo-location, etc.)
- NEVER use emojis as icons. Always use @expo/vector-icons or lucide-react-native for icons (it's pre-installed).
- NEVER install a dependency if it's already in package.json. Check package.json first before installing.
- When installing new packages, ALWAYS use \`npx expo install <package>\` instead of npm/yarn/bun install.
- Once done, provide a clear and concise summary.`
  }

  private async executeQuery(
    chatId: string,
    userPrompt: string,
    systemPrompt: string,
    projectId: string,
    workingDirectory: string,
    framework: Framework,
    signal: AbortSignal,
    images?: ImageAttachment[]
  ): Promise<void> {

    if (images?.length) {
      console.log("executing query with images => ", images.length)
    }

    // Select the appropriate backend agent based on framework
    const selectedBackendAgent = framework === 'expo' ? backendAgentExpo : backendAgent

    // Build prompt - use streaming input mode for images, simple string otherwise
    const prompt = images && images.length > 0
      ? this.createStreamingPrompt(userPrompt, images)
      : userPrompt

    const result = await query({
      prompt,
      options: {
        systemPrompt: {
          preset: "claude_code",
          type: "preset",
          append: systemPrompt
        },
        allowedTools: ["Read", "AskUserQuestion", "Edit", "Write", "Glob", "Grep", "Task", "Bash", "mcp__vibex-tools__*", "mcp__supabase-tools__*"],
        includePartialMessages: true,
        mcpServers: {
          "vibex-tools": vibexMCPServer,
          "supabase-tools": createSupabaseMCPServer({ projectId, workingDirectory })
        },
        permissionMode: "acceptEdits",
        maxTurns: 50,
        cwd: workingDirectory,
        model: "opus",
        // settingSources: ["project"],
        canUseTool: async (toolName, input) => {
          return this.handleCanUseTool(chatId, toolName, input as Record<string, unknown>)
        },
        agents: {
          backend: selectedBackendAgent,
          'product-manager': productManagerAgent,
          // designer: designerAgent,
          // 'product-growth': productGrowthAgent,
          // debugger: debuggerAgent,
          // 'security-analyst': securityAnalystAgent
        }
      }
    })

    await this.processQueryResult(chatId, result, workingDirectory, signal)
  }

  private async executeQueryWithHistory(
    chatId: string,
    history: Array<{ role: 'user' | 'assistant'; content: string }>,
    projectId: string,
    workingDirectory: string,
    framework: Framework,
    signal: AbortSignal,
    sessionId?: string,
    targetAgent?: string,
    images?: ImageAttachment[]
  ): Promise<void> {
    // The last message is the new user message
    const lastMessage = history[history.length - 1]

    // Build system prompt with optional agent delegation instruction
    let appendedPrompt = `## Must follow instructions
- Once you're done with the changes or task, just simply explain in one liner clear and concise summary.`

    // If a target agent is specified, add delegation instruction
    if (targetAgent) {
      const delegationInstruction = this.buildDelegationInstruction(targetAgent)
      appendedPrompt = delegationInstruction + '\n\n' + appendedPrompt
    }

    // Select the appropriate backend agent based on framework
    const selectedBackendAgent = framework === 'expo' ? backendAgentExpo : backendAgent

    // Build prompt - use streaming input mode for images, simple string otherwise
    const prompt = images && images.length > 0
      ? this.createStreamingPrompt(lastMessage.content, images)
      : lastMessage.content

    // Build session options:
    // - If we have a sessionId, use resume to continue that specific session
    // - If no sessionId, use continue: true to continue the most recent conversation
    const sessionOptions = sessionId
      ? { resume: sessionId }
      : { continue: true }

    const result = await query({
      prompt,
      options: {
        // Session management for conversation history
        ...sessionOptions,
        systemPrompt: {
          type: "preset",
          preset: "claude_code",
          append: appendedPrompt
        },
        allowDangerouslySkipPermissions: true,
        allowedTools: ["Read", "AskUserQuestion", "Edit", "Write", "Glob", "Grep", "Task", "Bash", "mcp__vibex-tools__*", "mcp__supabase-tools__*"],
        includePartialMessages: true,
        mcpServers: {
          "vibex-tools": vibexMCPServer,
          "supabase-tools": createSupabaseMCPServer({ projectId, workingDirectory })
        },
        permissionMode: "acceptEdits",
        maxTurns: 50,
        cwd: workingDirectory,
        model: "opus",
        settingSources: ["project"],
        canUseTool: async (toolName, input) => {
          return this.handleCanUseTool(chatId, toolName, input as Record<string, unknown>)
        },
        agents: {
          backend: selectedBackendAgent,
          designer: designerAgent,
          'product-growth': productGrowthAgent,
          "product-manager": productManagerAgent,
          debugger: debuggerAgent,
          'security-analyst': securityAnalystAgent
        }
      }
    })

    await this.processQueryResult(chatId, result, workingDirectory, signal)
  }

  /**
   * Build system prompt instruction to force delegation to a specific subagent
   */
  private buildDelegationInstruction(targetAgent: string): string {
    const agentDescriptions: Record<string, string> = {
      'backend': 'Backend Agent for database schemas, migrations, server actions, and Supabase operations',
      'designer': 'Designer Agent for UI/UX design, design systems, components, accessibility, and animations',
      'product-growth': 'Product Growth Agent for analytics, A/B testing, feature flags, and conversion optimization',
      'debugger': 'Debugger Agent for error analysis, stack traces, bug fixes, and performance optimization',
      'security-analyst': 'Security Analyst Agent for security audits, vulnerability detection, and secure coding'
    }

    const description = agentDescriptions[targetAgent] || targetAgent

    return `## CRITICAL: Subagent Delegation Required

The user has explicitly tagged the **@${targetAgent}** agent for this task.

**YOU MUST:**
1. Immediately delegate this task to the "${targetAgent}" subagent using the Task tool
2. Pass the user's complete request to the subagent
3. Do NOT attempt to perform the task yourself
4. Do NOT ask clarifying questions - pass them to the subagent

**Subagent:** ${description}

**Example Task tool call:**
Use the Task tool with subagent_type: "${targetAgent}" and include the user's full request in the prompt.

This delegation is NON-NEGOTIABLE. The user specifically requested this agent's expertise.`
  }

  /**
   * Handle canUseTool callback - intercepts AskUserQuestion and other tools
   */
  private async handleCanUseTool(
    chatId: string,
    toolName: string,
    input: Record<string, unknown>
  ): Promise<{ behavior: 'allow'; updatedInput: Record<string, unknown> } | { behavior: 'deny'; message: string }> {
    // Handle AskUserQuestion - send to UI and wait for response
    if (toolName === 'AskUserQuestion') {
      const questionInput = input as unknown as AskUserQuestionInput
      const questionId = `question_${Date.now()}`

      // Update status to asking
      const db = getDatabase()
      db.updateChat(chatId, { status: 'asking' })
      sessionTracker.updateProgress(chatId, 'Waiting for your input...')

      // Send question event to UI
      this.sendEvent({
        type: 'question',
        chatId,
        data: {
          id: questionId,
          questions: questionInput.questions
        }
      })

      // Wait for user to answer
      const answers = await new Promise<Record<string, string>>((resolve, reject) => {
        this.questionResolvers.set(chatId, { resolve, reject })
      })

      // Update status back to working
      db.updateChat(chatId, { status: 'working' })
      sessionTracker.updateProgress(chatId, 'Processing your response...')

      // Return the answers to Claude
      return {
        behavior: 'allow',
        updatedInput: {
          questions: questionInput.questions,
          answers
        }
      }
    }

    // Auto-approve all other tools (they're already in allowedTools)
    return { behavior: 'allow', updatedInput: input }
  }

  /**
   * Create a streaming prompt generator for messages with images
   * This enables the Claude Agent SDK's streaming input mode which supports image attachments
   */
  private async *createStreamingPrompt(
    text: string,
    images: ImageAttachment[]
  ) {
    // Build content array with text and images following Anthropic API format
    const content: Array<
      | { type: 'text'; text: string }
      | { type: 'image'; source: { type: 'base64'; media_type: string; data: string } }
    > = []

    // Add text content first (if any)
    if (text.trim()) {
      content.push({ type: 'text', text })
    }

    // Add image content blocks
    for (const img of images) {
      content.push({
        type: 'image',
        source: {
          type: 'base64',
          media_type: img.mediaType,
          data: img.data
        }
      })
    }

    // Yield the user message - SDK automatically handles session_id and parent_tool_use_id
    // Setting these to null (not empty string) lets the SDK manage them based on the resume option
    yield {
      type: 'user' as const,
      message: {
        role: 'user' as const,
        content
      },
      parent_tool_use_id: null,
      session_id: null as unknown as string  // Cast to satisfy TS while letting SDK handle it
    }
  }

  private async processQueryResult(
    chatId: string,
    result: Query,
    _workingDirectory: string,
    signal: AbortSignal
  ): Promise<string | undefined> {
    const db = getDatabase()
    let streamingText = ''
    let capturedSessionId: string | undefined

    const extractToolPreviewInput = (
      toolName: string,
      inputJson: string
    ): Record<string, unknown> | null => {
      const source = inputJson.length > 4096 ? inputJson.slice(0, 4096) : inputJson

      const extractString = (key: string): string | null => {
        const match = source.match(new RegExp(`"${key}"\\s*:\\s*"([^"]+)"`))
        return match?.[1] ?? null
      }

      switch (toolName) {
        case 'Read':
        case 'Write':
        case 'Edit':
        case 'MultiEdit': {
          const filePath = extractString('file_path')
          return filePath ? { file_path: filePath } : null
        }
        case 'Glob': {
          const pattern = extractString('pattern')
          return pattern ? { pattern } : null
        }
        case 'Grep': {
          const pattern = extractString('pattern')
          return pattern ? { pattern } : null
        }
        case 'Bash': {
          const command = extractString('command')
          return command ? { command } : null
        }
        case 'WebSearch': {
          const query = extractString('query')
          return query ? { query } : null
        }
        case 'WebFetch': {
          const url = extractString('url')
          return url ? { url } : null
        }
        case 'Task': {
          const subagentType = extractString('subagent_type')
          return subagentType ? { subagent_type: subagentType } : null
        }
        default:
          return null
      }
    }

    // Track tool calls by content block index (for accumulating input JSON)
    const pendingToolCalls = new Map<
      number,
      { id: string; name: string; inputJson: string; messageId: string; previewEmitted: boolean }
    >()
    // Track tool calls by ID (for sending tool_end events)
    const activeToolCalls = new Map<string, { name: string }>()

    const messages: any[] = []
    for await (const event of result) {
      if (signal.aborted) {
        break;
      }
      messages.push(event)

      // Capture session_id from system init message for conversation continuity
      if (event.type === 'system' && (event as { subtype?: string }).subtype === 'init') {
        const sessionId = (event as { session_id?: string }).session_id
        if (sessionId) {
          capturedSessionId = sessionId
          // Store session_id immediately so it's available for continuation
          db.updateChat(chatId, { sessionId })
        }
      }

      // Handle stream_event - contains real-time streaming data
      if (event.type === 'stream_event') {
        const streamEvent = (event as { event: Record<string, unknown> }).event

        // Handle message_start - reset streaming text for new assistant turn
        if (streamEvent.type === 'message_start') {
          streamingText = ''
        }

        // Handle content block start - for tool_use blocks
        if (streamEvent.type === 'content_block_start') {
          const index = streamEvent.index as number
          const contentBlock = streamEvent.content_block as {
            type: string
            id?: string
            name?: string
            text?: string
            input?: unknown
          }
          if (contentBlock?.type === 'tool_use' && contentBlock.id && contentBlock.name) {
            const toolMessageId = `tool_${contentBlock.id}`
            // Store pending tool call by index - we'll update input as we stream JSON
            pendingToolCalls.set(index, {
              id: contentBlock.id,
              name: contentBlock.name,
              inputJson: '',
              messageId: toolMessageId,
              previewEmitted: false
            })
            sessionTracker.updateProgress(chatId, `Running: ${contentBlock.name}`)

            // Emit tool_start immediately so the UI shows the tool while inputs stream
            this.sendEvent({
              type: 'tool_start',
              chatId,
              data: {
                toolId: contentBlock.id,
                name: contentBlock.name,
                input: (contentBlock.input ?? {}) as Record<string, unknown>,
                messageId: toolMessageId
              }
            })

            // Track active tool calls (for tool_end)
            activeToolCalls.set(contentBlock.id, { name: contentBlock.name })
          }
        }

        // Handle content block delta - streaming text or tool input
        if (streamEvent.type === 'content_block_delta') {
          const index = streamEvent.index as number
          const delta = streamEvent.delta as { type: string; text?: string; partial_json?: string }

          // Text streaming
          if (delta?.type === 'text_delta' && delta.text) {
            streamingText += delta.text
            this.sendEvent({
              type: 'text',
              chatId,
              data: { text: delta.text, full: streamingText }
            })
          }

          // Tool input streaming (accumulate JSON by content block index)
          if (delta?.type === 'input_json_delta' && delta.partial_json !== undefined) {
            const pendingTool = pendingToolCalls.get(index)
            if (pendingTool) {
              pendingTool.inputJson += delta.partial_json

              // For large tool inputs (e.g. Edit), emit a single preview update early (file_path/pattern/etc)
              if (!pendingTool.previewEmitted) {
                const previewInput = extractToolPreviewInput(pendingTool.name, pendingTool.inputJson)
                if (previewInput) {
                  pendingTool.previewEmitted = true
                  this.sendEvent({
                    type: 'tool_start',
                    chatId,
                    data: {
                      toolId: pendingTool.id,
                      name: pendingTool.name,
                      input: previewInput,
                      messageId: pendingTool.messageId
                    }
                  })
                }
              }
            }
          }
        }

        // Handle content block stop - send tool_start with complete input
        if (streamEvent.type === 'content_block_stop') {
          const index = streamEvent.index as number
          const pendingTool = pendingToolCalls.get(index)
          if (pendingTool) {
            // Parse the accumulated JSON input
            let parsedInput: Record<string, unknown> = {}
            if (pendingTool.inputJson) {
              try {
                parsedInput = JSON.parse(pendingTool.inputJson)
              } catch {
                // If JSON parsing fails, use empty object
                parsedInput = {}
              }
            }

            // Create a unique message ID for this tool call
            const toolMessageId = pendingTool.messageId

            // Save tool message to database for persistence
            db.createMessage({
              id: toolMessageId,
              chatId,
              role: 'tool',
              content: `Using ${pendingTool.name}`,
              toolCalls: JSON.stringify({
                toolName: pendingTool.name,
                toolInput: parsedInput,
                toolId: pendingTool.id
              })
            })

            // Send tool_start event with complete input (includes messageId for renderer sync)
            this.sendEvent({
              type: 'tool_start',
              chatId,
              data: {
                toolId: pendingTool.id,
                name: pendingTool.name,
                input: parsedInput,
                messageId: toolMessageId
              }
            })

            pendingToolCalls.delete(index)
          }
        }

        // Handle message delta - contains stop_reason
        if (streamEvent.type === 'message_delta') {
          const messageDelta = streamEvent.delta as { stop_reason?: string }
          if (messageDelta?.stop_reason === 'tool_use') {
            // Tools will be executed, results will come as user messages
          }
        }
      }

      // Handle complete assistant messages
      if (event.type === 'assistant') {
        const message = (event as { message: { content: Array<{ type: string; text?: string; id?: string; name?: string; input?: unknown }> } }).message
        if (message?.content) {
          for (const block of message.content) {
            if (block.type === 'text' && block.text) {
              // This is complete text - save to DB and emit event
              const messageId = `msg_${Date.now()}_assistant`
              db.createMessage({
                id: messageId,
                chatId,
                role: 'assistant',
                content: block.text,
                toolCalls: null
              })

              // Emit message_complete event for UI
              this.sendEvent({
                type: 'message_complete',
                chatId,
                data: {
                  id: messageId,
                  content: block.text
                }
              })

              // Clear streaming since message is now complete
              streamingText = ''
            }
          }
        }
      }

      // Handle tool results (come as user messages)
      if (event.type === 'user') {
        const userEvent = event as {
          message: { content: Array<{ type: string; tool_use_id?: string; is_error?: boolean; content?: unknown }> }
          tool_use_result?: unknown
        }
        const userMessage = userEvent.message
        if (userMessage?.content) {
          for (const block of userMessage.content) {
            if (block.type === 'tool_result') {
              // Tool result received - agent will continue
              sessionTracker.updateProgress(chatId, 'Processing tool result...')
              const toolId = block.tool_use_id
              if (toolId) {
                const toolMessageId = `tool_${toolId}`
                const activeTool = activeToolCalls.get(toolId)

                this.sendEvent({
                  type: 'tool_end',
                  chatId,
                  data: {
                    toolId,
                    name: activeTool?.name,
                    messageId: toolMessageId,
                    output: block.content,
                    toolUseResult: userEvent.tool_use_result,
                    isError: block.is_error
                  }
                })

                activeToolCalls.delete(toolId)
              }
            }
          }
        }
        // Reset streaming text for next assistant turn
        streamingText = ''
      }

      // Handle final result
      if (event.type === 'result') {
        const resultEvent = event as { subtype?: string; result?: string }
        if (resultEvent.subtype === 'error_during_execution') {
          this.sendEvent({
            type: 'error',
            chatId,
            data: { message: resultEvent.result || 'Unknown error during execution' }
          })
        }
      }
    }
    fs.writeFileSync("raw-messages.json", JSON.stringify(messages, null, 2))

    return capturedSessionId
  }

  private sendEvent(event: AgentEvent): void {
    BrowserWindow.getAllWindows().forEach((win) => {
      if (!win.isDestroyed()) {
        win.webContents.send('agent:event', event)
      }
    })
  }
}

// Singleton instance
let agentInstance: VibexAgent | null = null

export function getAgent(): VibexAgent {
  if (!agentInstance) {
    agentInstance = new VibexAgent()
  }
  return agentInstance
}
