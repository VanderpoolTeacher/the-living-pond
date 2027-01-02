# The Living Pond: Year One design

Feature plan for the next version of The Living Pond (Super Cool Kit). Each numbered section below is written to become **one GitHub issue**: a short title, the problem, the change, and a "done when" checklist. Phase 0 (sections 19–29) holds fixes from a playtest of version 1.0. Sections 30–33, 35 and 36 were added to Phase 1 later, for the seasonal look, seasonal care, ducks in winter and seasonal friends.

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
- [x] `model.js` exposes `season(s)` and `dayOfYear(s)` and `year(s)`
- [x] Header shows the season, e.g. "Spring"; its tooltip shows the day, e.g. "Day 12 of 365" (the Day badge already shows the game day)
- [x] Debug: press "/" and type a season name, or a day of the year (e.g. 240 or "day 240"), to jump there
- [x] Season change writes a journal line and shows a toast
- [x] Unit tests cover season boundaries and year rollover

### 2. Seasons change the pond
**Problem:** The pond behaves the same every day of the year.
**Change:** Small seasonal effects in `nextDay`: summer heat raises evaporation and plankton growth and lowers oxygen; fall leaf drop adds sediment; winter slows growth and food needs, and ice forms on cold days (oxygen drops unless a hole is kept open; for now the aerator keeps the hole open, and section 16 adds a hand-cut hole).
**Weather:** some days bring weather, picked from the day number so the same day always has the same weather: spring rain (tops up the pond), summer hot days (more evaporation, less oxygen), fall windy days (more leaves and sediment), and winter ice or snow. Spring keeps the old rules, so the 21-day restoration is unchanged. Cogi's forecast already shows tomorrow's weather.
**Temperature:** the air temperature follows a smooth curve over the year (around 80°F in midsummer, into the teens in midwinter) plus slow waves, so cold snaps and mild spells last several days. Winter weather comes from it: bitter days (20°F or below) and snow only below freezing; summer hot days are the hottest runs. The water lags the air and stays at or above 32°F. The Pond condition card shows both ("Air 12°F · Water 32°F").
**Ice and snow:** ice grows while the last three days average below freezing and melts while they average above, so the pond freezes over a stretch of cold, stays frozen through midwinter and thaws over a range in late winter and early spring, without flip-flopping. Snow is kept as a depth: every snowy day adds 1 to 3 inches, it stays put at or below freezing and only melts on days above freezing (faster the warmer); the ground is fully white from about 6 inches. The thermometer's tooltip shows the depth.
**Done when:**
- [x] Seasonal modifiers live in `BALANCE.seasons`
- [x] Pond report explains seasonal causes ("Hot day: water is evaporating faster")
- [x] A careful player can keep the pond healthy all year
- [x] Tests run a full simulated year without the pond collapsing under steady care

### 3. Places: Pond, House and Market
**Problem:** Everything happens on one screen with farm tabs.
**Change:** The pond, the house and the market are separate places. A Map button opens an illustrated map; walking between places takes an hour of game time. Each place has its own scene in the main window and only its own tabs. Jobs only work where Kreos is, and each morning starts at the pond.
**Done when:**
- [x] Map opens from the scene header; home and market are locked until "A living pond"
- [x] Home shows Kreos's room; the market shows the stalls; each has only its own tabs
- [x] Travel costs an hour; pond jobs are refused away from the pond with a clear reason
- [x] Map works by keyboard (Tab, Enter, Escape) and on phones

### 4. Market stall: selling pond goods
**Problem:** Selling eggs and leaves is a button on the farm tab with fixed prices, so it teaches nothing about markets.
**Change:** The market stall sells eggs, mulberry leaves, mulberries (ripe on full-grown trees, days 60–183) and grown fish pairs (more than the gate pays; the price drops faster per pair). Prices follow simple demand: each sale of the same good on the same day lowers its price a little, and it recovers overnight. Market days are busier (more customers, better prices).
**Done when:**
- [x] Stall shows goods, stock and today's price
- [x] Selling lowers that day's price; price recovers by the next day
- [x] Journal records daily sales and earnings

### 5. Pond automation upgrades
**Problem:** Pond care is all manual: top up, aerate, recover mud, gather grass, collect eggs. After restoration this becomes a chore.
**Change:** The market sells upgrades that do one chore automatically every night:
- Rain barrel with float valve: tops up water when it drops below 70
- Solar aerator: runs the aerator every night
- Grass cart: gathers grass every day
- Roll-away nest: collects eggs every morning
- Mud pump: recovers mud when sediment is above 30
**Done when:**
- [x] Each upgrade costs coins, is bought once, and shows as owned
- [x] Each runs in `nextDay` and writes what it did to the journal
- [x] Manual buttons stay available (a player can still do the chore by hand)
- [x] Tests confirm each upgrade does its chore

### 6. Kreos's house: plain to personal
**Problem:** Kreos has no home in the game.
**Change:** The house starts plain and nondescript. Kreos buys decorations at the market and places them (rug, lamp, bookshelf, plant, painting, curtains, armchair, and seasonal items such as carved pumpkins and lights). The house is mostly about making it his own; it has a simple "cozy" score that rises with decorations.
**Done when:**
- [x] Home tab shows the room and what is placed in it
- [x] Decorations are bought once and can be placed or stored
- [x] Cozy score shown; first decoration gets a journal line

### 7. Seasonal house repairs
**Problem:** Repairs would make the house feel lived-in and tie it to the year.
**Change:** One repair arrives each season: a leaky roof in spring rain, a torn screen door in summer, gutters clogged with leaves in fall, a frozen pipe in winter. A repair costs materials (sticks) and coins. Ignoring it lowers the cozy score until fixed.
**Done when:**
- [x] Each season's repair appears on a set day and shows on the Home tab
- [x] Fixing it uses materials and coins and restores the cozy score
- [x] Tests cover arrival, the penalty, and fixing

### 30. Seasonal look: the scene follows the season
**Problem:** The pond scene looks the same all year. In winter Kreos talks about ice while the grass is summer green.
**Change:** The scene's colours come from a palette per season: fresh green spring, golden summer, orange and red fall, and pale winter with snow and grey-blue water. Grass, trees, reeds, the bank, the water and the light all take their colour from the palette.
**Done when:**
- [x] Each season has its own palette for grass, trees, reeds, bank, water and light
- [x] The House and Market scenes follow the season too
- [x] Reduced-motion players see the same colours

### 31. Seasonal changes you can see
**Problem:** The season rules change the pond, but nothing on screen shows it.
**Change:** Physical changes appear in the scene: winter clothes on Kreos and the visitors; ice on the pond on icy days, with an open hole where the aerator runs; snow drifts that spread over the ground in winter, with snow building up on the fence rails and posts, the duck house roof and bare branches; fallen leaves on the grass and floating on the water in fall; bare mulberry trees in winter; ripe mulberries on the trees in berry season; rain falling on rainy days; and heat shimmer on hot days. The water line already drops as water evaporates.
**Done when:**
- [x] Ice builds up over cold nights: a rim along the banks that closes in toward the middle, thawing a little on calm days; the oxygen penalty grows with the ice, and the aerator keeps a hole open once the ice reaches it (it starts small and widens over about six hours)
- [x] The stream freezes as winter sets in and thaws with the pond: its flow, ripples and inflow stop, and ice (snowy in deep winter) covers it out to the pond
- [x] Winter shows snow; fall shows fallen and floating leaves
- [x] Mulberry trees are bare in winter and show fruit when it is ripe
- [x] Rainy, snowy and hot days show rain, falling snow and shimmer
- [x] Snow piles up on the ground from each snowy day, thaws a little on calm days, and melts in early spring
- [x] In winter Kreos and the visitors wear scarves and woolly hats (Efikas keeps the horn out)
- [x] Winter tricks: on a completely frozen pond, rock skipping becomes ice skating (Kreos walks to a mulberry, laces up his skates, walks to the edge, skates a figure-eight that leaves a trail, and glides back); when the ground is fully white, dancing becomes a snow angel that stays in the snow for the day
- [x] Bare trees cast small, blue-grey shadows on snow
- [x] Wildflowers, monarch butterflies, lily flowers and fireflies come and go with the season; the garden rests under snow in winter
- [x] All drawn from game state (no randomness in the model); reduced motion turns off falling rain and shimmer

### 32. Gradual season changes
**Problem:** Changing the whole look on the first day of a season would feel like a switch, not a year.
**Change:** Seasons blend over about ten days on each side of a season change. Trees turn colour through fall and drop their leaves toward winter, snow builds up over the first weeks of winter and melts in early spring, and spring green comes in slowly.
**Done when:**
- [x] The palette blends between seasons over about ten days
- [x] Tree colour and leaf cover change gradually through fall: turning from about day 186, dropping from day 222 (leaves drift down from the crown), bare by day 268
- [x] Snow cover grows through early winter and melts in early spring
- [x] Jumping seasons with the "/" debug box shows the right in-between look

### 33. Care tasks change with the season
**Problem:** The Care card has the same three jobs all year (top up, aerate, recover mud), so the seasons change the pond but not what Kreos does about it.
**Change:** Each season has its own care jobs, once a day each like today:
- Spring: top up water, aerate, recover mud (as now)
- Summer: those three (shading the pond was removed in 1.2.2: it looked odd, and hot days were made a little gentler to match)
- Fall: those three, plus **Skim leaves**: falling leaves don't add sediment that day, and the skimmed leaves go on the compost as mud
- Winter: the stream is frozen and the pond is too cold to dig in (the bottom itself never freezes), so topping up and recovering mud wait for spring (the rain barrel and mud pump rest too). The bank grass is dormant under the snow: no gathering grass (by hand, by Oulik or by the grass cart), and common and grass carp stop eating until spring (1.66). Bare mulberries can't be picked, the frozen ground means no spreading mud on the trees or planting new ones until spring, and visitors don't ask for grass or leaves. **Aerate** keeps a hole in the ice, and **Clear snow off the ice** on icy or snowy days lets light in, so oxygen and plankton hold up
**Done when:**
- [x] The Care card shows that season's jobs; jobs that rest in winter say why
- [x] Each new job changes that night's pond in `nextDay`, and Kreos's tips point to it on the right days
- [x] The first winter morning, Cogi stops by (once per pond) to explain what winter brings: the frozen stream and bottom, ice and aerating, sweeping snow, slower fish, and snow that melts in spring
- [x] Tests cover each job and the winter rests

### 35. Ducks in winter
**Problem:** Ducks behave the same all year: they lay two eggs a night, eat one pellet, and swim on the pond even when it is frozen (drawn paddling on the ice).
**Change:**
- Once the pond is mostly frozen, the ducks stay on the bank, even with "Ducks on the pond" on, so they stop adding plankton and dirt to the water; Kreos says why
- Short winter days mean fewer eggs: one egg every other night in winter, back to normal in spring
- They eat more to keep warm: 2 pellets a day in winter
- The duck house gets snow on its roof, and the ducks huddle close together on the bank
**Done when:**
- [x] Ducks leave the pond when the ice covers most of it, and go back when it thaws
- [x] Winter laying and feeding follow the rules above, and the Feed tab shows the winter pellet need
- [x] Snow on the duck house roof; ducks huddle in winter
- [x] Tests cover frozen-pond access, winter laying and feeding

### 36. Friends follow the seasons
**Problem:** Apart from Cogi's winter talk and their winter clothes, the friends act the same all year: the same requests, the same help, the same greetings.
**Change:**
- **A talk to open each season**, the first time it comes: Efikas for summer (heat, oxygen, fireflies), Slim for fall (leaves turning and falling, skimming, storing grass for winter), Cogi for winter (as now), and Oulik for spring from year 2 (the thaw, grass and leaves coming back)
- **Requests follow the season:** spring grass, eggs and pellets; summer mulberries (once a tree bears fruit), grass, eggs and pellets; fall leaves (while the trees still have them), grass, eggs and pellets; winter pellets and eggs. Eggs pay more in winter, when the ducks lay less
- **Friend help follows the season:** Oulik gathers grass, but in winter brings straw for the duck house so the ducks lay that night; Slim hauls mud, but in fall rakes leaves out of the pond (no leaf sediment that day, +2 mud) and in winter sweeps snow off the ice; Efikas stirs the water, but in winter breaks a hole in the ice; Kwaai brings pellets all year
- **Seasonal small talk:** each visitor greets Kreos with a line about the season or the day's weather
**Done when:**
- [x] Each season's opening talk shows once per pond (spring from year 2), saved with the game
- [x] Visitor requests and rewards follow the season, and nobody asks for something the season can't give
- [x] The Friends tab shows each friend's help for the current season, and it works in `nextDay`
- [x] Visitors greet with a seasonal or weather line
- [x] Tests cover the seasonal requests and each seasonal help

---

### 37. Winter balance (from a playtest through the end of winter)

A simulated winter (days 250 to 372) showed that winter had no stakes: an untended pond lost no fish. These changes give it some, and make it more true to life.

- [x] Snow on the ice blocks the light, so plants under it stop making oxygen; a pond sealed under ice with no hole keeps losing oxygen. An untended winter pond now loses fish after about ten days; aerating and clearing snow keeps them all.
- [x] Grass carp live on grass stored before winter. Without it they lose condition (they get thinner) each night.
- [x] Under a solid lid of ice the deep water reads 39°F, with a tooltip saying why fish make it through.
- [x] Two midwinter thaws (around days 318 and 347) soften the snow and thin the ice. Melting is slower, so spring melt takes a couple of weeks.
- [x] Winter visitors ask for one egg (ducks lay one every other night), paying 8 coins.
- [x] Kreos's working day follows the daylight: out around sunrise, home about three hours after sunset. Sleeping wakes the game just before he heads out.
- [x] Debug jumps land at 9 AM.
- [x] At most one fish dies a night, so a slide into bad water gives the player time to act (an untended pond still empties, but over two to three weeks instead of about ten days).

### 38. Places drawn like the pond
The house, the market and the map are painted on the scene canvas in the same cozy style as the pond, and follow the season, snow, weather and time of day.
**Done when:**
- [x] The market: a cobbled square, three stalls with striped awnings, shops behind (bakery, books, café), friends keeping shop
- [x] The map: the pond with the house and a garage right beside it, the market down the path; walk times removed
- [x] Scene changes crossfade (travel, bedtime, nightfall at home, morning)
- [x] The place title shortens to "Pond", "House" or "Market" when it would wrap on a small screen

### 39. Market hours, lights and evening
The market keeps shop from 9 AM until 3 hours after sunset, so it closes earlier in winter. The hardware store and the grocery store are open from 7 AM to 7 PM all year (`shopsOpen`). Kreos can walk around the shopping center at any time; outside those hours the doors are locked.
**Done when:**
- [x] Travel and selling are refused while it is closed, with the hours; the map shows "Market (closed)"
- [x] String lights, lantern posts and lit shop windows come on at sunset; a sign on Kreos's counter shows closing time
- [x] Shoppers stroll between the stalls and stop to look
- [x] As the lights come on, the shoppers wave and walk home one by one, then Oulik and Cogi close up and follow
- [x] At closing Kreos walks off last, then the game takes him home
- [x] Test: hours, refusals, closing sends Kreos home, earlier closing in winter

### 40. Pellet delivery
A standing order at the pond supply stall: 6, 12 or 18 pellets arrive in the morning whenever stock is under 2 days of feed for the carp and ducks, paid on arrival; skipped (with a note) if Kreos can't pay.
**Done when:**
- [x] Set up or stop only at the market while it is open; no game time used
- [x] The order is saved
- [x] Test: delivery comes when low, not when stocked, not without coins

### 41. Building materials at the market
Yard sticks run out once the yard is tidy, which left repairs unfixable. The home goods stall sells building materials (3 coins each).
**Done when:**
- [x] Buy 1 or 3 at the stall; repair messages say where to get more
- [x] Test: buy materials, then fix the leaky roof

### 42. Kreos's house: open plan and a bedroom
**Done when:**
- [x] One open room: kitchen (fridge, stove, sink under a window), a dining table with four chairs and a hanging lamp, and the living room
- [x] Perspective floorboards, kitchen tiles, crown molding and wainscoting; a painted front door with a doormat; the bookshelf stands in front of the curtain
- [x] Tap the front door to open the map
- [x] At night Kreos walks home from the pond and the house shows his bedroom: tucked in bed, a nightstand lamp, the moon through the window with phases on a 29.5-day cycle
- [x] No fireflies indoors, including in the sleep animation

### 43. The bookshelf
**Done when:**
- [x] Tap the bookshelf (or Read a book on the Home tab): Kreos walks to the shelf, takes a book, sits in the armchair and the passage opens; he walks back when it closes. No armchair: he reads standing.
- [x] No reading at night
- [x] About 1,000 passages, audited for 5th to 8th graders: Alice, Buster Bear, Stories to Tell to Children, The Parent's Assistant, 22 hand-picked sea passages from Moby-Dick, and 8 hand-picked quotes. Made by `scripts/extract_passages.py` and `scripts/audit_passages.py`; loads the first time a book is opened.

