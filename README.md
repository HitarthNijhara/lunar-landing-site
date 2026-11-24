# Lunar: safe landing site selection

Live at https://lunarlandingselection.vercel.app

An interactive companion to our FM116 Advanced Calculus project (Group 45, Plaksha University, Monsoon 2026). It shows how the smoothness of a crater rim (C⁰, C¹, C²) changes where a lunar lander can touch down, whether it can get there, and whether a rover can leave.

Every number on the site is computed live from the report's model: the crater `h(ρ) = −d(1 − ρ²/R²)ⁿ` with R = 200 m and d = 40 m, a 10° landing-slope limit, a 30° thrust-tilt limit, a 40 kg fuel budget and a 15° rover limit.

## What's inside

- A scroll-driven descent from orbit to touchdown, flown on the report's descent equations
- Chapters for the crater model, slope and safe zones, sites and reach, integrals, descent and fuel, and the final decision
- A 3D crater and a playable mission: land on safe ground, then drive the rover to the ice

## Run it

```bash
pnpm install
pnpm dev
```

Build with `pnpm build`; the output goes to `dist/`.

Built with React, Vite, Tailwind CSS and three.js. Moon textures are NASA LRO/LOLA imagery (public domain); the Earth map is derived from NASA Blue Marble.

Hansika Mehra, Kanishka, Hitarth Nijhara, Jahanvi Goyal, Jyothiradhitya Yadav Narala. Instructor: Dr. Suresh Kumar.
