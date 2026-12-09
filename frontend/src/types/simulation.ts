/**
 * simulation.ts — Shared TypeScript types for the Monte Carlo simulation.
 *
 * These interfaces mirror the Pydantic models in the Python backend so that
 * the frontend and backend always agree on the shape of request/response data.
 * Any change to the backend models should be reflected here.
 */

/** Mathematical functions currently available for integration. */
export type IntegrandName = 'x' | 'x_squared' | 'sin_x'

/** Simulation methods and their matching API route names. */
export type SimulationMethod = 'standard-mc' | 'importance-sampling'

/** Distributions available for drawing samples. */
export type SamplingDistribution = 'uniform' | 'normal' | 'laplace'

export const METHOD_LABELS: Record<SimulationMethod, string> = {
  'standard-mc': 'Standard Monte Carlo',
  'importance-sampling': 'Importance Sampling',
}

/**
 * Parameters sent to the backend to configure a simulation run.
 *
 * The method selects the API route; the remaining fields form the request body.
 */
export interface SimulationConfig {
  method: SimulationMethod

  /** Total number of random samples to draw. */
  n_samples: number

  /** The sampling distribution; Standard Monte Carlo uses Uniform only. */
  distribution: SamplingDistribution

  /** Normal proposal settings, omitted for other distributions. */
  proposal_mean?: number
  proposal_std_dev?: number

  /** Preset mathematical function evaluated at every random sample. */
  integrand: IntegrandName

  /** Lower bound of the sampling interval. */
  lower_bound: number

  /** Upper bound of the sampling interval. */
  upper_bound: number

  /**
   * Optional seed for the random number generator.
   * Providing a seed makes the simulation reproducible.
   * Omit (or pass undefined) for a different sequence each run.
   */
  random_seed?: number
}

/**
 * One progress snapshot yielded by the backend simulation generator.
 *
 * The backend streams these as SSE events every 100 samples.
 * The final event always has `complete: true`.
 */
export interface SimulationChunk {
  /** Index of the last sample included in this snapshot (1-based). */
  sample_number: number

  /** Running estimate of the selected definite integral. */
  running_estimate: number

  /**
   * Unbiased sample variance of the contributions to the running estimate.
   */
  running_variance: number

  /** Estimated standard deviation of the running integral estimate. */
  standard_error: number

  /** Lower limit of the approximate 95% confidence interval. */
  confidence_interval_lower: number

  /** Upper limit of the approximate 95% confidence interval. */
  confidence_interval_upper: number

  /** The raw sample values generated in this chunk window. */
  samples: number[]

  /**
   * Present and true only on the final event, indicating the simulation
   * has finished and the stream is about to close.
   */
  complete?: boolean
}
