# The Living Pond: City design

Feature plan for the city in The Living Pond (Super Cool Kit). It follows the format of `docs/design-year-one.md`: each numbered section becomes **one GitHub issue**. Numbers continue from section 55. Checked against version 1.60.1 (commit 9380669).

Parts marked **(suggestion)** fill a gap and haven't been agreed with Michael. Change or drop them freely.

## The big picture

**The end goal:** Kreos helps turn the empty lot into a hotel, fancier than the Tick-Tock Hotel the city already has. The player learns the basics of putting up a larger structure, and then what business competition is.

**How the player gets there:** each block has its own small story and characters. Most of them also teach one part of the job, at a small and friendly size first. When the same skill comes back at the lot, it's familiar.

| Block | Its own story | What it gives the lot |
|---|---|---|
| Skate park | Build a bowl and a ramp to skate | Concrete and framing |
| City Hall block | Get a permit for a small show | Permits, fire safety, lighting |
| Arts block | Reopen the old theater | Research, the lot's history, repair work |
| Galleries | Make art and sculpture | A scale model and the outside design |
| City park | Clean up, and find useful things | The acorn, key, feather and bottle that wake up the city |
| Town square | The stage and the clock tower | The first permit, and the lot in other times |
| Market | Music, clothes, baking, toys, food | Mostly its own fun |
| Restaurant Row | Meals and a place to stay | The Tick-Tock Hotel, and a first look at business competition |
| Empty lot | The fancy hotel | Everything comes together |

## What is already built

Don't rebuild these. Extend them.

- **The map:** nine blocks, three by three. Top: Restaurant Row, arts block, City Hall. Middle: market, town square, skate park. Bottom: city park, galleries, empty lot.
- **Skate park:** four skaters who teach tricks, a rail, a ramp, and the endless "Free skate" run.
- **Town square:** the bus stop, a stage Kreos can climb up on for a short act, and the clock tower with time travel.
- **Restaurant Row:** four restaurants that serve a meal, and the Tick-Tock Hotel, where Kreos can rent a room and wake up in the city. This covers the plan for a place to stay, so staying there needs no new section. Its part in the competition story is section 72.
- **Empty lot:** once six changes from time travel are done, Hoog the giraffe arrives. Kreos asks four guests what they need, draws a plan within a budget, helps build it with a crane, opens it and sets a price. It is a hotel built around an oak tree.
- **Mostly signs and descriptions so far:** police, City Hall, fire station, theater, the galleries, and the clothes, toy and grocer shops. The library, museum and bakery change after time travel, but have no activities of their own.

## Decided

- **The lot stays a hotel.** It builds on Hoog's hotel, which already works in the game, and it is fancier than the Tick-Tock.
- **The new hotel introduces business competition,** through a conversation with the Tick-Tock while the new one is being built (section 72).

## Decisions for Michael

1. **How do the Star Knights reach the city?** They belong to the Imagination Realm, which never mentions the real world. Section 67 needs a reason they can play the theater's opening night. One option is that Kreos dreams it, in the theater. **(suggestion)**
2. **Which market shops come first?** All five are starting points, not commitments. Phase 7 can be cut down.

## Rules that carry over

- **Real science and real math.** Everything in the real world of the game (the farm, the woods, the market and the city) works the way it does in real life, and the numbers add up. Facts, measurements and formulas get checked before they go in. Only the Imagination Realm and the talking animals can break the rules. The clock tower's time travel is the Imagination Realm.
- All rules stay in `model.js`: deterministic, no DOM, no clock, no randomness. Every action returns `{ok, msg}`.
- `game.js` only calls actions, shows results, saves and draws.
- Characters have no pronouns: always use the name.
- Old saves must still load. Nobody loses a found item, a finished time travel step or an open hotel.
- Text suits 5th through 8th graders.
- Lessons come from doing. A mistake means trying again, never losing progress.
- Everything works by keyboard and touch, and respects reduced motion.

