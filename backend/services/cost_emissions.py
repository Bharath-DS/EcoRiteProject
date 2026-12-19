from dataclasses import dataclass

DEFAULT_FUEL_PRICES = {
    "diesel": 1.65,
    "petrol": 1.75,
}

DEFAULT_EMISSION_FACTORS_KG_PER_L = {
    "diesel": 2.68,
    "petrol": 2.31,
}


@dataclass(frozen=True)
class CostEmissionsResult:
    """Estimated monetary cost and CO2 emissions for predicted fuel usage."""

    fuel_liters: float
    fuel_cost: float
    co2_kg: float


class CostEmissionsCalculator:
    """Computes fuel cost and CO2 emissions from predicted fuel volume and fuel type."""

    def __init__(
        self,
        fuel_prices: dict[str, float] | None = None,
        emission_factors: dict[str, float] | None = None,
    ) -> None:
        """Initialize per-liter pricing and CO2 emission factor tables."""
        self.fuel_prices = fuel_prices or DEFAULT_FUEL_PRICES
        self.emission_factors = emission_factors or DEFAULT_EMISSION_FACTORS_KG_PER_L

    def calculate(self, fuel_liters: float, fuel_type: str) -> CostEmissionsResult:
        """Convert fuel liters and fuel type into fuel cost and CO2 emissions (kg)."""
        key = fuel_type.lower()
        price = self.fuel_prices.get(key, DEFAULT_FUEL_PRICES["diesel"])
        factor = self.emission_factors.get(key, DEFAULT_EMISSION_FACTORS_KG_PER_L["diesel"])
        fuel = max(0.0, float(fuel_liters))
        return CostEmissionsResult(
            fuel_liters=fuel,
            fuel_cost=fuel * price,
            co2_kg=fuel * factor,
        )
