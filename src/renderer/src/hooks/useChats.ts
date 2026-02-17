import { useState, useEffect, useCallback } from 'react'
import type { Chat, Message, CreateChat, UpdateChat, CreateMessage } from './../../../preload/index.d'

interface UseChatsReturn {
  chats: Chat[]
  loading: boolean
  error: Error | null
  refresh: () => Promise<void>
  createChat: (data: CreateChat) => Promise<Chat>
  updateChat: (id: string, data: UpdateChat) => Promise<Chat | null>
  deleteChat: (id: string) => Promise<boolean>
  getChat: (id: string) => Promise<Chat | null>
}

export function useChats(projectId: string | null): UseChatsReturn {
  const [chats, setChats] = useState<Chat[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<Error | null>(null)

  const refresh = useCallback(async () => {
    if (!projectId) {
      setChats([])
      setLoading(false)
      return
    }

    try {
      setLoading(true)
      setError(null)
      const data = await window.api.db.chats.list(projectId)
      setChats(data)
    } catch (err) {
      setError(err instanceof Error ? err : new Error('Failed to fetch chats'))
    } finally {
      setLoading(false)
    }
  }, [projectId])

  const createChat = useCallback(async (data: CreateChat): Promise<Chat> => {
    const chat = await window.api.db.chats.create(data)
    setChats((prev) => [chat, ...prev])
    return chat
  }, [])

  const updateChat = useCallback(
    async (id: string, data: UpdateChat): Promise<Chat | null> => {
      const updated = await window.api.db.chats.update(id, data)
      if (updated) {
        setChats((prev) => prev.map((c) => (c.id === id ? updated : c)))
      }
      return updated
    },
    []
  )

  const deleteChat = useCallback(async (id: string): Promise<boolean> => {
    const success = await window.api.db.chats.delete(id)
    if (success) {
      setChats((prev) => prev.filter((c) => c.id !== id))
    }
    return success
  }, [])

  const getChat = useCallback(async (id: string): Promise<Chat | null> => {
    return window.api.db.chats.get(id)
  }, [])

  useEffect(() => {
    refresh()
  }, [refresh])

  return {
    chats,
    loading,
    error,
    refresh,
    createChat,
    updateChat,
    deleteChat,
    getChat
  }
}

interface UseMessagesReturn {
  messages: Message[]
  loading: boolean
  error: Error | null
  refresh: () => Promise<void>
  addMessage: (data: CreateMessage) => Promise<Message>
}

export function useMessages(chatId: string | null): UseMessagesReturn {
  const [messages, setMessages] = useState<Message[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<Error | null>(null)

  const refresh = useCallback(async () => {
    if (!chatId) {
      setMessages([])
      setLoading(false)
      return
    }

    try {
      setLoading(true)
      setError(null)
      const data = await window.api.db.messages.list(chatId)
      setMessages(data)
    } catch (err) {
      setError(err instanceof Error ? err : new Error('Failed to fetch messages'))
    } finally {
      setLoading(false)
    }
  }, [chatId])

  const addMessage = useCallback(async (data: CreateMessage): Promise<Message> => {
    const message = await window.api.db.messages.create(data)
    setMessages((prev) => [...prev, message])
    return message
  }, [])

  useEffect(() => {
    refresh()
  }, [refresh])

  return {
    messages,
    loading,
    error,
    refresh,
    addMessage
  }
}
