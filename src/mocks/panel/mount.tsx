import { createRoot } from 'react-dom/client'
import { getMockControl } from '../control'
import { ScenarioPanel } from './scenario-panel'

export function mountScenarioPanel(): void {
  const control = getMockControl()
  if (!control) return
  const host = document.createElement('div')
  document.body.appendChild(host)
  createRoot(host).render(<ScenarioPanel control={control} />)
}