---

## Phase 4: the park and the skate park

### 56. The city park is a place to explore
**Problem:** The park is one long path. The player only moves left and right.
**Change:** Make the park an open area to wander in any direction, like the woods behind the pond. The fountain, playground, duck pond, river with its bridge, and rose garden become places within it. Unlike the woods, it has no creatures or battles.
**Keep:** Oulik on the thinking bench, Kwaai at the playground, the statue whose name appears once the clock is started, and Pit's answer carved on the fountain.
**Done when:**
- [ ] Kreos can walk up, down, left and right by keyboard, tap and touch
- [ ] All five places are there and easy to recognize
- [ ] Oulik, Kwaai, the statue and the fountain still say the right thing before and after time travel
- [ ] The "You are here" board still leads back to the city map

### 57. Clean up the park and find useful things
**Problem:** The six park items sparkle in plain sight, so finding them takes no effort.
**Change:** Scatter trash around the park. Kreos picks it up piece by piece, like clearing out the garage, and a few pieces have something useful underneath.
**Must not break:** four of the items drive time travel, and through it the hotel. They must always be findable:

| Item | id | Used for |
|---|---|---|
| Old brass key | `key` | Opens the clock tower and starts the clock |
| Blue feather | `feather` | Given to Dons; changes the museum |
| Message in a bottle | `bottle` | Shown to Pit; changes the fountain |
| Very old acorn | `acorn` | Planted; grows the oak on the lot |

The red mitten (`mitten`) and four-leaf clover (`clover`) have no use yet.
**Details (suggestion):** Cans and bottles earn a coin and boards become building material, as in the garage. Kreos can give the mitten back to Kwaai, whose mitten it is.
**Done when:**
- [ ] Trash can be picked up in any order, and progress is saved
- [ ] The four items above always turn up by the time the last piece is cleared
- [ ] Items keep their ids, and items found in older saves stay found
- [ ] An older save with every item found can still clean up, with no duplicates
- [ ] Tests cover a full cleanup followed by all time travel steps

### 58. Pour a concrete bowl at the skate park
**Problem:** The skate park is fun but teaches nothing about building.
**Change:** Kreos and the skate crew build a bowl. The steps are: dig and shape it, lay the steel, mix the concrete, pour, smooth it, and let it cure. Curing takes a few game days, so the player comes back to skate it.
**What it teaches:** the mix matters, concrete needs time to harden, and steel helps keep it from cracking.
**Details (suggestion):** Too much water makes a weak mix that cracks, and the player patches it and tries again. The crew explains why. Call skating here a "bowl session", since "Free skate" already names the endless run.
**Done when:**
- [ ] The player does each step, and a poor mix has a visible, fixable result
- [ ] The bowl can't be skated until it has cured, and the game shows how long is left
- [ ] The finished bowl can be skated and stays in the park
- [ ] The game records that Kreos has learned concrete

### 59. Frame a new ramp at the skate park
**Problem:** Building needs framing as well as concrete, and nothing teaches it.
**Change:** Kreos builds a new wooden ramp: measure, cut, put up the frame, brace it, and cover it. The ramp already in the park stays, because Oupa's ramp air trick uses it.
**What it teaches:** a frame carries the weight, and diagonal braces stop it from wobbling.
**Details (suggestion):** The player tests the frame before covering it. Without braces it sways, and the player can see where one is needed.
**Done when:**
- [ ] The player places the frame and braces, then tests it
- [ ] A weak frame shows why it is weak, and can be fixed
- [ ] The finished ramp can be skated and stays in the park
- [ ] The existing ramp and its trick still work
- [ ] The game records that Kreos has learned framing

## Phase 5: City Hall, fire and police

