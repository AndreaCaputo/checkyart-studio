import { useEffect, useMemo, useRef, useState } from 'react'
import { Link, useLocation, useNavigate, useParams, useSearchParams } from 'react-router-dom'
import { useLiveQuery } from 'dexie-react-hooks'
import { ArrowLeft, ArrowRight, Check, Layers } from 'lucide-react'
import { useT } from '@/i18n'
import { db } from '@/db/db'
import { PREFIX_RE, peekAssetCode, validatePrefix } from '@/db/codes'
import { planPrefixRecode, type RecodePlan } from '@/db/recode'
import { getArtistProfile, getPricingRules } from '@/db/settings'
import {
  ASSET_TYPE_LABEL,
  ASSET_TYPES,
  DELIVERY_TIMES,
  CATEGORY_KIND_LABEL,
  type AddonGroup,
  type AssetType,
  type CatalogItem,
  type CategoryKind,
  type Customizable,
  type DeliveryTime,
  type Order,
  type PricingRules,
  type QuantityDiscount,
  type Service,
  type ServiceLicense,
  type ServiceStatus,
  type ServiceTimer,
  type SlotMode,
} from '@/db/types'
import { foldTimer, localTimeIn, queueByService } from '@/lib/queue'
import { useNow } from '@/lib/useNow'
import { licensesOf, remapOptionAssets } from '@/lib/serviceOptions'
import { Button } from '@/ui/Button'
import { ConfirmDialog } from '@/ui/ConfirmDialog'
import { Field, Input, Select, Textarea } from '@/ui/Field'
import { EmptyState, Tag } from '@/ui/misc'
import { StickyTabs } from '@/ui/StickyTabs'
import { useToast } from '@/ui/Toast'
import { AddonsStep, addonIncomplete } from './AddonsStep'
import { membership, resolveCategoryParam } from './assets'
import { ImageField } from './CoverField'
import { CustomizablesStep } from './CustomizablesStep'
import { DiscountsEditor, discountIncomplete } from './DiscountsEditor'
import { LicensesStep, licenseInvalid } from './LicensesStep'
import { isPending, LinkedDesigns, relinkEntries, type Entry } from './LinkedDesigns'
import { fromPrice, isPriceInput, parsePrice, parseSlots, previewCodes, sanitizePrefix, suggestPrefix } from './naming'
import { StepIntro, type OptionAsset } from './optionParts'
import { PackagesStep, packageIncomplete } from './PackagesStep'
import { ServiceSettings, type SettingsValue } from './ServiceSettings'
import { saveServiceWithDesigns, type PackageInput } from './serviceSave'
import { pendingBlocker, preparePending, type PendingAsset } from './uploads'
import { useSortable } from './useSortable'

const STEPS = ['details', 'designs', 'addons', 'customizables', 'packages', 'licenses'] as const
type Step = (typeof STEPS)[number]

/**
 * New service (/catalog/services/new) and an existing one (/catalog/services/:id).
 * Left column: what the client buys, one step at a time. Right column: service settings.
 */
