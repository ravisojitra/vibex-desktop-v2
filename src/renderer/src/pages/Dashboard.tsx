import { useState, useCallback } from 'react'
import { useNavigate } from 'react-router-dom'
import {
  Sparkles,
  Folder02Icon,
  Loading03Icon,
  Globe02Icon,
  SmartPhone01Icon
} from '@hugeicons/core-free-icons'
import { HugeiconsIcon } from '@hugeicons/react'
import { Avatar, AvatarFallback, AvatarImage } from '@renderer/components/ui/avatar'
import { Separator } from '@renderer/components/ui/separator'
import { ScrollArea } from '@renderer/components/ui/scroll-area'
import { Button } from '@renderer/components/ui/button'
import { useProjects, useAgent } from '@renderer/hooks'
import { ProjectCard } from '@renderer/components/ProjectCard'
import { PromptInputBox } from '@renderer/components/shared/chat-input'
import { nanoid } from 'nanoid'
import type { Project, Framework, ImageAttachment } from './../../../preload/index.d'

/**
 * Convert a File to base64 string (without data URL prefix)
 */
const fileToBase64 = (file: File): Promise<string> => {
  return new Promise((resolve, reject) => {
    const reader = new FileReader()
    reader.onload = () => {
      const result = reader.result as string
      // Remove the data URL prefix (e.g., "data:image/png;base64,")
      const base64 = result.split(',')[1]
      resolve(base64)
    }
    reader.onerror = reject
    reader.readAsDataURL(file)
  })
}

