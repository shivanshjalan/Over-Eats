const { useEffect, useMemo, useState } = React;

const CROWD_OPTIONS = ["Not Busy", "Moderate", "Crowded"];

function App() {
  const [theme, setTheme] = useState(localStorage.getItem("overeats-theme") || "dark");
  const [stadiums, setStadiums] = useState([]);
  const [selected, setSelected] = useState(localStorage.getItem("overeats-stadium") || "");
  const [stadium, setStadium] = useState(null);
  const [bestPick, setBestPick] = useState(null);
  const [activeOrder, setActiveOrder] = useState(null);
  const [secondsLeft, setSecondsLeft] = useState(0);
  const [quickEat, setQuickEat] = useState(12);
  const [priceItem, setPriceItem] = useState("");
  const [status, setStatus] = useState("");

  useEffect(() => {
    document.documentElement.classList.toggle("dark", theme === "dark");
    document.documentElement.classList.toggle("light", theme === "light");
    document.body.classList.toggle("light-mode", theme === "light");
    localStorage.setItem("overeats-theme", theme);
  }, [theme]);

  useEffect(() => {
    fetch("/stadiums")
      .then((response) => response.json())
      .then((items) => {
        setStadiums(items);
        if (!selected && items[0]) setSelected(items[0].id);
      })
      .catch(() => setStatus("Could not load stadiums. Using local demo state soon."));
  }, []);

  useEffect(() => {
    if (!selected) return;
    localStorage.setItem("overeats-stadium", selected);
    fetch(`/stalls?stadium=${selected}`)
      .then((response) => response.json())
      .then((payload) => {
        setStadium(payload);
        setBestPick(payload.bestPick);
        setStatus("");
      })
      .catch(() => setStatus("Stadium data is temporarily unavailable."));
  }, [selected]);

  useEffect(() => {
    if (!activeOrder || secondsLeft <= 0) return;
    const id = setInterval(() => setSecondsLeft((value) => Math.max(0, value - 1)), 1000);
    return () => clearInterval(id);
  }, [activeOrder, secondsLeft]);

  const quickEatItems = useMemo(() => {
    if (!stadium) return [];
    return stadium.stalls
      .flatMap((stall) => stall.menu.map((item) => ({
        ...item,
        stall,
        total: stall.wait_time + item.prep
      })))
      .filter((item) => item.total <= quickEat)
      .sort((a, b) => a.total - b.total || b.stall.rating - a.stall.rating)
      .slice(0, 4);
  }, [stadium, quickEat]);

  const priceGroups = useMemo(() => {
    if (!stadium) return [];
    const groups = new Map();
    stadium.stalls.forEach((stall) => {
      stall.menu.forEach((item) => {
        const key = normalizeFoodName(item.name);
        if (!groups.has(key)) {
          groups.set(key, { key, name: item.name, options: [] });
        }
        groups.get(key).options.push({
          ...item,
          stall,
          total: stall.wait_time + item.prep
        });
      });
    });

    return Array.from(groups.values())
      .map((group) => ({
        ...group,
        options: group.options.sort((a, b) => a.price - b.price || a.total - b.total)
      }))
      .sort((a, b) => Number(b.options.length > 1) - Number(a.options.length > 1) || a.name.localeCompare(b.name));
  }, [stadium]);

  useEffect(() => {
    if (!priceGroups.length) return;
    if (!priceGroups.some((group) => group.key === priceItem)) {
      const repeatedItem = priceGroups.find((group) => group.options.length > 1) || priceGroups[0];
      setPriceItem(repeatedItem.key);
    }
  }, [priceGroups, priceItem]);

  async function refreshBestPick() {
    if (!stadium) return;
    setStatus("Asking AI for the next-over pick...");
    try {
      const response = await fetch("/best_pick", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ stadium: stadium.id })
      });
      setBestPick(await response.json());
      setStatus("OverEats AI pick refreshed.");
    } catch {
      setStatus("AI unavailable. Showing smart local fallback.");
    }
  }

  async function submitReview(stall, patch) {
    const response = await fetch("/add_review", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ stadium: stadium.id, stall_id: stall.id, ...patch })
    });
    if (response.ok) {
      const refreshed = await fetch(`/stalls?stadium=${stadium.id}`).then((item) => item.json());
      setStadium(refreshed);
      setBestPick(refreshed.bestPick);
    }
  }

  async function placeOrder(stall, item) {
    const response = await fetch("/order", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ stall_id: stall.id, stall_name: stall.name, item_name: item.name })
    });
    const order = await response.json();
    setActiveOrder(order);
    setSecondsLeft(order.seconds);
    setStatus(`${item.name} sent to ${stall.name}. Keep watching the floating order bar.`);
  }

  if (!stadiums.length || !stadium) {
    return <Splash stadiums={stadiums} selected={selected} setSelected={setSelected} />;
  }

  const selectedMeta = stadiums.find((item) => item.id === selected);

  return (
    <div className="min-h-screen pb-28 text-slate-100 dark:text-slate-100 light:text-slate-950">
      <Background image={stadium.image} />
      <div className="relative mx-auto max-w-7xl px-4 py-5 sm:px-6 lg:px-8">
        <Navbar
          stadium={stadium}
          stadiums={stadiums}
          selected={selected}
          setSelected={setSelected}
          theme={theme}
          setTheme={setTheme}
        />

        <Hero stadium={stadium} bestPick={bestPick} refreshBestPick={refreshBestPick} />

        <section className="mt-6 grid gap-4 lg:grid-cols-[0.95fr_1.6fr]">
          <StadiumSelector stadiums={stadiums} selected={selected} setSelected={setSelected} />
          <div className="grid gap-4">
            <QuickEatPanel quickEat={quickEat} setQuickEat={setQuickEat} items={quickEatItems} placeOrder={placeOrder} />
            <PriceScoutPanel
              groups={priceGroups}
              selectedKey={priceItem}
              setSelectedKey={setPriceItem}
              placeOrder={placeOrder}
            />
          </div>
        </section>

        {status && (
          <div className="mt-4 rounded-lg border border-lime-300/30 bg-lime-300/10 px-4 py-3 text-sm text-lime-100 light:text-emerald-900">
            {status}
          </div>
        )}

        <section className="mt-6 grid gap-4 lg:grid-cols-3">
          {stadium.stalls.map((stall) => (
            <StallCard
              key={stall.id}
              stall={stall}
              stadium={stadium}
              submitReview={submitReview}
              placeOrder={placeOrder}
            />
          ))}
        </section>

        <footer className="mt-8 rounded-lg border border-white/10 bg-black/20 p-4 text-xs text-slate-300 light:border-emerald-900/10 light:bg-white/70 light:text-slate-600">
          Images: {selectedMeta?.credit}. Gemini is optional; if the API key is missing or fails, OverEats uses a local rating/wait-time fallback.
        </footer>
      </div>
      {activeOrder && (
        <OrderBanner order={activeOrder} secondsLeft={secondsLeft} />
      )}
    </div>
  );
}

