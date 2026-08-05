/**
 * Kleine inline iconen. Bewust geen emoji: die zien er op elk toestel anders
 * uit en schalen niet mee met de tekst. Deze volgen de tekstkleur.
 */

const gemeenschappelijk = {
  width: 16,
  height: 16,
  viewBox: '0 0 24 24',
  fill: 'none',
  stroke: 'currentColor',
  strokeWidth: 2,
  strokeLinecap: 'round',
  strokeLinejoin: 'round',
  'aria-hidden': true,
  focusable: false,
} as const

export function VolumeIcon() {
  return (
    <svg {...gemeenschappelijk}>
      <path d="M4 9v6h4l5 4V5L8 9H4z" />
      <path d="M17 8.5a5 5 0 0 1 0 7" />
    </svg>
  )
}

export function MuteIcon() {
  return (
    <svg {...gemeenschappelijk}>
      <path d="M4 9v6h4l5 4V5L8 9H4z" />
      <path d="M17 9.5l4 5m0-5l-4 5" />
    </svg>
  )
}

export function SunIcon() {
  return (
    <svg {...gemeenschappelijk}>
      <circle cx="12" cy="12" r="4" />
      <path d="M12 2v2M12 20v2M2 12h2M20 12h2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M19.1 4.9l-1.4 1.4M6.3 17.7l-1.4 1.4" />
    </svg>
  )
}

export function MoonIcon() {
  return (
    <svg {...gemeenschappelijk}>
      <path d="M21 12.8A9 9 0 1 1 11.2 3a7 7 0 0 0 9.8 9.8z" />
    </svg>
  )
}

export function PlayIcon() {
  return (
    <svg {...gemeenschappelijk} fill="currentColor" stroke="none">
      <path d="M7 4.5l12 7.5-12 7.5z" />
    </svg>
  )
}