export function ServiceEditor() {
  const { t, tp } = useT()
  const { id } = useParams()
  const [params] = useSearchParams()
  const navigate = useNavigate()
  const location = useLocation()
  const toast = useToast()

  const categories = useLiveQuery(() => db.categories.orderBy('sortOrder').toArray(), [])
  const allServices = useLiveQuery(() => db.services.toArray(), [], [] as Service[])
  const items = useLiveQuery(() => db.catalogItems.toArray(), [], [] as CatalogItem[])
  // undefined = loading, null = not found
  const orders = useLiveQuery(() => db.orders.toArray(), [], [] as Order[])
  const rules = useLiveQuery(() => getPricingRules(), [])
  const profile = useLiveQuery(() => getArtistProfile(), [])
  const now = useNow()
  const service = useLiveQuery(async () => (id ? ((await db.services.get(id)) ?? null) : null), [id])

  const [name, setName] = useState('')
  const [categoryId, setCategoryId] = useState('')
  const [assetType, setAssetType] = useState<AssetType>('emote')
  const [price, setPrice] = useState('')
  const [slots, setSlots] = useState('')
  const [slotMode, setSlotMode] = useState<SlotMode>('proposal')
  const [timer, setTimer] = useState<ServiceTimer>()
  /** Undefined = same as the folder. */
  const [kind, setKind] = useState<CategoryKind>()
  const [attempt, setAttempt] = useState(0)
  const [status, setStatus] = useState<ServiceStatus>('open')
  const [whenFull, setWhenFull] = useState<'waitlist' | 'closed'>('waitlist')
  const [delivery, setDelivery] = useState<DeliveryTime | ''>('')
  const [revisions, setRevisions] = useState('')
  const [discounts, setDiscounts] = useState<QuantityDiscount[]>([])
  const [groups, setGroups] = useState<AddonGroup[]>([])
  const [customs, setCustoms] = useState<Customizable[]>([])
  const [packages, setPackages] = useState<PackageInput[]>([])
  const [licenses, setLicenses] = useState<ServiceLicense[]>([])
  const [step, setStep] = useState<Step>(() => {
    // A service just created reopens on the step it was saved from.
    const from = (location.state as { step?: Step } | null)?.step
    return from && STEPS.includes(from) ? from : 'details'
  })
  const [description, setDescription] = useState('')
  const [prefix, setPrefix] = useState('')
  const [prefixTouched, setPrefixTouched] = useState(false)
  const [prefixErr, setPrefixErr] = useState<string | null>(null)
  const [peek, setPeek] = useState<string>()
  const [cover, setCover] = useState<{ file?: File; removed: boolean }>({ removed: false })
  const [linked, setLinked] = useState<Entry[]>([])
  const [errors, setErrors] = useState<Record<string, string>>({})
  const [busy, setBusy] = useState(false)
  const [recodePlan, setRecodePlan] = useState<RecodePlan | null>(null)
  const [confirmRecode, setConfirmRecode] = useState(false)
  const inited = useRef(false)

  /** Fill the form from the saved record: when it opens and after every save. */
  const hydrate = (s: Service, r: PricingRules) => {
    setName(s.name)
    setCategoryId(s.categoryId)
    setAssetType(s.assetType)
    setPrice(s.price !== undefined ? String(s.price) : '')
    setSlots(s.slots !== undefined ? String(s.slots) : '')
    // Timer moments already passed become the starting point, so the form shows what is true now.
    const f = foldTimer(s)
    setStatus(f.status)
    setTimer(f.timer)
    setSlotMode(s.slotMode ?? 'proposal')
    setKind(s.kind)
    setDescription(s.description)
    setPrefix(s.prefix)
    setPrefixTouched(true)
    setWhenFull(s.whenFull ?? 'waitlist')
    setDelivery(s.deliveryTime ?? '')
    setRevisions(s.revisionsIncluded !== undefined ? String(s.revisionsIncluded) : '')
    setDiscounts(s.quantityDiscounts ?? [])
    setGroups(s.addonGroups ?? [])
    setCustoms(s.customizables ?? [])
    setPackages(s.packages ?? [])
    setLicenses(licensesOf(s, r))
    setLinked(s.catalogItemIds.map((x) => ({ key: x, existingId: x })))
    setCover({ removed: false })
    setErrors({})
    setRecodePlan(null)
  }

  /* ---------- init ---------- */
  useEffect(() => {
    if (inited.current || !categories || !rules) return
    if (id) {
      if (!service) return
      hydrate(service, rules)
    } else {
      setLicenses(licensesOf(undefined, rules))
      const active = categories.filter((c) => !c.archived)
      const cat = resolveCategoryParam(params.get('category'), active) ?? active[0]?.id ?? ''
      setCategoryId(cat)
      if (cat === 'cat-badges' || /badge/i.test(categories.find((c) => c.id === cat)?.name ?? '')) setAssetType('badge')
    }
    inited.current = true
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [categories, service, id, params, rules])

  /* ---------- live prefix validation + next code ---------- */
  useEffect(() => {
    let alive = true
    const p = prefix
    if (!p) {
      setPrefixErr(null)
      setPeek(undefined)
      return
    }
    void Promise.all([validatePrefix(p, { serviceId: id }), PREFIX_RE.test(p) ? peekAssetCode(p) : Promise.resolve(undefined)]).then(
      ([err, next]) => {
        if (!alive) return
        setPrefixErr(err)
        setPeek(next)
      },
    )
    return () => {
      alive = false
    }
  }, [prefix, id, items.length])

  /* ---------- prefix change on an existing service: preview the re-coding ---------- */
  const linkedIdsKey = linked.flatMap((e) => (isPending(e) ? [] : [e.existingId])).join(',')
  useEffect(() => {
    let alive = true
    if (!service || prefix === service.prefix || !PREFIX_RE.test(prefix)) {
      setRecodePlan(null)
      return
    }
    void planPrefixRecode(linkedIdsKey ? linkedIdsKey.split(',') : [], service.prefix, prefix).then((p) => alive && setRecodePlan(p))
    return () => {
      alive = false
    }
  }, [service, prefix, linkedIdsKey, items.length])

  const folderKind = categories?.find((c) => c.id === categoryId)?.kind

  const byId = useMemo(() => new Map(items.map((i) => [i.id, i])), [items])
  const member = useMemo(() => membership(allServices, categories ?? []), [allServices, categories])
  const pendings = linked.filter(isPending)
  const nextPeek = recodePlan ? recodePlan.nextCode : peek
  const codes = previewCodes(nextPeek, prefix, pendings.length)
  const codeOf = new Map(pendings.map((e, i) => [e.key, codes[i]]))
  const linkedIds = new Set(linked.map((e) => (isPending(e) ? '' : e.existingId)))
  const nameCandidates = linked.map((e) => (isPending(e) ? { id: e.key, name: e.pending.name } : { id: e.key, name: byId.get(e.existingId)?.name ?? '' }))

  const sortable = useSortable(
    linked.map((e) => e.key),
    (keys) => setLinked((cur) => keys.map((k) => cur.find((e) => e.key === k)!).filter(Boolean)),
  )

  const changeName = (v: string) => {
    setName(v)
    if (!prefixTouched && !id) setPrefix(sanitizePrefix(suggestPrefix(v)))
  }

  const changeSettings = (p: Partial<SettingsValue>) => {
    if (p.categoryId !== undefined) setCategoryId(p.categoryId)
    if (p.status) setStatus(p.status)
    if (p.slots !== undefined) setSlots(p.slots)
    if (p.slotMode) setSlotMode(p.slotMode)
    if (p.whenFull) setWhenFull(p.whenFull)
    if ('timer' in p) setTimer(p.timer)
  }

  /* ---------- linked designs ---------- */
  const addFiles = async (files: File[]) => {
    const imgs = files.filter((f) => f.type.startsWith('image/'))
    if (!imgs.length) return
    const fresh = await preparePending(imgs, pendings.map((e) => e.pending))
    setLinked((cur) => [...cur, ...fresh.map((p) => ({ key: p.key, pending: p }))])
    const dupes = fresh.filter((p) => p.duplicates.length || p.sameAs).length
    if (dupes) toast(tp('catalog.editor.dupesToast', dupes), 'error')
  }
  const addInline = async (name: string, file: File) => {
    const [p] = await preparePending([file], pendings.map((e) => e.pending))
    setLinked((cur) => [...cur, { key: p.key, pending: { ...p, name } }])
    if (p.duplicates.length || p.sameAs) toast(tp('catalog.editor.dupesToast', 1), 'error')
  }
  const patchPending = (key: string, patch: Partial<PendingAsset>) =>
    setLinked((cur) => cur.map((e) => (e.key === key && isPending(e) ? { ...e, pending: { ...e.pending, ...patch } } : e)))
  /** Add-ons and customizations follow their design: re-pointed, or removed with it. */
  const remapOptions = (key: string, to: string | undefined) => {
    const next = remapOptionAssets({ addonGroups: groups, customizables: customs }, (x) => (x === key ? to : x))
    const count = (g: AddonGroup[], c: Customizable[]) => g.reduce((n, x) => n + x.options.length, 0) + c.length
    const lost = count(groups, customs) - count(next.addonGroups, next.customizables)
    setGroups(next.addonGroups)
    setCustoms(next.customizables)
    if (lost) toast(tp('catalog.svc.optionsRemoved', lost))
  }
  const useExisting = (key: string, item: CatalogItem) => {
    remapOptions(key, item.id)
    setLinked((cur) => {
      const already = cur.some((e) => !isPending(e) && e.existingId === item.id)
      return relinkEntries(already ? cur.filter((e) => e.key !== key) : cur.map((e) => (e.key === key ? { key: item.id, existingId: item.id } : e)))
    })
  }
  const removeEntry = (key: string) => {
    remapOptions(key, undefined)
    setLinked((cur) => relinkEntries(cur.filter((e) => e.key !== key)))
  }
  const toggleExisting = (assetId: string) =>
    linkedIds.has(assetId) ? removeEntry(assetId) : setLinked((cur) => [...cur, { key: assetId, existingId: assetId }])

  /* ---------- save ---------- */
  const save = async (confirmed = false) => {
    const errs: Record<string, string> = {}
    if (!name.trim()) errs.name = t('catalog.asset.nameRequired')
    if (!categoryId) errs.category = t('catalog.editor.pickCategory')
    if (!price.trim()) errs.price = t('catalog.svc.priceRequired')
    else if (!isPriceInput(price)) errs.price = t('catalog.editor.badPrice')
    if (slots && !parseSlots(slots)) errs.slots = t('catalog.editor.badSlots')
    if (!/^\d{0,2}$/.test(revisions.trim())) errs.revisions = t('catalog.svc.badRevisions')
    const timerOn = timer && (timer.start || timer.end) ? timer : undefined
    if (timerOn) {
      const { start, end, tz } = timerOn
      const at = localTimeIn(tz)
      if (start && end && end <= start) errs.timer = t('catalog.svc.badTimerOrder')
      else if (status !== 'draft' && status !== 'archived' && ((start && start <= at) || (end && end <= at))) errs.timer = t('catalog.svc.badTimerPast')
    }
    const pErr = await validatePrefix(prefix, { serviceId: id })
    if (pErr) errs.prefix = pErr
    const blocked = pendings.find((e) => pendingBlocker(e.pending))
    if (blocked) errs.linked = `${blocked.pending.name || t('catalog.editor.newAssetName')}: ${pendingBlocker(blocked.pending)}`
    if (discounts.some(discountIncomplete)) errs.discounts = t('catalog.svc.badDiscount')
    if (groups.some((g) => g.options.some(addonIncomplete))) errs.addons = t('catalog.svc.badAddon')
    if (customs.some((c) => !c.name.trim())) errs.customizables = t('catalog.svc.badCustom')
    if (packages.some(packageIncomplete)) errs.packages = t('catalog.svc.badPackage')
    if (licenses.some(licenseInvalid)) errs.licenses = t('catalog.svc.badLicense')
    setErrors(errs)
    if (Object.keys(errs).length) {
      setAttempt((n) => n + 1)
      toast(Object.values(errs)[0], 'error')
      const at = STEPS.find((x) => stepError(x, errs))
      if (at && !stepError(step, errs)) setStep(at)
      return
    }
    if (!confirmed && recodePlan?.collisions.length) {
      toast(t('data.codes.recodeClash', { codes: recodePlan.collisions.join(', ') }), 'error')
      return
    }
    if (!confirmed && recodePlan?.moves.length) {
      setConfirmRecode(true)
      return
    }
    setConfirmRecode(false)
    setBusy(true)
    try {
      const { id: savedId, created, recoded } = await saveServiceWithDesigns({
        serviceId: service?.id,
        data: {
          name: name.trim(),
          categoryId,
          assetType,
          prefix,
          description: description.trim(),
          price: parsePrice(price),
          slots: parseSlots(slots),
          slotMode,
          timer: timerOn,
          kind: kind === folderKind ? undefined : kind,
          status: foldTimer({ status, timer: timerOn }).status,
          whenFull,
          deliveryTime: delivery || undefined,
          revisionsIncluded: revisions.trim() ? Number(revisions) : undefined,
          quantityDiscounts: discounts,
          addonGroups: groups.filter((g) => g.options.length).map((g) => ({ ...g, title: g.title.trim() || 'Add-ons' })),
          customizables: customs,
          licenses,
        },
        packages,
        linked: linked.map((e) => (isPending(e) ? { newAsset: { key: e.key, name: e.pending.name, file: e.pending.file } } : { existingId: e.existingId })),
        cover,
      })
      const n = created.length
      toast(service ? (n ? tp('catalog.editor.updatedWithN', n) : t('catalog.editor.updated')) : n ? tp('catalog.editor.createdWithN', n) : t('catalog.editor.created'))
      if (recoded) toast(tp('catalog.editor.recodedN', recoded))
      if (!service) {
        navigate(`/catalog/services/${savedId}`, { replace: true, state: { step } })
        return
      }
      // Stay here. The form restarts from what was stored: new designs, cover and files now have
      // their ids, so saving again does not create them twice.
      const fresh = await db.services.get(savedId)
      if (fresh) hydrate(fresh, rules!)
      setBusy(false)
    } catch (e) {
      toast(e instanceof Error ? e.message : t('catalog.asset.saveFailed'), 'error')
      setBusy(false)
    }
  }

  /* ---------- render ---------- */
  if (id && service === null)
    return (
      <EmptyState
        icon={Layers}
        title={t('catalog.editor.notFoundTitle')}
        description={t('catalog.editor.notFoundDescription')}
        action={
          <Link to="/catalog/services" className="font-semibold text-deep-purple underline">
            {t('catalog.editor.backToServices')}
          </Link>
        }
      />
    )
  if (!categories || !rules || !profile || (id && !service)) return <p className="text-sm text-ink-soft">{t('common.loading')}</p>

  const catOptions = categories.filter((c) => !c.archived || c.id === categoryId)
  const prefixChanged = !!service && prefix !== service.prefix

  const optionAssets: OptionAsset[] = linked.map((e) => {
    if (isPending(e)) return { id: e.key, code: codeOf.get(e.key), name: e.pending.name, file: e.pending.file }
    const item = byId.get(e.existingId)
    return { id: e.key, code: item?.code, name: item?.name ?? '', fileId: item?.imageFileId }
  })
  const queue = (service && queueByService([{ ...service, slotMode, slots: parseSlots(slots) || undefined }], orders).get(service.id)) || undefined
  const stepAt = STEPS.indexOf(step)
  const count: Partial<Record<Step, number>> = {
    designs: linked.length,
    addons: groups.reduce((n, g) => n + g.options.length, 0),
    customizables: customs.length,
    packages: packages.length,
    licenses: licenses.filter((l) => l.enabled).length,
  }
  const listUrl = `/catalog/services${categoryId ? `?category=${categoryId}` : ''}`

  return (
    <div className="grid gap-5 pb-24">
      <header className="flex flex-wrap items-center gap-x-3 gap-y-1">
        <Link
          to={listUrl}
          aria-label={t('catalog.editor.backToServices')}
          className="grid size-11 place-items-center rounded-full text-ink-soft hover:bg-lavender-light hover:text-deep-purple"
        >
          <ArrowLeft className="size-5" />
        </Link>
        <div className="min-w-0 flex-1">
          <h1 className="text-2xl font-semibold leading-tight sm:text-3xl">{name.trim() || t('catalog.services.newService')}</h1>
          <p className="text-ink-soft">{fromPrice(parsePrice(price)) ?? t('catalog.svc.fromEmpty')}</p>
        </div>
        {service && <Tag tone="plain">{service.code}</Tag>}
      </header>

      <div className="@container" inert={busy}>
        <div className="grid items-start gap-5 @2xl:grid-cols-[minmax(0,1fr)_15.5rem] @4xl:grid-cols-[minmax(0,1fr)_20rem]">
          {/* ---- What the client buys ---- */}
          <section className="card min-w-0 overflow-clip">
            <StickyTabs
              className="bg-surface px-2"
              label={t('catalog.svc.steps')}
              value={step}
              onChange={setStep}
              tabs={STEPS.map((k, i) => {
                const bad = stepError(k, errors)
                return {
                  value: k,
                  label: (
                    <>
                      <span className={`grid size-6 place-items-center rounded-full text-xs ${bad ? 'bg-rose text-rose-ink' : k === step ? 'bg-deep-purple text-on-accent' : 'bg-lavender-light text-deep-purple'}`}>
                        {bad ? '!' : i + 1}
                      </span>
                      {t(`catalog.svc.step.${k}`)}
                      {!!count[k] && <span className="rounded-full bg-lavender-light px-2 py-0.5 text-xs font-semibold tabular-nums text-deep-purple">{count[k]}</span>}
                    </>
                  ),
                }
              })}
            />
            <div className="grid gap-5 p-4 sm:p-6">
              {stepError(step, errors) && (
                <p role="alert" className="rounded-xl bg-rose/40 px-3 py-2 text-sm font-semibold text-rose-ink">
                  {stepError(step, errors)}
                </p>
              )}
              {step === 'details' && (
                <>
                  <Field label={`${t('catalog.editor.serviceName')} *`} error={errors.name}>
                    <Input value={name} onChange={(e) => changeName(e.target.value)} placeholder={t('catalog.editor.serviceNamePlaceholder')} autoFocus={!id} required />
                  </Field>
                  <div className="grid gap-4 @3xl:grid-cols-2">
                    <Field group label={t('catalog.svc.kind')}>
                      <div role="radiogroup" aria-label={t('catalog.svc.kind')} className="grid grid-cols-2 gap-2">
                        {(['custom', 'ych'] as const).map((k) => {
                          const on = (kind ?? folderKind) === k
                          return (
                            <button
                              key={k}
                              type="button"
                              role="radio"
                              aria-checked={on}
                              onClick={() => setKind(k)}
                              className={`min-h-14 rounded-xl border-2 px-3 py-1.5 text-left transition-colors ${on ? 'border-deep-purple bg-lavender-light' : 'border-line hover:border-soft-purple'}`}
                            >
                              <span className="block font-semibold">{CATEGORY_KIND_LABEL[k]}</span>
                              <span className="block text-xs text-ink-soft">{t(`catalog.svc.kindHint.${k}`)}</span>
                            </button>
                          )
                        })}
                      </div>
                    </Field>
                    <Field label={t('catalog.editor.assetType')} hint={t('catalog.editor.assetTypeHint')}>
                      <Select value={assetType} onChange={(e) => setAssetType(e.target.value as AssetType)}>
                        {ASSET_TYPES.map((ty) => (
                          <option key={ty} value={ty}>
                            {ASSET_TYPE_LABEL[ty]}
                          </option>
                        ))}
                      </Select>
                    </Field>
                  </div>
                  <div className="grid gap-4 @3xl:grid-cols-3">
                    <Field label={`${t('catalog.svc.basePrice')} *`} hint={t('catalog.svc.basePriceHint')} error={errors.price}>
                      <Input inputMode="decimal" value={price} onChange={(e) => setPrice(e.target.value)} placeholder="10.00" required />
                    </Field>
                    <Field label={t('catalog.svc.delivery')}>
                      <Select value={delivery} onChange={(e) => setDelivery(e.target.value as DeliveryTime | '')}>
                        <option value="">{t('catalog.svc.deliveryNone')}</option>
                        {DELIVERY_TIMES.map((d) => (
                          <option key={d} value={d}>
                            {tp(d.endsWith('w') ? 'catalog.svc.weeks' : 'catalog.svc.months', Number(d[0]))}
                          </option>
                        ))}
                      </Select>
                    </Field>
                    <Field label={t('catalog.svc.revisions')} hint={t('catalog.svc.revisionsHint')} error={errors.revisions}>
                      <Input inputMode="numeric" value={revisions} onChange={(e) => setRevisions(e.target.value)} placeholder="—" />
                    </Field>
                  </div>
                  <Field label={t('catalog.asset.description')}>
                    <Textarea className="min-h-36" value={description} onChange={(e) => setDescription(e.target.value)} placeholder={t('catalog.editor.descriptionPlaceholder')} />
                  </Field>
                  <Field group label={t('catalog.editor.cover')}>
                    <div className="max-w-md">
                      <ImageField
                        file={cover.file}
                        fileId={cover.removed ? undefined : service?.coverFileId}
                        onFile={(f) => setCover({ file: f, removed: false })}
                        onRemove={() => setCover({ removed: true })}
                        hint={t('catalog.editor.coverHint')}
                      />
                    </div>
                  </Field>
                  <DiscountsEditor list={discounts} onChange={setDiscounts} price={parsePrice(price)} />
                </>
              )}
              {step === 'designs' && (
                <>
                  <StepIntro title="Designs">{t('catalog.svc.designsIntro')}</StepIntro>
                  <div className="grid items-start gap-3 rounded-2xl bg-lavender-light/40 p-4 sm:grid-cols-2 [&>p]:col-span-full [&>ul]:col-span-full">
            <Field
              label={t('catalog.editor.prefixLabel')}
              error={errors.prefix ?? prefixErr ?? undefined}
              hint={t('catalog.editor.prefixHint')}
            >
              <Input
                value={prefix}
                maxLength={6}
                onChange={(e) => {
                  setPrefixTouched(true)
                  setPrefix(sanitizePrefix(e.target.value))
                }}
                placeholder="YSU"
                className="font-bold tracking-[0.2em] uppercase"
              />
            </Field>
            <div className="rounded-2xl bg-surface border border-line p-3 text-xs font-bold uppercase tracking-wider grid gap-1">
              <span className="text-ink-soft">
                {t('catalog.editor.servicePrefix')} <span className="text-deep-purple">{prefix || '—'}</span>
              </span>
              <span className="text-ink-soft">
                {t('catalog.editor.nextCode')} <span className="text-deep-purple">{!prefixErr && nextPeek ? nextPeek : '—'}</span>
              </span>
            </div>
            <p className="text-xs text-ink-soft">
              {prefixChanged
                ? recodePlan?.moves.length
                  ? tp('catalog.editor.prefixRecode', recodePlan.moves.length, { from: service!.prefix, to: prefix || '…' })
                  : t('catalog.editor.prefixChanged', { from: service!.prefix, to: prefix || '…' })
                : t('catalog.editor.prefixFree')}
            </p>
            {prefixChanged && recodePlan && recodePlan.moves.length > 0 && (
              <ul className="grid gap-1 text-xs font-mono" aria-label={t('catalog.editor.recodeListAria')}>
                {recodePlan.moves.slice(0, 6).map((m) => (
                  <li key={m.id} className={recodePlan.collisions.includes(m.to) ? 'text-rose-ink font-bold' : 'text-ink'}>
                    {m.from} → {m.to}
                  </li>
                ))}
                {recodePlan.moves.length > 6 && <li className="text-ink-soft">{t('catalog.editor.recodeMore', { n: recodePlan.moves.length - 6 })}</li>}
              </ul>
            )}
            {recodePlan && recodePlan.collisions.length > 0 && (
              <p className="text-xs font-semibold text-rose-ink" role="alert">
                {t('data.codes.recodeClash', { codes: recodePlan.collisions.join(', ') })}
              </p>
            )}
                  </div>
                  <LinkedDesigns
                    linked={linked}
                    byId={byId}
                    items={items}
                    member={member}
                    services={allServices}
                    linkedIds={linkedIds}
                    codeOf={codeOf}
                    nameCandidates={nameCandidates}
                    sortable={sortable}
                    error={undefined}
                    onToggleExisting={toggleExisting}
                    onRemove={removeEntry}
                    onFiles={addFiles}
                    onAddInline={(n, f) => void addInline(n, f)}
                    onRenamePending={(key, n) => patchPending(key, { name: n })}
                    onKeep={(key) => patchPending(key, { keepAnyway: true })}
                    onUseExisting={useExisting}
                  />
                </>
              )}
              {step === 'addons' && <AddonsStep groups={groups} onChange={setGroups} assets={optionAssets} attempt={attempt} />}
              {step === 'customizables' && <CustomizablesStep list={customs} onChange={setCustoms} assets={optionAssets} attempt={attempt} />}
              {step === 'packages' && <PackagesStep list={packages} onChange={setPackages} catalog={{ items, member, services: allServices }} attempt={attempt} />}
              {step === 'licenses' && <LicensesStep list={licenses} onChange={setLicenses} />}
            </div>
          </section>

          <ServiceSettings
            value={{ categoryId, status, slots, slotMode, whenFull, timer }}
            onChange={changeSettings}
            categories={catOptions}
            queue={queue}
            now={now}
            tz={profile.timezone}
            errors={errors}
          />
        </div>
      </div>

      <div className="sticky bottom-24 z-20 card flex flex-wrap items-center gap-2 px-4 py-3 md:bottom-4">
        <Button variant="ghost" onClick={() => navigate(listUrl)} disabled={busy}>
          {service ? t('common.close') : t('common.cancel')}
        </Button>
        <span className="flex-1" />
        <Button variant="ghost" disabled={stepAt === 0} icon={<ArrowLeft className="size-4" />} onClick={() => setStep(STEPS[stepAt - 1])}>
          {t('common.back')}
        </Button>
        {stepAt < STEPS.length - 1 && (
          <Button variant="secondary" onClick={() => setStep(STEPS[stepAt + 1])}>
            {t('catalog.svc.next')} <ArrowRight className="size-4" />
          </Button>
        )}
        <Button onClick={() => save()} disabled={busy} icon={<Check className="size-4" />}>
          {busy ? t('catalog.asset.saving') : service ? t('catalog.editor.saveService') : t('catalog.editor.createService')}
        </Button>
      </div>
      <ConfirmDialog
        open={confirmRecode}
        title={t('catalog.editor.recodeConfirmTitle')}
        confirmLabel={tp('catalog.editor.recodeConfirmAction', recodePlan?.moves.length ?? 0)}
        busy={busy}
        onConfirm={() => void save(true)}
        onCancel={() => setConfirmRecode(false)}
      >
        <p>{tp('catalog.editor.prefixRecode', recodePlan?.moves.length ?? 0, { from: service?.prefix ?? '', to: prefix })}</p>
        <p className="mt-2 text-sm text-ink-soft">{t('catalog.editor.recodeHistoryNote')}</p>
      </ConfirmDialog>
    </div>
  )
}

/** First error that belongs to a step (settings errors show next to their field). */
function stepError(step: Step, e: Record<string, string>): string | undefined {
  if (step === 'details') return e.name ?? e.price ?? e.revisions ?? e.discounts
  if (step === 'designs') return e.prefix ?? e.linked
  return e[step]
}
