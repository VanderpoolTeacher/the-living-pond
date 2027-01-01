# The Living Pond: City tours design

A plan for three tours on the City Hall block: the fire station, the police station, and the mayor. It follows the format of `docs/design-farm.md`: each numbered section can become **one GitHub issue**. Numbers continue from section 110.

**What Michael asked for (January 1, 2027):** plans for the mayor, the police station and the fire department. At the fire station, Kreos can go down the poles. In the police car, Kreos can turn on the flashing lights and the siren. The mayor talks about how the city works.

Later the same day, he added a **safety quiz** at the fire station and the police station (sections 119 and 120).

Everything else here is a **suggestion** until he says yes.

## The big picture

| Tour | The big moment | What it teaches |
|---|---|---|
| Fire station | Sliding down the pole | Friction, and being ready before the bell rings |
| Police station | The lights and the siren | Sound and rhythm, and how to ask for help |
| The mayor | Kreos's own idea gets built in the city | Taxes, a budget that adds up, and a council vote |

**The feeling:** a really good school trip. Somebody friendly opens the door that's normally shut, and lets Kreos touch things.

**How long:** about five minutes each. A tour can be left at any stop and picked up again at the same place.

## What is already built

Don't rebuild these. Extend them.

- **The three lobbies** (1.74), which share one engine. Officer Speur the bloodhound, Captain Blus the elephant and Stempel the tortoise are at the desks.
- **The tour list.** Kreos can sign up at both stations, and is told the dates are still being set. The save keeps the day Kreos signed up.
- **Promises to keep.** Blus says Kreos will see "the truck, the hoses and the soup". Speur says "the radio room, and how to take a fingerprint".
- **The pole** is already in the fire station lobby, to look at. Blus explains that friction slows you down, and that there's a soft mat.
- **The mayor's door** has a card on it: "I'm out in the city, asking people what they need. That's most of the job."
- **The idea box** says that the mayor reads every one.
- **Library books** on City Hall, permits, voting and emergencies. The tours should agree with them.

**Built on top of 2.5,** which changed Stempel's desk and was merged on January 1, 2027.

## How this fits with what's on GitHub

Checked January 1, 2027. Before this plan, there was no issue or branch for the tours.

| Issue | Where it stands | What it means for the tours |
|---|---|---|
| #125, the show permit | Built in 1.74, but the issue is still open | Close it after a quick check |
| #126, the building permit | A first version went live in 2.5 | Nothing to do here |
| #127, sprinklers | Not built. It still says the station is "only a sign" | A later stop on the fire station tour |
| #128, lights that make a place safe | Not built. It still says the station is "only a sign" | A later stop on the police tour. The street light in section 117 can use the same lights |
| #153, names before release | Open | Add Mayor Luister to the list |

## Rules for the tours

1. **It's the real world,** so the facts and the math have to be true (see the table at the end).
2. **Children may copy it.** Real stations may not let visitors use the pole, and the London Fire Brigade never does. Blus says so, stays next to Kreos, and never makes it look like something to try alone.
3. **Nothing scary.** No fires with people in them, no weapons, nobody arrested. This matches the reports Kreos can already make.
4. **Lights that are safe to look at.** Never more than three flashes in a second (section 115).
5. **Mistakes are safe and a bit funny.** Nobody can fail a tour.
6. **Everything works by keyboard and touch,** and respects reduced motion.

---

## 111. Tour day (the fire station in 2.6, the police station in 2.7)

**Built for both stations.** The note comes two mornings after Kreos signs up, or the next morning for anybody who was already on the list. Stempel's card from the mayor comes with section 116.

**Problem:** Kreos can sign up for a tour, and then it never happens.
**Change:** Two mornings after signing up, a note comes to the farm: the tour is ready. Kreos can go that day or any day after. It never runs out.

- [ ] Anybody already on the list in an older save gets the note the next morning
- [ ] The lobby door that says TOURS opens, and a small sign points to it
- [ ] Leaving partway keeps the place, and every stop can be visited again later
- [ ] A finished tour gives a badge, and passing the safety quiz puts a gold star on it (sections 119 and 120)
- [ ] Badges are shown on the board in that lobby: **Junior Firefighter**, **Junior Officer**, **Helper of the City**
- [ ] When both station tours are done, Stempel hands over a card: the mayor would like to meet Kreos

## Part 1: the fire station

### 112. The station, upstairs and down

**Change:** Captain Blus takes Kreos through four stops.

1. **The gear.** Boots already stand inside the trousers. The player puts Kreos's gear on in the right order: trousers and boots, coat, helmet, gloves.
2. **The truck.** Open the side doors and see what's where. Kreos sits up front.
3. **The hose.** Kreos sprays a row of traffic cones in the yard. A hose pushes back, so Kreos stands with feet apart and Blus holds on behind.
4. **Upstairs.** The bunks, the kitchen, and the soup. Then the bell rings. It's only a drill, and there's the pole (section 113).