function Splash({ stadiums, selected, setSelected }) {
  if (!stadiums.length) {
    return <div className="grid min-h-screen place-items-center text-lime-200">Loading OverEats...</div>;
  }
  return (
    <div className="min-h-screen px-4 py-8">
      <div className="mx-auto max-w-6xl">
        <div className="scoreboard scoreboard-shell rounded-lg border border-lime-300/30 bg-black/60 p-6 shadow-glow">
          <p className="text-lime-300">OVEREATS SCOREBOARD</p>
          <h1 className="mt-2 text-5xl font-black text-white md:text-7xl">Win your hunger before the next over</h1>
          <p className="mt-3 max-w-2xl font-sans text-slate-300">
            Pick a stadium, read the queue like a scoreboard, and order the smartest snack before play resumes.
          </p>
        </div>
        <div className="mt-6 grid gap-4 md:grid-cols-2 lg:grid-cols-3">
          {stadiums.map((stadium) => (
            <button
              key={stadium.id}
              onClick={() => setSelected(stadium.id)}
              className="card-hover stadium-bg relative min-h-64 overflow-hidden rounded-lg border border-white/10 text-left shadow-2xl"
              style={{ backgroundImage: `url('${stadium.image}')` }}
            >
              <div className="absolute inset-0 bg-gradient-to-t from-black via-black/55 to-transparent" />
              <div className="absolute inset-x-0 bottom-0 p-5">
                <p className="text-sm font-bold uppercase text-lime-300">{stadium.city}</p>
                <h2 className="text-3xl font-black text-white">{stadium.name}</h2>
                <p className="mt-2 text-sm text-slate-200">{stadium.teamHint}</p>
              </div>
            </button>
          ))}
        </div>
      </div>
    </div>
  );
}

