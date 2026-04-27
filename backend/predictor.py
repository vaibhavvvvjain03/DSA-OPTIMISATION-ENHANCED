"""
predictor.py
============
Pure Python Traffic Congestion Predictor.
Uses only built-in libraries: collections, random, statistics, time.

Import separately — does NOT modify app.py.
"""

import random
import time
from collections import deque
from statistics import mean, stdev


# ── Constants ──────────────────────────────────────────────────────────────────

WINDOW_SIZE = 20  # sliding window depth per edge

# Rush-hour baseline multipliers per hour (index = hour 0-23)
HOURLY_BASELINE = [
    1.1,  # 0  midnight
    1.0,  # 1
    1.0,  # 2
    1.0,  # 3  (low 2-4 am)
    1.1,  # 4
    1.3,  # 5
    1.6,  # 6
    2.1,  # 7
    2.7,  # 8  morning rush
    2.8,  # 9
    2.5,  # 10
    2.0,  # 11
    1.8,  # 12
    1.7,  # 13
    1.6,  # 14
    1.7,  # 15
    1.9,  # 16
    2.6,  # 17 evening rush
    2.8,  # 18
    2.7,  # 19
    2.2,  # 20
    1.8,  # 21
    1.5,  # 22
    1.2,  # 23
]

BANGALORE_EDGES = [
    ("Koramangala", "Indiranagar"),
    ("Koramangala", "HSR Layout"),
    ("Koramangala", "Jayanagar"),
    ("Koramangala", "Electronic City"),
    ("Indiranagar", "MG Road"),
    ("Indiranagar", "Whitefield"),
    ("Indiranagar", "Marathahalli"),
    ("Whitefield", "Marathahalli"),
    ("Whitefield", "Electronic City"),
    ("Electronic City", "HSR Layout"),
    ("Jayanagar", "Banashankari"),
    ("Jayanagar", "HSR Layout"),
    ("Jayanagar", "MG Road"),
    ("MG Road", "Hebbal"),
    ("MG Road", "Rajajinagar"),
    ("MG Road", "Yeshwanthpur"),
    ("HSR Layout", "Marathahalli"),
    ("Hebbal", "Yeshwanthpur"),
    ("Hebbal", "Rajajinagar"),
    ("Yeshwanthpur", "Rajajinagar"),
    ("Yeshwanthpur", "Banashankari"),
    ("Banashankari", "Jayanagar"),
    ("Marathahalli", "Electronic City"),
]


# ── TrafficPredictor class ──────────────────────────────────────────────────────

class TrafficPredictor:
    """
    Predicts traffic congestion for road edges using a sliding-window
    moving average over simulated sensor readings.

    Each edge is identified by a canonical (sorted) tuple of node names.
    """

    def __init__(self, window_size: int = WINDOW_SIZE, seed: int | None = None):
        self._window_size = window_size
        self._windows: dict[tuple, deque] = {}   # edge_key -> deque of floats
        self._timestamps: dict[tuple, list] = {}  # edge_key -> list of timestamps
        if seed is not None:
            random.seed(seed)

    # ── Internal helpers ────────────────────────────────────────────────────────

    def _edge_key(self, from_node: str, to_node: str) -> tuple:
        return tuple(sorted([from_node.strip(), to_node.strip()]))

    def _get_window(self, key: tuple) -> deque:
        if key not in self._windows:
            self._windows[key] = deque(maxlen=self._window_size)
            self._timestamps[key] = []
        return self._windows[key]

    def _hour_factor(self, hour: int | None = None) -> float:
        """Return baseline traffic factor for a given hour (default = current)."""
        if hour is None:
            hour = time.localtime().tm_hour
        return HOURLY_BASELINE[hour % 24]

    def _sample_reading(self, hour: int | None = None) -> float:
        """
        Simulate a traffic sensor reading:
        base * random noise in [0.85, 1.15]
        Clipped to [1.0, 3.0].
        """
        base = self._hour_factor(hour)
        noise = random.uniform(0.85, 1.15)
        return round(max(1.0, min(3.0, base * noise)), 4)

    def _trend(self, window: deque) -> str:
        if len(window) < 4:
            return "STABLE"
        half = len(window) // 2
        first_half  = mean(list(window)[:half])
        second_half = mean(list(window)[half:])
        diff = second_half - first_half
        if diff > 0.15:
            return "INCREASING"
        elif diff < -0.15:
            return "DECREASING"
        return "STABLE"

    def _recommendation(self, factor: float, trend: str) -> str:
        if factor >= 2.3 or (factor >= 2.0 and trend == "INCREASING"):
            return "AVOID"
        if factor >= 1.6 or trend == "INCREASING":
            return "CAUTION"
        return "PROCEED"

    def _best_time_label(self, hour: int) -> str:
        if 5 <= hour < 12:
            return "Morning"
        if 12 <= hour < 17:
            return "Afternoon"
        if 17 <= hour < 21:
            return "Evening"
        return "Night"

    def _confidence(self, window: deque) -> str:
        n = len(window)
        if n >= 15:
            return "High"
        if n >= 7:
            return "Medium"
        return "Low"

    # ── Public API ──────────────────────────────────────────────────────────────

    def record(self, from_node: str, to_node: str,
               factor: float | None = None, hour: int | None = None) -> float:
        """
        Record one traffic reading for an edge.
        If factor is None, a simulated reading is generated.
        Returns the recorded value.
        """
        key = self._edge_key(from_node, to_node)
        window = self._get_window(key)
        value = factor if factor is not None else self._sample_reading(hour)
        window.append(value)
        self._timestamps[key].append(time.time())
        return value

    def predict(self, from_node: str, to_node: str) -> dict:
        """
        Predict traffic for an edge.  Auto-records a new reading first.

        Returns
        -------
        dict with keys:
            current_factor, predicted_next, trend,
            recommendation, best_time_window, confidence
        """
        key = self._edge_key(from_node, to_node)
        # Always record a fresh reading so window grows on every call
        current = self.record(from_node, to_node)
        window  = self._get_window(key)

        # Moving average as predicted_next
        predicted_next = round(mean(window), 4)

        # Weighted prediction: weight recent readings more heavily
        weights = list(range(1, len(window) + 1))
        weighted_sum = sum(v * w for v, w in zip(window, weights))
        weighted_avg = round(weighted_sum / sum(weights), 4)

        trend_str  = self._trend(window)
        rec_str    = self._recommendation(current, trend_str)
        conf_str   = self._confidence(window)

        # Best travel hour = hour with lowest HOURLY_BASELINE
        best_hour  = HOURLY_BASELINE.index(min(HOURLY_BASELINE))   # = 2 (2 am)
        best_label = self._best_time_label(best_hour)

        return {
            "edge":            f"{from_node} → {to_node}",
            "current_factor":  current,
            "predicted_next":  weighted_avg,
            "trend":           trend_str,
            "recommendation":  rec_str,
            "best_time_window": best_label,
            "confidence":      conf_str,
            "window_size":     len(window),
        }

    def heatmap(self) -> list[dict]:
        """
        Return prediction data for every known Bangalore edge.
        Calls predict() on each to populate/update windows.
        """
        results = []
        for (u, v) in BANGALORE_EDGES:
            p = self.predict(u, v)
            results.append(p)
        return results

    def best_time(self, from_node: str, to_node: str) -> dict:
        """
        Return the optimal hour to travel between two nodes.
        Simulates traffic for all 24 hours and finds the minimum.
        """
        hourly = [(h, self._hour_factor(h) * random.uniform(0.9, 1.1))
                  for h in range(24)]
        best_hour, best_factor = min(hourly, key=lambda x: x[1])
        worst_hour, worst_factor = max(hourly, key=lambda x: x[1])
        return {
            "edge":            f"{from_node} → {to_node}",
            "best_hour":       best_hour,
            "best_factor":     round(best_factor, 3),
            "best_window":     self._best_time_label(best_hour),
            "worst_hour":      worst_hour,
            "worst_factor":    round(worst_factor, 3),
            "hourly_factors":  [round(f, 3) for _, f in hourly],
        }


