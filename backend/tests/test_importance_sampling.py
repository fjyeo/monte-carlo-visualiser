"""Verify the weighting, proposal validation and streamed results."""

import json
import math
from statistics import mean, variance

import pytest
from fastapi.testclient import TestClient

from app.simulation.importance_sampling import (
    ImportanceSamplingConfig,
    normal_density,
    run_importance_sampling,
    weighted_contribution,
)
from app.simulation.standard_mc import SimulationConfig, run_standard_mc
from main import app


CONFIG = {
    "n_samples": 10_000,
    "distribution": "normal",
    "integrand": "x_squared",
    "lower_bound": 0.0,
    "upper_bound": 1.0,
    "random_seed": 42,
    "proposal_mean": 0.5,
    "proposal_std_dev": 0.5,
}


def test_normal_density_at_mean() -> None:
    """The standard Normal density at its mean is 1 / sqrt(2π)."""
    assert normal_density(0.0, 0.0, 1.0) == pytest.approx(1 / math.sqrt(2 * math.pi))


def test_small_positive_density_is_not_clipped() -> None:
    """A small, representable tail density should still give a finite weight."""
    density = normal_density(1.0, 0.0, 0.1)
    assert 0 < density < 1e-20
    assert weighted_contribution(1.0, density) == pytest.approx(1 / density)


def test_zero_density_is_rejected() -> None:
    """Do not divide by zero or silently omit a weighted draw."""
    with pytest.raises(ValueError, match="Proposal density"):
        weighted_contribution(1.0, 0.0)


def test_uniform_proposal_agrees_with_standard_monte_carlo() -> None:
    """A uniform proposal should reproduce the same draws and estimates."""
    config = CONFIG | {"distribution": "uniform", "upper_bound": 2.5, "n_samples": 1000}
    standard = list(run_standard_mc(SimulationConfig(**config)))
    importance = list(run_importance_sampling(ImportanceSamplingConfig(**config)))

    for standard_chunk, importance_chunk in zip(standard, importance, strict=True):
        assert importance_chunk["samples"] == standard_chunk["samples"]
        assert importance_chunk["running_estimate"] == pytest.approx(
            standard_chunk["running_estimate"]
        )
        assert importance_chunk["standard_error"] == pytest.approx(
            standard_chunk["standard_error"]
        )


def test_normal_proposal_counts_draws_outside_the_bounds() -> None:
    """Recover the estimate and diagnostics from all returned coordinates."""
    chunks = list(run_importance_sampling(ImportanceSamplingConfig(**CONFIG)))
    samples = [sample for chunk in chunks for sample in chunk["samples"]]
    assert len(samples) == 10_000
    assert any(not 0 <= sample <= 1 for sample in samples)
    contributions = [
        sample ** 2 * math.sqrt(2 * math.pi) * 0.5 * math.exp(2 * (sample - 0.5) ** 2)
        if 0 <= sample <= 1 else 0.0
        for sample in samples
    ]
    result = chunks[-1]
    assert result["running_estimate"] == pytest.approx(mean(contributions))
    assert result["running_estimate"] == pytest.approx(1 / 3, abs=0.015)
    assert result["standard_error"] == pytest.approx(
        math.sqrt(variance(contributions) / len(samples))
    )


def test_importance_sampling_endpoint_streams_a_partial_final_batch() -> None:
    """The new route returns the shared SSE format through to completion."""
    response = TestClient(app).post("/simulate/importance-sampling", json=CONFIG | {"n_samples": 125})
    assert response.status_code == 200
    assert response.headers["content-type"].startswith("text/event-stream")
    events = [json.loads(line.removeprefix("data: ")) for line in response.text.splitlines() if line]
    assert [event["sample_number"] for event in events] == [100, 125]
    assert events[0]["complete"] is False
    assert events[-1]["complete"] is True
    assert len(events[-1]["samples"]) == 25
    assert events[-1]["confidence_interval_lower"] < events[-1]["confidence_interval_upper"]


@pytest.mark.parametrize("changes", [{"proposal_std_dev": 0}, {"distribution": "exponential"}])
def test_importance_sampling_endpoint_rejects_invalid_proposals(changes: dict) -> None:
    """Invalid proposal settings should fail request validation."""
    response = TestClient(app).post("/simulate/importance-sampling", json=CONFIG | changes)
    assert response.status_code == 422