function Background({ image }) {
  return (
    <div className="fixed inset-0 -z-10">
      <div className="stadium-bg absolute inset-0 opacity-30 blur-sm" style={{ backgroundImage: `url('${image}')` }} />
      <div className="field-lines absolute inset-0 bg-emerald-950/88 light:bg-emerald-50/88" />
    </div>
  );
}

function Navbar({ stadium, stadiums, selected, setSelected, theme, setTheme }) {
  return (
    <nav className="scoreboard scoreboard-shell flex flex-wrap items-center justify-between gap-3 rounded-lg border border-lime-300/25 bg-black/60 p-3 shadow-xl glass light:border-emerald-900/10 light:bg-white/80">
      <div>
        <p className="text-xs text-lime-300 light:text-emerald-700">WIN YOUR HUNGER BEFORE THE NEXT OVER</p>
        <h1 className="text-3xl font-black text-white light:text-emerald-950">OverEats</h1>
      </div>
      <select
        value={selected}
        onChange={(event) => setSelected(event.target.value)}
        className="rounded-lg border border-lime-300/20 bg-emerald-950 px-3 py-2 font-sans text-sm text-white outline-none light:bg-white light:text-emerald-950"
      >
        {stadiums.map((item) => <option key={item.id} value={item.id}>{item.name}</option>)}
      </select>
      <div className="flex items-center gap-3 font-sans">
        <span className="rounded-full bg-lime-300 px-3 py-1 text-sm font-black text-emerald-950">{stadium.city}</span>
        <span className="hidden text-sm text-slate-300 light:text-slate-700 sm:inline">Hi, Shivansh</span>
        <button
          onClick={() => setTheme(theme === "dark" ? "light" : "dark")}
          className="rounded-full border border-white/15 bg-white/10 px-3 py-2 text-sm font-bold text-white light:border-emerald-900/10 light:bg-emerald-950 light:text-white"
        >
          {theme === "dark" ? "Light" : "Dark"} Mode
        </button>
      </div>
    </nav>
  );
}

function OrderBanner({ order, secondsLeft }) {
  const ready = secondsLeft === 0;
  const mins = String(Math.floor(secondsLeft / 60)).padStart(2, "0");
  const secs = String(secondsLeft % 60).padStart(2, "0");
  const progress = `${100 - (secondsLeft / 600) * 100}%`;

  return (
    <div className="scoreboard-shell fixed inset-x-3 bottom-4 z-50 mx-auto flex max-w-5xl flex-wrap items-center justify-between gap-4 rounded-lg border border-lime-300/40 bg-emerald-950/92 p-4 shadow-glow glass light:bg-white/95">
      <div>
        <p className="scoreboard text-lime-300 light:text-emerald-700">FLOATING ORDER BAR / {order.order_id}</p>
        <h2 className="text-2xl font-black text-white light:text-emerald-950">{order.item_name}</h2>
        <p className="text-sm text-slate-300 light:text-slate-600">{order.stall_name}</p>
      </div>
      <div className="flex items-center gap-3">
        <div className="timer-ring grid h-16 w-16 place-items-center rounded-full" style={{ "--progress": progress }}>
          <div className="grid h-12 w-12 place-items-center rounded-full bg-emerald-950 text-sm font-black text-white">
            {ready ? "GO" : `${mins}:${secs}`}
          </div>
        </div>
        <span className="rounded-full bg-lime-300 px-4 py-2 font-black text-emerald-950">
          {ready ? "Ready for Pickup" : "Preparing"}
        </span>
      </div>
    </div>
  );
}

