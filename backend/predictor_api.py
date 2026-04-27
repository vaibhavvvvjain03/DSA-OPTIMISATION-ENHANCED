"""
predictor_api.py
================
Flask blueprint that adds traffic-prediction routes to the project.

Usage (in app.py or a new runner):
    from predictor_api import predictor_bp
    app.register_blueprint(predictor_bp)

Or run standalone:
    python predictor_api.py   → serves on port 5001

Routes
------
GET /api/predict?from=X&to=Y          Single edge prediction
GET /api/heatmap                       All Bangalore edges
GET /api/best-time?from=X&to=Y        Optimal travel hour
GET /api/simulate-day?from=X&to=Y     24-hour simulation
"""

import os
import sys

# Ensure backend directory is on the path when running standalone
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))

from flask import Blueprint, Flask, jsonify, request
from predictor import TrafficPredictor, simulate_day, BANGALORE_EDGES

# ── Shared predictor instance (warm across requests) ───────────────────────────
_predictor = TrafficPredictor(seed=None)

# Pre-warm all edges so the first heatmap call has real windows
for _u, _v in BANGALORE_EDGES:
    for _ in range(8):
        _predictor.record(_u, _v)

# ── Blueprint ──────────────────────────────────────────────────────────────────
predictor_bp = Blueprint("predictor", __name__)


def _error(msg: str, status: int = 400):
    return jsonify({"error": msg}), status


# ── Routes ─────────────────────────────────────────────────────────────────────

@predictor_bp.route("/api/predict", methods=["GET"])
def route_predict():
    """
    GET /api/predict?from=Koramangala&to=Indiranagar

    Returns a single-edge traffic prediction dict.
    """
    from_node = request.args.get("from", "").strip()
    to_node   = request.args.get("to",   "").strip()
    if not from_node or not to_node:
        return _error("Query params 'from' and 'to' are required.")
    if from_node == to_node:
        return _error("'from' and 'to' must be different nodes.")

    result = _predictor.predict(from_node, to_node)
    return jsonify(result)


@predictor_bp.route("/api/heatmap", methods=["GET"])
def route_heatmap():
    """
    GET /api/heatmap

    Returns prediction data for all 23 Bangalore edges.
    Each entry includes current_factor, predicted_next, trend, recommendation.
    Also returns a summary dict with overall average congestion.
    """
    edges = _predictor.heatmap()

    avg_factor = round(sum(e["current_factor"] for e in edges) / len(edges), 3)
    congested  = [e for e in edges if e["recommendation"] == "AVOID"]
    caution    = [e for e in edges if e["recommendation"] == "CAUTION"]
    clear      = [e for e in edges if e["recommendation"] == "PROCEED"]

    return jsonify({
        "edges": edges,
        "summary": {
            "average_factor":   avg_factor,
            "total_edges":      len(edges),
            "avoid_count":      len(congested),
            "caution_count":    len(caution),
            "clear_count":      len(clear),
            "network_status":   (
                "CONGESTED" if len(congested) > len(edges) // 3
                else "MODERATE" if len(caution) > len(edges) // 3
                else "CLEAR"
            ),
        }
    })


@predictor_bp.route("/api/best-time", methods=["GET"])
def route_best_time():
    """
    GET /api/best-time?from=Koramangala&to=Indiranagar

    Returns the optimal hour to travel, worst hour, and per-hour factors.
    """
    from_node = request.args.get("from", "").strip()
    to_node   = request.args.get("to",   "").strip()
    if not from_node or not to_node:
        return _error("Query params 'from' and 'to' are required.")

    result = _predictor.best_time(from_node, to_node)
    return jsonify(result)


@predictor_bp.route("/api/simulate-day", methods=["GET"])
def route_simulate_day():
    """
    GET /api/simulate-day?from=Koramangala&to=Indiranagar

    Runs a 24-hour simulation and returns hour-by-hour traffic factors.
    """
    from_node = request.args.get("from", "Koramangala").strip()
    to_node   = request.args.get("to",   "Indiranagar").strip()

    day_data = simulate_day(from_node, to_node)
    return jsonify({
        "edge":   f"{from_node} → {to_node}",
        "hours":  day_data,
        "peak_hour":  max(day_data, key=lambda h: h["factor"]),
        "low_hour":   min(day_data, key=lambda h: h["factor"]),
    })


# ── Standalone runner ──────────────────────────────────────────────────────────

if __name__ == "__main__":
    from flask_cors import CORS

    standalone_app = Flask(__name__)
    CORS(standalone_app)
    standalone_app.register_blueprint(predictor_bp)

    print("=" * 55)
    print("  Traffic Predictor API  ->  http://localhost:5001")
    print("  Endpoints:")
    print("    GET /api/predict?from=X&to=Y")
    print("    GET /api/heatmap")
    print("    GET /api/best-time?from=X&to=Y")
    print("    GET /api/simulate-day?from=X&to=Y")
    print("=" * 55)

    standalone_app.run(port=5001, debug=True)