### 60. A permit to put on a show
**Problem:** City Hall is only a sign, and Kreos can use the stage without asking anybody.
**Change:** One of the first city jobs is a small show on the town square stage. Kreos goes to City Hall, fills in a short form (what, when, how many people), gets the permit, and puts on the show.
**What it teaches:** what a permit is for, and that it is a process and nothing to be scared of.
**Details (suggestion):** The form comes back once with one thing to fix. The fire station checks that the way out is clear and how many people fit. Climbing up for a quick bow stays free; only a real show needs the permit.
**Done when:**
- [ ] City Hall has somebody to talk to and a form the player fills in
- [ ] A form with a problem comes back with a clear reason
- [ ] The show happens on the stage, with an audience, once there is a permit
- [ ] The existing stage acts still work

### 61. City Hall: the building permit (2.5)

**Built, in a first version.** Once the four guests like the plan, Hoog explains what a permit is. Stempel's form asks four things: a foundation below the frost, two sets of stairs, lamps, and a fence around the oak's roots. A wrong answer comes back with the reason. The lessons at the fire and police stations (62, 63) can feed into it later. Saves that were already building count as having the permit.

**Problem:** The lot's building goes from plan to crane with no permission.
**Change:** After the plan is agreed, Kreos takes it to City Hall for a building permit. It works like the show permit, with more to it: the plan, fire safety (section 62) and lighting (section 63).
**Done when:**
- [ ] The permit asks for the plan, fire safety and lighting, and shows what is missing
- [ ] Building starts only once the permit is granted
- [ ] A save where building has started, or the hotel is open, counts as having the permit

### 62. Fire station: sprinklers and fire safety
**Problem:** The fire station is only a sign.
**Change:** The firefighters teach Kreos how sprinklers and fire suppression work. Kreos then adds them to the building plan and gets the fire permit.
**What it teaches:** heat sets off the sprinkler nearest the fire, not every one at once, and people need a clear way out from every floor.
**Done when:**
- [ ] A short hands-on lesson at the station shows how a sprinkler works
- [ ] The player places sprinklers and exits on the plan
- [ ] The firefighters check it, and say what is missing and why
- [ ] Passing gives the fire permit used in section 61

### 63. Police station: lights that make a place safe
**Problem:** The police station is only a sign.
**Change:** An officer walks around the lot with Kreos and talks about making it safe with lights. Kreos places lights around the building.
**Details (suggestion):** The walk is at dusk. Dark spots show on the ground, and each light brightens an area. The number of lights is limited, so where they go matters.
**Done when:**
- [ ] The player can see which spots are dark, and place and move lights
- [ ] Paths and the front door must be lit to pass
- [ ] The lights show on the finished building at night
- [ ] Passing gives the lighting approval used in section 61

## Phase 6: the arts, the lot and time travel

### 64. Library: find out how buildings work
**Problem:** The library reopens after time travel but has nothing to do in it.
**Change:** Kreos can look up how buildings work: foundations, frames, walls, water, and electricity. Pages are short and connect to what Kreos is building.
**Done when:**
- [ ] The library has a shelf of short, readable pages about building, once it is open
- [ ] Pages about concrete, framing and fire safety match sections 58, 59 and 62
- [ ] Pages read so far are saved

### 65. Museum: the town's old buildings
**Problem:** The museum is a fine building with only a description behind the door. Kreos can already visit the past, but nothing in the city shows what was seen there.

**Change:** Kreos can go inside and walk around, the way the library works. The museum starts out half empty. Kreos fills it by drawing old buildings in other times, putting a skeleton together, and lending a few finds from home. It tells the story of how a town gets built.

**Already in the game, and used here:** the clock tower's three other times, the blue feather and the small skeleton, the fish fossil and the geode from the garage, and two library books written "by the Museum" ("Why Buildings Look Like That" and "The City in Old Photographs").

