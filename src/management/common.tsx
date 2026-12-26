import { ChevronRight, Minus, Plus } from 'lucide-react'
import { useRef, useState, type KeyboardEvent, type ReactNode } from 'react'
import type { Game } from '../sim'

export interface PanelProps {
  game: Game
  tab: string
  change: (fn: () => unknown) => void
  go: (tab: string) => void
  checkIn?: (name: string, trigger: HTMLButtonElement) => void
  setup?: boolean
  stockRequest?: () => void
  onEditing?: (editing: boolean) => void
  onDirty?: (dirty: boolean) => void
}

const dollars = new Intl.NumberFormat('en-US', { currency: 'USD', style: 'currency' })
const whole = new Intl.NumberFormat('en-US', { currency: 'USD', style: 'currency', maximumFractionDigits: 0 })
export const money = (value: number) => dollars.format(value)
export const cash = (value: number) => Number.isInteger(value) ? whole.format(value) : money(value)
export const timeLabel = (hour: number) => `${hour % 12 || 12} ${hour >= 12 && hour < 24 ? 'pm' : 'am'}`
export const percent = (fraction: number) => `${Math.round(fraction * 100)}%`

// Give the first Escape to the current search before leaving its page.
export function clearSearch(clear: () => void) {
  return (event: KeyboardEvent<HTMLInputElement>) => {
    if (event.key !== 'Escape' || !event.currentTarget.value || event.nativeEvent.isComposing) return
    event.preventDefault()
    event.stopPropagation()
    clear()
  }
}

// Pressing a button can blur a stepper and change the order before release.
// Only accept the quote the player saw, including batches with no cash cost.
export function useQuote(quote: number | string, order: () => void) {
  const pressed = useRef<number | string | null>(null)
  return {
    onPointerDown: () => { pressed.current = quote },
    onClick: (event: {detail: number}) => {
      const initial = pressed.current
      pressed.current = null
      if (!event.detail || initial === null || initial === quote) order()
    },
  }
}

export function Metric({ name, children, note }: { name: string; children: ReactNode; note?: ReactNode }) {
  return <div className="mg-metric">
    <span>{name}</span>
    <strong>{children}</strong>
    {note && <small>{note}</small>}
  </div>
}

export function Choices<T extends string>({ name, options, value, onChange }: {
  name: string
  options: { id: T; name: ReactNode; title?: string }[]
  value: T
  onChange: (value: T) => void
}) {
  return <div className="mg-choices" role="group" aria-label={name}>
    {options.map(option => <button key={option.id} type="button" title={option.title}
      aria-pressed={option.id === value} onClick={() => onChange(option.id)}>{option.name}</button>)}
  </div>
}

export function Stepper({ name, value, onChange, min = 0, max = 99, step = 1, currency = false }: {
  name: string
  value: number
  onChange: (value: number) => void
  min?: number
  max?: number
  step?: number
  currency?: boolean
}) {
  const [entry, setEntry] = useState<string | null>(null)
  const commit = (next: number) => {
    setEntry(null)
    if (Number.isFinite(next)) {
      const factor = currency ? 100 : 1
      const parsed = Math.min(max, Math.max(min, Math.round(next * factor) / factor))
      if (value !== parsed) onChange(parsed)
    }
  }
  return <div className="mg-stepper" role="group" aria-label={name}>
    <button type="button" aria-label={`Decrease ${name}`} disabled={value <= min}
      onClick={() => commit(value - step)}><Minus size={15} /></button>
    <label>{currency && '$'}
      <input aria-label={name} inputMode={currency ? 'decimal' : 'numeric'} value={entry ?? (currency ? value.toFixed(2) : value)}
        onFocus={event => event.currentTarget.select()}
        onChange={event => setEntry(event.target.value)}
        onBlur={event => {
          if (entry?.trim()) commit(Number(event.currentTarget.value))
          else setEntry(null)
        }}
        onKeyDown={event => {
          if (event.key === 'Enter') {
            event.preventDefault()
            event.currentTarget.blur()
          } else if (event.key === 'Escape') {
            event.stopPropagation()
            setEntry(null)
          } else if (event.key === 'ArrowUp' || event.key === 'ArrowDown') {
            event.preventDefault()
            commit(value + (event.key === 'ArrowUp' ? step : -step))
          }
        }}
      />
    </label>
    <button type="button" aria-label={`Increase ${name}`} disabled={value >= max}
      onClick={() => commit(value + step)}><Plus size={15} /></button>
  </div>
}

export function Meter({ value, name, warn = false }: { value: number; name: string; warn?: boolean }) {
  return <div className={`mg-meter${warn ? ' mg-warn' : ''}`} role="meter" aria-label={name}
    aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.round(Math.min(1, Math.max(0, value)) * 100)}>
    <span style={{ width: percent(Math.max(0, Math.min(1, value))) }} />
  </div>
}

export function LinkButton({ children, onClick }: { children: ReactNode; onClick: () => void }) {
  return <button type="button" className="mg-link" onClick={onClick}>{children} <ChevronRight size={15} /></button>
}

export function Picker({ name, value, options, onChange, disabled }: {
  name: string
  value: string
  options: { id: string; name: string }[]
  onChange: (value: string) => void
  disabled?: boolean
}) {
  return <label className="mg-field">
    <span>{name}</span>
    <select aria-label={name} value={value} disabled={disabled} onChange={event => onChange(event.target.value)}>
      {options.map(({id, name}) => <option key={id} value={id}>{name}</option>)}
    </select>
  </label>
}
