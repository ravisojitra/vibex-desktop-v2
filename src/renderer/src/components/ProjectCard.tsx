import { memo } from 'react'
import {
  Folder02Icon,
  ArrowRight01Icon,
  Loading03Icon,
  Tick02Icon,
  Clock01Icon,
  DatabaseIcon,
  UserIcon,
  Globe02Icon,
  SmartPhone01Icon
} from '@hugeicons/core-free-icons'
import { HugeiconsIcon } from '@hugeicons/react'
import { Card, CardContent } from '@renderer/components/ui/card'
import { Badge } from '@renderer/components/ui/badge'
import type { Project, ActiveSession } from './../../../preload/index.d'
import { formatDistanceToNow } from 'date-fns'

interface ProjectCardProps {
  project: Project
  session?: ActiveSession
  onClick: () => void
}

export const ProjectCard = memo(function ProjectCard({
  project,
  session,
  onClick
}: ProjectCardProps) {
  const isBuilding = session?.status === 'working'
  const isWaiting = session?.status === 'asking'

  const getStatusIndicator = () => {
    if (isBuilding) {
      return (
        <div className="flex items-center gap-1.5 text-blue-400">
          <HugeiconsIcon icon={Loading03Icon} className="size-3.5 animate-spin" />
          <span className="text-xs">Building...</span>
        </div>
      )
    }
    if (isWaiting) {
      return (
        <div className="flex items-center gap-1.5 text-amber-400">
          <span className="size-2 rounded-full bg-amber-400" />
          <span className="text-xs">Waiting for input</span>
        </div>
      )
    }
    return null
  }

  return (
    <Card
      className="group cursor-pointer transition-colors hover:bg-accent/50"
      onClick={onClick}
    >
      <CardContent className="flex items-center gap-4 p-4">
        {/* Icon */}
        <div className="flex size-10 shrink-0 items-center justify-center rounded-lg bg-muted">
          <HugeiconsIcon icon={Folder02Icon} className="size-5 text-muted-foreground" />
        </div>

        {/* Content */}
        <div className="min-w-0 flex-1">
          <div className="flex items-center gap-2">
            <h3 className="truncate text-sm font-medium text-foreground">
              {project.name}
            </h3>
            {/* Framework badge */}
            <Badge variant="outline" className="h-5 px-1.5 text-[10px]">
              {project.framework === 'expo' ? (
                <>
                  <HugeiconsIcon icon={SmartPhone01Icon} className="mr-0.5 size-2.5" />
                  Mobile
                </>
              ) : (
                <>
                  <HugeiconsIcon icon={Globe02Icon} className="mr-0.5 size-2.5" />
                  Web
                </>
              )}
            </Badge>
            {project.hasAuth && (
              <Badge variant="secondary" className="h-5 px-1.5 text-[10px]">
                <HugeiconsIcon icon={UserIcon} className="mr-0.5 size-2.5" />
                Auth
              </Badge>
            )}
            {project.hasDatabase && (
              <Badge variant="secondary" className="h-5 px-1.5 text-[10px]">
                <HugeiconsIcon icon={DatabaseIcon} className="mr-0.5 size-2.5" />
                DB
              </Badge>
            )}
          </div>

          <div className="mt-1 flex items-center gap-3">
            {getStatusIndicator() || (
              <div className="flex items-center gap-1 text-muted-foreground">
                <HugeiconsIcon icon={Clock01Icon} className="size-3" />
                <span className="text-xs">
                  {formatDistanceToNow(project.updatedAt * 1000, { addSuffix: true })}
                </span>
              </div>
            )}
          </div>
        </div>

        {/* Arrow */}
        <HugeiconsIcon
          icon={ArrowRight01Icon}
          className="size-4 text-muted-foreground opacity-0 transition-opacity group-hover:opacity-100"
        />
      </CardContent>
    </Card>
  )
})
