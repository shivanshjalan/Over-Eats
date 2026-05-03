const state = {
  vendors: [],
  heatmap: { overlays: [] },
  events: []
};

const vendorGrid = document.querySelector("#vendorGrid");
const stadiumMap = document.querySelector("#stadiumMap");
const agentFeed = document.querySelector("#agentFeed");
const reviewCount = document.querySelector("#reviewCount");
const storeMode = document.querySelector("#storeMode");
const injectBadReview = document.querySelector("#injectBadReview");
const stallSearch = document.querySelector("#stallSearch");
const openOnly = document.querySelector("#openOnly");
const quickStats = document.querySelector("#quickStats");
const budgetInput = document.querySelector("#budgetInput");
const budgetResults = document.querySelector("#budgetResults");

async function loadState() {
  const response = await fetch("/api/state");
  applyState(await response.json());
}

function applyState(next) {
  Object.assign(state, next);
  reviewCount.textContent = `${next.reviewCount} live reviews`;
  storeMode.textContent = `${next.storeMode} store / 15m TTL`;
  renderVendors();
  renderBudgetRecommendations();
  renderHeatmap();
  renderEvents();
}

function renderVendors() {
  const query = stallSearch.value.trim().toLowerCase();
  const visibleVendors = state.vendors.filter((vendor) => {
    const menuText = getMenu(vendor).map((item) => item.name).join(" ");
    const matchesQuery = `${vendor.name} ${vendor.stand} ${vendor.zone} ${menuText}`.toLowerCase().includes(query);
    const matchesOpen = !openOnly.checked || vendor.orderAcceptance;
    return matchesQuery && matchesOpen;
  });

  renderQuickStats();

  vendorGrid.innerHTML = visibleVendors.map((vendor) => {
    const cls = vendor.status.toLowerCase();
    const acceptance = vendor.orderAcceptance ? "Accepting orders" : "Orders paused";
    const vibe = vendor.liveRating < 3 && !vendor.vibe.startsWith("Avoid")
      ? `Avoid | ${vendor.vibe}`
      : vendor.vibe;
    const menu = getMenu(vendor).map((item) => `
      <li class="menu-item">
        <div>
          <strong>${item.name}</strong>
          <span>${item.tag} / ${item.prepMinutes}m prep / Rs ${item.price}</span>
        </div>
        <button
          class="item-order-button"
          data-vendor="${vendor.id}"
          data-item="${item.name}"
          ${vendor.orderAcceptance ? "" : "disabled"}
          aria-label="Order ${item.name} from ${vendor.name}"
        >Order</button>
      </li>
    `).join("");

    return `
      <article class="vendor-card ${cls}">
        <div>
          <div class="card-row">
            <h3>${vendor.name}</h3>
            <span class="pill ${cls}">${vendor.status}</span>
          </div>
          <div class="vendor-meta">
            <span>${vendor.stand}</span>
            <span>${vendor.zone}</span>
          </div>
          <div class="rating">${vendor.liveRating.toFixed(1)}</div>
          <p class="mini">${vendor.reviewCount} reviews / ${vendor.waitTime}m wait</p>
        </div>
        <p class="vibe">${vibe}</p>
        <div class="menu-block">
          <div class="menu-title">Menu</div>
          <ul>${menu}</ul>
        </div>
        <div class="card-row">
          <span class="mini">${acceptance}</span>
          <button class="action-button order-button" data-vendor="${vendor.id}" ${vendor.orderAcceptance ? "" : "disabled"}>Budget Pick</button>
        </div>
      </article>
    `;
  }).join("");

  attachOrderHandlers(".order-button, .item-order-button");
}

function attachOrderHandlers(selector) {
  document.querySelectorAll(selector).forEach((button) => {
    button.addEventListener("click", async () => {
      const vendor = state.vendors.find((item) => item.id === button.dataset.vendor);
      const itemName = button.dataset.item || vendor.budgetPick;
      button.textContent = "Sent";
      await fetch("/api/orders", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          vendorId: vendor.id,
          itemName,
          seat: "Block N / Row 12 / Seat 08"
        })
      });
      await loadState();
    });
  });
}

