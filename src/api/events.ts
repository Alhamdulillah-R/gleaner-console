import { apiBase, type Connection, type Schemas } from './client'
import { eventTypeValues } from './schema'

export type FleetEvent = Schemas['Event']
export type StreamStatus = 'connecting' | 'open' | 'closed'

type EventListener = (event: FleetEvent) => void
type StatusListener = (status: StreamStatus) => void

/**
 * EventHub 维护全局唯一的 /events/stream 连接, 把事件分发给各页面。
 */
export class EventHub {
  private connection: Connection
  private source: EventSource | null = null
  private retryTimer: number | null = null
  private listeners = new Set<EventListener>()
  private statusListeners = new Set<StatusListener>()
  private reopenListeners = new Set<() => void>()
  status: StreamStatus = 'closed'

  constructor(connection: Connection) {
    this.connection = connection
  }

  /**
   * 打开连接, 已经打开时什么都不做。
   */
  start() {
    if (this.source !== null) {
      return
    }

    const url = `${apiBase(this.connection)}/events/stream?token=${encodeURIComponent(this.connection.token)}`
    const source = new EventSource(url)
    this.source = source
    this.setStatus('connecting')

    // brain 把事件类型写在 SSE 的 event 字段, 只能按类型逐个监听
    for (const type of eventTypeValues) {
      source.addEventListener(type, (message) => this.dispatch(message as MessageEvent<string>))
    }
    source.addEventListener('message', (message) => this.dispatch(message))

    source.addEventListener('open', () => this.setStatus('open'))
    source.addEventListener('error', () => {
      if (source.readyState === EventSource.CONNECTING) {
        this.setStatus('connecting')
        return
      }

      // 服务端返回非 200 时浏览器不再自动重连, 这里隔几秒重开, 重开丢了 Last-Event-ID, 由订阅方整体刷新
      source.close()
      this.source = null
      this.setStatus('closed')
      this.retryTimer = window.setTimeout(() => {
        this.retryTimer = null
        this.start()
        for (const listener of this.reopenListeners) {
          listener()
        }
      }, 5000)
    })
  }

  stop() {
    if (this.retryTimer !== null) {
      window.clearTimeout(this.retryTimer)
      this.retryTimer = null
    }
    this.source?.close()
    this.source = null
    this.setStatus('closed')
  }

  subscribe(listener: EventListener): () => void {
    this.listeners.add(listener)
    return () => this.listeners.delete(listener)
  }

  subscribeStatus(listener: StatusListener): () => void {
    this.statusListeners.add(listener)
    return () => this.statusListeners.delete(listener)
  }

  /**
   * 订阅「连接断开后重新建立」, 这时中间的事件可能漏了。
   */
  subscribeReopen(listener: () => void): () => void {
    this.reopenListeners.add(listener)
    return () => this.reopenListeners.delete(listener)
  }

  private dispatch(message: MessageEvent<string>) {
    let event: FleetEvent
    try {
      event = JSON.parse(message.data) as FleetEvent
    } catch (err) {
      console.error('[Error] bad event payload', message.data, err)
      return
    }

    for (const listener of this.listeners) {
      listener(event)
    }
  }

  private setStatus(status: StreamStatus) {
    this.status = status
    for (const listener of this.statusListeners) {
      listener(status)
    }
  }
}
