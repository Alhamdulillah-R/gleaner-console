import createClient, { type Middleware } from 'openapi-fetch'
import type { components, paths } from './schema'

export type Schemas = components['schemas']
export type ApiClient = ReturnType<typeof createApiClient>

export type Connection = {
  // brain 地址, 例如 http://127.0.0.1:17600
  brain: string
  token: string
}

/**
 * ApiError 是 brain 按 Error schema 返回的错误。
 */
export class ApiError extends Error {
  status: number
  code: string

  constructor(status: number, code: string, message: string) {
    super(message)
    this.status = status
    this.code = code
  }
}

const connectionKey = 'gleaner.connection'

/**
 * 读取保存在浏览器里的 brain 地址和 token。
 */
export function loadConnection(): Connection | null {
  const raw = localStorage.getItem(connectionKey)
  if (raw === null) {
    return null
  }

  const parsed = JSON.parse(raw) as Partial<Connection>
  if (!parsed.brain || !parsed.token) {
    return null
  }
  return { brain: parsed.brain, token: parsed.token }
}

export function saveConnection(connection: Connection) {
  localStorage.setItem(connectionKey, JSON.stringify(connection))
}

export function clearConnection() {
  localStorage.removeItem(connectionKey)
}

/**
 * 由 brain 地址拼出 API 基址。
 */
export function apiBase(connection: Connection): string {
  return connection.brain.replace(/\/+$/, '') + '/api/v1'
}

/**
 * 建一个带鉴权的类型安全 client, 收到 401 时调用 onUnauthorized。
 */
export function createApiClient(connection: Connection, onUnauthorized: () => void) {
  const client = createClient<paths>({ baseUrl: apiBase(connection) })

  const auth: Middleware = {
    onRequest({ request }) {
      request.headers.set('Authorization', `Bearer ${connection.token}`)
      return request
    },
    onResponse({ response }) {
      if (response.status === 401) {
        onUnauthorized()
      }
      return response
    },
  }

  client.use(auth)
  return client
}

/**
 * 把 openapi-fetch 的结果拆成数据, 非 2xx 抛 ApiError。
 */
export async function unwrap<T>(call: Promise<{ data?: T; error?: unknown; response: Response }>): Promise<T> {
  const { data, error, response } = await call
  if (response.ok) {
    return data as T
  }

  // brain 前面可能有代理, 返回的不一定是 Error schema; 按文本取的接口, 错误体也是文本
  let body = error as Partial<Schemas['Error']> | string | undefined
  if (typeof body === 'string' && body.startsWith('{')) {
    try {
      body = JSON.parse(body) as Partial<Schemas['Error']>
    } catch {
      // 不是 JSON, 按原文显示
    }
  }
  if (typeof body === 'object' && body !== null && body.error) {
    throw new ApiError(response.status, body.error.code, body.error.message)
  }
  throw new ApiError(response.status, `http_${response.status}`, typeof body === 'string' && body !== '' ? body : response.statusText)
}