function renderBudgetRecommendations() {
  const budget = Number(budgetInput.value);
  if (!budget || budget <= 0) {
    budgetResults.innerHTML = `
      <div class="budget-empty">
        Enter a budget to see affordable menu items with live wait estimates.
      </div>
    `;
    return;
  }

  const matches = state.vendors
    .flatMap((vendor) => getMenu(vendor)
      .filter((item) => item.price <= budget)
      .map((item) => {
        const readyMinutes = vendor.waitTime + item.prepMinutes;
        return {
          ...item,
          vendorId: vendor.id,
          vendorName: vendor.name,
          stand: vendor.stand,
          status: vendor.status,
          orderAcceptance: vendor.orderAcceptance,
          liveRating: vendor.liveRating,
          waitTime: vendor.waitTime,
          readyMinutes
        };
      }))
    .sort((a, b) => a.readyMinutes - b.readyMinutes || a.price - b.price);

  if (!matches.length) {
    budgetResults.innerHTML = `
      <div class="budget-empty">
        No current menu items fit Rs ${budget}. Try Rs ${nextCheapestPrice() || 100} or more.
      </div>
    `;
    return;
  }

  budgetResults.innerHTML = matches.slice(0, 6).map((item) => {
    const blocked = !item.orderAcceptance || item.liveRating < 3;
    const statusText = blocked ? "Avoid for now" : `Ready in ~${item.readyMinutes}m`;
    return `
      <article class="budget-card ${blocked ? "blocked" : ""}">
        <div>
          <strong>${item.name}</strong>
          <span>${item.vendorName} / ${item.stand}</span>
        </div>
        <div class="budget-meta">
          <span>Rs ${item.price}</span>
          <span>${item.waitTime}m wait + ${item.prepMinutes}m prep</span>
          <b>${statusText}</b>
        </div>
        <button
          class="item-order-button budget-order-button"
          data-vendor="${item.vendorId}"
          data-item="${item.name}"
          ${blocked ? "disabled" : ""}
        >Order</button>
      </article>
    `;
  }).join("");

  attachOrderHandlers(".budget-order-button");
}

function nextCheapestPrice() {
  return state.vendors
    .flatMap((vendor) => getMenu(vendor).map((item) => item.price))
    .sort((a, b) => a - b)[0];
}

function renderQuickStats() {
  const open = state.vendors.filter((vendor) => vendor.orderAcceptance).length;
  const warnings = state.vendors.filter((vendor) => vendor.status !== "HEALTHY").length;
  const fastest = [...state.vendors].sort((a, b) => a.waitTime - b.waitTime)[0];
  const cheapest = state.vendors
    .flatMap((vendor) => getMenu(vendor).map((item) => ({ ...item, vendorName: vendor.name })))
    .sort((a, b) => a.price - b.price)[0];

  quickStats.innerHTML = [
    { label: "Open stalls", value: `${open}/${state.vendors.length}` },
    { label: "Needs attention", value: warnings },
    { label: "Fastest pickup", value: `${fastest?.stand || "-"} / ${fastest?.waitTime || "-"}m` },
    { label: "Lowest menu price", value: cheapest ? `Rs ${cheapest.price}` : "-" }
  ].map((stat) => `
    <div class="stat-tile">
      <span>${stat.label}</span>
      <strong>${stat.value}</strong>
    </div>
  `).join("");
}

function getMenu(vendor) {
  return vendor.menu?.length
    ? vendor.menu
    : [{ id: "budget-pick", name: vendor.budgetPick, price: 100, prepMinutes: vendor.waitTime || 8, tag: "Budget" }];
}

function renderHeatmap() {
  stadiumMap.innerHTML = state.heatmap.overlays.map((pin) => {
    const vendor = state.vendors.find((item) => item.id === pin.vendorId);
    return `
      <div class="heat-pin ${pin.color}" style="left:${pin.x}%; top:${pin.y}%">
        <strong>${pin.label}</strong>
        <span>${vendor.name}</span>
      </div>
    `;
  }).join("");
}

function renderEvents() {
  agentFeed.innerHTML = state.events.slice(0, 12).map((event) => `
    <article class="event">
      <strong>${event.agent} / ${event.type.replaceAll("_", " ")}</strong>
      <p>${event.message}</p>
    </article>
  `).join("");
}

injectBadReview.addEventListener("click", async () => {
  const vendor = state.vendors[Math.floor(Math.random() * state.vendors.length)];
  await fetch("/api/reviews", {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({
      vendorId: vendor.id,
      rating: 1.9,
      freshness: 1.8,
      waitMinutes: 22,
      text: "manual ops escalation"
    })
  });
});

stallSearch.addEventListener("input", renderVendors);
openOnly.addEventListener("change", renderVendors);
budgetInput.addEventListener("input", renderBudgetRecommendations);

const source = new EventSource("/api/events");
source.addEventListener("state", (event) => applyState(JSON.parse(event.data)));
source.addEventListener("agent:event", (event) => {
  state.events.unshift(JSON.parse(event.data));
  state.events = state.events.slice(0, 40);
  renderEvents();
});

loadState();