function Hero({ stadium, bestPick, refreshBestPick }) {
  return (
    <section className="scoreboard-shell mt-5 overflow-hidden rounded-lg border border-white/10 bg-black/50 shadow-2xl glass light:border-emerald-900/10 light:bg-white/80">
      <div className="grid gap-0 lg:grid-cols-[1.05fr_0.95fr]">
        <div className="p-6 md:p-8">
          <p className="scoreboard text-lime-300 light:text-emerald-700">LIVE AT {stadium.name.toUpperCase()}</p>
          <h2 className="mt-2 max-w-2xl text-4xl font-black leading-none text-white light:text-emerald-950 md:text-6xl">
            OverEats reads the queue before the next ball.
          </h2>
          <p className="mt-4 max-w-xl text-slate-300 light:text-slate-600">{stadium.teamHint}</p>
          <div className="mt-5 flex flex-wrap gap-3">
            <Badge label={`${stadium.stalls.length} stalls`} />
            <Badge label="Crowd voting live" />
            <Badge label="floating 10 min order bar" />
          </div>
        </div>
        <div className="relative min-h-80 p-5">
          <div className="stadium-bg absolute inset-0 opacity-35" style={{ backgroundImage: `url('${stadium.image}')` }} />
          <div className="top-scorer-glow relative flex h-full flex-col justify-end rounded-lg border border-lime-300/30 bg-emerald-950/70 p-5 shadow-glow">
            <p className="scoreboard text-lime-300">TOP SCORER / AI BEST PICK</p>
            <h3 className="mt-2 text-3xl font-black text-white">{bestPick?.stall || "Calculating..."}</h3>
            <p className="mt-1 text-xl font-bold text-lime-200">{bestPick?.item}</p>
            <p className="mt-3 text-sm leading-6 text-slate-200">{bestPick?.reason}</p>
            <button onClick={refreshBestPick} className="mt-5 rounded-lg bg-lime-300 px-4 py-3 font-black text-emerald-950 hover:bg-lime-200">
              Refresh Top Scorer
            </button>
          </div>
        </div>
      </div>
    </section>
  );
}

function StadiumSelector({ stadiums, selected, setSelected }) {
  return (
    <div className="rounded-lg border border-white/10 bg-black/35 p-4 glass light:border-emerald-900/10 light:bg-white/75">
      <p className="scoreboard text-lime-300 light:text-emerald-700">STADIUM SWITCHER</p>
      <div className="mt-3 grid gap-2">
        {stadiums.map((stadium) => (
          <button
            key={stadium.id}
            onClick={() => setSelected(stadium.id)}
            className={`rounded-lg border px-4 py-3 text-left transition ${
              selected === stadium.id
                ? "border-lime-300 bg-lime-300 text-emerald-950"
                : "border-white/10 bg-white/5 text-slate-200 hover:border-lime-300/60 light:border-emerald-900/10 light:bg-white light:text-slate-800"
            }`}
          >
            <strong>{stadium.name}</strong>
            <span className="block text-sm opacity-75">{stadium.city}</span>
          </button>
        ))}
      </div>
    </div>
  );
}

