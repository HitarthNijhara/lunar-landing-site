import { LineChart, type Marker, type Series } from "../components/charts"
import { Badge, Formula, Heading, PageHeader, Panel, Slider } from "../components/ui"
import { RadialBands, SlideTag } from "../components/viz"
import { CLASS, N_COLOR, NS, REPORT, analyse, divert, fmt, sites } from "../model"
import { useModel } from "../state"

export function Sites() {
  const { x, set, n } = useModel()
  const all = NS.map((k) => analyse(k, x))
  const lim = all[0].lim
  const Ds = Array.from({ length: 121 }, (_, i) => i * 1.2)
  const pts = (f: (D: number) => number): Series["points"] => Ds.map((D) => [D, f(D)])
  const markers = (val: "psi" | "fuel"): Marker[] =>
    all.flatMap((a) =>
      a.sites
        .filter((s) => s.key !== "aim")
        .map((s) => ({
          x: s.D,
          y: s[val],
          color: N_COLOR[a.n],
          hollow: !s.reachable,
          label: a.n === 2 ? (s.key === "floor" ? "A" : "B") : undefined,
        })),
    )

  // Report Fig. 7 (right): diversion to the floor site against the slope limit.
  const limits = Array.from({ length: 101 }, (_, i) => 5 + i * 0.1)
  const floorD: Series[] = NS.map((k) => ({
    id: `f${k}`,
    color: N_COLOR[k],
    width: k === n ? 2.5 : 1.5,
    points: limits.map((L) => {
      const f = sites(k, { ...x, slopeDeg: L }).find((s) => s.key === "floor" || s.key === "aim")
      return f ? [L, f.D] : null
    }),
  }))

  const A = all[1].sites.find((s) => s.key === "floor")
  const B = all[1].sites.find((s) => s.key === "wall")

  return (
    <div className="animate-[fade-in_300ms_var(--ease-out)]">
      <PageHeader
        title="Smoother rim, smaller floor"
        lede={
          <>
            Put the three crater models side by side with the same aim point and the same vehicle.
            The lander can only move sideways so far before its thrust tilts past {x.tiltDeg}°, and
            that window decides which sites exist.
          </>
        }
      >
        <span />
      </PageHeader>

      <div className="grid gap-6 lg:grid-cols-12">
        <Panel className="lg:col-span-8" title="Safe ground, allowed centres and diversion" meta="report Fig. 4">
          <div className="pt-2">
            <RadialBands x={x} highlight={n} />
          </div>
        </Panel>
        <Panel className="lg:col-span-4" title="Try other limits">
          <div className="space-y-4">
            <Slider label="Landing slope limit" value={x.slopeDeg} min={5} max={20} step={0.5} onChange={(v) => set("slopeDeg", v)} format={(v) => `${v}°`} hint={`Report ${REPORT.slopeDeg}°. Near 11° the C² floor comes back into reach.`} />
            <Slider label="Thrust tilt limit" value={x.tiltDeg} min={10} max={45} step={0.5} onChange={(v) => set("tiltDeg", v)} format={(v) => `${v}°`} hint={`Report ${REPORT.tiltDeg}°`} />
            <Slider label="Fuel budget" value={x.fuelKg} min={20} max={60} step={1} onChange={(v) => set("fuelKg", v)} format={(v) => `${v} kg`} hint={`Report ${REPORT.fuelKg} kg`} />
          </div>
          <div className="mt-5 grid grid-cols-2 gap-px overflow-hidden rounded-lg border border-line bg-line">
            <div className={`bg-panel p-3 ${lim.binding === "tilt" ? "" : "opacity-60"}`}>
              <div className="text-xs text-dim">Tilt ≤ {x.tiltDeg}°</div>
              <div className="tnum font-mono text-xl">{fmt(lim.tilt)} m</div>
              {lim.binding === "tilt" && <Badge tone="caution">binding</Badge>}
            </div>
            <div className={`bg-panel p-3 ${lim.binding === "fuel" ? "" : "opacity-60"}`}>
              <div className="text-xs text-dim">Fuel ≤ {x.fuelKg} kg</div>
              <div className="tnum font-mono text-xl">{fmt(lim.fuel)} m</div>
              {lim.binding === "fuel" ? <Badge tone="caution">binding</Badge> : <span className="text-xs text-dim">not limiting</span>}
            </div>
          </div>
        </Panel>
      </div>

      <section className="mt-12">
        <Heading aside={<SlideTag>Slide 22</SlideTag>}>Candidate sites for each model</Heading>
        <Panel flush>
          <div className="overflow-x-auto">
            <table className="w-full min-w-[36rem] text-[0.8125rem]">
              <thead className="text-left text-xs text-dim">
                <tr className="border-b border-line">
                  {["Model", "Site", "Centre ρ", "D", "Tilt ψ", "Fuel", "Reachable?"].map((h, i) => (
                    <th key={h} className={`px-4 py-2.5 font-normal ${i > 1 ? "text-right" : ""}`}>{h}</th>
                  ))}
                </tr>
              </thead>
              <tbody className="tnum font-mono">
                {all.flatMap((a) =>
                  a.sites.map((s) => (
                    <tr key={a.n + s.key} className={`border-b border-line last:border-0 ${a.n === n ? "bg-raised/60" : ""}`}>
                      <td className="px-4 py-2.5 font-sans">
                        <span className="mr-2 inline-block size-2 rounded-full" style={{ background: N_COLOR[a.n] }} />
                        n = {a.n} ({CLASS[a.n]})
                      </td>
                      <td className="px-4 py-2.5 font-sans">{s.label}{a.n === 2 && s.key !== "aim" ? (s.key === "floor" ? " (A)" : " (B)") : ""}</td>
                      <td className="px-4 py-2.5 text-right">{fmt(s.rho)} m</td>
                      <td className="px-4 py-2.5 text-right">{fmt(s.D)} m</td>
                      <td className={`px-4 py-2.5 text-right ${s.tiltOk ? "" : "text-red"}`}>{fmt(s.psi)}°</td>
                      <td className="px-4 py-2.5 text-right">{s.reachable ? `${fmt(s.fuel, 2)} kg` : "–"}</td>
                      <td className="px-4 py-2.5 text-right">
                        <Badge tone={s.reachable ? "safe" : "unsafe"}>{s.reachable ? "yes" : "no"}</Badge>
                      </td>
                    </tr>
                  )),
                )}
              </tbody>
            </table>
          </div>
        </Panel>
      </section>

      <section className="mt-12">
        <Heading aside={<SlideTag>Slide 17</SlideTag>}>Tilt runs out before fuel does</Heading>
        <div className="grid gap-6 lg:grid-cols-2">
          <Panel title="Thrust tilt against diversion">
            <LineChart label="Tilt against diversion" series={[{ id: "psi", color: "var(--color-ink)", points: pts((D) => divert(D, x).psi) }]} x={[0, 144]} y={[0, 45]} xLabel="diversion D (m)" yLabel="ψ (°)" height={220} markers={markers("psi")} refs={[{ axis: "y", value: x.tiltDeg, color: "var(--color-red)", dash: true, label: `limit ${x.tiltDeg}°` }, { axis: "x", value: lim.Dmax, color: "var(--color-blue)", dash: true, label: `D_max ${fmt(lim.Dmax)}` }]} />
          </Panel>
          <Panel title="Fuel against diversion">
            <LineChart label="Fuel against diversion" series={[{ id: "fuel", color: "var(--color-ink)", points: pts((D) => divert(D, x).fuel) }]} x={[0, 144]} y={[20, Math.max(42, x.fuelKg + 4)]} xLabel="diversion D (m)" yLabel="fuel (kg)" height={220} markers={markers("fuel")} refs={[{ axis: "y", value: x.fuelKg, color: "var(--color-red)", dash: true, label: `budget ${x.fuelKg} kg` }]} />
          </Panel>
        </div>
        <Formula className="mt-4">{`p = 4D/T²    tan ψ = p / a_y    ψ ≤ ${x.tiltDeg}°  ⇒  D ≤ a_y tan ${x.tiltDeg}° · T²/4 = ${fmt(lim.tilt)} m`}</Formula>
      </section>

      <section className="mt-12 grid gap-6 lg:grid-cols-12">
        <div className="lg:col-span-7">
          <Heading aside={<SlideTag>report Fig. 7 (right)</SlideTag>}>How sensitive is this to the 10° rule?</Heading>
          <Panel>
            <div className="pt-3">
              <LineChart label="Diversion to the floor site against slope limit" series={floorD} x={[5, 15]} y={[0, 130]} xLabel="slope limit (°)" yLabel="D to floor (m)" height={230} onX={(v) => set("slopeDeg", Math.round(v * 2) / 2)} refs={[{ axis: "y", value: lim.Dmax, color: "var(--color-blue)", dash: true, label: "D_max" }, { axis: "x", value: x.slopeDeg, color: "#fff", label: `${x.slopeDeg}°` }]} />
            </div>
            <p className="mt-2 text-xs text-dim">
              Curves above the blue line are out of reach. Hover to change the slope limit for the
              whole app. The C² floor is only reachable once the limit is relaxed to about 11°.
            </p>
          </Panel>
        </div>
        <div className="lg:col-span-5">
          <Heading aside={<SlideTag>Slide 11</SlideTag>}>Two candidates in the C¹ crater</Heading>
          <div className="space-y-3">
            {[
              { s: A, name: "Site A, crater floor", rule: `ρ ≤ ${fmt(all[1].z.unsafe?.[0] ?? 0)} − ${x.rL}`, note: `rover route ${A ? fmt(A.rover.L) : "–"} m, gentle` },
              { s: B, name: "Site B, upper wall", rule: `ρ ≥ ${fmt(all[1].z.unsafe?.[1] ?? 0)} + ${x.rL}`, note: "rover must cross the steep wall" },
            ].map((c) =>
              c.s ? (
                <div key={c.name} className="spot spot-border rounded-card border border-line bg-panel p-4">
                  <div className="flex items-center justify-between">
                    <div className="font-medium">{c.name}</div>
                    <Badge tone={c.s.reachable ? "safe" : "unsafe"}>{c.s.reachable ? "reachable" : "out of reach"}</Badge>
                  </div>
                  <div className="mt-1 font-mono text-xs text-dim">{c.rule} = {fmt(c.s.rho)} m</div>
                  <div className="tnum mt-3 grid grid-cols-3 gap-2 font-mono text-sm">
                    <div><div className="font-sans text-xs text-dim">D</div>{fmt(c.s.D)} m</div>
                    <div><div className="font-sans text-xs text-dim">tilt</div>{fmt(c.s.psi)}°</div>
                    <div><div className="font-sans text-xs text-dim">fuel</div>{fmt(c.s.fuel, 2)} kg</div>
                  </div>
                  <div className="mt-2 text-xs text-dim">{c.note}</div>
                </div>
              ) : null,
            )}
            <p className="text-[0.8125rem] text-dim">
              Which is better? It depends: the lander favours B, the rover favours A.
            </p>
          </div>
        </div>
      </section>
    </div>
  )
}