export function Dashboard(): React.JSX.Element {
  const navigate = useNavigate()
  const { projects, loading, createProject } = useProjects()
  const { analyze, isAnalyzing, activeSessions } = useAgent(null)
  const [isSettingUp, setIsSettingUp] = useState(false)
  const [isProvisioning, setIsProvisioning] = useState(false)
  const [setupError, setSetupError] = useState<string | null>(null)
  const [selectedFramework, setSelectedFramework] = useState<Framework>('nextjs')

  const handleProjectClick = useCallback(
    (project: Project) => {
      navigate(`/project/${project.id}/workspace`)
    },
    [navigate]
  )

  // Get active session for a project
  const getProjectSession = useCallback(
    (projectId: string) => {
      return activeSessions.find((s) => s.projectId === projectId)
    },
    [activeSessions]
  )

  // Handle project setup when user submits prompt
  const handleSetupProject = useCallback(
    async (prompt: string, files?: File[]) => {
      if (!prompt.trim() && (!files || files.length === 0)) return

      setIsSettingUp(true)
      setSetupError(null)

      try {
        // Step 1: Analyze the prompt
        const analysis = await analyze(prompt)

        // Step 2: Setup the project (clone boilerplate)
        const setupResult = await window.api.project.setup({
          projectName: analysis.projectName,
          framework: selectedFramework,
          needsAuth: analysis.needsAuth,
          needsDatabase: analysis.needsDatabase
        })

        // Step 3: Create project in database first (required for foreign key constraints)
        const projectId = nanoid()
        const project = await createProject({
          id: projectId,
          name: analysis.projectName,
          workingDirectory: setupResult.workingDirectory,
          framework: selectedFramework,
          hasAuth: analysis.needsAuth,
          hasDatabase: analysis.needsDatabase,
          supabaseProjectId: null
        })

        // Step 3.5: If database is needed, provision Supabase (after project exists)
        if (analysis.needsDatabase) {
          setIsProvisioning(true)
          const provisionResult = await window.api.supabase.provision({
            projectId,
            projectName: analysis.projectName,
            workingDirectory: setupResult.workingDirectory
          })

          if (provisionResult.success && provisionResult.projectRef) {
            // Update the project with the supabase project ref
            await window.api.db.projects.update(projectId, {
              supabaseProjectId: provisionResult.projectRef
            })
          } else if (!provisionResult.success) {
            console.warn('Supabase provisioning failed:', provisionResult.error)
            // Continue anyway - user can configure later
          }
          setIsProvisioning(false)
        }

        // Step 4: Create initial chat
        const chatId = nanoid()
        await window.api.db.chats.create({
          id: chatId,
          projectId: project.id,
          title: 'Initial Build',
          sessionId: null,
          status: 'idle',
          isBackground: false
        })

        // Step 5: Create the first user message
        await window.api.db.messages.create({
          id: nanoid(),
          chatId: chatId,
          role: 'user',
          content: prompt,
          toolCalls: null
        })

        // Step 6: Convert files to ImageAttachment[] for the workspace
        let initialImages: ImageAttachment[] | undefined
        if (files && files.length > 0) {
          initialImages = await Promise.all(
            files.map(async (file) => ({
              data: await fileToBase64(file),
              mediaType: file.type,
              name: file.name
            }))
          )
        }

        // Step 7: Navigate to workspace with images
        navigate(`/project/${project.id}/workspace`, {
          state: { fromInit: true, initialImages }
        })
      } catch (err) {
        console.error('Project setup failed:', err)
        setSetupError(err instanceof Error ? err.message : 'Failed to setup project')
      } finally {
        setIsSettingUp(false)
      }
    },
    [analyze, createProject, navigate, selectedFramework]
  )

  const isLoading = isAnalyzing || isSettingUp || isProvisioning

  return (
    <div className="flex h-screen flex-col bg-background">
      {/* Header */}
      <header className="flex h-14 shrink-0 items-center justify-between border-b border-border/50 px-6">
        <div className="flex items-center gap-2">
          <HugeiconsIcon icon={Sparkles} className="size-5 text-foreground" />
          <span className="text-sm font-semibold tracking-tight">vibex</span>
        </div>
        <div className="flex items-center gap-3">
          <Avatar size="sm">
            <AvatarImage src="https://github.com/shadcn.png" alt="User" />
            <AvatarFallback>U</AvatarFallback>
          </Avatar>
        </div>
      </header>

      {/* Main content */}
      <main className="flex flex-1 flex-col overflow-hidden">
        <div className="flex flex-1 flex-col overflow-hidden">
          {/* Hero section with chat input */}
          <section className="flex shrink-0 flex-col items-center px-6 pt-16 pb-10">
            <h1 className="text-2xl font-semibold tracking-tight text-foreground">
              What would you like to build?
            </h1>
            <p className="mt-2 text-sm text-muted-foreground">
              Describe your idea and let AI build it for you
            </p>

            {/* Framework selector */}
            <div className="mt-6 flex gap-2">
              <Button
                variant={selectedFramework === 'nextjs' ? 'default' : 'outline'}
                onClick={() => setSelectedFramework('nextjs')}
                size="sm"
                className="gap-2"
              >
                <HugeiconsIcon icon={Globe02Icon} className="size-4" />
                Web App
              </Button>
              <Button
                variant={selectedFramework === 'expo' ? 'default' : 'outline'}
                onClick={() => setSelectedFramework('expo')}
                size="sm"
                className="gap-2"
              >
                <HugeiconsIcon icon={SmartPhone01Icon} className="size-4" />
                Mobile App
              </Button>
            </div>

            {/* Chat Input */}
            <div className="mt-6 w-full max-w-2xl">
              <PromptInputBox
                variant="full"
                placeholder="Build a task management app with user authentication..."
                isLoading={isLoading}
                onSend={(message, _provider, files) => handleSetupProject(message, files)}
              />
              {setupError && (
                <p className="mt-2 text-sm text-destructive text-center">{setupError}</p>
              )}
              {isLoading && (
                <p className="mt-2 text-sm text-muted-foreground text-center">
                  {isAnalyzing
                    ? 'Analyzing your idea...'
                    : isProvisioning
                      ? 'Setting up database...'
                      : 'Setting up your project...'}
                </p>
              )}
            </div>
          </section>

          <Separator className="mx-auto w-full max-w-2xl shrink-0 bg-border/50" />

          {/* Projects section */}
          <section className="mx-auto flex w-full max-w-2xl flex-1 flex-col overflow-hidden px-6 py-8">
            <div className="mb-4 flex items-center justify-between">
              <h2 className="text-xs font-medium uppercase tracking-wider text-muted-foreground">
                Your Projects
              </h2>
              <span className="text-xs text-muted-foreground">
                {projects.length} project{projects.length !== 1 ? 's' : ''}
              </span>
            </div>

            {loading ? (
              <div className="flex flex-1 items-center justify-center">
                <HugeiconsIcon
                  icon={Loading03Icon}
                  className="size-6 animate-spin text-muted-foreground"
                />
              </div>
            ) : projects.length === 0 ? (
              <div className="flex flex-1 flex-col items-center justify-center text-center">
                <HugeiconsIcon
                  icon={Folder02Icon}
                  className="size-12 text-muted-foreground/50"
                />
                <p className="mt-4 text-sm text-muted-foreground">
                  No projects yet. Describe your idea above to get started!
                </p>
              </div>
            ) : (
              <ScrollArea className="flex-1">
                <div className="space-y-3 pr-4">
                  {projects.map((project) => (
                    <ProjectCard
                      key={project.id}
                      project={project}
                      session={getProjectSession(project.id)}
                      onClick={() => handleProjectClick(project)}
                    />
                  ))}
                </div>
              </ScrollArea>
            )}
          </section>
        </div>
      </main>
    </div>
  )
}