function QuickEatPanel({ quickEat, setQuickEat, items, placeOrder }) {
  const topItem = items[0];
  return (
    <div className="rounded-lg border border-white/10 bg-black/35 p-4 glass light:border-emerald-900/10 light:bg-white/75">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <p className="scoreboard text-lime-300 light:text-emerald-700">QUICKEAT MODE</p>
          <h3 className="text-2xl font-black text-white light:text-emerald-950">Best stall within {quickEat} minutes</h3>
        </div>
        <div className="flex items-center gap-2 rounded-lg border border-lime-300/20 bg-white/5 p-2 light:bg-white">
          <input
            type="number"
            min="5"
            max="25"
            value={quickEat}
            onChange={(event) => setQuickEat(Number(event.target.value))}
            className="w-20 rounded-md bg-emerald-950 px-3 py-2 text-center font-black text-white outline-none light:bg-emerald-50 light:text-emerald-950"
          />
          <span className="text-sm font-bold text-slate-300 light:text-slate-600">mins</span>
        </div>
      </div>
      {topItem && (
        <div className="mt-4 rounded-lg border border-lime-300/30 bg-lime-300/10 p-4 shadow-glow">
          <p className="scoreboard text-lime-300 light:text-emerald-700">QUICKEAT RECOMMENDATION</p>
          <div className="mt-2 flex flex-wrap items-center justify-between gap-3">
            <div>
              <h4 className="text-xl font-black text-white light:text-emerald-950">{topItem.stall.name}</h4>
              <p className="text-sm text-slate-300 light:text-slate-600">{topItem.name} / Ready in ~{topItem.total}m / Rs {topItem.price}</p>
            </div>
            <button onClick={() => placeOrder(topItem.stall, topItem)} className="rounded-lg bg-lime-300 px-4 py-3 text-sm font-black text-emerald-950">
              Order Quick Pick
            </button>
          </div>
        </div>
      )}
      <div className="mt-4 grid gap-3 md:grid-cols-2">
        {items.length ? items.map((item) => (
          <div key={`${item.stall.id}-${item.id}`} className="rounded-lg border border-white/10 bg-white/5 p-3 light:border-emerald-900/10 light:bg-emerald-50">
            <div className="flex items-start justify-between gap-3">
              <div>
                <strong className="text-white light:text-emerald-950">{item.name}</strong>
                <p className="text-sm text-slate-300 light:text-slate-600">{item.stall.name}</p>
                <p className="mt-1 text-sm font-bold text-lime-300 light:text-emerald-700">Ready in ~{item.total}m / Rs {item.price}</p>
              </div>
              <button onClick={() => placeOrder(item.stall, item)} className="rounded-lg bg-lime-300 px-3 py-2 text-sm font-black text-emerald-950">
                Order
              </button>
            </div>
          </div>
        )) : (
          <div className="rounded-lg border border-white/10 bg-white/5 p-4 text-sm text-slate-300 light:text-slate-600">
            No items fit this time window. Add a few minutes.
          </div>
        )}
      </div>
    </div>
  );
}

