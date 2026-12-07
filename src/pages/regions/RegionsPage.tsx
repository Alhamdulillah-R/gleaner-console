import { useState } from 'react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { Link } from 'react-router'
import { useTranslation } from 'react-i18next'
import { Check, LoaderCircle, X } from 'lucide-react'
import { unwrap, type Schemas } from '../../api/client'
import { useApi } from '../../app/session'
import { Badge, Button, Card, Empty, ErrorNote, Loaded, PageHeader, TypeToConfirm } from '../../components/ui'
import { NewRegion } from './NewRegion'

type RegionStatus = Schemas['RegionStatus']
type StepState = 'done' | 'active' | 'failed' | 'pending'

/**
 * brain 开通的地域三步: 网络、镜像、导入 gateway; 第一个没完成的步骤是正在做或失败的那步。
 */
function managedSteps(region: RegionStatus): { key: string; state: StepState }[] {
  const finished = [
    region.network_ready,
    region.image !== null && region.image.current,
    region.gateways.length > 0,
  ]
  const firstOpen = finished.indexOf(false)

  return ['network', 'image', 'gateway'].map((key, index) => {
    if (finished[index]) {
      return { key, state: 'done' }
    }
    if (index !== firstOpen) {
      return { key, state: 'pending' }
    }
    if (region.last_error !== '') {
      return { key, state: 'failed' }
    }
    return { key, state: region.provisioning ? 'active' : 'pending' }
  })
}

/**
 * 地域页: 每个地域的开通进度、镜像和它的 gateway。
 */
export function RegionsPage() {
  const { t } = useTranslation()
  const api = useApi()

  // 有地域在开通时每 3 秒刷新一次, 其余时间跟着事件刷新
  const regions = useQuery({
    queryKey: ['regions'],
    queryFn: () => unwrap(api.GET('/regions')),
    refetchInterval: (query) => (query.state.data?.items.some((region) => region.provisioning) ? 3000 : false),
  })

  return (
    <div>
      <PageHeader title={t('nav.regions')} description={t('regions.describe')} actions={<NewRegion />} />
      <Loaded query={regions}>
        {(data) => data.items.length === 0 ? <Card><Empty>{t('settings.noRegions')}</Empty></Card> : (
          <div className="grid gap-5 lg:grid-cols-2">
            {data.items.map((region) => <RegionCard key={`${region.driver}/${region.region}`} region={region} />)}
          </div>
        )}
      </Loaded>
    </div>
  )
}

