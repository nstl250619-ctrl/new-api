/*
Copyright (C) 2023-2026 QuantumNous

This program is free software: you can redistribute it and/or modify
it under the terms of the GNU Affero General Public License as
published by the Free Software Foundation, either version 3 of the
License, or (at your option) any later version.

This program is distributed in the hope that it will be useful,
but WITHOUT ANY WARRANTY; without even the implied warranty of
MERCHANTABILITY or FITNESS FOR A PARTICULAR PURPOSE. See the
GNU Affero General Public License for more details.

You should have received a copy of the GNU Affero General Public License
along with this program. If not, see <https://www.gnu.org/licenses/>.

For commercial licensing, please contact support@quantumnous.com
*/
import { ChevronRight } from 'lucide-react'
import { memo, useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import { createPortal } from 'react-dom'
import { useTranslation } from 'react-i18next'

import { CopyButton } from '@/components/copy-button'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardFooter, CardHeader } from '@/components/ui/card'
import { formatBillingCurrencyFromUSD } from '@/lib/currency'
import { getLobeIcon } from '@/lib/lobe-icon'
import { cn } from '@/lib/utils'
import { useSystemConfigStore } from '@/stores/system-config-store'

import {
  DEFAULT_TOKEN_UNIT,
  QUOTA_TYPE_VALUES,
  TOKEN_UNIT_DIVISORS,
} from '../constants'
import { useBillingTime } from '../hooks/use-billing-time'
import {
  getCardExamplePrice,
  getDynamicDisplayGroupRatio,
  getDynamicPriceUnitLabelKey,
  getDynamicPricingSummary,
  isUnconfiguredTaskUsageModel,
} from '../lib/dynamic-price'
import { parseTags } from '../lib/filters'
import { isTokenBasedModel } from '../lib/model-helpers'
import { withBasePricing } from '../lib/plugin-pricing'
import { formatPrice, formatRequestPrice } from '../lib/price'
import {
  calculateTokenPrice,
  formatPrice,
  formatRequestPrice,
} from '../lib/price'
import { taskPriceLabel, taskUsageUnitLabel } from '../lib/task-price-display'
import type { PricingModel, PriceType, TokenUnit } from '../types'
import { ModelBillingModeBadge } from './model-billing-mode-badge'
import { ModelPerfBadge, type ModelPerfBadgeData } from './model-perf-badge'

export interface ModelCardProps {
  model: PricingModel
  onClick: (modelName: string) => void
  priceRate?: number
  usdExchangeRate?: number
  tokenUnit?: TokenUnit
  showRechargePrice?: boolean
  selectedGroup?: string
  perf?: ModelPerfBadgeData
}

