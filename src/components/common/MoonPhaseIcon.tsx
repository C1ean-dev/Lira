import React from 'react'
import { PresenceStatus } from '../../types/game'
import { getStatusIconSrc } from '../../engine/avatar/statusIcons'

export interface MoonPhaseIconProps {
  status?: PresenceStatus | 'offline' | string
  className?: string
  color?: string
  withBackground?: boolean
}

export const MoonPhaseIcon: React.FC<MoonPhaseIconProps> = ({
  status = 'available',
  className = 'w-4 h-4',
  withBackground = false,
}) => {
  const iconSrc = getStatusIconSrc(status) ?? ''

  switch (status) {
    case 'available':
      return (
        <img
          src={iconSrc}
          alt="Disponível (Terra)"
          className={`${className} rounded-full object-cover select-none pointer-events-none shrink-0`}
          style={{ imageRendering: 'pixelated' }}
        />
      )

    case 'focusing':
      return (
        <div
          className={`${className} rounded-full overflow-hidden flex items-center justify-center shrink-0`}
          style={{ backgroundColor: withBackground ? '#1e162b' : undefined }}
        >
          <img
            src={iconSrc}
            alt="Em foco (Lua e silêncio)"
            className="w-full h-full object-contain p-1 select-none pointer-events-none"
            style={{ imageRendering: 'pixelated' }}
          />
        </div>
      )

    case 'away':
      return (
        <div
          className={`${className} rounded-full overflow-hidden flex items-center justify-center shrink-0`}
          style={{ backgroundColor: withBackground ? '#291f14' : undefined }}
        >
          <img
            src={iconSrc}
            alt="Ausente (Lua dourada)"
            className="w-full h-full object-contain select-none pointer-events-none"
            style={{ imageRendering: 'pixelated' }}
          />
        </div>
      )

    case 'busy':
      return (
        <div
          className={`${className} rounded-full overflow-hidden flex items-center justify-center shrink-0`}
          style={{ backgroundColor: withBackground ? '#2d141d' : undefined }}
        >
          <img
            src={iconSrc}
            alt="Ocupado (Marte)"
            className="w-full h-full object-contain select-none pointer-events-none"
            style={{ imageRendering: 'pixelated' }}
          />
        </div>
      )

    case 'invisible':
    case 'offline':
    default:
      return (
        <svg
          viewBox="0 0 32 32"
          className={`${className} shrink-0`}
          fill="none"
          xmlns="http://www.w3.org/2000/svg"
          aria-label={status === 'invisible' ? 'Invisível' : 'Offline'}
        >
          {withBackground && <circle cx="16" cy="16" r="16" fill="#100c18" />}
          <circle
            cx="16"
            cy="16"
            r="11"
            stroke="#826998"
            strokeWidth="2"
            fill="none"
            opacity="0.7"
          />
        </svg>
      )
  }
}