**The rooms (suggestion):**
1. **The front hall.** The curator is at the desk: Stof, an aardvark, who digs things up and is always a little dusty. A floor plan shows which cases are still empty, so the player always knows what's left to find.
2. **The Old Town room.** Six empty frames. A hundred years ago, Kreos can tap a building and draw it in a sketchbook. Back home, each drawing goes up in its frame, and the player can slide between then and now. Next to it, a small cutaway model shows how it was built: a timber frame, a brick wall, an arch, a dome, columns.
3. **The Bone room.** The skeleton arrives in a crate, in pieces. The player puts it together, using the shape of each joint. The blue feather goes on last, once Kreos has given it to Dons. Until then there's an empty stand, and a card: "Nobody has found this one yet."
4. **The Hands-On room.** Build an arch from wedge-shaped stones over a wooden support, put in the keystone, then take the support away and see if it stands.
5. **Finds.** Kreos can lend the fish fossil and the geode from the garage. The card says "Lent by Kreos". They still show on the shelf at home, as a photo.

**What it teaches, with real math:**
- **Arches:** a half circle is 180 degrees. Build it from 9 equal stones and each covers 20 degrees; from 5, each covers 36. An arch pushes outward, so without something solid at the sides it spreads and falls.
- **Columns:** the load is shared. A 12-ton roof on 6 equal columns, evenly spread, puts 2 tons on each. Take two away and it's 3 tons each.
- **Scale models:** at 1 to 50, a 20-meter clock tower is 40 centimeters tall. The player works out one model's size.
- **How long ago:** a time line runs along the wall. If a hundred years is 1 centimeter, the last of the big dinosaurs, about 66 million years ago, are 6.6 kilometers away. The line runs out of the door.
- **Fossils:** how a bone turns to stone, and how scientists know that some dinosaurs had feathers.

**A mistake costs nothing:** the arch tumbles onto soft mats, and Stof says which way it was pushing. A bone in the wrong place wobbles, and comes off again.

**Where it leads:** finishing the arch records that Kreos has learned arches, which the bridge (section 79) can build on. The Old Town room keeps a frame for the empty lot, which gets the player ready for section 71. When every case is full, there's an opening evening, and Kreos gets a curator's badge.

**Build it in this order,** so that each step is worth having by itself:
1. The inside: walk in, look around, meet Stof, see the floor plan and the two rooms that need no time travel (the Hands-On room and Finds)
2. The sketchbook and the Old Town room
3. The Bone room
4. The time line and the opening evening

**Decided (Dec 24):** it's open from the start, half empty. Kreos draws the old buildings by tapping. Stof the aardvark is the curator, and all names get one more look before release (issue 153).

**Status:** part 1 is built (version 1.68). Parts 2 to 4 are next.

**Must not break:** the six time travel steps, the hotel that depends on them, and the feathered skeleton in saves that already have it.

**Done when:**
- [ ] Kreos can walk around inside by keyboard, tap and touch, and it's lit at every hour
- [ ] The floor plan shows what's full and what's empty, and says where to look next
- [ ] Each building drawn in the past appears in the museum, next to how it looks today
- [ ] At least one exhibit takes the player back to a place in the past
- [ ] The small dinosaur skeleton with the blue feather still appears after that step, and the player can put it together
- [ ] The arch can be built, tested, knocked down and tried again, with the angles shown
- [ ] Finds from home can be lent, and are never lost
- [ ] The game records that Kreos has learned arches
- [ ] Every fact and number has been checked
- [ ] Older saves load, and anything already done in other times counts

### 66. Theater: fix it up and reopen it
**Problem:** The theater has said "COMING SOON" since the city opened.
**Change:** Kreos helps repair the old theater. It is a smaller version of the lot job, using skills from the skate park, and it ends with the doors opening.
**Done when:**
- [ ] The theater has a before and after, inside and out
- [ ] Repairs use concrete and framing, and get easier if Kreos has learned them
- [ ] Progress is saved between visits
- [ ] The poster changes when the theater opens

### 67. Opening night with the Star Knights
**Problem:** The theater needs a first show worth the work.
**Change:** The Star Knights play opening night, each with their own instrument.
**Needs:** section 66 and decision 1.
**Done when:**
- [ ] The show plays once as an event, and can be watched again
- [ ] It fits the rule that the Imagination Realm never mentions the real world
- [ ] A player who hasn't formed the band yet gets a clear reason to come back later

