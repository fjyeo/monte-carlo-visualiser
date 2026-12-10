/**
 * SimulationResults.tsx — Numerical progress and results for one simulation.
 */

import { METHOD_LABELS, type SimulationChunk, type SimulationMethod } from '../types/simulation'

interface SimulationResultsProps {
  /** Method used for the current run, independent of edits to the form. */
  method: SimulationMethod
  /** Most recent progress chunk received from the backend. */
  latestChunk: SimulationChunk | null
  /** Number of samples requested for the current run. */
  requestedSamples: number | null
  /** True while the SSE response is still being consumed. */
  isRunning: boolean
  /** Error reported by the simulation hook, if one occurred. */
  error: string | null
}

/** Format a statistic consistently to six decimal places. */
function formatStatistic(value: number): string {
  return value.toFixed(6)
}

/** Display the latest numerical values received from the simulation stream. */
export default function SimulationResults({
  method,
  latestChunk,
  requestedSamples,
  isRunning,
  error,
}: SimulationResultsProps) {
  const progress =
    latestChunk !== null && requestedSamples !== null
      ? Math.min(100, Math.round((latestChunk.sample_number / requestedSamples) * 100))
      : 0

  return (
    <section
      className="rounded-2xl border border-ui-border bg-ui-surface p-6 shadow-sm"
      aria-live="polite"
    >
      <h2 className="text-xl font-semibold text-ui-text">
        {METHOD_LABELS[method]} results
      </h2>
      <p className="mt-1 text-sm text-ui-muted">
        The integral estimate updates as sample batches arrive from the backend.
      </p>

      {error !== null ? (
        <div
          className="mt-6 rounded-lg border border-ui-error bg-ui-subtle p-4 text-ui-error"
          role="alert"
        >
          <p className="font-semibold">Simulation error</p>
          <p className="mt-1 text-sm">{error}</p>
        </div>
      ) : latestChunk === null ? (
        <div className="mt-6 rounded-lg border border-dashed border-ui-border p-8 text-center">
          <p className="font-medium text-ui-text">
            {isRunning ? 'Preparing the simulation…' : 'No simulation results yet'}
          </p>
          <p className="mt-1 text-sm text-ui-muted">
            Enter valid parameters and run the simulation to see numerical output.
          </p>
        </div>
      ) : (
        <div className="mt-6 space-y-6">
          <div>
            <div className="flex items-center justify-between text-sm">
              <span className="font-medium text-ui-text">Progress</span>
              <span className="text-ui-muted">{progress}%</span>
            </div>
            <progress className="mt-2 h-3 w-full accent-ui-action" max="100" value={progress}>
              {progress}%
            </progress>
            <p className="mt-1 text-xs text-ui-muted">
              {latestChunk.sample_number.toLocaleString()} of{' '}
              {requestedSamples?.toLocaleString()} samples processed
            </p>
          </div>

          <dl className="grid gap-4 sm:grid-cols-2">
            <div className="rounded-xl bg-ui-subtle p-4">
              <dt className="text-sm text-ui-muted">
                Running estimate
              </dt>
              <dd className="mt-1 font-mono text-xl font-semibold text-ui-text">
                {formatStatistic(latestChunk.running_estimate)}
              </dd>
            </div>

            <div className="rounded-xl bg-ui-subtle p-4">
              <dt className="text-sm text-ui-muted">
                Sample variance
              </dt>
              <dd className="mt-1 font-mono text-xl font-semibold text-ui-text">
                {formatStatistic(latestChunk.running_variance)}
              </dd>
            </div>

            <div className="rounded-xl bg-ui-subtle p-4">
              <dt className="text-sm text-ui-muted">
                Standard error
              </dt>
              <dd className="mt-1 font-mono text-xl font-semibold text-ui-text">
                {formatStatistic(latestChunk.standard_error)}
              </dd>
            </div>

            <div className="rounded-xl bg-ui-subtle p-4">
              <dt className="text-sm text-ui-muted">
                Approximate 95% confidence interval
              </dt>
              <dd className="mt-1 font-mono text-base font-semibold text-ui-text">
                [{formatStatistic(latestChunk.confidence_interval_lower)},{' '}
                {formatStatistic(latestChunk.confidence_interval_upper)}]
              </dd>
            </div>
          </dl>

          <p className="rounded-lg bg-ui-subtle p-3 text-sm font-medium text-ui-text">
            Status: {latestChunk.complete ? 'Simulation complete' : 'Simulation running'}
          </p>
        </div>
      )}
    </section>
  )
}
