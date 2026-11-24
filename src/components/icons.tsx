import { useId } from "react"
import type { SVGProps } from "react"

const base = (p: SVGProps<SVGSVGElement>) => ({
  width: 16,
  height: 16,
  viewBox: "0 0 16 16",
  fill: "none",
  stroke: "currentColor",
  strokeWidth: 1.6,
  strokeLinecap: "round" as const,
  strokeLinejoin: "round" as const,
  "aria-hidden": true,
  ...p,
})

export const Check = (p: SVGProps<SVGSVGElement>) => (
  <svg {...base(p)}>
    <path d="M3.5 8.5l3 3 6-7" />
  </svg>
)
export const Cross = (p: SVGProps<SVGSVGElement>) => (
  <svg {...base(p)}>
    <path d="M4 4l8 8M12 4l-8 8" />
  </svg>
)
export const Alert = (p: SVGProps<SVGSVGElement>) => (
  <svg {...base(p)}>
    <path d="M8 2.5l6 11H2l6-11z" />
    <path d="M8 6.5v3.2M8 11.7v.1" />
  </svg>
)
export const Play = (p: SVGProps<SVGSVGElement>) => (
  <svg {...base(p)} fill="currentColor" stroke="none">
    <path d="M4.5 2.8v10.4L13 8z" />
  </svg>
)
export const Pause = (p: SVGProps<SVGSVGElement>) => (
  <svg {...base(p)} fill="currentColor" stroke="none">
    <rect x="3.5" y="2.8" width="3" height="10.4" rx="0.6" />
    <rect x="9.5" y="2.8" width="3" height="10.4" rx="0.6" />
  </svg>
)
export const Restart = (p: SVGProps<SVGSVGElement>) => (
  <svg {...base(p)}>
    <path d="M3 8a5 5 0 1 0 1.6-3.7" />
    <path d="M3 2.5v2.8h2.8" />
  </svg>
)
export const Chevron = (p: SVGProps<SVGSVGElement>) => (
  <svg {...base(p)}>
    <path d="M4 6l4 4 4-4" />
  </svg>
)
export const ArrowRight = (p: SVGProps<SVGSVGElement>) => (
  <svg {...base(p)}>
    <path d="M3 8h10M9 4l4 4-4 4" />
  </svg>
)
export const ArrowLeft = (p: SVGProps<SVGSVGElement>) => (
  <svg {...base(p)}>
    <path d="M13 8H3M7 4L3 8l4 4" />
  </svg>
)
export const Shuffle = (p: SVGProps<SVGSVGElement>) => (
  <svg {...base(p)}>
    <path d="M2 4.5h2.5c3 0 4 7 7 7H14M2 11.5h2.5c1.2 0 2-1 2.7-2.2M9.3 6.7c.7-1.2 1.5-2.2 2.7-2.2H14M12 2.5l2 2-2 2M12 9.5l2 2-2 2" />
  </svg>
)
export const Expand = (p: SVGProps<SVGSVGElement>) => (
  <svg {...base(p)}>
    <path d="M9.5 2.5h4v4M6.5 13.5h-4v-4M13.5 2.5L9 7M2.5 13.5L7 9" />
  </svg>
)

