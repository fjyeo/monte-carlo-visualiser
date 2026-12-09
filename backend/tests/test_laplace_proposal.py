"""Verify the Laplace proposal used by Importance Sampling."""

import json
import math
from statistics import mean, variance

import pytest
from fastapi.testclient import TestClient

from app.simulation.importance_sampling import (
    ImportanceSamplingConfig,
    laplace_density,
    run_importance_sampling,
)
from main import app


LAPLACE_CONFIG = {
    "n_samples": 20_000,
    "distribution": "laplace",
    "integrand": "x_squared",
    "lower_bound": -1.0,
    "upper_bound": 2.0,
    "random_seed": 42,
}


@pytest.mark.parametrize("sample", [-1.0, 1.0])
def test_laplace_density_is_symmetric_about_its_location(sample: float) -> None:
    """Equal distances from the location should produce the same density."""
    assert laplace_density(sample, location=0.0, scale=1.0) == pytest.approx(
        math.exp(-1) / 2
    )


def test_laplace_draws_match_expected_centre_and_tails() -> None:
    """Each tail beyond one scale from the centre has probability e⁻¹ / 2."""
    chunks = run_importance_sampling(ImportanceSamplingConfig(**LAPLACE_CONFIG))
    samples = [sample for chunk in chunks for sample in chunk["samples"]]
    expected_tail_fraction = math.exp(-1) / 2

    assert mean(samples) == pytest.approx(0.5, abs=0.06)
    assert sum(sample < -1 for sample in samples) / len(samples) == pytest.approx(
        expected_tail_fraction, abs=0.015
    )
    assert sum(sample > 2 for sample in samples) / len(samples) == pytest.approx(
        expected_tail_fraction, abs=0.015
    )


def test_laplace_estimate_includes_out_of_bounds_draws_as_zeros() -> None:
    """Recompute the estimate and its standard error from all streamed draws."""
    chunks = list(run_importance_sampling(ImportanceSamplingConfig(**LAPLACE_CONFIG)))
    samples = [sample for chunk in chunks for sample in chunk["samples"]]
    assert len(samples) == LAPLACE_CONFIG["n_samples"]
    assert any(not -1 <= sample <= 2 for sample in samples)

    contributions = [
        sample ** 2 * 3 * math.exp(abs(sample - 0.5) / 1.5)
        if -1 <= sample <= 2 else 0.0
        for sample in samples
    ]
    final_chunk = chunks[-1]
    assert final_chunk["running_estimate"] == pytest.approx(mean(contributions))
    assert final_chunk["running_estimate"] == pytest.approx(3.0, abs=0.15)
    assert final_chunk["standard_error"] == pytest.approx(
        math.sqrt(variance(contributions) / len(samples))
    )


def test_importance_sampling_endpoint_accepts_laplace() -> None:
    """A Laplace request should finish with the existing result fields."""
    client = TestClient(app)
    response = client.post(
        "/simulate/importance-sampling", json=LAPLACE_CONFIG | {"n_samples": 100}
    )

    assert response.status_code == 200
    assert response.headers["content-type"].startswith("text/event-stream")
    result = json.loads(response.text.removeprefix("data: "))
    assert result["sample_number"] == 100
    assert result["complete"] is True
    assert len(result["samples"]) == 100
    assert result["standard_error"] > 0