# ── simulate_day ───────────────────────────────────────────────────────────────

def simulate_day(from_node: str = "Koramangala",
                 to_node: str   = "Indiranagar",
                 seed: int | None = 42) -> list[dict]:
    """
    Run 24 hourly predictions for a single edge, simulating one full day.

    Rush-hour peaks:
      Morning:  08:00–10:00  (factor ≈ 2.5–2.8)
      Evening:  17:00–19:00  (factor ≈ 2.6–2.8)
    Low traffic: 02:00–04:00 (factor ≈ 1.0)

    Returns a list of 24 dicts:
      { hour, factor, trend, recommendation }
    """
    predictor = TrafficPredictor(seed=seed)
    results = []

    for hour in range(24):
        # Warm up the window with 5 readings for this hour
        for _ in range(5):
            predictor.record(from_node, to_node,
                             factor=predictor._sample_reading(hour))

        prediction = predictor.predict(from_node, to_node)
        results.append({
            "hour":           hour,
            "label":          f"{hour:02d}:00",
            "factor":         prediction["current_factor"],
            "predicted_next": prediction["predicted_next"],
            "trend":          prediction["trend"],
            "recommendation": prediction["recommendation"],
            "window":         prediction["best_time_window"],
        })

    return results


# ── CLI demo ───────────────────────────────────────────────────────────────────

if __name__ == "__main__":
    print("=" * 60)
    print("  Traffic Congestion Predictor — Demo")
    print("=" * 60)

    predictor = TrafficPredictor(seed=99)

    # Single prediction demo
    print("\n[Single Prediction] Koramangala → Indiranagar")
    for _ in range(10):  # warm up window
        predictor.record("Koramangala", "Indiranagar")
    result = predictor.predict("Koramangala", "Indiranagar")
    for k, v in result.items():
        print(f"  {k:<22}: {v}")

    # 24-hour simulation
    print("\n[24-Hour Simulation] Koramangala → Indiranagar")
    print(f"  {'Hour':<6} {'Factor':<8} {'Trend':<12} {'Rec':<10}")
    print("  " + "-" * 38)
    day = simulate_day("Koramangala", "Indiranagar")
    for h in day:
        bar = "█" * int(h["factor"] * 5)
        print(f"  {h['label']:<6} {h['factor']:<8.3f} {h['trend']:<12} {h['recommendation']:<10} {bar}")

    # Best time
    print("\n[Best Travel Time]")
    bt = predictor.best_time("MG Road", "Whitefield")
    print(f"  Best  hour : {bt['best_hour']:02d}:00 (factor {bt['best_factor']})")
    print(f"  Worst hour : {bt['worst_hour']:02d}:00 (factor {bt['worst_factor']})")
    print(f"  Best window: {bt['best_window']}")
    print("=" * 60)
