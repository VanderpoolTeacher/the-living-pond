# The Living Pond: Year One design

Feature plan for the next version of The Living Pond (Super Cool Kit). Each numbered section below is written to become **one GitHub issue**: a short title, the problem, the change, and a "done when" checklist.

## The big picture

Today the game ends when the pond is alive, about 21 days in. Year One keeps that restoration story exactly as it is, then opens the game up into a full year of 365 days and three places:

- **The pond** keeps running in the background. After restoration it becomes maintenance plus seasonal things to do.
- **Kreos's house** starts plain. Kreos makes it his own with decorations, fixes what the seasons break, and turns the garage into a toy workshop.
- **The market** is the entrepreneurship hub. Kreos sells what the pond and workshop make, buys upgrades, meets friends, helps at their shops, and learns what customers want.

The core loop: **the pond produces goods → the workshop turns them into toys → the market turns goods and toys into coins → coins buy pond automation and house upgrades.**

Learning goals:
- The pond teaches how living systems connect (already in the game).
- The market teaches business and entrepreneurship, starting with **figuring out what customers want** (user research).

Later, the world grows outward from the market (new adventures introduced by characters there), and the second spring adds a garden. Both are out of scope for Year One.

## Rules that carry over

- All farm rules stay in `model.js`: deterministic, no DOM, no clock, no randomness. Every action returns `{ok, msg}`.
- `game.js` only calls actions, shows results, saves and draws.
- Characters have no pronouns: always use the name.
- Old saves must still load (bump `SCHEMA`, migrate in `validate`).
- Pace stays the same: about 21 days to restore the pond.

---

## Phase 1: the year, the places, the economy

### 1. Year calendar and seasons
**Problem:** The game counts days but has no year or seasons, so nothing changes over time after restoration.
**Change:** Add a 365-day year starting on the first day of spring. Spring is days 1–91, summer 92–183, fall 184–274, winter 275–365, then year 2 begins in spring. Show the season and day of the year in the header. The 21-day restoration happens in spring.
**Done when:**
- [ ] `model.js` exposes `season(s)` and `dayOfYear(s)` and `year(s)`
- [ ] Header shows season and day, e.g. "Spring · day 12 of 365"
- [ ] Season change writes a journal line and shows a toast
- [ ] Unit tests cover season boundaries and year rollover

### 2. Seasons change the pond
**Problem:** The pond behaves the same every day of the year.
**Change:** Small seasonal effects in `nextDay`: summer heat raises evaporation and plankton growth and lowers oxygen; fall leaf drop adds sediment; winter slows growth and food needs, and ice forms on cold days (oxygen drops unless a hole is kept open, see 15).
**Done when:**
- [ ] Seasonal modifiers live in `BALANCE.seasons`
- [ ] Pond report explains seasonal causes ("Hot day: water is evaporating faster")
- [ ] A careful player can keep the pond healthy all year
- [ ] Tests run a full simulated year without the pond collapsing under steady care

### 3. Places: Pond, House and Market
**Problem:** Everything happens on one screen with farm tabs.
**Change:** The pond, the house and the market are separate places. A Map button opens an illustrated map; walking between places takes an hour of game time. Each place has its own scene in the main window and only its own tabs. Jobs only work where Kreos is, and each morning starts at the pond.
**Done when:**
- [ ] Map opens from the scene header; home and market are locked until "A living pond"
- [ ] Home shows Kreos's room; the market shows the stalls; each has only its own tabs
- [ ] Travel costs an hour; pond jobs are refused away from the pond with a clear reason
- [ ] Map works by keyboard (Tab, Enter, Escape) and on phones

### 4. Market stall: selling pond goods
**Problem:** Selling eggs and leaves is a button on the farm tab with fixed prices, so it teaches nothing about markets.
**Change:** The market stall sells eggs, mulberry leaves, mulberries and mature fish. Prices follow simple demand: each sale of the same good on the same day lowers its price a little, and it recovers overnight. Market days are busier (more customers, better prices).
**Done when:**
- [ ] Stall shows goods, stock and today's price
- [ ] Selling lowers that day's price; price recovers by the next day
- [ ] Journal records daily sales and earnings

### 5. Pond automation upgrades
**Problem:** Pond care is all manual: top up, aerate, recover mud, gather grass, collect eggs. After restoration this becomes a chore.
**Change:** The market sells upgrades that do one chore automatically every night:
- Rain barrel with float valve: tops up water when it drops below 70
- Solar aerator: runs the aerator every night
- Grass cart: gathers grass every day
- Roll-away nest: collects eggs every morning
- Mud pump: recovers mud when sediment is above 30
**Done when:**
- [ ] Each upgrade costs coins, is bought once, and shows as owned
- [ ] Each runs in `nextDay` and writes what it did to the journal
- [ ] Manual buttons stay available (a player can still do the chore by hand)
- [ ] Tests confirm each upgrade does its chore

### 6. Kreos's house: plain to personal
**Problem:** Kreos has no home in the game.
**Change:** The house starts plain and nondescript. Kreos buys decorations at the market and places them (rug, lamp, bookshelf, plant, painting, curtains, armchair, and seasonal items such as carved pumpkins and lights). The house is mostly about making it his own; it has a simple "cozy" score that rises with decorations.
**Done when:**
- [ ] Home tab shows the room and what is placed in it
- [ ] Decorations are bought once and can be placed or stored
- [ ] Cozy score shown; first decoration gets a journal line

