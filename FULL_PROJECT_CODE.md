# OverEats - Full Updated Code Guide

OverEats is a premium cricket-themed stadium food assistant focused on demo smoothness and strong UI/UX.

Tagline:

```text
Win your hunger before the next over
```

## Stack

- Frontend: React + Tailwind CSS
- Backend: Python Flask
- Data: JSON
- AI: Gemini API, with a local fallback if `GEMINI_API_KEY` is missing or unavailable

## Run

```powershell
& "C:\Users\Shivansh Jalan\.cache\codex-runtimes\codex-primary-runtime\dependencies\python\python.exe" -m pip install -r requirements.txt
& "C:\Users\Shivansh Jalan\.cache\codex-runtimes\codex-primary-runtime\dependencies\python\python.exe" app.py
```

Open:

```text
http://localhost:4173
```

Optional Gemini:

```powershell
$env:GEMINI_API_KEY="your_key_here"
```

## File Map

```text
app.py
requirements.txt
data/
  stadiums.json
templates/
  index.html
static/
  app.jsx
  styles.css
```

## Backend

### `app.py`

Routes:

```text
GET  /
GET  /stadiums
GET  /stalls?stadium=...
POST /add_review
POST /best_pick
POST /order
```

Backend behavior:

- Reads and writes JSON data.
- Keeps order handling simulated.
- Calls Gemini with this prompt:

```text
Recommend the best food stall in a stadium based on rating and wait time.
```

- Falls back to a local score using rating, wait time, and crowd state if AI fails.

## Data

### `data/stadiums.json`

Includes:

- Wankhede Stadium
- Eden Gardens
- Chinnaswamy Stadium
- Narendra Modi Stadium
- Arun Jaitley Stadium

Each stadium has different stalls, menu items, ratings, wait times, crowd state, and background image metadata.

## Frontend

### `templates/index.html`

Loads:

- Tailwind CDN
- React CDN
- ReactDOM CDN
- Babel demo JSX runtime
- `/static/app.jsx`
- `/static/styles.css`

### `static/app.jsx`

Main React app:

- Stadium selection
- OverEats navbar
- Tagline
- Stadium selector
- Theme toggle
- Scoreboard-style hero
- Large Top Scorer / AI Best Pick card
- Stall listing
- 1-tap rating
- Wait time input
- Crowd voting
- QuickEat Mode
- Lowest Price Finder for same food across multiple counters
- Simulated order placement
- Floating order bar
- 10-minute countdown
- Preparing to Ready for Pickup state

### `static/styles.css`

Custom styling:

- Dark cricket field background
- Blurred stadium images
- Scoreboard scanline effect
- Glow effects
- Glass panels
- Smooth hover motion
- Floating order timer ring

## Demo Flow

1. Open `http://localhost:4173`.
2. Select a stadium.
3. Read the Top Scorer / AI Best Pick.
4. Use QuickEat Mode to find food within your time limit.
5. Use Lowest Price Finder to compare the same item at different counters.
6. Vote crowd level.
7. Add a 1-tap rating.
8. Enter wait time.
9. Place an order.
10. Watch the floating order bar count down from 10 minutes.
11. See status change from `Preparing` to `Ready for Pickup`.
