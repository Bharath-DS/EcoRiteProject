from pathlib import Path
from typing import Any, Sequence

import joblib
import pandas as pd

DEFAULT_MODEL_PATH = Path(__file__).resolve().parents[2] / "ml" / "model.pkl"

FEATURE_COLUMNS = [
    "distance_km",
    "cargo_load_kg",
    "curb_weight_kg",
    "avg_speed_kmh",
    "traffic_factor",
    "vehicle_type",
    "fuel_type",
]


class FuelPredictor:
    """Wrapper around the pre-trained fuel regression model artifact."""

    def __init__(self, model_path: Path = DEFAULT_MODEL_PATH) -> None:
        """Store model path and initialize prediction cache."""
        self.model_path = model_path
        self._model: Any = None
        self._cache: dict[tuple, float] = {}

    def load_model(self) -> None:
        """Load the trained scikit-learn / XGBoost pipeline from disk."""
        if not self.model_path.exists():
            raise FileNotFoundError(
                f"Trained fuel model not found at {self.model_path}. Run 'python ml/train.py' first."
            )
        self._model = joblib.load(self.model_path)

    @staticmethod
    def _cache_key(row: dict[str, float | str]) -> tuple:
        return (
            round(float(row["distance_km"]), 3),
            round(float(row["cargo_load_kg"]), 1),
            round(float(row["curb_weight_kg"]), 1),
            round(float(row["avg_speed_kmh"]), 1),
            round(float(row["traffic_factor"]), 2),
            str(row["vehicle_type"]),
            str(row["fuel_type"]),
        )

    def predict_segment_fuel(self, features: dict[str, float | str]) -> float:
        """Predict fuel consumption (liters) for a single vehicle-route segment."""
        return self.predict_batch_fuel([features])[0]

    def predict_batch_fuel(self, feature_rows: Sequence[dict[str, float | str]]) -> list[float]:
        """Predict fuel consumption (liters) for a batch of vehicle-route segments."""
        if not feature_rows:
            return []
        if self._model is None:
            self.load_model()

        results = [0.0] * len(feature_rows)
        missing_indices: list[int] = []
        missing_rows: list[dict[str, float | str]] = []
        missing_keys: list[tuple] = []

        for idx, row in enumerate(feature_rows):
            if float(row["distance_km"]) <= 0.0:
                results[idx] = 0.0
                continue
            key = self._cache_key(row)
            cached = self._cache.get(key)
            if cached is not None:
                results[idx] = cached
            else:
                missing_indices.append(idx)
                missing_rows.append(row)
                missing_keys.append(key)

        if missing_rows:
            df = pd.DataFrame(missing_rows)[FEATURE_COLUMNS]
            preds = self._model.predict(df)
            for idx, key, pred in zip(missing_indices, missing_keys, preds):
                val = max(0.0, float(pred))
                self._cache[key] = val
                results[idx] = val

        return results
