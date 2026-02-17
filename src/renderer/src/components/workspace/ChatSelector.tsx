import { memo } from 'react'
import {
  ArrowDown01Icon,
  Add01Icon,
  Tick02Icon,
  Loading03Icon
} from '@hugeicons/core-free-icons'
import { HugeiconsIcon } from '@hugeicons/react'
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger
} from '@renderer/components/ui/dropdown-menu'
import type { Chat } from './../../../../preload/index.d'

interface ChatSelectorProps {
  chats: Chat[]
  currentChatId: string | null
  onSelect: (chatId: string) => void
  onCreateNew: () => void
}

export const ChatSelector = memo(function ChatSelector({
  chats,
  currentChatId,
  onSelect,
  onCreateNew
}: ChatSelectorProps) {
  const currentChat = chats.find((c) => c.id === currentChatId)

  return (
    <div className="flex items-center gap-1">
      <DropdownMenu>
        <DropdownMenuTrigger asChild>
          <button
            type="button"
            className="flex h-7 items-center gap-1.5 rounded-md border border-border/50 bg-muted/30 px-2.5 text-muted-foreground hover:bg-muted/50 hover:text-foreground transition-colors min-w-[200px] justify-between"
          >
            <span className="max-w-[300px] truncate text-xs font-medium">
              {currentChat?.title || 'Chat'}
            </span>
            <HugeiconsIcon icon={ArrowDown01Icon} className="size-3 opacity-60" />
          </button>
        </DropdownMenuTrigger>
        <DropdownMenuContent align="start" className="w-48">
          {chats.map((chat) => (
            <DropdownMenuItem
              key={chat.id}
              onClick={() => onSelect(chat.id)}
              className="flex items-center gap-2 text-xs"
            >
              <div className="flex flex-1 items-center gap-2 overflow-hidden">
                {chat.status === 'working' ? (
                  <HugeiconsIcon
                    icon={Loading03Icon}
                    className="size-3 shrink-0 animate-spin text-blue-400"
                  />
                ) : chat.status === 'asking' ? (
                  <span className="size-1.5 shrink-0 rounded-full bg-amber-400" />
                ) : (
                  <span className="size-1.5 shrink-0 rounded-full bg-muted-foreground/30" />
                )}
                <span className="truncate">{chat.title}</span>
              </div>
              {chat.id === currentChatId && (
                <HugeiconsIcon icon={Tick02Icon} className="size-3.5 shrink-0 text-primary" />
              )}
            </DropdownMenuItem>
          ))}
          <DropdownMenuSeparator />
          <DropdownMenuItem onClick={onCreateNew} className="gap-2 text-xs">
            <HugeiconsIcon icon={Add01Icon} className="size-3.5" />
            New Chat
          </DropdownMenuItem>
        </DropdownMenuContent>
      </DropdownMenu>
    </div>
  )
})
