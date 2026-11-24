import { createContext, useContext, useMemo, useState, type ReactNode } from "react"
import { analyse, REPORT, type Inputs, type N } from "./model"

// One shared model so every screen and the sidebar agree: change n or a limit anywhere and the
// whole chain (safe zones → sites → descent → rover) follows.
type Ctx = {
  n: N
  setN: (n: N) => void
  x: Inputs
  set: <K extends keyof Inputs>(k: K, v: Inputs[K]) => void
  reset: () => void
  edited: boolean
  go: (slug: string) => void
}

const C = createContext<Ctx | null>(null)

export function useModel() {
  const v = useContext(C)
  if (!v) throw new Error("useModel outside provider")
  return v
}

export function useAnalysis(n?: N) {
  const { n: cur, x } = useModel()
  const k = n ?? cur
  return useMemo(() => analyse(k, x), [k, x])
}

export function ModelProvider({
  go,
  children,
}: {
  go: (slug: string) => void
  children: ReactNode
}) {
  const [n, setN] = useState<N>(2)
  const [x, setX] = useState<Inputs>(REPORT)
  const edited = (Object.keys(REPORT) as (keyof Inputs)[]).some(
    (k) => REPORT[k] !== x[k],
  )
  const value: Ctx = {
    n,
    setN,
    x,
    set: (k, v) => setX((p) => ({ ...p, [k]: v })),
    reset: () => setX(REPORT),
    edited,
    go,
  }
  return <C.Provider value={value}>{children}</C.Provider>
}
