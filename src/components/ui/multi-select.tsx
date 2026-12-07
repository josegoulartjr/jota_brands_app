'use client'
import * as React from 'react'
import { Check, ChevronDown } from 'lucide-react'
import { cn } from '@/lib/utils'

export interface MultiSelectOption {
  id: string
  name: string
  color?: string
}

interface MultiSelectProps {
  options: MultiSelectOption[]
  selected: string[]
  onChange: (selected: string[]) => void
  /** Rótulo mostrado quando nada está marcado (nenhum filtro = tudo). */
  emptyLabel?: string
  className?: string
}

/**
 * Lista suspensa com marcação múltipla. Nada marcado significa "sem filtro",
 * que é como o relatório sempre tratou o campo de cliente vazio.
 */
export function MultiSelect({
  options,
  selected,
  onChange,
  emptyLabel = 'Todos',
  className,
}: MultiSelectProps) {
  const [open, setOpen] = React.useState(false)

  function toggle(id: string) {
    onChange(
      selected.includes(id)
        ? selected.filter(s => s !== id)
        : [...selected, id]
    )
  }

  const label =
    selected.length === 0
      ? emptyLabel
      : selected.length <= 2
        ? options.filter(o => selected.includes(o.id)).map(o => o.name).join(', ')
        : `${selected.length} clientes`

  return (
    <div className={cn('relative', className)}>
      <button
        type="button"
        onClick={() => setOpen(o => !o)}
        aria-haspopup="listbox"
        aria-expanded={open}
        className="flex h-9 w-full items-center justify-between gap-2 rounded-lg border border-zinc-700 bg-zinc-900 px-3 text-sm text-white focus:outline-none focus:ring-2 focus:ring-red-700"
      >
        <span className="truncate">{label}</span>
        <ChevronDown size={14} className="shrink-0 text-zinc-400" />
      </button>

      {open && (
        <>
          {/* Camada invisível: um clique fora fecha o painel, sem listener global. */}
          <div className="fixed inset-0 z-10" onClick={() => setOpen(false)} />
          <div
            role="listbox"
            aria-multiselectable
            className="absolute z-20 mt-1 max-h-72 w-full overflow-auto rounded-lg border border-zinc-700 bg-zinc-900 py-1 shadow-xl"
          >
            <button
              type="button"
              role="option"
              aria-selected={selected.length === 0}
              onClick={() => { onChange([]); setOpen(false) }}
              className="flex w-full items-center gap-2 px-3 py-2 text-left text-sm text-zinc-300 hover:bg-zinc-800"
            >
              <span className="w-4 shrink-0">
                {selected.length === 0 && <Check size={14} className="text-red-500" />}
              </span>
              {emptyLabel}
            </button>

            <div className="my-1 border-t border-zinc-800" />

            {options.map(o => (
              <button
                key={o.id}
                type="button"
                role="option"
                aria-selected={selected.includes(o.id)}
                onClick={() => toggle(o.id)}
                className="flex w-full items-center gap-2 px-3 py-2 text-left text-sm text-white hover:bg-zinc-800"
              >
                <span className="w-4 shrink-0">
                  {selected.includes(o.id) && <Check size={14} className="text-red-500" />}
                </span>
                {o.color && (
                  <span
                    className="h-2 w-2 shrink-0 rounded-full"
                    style={{ background: o.color }}
                  />
                )}
                <span className="truncate">{o.name}</span>
              </button>
            ))}
          </div>
        </>
      )}
    </div>
  )
}