### 7. Seasonal house repairs
**Problem:** Repairs would make the house feel lived-in and tie it to the year.
**Change:** One repair arrives each season: a leaky roof in spring rain, a torn screen door in summer, gutters clogged with leaves in fall, a frozen pipe in winter. A repair costs materials (sticks) and coins. Ignoring it lowers the cozy score until fixed.
**Done when:**
- [ ] Each season's repair appears on a set day and shows on the Home tab
- [ ] Fixing it uses materials and coins and restores the cozy score
- [ ] Tests cover arrival, the penalty, and fixing

---

## Phase 2: the workshop and the entrepreneurship hub

### 8. Garage toy workshop: build your own toy
**Problem:** Kreos only sells raw goods.
**Change:** Fix up the garage to open a workshop. The workshop is a toy builder: the player picks a body (boat, duck, car, top, kite), wheels or not, a paint colour, and a decoration. Pond materials are optional parts (duck feathers, mulberry dye, fish-scale glitter, reed sails) that raise a toy's value. Players name their toys.
**Done when:**
- [ ] Garage repair unlocks the workshop
- [ ] Builder lets the player combine parts freely and see the toy before making it
- [ ] Making a toy uses parts and adds it to inventory
- [ ] Optional pond materials raise value; the toy card says why

### 9. Selling toys at the market
**Problem:** Toys need a place to be sold where customer choice matters.
**Change:** Customers at the market each have tastes (likes boats, likes bright colours, wants something cheap). They buy toys that match. The player sets a price for each toy.
**Done when:**
- [ ] Toys can be priced and put on the stall
- [ ] Customers choose by taste and price; unmatched toys stay unsold
- [ ] Daily sales summary shows what sold, what didn't, and to whom

### 10. User research: finding out what customers want
**Problem:** The main business lesson is user research, and the player needs tools to do it.
**Change:** Three research methods at the market, each giving a different kind of clue:
- **Interviews:** talk to a customer and ask a question from a short list (What do you like to play with? What would you pay?)
- **Surveys:** hand out a quick survey; results come back the next day as a simple tally
- **Observation:** watch the stall for an hour and see which toys people pick up, look at and put down
Findings go into a research notebook that the workshop can show while building.
**Done when:**
- [ ] All three methods work and cost time (an hour on the clock), not coins
- [ ] Notebook keeps findings and shows them in the workshop
- [ ] Toys built from research sell measurably better in tests

### 11. Helping friends at their shops
**Problem:** Friends visit the pond, but there is nowhere to help them back.
**Change:** Friends run shops at the market. Some days a friend asks for help. First shop: an ice cream shop where Kreos helps invent a new flavor: research what customers want, combine ingredients (including mulberries from the pond), test it, and see how it sells.
**Done when:**
- [ ] A friend's request appears on the Market tab on set days
- [ ] The ice cream flavor activity works start to finish
- [ ] Helping earns coins and friendship, and the new flavor stays on the shop's menu

### 12. Market festivals and events
**Problem:** The year needs moments to look forward to.
**Change:** An events calendar at the market:
- Spring festival (spring)
- 4th of July: a friend asks Kreos to help design the fireworks show; the crowd's reaction is a mini research moment (summer)
- Summer concert (summer)
- Harvest festival (fall)
- Winter lights market (winter)
Festival days bring more customers and special requests.
**Done when:**
- [ ] Events show on a calendar with their dates
- [ ] Each event changes the market for its day
- [ ] The fireworks design activity works start to finish

---

## Phase 3: seasonal things to do

### 13. Spring
- [ ] Babies: ducklings hatch, and carp spawn fry if welfare is high
- [ ] Spring cleanup: litter and branches return after winter to tidy
- [ ] Restock and check the systems after winter
- [ ] Spring festival at the market (see 12)
- [ ] (Year 2) Plant a garden: noted, not built in Year One

### 14. Summer
Summer is market-heavy, so pond activities stay light.
- [ ] Fishing with a catch limit: overfishing drops the pond's balance, which is the lesson
- [ ] Heat waves: watch oxygen and water
- [ ] Mulberry harvest (fruit for the market and the ice cream shop)

### 15. Fall
- [ ] Rake leaves: leaves on the pond add sediment, raked leaves become compost
- [ ] Jump in the leaf pile
- [ ] Carve pumpkins to decorate the house
- [ ] Throw a football with a visitor

### 16. Winter
- [ ] Keep a hole in the ice so the fish get oxygen
- [ ] Ice fishing (with the catch limit)
- [ ] Build a snowman
- [ ] Decorate the house with lights
- [ ] Buy presents for friends, or give toys from the workshop

### 17. Seasonal art and music
- [ ] Scene palettes for each season (spring green, summer gold, fall orange and red, winter snow and ice)
- [ ] One music track per season

### 18. Save migration to schema 3
- [ ] New state (calendar, market, house, workshop, research) loads from and migrates schema 1 and 2 saves
- [ ] Import and export still work
- [ ] Tests load an old save and play on

---

## Open questions

- **A 365-day year at the current pace** is long (a day takes about 3 minutes). Options: keep it and let Sleep skip calm days, or add "skip to the next event". Decide after playtesting Phase 1.
- **Travel time:** an hour each way is a first guess; it may feel slow once a year has 365 days.
- **Prices and costs** in this document are first guesses for playtesting.