function PriceScoutPanel({ groups, selectedKey, setSelectedKey, placeOrder }) {
  const repeatedGroups = groups.filter((group) => group.options.length > 1);
  const selectableGroups = repeatedGroups.length ? repeatedGroups : groups;
  const selectedGroup = groups.find((group) => group.key === selectedKey) || selectableGroups[0];
  const cheapest = selectedGroup?.options[0];

  return (
    <div className="rounded-lg border border-white/10 bg-black/35 p-4 glass light:border-emerald-900/10 light:bg-white/75">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <p className="scoreboard text-lime-300 light:text-emerald-700">LOWEST PRICE FINDER</p>
          <h3 className="text-2xl font-black text-white light:text-emerald-950">Same food, cheapest counter</h3>
        </div>
        <select
          value={selectedGroup?.key || ""}
          onChange={(event) => setSelectedKey(event.target.value)}
          className="rounded-lg border border-lime-300/20 bg-emerald-950 px-3 py-2 font-sans text-sm text-white outline-none light:bg-white light:text-emerald-950"
        >
          {selectableGroups.map((group) => (
            <option key={group.key} value={group.key}>
              {group.name} ({group.options.length} counters)
            </option>
          ))}
        </select>
      </div>

      {cheapest ? (
        <div className="mt-4 grid gap-3 lg:grid-cols-[0.9fr_1.1fr]">
          <div className="top-scorer-glow rounded-lg border border-lime-300/30 bg-lime-300/10 p-4">
            <p className="scoreboard text-lime-300 light:text-emerald-700">CHEAPEST COUNTER</p>
            <h4 className="mt-1 text-xl font-black text-white light:text-emerald-950">{cheapest.stall.name}</h4>
            <p className="mt-1 text-sm text-slate-300 light:text-slate-600">{cheapest.stall.section}</p>
            <div className="mt-3 flex flex-wrap gap-2">
              <Badge label={`Rs ${cheapest.price}`} />
              <Badge label={`Ready in ~${cheapest.total}m`} />
              <Badge label={`${cheapest.stall.rating}/5`} />
            </div>
            <button
              onClick={() => placeOrder(cheapest.stall, cheapest)}
              className="mt-4 rounded-lg bg-lime-300 px-4 py-3 text-sm font-black text-emerald-950 hover:bg-lime-200"
            >
              Order Cheapest
            </button>
          </div>

          <div className="grid gap-2">
            {selectedGroup.options.map((option, index) => (
              <div
                key={`${option.stall.id}-${option.id}`}
                className={`rounded-lg border p-3 ${
                  index === 0
                    ? "border-lime-300/40 bg-lime-300/10"
                    : "border-white/10 bg-white/5 light:border-emerald-900/10 light:bg-emerald-50"
                }`}
              >
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div>
                    <strong className="text-white light:text-emerald-950">{option.stall.name}</strong>
                    <p className="text-sm text-slate-300 light:text-slate-600">
                      Rs {option.price} / {option.stall.wait_time}m wait + {option.prep}m prep
                    </p>
                  </div>
                  <span className={`rounded-full px-3 py-1 text-xs font-black ${
                    index === 0 ? "bg-lime-300 text-emerald-950" : "bg-white/10 text-slate-200 light:bg-white light:text-emerald-950"
                  }`}>
                    {index === 0 ? "Lowest" : `+Rs ${option.price - cheapest.price}`}
                  </span>
                </div>
              </div>
            ))}
          </div>
        </div>
      ) : (
        <div className="mt-4 rounded-lg border border-white/10 bg-white/5 p-4 text-sm text-slate-300 light:text-slate-600">
          No menu items are loaded for comparison yet.
        </div>
      )}
    </div>
  );
}