function RegionCard({ region }: { region: RegionStatus }) {
  const { t } = useTranslation()
  const api = useApi()
  const queryClient = useQueryClient()
  const [confirming, setConfirming] = useState(false)

  const rebuild = useMutation({
    mutationFn: () => unwrap(api.POST('/drivers/{driver}/regions/{region}/rebuild-image', { params: { path: { driver: region.driver, region: region.region } } })),
    onSuccess: () => {
      setConfirming(false)
      queryClient.invalidateQueries({ queryKey: ['regions'] })
    },
  })

  // brain 建了网络的地域由它开通镜像, 其余是手工部署的
  const managed = region.network !== null || region.provisioning
  const importLink = `/gateways?import=${encodeURIComponent(`${region.driver}/${region.region}`)}`

  let health = <Badge tone="good">{t('regions.ready')}</Badge>
  if (!region.enabled) {
    health = <Badge tone="muted">{t('regions.disabled')}</Badge>
  } else if (region.last_error !== '') {
    health = <Badge tone="critical">{t('regions.failed')}</Badge>
  } else if (region.provisioning) {
    health = <Badge tone="neutral" live>{t('regions.provisioning')}</Badge>
  }

  return (
    <Card
      title={
        <span className="flex items-baseline gap-2">
          {region.region}
          <span className="font-sans text-xs font-normal text-ink-muted">{region.driver}</span>
        </span>
      }
      actions={
        <div className="flex items-center gap-2">
          {health}
        </div>
      }
    >
      {region.provisioning && region.stage !== '' && (
        <div className="fresh-in mb-4 flex items-start gap-2 rounded-lg bg-canvas px-3 py-2 text-sm text-ink-secondary" key={region.stage}>
          <LoaderCircle size={16} className="mt-0.5 shrink-0 animate-spin text-accent" />
          <span className="break-all">{region.stage}</span>
        </div>
      )}
      {region.last_error !== '' && <div className="mb-4"><ErrorNote error={new Error(region.last_error)} /></div>}

      {managed && (
        <ol className="mb-4 flex flex-col">
          {managedSteps(region).map((step, index, steps) => (
            <li key={step.key} className="flex gap-3">
              <div className="flex flex-col items-center">
                <StepIcon state={step.state} />
                {index < steps.length - 1 && <div className={`w-px flex-1 ${step.state === 'done' ? 'bg-accent/50' : 'bg-line'}`} />}
              </div>
              <div className="min-w-0 pb-4">
                <div className={`text-sm font-medium ${step.state === 'pending' ? 'text-ink-muted' : 'text-ink'}`}>{t(`regions.step.${step.key}`)}</div>
                <div className="mt-0.5 text-xs text-ink-muted">
                  {step.key === 'network' && (region.network_ready ? t('regions.networkReady') : t('regions.networkPending'))}
                  {step.key === 'image' && (region.image === null ? t('regions.imagePending') : (
                    <span className="font-mono">
                      {region.image.image_id} · {region.image.version}
                      {!region.image.current && <span className="ml-1 font-sans text-accent-strong">{t('regions.imageRebuilding')}</span>}
                    </span>
                  ))}
                  {step.key === 'gateway' && (region.gateways.length === 0 ? (
                    <span>
                      {t('regions.gatewayNone')}{' '}
                      <Link className="font-medium text-accent-strong hover:underline" to={importLink}>{t('gateways.import')}</Link>
                    </span>
                  ) : (
                    <span className="flex flex-wrap gap-x-3 gap-y-1">
                      {region.gateways.map((id) => (
                        <Link key={id} className="font-mono text-accent-strong hover:underline" to={`/gateways/${encodeURIComponent(id)}`}>{id}</Link>
                      ))}
                    </span>
                  ))}
                </div>
              </div>
            </li>
          ))}
        </ol>
      )}

      {!managed && (
        <div className="mb-4 text-sm text-ink-secondary">
          {t('regions.externalHint')}
          {region.image && <div className="mt-1 font-mono text-xs text-ink-muted">{region.image.image_id} · {region.image.version}</div>}
          <div className="mt-1 text-xs">
            {region.gateways.length === 0 ? t('regions.gatewayNone') : region.gateways.map((id) => (
              <Link key={id} className="mr-3 font-mono text-accent-strong hover:underline" to={`/gateways/${encodeURIComponent(id)}`}>{id}</Link>
            ))}
          </div>
        </div>
      )}

      <div className="flex flex-wrap items-center gap-2 border-t border-line pt-4">
        <Link to={`/instances?region=${encodeURIComponent(region.region)}`} className="text-sm text-accent-strong hover:underline">{t('regions.instances')}</Link>
        <Link to={importLink} className="text-sm text-accent-strong hover:underline">{t('gateways.import')}</Link>
        {managed && (
          <Button className="ml-auto" disabled={region.provisioning} onClick={() => setConfirming(true)}>{t('regions.rebuild')}</Button>
        )}
      </div>

      <TypeToConfirm
        open={confirming}
        title={t('regions.rebuildTitle', { region: region.region })}
        action="rebuild-image"
        description={t('regions.rebuildDescribe')}
        busy={rebuild.isPending}
        error={rebuild.error}
        onConfirm={() => rebuild.mutate()}
        onClose={() => { setConfirming(false); rebuild.reset() }}
      />
    </Card>
  )
}

function StepIcon({ state }: { state: StepState }) {
  if (state === 'done') {
    return <span className="flex h-6 w-6 items-center justify-center rounded-full bg-accent text-white"><Check size={14} strokeWidth={2.5} /></span>
  }
  if (state === 'active') {
    return <span className="flex h-6 w-6 items-center justify-center rounded-full bg-accent-soft text-accent"><LoaderCircle size={14} className="animate-spin" /></span>
  }
  if (state === 'failed') {
    return <span className="flex h-6 w-6 items-center justify-center rounded-full bg-status-critical text-white"><X size={14} strokeWidth={2.5} /></span>
  }
  return <span className="h-6 w-6 rounded-full border-2 border-line bg-surface" />
}