// Logo: a shaded Moon with a south-pole landing marker, a tilted orbit that passes behind and in
// front of it, and a lander dot circling that orbit (hidden while it is behind the Moon).
export const Mark = ({ animate = true, ...p }: SVGProps<SVGSVGElement> & { animate?: boolean }) => {
  const id = useId().replace(/:/g, "")
  const orbit = "M2 16 A14 4.4 0 1 1 30 16 A14 4.4 0 1 1 2 16"
  return (
    <svg width={30} height={30} viewBox="0 0 32 32" aria-hidden {...p}>
      <defs>
        <radialGradient id={`${id}m`} cx="36%" cy="30%" r="78%">
          <stop offset="0" stopColor="#ffffff" />
          <stop offset="0.45" stopColor="#d9d4cb" />
          <stop offset="0.8" stopColor="#6d6962" />
          <stop offset="1" stopColor="#2b2a27" />
        </radialGradient>
        <clipPath id={`${id}c`}>
          <circle cx="16" cy="16" r="9" />
        </clipPath>
        <mask id={`${id}k`} maskUnits="userSpaceOnUse" x="0" y="0" width="32" height="32">
          <rect width="32" height="32" fill="white" />
          {/* the far half of the orbit is hidden where it crosses the Moon */}
          <path d="M7 16 A9 9 0 0 1 25 16 Z" fill="black" />
        </mask>
        <filter id={`${id}g`} x="-200%" y="-200%" width="500%" height="500%">
          <feGaussianBlur stdDeviation="1.2" />
        </filter>
      </defs>
      <g transform="rotate(-22 16 16)">
        <path d="M2 16 A14 4.4 0 0 1 30 16" fill="none" stroke="currentColor" strokeWidth="1" opacity="0.35" />
      </g>
      <circle cx="16" cy="16" r="9" fill={`url(#${id}m)`} />
      <g clipPath={`url(#${id}c)`}>
        <circle cx="21.5" cy="19" r="9" fill="#000" opacity="0.5" />
        <circle cx="12.8" cy="12.6" r="1.6" fill="#000" opacity="0.18" />
        <circle cx="17.6" cy="10.4" r="0.9" fill="#000" opacity="0.16" />
        <circle cx="13.6" cy="18.2" r="1.1" fill="#000" opacity="0.14" />
      </g>
      <circle cx="16" cy="23.4" r="1.1" fill="none" stroke="var(--color-accent, #ff6b35)" strokeWidth="0.8" />
      <g transform="rotate(-22 16 16)">
        <path d="M30 16 A14 4.4 0 0 1 2 16" fill="none" stroke="currentColor" strokeWidth="1.1" opacity="0.85" />
        <g mask={`url(#${id}k)`}>
          <circle r="2.4" fill="var(--color-accent, #ff6b35)" opacity="0.55" filter={`url(#${id}g)`}>
            {animate && <animateMotion dur="7s" repeatCount="indefinite" path={orbit} />}
          </circle>
          <circle r="1.25" fill="var(--color-accent, #ff6b35)" cx={animate ? 0 : 30} cy={animate ? 0 : 16}>
            {animate && <animateMotion dur="7s" repeatCount="indefinite" path={orbit} />}
          </circle>
        </g>
      </g>
    </svg>
  )
}

// Screen icons for the navigation, drawn on the same 16px stroke grid as the rest.
export const IconOverview = (p: SVGProps<SVGSVGElement>) => (
  <svg {...base(p)}>
    <rect x="2" y="2" width="5" height="5" rx="1" />
    <rect x="9" y="2" width="5" height="5" rx="1" />
    <rect x="2" y="9" width="5" height="5" rx="1" />
    <rect x="9" y="9" width="5" height="5" rx="1" />
  </svg>
)
export const IconTerrain = (p: SVGProps<SVGSVGElement>) => (
  <svg {...base(p)}>
    <path d="M1.5 13 6 6l2.5 3.5L10.5 7l4 6z" />
  </svg>
)
export const IconHazard = (p: SVGProps<SVGSVGElement>) => (
  <svg {...base(p)}>
    <path d="M8 2 1.8 13h12.4z" />
    <path d="M8 6.5v3M8 11.3v.2" />
  </svg>
)
export const IconSite = (p: SVGProps<SVGSVGElement>) => (
  <svg {...base(p)}>
    <circle cx="8" cy="8" r="5.5" />
    <circle cx="8" cy="8" r="1.6" />
    <path d="M8 1v2M8 13v2M1 8h2M13 8h2" />
  </svg>
)
export const IconDescent = (p: SVGProps<SVGSVGElement>) => (
  <svg {...base(p)}>
    <path d="M8 1.5v9M4.5 7 8 10.5 11.5 7M2.5 14.5h11" />
  </svg>
)
export const IconRover = (p: SVGProps<SVGSVGElement>) => (
  <svg {...base(p)}>
    <circle cx="3" cy="12.5" r="1.5" />
    <circle cx="13" cy="3.5" r="1.5" />
    <path d="M4.5 12.5c4 0 1-6 5-7.5 1-.4 1.6-.9 2-1.5" />
  </svg>
)
export const IconMath = (p: SVGProps<SVGSVGElement>) => (
  <svg {...base(p)}>
    <path d="M12 2.5H4l4.5 5.5L4 13.5h8" />
  </svg>
)
export const IconSim = (p: SVGProps<SVGSVGElement>) => (
  <svg {...base(p)}>
    <path d="M8 1.8 13.5 5v6L8 14.2 2.5 11V5z" />
    <path d="M2.5 5 8 8.2 13.5 5M8 8.2v6" />
  </svg>
)
