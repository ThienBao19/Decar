'use client'

import { useShallow } from 'zustand/react/shallow'
import { GLASS_TINT_RANGE, LIGHT_TINTS, PAINT_FINISHES, RIDE_HEIGHT_RANGE, TRACK_RANGE, WHEEL_FINISHES } from '@decar/shared'

import { getModel, listStudioModels, type ModelEntry } from '@/lib/model-registry'

import { OriginalBadge } from './OriginalBadge'
import { useStudioBuildStore } from '@/store/studio-build-store'

const CALIPER_COLORS = [
  { name: 'Stock', hex: '#6e4f30' }, { name: 'Red', hex: '#c8102e' }, { name: 'Yellow', hex: '#f0c000' },
  { name: 'Blue', hex: '#1e4f9e' }, { name: 'Black', hex: '#141414' }, { name: 'Silver', hex: '#b8b8b8' },
]

const label = (id: string) => id.split('-').map((w) => w[0]!.toUpperCase() + w.slice(1)).join(' ')

const CHIP = 'rounded-md border px-2.5 py-1 text-[11px] transition-colors'
const chip = (isActive: boolean) =>
  `${CHIP} ${isActive ? 'border-[#3ecf8e]/60 bg-[#3ecf8e]/10 text-[#3ecf8e]' : 'border-[#262626] text-[#8a8a8a] hover:text-[#e5e5e5]'}`

function Section({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <section className="border-b border-[#1e1e1e] px-4 py-4">
      <h3 className="mb-3 text-[10px] font-semibold uppercase tracking-widest text-[#5a5a5a]">{title}</h3>
      <div className="space-y-3">{children}</div>
    </section>
  )
}

function Swatches({ colors, value, onPick }: { colors: { name: string; hex: string }[]; value: string; onPick: (hex: string) => void }) {
  return (
    <div className="flex flex-wrap items-center gap-2">
      {colors.map((c) => (
        <button key={c.hex} type="button" title={c.name} aria-label={c.name} onClick={() => onPick(c.hex)}
          className={`h-6 w-6 rounded-full border ${value.toLowerCase() === c.hex.toLowerCase() ? 'border-[#3ecf8e] ring-2 ring-[#3ecf8e]/40' : 'border-[#3a3a3a]'}`}
          style={{ background: c.hex }} />
      ))}
      <label className="flex items-center gap-1.5 text-[11px] text-[#8a8a8a]">
        <input type="color" value={value} onChange={(e) => onPick(e.target.value)} className="h-6 w-8 cursor-pointer bg-transparent" />
        Custom
      </label>
    </div>
  )
}

function Slider({ name, value, range, unit, onChange }: {
  name: string; value: number; range: { min: number; max: number }; unit: string; onChange: (v: number) => void
}) {
  return (
    <label className="block text-[11px] text-[#8a8a8a]">
      <span className="flex justify-between"><span>{name}</span><span className="tabular-nums text-[#e5e5e5]">{value > 0 && unit === 'mm' ? '+' : ''}{value} {unit}</span></span>
      <input type="range" min={range.min} max={range.max} value={value} onChange={(e) => onChange(Number(e.target.value))}
        className="mt-1.5 w-full accent-[#3ecf8e]" />
    </label>
  )
}

const stockPaint = (m: ModelEntry) => m.studio?.paint?.presets[0]?.hex ?? '#f1f1ef'
const years = (m: ModelEntry) => (m.years ? `${m.years.from}${m.years.to ? `–${m.years.to}` : '+'}` : '')

function BodyPicker({ modelId, onPick }: { modelId: string; onPick: (m: ModelEntry) => void }) {
  return (
    <div className="grid grid-cols-1 gap-1.5">
      {/* Decar's own cars first */}
      {[...listStudioModels()].sort((a, b) => Number(b.original) - Number(a.original)).map((m) => (
        <button key={m.id} type="button" onClick={() => onPick(m)} aria-pressed={m.id === modelId}
          className={`${chip(m.id === modelId)} flex items-center justify-between gap-2 text-left`}>
          <span className="flex items-center gap-2">{m.title}{m.original && <OriginalBadge />}</span>
          {!m.original && <span className="tabular-nums text-[#5a5a5a]">{years(m)}</span>}
        </button>
      ))}
    </div>
  )
}

