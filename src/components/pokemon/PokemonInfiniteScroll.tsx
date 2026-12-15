import React, { useCallback, useEffect, useState } from 'react'
import { Button } from '../ui'

/**
 * Cartas reveladas por vez nas grades do modal (catálogo e anúncios):
 * 15 = 3 linhas de 5 no desktop (pedido do Clean). Em telas
 * estreitas a grade cai para 3 colunas, mas o lote continua com
 * 15 itens. Só as cartas reveladas montam no DOM, então imagens
 * fora da rolagem nem são buscadas.
 */
export const POKEMON_REVEAL_BATCH = 15

export interface PokemonInfiniteReveal {
  /** Quantos itens estão revelados (já limitado ao total). */
  visibleCount: number
  hasMore: boolean
  /** Revela o próximo lote (sentinel, botão de fallback ou teclado). */
  showMore: () => void
  /** Ref do sentinel no fim da grade, observado para revelar mais. */
  sentinelRef: React.RefCallback<HTMLDivElement>
}

/**
 * Rolamento infinito: começa com um lote e revela o próximo quando
 * o sentinel no fim da grade entra (ou quase entra) na tela, via
 * IntersectionObserver com margem — rolar até perto do fim já
 * carrega mais 15, sem clicar em avançar/retornar.
 *
 * `resetKey` identifica o recorte atual (pack/filtro/busca): ao
 * mudar, volta para o primeiro lote. Cada interseção revela um
 * lote só; se o sentinel continuar visível depois do render (tela
 * alta ou lista curta), o observer novo dispara de novo e preenche
 * a tela em incrementos, nunca a lista inteira num frame só.
 */
export function usePokemonInfiniteReveal(
  totalItems: number,
  resetKey: string,
  batch: number = POKEMON_REVEAL_BATCH,
): PokemonInfiniteReveal {
  const [visibleCount, setVisibleCount] = useState(batch)
  const [lastResetKey, setLastResetKey] = useState(resetKey)
  if (lastResetKey !== resetKey) {
    setLastResetKey(resetKey)
    setVisibleCount(batch)
  }

  // Callback ref (não useRef): o sentinel pode montar depois do
  // primeiro efeito — ex.: catálogo carrega na aba Boosters e a
  // grade só aparece ao trocar para a aba Catálogo. Guardar o nó
  // em estado faz o efeito observar assim que ele monta.
  const [sentinelNode, setSentinelNode] = useState<HTMLDivElement | null>(null)
  const sentinelRef = useCallback((node: HTMLDivElement | null) => {
    setSentinelNode(node)
  }, [])
  const hasMore = visibleCount < totalItems

  const showMore = useCallback(() => {
    setVisibleCount((count) => Math.min(totalItems, count + batch))
  }, [totalItems, batch])

  useEffect(() => {
    const node = sentinelNode
    if (!node || !hasMore || typeof IntersectionObserver === 'undefined') return
    const observer = new IntersectionObserver(
      (entries) => {
        if (entries.some((entry) => entry.isIntersecting)) showMore()
      },
      // Dispara um pouco antes do fim para a rolagem não travar
      // esperando o próximo lote montar.
      { rootMargin: '480px 0px' },
    )
    observer.observe(node)
    return () => observer.disconnect()
  }, [hasMore, showMore, visibleCount, sentinelNode])

  return {
    visibleCount: Math.min(visibleCount, totalItems),
    hasMore,
    showMore,
    sentinelRef,
  }
}

export interface PokemonInfiniteFooterProps {
  visibleCount: number
  totalItems: number
  hasMore: boolean
  onShowMore: () => void
  sentinelRef: React.RefCallback<HTMLDivElement>
  /** Nome da lista para os aria-labels, ex.: "catálogo", "anúncios". */
  label: string
  /** Unidade do indicador, ex.: "cartas", "anúncios". */
  itemLabel?: string
  /** Texto ao esgotar a lista, ex.: "Fim do catálogo". */
  endLabel: string
}

/**
 * Rodapé da grade infinita: sentinel observado, indicador discreto
 * de quantos itens estão visíveis e botão "Mostrar mais" como
 * fallback para teclado e ambientes sem IntersectionObserver.
 */
export function PokemonInfiniteFooter({
  visibleCount,
  totalItems,
  hasMore,
  onShowMore,
  sentinelRef,
  label,
  itemLabel = 'cartas',
  endLabel,
}: PokemonInfiniteFooterProps) {
  if (totalItems === 0) return null
  return (
    <div className="mt-3 flex flex-col items-center gap-1.5 pb-1">
      <div ref={sentinelRef} aria-hidden="true" className="h-px w-full" />
      <p className="text-[11px] font-semibold text-lira-muted" aria-live="polite">
        Mostrando {visibleCount} de {totalItems} {itemLabel}
        {hasMore ? ' · role para carregar mais' : ''}
      </p>
      {hasMore ? (
        <Button
          type="button"
          size="xs"
          variant="quiet"
          onClick={onShowMore}
          aria-label={`Mostrar mais ${itemLabel} do ${label} (${visibleCount} de ${totalItems} exibidas)`}
        >
          Mostrar mais {itemLabel}
        </Button>
      ) : (
        totalItems > POKEMON_REVEAL_BATCH && (
          <p className="text-[11px] text-lira-muted">{endLabel}</p>
        )
      )}
    </div>
  )
}
