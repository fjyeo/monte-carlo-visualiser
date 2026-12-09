"""Estimate a definite integral by weighting draws from a proposal density."""

import math
from typing import Generator, Literal

import numpy as np
from pydantic import Field

from app.simulation.standard_mc import (
    IntegralConfig,
    evaluate_integrand,
    stream_contributions,
)


class ImportanceSamplingConfig(IntegralConfig):
    """Choose a proposal; the mean and standard deviation apply only to Normal."""

    distribution: Literal["uniform", "normal", "laplace"]
    proposal_mean: float = Field(default=0.5, allow_inf_nan=False)
    proposal_std_dev: float = Field(default=0.5, gt=0, allow_inf_nan=False)


def normal_density(sample: float, mean: float, std_dev: float) -> float:
    """Return the Normal probability density at the sampled coordinate."""
    z = (sample - mean) / std_dev
    return math.exp(-0.5 * z * z) / math.sqrt(2 * math.pi) / std_dev


def laplace_density(sample: float, location: float, scale: float) -> float:
    """Return the Laplace probability density at the sampled coordinate."""
    distance = abs(sample - location)
    return math.exp(-distance / scale) / scale / 2


def weighted_contribution(function_value: float, density: float) -> float:
    """Divide by the proposal density, rejecting unrepresentable weights."""
    if not math.isfinite(density) or density <= 0:
        raise ValueError("Proposal density is outside the numeric range. Adjust the proposal.")

    contribution = function_value / density
    if not math.isfinite(contribution):
        raise ValueError("Importance weight is too large. Adjust the proposal.")
    return contribution


def run_importance_sampling(config: ImportanceSamplingConfig) -> Generator[dict, None, None]:
    """Average weighted contributions, including zeros for draws outside the interval."""
    rng = np.random.default_rng(config.random_seed)
    lower = config.lower_bound
    upper = config.upper_bound
    # Centre the Laplace proposal on the interval and use its half-width as scale.
    laplace_location = lower / 2 + upper / 2
    laplace_scale = upper / 2 - lower / 2
    if config.distribution == "laplace" and laplace_scale <= 0:
        raise ValueError("The integration interval is too narrow for a Laplace proposal.")

    def draw_contribution() -> tuple[float, float]:
        """Draw from the configured proposal and return its contribution to the integral."""
        if config.distribution == "uniform":
            sample = float(rng.uniform(lower, upper))
            density = 1 / (upper - lower)
        else:
            if config.distribution == "normal":
                location = config.proposal_mean
                scale = config.proposal_std_dev
                sample = float(rng.normal(location, scale))
                proposal_density = normal_density
            else:
                location = laplace_location
                scale = laplace_scale
                sample = float(rng.laplace(location, scale))
                proposal_density = laplace_density

            if not lower <= sample <= upper:
                # The integrand is zero outside the interval, but the draw still counts.
                return sample, 0.0
            density = proposal_density(sample, location, scale)

        function_value = evaluate_integrand(sample, config.integrand)
        return sample, weighted_contribution(function_value, density)

    yield from stream_contributions(config.n_samples, draw_contribution)