### 68. Sculpture gallery: build a scale model
**Problem:** The galleries have nothing to do in them, and the plan for the lot is only a flat drawing.
**Change:** One of the three galleries becomes a sculpture gallery. Kreos makes a small model of the building there before the real one goes up. It should feel like the Super Cool Kit: cardboard and hands-on making.
**Details (suggestion):** "Odds and Ends", which shows things made out of other things, is the natural one to change.
**What it teaches:** builders use models to find problems while they are small.
**Done when:**
- [ ] The model is made from the player's own plan
- [ ] The player can look at it from more than one side
- [ ] Changing the plan changes the model
- [ ] The finished model stays on show in the gallery

### 69. Galleries: design the outside of the building
**Problem:** The player chooses what is inside the building, but not how it looks.
**Change:** The other two galleries help Kreos design the outside, with a mural or a facade the player makes. Sculpture from section 68 can be part of it.
**Done when:**
- [ ] The player makes a design with real choices, such as colors, shapes and patterns
- [ ] It shows on the model and on the finished building
- [ ] It can be changed later

### 70. The lot: put everything together

**Changed in 2.5, at Michael's request.** Hoog is the general contractor, and Kreos comes by to look. The player no longer runs the crane, and nothing "rests". The crews work from 7 to 5: dig (1 day), pour (half a day), cure (1 and a half days), lift the parts (half a day each), pipes and wires (1 day), paint and doors (1 day), then the last inspection. Hoog explains the real reason for each step.

**Problem:** The hotel can be built today without using anything learned around the city.
**Change:** Make this the fancier hotel in the city, and add the new steps to Hoog's project. The order becomes:

1. Meet Hoog, and ask the four guests (built)
2. Draw the plan (built)
3. Make the model and design the outside (68, 69)
4. Fire safety, lighting and the building permit (61, 62, 63)
5. Pour the foundation (uses 58)
6. Put up the frame (uses 59)
7. Lift the parts into place with the crane (built). While it goes up, Kreos talks with the Tick-Tock (72)
8. Open it and set the price (built)

**Details (suggestion):** If Kreos hasn't learned a skill yet, Hoog says who can teach it. A simple project list shows what is done and what is next.
**Done when:**
- [ ] The player always knows the next step and where to go for it
- [ ] The finished hotel is clearly fancier than the Tick-Tock, inside and out
- [ ] The foundation and frame use the same actions as the skate park, at a larger size
- [ ] The existing plan, crane, opening and price steps still work
- [ ] A save partway through building, or with the hotel open, carries on from where it was
- [ ] Tests run the whole project from the first meeting to opening day

### 71. See the lot in other times
**Problem:** Time travel shows the lot, but not much of the player's own work.
**Change:** Time travel is the city's version of the Imagination Realm. The lot becomes a reason to use it: a hundred years ago shows what stood there, and a hundred years from now shows what became of the player's building.
**Already there:** soft earth where the acorn is planted, and in the future a great oak, with a mention of the hotel once it is open.
**Done when:**
- [ ] The lot has something to discover a hundred years ago, and the acorn can still be planted
- [ ] The future shows the player's own building, with its outside design
- [ ] The future lot looks different before and after the building opens
- [ ] All six existing time travel changes still work

### 72. Two hotels: what competition means
**Problem:** A fancier hotel is going up in a city that already has one, and nobody at the Tick-Tock says a word about it.
**Change:** While the new hotel is being built, Kreos has a conversation with the Tick-Tock Hotel. This is where the game introduces **business competition**.
**What it teaches:** two businesses can want the same customers. Each has to give people a reason to choose it, and that can be price, comfort, service, or being good at something different.
**Details (suggestion):**
- The Tick-Tock's owner is worried and honest about it, and not a villain.
- Kreos finds out what guests like about each hotel, using the same user research as at the first market. The Tick-Tock has the clock tower view and costs 12 coins. The new hotel is fancier.
- Kreos helps the Tick-Tock choose what to be best at. More than one answer works.
- The price the player sets for the new hotel (already built) then affects both hotels.
- Today Hoog says the Tick-Tock is always full. Keep that, or change the line so the two stories agree.

