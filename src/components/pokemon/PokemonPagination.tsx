import React from 'react'
import { ChevronLeft, ChevronRight } from 'lucide-react'
import { Button } from '../ui'

/**
 * Cartas por página nas grades do modal (catálogo e anúncios):
 * 15 = 3 linhas de 5 no desktop (pedido do Clean). Em telas
 * estreitas a grade cai para 3 colunas, mas a página continua com
 * 15 itens. Só a página atual monta, então imagens fora dela nem
 * são buscadas.
 */
export const POKEMON_PAGE_SIZE = 15

/** Janela de números: 1 … 4 5 6 … 43. */
export function pokemonPageWindow(page: number, totalPages: number): (number | '…')[] {
  if (totalPages <= 7) {
    return Array.from({ length: totalPages }, (_, index) => index + 1)
  }
  const pages = new Set([1, totalPages, page - 1, page, page + 1])
  const sorted = [...pages].filter((value) => value >= 1 && value <= totalPages).sort((a, b) => a - b)
  const window: (number | '…')[] = []
  for (const value of sorted) {
    const previous = window[window.length - 1]
    if (typeof previous === 'number' && value - previous > 1) window.push('…')
    window.push(value)
  }
  return window
}

export interface PokemonPaginationProps {
  /** Página atual (1-based), já com clamp aplicado por quem chama. */
  page: number
  totalPages: number
  totalItems: number
  pageSize?: number
  onPageChange: (page: number) => void
  /** Nome da lista para os aria-labels, ex.: "catálogo", "anúncios". */
  label: string
  /** Unidade da faixa exibida, ex.: "cartas", "anúncios". */
  itemLabel?: string
}

export function PokemonPagination({
  page,
  totalPages,
  totalItems,
  pageSize = POKEMON_PAGE_SIZE,
  onPageChange,
  label,
  itemLabel = 'cartas',
}: PokemonPaginationProps) {
  if (totalItems === 0) return null
  const first = (page - 1) * pageSize + 1
  const last = Math.min(totalItems, page * pageSize)

  return (
    <div className="mt-3 flex flex-wrap items-center justify-between gap-2">
      <p className="text-[11px] font-semibold text-lira-muted" aria-live="polite">
        {first}–{last} de {totalItems} {itemLabel} · Página {page} de {totalPages}
      </p>
      <nav aria-label={`Paginação do ${label}`} className="flex flex-wrap items-center gap-1">
        <Button
          type="button"
          size="xs"
          variant="quiet"
          disabled={page <= 1}
          onClick={() => onPageChange(page - 1)}
          aria-label={`Página anterior do ${label}`}
        >
          <ChevronLeft className="h-3.5 w-3.5" aria-hidden="true" />
          Anterior
        </Button>
        {pokemonPageWindow(page, totalPages).map((value, index) =>
          value === '…' ? (
            <span key={`gap-${index}`} className="px-0.5 text-[11px] text-lira-muted" aria-hidden="true">
              …
            </span>
          ) : (
            <Button
              key={value}
              type="button"
              size="xs"
              variant={value === page ? 'primary' : 'quiet'}
              aria-current={value === page ? 'page' : undefined}
              aria-label={`Ir para a página ${value} do ${label}`}
              onClick={() => onPageChange(value)}
            >
              {value}
            </Button>
          ),
        )}
        <Button
          type="button"
          size="xs"
          variant="quiet"
          disabled={page >= totalPages}
          onClick={() => onPageChange(page + 1)}
          aria-label={`Próxima página do ${label}`}
        >
          Próxima
          <ChevronRight className="h-3.5 w-3.5" aria-hidden="true" />
        </Button>
      </nav>
    </div>
  )
}
