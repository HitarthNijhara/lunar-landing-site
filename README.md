<div align="center">

<img src="public/favicon.svg" width="88" alt="Lunar logo" />

# Lunar

### Where, and whether, we can land

An interactive companion to our **FM116 Advanced Calculus** project on safe landing site selection for a lunar lander.
Fly a scroll-driven descent to the south pole, play with the maths behind every decision, then land it yourself.

<br />

[![Live site](https://img.shields.io/badge/launch-lunarlandingselection.vercel.app-ff6b35?style=for-the-badge&labelColor=0a0a0b)](https://lunarlandingselection.vercel.app)

<br />

![React](https://img.shields.io/badge/React_19-0a0a0b?style=flat-square&logo=react&logoColor=61DAFB)
![TypeScript](https://img.shields.io/badge/TypeScript-0a0a0b?style=flat-square&logo=typescript&logoColor=3178C6)
![three.js](https://img.shields.io/badge/three.js-0a0a0b?style=flat-square&logo=threedotjs&logoColor=white)
![Vite](https://img.shields.io/badge/Vite-0a0a0b?style=flat-square&logo=vite&logoColor=FFD62E)
![Tailwind CSS](https://img.shields.io/badge/Tailwind_v4-0a0a0b?style=flat-square&logo=tailwindcss&logoColor=38BDF8)
![Vercel](https://img.shields.io/badge/Vercel-0a0a0b?style=flat-square&logo=vercel&logoColor=white)

<br />

<img src="docs/hero.jpg" alt="Landing page: the Moon with the headline Where, and whether, we can land" width="100%" />

</div>

<br />

## The question

> How does the smoothness of a crater rim (C⁰, C¹ or C²) change where a lander can touch down,
> whether it can actually get there, and whether its rover can drive out again?

One crater, three ways to smooth its rim:

$$
h(\rho) = -d\left(1 - \frac{\rho^2}{R^2}\right)^{n}, \qquad R = 200\text{ m},\quad d = 40\text{ m},\quad n \in \{1, 2, 3\}
$$

Same size, same depth, different decision. Every number on the site is computed live from this model and the report's limits, so moving a slider re-runs the whole chain.

<div align="center">

| Limit | Value | Where it bites |
| :-- | :--: | :-- |
| Landing slope | **10°** | the whole 10 m landing circle must pass |
| Thrust tilt | **30°** | caps the sideways diversion at 95.9 m |
| Fuel | **40 kg** | for the final 150 m descent |
| Rover climb | **15°** | the route from the site to the crater floor |

</div>

<br />

## The answer

<table>
<tr>
<td width="50%" valign="top">

**Land on the floor, at Site A.**

The aim point sits on a 17.1° wall, so the lander has to divert. Site B on the upper wall is cheaper for the lander, but its rover route crosses a 17.1° slope and costs five times the friction work.

| | Site A · floor | Site B · wall |
| :-- | --: | --: |
| Diversion | 83.4 m | 62.6 m |
| Thrust tilt | 26.7° | 20.6° |
| Fuel | 25.05 kg | 23.93 kg |
| Rover max slope | **8.1°** | 17.1° ✕ |
| Rover work | **463 J** | 2307 J |

</td>
<td width="50%" valign="top">

**And the twist:** the smoothest crater is not the safest.

The C² rim shrinks the safe floor to ρ ≤ 30.8 m. Reaching it would need a 30.8° thrust tilt, and the engine stops at 30°.

| Model | Floor site | Reachable? |
| :-- | --: | :--: |
| C⁰ · n = 1 | 41.8 m away | ✓ |
| C¹ · n = 2 | 83.4 m away | ✓ |
| C² · n = 3 | 99.2 m away | ✕ |

</td>
</tr>
</table>

<br />

## A walk through the site

<table>
<tr>
<td width="50%"><img src="docs/scan.jpg" alt="Slope scan over the crater" /></td>
<td width="50%"><img src="docs/descent.jpg" alt="Powered descent to Site A" /></td>
</tr>
<tr>
<td><b>Slope scan.</b> The derivative paints the crater: green passes 10°, red does not.</td>
<td><b>Powered descent.</b> The lander flies the report's 15 s ODE solution to Site A, live altimeter and fuel on the right.</td>
</tr>
<tr>
<td width="50%"><img src="docs/dial.jpg" alt="Slope limit dial" /></td>
<td width="50%"><img src="docs/decision.jpg" alt="Site A against Site B" /></td>
</tr>
<tr>
<td><b>Spin the rule.</b> Turn the slope limit and watch the safe ground, Site A and Site B move.</td>
<td><b>Site A or Site B?</b> Every cost side by side, then drive the rover out of each site.</td>
</tr>
</table>

<br />

### Ten chapters, one per part of the deck

```mermaid
flowchart LR
    A([Overview]) --> B[Crater model] --> C[Slope and safe zones] --> D[Sites and reach] --> E[Integrals]
    E --> F[Descent and fuel] --> G[Decision and rover] --> H[3D crater] --> I{{Fly the mission}} --> J([Takeaways])
```

| Chapter | The maths | What you can do |
| :-- | :-- | :-- |
| Crater model | surfaces, C⁰ / C¹ / C² | drag along the cross-section, zoom into the rim |
| Slope and safe zones | gradient, directional derivative, curvature | drag a 10 m landing circle over the slope map |
| Sites and reach | safe-zone boundaries, tilt and fuel limits | change the limits, watch sites appear and vanish |
| Integrals | triple, double and line integrals | crater volume, true area, pad soil, rover work |
| Descent and fuel | ODEs, rocket equation, Euler's method | animate free fall, braking and the sideways manoeuvre |
| Decision and rover | the trade-off | drive the rover up each route |
| 3D crater | parametric surface | orbit the surface and replay the landing |

<br />

## Fly the mission

<img src="docs/game.jpg" alt="The mission game" width="100%" />

A playable landing built on the same equations:

- 🌑 **Real physics.** Lunar gravity, thrust tilt capped at 30°, fuel burned by the rocket equation `dm/dt = −(a/c) m`.
- 🟢 **The project's landing test.** Touch down where the whole 10 m circle is under 10°, the radar ring checks it live.
- 🗺️ **An endless random Moon.** The report's crater sits exact at the centre; around it, fresh and old craters, central peaks and boulder fields stream in forever. Every mission gets a new map.
- 🪨 **Solid boulders.** The rover bounces off them, and landing on one tips the lander.
- 🧊 **Then drive.** Take the rover into the shadowed floor for ice, with friction work `W = μ m g s` as the battery.
- 🤖 **Autopilot** on Shift (or AUTO on a phone) if you just want to steer.

| Desktop | Phone |
| :-- | :-- |
| `Space` burn · `Shift` autopilot · `WASD` tilt · `X` slope scanner · `R` deploy rover · `F` full screen | on-screen arrows, **AUTO** and **BURN** |

<br />

## Built with

- **React 19** and **TypeScript**, bundled by **Vite**
- **three.js** through React Three Fiber, with bloom and tone mapping
- **Tailwind CSS v4** with a small lunar design system: Archivo for headlines, IBM Plex Sans for text, IBM Plex Mono for data
- Lenis smooth scrolling, the View Transitions API between chapters, and a WebAudio sound kit and ambient score generated live in the browser
- Moon imagery from NASA's LRO and LOLA missions; Earth from NASA Blue Marble (public domain)

```
src/
├── model.ts            the whole project: crater, slopes, safe zones, descent, integrals, Euler
├── landing/            the scroll film and the interactive widgets
├── screens/            one file per chapter
├── game/               terrain generation, physics and the mission game
├── shell/              navigation, command palette, cursor
└── sound.ts            sound effects and the ambient score
```

<br />

## Run it locally

```bash
git clone https://github.com/HitarthNijhara/lunar-landing-site.git
cd lunar-landing-site
pnpm install
pnpm dev
```

Then open the address it prints. `pnpm build` writes a production build to `dist/`.

<br />

## Group 45

<div align="center">

| | |
| :-- | :-- |
| **Hansika Mehra** | mathematical analysis |
| **Kanishka** | computational work |
| **Jahanvi Goyal** | mathematical modelling |
| **Hitarth Nijhara** | visualisation |
| **Jyothiradhitya Yadav Narala** | documentation |

FM116 Advanced Calculus · Monsoon 2026 · Plaksha University<br />
Instructor: Dr. Suresh Kumar

<br />

<sub>Made with too much coffee and exactly the right amount of calculus 🌕</sub>

</div>