// The wheel library: the car's own wheels, or any other studio model's, fitted to its tyre size
function WheelPicker({ model, source, onPick }: { model: ModelEntry; source: string | undefined; onPick: (source?: string) => void }) {
  const donors = listStudioModels().filter((m) => m.id !== model.id)
  return (
    <div className="grid grid-cols-1 gap-1.5">
      <button type="button" onClick={() => onPick()} aria-pressed={!source} className={`${chip(!source)} text-left`}>
        Stock wheels
      </button>
      {donors.map((m) => (
        <button key={m.id} type="button" onClick={() => onPick(m.id)} aria-pressed={source === m.id}
          className={`${chip(source === m.id)} text-left`}>
          Wheels from {m.title}
        </button>
      ))}
    </div>
  )
}

// Controls a body cannot show (no livery, rims or separate calipers in its model) are hidden
export function StudioBuildPanel({ model }: { model: ModelEntry }) {
  const { config, update, updatePaint: paint, changeBody } = useStudioBuildStore(
    useShallow((s) => ({ config: s.config, update: s.update, updatePaint: s.updatePaint, changeBody: s.changeBody })),
  )
  const presets = model.studio?.paint?.presets ?? []
  const hasLivery = Boolean(model.studio?.builder?.livery?.length)
  // The finish goes to the rims of the wheels on the car: fitted from another model, or its own
  const wheelModel = (config.wheels.source && getModel(config.wheels.source)) || model
  const hasRims = Boolean(wheelModel.studio?.builder?.rims?.length)
  const pickWheels = (source?: string) =>
    update({ wheels: source ? { ...config.wheels, source } : { finish: config.wheels.finish } })

  return (
    <div className="h-full overflow-y-auto">
      <Section title="Body">
        <BodyPicker modelId={config.modelId} onPick={(m) => changeBody(m.id, stockPaint(m))} />
      </Section>

      <Section title="Paint">
        <Swatches colors={presets} value={config.paint.color} onPick={(color) => paint({ color })} />
        <div className="flex flex-wrap gap-1.5">
          {PAINT_FINISHES.map((f) => (
            <button key={f} type="button" className={chip(config.paint.finish === f)} onClick={() => paint({ finish: f })}>{label(f)}</button>
          ))}
        </div>
        {hasLivery && (
          <label className="flex items-center gap-2 text-[11px] text-[#8a8a8a]">
            <input type="checkbox" checked={config.paint.livery} onChange={(e) => paint({ livery: e.target.checked })} className="accent-[#3ecf8e]" />
            Livery stripes
          </label>
        )}
      </Section>

      <Section title="Wheels">
        <WheelPicker model={model} source={config.wheels.source} onPick={pickWheels} />
        {hasRims && (
          <div className="flex flex-wrap gap-1.5">
            {WHEEL_FINISHES.map((f) => (
              <button key={f} type="button" className={chip(config.wheels.finish === f)}
                onClick={() => update({ wheels: { ...config.wheels, finish: f } })}>
                {f === 'oem' ? 'Stock finish' : label(f)}
              </button>
            ))}
          </div>
        )}
      </Section>

      {model.hasBrakes && (
        <Section title="Brake calipers">
          <Swatches colors={CALIPER_COLORS} value={config.calipers} onPick={(calipers) => update({ calipers })} />
        </Section>
      )}

      <Section title="Glass & lights">
        <Slider name="Window tint" value={config.glassTint} range={GLASS_TINT_RANGE} unit="%" onChange={(glassTint) => update({ glassTint })} />
        <div className="flex flex-wrap gap-1.5">
          {LIGHT_TINTS.map((t) => (
            <button key={t} type="button" className={chip(config.lights === t)} onClick={() => update({ lights: t })}>
              {t === 'oem' ? 'Stock white' : label(t)}
            </button>
          ))}
        </div>
        <p className="text-[10px] text-[#5a5a5a]">Turn the lights on in the view to see the head-light colour.</p>
      </Section>

      <Section title="Stance">
        <Slider name="Ride height" value={config.rideHeightMm} range={RIDE_HEIGHT_RANGE} unit="mm" onChange={(rideHeightMm) => update({ rideHeightMm })} />
        <Slider name="Wheel spacers (per side)" value={config.trackMm} range={TRACK_RANGE} unit="mm" onChange={(trackMm) => update({ trackMm })} />
      </Section>
    </div>
  )
}