- [ ] Gear in the wrong order is funny, and comes straight back off
- [ ] The hose works by dragging, by tapping, and with the arrow keys
- [ ] Blus gives one reason for everything: why the boots are ready, why the truck faces out

### 113. Down the pole (2.6)

**Built.** Holding tight, friction is one and a half times gravity until Kreos is down to a steady 1 meter a second. Holding loosely, it's 0.3 of gravity. Landing at up to 2.5 meters a second is soft, and up to 4.5 is a bounce. The quickest soft landing is saved.

**This is the part Michael asked for.** It has to feel good, so it gets built first.

**How it plays:**
1. Kreos stands at the top. The gate around the hole is shut. Blus checks that the mat is clear, and opens it.
2. Kreos takes hold: both hands, and legs wrapped around.
3. **Hold the button to grip. Let go a little to slide faster.** A small dial shows the speed.
4. Kreos lands on the mat, and the bell stops.

**The landings:**

| Speed at the bottom | What happens |
|---|---|
| Slow | A soft landing. Blus nods. |
| Medium | A bounce, and the helmet slips down over Kreos's eyes |
| Fast | POOF. Kreos sinks into the mat, and only the ears show |

**The science:** gravity pulls down, and friction from the grip pulls up. When the two are equal, the speed stays the same. That's the trick: speed up a little, and then hold it steady.

**The math:** the pole is 4 meters. At a steady 2 meters a second, 4 ÷ 2 = **2 seconds**. The game also times Kreos on the stairs, so the player can see how much the pole saves.

- [ ] The player controls the slide, by mouse, touch or the space bar
- [ ] Every landing is safe
- [ ] After the tour, the pole in the lobby works. Kreos can go up and slide again at any time
- [ ] There's a squeak from the pole, a whoosh, and a thump on the mat
- [ ] With reduced motion on, it's shown as three still pictures, and the choice of grip still matters
- [ ] Blus says that visitors at a real station don't use the pole, and that many newer stations are built without one

## Part 2: the police station

### 114. Behind the desk

**Change:** Officer Speur takes Kreos through three stops.

1. **Fingerprints.** Kreos presses a paw on the pad. The player then matches one print out of four, by its loops, whorls and arches.
2. **The radio room.** A call comes in, and the player asks the questions. **Where** comes first, then what happened, then who's calling. Then Kreos picks who to send: police, fire or ambulance.
3. **The yard,** and the car (section 115).

- [ ] The print puzzle can't be lost, and Speur gives a hint after two tries
- [ ] The three practice calls are gentle: a lost kite, a smoking pan that's already out, and somebody who fell off a scooter
- [ ] It says clearly that 911 is only for real emergencies, and that calling by mistake is OK if you stay on the line and say so

### 115. The police car: lights and siren (2.7)

**Built.** The badge comes once the lights, both sirens and the horn have been tried, and the player has worked out 60 ÷ 15. Until the rest of the tour (section 114) is built, Speur goes straight to the yard. The two science bits are the buttons **Drive past** and **Far away**.

**This is the part Michael asked for.** Kreos sits in the driver's seat, parked in the yard. The dashboard fills the screen, with big buttons.

| Button | What it does |
|---|---|
| **Lights** | The red and blue lights on the roof take turns, and color washes over the yard |
| **Siren: wail** | The long, slow up and down |
| **Siren: yelp** | The same sound, much quicker |
| **Horn** | Honk. A pigeon complains |
| **Radio** | Kreos can say something. Speur answers from the next room |

Lights and siren are separate, so Kreos can have either one or both.

**The math:** the wail goes up and down 15 times a minute, so each one takes 60 ÷ 15 = **4 seconds**. The yelp goes 180 times a minute, which is **3 every second**. That's 12 times as quick.

**The science:** two fun ones, one tap each.
- Why does a siren change as it drives past? The sound waves bunch up in front of the car and stretch out behind it. Speur drives past the gate and the player hears it.
- Why does the yard fill with light before the sound gets there? Light is far faster. Sound takes about 3 seconds to travel 1 kilometer.

**What Speur says:** the lights and siren mean "please let us through". When you hear one, stay out of the road until it has gone by. They're only for when somebody needs help fast, and that's why they're used in the yard today.

- [ ] Lights, both sirens and the horn all work, separately and together
- [ ] The sirens are made in `sound.js`, like the other sounds, with no recordings
- [ ] **The sound is off until the player turns on the music button,** and sirens follow the same button. If it's off, the car shows the sound as moving waves and offers to turn it on
- [ ] The siren starts softly, is never louder than the rest of the game, and stops when Kreos leaves the car
- [ ] Each color flashes once a second. That's well inside the limit of three
- [ ] With reduced motion on, the lights glow steadily and don't flash
- [ ] After the tour, Kreos can sit in the car again at any time