**Done when:**
- [ ] The conversation happens once building has started, and before opening day
- [ ] The word "competition" is explained in plain words, through what happens in the story
- [ ] The player makes at least one choice that matters to the Tick-Tock
- [ ] Both hotels can do well, and Kreos can still rent a room at the Tick-Tock
- [ ] A save where the new hotel is already open can still have the conversation, with wording that fits

## Phase 7: the market shops

These are starting points. See decision 2.

### 73. Record shop: new music for the city
**Problem:** The record shop plays the same songs as the house and the first market.
**Change:** The city gets its own music. The shop offers new songs found nowhere else.
**Needs:** new music that the game has the right to use.
**Done when:**
- [ ] The shop's songs are different from the ones at the house and the first market
- [ ] The picked song plays around the city, and the choice is saved

### 74. Clothing shop: make your own clothes
**Problem:** The clothing shop is only a sign.
**Change:** Kreos designs and makes clothes there, and can wear them.
**Done when:**
- [ ] The player makes choices about the design and sees it before making it
- [ ] Kreos can wear finished clothes, and they are saved
- [ ] Weather clothes and skating pads still show when they are needed

### 75. Bakery and coffee shop: work a shift
**Problem:** The bakery reopens after time travel, but Kreos can't do anything there.
**Change:** The bakery is also a coffee shop, and Kreos can work there.
**Done when:**
- [ ] Kreos can work a short shift once the bakery is open, and gets paid
- [ ] Pay shows in Kreos's books
- [ ] Thunder Buns, from the recipe Kreos brought back, are on the menu

### 76. Toy shop: bigger toys
**Problem:** The toy shop is only a sign, and the garage workshop makes one size of toy.
**Change:** Kreos learns to make new and bigger toys here, then builds them in the garage workshop.
**Done when:**
- [ ] The shop teaches at least one new, larger kind of toy
- [ ] It can then be made in the workshop and sold
- [ ] Existing toys and saves aren't changed

### 77. City grocer: a bigger store
**Problem:** The city grocer is only a sign.
**Change:** Open a larger grocer than the one near home, with more to choose from.
**Done when:**
- [ ] The grocer is open and has things the other store doesn't
- [ ] What Kreos buys or sells there shows in the books

### 78. The library: a real one, to walk around in
**Problem:** The library reopens after time travel, but Kreos can't go inside. The city has builders, artists, firefighters, skaters and a government, and nowhere to read about any of it.

**Change:** Kreos walks in through the front door and explores it like a real library: aisles of tall shelves with signs, a front desk, a catalog to look things up in, reading tables, and a librarian who loves a good question. Every section belongs to something in Kreos's world. At the back is an Imagination section, and one of its books opens a way into a new part of the Imagination Realm.

**What it teaches:** how to find things in a library, how to look something up when you need to know it, and the real subjects behind the city.

