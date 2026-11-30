'use client'

import { useShallow } from 'zustand/react/shallow'
import { GLASS_TINT_RANGE, LIGHT_TINTS, PAINT_FINISHES, RIDE_HEIGHT_RANGE, TRACK_RANGE, WHEEL_FINISHES } from '@decar/shared'

import type { PaintPreset } from '@/lib/model-registry'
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

export function StudioBuildPanel({ presets }: { presets: PaintPreset[] }) {
  const { config, update, updatePaint: paint } = useStudioBuildStore(
    useShallow((s) => ({ config: s.config, update: s.update, updatePaint: s.updatePaint })),
  )

  return (
    <div className="h-full overflow-y-auto">
      <Section title="Paint">
        <Swatches colors={presets} value={config.paint.color} onPick={(color) => paint({ color })} />
        <div className="flex flex-wrap gap-1.5">
          {PAINT_FINISHES.map((f) => (
            <button key={f} type="button" className={chip(config.paint.finish === f)} onClick={() => paint({ finish: f })}>{label(f)}</button>
          ))}
        </div>
        <label className="flex items-center gap-2 text-[11px] text-[#8a8a8a]">
          <input type="checkbox" checked={config.paint.livery} onChange={(e) => paint({ livery: e.target.checked })} className="accent-[#3ecf8e]" />
          Livery stripes
        </label>
      </Section>

      <Section title="Wheels">
        <div className="flex flex-wrap gap-1.5">
          {WHEEL_FINISHES.map((f) => (
            <button key={f} type="button" className={chip(config.wheels.finish === f)} onClick={() => update({ wheels: { finish: f } })}>
              {f === 'oem' ? 'Stock' : label(f)}
            </button>
          ))}
        </div>
      </Section>

      <Section title="Brake calipers">
        <Swatches colors={CALIPER_COLORS} value={config.calipers} onPick={(calipers) => update({ calipers })} />
      </Section>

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