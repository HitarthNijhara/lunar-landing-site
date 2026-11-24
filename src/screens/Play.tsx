import { MissionGame } from "../game/Game"
import { A_MAX, LEG_TOL, LIM, ROVER } from "../game/sim"
import { useModel } from "../state"

export function Play() {
  const { x } = useModel()
  const rules: [string, string, string][] = [
    ["Gravity", `y″ = −g, g = ${x.g} m/s²`, "Let go of the engine and you free-fall like the report's 6.03 s, 29.8 m/s case."],
    ["Thrust tilt", `tan ψ = p / a_y, ψ ≤ ${x.tiltDeg}°`, "The stick tilts the thrust; it stops at the report's tilt limit, which is what caps diversion."],
    ["Fuel", "dm/dt = −(a/c) m", `Every burn spends mass by the rocket equation, c = ${x.c} m/s. Budget ${x.fuelKg} kg, full thrust ${A_MAX} m/s².`],
    ["Landing test", `|∇h| ≤ tan ${x.slopeDeg}° on the whole r_L circle`, `The ring under the lander runs this test live (the game allows ${LEG_TOL}° of leg give). Also sink ≤ ${LIM.vSink} m/s, side ≤ ${LIM.vSide} m/s.`],
    ["Rover", `W_f = μ m g s, slope ≤ ${x.roverDeg}°`, `Battery ${ROVER.battery} J of friction work. Past ${x.roverDeg}° the wheels lose grip.`],
  ]
  return (
    <div className="animate-[fade-in_300ms_var(--ease-out)]">
      <div className="mb-4 flex flex-wrap items-baseline justify-between gap-x-6 gap-y-1">
        <h1 className="font-display text-[1.68rem] leading-none sm:text-[1.8rem]">Fly the mission</h1>
      </div>
      <MissionGame />
      <section className="mt-10 grid gap-px overflow-hidden rounded-card border border-line bg-line sm:grid-cols-2 lg:grid-cols-5">
        {rules.map(([k, f, d]) => (
          <div key={k} className="bg-panel p-4">
            <div className="text-[0.8125rem] text-dim">{k}</div>
            <div className="mt-2 font-mono text-[0.8125rem] text-accent">{f}</div>
            <p className="mt-2 text-xs leading-relaxed text-dim">{d}</p>
          </div>
        ))}
      </section>
      <p className="mt-3 text-xs text-faint">
        Vehicles are drawn at true size. The rover is time-lapsed (the real one crawls at centimetres per second), and its
        slope pull is exaggerated ×{ROVER.gscale} so hills feel like hills.
      </p>
    </div>
  )
}
