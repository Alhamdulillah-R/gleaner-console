import { useQuery } from '@tanstack/react-query'
import { useTranslation } from 'react-i18next'
import { unwrap } from '../../api/client'
import { useApi } from '../../app/session'
import { Dialog, Loaded } from '../../components/ui'

/**
 * 一次部署的完整输出。
 */
export function DeployOutputDialog({ deployId, onClose }: { deployId: string | null; onClose: () => void }) {
  const { t } = useTranslation()
  const api = useApi()

  const output = useQuery({
    queryKey: ['deploys', 'output', deployId],
    queryFn: () => unwrap(api.GET('/deploys/{id}/output', { params: { path: { id: deployId! } }, parseAs: 'text' })),
    enabled: deployId !== null,
  })

  return (
    <Dialog open={deployId !== null} title={t('deploys.outputTitle')} onClose={onClose} wide>
      <Loaded query={output}>
        {(text: string | undefined) => (
          <pre className="max-h-[65vh] overflow-auto whitespace-pre-wrap break-all rounded-md bg-ink px-3 py-2 font-mono text-xs leading-relaxed text-canvas">
            {!text ? t('deploys.noOutput') : text}
          </pre>
        )}
      </Loaded>
      <p className="mt-2 font-mono text-[11px] text-ink-muted">{deployId}</p>
    </Dialog>
  )
}