function StallCard({ stall, stadium, submitReview, placeOrder }) {
  const [wait, setWait] = useState(stall.wait_time);
  const crowdColor = {
    "Not Busy": "bg-lime-300 text-emerald-950",
    "Moderate": "bg-amber-300 text-amber-950",
    "Crowded": "bg-rose-400 text-white"
  }[stall.crowd] || "bg-slate-300 text-slate-950";

  return (
    <article className="card-hover rounded-lg border border-white/10 bg-black/45 p-4 shadow-xl glass light:border-emerald-900/10 light:bg-white/85">
      <div className="flex items-start justify-between gap-3">
        <div>
          <p className="text-sm font-bold uppercase text-lime-300 light:text-emerald-700">{stall.section}</p>
          <h3 className="mt-1 text-2xl font-black text-white light:text-emerald-950">{stall.name}</h3>
        </div>
        <span className={`rounded-full px-3 py-1 text-xs font-black ${crowdColor}`}>{stall.crowd}</span>
      </div>

      <div className="mt-4 grid grid-cols-3 gap-2">
        <Metric label="Rating" value={`${stall.rating}`} />
        <Metric label="Wait" value={`${stall.wait_time}m`} />
        <Metric label="Votes" value={stall.votes} />
      </div>

      <div className="mt-4">
        <p className="scoreboard text-lime-300 light:text-emerald-700">1-TAP RATING</p>
        <div className="mt-2 flex gap-2">
          {[3, 4, 5].map((rating) => (
            <button
              key={rating}
              onClick={() => submitReview(stall, { rating })}
              className="rounded-lg border border-white/10 bg-white/5 px-3 py-2 font-black hover:bg-lime-300 hover:text-emerald-950 light:border-emerald-900/10 light:bg-emerald-50"
            >
              {rating}
            </button>
          ))}
        </div>
      </div>

      <div className="mt-4 grid gap-2">
        <label className="text-sm font-bold text-slate-300 light:text-slate-600">Wait time input</label>
        <div className="flex gap-2">
          <input
            value={wait}
            onChange={(event) => setWait(event.target.value)}
            type="number"
            min="1"
            className="w-full rounded-lg border border-white/10 bg-white/10 px-3 py-2 text-white outline-none light:border-emerald-900/10 light:bg-white light:text-emerald-950"
          />
          <button onClick={() => submitReview(stall, { wait_time: wait })} className="rounded-lg bg-lime-300 px-3 py-2 font-black text-emerald-950">
            Set
          </button>
        </div>
      </div>

      <div className="mt-4">
        <p className="scoreboard text-lime-300 light:text-emerald-700">CROWD VOTING</p>
        <div className="mt-2 grid grid-cols-3 gap-2">
          {CROWD_OPTIONS.map((crowd) => (
            <button
              key={crowd}
              onClick={() => submitReview(stall, { crowd })}
              className={`rounded-lg border px-2 py-2 text-xs font-black ${
                stall.crowd === crowd
                  ? "border-lime-300 bg-lime-300 text-emerald-950"
                  : "border-white/10 bg-white/5 text-slate-200 light:border-emerald-900/10 light:bg-white light:text-slate-700"
              }`}
            >
              {crowd}
            </button>
          ))}
        </div>
      </div>

      <div className="mt-5 border-t border-white/10 pt-4 light:border-emerald-900/10">
        <p className="scoreboard text-lime-300 light:text-emerald-700">MENU</p>
        <div className="mt-3 grid gap-3">
          {stall.menu.map((item) => (
            <div key={item.id} className="rounded-lg bg-white/5 p-3 light:bg-emerald-50">
              <div className="flex items-start justify-between gap-3">
                <div>
                  <strong className="text-white light:text-emerald-950">{item.name}</strong>
                  <p className="text-sm text-slate-300 light:text-slate-600">Rs {item.price} / {item.prep}m prep / {item.type}</p>
                </div>
                <button onClick={() => placeOrder(stall, item)} className="rounded-lg bg-lime-300 px-3 py-2 text-sm font-black text-emerald-950">
                  Order
                </button>
              </div>
            </div>
          ))}
        </div>
      </div>
    </article>
  );
}

function normalizeFoodName(name) {
  return name.toLowerCase().replace(/[^a-z0-9]+/g, " ").trim();
}

function Metric({ label, value }) {
  return (
    <div className="rounded-lg border border-white/10 bg-white/5 p-3 text-center light:border-emerald-900/10 light:bg-emerald-50">
      <span className="block text-xs font-bold uppercase text-slate-400 light:text-slate-500">{label}</span>
      <strong className="scoreboard text-2xl text-white light:text-emerald-950">{value}</strong>
    </div>
  );
}

function Badge({ label }) {
  return <span className="rounded-full border border-lime-300/30 bg-lime-300/10 px-3 py-1 text-sm font-bold text-lime-200 light:text-emerald-800">{label}</span>;
}

ReactDOM.createRoot(document.getElementById("root")).render(<App />);
