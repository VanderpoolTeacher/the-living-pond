// What's new: the notes players see the first time they open the game after an update.
// EVERY version that goes live gets an entry here, newest first. The first entry's version must match index.html (a test checks).
// Write for players, not developers: two or three short lines about what they can do or will notice. Don't give away surprises.
// Each line is [picture, words]. The pictures are the ones cIcon draws in game.js.
var LivingPondNews = [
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
