import { Canvas } from "@react-three/fiber"
import { Bloom, EffectComposer, ToneMapping, Vignette } from "@react-three/postprocessing"
import { ToneMappingMode } from "postprocessing"
import { Suspense, useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from "react"
import { sfx } from "../sound"
import { NoWebGL, Safe3D } from "../components/Safe3D"
import * as THREE from "three"
import { CLASS, N_COLOR, NS, analyse, divert, fmt, type N } from "../model"
import { useModel } from "../state"
import { LIM, ROVER, grade, makeTerrain, newGame, type Game as G } from "./sim"
import { World, type CamCtl } from "./World"

type Snap = {
  phase: G["phase"]
  t: number
  agl: number
  vs: number
  hs: number
  fuel: number
  tilt: number
  tiltV: [number, number]
  slope: number
  padOk: boolean
  burn: number
  px: number
  pz: number
  rv: G["rv"]
  rvSlope: number
  yaw: number
}

export function MissionGame() {
  const { n, setN, x } = useModel()
  // every mission gets its own random world around the report's crater
  const [seed, setSeed] = useState(() => 1 + Math.floor(Math.random() * 99999))
  const T = useMemo(() => makeTerrain(n, x, seed), [n, x, seed])
  const newMap = () => setSeed(1 + Math.floor(Math.random() * 99999))
  const game = useRef<G>(newGame(x, T.ice.length))
  const keys = useRef(new Set<string>())
  const cam = useRef<CamCtl>({ drag: 0, zoom: 1 })
  const [phase, setPhase] = useState<G["phase"]>("brief")
  const [count, setCount] = useState(3)
  const [scan, setScan] = useState(false)
  const [snap, setSnap] = useState<Snap | null>(null)
  const [full, setFull] = useState(false)
  const [best, setBest] = useState<number>(() => {
    try {
      return +(localStorage.getItem("lunar-best") ?? 0)
    } catch {
      return 0
    }
  })
  const box = useRef<HTMLDivElement>(null)
  // dev-only handle for automated checks
  if (import.meta.env.DEV) (window as unknown as { __lunar: unknown }).__lunar = { game, keys, setPhase }
  const touch = useMemo(() => typeof window !== "undefined" && matchMedia("(pointer: coarse)").matches, [])

  const reset = useCallback(() => {
    game.current = newGame(x, T.ice.length)
    setPhase("brief")
    setScan(false)
    cam.current = { drag: 0, zoom: 1 }
  }, [x, T])
  useEffect(reset, [reset])

  const start = () => {
    game.current = newGame(x, T.ice.length)
    game.current.phase = "count"
    setPhase("count")
    setCount(3)
  }
  useEffect(() => {
    if (phase !== "count") return
    sfx.countdown(count === 0)
    if (count === 0) {
      game.current.phase = "descent"
      setPhase("descent")
      return
    }
    const t = setTimeout(() => setCount((c) => c - 1), 700)
    return () => clearTimeout(t)
  }, [phase, count])

  const deploy = () => {
    const g = game.current
    if (g.phase !== "landed") return
    const ang = Math.atan2(-g.p[2], -g.p[0])
    g.rv.x = g.p[0] + Math.cos(ang) * 5
    g.rv.z = g.p[2] + Math.sin(ang) * 5
    g.rv.hd = ang
    g.phase = "rover"
    setPhase("rover")
    cam.current.drag = 0
  }

  // keyboard
  useEffect(() => {
    const kd = (e: KeyboardEvent) => {
      if ((e.target as HTMLElement).closest("input, textarea")) return
      const inGame = box.current?.contains(document.activeElement) || document.activeElement === document.body
      if (!inGame) return
      if (["Space", "ArrowUp", "ArrowDown", "ArrowLeft", "ArrowRight", "Tab"].includes(e.code)) e.preventDefault()
      keys.current.add(e.code)
      const p = game.current.phase
      if (e.code === "KeyX" || e.code === "Tab") {
        sfx.beep()
        setScan((s) => !s)
      }
      if (e.code === "Enter" && (p === "brief" || p === "crashed" || p === "done")) start()
      if (e.code === "KeyR" && p === "landed") deploy()
      if (e.code === "KeyF") toggleFull()
    }
    const ku = (e: KeyboardEvent) => keys.current.delete(e.code)
    const blur = () => keys.current.clear()
    window.addEventListener("keydown", kd)
    window.addEventListener("keyup", ku)
    window.addEventListener("blur", blur)
    return () => {
      window.removeEventListener("keydown", kd)
      window.removeEventListener("keyup", ku)
      window.removeEventListener("blur", blur)
    }
  })

  // HUD sampling at ~12 Hz so React is not re-rendered every frame
  useEffect(() => {
    const id = setInterval(() => {
      const g = game.current
      const gy = T.h(g.p[0], g.p[2])
      setSnap({
        phase: g.phase,
        t: g.t,
        agl: g.p[1] - gy,
        vs: -g.v[1],
        hs: Math.hypot(g.v[0], g.v[2]),
        fuel: x.m0 - g.mass,
        tilt: (Math.hypot(g.tilt[0], g.tilt[1]) * 180) / Math.PI,
        tiltV: [g.tilt[0], g.tilt[1]],
        slope: T.slopeDeg(g.p[0], g.p[2]),
        padOk: T.pad(g.p[0], g.p[2]).ok,
        burn: g.burn,
        px: g.p[0],
        pz: g.p[2],
        rv: { ...g.rv, got: [...g.rv.got] },
        rvSlope: T.slopeDeg(g.rv.x, g.rv.z),
        yaw: g.yaw,
      })
    }, 80)
    return () => clearInterval(id)
  }, [T, x])

  // drag to look around, wheel to zoom
  useEffect(() => {
    const el = box.current
    if (!el) return
    const wheel = (e: WheelEvent) => {
      if (!(e.target as HTMLElement).closest("canvas")) return
      e.preventDefault()
      cam.current.zoom = Math.min(2.6, Math.max(0.45, cam.current.zoom * (1 + e.deltaY * 0.001)))
    }
    el.addEventListener("wheel", wheel, { passive: false })
    return () => el.removeEventListener("wheel", wheel)
  }, [])
  const drag = useRef<number | null>(null)

  const toggleFull = () => {
    const el = box.current
    if (!el) return
    if (document.fullscreenElement) document.exitFullscreen?.()
    else if (full) setFull(false)
    else if (el.requestFullscreen) el.requestFullscreen().catch(() => setFull(true))
    else setFull(true)
  }
  useEffect(() => {
    const on = () => setFull(!!document.fullscreenElement)
    document.addEventListener("fullscreenchange", on)
    return () => document.removeEventListener("fullscreenchange", on)
  }, [])

  const g = game.current
  const done = phase === "done"
  const result = done || phase === "landed" ? grade(g, x) : null
  useEffect(() => {
    if (done && result && result.score > best) {
      setBest(result.score)
      try {
        localStorage.setItem("lunar-best", String(result.score))
      } catch {
        /* storage blocked */
      }
    }
  }, [done]) // eslint-disable-line react-hooks/exhaustive-deps

  return (
    <div
      ref={box}
      tabIndex={-1}
      data-lenis-prevent
      className={`relative overflow-hidden bg-[#03040a] outline-none select-none ${
        full ? "fixed inset-0 z-[60] rounded-none" : "h-[calc(100svh-8.5rem)] min-h-[30rem] rounded-card border border-line lg:h-[calc(100svh-7rem)]"
      } ${phase === "descent" || phase === "rover" ? "touch-none" : ""}`}
      onPointerDown={(e) => {
        drag.current = e.clientX
        box.current?.focus()
      }}
      onPointerMove={(e) => {
        if (drag.current === null || e.pointerType === "touch") return
        const d = (e.clientX - drag.current) * 0.006
        drag.current = e.clientX
        if (game.current.phase === "rover" || game.current.phase === "done") cam.current.drag += d
        else game.current.yaw += d
      }}
      onPointerUp={() => (drag.current = null)}
      onPointerLeave={() => (drag.current = null)}
    >
      <Safe3D fallback={<NoWebGL what="The mission game" />}>
      <Canvas
        shadows
        dpr={[1, 1.75]}
        camera={{ fov: 50, near: 0.3, far: 7000, position: [400, 200, 300] }}
        gl={{ antialias: true, toneMapping: THREE.ACESFilmicToneMapping, toneMappingExposure: 1.1 }}
      >
        <Suspense fallback={null}>
          <World game={game} terrain={T} keys={keys} cam={cam} scan={scan} phase={phase} onPhase={setPhase} />
        </Suspense>
        <EffectComposer multisampling={4}>
          <Bloom intensity={1.1} luminanceThreshold={0.8} luminanceSmoothing={0.15} mipmapBlur />
          <Vignette offset={0.32} darkness={0.6} />
          <ToneMapping mode={ToneMappingMode.ACES_FILMIC} />
        </EffectComposer>
      </Canvas>
      </Safe3D>

      {/* vignette + scanlines for the HUD feel */}

      {snap && (phase === "descent" || phase === "count") && <DescentHud s={snap} scan={scan} n={n} />}
      {snap && phase === "rover" && <RoverHud s={snap} scan={scan} />}
      {snap && (phase === "descent" || phase === "rover") && <MiniMap s={snap} n={n} rover={phase === "rover"} ice={T.ice} />}

      <div className="absolute top-3 right-3 flex gap-2">
        {(phase === "descent" || phase === "rover") && (
          <HudButton on={scan} onClick={() => setScan((v) => !v)} label="Slope scanner" short="Scan" k="X" />
        )}
        <HudButton onClick={toggleFull} label={full ? "Exit full screen" : "Full screen"} short={full ? "Exit" : "Full"} k="F" />
      </div>

      {phase === "brief" && (
        <Overlay>
          <h2 className="mt-0 font-display text-[1.89rem] leading-none sm:text-[1.98rem]">
            Land it, <span className="text-dim">then drive</span>
          </h2>
          <p className="mt-3 max-w-[46ch] text-[0.875rem] leading-relaxed text-dim">
            {touch ? (
              <>
                Easiest way down: hold <b className="font-medium text-ink">AUTO</b> and the autopilot manages your sink rate while you
                steer with the arrows. <b className="font-medium text-ink">BURN</b> fires the engine at full power.
              </>
            ) : (
              <>
                Easiest way down: hold <b className="font-medium text-ink">Shift</b> and the autopilot manages your sink rate while you
                steer with WASD.
              </>
            )} You start {x.H} m above the aim point, falling at {x.w0} m/s, with {x.fuelKg} kg of fuel. The aim point sits on a{" "}
            {fmt(analyse(n, x).steep.deg)}° wall. Land anywhere inside a <span className="text-teal">green zone</span>: there the whole {x.rL} m circle is
            under {x.slopeDeg}°. Then drive the rover to the ice in the shadowed floor.
          </p>
          <div className="mt-5">
            <div className="mb-2 text-xs text-dim">Crater rim model (changes the terrain)</div>
            <div className="flex flex-wrap gap-2">
              {NS.map((k) => (
                <button
                  key={k}
                  onClick={() => setN(k as N)}
                  className={`rounded-lg border px-3 py-1.5 text-[0.8125rem] transition-colors ${k === n ? "border-accent bg-accent/10 text-ink" : "border-line text-dim hover:text-ink"}`}
                >
                  <span className="mr-2 inline-block size-2 rounded-full" style={{ background: N_COLOR[k] }} />
                  {CLASS[k]}, n = {k}
                </button>
              ))}
            </div>
          </div>
          <div className={`mt-5 grid gap-x-6 gap-y-1.5 text-[0.8125rem] sm:grid-cols-2 ${touch ? "hidden" : ""}`}>
            <Ctl k="Space">main engine (hold)</Ctl>
            <Ctl k="Shift">auto-descent assist (hold)</Ctl>
            <Ctl k="W A S D">tilt, max {x.tiltDeg}°</Ctl>
            <Ctl k="X">slope scanner</Ctl>
            <Ctl k="Drag">look around, scroll to zoom</Ctl>
            <Ctl k="F">full screen</Ctl>
          </div>
          <div className="mt-6 flex flex-wrap items-center gap-3">
            <button onClick={start} className="group inline-flex items-center gap-3 rounded-full bg-ink px-6 py-3 font-medium text-bg transition-transform hover:scale-[1.03]">
              Begin descent
              <span className="font-mono text-xs opacity-60">Enter ↵</span>
            </button>
            <button onClick={newMap} className="rounded-full border border-line px-5 py-3 text-dim transition-colors hover:text-ink">
              New map
            </button>
            <span className="font-mono text-xs text-faint">map {seed}</span>
          </div>
          {best > 0 && <div className="mt-3 font-mono text-xs text-dim">best score {best}</div>}
        </Overlay>
      )}

      {phase === "count" && (
        <div className="pointer-events-none absolute inset-0 grid place-items-center">
          <div key={count} className="animate-[countdown_700ms_var(--ease-out)] font-display text-[5.04rem] leading-none text-ink">
            {count || "GO"}
          </div>
        </div>
      )}

      {phase === "landed" && g.td && (
        <Overlay compact>
          <h2 className="mt-0 font-display text-[1.89rem] leading-none">The lander is down</h2>
          <Stats
            rows={[
              ["sink rate", `${g.td.vSink.toFixed(2)} m/s`, `≤ ${LIM.vSink}`],
              ["side speed", `${g.td.vSide.toFixed(2)} m/s`, `≤ ${LIM.vSide}`],
              ["ground under circle", `${g.td.pad.maxDeg.toFixed(1)}°`, `≤ ${x.slopeDeg}°`],
              ["fuel used", `${g.td.fuel.toFixed(2)} kg`, `report, Site A: ${fmt(divert(analyse(n, x).sites.find((s) => s.key === "floor")?.D ?? 0, x).fuel, 2)}`],
              ["distance from centre", `${fmt(g.td.rho)} m`, "closer is better for the rover"],
            ]}
          />
          <div className="mt-5 flex flex-wrap gap-3">
            <button onClick={deploy} className="rounded-full bg-accent px-5 py-2.5 font-medium text-bg hover:brightness-110">
              Deploy the rover <span className="ml-1 font-mono text-xs opacity-60">R</span>
            </button>
            <button onClick={start} className="rounded-full border border-line px-5 py-2.5 text-dim hover:text-ink">Fly again</button>
          </div>
        </Overlay>
      )}

      {phase === "crashed" && g.td && (
        <Overlay compact tone="red">
          <h2 className="mt-0 font-display text-[1.89rem] leading-none">That landing did not hold</h2>
          <ul className="mt-4 space-y-2 text-[0.875rem]">
            {g.td.why.map((w) => (
              <li key={w} className="flex gap-2"><span className="text-red">✕</span>{w}</li>
            ))}
          </ul>
          <p className="mt-4 text-xs text-dim">
            Tip: press X for the slope scanner. Green ground passes the {x.slopeDeg}° test; aim for the floor or the upper wall,
            never the red ring around the aim point.
          </p>
          <button onClick={start} className="mt-5 rounded-full bg-ink px-5 py-2.5 font-medium text-bg hover:scale-[1.03]">
            Try again <span className="ml-1 font-mono text-xs opacity-60">Enter</span>
          </button>
        </Overlay>
      )}

      {done && g.td && result && (
        <Overlay compact>
          <div className="flex items-start justify-between gap-6">
            <div>
              <h2 className="mt-0 font-display text-[1.89rem] leading-none">
                {g.rv.got.every(Boolean) ? "Ice recovered" : "Battery flat"}
              </h2>
            </div>
            <div className="text-right">
              <div className="font-display text-[2.88rem] leading-none text-accent">{result.letter}</div>
              <div className="tnum font-mono text-xs text-dim">{result.score} pts</div>
            </div>
          </div>
          <Stats
            rows={[
              ["landing fuel", `${g.td.fuel.toFixed(2)} kg`, `of ${x.fuelKg} kg`],
              ["ice samples", `${g.rv.got.filter(Boolean).length} / ${g.rv.got.length}`, ""],
              ["rover distance", `${fmt(g.rv.dist)} m`, "Site A route: 36.7 m"],
              ["friction work W_f", `${fmt(g.rv.Wf, 0)} J`, "Site A 462 J, Site B 2307 J"],
              ["steepest slope met", `${fmt(g.rv.maxDeg)}°`, `rover limit ${x.roverDeg}°`],
            ]}
          />
          <p className="mt-3 text-xs text-dim">
            W_f = μ m g × distance, the report's line integral, counted along the path you actually drove.
          </p>
          <div className="mt-5 flex flex-wrap gap-3">
            <button onClick={start} className="rounded-full bg-ink px-5 py-2.5 font-medium text-bg hover:scale-[1.03]">Fly again</button>
            <button onClick={newMap} className="rounded-full border border-line px-5 py-2.5 text-dim hover:text-ink">New map</button>
            <button onClick={() => { setN((n === 3 ? 1 : n + 1) as N); }} className="rounded-full border border-line px-5 py-2.5 text-dim hover:text-ink">
              Try the {CLASS[(n === 3 ? 1 : n + 1) as N]} crater
            </button>
          </div>
        </Overlay>
      )}

      {touch && (phase === "descent" || phase === "rover") && <TouchPad keys={keys} rover={phase === "rover"} />}
    </div>
  )
}

// ---------------------------------------------------------------------------------------------

function Overlay({ children, compact, tone }: { children: ReactNode; compact?: boolean; tone?: "red" }) {
  return (
    <div className="absolute inset-0 grid place-items-center bg-[#03040a]/45 p-4 backdrop-blur-[2px]">
      <div
        className={`hud-frame relative max-h-full w-full overflow-y-auto ${compact ? "max-w-[30rem]" : "max-w-[34rem]"} rounded-2xl border bg-[#070a12]/85 p-6 max-sm:p-5 shadow-[0_30px_80px_rgba(0,0,0,0.6)] backdrop-blur-md animate-[rise_500ms_var(--ease-out)] ${
          tone === "red" ? "border-red/40" : "border-line"
        }`}
      >
        {children}
      </div>
    </div>
  )
}

function Ctl({ k, children }: { k: string; children: ReactNode }) {
  return (
    <div className="flex items-center gap-2.5 text-dim">
      <kbd className="min-w-[3.25rem] rounded-md border border-line bg-raised px-1.5 py-0.5 text-center font-mono text-[0.6875rem] text-ink">{k}</kbd>
      {children}
    </div>
  )
}

function Stats({ rows }: { rows: [string, string, string][] }) {
  return (
    <dl className="tnum mt-4 divide-y divide-line border-y border-line">
      {rows.map(([a, b, c]) => (
        <div key={a} className="flex items-baseline justify-between gap-3 py-2 text-[0.8125rem]">
          <dt className="text-dim">{a}</dt>
          <dd className="text-right">
            <span className="font-mono">{b}</span>
            {c && <span className="ml-2 text-xs text-faint">{c}</span>}
          </dd>
        </div>
      ))}
    </dl>
  )
}

function HudButton({ onClick, label, short, k, on }: { onClick: () => void; label: string; short?: string; k: string; on?: boolean }) {
  return (
    <button
      onClick={onClick}
      onPointerDown={(e) => e.stopPropagation()}
      className={`rounded-lg border px-2.5 py-1.5 font-mono text-[0.6875rem] backdrop-blur transition-colors ${
        on ? "border-accent bg-accent/15 text-accent" : "border-white/15 bg-black/40 text-ink/80 hover:text-ink"
      }`}
    >
      <span className="max-sm:hidden">
        {label} <span className="opacity-50">{k}</span>
      </span>
      <span className="sm:hidden">{short ?? label}</span>
    </button>
  )
}

function Readout({ label, value, unit, tone }: { label: string; value: string; unit: string; tone?: "ok" | "warn" | "bad" }) {
  const c = tone === "bad" ? "text-red" : tone === "warn" ? "text-amber" : tone === "ok" ? "text-teal" : "text-ink"
  return (
    <div>
      <div className="font-mono text-[0.6875rem] tracking-[0.06em] text-white/65 uppercase">{label}</div>
      <div className={`tnum font-mono text-[1.375rem] leading-tight max-sm:text-[1.0625rem] ${c}`}>
        {value}
        <span className="ml-1 text-[0.6875rem] text-white/50">{unit}</span>
      </div>
    </div>
  )
}

function DescentHud({ s, scan, n }: { s: Snap; scan: boolean; n: N }) {
  const { x } = useModel()
  const fuelLeft = Math.max(0, x.fuelKg - s.fuel)
  const alerts: [string, "bad" | "warn"][] = []
  if (s.agl < 60 && !s.padOk) alerts.push([`Unsafe ground below, ${fmt(s.slope)}°`, "bad"])
  if (s.agl < 25 && s.vs > LIM.vSink) alerts.push([`Sink rate ${s.vs.toFixed(1)} m/s, burn`, "bad"])
  if (fuelLeft < 8) alerts.push([`Fuel low, ${fuelLeft.toFixed(1)} kg`, "warn"])
  if (s.tilt > x.tiltDeg - 1) alerts.push([`Tilt limit ${x.tiltDeg}°`, "warn"])
  const R = 40
  // project the world tilt vector onto the camera's forward/right axes
  const k = R / ((x.tiltDeg * Math.PI) / 180)
  const fwd = (-Math.cos(s.yaw) * s.tiltV[0] - Math.sin(s.yaw) * s.tiltV[1]) * k
  const right = (Math.sin(s.yaw) * s.tiltV[0] - Math.cos(s.yaw) * s.tiltV[1]) * k
  return (
    <>
      <div className="pointer-events-none absolute top-3 left-3 space-y-3 rounded-xl border border-white/10 bg-black/35 p-3 backdrop-blur-md max-sm:space-y-1 max-sm:p-2">
        <div className="font-mono text-[0.6875rem] text-white/60">
          {CLASS[n]} crater, T+{s.t.toFixed(1)} s
        </div>
        <Readout label="Altitude" value={Math.max(0, s.agl).toFixed(1)} unit="m" />
        <Readout label="Sink rate" value={s.vs.toFixed(1)} unit="m/s" tone={s.vs > LIM.vSink ? (s.agl < 40 ? "bad" : "warn") : "ok"} />
        <Readout label="Side speed" value={s.hs.toFixed(1)} unit="m/s" tone={s.hs > LIM.vSide ? "warn" : undefined} />
        <Readout label="Ground below" value={fmt(s.slope)} unit="°" tone={s.padOk ? "ok" : "bad"} />
        <div className="sm:hidden">
          <Readout label="Fuel" value={fuelLeft.toFixed(1)} unit="kg" tone={fuelLeft < 8 ? "warn" : undefined} />
        </div>
      </div>

      <div className="pointer-events-none absolute top-3 left-1/2 flex -translate-x-1/2 flex-col items-center gap-1.5 max-sm:top-auto max-sm:bottom-32 max-sm:w-[90%]">
        {alerts.map(([a, t]) => (
          <div key={a} className={`animate-pulse rounded-md border px-3 py-1 font-mono text-[0.75rem] backdrop-blur ${t === "bad" ? "border-red/50 bg-red/15 text-red" : "border-amber/50 bg-amber/10 text-amber"}`}>
            {a}
          </div>
        ))}
        {scan && <div className="rounded-md bg-black/40 px-2 py-0.5 font-mono text-[0.6875rem] text-teal">scanner: green ≤ {x.slopeDeg}°, red too steep</div>}
      </div>

      <div className="pointer-events-none absolute bottom-3 left-3 flex items-end gap-4 rounded-xl border border-white/10 bg-black/35 p-3 backdrop-blur-md max-sm:hidden">
        {/* fuel */}
        <div>
          <div className="font-mono text-[0.6875rem] tracking-[0.06em] text-white/65 uppercase">Fuel</div>
          <div className="relative mt-1 h-24 w-3 overflow-hidden rounded-full bg-white/10">
            <div className={`absolute inset-x-0 bottom-0 ${fuelLeft < 8 ? "bg-amber" : "bg-teal"}`} style={{ height: `${(fuelLeft / x.fuelKg) * 100}%` }} />
          </div>
          <div className="tnum mt-1 font-mono text-[0.6875rem]">{fuelLeft.toFixed(1)}</div>
        </div>
        {/* attitude ball */}
        <div>
          <div className="font-mono text-[0.6875rem] tracking-[0.06em] text-white/65 uppercase">Tilt {s.tilt.toFixed(0)}°</div>
          <svg width={R * 2 + 8} height={R * 2 + 8} viewBox={`${-R - 4} ${-R - 4} ${R * 2 + 8} ${R * 2 + 8}`} className="mt-1">
            <circle r={R} fill="rgba(255,255,255,0.04)" stroke="var(--color-red)" strokeOpacity=".7" strokeDasharray="3 3" />
            <circle r={R * (10 / x.tiltDeg)} fill="none" stroke="rgba(255,255,255,0.18)" />
            <line x1={-R} x2={R} y1="0" y2="0" stroke="rgba(255,255,255,0.12)" />
            <line y1={-R} y2={R} x1="0" x2="0" stroke="rgba(255,255,255,0.12)" />
            <circle cx={right} cy={-fwd} r="5" fill={s.burn > 0 ? "#ff7a45" : "#e8ecf8"} />
          </svg>
        </div>
        <div className="hidden space-y-0.5 font-mono text-[0.625rem] text-white/50 sm:block">
          <div><span className="text-ink">Space</span> burn</div>
          <div><span className="text-ink">Shift</span> auto-descent</div>
          <div><span className="text-ink">WASD</span> tilt</div>
          <div><span className="text-ink">X</span> scanner</div>
        </div>
      </div>
    </>
  )
}

function RoverHud({ s, scan }: { s: Snap; scan: boolean }) {
  const { x } = useModel()
  const batt = Math.max(0, ROVER.battery - s.rv.Wf)
  const slip = s.rvSlope > x.roverDeg
  const got = s.rv.got.filter(Boolean).length
  return (
    <>
      <div className="pointer-events-none absolute top-3 left-3 space-y-3 rounded-xl border border-white/10 bg-black/35 p-3 backdrop-blur-md max-sm:space-y-1 max-sm:p-2">
        <div className="font-mono text-[0.6875rem] text-white/60">Rover, find the ice</div>
        <Readout label="Ice" value={`${got}/${s.rv.got.length}`} unit="samples" tone={got ? "ok" : undefined} />
        <Readout label="Slope" value={fmt(s.rvSlope)} unit={`° / ${x.roverDeg}`} tone={slip ? "bad" : s.rvSlope > x.slopeDeg ? "warn" : "ok"} />
        <Readout label="Distance" value={fmt(s.rv.dist)} unit="m" />
        <Readout label="Centre" value={fmt(Math.hypot(s.rv.x, s.rv.z))} unit="m away" />
        <div className="sm:hidden">
          <Readout label="Battery" value={fmt(batt, 0)} unit="J" tone={batt < 600 ? "warn" : undefined} />
        </div>
      </div>
      <div className="pointer-events-none absolute top-3 left-1/2 flex -translate-x-1/2 flex-col items-center gap-1.5 max-sm:top-auto max-sm:bottom-32 max-sm:w-[90%]">
        {slip && (
          <div className="animate-pulse rounded-md border border-red/50 bg-red/15 px-3 py-1 font-mono text-[0.75rem] text-red backdrop-blur">
            Traction lost, {fmt(s.rvSlope)}° is over the {x.roverDeg}° limit
          </div>
        )}
        {scan && <div className="rounded-md bg-black/40 px-2 py-0.5 font-mono text-[0.6875rem] text-teal">scanner: green ≤ {x.roverDeg}° rover limit</div>}
      </div>
      <div className="pointer-events-none absolute bottom-3 left-3 w-60 rounded-xl border border-white/10 bg-black/35 p-3 backdrop-blur-md max-sm:hidden">
        <div className="flex justify-between font-mono text-[0.6875rem] tracking-[0.06em] text-white/65 uppercase">
          <span>Battery</span>
          <span className="tnum">{fmt(batt, 0)} J</span>
        </div>
        <div className="mt-1.5 h-2 overflow-hidden rounded-full bg-white/10">
          <div className={`h-full ${batt < 600 ? "bg-amber" : "bg-violet"}`} style={{ width: `${(batt / ROVER.battery) * 100}%` }} />
        </div>
        <div className="mt-2 font-mono text-[0.625rem] text-white/50">
          W_f = μ m g s = <span className="text-ink">{fmt(s.rv.Wf, 0)} J</span>
        </div>
        <div className="mt-1 font-mono text-[0.625rem] text-white/50"><span className="text-ink">W/S</span> drive, <span className="text-ink">A/D</span> steer</div>
      </div>
    </>
  )
}

function MiniMap({ s, n, rover, ice }: { s: Snap; n: N; rover: boolean; ice: [number, number][] }) {
  const { x } = useModel()
  const a = analyse(n, x)
  const E = 250
  const S = useMemo(() => (matchMedia("(max-width: 639px)").matches ? 96 : 150), [])
  // the world has no edge, so the map follows the player
  const ox = rover ? s.rv.x : s.px
  const oz = rover ? s.rv.z : s.pz
  const px = (v: number) => ((v - ox + E) / (2 * E)) * S
  const pz = (v: number) => ((v - oz + E) / (2 * E)) * S
  const sc = S / (2 * E)
  const ring = (r: number) => r * sc
  return (
    <div className="pointer-events-none absolute right-3 bottom-3 rounded-xl border border-white/10 bg-black/45 p-2 backdrop-blur-md max-sm:top-14 max-sm:bottom-auto max-sm:p-1.5">
      <svg width={S} height={S} aria-label="Mini map" className="rounded-lg">
        <defs>
          <clipPath id="mm-clip">
            <rect width={S} height={S} rx="8" />
          </clipPath>
        </defs>
        <g clipPath="url(#mm-clip)">
          <circle cx={px(0)} cy={pz(0)} r={ring(x.R)} fill="rgba(79,209,165,0.15)" stroke="rgba(255,255,255,0.25)" />
          {a.z.unsafe && (
            <>
              <circle cx={px(0)} cy={pz(0)} r={ring((a.z.unsafe[0] + a.z.unsafe[1]) / 2)} fill="none" stroke="rgba(255,79,109,0.4)" strokeWidth={ring(a.z.unsafe[1] - a.z.unsafe[0])} />
            </>
          )}
          {a.sites.filter((q) => q.key !== "aim").map((q) => (
            <circle key={q.key} cx={px(q.rho)} cy={pz(0)} r={ring(x.rL) + 1} fill="none" stroke={q.reachable ? "#7cf0c4" : "#ff4f6d"} />
          ))}
          <circle cx={px(x.rho0)} cy={pz(0)} r="2" fill="#fff" />
          {rover && ice.map(([ix, iz], i) => !s.rv.got[i] && <circle key={i} cx={px(ix)} cy={pz(iz)} r="2" fill="#59d8ff" />)}
          <circle cx={S / 2} cy={S / 2} r="3.5" fill={rover ? "#8b7cff" : "#ff6b35"} stroke="#000" />
        </g>
      </svg>
      <div className="mt-1 text-center font-mono text-[0.5625rem] text-white/50">±{E} m, {CLASS[n]}</div>
    </div>
  )
}

function TouchPad({ keys, rover }: { keys: React.RefObject<Set<string>>; rover: boolean }) {
  const hold = (code: string) => ({
    onPointerDown: (e: React.PointerEvent) => {
      e.stopPropagation()
      keys.current.add(code)
    },
    onPointerUp: () => keys.current.delete(code),
    onPointerLeave: () => keys.current.delete(code),
    onPointerCancel: () => keys.current.delete(code),
  })
  const B = "grid size-14 touch-manipulation place-items-center rounded-xl border border-white/15 bg-black/45 text-lg text-ink backdrop-blur active:bg-white/25"
  return (
    <div className="absolute inset-x-3 bottom-4 flex items-end justify-between [-webkit-touch-callout:none] sm:bottom-3 sm:left-auto sm:w-auto sm:gap-6">
      <div className="grid grid-cols-3 gap-1.5">
        <span />
        <button className={B} {...hold("KeyW")}>▲</button>
        <span />
        <button className={B} {...hold("KeyA")}>◀</button>
        <button className={B} {...hold("KeyS")}>▼</button>
        <button className={B} {...hold("KeyD")}>▶</button>
      </div>
      {!rover && (
        <button {...hold("Assist")} className="grid size-16 place-items-center rounded-full border border-teal/60 bg-teal/15 font-mono text-[0.6875rem] text-teal backdrop-blur active:bg-teal/30">
          AUTO
        </button>
      )}
      {!rover && (
        <button {...hold("Thrust")} className="grid size-20 place-items-center rounded-full border border-amber/60 bg-amber/20 font-mono text-xs text-amber backdrop-blur active:bg-amber/40">
          BURN
        </button>
      )}
    </div>
  )
}
