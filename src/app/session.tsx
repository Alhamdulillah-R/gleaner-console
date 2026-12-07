import { createContext, useContext, useEffect, useEffectEvent, useMemo, useState, useSyncExternalStore, type ReactNode } from 'react'
import { useQueryClient } from '@tanstack/react-query'
import {
  clearConnection,
  createApiClient,
  loadConnection,
  saveConnection,
  type ApiClient,
  type Connection,
} from '../api/client'
import { EventHub, type FleetEvent, type StreamStatus } from '../api/events'

type Session = {
  connection: Connection
  api: ApiClient
  hub: EventHub
  disconnect: (reason?: string) => void
}

type SessionControl = {
  session: Session | null
  // 上一次被断开的原因, 显示在连接页
  disconnectReason: string | null
  connect: (connection: Connection) => void
}

const SessionContext = createContext<SessionControl | null>(null)

/**
 * SessionProvider 持有当前 brain 连接、API client 和事件流。
 */
export function SessionProvider({ children }: { children: ReactNode }) {
  const queryClient = useQueryClient()
  const [connection, setConnection] = useState<Connection | null>(loadConnection)
  const [disconnectReason, setDisconnectReason] = useState<string | null>(null)

  const session = useMemo<Session | null>(() => {
    if (connection === null) {
      return null
    }

    const disconnect = (reason?: string) => {
      clearConnection()
      queryClient.clear()
      setDisconnectReason(reason ?? null)
      setConnection(null)
    }

    return {
      connection,
      api: createApiClient(connection, () => disconnect('unauthorized')),
      hub: new EventHub(connection),
      disconnect,
    }
  }, [connection, queryClient])

  useEffect(() => {
    if (session === null) {
      return
    }

    session.hub.start()
    return () => session.hub.stop()
  }, [session])

  const control: SessionControl = {
    session,
    disconnectReason,
    connect: (next) => {
      saveConnection(next)
      setDisconnectReason(null)
      setConnection(next)
    },
  }

  return <SessionContext.Provider value={control}>{children}</SessionContext.Provider>
}

export function useSessionControl(): SessionControl {
  const control = useContext(SessionContext)
  if (control === null) {
    throw new Error('useSessionControl outside SessionProvider')
  }
  return control
}

/**
 * 取已连接的会话, 只能在连接后的页面里用。
 */
export function useSession(): Session {
  const { session } = useSessionControl()
  if (session === null) {
    throw new Error('useSession without a connection')
  }
  return session
}

export function useApi(): ApiClient {
  return useSession().api
}

export function useStreamStatus(): StreamStatus {
  const { hub } = useSession()
  return useSyncExternalStore(
    (notify) => hub.subscribeStatus(notify),
    () => hub.status,
  )
}

/**
 * 订阅实时事件, handler 每次渲染可以不同。
 */
export function useFleetEvents(handler: (event: FleetEvent) => void) {
  const { hub } = useSession()
  const onEvent = useEffectEvent(handler)

  useEffect(() => hub.subscribe((event) => onEvent(event)), [hub])
}