### 44. Rain gear
On rainy days Kreos and his friends wear a raincoat, rubber boots and a sou'wester outdoors, each in their own colour (Efikas skips the hat for the horn). Not indoors.
**Done when:**
- [x] At the pond, the market and on the map

### 45. Mulberries like real life
**Done when:**
- [x] Ripe in July and August (days 103 to 165); visitors only ask for them then
- [x] Picked fruit keeps 2 days, then goes soft onto the compost (+1 mud); the stall and the Farm tab warn on the last day
- [x] Mulberries sell for 6 a cup; leaves go to the café for tea at 2 (1 at the gate)
- [x] Test: season, prices, spoiling

### 46. Pond readings explain themselves
**Done when:**
- [x] Each pond reading shows a tip on hover, focus or tap: what it means and how to fix it, matching the rules

### 47. Upgrades show on the chores they do
**Done when:**
- [x] A chore's button carries an "auto" tag when an upgrade does it nightly (rain barrel, solar aerator, mud pump, grass cart, nest); the button still works

### 48. Smaller changes
- [x] Travel between places takes no game time
- [x] The ducks-on-the-pond checkbox works at once, even while Kreos is busy

## Phase 2: the workshop and the entrepreneurship hub

### 8. Garage toy workshop: build your own toy
**Problem:** Kreos only sells raw goods.
**Change:** Fix up the garage to open a workshop. The workshop is a toy builder: the player picks a body (boat, duck, car, top, kite), wheels or not, a paint colour, and a decoration. Pond materials are optional parts (duck feathers, mulberry dye, fish-scale glitter, reed sails) that raise a toy's value. Players name their toys.
**Done when:**
- [x] Garage repair unlocks the workshop
- [x] Builder lets the player combine parts freely and see the toy before making it
- [x] Making a toy uses parts and adds it to inventory
- [x] Optional pond materials raise value; the toy card says why

### 9. Selling toys at the market
**Problem:** Toys need a place to be sold where customer choice matters.
**Change:** Customers at the market each have tastes (likes boats, likes bright colours, wants something cheap). They buy toys that match. The player sets a price for each toy.
**Done when:**
- [x] Toys can be priced and put on the stall
- [x] Customers choose by taste and price; unmatched toys stay unsold
- [x] Daily sales summary shows what sold, what didn't, and to whom

### 49. The garage is a place: clean it out, find a treasure
**Problem:** The garage was only a panel of buttons. Fixing it up changed nothing on screen.
**Change:** The garage is its own place, beside the house on the map. It starts dim and full of 17 pieces of junk, on the floor and on its one shelf. Kreos clears it like the litter at the pond: tap a piece (or use the button) and Kreos carries it out of the big door, out of sight, and comes back empty-handed. Boards are building materials, cans and bottles recycle for a coin, and takes 20 minutes, so the whole job takes about 6 hours and fits in a day. One of six treasures, picked at random, is hidden in one of the five floor boxes or the two things on the shelf (never in the rest of the junk). It turns up by the last hiding place and Kreos puts it on top of the garage shelves, where it stays. The garage has one shelf to start with. Once the junk is gone and the workshop is paid for, Kreos goes out and brings in each piece, one at a time: the workbench, the toolbox (already indoors), the pegboard and tools, more shelves, a box of jars that fill with pond materials, and the paint, two cans at a time. Progress is saved if night falls partway.
**Done when:**
- [x] The garage is on the map and has its own scene before and after the workshop
- [x] The workshop can't be set up until all the junk is cleared
- [x] Exactly one treasure turns up per farm, at random, and survives a save
- [x] Finished toys stand on the shelf; toys on the stall don't

Toys put up for sale stand on a display in front of Kreos's stall at the market, each with its price.

### 50. Mornings start in the house
Kreos goes to bed at home, so each new day starts at home too. Before the house opens, mornings still start at the pond. The Home tab has buttons to the pond and the garage.

The living room has the kitchen on the right, with a door to the garage at its far end: tap it and Kreos walks through (the garage is to the right of the house on the map). The same door is on the garage's left wall, and leads back.

### 51. Friends help define the market
**Problem:** Shoppers decide overnight, so the player has little to go on when choosing what to make and what to charge.
**Change:** While there are toys on the stall, two of Kreos's friends come by each day (three on market day, and all five within three days). Each looks at one toy and says what they think. If it suits them and the price is right, they buy it, and say if they would have paid more. If it costs too much, they name the price they'd pay and the player can take the offer or keep the price. If it isn't for them, they say what would be. Every sale to a friend gets people talking: today's shoppers will pay 1 coin more (up to 3). Each friend also gives a tip about one of today's shoppers. Everything learned is kept in Kreos's notebook, shown at the market and in the workshop. This is a first step toward section 10.
**Done when:**
- [x] Friends walk over, judge a toy, and buy, make an offer or pass, following their own tastes
- [x] Tips are about shoppers who really come that day
- [x] The notebook survives a save and shows in the workshop

### 52. Money log
**Problem:** Coins went up and down with no record of why. The journal mentions some sales, but not what was spent.
**Change:** Every coin in or out goes through one function (`pay`), which records it by day and by what it was for. The Guide tab shows the last 7 days: what came in, what went out, what earned the most, where the coins went, and a day-by-day list. Tapping the coins at the top opens it. The log keeps 30 days in the save.
**Done when:**
- [x] The log always adds up to the coins Kreos has (tested with thousands of random actions)
- [x] It survives a save; older saves start a new log

### 53. Every tab fits on one screen
**Problem:** The Market panel had grown to four screens of scrolling, the Guide to five, and the garage to almost three.
**Change:** Each place has its own tabs: Sell, Toys, Supplies, Home goods and Notebook at the market (tapping a stall opens its tab); Garage, Shelf and Notebook in the workshop. The Guide is five short pages. Things Kreos owns or has none of to sell shrink to one line, and house items are small tiles. Rule for later features: if a panel outgrows one screen, split it.
**Done when:**
- [x] Every tab fits on one screen on a developed farm at 1100 by 820, except the money log, long lists of toys and older journal entries

### 54. Automatic building supplies
Like the pellet delivery: at the home goods stall, the player picks how many building materials to keep (3, 6 or 12). Each morning Kreos is topped up to that number, and the coins are taken automatically. If there aren't enough coins, it buys what it can. The journal and the money log record every purchase.

### 55. Music in each place
**Rule: the music is diegetic.** It always comes from something in the place you can see: a record player, a boombox, a DJ. If nothing in a place plays music, that place is quiet. New places and new music follow this rule.

The pond has its record player in the corner. The house gets one too: a **record player** at the home goods stall (35 coins, cozy +8) that sits behind the armchair. The garage has an **old-school boombox**, found under the box of wrapping paper on every farm while Kreos clears out the junk. The market has **DJ Efikas** at a booth in the front of the square (Efikas is the DJ now, not a market-day shopper). Tapping any of them (or the button in that place's tab) opens a list of the songs to pick from, or stop the music. Each one remembers its own song, so walking from the market to the house changes the music.

**Albums (2.4.1).** Every song is on an album (`ALBUMS` in game.js). The house, the garage, the DJ and the record shop ask for the album first and then the song. When a song ends, the next one on the same album starts.

The skate park has the crew's own **boombox**, between the rail and the ramp. It only plays the skate album: "Sunset Groove", Michael's song from the skate video. A tap plays it or stops it. It stays out in the winter, when the crew is away.

Quiet places: the house before the record player (and while Kreos sleeps), the garage before the boombox, the market after the DJ packs up at dusk, the shopping center, the woods and the cave (just the birds and the wind). The top music button still turns all music on or off; pressed in a quiet place, it says why it's quiet there.

**Rain you can hear.** On rainy days the rain makes a soft hiss (made in the browser, no sound file): full outdoors at the pond, the market, the woods and the shopping center, a duller patter inside the house and the garage, nothing in the cave. It goes with the music button. And as a gag, the pond's record player gets its own little striped umbrella in the rain.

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
- [x] Plant a garden (1.16): two gardens beside the house, a vegetable garden and a flower garden, once the grocery store opens (300 coins of market sales). Healthy pond water and pond mud make plants grow faster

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

### 17. Seasonal music
- [ ] One music track per season (the seasonal look is now in Phase 1, sections 30 to 32)

### 18. Save migration to schema 3
- [ ] New state (calendar, market, house, workshop, research) loads from and migrates schema 1 and 2 saves
- [ ] Import and export still work
- [ ] Tests load an old save and play on

### 34. Each year's seasons arrive a little differently (do this last)
**Problem:** Every pond has the same year: the same weather on the same days, leaves turning on day 186, the first ice on day 276, berries from day 60. After one year a player knows exactly what comes when.
**Change:** Give each pond a seed, chosen when the pond is started and kept in the save. The seed shifts when seasonal things happen and reshuffles the weather, within sensible limits:
- Weather days (rain, hot days, windy days, ice, snow) follow the seed instead of the day number alone
- Timings move by a few days each year: leaves turning and dropping, first snow and ice, the melt, berry ripening, fireflies, budding in spring
- Occasional surprises: an early cold snap, a late warm spell, a dry or wet summer
The model stays deterministic: the same seed and day always give the same result, so Cogi's forecast, tests and saved games stay exact. Year 2 uses the seed again with the year number, so each year of the same pond differs too.
**Done when:**
- [ ] New ponds get a seed; older saves get one when they load; preview and tests can set it
- [ ] Weather and seasonal timings read the seed (`seasonLook`, `snowCover`, `iceCover`, berry and firefly seasons)
- [ ] Shifts stay within limits (no snow in summer, no leaf drop in spring); season boundaries stay fixed
- [ ] Tests: the same seed gives the same year; different seeds give different years; a careful player still keeps the pond healthy across many seeds
- [ ] The "/" debug box can show and set the seed

---

## Phase 0: playtest fixes for version 1.0

From a first-time playthrough of the live game (version 1.0) on 11 December 2026, from day 2 to all seven milestones on day 20. These fix the current game, so they can ship before Year One.

### 19. Kreos's tips match what the player can do
**Problem:** The tip line sometimes asks for things the game refuses. On day 3 Kreos says "Add the other feeding roles: silver carp, grass carp, bighead carp", but those unlock on days 4, 5 and 7. While the pond is still filling, "The water is getting low. Top it up." shows, and Top up water answers "The gate is already open."
**Change:** The objective picks the next thing the player can actually do today. Locked goals name the day they unlock ("Grass carp can come on day 4"). The low-water warning is skipped while the pond is filling.
**Done when:**
- [ ] The objective never names an action that is refused that day
- [ ] No "top it up" warning while `flags.filling`
- [ ] Tests cover the objective on days 2–7 of a fresh game

### 20. Show why buttons are locked
**Problem:** Locked buttons (fish before their day, duck house before day 7, Give with too few items) look greyed out but still take a click, and the reason only appears in a toast after clicking. The FISH tab says nothing about why everything is grey before the pond is half full.
**Change:** Each locked button shows its reason under it, or a small lock and "Day 4" label, without needing a click. Give buttons are disabled when you're short and show "You have 0 eggs" in the button itself.
**Done when:**
- [ ] Every locked action shows its reason without a click
- [ ] Locked buttons use `aria-disabled` and explain themselves to screen readers
- [ ] Give can't be pressed without enough items

### 21. Make Sleep findable
**Problem:** Kreos says "let a day pass (or Sleep)", but the Sleep button is hidden until about 10 PM. A new player looks for it in the tabs and the Guide.
**Change:** Show Sleep all day, disabled before evening with "Sleep opens at 10 PM", or explain it in the first-day tips and the Guide.
**Done when:**
- [ ] A first-time player can find Sleep before night falls
- [ ] The Guide mentions Sleep

### 22. Prices and resource counts are clear and current
**Problem:** "Build the duck house (25)" and "Plant (10)" don't say whether they cost coins or building materials. The materials count disappears after the pond is restored, so the player can't tell whether they can afford the duck house. Counters also lag: after a pickup, "Materials: 1" and "11 left" stay the same until a later refresh, though the toast says "+1 building material."
**Change:** Prices show a coin or stick icon. The materials count stays visible in the header or on the Farm tab. Re-render the panel when a queued job finishes, not only when it starts.
**Done when:**
- [ ] Every price shows its currency
- [ ] Materials stay visible all game
- [ ] Yard count, materials and coins change the moment the toast appears

### 23. Visitor dialogs don't swallow clicks
**Problem:** Oulik's five-page intro pops up while the player is pressing "Pick up the next piece", so the clicks are lost, and five pages is long for a first visit.
**Change:** Wait until Kreos is idle and the player hasn't clicked for a moment before opening a dialog. Cut the intro to two pages; the rest can go in the Guide.
**Done when:**
- [ ] No dialog opens within a second of a player click
- [ ] Oulik's intro is two pages or fewer

### 24. Feeding is visibly happening
**Problem:** Daily feeding is checkboxes with no "Feed now" action, so a new player isn't sure the fish ate.
**Change:** Each morning report says what was fed ("Fed 2 pellets to common carp, 2 grass to grass carp, 1 pellet to ducks"). The Feed tab shows how many days the supplies will last.
**Done when:**
- [ ] The morning report lists what was fed
- [ ] The Feed tab shows days of pellets and grass left

### 25. Explain the welfare heart and the record player
**Problem:** The heart in the header appears mid-game with no explanation, and the "Tap to play" box in the yard turns out to be a record player.
**Change:** First-time toasts for both: "This heart is your fish's welfare" and "Kreos's record player: tap to change the song."
**Done when:**
- [ ] Each shows a one-time explanation the first time it appears or is tapped

### 26. Recovering mud is reachable without Slim
**Problem:** Sediment stayed between 0 and 10 for the whole game, so Recover mud always said "Not enough sediment to recover yet." The "Nothing wasted" milestone only worked because Slim the bear can haul mud. A player who hasn't met Slim is stuck and isn't told why.
**Change:** Lower `B.mud.minSediment`, or let more waste build up, and tell the player how to raise sediment ("Common carp leftovers build sediment. Come back in a few days.").
**Done when:**
- [ ] A balance test reaches "Nothing wasted" without Slim by about day 10
- [ ] The refusal message says how to build sediment

### 27. The healthy streak explains itself
**Problem:** The goal hides its thresholds (welfare 65+, oxygen 45+) until the streak starts. Buying new fish silently resets the streak: `farmComplete` needs every fish half grown, so a new pair sets it to 0 with no note. In the playtest, silver carp bought on day 14 reset the streak from 2 to 0 overnight.
**Change:** Put the thresholds in the Guide milestone text. Explain a reset with the reason ("New silver carp are still growing, so the streak starts again when they're half grown"), or don't count new fish against the streak.
**Done when:**
- [ ] The Guide states all streak conditions
- [ ] Every reset has a note naming its cause
- [ ] Test: buying fish mid-streak gives a clear note, or keeps the streak

### 28. Visitor requests and selling don't clash
**Problem:** Kwaai asked for 2 eggs right after the player sold them all, so the request couldn't be met. (Disabling Give when you're short is covered in 20.)
**Change:** Cogi's forecast or the Friends tab mentions tomorrow's request. Sell eggs keeps back enough for today's visitor, or warns first.
**Done when:**
- [ ] Tomorrow's request is visible the day before
- [ ] Selling warns when it would leave too little for today's visitor

### 29. Celebrate finishing, and quiet old warnings
**Problem:** When the last milestone lands, the tip line just changes to "Your pond is alive. Keep growing, or start a new pond." There's no celebration. The "Plant plankton is blooming" warning stayed for about 10 days while the farm stayed healthy.
**Change:** A finish dialog with Kreos, the day count and the milestones, with options to keep playing or start a new pond. Downgrade the bloom warning to a tip once the streak shows the farm is healthy.
**Done when:**
- [ ] Earning "A living pond" opens a celebration dialog once
- [ ] The bloom message isn't shown as a warning during a healthy streak

---

## Open questions

- **A 365-day year at the current pace** is long (a day takes about 3 minutes). Options: keep it and let Sleep skip calm days, or add "skip to the next event". Decide after playtesting Phase 1.
- **Travel time:** decided: travel takes no game time (section 48).
- **Prices and costs** in this document are first guesses for playtesting.
- **Time stops when the page isn't drawing.** The clock runs on `requestAnimationFrame`, so it pauses in a hidden tab. That's fine for a player at the screen, but a "Paused" label might help when someone comes back to a background tab.

## The light on the map, and weather through every opening (1.9.1)

