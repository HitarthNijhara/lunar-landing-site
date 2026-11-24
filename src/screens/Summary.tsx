import { ArrowRight } from "../components/icons"
import { Heading, PageHeader, Panel } from "../components/ui"
import { SlideTag } from "../components/viz"
import { analyse, fmt } from "../model"
import { useModel } from "../state"

// Slide → screen map so the app can run alongside the deck during the talk.
const GUIDE: { s: string; t: string; who: string; slug: string }[] = [
  { s: "1", t: "Title", who: "Kanishka", slug: "overview" },
  { s: "2", t: "Why is landing on the Moon hard?", who: "Kanishka", slug: "overview" },
  { s: "3", t: "Our question and six steps", who: "Kanishka", slug: "overview" },
  { s: "4–5", t: "Modelling the crater", who: "Kanishka", slug: "crater" },
  { s: "6", t: "C⁰, C¹, C²: how smooth is the rim?", who: "Kanishka", slug: "crater" },
  { s: "7", t: "Where is the ground safe?", who: "Kanishka", slug: "slope" },
  { s: "8", t: "Does the whole landing footprint fit?", who: "Jahanvi", slug: "slope" },
  { s: "9", t: "Curvature check", who: "Jahanvi", slug: "slope" },
  { s: "10", t: "Key result: smoother rim, smaller floor", who: "Jahanvi", slug: "sites" },
  { s: "11", t: "Two candidate sites (C¹)", who: "Jahanvi", slug: "sites" },
  { s: "12", t: "Integrals measure the costs", who: "Hansika", slug: "integrals" },
  { s: "13–14", t: "Free fall vs braking", who: "Hansika", slug: "descent" },
  { s: "15–16", t: "Sideways diversion and fuel", who: "Hansika", slug: "descent" },
  { s: "17", t: "Can the lander reach the sites?", who: "Hansika", slug: "sites" },
  { s: "18", t: "Site A or Site B?", who: "Hitarth", slug: "decision" },
  { s: "19", t: "How does the lander move sideways?", who: "Hitarth", slug: "descent" },
  { s: "20–21", t: "Which site can the rover leave?", who: "Hitarth", slug: "decision" },
  { s: "22", t: "Main finding: smoothness decides", who: "Hitarth", slug: "decision" },
  { s: "23", t: "Checking with Euler's method", who: "Jyothiradhitya", slug: "descent" },
  { s: "24", t: "Assumptions and limitations", who: "Jyothiradhitya", slug: "summary" },
  { s: "25", t: "Key takeaways", who: "Jyothiradhitya", slug: "summary" },
]

