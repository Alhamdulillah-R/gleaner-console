import { useState } from 'react'
import { useMutation, useQueryClient } from '@tanstack/react-query'
import { useTranslation } from 'react-i18next'
import { RotateCw } from 'lucide-react'
import { unwrap } from '../../api/client'
import { useApi } from '../../app/session'
import { Button, Dialog, ErrorNote } from '../../components/ui'

/**
 * 重新部署按钮: 配置没变也让每台 worker 逐台重跑 deploy(), 用于同一个 tag 推了新镜像。
 */
export function RedeployButton({ workload }: { workload: string }) {
  const { t } = useTranslation()
  const api = useApi()
  const queryClient = useQueryClient()
  const [open, setOpen] = useState(false)

  const redeploy = useMutation({
    mutationFn: () => unwrap(api.POST('/workloads/{name}/redeploy', { params: { path: { name: workload } } })),
    onSuccess: (saved) => {
      queryClient.setQueryData(['settings'], saved)
      queryClient.invalidateQueries({ queryKey: ['settings', 'history'] })
      queryClient.invalidateQueries({ queryKey: ['workloads'] })
      setOpen(false)
    },
  })

  return (
    <>
      <Button className="gap-1.5" onClick={() => { redeploy.reset(); setOpen(true) }}>
        <RotateCw size={14} />
        {t('redeploy.button')}
      </Button>
      <Dialog open={open} title={t('redeploy.title', { name: workload })} onClose={() => setOpen(false)}>
        <p className="text-sm text-ink-secondary">{t('redeploy.describe')}</p>
        {redeploy.error != null && <div className="mt-3"><ErrorNote error={redeploy.error} /></div>}
        <div className="mt-5 flex justify-end gap-2">
          <Button onClick={() => setOpen(false)}>{t('common.cancel')}</Button>
          <Button variant="primary" disabled={redeploy.isPending} onClick={() => redeploy.mutate()}>{t('redeploy.confirm')}</Button>
        </div>
      </Dialog>
    </>
  )
}
