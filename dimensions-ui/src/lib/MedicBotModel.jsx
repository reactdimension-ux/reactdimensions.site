import { Suspense, lazy } from 'react'

// A glossy medic robot with an LED face; see medicbot/MedicBot.jsx for what it does.
// (Thin wrapper: the scene lives in medicbot/MedicBot.jsx.)
const Scene = lazy(() => import('../medicbot/MedicBot.jsx'))

export default function MedicBotModel({ height = 520, style, ...props }) {
  return (
    <div style={{ width: '100%', height, ...style }}>
      <Suspense fallback={null}>
        <Scene {...props} />
      </Suspense>
    </div>
  )
}
