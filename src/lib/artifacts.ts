import { ApiError, apiBase, type Connection, type Schemas } from '../api/client'

/**
 * 把文件原样 PUT 到 /artifacts/{name}, 走 XHR 才拿得到上传进度。
 */
export function uploadArtifact(connection: Connection, name: string, file: File, onProgress: (loaded: number, total: number) => void, signal: AbortSignal): Promise<Schemas['Artifact']> {
  return new Promise((resolve, reject) => {
    const request = new XMLHttpRequest()
    request.open('PUT', `${apiBase(connection)}/artifacts/${encodeURIComponent(name)}`)
    request.setRequestHeader('Authorization', `Bearer ${connection.token}`)
    request.setRequestHeader('Content-Type', 'application/octet-stream')

    request.upload.onprogress = (event) => onProgress(event.loaded, event.total)
    request.onerror = () => reject(new ApiError(0, 'network', 'network error'))
    request.onabort = () => reject(new ApiError(0, 'aborted', 'aborted'))
    request.onload = () => {
      if (request.status >= 200 && request.status < 300) {
        resolve(JSON.parse(request.responseText) as Schemas['Artifact'])
        return
      }

      // brain 前面可能有代理, 返回的不一定是 Error schema
      let body: Partial<Schemas['Error']> | null = null
      try {
        body = JSON.parse(request.responseText) as Partial<Schemas['Error']>
      } catch {
        body = null
      }
      if (body?.error) {
        reject(new ApiError(request.status, body.error.code, body.error.message))
        return
      }
      reject(new ApiError(request.status, `http_${request.status}`, request.responseText || request.statusText))
    }

    signal.addEventListener('abort', () => request.abort())
    request.send(file)
  })
}