export function Summary() {
  const { x, go } = useModel()
  const a2 = analyse(2, x)
  const a3 = analyse(3, x)
  const A = a2.sites.find((s) => s.key === "floor")
  const f3 = a3.sites.find((s) => s.key === "floor")
  return (
    <div className="animate-[fade-in_300ms_var(--ease-out)]">
      <PageHeader
        title="Takeaways, assumptions and limits"
        lede="What the numbers say, what we assumed to get them, and where the model stops being trustworthy."
      >
        <span />
      </PageHeader>

      <section>
        <Heading aside={<SlideTag>Slide 25</SlideTag>}>Key takeaways</Heading>
        <div className="grid gap-3 md:grid-cols-3">
          <Card k="Smoothness matters" go={() => go("sites")}>
            C⁰ and C¹ allow floor landings. C² shrinks the safe floor to ρ ≤{" "}
            {fmt(a3.z.unsafe?.[0] ?? 0)} m, so the floor needs {f3 ? fmt(f3.D) : "–"} m of diversion,
            past the {fmt(a2.lim.Dmax)} m reach.
          </Card>
          <Card k="Best site (C¹)" go={() => go("decision")}>
            Site A on the floor: {A ? fmt(A.fuel, 2) : "–"} kg of fuel, {A ? fmt(A.psi) : "–"}° tilt,
            and a rover route that stays at {A ? fmt(A.rover.maxDeg) : "–"}°.
          </Card>
          <Card k="Numbers agree" go={() => go("descent")}>
            Euler's method converges to the exact solution as the step shrinks (error = ½w₀Δt), and
            gives fuel within 0.3%.
          </Card>
        </div>
        <p className="mt-4 text-[0.9375rem]">
          Safe landing needs more than a slope check: smoothness and vehicle limits decide.
        </p>
      </section>

      <section className="mt-12 grid gap-6 md:grid-cols-2">
        <Panel title="Assumptions">
          <ul className="list-disc space-y-1.5 pl-5 text-[0.875rem] text-dim marker:text-faint">
            <li>Round, radially symmetric crater in a flat plain</li>
            <li>Fixed limits: {x.slopeDeg}° landing, {x.tiltDeg}° tilt, {x.roverDeg}° rover, {x.rL} m footprint</li>
            <li>Constant lunar gravity, no atmosphere</li>
            <li>Simple bang-bang sideways profile, T = 15 s</li>
            <li>Rover drives a straight radial line, μ = {x.mu}</li>
            <li>Lander 1500 kg, exhaust speed 2943 m/s, 40 kg fuel for this phase</li>
          </ul>
        </Panel>
        <Panel title="Limitations">
          <ul className="list-disc space-y-1.5 pl-5 text-[0.875rem] text-dim marker:text-faint">
            <li>An idealised function, not real lunar elevation data</li>
            <li>No rocks, boulders or loose soil</li>
            <li>Safety judged mainly by slope</li>
            <li>Trajectory is not optimised; no navigation or thrust errors</li>
            <li>Euler's method adds a small, step-dependent error</li>
          </ul>
          <p className="mt-3 text-xs text-faint">
            Next: real lunar elevation data, a full 3D surface, optimised trajectories and
            obstacle-aware rover routes.
          </p>
        </Panel>
      </section>

      <section className="mt-12">
        <Heading aside="click a row to open its screen">Presenter guide: slide → screen</Heading>
        <Panel flush>
          <ol className="divide-y divide-line">
            {GUIDE.map((g) => (
              <li key={g.s}>
                <button
                  onClick={() => go(g.slug)}
                  className="group flex w-full items-center gap-4 px-4 py-2.5 text-left text-[0.8125rem] transition-colors hover:bg-raised"
                >
                  <span className="w-12 shrink-0 font-mono text-xs text-dim">{g.s}</span>
                  <span className="flex-1">{g.t}</span>
                  {g.who && <span className="hidden text-xs text-faint sm:inline">{g.who}</span>}
                  <span className="w-20 text-right font-mono text-xs text-accent">#{g.slug}</span>
                  <ArrowRight width={12} height={12} className="text-faint transition-transform group-hover:translate-x-0.5" />
                </button>
              </li>
            ))}
          </ol>
        </Panel>
      </section>

      <section className="mt-12">
        <Heading>Group 45</Heading>
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {[
            ["Hansika Mehra", "Mathematical analysis"],
            ["Kanishka", "Computational work"],
            ["Jahanvi Goyal", "Mathematical modelling"],
            ["Hitarth Nijhara", "Visualisation"],
            ["Jyothiradhitya Yadav Narala", "Documentation"],
          ].map(([n, r]) => (
            <div key={n} className="spot spot-border rounded-card border border-line bg-panel px-4 py-3">
              <div className="text-[0.875rem] font-medium">{n}</div>
              <div className="text-xs text-dim">{r}</div>
            </div>
          ))}
        </div>
        <p className="mt-3 text-xs text-faint">Instructor Dr. Suresh Kumar, FM116 Advanced Calculus, Monsoon 2026</p>
      </section>
    </div>
  )
}

function Card({ k, children, go }: { k: string; children: React.ReactNode; go: () => void }) {
  return (
    <button onClick={go} className="group spot spot-border rounded-card border border-line bg-panel p-4 text-left transition-colors hover:border-accent/50">
      <div className="flex items-center justify-between">
        <span className="font-medium">{k}</span>
        <ArrowRight width={14} height={14} className="text-faint transition-transform group-hover:translate-x-0.5" />
      </div>
      <p className="mt-2 text-[0.8125rem] leading-relaxed text-dim">{children}</p>
    </button>
  )
}
