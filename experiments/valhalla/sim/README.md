# Pricepally · Valhalla delivery simulation (local demo)

An interactive replay of a Lagos delivery batch on real roads. It has the same five views as the vision simulation (Customer, Driver, Support, Operations, Admin), but it runs on the **Valhalla API** with a route plan from **VROOM**.

It is a developer demo: not part of the proposal, the review tool or the vision site, and not published anywhere.

## Run

From `experiments/valhalla`: `docker compose up -d`, then open http://127.0.0.1:18090 (see `../README.md`). Compose runs `sample.mjs` (if there is no data yet) and `plan.mjs`, then serves the page.

**Without Docker Compose** (Valhalla on 127.0.0.1:18002):

```bash
node sample.mjs --if-missing   # synthetic batch → data/orders.json (keeps an existing one)
node plan.mjs                  # Valhalla matrix + VROOM (VROOM_URL, or `docker run`) + Valhalla geometry → data/plan.json
node server.mjs                # http://127.0.0.1:18090
```

## Data

| Source | How | What's in it |
|---|---|---|
| **Synthetic** (default) | `sample.mjs` | 60 made-up orders: fake first names and initials, typical grocery items, zones weighted towards the Island like real demand |
| **Real batch** (optional) | `extract.cjs`, with read-only production access | One real Lagos batch, **minimised** (see below) |

`data/` is git-ignored (`.gitignore` here and at the repository root): **never commit it, copy it anywhere shared, or publish it.** `server.mjs` listens on `127.0.0.1`. Inside Docker it listens on 0.0.0.0, but Compose publishes it on `127.0.0.1` only.

**`extract.cjs` keeps only what the simulation needs.** Kept: order number, batch and window, zone and area name, premium flag, carry-to-floor floor, weight, items (titles, quantities), order total, and the customer's **first name + last initial**. Never extracted: street address, phone, email, full name, delivery notes, payment data.

```bash
node extract.cjs <file with DATABASE_URL=...> <folder with node_modules/pg> <RDS CA bundle .pem>
node plan.mjs   # or: docker compose up -d sim-plan sim (re-plans when orders.json is newer than plan.json)
```

**Locations are approximated.** Each order is placed near its delivery-zone centre (`zones.json`, placed by hand) and snapped to a road by Valhalla. No customer address is geocoded or sent anywhere. Drivers, vehicles and all times are simulated.

## What it shows

| View | |
|---|---|
| **Customer** | The tracking page for any order: milestones, ETA range and stops before yours. The driver appears when the stop is within N stops; the route line appears only once the customer is next, because it would otherwise pass other customers' stops. Also shows items and the driver card |
| **Driver** | The drivers app: current stop (customer, area, floor, items, weight), the stop list with ETAs, and the full road route with numbered stops |
| **Support** | Any order: status, ETA, driver, whether the customer can see the driver, order total, timeline and items, plus a **live Valhalla lookup** of the road the delivery point snaps to |
| **Operations** | All trips, KPIs (on a trip, delivered, at risk, late) and drivers with km and return times. **⟳ re-optimises** a driver's remaining stops from where they are now (live Valhalla `optimized_route`). **Try to fit** inserts an unplaced order into the nearest trip |
| **Admin** | Speeds, service times, traffic variability, visibility and alert thresholds. Every trip is re-timed from Valhalla's road distances as you move a slider |

**Timing:** road distance ÷ speed setting + service time per stop (+ per floor, + premium), with seeded traffic variability, so actual times drift from the plan. ETAs are computed from the driver's position at planned speeds.

**Keys:** space plays and pauses; 1–5 switch views.
