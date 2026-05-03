from __future__ import annotations

import json
import mimetypes
import os
import random
from copy import deepcopy
from pathlib import Path

import requests
from flask import Flask, jsonify, render_template, request


ROOT = Path(__file__).parent
DATA_FILE = ROOT / "data" / "stadiums.json"
GEMINI_API_KEY = os.getenv("GEMINI_API_KEY", "")
GEMINI_URL = (
    "https://generativelanguage.googleapis.com/v1beta/models/"
    "gemini-1.5-flash:generateContent"
)

mimetypes.add_type("text/babel; charset=utf-8", ".jsx")

app = Flask(__name__, static_folder="static", template_folder="templates")


def load_data() -> dict:
    with DATA_FILE.open("r", encoding="utf-8") as file:
        return json.load(file)


def save_data(data: dict) -> None:
    with DATA_FILE.open("w", encoding="utf-8") as file:
        json.dump(data, file, indent=2)


def find_stadium(data: dict, stadium_id: str) -> dict | None:
    return next((stadium for stadium in data["stadiums"] if stadium["id"] == stadium_id), None)


def find_stall(data: dict, stadium_id: str, stall_id: str) -> dict | None:
    stadium = find_stadium(data, stadium_id)
    if not stadium:
        return None
    return next((stall for stall in stadium["stalls"] if stall["id"] == stall_id), None)


def local_best_pick(stalls: list[dict]) -> dict:
    scored = []
    for stall in stalls:
        crowd_penalty = {"Not Busy": 0, "Moderate": 0.25, "Crowded": 0.55}.get(stall["crowd"], 0.25)
        score = (stall["rating"] * 1.9) - (stall["wait_time"] * 0.09) - crowd_penalty
        scored.append((score, stall))
    best = sorted(scored, key=lambda item: item[0], reverse=True)[0][1]
    quickest_item = sorted(best["menu"], key=lambda item: (item["prep"], item["price"]))[0]
    return {
        "stall_id": best["id"],
        "stall": best["name"],
        "item": quickest_item["name"],
        "score": round(sorted(scored, key=lambda item: item[0], reverse=True)[0][0], 2),
        "reason": (
            f"Top scorer: {best['name']} has a {best['rating']}/5 rating with a "
            f"{best['wait_time']} min wait. Pick {quickest_item['name']} between overs."
        ),
        "source": "local fallback"
    }


def gemini_best_pick(stadium: dict) -> dict:
    fallback = local_best_pick(stadium["stalls"])
    if not GEMINI_API_KEY:
        return fallback

    compact_stalls = [
        {
            "name": stall["name"],
            "rating": stall["rating"],
            "wait_time": stall["wait_time"],
            "crowd": stall["crowd"],
            "menu": [item["name"] for item in stall["menu"]]
        }
        for stall in stadium["stalls"]
    ]
    prompt = (
        "Recommend the best food stall in a stadium based on rating and wait time. "
        "Return one short recommendation with stall, item, and reason. "
        f"Stadium: {stadium['name']}. Stalls: {json.dumps(compact_stalls)}"
    )

    try:
        response = requests.post(
            f"{GEMINI_URL}?key={GEMINI_API_KEY}",
            json={"contents": [{"parts": [{"text": prompt}]}]},
            timeout=4
        )
        response.raise_for_status()
        text = response.json()["candidates"][0]["content"]["parts"][0]["text"]
        fallback["reason"] = text.strip()[:240]
        fallback["source"] = "Gemini"
        return fallback
    except Exception:
        return fallback


@app.get("/")
def index():
    return render_template("index.html")


@app.get("/stadiums")
def stadiums():
    data = load_data()
    return jsonify([
        {
            "id": stadium["id"],
            "name": stadium["name"],
            "city": stadium["city"],
            "teamHint": stadium["teamHint"],
            "image": stadium["image"],
            "credit": stadium["credit"]
        }
        for stadium in data["stadiums"]
    ])


@app.get("/stalls")
def stalls():
    stadium_id = request.args.get("stadium", "wankhede")
    data = load_data()
    stadium = find_stadium(data, stadium_id)
    if not stadium:
        return jsonify({"error": "Unknown stadium", "stalls": []}), 404
    payload = deepcopy(stadium)
    payload["bestPick"] = gemini_best_pick(stadium)
    return jsonify(payload)


@app.post("/add_review")
def add_review():
    body = request.get_json(silent=True) or {}
    stadium_id = body.get("stadium")
    stall_id = body.get("stall_id")
    rating = float(body.get("rating", 4))
    wait_time = int(body.get("wait_time", 0) or 0)
    crowd = body.get("crowd")

    data = load_data()
    stall = find_stall(data, stadium_id, stall_id)
    if not stall:
        return jsonify({"error": "Stall not found"}), 404

    stall["rating"] = round(((stall["rating"] * stall["votes"]) + rating) / (stall["votes"] + 1), 2)
    stall["votes"] += 1
    if wait_time:
        stall["wait_time"] = round((stall["wait_time"] * 0.65) + (wait_time * 0.35))
    if crowd in {"Not Busy", "Moderate", "Crowded"}:
        stall["crowd"] = crowd

    save_data(data)
    return jsonify({"ok": True, "stall": stall})


@app.post("/best_pick")
def best_pick():
    body = request.get_json(silent=True) or {}
    stadium_id = body.get("stadium", "wankhede")
    data = load_data()
    stadium = find_stadium(data, stadium_id)
    if not stadium:
        return jsonify({"error": "Unknown stadium"}), 404
    return jsonify(gemini_best_pick(stadium))


@app.post("/order")
def order():
    body = request.get_json(silent=True) or {}
    item_name = body.get("item_name", "Selected item")
    stall_name = body.get("stall_name", "Selected stall")
    return jsonify({
        "ok": True,
        "order_id": f"OE-{random.randint(1000, 9999)}",
        "item_name": item_name,
        "stall_name": stall_name,
        "seconds": 600,
        "status": "Preparing"
    })


if __name__ == "__main__":
    app.run(host="127.0.0.1", port=int(os.getenv("PORT", "4173")), debug=True)
