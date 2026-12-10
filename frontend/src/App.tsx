/**
 * App.tsx — Root component for the Monte Carlo Visualiser.
 *
 * Responsibilities:
 *   1. Check whether the backend API is available.
 *   2. Display the simulation controls, numerical results, and convergence plot.
 *
 * The Vite dev-server proxy (vite.config.ts) forwards /api/* to
 * http://localhost:8000
 */

import { useEffect, useState } from 'react'
import axios from 'axios'
import SimulationControls from './components/SimulationControls'
import SimulationResults from './components/SimulationResults'
import { useSimulation } from './hooks/useSimulation'
import type { SimulationConfig, SimulationMethod } from './types/simulation'
import ConvergencePlot from './visualisations/ConvergencePlot'
import UncertaintyPlot from './visualisations/UncertaintyPlot'

// ── Types ────────────────────────────────────────────────────────────────────

/** The JSON shape returned by the backend /health endpoint. */
interface HealthResponse {
  status: string
  message: string
}

/** The three possible states while checking the API. */
type ConnectionStatus = 'checking' | 'connected' | 'disconnected'

/** Calculate the exact definite integral for a supported preset function. */
function calculateAnalyticalValue(config: SimulationConfig): number {
  const lowerBound = config.lower_bound
  const upperBound = config.upper_bound

  switch (config.integrand) {
    case 'x':
      return (upperBound ** 2 - lowerBound ** 2) / 2
    case 'x_squared':
      return (upperBound ** 3 - lowerBound ** 3) / 3
    case 'sin_x':
      return Math.cos(lowerBound) - Math.cos(upperBound)
  }
}

// ── Component ────────────────────────────────────────────────────────────────

/** Coordinate the API health check, simulation controls, and result display. */
export default function App() {
  const [status, setStatus] = useState<ConnectionStatus>('checking')
  const [colourBlindMode, setColourBlindMode] = useState(false)
  const [highContrastMode, setHighContrastMode] = useState(false)
  const [message, setMessage] = useState<string>('')
  const [requestedSamples, setRequestedSamples] = useState<number | null>(null)
  const [method, setMethod] = useState<SimulationMethod>('standard-mc')
  const [analyticalValue, setAnalyticalValue] = useState<number | null>(null)
  const { chunks, isRunning, error, runSimulation } = useSimulation()

  const latestChunk = chunks.length > 0 ? chunks[chunks.length - 1] : null

  /**
   * checkHealth — fires a GET request to the backend health endpoint.
   *
   * Called once on mount.  If the request succeeds and the server returns
   * status === "ok", we mark the connection as live.  Any error (network
   * error, non-2xx response, unexpected shape) marks it as disconnected.
   */
  useEffect(() => {
    const checkHealth = async () => {
      try {
        const response = await axios.get<HealthResponse>('/api/health')
        if (response.data.status === 'ok') {
          setStatus('connected')
          setMessage(response.data.message)
        } else {
          setStatus('disconnected')
          setMessage('Unexpected response from API')
        }
      } catch {
        setStatus('disconnected')
        setMessage('Could not reach the API — is the backend running?')
      }
    }

    checkHealth()
  }, []) // Empty dependency array → runs once on mount only

  /** Record the chart reference values and start a validated simulation run. */
  async function handleRun(config: SimulationConfig): Promise<void> {
    setMethod(config.method)
    setRequestedSamples(config.n_samples)
    setAnalyticalValue(calculateAnalyticalValue(config))
    await runSimulation(config)
  }

  // ── Derived display values ─────────────────────────────────────────────────

  /** Choose the badge colour without relying on it to communicate status. */
  const badgeClasses = (): string => {
    const base = 'inline-flex items-center gap-2 rounded-full px-4 py-2 text-sm font-semibold'
    switch (status) {
      case 'connected':
        return `${base} bg-ui-subtle text-ui-success`
      case 'disconnected':
        return `${base} bg-ui-subtle text-ui-error`
      default:
        return `${base} bg-ui-subtle text-ui-muted`
    }
  }

  /** Return the text label that accompanies the coloured status dot. */
  const statusLabel = (): string => {
    switch (status) {
      case 'connected':    return 'API Connected'
      case 'disconnected': return 'API Disconnected'
      default:             return 'Checking API…'
    }
  }

  // ── Render ──────────────────────────────────────────────────────────────────

  return (
    <main
      className="min-h-screen px-4 py-10 sm:px-8"
      data-colour-blind={colourBlindMode}
      data-high-contrast={highContrastMode}
    >
      <div className="mx-auto max-w-6xl">
        <header className="text-center">
          <h1 className="text-4xl font-bold tracking-tight text-ui-text">
            Monte Carlo Visualiser
          </h1>

          <p className="mt-2 text-base text-ui-muted">
            A-Level Computer Science NEA — interactive simulation explorer
          </p>

          <div className="mt-4">
            <div className={badgeClasses()} role="status">
              <span className="h-2.5 w-2.5 rounded-full bg-current" aria-hidden="true" />
              <span>{statusLabel()}</span>
            </div>
          </div>

          {message && (
            <p className="mt-2 text-sm italic text-ui-muted">{message}</p>
          )}
        </header>

        <fieldset className="mt-6 rounded-xl border border-ui-border bg-ui-surface p-4">
          <legend className="px-2 font-semibold text-ui-text">Accessibility</legend>
          <div className="flex flex-wrap gap-4">
            <label className="inline-flex items-center gap-2">
              <input
                type="checkbox"
                className="size-4 accent-ui-action"
                checked={colourBlindMode}
                onChange={(event) => setColourBlindMode(event.target.checked)}
              />
              Colour-blind mode
            </label>
            <label className="inline-flex items-center gap-2">
              <input
                type="checkbox"
                className="size-4 accent-ui-action"
                checked={highContrastMode}
                onChange={(event) => setHighContrastMode(event.target.checked)}
              />
              High contrast mode
            </label>
          </div>
        </fieldset>

        <div className="mt-10 grid items-start gap-6 lg:grid-cols-2">
          <SimulationControls
            isRunning={isRunning}
            isApiConnected={status === 'connected'}
            onRun={handleRun}
          />
          <SimulationResults
            method={method}
            latestChunk={latestChunk}
            requestedSamples={requestedSamples}
            isRunning={isRunning}
            error={error}
          />
        </div>

        <ConvergencePlot
          chunks={chunks}
          requestedSamples={requestedSamples}
          analyticalValue={analyticalValue}
        />

        <UncertaintyPlot
          chunks={chunks}
          requestedSamples={requestedSamples}
        />
      </div>
    </main>
  )
}
