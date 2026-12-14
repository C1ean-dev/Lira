import React from 'react'

/** Ícone próprio: carta com Pokébola desenhada em SVG (sem asset externo). */
export const PokemonCardIcon: React.FC<{ className?: string }> = ({ className = 'w-4 h-4' }) => (
  <svg viewBox="0 0 24 24" fill="none" aria-hidden="true" className={className}>
    <rect x="4" y="2.5" width="16" height="19" rx="2" stroke="currentColor" strokeWidth="1.8" />
    <path d="M7.5 12a4.5 4.5 0 0 1 9 0Z" fill="#e3350d" />
    <path d="M7.5 12a4.5 4.5 0 0 0 9 0Z" fill="#f5f5f5" />
    <circle cx="12" cy="12" r="4.5" stroke="currentColor" strokeWidth="1.4" />
    <path d="M7.5 12h3M13.5 12h3" stroke="currentColor" strokeWidth="1.4" />
    <circle cx="12" cy="12" r="1.5" fill="#f5f5f5" stroke="currentColor" strokeWidth="1.2" />
  </svg>
)