export const ModelCard = memo(function ModelCard(props: ModelCardProps) {
  const { t, i18n } = useTranslation()
  const tokenUnit = props.tokenUnit ?? DEFAULT_TOKEN_UNIT
  const priceRate = props.priceRate ?? 1
  const usdExchangeRate = props.usdExchangeRate ?? 1
  const showRechargePrice = props.showRechargePrice ?? false
  // Prices summarise the model-level price when ordinary requests pay it.
  const model = useMemo(() => withBasePricing(props.model), [props.model])
  const isTokenBased = isTokenBasedModel(model)
  const tokenUnitLabel = tokenUnit === 'K' ? '1K' : '1M'
  const tags = parseTags(props.model.tags)
  const groups = props.model.enable_groups || []
  const endpoints = props.model.supported_endpoint_types || []
  const modelIconKey = props.model.icon || props.model.vendor_icon
  const modelIcon = modelIconKey ? getLobeIcon(modelIconKey, 28) : null
  const initial = props.model.model_name?.charAt(0).toUpperCase() || '?'
  const isUnconfiguredTaskUsage = isUnconfiguredTaskUsageModel(model)
  const billingTime = useBillingTime(model.billing_expr)
  const displayGroupRatio = getDynamicDisplayGroupRatio(
    props.model,
    props.selectedGroup
  )
  const ratioLabel = Number.isFinite(displayGroupRatio)
    ? Number(displayGroupRatio.toFixed(4)).toString()
    : ''
  const [detailsOpen, setDetailsOpen] = useState(false)
  const [detailsPosition, setDetailsPosition] = useState({
    top: 0,
    right: 16,
  })
  const badgeRef = useRef<HTMLSpanElement>(null)
  const closeTimer = useRef<ReturnType<typeof setTimeout> | null>(null)

  const clearCloseTimer = () => {
    if (closeTimer.current) {
      clearTimeout(closeTimer.current)
      closeTimer.current = null
    }
  }

  useEffect(() => () => clearCloseTimer(), [])

  const openDetails = () => {
    clearCloseTimer()
    const rect = badgeRef.current?.getBoundingClientRect()
    if (!rect) return
    setDetailsPosition({
      top: rect.bottom + 8,
      right: Math.max(12, window.innerWidth - rect.right),
    })
    setDetailsOpen(true)
  }

  const scheduleCloseDetails = () => {
    clearCloseTimer()
    closeTimer.current = setTimeout(() => setDetailsOpen(false), 120)
  }

  const isUnconfiguredTaskUsage = isUnconfiguredTaskUsageModel(props.model)
  const billingTime = useBillingTime(props.model.billing_expr)
  const currency = useSystemConfigStore((state) => state.config.currency)
  const dynamicPriceOptions = useMemo(
    () => ({
      now: billingTime === undefined ? undefined : new Date(billingTime),
      tokenUnit,
      showRechargePrice,
      priceRate,
      usdExchangeRate,
      groupRatioMultiplier: getDynamicDisplayGroupRatio(
        model,
        props.selectedGroup
      ),
    }),
    [
      model,
      props.selectedGroup,
      billingTime,
      tokenUnit,
      showRechargePrice,
      priceRate,
      usdExchangeRate,
    ]
  )
  const dynamicSummary = useMemo(
    () => getDynamicPricingSummary(model, dynamicPriceOptions),
    // Currency is read indirectly by the price formatter.
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [model, dynamicPriceOptions, currency]
  )
  const formatDetailPrice = (value: number, unit: 'token' | 'request') => {
    const amount =
      unit === 'token' ? value / TOKEN_UNIT_DIVISORS[tokenUnit] : value
    return formatBillingCurrencyFromUSD(amount, {
      digitsLarge: 4,
      digitsSmall: 6,
      abbreviate: false,
    })
  }

  type DetailRow = {
    key: string
    label: string
    base: number
    final: number
    unit: 'token' | 'request'
  }
  let detailRows: DetailRow[] = []

  if (dynamicSummary) {
    detailRows = dynamicSummary.primaryEntries
      .filter((entry) => entry.unit === 'token' || entry.unit === 'request')
      .slice(0, 4)
      .map((entry) => ({
        key: entry.key,
        label:
          entry.labelKind === 'schema' ? entry.shortLabel : t(entry.shortLabel),
        base: entry.value,
        final: entry.value * displayGroupRatio,
        unit: entry.unit === 'request' ? ('request' as const) : ('token' as const),
      }))
    // ── gp 补丁：弹窗补齐「缓存读取」与「最低调用计费」两行 ──────────
    // 主路径只取 primaryEntries（输入/输出），缓存行在 secondaryEntries
    // 里；带 fixed 兜底的表达式还需要额外一行，否则弹窗只剩两行。
    const cacheEntry = dynamicSummary.secondaryEntries.find(
      (entry) => entry.field === 'cacheReadPrice' && entry.unit === 'token'
    )
    if (cacheEntry) {
      detailRows.push({
        key: 'cache',
        label:
          cacheEntry.labelKind === 'schema'
            ? cacheEntry.shortLabel
            : t(cacheEntry.shortLabel),
        base: cacheEntry.value,
        final: cacheEntry.value * displayGroupRatio,
        unit: 'token',
      })
    }
    if (dynamicSummary.floorPerCall != null) {
      detailRows.push({
        key: 'minimum',
        label: t('最低调用计费'),
        base: dynamicSummary.floorPerCall,
        final: dynamicSummary.floorPerCall * displayGroupRatio,
        unit: 'request',
      })
    }
  } else if (props.model.quota_type === QUOTA_TYPE_VALUES.REQUEST) {
    const base = Number(props.model.model_price)
    if (Number.isFinite(base)) {
      detailRows = [
        {
          key: 'request',
          label: t('Per-request'),
          base,
          final: base * displayGroupRatio,
          unit: 'request',
        },
      ]
    }
  } else if (isTokenBased) {
    detailRows = [
      { key: 'input', label: t('Input'), type: 'input' as const },
      { key: 'output', label: t('Output'), type: 'output' as const },
      { key: 'cache', label: t('Cached'), type: 'cache' as const },
    ]
      .map(({ key, label, type }) => ({
        key,
        label,
        base: calculateTokenPrice(props.model, type, 1),
        final: calculateTokenPrice(props.model, type, displayGroupRatio),
        unit: 'token' as const,
      }))
      .filter((row) => Number.isFinite(row.base) && Number.isFinite(row.final))
  }

  const detailUnitLabel = tokenUnit === 'K' ? '1K' : '1M'
  const detailTitle =
    i18n.language?.startsWith('zh') ? '价格明细' : 'Price details'
  const officialPriceLabel =
    i18n.language?.startsWith('zh') ? '官方价' : 'Official'
  const discountedPriceLabel =
    i18n.language?.startsWith('zh') ? '折后价' : 'After rate'

  const cardExamplePrice = useMemo(
    () => getCardExamplePrice(model, dynamicPriceOptions),
    // Currency is read indirectly by the price formatter.
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [model, dynamicPriceOptions, currency]
  )
  let priceSummary: ReactNode
  if (dynamicSummary) {
    const cacheReadEntries = dynamicSummary.secondaryEntries.filter(
      (entry) => entry.field === 'cacheReadPrice' && entry.unit === 'token'
    )
    if (dynamicSummary.isSpecialExpression) {
      priceSummary = (
        <div className='col-span-full min-w-0'>
          <span className='text-warning'>
            {t('Special billing expression')}
          </span>
          <code className='text-muted-foreground mt-1 line-clamp-2 block font-mono text-xs break-all'>
            {dynamicSummary.rawExpression}
          </code>
        </div>
      )
    } else if (
      dynamicSummary.primaryEntries.length > 0 ||
      cacheReadEntries.length > 0
    ) {
      priceSummary = (
        <>
          {[
            dynamicSummary.primaryEntries.slice(
              0,
              dynamicSummary.providerCount ? 2 : undefined
            ),
            cacheReadEntries,
          ]
            .flat()
            .map((entry) => {
              const unitLabelKey = getDynamicPriceUnitLabelKey(entry)
              const unitLabel = taskUsageUnitLabel(
                entry,
                i18n.language,
                unitLabelKey ? t(unitLabelKey) : tokenUnitLabel
              )
              let label: ReactNode = null
              if (entry.labelKind !== 'schema') {
                label = t(entry.shortLabel)
              } else {
                label = taskPriceLabel(
                  entry.description,
                  entry.shortLabel,
                  i18n.language
                )
              }
              return (
                <div
                  key={entry.key}
                  className={cn(
                    'flex min-w-0 flex-col gap-1',
                    dynamicSummary.isTaskUsage && 'col-span-full'
                  )}
                >
                  {label && (
                    <span className='text-muted-foreground text-xs break-words whitespace-normal'>
                      {label}
                    </span>
                  )}
                  <span className='flex flex-wrap items-baseline gap-x-1 font-mono text-sm font-semibold tabular-nums'>
                    <span>{entry.formattedRange ?? entry.formatted}</span>
                    <span className='text-muted-foreground text-xs font-normal whitespace-nowrap'>
                      {' '}
                      / {unitLabel}
                    </span>
                  </span>
                </div>
              )
            })}
          {dynamicSummary.isTimePricing && (
            <span className='text-muted-foreground col-span-full text-xs'>
              {t('Current period price')}
            </span>
          )}
          {dynamicSummary.isMixedBilling && (
            <span className='text-muted-foreground col-span-full text-xs'>
              {t('Token or per-call pricing')}
            </span>
          )}
          {dynamicSummary.floorPerCallFormatted && (
            <span className='text-warning col-span-full text-xs break-words'>
              {t('最低调用计费')}：{dynamicSummary.floorPerCallFormatted} / {t('次')}
            </span>
          )}
          {cardExamplePrice && (
            <span className='text-muted-foreground col-span-full text-xs break-words'>
              {cardExamplePrice.label} ≈ {cardExamplePrice.formatted}
            </span>
          )}
          {dynamicSummary.isTaskUsage &&
            dynamicSummary.tierCount > 1 &&
            dynamicSummary.tier?.label &&
            !dynamicSummary.primaryEntries.some(
              (entry) => entry.formattedRange
            ) && (
              <span className='text-muted-foreground col-span-full text-xs break-words'>
                ({dynamicSummary.tier.label})
              </span>
            )}
        </>
      )
    } else {
      priceSummary = (
        <span className='text-muted-foreground col-span-full'>
          {dynamicSummary.hasUnconfiguredProviders
            ? t('Usage-based billing · price not configured')
            : t('Dynamic Pricing')}
        </span>
      )
    }
  } else if (isUnconfiguredTaskUsage) {
    priceSummary = (
      <span className='text-muted-foreground col-span-full'>
        {t('Usage-based billing · price not configured')}
      </span>
    )
  } else if (isTokenBased) {
    const prices: { type: PriceType; label: string }[] = [
      { type: 'input', label: t('Input') },
      { type: 'output', label: t('Output') },
      ...(model.cache_ratio != null
        ? [{ type: 'cache' as const, label: t('Cached') }]
        : []),
    ]
    priceSummary = prices.map((price) => (
      <div key={price.type} className='flex min-w-0 flex-col gap-1'>
        <span className='text-muted-foreground text-xs'>{price.label}</span>
        <span className='font-mono text-sm font-semibold tabular-nums'>
          {formatPrice(
            model,
            price.type,
            tokenUnit,
            showRechargePrice,
            priceRate,
            usdExchangeRate,
            props.selectedGroup
          )}
          <span className='text-muted-foreground text-xs font-normal'>
            {' '}
            / {tokenUnitLabel}
          </span>
        </span>
      </div>
    ))
  } else {
    priceSummary = (
      <div className='col-span-full flex min-w-0 flex-col gap-1'>
        <span className='font-mono text-sm font-semibold tabular-nums'>
          {formatRequestPrice(
            model,
            showRechargePrice,
            priceRate,
            usdExchangeRate,
            props.selectedGroup
          )}
          <span className='text-muted-foreground text-xs font-normal'>
            {' '}
            / {t('request')}
          </span>
        </span>
      </div>
    )
  }

  return (
    <Card className='hover:ring-foreground/20 h-full min-w-0 gap-3 transition-colors'>
      <CardHeader className='flex flex-row items-start gap-3'>
        <div
          aria-hidden
          className='bg-muted/50 flex size-10 shrink-0 items-center justify-center rounded-lg'
        >
          {modelIcon || (
            <span className='text-muted-foreground text-sm font-bold'>
              {initial}
            </span>
          )}
        </div>
        <div className='min-w-0 flex-1'>
          <h3
            className='line-clamp-2 font-mono text-[15px] leading-snug font-semibold [overflow-wrap:anywhere]'
            title={props.model.model_name}
          >
            {props.model.model_name}
          </h3>
          {props.model.vendor_name && (
            <p
              className='text-muted-foreground mt-1 truncate text-xs'
              title={props.model.vendor_name}
            >
              {props.model.vendor_name}
            </p>
          )}
        </div>
        <div className='flex shrink-0 items-start gap-2'>
          {ratioLabel && (
            <span
              ref={badgeRef}
              role='button'
              tabIndex={0}
              aria-label={`${i18n.language?.startsWith('zh') ? '官方价' : 'Official price'} ×${ratioLabel}`}
              aria-expanded={detailsOpen}
              onMouseEnter={openDetails}
              onMouseLeave={scheduleCloseDetails}
              onFocus={openDetails}
              onBlur={scheduleCloseDetails}
              className='inline-flex cursor-help items-center gap-1 rounded-full border border-amber-300/70 bg-gradient-to-r from-amber-50 via-orange-50 to-amber-100 px-2.5 py-1 text-amber-900 shadow-sm ring-1 ring-amber-200/60 transition-shadow hover:shadow-md focus-visible:ring-2 focus-visible:ring-amber-400 focus-visible:outline-none dark:border-amber-500/40 dark:from-amber-500/15 dark:via-orange-500/10 dark:to-amber-500/15 dark:text-amber-200 dark:ring-amber-500/20'
            >
              <span className='text-[10px] font-semibold tracking-wide uppercase opacity-70'>
                {i18n.language?.startsWith('zh') ? '官方价' : 'Official'}
              </span>
              <span className='font-mono text-sm leading-none font-extrabold tabular-nums'>
                ×{ratioLabel}
              </span>
            </span>
          )}
          <CopyButton
            value={props.model.model_name}
            tooltip={t('Copy model name')}
            className='size-7'
            iconClassName='size-3.5'
          />
        </div>
        {detailsOpen &&
          typeof document !== 'undefined' &&
          createPortal(
            <div
              role='dialog'
              aria-label={detailTitle}
              style={{
                top: detailsPosition.top,
                right: detailsPosition.right,
              }}
              onMouseEnter={clearCloseTimer}
              onMouseLeave={scheduleCloseDetails}
              className='border-border/70 bg-popover/95 text-popover-foreground fixed z-[100] w-64 rounded-xl border p-3 shadow-2xl backdrop-blur-md'
            >
              <div className='mb-2 flex items-start justify-between gap-2'>
                <div className='min-w-0'>
                  <div className='text-xs font-semibold'>{detailTitle}</div>
                  <div className='text-muted-foreground mt-0.5 truncate text-[10px]'>
                    {props.model.model_name}
                  </div>
                </div>
                <span className='border-amber-300/70 bg-amber-50 text-amber-900 dark:border-amber-500/40 dark:bg-amber-500/15 dark:text-amber-200 ml-auto shrink-0 rounded-full border px-2 py-0.5 font-mono text-[11px] font-bold tabular-nums'>
                  ×{ratioLabel}
                </span>
              </div>
              {detailRows.length > 0 ? (
                <table className='w-full table-fixed border-collapse text-[11px]'>
                  <thead>
                    <tr className='text-muted-foreground'>
                      <th className='w-[34%] pb-1.5 text-left font-medium'>
                        {i18n.language?.startsWith('zh') ? '项目' : 'Item'}
                      </th>
                      <th className='w-[33%] pb-1.5 text-right font-medium'>
                        {officialPriceLabel}
                      </th>
                      <th className='w-[33%] pb-1.5 text-right font-medium'>
                        {discountedPriceLabel}
                      </th>
                    </tr>
                  </thead>
                  <tbody>
                    {detailRows.map((row) => (
                      <tr key={row.key} className='border-border/50 border-t'>
                        <td className='py-1.5 text-left'>{row.label}</td>
                        <td className='text-muted-foreground py-1.5 text-right font-mono tabular-nums'>
                          {formatDetailPrice(row.base, row.unit)}
                          <span className='ml-0.5 text-[9px]'>
                            {row.unit === 'token'
                              ? `/${detailUnitLabel}`
                              : `/${t('request')}`}
                          </span>
                        </td>
                        <td className='py-1.5 text-right font-mono font-semibold tabular-nums'>
                          {formatDetailPrice(row.final, row.unit)}
                          <span className='text-muted-foreground ml-0.5 text-[9px] font-normal'>
                            {row.unit === 'token'
                              ? `/${detailUnitLabel}`
                              : `/${t('request')}`}
                          </span>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              ) : (
                <div className='text-muted-foreground text-[10px]'>
                  {props.model.billing_expr ||
                    (i18n.language?.startsWith('zh')
                      ? '暂无结构化价格'
                      : 'No structured price')}
                </div>
              )}
              <div className='border-border/50 text-muted-foreground mt-2 border-t pt-2 text-[10px] leading-relaxed'>
                {i18n.language?.startsWith('zh')
                  ? `按当前分组倍率 ×${ratioLabel} 计算折后价，实际扣费以请求结算为准。`
                  : `Discounted price uses the current group ratio ×${ratioLabel}; final billing is based on request settlement.`}
              </div>
            </div>,
            document.body
          )}
      </CardHeader>
      <CardContent className='flex flex-1 flex-col gap-3'>
        <div className='flex min-w-0 flex-col gap-1.5'>
          <p className='text-muted-foreground line-clamp-2 text-[13px] leading-5 break-words'>
            {props.model.description || t('No description available.')}
          </p>
          {tags.length > 0 && (
            <div
              role='group'
              aria-label={t('Tags')}
              className='text-muted-foreground flex min-w-0 items-baseline gap-1.5 text-xs'
            >
              <span className='shrink-0'>{t('Tags')}</span>
              <span className='truncate' title={tags.join(', ')}>
                {tags.slice(0, 2).join(', ')}
              </span>
              {tags.length > 2 && (
                <span className='shrink-0' title={tags.slice(2).join(', ')}>
                  +{tags.length - 2}
                </span>
              )}
            </div>
          )}
        </div>
        <div
          role='group'
          aria-label={t('Pricing')}
          className='mt-auto flex min-w-0 flex-col gap-1.5'
        >
          <ModelBillingModeBadge model={props.model} appearance='caption' />
          {dynamicSummary?.providerCount && (
            <span className='text-muted-foreground text-xs break-words'>
              {t('{{count}} providers', {
                count: dynamicSummary.providerCount,
              })}
              {dynamicSummary.hasUnconfiguredProviders &&
                ` · ${t('Not configured for some providers')}`}
            </span>
          )}
          <div className='grid grid-cols-[repeat(auto-fit,minmax(88px,1fr))] gap-x-3 gap-y-2'>
            {priceSummary}
          </div>
        </div>
        {(groups.length > 0 || endpoints.length > 0) && (
          <dl
            className={cn(
              'grid min-w-0 grid-cols-2 gap-3 text-xs',
              (groups.length === 0 || endpoints.length === 0) && 'grid-cols-1'
            )}
          >
            {groups.length > 0 && (
              <div className='flex min-w-0 items-baseline gap-1.5'>
                <dt className='text-muted-foreground shrink-0'>
                  {t('Groups')}
                </dt>
                <dd className='flex min-w-0 items-baseline gap-1'>
                  <span className='truncate' title={groups.join(', ')}>
                    {groups[0]}
                  </span>
                  {groups.length > 1 && (
                    <span
                      className='text-muted-foreground shrink-0'
                      title={groups.slice(1).join(', ')}
                    >
                      +{groups.length - 1}
                    </span>
                  )}
                </dd>
              </div>
            )}
            {endpoints.length > 0 && (
              <div className='flex min-w-0 items-baseline gap-1.5'>
                <dt className='text-muted-foreground shrink-0'>
                  {t('Endpoints')}
                </dt>
                <dd className='flex min-w-0 items-baseline gap-1'>
                  <span className='truncate' title={endpoints.join(', ')}>
                    {endpoints.slice(0, 2).join(', ')}
                  </span>
                  {endpoints.length > 2 && (
                    <span
                      className='text-muted-foreground shrink-0'
                      title={endpoints.slice(2).join(', ')}
                    >
                      +{endpoints.length - 2}
                    </span>
                  )}
                </dd>
              </div>
            )}
          </dl>
        )}
      </CardContent>
      <CardFooter className='mt-auto border-0 bg-transparent pt-0'>
        <ModelPerfBadge
          perf={props.perf}
          className='border-border/60 border-t pt-2'
        >
          <Button
            variant='ghost'
            size='sm'
            onClick={() => props.onClick(props.model.model_name || '')}
          >
            {t('Details')}
            <ChevronRight aria-hidden className='size-3.5' />
          </Button>
        </ModelPerfBadge>
      </CardFooter>
    </Card>
  )
})