**Sections (Michael's list, with suggestions in parentheses):**
- **Construction** (foundations, framing, concrete, floor plans, permits). This is where the building shelf from section 64 goes.
- **Art** (painting, sculpture, architecture, theater, music)
- **Government** (what City Hall does, how a permit works, how a town decides things, police and fire safety)
- **Recreation**, with **skate magazines!** (tricks, how a bowl gets built, the skate crew on the cover, the beach and the pier, parks)
- (**Nature**: ponds, fish, ducks, trees, recycling, weather)
- (**Local history**: the clock tower, the old photos, the hundred-year-old oak. New pages appear after time travel)
- **Imagination** (the real old stories already on Kreos's bookshelf, and the door to the realm)

**Details (suggestions):**
- Kreos can take a few books home on a library card and bring them back. No fines: a late book just gets a kind note.
- The catalog searches by subject, title or author, and gives a shelf to walk to, so players learn to find a book and not only tap a list.
- Pages are short, true, and written for grades 5 to 8. Facts get checked, and any passages from real books are public domain, like the ones in `books.js`.
- A book can matter outside the library: a construction book helps with the permit, a magazine shows a trick, a pond book helps with the pond.
- The skate magazines have the crew's names on them, and the winter issue can show the mountain from the torn flyer.
- The Imagination section is quieter and a little odd. The shelves lean, and one book glows. Opening it starts a new area of the Imagination Realm.

**Decisions for Michael:**
1. Which new part of the realm does the glowing book lead to? Suggestion: the forests and the elves, since that's the next chapter already planned.
2. Can Kreos go there during the day from the library, or does he take the book home and dream it that night? Suggestion: he borrows it and dreams it, which matches how the realm works now.

**Done when:**
- [x] Kreos can walk around inside the library by keyboard, tap and touch, once it has reopened
- [x] Each section has a sign, its own look, and several short books or magazines to read
- [x] There is a catalog that leads the player to the right shelf
- [x] Recreation has skate magazines
- [x] Books can be borrowed and returned, and the save remembers which ones Kreos has read
- [ ] The Imagination section leads to a new part of the Imagination Realm, and Kreos can get back (the book is there, glowing, and waits for the elves)
- [x] Older saves load, and the library still opens the way it does now
- [x] Every fact has been checked, and characters are always called by name

### 79. Build a bridge
**Problem:** The city's bridges are only scenery. Kreos rides over eleven of them on the bus and crosses one in the park, but never finds out what holds a bridge up.

**Change:** Kreos designs and builds a bridge, tests it with weight, fixes what's weak, and then gets to use it. The finished bridge stays in the world.

**What it teaches:** a bridge has to carry its load down to solid ground. When a beam bends, its top gets squeezed (compression) and its bottom gets stretched (tension). Triangles hold their shape and squares don't. Real builders make a small model and test it first.

**Details (suggestions):**
- The steps are: measure the gap, pick a kind of bridge, build a small model, load it until something bends, make it stronger, and then build the real one with the crew.
- Three kinds to choose from, each with a trade-off: a **beam** (simple, best for a short gap), an **arch** (strong, but it pushes outward and needs something solid at both ends), and a **truss** (made of triangles, so it's strong for its weight, with more pieces to put together).
- During the test, the pieces show what they feel: one color for squeezed, another for stretched, with a label or pattern too so it doesn't depend on color.
- Friends are the test load. They step onto the model bridge one at a time, smallest first. If it sags, everyone steps off safely and Kreos adds a brace. Nobody gets hurt, and no progress is lost.
- There is a budget for materials, so the strongest bridge isn't automatically the best one.
- **The math is real too.** The player measures the gap, adds up the weight of everyone who will be on the bridge at once, and builds for more than that, the way engineers leave a safety margin. The budget is length times price. For the same plank, twice the span means about twice the bending, and a plank twice as thick is about four times as strong, so players can see why thickness matters more than width.
- It ties into what's already here: Vinnig's library book "Eleven Bridges" gives a hint about arches, the framing lesson (section 59) teaches the same triangles, and the park's concrete lesson (section 58) could pour the footings.

**Decisions for Michael:**
1. Where does the bridge go? Suggestion: over the river in the city park, leading to a new spot that can't be reached now. Other choices: the farm or the woods, or number four of the eleven bridges, which Vinnig says rattles.
2. Can the player draw a bridge piece by piece, or choose a kind and then add braces? Suggestion: choose a kind and add braces first, with free building as a later step.

**Done when:**
- [ ] The player can build at least three kinds of bridge and test each with weight
- [ ] The test shows which pieces are squeezed and which are stretched, without relying on color alone
- [ ] A weak bridge has a visible, fixable result, and progress is never lost
- [ ] The finished bridge can be crossed, looks like the kind the player chose, and stays there
- [ ] The loads, spans, strengths and costs follow real math, and the player can see the numbers
- [ ] The game records that Kreos has learned how bridges work
- [ ] It works by keyboard, tap and touch, and with reduced motion
- [ ] Older saves load, and every fact has been checked

---

## Phase 8: work on Restaurant Row

Michael's idea: the pizza shop says HELP WANTED. He agreed to this plan, with Korsie the badger as the owner.

### 79a. Slice of Town: a job at the pizza shop
**The idea:** the pizza is square and cut like the city map, into nine slices, so every order is a fraction of nine.
- [x] **The sign, the owner, the dough and the toppings (built in 1.98).** Dough is 3 cups of water for every 10 cups of flour, and it needs a night to rise. Then a shift of 4 or 5 orders, once a day, harder each shift for five shifts. A mistake costs nothing but the bonus.
- [ ] **The oven:** the back is hotter, so Kreos turns the pizza, and takes it out at the right moment.
- [ ] **Deliveries with Vinnig:** plan the shortest route across the nine blocks, before the pizzas get cold.
- [ ] **What a slice costs:** a whole pizza is 9 slices at 4 coins, so 36. About 30% of a restaurant's price is ingredients. Where does the rest go?
- [ ] **Kreos's own pizza:** ask customers what they want, invent it and name it. It stays on the menu.

### 79b. A different job at each of the others
- [ ] **Noodle Canoe:** pull noodles by folding. Doubling and powers of 2: 1, 2, 4, 8, and 256 strands after eight folds. Later tickets go backward: how many folds for 64?
- [x] **The Leafy Fork (built in 2.4): set up the dining room.** Michael, December 27, 2026: he likes the math in the pizza shop, and wants different math at the other three. It doesn't have to be about food; it could be arranging the restaurant. Netjies, a tidy hare, has only small square tables that seat 4. Kreos pushes them together for each party. The chairs are the **perimeter**, and the tabletops are the **area**. Two tables together seat 6, not 8, because the sides that touch are lost. Five shifts, a little harder each time: how few tables, how much tabletop, along a wall, around a tree, and with a clear path to the kitchen. It's practice for planning the hotel.
- [ ] **The Leafy Fork, a second job:** cook what Kreos's garden grows. Seasons, and keeping orders safe for people with allergies.
- [ ] **Pancake Tower:** the breakfast rush. Ratios: the recipe feeds 4, and 10 people come in. Planning: a griddle that holds 2 pancakes, and 3 pancakes that each need both sides cooked. It can be done in 3 turns, not 4. And why food turns brown.

### 79c. Row Night
- [ ] The restaurants worry about taking each other's customers. Kreos helps them to put on one big street dinner, and more people come for everybody. It sets up section 72 (competition).

## Suggested build order

1. **Section 57 first, with 56.** The park items unlock time travel and the lot, so protect them before anything else changes.
2. **58 and 59.** They teach the two skills the lot needs most.
3. **60, then 62, 63 and 61.** The small permit comes before the big one.
4. **68 and 69, then 70 and 72.** The model and design come before the full hotel project, and the competition story happens while it is being built.
5. **64, 65, 66, 67 and 71** in any order that suits.
6. **Phase 7** once the shops to keep are chosen.

## Turning this into GitHub issues

Save this file as `docs/design-city.md`. `scripts/create_issues.py` reads only the Year One file, so change these first:

- `DOC`: point it at `design-city.md`
- The label `year-one`: change it to `city`
- The list of labels it creates: add `city` and `phase-4` to `phase-7`
- The "From the Year One design" line added to each issue: name this file instead

Run it without `--create` first. It should list 23 sections, 56 to 78. (78 is library work, so it belongs with phase 6.)
