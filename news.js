// What's new: the notes players see the first time they open the game after an update.
// EVERY version that goes live gets an entry here, newest first. The first entry's version must match index.html (a test checks).
// Write for players, not developers: two or three short lines about what they can do or will notice. Don't give away surprises.
// Each line is [picture, words]. The pictures are the ones cIcon draws in game.js.
var LivingPondNews = [
  { v: '2.7', name: 'Lights and siren', lines: [
    ['c-civic', 'Officer Speur is giving tours of the police station. There’s a car in the yard, and Kreos may press everything.'],
    ['music', 'Turn the music button on to hear the siren. Is it still the same note when it drives past?']
  ] },
  { v: '2.6', name: 'Down the pole', lines: [
    ['c-civic', 'Captain Blus is giving tours of the fire station. Put Kreos’s name on the list, and wait for a note.'],
    ['person', 'Hold on tight to go slowly. Let go a little to go fast. Mind the mat!']
  ] },
  { v: '2.5', name: 'The farmer next door', lines: [
    ['tractor', 'Once the barn is up and the vegetables are selling, somebody new stops by the garden fence. He has something to show Kreos.'],
    ['c-civic', 'Hoog’s hotel needs a building permit first. Then his crew digs, pours and builds, and Kreos can come by to see how it’s going.'],
    ['coins', 'Toys for sale at the market don’t take up room on the garage shelf any more, so there’s space to make new ones.']
  ] },
  { v: '2.4.1', name: 'Turn it up', lines: [
    ['music', 'The crew at the skate park has a boombox now, with a song of its own. Tap it to play it or stop it.'],
    ['homegoods', 'The music is on albums now. Pick an album, and then a song.']
  ] },
  { v: '2.4', name: 'Can you move a table?', lines: [
    ['homegoods', 'There’s a note in the window of The Leafy Fork, on Restaurant Row. Somebody very tidy needs help with the tables.'],
    ['person', 'Push them together, find everybody a chair, and work out where the missing chairs go.']
  ] },
  { v: '2.3', name: 'The circle grows', lines: [
    ['leaf', 'Kreos has a bag of good soil now, and there’s a gray circle that’s been hungry for a hundred years. Take it up there!'],
    ['heart', 'Everybody’s coming to watch. Somebody has something important to say.']
  ] },
  { v: '2.2.2', name: 'Tidy books', lines: [
    ['coins', 'Kreos’s books now say where the coins really went: on the bus, in the city, or around the farm.'],
    ['w-snow', 'When it’s winter at the camp, the cloud pictures have snowy hills.']
  ] },
  { v: '2.2.1', name: 'Early birds', lines: [
    ['basket', 'The shops open at 7 in the morning now, and they still close at 7 at night.']
  ] },
  { v: '2.2', name: 'The Big Stink', lines: [
    ['leaf', 'With all four crews back at work, there’s one more door at the crossroads. It’s nailed shut. It smells.'],
    ['water', 'Something enormous is down there. Use your nose, work out what it needs, and mind the burps!']
  ] },
  { v: '2.1', name: 'All four crews', lines: [
    ['leaf', 'The other two doors at the crossroads are open. Help the threads to join up their logs. Watch out for the slug!'],
    ['tent', 'And help the tiny ones to build a heap that stays warm.']
  ] },
  { v: '2.0', name: 'Two crews', lines: [
    ['leaf', 'Two of the doors at the crossroads are open. Something behind one of them goes crunch.'],
    ['water', 'Help the chewers with a very big log, and Wriggle with a very hard wall.']
  ] },
  { v: '1.99.1', name: 'For grown-ups', lines: [
    ['book', 'There’s a Donate button under Kreos’s suggestions, for grown-ups who want to help build the game.']
  ] },
  { v: '1.99', name: 'Down into the heap', lines: [
    ['leaf', 'There’s a way past the Stink. Look closely at what it hasn’t got.'],
    ['water', 'It’s dark down there, and something needs waking up. Old Humus will meet you.']
  ] },
  { v: '1.98.1', name: 'Cups, not pounds', lines: [
    ['water', 'Korsie measures the pizza dough in cups now, just like you would at home.']
  ] },
  { v: '1.98', name: 'Help wanted', lines: [
    ['basket', 'There’s a sign in the window of the pizza shop, on Restaurant Row in the city.'],
    ['book', 'The orders are all fractions. The pizza has nine slices. Good luck, Kreos!']
  ] },
  { v: '1.97.1', name: 'All together', lines: [
    ['leaf', 'When the elves have a meeting at the stump, they’re all really there now.']
  ] },
  { v: '1.97', name: 'The lid', lines: [
    ['book', 'There’s old writing at the edge of the gray circle. Can you work out what it says?'],
    ['leaf', 'All four elves have to say yes to something. All at the same time. Good luck.']
  ] },
  { v: '1.96.1', name: 'Lights on', lines: [
    ['basket', 'Kreos’s house is warm and bright in the evening now. It’s only dark outside the windows.']
  ] },
  { v: '1.96', name: 'Nine new trees', lines: [
    ['leaf', 'Grens has an idea about all that mud. Find three kinds of tree, and plant each one where it likes to be.'],
    ['water', 'Then keep coming back. The valley gets greener every day.'],
    ['book', 'Nearly all of it, anyway.'],
    ['water', 'Meet a creature in the river, and you’ll both get wet. Wading is slow, too.']
  ] },
  { v: '1.95', name: 'A lantern for every name', lines: [
    ['leaf', 'The elves want to say their trees’ names without cutting them. Once the river is back, go and help Toeval think.'],
    ['basket', 'Something glows around the lake under the mountain, and it isn’t a fire.']
  ] },
  { v: '1.94.2', name: 'Elf boats', lines: [
    ['leaf', 'The boats beside the old river look like elves made them now. One of them has a leaf for a sail.']
  ] },
  { v: '1.94.1', name: 'A sorry King', lines: [
    ['book', 'When the King under the Mountain takes off his crown, he really takes it off now.'],
    ['water', 'There’s a lot more mist at the bottom of the waterfall. Go and stand in it.']
  ] },
  { v: '1.94', name: 'The river comes back', lines: [
    ['water', 'Who built the wall behind the waterfall? Look for clues at the Glowcap Lake, and then go and mend it.'],
    ['book', 'Twelve buckets of water, and two towns that need it. Can you share it so that everybody has enough?'],
    ['basket', 'At the shops, the “You are here” sign stands in front of everybody now.'],
    ['leaf', 'Stuck in the Imagination Realm? Ask the dragon, when he’s home in the barn. He’s seen it all from the air.']
  ] },
  { v: '1.93', name: 'The Dry River', lines: [
    ['water', 'Where did the elves’ river go? Once they know it’s a circle, follow the dry riverbed out of their front gate and see.'],
    ['book', 'Read the clues the water left behind: tipped stones, ripples and boulders.'],
    ['tent', 'There’s a canyon to get lost in, treasure down the wrong turns, and somebody very big at the top.']
  ] },
  { v: '1.92.1', name: 'Quicker seeds, quicker paths', lines: [
    ['basket', 'At the grocery store, tap a seed to pick it, and tap it again to buy.'],
    ['leaf', 'The paths in the Lantern Wood and the elf town are quick to walk now.']
  ] },
  { v: '1.92', name: 'The elf town', lines: [
    ['star', 'The silver gate at the top of the Lantern Wood is open. Four elves are arguing behind it.'],
    ['book', 'Look at everything for yourself, and work out what caused what.'],
    ['leaf', 'There’s another way in, deep in the forest of the Realm. Somebody with wings knows about it.']
  ] },
  { v: '1.91', name: 'Back to the lanterns', lines: [
    ['moon', 'Once Kreos has the silver leaf, he can dream of the Lantern Wood from any bed.']
  ] },
  { v: '1.90', name: 'Under the stars', lines: [
    ['star', 'Find the North Star at the campground. Then sleep in the tent on the next clear night.'],
    ['fire', 'Know how to light a campfire and make water safe? Next time, it takes one tap.']
  ] },
  { v: '1.89.2', name: 'Notes about what’s new', lines: [
    ['gift', 'When the game changes, a note like this one tells you what’s different.'],
    ['book', 'Want to read the notes again? They’re in the Guide, under Settings.']
  ] },
  { v: '1.89.1', name: 'Home sooner', lines: [
    ['home', 'Kreos’s house opens the morning after your first fish settle in. No more waiting weeks for a real bed!'],
    ['heart', 'A bad day at the pond no longer wipes out your healthy days.'],
    ['star', 'A new list shows what your pond still needs. Find it at home, or in the Guide under Goals.']
  ] },
  { v: '1.89', name: 'Night at camp', lines: [
    ['moon', 'Stay up after dark at the campground and look at real stars.'],
    ['star', 'Find the Big Dipper, and follow it to the North Star.']
  ] },
  { v: '1.88', name: 'A fairer clock', lines: [
    ['home', 'Time goes slower at home, in town and at camp, so there’s time to look around.'],
    ['coins', 'The market stays open until sunset, or 8 PM at the latest.']
  ] },
  { v: '1.87', name: 'The Dripping Cave', lines: [
    ['tent', 'There’s a real cave to explore near the campground.'],
    ['talk', 'Visitors at the shops walk in, instead of popping up.']
  ] }
];
if (typeof module !== 'undefined' && module.exports) module.exports = LivingPondNews;