## Part 3: the mayor

### 116. Meeting the mayor

**Change:** the door opens. **Mayor Luister** ("listen", in Dutch and Afrikaans) is a bat-eared fox with enormous ears, who listens more than anybody Kreos has met.

On the table is a model of the whole city, all nine blocks. Kreos taps the parts, and the mayor says who looks after each one:
- **Streets and water:** the pipes under the road, the potholes, the trash trucks
- **Police and fire:** Speur and Blus, whom Kreos knows by now
- **Parks:** the one Kreos cleaned up, if that's done
- **The library:** free to use, because everybody paid for it together
- **City Hall:** Stempel and the permits

**The main idea, in the mayor's words:** "I don't run the city. Nobody does it alone. People say what they need. The council decides. The people who work here get it done. And everybody chips in to pay for it."

- [ ] Every part of the model can be tapped, and lights up
- [ ] The mayor mentions things Kreos has really done: a show, a report, the cleaned-up park, the hotel
- [ ] It says that not every city works the same way. Some have a manager who runs the day-to-day work

### 117. The budget: a hundred coins

**Change:** the mayor tips 100 coins onto the table. They stand for all the money the city has this year, mostly from taxes and fees. The player sees where it goes.

| Where it goes | Coins |
|---|---|
| Police and fire | 35 |
| Streets and water | 30 |
| Parks | 10 |
| The library | 8 |
| Savings, for a bad year | 7 |
| New ideas | 10 |
| **Total** | **100** |

*These are made-up numbers for the game, and the mayor says so.*

The mayor reads out Kreos's note from the idea box, and the player picks what it said:

| Idea | Cost |
|---|---|
| A bench by the bus stop | 6 |
| A street light on a dark corner | 8 |
| A drinking fountain in the park | 9 |
| A splash pad | 25 |

The first three fit in the 10 coins for new ideas. **The splash pad doesn't.** It needs 15 more, so the player has to move coins from somewhere else, and hears what each place would have to stop doing. Or the city can save up: 10 this year, 10 next year and 5 the year after makes 25.

- [ ] The coins always add up to 100, and the game shows the sum
- [ ] Taking coins from a place shows what it costs: the library closes on Mondays, or potholes wait until spring
- [ ] There isn't one right answer
- [ ] Every idea can be reached, including the splash pad

### 118. The council votes, and it gets built

**Change:** seven council members sit at a long table. An idea needs more than half, and that's **4 out of 7**. Kreos stands at the microphone and speaks up for it.

- Two are for it, two aren't sure, and three have a question. Each question has a real answer the player can find: who will use it, where it should go, who will look after it.
- If it doesn't pass, a council member says what would change their mind. Kreos fixes that and asks again. That's a compromise.
- Three days later, **it's really there in the city,** and it stays. A small plate says "Somebody asked for this."

- [ ] The votes are shown one at a time, and counted
- [ ] A "no" always comes with a reason
- [ ] The finished idea shows on the city map and up close, and people use it
- [ ] A street light really lights that corner at night
- [ ] Kreos can bring a new idea once a game year

---

## Part 4: the safety quizzes

**How both quizzes work:**
- The quiz comes at the end of the tour. Kreos can also take it again from the desk at any time.
- **Five questions out of eight,** so it's a little different each time. The choices change places, too.
- Nearly every question is something that happens, and the player says what Kreos should do. Some are done by tapping the picture.
- **A wrong answer never ends the quiz.** Blus or Speur gives the reason, and the question comes back at the end. Kreos passes when all five are right.
- Passing puts a **gold star** on the badge. There's no score and no timer.
- The right answer is always said again, with the reason, so that's what the player remembers.

### 119. Captain Blus's fire safety quiz

| What happens | The right thing to do | Why |
|---|---|---|
| The smoke alarm goes off at night | Get low and get out | The air is cleaner near the floor |
| Smoke is coming, and the door is shut | Feel the door first. If it's hot, use the other way out | The fire could be right behind it |
| *Tap the picture:* find the ways out of this bedroom | The door **and** the window | Every room needs two, in case one is blocked |
| Kreos is outside, and the kite is still in the house | Stay out. Don't go back for anything | A kite can be replaced |
| Everybody got out. Now where? | To the meeting place, out in front | Then you can count, and know if anybody is missing |
| Somebody is still inside | Tell the firefighters | They have the gear, and they'll go in |
| Kreos finds matches on the ground | Don't touch them. Tell a grown-up | One match is enough to start a big fire |
| The fire alarm rings in the hotel | Take the stairs, not the elevator | The elevator could stop, or open at the fire |