- The map takes the same light as the pond: pink at dawn, plain by day, orange and purple at dusk, deep blue at night, with lamps lit at the house, the shops and the market. It keeps changing while the map is open.
- When it rains or snows, it shows through the living-room window, the little kitchen window and the garage's big door. Reduced motion turns the falling drops off, as before.
- The you-are-here pin stands on the place's name.
- **Dragon egg, first step (issue #73):** once Kreos has it, the egg sits on a cushion on his bedroom dresser and glows at night. For now only the debug box gives it ("dragon egg"). Finding it in the cave, learning about dragons, hatching it and dreaming into the fantasy world are still to come.

## Wins and losses in the cave (1.9.2)

- **Winning:** the creature's piece and its fantasy coins burst out, bounce on the floor and fly to Kreos, then words over his head say what he got. The model counts them at once; the animation only shows it.
- **Losing:** when the hearts run out they drop off the screen, Kreos tips over and the creature dances. Then "Game over" with Try again (back in as the same role, from the entrance) or Back to the woods. Time stands still meanwhile. He keeps his coins and pieces.
- The rune circle chalked on the cave floor is gone.
- The dark puddle is gone too (it looked like a hole), and the rocks round the tunnels are greyer so they stand out from the floor.
- **On the map, Kreos is outside (1.9.2):** while the map is open the side panel only offers places to go and the Guide. Nothing inside the place he left can be used until he goes back in.
- **The egg's dream (1.9.2, issue #73):** at night, tapping the egg (or "Touch the dragon egg") lets Kreos pick warrior or magician and dream himself into the Imagination Realm, which starts in a village (below). Waking up, or the sun coming up, puts him back in bed. Coins and pieces he wins are his to keep.
- **Sticks in the woods (1.9.2):** one lies in every clearing, with a glint. Tap it (or "Pick up a stick") and Kreos carries it. Only with a stick in his hand can he go into the cave as a warrior or a magician; without one he can just explore. He keeps it in the woods and the cave and leaves it behind when he goes. The egg's dream needs no stick.
- **Time in the Imagination Realm (1.9.2):** it runs six times slower than outside, in the dream and in the cave as a warrior or a magician. Just exploring, it runs as usual.
- **Hearts (1.9.2):** they're on the scene, in the upper right corner, not in the side panel.
- **Creature cards (1.9.2):** companions and the bestiary use trading cards: name, picture, what it does, numbers. The border is creature scales in the creature's own colour with a gem in each corner, so a creature card can't be mistaken for a character card.
- **The cave on the map** is in the middle of the woods.
- **Random drops (1.9.2):** a beaten creature always leaves coins, from half to one and a half times its usual number. Its piece drops three times in four, now and then two. One time in seven there's also a fizzy potion, and about one in seventeen a companion part. The Crystal Wyrm always leaves one to three scales, and a part about one time in three.
- **1.9.3:** Kreos can put the stick down. It stays where he left it until he picks one up or leaves the woods. The cave map moved to the lower right corner, across from the hearts.
- **Stacks (1.9.4):** the Companions tab has a spot for every kind of creature. Companions of the same kind stack, with a count; tap the stack (or the arrows) to flip through. The picked card is big below, with its buttons and building another. There's no limit of six any more. The Sparkle Trader's shop has its own tab while Kreos is at the stall.
- The cave's way out has no words on it: light pours in there, daylight by day and cool moonlight in the dream. The bestiary has the same one-screen layout as the companions.

## The Imagination Realm's village, experience and equipment (1.10)

- **The village:** the egg's dream starts here. The Sparkle Trader and the Gear Maker have stalls, two villagers give advice, and the arch on the right leads into the cave. Hearts fill up in the village. Leaving the cave, or running out of hearts in it, brings Kreos back here; Wake up takes him home.
- **Experience:** every beaten creature gives some (sprite 4, slime 5, gargoyle and golem 7, wyrm 20). Levels come at 10, 25, 45, 70, 100, 135 and 175. Even levels give a heart, odd ones a harder hit. Level 8 is the highest.
- **Equipment:** one thing each for weapon, armor and charm, bought from the Gear Maker for fantasy coins. The better ones need a level. It works in the cave in the woods too.
- **Tapping Kreos** in the village or the make-believe cave opens his menu: experience, hearts, hits, and what he wears.
- **Tapping his companion** in a battle summons it.
- **The dark:** deeper rooms are darker. A lantern's circle shrinks with every room, and swings and spells miss more often: 22% in the first dark room, 12% more each room deeper, and 12% more with only a flashlight. Companions never miss.
- **In the woods,** Kreos is about twice as fast on the paths as in among the trees, and his own routes follow the paths when that's quicker.
- **On the map,** the pond has the same wandering shoreline as the real one.
- **Its own look:** the dream is drawn like a 16-bit role-playing game, so it feels like a different game from the farm. The scene is drawn as usual, shrunk to 320 by 224 with few colours, and blown up with hard edges; words and windows go on top, sharp. The town and the dungeon are pixel tiles, creatures lose their cardboard, and the side panel turns into blue windows with a pixel font (Jersey 15, Open Font License, in `fonts/`). The cave in the woods keeps its bedazzled cardboard.
- **Battles in the dream:** the picture breaks up, then a command window opens: Attack (or Magic), Guard, Summon, Potion. Tap one, or use the arrow keys and Enter. Beside it: hearts as HP, level, experience and the companion.

## The realm (1.11)

The egg's dream is now a world of its own. It's made at random the first time Kreos dreams (from the farm's cave seed), and kept after that: the map, what he has explored, opened chests, doors and the key are all saved (`s.realm`).

- **The land:** 128 by 96 tiles of plains, forest, hills, snowy mountains, desert and marsh, with roads, bridges and springs. Roads are quick, hills are slow. Three villages: Foldover (where every dream starts), Tapewell and Strawton. In a village it's safe and hearts fill up. Shops open when Kreos stands by them.
- **Castle Inchworth,** in the mountains, is home to the ruler, who carries a ruler. The first talk marks the cave on the map; once Kreos has the Magic Key, the next one marks the five star doors.
- **The cave** has two levels of about 15 rooms each. It's darker further down, and more swings miss. The Grand Cardboard Dragon guards the Magic Key at the bottom.
- **The star doors** each lead to a dungeon of their own land (`VAULTS` in model.js), with its own look, floor, two new creatures and a boss who guards one of the game's five best things. The best things are never for sale.

  | Dungeon | Floor | Creatures | Boss | Treasure |
  |---|---|---|---|---|
  | The Rootwork (forest) | brambles, slow | Paper Sprout, Vine Tangler | Old Grumbletrunk | Rainbow Edge |
  | The Crinkled Tomb (desert), dark | quicksand, slow | Wrapling, Dune Drifter | The Great Crinkle | Dragon-scale Armor |
  | The Frostfold Halls (mountains) | ice, fast | Icicle Imp, Snowflake Spinner | Big Flurry | Winged Sneakers |
  | The Sunken Sogworks (marsh), dark | bog, slow | Soggy Bubbler, Reed Rustler | Gloopsnapper | Everglow Star |
  | The Hollow Hill (hills), dark | cart rails, fast | Pebble Roller, Whirligig | Rumblestack | Golden Googly Eye |

  Each has up to 11 rooms, 4 chests and a spring by the door. Bosses stay beaten. The bestiary and companions sort the realm's 25 creatures into The lands, The cave and Star dungeons, so each set fits on one screen.
- **Creatures** walk about where you can see them, and chase when Kreos gets close. Bumping into one starts a battle, and Run gets away from all but the dragon (3 times in 4). Beaten ones stay away until the next dream; the dragon stays away for good. The ten new kinds are cardboard with painted fronts and bare edges, decorated with what comes in the Super Cool Kit: colored paper, paper straws, pipe cleaners, googly eyes and tape. All made-up creatures, no real animals.
- **People talk in a bubble right beside them.** Tap them, or press Enter next to them.
- **Nothing from the farm shows here** except "Wake up": no farm coins, fish, day or season, and fantasy coins are called gold. The quest line says what to do next. Map (or M) opens the realm's own map; there's a small one in the lower right corner.
- **Time** runs 40 times slower in the dream, so a whole adventure fits in one night. Out of hearts: Try again goes back to the way in of the level he was on.
- The highest level is now 12.
- Code: `realmMap(seed, key)` in model.js makes 'world', 'd1', 'd2' and 'castle'; a test walks 30 random worlds to check that everything can be reached. In game.js, `realmScene` draws it and `realmStep` moves everyone.
- **Speed:** the realm is drawn at 640 by 448 and blown up, so it costs the same on any screen and is never read back from the graphics card. Everywhere else, if half the pictures take longer than 24 ms, the scene is drawn with fewer dots until it keeps up (`keepPace`).

## The dragon egg and tougher creatures (1.12)

- **Finding the egg (issue #73):** it lies in a nest by the treasure chest in the deepest room of the woods cave, and glows in the dark. The Crystal Wyrm (now 15 hearts) is curled up around it. Only a warrior or a magician sees it. Once the Wyrm is beaten, Kreos picks it up (`takeEgg`, `fantasy.carry`) and carries it home, by walking there or at bedtime. It goes on the bedroom dresser (`fantasy.egg`), and that night it can be touched.
- **Creatures keep up with Kreos,** though not quite: every second level, ordinary ones get 30% more hearts, tough ones 35% and bosses 36%. From level 6 everything hits 1 harder, from level 10 another 1 (`foeHp`, `foeHit`).
- **Never in the same place twice** (`roamers`, `realm.mix`): each time Kreos comes out into the realm or the Hushed Wastes, the creatures are dealt out again: new places, more or fewer of them, busy and empty stretches, some in twos and threes, and now and then one from another land. Bosses stay put, nobody waits by a door or a village, and beaten ones stay away until the next dream.
- **Fewer weak ones:** from level 4 on, more and more creatures stay away from the realm, the weakest first (`realmFoes`).
- **Tough ones:** from level 4 on, a few places have a tough creature instead: Stormkite (plains), Bramble Brute (forest), Sandwhirl (desert), Glacier Ogre (mountains), Mire Lurker (marsh), Cragjaw (hills), Midnight Fold and Gilded Guard (the cave). The lands' ones are also in their star dungeon. Where they are changes with every dream.
- **Big moves:** bosses and tough ones sometimes wind up for a big move, and a red sign says so. Guarding then stops it and leaves the creature dizzy, so the next hit does half as much again. Not guarding costs twice the usual hearts.
- Balanced by simulating thousands of fights: just attacking loses to nearly every boss; guarding big moves, with a companion and three potions, wins most of them.
- Debug: "level 8" sets the make-believe level.

## The mysterious egg and dragon lore (1.13)

- Until Kreos works it out, it's only ever called the mysterious egg (`eggName`).
- **Dragon lore** is six pages (`LORE`). Five are told by people in the realm, one each: Ribbon in Foldover, Dusty in Tapewell, Clover and Bale in Strawton, and the ruler. They have a little book over their heads. The sixth is under the Grand Cardboard Dragon.
- Nobody in the realm mentions his egg. With three pages or more, Kreos wakes up and realizes by himself that it's a dragon egg.
- The Lore tab, at home and in the realm, keeps the pages he has and hints at who knows the rest.
- The last page says "How to hatch…" and is torn off. How hatching works is still to be decided (issue #73).
- The dream world is called **the Imagination Realm** everywhere players see it (1.13.1). Coins in the woods cave are still "fantasy coins".
- Tapping the small map in the corner opens the big one; tapping again closes it (1.13.1).

## The wastelands and the lute player (1.17 and on)

**The story.** The strings in the sky are lute strings. Somebody lives alone at the top of the tower, and has played one sad song for so long that it drained the land and moved the knights like puppets. The lute player never knew. There is no villain. Kreos brings the land back by making music in it.

**The lute player has forgotten their own name,** because nobody has said it in years. The student names them, after the first song they play together. The name stays in the student's own save. Until then they are only "the lute player".

**The band comes first, then the door (decided).** Kreos goes back out and finds the five instruments. In each region the student writes a short part, the knight plays it, and color, water and people come back. That knight has to stay there and keep playing, or the gray returns, so Kreos loses a knight from the team every time: the land gets brighter while the team gets smaller. Which knight to lose first is up to the player.

| Knight | Instrument | Plays in |
|---|---|---|
| Sir Bram | Drum | The Faded Meadow |
| Sir Rowan | Wooden flute | Stumpwood |
| Sir Hale | Horn | Threadbare |
| Dame Sefa | Tambourine | The Dust Flats |
| Dame Wren | Fiddle | The Dark Lake |

A knight in the band is gone from battles, except for one small boost in the region that knight saved. Kreos can visit, and their music plays there. Once all five are playing, the music reaches the tower together and opens the door. Kreos goes in alone, meets the lute player, gives them a name and learns the lute. The knights come back for the finale. Five notes that always sound good together, shown as colors and shapes too, and nobody has to keep perfect time.

**Versions**

- **1.17, the crossing (built):** the passage opens, and the whole gray land up to the tower door.
- **1.18, the band:** the five instruments, writing a part for each, and the regions coming back.
- **1.19, the tower:** the door opens, the lute player, the name, the lute.
- **1.20, the finale:** a concert with everyone Kreos brought back.

**What 1.17 has**

- **The passage** by the realm's eastern edge opens with the Starforged Armor and 4 of the blacksmith's 7 jobs (`passageNeeds`). Until then the quest line, the diggers, Inchworth and the passage itself all say what is still missing.
- **The map** (`wastesMap`, 192 by 128, the biggest in the game) is made at random the first time in, and kept: the diggers' camp, the five regions, and the storm in the lake. Six camps to rest at, 16 chests, ten new creatures and six new bosses.
- **Five strings** come down from the sky, one in each region, each with a guardian. Beat it, touch the string, and Kreos feels one note; the color comes back for a moment. Hum all five to the storm and it opens. The Stormheart waits inside, in front of the tower.
- **Clues:** the five instruments lie about where nobody plays them, and make no sound. A knight who came along has something to say about each. Everyone in Threadbare taps the same rhythm and can't say why.
- **At the tower** somebody is playing, far above. The door stays shut until 1.18.
- Balanced by simulating fights: guarding big moves wins; only attacking loses to the last bosses more often than not.
- Debug, in a dream: "wastes" goes straight there, "wastes notes" to the storm with all five notes.

## Walking about in the garden (1.17)

- Tap the ground, or use the arrow keys, and Kreos walks there, round the beds and the barn. Tapping a bed still plants, waters or picks it.
- The watering can stands on the path between the two gardens. To water, Kreos fetches it, pours at every dry bed in turn, walks round the far end and back along the front row, and puts it back. The soil turns dark as he gets to each bed. Walking off in the middle is fine: the watering still counts.

## Sound in the Imagination Realm (1.17)

- All of it is made in `sound.js` with the Web Audio API: no recordings. It goes with the music button.
- **No music starts by itself in the realm (1.19).** Songs that faded in and out, or came round again, got annoying fast. Now there is only the wind in the wastelands and the storm. A song plays when somebody asks for it (tap a region's string, listen at the tower's shutters, or play it while writing it), and once each when the tower's door is found and when it opens.
- **The wastelands:** only wind, and the storm the closer Kreos gets. Each string has its own plucked note (C D E G A). Winning a battle out there has no tune, only a puff.
- **The tower,** once the storm is gone: a slow, sad lute tune that keeps stopping and starting over, louder the closer Kreos gets.
- **Battles:** swings, spells, hits, guards, big moves, companions, the knights' charge, winning and losing.

## Charms are pictures (1.17)

Every charm has a 12 by 12 dot picture (`CHARMS` in game.js), used in Kreos's gear menu, at the Gear Maker and when one is found. Tap one to put it on or take it off; its words show underneath, worn or not. Screen readers still get the names.

## The band: Sir Bram and the meadow (1.18, first region)

- After the tower, Inchworth works out that the door wants a band, and sends Kreos back with Sir Bram. Sir Bram has to be on the team to pick up the drum.
- **At the string,** the student first hears the rhythm everybody in Threadbare taps, and plays it back on three pads: any speed, as many tries as they like. Then they write their own: 3 sounds by 8 steps, starting from that rhythm. It has to have at least 4 beats and be changed from the start in some way. Every sound has a color, a shape and a name, so it works with the sound off.
- **The color spreads** from the string over the meadow: grass, trees, flowers, and three people who were asleep. Most of the creatures calm down.
- **Sir Bram stays,** drumming the student's beat, and leaves the team for good. In the meadow Kreos still hits 1 harder. The beat can be heard all over the meadow, and talking to Sir Bram a few times lets the student change it.
- **In the wastelands the team stays together:** knights can join there, but nobody can be left behind.
- `BAND_READY` in model.js lists the regions whose music is built. The other four follow the same pattern.
- Debug, in a dream: "wastes band" goes to the drum with all five knights.

### Dame Sefa and the Dust Flats (1.18.2)

- The tambourine sounds like rain, and rain is what the flats were missing. Dame Sefa's part brings the rain back: gold sand, shallow pools, cactus and palms, and three people who are very surprised by puddles. In the flats, creatures leave 3 more gold.
- Drum or tambourine, either can come first. While writing one, the student can hear the other along with it. All parts run on one clock: the closest player is the loudest, and the others can be heard from far away.
- Debug, in a dream: "wastes tambourine".

## Battle sounds (1.18.2)

Each one is built in layers (a crack, a body, a ring, a tail) with a little grit and a stone-hall echo. Every creature has a voice of its own, worked out from its name and size: it says hello at the start and again when it strikes. Bosses get a gong and drums. In the gray wastelands, winning still has no tune.

## Dialogue waits (1.18.2)

In the realm a dialogue box only appears once Kreos stands still, and goes away once he has walked off.

### Sir Rowan and Stumpwood (1.18.3)

- The first tune. The one Sir Rowan can't get out of their head is the lute player's: five notes, A G E D E, and then it stops. The student plays it back by ear, and then **finishes it**: 16 steps, five notes (C D E G A), one at a time. The first half starts as the lute's tune, and the second half has to get at least two notes. Each note has the color of its string.
- Stumpwood comes back as the Singing Wood: green and pink trees, fireflies and falling leaves. There, Kreos blocks 5% more (up to the usual limit of the armor).
- Tunes run over two bars of the beat (`steps: 16`, `tune: true` in `BAND`). The horn and the fiddle can use the same screen.
- Debug, in a dream: "wastes flute".

### Sir Hale and Threadbare (1.18.4)

- The horn is about **long notes**. It holds each one until the next (up to 8 steps), and the grid draws a bar behind the note to show how far it reaches. Leaving room is part of writing it. 5 to 8 notes, so Sir Hale can breathe.
- By ear: C G A G, the call Sir Hale's family used for supper. Then the student writes the rest, to call the whole village home.
- Threadbare comes back as a quilt: patches of color with stitches between them, and patchwork roofs. The villagers vote on a new name, Homespun, remember the song they've been tapping, and three people who were lost find their way home. Kreos walks a fifth faster there.
- Debug, in a dream: "wastes horn".

## Inside the tower (1.19)

- One room to a floor (`towerMap`, `ROUND`): a hall, five floors, and the room at the top, each on its own screen. Each room is an oval, seen from above at an angle. The stairs wrap around the inside of the wall and really climb: `towerTile` looks along the line of sight for the first step it hits, and Kreos is drawn higher as he goes up (`ROUND.lift`). The walls are the same dark, taped boxes as in the telescope's view, with tall arched windows. Every rug is a dragon curled around an egg, in the floor's color. Outside, night at the bottom turns into morning at the top. No creatures. The companion waits outside.
- **Each floor is a listening lesson.** A knight can be heard through the shutters, and the student works out who it is (`CLIMB`, `towerHear`). The sound is also described in words, so it can be played without sound and builds words for tone color. A wrong guess costs nothing.
- **Each floor teaches a page of dragon lore.** When the shutters open, light falls on a painting. The five pages lead to the sixth, at the top: the piece torn off "How to hatch…". An egg needs a song played *all the way to the end*, which is just what the lute player could never do.
- Music paper on each floor tells the lute player's story: practicing until it was perfect, and never coming down.
- **The student names the lute player** (`nameLute`, up to 14 letters, kept in the save). The knights, the ruler and the quest use the name from then on.
- Debug, in a dream: "wastes tower" and "wastes top".

## The barn crew: hammering and lemonade (1.19.1)

- Slim and Kwaai hammer in short bursts with pauses in between, never the same way twice, and each knock is heard when the hammer lands. It follows the music button.
- On dry days, a lemonade table stands by the garden path while the barn is being built. For 3 coins, once a day, Kreos carries a tray over (`A.lemonade`). They work faster for the rest of the day, and get two days of building done in one.

## The hatching song (1.20)

- Once named, the lute player goes down to Homespun, says sorry to the five knights, and the whole band is together there from then on.
- **The song is the student's own.** It's Sir Rowan's tune, the one the lute player could never finish and the student did. That makes it a song "somebody helped you make", with an end.
- **The lesson:** play back the first half by ear, then the second half, and then the whole tune, all the way to the end. No timing, and a wrong note only gets a hint. Then the whole band joins in once.
- `A.learnSong` sets `realm.song`. Then Kreos can wake up and play it to the egg (see below).
- Debug, in a dream: "wastes song".

## On and off the tower's island (1.20)

- Beating the Stormheart used to leave Kreos shut in: the way out through the storm couldn't be reached from inside. Now, once the storm is gone (`calmMap`), the bridge runs all the way. (A dock stands ready on the east side. Boats come later.)
- **The island is the telescope's picture (1.20.1).** With the storm gone, stepping onto the island switches from the overhead view to one screen (`isleMap`, `islePicture`): the whole tower under its own evening sky, with Kreos, half size, walking along the foot of it. The door is in the middle, the causeway on the left, the bridge toward us and the dock on the right. While the storm still blows, the overhead view shows the foot of the true tower, going up out of sight.
- Once Dame Wren's fiddle has brought the lake back, the lake people finish the old causeway (`mended`), so Kreos can walk straight from Homespun to the tower.
- The tower's look, inside and out, comes from the telescope scene: `towerSky` is that very sky, a little higher at each floor, and `towerRoom` paints the smooth drums, the spires and the stairs. Walking up to the tower plays the telescope's picture from the foot of it.

## The egg hatches (1.20)

- Once Kreos knows the hatching song, touching the egg at night offers "Hum the hatching song". The student plays their own finished tune, all the way to the end. The egg answers as they go.
- It shakes, cracks and shines, and a baby dragon looks out. The student names it (`A.hatchEgg`, `A.nameDragon`, `fantasy.dragon`).
- At night the dragon sleeps on the egg's cushion, and it's the way into the Imagination Realm now. By day it's up and about at home. Tap it to see what it's doing.
- Debug: "hatching song", then go home at night.
- In the tower, Kreos gets smaller toward the back of a room and as the stairs carry him up and away (`sizeAt`).
- Waking from a dream always shows Kreos in bed first. In the morning, he then gets up.
- In Kreos's garden, crops come up bed by bed, as he plants each one (`plantJob`).

## The dragon grows up (1.21)

- **Hatching is a cut scene**: seven pictures in the bedroom, about 32 seconds, tap to go on, Escape to skip. With reduced motion it goes straight to the naming.
- **He lives with Kreos.** By day he's in the living room (drawn in order of depth with Kreos and the furniture), or in the barn when Kreos goes in. At night he sleeps in a dog bed with his name on it. Once he lives in the barn he's too big for it, and sleeps out there in the hay (`barnNights`, `barnSleeper`). Kreos sees the barn glow through the bedroom window; tapping the window, or "Dream with" his name, starts the dream.
- **Care**: feed (a garden vegetable, or a 2-coin snack), play, brush, once each a day. Any two make a good day. Good days are what he grows on; a missed day never takes anything away.
- **Sizes**: baby (1 foot), little at 15 good days (2 feet), young at 40 (5 feet), grown at 50 (16 feet), so the barn is the shortest stretch. `drake()` draws the last three from one number, so he changes a little every good day. He keeps the three gems from his egg.
- **Singing**: every few taps he sings the student's own hatching song. Never by himself.
- **Inchworth** has different things to say at each size, and tells the legend of the first Star Knight, who flew.
- **The goodbye** (1.24, `leaveReady`, `BYE`, `byeParts`): the first night after he's grown and knows every trick, going to bed (or into the barn) starts it. The two of them talk in the barn, he flies home to the tower, looks back, and a tear lands at the old cave. After that the eggshell on the dresser hums at night, and that's how Kreos dreams. His ball stays in the barn.
- **The saddle** (1.24, `DEEP`, `STORY`, `seePainting`, `tellDoor`, `takeSaddle`): with a stick (as a warrior or a magician), a way down shows in the cave's first room. Nine rooms of cave paintings. The paint is alive: creatures step out of the walls, and once beaten they stay beaten. Four faded paintings tell the story of the first Star Knight. Each one holds a **memory** (`memoryBar`). Collecting it brings back the painting's colors and all his hearts, and adds a page of dragon lore. The stone door needs all four memories, set in the order they happened (bow, flight, tear, saddle), with a hint for a wrong one. Behind it is a huge cavern with a black lake. The stone dragon sits across the water, a friend and never a fight. The boss is the **Kraken** (`kraken`, 1.25), which has been drinking the colors out of the paintings. The scenes and the battle are drawn from a long way back, so Kreos is tiny and the Kraken fills the cavern (`krakenArena`, 1.26). One cut scene introduces it (`KRAKENIN`), and another shows the colors coming back and the stone dragon bowing (`KRAKENOUT`). Then the saddle, and a painting with an empty place in it. The saddle hangs in the barn. Debug: `goodbye`, `saddle`.
- **The bike and skate shop** (1.25, `WHEELS`, `s.wheels`): opens in the third shop the day after the grocer's news, once Kreos has filled three of the grocer's orders (1.26; it used to need the barn and the farm stand). A helmet comes with everything. *The bike* (240, six colors) makes deliveries once a day from the garden: up to three friends, 3 coins over the market price, and a side-scrolling ride where hopping over bumps earns tips (`rideScene`, `bikeRound`). It also halves the trip to the cave. *The skateboard* (120) has one trick to learn on the shops street, the ollie, with three tries a day. The one-eighty and the kickflip are drawn already, and wait for the city's skate park (1.26). The pop is drawn the way it really goes (`skateDraw`): crouch, tail down, nose up, level at the top, land with bent knees. No bikes in snow, no skateboard in rain or snow. Debug: `bikes`.
- **Visitors from out of town** (1.25, `FOLK`, `s.folk`, `folkTalk`): the first look at the wider world. Once the grocery store is open, one a day comes to the shops (two once the bike and skate shop is there). Vinnig the red panda rides deliveries in **the city**, Sonnig the quokka lives in **the beach town**, and Rustig the moose looks after **the campground**. The names are Afrikaans, like Oulik and Kwaai: quick, sunny and restful. Each talks a little more every day they meet, and the third time leaves a postcard from home. Each one mentions something that needs doing there (empty rooftops, an unlit lighthouse, a place by the fire), so the places have a reason to open later.

## The bus to the city (1.27)

**Built in 1.27:** Vinnig's news, the stop and timetable (out 10 AM and 2 PM, back 1 PM and 5 PM; since 1.38 every two hours, out 8 AM to 6 PM and back 9 AM to 9 PM), the window-seat ride, the sofa, the city street and the skate park. The fare is 10 coins for there and back, paid on the way out, so nobody can be stranded. The clock on the tower tells the game's real time.

**The skate park crew (first draft, to be revised with Michael):** Stil the skunk (one-eighty, 4 tries), Waag the goat (kickflip, 5), Vlink the lynx (rail slide, 5), Oupa the panda (ramp air, 6, after two other park tricks). Say hello first; six tries a day; not in rain or snow. The rail slide and the ramp air only work at the park.

**Laid out as nine blocks (1.28), at Michael's request:** three by three, with the clock tower square and the bus stop in the middle. **Blocks (1.33, Michael's layout):** Top: homes (Vinnig's No. 11); police, City Hall and fire; the library, theater and museum. Middle: the market, with five shops (records, clothes, bakery, toys, grocer); the town square, with the clock tower, the bus stop and a stage; the skate park. Bottom: the city park, three pictures wide, with six things to find; three art galleries; an empty lot. The record shop picks the music for the city. Kreos walks the streets between them. Every block has its own street view, with a "You are here" board in the lower right corner that opens the overview. Only the skate park has things to do so far.

**The ride (1.28):** one long side-scrolling road with parallax layers: shops, market, house, pond, barn, woods, eleven bridges, the edge of town, the clock tower. The first ride each way is the whole story with captions; later ones are about ten seconds. Coming back, Kreos can get off at home, the market or the shops.

**Still to do:** the corner market (shut for now), Vinnig's building, and the city's job.

**Calling the dragon (1.28)** plays a short scene: he flies in, lands, Kreos hops on, they take off, fly, and land at the new place.

**One look for the imagination realm:** the lament, the roof reunion and the flight are drawn in the realm's big pixels, with its blue word window. Only the part over the farm is smooth, because that is the real world. From the lament until the dragon and Kreos meet again, and any time he isn't visiting, the dragon sits on top of the tower.


The first way out into the wider world. It joins what's already there: Vinnig and the postcard.

1. **Vinnig's news.** On the visit after the postcard: "Guess what? They added a stop! Right here, at the end of this street. I may have asked. Eleven times."
2. **The stop.** A sign, a bench and a timetable at the left end of the shops street. The bus is a new thing on the street: it pulls in, waits, and leaves on time.
3. **The timetable** is real, and has to be read. Out at 10 AM and 2 PM, back at 1 PM and 5 PM. The fare is 5 coins each way. Kreos works out how long he has in the city.
4. **The ride.** A short scene from the window seat: the farm, the hills, the eleven bridges, and the clock tower getting bigger. Skippable, and short after the first time.
5. **The city, first visit.** One street with four places: the clock tower square (the bus stop), a corner market that pays more for vegetables but wants different ones each week, Vinnig's building, and **a skate park** with ramps, a rail and a bowl. Kreos brings his board and the ollie he learned on the shops street. **New friends teach the rest:** each skater there knows one trick (the one-eighty and the kickflip are first), and shows it once Kreos has got to know them.
6. **The job there: to be decided** once the city is built.
7. **Missing the last bus** is never a punishment: Kreos sleeps on Vinnig's sofa, and takes the first bus home.

Build order: the news, the stop, the timetable and the ride; then the street with its market and skate park. The job comes after that. The beach town and the campground can use the same bus later, on a longer line.

## The reunion (1.26)

`realm.lament` and `realm.flew` keep the days. The scenes are painted like the goodbye (`RSC`, `rscGo`, `rscScene`), and all of them can be skipped.

1. **The way in.** Once the saddle is found, the quest points to Homespun, and the lute player calls Kreos over (`lamentDue`).
2. **The dragon's lament** (`LAMENT`, `playLament`): the student's own finished tune, slowed down. The lute plays it alone, and then the others come in. He has been flying in circles round the tower, hears it, and lands on top.
3. **Up the tower.** He left three things on the way (`TRACES`): a warm scale, three folded snack bags, and a drawing of home. A ladder goes up to the roof.
4. **The roof** (`ROOF`): no battle, and no wrong answers. He bows his head by himself, which is the first painting in the cave. Kreos puts the saddle on.
5. **The flight** (`FLIGHT`, `dragonFlight`): over the lake, Homespun, the Singing Wood, the Bright Meadow, the mountains, the villages, the place where the dream runs out, and home. The same tune plays, quick and full. Kreos wakes up.
6. **Afterwards.** He lives at the tower, sleeps over in the barn every third day (`dragonVisit`), and takes Kreos anywhere he has been in the realm when he's called (`callDragon`). The unfinished painting in the cave has a koala in it now.
- Debug, in a dream: "lament" and "reunion".
- **The telescope's tower** (1.35, `scopeView`): the lament, the roof, the takeoff, the dive, the lake and Homespun all use the telescope's own painting, so it is the same tower, moon, strings and lake everywhere. The evening sky over the woods, mountains and villages is the same one. The dive goes down the side of the tower from the crown to the water, and the tower gets smaller behind them.
- **Music in the garden** comes from the pond's record player.
- **Still to come**: Kreos takes the saddle to the tower, and they fly.
- Debug: `dragon 0`, `dragon 20`, `dragon 60`, `dragon 120` sets his good days.

The barn can be entered once it's finished (the harvest goes to the farm stand, not in here), the street of shops is redrawn, and there are sounds for drifting off to the realm and for waking.

1.21.2: his days move as he grows: baby in the house, little in the garage (once it's cleared), young and grown in the barn (once it's built). `dragonPlace(s)` decides. He comes in to his dog bed at night until he moves to the barn. Kreos has his own part in playing, feeding and brushing (`carePose`, `careProps`). Nothing says where he has gone: at home Kreos says "Hey! I hear something in the garage" (or out in the barn) until he goes to look (`dragonHeard`, saved in `dragon.met`). Going in and out of the rooms dips to dark, so nobody from the next room shows in this one. Names on the farm map show only on hover or keyboard focus, and the shops have a "You are here" board.

## Who buys what, and Kreos's books (1.22)

- **The market stall** sells everything Kreos raises and grows, vegetables and flowers included (`sellCrop` is a market action). **The grocery store** sells seeds and gives special orders, which pay half again as much plus a bonus.
- **The books** (a tab at the market, the garden and the house. In the shops, each store has *Your account* under its name instead, `storeAccount`; tapping the coins opens them anywhere): *Profit* (sales − costs), *Accounts* (one for each place he trades with, and what the grocer still owes for an open order), *Crops* (seeds against sales) and *Ledger* (every coin, with the balance).
- Everything goes through `pay()`, which now also takes who, what and how many. `s.books` keeps the last 240 lines and a total for each of the last 9 seasons. Things built to last and things for the house are kept out of the profit.
- Older farms get their books from the 30-day money log.
- The watering can lives under a tap beside the top of the garden path.
- The stall has a second row for the harvest once there's a garden (`harvestDisplay`), with toys in front of it.
- **Garden wagon** (hardware store, 60 coins, once the grocery store is open): picking takes half the time, on screen and on the clock.
- **Lessons** (`TRICKS`, three goes each, `dragon.fly`): in the garage he learns to catch, and in the barn he learns to fly (1.22.2; flying used to be in the garage, so a dragon who isn't in the barn yet starts it fresh). The catch: he misses 5, then 4, then 3 times before he grabs the ball. Every later lesson starts with the ball too (3 to 5 misses), and then goes on to the trick. Debug: `flying N`.
- **Toy dragons**: a body at the toy bench once the dragon has hatched. Two materials, worth 5 more, and every shopper likes them.
- **The realm** once all five strings are playing: everybody has new lines (`TUNED`), and other ones again after Kreos learns how the song ends.
- **Depth in the garden** (1.26, `gardenScene`): everything on the ground is sorted by where its feet are, so nobody's head ends up under the crops behind them.
- **Farm stand** (1.23, `STAND`, `standDue`, `standSell`): on the lane in front of the beds, 8 AM to 6 PM. Three friends a day (five on market day) walk up while Kreos is in the garden, say what they came for, and buy one to three of what he's picked. They pay a coin more than the market, and it doesn't bring the market's price down. Without what they wanted, they take something else, and the stand's card remembers what people asked for. What the grocer ordered is kept aside.
- The hoop trick is gone (1.23): five tricks, and old saves keep the others (`dragon.t5`).

## Under-Peak, the dwarven kingdom (1.29)

- **The dragon comes to where Kreos is (1.40, `placeKind`):** calling him shows the land Kreos is standing in, with the same backdrop a battle there has (forest, desert, mountains, marsh, hills, plains, each part of the wastelands, gray or mended). Close to a town or the castle, that's in the picture too. The landing matches the same way.
- **Glowcaps stay behind (1.43):** the glowcaps by the lake in Under-Peak are drawn on the ground, under Kreos and everybody else (`drawCaps`). Only their light goes over the top.
- **Mushrooms stay behind (1.41):** in the Rootwork and the knights' path under it, the mushrooms are drawn behind Kreos and everybody else, and they're shorter, so nobody gets lost behind one.
- **Quick dwarven roads (1.40):** the hallways under the mountain (and the paths at the Star Gate and on the far side) shared a floor tile with deep snow, so Kreos walked them at about half speed. They're now as quick as any path (`roadTile`).

After the first dragon flight, everybody in the realm has seen the dragon, and everybody hears tapping under the mountains (`TAPPING`, new lines for the whole cast). Inchworth tells the tale of the dwarves as a storybook scene, and teaches Kreos the knock: three, wait, then one more.

- **The gate** is in the Hollow King's throne room, on the Deep Road. The dragon can land at the Far Gate, a short walk away.
- **The map** (`peakMap`, 144 by 112, the biggest cavern in the game): the Long Stair, the city square, the old mines, the great forges, the stone library, the hearth hall, the glowcap lake, the bridge, and the throne hall.
- **The mines** have 16 veins of iron, moonstone and emberglass. A vein rests for two days after mining.
- **The pickaxe (1.42):** Kreos can't mine with bare paws. The miners' pickaxe is in a glowing chest in front of the mines, beside the road and the sign. Saves that had already mined count as having it. The dwarven pickaxe from the anvil is still the better one.
- **Dwarves look like dwarves (1.45, `dwarfPix`):** shorter and wider than the townsfolk, with a big nose, big boots, a yellow hat with a lamp, and a beard or braids. Each has their own hair and tool (`DWARVES`). The diggers, the road workers and Foreman Pebble look this way from the start: nobody has ever noticed.
- **Stone doors (1.44, `runeSlab`):** every door the dwarves made is a slab of stone with runes cut into it: the houses, the throne hall and the round gate's frame. Leaving the throne hall used to put Kreos inside the rock between its two doors; now he comes out on the bridge.
- **Mining takes a while (1.44):** five swings, four and a half seconds, with either pickaxe. The dwarven one gives more, not faster. Everything else waits while he works.
- **The great anvil** makes new hearts for the three Great Lamps, a pickaxe (every vein gives double), and, later, coins.
- **The lamps** light the cavern a little more each time. All three open the throne hall.
- **Seven rune stones** tell the dwarves' own story.
- **Where they went:** the diggers and Foreman Pebble are their great-great-grandchildren. That's why they wear yellow hats. At the end the diggers move in, and the cast has new lines again (`HOMEAGAIN`).
- Debug words, inside a dream: `dwarves` (the king has the tale to tell) and `under-peak` (straight in).

## Pads, falls and free skate (1.30)

- **Pads:** Kreos wears a helmet, knee pads and elbow pads whenever he's on a skateboard. In the city he keeps them on the whole time, on the streets and in the park (once he owns a board), and back home at the shops for the rest of any day he has skated.
- **Falls:** a miss on the ramp is a slide down on both knee pads, and up again. Even once he knows the ramp air, it gets him about one time in five.
- **Free skate:** opens at the skate park when he knows all five tricks. An endless run along the sidewalks. The street goes by at one steady speed the whole time (1.33); only the obstacles come closer together. The four arrows (or swipes) move Kreos around the sidewalk, up and down and forward and back within the picture, and things are staggered across it (slaloms, pairs, things right across). Big stars, worth five, sit in the harder spots: the open row at the end of a slalom, off the end of a rail, high over the ducks. Jump with Space or a tap (hold for higher), a trick in the air, and slides along rails, benches, planters and steps. Three sets of pads: the third fall ends the run. The things come closer together, and more kinds of obstacles come in at 60 and 150 meters. **The leaderboard (1.32)** keeps the ten best runs by points (a point a meter, five a star), with three-letter initials like an arcade game. The skate crew, Vinnig and Cogi have scores on it to beat, and the next one up shows during a run. It lives in the save on this device only: nothing is sent anywhere. No coins, so it's for fun. Debug word: `free skate`.

- **Boardslides and star shadows (1.36):** Michael's playtest notes. Kreos can jump onto a rail, bench, planter or steps from the row beside it: steer toward it in the air and he comes down on top, with the board across it (two stars). The arrow still being held doesn't push him off the far side; pressing it again does. Some long rails have a cone or a hydrant right in front, so the side is the way on. Every star casts a shadow on the row it's in.

- **Downhill (1.37):** Michael's idea. After 300 meters comes a clear stretch and a yellow hill sign, and then the street tips down for the rest of the run. Kreos goes about 40% faster. The same obstacles, spaced for the speed. This replaces the one steady speed of 1.33 on the hill only; the flat part still never speeds up. Debug word: `downhill` (the next free skate starts just before the hill, and the distance before it isn't counted).
- **The boardwalk and the pier (1.39):** Michael's idea: the third part, and the end of a run. The hill levels out before 700 meters, the city stops at the sea, and the street becomes a boardwalk (20% faster than the street). New things in the way: beach balls, coolers, sandcastles, gulls, and surfboards to slide along. No hydrants, since there's no road. At 1,100 meters is the pier: Kreos rolls out along it, slows down by himself, and the skate crew is waiting by a big wheel. Reaching it is worth 20 stars, and 10 more for each set of pads left. A clean run takes just under two minutes. Debug words: `boardwalk` and `pier`.
- **Dressed for the day (1.39):** out on the city map Kreos wears whatever the day's weather calls for. The helmet and pads go back on in the blocks.
- **Hydrants (1.37):** only ever in the row next to the road, right along the curb, on the flat and on the hill.

## Time travel in the clock tower (1.34)

Michael's idea. The old brass key in the city park opens the little door at the foot of the clock tower. Inside, Tik the mole looks after the clock, and a brass dial has four stops: long, long ago (dinosaurs), a hundred years ago, today, and a hundred years from now.

- Every time is the same street, three pictures wide, with the same places at the same spots: the market, the tower, the river and the lot.
- No time passes at home while Kreos is away in another time. A door full of light leads back.
- **Six small things done in other times change today:** starting the clock (the statue in the park is of Kreos), planting the old acorn (an oak on the empty lot, and a tree city in the future), giving Dons the blue feather (the museum), answering Pit's letter (the fountain), bringing home Krummel's recipe (the bakery opens), and returning Bip's very late book (the library opens).
- Debug word: `time travel`.

## The Deep Mines (1.46)

Michael's idea. Finding the throne room no longer frees the dwarves. It starts a new chapter.

- **The story:** lighting the three Great Lamps cracks the black glass round a miner called Garnet, who crawls out of a little door in the throne hall. The dwarves dug too deep and woke Emberjaw, a fire monster that eats light. It ate the lamps, and shut everybody in black glass. The "sad song" in Inchworth's tale was the King blowing his horn for help. A few got away up the Long Stair, and forgot: they're the diggers.
- **The way down:** Garnet's little door in the throne hall. After the first visit, a mine cart by the top of the Long Stair goes straight there.
- **Torches:** Kreos has only a small light of his own. Thick dark blocks eight tunnels, and a torch in the stand beside each one drives it back for good. Garnet gives him 3, five crates hold 2 each, and every miner gives one back. The great anvil also makes four from 1 iron and 1 emberglass. A test checks that the crates alone are always enough.
- **Away from a torch, it's harder to hit things.** A light charm helps.
- **Seven miners:** Mica, Basalt, Gneiss, Pumice, Quartz, Jasper and Topaz. Each is guarded by a Slag Golem. Beat it, light the torch, and the glass cracks. Everybody stands still while he tells his piece of what happened (1.52), and then **each one joins Kreos (1.48):** they walk behind him in a line, chat when he talks to them, and take turns helping in every fight down there. Each has a move of his own that you can see, with his name and his own number, after Kreos and before the creature hits back (1.50). All seven are needed to pull up the iron gate, by its chain, on “One! Two! HEAVE!” After that it stays up (1.52).
- **One turn at a time (1.51):** in every battle, the next move has to wait until this turn has been played out, so nobody can skip past the miners or the hit back by tapping fast. The menu is dim until it is Kreos's turn.
- **The way to Emberjaw (1.50):** past the iron gate is one long tunnel with no torch stands. Burnt footprints go down it, and Kreos's own light gets smaller as he walks. The cave at the end is pitch dark, until two eyes open. Emberjaw climbs out of the ground, the lake of fire lights up, and the battle starts. If Kreos loses, he comes back to just outside the gate.
- **Emberjaw:** after each move Kreos makes, the next miner helps: water, a wall, soup, a hammer, a lamp, a rope, emberglass. Halfway through it swallows the light, until Quartz opens the lamp. It isn't killed. It shrinks to a small sleepy spark, and lives under Gneiss's soup pot.
- Once the dwarves are home, there are no more creatures in Under-Peak (1.52). The Deep Mines still have theirs.
- The people in the story scenes are drawn with the game's own pictures, and Kreos wears what he's really wearing (1.52).
- The King remembers the king from before he fell asleep: old King Cubit, who measured with his own arm, and was Inchworth's very great-grandfather. He asks how the king is now, Kreos tells him about Inchworth, and he wonders if he and the "Inch King" will meet some day. So does Inchworth (1.54). Kreos can speak in the bubbles too: a line that starts with "Kreos: ".
- **Then the King is free,** the hats give the diggers away, and everybody comes home. 500 coins and 3 potions.
- New monsters: Soot Moth, Coal Crab, Lava Snail, Cinder Hound, Smokeling, Slag Golem, Emberjaw.
- Saves that had already sat down on the throne go back to just before it, so nobody misses the chapter.
- The throne is smaller, and stands by the left wall of the hall, facing right.
- No glowing mushrooms in the battles down there (1.47).
- Debug words: `throne room`, `deep mines`, `emberjaw`.

The dwarves got their own look in 1.45: short, wide, big noses, yellow hats with a lamp, and beards or braids.

## Cut scenes in the game's own style (1.56)

Story scenes, the flight home and the lament are **staged**: little sets drawn at the game's pixel size, using its sprites (houses, trees, lamps, huts, the castle, the throne) and its battle backdrops. The people in them are the ones on the map: `person()` for the band, `dwarfPix` for the dwarves, the hero picture with his real armor for Kreos. They are not filmed on the real map (1.55 tried that; it isn't what was wanted). The text box covers the bottom of the picture, so nothing important stands there.

The one exception is **calling the dragon**. The pickup and the landing happen in the real place, drawn with `shot()`.

- `M.landSpot(s, map, x, y, far)` finds the clear patch nearest to a place: no trees, water, walls, houses, lots, signs, wells or chests under the dragon, behind him, or where Kreos hops down. It likes roads. A town's landing never drifts into the castle's front yard.
- On a pickup he lands on the clear patch and Kreos walks over to him. On a landing, Kreos hops down beside him, and the game goes on from that exact spot.
- People who would be standing under the dragon are left out of the picture until he has gone.
- The isle has its own fixed landing place.
- **Never to where he already is (1.57.1):** a place isn't on the dragon's list while Kreos is in it, or near where the dragon would set him down.
- **Only one dragon (1.56.1):** when he lives on the tower's roof, he flies down from it when he's called there, and goes back up once Kreos has hopped off. The roof is empty in between.

## The hotel on the empty lot (1.57)

Michael's idea: once the city has been activated, Kreos can help a developer build a hotel on the empty lot. **Activated** means that all six small things from other times have changed today (the statue, the oak, the museum, the fountain, the bakery, the library).

1. **Hoog**, a giraffe with a hard hat, turns up on the lot. There's one sofa in the whole city, and it's Vinnig's. The oak that Kreos planted a hundred years ago is in the middle of the plan, so the hotel goes around it.
2. **Ask first.** Four guests stand around the city (Sonnig at the market, Rustig at City Hall, Cogi at the arts block, Efikas at the galleries). Each one says what a good night is like, not what to build. Kreos writes it down word for word; the student works out what it means.
3. **Draw the plan.** Three floors, four squares on each, the oak in the middle, six kinds of parts, and 100 coins. Hoog needs a front desk on the ground floor, a kitchen, five guest rooms, and nothing floating. The guests need: a terrace; a quiet top-floor room; a bed with no stairs (a ground-floor room or an elevator); a bath beside a bedroom. The elevator and the kitchen are noisy. An elevator with five rooms costs exactly 100, and six rooms without one cost 94, so there's more than one good answer.
4. **Show it to everybody.** Each guest says what works and what doesn't. Try as often as you like; there's no penalty.
5. **Build it.** The crane lifts the student's own plan into place, part by part: let go when the outline turns green. Four lifts a day, and the crew does two a night.
6. **Open it.** Pick one of four names. The guests move in, and can be seen in their rooms.
7. **Find a price.** Seven prices. Dearer rooms stand empty, so the most money is somewhere in the middle. A tenth is Kreos's, kept in an envelope (60 coins at most), and it shows in his books as "The hotel".

After that, Kreos sleeps there when he misses the last bus. Debug words: `hotel`, `hotel plan`, `hotel build`, `hotel open`.

## Restaurant Row, homes over the shops, and a room for the night (1.58)

Michael's layout for the top of the city. Top row now: **Restaurant Row**, the arts block, City Hall.

- **Homes** moved upstairs, over the five shops of the market. Vinnig's No. 11 is over the bakery. Tap a window to hear who lives there.
- **Restaurant Row** took the place of the apartment houses: Noodle Canoe, Slice of Town, The Leafy Fork, Pancake Tower, and the Tick-Tock Hotel. One dish each, 4 to 6 coins, once a day each.
- **The arts block and City Hall** swapped places.
- **Renting a room:** 12 coins at the Tick-Tock, for Room 12, with the clock tower outside the window. Kreos can go to bed whenever he likes, or stay out until night comes by itself. Either way he wakes up in the city the next morning, not at home. In the hotel he helped Hoog to build, his room is free.
- **With no room** it's still Vinnig's sofa (or his own hotel) and the first bus home.
- In the books, rooms and meals are "Days out in the city", with the things Kreos buys for himself, not a cost of the farm.
- Hoog's first talk changed to match: there is one little hotel already, and it's always full.

## The pier, the bouncing balls and the viewer (1.59)

Michael's ideas.

- **The pier is a real part of the run now.** Its gate is at 1,000 meters, and the finish is still at 1,100, so old scores still compare. It's planks over the water, with only one kind of thing on it: big beach balls, bouncing toward Kreos. Jump them, go around, or roll right under one at the top of its bounce. One row is always clear. Debug word: `pier`.
- **The viewer** stands at the very end. After a finished run, Kreos can look through it: first water and a sailboat, then four dolphins (one shows off), and then, a long way off, land. "I wonder what's there…" Something over there catches the sun now and then. **What it is isn't decided yet.** Once he has been there, a button at the skate park opens the viewer any time.
- **Showing off (1.59):** Kreos walks off to the left with his board under his arm before he comes rolling in, instead of vanishing. The same on the street at the shops.

**Debug words that go right there (1.59.1):** `free skate`, `downhill`, `boardwalk` and `pier` start a run at that spot. `skate park`, `viewer`, `hotel` (and `hotel plan`, `hotel build`, `hotel open`), `restaurants`, `time travel` and `city` open that place. They work from anywhere, in any weather, and open the grocery store by themselves if it's needed.

## Falls and cheering (1.60)

- **Skate park:** practice can end in a fall, and the ramp still gets Kreos about one time in five when he's showing off. Afterwards two of the crew call out to him, one after the other: whoever teaches that trick, then somebody else. Each has lines of their own, and all of them come down to "go again".
- **Free skate** is as it was in 1.59: bump into something and he goes down on his pads, and the third fall ends the run. (A version with no falls was tried on the dev copy for a few minutes. Michael wanted the falls back.)
- **The street at the shops:** a practice that doesn't work yet is a hop that's too small, not a fall.
- What happened in a trick is only said once it's over, so the message doesn't give it away.

## 1.61: The open park, and what winter takes away

- **City park** (sections 56 and 57 of `design-city.md`, issues #121 and #122). One open place, about 2.5 screens wide and tall, with a camera that follows Kreos. Arrow keys, WASD, or tap to walk (`parkWay` finds a way round trees and water). `parkFree(x, y)` is the only rule for where there is room.
- **Trash** is `PARKTRASH` in `model.js`: 18 pieces, picked up by walking over them, in any order. Saves keep them by index, so never change the order: add new ones at the end. Six have something underneath, including the four things time travel and the hotel need. A cleared piece always means its item was found. Cans and bottles are a coin each, boards are building material, and the last piece is worth 10 coins.
- **Kwaai's mitten** can be given back (`mittenBack`).
- **The skate crew is away all winter** (`crewAway`). They leave a note and a flyer with the name torn off, and there's a white peak past the rooftops with lift lights going up it: a hint of a mountain resort that isn't built yet. Kreos can practice alone. Anyone not met yet is back in spring. In the free skate, Vinnig, Sonnig and Rustig cheer instead.
- **The farm stand** is bare and closed in winter, and the **garden wagon** is put away. What was already picked still sells at the market.

## 1.62: Winter in the park, and the sorting station

- **Winter in the city park** (`parkSnow`): snow on the ground, trees, hedge, benches and swings, with at least a light cover all winter and more when the pond has more. The fountain is frozen, with icicles; the duck pond is ice, and the ducks sit on it; ice drifts down the river. Kreos leaves footprints that slowly fade.
- **The sorting station** (`SORT`, `sortLoad`, `sortDone` in `model.js`) stands by the park gate. It opens after 5 pieces of park trash. A load is 12 things, half landfill and half recycling, mixed by the day and the number of loads so far. Left arrow or the left side is landfill; right is recycling. Every answer gives the reason. A mistake comes round again a little later, and nothing is lost.
- The first load each day pays 1 to 6 coins, by how many went right the first time. More loads are just for fun. The best score is kept.
- The rules are the common ones for US towns, and the game says that every town has its own.
- Debug word: `sorting`.
- Hats and scarves come off in the hotel room, the clock tower and the barn too (they already did at home). In winter the hotel window shows snowy roofs, frost, and the far peak with its lift lights. Clicking the window goes out to the street, like the door.
- 1.62.2: everything in the park is drawn by where it is in the park, never by where it is on the screen, and the camera stops on whole pixels. Otherwise trees and water shake as he walks. The helmet and pads are only for the skate park, the street on a day he practices, and riding.
- 1.62.3: the skyline over the park hedge (`parkSkyline`) is two rows of rooftops with the clock tower, and the far peak in winter. It's fixed in the park, not sliding. Footprints only show in snow, never on the shoveled paths, plaza, bridge or stones (`parkCleared`). The city map is snowy whenever the park is (`snowCapped` puts snow along the top of any drawing). In winter Kreos suggests the park, the sorting station or a restaurant, not the skate park. Time stands still inside the clock tower, as it does in the other times, so Kreos can stay there as long as he likes.

## 1.63: Winter all over the city, and a new City Hall and Arts Block

- **City Hall and the Arts Block** (`civicArt`, `artsArt`, 1.63.1): each building keeps the shape of what it is. City Hall has wings, columns and a green dome; the fire station has two arched bays and a bell tower; the library is brick with tall arched windows; the theater has a marquee; the museum has steps, six columns and banners. From Restaurant Row they take only the manner: strong color, thick trim, white window frames with painted sills, lamplight. No awnings and no shop windows: those belong to shops.
- **Snow on every block** in winter (`snowCapped`, `snowGround`): roofs, awnings, fences, the ground, shoveled sidewalks. The oak on the lot is bare. The same soft skyline (`cityFar`) stands behind every street.
- **The bus ride** has snow falling, white hills, and snow on the houses, trees and barn.
- **The Map button works in the city.** It opens the real-world map, with Kreos in the city at the eastern edge. Picking any place there offers the next bus: the market and the shops have stops, and everything else is a walk from the house. The city is on the map from everywhere once the bus runs.
- 1.63.2: walking down through the park gate goes out to the city map.
- 1.63.3: the galleries (`galleryArt`) and the clock tower (`bigTower`) are in the same manner. There is one drawing of the tower, used in the square, on the map, on the bus ride, behind the park, from the hotel window and in the other times. Its little door is at the foot, where Kreos taps to go in.

## 1.64: The library

Section 78 of `design-city.md` (issue #144), with the building shelf from section 64 (issue #129).

- **Getting in:** the library opens once the red book from the future is back on its shelf (`libOpen`, the `shelve` time travel step). Then tapping it goes inside.
- **The room** (`libScene`): one open floor to walk around, with bookcases for Construction, Government, Art, Recreation, Nature, Local History and Imagination, reading tables, a catalog, and Blaai the owl at the desk.
- **The books** are in `library.js`: 27 written for the game (24 books and 3 skate magazines) and 5 old stories whose words come from `books.js`. Pages are under 60 words. The numbers on the backs are real Dewey numbers, and books stand in order. The true facts have been checked; what characters say about themselves is made up.
- **The catalog** looks up a subject, a title or a name, and lights up the sign over the right shelf. It doesn't walk there for you: finding it is the point.
- **Reading** (`libRead`) keeps the furthest page. The last page finishes the book. Finishing a section earns a bookmark. Some pages in Local History and Nature only turn up after the matching thing is done in another time, and a finished book then says "New page!".
- **Borrowing:** a library card on the first visit, and 3 books at a time (`LIBMOST`), which can be read at home. There are no fines.
- **The glowing book** in Imagination has no number, and won't open yet. It's saved for the elves and the forest, the next chapter of the Imagination Realm.
- **Winter:** the free skate through the city and the pier are closed (`freeWhy`, `lookOut`).
- Debug word: `library`.
- 1.64.1: every book stands on the shelf. The chosen one has a gold outline, and doesn't lift up. A borrowed book leaves a gap on its shelf (`libOn`) until Kreos brings it back, and the magazine rack does the same.
- 1.64.2: the lights are on in the library at every hour (`tint` skips it). Only the sky in its windows changes with the time.
- 1.64.3: the left and right arrows turn pages in every book: in the library, a borrowed book at home, and the books in Kreos's armchair. They stop at the first and last page and never shut the book.

## 1.65: The whole world on one page

In the city, the Map button opens **Kreos's World** (`worldDraw`, `worldSVG`): a small picture of every real place, laid out like the realm's "Whole realm" page, with trails between them. The farm and its places are on the left, the city and its blocks are on the right, and the bus road joins the shops to Town Square.

- **The pictures are the real places** (`worldPic`), drawn small, so they show the season, the snow, the garden, the hotel and the library as they are now. One is drawn each frame, and they're kept until something changes (`worldKeep`).
- **Going somewhere:** in the city, tapping a block closes the map and Kreos walks there. The library goes straight inside. A place on the farm asks about the bus. From the farm, the city tells Kreos where the bus stops.
- **Places not found yet** are a question mark. The Imagination Realm hangs off the house on a dotted line, once Kreos has been there.
- **Two views:** "Farm map" and "Whole world" switch between this and the old map. On the farm, the old map still opens first.
- To move a place on the page, change `WORLDAT` (where it is) and `WORLDWAYS` (the trails).

## 1.66: Science fixes

From a check of the older parts of the game against the "real science and real math" rule in `design-city.md`. The game is set in a made-up place, so facts have to be true in general, not true of one town.

- **The pond bottom never freezes.** Deep water stays near 39°F. Digging mud waits for spring because the water is too cold to work in.
- **Winter feeding (`carpRest`):** common carp stop eating near 45°F, and grass carp barely nibble, so both rest all winter. They use no feed, don't grow, and lose nothing. Nobody has to store grass for them anymore. (This goes by the season and not the thermometer, so a new player can feed the first fish in early spring.)
- **Mulberry leaves turn yellow** in fall, and not orange and red (`AUTUMN`).
- **Efikas has a tusk,** which is really a tooth, and not a horn.
- **The solar aerator** charges a battery by day and runs at night.
- **The first freeze (`frostDay`):** on the first fall morning at 32°F, tomatoes, corn, pumpkins, sunflowers and zinnias die (`tender`). There's a warning 6 days before. Kale, carrots and the rest live until the ground freezes at the start of winter.
- **Real growing times** are on the seeds and the fish (`real`), and the Guide says that time runs fast.
- 1.66.1: the city is no longer on the farm map, where it covered the garden. It's on the Whole world map. Names on the farm map sit on or right under their own place, and the tap areas fit the pictures (`MAPNAME`).

## 1.67: The bike is there to see

- **Parked:** once Kreos has a bike, it's kept in the garage, out of the rain, in the color the player picked (`myBike`, `bikeSpot`): on the floor by the house door, or just inside the big door while there's still junk in the way (1.76.1; it used to stand in the yard, the garden and on the farm map).
- **To the cave:** going straight to the cave shows Kreos riding up on it (`onBike`, `WBIKE`), and it waits there.
- **In the city:** Kreos rides between the blocks, and gets there faster. The bike comes along on the rack at the front of the bus, the way many real city buses carry them. Since 1.76.2 you can see it there, both ways, whenever the bike is making the trip. If it snowed on the way out, the bike stayed in the garage (`nobike`), so it isn't in the city, and it isn't on the bus home.
- **Snow:** nobody rides while snow is falling or lying an inch deep (`canRide`). Kreos walks, and the trip to the cave takes the full time. Deliveries wait too.
- With reduced motion, the bike is simply there, parked.
- 1.67.1: **the city by bike (`bikeCity`).** It's 6 miles from the house at 12 miles an hour, so half an hour, free, with no timetable. The market is 7 miles from the city and the shops are 8, so those take 35 and 40 minutes. By daylight only, never in snow, and after one trip on the bus to learn the way. If Kreos rode in, the bus home takes the bike on its rack for 5 coins one way (`busHome`), or for whatever Kreos has.
- 1.67.1 also fixes the library shelf: tapping a book there opens it again.

## 1.68: The museum, part 1

The museum on the Arts Block is open from the start, half empty (`muIn`, `muScene`, `MUAT`). It has its own place on the Whole world map, and `museum` in the debug box goes there.

- **Stof the aardvark** is the curator (a working name, see issue 153). The floor plan shows which rooms are full and which are still empty.
- **Hands-On: build an arch.** Pick 5, 9 or 15 stones, work out the degrees each one needs to share 180, put them up over the wood, add the keystone, and take the wood away. It stands only if the angles add up, the keystone is in, and there are blocks at the sides, because an arch pushes outward (`archCheck`). Falling costs nothing. `M.archDone(s)` above 0 means Kreos has learned arches, for the bridge.
- **Finds:** Kreos can lend the thing found in the garage, and take it back at any time. A photo stands on the shelf at home while it's away. A treasure map can't be lent until the treasure has been dug up.
- **Bone Room:** the small skeleton appears once Dons has the blue feather, as before. The crate is for part 3.
- **Old Town:** six empty frames, waiting for the sketchbook in part 2.
- 1.68.1: the floor plan is a map (`muPlan`, `planView`): the museum drawn small, with Kreos in it. Green rooms are full and dashed ones are still empty. Tapping a room, or its card, walks Kreos there; the arrow keys and Enter work too.

## 1.70: Stay at the hotel until checking out

- **One night, or stay:** the Tick-Tock and Kreos's own hotel both offer "Stay until I check out", when renting or later from inside the room (`stayOn`). Kreos wakes up there every morning until he presses "Check out" (`checkOut`).
- **Paying:** the first night is paid when the key is handed over, as before. After that, each night Kreos sleeps there costs 12 coins, taken at the end of the night (`roomNight`). Kreos's own hotel is free. The room's panel shows the sum: nights × 12.
- **Checking out** in the daytime costs nothing more. If tonight is already paid for, the room stays Kreos's until the morning.
- **A night somewhere else** ends the stay, with no charge. So does running out of coins: Kreos still sleeps there that night, and the hotel takes what he has.

## 1.71: The hotel lobby

Both hotels have a lobby (`lobIn`, `lobScene`, `LOBAT`), so going to bed is street, lobby, stairs, room. `lobby` in the debug box goes to the Tick-Tock's.

- **The front desk** rents the rooms, for one night or until checking out, and checks Kreos out. The hook for Room 12 is empty while Kreos has the key. **Klok** the penguin works at the Tick-Tock, and **Eekie** the squirrel at Kreos's own hotel (working names, see issue 153).
- **The stairs** go up to the room, with a key.
- **The tall clock** (Tick-Tock): a pendulum about a meter long takes one second for each swing. **The oak** (Kreos's hotel) comes up through the floor: about an inch around for each year, so 100 inches is about 100 years.
- **The timetable** says when the next bus home leaves. There's a sofa and a luggage cart, too.
- Kreos walks by arrow keys, by tapping, or from the buttons. Esc goes out.
- 1.72: **ring for Klok.** About four times in ten, there's nobody at the Tick-Tock's desk when Kreos comes in, only a bell and a card (`LOB.away`). It takes one, two or three rings (`lobRing`), and then Klok pops up with an excuse (`KLOKSAY`, five of them, in turn). The room, the stairs and the way out all work without Klok. `lobby bell` in the debug box always finds the desk empty, and `lobby` always finds Klok.

## 1.73: The museum, part 2: the sketchbook and Old Town

- **The sketchbook (`mus.book`):** Stof finds it under a sandwich once Kreos and Stof have met. Without the key to the clock tower, Stof hints that it's in the park.
- **Drawing (`OLDTOWN`, `drawView`):** a hundred years ago, a pencil floats over each of six places: the hat shop, Krummel's bakery, the wheel shop, the clock tower, the wooden bridge and the empty lot. Kreos looks at three things in each, and each one is a true fact about how it's built or why. The page fills in around it. Three looks make a drawing.
- **The pictures are the real places.** `oldThen` draws the old street with nobody in it (`eraBack`), `oldPen` turns that into pencil, and `oldNow` draws the place as it is in this game today: the season, the oak, and the hotel the player planned.
- **Then and now (`oldView`):** the drawings hang in the six frames. A slider goes between then and now, by dragging, by arrow keys, or with the slider in the panel.
- **Model Town (`musModel`):** three models at 1 to 50. 5 meters is 10 centimeters, 12 is 24, and 20 is 40. A wrong answer shows what 50 times it would be, and costs nothing.
- **Old Town is full** with six drawings. The model table is extra.
- Debug words: `sketchbook` goes to the old street, and `old town` hangs all six drawings.
- The way out of the library, the museum, the lobby and the sketchbook (`libPills`) is a bright yellow button with an arrow, so it stands out against dark shelves.
- 1.73.1: **the evening lights are where the lamps are.** Every city block used to have the same three glows. Now each has its own list (`BLOCKLIGHTS`): the police station's blue lamps, doors, shop windows, the theater's marquee, the clock face and the stage. The park's glow is in its lanterns instead of below them. When something with a light is moved in the art, move it in the list too.

## 1.74: Inside the police station, the fire station and City Hall

Three lobbies on one engine (`ofIn`, `ofScene`, `OFCS`). Debug words: `police`, `fire station`, `city hall`. The rules are in `model.js` (`CIVCASES`, `SHOWFORM`), and `city.civ` in the save.

- **Reports:** the desk asks if there's a crime or a fire emergency to report. The form asks what, where and when, and then Kreos reads it once more, because it has to be true. "We're on it!" The answer comes 2 to 6 days later, at random (`CIVWAIT`), with a word in the morning, the story at the desk, and all of it in the diary. Smoke is urgent: the truck leaves at once, and there's an answer the next day. One open report for each station. Nobody ever gets hurt in one.
- **911:** both desks and the panel say it plainly. In danger, or if something's burning right now: get somewhere safe and call 911, and don't walk to the station.
- **Tours:** the dates are still being set. Kreos can go on the list (`civ.tour`). The tours come later.
- **City Hall:** the show permit (city design, section 60). What, when, how many and the way out. A problem comes back with the reason, and only that line is asked again. 10 by 6 meters at 1.5 square meters each is room for 40 people. One permit is one show on the stage in the square. One in four puts a coin in the hat. A quick bow is still free.
- **The building permit** (section 61) is only talked about so far. It doesn't stop anybody from building.
- **The mayor** is out. The door is there, for later.
- **Working names** (issue 153): Officer Speur the bloodhound, Captain Blus the elephant, Stempel the tortoise.

## 1.75: swinging with Kwaai, and a check of the facts

- **The swings in the city park:** Kwaai is on one and the other is free. Tap it, press Enter beside it, or use the panel. While Kreos has the lost mitten, Kwaai gets that first.
- **It's a real pendulum.** `a' = -(g / length) * sin(angle)`, with a little friction, on 1.7 meter chains: a little over two and a half seconds there and back. A pump all the way back adds height. A pump at any other time slows the swing. Six good pumps finish it, and the height has a limit.
- **The science:** Kwaai is much heavier, and still keeps time with Kreos, because the time depends on the length of the chains and not on the weight.
- **Reduced motion:** no moving scene. The swing happens in words.
- **Facts checked and changed:** a chirping smoke alarm *usually* means the battery, and if it keeps chirping, the alarm is too old. Cooking is the leading cause of home fires, not "most". A hydrant needs about 3 feet on every side. Koala prints are hard to tell from ours even under a microscope. Corner stones help to tie two walls together. Overlapped bricks are stronger than stacked ones.
- **Time travel is the Imagination Realm.** Every trip with the clock tower's dial goes there, and the game says so: on the way in, on the sign while Kreos is there, and in the panel. Today is the real world. So the trips may bend science, and the city may not. This part of the realm does know about the real city, unlike the dream's villages.

## 1.76: Firststone, the dinosaurs' town

Michael's idea. "Long, long ago", through the clock tower, is part of the Imagination Realm, and somebody there needs help.

- **The story:** Ouma Steen, an old armored dinosaur in a yellow hat, is building the very first town. Every night it's carried off by painted cardboard, sent by Skrik, who doesn't like things that last.
- **Five buildings, in order (`DINO.builds` in model.js):** the well, the wall, the drum tower, the water channel and the great hall. Each has a reason it works (water in the ground, a wide base, the speed of sound, water runs downhill, the arch), and each helps in the raids after it: a bigger bag, raiders slowed on foot, a warning of who's next, and splashes from the one with the long neck.
- **A raid (`raidScene`):** the building goes up while Kreos keeps the raiders off with shells of water. Tap a raider, or walk with the arrows and press Space. The big shell on the left fills the bag. A raider that gets through carries off stones, and there are five to lose. Losing costs nothing, and the next try is slower.
- **Why water:** cardboard goes soft when it's wet. Nobody gets hurt: the cardboard flops off home, and the dinosaurs run.
- **From the old lands:** Gem Slime, Pipe Puff, Straw Stalker, Moss Golem, Tape Knight, Fold-wing Flapper, Stormkite. **New cardboard:** Tube Wiggler, Carton Stomper, Flat Rex, Pteroflap. **Evil dinosaurs:** Gryp the thief, Bonker the hard-headed, and Skrik, the boss with the crown. Water doesn't make a dinosaur soft, so they take more splashes.
- **After the hall:** Ouma Steen asks Kreos to keep watch, as often as you like, and remembers the best one.
- Debug words: `dinosaurs`, `dino 2` to `dino 5` (that building is next), `dino town` (all of it is built).
- Later, maybe: the new raiders in the bestiary. Names are working names (issue 153).

## 1.77: Inside the great hall

- **Going in:** once all five buildings of Firststone are up, tap the great hall, press Enter at its door, use the panel, or choose "Go inside" right after the last raid.
- **Inside (`hallScene`, `HALLTHINGS`):** everybody's home for supper. There's the picture of Kreos on the wall, the fire, the arch, Dons and the drum, fern soup, Skrik's lost crown, and the one with the long neck at the window.
- **What's real:** a wooden frame holds an arch up until the top stone is in. Hot air rises, and takes the smoke out through the roof. A sound is air, shaking.
- Ouma Steen can be asked for a night watch from in here, too.
- 1.77.1: **nobody walks on water.** Every time has a real crossing (`eraCross`): logs tied together long, long ago, a plank bridge with rails a hundred years ago, and a glowing one a hundred years from now.
- 1.77.1: **the clock tower is still being built a hundred years ago (`towerWork`).** Tok's clock is in, but there's no roof or bell yet: scaffolding, a hoist, and a stack of bricks.
- 1.77.2: **the hills a hundred years ago** have a few log cabins and some trees, not a row of tall houses. Some cabins are still being built (`logCabin`).
- 1.77.3: **the three old shops (`oldShop`)** are built the way people built then, and nothing is quite straight. The hat shop is logs. The bakery is stone and timber, with a stone chimney. The wheel shop is rough gray boards under wide eaves. All three have wooden shingles, small panes, plank doors with iron straps, and signs painted by hand. The sketchbook's facts still match what's there. Each is drawn once and kept.

## 1.78: A hundred years from now, rebuilt

- **`futureBack`:** evening, and everything glows. Twisting towers with gardens on them, bridges between them, a sky train, flying pods, a moon with a town on it, a lift that goes all the way up to space, and a street of dark glass with light running through it. The street lamps are flowers: by day, the petals would drink the sun.
- **The places are the same ones:** the Big Library (a glass dome with a tree and flying books in it), the old clock tower (still brick, with rings of light), the Kreos Room (with Kreos as a hologram on the roof), and the Great Oak, with lanterns, stairs and seven houses. If nobody planted the acorn, there's a sign made of light: "Something will go here."
- **Fish made of light** swim over the street. It's still the Living Pond.
- What doesn't move is drawn once and kept (`futPix`). Reduced motion holds everything still.

## 1.79: Inside the clock, rebuilt

- **The gears really mesh (`cogAt`):** every tooth is the same size, so a gear with half the teeth turns twice as fast, and neighbors turn opposite ways. They move once a second, with the pendulum.
- **The face from behind:** sunlight comes through it, the city shows through it, and the numbers and hands are backward.
- **The time machine:** four round windows, and each one shows the real place it leads to (`clockWindows`): they're drawn again when something there has changed. The names are under them, and the red lever points at where Kreos is.
- **Also in here:** Tik's shelf, small clocks that all tell the right time, the pendulum in its case, the door marked OUT, and the yellow Leave button.
- 1.79.1: **the rain is quieter**, about a third as loud, with less hiss.

## 1.80: The campground, a first visit

The first step of `docs/design-camp.md` (sections 80, 82, 83, and the first twelve pages of 89).

- **Getting there:** the next time Rustig is at the shops after the postcard, there's a trail map. The number 4 bus (`CAMPBUS`) goes to the trailhead, and the last mile is on foot.
- **The wild country (`campMap`, `campLayout`):** the camp in the middle and eight parts around it, in a different order for every farm, with the creek, the beaver pond and the marsh always joined. It uses the same walking and way-finding as the woods (`wFree`, `wRoute`). Yellow blazes lead back to camp.
- **The field journal (`CAMPPAGES`, `campArt`):** each page is a close-up drawing and one thing to notice in it. Some can only be found in their season.
- **The tent (`CAMPSITES`):** five spots with things for and against, three steps to put it up, and a morning that tells how it went.
- **To try it:** type `camp` in the debug box, or `camp journal` for every page.
- 1.80.1: **the pill bug is drawn from above**, so both legs of each of its seven pairs can be counted.
- 1.80.2: **the vulture no longer pops into the sky:** it was being hidden by a point 300 pixels below it.

## 1.81: Camp skills, and Windstorm's visits

The second step of `docs/design-camp.md` (sections 81, 84, 85 and 86).

- **The bag (`CAMPBAG`, `bagPack`, `bagTell`):** 16 pounds at most, packed at the bus stop with the forecast in view. Somebody at home has to know the plan before the bus goes. The first morning tells what was missing.
- **The fire (`firePrep`, `fireLay`, `fireTest`, `fireDouse`):** everything ready first, then small to big, with room for air. Rustig holds the matches. Nobody goes to bed, or home, until it's cold. No fires in wind, rain or a heat wave.
- **Water (`campPot`, `potTick`):** the boil lasts one real minute.
- **Food (`campSupper`, `campBox`):** whatever smells goes in the bear box. What's left out brings somebody in the night, and leaves tracks to read.
- **The dragon's visits (`dragonVisit`, `dragonNews`, `dragonTell`, `dragonTreat`):** every third day he's in the barn. Before, he only stood there. Now he follows Kreos, tells the news from wherever the realm's story has got to, and there's a ball, a snack and a brush. The house says when he's there.
- **The hollow tree** had a whole small tree pasted on top as its crown, trunk and shadow too. Now it's only the crown (`mapTree`'s `crown`), and it has limbs of its own in winter.
- 1.81.1: **Rustig gives real guidance** (`campGuide`, `rustigTalk`). Before, he said the same line all day. Now he says the most useful thing first (the fire, the pot, the tent, what still smells, the closest empty journal pages, with true directions), offers a button to start it, and doesn't repeat himself until he's said it all.
- 1.81.2: **once the campfire is out after 8 PM, Kreos goes to bed** (`fireBed`, `campBed`). If supper is still out, there's a chance to put it away first.
- 1.81.2: **the tent stays up after a bad night.** It used to be packed away without a word, and Kreos woke up by the cabin. Now Kreos wakes up beside it, and can take it down and try another spot. If the tent was never finished, the morning says so.
- 1.81.3: **Kreos carries the pot** from the creek to the fire, and puts it on (`potHeld`, `potCarry`). It used to pop up beside the woodpile. After it boils, it cools beside the fire.
- 1.81.4: **bed is always there from 8 PM** (`bedOk`, `bedGo`): on the Tonight card, at the tent, in the cabin and from Rustig. Before, it was only offered at the moment the fire went out.

## 1.82: Finding the way

The first half of step 3 in `docs/design-camp.md` (sections 87 and 91).

- **Yellow blazes (`campBlaze`, `blazeLook`):** the first time Kreos leaves camp, Rustig explains the paint. Any blaze or arrow post can be tapped, and says which way camp is.
- **The map (`mapTurn`, `mapAsk`):** turn it until its N matches the needle.
- **The course (`courseOf`, `courseTick`):** four hidden posts around camp, then six across the wild country. Each is a direction and a number of paces. A compass and a counter are on the screen, and there are buttons to walk by direction and count.
- **The lost game (`lostTry`, `lostGo`):** walking on makes Kreos harder to find, and a little map shows it. Then what helps, and three blasts.
- **Two new camp skills,** so there are six.

## 1.83: Reading the sky

Section 88 in `docs/design-camp.md`.

- **Look up (`campClouds`, `skyGo`, `skyArt`):** the clouds at the camp come from the weather that's really coming. Now and then the wisps come to nothing.
- **The lesson (`SKYASK`, `skyLesson`):** four kinds of clouds, and what to do about thunder.
- **The weather log (`skyGuess`, `skyResult`, `skyLog`):** guess wet or dry for tomorrow. The morning says how it went. A sudden thunderstorm doesn't count. The first checked guess earns the seventh camp skill.
- **Thunderstorms (`campStorm`, `stormGo`, `stormTick`):** some warm summer afternoons, only at the camp. A cloud grows for three hours first. At the first rumble everything stops until Kreos is in the cabin, and then it's 30 minutes after the last thunder, with one more rumble to start the count again.
- **Debug words:** `camp sky` and `camp storm`.
- 1.83.1: **no trees between the posts** (`wayClear`). The straight line from each post to the next is clear the whole way. Finding a post brings Kreos right up to it, so the next count starts from the right place.

## 1.84: A smaller camp menu

- **Pictures and a drawer (`campMenu`, `campMenuCard`, `cTile`):** eight pictures instead of a stack of cards. Only one opens at a time. A yellow ! means there's something to do, and a green check means the skill is learned. Until the player picks one, the most useful one is open.
- **Trails (`trailPad`):** a little compass of arrows, with a house in the middle for the way back to camp. Yellow arrows go somewhere new.
- **The course:** the eight directions are a compass of arrows, too.
- The pieces (`.ctile`, `.cdrawer`, `.cpad`) are made to be used in other places.
- **Debug words:** `hide saved` and `show saved`, for the “Saved on this device” label. If saving ever fails, the warning still shows.

## 1.85: Look, don't touch

- **Leaves (`LEAFASK`, `leafLesson`, `leafRound`, `leafPick`):** six of Rustig's drawings, and then a game: find the poison ivy among three plants, three times in a row. Every plant is drawn from the same parts (`sprigArt`, `wholeLeaf`), so what tells them apart is what tells them apart outside.
- **Two real plants (`plantSpots`):** poison ivy in one part of the old forest, Virginia creeper in the other. Kreos stops a few steps away. Not in winter.
- **Tick check (`tickDue`, `tickLook`, `tickOff`):** back in camp after the meadow or the forest, except in winter. The first one always finds a tick, and after that it's about three in ten. Rustig takes it off.
- **First-aid box (`AIDASK`, `aidStep`):** once Kreos has seen four parts of the map, there's a sore heel to look after.
- All three together earn the eighth camp skill.
- **Debug word:** `camp leaves`. It starts this part again from the beginning.

## 1.85.1: The shops, in pictures

The shops' tabs, the hardware store, seeds, bikes, the bus stop and packing the bag are pictures now (`pTile`, `facts`, `shopArt`). Tap one, and its words and its button open under it. The bus tab asks where to first, so only one bus shows at a time, and the timetable is behind *All times*.

Supper at camp now needs a lit campfire (`supperFire`). When it's too wet or windy for one, Rustig cooks on the cabin stove.

The poison ivy lesson says *leaves in a bunch*, with numbers on the picture (`leafMarks`). Botanists call the whole bunch one leaf, and each part a leaflet, but that got in the way. Hot, dry days count as too dangerous for a fire. Rustig says so himself, once a day (`noFire`), and says that supper is inside.

## 1.85.2: Sleep, from 8 PM, on the picture

Bed at camp was there from 8 PM, but inside a picture in the panel, and it was missed more than once. Now the same Sleep button as everywhere else is on the scene from 8 PM, on every part of the campground. The panel opens on Bed, too. The number 4 brings Kreos back to the shops, where he got on, and not to the house.

## 1.86: Pictures in every real-world menu, and postcards that turn over

- **Tabs** (`TABPIC`, `tabPics`) and **buttons** (`BTNPIC`, `dressButtons`) get a picture from one table each. A new button only needs a line there.
- **Tiles:** selling, pond upgrades, home goods, the map and the city's blocks. Tap one, and what it does opens under it.
- **The Imagination Realm keeps its own look** (`realWorld`), and so does the cave when Kreos is a warrior or a magician.
- **Postcards** (`cardOpen`, `postPic`): the painting on the front, and a message on the back. Rustig's has his trail map. They're at the shops, and on the fridge at home.
- **Building materials** are at the hardware store too, for the same price as Oulik's stall. The automatic order is still set at the stall.
- **At night in the house** there are two things to do, and nothing else: Sleep, and the Imagination Realm (once there's an egg). The tabs, postcards, repairs and links come back when Kreos wakes up.
- **Windstorm talks in a speech bubble** over his head, not in a pop-up. The first tap says hello, and each one after that tells one more piece of news. It's an HTML element, so the words stay readable on a small screen.
- **The garden is in tabs**: Veggies, Flowers, Stand (with deliveries and the basket) and Barn. Each one fits beside the picture. Tapping a part of the picture opens its tab.
- **The free skate leaderboard** shows before a run, in the picture: the top three, where the last run came (with the score just ahead of it when it isn't in the top three), and how many points to the next score and the top score. The same board is on the end-of-run card and at the skate park. The last run is saved even when it isn't one of his ten best.

**1.87:** at the shops, Kreos and the visitors from out of town walk in from the edge of the picture, and the visitors walk off again when the shops close.

**1.88: time in the real world**
- **Two speeds.** At the pond, in the garden and in the woods, an hour takes 7.5 seconds, so nobody waits long for things to grow. Everywhere with people and opening hours (the house, the garage, the market, the shops, the city and the campground) it takes 52 seconds (`TOWNSLOW`), and the clock shows quarter hours. Once Kreos is in bed, the night is quick.
- **Walks take time** (`walkMins`): the market is 10 minutes from the house and the shops are 15, all on one road. Kreos won't set off for a market that will be shut when he gets there.
- **Jobs take as long as they would** (`JOBMINS`): 5 minutes to buy something, 10 to collect eggs, an hour for a toy, 4 hours for a duck house. The wagon still halves the picking.
- **The market closes at sunset,** and at 8 PM at the latest.

**1.88.1, the debug box:** it has a pick list of every word it knows (`DEBUGWORDS` in model.js, plus everything Kreos can be given). A new debug word goes in that list, and a test checks that each one works. If a word needs the grocery store or a dream first, the box does that by itself. `realm` goes straight into the Imagination Realm.

## 1.89: Night at camp, and the North Star

Section 90 in `docs/design-camp.md`. The first way to the elves (section 98) comes after this.

- **A real sky (`STARS`, `starAt`, `starHour`):** 90 real stars, placed for the day, the hour, and 40 degrees north. The Big Dipper goes around during the year, and Orion is gone in summer. The faintest stars, the planets and the moon aren't real or aren't there.
- **When (`starWhy`, `starDark`):** any clear night at camp, from an hour and a half after sunset, or just before bed in summer. Not under cloud, and not with a fire going.
- **Finding north (`starJoin`, `starNorth`):** a red light first. Tap the Dipper's stars, then the two pointers, then follow them to the North Star, and straight down to the ground. `camp.stars.north` remembers the day.
- **After that:** the whole night in a few seconds (`starTurn`), Cassiopeia, and one pattern for each season. Eight night pages in the field journal.
- **Debug word:** `camp stars`.

## 1.89.1: The house opens sooner

Players were on day 26 and still couldn't go into the house, and nothing told them why.

- **The house (`homeOpen`)** opens the morning after the first carp settle in, about day 4. Kreos wakes up at home from then on. The market, the garage and the shops still open with "A living pond" (`townOpen`).
- **Healthy days add up.** Five are still needed, but a bad day no longer sets the count back to zero.
- **The list (`livingSteps`):** everything the pond still needs, ticked off, with how far along each one is. It's at home, in the Guide under Milestones, and on any locked card.

## 1.89.2: What's new

- **The note:** the first time somebody opens the game after an update, a "What's new" note lists what changed since the version they last saw (three versions at most). Brand-new players don't get one. It waits for talks, battles, dreams and cut scenes to finish.
- **Reading it again:** Guide, Settings, What's new.
- **For every merge:** add an entry at the top of `news.js`, in words for players. A test fails when the version in `index.html` has no entry.

## 1.90: The first visit to the elves, and Rustig always knows what's next

Section 98 in `docs/design-camp.md`.

- **When (`elfDue`):** a clear night at camp, with the tent up, any night after the one when Kreos found the North Star. Not in winter. It happens once.
- **The way in (`leafStart`, `leafDraw`, `elfDream`):** the real sky first. Only after his eyes are shut is there a leaf among the stars, and then the stars come down and turn into lanterns. It works for players who have never been to the Imagination Realm.
- **The Lantern Wood (`elfMap`, `elfSays`):** Skemer, the lantern-keeper, asks Kreos to look at the biggest tree. It's sick. The clues for section 99 are there to see (beetles, a dry spring, carvings), and nobody explains them. The name is in one place (`ELF.name`).
- **Waking up (`elfWake`, `campWake`):** in the tent, with a silver leaf. A dream that began in the tent ends in the tent, also at sunrise.
- **The leaf door:** in Under-Peak, past the Glowcap Lake, and there and back.
- **What's next? (`guideCard`, `campTonight`):** at the top of the camp's panel, Rustig's next useful thing, with a button that goes there. *Rest until supper* and *Rest until dark* (`campRest`) skip the waiting. It stops before a thunderstorm.
- **Debug words:** `elves` and `leaf door`.

**1.90.1:** once Kreos has the campfire skill, making a fire and putting it out are one tap each (`fireQuick`, `fireOutQuick`). The steps are only for learning.

**1.90.2:** the same for water. With the safe water skill, filling the pot asks nothing, and one tap boils it for the full minute, cools it and bottles it (`potQuick`). The clock at camp moves on by about 20 minutes.

Also in 1.90.2: a **Rest** tile, everywhere in the campground (`campRests`, `restBody`): an hour, until supper, until dark, or to bed after eight. It never goes past the start of a storm, or bedtime.

## 1.91: Back to the elves from any bed, and the leaf on the dresser

- **The leaf goes home (`leafHome`, `dresserLeaf`):** the first time Kreos is home with it, it goes in a jar on the dresser, like the egg did. It glows at night. Touch it, or tap *The Lantern Wood*.
- **Any bed (`bedHere`, `elfWhy`, `elfBed`):** home, the tent or the cabin, a hotel room, Vinnig's sofa, and the sleeping bag in the woods or the cave. He wakes up where he lay down (`campWake`, `bedMorning`). From the sofa, he takes the first bus home. The first visit still has to be from the tent, under the stars.

## 1.92: The elf town, and the front gate

Section 99 in `docs/design-camp.md`, up to working out the chain. How to stop it is the next part.

- **Two ways in.** The silver leaf opens the gate at the top of the Lantern Wood. The front gate (`frontgate`) is deep in the forest on the main map, in every realm, and it's marked on the map once he has the leaf. It's barred until the elves open it.
- **The dragon (`frontGo`, set `visit`):** the first time Kreos walks to the front gate, the dragon lands and tells him what's going on, then offers to fly him over it. After that, the elf town is on the list of places to call him to. Without the silver leaf he gives a hint instead: sleep under the stars.
- **The town (`townMap`, `elftown`):** a meeting stump, four elves, and six things to look at.
- **The elves (`ELVES`, `townSays`):** Dou blames the spring, Kewer the beetles, Grens the wastelands. Toeval says it's bad luck, and is the one who carves the names.
- **The clues (`ELFCLUES`, `townLook`):** one question each, about what the evidence means. A wrong answer gets something to think about.
- **The chain (`ELFCHAIN`, `ELFASKS`, `townChain`):** the causes in order, then that it's a circle, and then that taking away only one cause doesn't stop it. The elves open the front gate.
- **Battles:** only against the rot, the Crumbly Rotling and the Spongy Shelfcap, and a new player can win them. Out of hearts, Kreos stays in town.
- **Debug words:** `elf town`, `elf chain`, `elf gate`, `elf gate early`.
- **Also:** the Home tab says by day that the leaf is on the dresser, and long journal entries aren't cut off after saving any more.

## 1.92.1: Quicker seeds, quicker paths

- **Seeds (`seedTile`, `seedTap`):** the first tap picks a seed, and the buy buttons (+1 bed, +6 beds) sit on its picture. Tapping the picture again buys seeds for one bed. A quick double tap only picks it.
- **Elf paths (`roadTile`):** the paths in the Lantern Wood and the elf town use tile 5, which is slow in the mountain passes. Now they count as roads, for walking speed and for finding the way.

## 1.93: The Dry River

Section 100 in `docs/design-camp.md`, part 1.

- **The land:** `dryMap(bits)`. The bits are the clues about the way (`way` in `DRYCLUES`), so the same map is drawn with more of the riverbed showing.
- **The way in:** `drygate` on the main map, placed last in `worldMap`, and `m.bed`, the tiles where the old riverbed shows.
- **How the river is drawn (`riverLine`, `riverIn`, `riverTile`):** as a winding curve of round blobs (`m.rv`), dot by dot, and not from the tiles, so it has no square corners. Tile 5 and `m.bed` are worked out from the same curve.
- **Saved in** `realm.elf.dry`: the first day there, the clues, the last camp, and the day he found the wall.
- **Out of hearts:** he wakes up at the last camp he rested at.
- **Debug words:** `dry gate`, `dry river`, `dry canyon`, `dry falls`, `dry wall`.

## 1.94: The river comes back

Section 100 in `docs/design-camp.md`, part 2.

- **Saved in** `realm.elf.dry`: `lake`, `told`, `part`, `split`, `water` and `home`. Each one counts only if the one before it does.
- **Running water:** `dryBits` is 15 once the gate is open. `wetDot` draws the same bed with the river in it, and `riverShine` moves the light. Nothing about where he can walk changes.
- **Debug words:** `dry lake`, `new river`, `water gate`, `wet river`.
- **The shops:** the "You are here" sign is drawn last, in front of everybody.
- **The dragon's hints:** `dragonHint` picks the next step from where the elves and the river have got to, and he says it first when he visits the barn (`dragonNews`). A dragon who still lives at home acts it out instead (`dragonNudge`). Debug word: `dragon visit`.

## 1.95: A lantern for every name

Section 101 in `docs/design-camp.md`.

- **Saved in** `realm.elf.lamp`: `think`, `king`, `cap`, `made`, `hung` and `lit`. Each one counts only if the one before it does, and none of it counts before the river is home.
- **Pictures:** `elfThing` puts a lantern on a tree's own picture once it's hung (`LAMPAT`), and `lampGlow` lights it.
- **Debug words:** `name lanterns`, `ask the king`, `glowcaps`, `lantern bench`, `hang lanterns`, `last lantern`.

## 1.96: Nine new trees

Section 102 in `docs/design-camp.md`.

- **Saved in** `realm.elf.grow`: `ask`, `seed`, `spot`, `done`, `test` and `odd`. Each one counts only if the one before it does, and none of it before the lanterns are lit.
- **Pictures:** `greenTile` grows grass over the dust and leaves the circle gray. `youngTree` draws each kind at three sizes. Kreos can walk right over the planting spots.
- **Debug words:** `new trees`, `tree seeds`, `plant trees`, `last tree`, `green valley`, `odd circle`, `odd answer`.
- **Fights by the river:** each part of the valley has a scene of its own (`dryBack`), and `riverMode` lays the river into it: beside him, around his legs, or as a dry bed. It works along the river in the big realm, too.
- **Wading** (`wading`) is slower than walking on land. A dry bed is still as quick as a road.
- **Question pictures in the Imagination Realm are pixel art:** use `pixPic` there, and `wayPic` in the real world. Anything a player has to count or read needs lines at least 2 wide, on even numbers.

## 1.97: The lid

Section 103 in `docs/design-camp.md`, part 1.

- **Saved in** `realm.elf.rot`: `rub`, `read`, `agree`, `yes`, `open` and `met`. Each one counts only if the one before it does.
- **The old alphabet** is `OLDL`: a few strokes for each letter. `wordPic` shows the letters on three lanterns, and the word to work out.
- **The new map** is `rotgate`, with `rotTile` for the ground. Its people are creatures (`critter`).
- **Debug words:** `old writing`, `old words`, `the meeting`, `the lid`, `rotten realm`.
- **1.97.1:** all four elves stand around the stump for the whole meeting (`MOOTAT`), and walk off when the words say so (`mootStep`). They used to stay at their usual spots, and vanish on the last yes.

## 1.98: Help wanted

Sections 79a to 79c in `docs/design-city.md`. This is the first piece of 79a.

- **Rules (`SLICE`, `sliceStep`):** `sign`, `dough`, `wait`, `work`, then `mix` and `done`. `late` is after 7 PM. Saved in `city.slice`.
- **Orders (`SLICEORDER`, `sliceTickets`, `sliceCheck`):** ten kinds. `SLICEDAYS` says which ones come on which shift. A test tries every possible pizza to prove that each kind has an answer. `sliceCheck` says the first thing that's wrong, and why.
- **Pay:** 4 coins and 1 for each order right the first time, 2 for the dough, and the last slice counts as eating there today. It shows in the books as "Working in the city".
- **The science of the dough:** water is about 60% of the weight of the flour in an ordinary pizza dough. A cup of flour weighs about 120 grams and a cup of water about 237, so 10 cups of flour go with 3 cups of water (1.98.1, Michael's idea: cups, because that's what people have at home). Yeast eats sugars and makes carbon dioxide, and the stretchy gluten holds it in.
- **The scene:** `slcScene`. `SLC` holds what Kreos is doing. Korsie is `korsie` in `drawFriend`.
- **Debug words:** `help wanted`, `pizza dough`, `pizza`, and `pizza 2` to `pizza 5` for harder shifts.

## 1.99: Down into the heap

Section 103 in `docs/design-camp.md`, part 2.

- **Saved in** `realm.elf.rot`: `why`, `reed` (three), `air`, and `deep`: `ask`, `cup`, `knot` (a to e) and `end`.
- **The map** `rotdeep` has five regions. `deepBits` says which of its three cracks have a bridge. A test walks it at each stage, so nothing can be reached too early, and nothing is ever cut off.
- **The threads** are drawn live (`deepThreads`), and the light starts when the words say so (`deepStep`, `sayWait`). The dark gets lighter with each knot.
- **Debug words:** `the stink`, `the threads`, `mushroom wood`, `the crossroads`.
- **The donate button** is under "Kreos suggests" (`.give` in `index.html`), for grown-ups. It's Michael's PayPal button, as our own yellow one: PayPal's picture and tracking dot are left out, so nothing goes to PayPal until somebody presses it. It's hidden in the Imagination Realm.

## 2.0: Two crews

Section 103 in `docs/design-camp.md`, part 3, first half.

- **Saved in** `realm.elf.rot.crew`: `met`, `n` (rounds done, up to 3) and `done`, for `chewers` and `diggers`.
- **The rooms** are `chewden` and `wormden` (`CREWDEN`). Bugs are drawn by `bugArt`.
- **The puzzles** are on a card (`jobCard`): a canvas for mouse, touch and arrow keys, with Undo and Start again. The rules are `chewRun` and `digRun` in `model.js`. A test tries every way to cut each log, so each goal is the best there is, and digs a way through each wall.
- **Debug words:** `chewers`, `diggers`.

## 2.1: The other two crews

Section 103 in `docs/design-camp.md`, part 3, second half.

- **Saved in** `realm.elf.rot.crew`, as `threads` and `tiny`. A save from 2.0 gets them empty.
- **The rooms** are `threadden` and `tinyden`. What the crews say is in `CREWPAL`, and they're drawn by `newCritter`.
- **The puzzles** are `threadRun` and `heapRun` in `model.js`, on the same card as before. `jobCard` can now have more buttons, and things that can be dragged (`down`).
- A test tries every set of threads, so the limit is the least that works, and packs every heap.
- **Debug words:** `threads`, `tiny ones`. (`the threads` is still the one in part 2.)

## 2.2: The Big Stink

Section 103 in `docs/design-camp.md`, part 4.

- **Saved in** `realm.elf.rot.stink`: `ask` (Old Humus opened the door), `met`, `n` (rounds done, up to 3) and `end`. A round that's left half done starts again.
- **The mix** is in `model.js`: `mixAdd`, `mixGood`, `mixSmell`. A test checks that there's a way out of every possible mix, so nobody can get stuck.
- **The action** is in `game.js`: `RW.pit` holds the round, `pitStep` runs it once a frame, and `pitActors`, `stinkArt` and `pitHud` draw it. Burps come slower to somebody who's been hit a lot.
- **Debug word:** `big stink`.

## 2.2.2: Tidy books, and winter skies

- **Where the coins went:** the ledger had bus rides, hotel rooms and dinners down as "Around the farm". They're now under "In the city" and "On the bus" (`bookAt` in `model.js`). Toys sold on the stall count as the market. Old saves are sorted out when they load.
- **A visitor who left early:** the job is called off, and so the journal no longer says that the trade happened (`undoHelp`). One line says that the visitor had to go home first.
- **PR 219:** the cloud pictures at the camp have snowy hills in winter.

## 2.3: The circle grows

Section 103 in `docs/design-camp.md`, part 5. The end of the Rotten Realm.

- **Saved in** `realm.elf.rot.ring`: `ask`, `soil` (a 0 or 1 for each tile in `ringTiles`), `spread`, `plant`, `grown` and `end`. If Kreos wakes up or leaves in the middle of the apology or the hundred years, it starts again from the apology.
- **The map:** once it has grown, `dryBits` has 16 in it, and the map has the oak (`ringoak`) and a sign.
- **The scene:** `CUT` with `years: true` goes to `yearsScene`. `CUT.then` runs when a cut scene ends, or is skipped.
- **Debug words:** `bag of soil`, `old acorn`, `big night`, `fallen leaves`.

## 2.4: The Leafy Fork, setting up the tables

Phase 8 in `docs/design-city.md`.

- **Saved in** `city.fork`: `met`, `n` (shifts), `best` and `day`. A shift that's left half done starts again.
- **The rules** are in `model.js`: `FORKORDER` makes the tickets, `FORKDAYS` says which ones come on which shift, and `forkCheck` says what's wrong, in words. `forkChairs` puts a chair on every side of a table that faces open floor. A test seats every kind of party.
- **The room** is in `game.js`: `FRK` holds the shift, and `frkScene` draws it from above. Tap a square, drag a table, or use the keys.
- **Netjies** is a hare, and `FC.netjies` has the first long ears in the game. The name means "neat" in Afrikaans.
- **Debug words:** `move a table`, `tables`, and `tables 2` to `tables 5`.

## 2.6: Down the pole

The first step of `docs/design-tours.md` (sections 111 and 113).

- **The tour list works for the fire station.** `civMorning`'s neighbor, `tourMorning`, sends the note. `civ.call` is the day it came, and `civ.badge` the day Kreos finished the tour. Which tours are ready is in `TOURS`.
- **The pole (`POLE`, `poleStep`, `poleLanding`, `civPole`)** is real physics, and a test checks it. `game.js` only draws it: `poleScene`, from upstairs to the mat.
- **One control:** hold to grip, by mouse, touch, the space bar or the button. With reduced motion on, Kreos picks a grip, and it's three still pictures.
- **Debug words:** `fire tour` (the tour is ready, no badge yet) and `pole` (at the top of it).

## 2.7: Lights and siren

The second step of `docs/design-tours.md` (sections 111 and 115).

- **The police car (`carScene`)** is parked in the yard. It has lights, a wail, a yelp, a horn and a radio, as picture buttons on the dashboard. They're in the panel too.
- **The numbers are in `SIREN`** in `model.js`, and the sound and the drawing both use them. Tests check that they're like a real siren's.
- **The siren (`siren` in `sound.js`)** goes until it's stopped. `carHear` looks a few times a second at what should be sounding, so it can't be left on after Kreos gets out, goes to bed, opens the map or leaves the page.
- **Two experiments:** Speur drives past holding one note (the Doppler effect), and a car flashes from a hill 1 kilometer away (light gets here first, sound about 3 seconds later).
- **Safe lights (`carGlow`):** red and blue each come on once a second, and fade. With reduced motion on, they just glow.
- **Debug words:** `police tour` and `siren`.
