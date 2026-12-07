import { useState } from 'react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { useSearchParams } from 'react-router'
import { useTranslation } from 'react-i18next'
import { Check, Copy } from 'lucide-react'
import { unwrap } from '../../api/client'
import { useApi } from '../../app/session'
import { Button, Dialog, ErrorNote, Field, Select } from '../../components/ui'
import { copyText } from '../../lib/clipboard'
import { formatTime } from '../../lib/format'

/**
 * 导入网关: 选地域, 照它的交换机和安全组自己开机器, 再用 root 跑一次生成的安装脚本。
 */
export function ImportGateway() {
  const { t } = useTranslation()
  const api = useApi()
  const queryClient = useQueryClient()

  // 地域页跳过来时带 ?import=driver/region
  const [params, setParams] = useSearchParams()
  const preset = params.get('import')
  const [open, setOpen] = useState(preset !== null)
  const [target, setTarget] = useState(preset ?? '')
  const [copied, setCopied] = useState(false)

  const regions = useQuery({
    queryKey: ['regions'],
    queryFn: () => unwrap(api.GET('/regions')),
    enabled: open,
  })

  const create = useMutation({
    mutationFn: () => {
      const [driver, region] = target.split('/')
      return unwrap(api.POST('/gateways', { body: { driver, region } }))
    },
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ['gateways'] }),
  })

  const drivers = useQuery({
    queryKey: ['drivers'],
    queryFn: () => unwrap(api.GET('/drivers')),
    enabled: open,
  })

  // 只有能按 IP 查到实例的驱动才能导入
  const importable = new Set((drivers.data?.items ?? []).filter((driver) => driver.managed_regions).map((driver) => driver.name))
  const choices = (regions.data?.items ?? []).filter((item) => importable.has(item.driver))
  const region = choices.find((item) => `${item.driver}/${item.region}` === target)

  const close = () => {
    if (params.has('import')) {
      const next = new URLSearchParams(params)
      next.delete('import')
      setParams(next, { replace: true })
    }
    setOpen(false)
    setTarget('')
    setCopied(false)
    create.reset()
  }

  return (
    <>
      <Button variant="primary" onClick={() => setOpen(true)}>{t('gateways.import')}</Button>
      <Dialog open={open} title={t('gateways.import')} onClose={close} wide>
        {create.data === undefined ? (
          <div className="flex flex-col gap-4">
            <Field label={t('common.region')}>
              <Select className="max-w-sm" value={target} onChange={(e) => setTarget(e.target.value)}>
                <option value="" disabled>{t('regions.pickRegion')}</option>
                {choices.map((item) => {
                  const key = `${item.driver}/${item.region}`
                  return <option key={key} value={key}>{key}{item.enabled ? '' : ` (${t('regions.disabled')})`}</option>
                })}
              </Select>
            </Field>

            {drivers.data && choices.length === 0 && <p className="text-sm text-ink-secondary">{t('gateways.noImportable')}</p>}

            {region && (
              <div className="fresh-in rounded-lg border border-line bg-canvas p-4 text-sm">
                <div className="mb-2 font-medium">{t('gateways.launchWhere')}</div>
                {region.network === null ? <p className="text-ink-secondary">{t('gateways.noNetwork')}</p> : (
                  <>
                    <div className="mb-2 text-ink-secondary">{t('gateways.securityGroup')} <code className="font-mono text-xs text-ink">{region.network.security_group_id}</code></div>
                    <div className="text-ink-secondary">{t('gateways.subnets')}</div>
                    <ul className="mt-1 flex flex-col gap-0.5">
                      {Object.entries(region.network.subnets).sort().map(([zone, subnet]) => (
                        <li key={zone} className="font-mono text-xs"><span className="inline-block w-44 text-ink-muted">{zone}</span>{subnet}</li>
                      ))}
                    </ul>
                  </>
                )}
                <p className="mt-3 text-xs leading-relaxed text-ink-muted">{t('gateways.launchHint')}</p>
              </div>
            )}

            {create.error != null && <ErrorNote error={create.error} />}
            <div className="flex justify-end gap-2">
              <Button onClick={close}>{t('common.cancel')}</Button>
              <Button variant="primary" disabled={region === undefined || create.isPending} onClick={() => create.mutate()}>{t('gateways.createScript')}</Button>
            </div>
          </div>
        ) : (
          <div className="flex flex-col gap-4">
            <p className="text-sm text-ink-secondary">
              {t('gateways.runScript', { time: formatTime(create.data.expires_at) })}
            </p>
            <div className="relative">
              <pre className="max-h-[45vh] overflow-auto whitespace-pre-wrap break-all rounded-md bg-ink px-3 py-2 pr-24 font-mono text-xs leading-relaxed text-canvas">{create.data.install_script}</pre>
              <Button
                className="absolute top-2 right-2 gap-1.5 px-2 py-1 text-xs"
                onClick={() => setCopied(copyText(create.data.install_script))}
              >
                {copied ? <Check size={13} /> : <Copy size={13} />}
                {copied ? t('gateways.copied') : t('common.copy')}
              </Button>
            </div>
            <p className="text-xs leading-relaxed text-ink-muted">
              {t('gateways.portsHint', { public: create.data.public_port, private: create.data.private_port })}
            </p>
            <p className="text-xs text-ink-muted">{t('gateways.pendingHint', { id: create.data.id })}</p>
            <div className="flex justify-end">
              <Button variant="primary" onClick={close}>{t('common.close')}</Button>
            </div>
          </div>
        )}
      </Dialog>
    </>
  )
}