**After passing:** Blus gives Kreos a sheet for drawing a plan of the house, with two ways out of every room and a place to meet. The player draws it on Kreos's own house, and it hangs on the wall there. A line at the bottom says: "You can make one of these at home, too."

- [ ] Eight questions, with five picked each time
- [ ] The bedroom question works by tap and by keyboard
- [ ] The plan can be drawn, and it shows on the wall of the house

### 120. Officer Speur's safety quiz

| What happens | The right thing to do | Why |
|---|---|---|
| *Sort them:* a house on fire, a lost mitten, somebody who won't wake up, a noisy duck | 911 for the fire and the person who won't wake up. Not for the others | 911 is for real emergencies |
| Kreos calls 911. What comes first? | Where it is | They can't help if they can't find you |
| Kreos called 911 by mistake | Stay on the line and say so | If you hang up, they may think something's wrong, and come |
| Kreos has told them everything | Stay on until they say it's OK to hang up | They may need to ask more, or tell you how to help |
| Kreos wants to cross the street | Use the crosswalk, and look left, right, and left again | The closest cars come from the left |
| There's no sidewalk | Walk at the edge, facing the traffic | You can see what's coming |
| Kreos rides the bike in the street | Go the same way as the cars | It's where drivers expect you |
| It's getting dark, and Kreos is on the bike | A white light in front, and a red one behind | So everybody can see you, from both sides |

**After passing:** Speur gives Kreos reflectors for the bike. They shine at night, in the village and in the city.

- [ ] Eight questions, with five picked each time
- [ ] The sorting question works by tap and by keyboard
- [ ] The reflectors show on the bike after dark
- [ ] If Kreos doesn't have the bike yet, the reflectors wait in the garage

---

## Build it in this order

Each step is worth having by itself, and gets its own version and its own playtest.

1. **The pole** (sections 111 and 113), with a short walk upstairs
2. **The car** (section 115), with a short walk to the yard
3. **The rest of both stations** (sections 112 and 114), **with the two safety quizzes** (sections 119 and 120)
4. **The mayor and the model** (section 116)
5. **The budget and the vote** (sections 117 and 118)

The lessons about sprinklers (section 62, issue #127) and lighting (section 63, issue #128) can become extra stops on these tours later.

## Notes for building

- New save fields go beside `civ.tour`: which stops are done, the badges, and Kreos's idea. Older saves must load, and nobody loses a place on the list.
- All rules go in `model.js`, including the speed of the slide and the budget sums, so that tests can check them.
- New debug words: `fire tour`, `pole`, `police tour`, `siren`, `fire quiz`, `police quiz`, `mayor`, `budget`, `council`.
- The tours need new rooms, drawn in the same style as the lobbies.
- Each version gets a note in `news.js`.

## Questions for Michael

1. **Who goes first?** The plan starts with the pole and the siren, and the mayor comes after both. Or should the mayor be open from the start?
2. **Does the police car drive?** In this plan, it stays parked and Kreos plays with the lights and siren. A short drive around the block could come later.
3. **Is Mayor Luister the bat-eared fox right,** or did you have somebody else in mind?
4. **Should Kreos's idea really change the city for good?** This plan says yes.

## Where the facts come from

| What the game says | Where it's from |
|---|---|
| Hold with both hands, clamp your legs around the pole, and use your legs to control the speed | Wikipedia, "Fireman's pole" |
| Visitors don't use the pole. Check that the way down is clear. Keep a mat at the bottom | London Fire Brigade, policy 603 |
| Many newer stations have no pole, for safety or because everything is on one floor | Wikipedia, "Fireman's pole" |
| A wail goes 10 to 30 times a minute, and a yelp 150 to 250 | California Code of Regulations, Title 13, section 1028 |
| Pedestrians give way to an emergency vehicle with its lights and siren on | North Dakota Highway Patrol, "Pedestrians, Bicyclists and Emergency Vehicles" |
| No more than three flashes in any second | W3C, WCAG 2.2, success criterion 2.3.1 |
| Two ways out of every room, and a meeting place out in front. Use the stairs, and report anybody still inside | U.S. Fire Administration, "Home Fire Escape Plans" |
| Stay low. Feel a door before opening it. Once out, stay out. Never touch matches: tell an adult | U.S. Fire Administration, "Fire Safety for Children" |
| 911 is for real emergencies. Say where you are. If you call by mistake, don't hang up | 911.gov, frequently asked questions |
| Use crosswalks. Look left, right, left. With no sidewalk, walk facing traffic | NHTSA, "Keeping Children Safe" |
| Ride with the flow of traffic. At night, a white light in front and a red one behind | NHTSA, "Bicycle Safety" |
| Some cities have a strong mayor, and in many the council hires a manager | National League of Cities |

**Not checked yet:** how hard a hose pushes back, the order firefighters put gear on, fingerprint patterns, and how real cities divide their budgets. Each gets checked before its section is built.
