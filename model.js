/* The Living Pond — farm model.
 * Deterministic and browser-free: no DOM, no clock, no randomness.
 * Every action validates its own prerequisites and returns {ok, msg}.
 * nextDay() is the only place ecology changes. Its update order (GDD section 7):
 *   1 feed and duck access  2 natural food  3 food eaten by species  4 organic load
 *   5 oxygen and water  6 welfare  7 fish and tree growth  8 eggs  9 milestones  10 journal
 * Invariants: pond scores stay 0..100, inventories never go negative,
 * total fish never exceeds CAPACITY, each milestone is awarded once.
 */
(function (root) {
  'use strict';
  var LIBRARY = typeof require === 'function' && typeof module !== 'undefined' && module.exports ? require('./library.js') : root.KREOS_LIBRARY || { SECTIONS: [], BOOKS: [] };   // what's on the library's shelves

  var SCHEMA = 3;   // 2 added visitors and friends; 3 added the year, market, upgrades and house. Schema 1 and 2 saves still load
  var CAPACITY = 16;

  // ---- balance: every tunable number lives here ----
  var B = {
    start: { coins: 40, pellets: 12, materials: 0 },
    inletMaterials: 3, bankCost: 3,
    pelletPack: { cost: 5, amount: 6 },
    lumber: { cost: 3 },   // one building material from the home goods stall, once the yard's sticks are gone
    delivery: { maxPacks: 3, daysAhead: 2, keep: [3, 6, 12] },   // a standing pellet order: packs arrive when stock is under 2 days' feed
    grassGather: 6,
    topUp: 25, evaporation: 3,
    fillPerDay: 62,          // first fill: about half full by the end of day 1, full on day 2
    aerateBonus: 20,
    mud: { minSediment: 8, sedimentRemoved: 12, mudGained: 2 },
    duckHouse: { cost: 25, flock: 4, feed: 1 },
    tree: { cost: 10, growPlain: 8, growFed: 25, leafPlain: 13, leafFed: 40, leaves: 4 },
    sell: { eggs: 2, leaves: 1 },
    nestMax: 8,              // eggs wait in the nest until Kreos collects them
    rescue: { pellets: 8, coinsBelow: 5, pelletsBelow: 2, everyDays: 3 },
    growth: 9,
    healthy: { welfare: 65, oxygen: 45, days: 5 },
    sickness: { badWelfare: 40, badOxygen: 30, okWelfare: 55, okOxygen: 40 },
    rot: { days: 7, oxygen: 8, ammonia: 9, phyto: 5, sediment: 6 },   // per dead fish per day while it rots in the pond   // a bad day makes fish sick; a second one kills one
    // pacing (aim: a careful player reaches "A living pond" in about three weeks)
    unlock: { ducks: 5 },                        // days after the pond is half full
    fishDay: { grass: 4, silver: 5, bighead: 7 }, // the game day each later carp can come (Michael's choice)
    finish: { fishMat: 50, treeGrowth: 100 },    // every species half grown, one full-grown mulberry
    // Seasons (design section 2). Spring is the old year-round rules, so restoring the pond keeps its pace.
    // Each season changes the daily numbers a little; some days also bring weather, picked from the day
    // number so the same day always has the same weather (no randomness). chance is out of 100.
    seasons: {
      spring: { evaporation: 3, phyto: 0, zoo: 0, sediment: 0, oxygen: 0, growth: 1, food: 1,
        weather: { id: 'rain', chance: 25, water: 6, today: 'Spring rain today: it will top up the pond a little.', after: 'Spring rain topped up the pond.' } },
      summer: { evaporation: 5, phyto: 2, zoo: 1, sediment: 0, oxygen: -2, growth: 1.15, food: 1,
        weather: { id: 'hot', chance: 30, evaporation: 3, oxygen: -5, phyto: 1, today: 'Hot day: the water will evaporate faster and hold less oxygen. Top up the water and run the aerator.', after: 'Hot day: the water evaporated faster and held less oxygen.' } },
      fall: { evaporation: 2, phyto: -2, zoo: 0, sediment: 1, oxygen: 0, growth: 0.8, food: 1,
        weather: { id: 'leaves', chance: 40, sediment: 2, today: 'Windy day: falling leaves will blow into the pond. Skim them off before they rot into sediment.', after: 'Falling leaves blew into the pond and added sediment.' } },
      winter: { evaporation: 1, phyto: -6, zoo: -2, sediment: 0, oxygen: 0, growth: 0.3, food: 0, load: 0.25,   // cold water: waste builds up slowly
        // winter days can be icy or snowy (chances are out of 100 and stack: 0-34 ice, 35-59 snow)
        weather: [
          { id: 'ice', chance: 35, oxygen: -14, today: 'Freezing cold: more ice will form on the pond tonight. Aerate to keep a hole open, or the oxygen drops.', after: 'Ice covered the pond and cut off fresh air.', afterOpen: 'Ice covered the pond, but the aerator kept a hole open for air.' },
          { id: 'snow', chance: 25, oxygen: -4, water: 2, today: 'Snow is falling. It will pile up around the pond. Clear it off the ice so light gets in.', after: 'Snow fell and piled up around the pond.' }
        ] }
    }
  };

  var SPECIES = {
    common: { name: 'Common carp', cost: 10, price: 14, real: '2 to 4 years', food: 'pellets',
      role: 'Eats pellets and forages on the bottom. Uneaten feed and waste add to the sediment.' },
    silver: { name: 'Silver carp', cost: 14, price: 18, real: 'about 2 years', food: 'phyto', demand: 2.5,
      role: 'Filters tiny plant food (phytoplankton) out of the water. Too many eat it faster than it grows back.' },
    grass: { name: 'Grass carp', cost: 14, price: 18, real: 'about 3 years', food: 'grass',
      role: 'Eats grass you gather from the bank plot. No grass, slow growth.' },
    bighead: { name: 'Bighead carp', cost: 16, price: 20, real: 'about 2 years', food: 'zoo', demand: 2,
      role: 'Eats tiny water animals (zooplankton), which feed on the plant food. Shares a limited supply.' }
  };
  var ORDER = ['common', 'silver', 'grass', 'bighead'];

  // ---- Year One: calendar, market, upgrades, house (docs/design-year-one.md, sections 1 and 3 to 7) ----
  var YEAR = 365;
  var SEASONS = [
    { id: 'spring', name: 'Spring', start: 1 }, { id: 'summer', name: 'Summer', start: 92 },
    { id: 'fall', name: 'Fall', start: 184 }, { id: 'winter', name: 'Winter', start: 275 }
  ];
  // the market stall pays more than selling at the gate, and each unit sold the same day lowers the price
  // every: how many sold today before the price drops; drop: coins it drops each time
  var GOODS = {
    eggs: { name: 'Duck eggs', unit: 'egg', base: 4, inv: 'eggs' },
    leaves: { name: 'Mulberry leaves', unit: 'bundle', base: 2, inv: 'leaves', buyer: 'The café buys them to make mulberry-leaf tea.' },
    berries: { name: 'Mulberries', unit: 'cup', base: 6, inv: 'berries', buyer: 'Fresh mulberries are a treat. They keep only 2 days, so sell them quickly.' },
    // grown fish go in pairs; the gate pays the species price, the stall pays more until shoppers have plenty
    common: { name: 'Common carp', unit: 'pair', base: 34, fish: 'common', every: 1, drop: 4 },
    silver: { name: 'Silver carp', unit: 'pair', base: 44, fish: 'silver', every: 1, drop: 5 },
    grass: { name: 'Grass carp', unit: 'pair', base: 44, fish: 'grass', every: 1, drop: 5 },
    bighead: { name: 'Bighead carp', unit: 'pair', base: 48, fish: 'bighead', every: 1, drop: 5 }
  };
  var GOODS_ORDER = ['eggs', 'leaves', 'berries', 'common', 'silver', 'grass', 'bighead'];
  // mulberries ripen on full-grown trees in about July and August
  // (day 1 of the game year is the first day of spring, about March 20: day 103 is July 1, day 165 is August 31).
  // Picked fruit stays fresh for 2 days, then goes soft and onto the compost.
  var BERRY = { from: 103, to: 165, ripen: 25, ripenFed: 50, cups: 6, freshDays: 2 };
  var MARKET = { dropEvery: 2, marketDayBonus: 1, floor: 1 };   // price drops 1 coin for every 2 sold today
  var UPGRADES = {
    barrel: { name: 'Rain barrel and float valve', cost: 40, does: 'Tops up the water every night when it drops below 70.' },
    cart: { name: 'Grass cart', cost: 35, does: 'Gathers grass every morning.' },
    nest: { name: 'Roll-away nest', cost: 30, does: 'Collects the eggs every morning.' },
    solar: { name: 'Solar aerator', cost: 60, does: 'Charges a battery in the sun, then runs the aerator all night.' },
    pump: { name: 'Mud pump', cost: 70, does: 'Recovers mud whenever sediment is above 30.' }
  };
  var UPGRADE_ORDER = ['barrel', 'cart', 'nest', 'solar', 'pump'];
  var DECOR = {
    rug: { name: 'Braided rug', cost: 12, cozy: 8 }, plant: { name: 'Potted fern', cost: 10, cozy: 6 },
    lamp: { name: 'Reading lamp', cost: 15, cozy: 8 }, curtains: { name: 'Curtains', cost: 18, cozy: 8 },
    painting: { name: 'Pond painting', cost: 20, cozy: 10 }, shelf: { name: 'Bookshelf', cost: 25, cozy: 10 },
    chair: { name: 'Armchair', cost: 30, cozy: 12 },
    records: { name: 'Record player', cost: 35, cozy: 8, does: 'Pick the music at home.' }   // tap it in the house to put on a record
  };
  var DECOR_ORDER = ['rug', 'plant', 'lamp', 'curtains', 'painting', 'shelf', 'chair', 'records'];
  // one repair a season, on a set day of the year; an open repair costs cozy until it is fixed
  var REPAIRS = [
    { id: 'roof', name: 'Leaky roof', day: 45, materials: 3, coins: 10, text: 'Spring rain is dripping through the roof.' },
    { id: 'screen', name: 'Torn screen door', day: 120, materials: 2, coins: 8, text: 'The summer bugs found a tear in the screen door.' },
    { id: 'gutter', name: 'Clogged gutters', day: 200, materials: 1, coins: 5, text: 'Fall leaves have clogged the gutters.' },
    { id: 'pipe', name: 'Frozen pipe', day: 290, materials: 2, coins: 15, text: 'A water pipe froze in the cold snap.' }
  ];
  var COZY = { base: 10, repairPenalty: 15 };

  // ---- Year One phase 2: the garage toy workshop and the toy stall (design sections 8 and 9) ----
  // Fixing up the garage opens the workshop. A toy is a body plus any wheels, paint and decoration
  // the player likes; pond materials are optional extras that raise what it's worth.
  var GARAGE = { materials: 4, coins: 20 };
  // Before that, the garage is full of old junk. Kreos clears it one piece at a time, like the litter at
  // the pond: wood becomes building materials, cans and bottles go to recycling for a coin.
  // hide: a place the treasure could be (boxes and the shelf). up: on the shelf.
  // x, y: where the piece lies in the garage scene. sweep: dealt with where it is, not carried out.
  var JUNK = [
    { kind: 'planks', x: 92, y: 372, gain: 'wood', text: 'Sorted out some old boards: +1 building material.' },
    { kind: 'box', x: 196, y: 356, hide: true, text: 'Flattened a soggy cardboard box for recycling.' },
    { kind: 'chair', x: 322, y: 360, gain: 'wood', text: 'Took apart a broken chair: +1 building material.' },
    { kind: 'cans', x: 428, y: 366, gain: 'coin', text: 'Took the empty paint cans to recycling: +1 coin.' },
    { kind: 'box', x: 520, y: 372, hide: true, text: 'Carried out a box of old packing paper.' },
    { kind: 'tire', x: 86, y: 474, gain: 'coin', text: 'Rolled an old tire out to the recycling truck: +1 coin.' },
    { kind: 'papers', x: 226, y: 448, text: 'Tied up the old newspapers for recycling.' },
    { kind: 'toolbox', x: 352, y: 486, text: 'Found the old toolbox under the junk. Kreos is keeping this for the workshop!' },
    { kind: 'bottles', x: 486, y: 462, gain: 'coin', text: 'Took a crate of bottles to recycling: +1 coin.' },
    { kind: 'planks', x: 640, y: 486, gain: 'wood', text: 'Stacked the last of the old boards: +1 building material.' },
    { kind: 'leaves', x: 712, y: 396, text: 'Swept out the leaves that blew in.' },
    { kind: 'cobweb', x: 250, y: 40, sweep: true, text: 'Brushed down the cobwebs. The spider moved to the fence.' },
    { kind: 'box', x: 152, y: 420, hide: true, text: 'Carried out a box of tangled string and dried-up pens.' },
    { kind: 'box', x: 404, y: 428, hide: true, text: 'Carried out a box of single socks. Where are the other ones?' },
    { kind: 'box', x: 742, y: 490, hide: true, boombox: true, text: 'Carried out a box of old wrapping paper. Underneath it was an old-school boombox!' },   // the boombox stays in the garage
    { kind: 'box', x: 162, y: 160, hide: true, up: true, text: 'Took down the dusty box from the shelf.' },
    { kind: 'clutter', x: 280, y: 160, hide: true, up: true, text: 'Cleared the old lantern and books off the shelf.' }
  ];
  // Setting up the workshop is paid for once; then Kreos brings the pieces in, one at a time, in this order.
  var SETUP = [
    { id: 'bench', text: 'Set up the workbench.' }, { id: 'toolbox', text: 'Put the old toolbox under the bench.' }, { id: 'pegboard', text: 'Hung the pegboard and the tools.' },
    { id: 'shelves', text: 'Put up more shelves, with room for ' + 12 + ' toys.' }, { id: 'jars', text: 'Unpacked a box of jars for pond materials.' },
    { id: 'paint1', text: 'Brought in the red and yellow paint.' }, { id: 'paint2', text: 'Brought in the blue and green paint.' }
  ];
  // In one of the boxes or on the shelf is one good thing, different from farm to farm. It turns up at random
  // while Kreos cleans (always by the last hiding place) and then lives on top of the garage shelves.
  var FINDS = {
    robot: { name: 'A wind-up tin robot', text: 'It was wrapped in an old scarf at the very bottom. The key still turns, and its eyes still light up!', tap: 'Whirr, click, click! The tin robot waves.' },
    telescope: { name: 'A brass telescope', text: 'Dusty, but the glass is perfect. On a clear day Kreos can see all the way to the market.', tap: 'Kreos can see the market from here. Is that Oulik waving?' },
    fossil: { name: 'A fish fossil', text: 'A flat stone with a whole fish pressed into it. This fish swam here millions of years ago, long before Kreos’s pond.', tap: 'A fish from millions of years ago. It looks a bit like a carp.' },
    radio: { name: 'An old radio', text: 'Kreos blew off the dust and turned the knob. It crackled, hummed, and started to play!', tap: 'The old radio crackles and plays half a song.' },
    map: { name: 'A hand-drawn treasure map', text: 'Somebody drew the pond, the stream and the old trees, and marked a big red X by the pond’s back gate. Who made it? Nobody knows.', tap: 'The X is by the back gate of the pond. Is something buried there?' },
    geode: { name: 'A sparkling geode', text: 'It looked like a plain gray rock holding a box shut. Inside, it is full of purple crystals!', tap: 'The purple crystals catch the light.' }
  };
  var FIND_ORDER = ['robot', 'telescope', 'fossil', 'radio', 'map', 'geode'];
  function hidesLeft(s) { return JUNK.filter(function (J, i) { return J.hide && !s.house.junk[i]; }).length; }
  function junkLeft(s) { return s.house.junk.filter(function (x) { return !x; }).length; }
  // the old-school boombox is under the box of wrapping paper on every farm: once that box is cleared, it's Kreos's
  function hasBoombox(s) { return JUNK.some(function (J, i) { return J.boombox && s.house.junk[i]; }); }
  var TOY = {
    maxToys: 12, maxStall: 12, nameMax: 24, base: 6, minPrice: 1, maxPrice: 60,
    bodies: { boat: 'Boat', duck: 'Duck', car: 'Car', top: 'Spinning top', kite: 'Kite', dragon: 'Dragon' },
    bodyOrder: ['boat', 'duck', 'car', 'top', 'kite', 'dragon'], dragon: { value: 5, materials: 1, love: 4 },   // a toy dragon: worth more, takes an extra piece of wood for the wings, and everybody likes one
    wheels: { value: 2, coins: 2 },
    // paint costs a coin; plain wood is free; mulberry dye is made from a cup of mulberries
    paints: { plain: { name: 'Plain wood', coins: 0, value: 0 }, red: { name: 'Red', coins: 1, value: 1, bright: true },
      yellow: { name: 'Yellow', coins: 1, value: 1, bright: true }, blue: { name: 'Blue', coins: 1, value: 1 },
      green: { name: 'Green', coins: 1, value: 1 }, mulberry: { name: 'Mulberry dye', coins: 0, value: 3, pond: 'berries' } },
    paintOrder: ['plain', 'red', 'yellow', 'blue', 'green', 'mulberry'],
    decos: { none: { name: 'No decoration', value: 0 }, stripes: { name: 'Stripes', value: 1 }, dots: { name: 'Dots', value: 1 }, stars: { name: 'Stars', value: 1 }, face: { name: 'Smiley face', value: 1 } },
    decoOrder: ['none', 'stripes', 'dots', 'stars', 'face'],
    // optional pond materials: each one is saved up from a pond chore once the workshop is open
    extras: { feathers: { name: 'Duck feathers', value: 3, from: 'Kreos saves a feather each time he collects eggs.' },
      glitter: { name: 'Fish-scale glitter', value: 3, inv: 'scales', from: 'Shed fish scales turn up when Kreos recovers mud.' },
      sail: { name: 'Reed sail', value: 3, inv: 'reeds', from: 'Kreos cuts a reed each time he gathers grass.' } },
    extraOrder: ['feathers', 'glitter', 'sail']
  };
  TOY.extras.feathers.inv = 'feathers';
  // Shoppers at the toy stall. Each likes one kind of toy and one thing about how it looks, and has a
  // budget. A shopper buys a toy that matches what they like, at a price they're happy to pay.
  // No pronouns for any character (WORLD.md).
  var SHOPPERS = [
    { id: 'pip', name: 'Pip', animal: 'rabbit', likes: 'car', wants: 'wheels', budget: 12 },
    { id: 'juno', name: 'Juno', animal: 'otter', likes: 'boat', wants: 'sparkly', budget: 16 },
    { id: 'bo', name: 'Bo', animal: 'badger', likes: 'top', wants: 'cheap', budget: 8 },
    { id: 'tilly', name: 'Tilly', animal: 'goose', likes: 'duck', wants: 'bright', budget: 14 },
    { id: 'rumi', name: 'Rumi', animal: 'fox', likes: 'kite', wants: 'bright', budget: 15 },
    { id: 'nell', name: 'Nell', animal: 'hedgehog', likes: 'duck', wants: 'natural', budget: 11 },
    { id: 'ozzy', name: 'Ozzy', animal: 'raccoon', likes: 'car', wants: 'sparkly', budget: 18 },
    { id: 'wren', name: 'Wren', animal: 'mouse', likes: 'boat', wants: 'cheap', budget: 9 },
    { id: 'gus', name: 'Gus', animal: 'beaver', likes: 'top', wants: 'natural', budget: 12 },
    { id: 'mabel', name: 'Mabel', animal: 'skunk', likes: 'kite', wants: 'decorated', budget: 13 }
  ];
  var WANTS = { wheels: 'toys with wheels', sparkly: 'sparkly toys (feathers or glitter)', cheap: 'a bargain', bright: 'bright colours (red or yellow)', natural: 'plain wood toys', decorated: 'toys with a pattern or a face' };
  // Kreos's friends come to look at the toys too, and say what they think: what they like, and what they'd
  // pay. Between them they cover every kind of toy. They also know who is shopping today.
  var TASTES = {
    cogi: { likes: 'top', wants: 'natural', budget: 11 }, oulik: { likes: 'boat', wants: 'decorated', budget: 13 }, slim: { likes: 'duck', wants: 'wheels', budget: 12 },
    efikas: { likes: 'kite', wants: 'sparkly', budget: 16 }, kwaai: { likes: 'car', wants: 'bright', budget: 14 }
  };
  var KINDS = { boat: 'boats', duck: 'toy ducks', car: 'cars', top: 'spinning tops', kite: 'kites', dragon: 'toy dragons' };
  var STALL = { friends: 2, marketDayFriends: 3, maxBuzz: 3, shoppers: 3, marketDayShoppers: 5, bothBonus: 4, cheapAt: 8 };
  function dayOfYear(s) { return ((s.day - 1) % YEAR) + 1; }
  function year(s) { return Math.floor((s.day - 1) / YEAR) + 1; }
  function season(s) { var d = dayOfYear(s), r = SEASONS[0]; SEASONS.forEach(function (x) { if (d >= x.start) r = x; }); return r; }
  // Debug only (the "/" box in game.js): jump to the first morning of a season in the current year.
  // Days in between are not played, so growth, feed and plankton stay where they were.
  var SEASON_ALIAS = { autumn: 'fall' };
  function jumpToSeason(s, name) {
    var id = String(name || '').trim().toLowerCase(); id = SEASON_ALIAS[id] || id;
    var se = SEASONS.filter(function (x) { return x.id === id; })[0];
    if (!se) return no('Unknown season or day "' + name + '". Try spring, summer, fall, winter, or a day like 120.');
    var keep = s.today;
    s.day = (year(s) - 1) * YEAR + se.start; s.time = 4 / 24;   // 9 AM, when Kreos is out and friends can come
    s.today = freshToday(); s.today.feedCommon = keep.feedCommon; s.today.feedGrass = keep.feedGrass; s.today.feedDucks = keep.feedDucks;
    log(s, 'Debug: jumped to ' + se.name + ' (day ' + se.start + ' of ' + YEAR + ').');
    return ok('Jumped to ' + se.name + ': day ' + se.start + ' of ' + YEAR + '.');
  }
  // the season's daily rules, and today's weather if the day has any (same day, same weather)
  function seasonRules(s) { return B.seasons[season(s).id]; }
  function weather(s) { return weatherOn(s.day, season(s).id); }
  // Air temperature in °F for any day (design section 2): a smooth curve over the year, warmest in
  // midsummer and coldest in late winter, plus slow waves that make cold snaps and mild spells last
  // several days. No randomness: the same day always has the same temperature.
  // thaws: a few mild days in the middle of winter (day of year, extra °F at the peak, days either side)
  var CLIMATE = { mean: 52, swing: 31, warmest: 130, waves: [[7, 9.3, 0.7], [3, 4.7, 2.3], [5, 17.5, 4.1]], thaws: [[318, 17, 2.6], [347, 9, 2]] };
  function airTemp(day) {
    var d = ((day - 1) % YEAR) + 1, f = CLIMATE.mean + CLIMATE.swing * Math.cos(2 * Math.PI * (d - CLIMATE.warmest) / YEAR);
    CLIMATE.waves.forEach(function (w) { f += w[0] * Math.sin(2 * Math.PI * day / w[1] + w[2]); });
    CLIMATE.thaws.forEach(function (th) { var x = (d - th[0]) / th[2]; f += th[1] * Math.exp(-x * x); });
    return f;
  }
  // Weather. In winter it comes from the temperature: bitter cold days (20°F or below) freeze more
  // of the pond, and snow falls only when it is below freezing. Summer hot days are the hottest runs.
  // Rain and windy days are picked from the day number. Same day, same weather.
  var WX = { bitter: 20, snowBelow: 32, snowChance: 35, hotAbove: 84 };
  // debug only (never saved): days made to snow from the debug box with "snow"
  var DEBUG_SNOW = {}, DEBUG_SNOW_LAST = 0;
  function weatherOn(day, sid) {
    if (DEBUG_SNOW[day]) return (B.seasons.winter.weather || []).filter(function (w) { return w.id === 'snow'; })[0] || null;
    var list = [].concat(B.seasons[sid].weather || []), h = ((day * 2654435761) >>> 0) % 100, T = airTemp(day);
    var byId = function (id) { return list.filter(function (w) { return w.id === id; })[0] || null; };
    if (sid === 'winter') return T <= WX.bitter ? byId('ice') : T < WX.snowBelow && h < WX.snowChance ? byId('snow') : null;
    if (sid === 'summer') return T >= WX.hotAbove ? byId('hot') : null;
    var at = 0;
    for (var i = 0; i < list.length; i++) { at += list[i].chance; if (h < at) return list[i]; }
    return null;
  }
  // Water temperature lags the air (the average of the last five days) and can't go below freezing;
  // under ice it sits just above 32°F.
  function waterTemp(s) {
    var sum = 0; for (var k = 0; k < 5; k++) sum += airTemp(Math.max(1, s.day - k));
    var air = Math.round(airTemp(s.day)), w = 0.85 * sum / 5 + 8, ic = iceCover(s);
    if (ic > 0) w = Math.min(w, 32 + (1 - ic) * 3); w = Math.round(Math.max(ic > 0 ? 32 : 33, w));
    // under a solid lid of ice the deep water stays near 39°F: water is heaviest at 39°F, so it sinks
    // and stays there. That's why fish make it through the winter.
    var under = ic >= 0.6; if (under) w = 39;
    var label = ic >= 0.95 ? 'Iced over' : ic > 0 ? 'Icy edges' : air <= 20 ? 'Bitter' : air < 32 ? 'Freezing' : air < 45 ? 'Cold' : air < 58 ? 'Cool' : air < 70 ? 'Mild' : air < 82 ? 'Warm' : 'Hot';
    var level = ic > 0 || air < 32 ? 'ice' : air < 45 ? 'cold' : air < 58 ? 'cool' : air < 70 ? 'mild' : air < 82 ? 'warm' : 'hot';
    return { f: w, air: air, label: label, level: level, underIce: under };
  }
  // How the scene should look today (design sections 30 to 32): how much of each season's palette,
  // snow cover, tree colour and leaf cover, and fallen leaves. Everything blends over about ten days,
  // so the year changes gradually. Year 1 starts after a dry spell: no snow or bare trees in its spring.
  var LOOK = { blend: 10, snowFall: 0.16, thaw: 0.05, melt: 0.12, turnFrom: 186, turnFull: 225, dropFrom: 222, bareBy: 268, budFrom: 15, leafBy: 45, fallFrom: 200, fallFull: 255, fallGone: 305 };   // leaves turn and fall within fall (days 184-274)
  // Ice and snow follow the temperature, so they build and melt over runs of days instead of
  // flip-flopping. Ice grows while it stays below freezing (faster the colder it is) and melts while
  // it stays above; snow piles up on snowy days and melts in warm spells. The pond only freezes in
  // winter, and what is left melts in early spring. Worked out from past days, so always the same.
  // snow is kept as a depth in inches: each snowy day adds 1 to 3, and it only melts on days above freezing
  var ICE = { freezeDiv: 90, meltDiv: 34, fullCover: 6, meltPerDegree: 0.28 };   // slow melts: a thaw softens things, spring takes a couple of weeks
  var WINTER_MEMO = {};
  function winterState(day) {
    if (WINTER_MEMO[day]) return WINTER_MEMO[day];
    var d = ((day - 1) % YEAR) + 1, y = Math.floor((day - 1) / YEAR) + 1, ws = SEASONS[3].start;
    var from = d >= ws ? day - (d - ws) : y > 1 ? day - d - (YEAR - ws) : null, ice = 0, snow = 0;   // snow: inches
    if (from !== null) for (var k = from; k <= day; k++) {
      // ice answers to the last three days, not just today, so it doesn't flip-flop
      var dk = ((k - 1) % YEAR) + 1, T = airTemp(k), T3 = (T + airTemp(k - 1) + airTemp(k - 2)) / 3, w = dk >= ws || DEBUG_SNOW[k] ? weatherOn(k, 'winter') : null;
      if (T3 < 32 && dk >= ws) ice += (32 - T3) / ICE.freezeDiv; else if (T3 > 33) ice -= (T3 - 33) / ICE.meltDiv;
      if (w && w.id === 'snow') snow += DEBUG_SNOW[k] || snowfallOn(k);
      else if (T > 32) snow -= (T - 32) * ICE.meltPerDegree;   // at or below freezing, snow on the ground stays put
      ice = clamp(ice, 0, 1); snow = Math.max(0, snow);
      if (dk < ws && ice === 0 && snow === 0 && DEBUG_SNOW_LAST <= k) break;
    }
    var r = { ice: ice, snow: snow }; WINTER_MEMO[day] = r; return r;
  }
  function snowfallOn(day) { return 1 + (((day * 40503) >>> 3) % 3); }   // 1 to 3 inches on a snowy day
  function snowDepth(s) { return winterState(s.day).snow; }
  function snowCover(s) { return Math.min(1, winterState(s.day).snow / ICE.fullCover); }
  function iceCover(s) { return winterState(s.day).ice; }
  function ramp(d, a, b) { return d <= a ? 0 : d >= b ? 1 : (d - a) / (b - a); }
  function seasonLook(s) {
    var d = dayOfYear(s), y = year(s), L = LOOK, ids = ['spring', 'summer', 'fall', 'winter'];
    var i = ids.indexOf(season(s).id), start = SEASONS[i].start, end = i < 3 ? SEASONS[i + 1].start : YEAR + 1;
    var w = { spring: 0, summer: 0, fall: 0, winter: 0 }; w[ids[i]] = 1;
    var toEnd = end - d, fromStart = d - start;
    if (toEnd <= L.blend) { var k1 = (L.blend + 1 - toEnd) / (2 * L.blend + 1); w[ids[i]] -= k1; w[ids[(i + 1) % 4]] += k1; }
    if (fromStart < L.blend && !(y === 1 && i === 0)) { var k2 = (L.blend - fromStart) / (2 * L.blend + 1); w[ids[i]] -= k2; w[ids[(i + 3) % 4]] += k2; }
    var snow = snowCover(s);
    var cover = d >= L.dropFrom ? 1 - ramp(d, L.dropFrom, L.bareBy) : y > 1 ? ramp(d, L.budFrom, L.leafBy) : 1;
    var turn = d >= L.turnFrom && cover > 0 ? ramp(d, L.turnFrom, L.turnFull) : 0;
    var fallen = d < L.fallFrom ? 0 : d <= L.fallFull ? ramp(d, L.fallFrom, L.fallFull) : d < L.bareBy + 10 ? 1 : 1 - ramp(d, L.bareBy + 10, L.fallGone);
    var floating = d >= L.fallFrom && d < L.bareBy ? Math.min(1, (d - L.fallFrom) / 40) : 0;
    return { w: w, snow: snow, leafTurn: turn, leafCover: cover, fallen: fallen, floating: floating };
  }
  // ducks in winter (design section 35): off a mostly frozen pond, fewer eggs, more food
  var DUCK_WINTER = { offIce: 0.6, feed: 2 };
  function ducksOffIce(s) { return iceCover(s) >= DUCK_WINTER.offIce; }
  function duckFeed(s) { return season(s).id === 'winter' ? DUCK_WINTER.feed : B.duckHouse.feed; }
  // what can fix bad water, by season (in winter the stream is frozen and the pond is too cold to work in)
  function waterFixes(s) { return season(s).id === 'winter' ? 'aerate, sweep the snow off the ice, or sell fish to make room' : 'aerate, top up, recover mud, or sell fish to make room'; }
  // which day each cup of mulberries was picked; sales and gifts use up the oldest first
  function berryBatches(s) {
    if (!Array.isArray(s.berryBatches)) s.berryBatches = [];
    var have = Math.floor(s.inv.berries || 0), sum = 0; s.berryBatches.forEach(function (b) { sum += b.n; });
    while (sum > have && s.berryBatches.length) { var b0 = s.berryBatches[0], take = Math.min(b0.n, sum - have); b0.n -= take; sum -= take; if (!b0.n) s.berryBatches.shift(); }
    if (have > sum) s.berryBatches.push({ day: s.day, n: have - sum });
    return s.berryBatches;
  }
  // cups that go soft tonight (picked yesterday or earlier)
  function berriesSpoilingTonight(s) { return berryBatches(s).filter(function (b) { return b.day <= s.day - (BERRY.freshDays - 1); }).reduce(function (a, b) { return a + b.n; }, 0); }
  function spoilBerries(s) {
    var gone = berriesSpoilingTonight(s); if (!gone) return null;
    s.berryBatches = s.berryBatches.filter(function (b) { return b.day > s.day - (BERRY.freshDays - 1); });
    s.inv.berries -= gone; s.inv.mud += 1;
    return gone + ' cup' + (gone > 1 ? 's' : '') + ' of mulberries went soft and went on the compost (+1 mud). Fresh mulberries keep 2 days.';
  }
  function berrySeason(s) { var d = dayOfYear(s); return d >= BERRY.from && d <= BERRY.to; }
  // how many of a good Kreos can sell now: inventory, or grown pairs still in the pond
  function stock(s, g) {
    var G = GOODS[g]; if (!G) return 0;
    if (G.fish) return Math.floor(s.fish[G.fish].each.filter(function (m) { return m >= 100; }).length / 2);
    return Math.floor(s.inv[G.inv]);
  }
  // Debug only: jump to a day of the current year (1 to 365), at 9 AM.
  function jumpToDay(s, n) {
    var d = Math.floor(Number(n));
    if (!(d >= 1 && d <= YEAR)) return no('Pick a day from 1 to ' + YEAR + '.');
    var keep = s.today;
    s.day = (year(s) - 1) * YEAR + d; s.time = 4 / 24;
    s.today = freshToday(); s.today.feedCommon = keep.feedCommon; s.today.feedGrass = keep.feedGrass; s.today.feedDucks = keep.feedDucks;
    log(s, 'Debug: jumped to day ' + d + ' of ' + YEAR + ' (' + season(s).name + ').');
    return ok('Jumped to day ' + d + ' of ' + YEAR + ': ' + season(s).name + '.');
  }
  // the "/" box: a number (or "day 120") jumps to that day, a season name to that season
  // "snow" in the debug box: it snows 3 inches today (on top of any snow already there)
  function debugSnow(s) {
    DEBUG_SNOW[s.day] = (DEBUG_SNOW[s.day] || 0) + 3; DEBUG_SNOW_LAST = Math.max(DEBUG_SNOW_LAST, s.day); WINTER_MEMO = {};
    return ok('Debug: it’s snowing. ' + Math.round(snowDepth(s)) + ' in of snow on the ground.');
  }
  // any game object, for free: "lantern", "eggs 20", "coins 500", "map", "solar", "rug"; "items" lists them all
  function debugItems() {
    return { gear: GEAR_ORDER.map(function (k) { return GEAR[k].name.toLowerCase(); }), things: Object.keys(newState().inv).concat(['coins']), finds: FIND_ORDER.concat(['boombox']), upgrades: UPGRADE_ORDER, house: DECOR_ORDER,
      fantasy: ['fantasy coins', 'pieces', 'sprite pieces (or slime, gargoyle, golem, wyrm)', 'potion', 'horn', 'wings', 'heart', 'eyes', 'companion sprite (or another creature)', 'companions', 'bestiary', 'mysterious egg', 'dragon lore', 'xp', 'level 8', 'magic key'] };
  }
  // the make-believe things: "fantasy coins 50", "pieces 5" (of every creature), "wyrm pieces 3", "potion 3",
  // "horn" (or wings, heart, eyes), "companion golem", "companions" (one of each), "bestiary" (meet every creature)
  function debugFantasy(s, id, n) {
    var F = s.fantasy, m;
    if (/^(fantasy coins?|fcoins?|fc)$/.test(id)) { F.coins += n || 100; return (n || 100) + ' fantasy coins'; }
    if (id === 'piece' || id === 'pieces' || id === 'creature pieces') { BEASTS.forEach(function (k) { F.pieces[k] += n || 3; }); return (n || 3) + ' pieces of every creature'; }
    if ((m = id.match(/^(sprite|slime|gargoyle|golem|wyrm)( pieces?)?$/))) { F.pieces[m[1]] += n || 3; return (n || 3) + ' ' + CREATURES[m[1]].pl; }
    if (/^(magic )?key$/.test(id)) { if (!s.realm) s.realm = freshRealm(s.cave.seed); s.realm.key = s.day; return 'the Magic Key'; }
    var ml = /^level (\d+)$/.exec(id); if (ml) { F.xp = xpFor(clamp(+ml[1], 1, LEVELS.max)); return 'level ' + level(s) + ' in make-believe'; }
    if (id === 'lore' || id === 'dragon lore') { LORE.forEach(function (L) { F.lore[L.id] = F.lore[L.id] || s.day; }); return 'every page of dragon lore'; }
    var fl = /^flying (\d+)$/.exec(id); if (fl && F.dragon) { F.dragon.fly = clamp(+fl[1], 0, TRICKS.length * GOES); F.dragon.t5 = true; F.dragon.on = 0; return F.dragon.fly + ' flying lessons'; }
    if (id === 'goodbye' || id === 'saddle') { F.egg = F.egg || s.day; F.dragon = F.dragon || { day: s.day, name: 'Ember', good: 0, on: 0, did: {} }; F.dragon.name = F.dragon.name || 'Ember'; F.dragon.good = SIZES[SIZES.length - 1].at; F.dragon.fly = TRICKS.length * GOES; F.dragon.t5 = true; F.dragon.met = { garage: true, garden: true }; delete F.dragon.left; delete F.saddle; delete F.door; DEEP.forEach(function (R) { delete s.cave.beaten[R.id]; delete s.cave.seen[R.id]; if (R.lore) delete F.lore[R.lore]; }); s.grocery.tip = s.grocery.tip || s.day; s.grocery.open = s.grocery.open || s.day; s.house.junk = s.house.junk.map(function () { return true; }); s.garden.barn = { start: 1, n: BARN.days, done: 1, lem: 0 }; if (id === 'saddle') { F.dragon.left = s.day; s.woods.found = s.woods.found || s.day; return 'the way down in the old cave. Go in with a stick'; } return 'his last night. Go home, and wait for dark'; }
    var dg = /^dragon (\d+)$/.exec(id); if (dg) { F.egg = F.egg || s.day; F.dragon = F.dragon || { day: s.day, name: 'Ember', good: 0, on: 0, did: {} }; F.dragon.good = clamp(+dg[1], 0, 999); return 'a dragon with ' + F.dragon.good + ' good days behind him: ' + dragonInches(s) + ' inches long'; }
    if (id === 'hatching song' || id === 'song') { F.egg = F.egg || s.day; F.dragon = null; var rs = debugJump(s, 'wastes song'); if (!s.realm) { s.realm = freshRealm(s.cave.seed); } s.realm.lament = s.realm.flew = 0; delete F.saddle; s.realm.song = s.realm.song || s.day; s.realm.lute = s.realm.lute || { name: 'Fennimore', day: s.day, down: s.day }; if (!s.realm.band.stumpwood) s.realm.band.stumpwood = { got: s.day, done: s.day, part: [32768, 8256, 1160, 260, 1] }; return 'the hatching song. Play it to the egg at night'; }
    if (id === 'mysterious egg' || id === 'dragon egg' || id === 'egg') { F.egg = F.egg || s.day; return 'the mysterious egg. It’s on the dresser in his bedroom, where you can see it at night'; }   // issue #73
    if (/^(fizzy )?potion$/.test(id)) { F.potions += n || 3; return (n || 3) + ' fizzy potions'; }
    var pid = PART_ORDER.filter(function (k) { return id === k || id === PARTS[k].name.toLowerCase() || id === k.replace(/s$/, ''); })[0];
    if (pid) { F.parts[pid] += n || 1; return (n || 1) + ' ' + PARTS[pid].name.toLowerCase(); }
    var add = function (k) { if (F.pals.length >= PALS.max) return false; F.pals.push({ kind: k, name: CREATURES[k].pal.name, parts: [], day: s.day }); if (F.buddy < 0) F.buddy = F.pals.length - 1; F.met[k] = F.met[k] || s.day; return true; };
    if ((m = id.match(/^(?:companion|pal) (sprite|slime|gargoyle|golem|wyrm)$/))) { return add(m[1]) ? 'a companion: ' + CREATURES[m[1]].pal.name : 'no more room for companions'; }
    if (id === 'companion' || id === 'pal') { var k0 = BESTIARY[F.pals.length % BESTIARY.length]; return add(k0) ? 'a companion: ' + CREATURES[k0].pal.name : 'no more room for companions'; }
    if (id === 'companions' || id === 'pals') { BESTIARY.forEach(add); return 'a companion of every kind'; }
    if (/^(xp|experience)$/.test(id)) { F.xp += n || 10; return (n || 10) + ' experience (level ' + level(s) + ')'; }
    if (id === 'bestiary') { BEASTS.forEach(function (k) { F.met[k] = F.met[k] || s.day; }); return 'a full bestiary'; }
    return null;
  }
  function debugGive(s, text) {
    var m = String(text || '').trim().toLowerCase().replace(/^\//, '').replace(/^(give|get)\s+/, '').match(/^([a-z][a-z ]*?)(?:\s+(\d+))?$/); if (!m) return null;
    var id = m[1].replace(/^(a|an|the)\s+/, '').replace(/^treasure map$/, 'map').replace(/^record player$/, 'records').replace(/s$/, function (x, i, w) { return GEAR[w.slice(0, -1)] || FINDS[w.slice(0, -1)] ? '' : x; }), n = m[2] ? Math.min(100000, +m[2]) : 0, L = debugItems();
    var got = function (what) { log(s, 'Debug: got ' + what + '.'); return ok('Debug: Kreos got ' + what + '.'); };
    if (id === 'items' || id === 'list' || id === 'help') return no('Things to give: ' + L.gear.concat(L.things, L.finds, L.upgrades, L.house, L.fantasy).join(', ') + '. Add a number for how many, like eggs 20.');
    var fg = debugFantasy(s, id, n) || n && debugFantasy(s, id + ' ' + n, n); if (fg) return got(fg);
    var gid = GEAR_ORDER.filter(function (k) { return GEAR[k].name.toLowerCase() === id; })[0] || id.replace(/\s+/g, ''); if (GEAR[gid]) { s.gear[gid] = s.gear[gid] || s.day; return got('a ' + GEAR[gid].name.toLowerCase()); }
    if (id === 'coins' || id === 'coin') { pay(s, 'debug', n || 100); return got((n || 100) + ' coins'); }
    if (s.inv[id] !== undefined) { s.inv[id] += n || 10; return got((n || 10) + ' ' + id); }
    if (FINDS[id]) { s.house.find = id; if (id === 'map') s.house.dug = 0; return got(FINDS[id].name.toLowerCase()); }
    if (UPGRADES[id]) { s.upgrades[id] = s.upgrades[id] || s.day; return got('the ' + UPGRADES[id].name.toLowerCase()); }
    if (id === 'boombox') { JUNK.forEach(function (J, i) { if (J.boombox) s.house.junk[i] = true; }); return got('the boombox'); }
    if (DECOR[id]) { s.house.owned[id] = true; s.house.placed[id] = true; return got('the ' + DECOR[id].name.toLowerCase()); }
    return null;
  }
  // every word the debug box knows, for the pick list in it (1.88.1). A new word goes in here too. The things to give are added from debugItems
  var DEBUGWORDS = [['spring', 'Season: spring'], ['summer', 'Season: summer'], ['fall', 'Season: fall'], ['winter', 'Season: winter'], ['day 120', 'Any day of the year, 1 to 365'], ['snow', 'Snow on the ground'],
    ['grocery', 'The grocery store open, and both gardens'], ['buurman', 'The farmer next door comes by'], ['farm tour', 'His land: the look around'], ['our farm', 'His land, with 600 coins paid'], ['barn', 'The next step of the barn'], ['bikes', 'The bike and skate shop'], ['city', 'The city'], ['skate park', 'City: the skate park'], ['all tricks', 'City: every skate trick learned'], ['free skate', 'City: a free skate run'], ['downhill', 'Free skate, just before the hill'], ['boardwalk', 'Free skate, just before the boardwalk'], ['pier', 'Free skate, just before the pier'], ['viewer', 'City: the viewer on the pier'],
    ['park', 'City: the park'], ['swing', 'City: the swings, with Kwaai'], ['recycling', 'City: the sorting game'], ['library', 'City: the library'], ['museum', 'City: the museum'], ['time travel', 'City: the clock tower'], ['sketchbook', 'City: drawing the past'], ['old town', 'City: the old town in the museum'], ['dino', 'City: the dinosaurs'], ['dino 3', 'Dinosaurs, step 1 to 5'], ['dino town', 'Dinosaurs: the town'],
    ['hotel', 'City: the empty lot'], ['hotel plan', 'Hotel: the plan'], ['hotel permit', 'Hotel: the permit'], ['hotel build', 'Hotel: the digging'], ['hotel pour', 'Hotel: the foundation'], ['hotel cure', 'Hotel: the concrete curing'], ['hotel crane', 'Hotel: the parts going up'], ['hotel pipes', 'Hotel: pipes and wires'], ['hotel paint', 'Hotel: nearly done'], ['hotel done', 'Hotel: it needs a name'], ['hotel open', 'Hotel: open'], ['lobby', 'City: a hotel lobby'], ['bell', 'Hotel lobby: nobody at the desk'], ['restaurants', 'City: Restaurant Row'], ['help wanted', 'Pizza shop: the sign'], ['pizza dough', 'Pizza shop: the first dough'], ['pizza', 'Pizza shop: the first shift'], ['pizza 2', 'Pizza shop, shift 1 to 5'], ['move a table', 'The Leafy Fork: the note in the window'], ['tables', 'The Leafy Fork: the first shift'], ['tables 2', 'The Leafy Fork, shift 1 to 5'], ['police', 'City: the police station'], ['fire station', 'City: the fire station'], ['fire tour', 'Fire station: the tour is ready'], ['pole', 'Fire station: at the top of the pole'], ['police tour', 'Police station: the tour is ready'], ['siren', 'Police station: in the police car'], ['city hall', 'City: City Hall'],
    ['camp', 'The campground'], ['camp journal', 'Campground: the field journal'], ['camp leaves', 'Campground: poison ivy, ticks and a blister'], ['camp sky', 'Campground: the clouds'], ['camp storm', 'Campground: a thunderstorm'], ['camp stars', 'Campground: a clear night, and the stars'], ['dripping cave', 'Campground: the Dripping Cave'], ['elves', 'Campground: the night the stars come down'], ['leaf door', 'Realm: the door to the elves, in Under-Peak'], ['elf town', 'Realm: the elf town, with nothing found out yet'], ['elf chain', 'Realm: the elf town, with every clue found'], ['elf gate', 'Realm: the elves’ front gate, with the dragon close by'], ['elf gate early', 'Realm: the elves’ front gate, before meeting the elves'], ['dry gate', 'Realm: the thorns are gone, at the start of the old riverbed'], ['dry river', 'Dry River: the start, with nothing found out'], ['dry canyon', 'Dry River: at the canyon'], ['dry falls', 'Dry River: at the waterfall, and Old Mudwhisker'], ['dry wall', 'Dry River: behind the waterfall'], ['dry lake', 'Dry River, part 2: at the Glowcap Lake, dwarves awake, no clues yet'], ['new river', 'Dry River, part 2: along the New River, looking for the parts'], ['water gate', 'Dry River, part 2: at the gate, with all three parts'], ['wet river', 'Dry River, part 2: the water is back, behind the waterfall'], ['river home', 'Dry River, part 2: walking into the elf town with the river running'], ['tell the king', 'Dry River, part 2: in the throne hall, with all three lake clues'], ['name lanterns', 'Lanterns: beside Toeval, who needs help thinking'], ['ask the king', 'Lanterns: in the throne hall, ready to ask the King'], ['glowcaps', 'Lanterns: by the lake, picking glowcaps'], ['lantern bench', 'Lanterns: beside Mica, with all seven glowcaps'], ['hang lanterns', 'Lanterns: in the Lantern Wood, with seven to hang'], ['last lantern', 'Lanterns: only the biggest tree left'], ['new trees', 'New trees: beside Grens, who wants to plant nine'], ['tree seeds', 'New trees: in the elf town, ready to find seeds'], ['plant trees', 'New trees: in the valley, with everything to plant'], ['last tree', 'New trees: one spot left'], ['green valley', 'New trees: the valley, three days later'], ['odd circle', 'New trees: at the one place that won’t grow'], ['odd answer', 'New trees: the circle, the night after the test'], ['old writing', 'The lid: beside the stump with the old writing'], ['old words', 'The lid: beside Toeval, with the writing copied'], ['the meeting', 'The lid: at the stump, before the elves agree'], ['the lid', 'The lid: in the circle, ready to open it'], ['rotten realm', 'The Rotten Realm: at the top of the heap'], ['the stink', 'Rotten Realm: at the slimy door'], ['the threads', 'Rotten Realm: down the stairs, in the dark'], ['mushroom wood', 'Rotten Realm: the mushroom wood'], ['the crossroads', 'Rotten Realm: every thread awake'], ['chewers', 'Rotten Realm: the chewers’ den'], ['diggers', 'Rotten Realm: the diggers’ den'], ['threads', 'Rotten Realm: the threads’ den'], ['tiny ones', 'Rotten Realm: the tiny ones’ den'], ['big stink', 'Rotten Realm: the Big Stink'], ['bag of soil', 'The circle grows: at the gray circle, with the bag of soil'], ['old acorn', 'The circle grows: the soil is down, ready to plant'], ['big night', 'The circle grows: planted, and everybody is waiting'], ['fallen leaves', 'The circle grows: the morning after'],
    ['realm', 'The Imagination Realm, as a warrior'], ['realm magician', 'The Imagination Realm, as a magician'], ['knights home', 'Realm: all five Star Knights freed'], ['reset knights', 'Realm: every knights’ path starts over'], ['reset knight 3', 'Realm: just one path, 1 to 5'], ['smith', 'Realm: the blacksmith’s jobs done'],
    ['wastes', 'Realm: the wastelands'], ['wastes notes', 'Wastelands: all five notes'], ['wastes drum', 'Wastelands: the drum'], ['wastes tambourine', 'Wastelands: the tambourine'], ['wastes flute', 'Wastelands: the flute'], ['wastes horn', 'Wastelands: the horn'], ['wastes fiddle', 'Wastelands: the fiddle'], ['wastes band', 'Wastelands: the whole band'], ['wastes door', 'Wastelands: the tower door'], ['wastes tower', 'Wastelands: inside the tower'], ['wastes top', 'Wastelands: the top of the tower'], ['wastes song', 'Wastelands: the hatching song learned'],
    ['lament', 'Realm: the band is ready to call him'], ['reunion', 'Realm: the dragon comes back'], ['dragon visit', 'The dragon is home in the barn today, with a hint'], ['dwarves', 'Realm: the dwarves'], ['under-peak', 'Realm: Under-Peak'], ['deep mines', 'Realm: the Deep Mines'], ['emberjaw', 'Realm: Emberjaw'], ['throne room', 'Realm: the throne room'],
    ['song', 'The hatching song, ready for the egg'], ['dragon 30', 'A dragon with that many good days'], ['flying 10', 'That many flying lessons'], ['goodbye', 'The dragon ready to leave, and the saddle'], ['hide saved', 'Hide the “Saved” label, for screenshots'], ['show saved', 'Bring the “Saved” label back'], ['items', 'A list of everything Kreos can be given']];
  function debugWords() { var L = debugItems(), had = {}, out = DEBUGWORDS.slice(); out.forEach(function (q) { had[q[0]] = true; }); L.gear.concat(L.things.map(function (k) { return k === 'coins' ? 'coins 500' : k + ' 20'; }), L.finds, L.upgrades, L.house, L.fantasy.map(function (k) { return k.replace(/ \(.*$/, '').replace(/^fantasy coins$/, 'fantasy coins 50'); })).forEach(function (k) { if (!had[k]) { had[k] = true; out.push([k, 'Give Kreos: ' + k.replace(/ \d+$/, '')]); } }); return out; }
  function debugJump(s, text) {
    if (/^snow$/i.test(String(text || '').trim())) return debugSnow(s);
    // "christmas": the shops decorated, in the snow, with Kreos there to see it. Again, or "christmas off", takes it all down
    if (/^(christmas|xmas)( off)?$/i.test(String(text || '').trim())) { if (s.xmas) { s.xmas = 0; return ok('The Christmas decorations are back in their boxes.'); } if (/off/i.test(text)) return no('There are no decorations up.'); if (s.cave.dream || s.place === 'village') return no('Kreos is dreaming. Wake up first.');
      if (!groceryOpen(s)) { var xg = debugJump(s, 'grocery'); if (!xg.ok) return xg; } if (!s.wheels.open) debugJump(s, 'bikes'); if (season(s).id !== 'winter') debugJump(s, 'winter'); if (snowDepth(s) < 2) debugSnow(s); s.xmas = s.day; s.place = 'shops'; s.time = 0.45; return ok('Merry Christmas! The shops are all lit up.'); }
    // "reset knight" (or "reset rootwork"): the knights' path under the Rootwork, as if Kreos had never been down. Same map
    // "grocery": the store open, and both gardens built
    if (/^(grocery|garden)$/i.test(String(text || '').trim())) { if (!townOpen(s)) return no('The shopping center opens once your pond is alive.'); s.grocery.total = Math.max(s.grocery.total, GROCERY.goal); s.grocery.tip = s.grocery.tip || s.day; s.grocery.open = s.grocery.open || s.day; GARDEN_ORDER.forEach(function (k) { if (!s.garden[k]) s.garden[k] = { built: s.day, beds: [null, null, null, null, null, null] }; }); if (!s.garden.order) newOrder(s); return ok('The grocery store is open, and both gardens are built.'); }
    // "buurman", "farm tour", "our farm": the farmer next door, for trying it out
    var fw = /^(buurman|farm tour|our farm)$/i.exec(String(text || '').trim()); if (fw) { if (!townOpen(s)) return no('The shopping center opens once your pond is alive.'); if (!groceryOpen(s) || !s.garden.veg) debugJump(s, 'grocery'); if (!s.garden.barn || !s.garden.barn.done) s.garden.barn = { start: s.day, n: BARN.days, done: s.day, lem: 0 };
      s.farm = freshFarm(); s.farm.sold = FARM.sold; if (/tour|our/i.test(fw[1]) && fw[1].toLowerCase() !== 'buurman') s.farm.met = s.day; if (/^our/i.test(fw[1])) { FARM.looks.forEach(function (k) { s.farm.saw[k] = s.day; }); s.farm.own = s.day; s.farm.owed = FARM.each * FARM.harvests; }
      s.coins = Math.max(s.coins, 2500); s.place = 'garden'; if (!(s.time > 0.05 && s.time < 0.5)) s.time = 0.2; return ok(s.farm.own ? 'The farm is Kreos’s now, with ' + s.farm.owed + ' coins to go.' : s.farm.met ? 'Out on Buurman’s land.' : 'Somebody is waiting by the garden fence.'); }
    // "barn": the next step of the barn, for trying it out
    if (/^barn$/i.test(String(text || '').trim())) { if (!groceryOpen(s)) return no('Type grocery first.'); var bn = s.garden.barn = s.garden.barn || { start: s.day, n: -3, done: 0 }; bn.n = Math.min(BARN.days, bn.n + 3); if (bn.n >= BARN.days) bn.done = bn.done || s.day; return ok(bn.done ? 'The barn is finished.' : BARN.steps[barnStep(s)]); }
    // "lament": everything ready for the band to play it. "reunion": he has landed, and Kreos is at the top of the tower
    // "dwarves": the dragon has flown Kreos, and Inchworth has the tale to tell. "under-peak": already told, and standing at the gate's far side
    if (/^(dwarves|under-?peak)$/i.test(String(text || '').trim())) { var up = /^u/i.test(String(text).trim()), rd = debugJump(s, 'reunion'); if (!rd.ok) return rd; var Rd = s.realm; Rd.lament = Rd.lament || s.day; Rd.flew = Rd.flew || s.day; Rd.looked = Rd.looked || s.day; Rd.told = Rd.told || s.day; Rd.crossed = Rd.crossed || s.day; Rd.beaten.deepsboss = Rd.beaten.deepsboss || s.day; if (up) { Rd.dwarf.tale = Rd.dwarf.in = s.day; Rd.kseed.underpeak = Rd.kseed.underpeak || 12345; toPlace(s, 'underpeak', mapOf(Rd, 'underpeak').start); return ok('Under-Peak.'); } var wc = realmMap(Rd.seed, 'world').castle; toPlace(s, 'world', { x: wc.x + 0.5, y: wc.y + 1.6 }); return ok('Inchworth has a tale to tell.'); }
    // "deep mines": Garnet has told her story, and Kreos is at the way in, with the first torches. "emberjaw": all seven miners are free, at the furnace gate
    if (/^(deep ?mines?|emberjaw|throne ?room)$/i.test(String(text || '').trim())) { var ej = /^e/i.test(String(text).trim()), th = /^t/i.test(String(text).trim()), dm = debugJump(s, 'under-peak'); if (!dm.ok) return dm; var Rm = s.realm, Dm = Rm.dwarf; Dm.tool = Dm.tool || s.day; Rm.opened.pickchest = Dm.tool; LAMP_ORDER.forEach(function (k) { Dm.hearts[k] = Dm.hearts[k] || s.day; Dm.lamps[k] = Dm.lamps[k] || s.day; });
      Dm.throne = Dm.found = Dm.deep = Dm.woke = Dm.gate = 0; Dm.torch = {}; Dm.miners = {}; Dm.torches = 0; Object.keys(Rm.beaten).forEach(function (k) { if (/^(guard|deepfoe|emberjaw)/.test(k)) delete Rm.beaten[k]; }); Object.keys(Rm.opened).forEach(function (k) { if (/^(torchbox|minechest)/.test(k)) delete Rm.opened[k]; }); if (th) { toPlace(s, 'underpeak', { x: 64.5, y: 97.8 }); return ok('The throne of the mountain is right there.'); }
      Dm.found = s.day; Dm.torches = MINE.first; if (ej) { Dm.deep = s.day; DARKS.forEach(function (q, n) { Dm.torch['dark' + n] = s.day; }); MINERS.forEach(function (q, n) { Dm.miners[n] = s.day; Dm.torch['light' + n] = s.day; Rm.beaten['guard' + n] = Rm.trip || 1; }); toPlace(s, 'deepmine', { x: 48.5, y: 55.5 }); return ok('The furnace gate. Seven miners are ready.'); } toPlace(s, 'underpeak', { x: 62.5, y: 89.5 }); return ok('Garnet’s little door is open.'); }
    // "realm", "imagination realm" or "dream": straight into the Imagination Realm, as a warrior (or "realm magician"), with an egg on the dresser if there wasn't one
    var dr = /^(?:imagination(?: ?realm)?|realm|dream)(?: (warrior|magician))?$/i.exec(String(text || '').trim()); if (dr) { if (s.cave.dream) return no('Kreos is already in the Imagination Realm.'); if (!homeOpen(s)) return no('Kreos needs a house to dream in first. It opens once the first fish have settled in.'); var pd = s.place; dropStick(s); s.fantasy.egg = s.fantasy.egg || s.day; s.place = 'home'; s.time = 0.75; var er = A.enterDream(s, (dr[1] || 'warrior').toLowerCase()); if (!er.ok) s.place = pd; return er; }
    if (/^(lament|reunion|dragon back)$/i.test(String(text || '').trim())) { var rl = debugJump(s, 'song'); if (s.place !== 'village') return rl.ok ? no('Start a dream first: this one only works in the Imagination Realm.') : rl; var Rl = s.realm; if (!Rl.lute) return no('The lute player needs a name first. Type wastes top, and climb.'); Rl.song = Rl.song || s.day; Rl.lute.down = Rl.lute.down || s.day; s.fantasy.dragon = { day: s.day, name: s.fantasy.dragon && s.fantasy.dragon.name || 'Ember', good: SIZES[SIZES.length - 1].at, on: 0, did: {}, fly: TRICKS.length * GOES, t5: true, left: s.day, met: { garage: true, garden: true } }; s.fantasy.saddle = s.fantasy.saddle || s.day; Rl.lament = 0; Rl.flew = 0; if (/^l/i.test(text)) { toPlace(s, 'wastes', { x: 95.5, y: 70 }); return ok('The band is waiting in Homespun.'); } Rl.lament = s.day; toPlace(s, 'tower', { x: 10, y: floorRow(6) + 9 }); return ok('He’s up on the roof.'); }
    // "bus": the stop is there, and Kreos has a board, an ollie and the fare
    if (/^(bus|city)$/i.test(String(text || '').trim())) { var rb = debugJump(s, 'bikes'); if (!rb.ok) return rb; s.city.news = s.city.news || s.day; s.wheels.goes = Math.max(3, s.wheels.goes); s.coins = Math.max(60, s.coins); s.city.today = 0; return ok('The bus to the city stops at the shops now.'); }
    // "time travel": in the city, with everything from the park
    if (/^(time|time ?travel|clock)$/i.test(String(text || '').trim())) { var rt = debugJump(s, 'free skate'); if (!rt.ok) return rt; CITYFINDS.forEach(function (f) { s.city.finds[f.id] = s.city.finds[f.id] || s.day; }); return ok('Kreos has the key to the clock tower. Go to the town square!'); }
    // "hotel": the city brought to life, and Hoog on the lot. "hotel plan", "hotel build" and "hotel open" go further
    if (/^hotel( plan| permit| build| pour| cure| crane| pipes| paint| done| open)?$/i.test(String(text || '').trim())) {
      if (!groceryOpen(s)) debugJump(s, 'grocery'); var rh = debugJump(s, 'time travel'), hw = String(text).trim().toLowerCase().slice(6), Hh = s.city.hotel; if (!rh.ok) return rh; TIMESTEPS.forEach(function (T) { s.city.time[T.id] = s.city.time[T.id] || s.day; }); Hh = s.city.hotel = freshHotel(); if (hw) { Hh.met = s.day; HOTEL.guests.forEach(function (g) { Hh.asked[g.id] = s.day; }); } if (hw && hw !== 'plan') { Hh.plan = ['desk', 'room', '', 'kitchen', 'room', 'room', 'bath', '', 'room', 'room', 'room', 'terrace', '', '', '']; Hh.ok = Math.max(1, s.day - 2); var hb = { build: 0, pour: 2, cure: 3, crane: 9, pipes: 16, paint: 18, done: 20 }[hw]; if (hb !== undefined) { Hh.filed = Math.max(1, s.day - 1); Hh.base = hb; s.time = hw === 'done' ? 0.25 : 0.12; } }
      if (hw === 'open') { Hh.filed = Math.max(1, s.day - 1); Hh.base = 20; Hh.open = Hh.paid = Math.max(1, s.day - 3); Hh.name = 2; } return ok('Go to the empty lot, at the bottom right of the city.'); }
    // "free skate": every trick learned, in the city
    if (/^(free ?skate|all tricks)$/i.test(String(text || '').trim())) { var rf = debugJump(s, 'bus'); if (!rf.ok) return rf; WHEELS.tricks.forEach(function (T) { if (T.need) s.city.tries[T.id] = T.need; }); CREW.forEach(function (c) { s.city.met[c.id] = s.city.met[c.id] || s.day; }); s.place = 'city'; return ok('Kreos knows every trick. The skate park is on the right of the clock tower.'); }
    // "camp": the trail map, and Kreos at the campground. "camp journal": every page drawn
    if (/^(camp|campground)( journal)?$/i.test(String(text || '').trim())) { if (s.cave.dream) return no('Kreos is dreaming. Wake up first.'); if (!groceryOpen(s)) { var rg = debugJump(s, 'grocery'); if (!rg.ok) return rg; } s.camp.map = s.camp.map || s.day; s.camp.trips = s.camp.trips || 1; if (s.place !== 'camp') { dropStick(s); s.cave.at = -1; s.place = 'camp'; s.camp.at = 4; s.camp.seen[4] = true; s.camp.tent = null; } if (/journal/i.test(text)) { s.camp.met = s.camp.met || s.day; CAMPPAGES.forEach(function (P) { s.camp.pages[P.id] = s.camp.pages[P.id] || s.day; }); } return ok('The campground.'); }
    // "dripping cave": a dry morning outside it, packed, and nothing in there seen yet
    if (/^(camp|dripping) cave$/i.test(String(text || '').trim())) { var rv = debugJump(s, 'camp'); if (!rv.ok) return rv; var vc = s.camp, dv = 31; vc.met = vc.met || s.day; vc.drip = freshDrip(); vc.drip.found = s.day; CAVEKIT.forEach(function (q) { if (q.ok) vc.drip.kit[q.id] = true; }); vc.drip.ready = s.day; s.time = 0.12; while (dv < 180) { jumpToDay(s, dv); s.time = 0.12; if (!dripWhy(s)) break; dv++; } vc.at = caveTile(s); vc.seen[4] = vc.seen[vc.at] = true; vc.nofire = s.day; return ok('A dry morning at the Dripping Cave. Everything’s packed.'); }
    // "camp leaves": a dry summer morning, straight out of the long grass
    if (/^camp (leaves|leaf|ivy|ticks?|aid)$/i.test(String(text || '').trim())) { var rl = debugJump(s, 'camp'); if (!rl.ok) return rl; var bl = (year(s) - 1) * YEAR, dl = bl + 92; while (wetDay(dl) || campStorm(dl) || season({ day: dl }).id !== 'summer') dl++; jumpToDay(s, dl - bl); s.time = 0.2; var cl = s.camp; cl.met = cl.met || s.day; cl.at = 4; [0, 1, 2, 3, 4].forEach(function (k) { cl.seen[k] = true; }); cl.leaf = cl.leafn = cl.leafrun = cl.tickn = cl.tickon = cl.aid = 0; cl.ticks = null; cl.brush = 1; delete cl.skill.look; return ok('Kreos is just back from the long grass.'); }
    // "elves": a clear night, the tent up, and the North Star found the day before. "leaf door": in Under-Peak, beside the door, with the silver leaf
    if (/^(elf|elves|lantern wood)$/i.test(String(text || '').trim())) { if (season(s).id === 'winter') jumpToDay(s, 20); var re = debugJump(s, 'camp stars'); if (!re.ok) return re; var ce = s.camp; ce.stars.red = s.day; ce.stars.p = { dipper: Math.max(1, s.day - 1), north: Math.max(1, s.day - 1) }; ce.stars.n = 1; if (s.day < 2) s.day = 2; ce.stars.north = s.day - 1; ce.tent = { site: 'pine', step: 3 }; if (s.realm) s.realm.elf = freshElf(); return ok('Kreos knows the North Star, and the tent is up. Look at the stars!'); }
    if (/^leaf ?door$/i.test(String(text || '').trim())) { var rl0 = debugJump(s, 'under-peak'); if (!rl0.ok) return rl0; var E0 = s.realm.elf; E0.in = E0.met = E0.saw = E0.leaf = E0.leaf || s.day; E0.camp = 0; toPlace(s, 'underpeak', archIn(mapOf(s.realm, 'underpeak').things.filter(function (q) { return q.id === 'leafdoor'; })[0])); return ok('Beside the Glowcap Lake, with a silver leaf.'); }
    // part 2 (1.94)
    if (/^(the )?big stink$/i.test(String(text || '').trim())) { var qB = debugJump(s, 'the crossroads'); if (!qB.ok) return qB; var oB = s.realm.elf.rot; oB.deep.end = s.day; Object.keys(oB.crew).forEach(function (k) { oB.crew[k] = { met: s.day, n: 3, done: s.day }; }); oB.stink = { ask: s.day, met: 0, n: 0, end: 0 }; toPlace(s, 'rotpit', realmMap(0, 'rotpit').start); return ok('The bottom of everything.'); }
    var rZ = ['bag of soil', 'old acorn', 'big night', 'fallen leaves'].indexOf(String(text || '').trim().toLowerCase()); if (rZ >= 0) {
      var qR = debugJump(s, 'big stink'); if (!qR.ok) return qR; var oR = s.realm.elf.rot, gR = oR.ring = freshElf().rot.ring; oR.stink = { ask: s.day, met: s.day, n: 3, end: s.day }; if (rZ > 0) { gR.ask = gR.spread = s.day; gR.soil = ringTiles().map(function () { return '1'; }).join(''); } if (rZ > 1) gR.plant = s.day; if (rZ > 2) gR.grown = s.day;
      toPlace(s, 'dryriver', { x: 52.5, y: 65.4 }); return ok(['It’s a heavy bag. It’s warm, too.', 'The ground is dark, and it smells of rain.', 'Everybody is here.', 'Good morning!'][rZ]);
    }
    var cZ = ['chewers', 'diggers', 'threads', 'tiny ones'].indexOf(String(text || '').trim().toLowerCase()); if (cZ >= 0) {
      var qC = debugJump(s, 'the crossroads'); if (!qC.ok) return qC; var kC = ['chewers', 'diggers', 'threads', 'tiny'][cZ], oC = s.realm.elf.rot; oC.deep.end = s.day; oC.crew[kC] = { met: 0, n: 0, done: 0 }; toPlace(s, CREWDEN[kC].map, realmMap(0, CREWDEN[kC].map).start); return ok(CREWDEN[kC].name + '.');
    }
    var dZ = ['the stink', 'the threads', 'mushroom wood', 'the crossroads'].indexOf(String(text || '').trim().toLowerCase()); if (dZ >= 0) {
      var qD = debugJump(s, 'rotten realm'); if (!qD.ok) return qD; var Od = s.realm.elf.rot, Kd = Od.deep.knot; Od.met = s.day; if (!dZ) { toPlace(s, 'rotgate', { x: 20.5, y: 8.4 }); return ok('Blup. Blup. Blup.'); } Od.why = Od.air = s.day; Od.reed = [1, 1, 1]; if (dZ > 1) { Od.deep.ask = Kd.a = s.day; Od.deep.cup = RDEEP.cup; } if (dZ > 2) Kd.b = Kd.c = Kd.d = Kd.e = s.day;
      toPlace(s, 'rotdeep', dZ === 1 ? mapOf(s.realm, 'rotdeep').start : dZ === 2 ? { x: 32.5, y: 49.5 } : { x: 32.5, y: 14.5 }); return ok(['', 'It’s very dark down here.', 'Look how tall they are!', 'It’s all lit up!'][dZ]);
    }
    var oZ = ['old writing', 'old words', 'the meeting', 'the lid', 'rotten realm'].indexOf(String(text || '').trim().toLowerCase()); if (oZ >= 0) {
      var qO = debugJump(s, 'odd answer'); if (!qO.ok) return qO; var Ro = s.realm, Oz = Ro.elf.rot = freshElf().rot; Ro.elf.grow.odd = s.day; if (oZ > 0) Oz.rub = s.day; if (oZ > 1) Oz.read = OLDWORDS.length; if (oZ > 2) { Oz.agree = LIDASKS.length; Oz.yes = s.day; } if (oZ > 3) Oz.open = s.day;
      if (!oZ) toPlace(s, 'dryriver', { x: 57.5, y: 63.6 }); else if (oZ === 1) toPlace(s, 'elftown', { x: 27.5, y: 31.2 }); else if (oZ === 2) toPlace(s, 'elftown', { x: 30.5, y: 28.6 }); else if (oZ === 3) toPlace(s, 'dryriver', { x: 52.5, y: 62.8 }); else toPlace(s, 'rotgate', realmMap(0, 'rotgate').start);
      return ok(['There’s writing on this stump.', 'Toeval is good with letters.', 'All four elves are here.', 'Everybody is waiting.', 'It’s warm down here.'][oZ]);
    }
    var tZ0 = ['new trees', 'tree seeds', 'plant trees', 'last tree', 'green valley', 'odd circle', 'odd answer'].indexOf(String(text || '').trim().toLowerCase()); if (tZ0 >= 0) {
      var qT = debugJump(s, 'last lantern'); if (!qT.ok) return qT; var Rt = s.realm, Gt = Rt.elf.grow = freshElf().grow, ago = Math.max(1, s.day - 3), at0 = Rt.elf.lamp; at0.hung.sicktree = s.day; at0.lit = ago; if (tZ0 > 0) Gt.ask = ago; if (tZ0 > 1) KIND_ORDER.forEach(function (k) { Gt.seed[k] = ago; }); if (tZ0 > 2) SPOTS.forEach(function (q, n) { if (n || tZ0 > 3) Gt.spot[n] = ago; }); if (tZ0 > 3) Gt.done = ago; if (tZ0 > 5) Gt.test = ago;
      if (tZ0 < 2) toPlace(s, 'elftown', tZ0 ? { x: 30.5, y: 32.5 } : { x: 33, y: 31.6 }); else toPlace(s, 'dryriver', tZ0 === 3 ? { x: 38.5, y: 62.6 } : tZ0 > 4 ? { x: 52.5, y: 67.4 } : realmMap(15, 'dryriver').start);
      return ok(['Grens is looking at the mud.', 'Three kinds of tree to find.', 'Nine spots, all along the valley.', 'One spot left, right in front of you.', 'Three days later.', 'Nothing is growing here.', 'It’s been a night.'][tZ0]);
    }
    var lZ = ['name lanterns', 'ask the king', 'glowcaps', 'lantern bench', 'hang lanterns', 'last lantern'].indexOf(String(text || '').trim().toLowerCase()); if (lZ >= 0) {
      var qZ = debugJump(s, lZ === 1 ? 'tell the king' : 'river home'); if (!qZ.ok) return qZ; var Rl = s.realm, De = Rl.elf.dry, Pl = Rl.elf.lamp = freshElf().lamp; De.told = De.split = De.water = De.home = s.day; De.part = { 0: s.day, 1: s.day, 2: s.day }; if (lZ > 0) Pl.think = LAMPASKS.length; if (lZ > 1) Pl.king = s.day; if (lZ > 2) CAPS.forEach(function (q, n) { Pl.cap[n] = s.day; }); if (lZ > 3) Pl.made = s.day; if (lZ > 4) NAMETREES.forEach(function (q) { if (q.id !== 'sicktree') Pl.hung[q.id] = s.day; });
      var bZ = mapOf(Rl, 'underpeak').bench; if (!lZ) { Rl.x = 27.5; Rl.y = 31.2; } else if (lZ === 2 || lZ === 3) toPlace(s, 'underpeak', { x: bZ[0], y: bZ[1] + 1.2 }); else if (lZ === 4) toPlace(s, 'elfwood', realmMap(0, 'elfwood').start); else if (lZ === 5) toPlace(s, 'elfwood', { x: 34.5, y: 13.8 });
      return ok(['Toeval is thinking.', 'The King is on his throne.', 'Seven glowcaps, somewhere around the lake.', 'Mica is ready to start.', 'Seven lanterns, and seven trees.', 'One lantern left.'][lZ]);
    }
    var dZ = /^(dry lake|new river|water gate|wet river|river home|tell the king)$/i.exec(String(text || '').trim()); if (dZ) { var rZ = debugJump(s, 'dry wall'); if (!rZ.ok) return rZ; if (!s.realm.dwarf.throne) { rZ = debugJump(s, 'throne room'); if (!rZ.ok) return rZ; } debugJump(s, 'dry wall'); var Rz = s.realm, Dz = Rz.elf.dry, wZ = dZ[1].toLowerCase(), nZ = ['dry lake', 'new river', 'water gate', 'wet river', 'river home', 'tell the king'].indexOf(wZ); Dz.clue.wall = Dz.end = s.day; Rz.elf.leaf = Rz.elf.leaf || s.day; Rz.dwarf.throne = Rz.dwarf.throne || s.day; Rz.dwarf.in = Rz.dwarf.in || s.day;
      if (nZ > 0) { LAKECLUES.forEach(function (q) { Dz.lake[q.id] = s.day; }); if (nZ < 5) Dz.told = s.day; } if (nZ > 1 && nZ < 5) Dz.part = { 0: s.day, 1: s.day, 2: s.day }; if (nZ > 2 && nZ < 5) Dz.split = Dz.water = s.day;
      if (!nZ) toPlace(s, 'underpeak', archIn(mapOf(Rz, 'underpeak').things.filter(function (q) { return q.id === 'leafdoor'; })[0])); else if (nZ === 4) toPlace(s, 'elftown', mapOf(Rz, 'elftown').start); else if (nZ === 5) { var tZ = JSON.stringify(Dz); debugJump(s, 'throne room'); s.realm.elf.dry = JSON.parse(tZ); s.realm.dwarf.throne = s.day; } else toPlace(s, nZ === 3 ? 'dryriver' : 'newriver', nZ === 3 ? { x: 54.5, y: 6.8 } : nZ === 2 ? { x: 14.5, y: 23.5 } : realmMap(0, 'newriver').start); return ok(['By the Glowcap Lake.', 'At the start of the New River.', 'At the gate, with everything to mend it.', 'The river is running!', 'Listen to the spring!', 'The King is on his throne.'][nZ]); }
    // the Dry River (1.93): the start of it, or partway along
    var dY = /^dry ?(gate|river|canyon|falls?|wall)$/i.exec(String(text || '').trim()); if (dY) { var rY = debugJump(s, 'elf chain'); if (!rY.ok) return rY; var Ey = s.realm.elf, wY = dY[1].toLowerCase(), stY = { gate: 0, river: 0, canyon: 1, fall: 2, falls: 2, wall: 3 }[wY]; Ey.chain = ELFCHAIN.length + ELFASKS.length; Ey.solved = s.day; Ey.front = Ey.front || s.day; Ey.dry = freshElf().dry; delete s.realm.beaten.dryboss;
      if (wY === 'gate') { var Gy = realmMap(s.realm.seed, 'world').dry; toPlace(s, 'world', { x: Gy.x + 0.5, y: Gy.y + 1.7 }); return ok('At the start of the old riverbed.'); } if (stY > 0) { Ey.dry.clue.stones = Ey.dry.clue.rings = s.day; } if (stY > 1) { Ey.dry.clue.ripples = Ey.dry.clue.boulders = s.day; Ey.dry.camp = 2; } if (stY > 2) s.realm.beaten.dryboss = s.day; dryEnter(s, [null, { x: 35.5, y: 52.5 }, { x: 25.5, y: 17 }, { x: 54.5, y: 11.4 }][stY]); return ok(['At the start of the Dry River.', 'At the mouth of the canyon.', 'Below the dry waterfall.', 'Behind the waterfall.'][stY]); }
    // "elf town": inside, with nothing found out yet. "elf chain": every clue found, beside the stump. "elf gate": in the forest, just below the front gate, with the dragon close by. "elf gate early": the same, before Kreos has ever met the elves
    if (/^elf ?(town|chain|gate( early)?)$/i.test(String(text || '').trim())) { var kE = /chain/i.test(text) ? 2 : /gate/i.test(text) ? 1 : 0; if (kE === 1 && !(s.place === 'village' && s.realm.flew) || !s.cave.dream || s.place !== 'village') { var rE; if (!s.cave.dream) { rE = debugJump(s, 'realm'); if (!rE.ok) return rE; } if (kE === 1) { rE = debugJump(s, 'dwarves'); if (!rE.ok) return rE; } } var Et = s.realm.elf; if (/early/i.test(text)) Et = s.realm.elf = freshElf(); else { ['in', 'met', 'saw', 'leaf'].forEach(function (k) { Et[k] = Et[k] || s.day; }); } if (kE === 1) { Et.front = 0; Et.drag = 0; var Fg = realmMap(s.realm.seed, 'world').front; toPlace(s, 'world', { x: Fg.x + 0.5, y: Fg.y + 2.6 }); return ok('Deep in the forest, just below a silver gate.'); }
      Et.chain = Et.solved = 0; Et.heard = {}; Et.clue = {}; if (kE) { ELVES.forEach(function (q) { Et.heard[q.id] = s.day; }); ELFCLUES.forEach(function (q) { Et.clue[q.id] = s.day; }); } elfEnter(s, kE ? { x: 30.5, y: 31.2 } : null); return ok(kE ? 'Beside the meeting stump, with every clue.' : 'In the elf town.'); }
    // "camp stars": the next clear night, just as it gets dark, with nothing found yet
    if (/^camp (stars?|night)$/i.test(String(text || '').trim())) { var rn = debugJump(s, 'camp'); if (!rn.ok) return rn; var bn0 = (year(s) - 1) * YEAR, dn = s.day; for (var kn = 0; kn < YEAR; kn++) { dn = bn0 + (dayOfYear(s) - 1 + kn) % YEAR + 1; if (!wetDay(dn) && !wetDay(dn + 1) && !campStorm(dn)) break; } if (dn !== s.day) jumpToDay(s, dn - bn0); var cn0 = s.camp; cn0.met = cn0.met || s.day; cn0.at = 4; cn0.fire = null; cn0.course = null; cn0.storm = null; cn0.supper = null; cn0.nofire = s.day; cn0.stars = freshStars(); s.time = starDark(s) - 0.004; return ok('A clear night at the campground.'); }
    // "camp sky": the lesson done, on a day with rain coming. "camp storm": the morning of a thunderstorm
    if (/^(camp )?(sky|storm|thunder)$/i.test(String(text || '').trim())) { var rk = debugJump(s, 'camp'); if (!rk.ok) return rk; var wantS = /storm|thunder/i.test(text), dk = s.day, base = (year(s) - 1) * YEAR; for (var kk = 0; kk < YEAR; kk++) { dk = base + (dayOfYear(s) + kk) % YEAR + 1; if (wantS ? campStorm(dk) : wetDay(dk + 1) && !wetDay(dk)) break; } jumpToDay(s, dk - base); s.time = wantS ? (campStorm(dk) - 1 - 5) / 24 : 0.2; s.camp.storm = null; s.camp.met = s.camp.met || s.day; s.camp.sky = SKYASK.length; s.camp.log = []; return ok(wantS ? 'A storm is coming at ' + (campStorm(dk) - 12) + ' PM.' : 'There’s something in the sky today.'); }
    // "bikes": the shop open, with a bike and a board
    if (/^bikes?$/i.test(String(text || '').trim())) { if (!groceryOpen(s)) return no('Type grocery first.'); var Wb = s.wheels; Wb.tip = Wb.tip || s.day; Wb.open = Wb.open || s.day; Wb.bike = Wb.bike || s.day; Wb.board = Wb.board || s.day; Wb.round = 0; Wb.skated = 0; CROP_ORDER.slice(0, 3).forEach(function (k) { s.garden.crops[k] = Math.max(6, s.garden.crops[k] || 0); }); return ok('The bike and skate shop is open, and Kreos has a bike and a skateboard.'); }
    // "smith": every job for the blacksmith done, to try the strongest armor
    if (/^smith$/i.test(String(text || '').trim())) { JOB_ORDER.forEach(function (k) { s.fantasy.smith.jobs[k] = { on: s.day, n: JOBS[k].bits ? Math.pow(2, JOBS[k].need) - 1 : JOBS[k].need, done: s.day }; }); return ok('Every job for the blacksmith is done.'); }
    // "wastes": everything it takes for the passage to be open, and Kreos standing at the far end of it. "wastes notes": all five notes too
    var db = /^wastes\s+(band|drum|tambourine|flute|horn|fiddle|door|tower|top|song)$/i.exec(String(text || '').trim()); if (db) { var tk = /tamb/i.test(db[1]) ? 'dustflats' : /flute/i.test(db[1]) ? 'stumpwood' : /horn/i.test(db[1]) ? 'threadbare' : /fiddle|door|tower|top|song/i.test(db[1]) ? 'darklake' : 'meadow'; var r0 = debugJump(s, 'wastes notes'); if (!r0.ok) return r0; var Rb = s.realm; Rb.beaten.wastesboss = Rb.beaten.wastesboss || 1; Rb.hushed = Rb.hushed || s.day; Rb.tower = Rb.tower || s.day; Rb.plan = Rb.plan || s.day; var had = Rb.band || {}; Rb.band = {}; [['meadow', [17, 172, 64]], ['dustflats', [51, 68, 128]], ['stumpwood', [32768, 8256, 1160, 260, 1]], ['threadbare', [4097, 0, 256, 68, 16]]].forEach(function (q) { if (BAND_READY.indexOf(q[0]) < BAND_READY.indexOf(tk)) Rb.band[q[0]] = had[q[0]] && had[q[0]].done ? had[q[0]] : { got: s.day, done: s.day, part: q[1] }; }); Rb.party = [0, 1, 2, 3, 4].filter(function (n) { return !inBand(Rb, n); }); Rb.door = 0; Rb.climb = 0; Rb.lute = null; if (/door|tower|top|song/i.test(db[1])) { Rb.band.darklake = { got: s.day, done: s.day, part: [528, 0, 2049, 0, 16640] }; Rb.party = []; if (!/door/i.test(db[1])) { Rb.door = s.day; Rb.climb = /top|song/i.test(db[1]) ? 5 : 0; Rb.song = 0; if (/song/i.test(db[1])) { Rb.lute = { name: 'Fennimore', day: s.day, down: s.day }; toPlace(s, 'wastes', { x: 94.5, y: 69.5 }); return ok('Homespun, where the whole band is waiting.'); } toPlace(s, 'tower', Rb.climb ? { x: 12.6, y: floorRow(5) + 11.4 } : mapOf(Rb, 'tower').start); return ok(Rb.climb ? 'Nearly at the top of the tower.' : 'Inside the tower, at the bottom of the stairs.'); } toPlace(s, 'wastes', { x: 160.5, y: 56.5 }); return ok('All five are playing, and the door is just ahead.'); } var Tb = mapOf(Rb, 'wastes').things.filter(function (q) { return q.id === 'clue_' + tk; })[0]; toPlace(s, 'wastes', { x: Tb.x + 0.5, y: Tb.y + 1.7 }); return ok(tk === 'meadow' ? 'All five knights, and the drum just ahead.' : 'The band is playing, and the ' + BAND[tk].tool + ' is just ahead.'); }
    var dw = /^wastes(\s+notes)?$/i.exec(String(text || '').trim()); if (dw) { var Rw = s.realm; if (!Rw || s.place !== 'village') return no('Start a dream first: this one only works in the Imagination Realm.'); if (Rw.foe) return no('Finish the battle first.'); [0, 1, 2, 3, 4].forEach(function (n) { Rw.beaten['k' + n + 'knight'] = Rw.beaten['k' + n + 'knight'] || 1; }); if (knightOrder(Rw).length !== (Rw.kfreed || []).length) Rw.kfreed = [0, 1, 2, 3, 4]; Rw.allHome = true; Rw.crossed = Rw.crossed || s.day; Rw.looked = Rw.looked || s.day; Rw.told = Rw.told || s.day;
      JOB_ORDER.forEach(function (k) { if (smithHelps(s) < WASTE.jobs) s.fantasy.smith.jobs[k] = { on: s.day, n: JOBS[k].bits ? Math.pow(2, JOBS[k].need) - 1 : JOBS[k].need, done: s.day }; }); if (!s.fantasy.kit.forged) { s.fantasy.kit.forged = s.day; s.fantasy.wear.armor = 'forged'; s.fantasy.smith.made = smithHelps(s); } Rw.waste = Rw.waste || s.day; Rw.kseed.wastes = Rw.kseed.wastes || 1 + Math.floor(Math.random() * 4294967294);
      if (dw[1]) WASTE_ORDER.forEach(function (k) { Rw.beaten['w_' + k] = Rw.beaten['w_' + k] || 1; Rw.notes[k] = Rw.notes[k] || s.day; }); var mw = mapOf(Rw, 'wastes'); toPlace(s, 'wastes', dw[1] ? { x: 160.5, y: 76.5 } : mw.start); return ok(dw[1] ? 'All five notes, at the edge of the storm.' : 'Into the wastelands.'); }
    // "knights home": all five Star Knights freed and back at the castle, to try the road to the tower
    if (/^knights\s+home$/i.test(String(text || '').trim())) { var Rk = s.realm; if (!Rk) return no('Kreos hasn’t been to the Imagination Realm yet.'); [0, 1, 2, 3, 4].forEach(function (n) { Rk.beaten['k' + n + 'knight'] = Rk.beaten['k' + n + 'knight'] || 1; }); Rk.kfreed = [0, 1, 2, 3, 4]; Rk.allHome = true; return ok('All five Star Knights are home at the castle, ready for the road to the tower.'); }
    // "reset knights": every knights' path as if Kreos had never been down ("reset knight 3": just the one under that star door, 1 to 5). Same maps
    var rk = String(text || '').trim().match(/^reset\s+(?:knights?|paths?|rootwork)(?:\s+([1-5]))?$/i);
    if (rk) { var R = s.realm, F = s.fantasy; if (!R) return no('Kreos hasn’t been to the Imagination Realm yet.'); var which = rk[1] ? [+rk[1] - 1] : /rootwork/i.test(text) ? [0] : [0, 1, 2, 3, 4];
      R.allHome = false; which.forEach(function (n) { var pk = 'k' + n, kid = PATH_KIT[n]; R.kfreed = (R.kfreed || []).filter(function (q) { return q !== n; }); Object.keys(R.beaten).forEach(function (k) { if (k.indexOf(pk) === 0) delete R.beaten[k]; }); delete R.opened[pk + 'prize']; delete F.kit[kid]; SLOTS.forEach(function (q) { if (F.wear[q] === kid) F.wear[q] = null; });
        if (R.foe && (R.foe.id || '').indexOf(pk) === 0) { R.foe = null; s.cave.foeHp = 0; } if (R.map === pk) { var st = mapOf(R, pk).start; R.x = st.x; R.y = st.y; } });
      return ok(which.length > 1 ? 'Every knights’ path is reset: the mini bosses and the masked knights are back, and the chests are shut again.' : 'The knights’ path under ' + VAULTS[which[0]].name + ' is reset: the mini bosses and the masked knight are back, and the chest is shut again.'); }
    if (/^dragon visit$/i.test(String(text || '').trim())) {   // keeps the realm just where it is, so his hint is the true one
      var kV = s.realm && JSON.stringify([s.realm.elf, s.realm.dwarf]); if (!s.realm || !s.realm.flew || !dragonLeft(s)) { var rV = s.place === 'village' ? ok('') : debugJump(s, 'realm'); if (!rV.ok) return rV; rV = debugJump(s, 'reunion'); if (!rV.ok) return rV; if (kV) { var pV = JSON.parse(kV); s.realm.elf = pV[0]; if (pV[1].in || pV[1].tale) s.realm.dwarf = pV[1]; } s.realm.lament = s.realm.lament || s.day; }
      if (s.place === 'village') A.wakeUp(s); s.realm.flew = s.day; s.garden.barn = s.garden.barn && s.garden.barn.done ? s.garden.barn : { start: 1, n: BARN.days, done: 1, lem: 0 }; s.place = 'garden'; s.time = 0.4; return ok(dragonName(s) + ' is home for a visit. Go into the barn, and talk to him.');
    }
    var g = debugGive(s, text); if (g) return g;
    var m = String(text || '').trim().toLowerCase().match(/^(?:day\s*)?(\d+)$/);
    return m ? jumpToDay(s, m[1]) : jumpToSeason(s, text);
  }
  function marketDay(s) { return dayOfYear(s) % 7 === 0; }   // every seventh day is market day: more shoppers
  function townOpen(s) { return !!s.milestones.living; }   // the market, the garage and the shops open once the pond is alive
  function homeOpen(s) { return townOpen(s) || !!s.milestones.residents; }   // his own house opens much sooner: the morning after the first fish settle in (1.89.1)
  function price(s, g) {
    var G = GOODS[g], sold = (s.market.sold[g] || 0);
    return Math.max(MARKET.floor, G.base + (marketDay(s) ? MARKET.marketDayBonus : 0) - Math.floor(sold / (G.every || MARKET.dropEvery)) * (G.drop || 1));
  }
  // ---- the grocery store and the gardens (issue: 1.16) ----
  // Once Kreos has sold enough at the market, a friend brings a tip: a grocery store is opening, and it wants local food. It opens
  // the next morning, sells seeds, and buys what Kreos grows in two gardens beside the house. Plants grow only on days they're
  // watered (or rained on): 2 a day, and 1 more each for water from a healthy pond (fish feed the plants) and for pond mud
  var GROCERY = { goal: 300, dropEvery: 4, orderDays: 21, bonus: 10, healthy: 65, frostWarn: 6 };
  var GARDENS = {
    veg: { name: 'Vegetable garden', coins: 30, materials: 4, text: 'Six raised beds for things to eat.' },
    flowers: { name: 'Flower garden', coins: 20, materials: 3, text: 'Six raised beds for flowers to sell in bunches. Bees and butterflies like them too.' }
  };
  // tender: the first freeze kills it (the others can take a light frost). real: how long the real plant takes
  // sow: the seasons it can be planted. need: how much growing it takes. gives: how many Kreos picks. unit: what one is called
  var CROPS = {
    peas: { kind: 'veg', name: 'Peas', unit: 'bag', units: 'bags', sow: ['spring'], need: 14, seed: 2, price: 5, gives: 2, real: '55 to 70 days' },
    lettuce: { kind: 'veg', name: 'Lettuce', unit: 'head', units: 'heads', sow: ['spring', 'fall'], need: 10, seed: 1, price: 4, gives: 2, real: '60 to 85 days' },
    carrots: { kind: 'veg', name: 'Carrots', unit: 'bunch', units: 'bunches', sow: ['spring', 'summer', 'fall'], need: 16, seed: 2, price: 6, gives: 2, real: 'about 70 days' },
    tomatoes: { kind: 'veg', name: 'Tomatoes', unit: 'basket', units: 'baskets', sow: ['summer'], need: 20, seed: 3, price: 7, gives: 3, tender: true, real: '65 to 80 days' },
    corn: { kind: 'veg', name: 'Sweet corn', unit: 'ear', units: 'ears', sow: ['summer'], need: 24, seed: 3, price: 5, gives: 5, tender: true, real: '70 to 100 days' },
    pumpkins: { kind: 'veg', name: 'Pumpkins', unit: 'pumpkin', units: 'pumpkins', sow: ['summer'], need: 70, seed: 6, price: 28, gives: 2, tender: true, real: '90 to 120 days', long: true },
    kale: { kind: 'veg', name: 'Kale', unit: 'bunch', units: 'bunches', sow: ['fall'], need: 14, seed: 2, price: 5, gives: 2, real: '55 to 75 days' },
    pansies: { kind: 'flowers', name: 'Pansies', unit: 'bunch', units: 'bunches', sow: ['spring', 'fall'], need: 12, seed: 2, price: 6, gives: 2, real: '8 to 13 weeks' },
    sweetpeas: { kind: 'flowers', name: 'Sweet peas', unit: 'bunch', units: 'bunches', sow: ['spring'], need: 16, seed: 2, price: 7, gives: 2, real: '74 to 90 days' },
    sunflowers: { kind: 'flowers', name: 'Sunflowers', unit: 'sunflower', units: 'sunflowers', sow: ['summer'], need: 24, seed: 3, price: 8, gives: 3, tender: true, real: '50 to 70 days' },
    zinnias: { kind: 'flowers', name: 'Zinnias', unit: 'bunch', units: 'bunches', sow: ['summer'], need: 16, seed: 2, price: 7, gives: 2, tender: true, real: '60 to 70 days' },
    mums: { kind: 'flowers', name: 'Mums', unit: 'bunch', units: 'bunches', sow: ['fall'], need: 18, seed: 3, price: 9, gives: 2, real: 'up to 16 weeks' },
    asters: { kind: 'flowers', name: 'Asters', unit: 'bunch', units: 'bunches', sow: ['fall'], need: 14, seed: 2, price: 7, gives: 2, real: '80 to 112 days' }
  }, CROP_ORDER = Object.keys(CROPS), GARDEN_ORDER = ['veg', 'flowers'];
  // the barn: a big thing to save up for. Slim and Kwaai put it up a little every dry day; days: how many it takes. Once it stands, the
  // rain it catches waters the beds by itself (plain rainwater: water from a healthy pond still makes plants grow faster)
  var BARN = { coins: 800, materials: 25, days: 12, steps: ['Slim and Kwaai are marking out the ground.', 'The posts are going up.', 'The roof beams are on.', 'The walls are going up.'] };
  // lemonade for the builders, once a day while they're working: they get two days' work done in one
  var LEMONADE = { coins: 3 };
  function barnWorking(s) { var b = s.garden.barn, wx = weather(s); return !!b && !b.done && !(wx && /^(rain|snow)$/.test(wx.id)); }
  function lemonadeToday(s) { var b = s.garden.barn; return !!b && !b.done && b.lem === s.day; }
  function barnStep(s) { var b = s.garden.barn; return !b ? -1 : b.done ? 4 : Math.min(3, Math.floor(b.n / BARN.days * 4)); }   // -1: not started, 0 to 3: being built, 4: finished
  function groceryOpen(s) { return !!s.grocery.open; }
  function cropsFor(s, kind) { var se = season(s).id; return CROP_ORDER.filter(function (k) { return (!kind || CROPS[k].kind === kind) && CROPS[k].sow.indexOf(se) >= 0; }); }
  function many(n, k) { var C = CROPS[k]; return n + ' ' + (n === 1 ? C.unit : C.units) + (/^(pumpkin|sunflower)$/.test(C.unit) ? '' : ' of ' + C.name.toLowerCase()); }
  function cropPrice(s, k) { var C = CROPS[k]; return Math.max(Math.ceil(C.price / 2), C.price + (marketDay(s) ? MARKET.marketDayBonus : 0) - Math.floor((s.garden.sold[k] || 0) / GROCERY.dropEvery)); }
  function pondFeeds(s) { return !!s.flags.filled && s.pond.welfare >= GROCERY.healthy; }   // water from a healthy pond is full of what plants need
  function bedGrowth(s, b) { return 2 + (pondFeeds(s) ? 1 : 0) + (b.c ? 1 : 0); }
  function bedReady(b) { return !!b && b.g >= CROPS[b.k].need; }
  function bedDays(s, b) { return bedReady(b) ? 0 : Math.ceil((CROPS[b.k].need - b.g) / bedGrowth(s, b)); }
  // market sales count toward the grocery store, until the tip. tipNow: is the friend ready to tell?
  function countSales(s, coins) { if (!s.grocery.tip) s.grocery.total = Math.min(1e7, s.grocery.total + coins); }
  function groceryTip(s, r) { if (r.ok && !s.grocery.tip && s.grocery.total >= GROCERY.goal) { s.grocery.tip = s.day; r.tip = true; log(s, 'Oulik says a grocery store is opening at the shopping center tomorrow, and it wants food grown right here.'); } return r; }
  function newOrder(s) {   // what the grocer would like: one thing from each garden Kreos has, that can still be grown this season
    var G = s.garden, se = season(s), end = (SEASONS[SEASONS.indexOf(se) + 1] || { start: YEAR + 1 }).start, r = seeded(Math.imul(s.day ^ 0x5bd1e995, 2654435761) >>> 0), items = {}; s.garden.order = null; if (se.id === 'winter' || end - dayOfYear(s) < 14) return null;
    GARDEN_ORDER.forEach(function (kind) { if (!G[kind]) return; var L = cropsFor(s, kind).filter(function (k) { return !CROPS[k].long; }); if (L.length) { var k = L[Math.floor(r() * L.length)]; items[k] = CROPS[k].gives * (2 + Math.floor(r() * 2)); } });
    if (!Object.keys(items).length) return null; return (G.order = { until: s.day + GROCERY.orderDays, items: items, got: {} });
  }
  function orderPays(o) { return Object.keys(o.items).reduce(function (a, k) { return a + Math.ceil(o.items[k] * CROPS[k].price * 1.5); }, 0) + GROCERY.bonus; }
  function gardenNight(s) {   // the day ends: watered plants grow, and frost ends the year. Says what's new, for the morning
    var G = s.garden, news = [], wx = weather(s), rain = !!(wx && wx.id === 'rain'), ripe = [], feeds = pondFeeds(s); if (s.grocery.tip && !s.grocery.open) { s.grocery.open = s.day + 1; news.push('The grocery store is open! It’s at the shopping center, next to the hardware store.'); }
    if (s.wheels.tip && !s.wheels.open) { s.wheels.open = s.day + 1; news.push('The bike and skate shop is open! It’s the purple one, at the end of the shopping center.'); }
    GARDEN_ORDER.forEach(function (kind) { if (G[kind]) G[kind].beds.forEach(function (b) { if (!b) return; var was = bedReady(b); if (b.w || rain) b.g += 2 + (feeds ? 1 : 0) + (b.c ? 1 : 0); else if (G.barn && G.barn.done) b.g += 2 + (b.c ? 1 : 0); b.w = false; if (!was && bedReady(b)) ripe.push(CROPS[b.k].name.toLowerCase()); }); });
    var br = G.barn; if (br && !br.done && !(wx && /^(rain|snow)$/.test(wx.id))) { var st0 = barnStep(s); br.n += br.lem === s.day ? 2 : 1; if (br.n >= BARN.days) { br.done = s.day + 1; news.push('The barn is finished! Its roof catches rain, and now the garden beds get watered every day.'); } else if (barnStep(s) !== st0) news.push('News from the barn: ' + BARN.steps[barnStep(s)].charAt(0).toLowerCase() + BARN.steps[barnStep(s)].slice(1)); }
    if (ripe.length) news.push('Ready to pick in the garden: ' + ripe.filter(function (x, i) { return ripe.indexOf(x) === i; }).join(', ') + '.'); G.sold = {}; return news;
  }
  // the first fall morning the thermometer reaches 32°F, as a day of the year (it moves a little from year to year)
  function frostDay(s) { var y0 = s.day - dayOfYear(s); for (var d = SEASONS[2].start; d < SEASONS[3].start; d++) if (airTemp(y0 + d) <= 32) return d; return SEASONS[3].start; }
  function gardenMorning(s) {   // after the day has turned: frost, warnings, and the grocer's order
    var G = s.garden, news = [], d = dayOfYear(s), planted = GARDEN_ORDER.some(function (k) { return G[k] && G[k].beds.some(function (b) { return b; }); });
    if (d === SEASONS[3].start && planted) { var n = 0; GARDEN_ORDER.forEach(function (k) { if (G[k]) G[k].beds = G[k].beds.map(function (b) { if (b) n++; return null; }); }); s.inv.mud += 1; news.push('The ground froze hard, and that ended the garden for the year. The old plants went on the compost (+1 mud). The beds rest until spring.'); }
    else if (planted && d === SEASONS[3].start - GROCERY.frostWarn) news.push('Winter is coming in ' + GROCERY.frostWarn + ' days. Pick what’s ripe in the garden before the ground freezes!');
    var fd = frostDay(s), soft = {}; if (planted && (d === fd || d === fd - GROCERY.frostWarn)) GARDEN_ORDER.forEach(function (k) { if (G[k]) G[k].beds.forEach(function (b, i) { if (b && CROPS[b.k].tender) { soft[CROPS[b.k].name.toLowerCase()] = 1; if (d === fd) G[k].beds[i] = null; } }); });
    soft = Object.keys(soft); if (soft.length && d === fd) { s.inv.mud += 1; news.push('The first freeze came last night. It killed the tender plants (' + soft.join(', ') + '), and they went on the compost (+1 mud). Plants like kale and carrots can take a light frost.'); }
    else if (soft.length) news.push('The first freeze is coming in ' + GROCERY.frostWarn + ' days, and it will kill the ' + soft.join(' and ') + '. Pick what’s ripe before then!');
    if (G.order && s.day > G.order.until) { news.push('The grocer’s order ran out. There will be a new one.'); G.order = null; }
    if (groceryOpen(s) && !G.order && (d % 7 === 1 || d === 1) && (G.veg || G.flowers)) { if (newOrder(s)) news.push('The grocer has a new order for Kreos’s garden.'); }
    return news;
  }
  // ---- places: Kreos is at one place at a time and walks between them on the map ----
  var PLACES = {
    pond: { name: 'the pond', title: 'Kreos’s Pond' },
    home: { name: 'home', title: 'Kreos’s House' },
    garage: { name: 'the garage', title: 'Kreos’s Garage' },
    market: { name: 'the market', title: 'The Market' },
    forest: { name: 'the woods', title: 'The Woods' },   // through the back gate of the pond, north of it; open from the first day
    cave: { name: 'the cave', title: 'The Cave' },   // in the woods; on the map once Kreos has found it
    village: { name: 'the Imagination Realm', title: 'The Imagination Realm' },   // only in the egg's dream
    garden: { name: 'the garden', title: 'Kreos’s Garden' },   // beside the house, once the grocery store is open
    camp: { name: 'the campground', title: 'The Campground' },   // by bus, and a mile on foot, once Rustig has brought the trail map
    city: { name: 'the city', title: 'The City' },   // by bus, from the shops, once there's a stop
    shops: { name: 'the shopping center', title: 'The Shopping Center' }   // beside the market: the hardware store
  };
  // ---- the cave in the woods: a small pretend dungeon (issues #60, #61) ----
  // Kreos goes in with a stick and plays a warrior or a magician. The rooms are laid out at random once per
  // farm (from s.cave.seed) and then stay the same. Deeper rooms are dark: a lantern or a flashlight from the
  // hardware store lets Kreos in. A lantern lights the whole room, so nothing jumps out of the dark; a
  // flashlight's beam reaches farther, so Kreos can see what's in the rooms next door. All the creatures are
  // made up (bedazzled cardboard), and one day they'll be cards too.
  // coins: the chest's treasure, in fantasy coins. back: days until a beaten creature settles back into its room
  var CAVE = { cols: 5, rows: 4, rooms: 10, darkFrom: 3, hp: 6, coins: 40, back: 3 };
  // fc: fantasy coins it drops; piece: the creature piece it leaves behind (pieces: how many); pal: the companion
  // Kreos can build from its pieces (power: how hard it hits when summoned)
  var CREATURES = {
    sprite: { name: 'Glitter Sprite', hp: 3, xp: 4, hit: 1, weak: 'warrior', fc: 3, piece: 'sprite wing', pl: 'sprite wings', text: 'a tiny cardboard sprite with foil wings, fizzing with glitter', pal: { name: 'Fizz', power: 2 } },
    slime: { name: 'Gem Slime', hp: 4, xp: 5, hit: 1, weak: 'magician', fc: 4, piece: 'blob of gem goo', pl: 'blobs of gem goo', text: 'a wobbly blob of glue and sequins with a gem stuck in its middle', pal: { name: 'Blobby', power: 2 } },
    gargoyle: { name: 'Cardboard Gargoyle', hp: 5, xp: 7, hit: 2, weak: 'magician', fc: 6, piece: 'gargoyle horn', pl: 'gargoyle horns', text: 'a stony-looking cardboard gargoyle with rhinestone eyes', pal: { name: 'Rocky', power: 3 } },
    golem: { name: 'Moss Golem', hp: 5, xp: 7, hit: 2, weak: 'warrior', fc: 6, piece: 'chunk of golem moss', pl: 'chunks of golem moss', text: 'a lumpy golem of moss and egg cartons, studded with glass beads', pal: { name: 'Mossy', power: 3 } },
    wyrm: { name: 'Crystal Wyrm', hp: 15, xp: 20, hit: 2, boss: true, fc: 15, pieces: 2, piece: 'wyrm scale', pl: 'wyrm scales', text: 'a long, curling wyrm of cut-out scales, every one a sparkling jewel', pal: { name: 'Twinkle', power: 4 } }
  };
  // the realm's own creatures: painted cardboard, decorated with what's in the Super Cool Kit (colored paper, paper
  // straws, pipe cleaners, googly eyes, tape)
  var RC = {
    puff: { name: 'Pipe Puff', hp: 4, xp: 5, hit: 1, weak: 'warrior', fc: 4, piece: 'fuzzy pipe cleaner', pl: 'fuzzy pipe cleaners', text: 'a round, bouncy puffball painted sunny yellow, bristling with pipe cleaners', pal: { name: 'Puff', power: 2 } },
    stalker: { name: 'Straw Stalker', hp: 6, xp: 7, hit: 1, weak: 'warrior', fc: 5, piece: 'striped straw', pl: 'striped straws', text: 'a tall, thin bug on striped paper-straw legs, painted leaf green', pal: { name: 'Stilts', power: 3 } },
    toad: { name: 'Paper Gulper', hp: 7, xp: 8, hit: 1, weak: 'magician', fc: 6, piece: 'curl of paper tongue', pl: 'curls of paper tongue', text: 'a wide, squishy gulper with painted spots and a long, rolled-up paper tongue', pal: { name: 'Ribbit', power: 3 } },
    cactus: { name: 'Prickly Cutout', hp: 7, xp: 9, hit: 2, weak: 'magician', fc: 7, piece: 'prickle', pl: 'prickles', text: 'a grumpy painted cactus with pipe-cleaner prickles and a paper flower', pal: { name: 'Spike', power: 3 } },
    yeti: { name: 'Shredded Yeti', hp: 9, xp: 12, hit: 2, weak: 'warrior', fc: 9, piece: 'tuft of paper fur', pl: 'tufts of paper fur', text: 'a big, shaggy yeti with fur of torn white paper', pal: { name: 'Fluff', power: 4 } },
    // the Dry River (1.93): whoever stayed behind when the water left
    pebbleback: { name: 'Pebbleback', hp: 11, xp: 14, hit: 1, weak: 'magician', trek: 'dryriver', fc: 12, piece: 'smooth pebble', pl: 'smooth pebbles', text: 'a slow old turtle with half of the riverbed glued to its back', pal: { name: 'Skipper', power: 5 } },
    bottlecray: { name: 'Bottle-Cap Crayfish', hp: 8, xp: 12, hit: 1, weak: 'warrior', trek: 'dryriver', fc: 11, piece: 'bottle cap', pl: 'bottle caps', text: 'a crayfish in armor made of bottle caps. It’s cross because its puddle dried up', pal: { name: 'Fizz', power: 4 } },
    driftsnap: { name: 'Driftwood Snapper', hp: 9, xp: 14, hit: 2, weak: 'magician', trek: 'dryriver', fc: 13, piece: 'bit of driftwood', pl: 'bits of driftwood', text: 'a long log with a great many teeth. It’s been waiting for the river to come back and float it somewhere', pal: { name: 'Timber', power: 5 } },
    tumblethorn: { name: 'Tumblethorn', hp: 8, xp: 13, hit: 2, weak: 'warrior', trek: 'dryriver', fc: 12, piece: 'paper thorn', pl: 'paper thorns', text: 'a ball of thorns that rolls wherever the wind wants, and is very embarrassed about it', pal: { name: 'Prickles', power: 5 } },
    mudwhisker: { name: 'Old Mudwhisker', hp: 26, xp: 60, hit: 1, boss: true, weak: 'warrior', trek: 'dryriver', pieces: 2, fc: 60, piece: 'long whisker', pl: 'long whiskers', text: 'an enormous catfish in a coat of dried mud. He has been guarding the very last puddle for a hundred years', pal: { name: 'Whiskers', power: 8 } },
    // the elf town (1.92): soft, damp things that come along with the rot. They stand in for it. The beetles and the elves are nobody's enemy
    rotling: { name: 'Crumbly Rotling', hp: 7, xp: 9, hit: 1, weak: 'magician', trek: 'elftown', fc: 7, piece: 'soggy crumb', pl: 'soggy crumbs', text: 'a small heap of wet brown cardboard that used to be part of a tree', pal: { name: 'Crumb', power: 3 } },
    spongecap: { name: 'Spongy Shelfcap', hp: 9, xp: 12, hit: 2, weak: 'warrior', trek: 'elftown', fc: 9, piece: 'corner of sponge', pl: 'corners of sponge', text: 'a stack of kitchen sponges that grows sideways, like the shelves on an old tree', pal: { name: 'Shelfie', power: 4 } },
    // the Rotten Realm (1.99): the Stink, in small pieces. All it wants is a good breath
    blupper: { name: 'Sour Blupper', hp: 11, xp: 15, hit: 1, weak: 'magician', trek: 'rotdeep', fc: 13, piece: 'blob of slime', pl: 'blobs of slime', text: 'a wobbly blob of old salad that got squashed, and can’t get its breath', pal: { name: 'Pickle', power: 5 } },
    sourpuff: { name: 'Sourpuff', hp: 9, xp: 15, hit: 2, weak: 'warrior', trek: 'rotdeep', fc: 12, piece: 'popped bubble', pl: 'popped bubbles', text: 'a bubble of bad smell with a very sour face. It would like to go outside', pal: { name: 'Burp', power: 5 } },
    bat: { name: 'Fold-wing Flapper', hp: 6, xp: 8, hit: 1, weak: 'magician', fc: 6, piece: 'folded wing', pl: 'folded wings', text: 'a swooping flapper with accordion-folded purple paper wings', pal: { name: 'Flap', power: 3 } },
    spider: { name: 'Straw Scuttler', hp: 8, xp: 11, hit: 2, weak: 'warrior', fc: 8, piece: 'bendy leg', pl: 'bendy legs', text: 'a scuttling thing with eight bendy straw legs and far too many eyes', pal: { name: 'Bendy', power: 4 } },
    ghost: { name: 'Googly Ghost', hp: 8, xp: 11, hit: 2, weak: 'magician', fc: 8, piece: 'googly eye', pl: 'googly eyes', text: 'a pale cut-out ghost covered in googly eyes, all looking at Kreos', pal: { name: 'Peek', power: 4 } },
    knight: { name: 'Tape Knight', hp: 12, xp: 16, hit: 2, weak: 'warrior', fc: 11, piece: 'strip of armor tape', pl: 'strips of armor tape', text: 'a stout knight in painted box armor, held together with shiny tape', pal: { name: 'Sir Sticky', power: 5 } },
    dragon: { name: 'Grand Cardboard Dragon', hp: 34, xp: 70, hit: 3, boss: true, fc: 40, pieces: 3, piece: 'dragon scale', pl: 'dragon scales', text: 'a towering dragon, painted red and gold, with a straw mane and paper flames', pal: { name: 'Ember', power: 7 } },
    // and behind the star doors, three for each dungeon: two to meet on the way, and its boss
    sprout: { name: 'Paper Sprout', hp: 9, xp: 14, hit: 2, weak: 'magician', fc: 9, piece: 'green paper leaf', pl: 'green paper leaves', text: 'a snappy green bud, all curled paper leaves and one stubborn root', pal: { name: 'Bud', power: 4 } },
    tangler: { name: 'Vine Tangler', hp: 11, xp: 15, hit: 2, weak: 'warrior', fc: 10, piece: 'curly vine', pl: 'curly vines', text: 'a knot of pipe-cleaner vines that never sits still', pal: { name: 'Knots', power: 4 } },
    trunk: { name: 'Old Grumbletrunk', hp: 30, xp: 60, hit: 3, boss: true, pieces: 3, fc: 35, piece: 'bark button', pl: 'bark buttons', text: 'an enormous stump with a grumpy painted face, straw branches and a crown of paper leaves', pal: { name: 'Stumpy', power: 7 } },
    wrapling: { name: 'Wrapling', hp: 11, xp: 15, hit: 2, weak: 'warrior', fc: 10, piece: 'strip of wrapping', pl: 'strips of wrapping', text: 'a shuffling bundle wound up in paper strips, with two bright eyes peeking out', pal: { name: 'Ravel', power: 4 } },
    drifter: { name: 'Dune Drifter', hp: 10, xp: 15, hit: 2, weak: 'magician', fc: 10, piece: 'sandy corner', pl: 'sandy corners', text: 'a floating paper pyramid with a single googly eye', pal: { name: 'Pointy', power: 4 } },
    crinkle: { name: 'The Great Crinkle', hp: 32, xp: 60, hit: 3, boss: true, pieces: 3, fc: 35, piece: 'golden stripe', pl: 'golden stripes', text: 'the biggest wrapped-up thing in the desert, in a headdress of gold and blue straws', pal: { name: 'Crinkly', power: 7 } },
    imp: { name: 'Icicle Imp', hp: 10, xp: 15, hit: 2, weak: 'warrior', fc: 10, piece: 'chilly point', pl: 'chilly points', text: 'a pointy blue imp with frozen straw horns and a wicked grin', pal: { name: 'Nip', power: 4 } },
    spinner: { name: 'Snowflake Spinner', hp: 11, xp: 16, hit: 2, weak: 'magician', fc: 10, piece: 'snowy arm', pl: 'snowy arms', text: 'a whirling six-armed flake of white pipe cleaners', pal: { name: 'Twirl', power: 5 } },
    flurry: { name: 'Big Flurry', hp: 34, xp: 60, hit: 3, boss: true, pieces: 3, fc: 35, piece: 'frosty crown straw', pl: 'frosty crown straws', text: 'a towering snow giant, three painted circles high, under a crown of icicle straws', pal: { name: 'Flurry', power: 7 } },
    bubbler: { name: 'Soggy Bubbler', hp: 11, xp: 15, hit: 2, weak: 'magician', fc: 10, piece: 'blue bubble', pl: 'blue bubbles', text: 'a wobbly stack of painted bubbles that blub when they bump', pal: { name: 'Blub', power: 4 } },
    rustler: { name: 'Reed Rustler', hp: 12, xp: 16, hit: 2, weak: 'warrior', fc: 11, piece: 'bent reed', pl: 'bent reeds', text: 'a bundle of green straws, tied in the middle, that rustles up behind you', pal: { name: 'Reedy', power: 5 } },
    snapper: { name: 'Gloopsnapper', hp: 36, xp: 60, hit: 3, boss: true, pieces: 3, fc: 35, piece: 'paper tooth', pl: 'paper teeth', text: 'a mountain of painted marsh goo that is mostly mouth, with eyes up on stalks', pal: { name: 'Gloop', power: 8 } },
    roller: { name: 'Pebble Roller', hp: 12, xp: 16, hit: 2, weak: 'magician', fc: 11, piece: 'round pebble', pl: 'round pebbles', text: 'a heavy cardboard wheel, painted like stone, that only knows how to go downhill', pal: { name: 'Rolly', power: 5 } },
    whirligig: { name: 'Whirligig', hp: 11, xp: 16, hit: 2, weak: 'warrior', fc: 11, piece: 'pinwheel blade', pl: 'pinwheel blades', text: 'a paper pinwheel hopping about on a single striped straw', pal: { name: 'Whizz', power: 5 } },
    rumble: { name: 'Rumblestack', hp: 38, xp: 60, hit: 3, boss: true, pieces: 3, fc: 40, piece: 'rumbling box', pl: 'rumbling boxes', text: 'a tower of painted boxes, each with its own cross face, held together with tape', pal: { name: 'Boxy', power: 8 } }
  };
  // the tough ones: few, and only once Kreos is strong (see realmFoes). One for each land and its star dungeon, two for the cave
  var TOUGH = {
    stormkite: { name: 'Stormkite', hp: 18, xp: 28, hit: 3, weak: 'magician', fc: 18, tough: true, pieces: 1, piece: 'bolt of pipe cleaner', pl: 'bolts of pipe cleaner', text: 'a big, fierce kite with a lightning tail, crackling over the plains', pal: { name: 'Zippy', power: 6 } },
    brute: { name: 'Bramble Brute', hp: 22, xp: 30, hit: 3, weak: 'warrior', fc: 20, tough: true, pieces: 1, piece: 'giant thorn', pl: 'giant thorns', text: 'a hulking hedge with fists, bristling with pipe-cleaner thorns', pal: { name: 'Thornton', power: 6 } },
    whirl: { name: 'Sandwhirl', hp: 19, xp: 29, hit: 3, weak: 'magician', fc: 19, tough: true, pieces: 1, piece: 'ring of sand', pl: 'rings of sand', text: 'a twisting tower of sand-painted paper rings with an angry stare', pal: { name: 'Swirly', power: 6 } },
    ogre: { name: 'Glacier Ogre', hp: 24, xp: 32, hit: 3, weak: 'warrior', fc: 22, tough: true, pieces: 1, piece: 'icy tusk', pl: 'icy tusks', text: 'a huge blue ogre with frozen straw tusks and a club of ice', pal: { name: 'Chilly', power: 7 } },
    lurker: { name: 'Mire Lurker', hp: 21, xp: 30, hit: 3, weak: 'magician', fc: 20, tough: true, pieces: 1, piece: 'hood scrap', pl: 'hood scraps', text: 'a tall, hooded something that carries a lantern through the marsh fog', pal: { name: 'Misty', power: 6 } },
    cragjaw: { name: 'Cragjaw', hp: 24, xp: 32, hit: 3, weak: 'warrior', fc: 22, tough: true, pieces: 1, piece: 'stone tooth', pl: 'stone teeth', text: 'a boulder that is mostly jaw, with a very bad temper', pal: { name: 'Chomps', power: 7 } },
    shade: { name: 'Midnight Fold', hp: 20, xp: 30, hit: 3, weak: 'magician', fc: 20, tough: true, pieces: 1, piece: 'midnight fold', pl: 'midnight folds', text: 'a shape folded out of jet-black paper, with far too many eyes', pal: { name: 'Shady', power: 6 } },
    gilded: { name: 'Gilded Guard', hp: 25, xp: 34, hit: 3, weak: 'warrior', fc: 24, tough: true, pieces: 1, piece: 'gold star', pl: 'gold stars', text: 'a knight in box armor painted gold, who has never let anyone past', pal: { name: 'Goldie', power: 7 } },
    thrall: { name: 'Masked Knight', hp: 64, xp: 120, hit: 4, boss: true, weak: 'magician', pieces: 3, fc: 45, piece: 'piece of the cracked mask', pl: 'pieces of the cracked mask', text: 'a knight in dark box armor with a glowing mask, moved by strings that lead somewhere far away', pal: { name: 'Sir Steady', power: 8 } },
    // the mini bosses of the Rootwork's knights' path: found nowhere else, each guarding one room
    thornhound: { name: 'Thornback Hound', hp: 26, xp: 34, hit: 3, weak: 'warrior', fc: 22, tough: true, path: 'k0', pieces: 1, piece: 'thorny ear', pl: 'thorny ears', text: 'a long, low hound of folded brown card with a ridge of pipe-cleaner thorns down its back', pal: { name: 'Bristle', power: 6 } },
    lanternmoth: { name: 'Lantern Moth', hp: 22, xp: 34, hit: 3, weak: 'magician', fc: 22, tough: true, path: 'k0', pieces: 1, piece: 'glowing wing scale', pl: 'glowing wing scales', text: 'a moth as big as a door, with a paper-lantern body that glows in the dark', pal: { name: 'Flicker', power: 6 } },
    squire: { name: 'Masked Squire', hp: 28, xp: 36, hit: 3, weak: 'magician', fc: 24, tough: true, path: 'k0', pieces: 1, piece: 'little mask', pl: 'little masks', text: 'a squire in a cardboard tabard and a small glowing mask, jerked about by strings', pal: { name: 'Pip', power: 6 } },
    mossback: { name: 'Mossback Snapper', hp: 32, xp: 36, hit: 3, weak: 'warrior', fc: 24, tough: true, path: 'k0', pieces: 1, piece: 'mossy shell cup', pl: 'mossy shell cups', text: 'a snapping turtle with an egg-carton shell, all grown over with felt moss', pal: { name: 'Shelly', power: 6 } },
    hollowstag: { name: 'Hollow Stag', hp: 34, xp: 44, hit: 4, weak: 'magician', fc: 28, tough: true, path: 'k0', pieces: 1, piece: 'twig antler', pl: 'twig antlers', text: 'a great stag of rolled card and twigs, hollow inside, with two lights for eyes. It guards the way to the knight', pal: { name: 'Antlers', power: 7 } },
    // under the Crinkled Tomb
    scarab: { name: 'Brass Scarab', hp: 30, xp: 36, hit: 3, weak: 'warrior', fc: 24, tough: true, path: 'k1', pieces: 1, piece: 'brass wing case', pl: 'brass wing cases', text: 'a beetle the size of a cart, with a shell of gold-painted card that shines in the dark', pal: { name: 'Bolt', power: 6 } },
    jackal: { name: 'Dune Jackal', hp: 24, xp: 34, hit: 3, weak: 'warrior', fc: 22, tough: true, path: 'k1', pieces: 1, piece: 'pointy paper ear', pl: 'pointy paper ears', text: 'a lean jackal folded from sand-colored card, with tall ears and a long snout', pal: { name: 'Dash', power: 6 } },
    cobra: { name: 'Paper Cobra', hp: 24, xp: 36, hit: 3, weak: 'magician', fc: 24, tough: true, path: 'k1', pieces: 1, piece: 'striped hood scrap', pl: 'striped hood scraps', text: 'a tall cobra of rolled paper with a wide striped hood', pal: { name: 'Hiss', power: 6 } },
    sphinxcat: { name: 'Sphinx Cat', hp: 28, xp: 36, hit: 3, weak: 'magician', fc: 24, tough: true, path: 'k1', pieces: 1, piece: 'gold whisker', pl: 'gold whiskers', text: 'a great cardboard cat in a striped headdress, who asks no riddles and just pounces', pal: { name: 'Riddle', power: 6 } },
    obelisk: { name: 'Walking Obelisk', hp: 38, xp: 44, hit: 4, weak: 'magician', fc: 28, tough: true, path: 'k1', pieces: 1, piece: 'carved stone chip', pl: 'carved stone chips', text: 'a tall stone pillar on stumpy legs, with one painted eye. It guards the way to the knight', pal: { name: 'Pillar', power: 7 } },
    // under the Frostfold Halls
    frostwolf: { name: 'Frost Howler', hp: 28, xp: 36, hit: 3, weak: 'warrior', fc: 24, tough: true, path: 'k2', pieces: 1, piece: 'frosty tail tuft', pl: 'frosty tail tufts', text: 'a howling hound of white card and cotton fluff, with icicle teeth', pal: { name: 'Frosty', power: 6 } },
    iciclebat: { name: 'Icicle Flapper', hp: 22, xp: 34, hit: 3, weak: 'magician', fc: 22, tough: true, path: 'k2', pieces: 1, piece: 'crystal wing tip', pl: 'crystal wing tips', text: 'a big blue flapper with leathery paper wings, icicles hanging from them', pal: { name: 'Chill', power: 6 } },
    snowowl: { name: 'Snow Owl', hp: 26, xp: 36, hit: 3, weak: 'magician', fc: 24, tough: true, path: 'k2', pieces: 1, piece: 'snowy feather', pl: 'snowy feathers', text: 'a round owl of paper feathers, with huge yellow eyes that never blink', pal: { name: 'Hoot', power: 6 } },
    mammoth: { name: 'Snowdrift Mammoth', hp: 34, xp: 36, hit: 3, weak: 'warrior', fc: 24, tough: true, path: 'k2', pieces: 1, piece: 'curly tusk', pl: 'curly tusks', text: 'a woolly mammoth of shaggy blue-white paper, with curling cardboard tusks', pal: { name: 'Tusker', power: 6 } },
    glacierram: { name: 'Glacier Ram', hp: 38, xp: 44, hit: 4, weak: 'magician', fc: 28, tough: true, path: 'k2', pieces: 1, piece: 'ice horn curl', pl: 'ice horn curls', text: 'a great ram with curled horns of clear ice. It guards the way to the knight', pal: { name: 'Curly', power: 7 } },
    // under the Sunken Sogworks
    bogfrog: { name: 'Bog Frog', hp: 28, xp: 36, hit: 3, weak: 'warrior', fc: 24, tough: true, path: 'k3', pieces: 1, piece: 'sticky toe pad', pl: 'sticky toe pads', text: 'a frog as wide as a table, green felt with yellow spots and a very long tongue', pal: { name: 'Ribbit', power: 6 } },
    mireeel: { name: 'Mire Eel', hp: 24, xp: 34, hit: 3, weak: 'magician', fc: 22, tough: true, path: 'k3', pieces: 1, piece: 'shiny eel fin', pl: 'shiny eel fins', text: 'a long eel of shiny ribbon that rises out of the muck in loops', pal: { name: 'Wriggle', power: 6 } },
    heron: { name: 'Reed Heron', hp: 24, xp: 36, hit: 3, weak: 'warrior', fc: 24, tough: true, path: 'k3', pieces: 1, piece: 'reed feather', pl: 'reed feathers', text: 'a tall grey heron on drinking-straw legs, with a beak like a spear', pal: { name: 'Stilts', power: 6 } },
    lilycroc: { name: 'Lily Croc', hp: 32, xp: 36, hit: 3, weak: 'warrior', fc: 24, tough: true, path: 'k3', pieces: 1, piece: 'lily pad scale', pl: 'lily pad scales', text: 'a crocodile with lily pads growing all down its back', pal: { name: 'Snappy', power: 6 } },
    bogwisp: { name: 'Great Bog Wisp', hp: 34, xp: 44, hit: 4, weak: 'magician', fc: 28, tough: true, path: 'k3', pieces: 1, piece: 'wisp glow', pl: 'wisp glows', text: 'a huge floating light of green tissue paper, with a smile that flickers. It guards the way to the knight', pal: { name: 'Glimmer', power: 7 } },
    // under the Hollow Hill
    mole: { name: 'Digger Mole', hp: 30, xp: 36, hit: 3, weak: 'warrior', fc: 24, tough: true, path: 'k4', pieces: 1, piece: 'digging claw', pl: 'digging claws', text: 'a big mole with shovel paws and little round glasses', pal: { name: 'Digby', power: 6 } },
    badger: { name: 'Badger Bruiser', hp: 32, xp: 36, hit: 3, weak: 'warrior', fc: 24, tough: true, path: 'k4', pieces: 1, piece: 'striped fur patch', pl: 'striped fur patches', text: 'a stocky badger with a white stripe and boxing-glove paws', pal: { name: 'Stripe', power: 6 } },
    goldbeetle: { name: 'Gold Bug', hp: 24, xp: 36, hit: 3, weak: 'magician', fc: 26, tough: true, path: 'k4', pieces: 1, piece: 'gold shell flake', pl: 'gold shell flakes', text: 'a round beetle that is all gold, with gem spots on its back', pal: { name: 'Nugget', power: 6 } },
    rockhare: { name: 'Boulder Hare', hp: 26, xp: 34, hit: 3, weak: 'magician', fc: 22, tough: true, path: 'k4', pieces: 1, piece: 'pebble tail', pl: 'pebble tails', text: 'a hare with a body like a round grey rock and very strong back legs', pal: { name: 'Hop', power: 6 } },
    cairn: { name: 'Cairn Golem', hp: 40, xp: 44, hit: 4, weak: 'magician', fc: 28, tough: true, path: 'k4', pieces: 1, piece: 'stacking stone', pl: 'stacking stones', text: 'a golem of piled-up stones with moss for eyebrows. It guards the way to the knight', pal: { name: 'Stacks', power: 7 } },
    // the road to the tower: over the mountain (the High Pass) and under it (the Deep Road and the dwarven kingdom)
    cliffgoat: { name: 'Cliff Goat', hp: 30, xp: 40, hit: 3, weak: 'warrior', fc: 26, tough: true, trek: 'heights', pieces: 1, piece: 'curly goat horn', pl: 'curly goat horns', text: 'a shaggy goat that leaps from ledge to ledge and charges head first', pal: { name: 'Billy', power: 7 } },
    galehawk: { name: 'Gale Hawk', hp: 26, xp: 40, hit: 4, weak: 'magician', fc: 26, tough: true, trek: 'heights', pieces: 1, piece: 'storm feather', pl: 'storm feathers', text: 'a hawk that rides the mountain wind and dives out of the sun', pal: { name: 'Gusty', power: 7 } },
    snowsprite: { name: 'Snow Sprite', hp: 24, xp: 40, hit: 3, weak: 'warrior', fc: 26, tough: true, trek: 'heights', pieces: 1, piece: 'snowflake star', pl: 'snowflake stars', text: 'a little whirl of paper snowflakes with a cheeky face, throwing snowballs', pal: { name: 'Flurry', power: 7 } },
    rockslide: { name: 'Rockslide Rumbler', hp: 36, xp: 44, hit: 4, weak: 'magician', fc: 28, tough: true, trek: 'heights', pieces: 1, piece: 'rumbling pebble', pl: 'rumbling pebbles', text: 'a heap of tumbling rocks that rolls downhill on purpose', pal: { name: 'Tumble', power: 7 } },
    glowworm: { name: 'Glowworm', hp: 26, xp: 40, hit: 3, weak: 'warrior', fc: 26, tough: true, trek: 'deeps', pieces: 1, piece: 'glowing segment', pl: 'glowing segments', text: 'a fat, friendly-looking worm with a glowing tail, which is not friendly at all', pal: { name: 'Glimmy', power: 7 } },
    rockgnawer: { name: 'Rock Gnawer', hp: 30, xp: 40, hit: 4, weak: 'warrior', fc: 26, tough: true, trek: 'deeps', pieces: 1, piece: 'stone tooth', pl: 'stone teeth', text: 'a round critter with huge front teeth that chews tunnels through rock', pal: { name: 'Chomper', power: 7 } },
    dripling: { name: 'Dripling', hp: 24, xp: 40, hit: 3, weak: 'magician', fc: 26, tough: true, trek: 'deeps', pieces: 1, piece: 'cave drop', pl: 'cave drops', text: 'a blob of cave water that drips from the ceiling and splashes everything', pal: { name: 'Drippy', power: 7 } },
    stonesentinel: { name: 'Stone Sentinel', hp: 40, xp: 48, hit: 4, weak: 'magician', fc: 30, tough: true, trek: 'deeps', pieces: 1, piece: 'carved rune stone', pl: 'carved rune stones', text: 'a dwarf-made guard of carved stone, still keeping watch after all these years', pal: { name: 'Sentry', power: 8 } },
    forgeimp: { name: 'Forge Imp', hp: 28, xp: 44, hit: 4, weak: 'warrior', fc: 28, tough: true, trek: 'deeps', pieces: 1, piece: 'warm ember', pl: 'warm embers', text: 'a hot little spark of a creature that lives in the dwarven forges', pal: { name: 'Sparky', power: 8 } },
    runeflitter: { name: 'Rune Flitter', hp: 24, xp: 44, hit: 4, weak: 'warrior', fc: 28, tough: true, trek: 'deeps', pieces: 1, piece: 'glowing rune', pl: 'glowing runes', text: 'a flapping scrap of dwarven writing that came alive and flies about the halls', pal: { name: 'Scribble', power: 8 } },
    // the Deep Mines, under the throne hall (1.46): things that woke up when the dwarves dug too far
    sootmoth: { name: 'Soot Moth', hp: 30, xp: 52, hit: 4, weak: 'warrior', fc: 32, tough: true, trek: 'deepmine', pieces: 1, piece: 'sooty wing', pl: 'sooty wings', text: 'a big black paper moth that flaps around torches and drops soot on everybody', pal: { name: 'Smutch', power: 9 } },
    coalcrab: { name: 'Coal Crab', hp: 40, xp: 54, hit: 4, weak: 'magician', fc: 33, tough: true, trek: 'deepmine', pieces: 1, piece: 'coal claw', pl: 'coal claws', text: 'a crab with a lump of coal for a shell. It glows red underneath when it’s cross', pal: { name: 'Clinker', power: 9 } },
    lavasnail: { name: 'Lava Snail', hp: 38, xp: 54, hit: 4, weak: 'magician', fc: 33, tough: true, trek: 'deepmine', pieces: 1, piece: 'warm shell curl', pl: 'warm shell curls', text: 'a snail with a shell like a small volcano. It’s very slow and very hot', pal: { name: 'Toasty', power: 9 } },
    cinderhound: { name: 'Cinder Hound', hp: 36, xp: 56, hit: 5, weak: 'warrior', fc: 34, tough: true, trek: 'deepmine', pieces: 1, piece: 'smoldering tail tuft', pl: 'smoldering tail tufts', text: 'a long black dog with sparks for a mane, and footprints that smoke', pal: { name: 'Scorch', power: 9 } },
    smokeling: { name: 'Smokeling', hp: 32, xp: 56, hit: 5, weak: 'magician', fc: 34, tough: true, trek: 'deepmine', pieces: 1, piece: 'curl of smoke', pl: 'curls of smoke', text: 'a puff of smoke with a rude face, who slips through the cracks in the rock', pal: { name: 'Wisper', power: 9 } },
    slaggolem: { name: 'Slag Golem', hp: 28, xp: 64, hit: 5, weak: 'warrior', fc: 40, tough: true, trek: 'deepmine', pieces: 1, piece: 'lump of slag', pl: 'lumps of slag', text: 'a giant of black glass and hot cracks. Emberjaw set one to guard each of the miners', pal: { name: 'Clunk', power: 10 } },
    emberjaw: { name: 'Emberjaw', hp: 130, xp: 400, hit: 6, boss: true, weak: 'magician', trek: 'deepmine', pieces: 3, fc: 160, piece: 'ever-warm ember', pl: 'ever-warm embers', text: 'the fire monster at the bottom of the mountain, all furnace and teeth. It eats light, and it’s always hungry', pal: { name: 'Cozy', power: 13 } },
    // the wastelands: gray, quiet and worn thin. region: where each one lives
    wiltling: { name: 'Wiltling', hp: 32, xp: 48, hit: 4, weak: 'magician', fc: 30, tough: true, trek: 'wastes', region: 1, pieces: 1, piece: 'gray petal', pl: 'gray petals', text: 'a drooping paper flower with no color left, and no patience either', pal: { name: 'Petal', power: 8 } },
    dustbunny: { name: 'Dust Bunny', hp: 28, xp: 48, hit: 4, weak: 'warrior', fc: 30, tough: true, trek: 'wastes', region: 1, pieces: 1, piece: 'tuft of fluff', pl: 'tufts of fluff', text: 'a big gray ball of fluff with long ears, always bouncing and always sneezing', pal: { name: 'Fluff', power: 8 } },
    stumpgrump: { name: 'Stump Grump', hp: 38, xp: 50, hit: 4, weak: 'warrior', fc: 31, tough: true, trek: 'wastes', region: 2, pieces: 1, piece: 'slice of bark', pl: 'slices of bark', text: 'an old tree stump that got up one day, and has been in a bad mood ever since', pal: { name: 'Knobby', power: 8 } },
    twigstrider: { name: 'Twig Strider', hp: 30, xp: 50, hit: 5, weak: 'magician', fc: 31, tough: true, trek: 'wastes', region: 2, pieces: 1, piece: 'crooked twig', pl: 'crooked twigs', text: 'a bundle of twigs on very long legs that creaks when it walks', pal: { name: 'Creaky', power: 8 } },
    loosethread: { name: 'Loose Thread', hp: 32, xp: 50, hit: 4, weak: 'magician', fc: 32, tough: true, trek: 'wastes', region: 3, pieces: 1, piece: 'loop of yarn', pl: 'loops of yarn', text: 'a ball of gray yarn that came undone and tangles up everything it meets', pal: { name: 'Skein', power: 8 } },
    ragcrow: { name: 'Rag Crow', hp: 30, xp: 52, hit: 5, weak: 'warrior', fc: 32, tough: true, trek: 'wastes', region: 3, pieces: 1, piece: 'scrap of rag', pl: 'scraps of rag', text: 'a crow sewn together out of old rags, with one button eye', pal: { name: 'Patch', power: 8 } },
    dusttwister: { name: 'Dust Twister', hp: 32, xp: 52, hit: 5, weak: 'magician', fc: 33, tough: true, trek: 'wastes', region: 4, pieces: 1, piece: 'pinch of dust', pl: 'pinches of dust', text: 'a whirl of gray dust that spins across the flats, looking for someone to bump into', pal: { name: 'Whirly', power: 9 } },
    crackcrawler: { name: 'Crack Crawler', hp: 40, xp: 52, hit: 4, weak: 'warrior', fc: 33, tough: true, trek: 'wastes', region: 4, pieces: 1, piece: 'dry clay plate', pl: 'dry clay plates', text: 'a low, flat lizard covered in plates of cracked clay. It looks just like the ground', pal: { name: 'Tiles', power: 9 } },
    inkblot: { name: 'Ink Blot', hp: 34, xp: 54, hit: 5, weak: 'warrior', fc: 34, tough: true, trek: 'wastes', region: 5, pieces: 1, piece: 'drop of ink', pl: 'drops of ink', text: 'a splash from the dark lake that never dried, and never stops staring', pal: { name: 'Smudge', power: 9 } },
    gloomfin: { name: 'Gloomfin', hp: 36, xp: 54, hit: 5, weak: 'magician', fc: 34, tough: true, trek: 'wastes', region: 5, pieces: 1, piece: 'dark fin', pl: 'dark fins', text: 'a fish from the dark lake that swims through the air, with a little light on a stalk', pal: { name: 'Bobber', power: 9 } },
    graybull: { name: 'Old Gray', hp: 88, xp: 200, hit: 5, boss: true, weak: 'magician', trek: 'wastes', region: 1, pieces: 3, fc: 80, piece: 'gray horn', pl: 'gray horns', text: 'an enormous bull made of faded cardboard. It used to be the brightest red in the meadow', pal: { name: 'Rusty', power: 10 } },
    hollowstump: { name: 'Grandmother Stump', hp: 92, xp: 200, hit: 5, boss: true, weak: 'warrior', trek: 'wastes', region: 2, pieces: 3, fc: 80, piece: 'ring of old wood', pl: 'rings of old wood', text: 'the biggest stump in Stumpwood, hollow inside, with owls’ eyes in the dark and roots for arms', pal: { name: 'Granny', power: 10 } },
    greatsnarl: { name: 'The Great Snarl', hp: 92, xp: 210, hit: 5, boss: true, weak: 'magician', trek: 'wastes', region: 3, pieces: 3, fc: 85, piece: 'knot of thread', pl: 'knots of thread', text: 'every loose end in Threadbare, knotted into one gigantic tangle', pal: { name: 'Knots', power: 10 } },
    dustserpent: { name: 'Dust Serpent', hp: 92, xp: 220, hit: 6, boss: true, weak: 'warrior', trek: 'wastes', region: 4, pieces: 3, fc: 90, piece: 'clay scale', pl: 'clay scales', text: 'a serpent of dry clay that swims under the flats and comes up wherever it likes', pal: { name: 'Dusty', power: 10 } },
    silentbell: { name: 'The Silent Bell', hp: 96, xp: 230, hit: 6, boss: true, weak: 'magician', trek: 'wastes', region: 5, pieces: 3, fc: 95, piece: 'chip of bell metal', pl: 'chips of bell metal', text: 'a huge bell from the bottom of the dark lake. It swings and swings, and never makes a sound', pal: { name: 'Dong', power: 11 } },
    stormheart: { name: 'The Stormheart', hp: 110, xp: 300, hit: 6, boss: true, weak: 'warrior', trek: 'wastes', region: 6, pieces: 3, fc: 120, piece: 'spark of the storm', pl: 'sparks of the storm', text: 'the middle of the storm, with a face. It goes round and round the tower and lets nobody by', pal: { name: 'Thunder', power: 12 } },
    summitroc: { name: 'Summit Roc', hp: 80, xp: 160, hit: 5, boss: true, weak: 'magician', pieces: 3, fc: 60, piece: 'giant roc feather', pl: 'giant roc feathers', text: 'a huge bird that nests on the summit, beating up storms with its wings', pal: { name: 'Skyward', power: 9 } },
    hollowking: { name: 'Hollow King', hp: 90, xp: 180, hit: 5, boss: true, weak: 'magician', pieces: 3, fc: 70, piece: 'piece of the hollow crown', pl: 'pieces of the hollow crown', text: 'the dwarf king’s great armor, with nobody inside, moved by strings that go up into the dark', pal: { name: 'Old Iron', power: 9 } },
    kraken: { name: 'Kraken', hp: 48, xp: 150, hit: 4, boss: true, trek: 'deeps', weak: 'magician', pieces: 3, fc: 60, piece: 'rubbery sucker', pl: 'rubbery suckers', text: 'a monster out of the oldest stories, as big as a barn, and it drinks colors', pal: { name: 'Inky', power: 9 } }
  };
  Object.keys(TOUGH).forEach(function (k) { RC[k] = TOUGH[k]; });
  Object.keys(RC).forEach(function (k) { CREATURES[k] = RC[k]; });
  var CREATURE_ORDER = ['sprite', 'slime', 'gargoyle', 'golem'], BESTIARY = CREATURE_ORDER.concat(['wyrm']), REALM_BEASTS = Object.keys(RC), BEASTS = BESTIARY.concat(REALM_BEASTS);
  // ---- the make-believe side of the cave (issue #70): fantasy coins, creature pieces and creature companions ----
  // Beaten creatures drop fantasy coins (not real coins: they only buy make-believe things) and a piece of
  // themselves. The Sparkle Trader, a cardboard stall just inside the cave, sells companion parts and potions.
  // Three pieces of one creature build a companion; parts stick onto it. One companion comes along into the
  // cave and can be summoned once per battle, like playing a card. Just exploring, none of this is there.
  var PALS = { cost: 3, max: 60, nameMax: 14 };   // room for plenty: companions of the same kind stack
  var PARTS = {
    horn: { name: 'Glitter horn', cost: 10, text: 'Hits harder when summoned: +1 power.' },
    wings: { name: 'Foil wings', cost: 8, text: 'Flies ahead and spots creatures in the dark, so nothing jumps out at Kreos.' },
    heart: { name: 'Button heart', cost: 8, text: 'When summoned, it gives Kreos back a heart.' },
    eyes: { name: 'Googly eyes', cost: 3, text: 'Just for fun. They wobble!' }
  };
  var PART_ORDER = ['horn', 'wings', 'heart', 'eyes'];
  var POTION = { name: 'Fizzy potion', cost: 4, hearts: 3, text: 'Bubbly and pink. Drinking one gives Kreos back 3 hearts.' };
  function freshFantasy() { var p = {}; BEASTS.forEach(function (k) { p[k] = 0; }); return { egg: 0, dragon: null, carry: 0, lore: {}, knows: 0, coins: 0, pieces: p, parts: { horn: 0, wings: 0, heart: 0, eyes: 0 }, potions: 0, pals: [], buddy: -1, met: {}, won: {}, xp: 0, kit: {}, wear: { weapon: null, armor: null, charm: null, charm2: null, charm3: null }, smith: { met: 0, made: 0, jobs: {} } }; }
  // companions grow: experience from battles they help win, and from training at a village stable. Each level hits 1 harder
  var PAL_LV = { max: 5, need: [0, 20, 50, 100, 170], train: 15 };
  function palLevel(P) { var l = 1, x = P.xp || 0; while (l < PAL_LV.max && x >= PAL_LV.need[l]) l++; return l; }
  function trainCost(P) { return 6 + 6 * palLevel(P); }
  function palGrow(s, P, xp) { var l0 = palLevel(P), top = PAL_LV.need[PAL_LV.max - 1]; P.xp = Math.min(top, (P.xp || 0) + xp); var l = palLevel(P); return l > l0 ? ' ' + P.name + ' reached level ' + l + ' and hits harder now!' : ''; }
  // every companion has a way of helping of its own, on top of its hit. It grows with its level
  var STYLES = {
    striker: { name: 'Hard hitter', icon: '⚔️', text: function (l) { return 'Hits half again as hard as other companions.'; } },
    shield: { name: 'Protector', icon: '🛡️', text: function (l) { return 'Stands guard afterwards, and takes the next ' + (l >= 4 ? 'two hits' : 'hit') + ' for Kreos.'; } },
    healer: { name: 'Healer', icon: '💗', text: function (l) { return 'Gives Kreos back ' + healOf(l) + ' hearts.'; } },
    trick: { name: 'Trickster', icon: '🌀', text: function (l) { return 'Makes the creature dizzy, so Kreos’s next hit is half again as strong.'; } },
    swift: { name: 'Speedster', icon: '⚡', text: function (l) { return 'So quick, it can be summoned twice in one battle.'; } },
    sting: { name: 'Stinger', icon: '🔥', text: function (l) { return 'Leaves a sting that does ' + stingOf(l) + ' more on each of the next 3 turns.'; } },
    lucky: { name: 'Treasure finder', icon: '✨', text: function (l) { return 'Sniffs out ' + luckOf(l) + ' extra coins if Kreos wins.'; } },
    freeze: { name: 'Freezer', icon: '❄️', text: function (l) { return 'Freezes the creature, so it misses ' + (l >= 4 ? 'two more turns' : 'one more turn') + '.'; } }
  }, STYLE_OF = {};
  function healOf(l) { return 2 + Math.floor(l / 2); } function stingOf(l) { return 2 + Math.floor(l / 2); } function luckOf(l) { return 6 + l * 3; }
  [['striker', 'golem knight yeti trunk rumble dragon brute ogre cragjaw mammoth badger glacierram rockslide snapper stumpgrump graybull stormheart cinderhound emberjaw driftsnap'], ['shield', 'gargoyle roller gilded thrall squire mossback scarab obelisk cairn stonesentinel hollowking kraken crackcrawler hollowstump silentbell coalcrab slaggolem pebbleback blupper'],
    ['healer', 'sprite sprout toad bubbler hollowstag bogfrog lilycroc glowworm snowsprite wiltling spongecap mudwhisker'], ['trick', 'ghost stalker puff whirligig whirl shade lanternmoth sphinxcat bogwisp runeflitter loosethread greatsnarl smokeling rotling sourpuff'],
    ['swift', 'bat spider stormkite thornhound jackal frostwolf iciclebat snowowl heron rockhare cliffgoat galehawk summitroc dustbunny twigstrider ragcrow sootmoth'], ['sting', 'cactus tangler imp lurker cobra mireeel forgeimp dusttwister dustserpent lavasnail tumblethorn'],
    ['lucky', 'slime wyrm wrapling drifter crinkle rustler mole goldbeetle rockgnawer inkblot bottlecray'], ['freeze', 'spinner flurry dripling gloomfin']].forEach(function (q) { q[1].split(' ').forEach(function (k) { STYLE_OF[k] = q[0]; }); });
  function palStyle(kind) { return STYLES[STYLE_OF[kind]] ? STYLE_OF[kind] : 'striker'; }
  function palHit(P) { var p = palPower(P); return palStyle(P.kind) === 'striker' ? Math.ceil(p * 1.5) : p; }
  function palText(P) { return STYLES[palStyle(P.kind)].text(palLevel(P)); }
  function canSummon(s) { var c = s.cave; return !!buddy(s) && (!c.summoned || !!(c.fx && c.fx.again)); }
  function palPower(P) { return CREATURES[P.kind].pal.power + (P.parts.indexOf('horn') >= 0 ? 1 : 0) + palLevel(P) - 1; }
  function buddy(s) { var F = s.fantasy; return F && F.buddy >= 0 && F.pals[F.buddy] ? F.pals[F.buddy] : null; }
  function makeBelieve(s) { return s.place === 'village' || (s.place === 'cave' && s.cave.at >= 0 && s.cave.role !== 'explorer'); }
  // the Sparkle Trader: in the village in a dream, otherwise just inside the cave
  function atTrader(s) { return realmNear(s) === 'trader' || (makeBelieve(s) && !s.cave.dream && s.cave.at === caveMap(s.cave.seed).start); }
  // ---- experience and equipment, in make-believe only ----
  // Every beaten creature gives experience. Level n needs 2.5 * (n - 1) * (n + 2) in all: 10, 25, 45, 70, 100, 135,
  // 175, 220, 270, 325, 385. Even levels give a heart, odd ones make Kreos hit 1 harder. Gear never adds hearts: armor blocks a share of each hit. One thing is worn in each slot; the village's
  // Gear Maker sells them for fantasy coins, the better ones once Kreos has the level for it.
  var LEVELS = { max: 12 };
  function xpFor(l) { return 2.5 * (l - 1) * (l + 2); }
  function level(s) { var l = 1; while (l < LEVELS.max && s.fantasy.xp >= xpFor(l + 1)) l++; return l; }
  var KIT = {
    foil: { slot: 'weapon', name: 'Foil wrapping', cost: 12, level: 1, atk: 1, text: 'Wrapped round the sword or wand: hits 1 harder.' },
    holder: { slot: 'holder', name: 'Charm holder', cost: 60, level: 3, text: 'A little cardboard case with three pockets: Kreos can wear up to three charms at once.' },
    rhinestone: { slot: 'weapon', name: 'Rhinestone edge', cost: 35, level: 3, atk: 2, text: 'Every gem glued on by hand: hits 2 harder.' },
    vest: { slot: 'armor', name: 'Bubble-wrap vest', cost: 10, level: 1, resist: 0.2, text: 'Pop, pop, pop! Blocks 20% of the damage from every hit.' },
    caps: { slot: 'armor', name: 'Bottle-cap armor', cost: 35, level: 4, resist: 0.4, text: 'Clink, clink! Blocks 40% of the damage from every hit.' },
    button: { slot: 'charm', name: 'Lucky button', cost: 14, level: 1, coins: 2, text: 'Beaten creatures leave 2 more fantasy coins.' },
    bracelet: { slot: 'charm', name: 'Friendship bracelet', cost: 18, level: 2, pal: 1, text: 'A summoned companion hits 1 harder.' }
  };
  // the best there is: one behind each of the realm's five sealed doors
  var BEST_ORDER = ['rainbow', 'dragonmail', 'sneakers', 'glow', 'golden'], PATH_KIT = ['crest', 'sunscarab', 'frostfeather', 'lilypad', 'starbadge'];   // PATH_KIT: one from each knights' path, in star door order
  KIT.rainbow = { slot: 'weapon', best: true, name: 'Rainbow Edge', atk: 4, text: 'Every color at once: hits 4 harder.' };
  KIT.dragonmail = { slot: 'armor', best: true, name: 'Dragon-scale Armor', resist: 0.6, text: 'Tough as a dragon: blocks 60% of the damage from every hit.' };
  KIT.sneakers = { slot: 'charm', best: true, name: 'Winged Sneakers', speed: 1, atk: 1, text: 'Runs much faster, and hits 1 harder.' };
  KIT.glow = { slot: 'charm', best: true, name: 'Everglow Star', light: 1, resist: 0.1, text: 'Lights up the dark, so nothing is hard to hit, and blocks 10% of the damage from every hit.' };
  KIT.golden = { slot: 'charm', best: true, name: 'Golden Googly Eye', coins: 6, pal: 3, text: '6 more fantasy coins from every creature, and companions hit 3 harder.' };
  KIT.crest = { slot: 'charm', best: true, land: 'forest', name: 'Knight’s Crest', atk: 1, resist: 0.15, text: 'A freed knight’s thank-you: hits 1 harder, and blocks 15% of the damage from every hit. Its home is in the forest: there (and in its star dungeon) Kreos hits 2 harder and moves faster.'};
  KIT.sunscarab = { slot: 'charm', best: true, land: 'desert', name: 'Sun Scarab', atk: 1, coins: 4, text: 'A freed knight’s thank-you: hits 1 harder, and 4 more fantasy coins from every creature. Its home is in the desert: there (and in its star dungeon) Kreos hits 2 harder and moves faster.'};
  KIT.frostfeather = { slot: 'charm', best: true, land: 'mountains', name: 'Frost Feather', resist: 0.2, text: 'A freed knight’s thank-you: blocks 20% of the damage from every hit. Its home is in the mountains: there (and in its star dungeon) Kreos hits 2 harder and moves faster.'};
  KIT.lilypad = { slot: 'charm', best: true, land: 'marsh', name: 'Lily Pad Charm', pal: 2, resist: 0.1, text: 'A freed knight’s thank-you: companions hit 2 harder, and it blocks 10% of the damage from every hit. Its home is in the marsh: there (and in its star dungeon) Kreos hits 2 harder and moves faster.'};
  KIT.starbadge = { slot: 'charm', best: true, land: 'hills', name: 'Star Knight’s Badge', atk: 2, pal: 1, text: 'A freed knight’s thank-you: hits 2 harder, and companions hit 1 harder. Its home is in the hills: there (and in its star dungeon) Kreos hits 2 harder and moves faster.'};
  var KIT_ORDER = ['foil', 'rhinestone', 'vest', 'caps', 'button', 'bracelet', 'holder'], SLOTS = ['weapon', 'armor', 'charm', 'charm2', 'charm3'];   // charm2 and charm3 need the charm holder
  // the blacksmith in Foldover: side quests from the very start, and later a suit of armor for the battle at the tower. The more
  // jobs Kreos has done, the stronger it's forged; do more jobs afterwards, and the blacksmith hammers it stronger still
  KIT.forged = { slot: 'armor', best: true, name: 'Starforged Armor', resist: 0.5, text: 'Forged by the blacksmith of Foldover. The more Kreos helped at the forge, the more it blocks.' };
  var FORGE_KIT = ['forged'], FORGE = { base: 0.5, step: 0.05 };
  var JOBS = {
    kindling: { name: 'Feed the fire', need: 4, unit: 'bundles of kindling', coins: 15, xp: 8, ask: 'My fire’s gone low. The creatures out there are full of dry cardboard and straw. It burns beautifully!', todo: 'Beat 4 creatures out in the realm, and gather the scraps.', thanks: 'Listen to that fire roar! Now we’re cooking.' },
    shoes: { name: 'Special delivery', need: 2, bits: 1, unit: 'deliveries', coins: 25, xp: 12, ask: 'I’ve made new horseshoes for the stables in Tapewell and Strawton. My legs are tired. Yours look fresh.', todo: 'Take the horseshoes to the Stable Keepers in Tapewell and Strawton.', thanks: 'Both of them? On foot? The horses thank you. So do I.' },
    tongs: { name: 'The lost tongs', need: 1, bits: 1, unit: 'tongs', coins: 25, xp: 12, ask: 'I put my best tongs down when I stopped for a drink at a spring, and walked home without them. Don’t tell the Gear Maker.', todo: 'Find the blacksmith’s tongs', thanks: 'My tongs! I missed you. The tongs, I mean. You too, of course.' },
    ore: { name: 'Shiny rocks', need: 3, bits: 1, unit: 'lumps of ore', coins: 40, xp: 20, ask: 'Good armor needs good ore. There’s some on the first level of the cave, glinting away where nobody dares pick it up.', todo: 'Pick up 3 lumps of ore on the first level of the cave.', thanks: 'Look at that shine! This is the good stuff.' },
    buckles: { name: 'Tough as they come', need: 3, unit: 'tough hides', coins: 60, xp: 40, level: 6, ask: 'Straps and buckles have to hold. I need hide from the big, tough creatures. The ones everybody else runs from.', todo: 'Beat 3 tough creatures.', thanks: 'You could hang a castle from these straps.' },
    spark: { name: 'A star’s spark', need: 1, unit: 'star sparks', coins: 80, xp: 50, key: 1, ask: 'An ordinary fire won’t do for what I have in mind. They say a spark of starlight burns behind every star door.', todo: 'Beat the boss of any star dungeon, and bring back a spark.', thanks: 'Careful, careful… there. That fire will never go out now.' },
    hammer: { name: 'The dwarves’ hammer', need: 1, unit: 'hammers', coins: 120, xp: 80, knights: 1, ask: 'My great-great-grandparents learned to forge from the dwarves. Their hammers sang, they say. If one were still down there…', todo: 'Find the rune-carved hammer in the dwarven kingdom, along the Deep Road.', thanks: 'Brunna Stonehand’s own hammer! Do you hear it? It’s humming.' }
  }, JOB_ORDER = ['kindling', 'shoes', 'tongs', 'ore', 'buckles', 'spark', 'hammer'];
  function smithOf(s) { return s.fantasy.smith; }
  function jobOpen(s, id) { var J = JOBS[id]; return level(s) >= (J.level || 1) && (!J.key || !!(s.realm && s.realm.key)) && (!J.knights || allKnightsHome(s.realm)); }
  function jobProg(s, id) {   // how far along: some jobs count what Kreos has already done
    var J = JOBS[id], j = smithOf(s).jobs[id], R = s.realm; if (j && j.done) return J.need; if (!j) return 0;
    if (id === 'spark') return [0, 1, 2, 3, 4].some(function (n) { return R.beaten['v' + n + 'boss']; }) ? 1 : 0; if (id === 'hammer') return R.relics.hammer ? 1 : 0;
    if (J.bits) { for (var n = 0, b = j.n; b; b >>= 1) n += b & 1; return n; } return Math.min(J.need, j.n);
  }
  function jobState(s, id) { var j = smithOf(s).jobs[id]; return j ? j.done ? 'done' : jobProg(s, id) >= JOBS[id].need ? 'ready' : 'on' : jobOpen(s, id) ? 'new' : 'later'; }
  function smithHelps(s) { return JOB_ORDER.filter(function (k) { return (smithOf(s).jobs[k] || {}).done; }).length; }
  function forgePower(n) { return Math.round((FORGE.base + FORGE.step * n) * 100) / 100; }
  function forgeReady(s) { var H = smithOf(s); return !!s.realm && !!s.realm.told && (!s.fantasy.kit.forged || smithHelps(s) > H.made); }
  function findWanted(s, q) { var j = smithOf(s).jobs[q.job]; return !!j && !j.done && !(j.n & q.bit); }   // the tongs and the ore: only there while Kreos is looking for them
  function smithWin(s, f, rf) {   // a creature was beaten: does it help with a job?
    var J = smithOf(s).jobs, out = ''; if (!rf || s.realm.map === 'wastes') return out; if (J.kindling && !J.kindling.done && J.kindling.n < 4 && s.realm.map === 'world') { J.kindling.n++; out += ' Kreos gathered up some kindling (' + J.kindling.n + ' of 4).'; }
    if (J.buckles && !J.buckles.done && J.buckles.n < 3 && CREATURES[f].tough) { J.buckles.n++; out += ' That hide is just right for the blacksmith (' + J.buckles.n + ' of 3).'; } return out;
  }
  function tongsHint(s) { var w = realmMap(s.realm.seed, 'world'), T = w.things.filter(function (q) { return q.id === 'find_tongs'; })[0], F0 = w.towns[0]; if (!T) return 'by a spring'; var dx = T.x - F0.x - F0.w / 2, dy = T.y - F0.y - F0.h / 2, ns = Math.abs(dy) > Math.abs(dx) * 0.4 ? dy < 0 ? 'north' : 'south' : '', ew = Math.abs(dx) > Math.abs(dy) * 0.4 ? dx < 0 ? 'west' : 'east' : ''; return 'by a spring in the ' + LANDS[w.b[T.y * w.w + T.x]] + ', ' + ns + ew + ' of Foldover'; }
  function slotKind(sl) { return /^charm/.test(sl) ? 'charm' : sl; }
  function kit(s, what) { return SLOTS.reduce(function (a, sl) { if (sl !== 'charm' && /^charm/.test(sl) && !s.fantasy.kit.holder) return a; var K = KIT[s.fantasy.wear[sl]]; return a + (what === 'resist' && s.fantasy.wear[sl] === 'forged' ? forgePower(s.fantasy.smith.made) : K && K[what] || 0); }, 0); }
  function maxHp(s) { return CAVE.hp + Math.floor(level(s) / 2); }   // only levels give hearts; gear blocks damage instead
  // gear's damage resistance: the share of every hit it blocks (at most 70%). What's left over adds up across hits, so 40% really is 40%
  // the Star Knights who come along on the road (R.party), once all five are home: each helps in a way of their own
  var KNIGHT_HELP = [
    { name: 'Sir Rowan', short: 'Shields Kreos: blocks 10% of every hit', say: 'I’ll stand in front of you, Kreos. My shield will take some of every blow.' },
    { name: 'Dame Sefa', short: 'Finds treasure: +5 coins from every creature', say: 'I can smell treasure, like in the old tomb. Every creature you beat, I’ll find you a little extra gold.' },
    { name: 'Sir Hale', short: 'Breaks trail: no slowing down in snow', say: 'Snow doesn’t slow me down. I’ll break the trail through the drifts, and you follow right behind.' },
    { name: 'Dame Wren', short: 'Heals: +1 heart after every win', say: 'I know every healing herb in the marsh. After each fight, I’ll patch you up a little.' },
    { name: 'Sir Bram', short: 'Fights hard: Kreos hits 2 harder', say: 'I’ll fight right beside you. Together we hit harder than alone.' }];
  function partyOf(s) { var R = s.realm; return R && s.place === 'village' && allKnightsHome(R) ? (R.party || []).filter(function (n) { return n >= 0 && n < 5 && !inBand(R, n); }) : []; }
  function withKnight(s, n) { return partyOf(s).indexOf(n) >= 0; }
  function resist(s) { return Math.min(Math.max(0.7, s.fantasy.wear.armor === 'forged' ? forgePower(s.fantasy.smith.made) : 0), kit(s, 'resist') + (withKnight(s, 0) ? 0.1 : 0) + (songHere(s) === 'stumpwood' ? 0.05 : 0)); }
  function hurt(s, c, dmg) { var r = resist(s); if (!r) return dmg; var x = dmg * (1 - r) + (c.soak || 0), n = Math.floor(x + 1e-9); c.soak = Math.max(0, x - n); return n; }
  function hurtMsg(n, dmg) { return n === dmg ? '' : n ? ' (the armor blocked ' + (dmg - n) + ')' : ''; }
  // where Kreos is in the realm, by land: the world's ground under him, or the star dungeon (or its knights' path) he's in
  function landHere(s) { var R = s.realm; if (!R || s.place !== 'village') return null; var V = vaultOf(R.map) || pathOf(R.map) || trekOf(R.map); if (V) return V.land; if (R.map !== 'world') return null; var m = realmHere(s), b = m.b[Math.floor(R.y) * m.w + Math.floor(R.x)]; return LANDS[b] || null; }
  // a knight's charm is strongest in its own land: each one worn there hits 2 harder, and Kreos moves faster
  function homeCharms(s) { var L = landHere(s), F = s.fantasy; if (!L) return []; return SLOTS.filter(function (q) { return /^charm/.test(q) && (q === 'charm' || F.kit.holder); }).map(function (q) { return F.wear[q]; }).filter(function (k) { return k && KIT[k].land === L; }); }
  function heroHit(s) { return Math.floor((level(s) - 1) / 2) + kit(s, 'atk') + 2 * homeCharms(s).length + (withKnight(s, 4) ? 2 : 0) + (songHere(s) === 'meadow' ? 1 : 0); }   // how much harder than at level 1 with nothing on
  // creatures keep up with Kreos, though not quite: he still gets stronger than they do. Bosses and tough ones keep up best
  // on a knights' path the mini bosses are stronger than anywhere else: more life, harder hits (the knight is set on its own)
  function pathElite(s, k) { return s.place === 'village' && s.realm && (/^k[0-4]$/.test(s.realm.map) || !!trekOf(s.realm.map)) && !CREATURES[k].boss; }
  function foeHp(s, k) { var K = CREATURES[k], up = Math.floor((level(s) - 1) / 2); return Math.round(K.hp * (1 + up * (K.boss ? 0.36 : K.tough ? 0.35 : 0.3)) * (pathElite(s, k) ? 1.6 : deepFight(s) ? K.boss ? 0.8 : 0.6 : 1)); }
  function foeHit(s, k) { var K = CREATURES[k], l = level(s); return K.hit + (l >= 6 ? 1 : 0) + (l >= 10 ? 1 : 0) + (pathElite(s, k) ? 1 : deepFight(s) ? -1 : 0); }
  // a creature Kreos beat in a room stays away for a few days, then settles back in
  function deepFight(s) { return s.place === 'cave' && s.cave.at >= 90; }   // creatures made of old paint are a bit softer than the real thing
  function roomFoe(s, R) { var b = s.cave.beaten[R.id]; if (R.deep) return b ? null : R.foe; return R.foe && !(b && s.day - b < CAVE.back) ? R.foe : null; }
  var MOVES = {
    warrior: { attack: { name: 'Swing the sword', dmg: 2 }, guard: { name: 'Shield up' } },
    magician: { attack: { name: 'Cast a spell', dmg: 1, spread: 2 }, guard: { name: 'Magic shield' } }
  };
  // how Kreos goes into the cave: pretend to be a warrior or a magician (the make-believe cave, with creatures and
  // treasure), or just explore, where everything stays real: rocks, drips and dark tunnels, no creatures
  var ROLES = ['warrior', 'magician', 'explorer'];
  var DIRS = { n: [0, -1], s: [0, 1], e: [1, 0], w: [-1, 0] };
  var GEAR = { lantern: { name: 'Lantern', cost: 30, text: 'Lights up the whole room around Kreos, so nothing can jump out of the dark.' },
    flashlight: { name: 'Flashlight', cost: 25, text: 'A focused beam that reaches far: Kreos can see what’s in the rooms next door.' },
    sleepingbag: { name: 'Sleeping bag', cost: 20, text: 'Kreos can camp in the cave overnight instead of walking home at bedtime.' },
    wagon: { name: 'Garden wagon', cost: 60, garden: true, text: 'Rolls along behind Kreos in the garden. No more stopping to fill a basket: he picks twice as fast.' } };
  var GEAR_ORDER = ['lantern', 'flashlight', 'sleepingbag', 'wagon'];
  function gearSold(s) { return GEAR_ORDER.filter(function (k) { return !GEAR[k].garden || groceryOpen(s) || s.gear[k]; }); }   // nobody needs a garden wagon before there's a garden
  function seeded(seed) { var a = seed >>> 0; return function () { a = (a + 0x6D2B79F5) >>> 0; var t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
  var CAVE_CACHE = {};
  // the cave's rooms from its seed: a winding set of rooms on a small grid, entered from the bottom middle.
  // Each room: id, x, y, doors {n,s,e,w: room id}, depth (steps from the entrance), dark, foe (creature kind or null), chest
  function caveMap(seed) {
    if (CAVE_CACHE[seed]) return CAVE_CACHE[seed];
    var r = seeded(seed), C = CAVE, grid = {}, list = [], key = function (x, y) { return x + ',' + y; };
    var add = function (x, y) { var R = { id: list.length, x: x, y: y, doors: {}, depth: 0, dark: false, foe: null, chest: false }; grid[key(x, y)] = R; list.push(R); return R; };
    var cur = add(Math.floor(C.cols / 2), C.rows - 1), dirs = ['n', 'e', 'w', 'n', 'e', 'w', 's'];
    for (var tries = 0; list.length < C.rooms && tries < 400; tries++) {
      if (r() < 0.3) cur = list[Math.floor(r() * list.length)];   // branch off from an earlier room now and then
      var d = dirs[Math.floor(r() * dirs.length)], nx = cur.x + DIRS[d][0], ny = cur.y + DIRS[d][1];
      if (nx < 0 || ny < 0 || nx >= C.cols || ny >= C.rows) continue;
      var nb = grid[key(nx, ny)] || add(nx, ny), back = { n: 's', s: 'n', e: 'w', w: 'e' }[d];
      cur.doors[d] = nb.id; nb.doors[back] = cur.id; cur = nb;
    }
    // depth: steps from the entrance
    var seen = { 0: true }, q = [list[0]];
    while (q.length) { var R = q.shift(); Object.keys(R.doors).forEach(function (k) { var o = list[R.doors[k]]; if (!seen[o.id]) { seen[o.id] = true; o.depth = R.depth + 1; q.push(o); } }); }
    var deepest = list.reduce(function (a, b) { return b.depth > a.depth ? b : a; }, list[0]);
    list.forEach(function (R) {
      R.dark = R.depth >= C.darkFrom;
      if (R === deepest) { R.chest = true; R.foe = 'wyrm'; R.dark = true; }
      else if (R.id && r() < 0.6) R.foe = CREATURE_ORDER[Math.floor(r() * CREATURE_ORDER.length)];
    });
    var M2 = { rooms: list, start: 0, chest: deepest.id }; CAVE_CACHE[seed] = M2; return M2;
  }
  // ---- the woods: a few clearings joined by paths, laid out once per farm like the cave (from the same seed).
  // Kreos comes in through the back gate at the bottom middle and wanders; the cave is in the farthest clearing.
  var WOODS = { cols: 3, rows: 3 }, WOODS_CACHE = {};
  function woodsMap(seed) {
    if (WOODS_CACHE[seed]) return WOODS_CACHE[seed];
    var r = seeded(Math.imul(seed ^ 0x5bd1e995, 2654435761) >>> 0), C = WOODS, list = [], at = function (x, y) { return list.filter(function (T) { return T.x === x && T.y === y; })[0]; };
    for (var y = 0; y < C.rows; y++) for (var x = 0; x < C.cols; x++) list.push({ id: list.length, x: x, y: y, doors: {}, depth: -1, cave: false });
    var back = { n: 's', s: 'n', e: 'w', w: 'e' }, start = at(Math.floor(C.cols / 2), C.rows - 1), stack = [start], seen = {}; seen[start.id] = true;
    var link = function (A, d, B) { A.doors[d] = B.id; B.doors[back[d]] = A.id; };
    while (stack.length) {   // a winding path through every clearing
      var T = stack[stack.length - 1], opts = Object.keys(DIRS).filter(function (d) { var N = at(T.x + DIRS[d][0], T.y + DIRS[d][1]); return N && !seen[N.id]; });
      if (!opts.length) { stack.pop(); continue; }
      var d = opts[Math.floor(r() * opts.length)], N = at(T.x + DIRS[d][0], T.y + DIRS[d][1]); link(T, d, N); seen[N.id] = true; stack.push(N);
    }
    for (var k = 0; k < 4; k++) { var A = list[Math.floor(r() * list.length)], dd = Object.keys(DIRS)[Math.floor(r() * 4)], B = at(A.x + DIRS[dd][0], A.y + DIRS[dd][1]); if (B && A.doors[dd] === undefined) link(A, dd, B); }   // a shortcut or two
    start.depth = 0; var q = [start];
    while (q.length) { var Q = q.shift(); Object.keys(Q.doors).forEach(function (k2) { var O = list[Q.doors[k2]]; if (O.depth < 0) { O.depth = Q.depth + 1; q.push(O); } }); }
    var far = list.reduce(function (a, b) { return b.depth > a.depth ? b : a; }, start); far.cave = true;
    var W2 = { tiles: list, start: start.id, cave: far.id }; WOODS_CACHE[seed] = W2; return W2;
  }
  function freshCave(seed) { return { seed: seed, at: -1, hp: CAVE.hp, role: null, beaten: {}, seen: {}, foeHp: 0, guard: false, chest: 0, gem: false }; }
  function woodsTile(s) { var Wm = woodsMap(s.cave.seed); return Wm.tiles[s.woods && s.woods.at >= 0 ? s.woods.at : Wm.start]; }
  function caveRoom(s) { return s.cave.at >= 0 ? caveAt(s.cave.seed, s.cave.at) : null; }
  function caveFoe(s) {
    if (s.place === 'village') return s.realm && s.realm.foe ? s.realm.foe.kind : null;
    var R = caveRoom(s), c = s.cave; if (!R || c.role === 'explorer') return null;
    if (c.wild && c.wild.at === R.id) return c.wild.kind;   // a creature that wandered in
    return roomFoe(s, R);
  }   // the creatures are make-believe: just exploring, there are none
  function hasLight(s) { return !!(s.gear && (s.gear.lantern || s.gear.flashlight)); }
  // what Kreos can see on the cave map: rooms he's been in, plus the rooms next door when the flashlight is on
  function caveKnown(s, id) {
    if (s.cave.seen[id]) return true;
    var R = caveRoom(s); if (!R || !(s.gear && s.gear.flashlight)) return false;
    return Object.keys(R.doors).some(function (d) { return R.doors[d] === id; });
  }
  // the treasure the hand-drawn map leads to: buried by the pond's back gate, where the woods begin
  var TREASURE = { coins: 25, name: 'An old tin chest', text: 'Under the X by the back gate, Kreos dug up an old tin chest. Inside: 25 old coins and a brass compass. The compass needle doesn’t point north. It points at the back gate, into the woods.' };
  // actions that only work at one place; every other farm job needs Kreos at the pond
  var AT = { dragonTell: 'garden', dragonTreat: 'garden', buyMaterials: ['market', 'shops'], sellGood: 'market', sellCrop: 'market', buyWheels: 'shops', meetFolk: 'shops', skateGo: 'shops', freeSkate: 'city', skateName: 'city', parkTidy: 'city', mittenBack: 'city', sortDone: 'city', libCard: 'city', archTest: 'city', parkSwing: 'city', dinoDone: 'city', musMeet: 'city', campBus: ['shops', 'camp'], campEnter: 'camp', campTalk: 'camp', campSight: 'camp', campDraw: 'camp', campPitch: 'camp', campPeg: 'camp', campCover: 'camp', campStrike: 'camp', campMorning: 'camp', bagTell: 'shops', bagPack: 'shops', firePrep: 'camp', fireLay: 'camp', fireTest: 'camp', fireDouse: 'camp', fireQuick: 'camp', fireOutQuick: 'camp', campPot: 'camp', campSupper: 'camp', campBox: 'camp', campShut: 'camp', campWho: 'camp', campBlaze: 'camp', mapTurn: 'camp', courseGo: 'camp', courseFind: 'camp', courseStop: 'camp', lostTry: 'camp', skyLook: 'camp', skyLesson: 'camp', skyGuess: 'camp', stormGo: 'camp', leafLesson: 'camp', leafPick: 'camp', tickLook: 'camp', tickOff: 'camp', aidStep: 'camp', campNoFire: 'camp', dripFind: 'camp', dripKit: 'camp', dripGo: 'camp', dripLook: 'camp', dripSee: 'camp', dripChain: 'camp', dripWall: 'camp', starGo: 'camp', starRed: 'camp', starJoin: 'camp', starNorth: 'camp', starTurn: 'camp', elfDream: 'camp', campRest: 'camp', elfTalk: 'village', rotRub: 'village', rotRead: 'village', rotAgree: 'village', lidOpen: 'village', humusTalk: 'village', stinkAsk: 'village', reedGet: 'village', stinkAir: 'village', deepAsk: 'village', dripFill: 'village', knotWet: 'village', deepEnd: 'village', crewMeet: 'village', chewRound: 'village', digRound: 'village', threadRound: 'village', heapRound: 'village', stinkTell: 'village', stinkMeet: 'village', stinkRound: 'village', ringAsk: 'village', ringSoil: 'village', ringPlant: 'village', ringGrow: 'village', ringLeaves: 'village', growAsk: 'village', growSeed: 'village', growPlant: 'village', oddLook: 'village', lampThink: 'village', lampAsk: 'village', lampMake: 'village', lampHang: 'village', townTalk: 'village', townLook: 'village', townChain: 'village', dryLook: 'village', lakeLook: 'village', dryTell: 'village', dryFlow: 'village', dryLow: 'village', dryHome: 'village', elfWake: 'village', elfBed: ['home', 'camp', 'city', 'forest', 'cave'], civReport: 'city', civTold: 'city', civTour: 'city', civPole: 'city', civCar: 'city', civPermit: 'city', civShow: 'city', musBook: 'city', musDraw: 'city', musModel: 'city', musLend: 'city', musBack: 'city', libBorrow: 'city', libReturn: 'city', libGlow: 'city', crewNote: 'city', timeStep: 'city', hotelMeet: 'city', hotelAsk: 'city', hotelPut: 'city', hotelShow: 'city', hotelPermit: 'city', hotelOpen: 'city', hotelPrice: 'city', hotelPay: 'city', rentRoom: 'city', stayOn: 'city', checkOut: 'city', lookOut: 'city', eatOut: 'city', sliceMeet: 'city', forkMeet: 'city', forkShift: 'city', sliceDough: 'city', sliceShift: 'city', busRide: ['shops', 'city'], citySofa: 'city', parkMeet: 'city', parkGo: 'city', bikeRound: 'garden', bikePaint: ['shops', 'garden'], bikeCity: ['home', 'garage', 'garden', 'pond', 'market', 'shops', 'city'], buyUpgrade: 'market', buyDecor: 'market', setDelivery: 'market', setSupplies: 'market', placeDecor: 'home', fixRepair: 'home', cleanJunk: 'garage', bringIn: 'garage', fixGarage: 'garage', makeToy: 'garage', stallToy: 'market', friendLook: 'market', takeOffer: 'market', pickStick: 'forest', putStick: 'forest', enterCave: 'forest', takeSaddle: 'cave', seePainting: 'cave', tellDoor: 'cave', dragonLeave: ['home', 'garden'], enterDream: 'home', playLament: 'village', dragonFlight: 'village', callDragon: 'village', dwarfTale: 'village', peakForge: 'village', realmLore: 'village', realmStep: 'village', realmMeet: 'village', realmRun: 'village', realmTouch: 'village', realmJobTake: 'village', realmJobGive: 'village', realmShoes: 'village', towerHear: 'village', nameLute: 'village', luteDown: 'village', learnSong: 'village', realmBand: 'village', realmForge: 'village', realmRetry: 'village', realmWake: 'village', buyKit: 'village', wakeUp: ['village', 'cave'], wearKit: ['village', 'cave'], toggleCharm: ['village', 'cave'], leaveCave: 'cave', woodsMove: 'forest', woodsEnter: 'forest', caveMove: 'cave', caveFight: ['cave', 'village'], openChest: 'cave', takeEgg: 'cave', buyFantasy: ['cave', 'village'], trainPal: ['village'], setParty: ['village'], buildPal: ['cave', 'village'], palPart: ['cave', 'village'], pickBuddy: ['cave', 'village'], drinkPotion: ['cave', 'village'], buyGear: 'shops', buySeeds: 'shops', fillOrder: 'shops', buildGarden: 'garden', plantBed: 'garden', plantAll: 'garden', waterGarden: 'garden', feedGarden: 'garden', pickBed: 'garden', pickGarden: 'garden', buyBarn: 'garden', farmMeet: 'garden', farmLook: 'garden', farmBuy: 'garden', farmPay: 'garden', standSell: 'garden', lemonade: 'garden', toIsle: 'village', hatchEgg: 'home', careDragon: 'home', nameDragon: 'home' };
  var ANYWHERE = { libRead: 1, travel: true, setFeed: true, setToyPrice: true };
  function openRepairs(s) {
    if (!townOpen(s)) return [];
    var d = dayOfYear(s), y = year(s);
    return REPAIRS.filter(function (r) { return d >= r.day && !s.house.fixed[r.id + '-' + y]; });
  }
  function cozy(s) {
    var c = COZY.base;
    DECOR_ORDER.forEach(function (k) { if (s.house.placed[k]) c += DECOR[k].cozy; });
    return clamp(c - openRepairs(s).length * COZY.repairPenalty, 0, 100);
  }

  // Card characters (SCCK Trading Cards). One visits each day once the first fish are in.
  // Helping a visitor makes a friend; a friend can lend a hand back (one friend help a day).
  // No pronouns for any character: always the name (WORLD.md).
  var FRIENDS = [
    { id: 'cogi', name: 'Cogi', animal: 'turtle', trait: 'Thinker',
      help: 'Think it through', helpText: 'Cogi looks at the pond and predicts tomorrow. Free, any time.' },
    { id: 'oulik', name: 'Oulik', animal: 'cat', trait: 'Nimble',
      help: 'Gather extra grass', helpText: 'Oulik gathers 6 extra grass.' },
    { id: 'slim', name: 'Slim', animal: 'bear', trait: 'Strength',
      help: 'Haul extra mud', helpText: 'Slim hauls up extra mud: 2 mud, less sediment.' },
    { id: 'efikas', name: 'Efikas', animal: 'narwhal', trait: 'Efficient',
      help: 'Stir the water', helpText: 'Efikas swims laps to stir in air: more oxygen tomorrow.' },
    { id: 'kwaai', name: 'Kwaai', animal: 'tiger', trait: 'Strength',
      help: 'Bring pellets', helpText: 'Kwaai carries over a sack of 5 pellets.' }
  ];
  var REQUESTS = {
    grass: { label: 'grass', qty: 4, reward: 10, inv: 'grass' },
    eggs: { label: 'eggs', qty: 2, reward: 9, inv: 'eggs' },
    leaves: { label: 'mulberry leaves', qty: 2, reward: 12, inv: 'leaves' },
    pellets: { label: 'pellets', qty: 3, reward: 9, inv: 'pellets' },
    berries: { label: 'cups of mulberries', qty: 2, reward: 12, inv: 'berries' }
  };

  var MILESTONES = [
    { id: 'water', name: 'Water returns', grant: 10, goal: 'Clear the inlet, repair the bank and fill the pond.' },
    { id: 'residents', name: 'First residents', grant: 15, goal: 'Stock common carp, feed them and finish a day. Opens Kreos’s house.' },
    { id: 'roles', name: 'Four feeding roles', grant: 20, goal: 'Have all four carp species in the pond.' },
    { id: 'ducks', name: 'Ducks at home', grant: 10, goal: 'Build the duck house.' },
    { id: 'wasted', name: 'Nothing wasted', grant: 15, goal: 'Plant a mulberry, recover pond mud and use it on the tree.' },
    { id: 'living', name: 'A living pond', grant: 0, goal: 'Grow the whole farm up, and keep it healthy for 5 days. Opens the market, the garage and the shops.' },
    { id: 'friends', name: 'Good neighbors', grant: 10, goal: 'Help all five visitors.' }
  ];

  function clamp(v, lo, hi) { v = Number(v); if (!isFinite(v)) v = lo; return Math.max(lo, Math.min(hi, v)); }
  // creatures with a name of their own don't take "a" or "the" in front of it
  function tidy(m) { return typeof m === 'string' ? m.replace(/\b(?:An?|The) (The|Old Gray|Old Mudwhisker|Grandmother|Old Grumbletrunk|Big Flurry)\b/g, '$1').replace(/\b(?:an?|the) (?:(The)|(Old Gray|Old Mudwhisker|Grandmother|Old Grumbletrunk|Big Flurry))\b/g, function (q, the, name) { return the ? 'the' : name; }) : m; }
  function ok(msg) { return { ok: true, msg: tidy(msg) }; }
  function no(msg) { return { ok: false, msg: tidy(msg) }; }

  function newState() {
    var fish = {};
    ORDER.forEach(function (k) { fish[k] = { n: 0, mat: 0, each: [], sick: 0, sickDays: 0 }; });
    return {
      schema: SCHEMA, day: 1, time: 0.12, coins: B.start.coins,
      inv: { pellets: B.start.pellets, grass: 0, mud: 0, eggs: 0, leaves: 0, berries: 0, materials: B.start.materials, feathers: 0, scales: 0, reeds: 0 }, berryBatches: [],
      flags: { inletClear: false, bankRepaired: false, filling: false, filled: false, full: false, fillAt: 0, filledDay: 0, halfAt: 0, everFedFish: false },
      pond: { water: 0, oxygen: 0, phyto: 0, zoo: 0, sediment: 0, welfare: 0 },
      fish: fish,
      ducks: { built: false, n: 0, access: false, nest: 0 },
      trees: [0, 1, 2].map(function () { return { planted: false, growth: 0, leaf: 0, fruit: 0, fert: false }; }),
      today: freshToday(), friends: {},
      milestones: {}, streak: 0, lastRescue: -99, completeSeen: false, introSeen: false, fishTalkSeen: false, winterTalkSeen: false, seasonTalks: {}, tricksSeen: {},
      grocery: { total: 0, tip: 0, open: 0 }, wheels: freshWheels(), folk: {}, city: freshCity(), camp: freshCamp(), garden: { veg: null, flowers: null, seeds: {}, crops: {}, sold: {}, order: null, orders: 0, barn: null }, farm: freshFarm(),
      place: 'pond', market: { sold: {}, earned: 0, looked: {}, buzz: 0 }, notebook: { friends: {}, shoppers: {} }, upgrades: {}, delivery: { packs: 0, materials: 0 }, house: { owned: {}, placed: {}, fixed: {}, workshop: 0, junk: JUNK.map(function () { return false; }), kit: 0, setup: 0, find: null, dug: 0 }, toys: [], toyNext: 1, toySales: null,
      cave: freshCave(Math.floor(Math.random() * 4294967295)), fantasy: freshFantasy(), gear: { lantern: 0, flashlight: 0 }, woods: { at: -1, seen: {}, found: 0, stick: 0, down: null },
      dead: [], bucket: 0, litter: LITTER.map(function () { return false; }),   // dead fish still in the pond; dead fish Kreos has netted and not yet buried
      money: [], books: { tx: [], sums: {} }, journal: [{ day: 1, text: 'An empty pond. A fresh start. Let’s see what we can grow together.' }]
    };
  }
  function freshToday() {
    return { feedCommon: true, feedGrass: true, feedDucks: true, aerated: false, mud: false, grass: false, topped: false, helped: false, friendUsed: false, stirred: false, skimmed: false, cleared: false, straw: false, aeratedAt: 0 };
  }

  function totalFish(s) { return ORDER.reduce(function (t, k) { return t + s.fish[k].n; }, 0); }
  function has(s, id) { return !!s.milestones[id]; }
  // common carp stop eating in water near 45°F and colder, and grass carp barely nibble, so both rest all winter and need no feed
  function carpRest(s) { return seasonRules(s).food === 0; }
  function pelletNeed(s) { return Math.ceil(s.fish.common.n / 2 * seasonRules(s).food); }
  function grassNeed(s) { return Math.ceil(s.fish.grass.n * seasonRules(s).food); }

  // ---- the money log (design section 52) ----
  // Every coin in or out goes through pay(), so the log always adds up to the coins Kreos has. Days are
  // newest first: { day, start: coins when the day's first coin moved, items: { what: coins, + or - } }.
  var MONEY = { toys: 'Toys', eggs: 'Eggs', leaves: 'Mulberry leaves', berries: 'Mulberries', fish: 'Grown fish', visitors: 'Helping visitors', recycling: 'Recycling and tidying', milestones: 'Milestones', hotel: 'The hotel', outing: 'Days out in the city', job: 'Working in the city',
    stock: 'New fish', pellets: 'Pellets', ducks: 'Duck house', trees: 'Mulberry trees', upgrades: 'Pond upgrades', home: 'House items', materials: 'Building materials', repairs: 'House repairs', workshop: 'Workshop setup', parts: 'Toy parts', treasure: 'Treasure', gear: 'Tools and gear', grocery: 'Grocer’s orders', crops: 'Vegetables and flowers', seeds: 'Seeds', garden: 'Garden and barn', land: 'The farm next door', wheels: 'Bikes and boards', bus: 'Bus fares', debug: 'Debug' };
  var MONEY_DAYS = 30;
  function pay(s, what, coins, more) {   // more: { w: who with, k: which crop or fish, x: what it was, n: how many }, for the books
    if (!coins) return;
    var d = s.money[0]; if (!d || d.day !== s.day) { d = { day: s.day, start: s.coins, items: {} }; s.money.unshift(d); s.money.length = Math.min(s.money.length, MONEY_DAYS); }
    d.items[what] = (d.items[what] || 0) + coins; if (!d.items[what]) delete d.items[what];
    if (coins > 0 && /^(crops|grocery)$/.test(what)) s.farm.sold = Math.min(1e7, s.farm.sold + coins); s.coins += coins; post(s, s.day, what, coins, more || {}, s.coins);
  }
  // ---- Kreos's books: the same coins, kept the way a small business keeps them ----
  // tx: the ledger, oldest first. { d: day, w: who it was with, t: what for (a key of MONEY), k: which crop or fish, x: words, n: how many, c: coins, + in or
  // - out, b: coins in the box afterwards }. sums: the same added up for each season, so a whole year can be read after the old lines are gone
  var BOOKWHO = { market: 'The market', grocer: 'Grocery store', hardware: 'Hardware store', bikes: 'Bike and skate shop', city: 'In the city', bus: 'On the bus', land: 'Buurman’s land', farm: 'Around the farm' }, BOOKTX = 240, BOOKSEASONS = 9;
  var BOOKKIND = { sales: ['crops', 'grocery', 'fish', 'eggs', 'leaves', 'berries', 'toys'], costs: ['seeds', 'stock', 'pellets', 'materials', 'parts', 'repairs', 'bus'], other: ['job', 'hotel', 'visitors', 'recycling', 'milestones', 'treasure', 'debug'], built: ['ducks', 'trees', 'upgrades', 'workshop', 'gear', 'garden', 'land', 'wheels'], own: ['home', 'outing'] };
  function bookWho(s, t) { return t === 'land' ? 'land' : t === 'grocery' || t === 'seeds' ? 'grocer' : t === 'wheels' ? 'bikes' : t === 'gear' || t === 'materials' && s.place === 'shops' ? 'hardware' : /^(visitors|recycling|milestones|treasure|debug|stock|repairs)$/.test(t) ? 'farm' : s.place === 'market' ? 'market' : 'farm'; }
  function bookAt(w, t) { return w !== 'farm' ? w : t === 'bus' ? 'bus' : /^(outing|job|hotel)$/.test(t) ? 'city' : t === 'toys' ? 'market' : w; }   // rooms, dinners and bus rides aren't on the farm (2.2.2)
  function bookSeason(day) { return year({ day: day }) + '-' + season({ day: day }).id; }
  function post(s, day, t, c, m, bal) {
    var B = s.books || (s.books = { tx: [], sums: {} }), w = bookAt(m.w || bookWho(s, t), t), k = m.k || '', x = m.x || '', n = m.n || 0, last = B.tx[B.tx.length - 1];
    if (last && last.d === day && last.w === w && last.t === t && last.k === k && last.x === x && last.c > 0 === c > 0) { last.n += n; last.c += c; last.b = bal; } else { B.tx.push({ d: day, w: w, t: t, k: k, x: x, n: n, c: c, b: bal }); if (B.tx.length > BOOKTX) B.tx.splice(0, B.tx.length - BOOKTX); }
    var q = bookSeason(day), Q = B.sums[q] || (B.sums[q] = {}), id = w + '|' + t + '|' + k, L = Q[id] || (Q[id] = [0, 0]); L[0] += n; L[1] += c; var ks = Object.keys(B.sums); while (ks.length > BOOKSEASONS) delete B.sums[ks.shift()];
  }
  function bookLines(s, per) {   // per: 'week', 'season' or 'year'
    var B = s.books, out = {}, add = function (w, t, k, n, c) { var id = w + '|' + t + '|' + k, L = out[id] || (out[id] = { w: w, t: t, k: k, n: 0, c: 0 }); L.n += n; L.c += c; };
    if (per === 'week') B.tx.forEach(function (x) { if (x.d > s.day - 7) add(x.w, x.t, x.k, x.n, x.c); }); else Object.keys(B.sums).forEach(function (q) { if (per === 'year' ? q.split('-')[0] === String(year(s)) : q === bookSeason(s.day)) Object.keys(B.sums[q]).forEach(function (id) { var a = id.split('|'), v = B.sums[q][id]; add(a[0], a[1], a[2], v[0], v[1]); }); });
    return Object.keys(out).map(function (id) { return out[id]; });
  }
  function booksReport(s, per) {   // the statement: sales, take away the costs of running the farm, leaves the profit. Things built to last, and things for the house, are kept apart
    var L = bookLines(s, per), R = { sum: {}, who: {}, crops: [] }, C = {};
    Object.keys(BOOKKIND).forEach(function (g) { var by = {}, neg = /^(costs|built|own)$/.test(g) ? -1 : 1; L.forEach(function (l) { if (BOOKKIND[g].indexOf(l.t) >= 0) by[l.t] = (by[l.t] || 0) + l.c * neg; }); R[g] = Object.keys(by).filter(function (t) { return by[t]; }).map(function (t) { return { id: t, name: MONEY[t], coins: by[t] }; }).sort(function (a, b) { return b.coins - a.coins; }); R.sum[g] = R[g].reduce(function (a, q) { return a + q.coins; }, 0); });
    R.profit = R.sum.sales - R.sum.costs; R.change = R.profit + R.sum.other - R.sum.built - R.sum.own;
    Object.keys(BOOKWHO).forEach(function (w) { var a = { inn: 0, out: 0, sold: [], bought: [] }; L.filter(function (l) { return l.w === w && l.c; }).sort(function (p, q) { return Math.abs(q.c) - Math.abs(p.c); }).forEach(function (l) { if (l.c > 0) { a.inn += l.c; a.sold.push(l); } else { a.out -= l.c; a.bought.push(l); } }); R.who[w] = a; });
    L.forEach(function (l) { if (!CROPS[l.k]) return; var c = C[l.k] || (C[l.k] = { k: l.k, name: CROPS[l.k].name, n: 0, sales: 0, seeds: 0 }); if (l.t === 'seeds') c.seeds -= l.c; else { c.n += l.n; c.sales += l.c; } });
    R.crops = Object.keys(C).map(function (k) { C[k].profit = C[k].sales - C[k].seeds; return C[k]; }).sort(function (a, b) { return b.profit - a.profit; }); return R;
  }
  function bookName(l) { return CROPS[l.k] ? l.t === 'seeds' ? 'Seeds: ' + CROPS[l.k].name.toLowerCase() : CROPS[l.k].name : GOODS[l.k] ? GOODS[l.k].name : l.k === 'bonus' ? 'Bonus for a finished order' : l.x || MONEY[l.t]; }
  // what came in and went out over the last few days, biggest first
  function moneySummary(s, days) {
    var inn = {}, out = {}, I = 0, O = 0;
    s.money.forEach(function (d) { if (d.day <= s.day - days) return; Object.keys(d.items).forEach(function (k) { var v = d.items[k]; if (v > 0) { inn[k] = (inn[k] || 0) + v; I += v; } else { out[k] = (out[k] || 0) - v; O -= v; } }); });
    var list = function (o) { return Object.keys(o).map(function (k) { return { id: k, name: MONEY[k], coins: o[k] }; }).sort(function (a, b) { return b.coins - a.coins; }); };
    return { earned: I, spent: O, from: list(inn), to: list(out) };
  }
  function log(s, text) {
    text = tidy(text);
    s.journal.unshift({ day: s.day, text: text });
    if (s.journal.length > 40) s.journal.length = 40;
  }

  function award(s, id) {
    if (has(s, id)) return null;
    var m = MILESTONES.filter(function (x) { return x.id === id; })[0];
    s.milestones[id] = s.day;
    pay(s, 'milestones', m.grant);
    log(s, 'Milestone: ' + m.name + (m.grant ? ' (+' + m.grant + ' coins)' : '') + '.');
    return m;
  }

  function checkMilestones(s) {
    var got = [];
    function tryAward(id, cond) { if (cond) { var m = award(s, id); if (m) got.push(m); } }
    tryAward('water', s.flags.filled);
    tryAward('residents', s.fish.common.n > 0 && s.flags.everFedFish);
    tryAward('roles', ORDER.every(function (k) { return s.fish[k].n > 0; }));
    tryAward('ducks', s.ducks.built);
    tryAward('wasted', s.trees.some(function (t) { return t.planted && t.fert; }) || s.milestones.wasted);
    tryAward('friends', FRIENDS.every(function (f) { return s.friends[f.id]; }));
    return got;
  }

  function pondAge(s) { return s.flags.filled ? s.day - (s.flags.filledDay || -99) : -1; }
  // each fish grows on its own; mat is the average, used for the pond-wide rules
  function avgMat(f) { return f.each.length ? f.each.reduce(function (a, b) { return a + b; }, 0) / f.each.length : 0; }
  function fishGrown(s) { return ORDER.every(function (k) { return s.fish[k].n > 0 && s.fish[k].mat >= B.finish.fishMat; }); }
  function farmComplete(s) {
    return fishGrown(s) && s.ducks.built &&
      s.trees.some(function (t) { return t.planted && t.growth >= B.finish.treeGrowth; }) && has(s, 'wasted');
  }

  // Today's visitor and request: chosen from the day number, so the same day always brings the same visit.
  // visitors arrive mid-morning: 9 AM on even days, noon on odd days (time 0 is 5 AM)
  function visitorTime(s) { return (s.day % 2 ? 7 : 4) / 24; }
  var VISITOR_LEAVES = 14 / 24;   // 7 PM: visitors head home (earlier in winter: at sunset)
  // Daylight through the year, as times of day (0 = 5 AM): the sun is up about 6 AM to 9 PM in
  // midsummer and about 8 AM to 5 PM in midwinter. Friends only come by between 9 AM and sunset.
  function daylight(s) { var f = Math.cos((dayOfYear(s) - 92) / 365 * Math.PI * 2); return { rise: 0.085 - 0.04 * f, set: 0.591 + 0.084 * f }; }
  var FRIENDS_FROM = 4 / 24;   // 9 AM
  // the market keeps shop from 9 AM until sunset, and never later than 8 PM (1.88). It's all outdoors
  var MARKET_OPENS = 4 / 24, MARKET_LAST = 15 / 24;
  function marketHours(s) { return { open: MARKET_OPENS, close: Math.min(MARKET_LAST, daylight(s).set) }; }
  function marketOpen(s) { var h = marketHours(s), t = s.time || 0; return t >= h.open && t < h.close; }
  function timeLabel(tm) { var m = Math.round((5 * 60 + tm * 24 * 60) / 15) * 15, h = Math.floor(m / 60) % 24, mm = m % 60; return (h % 12 || 12) + (mm ? ':' + (mm < 10 ? '0' : '') + mm : '') + (h < 12 ? ' AM' : ' PM'); }
  function marketClosedMsg(s) { var h = marketHours(s); return 'The market is closed. It’s open from 9 AM to ' + timeLabel(h.close) + ' today.'; }
  // the hardware store and the grocery store keep their own hours: 7 AM to 7 PM, all year round (since 2.2.1; it was 9 AM).
  // Kreos can be out on the street at any time. When they're closed, he just can't go in
  var SHOPS_OPEN = 2 / 24, SHOPS_CLOSE = 14 / 24;
  function shopsOpen(s) { var t = s.time || 0; return t >= SHOPS_OPEN && t < SHOPS_CLOSE; }
  function shopsClosedMsg() { return 'The shops are closed. They open at 7 in the morning, and close at ' + timeLabel(SHOPS_CLOSE) + '.'; }
  // at closing time Kreos packs up his stall and walks home
  function closeMarket(s) {
    if (s.place !== 'market' || marketOpen(s)) return null;
    var m = 'The market closed for the night, so Kreos packed up his stall and walked home.';
    s.place = 'home'; log(s, m); return m;
  }
  function visitorLeaves(s) { return Math.min(VISITOR_LEAVES, daylight(s).set); }
  // what visitors ask for follows the season (design section 36): nobody asks for what the season can't give
  function requestKinds(s) {
    var se = season(s).id, leafy = seasonLook(s).leafCover >= 0.5, planted = s.trees.some(function (t) { return t.planted; });
    var kinds = se === 'winter' ? ['pellets'] : ['grass', 'pellets'];
    if (s.ducks.built) kinds.push('eggs');
    if (berrySeason(s) && s.trees.some(function (t) { return t.growth >= 100; })) kinds.push('berries');   // only while mulberries are ripe
    if ((se === 'summer' || se === 'fall') && leafy && planted) kinds.push('leaves');
    return kinds;
  }
  // a visitor's hello: about today's weather if there is any, otherwise about the season
  var GREET = {
    hot: ['Phew! It’s a scorcher today.', 'Hot one! I could jump right in your pond.', 'Even the dragonflies are resting in this heat.'],
    rain: ['Listen to that rain on the pond!', 'Puddles everywhere! Good day for a frog.', 'A little rain never hurt a pond.'],
    leaves: ['Whoa, hold onto your hat. The wind is blowing leaves everywhere!', 'Windy! Leaves are flying all over.'],
    snow: ['Snowflakes! I caught one on my tongue.', 'Look at it come down. Everything’s white!'],
    ice: ['Brr! The pond is freezing over.', 'Careful on the ice, Kreos!'],
    spring: ['The frogs are singing again!', 'Smell that? Everything’s growing.', 'Spring is my favorite. Everything wakes up.'],
    summer: ['Did you see the fireflies last night?', 'Long days, warm water. Summer!', 'The mulberries look ready soon.'],
    fall: ['Look at those leaves. Crunch, crunch!', 'The air smells like fall.', 'The days are getting shorter.'],
    winter: ['My paws are freezing! Nice scarf, Kreos.', 'Everything is so quiet in the snow.', 'Hot cocoa weather.']
  };
  function greeting(s, id) {
    var w = weather(s), list = GREET[w ? w.id : season(s).id] || GREET[season(s).id];
    return list[(s.day + id.length) % list.length];
  }
  // what each friend can do follows the season too
  function friendHelpFor(s, id) {
    var se = season(s).id;
    if (id === 'oulik' && se === 'winter') return { label: 'Bring straw', text: 'Oulik brings straw for the duck house: the ducks stay warm and lay an egg tonight.' };
    if (id === 'slim' && se === 'fall') return { label: 'Rake leaves', text: 'Slim rakes the leaves out of the pond: no leaf sediment today, and 2 mud from the pile.' };
    if (id === 'slim' && se === 'winter') return { label: 'Sweep the ice', text: 'Slim sweeps the snow off the ice so light gets in.' };
    if (id === 'efikas' && se === 'winter') return { label: 'Break the ice', text: 'Efikas pokes a hole in the ice with that long tusk (it’s really a tooth!): fresh air gets in tonight.' };
    var f = FRIENDS.filter(function (x) { return x.id === id; })[0];
    return f ? { label: f.help, text: f.helpText } : null;
  }
  // who visits today, whatever the time: they spend the day as a visitor, not as a helper
  function visitorOfDay(s) {
    if (!has(s, 'residents')) return null;
    var f = FRIENDS[s.day % FRIENDS.length];
    if (f.id === 'efikas' && s.today.stirred) f = FRIENDS[(s.day + 1) % FRIENDS.length];   // Efikas is busy swimming in the pond, so the next friend visits instead
    return f;
  }
  function visitor(s) {
    if (!has(s, 'residents') || s.today.helped || (s.time || 0) < visitorTime(s) || (s.time || 0) >= visitorLeaves(s)) return null;
    var f = visitorOfDay(s);
    var k = requestKinds(s)[Math.floor(s.day / FRIENDS.length + s.day) % requestKinds(s).length];
    var req = JSON.parse(JSON.stringify(REQUESTS[k]));
    if (season(s).id === 'winter' && k === 'eggs') { req.qty = 1; req.reward = 8; }   // eggs are scarce in winter: one is enough, and it pays well
    return { friend: f, kind: k, req: req, greet: greeting(s, f.id) };
  }

  // once the workshop is open, everyday pond chores turn up a pond material for toys
  var SPARE = { feathers: ' Kreos saved a feather for the workshop.', scales: ' Kreos sifted out a few shed fish scales for glitter.', reeds: ' Kreos cut a reed for a toy sail.' };
  function spare(s, k) { if (!(s.house && s.house.workshop)) return ''; s.inv[k] = (s.inv[k] || 0) + 1; return SPARE[k]; }

  // ---- actions ----
  // Litter and sticks scattered around the yard at the start. Kreos tidies them one at a time:
  // sticks become building materials, cans and bottles go to recycling for a coin.
  var LITTER = [
    { kind: 'stick', x: 330, y: 522 }, { kind: 'can', x: 690, y: 442 }, { kind: 'wrapper', x: 470, y: 78 },
    { kind: 'stick', x: 620, y: 505 }, { kind: 'bottle', x: 150, y: 518 }, { kind: 'stick', x: 535, y: 95 },
    { kind: 'wrapper', x: 60, y: 360 }, { kind: 'can', x: 405, y: 522 }, { kind: 'stick', x: 250, y: 62 },
    { kind: 'wrapper', x: 772, y: 245 }, { kind: 'stick', x: 772, y: 160 }
  ];
  var A = {};
  A.pickUp = function (s, i) {
    var L = LITTER[i]; if (!L) return no('Nothing there.');
    if (s.day < 2) return no('Nothing to tidy yet.');
    if (s.litter[i]) return no('Kreos already picked that up.');
    s.litter[i] = true; var msg;
    if (L.kind === 'stick') { s.inv.materials += 1; msg = 'Picked up a stick: +1 building material.'; }
    else if (L.kind === 'wrapper') msg = 'Put a wrapper in the bin.';
    else { pay(s, 'recycling', 1); msg = 'Took a ' + L.kind + ' to recycling: +1 coin.'; }
    if (s.litter.every(Boolean)) { pay(s, 'recycling', 5); log(s, 'Tidied the whole yard.'); msg += ' The yard is spotless! +5 coins.'; }
    return ok(msg);
  };
  A.clearInlet = function (s) {
    if (s.flags.inletClear) return no('The inlet is already clear.');
    s.flags.inletClear = true; s.inv.materials += B.inletMaterials;
    log(s, 'Cleared the blocked inlet and saved ' + B.inletMaterials + ' stones and boards.');
    return ok('Inlet cleared. You recovered ' + B.inletMaterials + ' building materials.');
  };
  A.repairBank = function (s) {
    if (!s.flags.inletClear) return no('Clear the inlet first.');
    if (s.flags.bankRepaired) return no('The bank is already repaired.');
    if (s.inv.materials < B.bankCost) return no('You need ' + B.bankCost + ' materials.');
    s.inv.materials -= B.bankCost; s.flags.bankRepaired = true;
    log(s, 'Repaired the broken bank with stone and earth.');
    return ok('Bank repaired. The pond can hold water now.');
  };
  A.fillPond = function (s) {
    if (!s.flags.bankRepaired) return no('Repair the bank first, or the water will run out.');
    if (s.flags.filling || s.flags.filled) return no('The gate is already open. The pond is filling.');
    // The first fill is slow: water runs in over about two days (see flow below). Fish can
    // come once it is half full; the land around it greens up over about three days.
    s.flags.filling = true; s.flags.fillAt = s.day + (s.time || 0);
    s.pond = { water: 0, oxygen: 70, phyto: 40, zoo: 35, sediment: 10, welfare: 75 };
    log(s, 'Opened the gate. Water starts running into the dry basin.');
    return ok('The gate is open! Water is trickling in. It will take about two days to fill.');
  };
  A.stock = function (s, k) {
    var sp = SPECIES[k];
    if (!sp) return no('Unknown fish.');
    if (!s.flags.filled) return no('The pond needs water before fish.');
    if (k !== 'common' && !has(s, 'residents')) return no('Start with common carp and watch one day first.');
    if (B.fishDay[k] && s.day < B.fishDay[k]) return no((k === 'grass' ? 'The bank grass is still growing back. ' : 'The water needs more tiny plants and animals first. ') + SPECIES[k].name + ' can come on day ' + B.fishDay[k] + '.');
    if (totalFish(s) + 2 > CAPACITY) return no('The pond is full (' + CAPACITY + ' fish). Sell a mature pair to make room.');
    if (s.coins < sp.cost) return no('A pair costs ' + sp.cost + ' coins.');
    var f = s.fish[k];
    pay(s, 'stock', -sp.cost);
    f.each.push(0, 0); f.n += 2; f.mat = avgMat(f);
    log(s, 'Stocked a pair of ' + sp.name.toLowerCase() + '.');
    var m = checkMilestones(s);
    return ok('Added 2 ' + sp.name.toLowerCase() + '. ' + sp.role + (m.length ? ' Milestone: ' + m[0].name + '!' : ''));
  };
  A.sellFish = function (s, k) {
    var sp = SPECIES[k], f = s.fish[k];
    if (!sp) return no('Unknown fish.');
    if (f.n < 2) return no('No pair to sell.');
    var grown = f.each.filter(function (m) { return m >= 100; }).length;
    if (grown < 2) return no('Sell a pair once two ' + sp.name.toLowerCase() + ' are fully grown' + (grown ? ' (one is ready).' : '.'));
    f.each.sort(function (a, b) { return b - a; }); f.each.splice(0, 2); f.n -= 2; f.mat = avgMat(f); pay(s, 'fish', sp.price * 2, { k: k, n: 1 });
    log(s, 'Sold a pair of mature ' + sp.name.toLowerCase() + ' for ' + sp.price * 2 + ' coins.');
    return ok('Sold for ' + sp.price * 2 + ' coins.');
  };
  A.setFeed = function (s, which, on) {
    var key = { common: 'feedCommon', grass: 'feedGrass', ducks: 'feedDucks' }[which];
    if (!key) return no('Unknown feed.');
    s.today[key] = !!on;
    return ok(on ? 'Feeding is on for today.' : 'Feeding is off for today.');
  };
  A.buyPellets = function (s) {
    if (s.coins < B.pelletPack.cost) return no('Pellets cost ' + B.pelletPack.cost + ' coins.');
    pay(s, 'pellets', -B.pelletPack.cost); s.inv.pellets += B.pelletPack.amount;
    return ok('Bought ' + B.pelletPack.amount + ' pellets.');
  };
  // automatic pellet delivery, set up at the pond supply stall: each morning, if Kreos has less than
  // two days of pellets for the carp and the ducks, the chosen number of packs arrives and is paid for
  function pelletsPerDay(s) { return (s.fish.common.n ? pelletNeed(s) : 0) + (s.ducks && s.ducks.built ? duckFeed(s) : 0); }
  A.setDelivery = function (s, packs) {
    if (!townOpen(s)) return no('The market opens once your pond is alive.');
    if (!marketOpen(s)) return no(marketClosedMsg(s));
    var n = clamp(Math.floor(packs) || 0, 0, B.delivery.maxPacks), was = s.delivery.packs;
    if (n === was) return no(n ? 'That delivery is already set up.' : 'There is no delivery to stop.');
    s.delivery.packs = n;
    if (!n) { log(s, 'Stopped the pellet delivery.'); return ok('Pellet delivery stopped.'); }
    var m = 'Pellet delivery set: ' + n * B.pelletPack.amount + ' pellets for ' + n * B.pelletPack.cost + ' coins whenever you have less than ' + B.delivery.daysAhead + ' days of feed. It comes in the morning.';
    log(s, m); return ok(m);
  };
  // automatic building supplies, set up at the home goods stall: each morning the stall tops Kreos up to a
  // chosen number of building materials and the coins are taken automatically (design section 54)
  A.setSupplies = function (s, keep) {
    if (!townOpen(s)) return no('The market opens once your pond is alive.');
    if (!marketOpen(s)) return no(marketClosedMsg(s));
    var n = B.delivery.keep.indexOf(keep) >= 0 ? keep : 0;
    if (n === s.delivery.materials) return no(n ? 'That’s already set up.' : 'There is nothing to stop.');
    s.delivery.materials = n;
    if (!n) { log(s, 'Stopped the automatic building supplies.'); return ok('Automatic building supplies stopped.'); }
    var m = 'Automatic building supplies set: every morning Kreos is topped up to ' + n + ' building materials, for ' + B.lumber.cost + ' coins each.';
    log(s, m); return ok(m);
  };
  function deliverSupplies(s) {
    var keep = s.delivery && s.delivery.materials; if (!keep || !townOpen(s)) return null;
    var want = keep - Math.floor(s.inv.materials); if (want <= 0) return null;
    var n = Math.min(want, Math.floor(s.coins / B.lumber.cost)), m;
    if (n < 1) { m = 'The building supplies couldn’t come: they cost ' + B.lumber.cost + ' coins each and you have ' + s.coins + '.'; log(s, m); return m; }
    pay(s, 'materials', -n * B.lumber.cost); s.inv.materials += n;
    m = 'Building supplies came: ' + n + ' for ' + n * B.lumber.cost + ' coins' + (n < want ? ' (all you could afford)' : '') + '.'; log(s, m); return m;
  }
  function deliver(s) {
    var n = s.delivery && s.delivery.packs; if (!n || !townOpen(s)) return null;
    var need = pelletsPerDay(s); if (!need || s.inv.pellets >= need * B.delivery.daysAhead) return null;
    var cost = n * B.pelletPack.cost, amt = n * B.pelletPack.amount;
    if (s.coins < cost) { var m0 = 'The pellet delivery couldn’t come: it costs ' + cost + ' coins and you have ' + s.coins + '.'; log(s, m0); return m0; }
    pay(s, 'pellets', -cost); s.inv.pellets += amt;
    var m = 'The pellet delivery came: ' + amt + ' pellets for ' + cost + ' coins.'; log(s, m); return m;
  }
  A.gatherGrass = function (s) {
    if (!s.flags.filled) return no('The fodder plot needs the pond’s water first.');
    if (s.today.grass) return no('You already gathered grass today.');
    if (season(s).id === 'winter') return no('The bank grass is dormant under the snow, and the grass carp are resting. You can gather again in spring.');
    s.today.grass = true; s.inv.grass += B.grassGather;
    return ok('Gathered ' + B.grassGather + ' bundles of grass.' + spare(s, 'reeds'));
  };
  A.topUp = function (s) {
    if (s.flags.filling) return no('The gate is already open. The pond is still filling.');
    if (!s.flags.filled) return no('Fill the pond first.');
    if (s.today.topped) return no('Already topped up today.');
    if (season(s).id === 'winter') return no('The stream is frozen. Snow keeps the water up in winter; top up again in spring.');
    s.today.topped = true; s.pond.water = clamp(s.pond.water + B.topUp, 0, 100);
    return ok('Topped up the water.');
  };
  A.aerate = function (s) {
    if (!s.flags.full) return no('Wait until the pond is full to aerate it.');
    if (s.today.aerated) return no('The paddle is already running today.');
    s.today.aerated = true; s.today.aeratedAt = s.time || 0;   // when it started: the hole in the ice opens slowly from then
    return ok('The aerator paddle will run through the next day.');
  };
  // seasonal care (design section 33)
  A.skimLeaves = function (s) {
    if (!s.flags.full) return no('Wait until the pond is full.');
    if (season(s).id !== 'fall') return no('There are only leaves to skim in fall.');
    if (dayOfYear(s) < LOOK.fallFrom) return no('No leaves on the water yet. They start falling around day ' + LOOK.fallFrom + '.');
    if (s.today.skimmed) return no('Already skimmed the leaves today.');
    s.today.skimmed = true; s.inv.mud += 1;
    return ok('Skimmed the leaves off the water, so they won\u2019t rot into sediment. They go on the compost: +1 mud.');
  };
  A.clearSnow = function (s) {
    if (!s.flags.full) return no('Wait until the pond is full.');
    if (season(s).id !== 'winter') return no('There is no ice or snow on the pond.');
    var w = weather(s); if (iceCover(s) <= 0 && !(w && w.id === 'snow')) return no('No ice or snow on the pond today.');
    if (s.today.cleared) return no('Already cleared the snow today.');
    s.today.cleared = true;
    return ok('Swept the snow off the ice. Light gets in, so the tiny plants keep making oxygen.');
  };
  A.recoverMud = function (s) {
    if (!s.flags.full) return no('Wait until the pond is full to recover mud.');
    if (s.today.mud) return no('One mud recovery per day.');
    if (season(s).id === 'winter') return no('The water is too cold to dig in, even though the bottom never freezes: the deepest water stays near 39°F. Recover mud again in spring.');
    if (s.pond.sediment < B.mud.minSediment) return no('Not enough sediment to recover yet.');
    s.today.mud = true;
    s.pond.sediment = clamp(s.pond.sediment - B.mud.sedimentRemoved, 0, 100);
    s.inv.mud += B.mud.mudGained;
    log(s, 'Recovered rich mud from the pond bottom.');
    return ok('Recovered ' + B.mud.mudGained + ' mud. Less sediment means more oxygen.' + spare(s, 'scales'));
  };
  A.buildDucks = function (s) {
    if (s.ducks.built) return no('The duck house is already built.');
    if (!has(s, 'residents')) return no('Watch your first fish for a day before adding ducks.');
    if (pondAge(s) < B.unlock.ducks) return no('Let the pond settle first. Ducks can come on day ' + (s.flags.filledDay + B.unlock.ducks) + '.');
    if (s.coins < B.duckHouse.cost) return no('The duck house costs ' + B.duckHouse.cost + ' coins.');
    pay(s, 'ducks', -B.duckHouse.cost); s.ducks.built = true; s.ducks.n = B.duckHouse.flock;
    log(s, 'Built the duck house. A small flock moved in.');
    checkMilestones(s);
    return ok('Ducks at home! They lay eggs when fed.');
  };
  A.duckAccess = function (s, on) {
    if (!s.ducks.built) return no('Build the duck house first.');
    s.ducks.access = !!on;
    return ok(on ? 'Ducks can swim in the pond. More food for plankton, more load on oxygen.' : 'Ducks stay on the bank.');
  };
  A.plantTree = function (s, i) {
    var t = s.trees[i];
    if (!t) return no('No tree site there.');
    if (!s.flags.filled) return no('Restore the pond first.');
    if (t.planted) return no('A mulberry already grows here.');
    if (season(s).id === 'winter') return no('The ground is frozen hard. Plant a mulberry in spring.');
    if (s.coins < B.tree.cost) return no('A mulberry costs ' + B.tree.cost + ' coins.');
    pay(s, 'trees', -B.tree.cost); t.planted = true; t.growth = 10; t.leaf = 0;
    log(s, 'Planted a mulberry tree.');
    return ok('Planted a mulberry.');
  };
  // Kreos nets every dead fish out of the pond, then buries them at the roots of a mulberry
  // (fish make good fertilizer) or, with no tree yet, by the crop bed.
  A.netDead = function (s) {
    if (!s.dead.length) return no('There are no dead fish in the pond.');
    var n = s.dead.length; s.bucket += n; s.dead = [];
    log(s, 'Netted ' + (n > 1 ? n + ' dead fish' : 'a dead fish') + ' out of the pond.');
    return ok('Netted ' + (n > 1 ? n + ' dead fish' : 'the dead fish') + ' out of the pond.');
  };
  A.buryDead = function (s, i) {
    if (!s.bucket) return no('Net the dead fish out first.');
    var t = s.trees[i], n = s.bucket; s.bucket = 0;
    if (t && t.planted) { t.fert = true; log(s, 'Buried dead fish under a mulberry.'); return ok('Buried ' + (n > 1 ? 'the fish' : 'the fish') + ' under the mulberry. It will feed the tree like pond mud does.'); }
    log(s, 'Buried dead fish by the crop bed.'); return ok('Buried the fish by the crop bed.');
  };
  A.fertilize = function (s, i) {
    var t = s.trees[i];
    if (!t || !t.planted) return no('Plant a mulberry here first.');
    if (t.fert) return no('This tree already has mud for the next day.');
    if (season(s).id === 'winter') return no('The ground is frozen hard. Spread mud on the trees again in spring.');
    if (s.inv.mud < 1) return no('Recover mud from the pond first.');
    s.inv.mud -= 1; t.fert = true;
    log(s, 'Spread pond mud around a mulberry.');
    var m = checkMilestones(s);
    return ok('Pond mud feeds the tree.' + (m.length ? ' Milestone: ' + m[0].name + '!' : ''));
  };
  A.harvestTree = function (s, i) {
    var t = s.trees[i];
    if (!t || !t.planted) return no('No tree here.');
    // a grown tree keeps its size; picking takes its leaves, which grow back over a few days
    if (t.growth < 100) return no('This mulberry is ' + Math.floor(t.growth) + '% grown.');
    if (seasonLook(s).leafCover < 0.5) return no('The mulberry has dropped its leaves for winter. New leaves come in spring.');
    if (t.leaf < 100) return no('The leaves are growing back: ' + Math.floor(t.leaf) + '% ready.');
    t.leaf = 0; s.inv.leaves += B.tree.leaves;
    return ok('Picked ' + B.tree.leaves + ' bundles of leaves.');
  };
  A.pickBerries = function (s, i) {
    var t = s.trees[i];
    if (!t || !t.planted) return no('No tree here.');
    if (t.growth < 100) return no('Only a full-grown mulberry has fruit.');
    if (!berrySeason(s)) return no('Mulberries ripen in July and August (days ' + BERRY.from + ' to ' + BERRY.to + ' of the year).');
    if (t.fruit < 100) return no('The mulberries are ripening: ' + Math.floor(t.fruit) + '% ready. Mud makes them ripen faster.');
    t.fruit = 0; berryBatches(s); s.inv.berries += BERRY.cups; s.berryBatches.push({ day: s.day, n: BERRY.cups });
    return ok('Picked ' + BERRY.cups + ' cups of mulberries. They keep 2 days, so sell them at the market soon.');
  };
  A.collectEggs = function (s) {
    if (!s.ducks.built) return no('Build the duck house first.');
    if (s.ducks.nest < 1) return no('No eggs in the nest yet. Fed ducks lay overnight.');
    var n = s.ducks.nest; s.inv.eggs += n; s.ducks.nest = 0;
    return ok('Collected ' + n + ' egg' + (n > 1 ? 's' : '') + '. Keep them for visitors or sell them.' + spare(s, 'feathers'));
  };
  A.sellEggs = function (s) {
    if (s.inv.eggs < 1) return no('No eggs to sell.');
    var c = s.inv.eggs * B.sell.eggs; pay(s, 'eggs', c); s.inv.eggs = 0;
    return ok('Sold eggs for ' + c + ' coins.');
  };
  A.sellLeaves = function (s) {
    if (s.inv.leaves < 1) return no('No leaves to sell.');
    var c = s.inv.leaves * B.sell.leaves; pay(s, 'leaves', c); s.inv.leaves = 0;
    return ok('Sold leaves for ' + c + ' coins.');
  };
  A.helpVisitor = function (s) {
    var v = visitor(s);
    if (!v) return no(s.today.helped ? 'You already helped today’s visitor.' : (s.time || 0) >= visitorLeaves(s) && has(s, 'residents') ? 'Today’s visitor has gone home. Someone new comes tomorrow.' : 'No visitor yet. Visitors come once your first fish settle in.');
    if (s.inv[v.req.inv] < v.req.qty) return no(v.friend.name + ' needs ' + v.req.qty + ' ' + v.req.label + '. You have ' + Math.floor(s.inv[v.req.inv]) + '.');
    s.inv[v.req.inv] -= v.req.qty; pay(s, 'visitors', v.req.reward); s.today.helped = true;
    var first = !s.friends[v.friend.id]; s.friends[v.friend.id] = true;
    var said = 'Gave ' + v.friend.name + ' ' + v.req.qty + ' ' + v.req.label + '. ' + v.friend.name + ' paid ' + v.req.reward + ' coins' + (first ? ' and is now a friend who can help back.' : ' and says thanks.'); log(s, said);
    var m = checkMilestones(s);
    var res = ok(v.friend.name + ' says thanks! +' + v.req.reward + ' coins.' + (first ? ' ' + v.friend.name + ' can help you now (Friends).' : '') + (m.length ? ' Milestone: ' + m[0].name + '!' : ''));
    res.undo = { inv: v.req.inv, qty: v.req.qty, reward: v.req.reward, id: v.friend.id, first: first, said: said, label: v.req.label, ms: m.map(function (x) { return x.id; }) };
    return res;
  };
  // the visitor left before Kreos got there: nothing was traded after all
  function undoHelp(s, u) {
    s.inv[u.inv] += u.qty; pay(s, 'visitors', -Math.min(s.coins, u.reward), { x: 'A visitor left before the trade' }); s.today.helped = false;
    if (u.first) s.friends[u.id] = false;
    u.ms.forEach(function (id) { var m = MILESTONES.filter(function (x) { return x.id === id; })[0]; if (m) pay(s, 'milestones', -Math.min(s.coins, m.grant)); delete s.milestones[id]; });
    var at = -1, who = FRIENDS.filter(function (x) { return x.id === u.id; })[0]; s.journal.some(function (q, i) { if (q.day === s.day && q.text === u.said) at = i; return at >= 0; }); if (at >= 0) s.journal.splice(at, 1);   // it didn't happen, so the journal shouldn't say that it did (2.2.2)
    log(s, (who ? who.name : 'The visitor') + ' had to go home before Kreos got there' + (u.label ? ' with the ' + u.label : '') + ', so there was no trade today.');
  }
  A.friendHelp = function (s, id) {
    var f = FRIENDS.filter(function (x) { return x.id === id; })[0];
    if (!f) return no('Unknown friend.');
    if (!s.friends[id]) return no('Help ' + f.name + ' first, when ' + f.name + ' visits.');
    if (id === 'cogi') return no('Cogi’s forecast is shown on the Friends tab.');
    var vd = visitorOfDay(s); if (vd && vd.id === id) return no(f.name + ' is today’s visitor, so ' + f.name + ' can’t help as a friend today. Ask again tomorrow.');
    if ((s.time || 0) < FRIENDS_FROM) return no('Friends don’t come by before 9 AM. Ask again later this morning.');
    if ((s.time || 0) >= daylight(s).set) return no('The sun has set, so friends won’t come to the pond now. Ask again tomorrow after 9 AM.');
    if (s.today.friendUsed) return no('One friend can help each day. Ask again tomorrow.');
    if (!s.flags.filled) return no('Restore the pond first.');
    var se = season(s).id, H = friendHelpFor(s, id);
    if (id === 'slim' && se !== 'fall' && se !== 'winter' && s.pond.sediment < 4) return no('There is no mud left to haul.');
    if (id === 'slim' && se === 'fall' && dayOfYear(s) < LOOK.fallFrom) return no('No leaves in the pond yet. They start falling around day ' + LOOK.fallFrom + '.');
    if (id === 'slim' && se === 'winter' && iceCover(s) <= 0 && !(weather(s) && weather(s).id === 'snow')) return no('No ice or snow to sweep today.');
    if (id === 'oulik' && se === 'winter' && !s.ducks.built) return no('Oulik’s straw is for the duck house. Build it first.');
    s.today.friendUsed = true;
    if (id === 'oulik') { if (se === 'winter') s.today.straw = true; else s.inv.grass += 6; }
    if (id === 'slim') {
      if (se === 'fall') { s.today.skimmed = true; s.inv.mud += 2; }
      else if (se === 'winter') s.today.cleared = true;
      else { s.pond.sediment = clamp(s.pond.sediment - 12, 0, 100); s.inv.mud += 2; }
    }
    if (id === 'efikas') { if (se === 'winter' && iceCover(s) > 0) { s.today.aerated = true; s.today.aeratedAt = s.time || 0; } else s.today.stirred = true; }
    if (id === 'kwaai') s.inv.pellets += 5;
    log(s, f.name + ' helped: ' + H.text.replace(/^[A-Z][a-z]+ /, ''));   // the season's version of the help
    return ok(H.text);
  };

  // how long the walk takes, in minutes (1.88). Everything is on one road, with the house in the middle: the pond and the woods one way, and the market and the shops the other
  var WALKAT = { forest: -8, pond: -3, home: 0, garage: 0, garden: 1, market: 10, shops: 15 };
  function walkMins(from, to) { if (WALKAT[to] === undefined) return 0; return Math.abs(WALKAT[to] - (WALKAT[from === 'cave' ? 'forest' : from] || 0)); }
  A.travel = function (s, to) {
    var P = PLACES[to]; if (!P) return no('There is no such place on the map.');
    if (to === 'village') return no('There is no such place on the map.');
    if (s.place === to) return no('Kreos is already at ' + P.name + '.');
    if (s.cave.dream) return no('Kreos is dreaming. Wake up first.');
    if (to === 'cave') {   // once found, Kreos can head straight to the cave; the walk through the woods still takes its time
      if (!(s.woods && s.woods.found)) return no('The cave is somewhere in the woods. Explore the woods to find it.');
      if (s.place === 'forest' && woodsTile(s).cave) return no('Kreos is already at the cave.');
      var Wc = woodsMap(s.cave.seed), steps = (Wc.tiles[Wc.cave].depth + 1) / (canRide(s) ? 2 : 1);   // through the gate, then clearing by clearing
      if (s.place === 'cave') { s.cave.at = -1; s.cave.guard = false; s.cave.wild = null; }
      s.place = 'forest'; s.woods.at = Wc.cave; s.woods.seen[Wc.cave] = true;
      var rode = canRide(s), rc = ok(rode ? 'Kreos rode through the woods to the cave.' : 'Kreos walked through the woods to the cave.'); rc.steps = steps; rc.rode = rode; return rc;
    }
    if (to === 'camp') return no('The bus to the trailhead stops at the shopping center.'); if (s.place === 'camp') return no('It’s much too far to walk. The number 4 bus goes back from the trailhead.'); if (s.place === 'city') return no('It’s much too far to walk. The bus goes back from the stop by the clock tower.'); if (to === 'city') return no('The bus to the city stops at the shopping center.');
    if (to === 'home' && !homeOpen(s)) return no('Kreos’s house opens once the first fish have settled in.');
    if (to !== 'pond' && to !== 'forest' && to !== 'home' && !townOpen(s)) return no((to === 'garage' ? 'The garage' : to === 'shops' ? 'The shopping center' : 'The market') + ' opens once your pond is alive.');
    if (to === 'garden' && !groceryOpen(s)) return no('There is only grass beside the house for now.');
    if (to === 'market' && !marketOpen(s)) return no(marketClosedMsg(s));
    if (to === 'market' && (s.time || 0) + walkMins(s.place, to) / 1440 >= marketHours(s).close) return no('It’s a ' + walkMins(s.place, to) + '-minute walk, and the market closes at ' + timeLabel(marketHours(s).close) + '. It would be shut before Kreos got there.');
    if (s.place === 'cave') { s.cave.at = -1; s.cave.guard = false; }
    if (to === 'forest') { var Ws = woodsMap(s.cave.seed).start; s.woods.at = Ws; s.woods.seen[Ws] = true; }
    dragonMet(s, s.place); s.place = to; dragonMet(s, to); dropStick(s); var egged = eggHome(s); if (egged) { var re = ok(egged); re.egg = true; return re; } var leafed = leafHome(s); if (leafed) return ok(leafed);
    if (to === 'market' && !s.grocery.tip && s.grocery.total >= GROCERY.goal) return groceryTip(s, ok('Kreos walked to the market.'));
    if (wheelsDue(s)) { wheelsHear(s); var rw = ok(''); rw.msg = ({ garden: 'Kreos went out to the garden.', pond: 'Kreos walked back to the pond.', home: 'Kreos walked home.', garage: 'Kreos went to the garage.', forest: 'Kreos went through the back gate into the woods.', shops: 'Kreos walked to the shopping center.' })[to] || 'Kreos walked to the market.'; rw.wheels = true; return rw; }
    return ok(to === 'garden' ? 'Kreos went out to the garden.' : to === 'pond' ? 'Kreos walked back to the pond.' : to === 'home' ? 'Kreos walked home.' : to === 'garage' ? 'Kreos went to the garage.' : to === 'forest' ? 'Kreos went through the back gate into the woods.' : to === 'shops' ? 'Kreos walked to the shopping center.' : 'Kreos walked to the market.');
  };
  // with the treasure map from the garage, Kreos digs at the X by the pond's back gate (once per farm)
  function treasureReady(s) { return s.house.find === 'map' && !s.house.dug; }
  A.digTreasure = function (s) {
    if (s.house.find !== 'map') return no('Kreos needs a map to know where to dig.');
    if (s.house.dug) return no('Kreos already dug up the treasure.');
    s.house.dug = s.day; pay(s, 'treasure', TREASURE.coins);
    log(s, 'Dug up an old tin chest by the back gate: ' + TREASURE.coins + ' old coins and a brass compass that points into the woods.');
    return ok('Dug up an old tin chest! +' + TREASURE.coins + ' coins and a brass compass.');
  };
  A.woodsMove = function (s, dir) {
    var T = woodsTile(s), to = T.doors[dir]; if (to === undefined) return no('The trees are too thick that way.');
    if (!s.woods) s.woods = { at: T.id, seen: {} };
    s.woods.at = to; s.woods.seen[to] = true;
    var N = woodsMap(s.cave.seed).tiles[to], first = !s.woods.found && N.cave;
    if (N.cave) s.woods.found = s.woods.found || s.day;
    if (first) log(s, 'Found a cave in the woods!');
    var r = ok(first ? 'What’s that in the rocks? A cave!' : 'Kreos walked ' + { n: 'north', s: 'south', e: 'east', w: 'west' }[dir] + ' through the trees.'); r.found = first; return r;
  };
  // the woods are one big wood to wander through: walking into another clearing's part of it, whichever way
  A.woodsEnter = function (s, id) {
    var Wm = woodsMap(s.cave.seed), N = Wm.tiles[id]; if (typeof id !== 'number' || !N) return no('There’s no such place in the woods.');
    if (!s.woods) s.woods = { at: Wm.start, seen: {}, found: 0 };
    s.woods.at = id; s.woods.seen[id] = true;
    var first = !s.woods.found && N.cave; if (N.cave) s.woods.found = s.woods.found || s.day;
    if (first) log(s, 'Found a cave in the woods!');
    var r = ok(first ? 'What’s that in the rocks? A cave!' : 'Kreos wandered on through the trees.'); r.found = first; return r;
  };
  // a stick from the ground in the woods, one in each clearing: in the cave it's a sword or a magic wand. Kreos
  // keeps it while he's in the woods or the cave, and leaves it by the gate when he goes
  A.pickStick = function (s, id) {
    if (id === undefined) id = s.woods.at; if (typeof id !== 'number' || !woodsMap(s.cave.seed).tiles[id]) return no('There’s no stick there.');
    if (s.woods.stick) return no('Kreos already has a good stick.');
    s.woods.stick = id + 1; s.woods.down = null;
    return ok('Kreos picked up a good, straight stick. In the cave, it could be a sword or a magic wand!');
  };
  // putting it down: it lies where Kreos stands until he picks one up again or leaves the woods
  A.putStick = function (s, x, y) {
    if (!s.woods.stick) return no('Kreos isn’t carrying a stick.');
    s.woods.down = x >= 0 && y >= 0 && x < 1e5 && y < 1e5 ? { id: s.woods.stick - 1, x: Math.round(x), y: Math.round(y) } : null; s.woods.stick = 0;
    return ok('Kreos put the stick down. He can pick it up again any time.');
  };
  function dropStick(s) { if (s.place !== 'forest' && s.place !== 'cave' && s.woods) { s.woods.stick = 0; s.woods.down = null; } }
  // into the cave from the woods: with a stick, as a warrior or a magician, or empty-handed to look around
  A.enterCave = function (s, role) {
    if (ROLES.indexOf(role) < 0) return no('Pick warrior, magician or explorer first.');
    if (!woodsTile(s).cave) return no('There’s no cave here. Explore the woods to find it.');
    if (role !== 'explorer' && !s.woods.stick) return no('Kreos needs a stick to play a ' + role + '. Look on the ground in the woods.');
    var c = s.cave; c.role = role; c.hp = maxHp(s); c.at = caveMap(c.seed).start; c.seen[c.at] = true; c.foeHp = 0; c.guard = false; c.wild = null; c.summoned = false; delete c.fx;
    s.place = 'cave';
    if (deepOpen(s) && !s.fantasy.saddle) return ok('The ground shook. Where the tear had landed, the floor slid open, and light came up from far below!');
    return ok(role === 'explorer' ? 'Kreos stepped into the cave to look around.' : 'Kreos held up his stick and stepped into the cave as a ' + role + '!');
  };
  // the dragon egg is a second way into the make-believe world (issue #73): at night, at home, Kreos dreams himself
  // there. The same world as in the cave, but he can't just explore, and waking up puts him back in bed.
  // the dream starts in a village, where Kreos is safe and his hearts fill up again
  function toVillage(s) { var c = s.cave; c.at = -1; c.hp = maxHp(s); c.foeHp = 0; c.guard = false; c.wild = null; c.summoned = false; delete c.fx; s.place = 'village'; toPlace(s, 'world', realmMap(s.realm.seed, 'world').start); }
  A.wakeUp = function (s) {
    if (!s.cave.dream) return no('Kreos is already awake.'); if (s.realm && s.realm.elf.camp) { var Bd = s.realm.elf.bed, wh = Bd ? Bd.p : 'camp'; campWake(s); return ok({ home: 'Kreos woke up in his own bed. It smelled of lanterns, only for a second.', sofa: 'Kreos woke up on Vinnig’s sofa, and took the first bus home.', city: 'Kreos woke up in the hotel. It took him a moment to remember which one.', forest: 'Kreos woke up in his sleeping bag, under the trees. They were just ordinary trees.', cave: 'Kreos woke up in his sleeping bag, in the cave. It was very quiet.' }[wh] || 'Kreos woke up in camp. The stars were all back where they belong.'); }
    s.cave.at = -1; s.cave.guard = false; s.cave.foeHp = 0; s.cave.wild = null; s.cave.dream = false; if (s.realm) { s.realm.foe = null; s.realm.retry = null; } s.place = 'home'; return ok(workOut(s) || 'Kreos woke up in his own bed. What a dream! ' + (s.fantasy.dragon ? dragonName(s).replace(/^t/, 'T') + (dragonLeft(s) ? ' is far away, but the eggshell is still humming.' : dragonPlace(s) === 'garden' ? ' is still humming, out in the barn.' : ' is right there beside him.') : 'The egg is still glowing.'));
  };
  // the Gear Maker's stall in the village
  A.buyKit = function (s, id) {
    var F = s.fantasy, T = KIT[id]; if (!T || T.best) return no('The Gear Maker doesn’t have that.');
    if (realmNear(s) !== 'kit') return no('The Gear Maker’s shop is in the village.');
    if (F.kit[id]) return no('Kreos already has the ' + T.name.toLowerCase() + '.');
    if (level(s) < T.level) return no('“Come back at level ' + T.level + ',” said the Gear Maker. Kreos is at level ' + level(s) + '.');
    if (F.coins < T.cost) return no('The ' + T.name.toLowerCase() + ' costs ' + T.cost + ' fantasy coins. Kreos has ' + F.coins + '.');
    F.coins -= T.cost; F.kit[id] = s.day; if (T.slot === 'holder') return ok('“Three pockets, three charms!” said the Gear Maker. Kreos can wear up to three charms now.'); if (T.slot === 'charm' && F.wear.charm && F.kit.holder) { var free = ['charm2', 'charm3'].filter(function (q) { return !F.wear[q]; })[0]; if (free) { F.wear[free] = id; s.cave.hp = maxHp(s); return ok('“Made to measure!” said the Gear Maker. Kreos tucked the ' + T.name.toLowerCase() + ' into the charm holder.'); } } F.wear[T.slot] = id; s.cave.hp = maxHp(s);   // (in the village his hearts are always full)
    return ok('“Made to measure!” said the Gear Maker. Kreos put on the ' + T.name.toLowerCase() + '.');
  };
  // put something on, or take it off (id null)
  A.wearKit = function (s, slot, id) {
    var F = s.fantasy; if (!makeBelieve(s)) return no('That’s make-believe gear. Kreos wears it as a warrior or a magician.');
    if (SLOTS.indexOf(slot) < 0 || (id && (!KIT[id] || KIT[id].slot !== slotKind(slot) || !F.kit[id]))) return no('Kreos doesn’t have that.');
    if (slot !== 'charm' && slotKind(slot) === 'charm' && !F.kit.holder) return no('Kreos needs a charm holder for more than one charm. The Gear Maker sells them.');
    if (id) SLOTS.forEach(function (q) { if (q !== slot && F.wear[q] === id) F.wear[q] = null; });   // one charm can't be in two pockets
    if (caveFoe(s)) return no('Not in the middle of a battle!');
    var full = s.cave.hp >= maxHp(s); F.wear[slot] = id || null; s.cave.hp = full && s.place === 'village' ? maxHp(s) : Math.min(s.cave.hp, maxHp(s));
    return ok(id ? 'Kreos put on the ' + KIT[id].name.toLowerCase() + '.' : 'Kreos took it off.');
  };
  A.enterDream = function (s, role) {
    if (!s.fantasy.egg) return no('Kreos has no glowing egg yet.');
    if (s.place !== 'home') return no('The egg is in Kreos’s bedroom.');
    if (role !== 'warrior' && role !== 'magician') return no('Pick warrior or magician for the dream.');
    var c = s.cave; if (!s.realm) s.realm = freshRealm(c.seed); s.realm.trip++; c.role = role; c.dream = true; toVillage(s);   // the realm is made the first time, and kept
    var Dn = s.fantasy.dragon; return ok((Dn && Dn.left ? 'Far away, ' + Dn.name + ' hummed, and the eggshell hummed along' : Dn ? (Dn.name || 'The baby dragon') + (dragonPlace(s) === 'garden' ? ' hummed out in the barn, so low that Kreos felt it in his toes' : ' curled up close, and hummed') : 'The egg glowed brighter and brighter') + ', and Kreos drifted into the Imagination Realm as a ' + role + '!');
  };
  A.leaveCave = function (s) {
    s.cave.at = -1; s.cave.guard = false; s.cave.foeHp = 0; s.cave.wild = null; s.place = 'forest';
    return ok('Kreos came back out of the cave, blinking in the daylight.');
  };
  A.caveMove = function (s, dir, roll) {
    var c = s.cave, R = caveRoom(s); if (!R) return no('Kreos isn’t in the cave.');
    if (caveFoe(s)) return no('The ' + CREATURES[caveFoe(s)].name + ' is in the way!');
    var to = dir === 'd' && R.id === caveMap(c.seed).start && deepOpen(s) ? 90 : R.doors[dir]; if (to === undefined) return no('There is only rock that way.');
    if (to === 97 && R.deep === 'door' && !doorOpen(s)) return no(stonesRead(s) < DEEPSTONES.length ? 'The stone door is shut. It has four round hollows, one for each of the dragon’s memories. ' + (stonesRead(s) ? 'Kreos has ' + stonesRead(s) + ' of the 4.' : 'Kreos hasn’t found any yet.') + ' Old paintings down here are holding on to them.' : 'Kreos has all four memories. The stone door is waiting for them, in the right order.');
    var N = caveAt(c.seed, to);
    if (N.dark && !hasLight(s)) return no('It is pitch dark that way. Kreos needs a lantern or a flashlight from the hardware store to go deeper.');
    c.at = to; c.seen[to] = true; c.guard = false; c.wild = null; c.summoned = false; delete c.fx;
    // make-believe creatures also wander the tunnels: sometimes one pops up in a room, more often deeper in
    var r2 = typeof roll === 'number' ? (roll * 9.73) % 1 : 1;
    if (c.role !== 'explorer' && !N.deep && !caveFoe(s) && !N.chest && to !== caveMap(c.seed).start && r2 < Math.min(0.45, 0.2 + N.depth * 0.05)) c.wild = { at: to, kind: CREATURE_ORDER[Math.floor(((roll * 31.7) % 1) * CREATURE_ORDER.length)] };
    var f = caveFoe(s), msg = 'Kreos tiptoed ' + { n: 'north', s: 'south', e: 'east', w: 'west' }[dir] + '.';
    if (N.deep) msg = N.say || (s.fantasy.saddle ? 'Only an empty stone now, and the light from the tear.' : 'Something is waiting on a stone, in the middle of all that light.'); if (N.deep === 'door' && c.hp < maxHp(s)) { c.hp = maxHp(s); msg += ' Kreos washed his face in the pool, and all his hearts came back.'; } if (!N.deep && R.deep) msg = 'Kreos climbed back up into the old cave.';
    if (c.role === 'explorer' && N.chest) msg = 'The deepest part of the cave. Just rocks and a drip, drip, drip. Pretending might turn up something more.';
    if (f) {
      c.foeHp = foeHp(s, f); calm(c); msg = (N.deep ? f === 'kraken' ? 'The black water rose. ' : 'The paint on the wall moved, and something stepped out of it. ' : '') + 'A ' + CREATURES[f].name + '! ' + CREATURES[f].text.charAt(0).toUpperCase() + CREATURES[f].text.slice(1) + '.';
      if (!s.fantasy.met[f]) { s.fantasy.met[f] = s.day; msg += ' (New in the bestiary!)'; }
      var B2 = buddy(s), flyer = B2 && B2.parts.indexOf('wings') >= 0;
      if (N.dark && !(s.gear && s.gear.lantern) && flyer) msg += ' ' + B2.name + ' spotted it first, so it couldn’t sneak up.';
      else if (N.dark && !(s.gear && s.gear.lantern)) {   // the flashlight points ahead, so something can come at Kreos from the side
        var hitR = typeof roll === 'number' ? roll : 0.5; if (hitR < 0.5) { var jd = hurt(s, c, 1); c.hp = Math.max(1, c.hp - jd); msg += jd ? ' It jumped out of the dark! −1 heart.' : ' It jumped out of the dark, but the armor took it!'; }
      }
    } else if (N.chest && !c.chest) msg = 'A treasure chest, glittering in the light!';
    var r = ok(msg); r.foe = f; return r;
  };
  // one round of pretend battle: Kreos's move, then the creature's. roll (0 to 1) picks the spark's size and whether the creature misses
  // what a beaten creature leaves behind, at random. luck: four numbers from 0 to 1 (without them: its usual coins and
  // piece). Always some coins, half to one and a half times the usual; three times in four its piece, now and then
  // two; sometimes a potion; rarely a companion part. The boss always leaves at least one piece
  function caveDrop(f, luck) {
    var K = CREATURES[f], L = luck || [0.5, 0.5, 1, 1], min = Math.max(1, Math.ceil(K.fc * 0.5)), max = Math.round(K.fc * 1.5), n = K.pieces || 1;
    var part = L[3] < (K.boss ? 0.35 : 0.06) ? PART_ORDER[Math.floor(L[3] / (K.boss ? 0.35 : 0.06) * PART_ORDER.length)] : null;
    return { coins: luck ? min + Math.floor(L[0] * (max - min + 1)) : K.fc, pieces: !luck ? n : K.boss ? 1 + Math.floor(L[1] * 3) : L[1] < 0.25 ? 0 : L[1] < 0.87 ? 1 : 2, potion: L[2] < 0.14 ? 1 : 0, part: part };
  }
  // how dark it is where Kreos stands: 0 in a lit room, then 1, 2, 3... the deeper he goes. A lantern only lights so much
  function darkness(s) { if (s.place === 'village') return s.realm && s.realm.map === 'deepmine' ? (mineLit(s) ? 0 : kit(s, 'light') ? 1 : 3) : kit(s, 'light') || !s.realm ? 0 : vaultOf(s.realm.map) ? vaultOf(s.realm.map).dark : pathOf(s.realm.map) ? pathOf(s.realm.map).dark + 1 : ({ d1: 1, d2: 2 }[s.realm.map] || 0); var R = caveRoom(s); return R && R.dark ? Math.max(1, R.depth - CAVE.darkFrom + 1) : 0; }
  // the chance that a swing or a spell misses in the dark: 22% in the first dark room with a lantern and 12% more each
  // room deeper; 12% more with only a flashlight's narrow beam. A companion always finds its mark
  function missChance(s) { var d = darkness(s); if (s.place === 'village') return d * 0.1; return d ? Math.min(0.55, 0.1 + 0.12 * d + (s.gear && s.gear.lantern ? 0 : 0.12)) : 0; }
  function calm(c) { delete c.wind; delete c.dizzy; }
  // the seven miners, in the battle with Emberjaw: after every move Kreos makes, the next one in line does something. Halfway through, Emberjaw swallows the torchlight (c.dim), and
  // it's hard to hit anything until Quartz's lamp comes round
  // once they're free, the miners go with Kreos: in the Deep Mines, and up in Under-Peak, until the King is home (1.48). In every fight, they take turns
  function crewOf(s) { var R = s.realm; return R && (R.map === 'deepmine' || R.map === 'underpeak') && !R.dwarf.throne ? MINERS.map(function (q, i) { return i; }).filter(function (i) { return R.dwarf.miners[i]; }) : []; }
  function crewHelp(s, c, f) {
    var L = crewOf(s), boss = f === 'emberjaw', nm = boss ? 'Emberjaw' : 'the ' + CREATURES[f].name, Nm = nm.charAt(0).toUpperCase() + nm.slice(1); if (!L.length) return '';
    var up = Math.floor(level(s) / 2), turns = Math.max(3, L.length), at = (c.crew || 0) % turns, i = L[at], q = MINERS[i], full = foeHp(s, f), out = ' ', hit = function (n) { n = boss ? n + up : Math.ceil((n + up) / 2); n = Math.min(n, c.foeHp); did.dmg = n; c.foeHp = Math.max(0, c.foeHp - n); return '−' + n + '.'; }; if (c.foeHp <= 0) return ''; if (!q) { c.crew = at + 1; delete c.crewed; return ''; }   // with only one or two along, they rest between turns
    var did = c.help = { i: i, kind: q.help }, hp0 = c.hp;   // for the picture: who helped, and what it did (1.50)
    if (q.help === 'water') out += 'Mica threw a whole bucket of water. TSSSS! ' + hit(5); else if (q.help === 'hammer') out += 'Pumice ran in, shouting, and swung the hammer: ' + hit(8); else if (q.help === 'spark') out += 'Topaz threw a lump of emberglass, ' + (boss ? 'right between the teeth. BOOM! ' : 'and never misses. BOOM! ') + hit(10);
    else if (q.help === 'wall') { c.guard = true; out += 'Basalt stepped in front of Kreos with a slab of stone.'; } else if (q.help === 'soup') { var h = Math.min(2, maxHp(s) - c.hp); c.hp += h; out += h ? 'Gneiss gave Kreos a spoonful of soup: +' + h + (h > 1 ? ' hearts.' : ' heart.') : 'Gneiss offered soup, but Kreos’s hearts are full.'; }
    else if (q.help === 'lamp') { delete c.dim; c.dizzy = true; out += 'Quartz opened the lamp, all the way. Too much light! ' + Nm + ' is dizzy.'; } else { c.fx = c.fx || {}; c.fx.ice = 1; out += boss ? 'Jasper threw the rope, and tied Emberjaw’s jaw shut!' : 'Jasper threw the rope, and tied up ' + nm + '!'; }
    if (c.hp > hp0) did.heal = c.hp - hp0; c.crewed = i; c.crew = at + 1; if (boss && !c.fury && c.foeHp > 0 && c.foeHp <= full / 2) { c.fury = true; c.dim = true; out += ' Emberjaw roared, and swallowed all the torchlight! It’s hard to see.'; } return out;
  }
  A.caveFight = function (s, move, roll, luck) {
    var c = s.cave, f = caveFoe(s); if (!f) return no('Nothing to fight here.'); delete c.help; c.struck = 0;   // struck: how the creature hit back this turn, for the picture (1 a hit, 2 a big move)
    var M2 = MOVES[c.role], K = CREATURES[f], rr = typeof roll === 'number' && roll >= 0 && roll < 1 ? roll : 0.5, msg;
    var P = buddy(s), missed = false;
    if (move === 'knights') { if (!partyOf(s).length) return no('No knights came along this time. Pick a team from the Quest tab.'); if (c.knighted) return no('The knights already charged this battle. Once per battle!'); }
    else if (move === 'summon') {
      if (!P) return no('Kreos has no companion with him. The Sparkle Trader helps to build one.');
      if (!canSummon(s)) return no(P.name + ' already helped in this battle. ' + (palStyle(P.kind) === 'swift' ? 'Twice per battle!' : 'Once per battle!'));
    } else if (!M2 || !M2[move]) return no('Kreos doesn’t know that move.');
    if (move === 'knights') { var team = partyOf(s), kp = team.length * (3 + Math.floor(level(s) / 2)); c.foeHp = Math.max(0, c.foeHp - kp); c.knighted = true; c.guard = true; calm(c);
      msg = '“Star Knights, together!” ' + team.map(function (n) { return KNIGHT_NAMES[n]; }).join(', ').replace(/, ([^,]*)$/, ' and $1') + (team.length > 1 ? ' charged in as one' : ' charged in') + ': −' + kp + '.'; }
    else if (move === 'summon') {
      var pw = palHit(P) + kit(s, 'pal'), sty = palStyle(P.kind), pl = palLevel(P), second = c.summoned; c.foeHp = Math.max(0, c.foeHp - pw); c.summoned = true; c.guard = true; calm(c); c.fx = {};
      msg = 'Kreos held up ' + P.name + '’s card and called: “' + P.name + ', I summon you!” ' + P.name + ' the ' + CREATURES[P.kind].name.split(' ').pop().toLowerCase() + ' leapt in: −' + pw + '.';
      if (sty === 'striker') msg += ' What a wallop!';
      if (sty === 'shield') { c.fx.ward = pl >= 4 ? 2 : 1; msg += ' ' + P.name + ' stands guard in front of Kreos.'; }
      if (sty === 'healer') { var hl = Math.min(healOf(pl), maxHp(s) - c.hp); if (hl > 0) { c.hp += hl; msg += ' ' + P.name + ' gave Kreos back ' + hl + (hl > 1 ? ' hearts.' : ' heart.'); } else msg += ' Kreos’s hearts are already full.'; }
      if (sty === 'trick' && c.foeHp > 0) { c.dizzy = true; msg += ' Round and round… the ' + K.name + ' is dizzy!'; }
      if (sty === 'swift' && !second) { c.fx.again = 1; msg += ' ' + P.name + ' is ready to go once more!'; }
      if (sty === 'sting') { c.fx.sting = 3; c.fx.dmg = stingOf(pl); msg += ' That’s going to sting for a while.'; }
      if (sty === 'lucky') { c.fx.luck = luckOf(pl); msg += ' ' + P.name + ' smells treasure!'; }
      if (sty === 'freeze') { c.fx.ice = pl >= 4 ? 2 : 1; msg += ' The ' + K.name + ' is frozen stiff!'; }
      if (P.parts.indexOf('heart') >= 0 && c.hp < maxHp(s)) { c.hp += 1; msg += ' Its button heart glowed: +1 heart.'; }
    } else if (move === 'attack' && luck && luck[4] < missChance(s) + (c.dim ? 0.35 : 0)) {
      missed = true; c.guard = false; msg = (c.role === 'warrior' ? 'Whoosh! ' : 'Fizzle! ') + 'It’s hard to see in here. Kreos missed the ' + K.name + '.';
    } else if (move === 'attack') {
      var dmg = M2.attack.dmg + (M2.attack.spread ? Math.floor(rr * (M2.attack.spread + 1)) : 0) + (K.weak === c.role ? 1 : 0) + heroHit(s), dz = c.dizzy; if (dz) { dmg = Math.ceil(dmg * 1.5); delete c.dizzy; }
      c.foeHp = Math.max(0, c.foeHp - dmg);
      msg = (c.role === 'warrior' ? 'Swish! Kreos bopped the ' : 'Zap! Kreos’s spark hit the ') + K.name + (K.weak === c.role ? ' (it’s weak to that!)' : '') + (dz ? ' while it was dizzy' : '') + ': −' + dmg + '.';
      c.guard = false;
    } else if (move === 'guard') { c.guard = true; msg = c.role === 'warrior' ? 'Kreos held up the stick to block.' : 'Kreos drew a shimmering shield in the air.'; }
    if (move !== 'summon' && c.fx && c.fx.sting > 0 && c.foeHp > 0) { c.fx.sting--; c.foeHp = Math.max(0, c.foeHp - c.fx.dmg); msg += ' The sting: −' + c.fx.dmg + '.'; }
    if (s.realm && s.realm.foe && s.realm.foe.kind === f) msg += crewHelp(s, c, f);
    var R = caveRoom(s), res, luckyCoins = c.fx && c.fx.luck || 0;
    if (c.foeHp <= 0) {
      var helped = c.summoned && s.fantasy.pals[s.fantasy.buddy], rf = s.place === 'village' ? s.realm.foe : null; if (rf) { s.realm.beaten[rf.id] = s.realm.trip; var kn = /^k([0-4])knight$/.exec(rf.id); if (kn) { s.realm.kfreed = (s.realm.kfreed || []).filter(function (q) { return q !== +kn[1]; }).concat([+kn[1]]); } if (rf.id === 'boss') { s.realm.boss = s.day; if (!s.fantasy.lore.friend) { learnLore(s, 'friend'); var page = true; } } s.realm.foe = null; } else if (c.wild && c.wild.at === R.id) c.wild = null; else c.beaten[R.id] = s.day; c.guard = false; c.summoned = false; delete c.fx;
      if (f === 'blupper' || f === 'sourpuff') msg += f === 'blupper' ? ' It took one enormous breath, said, “Oh, that’s BETTER,” and turned back into leaves.' : ' Pop! It smelled terrible. And then it smelled of nothing at all.'; if (f === 'mudwhisker') msg += ' “All right, all right,” said Old Mudwhisker. “I’m only looking after the last puddle, until the rest of it comes back. If you’re going up there to look for it, go on!”'; else if (f === 'thrall') msg += ' The glowing mask cracked in two and fell away. The strings went slack. The knight is free!'; else if (f === 'kraken') msg += ' The Kraken let go of every color it ever drank, and sank back into the dark. The way to the stone dragon is clear.'; else if (f === 'emberjaw') msg += ' Emberjaw’s fire went out, with a sound like a very long yawn. All that’s left is one small, sleepy spark. The seven miners cheered until the roof shook!'; else msg += ' The ' + K.name + ' ' + (K.boss ? 'curls up, sparkles and puffs away. The way to the ' + (f === 'stormheart' ? 'tower' : K.trek === 'wastes' ? 'string' : rf ? 'treasure' : 'chest') + ' is open!' : deepFight(s) ? 'turns back into paint, and slips away into the wall.' : 'pops into a cloud of glitter and is gone!');
      var F = s.fantasy, D = caveDrop(f, luck), got = []; D.coins += luckyCoins + kit(s, 'coins') + (withKnight(s, 1) ? 5 : 0) + (songHere(s) === 'dustflats' ? 3 : 0); var el = pathElite(s, f), gx = el ? Math.round(K.xp * 1.5) : K.xp; if (el) D.coins = Math.round(D.coins * 1.5); var lv0 = level(s); F.xp = Math.min(1e6, F.xp + gx); F.coins += D.coins; F.pieces[f] += D.pieces; F.potions += D.potion; if (D.part) F.parts[D.part] += 1;
      var helpedSmith = smithWin(s, f, rf); F.won[f] = (F.won[f] || 0) + 1; if (!F.met[f]) F.met[f] = s.day;
      if (D.pieces) got.push(D.pieces > 1 ? D.pieces + ' ' + K.pl : 'a ' + K.piece);
      if (D.part) got.push(D.part === 'horn' || D.part === 'heart' ? 'a ' + PARTS[D.part].name.toLowerCase() : 'a pair of ' + PARTS[D.part].name.toLowerCase());
      if (D.potion) got.push('a ' + POTION.name.toLowerCase());
      got.push(D.coins + ' fantasy coin' + (D.coins > 1 ? 's' : '')); var loot = got.length > 1 ? got.slice(0, -1).join(', ') + ' and ' + got[got.length - 1] : got[0];
      msg += ' It left behind ' + loot + '.'; if (page) msg += ' Under its claw was an old page of dragon lore!';
      log(s, (rf ? 'In a dream' : 'In the cave') + ', Kreos the ' + c.role + ' beat a ' + K.name + ' and got ' + loot + '.');
      msg += helpedSmith; msg += ' +' + gx + ' experience.'; if ((withKnight(s, 3) || songHere(s) === 'darklake') && c.hp > 0 && c.hp < maxHp(s)) { c.hp += 1; msg += withKnight(s, 3) ? ' Dame Wren patched Kreos up: +1 heart.' : ' The fiddle’s song made Kreos feel better: +1 heart.'; } if (helped) { var px = Math.ceil(gx / 2); msg += ' ' + helped.name + ' got +' + px + ' too.' + palGrow(s, helped, px); }
      if (level(s) > lv0) { c.hp = maxHp(s); msg += ' Level ' + level(s) + '! ' + (level(s) % 2 ? 'Kreos hits harder now.' : 'Kreos has one more heart.'); log(s, (rf ? 'In a dream' : 'In make-believe') + ', Kreos reached level ' + level(s) + '.'); }
      res = ok(msg); res.won = f; res.xp = K.xp; res.level = level(s) > lv0 ? level(s) : 0; res.piece = D.pieces ? f : null; return res;
    }
    // the creature's turn
    if (c.guard && move === 'summon') { msg += ' The ' + K.name + ' was too busy with ' + P.name + ' to hit back!'; c.guard = false; }
    else if (c.fx && c.fx.ice > 0) { c.fx.ice--; c.guard = false; delete c.wind; msg += s.realm && s.realm.foe && c.crewed === 5 ? (f === 'emberjaw' ? ' Emberjaw' : ' The ' + K.name) + ' is all tied up, and can’t ' + (f === 'emberjaw' ? 'bite!' : 'move!') : ' The ' + K.name + ' is still frozen, and can’t move!'; }
    else if (c.fx && c.fx.ward > 0 && !c.guard && (c.wind || rr <= 0.75)) { c.fx.ward--; delete c.wind; msg += ' ' + (P ? P.name : 'The companion') + ' jumped in the way and took the hit!'; }
    else if (c.wind) {   // the big move it was winding up for: a guard stops it cold, anything else doesn't
      delete c.wind; if (c.guard) { c.guard = false; c.dizzy = true; msg += ' The ' + K.name + '’s big move bounced right off, and now it’s dizzy! The next hit will be a strong one.'; }
      else { c.struck = 2; var big0 = foeHit(s, f) * 2, big = hurt(s, c, big0); c.hp = Math.max(0, c.hp - big); msg += big ? ' WHAM! The ' + K.name + '’s big move: −' + big + (big > 1 ? ' hearts' : ' heart') + hurtMsg(big, big0) + '.' : ' WHAM! The ' + K.name + '’s big move, but the armor took all of it!'; }
    }
    else if (c.guard) { msg += ' The ' + K.name + ' bounced off!'; c.guard = false; }
    else if (luck && luck[5] < (K.boss ? 0.32 : K.tough ? 0.25 : 0)) { c.wind = true; msg += ' The ' + K.name + ' is winding up for a big move. Guard!'; }
    else if (rr > 0.75) msg += ' The ' + K.name + ' missed!';
    else { c.struck = 1; var hit0 = foeHit(s, f), hit = hurt(s, c, hit0); c.hp = Math.max(0, c.hp - hit); msg += hit ? ' The ' + K.name + ' hit back: −' + hit + (hit > 1 ? ' hearts' : ' heart') + hurtMsg(hit, hit0) + '.' : ' The ' + K.name + ' hit back, but the armor took all of it!'; }
    if (c.hp <= 0) {   // out of hearts: Kreos laughs, runs back out of the cave, and the creature settles down again
      if (c.dream && s.realm.map === 'newriver') { c.hp = maxHp(s); c.foeHp = 0; c.guard = false; c.wild = null; c.summoned = false; delete c.fx; s.realm.trip++; toPlace(s, 'newriver', realmMap(0, 'newriver').start); msg += ' Out of hearts! Mica carried Kreos back to the start, in a bucket.'; }
      else if (c.dream && s.realm.map === 'dryriver') { c.hp = maxHp(s); c.foeHp = 0; c.guard = false; c.wild = null; c.summoned = false; delete c.fx; s.realm.trip++; var Kc = DRY.camps[s.realm.elf.dry.camp] || DRY.camps[0]; toPlace(s, 'dryriver', { x: Kc[0] + 0.5, y: Kc[1] + 1.7 }); msg += ' Out of hearts! Kreos woke up in a tent, with a blanket up to his chin.'; }
      else if (c.dream && s.realm.map === 'rotdeep') { c.hp = maxHp(s); c.foeHp = 0; c.guard = false; c.wild = null; c.summoned = false; delete c.fx; s.realm.trip++; toPlace(s, 'rotdeep', { x: 33.5, y: 67.6 }); msg += ' Out of hearts! Something small and round rolled Kreos all the way back to the stairs, and tucked him in with a leaf.'; }
      else if (c.dream && s.realm.map === 'elftown') { c.hp = maxHp(s); c.foeHp = 0; c.guard = false; c.wild = null; c.summoned = false; delete c.fx; s.realm.trip++; toPlace(s, 'elftown', { x: 30.5, y: 31.2 }); msg += ' Out of hearts! The elves carried Kreos back to the meeting stump, and gave him something hot to drink.'; }
      else if (c.dream) { var back = s.realm.map; toVillage(s); s.realm.retry = back; s.realm.trip++; msg += ' Out of hearts!'; }
      else { c.at = -1; c.foeHp = 0; c.hp = maxHp(s); c.wild = null; c.summoned = false; delete c.fx; s.place = 'forest'; msg += ' Out of hearts! Kreos ran all the way back out of the cave, giggling. Try again!'; }
      res = ok(msg); res.lost = true; res.missed = missed; return res;
    }
    res = ok(msg); res.missed = missed; return res;
  };
  A.openChest = function (s) {
    var c = s.cave, R = caveRoom(s); if (!R || !R.chest || c.role === 'explorer') return no('There’s no chest here.');
    if (caveFoe(s)) return no('The ' + CREATURES[caveFoe(s)].name + ' is guarding it!');
    if (c.chest) return no('The chest is empty now. Kreos already has the treasure.');
    c.chest = s.day; c.gem = true; s.fantasy.coins += CAVE.coins;   // make-believe treasure: fantasy coins, not real ones
    log(s, 'Found the treasure deep in the cave: ' + CAVE.coins + ' fantasy coins and a glittering cave gem.');
    return ok('Treasure! ' + CAVE.coins + ' fantasy coins and a glittering cave gem, as big as an egg.');
  };
  // the dragon egg (issue #73): it lies by the treasure chest, in the Crystal Wyrm's room. Kreos carries it home, and
  // there it goes on the dresser and starts to glow
  // dragon lore: six pages, told by people in the realm (who: their name, at: their village, or the castle), the last
  // one found under the dragon. Once Kreos knows three, he wakes up and works out what his mysterious egg is.
  var LORE = [
    { id: 'scales', title: 'Scales and warmth', who: 'Ribbon', at: 'Foldover', text: 'A dragon’s egg isn’t smooth like other eggs. It’s covered in tiny scales, and it’s always warm to the touch.' },
    { id: 'glow', title: 'The night glow', who: 'Dusty', at: 'Tapewell', text: 'When the sun goes down, a dragon’s egg glows. The safer it feels, the brighter it shines.' },
    { id: 'dreams', title: 'Shared dreams', who: 'Clover', at: 'Strawton', text: 'A dragon dreams for years before it hatches. Anyone it trusts can wander into those dreams.' },
    { id: 'guard', title: 'The wyrm’s promise', who: 'Bale', at: 'Strawton', text: 'Wyrms are the dragons’ cousins. Long ago they promised to curl up around every lost egg until somebody brave came along.' },
    { id: 'size', title: 'The measure of a dragon', who: 'Inchworth', at: 'castle', text: 'A baby dragon is exactly one ruler long. A grown one has never held still long enough to be measured.' },
    { id: 'friend', title: 'A friend for life', who: null, at: 'd2', text: 'A dragon picks one friend, and keeps that friend for life. Below that it says “How to hatch…”, and the rest of the page is torn off.' },
    // inside the tower: one painting on the wall of each floor, and at the top, the piece that was torn off
    { id: 'tower', title: 'Who built the tower', who: null, at: 'tower', text: 'Dragons built this tower. Not to live in. Young dragons needed somewhere high up to be brave.' },
    { id: 'hum', title: 'How dragons talk', who: null, at: 'tower', text: 'Dragons don’t roar at each other. They hum. A big one hums so low that you hear it with your feet.' },
    { id: 'fire', title: 'What the fire is for', who: null, at: 'tower', text: 'A dragon’s fire was never meant for fighting. It’s for keeping eggs warm, all through the winter.' },
    { id: 'whiskers', title: 'The first lute', who: null, at: 'tower', text: 'The first lute was strung with five dragon whiskers. One soft note, and every land under the sky could feel it.' },
    { id: 'listening', title: 'Inside the egg', who: null, at: 'tower', text: 'A dragon can hear long before it hatches. It lies in the dark with its ears open, waiting for one thing.' },
    { id: 'hatch', title: 'The torn page', who: null, at: 'tower', text: 'How to hatch a dragon’s egg: keep it safe. Keep it warm. Then play it a song, all the way to the end.' },
    // painted on the walls under the old cave, where the tear opened the way: the story of the first Star Knight
    { id: 'tear', title: 'What a tear can open', who: null, at: 'deep', text: 'Halfway home, the dragon looked back. A dragon cries only for a friend, and stone remembers a tear like that. It opens for it.' },
    { id: 'flight', title: 'The flight home', who: null, at: 'deep', text: 'Every dragon flies home to the tower once. It hasn’t stopped caring about anybody. It has to find out if it can.' },
    { id: 'keeper', title: 'The stone dragon', who: null, at: 'deep', text: 'When the first rider grew old, a dragon promised to guard her saddle. It kept the promise for so long that it turned to stone.' },
    { id: 'bow', title: 'Who may ride', who: null, at: 'deep', text: 'Nobody can make a dragon wear a saddle. The dragon has to bow its head first, and it only does that for a friend.' },
    { id: 'rider', title: 'The first rider', who: null, at: 'deep', text: 'The first Star Knight was no bigger than a koala. She never learned to steer. She learned to listen.' }];
  // the tower: a hall, five floors, and a room at the top. On each floor somebody can be heard through the shutters; know who it is, and
  // the shutters open, light falls on the painting, and the strings across the stairs let go
  var CLIMB = [{ region: 'meadow', who: [0, 1, 4], lore: 'tower', how: 'Short and round. It starts all at once, and then it’s gone.' },
    { region: 'threadbare', who: [2, 3, 4], lore: 'hum', how: 'Low, long and bold. It swells up, like somebody calling across a valley.' },
    { region: 'dustflats', who: [0, 1, 2], lore: 'fire', how: 'Quick and sparkly, like a hundred tiny bells landing together.' },
    { region: 'darklake', who: [0, 2, 3], lore: 'whiskers', how: 'It leans in slowly and holds on, with a little shiver in it.' },
    { region: 'stumpwood', who: [0, 1, 2, 3, 4], lore: 'listening', how: 'Light and airy, with a puff of breath at the start of each note.' }];
  var PAGES = ['Music paper, all over the floor. The top one has a title, “My Best Song”, and one neat line of notes. Then it stops.', 'The same line of notes. Underneath: “Nearly right. Once more, and I’ll go down.”', 'The same line of notes, forty times. Underneath: “AGAIN.”', 'The same line of notes. Underneath: “They’ll only laugh if it isn’t perfect.”', 'The same line of notes. Underneath: “What day is it?”', 'The same line of notes, very small. Nothing is written underneath at all.'];
  // the tower is round, and seen from above at an angle, so each room is an oval. One room to a floor, each a screen of its own (20 by 14
  // tiles), the top floor first. The stairs wrap around the inside of the wall: up on the right, climbing as they go round to the back, and
  // down on the left. ROUND: the middle of a room on its screen, how wide and deep it is, and how far a flight climbs (rise, in tiles)
  var ROUND = { w: 20, h: 100, fh: 14, x: 10, y: 8.9, rx: 7.75, ry: 4.12, ring: 0.72, rail: 0.57, rise: 2.1, from: 46, to: -86,
    at: function (f, x, y) { var a = (x - ROUND.x) / ROUND.rx, b = (y - ROUND.y) / ROUND.ry, d = Math.hypot(a, b), an = Math.atan2(b, a) * 57.2958, back = an < 0 ? an + 360 : an; return { d: d, an: an, up: f < 6 && an <= ROUND.from && an >= ROUND.to ? (ROUND.from - an) / (ROUND.from - ROUND.to) : -1, down: f > 0 && back >= 134 && back <= 206 ? (back - 134) / 72 : -1 }; },
    lift: function (f, x, y) { var q = ROUND.at(f, x, y); return q.d < ROUND.ring - 0.1 ? 0 : q.up >= 0 ? q.up * ROUND.rise : 0; } };
  function floorRow(f) { return (6 - f) * ROUND.fh; }
  function towerFloor(y) { return Math.max(0, Math.min(6, 6 - Math.floor(y / ROUND.fh))); }
  function towerMap(open) {   // open: how many floors have let Kreos by
    var T = ROUND, w = T.w, h = T.h, m = newMap('tower', w, h, 12), f, x, y;
    for (f = 0; f < 7; f++) for (y = 1; y < T.fh; y++) for (x = 1; x < w - 1; x++) { var q = T.at(f, x + 0.5, y + 0.5), st = q.up >= 0 || q.down >= 0; m.t[(floorRow(f) + y) * w + x] = q.d > 1.0 ? 12 : !st ? q.d < 0.97 ? 10 : 11 : q.d >= T.ring ? 1 : q.d >= T.rail ? 11 : 10; }
    for (f = 0; f < 7; f++) for (y = 1; y < T.fh; y++) for (x = 1; x < w - 1; x++) { var o = (floorRow(f) + y) * w + x; if (m.t[o] === 10 && [[1, 0], [-1, 0], [0, 1], [0, -1]].some(function (d) { var z = T.at(f, x + d[0] + 0.5, y + d[1] + 0.5); return m.t[o + d[1] * w + d[0]] === 1 && Math.max(z.up, z.down) > 0.17; })) m.t[o] = 11; }   // no stepping onto the stairs halfway up
    var put = function (f, id, type, x, y, more) { return tthing(m, id, type, x, floorRow(f) + y, more); };
    put(0, 'towerout', 'towerout', 9, 13); m.solid[(floorRow(0) + 13) * w + 10] = 1; put(0, 'page0', 'sign', 7, 7, { text: PAGES[0], paper: true, about: null });
    for (f = 0; f < 6; f++) put(f, 'towerup' + f, 'towerup', 10, 5, { n: f }); for (f = 1; f < 7; f++) put(f, 'towerdown' + f, 'towerdown', 3, 7, { n: f });
    for (f = 1; f < 6; f++) { put(f, 'listen' + f, 'listen', 4, 5, { n: f }); put(f, 'mural' + f, 'mural', 7, 4, { n: f }); put(f, 'page' + f, 'sign', f % 2 ? 11 : 7, 10, { text: PAGES[f], paper: true, about: null });
      if (open < f) { put(f, 'lutebars' + f, 'lutebars', 14, 10, { n: f }); for (y = 7; y < T.fh; y++) for (x = 11; x < 19; x++) { var k = (floorRow(f) + y) * w + x, qg = T.at(f, x + 0.5, y + 0.5); if (m.t[k] === 1 && qg.an > 20) m.solid[k] = 1; } } }
    if (open === 6) { [1, 3, 5].forEach(function (f) { put(f, 'trace' + f, 'sign', 7, 10, { trace: f, text: TRACES[f], about: null }); }); put(6, 'roof', 'roof', 14, 5); }   // he has landed: what he left behind on the way, and the ladder to the roof
    m.start = { x: 10, y: floorRow(0) + 11.6 }; m.land = 'mountains'; return m;
  }
  // the reunion (1.26). With the saddle in the barn, the band in Homespun plays the dragon's lament (lament: the day), he lands on the tower, Kreos
  // climbs up to the roof, and they fly home over everything (flew: the day). After that he comes when Kreos calls, and sleeps over now and then
  var TRACES = { 1: 'A dragon scale, as big as a dinner plate. It’s still warm.', 3: 'Three empty snack bags, folded very neatly. The fourth one isn’t here.', 5: 'A drawing, scratched into the floor with one careful claw: a house, a barn, and a very small koala.' };
  function lamentDue(s) { var R = s.realm; return !!(dragonLeft(s) && s.fantasy.saddle && R && R.lute && R.song && !R.lament); }
  A.playLament = function (s) {
    var R = s.realm; if (!lamentDue(s) || s.place !== 'village' || R.map !== 'wastes' || Math.hypot(R.x - 95.5, R.y - 67) > 14) return no('The band isn’t ready.'); R.lament = s.day; log(s, 'In a dream, the band in Homespun played the dragon’s lament. ' + dragonName(s) + ' heard it, and landed on top of the tower.');
    return ok(dragonName(s) + ' is on top of the tower. Go and find him!');
  };
  A.dragonFlight = function (s) {
    var R = s.realm; if (!R || !R.lament || s.place !== 'village' || R.map !== 'tower' || towerFloor(R.y) !== 6) return no('He isn’t here.'); var first = !R.flew; if (first) { R.flew = s.day; log(s, 'Kreos and ' + dragonName(s) + ' found each other on top of the tower, and flew home over all the land.'); }
    var w = A.wakeUp(s); if (!w.ok) return w; var r = ok('Kreos woke up in his own bed, with the wind still in his fur.' + (first ? ' On the dresser, beside the eggshell, lay one teal scale.' : '')); r.first = first; return r;
  };
  function dragonVisit(s) { var R = s.realm; return !!(R && R.flew && dragonLeft(s) && (s.day - R.flew) % 3 === 0); }   // he sleeps over in the barn
  // what comes next with the elves and their river, as he sees it from up in the air (1.94). '' when there's nothing to say yet
  function dragonHint(s) {
    var R = s.realm, E = R.elf, D = E.dry, c = clueCount(s), p = partCount(R), k = lakeLeft(R), awake = R.dwarf.throne;
    var P = E.lamp, hc = hungCount(R), cc = capCount(R);
    var G = E.grow, sn = spotCount(R);
    var O = E.rot;
    if (O.ring.end) return 'There’s a tree in the circle! I flew over it twice. The second time was just to show off. It waved.';
    if (O.ring.grown) return 'It was GRAY. And now it isn’t. I only went to sleep for one night! Go and look at all those leaves.';
    if (O.ring.ask) return 'I can see a dark patch on the gray, from up here, and it’s getting bigger. Is that you, walking up and down? You missed a bit.';
    if (O.stink.end) return 'You FIXED it? You didn’t fight it, you just gave it a snack and opened a window? … Can you do that with ME?';
    if (O.stink.met) return O.stink.n === 0 ? 'Rotten eggs? That’s what you get when it’s all squashed and soggy, and there’s no air. Give it something dry, and something to breathe through.' : O.stink.n === 1 ? 'If it stings your nose, there’s too much green in there. Brown is what you want. Lots of brown.' : 'Cold and dusty? Then nobody in there is eating. They need a drink. And something fresh and green.';
    if (crewsDone(s.realm) === 4) return 'All four crews! It’s so noisy down there now. Can you smell that, though? That’s not a good smell. That’s a WAITING smell.';
    if (O.deep.end && O.crew.chewers.done && O.crew.diggers.done) return O.crew.threads.done ? 'The tiny ones are asleep because they’re cold. When I’m cold, I curl up into a ball. There’s a lot less of me sticking out.' : 'One thread is easy to bite. I should know, I’ve bitten lots. You’d want two ways around, wouldn’t you?';
    if (O.deep.end) return O.crew.chewers.done ? 'So the smaller the bits, the more outside there is? I’m going to eat my dinner that way. Now try the round door, down low. The one with the worms.' : 'Four doors, and four crews with nothing to do? I’d open the one with the beetles. I like a crunch. To look at! Only to look at.';
    if (knotCount(s.realm) === 5) return 'I can see it from up here! There are little lights coming up through the gray circle, like stars the wrong way round. Go and find Old Humus, at the crossroads.';
    if (O.air) return O.deep.ask ? 'Dry threads want a drink. Fill the acorn cup where it drips, and look for the next knot. ' + (deepBits(s.realm) & 2 ? 'There’s one on each side of the roots.' : O.deep.knot.a ? 'There’s one on each side of the mushroom wood.' : 'Start with the one by the stairs.') : 'You got past the Stink! I smelled it go. What’s down there? Go and look for me.';
    if (O.why) return 'Hollow sticks, to let the air in? Clever! There should be some lying around at the top of the heap. You need three.';
    if (O.met) return 'You smell WONDERFUL. Well, most of you does. What’s that OTHER smell, on your boots? Take a good look at whatever’s blocking the way down.';
    if (O.open) return 'Something breathed out, right in the middle of that circle! There are stairs going down. I don’t fit. You do. Go and see who’s home.';
    if (O.yes) return 'All four elves, walking the same way at the same time. I’ve never seen that before. They’re waiting for you, in the middle of the circle. Bring your leaf.';
    if (O.read === OLDWORDS.length) return 'So the elves made it THEMSELVES? Oh dear. Somebody has to tell the others. Meet them at the stump, in the elf town.';
    if (O.rub) return 'What’s that paper? It’s very old elf writing. Toeval’s the best at letters. Take it to the elf town.';
    if (G.odd) return 'There’s an old stump on the east side of that gray circle, and it’s got writing on it. My claws are too big to feel the letters. Yours aren’t. And I tried to fly over that gray circle. My shadow went across it, and it was a little bit late. I’ve never had a late shadow before. I don’t like it. I want to know what’s under there.';
    if (G.test) return s.day > G.test ? 'It’s been a night. Go and see how those two acorns are getting on. I bet one of them surprises you.' : 'Two acorns, and only one thing different? That’s clever. Now comes the hard part. Waiting.';
    if (G.done) return 'The whole valley is turning green! I flew up and down it twice. But there’s one round, gray patch, over in the east of the old stumps. It looks like somebody left a plate on the lawn.';
    if (G.ask) return seedCount(R) < KIND_ORDER.length ? 'You can’t plant a tree without something to plant. Try the spring, and Little Comeback, and Old Standstill. A good tree is a good place to start.' : (sn ? sn + ' down, ' + (SPOTS.length - sn) + ' to go! ' : 'Nine trees, in nine good spots! ') + 'I can see little flags all along the river, from the camp up to the old stumps. Think about how wet it is, how deep the soil is, and how much sun it gets.';
    if (P.lit) return 'Grens has been standing by the river, looking at all that mud. Go and ask what for. I came home by lantern last night! I counted the lights in the wood, and I flew in a straight line. Now somebody should plant some new trees, down in all that mud by the river.';
    if (P.made) return hc === NAMETREES.length - 1 ? 'There’s one dark place left in the wood, right in the middle. It’s the biggest tree. I think they were saving it for you.' : 'I can see some new lights in the wood! ' + (hc ? 'I counted ' + hc + '. ' : '') + 'Every tree with a name needs one. Some are in the Lantern Wood, and some are in the elf town.';
    if (P.king) return cc === CAPS.length ? 'Your paws are glowing. Did you know that? Take those glowcaps to Mica, by the Glowcap Lake.' : 'You need a light that isn’t a fire. I’m the wrong one to ask. But there’s a lake under the mountain, and its shore glows in the dark.';
    if (P.think === LAMPASKS.length) return 'A lantern for every name? Then you’ll need somebody who’s good with metal. The King under the Mountain owes the elves a favor. A big one.';
    if (D.home) return 'Toeval, in the elf town, is sitting very still and thinking very hard. I could hear it from up here. Go and help. I flew over the elves’ river, all the way to the end. There’s mud on both sides now. Good, wet mud. You could plant something in mud like that.';
    if (D.water) return 'There’s a blue line on the ground, and it’s MOVING! It goes all the way to the elf town. Go and see their faces. I want to hear about it.';
    if (D.split) return 'I can hear a chain clinking, way down in the rock. It sounds almost ready. What will the gate do in a dry summer? Go and tell Mica.';
    if (D.told) return p === 3 ? 'A wheel, a chain and an oil can? You’ve got everything! Take it to Mica, at the west end of the New River.' : 'Mica’s waiting by that gate, under the mountain. ' + (p ? 'You’ve found ' + ['', 'one', 'two'][p] + ' of the three parts.' : 'It needs a wheel, a chain and an oil can.') + ' Dwarves never throw anything away. Look in the old workings, along the New River.';
    if (D.end && !k) return awake ? 'So it’s a gate! And whose gate is it? Somebody with a crown, I’ll bet. Go and tell the King, in his throne hall.' : 'So it’s a dwarf gate! But you can’t ask a dwarf who’s asleep. You’ll have to wake up the King under the Mountain first.';
    if (D.end) return 'A wall, with knocking behind it? I know somebody who taps on stone all day. ' + (R.dwarf.in ? 'And there’s a lake under their mountain that’s much too full. Go and look around it.' : 'But I can’t hear them any more. Find the way into the mountain.');
    if (R.beaten.dryboss) return 'I’ve looked behind that dry waterfall. There’s a cave, up at the top. My head doesn’t fit in it. Yours would.';
    if (D.in) return 'I followed that empty river from the air. It goes up through the stumps, and the canyon, to a waterfall with no water in it. Keep going up!';
    if (E.solved) return 'There’s a long, empty line across the land, and it starts at the elves’ front gate. Only a river makes a line like that. Where did it go?';
    if (E.town) return c === ELFCLUES.length ? 'You’ve looked at everything in the elf town. I’ve never seen anybody do that. Now go to the stump in the middle, and put it all in order.' : 'I can hear the elves from up here. They’re ALL shouting, and they’re all a little bit right. Don’t pick one. Go and look at everything yourself.';
    if (E.leaf) return 'You’ve got a silver leaf! I can smell it. Sleep with it close by, and it’ll take you back to the wood. There’s a gate at the north end, and it’s just that shape.';
    if (E.met) return 'You’ve been in the Lantern Wood! The biggest tree in there looks sick, even from the air. Look at it up close, and tell the elf what you see.';
    if (s.camp.stars.north) return 'So you’ve found the North Star! I steer by that one, too. Go camping again, and look up on the next clear night. Somebody’s lanterns are up there.';
    return '';
  }
  // before he can talk, he shows it: the same hint, for a dragon who still lives at home
  function dragonNudge(s) {
    var R = s.realm, E = R && R.elf, D = E && E.dry, n = dragonName(s); n = n.charAt(0).toUpperCase() + n.slice(1); if (!E || !(E.met || s.camp.stars.north)) return '';
    return E.grow.done ? n + ' dug a small hole in the barn floor, and put a biscuit in it. He’s waiting for it to grow.' : E.lamp.lit ? n + ' looked out of the window at bedtime, toward the wood, and wagged his whole tail. The lights are back.' : E.lamp.think ? n + ' blew a very small smoke ring at a lamp, and it went out. A flame isn’t the best kind of light to hang in a tree.' : D.home ? n + ' lay down with one ear on the ground. He could hear a river, a long way off. He smiled.' : D.water ? n + ' heard running water, and pushed Kreos toward bed with his nose. Somebody in the elf town is waiting!'
      : D.end ? n + ' tapped on the wall with one claw. Tap, tap, tap. Who else taps on stone all day?' : E.solved ? n + ' drank all of his water, and then he looked in the empty bowl for a long time. Where did the elves’ river go?'
      : E.town ? n + ' looked at one side of a leaf. Then he turned it over, and looked at the other side. He looks at EVERYTHING before he makes up his mind.' : E.leaf ? n + ' sniffed the silver leaf, and then he pointed at Kreos’s bed. It must be a leaf for sleeping with.'
      : n + ' looked up, exactly where the North Star will be tonight. Then he sat down next to the tent. He wants Kreos to camp again.';
  }
  // what he tells Kreos on a visit (1.81): first the news from wherever the realm's story has got to, and then how everybody is. He only says what's true of this player's realm
  function dragonNews(s) {
    var R = s.realm, D = R.dwarf, n = lampCount(R), out = [], m = Object.keys(D.miners).length, lute = R.lute && R.lute.name || 'The lute player', num = ['none', 'one', 'two', 'three', 'four', 'five', 'six', 'seven'];
    var hint = dragonHint(s); if (hint) out.push(hint); else if (D.throne) out.push('There’s a forest I can’t land in. At night there are lights in it, very small ones. If you want to find it, sleep outside, and find the North Star first.');
    out.push(D.throne ? 'All the lamps are lit under the mountain, and everybody’s home. The King snores. I can hear it from the roof of the tower.'
      : D.found ? 'There’s a red light at the bottom of the mountain, and it’s breathing. I don’t like it. ' + (m >= 7 ? 'But all seven miners are out, and they’re waiting for you.' : m ? cap(num[m]) + ' of the seven miners ' + (m === 1 ? 'is' : 'are') + ' out. The rest are still down there, in the dark.' : 'There are seven miners down there, still asleep. Bring a torch. Bring lots.')
      : n === 3 ? 'All three Great Lamps are lit! The whole mountain glows at night. But nobody has sat on the throne yet. You should go and look.'
      : n ? cap(num[n]) + ' of the three Great Lamps ' + (n === 1 ? 'is' : 'are') + ' lit. I can see it shining out through the cracks in the mountain. The rest is still black as a boot.'
      : D.in ? 'You opened the gate! I put my head in to look. It’s the biggest dark I’ve ever seen, and there are three lamps in it that don’t work.'
      : D.tale ? 'I lay down on the mountain, to listen. Something in there knocks back. Three knocks. Wait. Then one more.'
      : 'There’s tapping under the mountains. All night long. I can feel it in my feet. Inchworth, at the castle, has started measuring it.');
    out.push(lute + ' is teaching all of Homespun to play your song. Some of them are ready. Some of them have a bucket and a spoon.');
    out.push('I flew over the Faded Meadow yesterday. It isn’t faded any more. Somebody should change the sign.');
    out.push('I looked in the Dark Lake, and there was a very handsome dragon in there. He left when I did.');
    out.push('The band practices on top of the tower now. The drum is the loudest. The drum says it isn’t.');
    return out;
  }
  A.dragonTell = function (s, i) { if (!dragonVisit(s)) return no('He’s home in the tower.'); var L = dragonNews(s), r = ok(L[(i || 0) % L.length]); r.left = L.length; return r; };
  A.dragonTreat = function (s, what) {   // the things they always did. It's only for fun now: he's as big as he's going to get
    var D = s.fantasy.dragon, n = dragonName(s), m; if (!dragonVisit(s)) return no('He’s home in the tower.'); if (['feed', 'play', 'brush'].indexOf(what) < 0) return no('He tipped his head to one side.'); if (caredToday(s)[what]) return no({ feed: 'He’s full! There’s no room for even one more.', play: 'He’s all played out for today.', brush: 'His scales are shining already.' }[what]);
    if (what === 'feed') { m = dragonMeal(s); if (m) s.garden.crops[m]--; else if (s.coins >= DRAGON.snack) pay(s, 'home', -DRAGON.snack, { x: 'Dragon snack', n: 1 }); else return no('A dragon snack costs ' + DRAGON.snack + ' coins. Or grow him something in the garden!'); }
    if (D.on !== s.day) { D.on = s.day; D.did = {}; } D.did[what] = true; var r = ok(cap(n) + { feed: m ? ' ate it all up: ' + CROPS[m].name.toLowerCase() + '. “They don’t have a garden like this at the tower.”' : ' ate it in one gulp. “I still pack four of those.”', play: ' caught it. “My ball! You kept it for me.”', brush: ' hummed the whole time. “Nobody at the tower can reach that spot.”' }[what]); r.care = what; return r;
  };
  // a clear patch of road or grass near x, y, wide enough for a dragon (1.56): nothing solid under him, right behind him, or where Kreos hops down on his right. x, y: the middle of his feet
  function landSpot(s, map, x, y, far) {   // far: look farther round, for the place he's flying to
    var R = s.realm, was = R.map, m, best = null, bad, dx, dy, i, j, cx, cy, sc; try { R.map = map; m = realmHere(s); } finally { R.map = was; }
    var things = m.things.filter(function (q) { return q.type !== 'find'; }), block = function (X, Y) { var k = Math.floor(Y) * m.w + Math.floor(X); return X < 1 || Y < 1 || X >= m.w - 1 || Y >= m.h - 1 || !realmOpen(m, Math.floor(X) + 0.5, Math.floor(Y) + 0.5) || m.t[k] === 3 || m.t[k] === 4 || m.t[k] === 2; };
    for (dy = far ? -16 : -8; dy <= (far ? 16 : 8); dy++) for (dx = far ? -22 : -12; dx <= (far ? 22 : 12); dx++) {
      cx = Math.floor(x) + dx + 0.5; cy = Math.floor(y) + dy + 0.8; bad = 0; sc = 0; for (j = -3; j <= 1; j++) for (i = -4; i <= 4; i++) { if (block(cx + i, cy + j)) bad += j === 0 || j === -1 ? 6 : Math.abs(i) > 3 ? 1 : 2; else if (j === 0 && (m.t[Math.floor(cy) * m.w + Math.floor(cx + i)] === 5 || m.t[Math.floor(cy) * m.w + Math.floor(cx + i)] === 1)) sc -= 0.35; }
      things.forEach(function (q) { if (Math.abs(q.x + 0.5 - cx) < 4.4 && q.y + 0.5 > cy - 3.2 && q.y + 0.5 < cy + 2) bad += 6; }); m.houses.concat(m.huts || []).forEach(function (h) { if (cx + 4 > h.x - 0.5 && cx - 3.4 < h.x + 5.5 && cy > h.y - 4.2 && cy - 2.6 < h.y + 1) bad += 8; }); if (m.castle && Math.abs(cx - m.castle.x) < 9 && cy < m.castle.y + 3.4 && cy > m.castle.y - 9) bad += 20; (m.towns || []).forEach(function (T) { if (Math.abs(T.well[0] - cx) < 4.6 && T.well[1] > cy - 3.2 && T.well[1] < cy + 2) bad += 8; });
      if (m.castle && Math.hypot(m.castle.x - x, m.castle.y - y) > 9 && Math.hypot(m.castle.x - cx, m.castle.y - cy) < 14) sc += 60;   // that's the castle's front yard, not the town's
      sc += bad * 5 + Math.hypot(dx, dy * 1.2) * 0.7 + Math.max(0, Math.hypot(dx, dy) - 12) * 1.5 + (Math.hypot(dx, dy) < 2.6 ? 1.5 : 0); if (!best || sc < best.sc) best = { sc: sc, x: cx, y: cy, bad: bad };
    }
    return best;
  }
  // already there (1.57.1): in the town, at the tower, or close to either the place itself or the patch of ground where the dragon would set him down
  var LANDED = {};
  function alreadyAt(s, q) {
    var R = s.realm; if (q.here) return true; if (q.map !== R.map) return false; if (q.map === 'isle') return true; var k = R.seed + q.id, L = LANDED[k] || (LANDED[k] = landSpot(s, q.map, q.x, q.y, true)); return Math.hypot(R.x - q.x, R.y - q.y) < (q.id === 'homespun' ? 14 : 9) || Math.hypot(R.x - L.x - 2.9, R.y - L.y) < 8;
  }
  function callSpots(s) {   // where he can take Kreos: outdoors, only to places Kreos has been, and never to where he already is
    var R = s.realm; if (!R || !R.flew || s.place !== 'village' || R.foe || !/^(world|wastes|isle|farside|elftown)$/.test(R.map)) return []; var w = realmMap(R.seed, 'world'), here = townAt(s), out = w.towns.map(function (T, i) { return { id: 'town' + i, name: T.name, map: 'world', x: T.gate[0], y: T.gate[1], here: here === T }; });
    out.push({ id: 'castle', name: 'Castle Inchworth', map: 'world', x: w.castle.x + 0.5, y: w.castle.y + 1.6 }); var h = mapOf(R, 'wastes'), P = null; for (var d = 0; d < 6 && !P; d++) for (var i = 0; i < 8 && !P; i++) { var a = 95.5 + Math.cos(i * 0.785) * d, b = 69 + Math.sin(i * 0.785) * d; if (realmOpen(h, a, b)) P = [a, b]; } if (P) out.push({ id: 'homespun', name: 'Homespun', map: 'wastes', x: P[0], y: P[1] }); out.push({ id: 'tower', name: 'The tower', map: 'isle', x: ISLE.start.x, y: ISLE.start.y }); if (R.crossed) { var fg = realmMap(R.seed, 'farside').things.filter(function (q) { return q.id === 'from_deeps'; })[0], fp = archIn(fg); out.push({ id: 'mountain', name: 'The Far Gate', map: 'farside', x: fp.x, y: fp.y - 1, here: R.map === 'farside' }); } if (R.elf.drag > 1) out.push({ id: 'elftown', name: 'The elf town', map: 'elftown', x: TOWNE.land[0], y: TOWNE.land[1], here: R.map === 'elftown' }); return out.filter(function (q) { return !alreadyAt(s, q); });
  }
  A.callDragon = function (s, id) { var q = callSpots(s).filter(function (z) { return z.id === id; })[0]; if (!q) return no('He can’t get there from here.'); var Ld = q.map === 'isle' ? null : landSpot(s, q.map, q.x, q.y, true), Lx = Ld ? Ld.x + 2.9 : q.x; toPlace(s, q.map, { x: Lx, y: Ld ? Ld.y : q.y }); if (!realmOpen(realmHere(s), s.realm.x, s.realm.y)) toPlace(s, q.map, { x: q.x, y: q.y }); if (q.map === 'elftown') elfEnter(s, { x: s.realm.x, y: s.realm.y }); return ok(dragonName(s) + ' came down out of the clouds, and flew Kreos to ' + q.name.replace(/^The /, 'the ') + '.'); };
  A.towerHear = function (s, n, knight) {
    var R = s.realm, C = CLIMB[n - 1]; if (R.map !== 'tower' || !C || n > R.climb + 1) return no('Nothing to hear there.'); if (n <= R.climb) return no('Those shutters are open already.');
    if (C.who.indexOf(knight) < 0 || WASTES[C.region].knight !== knight) return no('Not quite.');
    R.climb = n; if (!s.fantasy.lore[C.lore]) learnLore(s, C.lore); var L = LORE.filter(function (q) { return q.id === C.lore; })[0], r = ok('Dragon lore: ' + L.title + '! (' + loreCount(s) + ' of ' + LORE.length + ')');
    r.lines = ['The shutters swung open, and the light came in.', 'There’s a painting on the wall! It has words along the bottom.', '“' + L.text + '”', 'And behind Kreos, the strings across the stairs let go, one by one.']; return r;
  };
  // named at last, the lute player goes down to Homespun, where the five knights are waiting. There Kreos learns the song: Sir Rowan's tune, the
  // very one the student finished, played on the lute all the way to the end
  A.luteDown = function (s) { var L = s.realm.lute; if (!L || L.down) return no('Nobody here.'); L.down = s.day; return ok(L.name + ' hurried off down the stairs. They’ll all be in Homespun!'); };
  function songNotes(R) { var P = R.band.stumpwood.part, L = []; for (var i = 0; i < 16; i++) for (var r = 0; r < P.length; r++) if (P[r] >> i & 1) L.push([r, i]); return L; }
  A.learnSong = function (s) {
    var R = s.realm, h = realmHere(s).huts; if (!R.lute || R.map !== 'wastes' || !h || Math.hypot(R.x - 94.5, R.y - 64) > 16) return no('Kreos needs a teacher for that.'); var first = !R.song; R.song = R.song || s.day; if (first) log(s, 'In a dream, Kreos learned the hatching song from ' + R.lute.name + ', and played it all the way to the end.');
    var r = ok('Kreos knows the hatching song!'); r.first = first; return r;
  };
  // the lute player has forgotten their own name, and the student gives them one
  var LUTE = { nameMax: 14 };
  function luteName(t) { return String(t == null ? '' : t).replace(/[^\p{L}\p{M}\p{N} '’.-]/gu, '').replace(/\s+/g, ' ').trim().slice(0, LUTE.nameMax).trim(); }
  A.nameLute = function (s, name) {
    var R = s.realm, n = luteName(name); if (R.map !== 'tower' || R.climb < 5) return no('There’s nobody here to name.'); if (R.lute) return no('The lute player has a name now.'); if (!/[\p{L}\p{N}]/u.test(n)) return no('A name needs at least one letter.');
    R.lute = { name: n, day: s.day, down: 0 }; if (!s.fantasy.lore.hatch) learnLore(s, 'hatch'); log(s, 'In a dream, at the top of the tower, Kreos gave the lute player a name: ' + n + '.'); return ok('');
  };
  function loreCount(s) { return LORE.filter(function (L) { return s.fantasy.lore[L.id]; }).length; }
  // hatching: at night, once Kreos knows the song, he can play it to the egg, all the way to the end. It wakes up as a dragon, for good
  function canHatch(s) { return !!(s.fantasy.egg && !s.fantasy.dragon && s.realm && s.realm.song); }
  // looking after him. Each day he can be fed, played with and brushed. A day with at least two of those is a good day, and good days are what
  // he grows on. Nothing bad ever happens on the other days: he just doesn't grow. SIZES: how many good days each size takes (15 in the house, 25 in the garage, and only 10 in the barn: he shoots up)
  var CARE = { feed: 'Feed him', play: 'Play with him', brush: 'Brush his scales' }, CARE_ORDER = ['feed', 'play', 'brush'], DRAGON = { need: 2, snack: 2 }, SIZES = [{ at: 0, name: 'baby dragon', long: 12 }, { at: 15, name: 'little dragon', long: 24 }, { at: 40, name: 'young dragon', long: 60 }, { at: 50, name: 'grown dragon', long: 192 }];
  function careOf(d) { var o = {}; CARE_ORDER.forEach(function (k) { if (d && d[k]) o[k] = true; }); return o; }
  // when he's grown and knows every trick, he goes home to the tower, one night. left: the day he went
  function dragonLeft(s) { return !!(s.fantasy.dragon && s.fantasy.dragon.left); }
  function leaveReady(s) { var D = s.fantasy.dragon; return !!D && !!D.name && !D.left && dragonSize(s) === SIZES.length - 1 && tricksKnown(s) === TRICKS.length && dragonPlace(s) === 'garden'; }
  A.dragonLeave = function (s) {
    if (!leaveReady(s)) return no('He isn’t going anywhere yet.'); s.fantasy.dragon.left = s.day; s.place = 'home'; log(s, 'Said goodbye to ' + dragonName(s) + '. He flew home to the tower.');
    return ok('Kreos went back to bed. On the dresser, very softly, the eggshell was humming.');
  };
  // where his tear landed, a way down opened in the first room of the cave. Only somebody holding a stick sees it. Nine rooms (x, y: where they are on
  // their own small map) full of cave paintings. The paint is alive: creatures step out of the wall, and stay beaten. Four paintings tell the story of the
  // first Star Knight, the door asks for it in the right order, and the saddle is at the end, by a painting nobody has finished
  var DEEP = [{ deep: 'stair', x: 1, y: 4, doors: { s: 0, n: 91 }, say: 'Down, and down. It ought to be dark, but the walls shine wherever the tear ran. There are paintings everywhere.' },
    { deep: 'fork', x: 1, y: 3, doors: { s: 90, w: 92, e: 93, n: 94 }, foe: 'glowworm', say: 'The tunnel splits three ways. The tear ran down all of them.' },
    { deep: 'drip', x: 0, y: 3, doors: { e: 91 }, foe: 'dripling', lore: 'tear', say: 'Drip. Drip. The painting in here is still wet.' },
    { deep: 'gnawed', x: 2, y: 3, doors: { w: 91, n: 95 }, foe: 'rockgnawer', lore: 'flight', say: 'Something has been chewing on the walls. It left the painting alone.' },
    { deep: 'door', x: 1, y: 2, doors: { s: 91, e: 95, w: 96, n: 97 }, say: 'A great stone door, and beside it, a pool full of tear light.' },
    { deep: 'pages', x: 2, y: 2, doors: { s: 93, w: 94 }, foe: 'runeflitter', lore: 'keeper', say: 'Scraps of paint drift about in here. One painting is still whole.' },
    { deep: 'watch', x: 0, y: 2, doors: { e: 94 }, foe: 'stonesentinel', lore: 'bow', say: 'A quiet room. Somebody used to stand guard over this painting.' },
    { deep: 'hall', x: 1, y: 1, doors: { s: 94, n: 98 }, foe: 'kraken', say: 'The black lake is quiet now. The stone dragon bowed its head as Kreos walked by.' },
    { deep: 'saddle', x: 1, y: 0, doors: { s: 97 }, lore: 'rider', say: '' }];
  DEEP.forEach(function (R, n) { R.id = 90 + n; R.depth = 4 + n; R.dark = false; R.chest = false; R.foe = R.foe || null; });
  // the four paintings, in the order it all happened. label: what the door calls it. hint: what it says when somebody gets this part wrong
  var STORY = [{ id: 'bow', label: 'The dragon bows its head', hint: 'It starts with two friends.' }, { id: 'flight', label: 'The dragon flies home', hint: 'After that came a night when somebody had to let go.' },
    { id: 'tear', label: 'One tear falls', hint: 'Halfway home, somebody looked back.' }, { id: 'keeper', label: 'The saddle is kept safe', hint: 'At the very end, there was something to look after.' }];
  var DEEPSTONES = STORY.map(function (q) { return q.id; });
  function stonesRead(s) { return DEEPSTONES.filter(function (k) { return s.fantasy.lore[k]; }).length; }
  function doorOpen(s) { return (s.fantasy.door || 0) >= STORY.length || !!s.fantasy.saddle; }
  function loreById(id) { return LORE.filter(function (L) { return L.id === id; })[0]; }
  A.seePainting = function (s) {
    var R = caveRoom(s); if (!R || !R.lore) return no('There’s no painting to look at here.'); if (caveFoe(s)) return no('Not with the ' + CREATURES[caveFoe(s)].name + ' in the way!');
    var L = loreById(R.lore), first = !s.fantasy.lore[L.id], hurtNow = s.cave.hp < maxHp(s); if (first) { learnLore(s, L.id, 'From an old cave painting'); s.cave.hp = maxHp(s); } var r = ok(first ? (DEEPSTONES.indexOf(L.id) >= 0 ? 'A memory! ' + stonesRead(s) + ' of 4. ' : '') + 'The colors came back!' + (hurtNow ? ' So did all of Kreos’s hearts.' : '') + ' Dragon lore: ' + L.title + ' (' + loreCount(s) + ' of ' + LORE.length + ')' : ''); r.lore = L.id; r.first = first; return r;
  };
  // the stone door: which part of the story comes next? A wrong one starts it over, with a hint
  A.tellDoor = function (s, id) {
    var R = caveRoom(s), n = s.fantasy.door || 0, Q = STORY[n], r; if (!R || R.deep !== 'door' || !Q || doorOpen(s)) return no('There’s no door to talk to here.'); if (stonesRead(s) < STORY.length) return no('The door needs all four memories first.');
    if (id !== Q.id) { s.fantasy.door = 0; r = ok('The memories floated back out of the door. That’s not how it goes. ' + Q.hint); r.right = false; return r; }
    s.fantasy.door = n + 1; r = ok(doorOpen(s) ? 'With a long, deep rumble, the stone door slid open. Kreos knew that story. He was in it.' : 'The memory slid into the door, and glowed gold.'); r.right = true; r.open = doorOpen(s); if (r.open) log(s, 'Gave the stone door the dragon’s four memories, in the right order, and it opened.'); return r;
  };
  function caveAt(seed, id) { return id >= 90 ? DEEP[id - 90] : caveMap(seed).rooms[id]; }
  function deepOpen(s) { return dragonLeft(s) && s.cave.role !== 'explorer'; }
  function saddleHere(s) { return s.place === 'cave' && s.cave.at === 98 && !s.fantasy.saddle; }
  A.takeSaddle = function (s) {
    if (!saddleHere(s)) return no('There’s no saddle here.'); s.fantasy.saddle = s.day; log(s, 'Found a dragon saddle, deep under the old cave.');
    return ok('A dragon saddle! It’s very old, and it’s just the right size for one koala. Now all Kreos needs is the dragon. (At home, the eggshell has started humming a new tune. It sounds like it’s coming from Homespun.)');
  };
  function dragonPlace(s) {   // where he spends his days: the house, then the garage, then the barn. He waits for each one to be ready (the junk cleared, the barn built)
    if (dragonLeft(s)) return 'tower'; var n = dragonSize(s); return n >= 2 && barnStep(s) === 4 ? 'garden' : n >= 1 && !junkLeft(s) ? 'garage' : 'home';
  }
  // he's gone quiet: he has moved out to the garage (or the barn) and Kreos hasn't found him there yet. Kreos hears something
  function dragonHeard(s) { var D = s.fantasy.dragon, p = D ? dragonPlace(s) : 'home'; return p !== 'home' && p !== 'tower' && s.place !== p && !(D.met && D.met[p]) ? p : null; }
  function dragonMet(s, at) { var D = s.fantasy.dragon; if (D && at !== 'home' && dragonPlace(s) === at) { D.met = D.met || {}; D.met[at] = true; } }
  function dragonSize(s) { var g = s.fantasy.dragon ? s.fantasy.dragon.good || 0 : 0, n = 0; SIZES.forEach(function (z, i) { if (g >= z.at) n = i; }); return n; }
  function dragonInches(s) { var g = s.fantasy.dragon ? s.fantasy.dragon.good || 0 : 0, n = dragonSize(s), a = SIZES[n], b = SIZES[n + 1]; return Math.round((b ? a.long + (b.long - a.long) * (g - a.at) / (b.at - a.at) : a.long) * 2) / 2; }   // exactly one ruler at first, and sixteen feet when he’s grown
  function caredToday(s) { var D = s.fantasy.dragon; return D && D.on === s.day ? D.did : {}; }
  function dragonMeal(s) { var C = s.garden.crops, L = CROP_ORDER.filter(function (k) { return CROPS[k].kind === 'veg' && C[k] > 0; }).sort(function (a, b) { return C[b] - C[a]; }); return L[0] || null; }   // something from the garden, if there is any
  // in the garage he learns to catch, and in the barn, where there's room, he learns to fly. Five tricks, one after another, and each takes three goes: a mess, nearly, and there it is.
  // 'grab' comes first: Kreos throws a ball up, and he jumps and misses, 5 times, then 4, then 3, before he catches it
  var TRICKS = [
    { id: 'grab', name: 'Grab it!', say: ['{n} jumped and missed. Five times! Then he caught it, and looked very surprised.', '{n} missed four times, and caught it on the fifth. He’s getting higher!', '{n} only missed three times. Then he snatched it right out of the air!'] },
    { id: 'flap', name: 'Flap', say: ['Kreos flapped his arms. {n} flapped one wing, then the other, then fell over.', '{n} is flapping both wings at once now. There’s dust everywhere.', '{n} flapped so hard that his feet left the floor!'] },
    { id: 'hop', name: 'Big hop', say: ['Kreos hopped. {n} hopped. He forgot to open his wings.', '{n} opened his wings at the top of the hop. That’s the idea!', '{n} hopped, spread his wings, and came down as slowly as a leaf!'] },
    { id: 'glide', name: 'Glide', say: ['{n} ran, jumped, and rolled the rest of the way.', '{n} glided halfway across the barn, and skidded the other half.', '{n} glided from one end of the barn to the other!'] },
    { id: 'hover', name: 'Stay up', say: ['{n} stayed up while Kreos counted to one.', '{n} wobbled in the air while Kreos counted to three.', '{n} went up to the rafters and stayed there! One day even this barn won’t be big enough.'] }], GOES = 3;
  function lessonNow(s) {   // the next lesson: which trick, and how it will go. Once he knows them all, he shows off a different one each day
    var f = s.fantasy.dragon.fly || 0, barn = dragonPlace(s) === 'garden'; if (f >= GOES && !barn) return { t: 0, q: GOES - 1, done: true };   // he can catch. The rest waits for the barn
    return f < TRICKS.length * GOES ? { t: Math.floor(f / GOES), q: f % GOES, done: false } : { t: 1 + s.day % (TRICKS.length - 1), q: GOES - 1, done: true };
  }
  function tricksKnown(s) { return Math.min(TRICKS.length, Math.floor((s.fantasy.dragon && s.fantasy.dragon.fly || 0) / GOES)); }
  A.careDragon = function (s, what, how) {
    var D = s.fantasy.dragon, n = dragonName(s), m; if (!D) return no('There’s nobody to look after yet.'); if (D.left) return no(n + ' has gone home to the tower.'); if (CARE_ORDER.indexOf(what) < 0) return no('He tipped his head to one side.'); if (caredToday(s)[what]) return no({ feed: 'He’s full! He can eat again tomorrow.', play: 'He’s all played out for today.', brush: 'His scales are shining already.' }[what]);
    if (what === 'feed') { m = dragonMeal(s); if (m) s.garden.crops[m]--; else if (s.coins >= DRAGON.snack) pay(s, 'home', -DRAGON.snack, { x: 'Dragon snack', n: 1 }); else return no('A dragon snack costs ' + DRAGON.snack + ' coins. Or grow him something in the garden!'); }
    if (D.on !== s.day) { D.on = s.day; D.did = {}; } D.did[what] = true; var c = Object.keys(D.did).length, r = ok(cap(n) + ({ feed: m ? ' ate it all up: ' + CROPS[m].name.toLowerCase() + ', straight from the garden!' : ' ate a dragon snack in one gulp.', play: how === 'fetch' ? ' ran after the stick, and brought back a bigger one.' : ' bounced the ball right back to Kreos. Twice! Then he kept it.', brush: ' hummed the whole time, and his scales shone.' }[what]) + (c === DRAGON.need ? ' What a good day! His scales are tingling.' : '')); r.care = what; r.fetch = what === 'play' && how === 'fetch';
    var L = what === 'play' && dragonPlace(s) !== 'home' ? lessonNow(s) : null; if (L && !(L.done && !L.t && how === 'fetch')) {   // once he can catch, it's fetch some days in the garage
      var T = TRICKS[L.t]; r.fetch = false; r.lesson = { t: L.t, q: L.q }; r.msg = cap(T.say[L.q].replace('{n}', n)) + (c === DRAGON.need ? ' What a good day! His scales are tingling.' : '');
      if (!L.done) { D.fly = (D.fly || 0) + 1; D.t5 = true; if (L.q === GOES - 1) log(s, cap(n) + (L.t ? ' learned a flying trick in the barn: ' + T.name.toLowerCase() + '.' : ' learned to catch a ball right out of the air.')); }
    }
    return r;
  };
  function cap(t) { return t.charAt(0).toUpperCase() + t.slice(1); }
  function dragonNight(s) {   // at the end of a day
    var D = s.fantasy.dragon; if (!D || D.on !== s.day || Object.keys(D.did).length < DRAGON.need) return; var was = dragonSize(s); D.good = (D.good || 0) + 1; if (dragonSize(s) > was) log(s, cap(dragonName(s)) + ' has grown! He’s a ' + SIZES[dragonSize(s)].name + ' now, ' + dragonInches(s) + ' inches long.' );   // where he's gone, Kreos finds out for himself
  }
  function dragonName(s) { var D = s.fantasy.dragon; return D && D.name || 'the baby dragon'; }
  A.hatchEgg = function (s) {
    if (!canHatch(s)) return no(s.fantasy.dragon ? 'The egg has hatched already.' : 'Nothing happened. It must be waiting for something.'); if (s.place !== 'home') return no('The egg is on the dresser at home.');
    s.fantasy.dragon = { day: s.day, name: '', good: 0, on: 0, did: {} }; s.fantasy.knows = s.fantasy.knows || s.day; log(s, 'Played the hatching song to the egg, all the way to the end, and he woke up: a baby dragon!'); return ok('');
  };
  A.nameDragon = function (s, name) {
    var D = s.fantasy.dragon, n = luteName(name); if (!D) return no('There’s nobody to name yet.'); if (D.name) return no(D.name + ' has a name already.'); if (!/[\p{L}\p{N}]/u.test(n)) return no('A name needs at least one letter.');
    D.name = n; log(s, 'Named the baby dragon ' + n + '.'); return ok(n + '! The baby dragon hummed. He likes it.');
  };
  function eggName(s) { return s.fantasy.dragon ? dragonName(s) : s.fantasy.knows ? 'dragon egg' : 'mysterious egg'; }
  function learnLore(s, id, where) { s.fantasy.lore[id] = s.day; log(s, (where || 'In a dream') + ', Kreos learned some dragon lore: ' + LORE.filter(function (L) { return L.id === id; })[0].title.toLowerCase() + '.'); }
  A.realmLore = function (s, id) {
    var L = LORE.filter(function (q) { return q.id === id; })[0], T = townAt(s); if (!L || !L.who) return no('Nobody here knows about that.'); if (s.fantasy.lore[id]) return no('Kreos knows that already.');
    if (L.at === 'castle' ? s.realm.map !== 'castle' : !T || T.name !== L.at) return no('Nobody here knows about that.');
    learnLore(s, id); return ok('Dragon lore: ' + L.title + '! (' + loreCount(s) + ' of ' + LORE.length + ')');
  };
  function workOut(s) { var F = s.fantasy; if (F.knows || !F.egg || loreCount(s) < 3) return ''; F.knows = s.day; log(s, 'Worked out that the mysterious egg is a dragon egg!'); return 'Kreos sat straight up in bed. Warm, scaly, glowing at night… The mysterious egg is a DRAGON egg!'; }
  function eggHere(s) { var R = caveRoom(s), F = s.fantasy; return !!(R && R.chest && s.cave.role !== 'explorer' && !F.egg && !F.carry); }
  A.takeEgg = function (s) {
    if (!eggHere(s)) return no('There’s no egg here.'); if (caveFoe(s)) return no('The ' + CREATURES[caveFoe(s)].name + ' is curled up around it!');
    s.fantasy.carry = s.day; log(s, 'Found a mysterious egg in the Crystal Wyrm’s nest.');
    return ok('What a mysterious egg! It’s scaly, it’s warm, and as heavy as a watermelon. Kreos wrapped it in his scarf. Better get it safely home.');
  };
  function eggHome(s) { var F = s.fantasy; if (!F.carry || s.place !== 'home') return ''; F.carry = 0; if (F.egg) return ''; F.egg = s.day; log(s, 'Put the mysterious egg on the bedroom dresser.'); return 'The mysterious egg is on the bedroom dresser now, safe and sound. It’s starting to glow… Touch it tonight!'; }
  // the Sparkle Trader: a cardboard stall just inside the cave, open whenever Kreos is playing pretend
  // n: how many (potions only): a number, or 'max' for as many as the coins buy. Kreos can carry up to 999
  A.buyFantasy = function (s, id, n) {
    var F = s.fantasy, it = id === 'potion' ? POTION : PARTS[id]; if (!it) return no('The Sparkle Trader doesn’t have that.');
    if (!atTrader(s)) return no(s.cave.dream ? 'The Sparkle Trader’s shop is in the village.' : makeBelieve(s) ? 'The Sparkle Trader’s stall is by the cave entrance, where the daylight comes in.' : 'The Sparkle Trader only opens for warriors and magicians.');
    if (caveFoe(s)) return no('Not in the middle of a battle!');
    if (F.coins < it.cost) return no('The ' + it.name.toLowerCase() + ' costs ' + it.cost + ' fantasy coins. Kreos has ' + F.coins + '. Beat creatures' + (s.cave.dream ? '' : ' in the cave') + ' for more.');
    if (id === 'potion') { var room = 999 - F.potions, want = n === 'max' ? Math.min(room, Math.floor(F.coins / it.cost)) : Math.min(room, Math.max(1, Math.floor(+n) || 1));
      if (room <= 0) return no('Kreos can’t carry any more potions! (999)'); if (want * it.cost > F.coins) return no(want + ' potions cost ' + want * it.cost + ' fantasy coins. Kreos has ' + F.coins + '.');
      F.coins -= want * it.cost; F.potions += want; return ok('“A fine choice!” said the Sparkle Trader. Kreos got ' + (want === 1 ? 'a ' + it.name.toLowerCase() : want + ' fizzy potions') + ' for ' + want * it.cost + ' fantasy coins, and has ' + F.potions + ' now.'); }
    F.coins -= it.cost; F.parts[id]++;
    return ok('“A fine choice!” said the Sparkle Trader. Kreos got a ' + it.name.toLowerCase() + ' for ' + it.cost + ' fantasy coins.');
  };
  // build a companion from 3 pieces of one kind of creature
  A.buildPal = function (s, kind, name) {
    var F = s.fantasy, K = CREATURES[kind]; if (!K) return no('Pick which creature’s pieces to build with.');
    if (!atTrader(s)) return no(s.cave.dream ? 'Kreos builds companions at the Sparkle Trader’s shop in the village.' : makeBelieve(s) ? 'Kreos builds companions at the Sparkle Trader’s table, by the cave entrance.' : 'Companions are make-believe. Go in as a warrior or a magician to build one.');
    if (caveFoe(s)) return no('Not in the middle of a battle!');
    if (F.pals.length >= PALS.max) return no('Kreos already has ' + PALS.max + ' companions. That’s a full team!');
    if (F.pieces[kind] < PALS.cost) return no('A ' + K.name.toLowerCase() + ' companion takes ' + PALS.cost + ' ' + K.piece + 's. Kreos has ' + F.pieces[kind] + '.');
    var nm = String(name || '').replace(/[^\w '’-]/g, '').trim().slice(0, PALS.nameMax) || K.pal.name;
    F.pieces[kind] -= PALS.cost; F.pals.push({ kind: kind, name: nm, parts: [], day: s.day }); if (F.buddy < 0) F.buddy = F.pals.length - 1;
    log(s, 'Built a creature companion: ' + nm + ', from ' + PALS.cost + ' ' + K.piece + 's.');
    return ok('Kreos glued ' + PALS.cost + ' ' + K.piece + 's together, added a few gems and… meet ' + nm + '! ' + (F.buddy === F.pals.length - 1 ? nm + ' will come along.' : ''));
  };
  A.palPart = function (s, i, part) {
    var F = s.fantasy, P = F.pals[i], T = PARTS[part]; if (!P || !T) return no('Pick a companion and a part.');
    if (!atTrader(s)) return no(s.cave.dream ? 'Kreos sticks parts on at the Sparkle Trader’s shop in the village.' : 'Kreos sticks parts on at the Sparkle Trader’s table, by the cave entrance.');
    if (P.parts.indexOf(part) >= 0) return no(P.name + ' already has ' + T.name.toLowerCase() + '.');
    if (!F.parts[part]) return no('Kreos needs ' + T.name.toLowerCase() + ' first. The Sparkle Trader sells them for ' + T.cost + ' fantasy coins.');
    F.parts[part]--; P.parts.push(part);
    return ok('Kreos stuck the ' + T.name.toLowerCase() + ' onto ' + P.name + '. ' + T.text);
  };
  // training at a village stable: a session costs fantasy coins and gives experience
  A.trainPal = function (s, i) {
    var F = s.fantasy, P = F.pals[i]; if (!P) return no('Pick a companion to train.');
    if (realmNear(s) !== 'stable') return no('Companions train at the stable, in any village.');
    if (palLevel(P) >= PAL_LV.max) return no(P.name + ' is as strong as a companion can get!');
    var cost = trainCost(P); if (F.coins < cost) return no('A training session for ' + P.name + ' costs ' + cost + ' fantasy coins. Kreos has ' + F.coins + '.');
    F.coins -= cost; var up = palGrow(s, P, PAL_LV.train);
    return ok(P.name + ' ran laps round the stable yard and practiced with the horse. +' + PAL_LV.train + ' experience.' + up);
  };
  // choosing the team: tap a Star Knight to bring them along, or tap again to leave them at the castle
  A.setParty = function (s, n) {
    var R = s.realm; n = +n; if (!(n >= 0 && n < 5)) return no('Pick a knight.'); if (!allKnightsHome(R)) return no('The Star Knights aren’t all home yet.');
    if (inBand(R, n)) return no(KNIGHT_HELP[n].name + ' is in the band now, playing in ' + wasteThe(bandRegion(n)) + '. If the music stops, the gray comes back.');
    R.party = (R.party || []).slice(); var i = R.party.indexOf(n);
    if (i >= 0 && R.map === 'wastes') return no('“We’re not leaving you out here,” said ' + KNIGHT_HELP[n].name + '. The team stays together in the wastelands.');
    if (i >= 0) { R.party.splice(i, 1); return ok(KNIGHT_HELP[n].name + ' will wait at the castle.'); }
    R.party.push(n); R.party.sort(); return ok(KNIGHT_HELP[n].name + ' joined the team! ' + KNIGHT_HELP[n].short + '.');
  };
  // charms picked from one list: tap one to put it on (into a free pocket) or take it off. Without a holder, one charm at a time
  A.toggleCharm = function (s, id) {
    var F = s.fantasy, K = KIT[id]; if (!K || K.slot !== 'charm' || !F.kit[id]) return no('Kreos doesn’t have that.');
    var pockets = F.kit.holder ? ['charm', 'charm2', 'charm3'] : ['charm'], on = pockets.filter(function (q) { return F.wear[q] === id; })[0];
    if (on) { F.wear[on] = null; s.cave.hp = Math.min(s.cave.hp, maxHp(s)); return ok('Kreos took off the ' + K.name + '.'); }
    var free = pockets.filter(function (q) { return !F.wear[q]; })[0];
    if (!free) { if (!F.kit.holder) { F.wear.charm = id; return ok('Kreos swapped in the ' + K.name + '. A charm holder from the Gear Maker fits three.'); } return no('All three pockets are full. Take a charm off first.'); }
    F.wear[free] = id; return ok('Kreos put on the ' + K.name + '.');
  };
  // which companion comes along into the cave (-1: none)
  A.pickBuddy = function (s, i) {
    var F = s.fantasy; i = Number(i);
    if (i === -1) { F.buddy = -1; return ok('Kreos is going it alone for now.'); }
    if (!F.pals[i]) return no('Kreos doesn’t have that companion.');
    if (caveFoe(s)) return no('Not in the middle of a battle!');
    F.buddy = i; return ok(F.pals[i].name + ' is coming along!');
  };
  A.drinkPotion = function (s) {
    var F = s.fantasy, c = s.cave; if (!makeBelieve(s)) return no('Potions are make-believe. They only work while Kreos is playing warrior or magician.');
    if (!F.potions) return no('Kreos has no potions. The Sparkle Trader sells them for ' + POTION.cost + ' fantasy coins.');
    if (c.hp >= maxHp(s)) return no('Kreos’s hearts are already full.');
    F.potions--; c.hp = Math.min(maxHp(s), c.hp + POTION.hearts);
    return ok('Glug, glug, fizz! Kreos drank a fizzy potion and feels great.');
  };
  // ==== the Imagination Realm (design section "The realm") ====
  // A whole country Kreos dreams of: a big world with a small village in the middle, five kinds of land, and a cave of
  // two large levels. It is made at random from a seed the first time, and stays the same ever after. Positions are in
  // tiles (a tile is 16 pixels of the pixel art); x + 0.5 is the middle of a tile.
  // Tiles: 0 open ground, 1 path, 2 water, 3 tree, 4 rock, 5 hill (slow going), 6 bridge, 7 building, 8 fence, 10 floor, 11 wall, 12 nothing
  var REALM = { w: 128, h: 96, dw: 64, dh: 48, cw: 28, ch: 20, block: 4, sight: 8, foes: 74, chests: 22 };
  var LANDS = ['plains', 'forest', 'desert', 'mountains', 'marsh', 'hills'];
  var LAND_FOES = { plains: ['puff', 'puff', 'stalker'], forest: ['stalker', 'stalker', 'puff'], desert: ['cactus', 'cactus', 'stalker'], mountains: ['yeti', 'yeti', 'cactus'], marsh: ['toad', 'toad', 'stalker'], hills: ['puff', 'toad', 'stalker', 'cactus'] };
  // behind each star door: a dungeon of its own land, its own creatures and its own boss, with one of the best things
  // in the game at the end. dark: how dark it is (as in the cave); pace: how fast its floor patches are (brambles, quicksand, ice, bog, cart rails)
  var VAULTS = [{ name: 'The Rootwork', land: 'forest', dark: 0, pace: 0.55, foes: ['sprout', 'tangler'], boss: 'trunk' }, { name: 'The Crinkled Tomb', land: 'desert', dark: 1, pace: 0.45, foes: ['wrapling', 'drifter'], boss: 'crinkle' }, { name: 'The Frostfold Halls', land: 'mountains', dark: 0, pace: 1.7, foes: ['imp', 'spinner'], boss: 'flurry' },
    { name: 'The Sunken Sogworks', land: 'marsh', dark: 1, pace: 0.5, foes: ['bubbler', 'rustler'], boss: 'snapper' }, { name: 'The Hollow Hill', land: 'hills', dark: 1, pace: 1.7, foes: ['roller', 'whirligig'], boss: 'rumble' }];
  function vaultOf(key) { return /^v[0-4]$/.test(key) ? VAULTS[+key[1]] : null; }
  function pathOf(key) { return /^k[0-4]$/.test(key) ? VAULTS[+key[1]] : null; }   // a knights' path: the star dungeon above it
  var PATH_NAME = 'The Knights’ Path';
  function treasuresIn(R) { return [0, 1, 2, 3, 4].filter(function (n) { return R.opened['prize' + n]; }).length; }   // the five treasures behind the star doors: the secret stairs stay sealed until Kreos has them all
  var CAVE_FOES = { d1: ['bat', 'bat', 'spider', 'ghost'], d2: ['spider', 'ghost', 'knight', 'knight'] }, MAPS = ['world', 'd1', 'd2', 'castle', 'v0', 'v1', 'v2', 'v3', 'v4', 'k0', 'k1', 'k2', 'k3', 'k4', 'stargate', 'heights', 'deeps', 'farside', 'wastes', 'tower', 'isle', 'underpeak', 'deepmine', 'elfwood', 'elftown', 'dryriver', 'newriver', 'rotgate', 'rotdeep', 'chewden', 'wormden', 'threadden', 'tinyden', 'rotpit'];
  var OPEN = { 0: 1, 1: 1, 5: 1, 6: 1, 10: 1 };
  // the villages: the first is home. houses: left and bottom tile (each is 5 wide and 4 deep), who keeps shop there;
  // kind: a stable, or an empty lot (bare ground to build on, roped off). mid: the column of the road
  // that runs top to bottom; road: the row of the one that runs across; plaza: the open square round the well.
  // keep: how much room the village took up before the villages grew, so the rest of the realm stays where it was
  var TOWN = [{ name: 'Foldover', w: 29, h: 21, mid: 13, road: 9, well: [16, 12], plaza: [10, 11, 19, 13], keep: 13.5, houses: [{ x: 2, y: 8, roof: 'red', who: 'trader' }, { x: 8, y: 8, roof: 'blue', who: 'kit' }, { x: 16, y: 8, roof: 'purple' }, { x: 22, y: 8, roof: 'red', kind: 'stable', who: 'stable' },
      { x: 2, y: 18, roof: 'green' }, { x: 8, y: 18, kind: 'lot' }, { x: 16, y: 18, roof: 'blue', kind: 'smithy', who: 'smith' }, { x: 22, y: 18, roof: 'red' }] },
    { name: 'Tapewell', w: 24, h: 17, mid: 10, road: 7, well: [5, 9], keep: 11, houses: [{ x: 2, y: 6, roof: 'green', who: 'trader' }, { x: 12, y: 6, roof: 'purple' }, { x: 18, y: 6, roof: 'blue', kind: 'stable', who: 'stable' }, { x: 2, y: 14, roof: 'red' }, { x: 12, y: 14, kind: 'lot' }, { x: 18, y: 14, kind: 'lot' }] },
    { name: 'Strawton', w: 24, h: 17, mid: 10, road: 7, well: [5, 9], keep: 11, houses: [{ x: 2, y: 6, roof: 'blue', who: 'kit' }, { x: 12, y: 6, roof: 'green' }, { x: 18, y: 6, roof: 'red', kind: 'stable', who: 'stable' }, { x: 2, y: 14, roof: 'purple' }, { x: 12, y: 14, kind: 'lot' }, { x: 18, y: 14, kind: 'lot' }] }];
  var REALM_CACHE = {};
  function noise2(seed, scale) {   // smooth random hills, 0 to 1
    var h = function (x, y) { var n = Math.imul(x * 374761393 + y * 668265263 ^ seed, 1274126177); n = Math.imul(n ^ (n >>> 13), 1103515245); return ((n ^ (n >>> 16)) >>> 0) / 4294967296; }, s = function (u) { return u * u * (3 - 2 * u); };
    return function (x, y) { x /= scale; y /= scale; var X = Math.floor(x), Y = Math.floor(y), u = s(x - X), v = s(y - Y); return (h(X, Y) * (1 - u) + h(X + 1, Y) * u) * (1 - v) + (h(X, Y + 1) * (1 - u) + h(X + 1, Y + 1) * u) * v; };
  }
  function flood(m, x0, y0) { var seen = new Uint8Array(m.w * m.h), q = [y0 * m.w + x0]; seen[q[0]] = 1; while (q.length) { var i = q.pop(), x = i % m.w, y = (i - x) / m.w; [[1, 0], [-1, 0], [0, 1], [0, -1]].forEach(function (d) { var nx = x + d[0], ny = y + d[1], j = ny * m.w + nx; if (nx >= 0 && ny >= 0 && nx < m.w && ny < m.h && !seen[j] && OPEN[m.t[j]] && !m.solid[j]) { seen[j] = 1; q.push(j); } }); } return seen; }
  function newMap(key, w, h, fill) { return { key: key, w: w, h: h, t: new Uint8Array(w * h).fill(fill), b: new Uint8Array(w * h), solid: {}, things: [], foes: [], towns: [], houses: [] }; }
  function worldMap(seed) {
    var C = REALM, w = C.w, h = C.h, r = seeded(Math.imul(seed ^ 0x9e3779b9, 2654435761) >>> 0), m = newMap('world', w, h, 0), x, y, i, k, T0 = TOWN[0], hx = (w - T0.w) >> 1, hy = (h - T0.h) >> 1;
    var s1 = Math.floor(r() * 1e9), wob = noise2(s1, 13), wat = noise2(s1 + 1, 8), tre = noise2(s1 + 2, 4), roc = noise2(s1 + 3, 6), edge = noise2(s1 + 4, 5), hil = noise2(s1 + 9, 3.2), turn = r() * 6.283, cx = hx + T0.w / 2, cy = hy + T0.h / 2, order = [1, 2, 3, 4, 5];
    for (i = 4; i > 0; i--) { k = Math.floor(r() * (i + 1)); var sw = order[i]; order[i] = order[k]; order[k] = sw; }
    for (y = 0; y < h; y++) for (x = 0; x < w; x++) {
      i = y * w + x; var dx = (x - cx) / w, dy = (y - cy) / h, far = Math.hypot(dx, dy) + (wob(x, y) - 0.5) * 0.14, a = (Math.atan2(dy, dx) + turn + (wob(x + 50, y + 9) - 0.5) * 1.2 + 12.566) % 6.283, b = far < 0.2 ? 0 : order[Math.floor(a / 6.2832 * 5) % 5], t = 0, rim = Math.min(x, y, w - 1 - x, h - 1 - y);
      m.b[i] = b;   //        plains forest desert mountains marsh hills
      if (wat(x, y) < [0.17, 0.2, 0.08, 0.14, 0.36, 0.14][b]) t = 2; else if (roc(x, y) > [0.84, 0.8, 0.76, 0.58, 0.84, 0.74][b]) t = 4; else if (tre(x, y) > [0.76, 0.54, 0.78, 0.72, 0.66, 0.74][b] || r() < [0.02, 0.07, 0.03, 0.03, 0.05, 0.02][b]) t = 3; else if (hil(x, y) > [0.82, 2, 0.8, 0.66, 2, 0.5][b]) t = 5;
      if (rim < 2 + edge(x, y) * 3) t = b === 4 ? 2 : 4;
      m.t[i] = t;
    }
    var set = function (x, y, t) { if (x >= 0 && y >= 0 && x < w && y < h) m.t[y * w + x] = t; }, taken = [];
    // a village: a fenced green with houses, a well and crossing roads
    var town = function (n, X, Y, b) {
      var T = TOWN[n], mid = T.mid; for (var y = -2; y < T.h + 2; y++) for (var x = -2; x < T.w + 2; x++) { m.b[(Y + y) * w + X + x] = b; var inn = x >= 0 && y >= 0 && x < T.w && y < T.h; set(X + x, Y + y, inn && (x === 0 || y === 0 || x === T.w - 1 || y === T.h - 1) ? 8 : 0); }
      var ry = T.road; for (x = 0; x < T.w; x++) { set(X + x, Y + ry, 1); set(X + x, Y + ry + 1, 1); } for (y = 0; y < T.h; y++) { set(X + mid, Y + y, 1); set(X + mid + 1, Y + y, 1); }
      if (T.plaza) for (y = T.plaza[1]; y <= T.plaza[3]; y++) for (x = T.plaza[0]; x <= T.plaza[2]; x++) set(X + x, Y + y, 1);
      // the road along the bottom row, so every front door can be reached
      for (x = 1; x < T.w - 1; x++) set(X + x, Y + T.h - 2, 1);
      T.houses.forEach(function (q) { m.houses.push({ x: X + q.x, y: Y + q.y, roof: q.roof || null, who: q.who || null, kind: q.kind || 'home', town: n }); for (var yy = 0; yy < 4; yy++) for (var xx = 0; xx < 5; xx++) { set(X + q.x + xx, Y + q.y - yy, q.kind === 'lot' ? 1 : 7); if (q.kind === 'lot') m.solid[(Y + q.y - yy) * w + X + q.x + xx] = 1; } });   // a lot is roped off: bare ground, but no walking in
      m.solid[(Y + T.well[1]) * w + X + T.well[0]] = m.solid[(Y + T.well[1]) * w + X + T.well[0] + 1] = 1; m.towns.push({ name: T.name, x: X, y: Y, w: T.w, h: T.h, well: [X + T.well[0] + 1, Y + T.well[1] + 1], gate: [X + mid, Y + ry] }); taken.push([X + T.w / 2, Y + T.h / 2, T.keep]);
    };
    town(0, hx, hy, 0); m.start = { x: hx + T0.mid + 0.5, y: hy + T0.road + 3.7 }; var s0 = (hy + T0.road) * w + hx + T0.mid;
    // a way through: the cheapest route, then made walkable. Roads are easy to follow; the sealed doors only get a gap in the trees
    var carve = function (tx, ty, road) {
      var D = new Float64Array(w * h).fill(1e9), P = new Int32Array(w * h).fill(-1), goal = ty * w + tx, bk = [[s0]], c0 = 0, jit = noise2(s1 + 5 + tx * 7 + ty, 3), dd = [1, -1, w, -w], cost = [2, 1, 7, 5, 11, 3, 1]; D[s0] = 0;
      while (c0 < bk.length) { var B = bk[c0]; if (!B || !B.length) { c0++; continue; } var i = B.pop(); if (Math.floor(D[i]) < c0) continue; if (i === goal) break;
        for (var q = 0; q < 4; q++) { var j = i + dd[q], nx = j % w, ny = (j - nx) / w; if (nx < 2 || ny < 2 || nx >= w - 2 || ny >= h - 2 || m.t[j] === 7 || m.t[j] === 8 || (m.solid[j] && j !== goal)) continue;
          var nd = D[i] + cost[m.t[j]] + jit(nx, ny) * 4; if (nd < D[j]) { D[j] = nd; P[j] = i; var f = Math.floor(nd); (bk[f] = bk[f] || []).push(j); } } }
      var put = function (j) { var o = m.t[j]; if (o === 7 || o === 8 || m.solid[j]) return; if (o === 2) m.t[j] = 6; else if (road) m.t[j] = o === 6 ? 6 : 1; else if (o !== 1 && o !== 6) m.t[j] = 0; };
      put(goal); for (var j2 = P[goal]; j2 >= 0 && j2 !== s0; j2 = P[j2]) { put(j2); if (j2 % w + 1 < w - 2) put(j2 + 1); }
    };
    // stamp something into a wall of rock, open to the south. x, y: the tile it stands on
    var nook = function (x, y) { var b = m.b[y * w + x]; for (var xx = -2; xx <= 2; xx++) { for (var yy = -3; yy <= 0; yy++) { set(x + xx, y + yy, 4); m.b[(y + yy) * w + x + xx] = b; } for (yy = 1; yy <= 2; yy++) set(x + xx, y + yy, 0); } m.solid[y * w + x] = 1; };
    var spot = function (minV, size, land) { for (var n = 0; n < 1500; n++) { var mx = 5 + size, x = Math.floor(mx + r() * (w - 2 * mx)), y = Math.floor(mx + 2 + r() * (h - 2 * mx - 4)), g = n < 900 ? 1 : 1 - (n - 900) / 1000; if (land !== undefined && n < 800 && m.b[y * w + x] !== land) continue; if (Math.hypot(x - cx, (y - cy) * 1.15) < minV * g || taken.some(function (p) { return Math.hypot(p[0] - x, p[1] - y) < (size + p[2] + 6) * g; })) continue; taken.push([x, y, size]); return [x, y]; } return null; };
    var big = []; [1, 2].forEach(function (n) { var T = TOWN[n], q = spot(30, 10, n === 1 ? 2 : 5) || [20 * n, 14]; taken.pop(); town(n, q[0] - (T.w >> 1), q[1] - (T.h >> 1), m.b[q[1] * w + q[0]]); big.push(m.towns[n].gate); });
    var cs = spot(32, 9, 3) || [w - 20, 16]; for (y = -8; y <= 4; y++) for (x = -9; x <= 9; x++) set(cs[0] + x, cs[1] + y, 0); for (y = -6; y <= 0; y++) for (x = -6; x <= 6; x++) set(cs[0] + x, cs[1] + y, 7); for (y = 1; y <= 4; y++) { set(cs[0], cs[1] + y, 1); set(cs[0] + 1, cs[1] + y, 1); set(cs[0] - 1, cs[1] + y, 1); }
    m.castle = { x: cs[0], y: cs[1] }; m.solid[cs[1] * w + cs[0]] = 1;
    var cv = spot(34, 3) || [12, h - 14]; nook(cv[0], cv[1]); m.things.push({ id: 'cave', type: 'cave', x: cv[0], y: cv[1] }, { id: 'castle', type: 'castle', x: cs[0], y: cs[1] });
    for (i = 0; i < 5; i++) { var d = spot(24, 3, [1, 2, 3, 4, 5][i]) || [10 + i * 20, 9]; nook(d[0], d[1]); m.things.push({ id: 'door' + i, type: 'door', n: i, x: d[0], y: d[1] }); }
    var springs = []; for (i = 0; i < 4; i++) { var sp = spot(20, 2); if (!sp) break; for (y = -1; y <= 2; y++) for (x = -2; x <= 2; x++) set(sp[0] + x, sp[1] + y, 0); m.solid[sp[1] * w + sp[0]] = 1; m.things.push({ id: 'spring' + i, type: 'spring', x: sp[0], y: sp[1] }); springs.push(sp); }
    big.forEach(function (g) { carve(g[0], g[1], true); }); carve(cs[0], cs[1] + 2, true); carve(cv[0], cv[1] + 1, true); springs.forEach(function (q) { carve(q[0], q[1] + 1, false); }); m.things.forEach(function (q) { if (q.type === 'door') carve(q.x, q.y + 1, false); });
    var ok2 = flood(m, hx + 8, hy + 10), tries = 0, away = function (x, y, n) { return !m.towns.some(function (T) { return x >= T.x - n && y >= T.y - n && x < T.x + T.w + n && y < T.y + T.h + n; }) && Math.hypot(x - cs[0], y - cs[1]) > 10; }, round = [1, -1, w, -w, w + 1, w - 1, -w + 1, -w - 1];
    for (i = 0; i < C.chests && tries < 20000; tries++) { x = 3 + Math.floor(r() * (w - 6)); y = 3 + Math.floor(r() * (h - 6)); k = y * w + x; if (!ok2[k] || (m.t[k] !== 0 && m.t[k] !== 5) || round.some(function (d) { return !ok2[k + d]; }) || !away(x, y, 3) || m.things.some(function (q) { return Math.hypot(q.x - x, q.y - y) < 8; })) continue;   // open all round, so it's never in the way
      m.t[k] = 0; m.solid[k] = 1; m.things.push({ id: 'chest' + i, type: 'chest', x: x, y: y, gold: 8 + Math.floor(r() * 15), extra: r() }); i++; }
    for (i = 0, tries = 0; i < C.foes && tries < 20000; tries++) { x = Math.floor(r() * w); y = Math.floor(r() * h); k = y * w + x; if (!ok2[k] || m.solid[k] || !away(x, y, 6) || m.foes.some(function (q) { return Math.hypot(q.x - x, q.y - y) < 5; })) continue; var L = LAND_FOES[LANDS[m.b[k]]]; m.foes.push({ id: 'w' + i, kind: L[Math.floor(r() * L.length)], x: x + 0.5, y: y + 0.5 }); i++; }
    // the old mountain pass, just east of the castle: rubble at first, with workers clearing it. Made last, so nothing else moves
    // the old mountain pass: the end of a little snowy valley in the mountains, where the rock closes in on three sides. The pass is cut
    // into the rock face at the valley's end, so nothing is stamped or carved and nothing else in the realm moves
    var fl0 = flood(m, hx + 8, hy + 10), best = null, px = null, py = null;
    for (y = 6; y < h - 4; y++) for (x = 5; x < w - 5; x++) { k = y * w + x; if (!fl0[k] || m.solid[k] || m.b[k] !== 3 || m.t[k - w] !== 4 || m.solid[k - w]) continue;
      if (m.things.some(function (T) { return Math.hypot(T.x - x, T.y - y) < 7; }) || m.towns.some(function (T) { return x > T.x - 5 && y > T.y - 5 && x < T.x + T.w + 5 && y < T.y + T.h + 5; }) || Math.hypot(x - cs[0], y - cs[1]) < 10) continue;
      var rock = 0, open = 0; for (var yy = -3; yy <= 3; yy++) for (var xx = -3; xx <= 3; xx++) { var t2 = m.t[(y + yy) * w + x + xx]; if (t2 === 4) rock++; if (Math.abs(xx) <= 1 && Math.abs(yy) <= 1 && fl0[(y + yy) * w + x + xx]) open++; }
      var sc = rock * 3 - open * 2 - Math.hypot(x - cs[0], y - cs[1]) * 0.15; if (!best || sc > best[0]) best = [sc, x, y - 1]; }
    if (best) { px = best[1]; py = best[2]; m.solid[py * w + px] = 1; }
    if (px != null) { m.things.push({ id: 'pass', type: 'pass', x: px, y: py }); m.pass = { x: px, y: py };
    m.things = m.things.filter(function (q) { return q.type !== 'chest' || Math.hypot(q.x - px, q.y - py) > 6; }); m.foes = m.foes.filter(function (q) { return Math.hypot(q.x - px, q.y - py) > 8; }); }
    // the passage to the wastelands: in a pocket of rock by the realm's east edge, in the hills if there is one there, with rock above,
    // to the right and below. Cut into the rock face like the old pass, so nothing else moves
    var bw = null, rk = function (a, b) { return a >= w || b >= h || a < 0 || b < 0 || m.t[b * w + a] === 4; }; [12, 22, 40].forEach(function (reach) { if (bw) return; for (y = 6; y < h - 6; y++) for (x = w - reach; x < w - 3; x++) { k = y * w + x; if (!fl0[k] || m.solid[k] || !rk(x, y - 1) || m.solid[k - w] || !fl0[k + w]) continue;
      if (m.things.some(function (T) { return Math.hypot(T.x - x, T.y - y) < 6 && T.type !== 'chest'; }) || m.towns.some(function (T) { return x > T.x - 4 && y > T.y - 4 && x < T.x + T.w + 4 && y < T.y + T.h + 4; })) continue;
      var sw = m.b[k] === 5 ? 9 : 0, a1, b1; for (a1 = -2; a1 <= 2; a1++) for (b1 = 1; b1 <= 2; b1++) if (rk(x + a1, y - b1)) sw += 1; for (b1 = 0; b1 <= 3; b1++) for (a1 = 2; a1 <= 4; a1++) if (rk(x + a1, y + b1)) sw += 1; for (a1 = -2; a1 <= 1; a1++) if (rk(x + a1, y + 4) || rk(x + a1, y + 5)) sw += 1; for (b1 = 0; b1 <= 2; b1++) for (a1 = -2; a1 <= 0; a1++) if (fl0[(y + b1) * w + x + a1]) sw += 1.2; sw -= Math.abs(x - (w - 7)) * 0.9; if (!bw || sw > bw[0]) bw = [sw, x, y - 1]; } });
    if (bw) { m.solid[bw[2] * w + bw[1]] = 1; m.things.push({ id: 'wastes', type: 'wastes', x: bw[1], y: bw[2] }); m.wastes = { x: bw[1], y: bw[2] }; m.things = m.things.filter(function (q) { return q.type !== 'chest' || Math.hypot(q.x - bw[1], q.y - bw[2]) > 4; }); m.foes = m.foes.filter(function (q) { return Math.hypot(q.x - bw[1], q.y - bw[2]) > 8; }); }
    // the elves' front gate (1.92): deep in the forest, as far from any village as the trees go. Placed after everything else, so nothing moves
    var fg = null, fl1 = flood(m, hx + 8, hy + 10), clearAt = function (X, Y) { var q = Y * w + X; return fl1[q] && !m.solid[q] && (m.t[q] === 0 || m.t[q] === 5); }; [1, -1].forEach(function (land) { if (fg) return; for (y = 8; y < h - 8; y++) for (x = 8; x < w - 8; x++) { k = y * w + x; if (land > 0 && m.b[k] !== land || !clearAt(x, y) || !clearAt(x, y + 1) || !clearAt(x, y + 2) || !clearAt(x - 1, y + 1) || !clearAt(x + 1, y + 1)) continue;
      if (m.things.some(function (T) { return Math.hypot(T.x - x, T.y - y) < 6; })) continue; var near1 = Math.min.apply(null, m.towns.map(function (T) { return Math.hypot(T.x + T.w / 2 - x, T.y + T.h / 2 - y); }).concat([Math.hypot(cs[0] - x, cs[1] - y)])), wood = 0, a2, b2; for (b2 = -4; b2 <= 1; b2++) for (a2 = -5; a2 <= 5; a2++) if (m.t[(y + b2) * w + x + a2] === 3) wood++; var sg = Math.min(near1, 34) + wood * 0.7 - (clearAt(x - 1, y) ? 1 : 0) - (clearAt(x + 1, y) ? 1 : 0); if (!fg || sg > fg[0]) fg = [sg, x, y]; } });
    if (fg) { var side1 = [fg[1], fg[1] - 1, fg[1] + 1], n0 = fl1.reduce(function (a, b) { return a + b; }, 0), shut1 = 0; side1.forEach(function (X) { var q = fg[2] * w + X; if (fl1[q]) shut1++; }); var was1 = side1.map(function (X) { return m.solid[fg[2] * w + X]; }); side1.forEach(function (X) { m.solid[fg[2] * w + X] = 1; }); if (flood(m, hx + 8, hy + 10).reduce(function (a, b) { return a + b; }, 0) < n0 - shut1) side1.slice(1).forEach(function (X, i) { m.solid[fg[2] * w + X] = was1[i + 1]; });   // the posts only stand where they don't cut anything off
      m.things.push({ id: 'frontgate', type: 'frontgate', x: fg[1], y: fg[2] }); m.front = { x: fg[1], y: fg[2] }; m.foes = m.foes.filter(function (q) { return Math.hypot(q.x - fg[1], q.y - fg[2]) > 6; }); }
    // the way to the Dry River (1.93): a gully in a rock face by an edge of the realm, the one that's the shortest walk from the elves' front gate. Cut into
    // the rock like the old pass, so nothing moves. bed: where the old riverbed shows, all the way from the gate
    if (fg) { var fl2 = flood(m, hx + 8, hy + 10), far2 = new Int32Array(w * h).fill(-1), was2 = new Int32Array(w * h).fill(-1), Q2 = [(fg[2] + 1) * w + fg[1]], h2 = 0, dg = null; far2[Q2[0]] = 0; while (h2 < Q2.length) { var q2 = Q2[h2++]; [1, -1, w, -w].forEach(function (d) { var n2 = q2 + d; if (far2[n2] < 0 && fl2[n2] && !m.solid[n2]) { far2[n2] = far2[q2] + 1; was2[n2] = q2; Q2.push(n2); } }); }
      [9, 14, 24, 48].forEach(function (reach) { if (dg) return; for (y = 4; y < h - 4; y++) for (x = 4; x < w - 4; x++) { k = y * w + x; if (Math.min(x, y, w - 1 - x, h - 1 - y) > reach || far2[k] < 14 || m.t[k - w] !== 4 || m.solid[k - w] || !fl2[k + w] || (dg && far2[k] >= dg[0])) continue; if (m.things.some(function (T) { return Math.hypot(T.x - x, T.y - y) < 6; }) || m.towns.some(function (T) { return x > T.x - 4 && y > T.y - 4 && x < T.x + T.w + 4 && y < T.y + T.h + 4; }) || Math.hypot(x - cs[0], y - cs[1]) < 11) continue; dg = [far2[k], x, y - 1]; } });
      if (dg) { m.solid[dg[2] * w + dg[1]] = 1; m.things.push({ id: 'drygate', type: 'drygate', x: dg[1], y: dg[2] }); m.dry = { x: dg[1], y: dg[2] }; m.bed = {}; var Pr = [], ends2 = []; for (k = (dg[2] + 1) * w + dg[1]; k >= 0; k = was2[k]) { Pr.push([k % w + 0.5, Math.floor(k / w) + 0.5]); if (was2[k] < 0 || Pr.length === 1) ends2.push(k); }
        var okAt = function (q) { return fl2[Math.floor(q[1]) * w + Math.floor(q[0])]; }; for (i = 0; i < 90; i++) Pr = Pr.map(function (q, n) { if (!n || n === Pr.length - 1) return q; var a = Pr[n - 1], b = Pr[n + 1], z = [(a[0] + q[0] + b[0]) / 3, (a[1] + q[1] + b[1]) / 3]; return okAt(z) ? z : q; });   // the walk from one to the other, with all of its corners worn off
        riverIn(m, riverLine(Pr.filter(function (q, n) { return n % 4 === 0 || n === Pr.length - 1; }), 1.15, 0.7, 0), function (k) { if (fl2[k] && !m.solid[k]) m.bed[k] = 1; }); ends2.forEach(function (k) { m.bed[k] = 1; }); m.foes = m.foes.filter(function (q) { return Math.hypot(q.x - dg[1], q.y - dg[2]) > 6; }); } }
    // the blacksmith's tongs, left beside the spring closest to Foldover
    var near = m.things.filter(function (q) { return q.type === 'spring'; }).sort(function (a, b) { return Math.hypot(a.x - hx - 14, a.y - hy - 10) - Math.hypot(b.x - hx - 14, b.y - hy - 10); })[0]; if (near) m.things.push({ id: 'find_tongs', type: 'find', job: 'tongs', bit: 1, x: near.x + 2, y: near.y + 1 });
    return m;
  }
  // inside the castle: a great hall with a carpet up to the throne
  function castleMap() {
    var C = REALM, w = C.cw, h = C.ch, m = newMap('castle', w, h, 11), x, y; for (y = 3; y < h - 1; y++) for (x = 2; x < w - 2; x++) m.t[y * w + x] = 10; for (y = 5; y < h - 1; y++) { m.t[y * w + 13] = m.t[y * w + 14] = 1; }
    [[7, 7], [20, 7], [7, 11], [20, 11], [7, 15], [20, 15]].forEach(function (q) { m.solid[q[1] * w + q[0]] = 1; }); m.solid[4 * w + 13] = m.solid[4 * w + 14] = 1;
    m.things.push({ id: 'gate', type: 'gate', x: 13, y: h - 1 }, { id: 'ruler', type: 'ruler', x: 13, y: 4 }, { id: 'royal0', type: 'chest', x: 3, y: 3, gold: 25, extra: 0.1 }, { id: 'royal1', type: 'chest', x: 24, y: 3, gold: 25, extra: 0.5 }); m.solid[3 * w + 3] = m.solid[3 * w + 24] = 1; m.start = { x: 14, y: h - 2.6 }; return m;
  }
  // nothing stands in a way through (1.85.7). Stairs, slabs, chests, springs and treasures go against a bare stretch of wall, clear of
  // every tunnel that comes into the room and of each other. The tunnels themselves stay where they were, so saved maps still fit
  function clearWays(m) {
    var w = m.w, floor = function (x, y) { var t = m.t[y * w + x]; return !!OPEN[t] || t === 4; }, ORDER = ['up', 'down', 'treasure', 'stair', 'spring', 'chest'], put = [], where = {};
    var hung = m.things.filter(function (T) { return ORDER.indexOf(T.type) >= 0; }).sort(function (a, b) { return ORDER.indexOf(a.type) - ORDER.indexOf(b.type); });
    hung.forEach(function (T) { where[T.id] = m.rooms.filter(function (q) { return T.y === q.y && T.x >= q.x && T.x < q.x + q.w; })[0]; m.solid[T.y * w + T.x] = 0; });
    hung.forEach(function (T) {
      var q = where[T.id], best = null, small = T.type === 'chest' || T.type === 'spring', x0 = q.x, x1 = q.x + q.w - 1, y1 = q.y + q.h - 1, tryAt = function (x, y, extra) {
        var c = extra + Math.abs(x - T.x) * 0.2, k; for (k = -2; k <= 2; k++) { var a = Math.abs(k), pen = a === 0 ? 60 : a === 1 ? 30 : 6; if (floor(x + k, q.y - 1) && x + k >= x0 && x + k <= x1) c += Math.max(0, pen - (y - q.y) * 12); if (floor(x + k, y1 + 1) && x + k >= x0 && x + k <= x1) c += Math.max(0, pen - (y1 - y) * 12); if (y + k >= q.y && y + k <= y1) { if (floor(x0 - 1, y + k)) c += Math.max(0, pen - (x - x0) * 12); if (floor(x1 + 1, y + k)) c += Math.max(0, pen - (x1 - x) * 12); } }
        put.forEach(function (o) { var d = Math.max(Math.abs(o.x - x), Math.abs(o.y - y)); c += d < 2 ? 80 : d < 3 ? 26 : d < 4 ? 4 : 0; if (/^(up|down)$/.test(o.type) && Math.abs(o.x - x) < 2 && y > o.y && y < o.y + 4) /* and never right where he lands */ c += 40; if (o.x === x && y > o.y && y < o.y + 3 && o.type !== 'spring' && o.type !== 'chest') c += 300; }); if (!best || c < best[0]) best = [c, x, y]; };
      for (var x = x0; x <= x1; x++) tryAt(x, q.y, 0);
      if (small || best[0] >= 20) for (var y = q.y + 1; y < y1 + (small ? 1 : 0); y++) { tryAt(x0, y, 5); tryAt(x1, y, 5); }   // no room on the back wall: a side wall will do
      T.x = best[1]; T.y = best[2]; put.push(T);
    });
    hung.forEach(function (T) { m.solid[T.y * w + T.x] = 1; for (var y = -1; y <= 2; y++) for (var x = -1; x <= 1; x++) { var k = (T.y + y) * w + T.x + x; if (m.t[k] === 4) m.t[k] = 10; }
      if (T.type === 'up') m.start = { x: T.x + 0.5, y: T.y + 1.6 }; if (T.type === 'down') m.end = { x: T.x + 0.5, y: T.y + 1.6 }; });
    return m;
  }
  function dungeonMap(seed, key) {
    var C = REALM, w = C.dw, h = C.dh, V = vaultOf(key), two = key !== 'd1', most = V ? 11 : 17, r = seeded(Math.imul(seed ^ (V ? 0x1b873593 + 7919 * (+key[1] + 1) : two ? 0x51ed270b : 0x2545f491), 2654435761) >>> 0), m = newMap(key, w, h, 12), rooms = [], n, i, x, y, k;
    for (n = 0; n < 500 && rooms.length < most; n++) { var rw = 6 + Math.floor(r() * 7), rh = 5 + Math.floor(r() * 5), rx = 3 + Math.floor(r() * (w - rw - 6)), ry = 4 + Math.floor(r() * (h - rh - 7)); if (rooms.some(function (q) { return rx < q.x + q.w + 3 && rx + rw + 3 > q.x && ry < q.y + q.h + 4 && ry + rh + 4 > q.y; })) continue; rooms.push({ x: rx, y: ry, w: rw, h: rh, cx: rx + (rw >> 1), cy: ry + (rh >> 1), to: [], d: -1 }); }
    var dig = function (x, y) { if (x > 1 && y > 2 && x < w - 2 && y < h - 2) m.t[y * w + x] = 10; };
    rooms.forEach(function (q) { for (var yy = 0; yy < q.h; yy++) for (var xx = 0; xx < q.w; xx++) dig(q.x + xx, q.y + yy); });
    var join = function (a, b) { var A = rooms[a], B = rooms[b], x = A.cx, y = A.cy, side = r() < 0.5, go = function (hor) { while (hor ? x !== B.cx : y !== B.cy) { if (hor) x += B.cx > x ? 1 : -1; else y += B.cy > y ? 1 : -1; dig(x, y); dig(x + 1, y); dig(x, y + 1); dig(x + 1, y + 1); } }; go(side); go(!side); A.to.push(b); B.to.push(a); };
    var inn = [0], out = rooms.map(function (q, i) { return i; }).slice(1), dist = function (a, b) { return Math.abs(rooms[a].cx - rooms[b].cx) + Math.abs(rooms[a].cy - rooms[b].cy); };
    while (out.length) { var best = null; inn.forEach(function (a) { out.forEach(function (b) { var d = dist(a, b); if (!best || d < best[2]) best = [a, b, d]; }); }); join(best[0], best[1]); inn.push(best[1]); out.splice(out.indexOf(best[1]), 1); }
    for (i = 0; i < 3; i++) { var p = Math.floor(r() * rooms.length), q2 = Math.floor(r() * rooms.length); if (p !== q2 && rooms[p].to.indexOf(q2) < 0 && dist(p, q2) < 34) join(p, q2); }
    var si = 0; rooms.forEach(function (q, i) { if (q.cy > rooms[si].cy) si = i; }); var Q = [si]; rooms[si].d = 0; while (Q.length) { var z = Q.shift(); rooms[z].to.forEach(function (o) { if (rooms[o].d < 0) { rooms[o].d = rooms[z].d + 1; Q.push(o); } }); }
    var fi = si; rooms.forEach(function (q, i) { if (q.d > rooms[fi].d || (q.d === rooms[fi].d && q.w * q.h > rooms[fi].w * rooms[fi].h)) fi = i; });
    for (y = 1; y < h - 1; y++) for (x = 1; x < w - 1; x++) { k = y * w + x; if (m.t[k] === 12 && [-w - 1, -w, -w + 1, -1, 1, w - 1, w, w + 1].some(function (d) { return m.t[k + d] === 10; })) m.t[k] = 11; }
    var A = rooms[si], Z = rooms[fi], add = function (id, type, x, y, more) { var T = { id: id, type: type, x: x, y: y }; Object.keys(more || {}).forEach(function (q) { T[q] = more[q]; }); m.things.push(T); m.solid[y * w + x] = 1; };
    add('up', 'up', A.cx, A.y); m.start = { x: A.cx + 0.5, y: A.y + 1.6 }; add('stair' + key[1], 'stair', A.x + A.w - 1, A.y, { n: +key[1] });   // the secret stair down to the knights' path
    if (!two) { add('down', 'down', Z.cx, Z.y); m.end = { x: Z.cx + 0.5, y: Z.y + 1.6 }; } else { add(V ? 'prize' + key[1] : 'treasure', 'treasure', Z.cx, Z.y); m.foes.push({ id: V ? key + 'boss' : 'boss', kind: V ? V.boss : 'dragon', x: Z.cx + 0.5, y: Z.y + 2.2, boss: true }); add(V ? key + 'spring' : 'spring9', 'spring', A.x, A.y); }
    var left = rooms.map(function (q, i) { return i; }).filter(function (i) { return i !== si && i !== fi; }).sort(function (a, b) { return rooms[a].to.length - rooms[b].to.length || rooms[b].d - rooms[a].d; });
    left.slice(0, V ? 4 : 7).forEach(function (a, i) { var q = rooms[a]; add(key + 'chest' + i, 'chest', q.x + (r() < 0.5 ? 0 : q.w - 1), q.y, { gold: 12 + Math.floor(r() * 18) + (two ? 8 : 0), extra: r() }); });
    if (key === 'd1') {   // three lumps of ore for the blacksmith, in rooms well apart
      var fo = flood(m, Math.floor(m.start.x), Math.floor(m.start.y)); left.slice().reverse().filter(function (a) { return fo[rooms[a].cy * w + rooms[a].cx] && !m.solid[rooms[a].cy * w + rooms[a].cx]; }).slice(0, 3).forEach(function (a, i) { m.things.push({ id: 'find_ore' + i, type: 'find', job: 'ore', bit: 1 << i, x: rooms[a].cx, y: rooms[a].cy }); }); }
    if (V) {   // what grows there: patches of its own floor (5), and things standing about (4), never two together and never in the way
      var pn = noise2(Math.floor(r() * 1e9), 3); for (y = 2; y < h - 2; y++) for (x = 2; x < w - 2; x++) if (m.t[y * w + x] === 10 && pn(x, y) > 0.66 && Math.hypot(x - A.cx, y - A.y) > 3) m.t[y * w + x] = 5;
      rooms.forEach(function (q, i) { for (var n = 0; n < 12; n++) { var px = q.x + 1 + Math.floor(r() * (q.w - 2)), py = q.y + 1 + Math.floor(r() * (q.h - 2)), pk = py * w + px; if (Math.abs(px - q.cx) < 2 || Math.abs(py - q.cy) < 2 && i !== fi || Math.hypot(px - Z.cx, py - Z.y) < 4 || [0, 1, -1, w, -w, w + 1, w - 1, 1 - w, -1 - w].some(function (d) { var t = m.t[pk + d]; return (t !== 10 && t !== 5) || m.solid[pk + d]; })) continue; m.t[pk] = 4; } });
    }
    left.forEach(function (a) { var q = rooms[a], L = V ? V.foes : CAVE_FOES[key], c = 1 + Math.floor(r() * 2); for (var j = 0; j < c; j++) { var fx = q.x + 1 + r() * (q.w - 2), fy = q.y + 1.5 + r() * (q.h - 2.5), kd = L[Math.floor(r() * L.length)]; if (!realmOpen(m, fx, fy)) { fx = q.cx + 0.5; fy = q.cy + 0.5; } m.foes.push({ id: key + 'f' + m.foes.length, kind: kd, x: fx, y: fy }); } });
    m.rooms = rooms; return clearWays(m);
  }
  // the knights' path under a star door ('k0' under 'v0'): the same land, darker. A winding chain of rooms from the
  // secret stair to the hall where a knight stands guard, under the control of something from outside. A few side
  // rooms hold chests. Its seed is picked at random the first time Kreos goes down, then kept, so the map stays put
  // ---- Under-Peak: the dwarven kingdom (1.29). Below the throne hall of the Deep Road, behind a gate that opens to the right knock: the biggest cavern of
  // all, with a dark city in it. Kreos mines ore, forges new hearts for the three Great Lamps, and lights them. Then the throne hall opens, and he finds out
  // where the dwarves went. (They never went far: the diggers and Foreman Pebble are their great-great-grandchildren.)
  var PEAK = { w: 144, h: 112, rest: 2, throne: [71, 87] };
  var ORES = { iron: { name: 'iron', gives: 2, coins: 6, color: '#c89a7a' }, moon: { name: 'moonstone', gives: 1, coins: 15, color: '#bfe0ff' }, ember: { name: 'emberglass', gives: 1, coins: 15, color: '#ff9a4a' } }, ORE_ORDER = ['iron', 'moon', 'ember'];
  var LAMPS = { city: { where: 'in the city square', cost: { iron: 3, moon: 1 } }, mine: { where: 'by the mines', cost: { iron: 4, ember: 2 } }, lake: { where: 'on the glowcap lake', cost: { moon: 3, ember: 2 } } }, LAMP_ORDER = ['city', 'mine', 'lake'];
  var STONES = [
    { title: 'The First Lantern', text: '“We came in out of the rain, and only meant to stay one night. Then somebody lit a lantern, and we saw how big it was.”' },
    { title: 'The Long Dig', text: '“One tunnel at a time, for a hundred years. We never hurried. The mountain doesn’t like to be hurried.”' },
    { title: 'The Smiths', text: '“A good hammer sings. If yours doesn’t, you’re holding it too tightly.” Signed: Brunna Stonehand.' },
    { title: 'The Rule of the Hearth', text: '“Nobody eats alone. If there’s one bowl of soup, there are two spoons.”' },
    { title: 'The Glowcaps', text: '“We planted the mushrooms for supper. They glowed, so we kept them for company, and had bread.”' },
    { title: 'The Quiet', text: '“A sad song came down through the rock. The lamps went out, one by one. The hammers stopped. Nobody could remember the tune we worked to.”' },
    { title: 'The Leaving', text: '“We’re going up, to dig somewhere that still has music in it. We’ve hung our hats by the door. Yellow ones, so we can find each other.”' }];
  function freshDwarf() { return { v: 2, found: 0, deep: 0, woke: 0, gate: 0, torches: 0, torch: {}, miners: {}, tale: 0, in: 0, tool: 0, ore: { iron: 0, moon: 0, ember: 0 }, veins: {}, pick: 0, hearts: {}, lamps: {}, stones: {}, throne: 0 }; }
  function lampCount(R) { return LAMP_ORDER.filter(function (k) { return R.dwarf.lamps[k]; }).length; }
  function oreList(cost) { return ORE_ORDER.filter(function (k) { return cost[k]; }).map(function (k) { return cost[k] + ' ' + ORES[k].name; }).join(' and '); }
  var PEAK_NAMES = ['Under-Peak', 'The Long Stair', 'The Old Mines', 'The Great Forges', 'The Stone Library', 'The Hearth Hall', 'The Glowcap Lake', 'The Bridge of Hands', 'The Throne of the Mountain'];
  var WORKS = [{ id: 'city', name: 'A heart for the square’s lamp', cost: LAMPS.city.cost }, { id: 'mine', name: 'A heart for the mine’s lamp', cost: LAMPS.mine.cost }, { id: 'lake', name: 'A heart for the lake’s lamp', cost: LAMPS.lake.cost }, { id: 'pick', name: 'A dwarven pickaxe', text: 'Every vein gives twice as much.', cost: { iron: 4 } }, { id: 'torch', name: 'Four miner’s torches', cost: { iron: 1, ember: 1 } }];
  function peakMap(seed) {
    var r = seeded(seed), w = PEAK.w, h = PEAK.h, m = newMap('underpeak', w, h, 12), i, x, y, it, c = [], MW = 38, reg = function (x0, y0, x1, y1, n) { for (var b = y0; b < y1; b++) for (var a = x0; a < x1; a++) m.b[b * w + a] = n; };
    var oval = function (cx, cy, rx, ry, v, rough) { for (y = 1; y < h - 1; y++) for (x = 1; x < w - 1; x++) { var a = Math.atan2(y - cy, x - cx), k = rough ? 1 + Math.sin(a * 5 + seed % 7) * 0.05 + Math.sin(a * 11 + seed % 5) * 0.035 : 1; if (Math.pow((x + 0.5 - cx) / rx, 2) + Math.pow((y + 0.5 - cy) / ry, 2) < k * k) m.t[y * w + x] = v; } };
    // the old mines, to the west: wild tunnels, and a way through
    for (i = 0; i < MW * h; i++) c.push(r() < 0.47 ? 1 : 0); for (it = 0; it < 5; it++) { var nc = c.slice(); for (y = 1; y < h - 1; y++) for (x = 1; x < MW - 1; x++) { var k = 0; for (var dy = -1; dy <= 1; dy++) for (var dx = -1; dx <= 1; dx++) k += c[(y + dy) * MW + x + dx]; nc[y * MW + x] = k >= 5 ? 1 : 0; } c = nc; }
    for (y = 22; y < 100; y++) for (x = 2; x < MW - 1; x++) if (c[y * MW + x]) m.t[y * w + x] = 10; tline(m, [42, 46], [20, 46], 1, 10); tline(m, [20, 46], [10, 30], 1, 10); tline(m, [20, 46], [8, 66], 1, 10); tline(m, [8, 66], [24, 80], 1, 10); tline(m, [24, 80], [12, 94], 1, 10); tline(m, [24, 80], [30, 60], 1, 10); tline(m, [30, 60], [20, 46], 1, 10);
    oval(72, 44, 33, 23, 10, true); oval(116, 84, 23, 17, 10, true); oval(118, 84, 14, 9, 14, true);   // the city cavern, and the lake
    var halls = [{ x: 64, y: 5, w: 16, h: 10 }, { x: 110, y: 34, w: 28, h: 20 }, { x: 104, y: 6, w: 24, h: 14 }, { x: 36, y: 6, w: 18, h: 11 }, { x: 54, y: 88, w: 36, h: 20 }]; halls.forEach(function (H) { trect(m, H.x, H.y, H.w, H.h, 6); }); trect(m, 64, 37, 17, 13, 6); m.halls = halls.concat([{ x: 64, y: 37, w: 17, h: 13 }]);
    var keep = function (t) { return t === 6; }; tline(m, [72, 14], [72, 38], 1, 5, keep); tline(m, [40, 45], [64, 45], 1, 5, keep); tline(m, [80, 45], [111, 45], 1, 5, keep); tline(m, [72, 49], [72, 80], 1, 5, keep); tline(m, [118, 34], [118, 19], 1, 5, keep); tline(m, [120, 53], [120, 70], 1, 5, keep); tline(m, [45, 16], [45, 32], 1, 5, keep); tline(m, [45, 32], [54, 36], 1, 5, keep); tline(m, [80, 62], [98, 80], 1, 5, keep); tline(m, [72, 62], [80, 62], 1, 5, keep);
    for (y = 69; y < 78; y++) for (x = 40; x < 98; x++) { var e0 = m.t[y * w + x]; if (x > 70 && x < 74) m.t[y * w + x] = 6; else if (e0 === 12 || e0 === 10) { if (Math.abs(y - 73) < 4 + Math.sin(x * 0.7) * 1.2 && !(x > 88)) m.t[y * w + x] = 13; } }   // the gulf in front of the throne hall, and the one bridge over it
    tline(m, [120, 70], [120, 84], 1, 6); trect(m, 116, 80, 9, 7, 6);   // a causeway, out to an island in the lake
    [[116, 39], [124, 39], [132, 39], [116, 49], [132, 49]].forEach(function (q) { trect(m, q[0], q[1], 2, 2, 15); });
    trect(m, 71, 80, 3, 2, 5); edges(m);
    reg(0, 0, w, h, 0); reg(0, 20, 38, 101, 2); reg(60, 0, 86, 18, 1); reg(106, 32, 142, 56, 3); reg(100, 0, 134, 22, 4); reg(32, 0, 58, 19, 5); reg(92, 64, 143, 104, 6); reg(40, 66, 91, 86, 7); reg(50, 86, 94, 111, 8);
    m.start = { x: 72.5, y: 8.7 }; tthing(m, 'peakup', 'peakup', 72, 4); tthing(m, 'anvil', 'anvil', 124, 44);
    tthing(m, 'lamp_city', 'greatlamp', 72, 42, { lamp: 'city' }); tthing(m, 'lamp_mine', 'greatlamp', 41, 42, { lamp: 'mine' }); m.t[42 * w + 41] = 10; tline(m, [41, 43], [41, 45], 0, 10, function (t) { return t === 5; }); tthing(m, 'lamp_lake', 'greatlamp', 120, 82, { lamp: 'lake' });
    // a door of roots in the wall past the lake, for whoever has the silver leaf (1.90)
    var ld = null, lf = flood(m, 72, 8); for (y = 66; y < 100; y++) for (x = 113; x < 143; x++) if (m.t[y * w + x] === 11 && lf[(y + 1) * w + x] && m.t[(y + 1) * w + x] === 10 && lf[(y + 2) * w + x]) { var ls = Math.abs(y - 78) + (142 - x) * 0.8 + (lf[(y + 1) * w + x - 1] && lf[(y + 1) * w + x + 1] ? 0 : 40); if (!ld || ls < ld[0]) ld = [ls, x, y]; } if (ld) tthing(m, 'leafdoor', 'leafdoor', ld[1], ld[2]);
    // where the New River comes in (1.94), and three things by the lake that say what happened
    var ng = null, okL = function (a, b) { return lf[b * w + a] && m.t[b * w + a] === 10 && !m.solid[b * w + a] && !m.things.some(function (T) { return Math.hypot(T.x - a, T.y - b) < 2.6; }); }; for (y = 64; y < 100; y++) for (x = 92; x < 142; x++) if (m.t[y * w + x] === 11 && !m.solid[y * w + x] && okL(x, y + 1) && lf[(y + 2) * w + x]) { var ns = Math.hypot(x - 104, y - 72) + (lf[(y + 1) * w + x - 1] && lf[(y + 1) * w + x + 1] ? 0 : 40) + (ld && Math.hypot(x - ld[1], y - ld[2]) < 6 ? 60 : 0); if (!ng || ns < ng[0]) ng = [ns, x, y]; } if (ng) tthing(m, 'newgate', 'newgate', ng[1], ng[2]);
    LAKECLUES.forEach(function (q) { var b = null; for (y = 66; y < 101; y++) for (x = 93; x < 141; x++) { if (!okL(x, y) || !okL(x - 1, y) || !okL(x + 1, y) || !lf[(y + 1) * w + x] || m.t[(y + 1) * w + x] === 5) continue; var wet = false; for (i = 0; i < 25; i++) if (m.t[(y + (i / 5 | 0) - 2) * w + x + i % 5 - 2] === 14) wet = true; if (!wet && q.id !== 'plan') continue; if (ng && Math.abs(x - ng[1]) < 3 && y > ng[2] && y < ng[2] + 5) continue; var d9 = Math.hypot(x - q.near[0], y - q.near[1]); if (!b || d9 < b[0]) b = [d9, x, y]; } if (b) tthing(m, 'lake_' + q.id, 'lakeclue', b[1], b[2], { clue: q.id }); });
    // and seven patches of glowcaps worth picking, and a place for Mica's bench, by the way in to the New River (1.95)
    CAPS.forEach(function (q, n) { var b = null; for (y = 66; y < 101; y++) for (x = 93; x < 141; x++) { if (!okL(x, y) || !lf[(y + 1) * w + x] || m.t[(y + 1) * w + x] === 5 || ng && Math.abs(x - ng[1]) < 5 && y > ng[2] && y < ng[2] + 5) continue; var d8 = Math.hypot(x - q[0], y - q[1]); if (!b || d8 < b[0]) b = [d8, x, y]; } if (b) tthing(m, 'cap' + n, 'glowpatch', b[1], b[2], { n: n }); });
    if (ng) { var bb = null; for (y = ng[2] + 1; y < ng[2] + 6; y++) for (x = ng[1] - 5; x < ng[1] + 6; x++) { if (!lf[y * w + x] || m.t[y * w + x] !== 10 || m.solid[y * w + x] || Math.abs(x - ng[1]) < 2) continue; var d7 = Math.hypot(x - ng[1] - 2.6, y - ng[2] - 2); if (!bb || d7 < bb[0]) bb = [d7, x, y]; } m.bench = bb ? [bb[1] + 0.5, bb[2] + 0.6] : [ng[1] + 0.5, ng[2] + 2.6]; }
    var td = 82; for (x = 70; x < 75; x++) m.t[td * w + x] = 11; tthing(m, 'thronedoor', 'thronedoor', 72, td); for (x = 54; x < 90; x++) m.t[87 * w + x] = 11; tthing(m, 'throneout', 'throneout', PEAK.throne[0], PEAK.throne[1]); tthing(m, 'throne', 'throne', 56, 98);
    [[57, 91], [57, 103], [86, 91], [86, 97], [86, 103], [64, 94], [64, 100], [79, 94], [79, 100], [112, 36], [135, 36], [112, 51], [135, 51], [106, 8], [125, 8], [106, 17], [125, 17], [38, 8], [51, 8]].forEach(function (q) { m.t[q[1] * w + q[0]] = 4; });
    tthing(m, 'minedown', 'minedown', 62, 87); tthing(m, 'minecart', 'minecart', 67, 7);   // the little door in the throne hall, down to the Deep Mines, and a quick way there from the Long Stair
    // the houses: rows of small stone doors round the square
    [[52, 32], [60, 30], [82, 30], [90, 33], [50, 54], [59, 57], [84, 56], [93, 52], [96, 40], [48, 40], [64, 33], [77, 33], [58, 37], [83, 37], [57, 42], [85, 42], [58, 49], [84, 49], [65, 53], [76, 53], [67, 27], [76, 27]].forEach(function (q, n) { for (i = 0; i < 4; i++) { var k0 = q[1] * w + q[0] + i; if (m.t[k0] === 10) m.solid[k0] = 1; } m.things.push({ id: 'dhouse' + n, type: 'dhouse', x: q[0] + 1, y: q[1], n: n }); });
    [[68, 12, 0], [30, 47, 1], [112, 44, 2], [44, 8, 3], [112, 74, 4], [66, 66, 5], [116, 9, 6]].forEach(function (q) { var best = null; for (y = q[1] - 4; y <= q[1] + 4; y++) for (x = q[0] - 4; x <= q[0] + 4; x++) { if (!realmOpen(m, x, y) || !realmOpen(m, x - 1, y) || !realmOpen(m, x + 1, y) || !realmOpen(m, x, y + 1) || m.t[y * w + x] === 5) continue; var d = Math.hypot(x - q[0], y - q[1]); if (!best || d < best[0]) best = [d, x, y]; } if (best) tthing(m, 'stone' + q[2], 'runestone', best[1], best[2], { n: q[2] }); });
    var reach = flood(m, 72, 8), spots = [], wall = function (a, b) { return m.t[b * w + a] === 11; }; for (y = 23; y < 99; y++) for (x = 3; x < 36; x++) if (wall(x, y) && reach[(y + 1) * w + x] && m.t[(y + 1) * w + x] === 10 && !m.solid[y * w + x]) spots.push([x, y]);
    ['iron', 'moon', 'iron', 'ember', 'iron', 'iron', 'moon', 'ember', 'iron', 'moon', 'iron', 'ember', 'iron', 'moon', 'iron', 'ember'].forEach(function (o, n) { for (var tr = 0; tr < 60; tr++) { var q = spots[Math.floor(r() * spots.length)]; if (!q || m.things.some(function (T) { return Math.hypot(T.x - q[0], T.y - q[1]) < 5; })) continue; tthing(m, 'ore' + n, 'ore', q[0], q[1], { ore: o }); return; } });
    [[14, 34], [10, 90], [28, 74]].forEach(function (q, n) { var b = null; for (y = 23; y < 99; y++) for (x = 3; x < 36; x++) if (reach[y * w + x] && !m.solid[y * w + x] && [[1, 0], [-1, 0], [0, 1], [0, -1]].every(function (d) { return reach[(y + d[1]) * w + x + d[0]]; })) { var d2 = Math.hypot(x - q[0], y - q[1]); if (!b || d2 < b[0]) b = [d2, x, y]; } if (b) tthing(m, 'peakchest' + n, 'chest', b[1], b[2], { gold: 60 + n * 15, extra: 0.2 }); });
    tthing(m, 'camp0', 'camp', 76, 12); signBy(m, 'sign_square', 75, 34, 'UNDER-PEAK. West: the mines. East: the forges, the library and the lake. South: the king.'); signBy(m, 'sign_mines', 39, 48, 'THE OLD MINES. Take a pickaxe from the chest. Mind your head. Mind your feet. Mind the rock gnawers.');
    // the miners' chest, in front of the way in, right beside the road (1.42). Nothing can be mined until Kreos has the pickaxe that's in it
    var pc = null; for (y = 41; y < 50; y++) for (x = 40; x < 48; x++) if (reach[y * w + x] && m.t[y * w + x] === 10 && !m.solid[y * w + x] && !m.things.some(function (T) { return Math.hypot(T.x - x, T.y - y) < 1.9; })) { var pd = Math.hypot(x - 42, y - 47); if (!pc || pd < pc[0]) pc = [pd, x, y]; } if (pc) tthing(m, 'pickchest', 'chest', pc[1], pc[2], { tool: 1 });
    [['rockgnawer', 24, 46], ['glowworm', 12, 32], ['rockgnawer', 9, 64], ['dripling', 24, 78], ['glowworm', 14, 92], ['rockgnawer', 30, 62], ['stonesentinel', 72, 58], ['forgeimp', 120, 42], ['forgeimp', 130, 46], ['runeflitter', 114, 12], ['runeflitter', 122, 16], ['stonesentinel', 45, 24], ['dripling', 104, 76], ['stonesentinel', 90, 45]].forEach(function (q, j) { var b = null; for (y = q[2] - 6; y <= q[2] + 6; y++) for (x = q[1] - 6; x <= q[1] + 6; x++) if (x > 0 && y > 0 && x < w && y < h && reach[y * w + x] && !m.solid[y * w + x]) { var d3 = Math.hypot(x - q[1], y - q[2]); if (!b || d3 < b[0]) b = [d3, x, y]; } if (b) m.foes.push({ id: 'peak' + j, kind: q[0], x: b[1] + 0.5, y: b[2] + 0.5 }); });
    m.land = 'mountains'; return m;
  }
  // ---- the Deep Mines (1.46), under the throne hall. When the dwarves dug too far down for emberglass, they woke Emberjaw, a fire monster that eats light. It ate the light of the
  // Great Lamps, and shut everybody who fought it in black glass. The map is always the same. What changes: the thick dark in the tunnels, which only a torch in the stand beside it
  // drives back. So the map is made once for every set of lit stands (bits: one for each of the gates of dark)
  var MINE = { w: 96, h: 100, den: 83, start: { x: 48.5, y: 6.6 }, door: [48, 57], boss: [48.5, 91.6], king: [48, 95], first: 3 };
  // dark: the three tiles it fills; stand: where the torch goes
  var DARKS = [{ at: [[47, 19], [48, 19], [49, 19]], stand: [46, 16] }, { at: [[32, 30], [32, 31], [32, 32]], stand: [35, 29] }, { at: [[64, 30], [64, 31], [64, 32]], stand: [61, 29] }, { at: [[23, 20], [24, 20], [25, 20]], stand: [26, 23] },
    { at: [[23, 40], [24, 40], [25, 40]], stand: [26, 37] }, { at: [[71, 20], [72, 20], [73, 20]], stand: [70, 23] }, { at: [[71, 40], [72, 40], [73, 40]], stand: [70, 37] }, { at: [[47, 41], [48, 41], [49, 41]], stand: [46, 39] }];
  // the seven miners: where each one is shut in, and what each one does in the battle with Emberjaw
  var MINERS = [
    { name: 'Mica', at: [11, 28], help: 'water', free: ['*cough* *cough* Is it morning? It’s very dark for morning.', 'I carry the water. Buckets and buckets of it. Fire doesn’t like me one bit.', 'When it woke up, I threw my whole bucket at it. It went “tsss.” And then it turned round and looked at ME.'] },
    { name: 'Basalt', at: [84, 28], help: 'wall', free: ['Hm. You cracked it. Thanks.', 'I don’t say much. I hold things up. If something’s falling, stand behind me.', 'The roof was coming down. I held it up, so the others could run. Then it got dark. That’s all I know.'] },
    { name: 'Gneiss', at: [13, 9], help: 'soup', free: ['It’s pronounced “nice.” The G is just there to keep me company.', 'You look hungry. EVERYBODY looks hungry. As soon as this is over, I’m making soup.', 'The King came down here himself, you know. He left his crown upstairs, so he could run faster.'] },
    { name: 'Pumice', at: [82, 9], help: 'hammer', free: ['HA! Take THAT, glass! Where is it? Where’s that overgrown campfire?', 'I’ve been asleep with my hammer in my hand. I had such good dreams about using it.', 'I got it right on the nose! It SNEEZED. Hot black glass, all over me. That’s how it does it, you know. It sneezes.'] },
    { name: 'Quartz', at: [13, 48], help: 'lamp', free: ['Oh! Light! Hello, light. I missed you more than anybody.', 'Emberjaw eats light, you know. But if you give it too much at once, it gets a tummy ache.', 'It drank my lamp like a cup of tea. One slurp. Then it went up the shaft, sniffing. It could smell the Great Lamps.'] },
    { name: 'Jasper', at: [82, 48], help: 'rope', free: ['Easy, easy. I’m coming out. Mind my rope, there’s sixty feet of it.', 'You can tie up anything if you’re polite about it. I’ve tied up a rockslide.', 'The King could have got away. He stood at the bottom of the stair and blew his horn, so the others could find the way out in the dark.'] },
    { name: 'Topaz', at: [48, 49], help: 'spark', free: ['You came all this way? In the DARK? For US?', 'I’m the youngest. I’m the one who throws the emberglass. They let me because I never miss.', 'It was MY pick that broke through. One more tunnel, and it was mine. I’ve been waiting a thousand years to say sorry.'] }];
  function minerCount(R) { return MINERS.filter(function (q, i) { return R.dwarf.miners[i]; }).length; }
  function mineBits(R) { var n = 0; DARKS.forEach(function (q, i) { if (R.dwarf.torch['dark' + i]) n += 1 << i; }); return n + (R.dwarf.gate ? 256 : 0); }
  function mineMap(bits) {
    var w = MINE.w, h = MINE.h, m = newMap('deepmine', w, h, 12), r = seeded(9091), x, y, i, keep = function (t) { return t === 5; };
    var oval = function (cx, cy, rx, ry) { for (y = 1; y < h - 1; y++) for (x = 1; x < w - 1; x++) { var a = Math.atan2(y - cy, x - cx), k = 1 + Math.sin(a * 5 + cx) * 0.06 + Math.sin(a * 9 + cy) * 0.05; if (Math.pow((x + 0.5 - cx) / rx, 2) + Math.pow((y + 0.5 - cy) / ry, 2) < k * k) m.t[y * w + x] = 10; } };
    oval(48, 7.5, 11, 5); oval(48, 31, 13, 7.5); oval(13, 10, 8, 5.5); oval(11, 30, 7.5, 5.5); oval(13, 50, 8.5, 5.5); oval(82, 10, 8, 5.5); oval(84, 30, 7.5, 5.5); oval(82, 50, 8.5, 5.5); oval(48, 51, 10, 5);
    [[[38, 28], [36, 23]], [[58, 28], [60, 23]], [[24, 34], [28, 34]], [[72, 34], [68, 34]], [[40, 52], [32, 54]], [[24, 14], [33, 13]], [[72, 14], [62, 13]]].forEach(function (q) { tline(m, q[0], q[1], 1, 10); });   // side tunnels, with something at the end of each
    for (i = 0; i < 90; i++) { x = 5 + Math.floor(r() * (w - 12)); y = 5 + Math.floor(r() * 52); if (m.t[y * w + x] !== 10) continue; for (var j = 0; j < 9; j++) { var X = x + j % 3, Y = y + Math.floor(j / 3); if (X < w - 2 && Y < 56) m.t[Y * w + X] = 10; } }   // rough edges
    // the tunnels, with rails down the middle
    [[[48, 11], [48, 31]], [[48, 31], [24, 31]], [[24, 10], [24, 50]], [[24, 10], [16, 10]], [[24, 31], [14, 31]], [[24, 50], [17, 50]], [[48, 31], [72, 31]], [[72, 10], [72, 50]], [[72, 10], [80, 10]], [[72, 31], [82, 31]], [[72, 50], [78, 50]], [[48, 31], [48, 52]]].forEach(function (q) { tline(m, q[0], q[1], 1, 10); });
    DARKS.forEach(function (q) { var a = q.at[0], b = q.at[2], across = a[1] === b[1]; for (var d = -2; d <= 2; d++) for (var e = -9; e <= 9; e++) { if (Math.abs(e) < 2) continue; X = across ? q.at[1][0] + e : q.at[1][0] + d; Y = across ? q.at[1][1] + d : q.at[1][1] + e; if (X > 0 && Y > 0 && X < w - 1 && Y < h - 1) m.t[Y * w + X] = 12; } });   // solid rock on both sides of every gate of dark
    DARKS.forEach(function (q) { m.t[q.stand[1] * w + q.stand[0]] = 10; });
    [[[48, 11], [48, 31]], [[48, 31], [24, 31]], [[24, 10], [24, 50]], [[48, 31], [72, 31]], [[72, 10], [72, 50]], [[48, 31], [48, 47]]].forEach(function (q) { tline(m, q[0], q[1], 0, 5); });
    // past the iron gate: one long tunnel, with no stands and no light in it (1.50). At the end is the furnace, Emberjaw's den, an island in a lake of fire. It's all dark until Emberjaw wakes up
    for (y = 59; y < 84; y++) for (x = 47; x < 50; x++) m.t[y * w + x] = 10; [[46, 65], [50, 70], [46, 76], [50, 80]].forEach(function (q) { m.t[q[1] * w + q[0]] = m.t[(q[1] + 1) * w + q[0]] = 10; });
    for (y = 81; y < h - 1; y++) for (x = 26; x < 71; x++) { var u = Math.pow((x + 0.5 - 48.5) / 21, 2) + Math.pow((y + 0.5 - 90) / 8.4, 2), v = Math.pow((x + 0.5 - 48.5) / 13.5, 2) + Math.pow((y + 0.5 - 90) / 6.6, 2); if (u < 1) m.t[y * w + x] = v < 1 || (Math.abs(x - 48) < 2 && y < 88) ? 10 : 15; }
    [[6, 52, 3], [18, 53, 3], [88, 52, 3], [76, 53, 3], [40, 35, 3], [56, 35, 3], [7, 32, 2], [88, 32, 2]].forEach(function (q) { for (i = 0; i < q[2]; i++) for (j = 0; j < 2; j++) if (m.t[(q[1] + j) * w + q[0] + i] === 10) m.t[(q[1] + j) * w + q[0] + i] = 15; });   // little pools of it, here and there
    edges(m); for (i = 0; i < m.t.length; i++) if (m.t[i] === 12) { x = i % w; y = Math.floor(i / w); if ([[1, 0], [-1, 0], [0, 1], [0, -1]].some(function (d) { return m.t[(y + d[1]) * w + x + d[0]] === 15; })) m.t[i] = 11; }
    for (x = 45; x < 52; x++) { m.t[57 * w + x] = x > 46 && x < 50 ? 10 : 11; m.t[58 * w + x] = x > 46 && x < 50 ? 10 : 11; } for (y = 55; y < 57; y++) for (x = 46; x < 51; x++) m.t[y * w + x] = 10;
    m.start = MINE.start; tthing(m, 'mineup', 'mineup', 48, 3); m.t[3 * w + 48] = 11; [46, 47, 49, 50].forEach(function (q) { m.t[3 * w + q] = 11; }); for (x = 46; x < 51; x++) m.t[4 * w + x] = 10;
    m.dark = {}; DARKS.forEach(function (q, n) { tthing(m, 'dark' + n, 'stand', q.stand[0], q.stand[1], { dark: n }); if (!(bits >> n & 1)) q.at.forEach(function (d) { m.dark[d[1] * w + d[0]] = n + 1; m.solid[d[1] * w + d[0]] = 1; }); });
    MINERS.forEach(function (q, n) { for (y = q.at[1] - 1; y <= q.at[1] + 2; y++) for (x = q.at[0] - 2; x <= q.at[0] + 4; x++) m.t[y * w + x] = 10; tthing(m, 'glass' + n, 'glass', q.at[0], q.at[1], { miner: n }); tthing(m, 'light' + n, 'stand', q.at[0] + 2, q.at[1], { miner: n }); m.foes.push({ id: 'guard' + n, kind: 'slaggolem', x: q.at[0] + 1.5, y: q.at[1] + 3.2 }); });
    edges(m);
    [[41, 7], [36, 22], [28, 34], [68, 34], [32, 54]].forEach(function (q, n) { tthing(m, 'torchbox' + n, 'torchbox', q[0], q[1]); }); [[60, 22, 90], [33, 13, 110], [62, 13, 110]].forEach(function (q, n) { tthing(m, 'minechest' + n, 'chest', q[0], q[1], { gold: q[2], extra: 0.2 }); });
    tthing(m, 'camp0', 'camp', 55, 8); tthing(m, 'camp1', 'camp', 54, 53); tthing(m, 'sign_mine', 'sign', 44, 8, { text: 'THE DEEP MINES. Lit by torches. No torch, no digging! (Underneath, in a hurry: “It eats the light. Put a torch in every stand.”)' });
    m.gate = bits & 256 ? 'up' : 'down'; if (m.gate === 'down') { tthing(m, 'minegate', 'minegate', MINE.door[0], MINE.door[1]); for (x = 47; x < 50; x++) m.solid[57 * w + x] = 1; } tthing(m, 'kingglass', 'kingglass', MINE.king[0], MINE.king[1]);
    [['sootmoth', 44, 27], ['coalcrab', 54, 34], ['smokeling', 38, 24], ['sootmoth', 28, 31], ['coalcrab', 24, 26], ['lavasnail', 26, 35], ['smokeling', 24, 14], ['cinderhound', 24, 45], ['sootmoth', 31, 13], ['lavasnail', 68, 31], ['cinderhound', 72, 26], ['coalcrab', 70, 35], ['smokeling', 72, 45], ['sootmoth', 72, 14], ['cinderhound', 64, 13], ['lavasnail', 48, 45], ['smokeling', 36, 53]].forEach(function (q, n) { m.foes.push({ id: 'deepfoe' + n, kind: q[0], x: q[1] + 0.5, y: q[2] + 0.5 }); });
    m.foes.push({ id: 'emberjaw', kind: 'emberjaw', x: MINE.boss[0], y: MINE.boss[1], boss: true }); m.land = 'mountains'; return m;
  }
  // is there light where Kreos stands? By the way in, by the fire, or near a torch that's lit
  function mineLit(s) { var R = s.realm, D = R.dwarf; return R.y < 13 || R.y > 57 && !!D.woke || realmHere(s).things.some(function (T) { return T.type === 'stand' && D.torch[T.id] && Math.hypot(T.x + 0.5 - R.x, T.y + 0.5 - R.y) < 9; }); }
  var TORCHES_AT = 'There are more in the miners’ crates, and the great anvil in Under-Peak makes four out of 1 iron and 1 emberglass.';
  // why this vein can't be mined right now, or ''. The game asks before Kreos starts swinging
  function mineWhy(s, T) { var D = s.realm.dwarf; return !D.tool ? 'Kreos can’t mine with bare paws. He needs a pickaxe! The miners kept theirs in the chest in front of the mines.' : D.veins[T.id] && D.veins[T.id] + PEAK.rest > s.day ? 'This vein needs a rest. The mountain grows its ' + ORES[T.ore].name + ' back slowly.' : ''; }
  A.dwarfTale = function (s) { var R = s.realm; if (!R || s.place !== 'village' || !R.flew) return no('Inchworth has no tale to tell yet.'); var f = !R.dwarf.tale; R.dwarf.tale = R.dwarf.tale || s.day; if (f) log(s, 'In a dream, Inchworth told Kreos the tale of the dwarves.'); return ok('Three knocks. Wait. Then one more.'); };
  A.peakForge = function (s, id) {
    var R = s.realm; if (!R || R.map !== 'underpeak' || R.foe) return no('That needs the great anvil, in Under-Peak.'); var T = thing(s, 'anvil'), D = R.dwarf; if (Math.hypot(T.x + 0.5 - R.x, T.y + 0.5 - R.y) > 6) return no('That needs the great anvil.');
    if (id === 'coins') { var got = 0; ORE_ORDER.forEach(function (k) { got += D.ore[k] * ORES[k].coins; D.ore[k] = 0; }); if (!got) return no('There’s no ore to strike into coins.'); s.fantasy.coins += got; return ok('Clang! ' + got + ' fantasy coins, with a tiny dwarf on each one.'); }
    var W2 = WORKS.filter(function (q) { return q.id === id; })[0]; if (!W2) return no('Nobody knows how to make that.'); if (id === 'torch' && !D.found) return no('Kreos has no need of torches yet.'); if (id === 'pick' ? D.pick : D.hearts[id]) return no('That’s made already.'); if (ORE_ORDER.some(function (k) { return (W2.cost[k] || 0) > D.ore[k]; })) return no('That takes ' + oreList(W2.cost) + '.');
    ORE_ORDER.forEach(function (k) { D.ore[k] -= W2.cost[k] || 0; }); if (id === 'torch') { D.torches = Math.min(99, D.torches + 4); return ok('Four miner’s torches! Iron for the handle, emberglass for the flame. (Kreos has ' + D.torches + '.)'); } if (id === 'pick') D.pick = s.day; else D.hearts[id] = s.day; return ok(id === 'pick' ? 'A dwarven pickaxe! Every vein will give twice as much now.' : 'It glows like a small sun. A new heart, for the Great Lamp ' + LAMPS[id].where + '.');
  };
  // ---- the road to the tower: once the five Star Knights are home, they and Kreos set out together.
  // stargate: a valley under the mountains, five seals the knights open together; then over (heights) or under (deeps); farside at the end
  var TREK = { stargate: { name: 'The Star Gate', land: 'mountains' }, heights: { name: 'The High Pass', land: 'mountains' }, deeps: { name: 'The Deep Road', land: 'mountains' }, farside: { name: 'The Far Side', land: 'plains' }, wastes: { name: 'The Wastelands', land: 'wastes' }, underpeak: { name: 'Under-Peak', land: 'mountains' }, deepmine: { name: 'The Deep Mines', land: 'mountains' } };
  function trekOf(key) { return TREK[key] || null; }
  var KNIGHT_NAMES = ['Sir Rowan', 'Dame Sefa', 'Sir Hale', 'Dame Wren', 'Sir Bram'];   // the Star Knights, by the star door each kept
  var RELICS = {
    spyglass: { name: 'Dwarven spyglass', text: 'Carved on its side: “From the Watch of Under-Peak, we see every road.” Long ago, dwarves kept watch up here.' },
    lantern: { name: 'Dwarven lantern', text: 'It still glows. The dwarves lit their whole kingdom with lanterns like this. They never needed the sun.' },
    hammer: { name: 'Rune-carved hammer', text: 'The runes say: “Made by Brunna Stonehand, for the King under the Mountain.”' },
    book: { name: 'Book of stone pages', text: 'It tells how the dwarves dug the Deep Road, one tunnel at a time, for a hundred years.' },
    crown: { name: 'Crown of rough gems', text: 'The dwarf king’s crown. The king left it behind. So where did all the dwarves go?' },
    dmap: { name: 'The dwarven map', text: 'It shows the far side of the mountains, and past it, a tower. Someone scratched a warning beside it: “Don’t follow the strings.”' } };
  var RELIC_ORDER = ['spyglass', 'lantern', 'hammer', 'book', 'crown', 'dmap'];
  function tline(m, a, b, wd, v, keep) { var n = Math.max(Math.abs(b[0] - a[0]), Math.abs(b[1] - a[1])) || 1; for (var i = 0; i <= n; i++) { var x = Math.round(a[0] + (b[0] - a[0]) * i / n), y = Math.round(a[1] + (b[1] - a[1]) * i / n); for (var dy = -wd; dy <= wd; dy++) for (var dx = -wd; dx <= wd; dx++) { var X = x + dx, Y = y + dy; if (X > 0 && Y > 0 && X < m.w - 1 && Y < m.h - 1 && (!keep || !keep(m.t[Y * m.w + X]))) m.t[Y * m.w + X] = v; } } }
  function trect(m, x, y, w, h, v) { for (var j = 0; j < h; j++) for (var i = 0; i < w; i++) if (x + i > 0 && y + j > 0 && x + i < m.w - 1 && y + j < m.h - 1) m.t[(y + j) * m.w + x + i] = v; }
  function edges(m) { var w = m.w; for (var i = 0; i < m.t.length; i++) if (m.t[i] === 12) { var x = i % w, y = Math.floor(i / w); if ([[1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [-1, 1]].some(function (d) { var t = m.t[(y + d[1]) * w + x + d[0]]; return t === 10 || t === 5 || t === 6; })) m.t[i] = 11; } }
  // ways out you walk through. gapOut: the trail runs off the south edge, between two rocks (call it before edges). signBy: a signpost
  // close to it, only ever where nothing gets blocked off. archIn: where Kreos stands when he comes in through one
  function gapOut(m, id, type, x, v, more) { var w = m.w, y = m.h - 1; for (var j = m.h - 5; j <= y; j++) for (var i = -1; i <= 1; i++) { var k = j * w + x + i; if (m.t[k] === 11 || m.t[k] === 12) m.t[k] = v; if (j === y) m.solid[k] = 1; } return tthing(m, id, type, x, y, Object.assign({ dir: 's' }, more)); }
  function archIn(T) { return T.dir === 's' ? { x: T.x + 0.5, y: T.y - 0.7 } : { x: T.x + 0.5, y: T.y + 1.7 }; }
  function signBy(m, id, X, Y, text, about) {
    var w = m.w, sx = Math.floor(m.start.x), sy = Math.floor(m.start.y), f0 = flood(m, sx, sy), n0 = f0.reduce(function (a, b) { return a + b; }, 0), c = [], x, y;
    for (y = Math.max(1, Y - 6); y <= Math.min(m.h - 2, Y + 6); y++) for (x = Math.max(1, X - 6); x <= Math.min(w - 2, X + 6); x++) if (f0[y * w + x] && Math.hypot(x + 0.5 - m.start.x, y + 0.5 - m.start.y) > 1.6 && !m.things.some(function (T) { return (T.dir === 's' && Math.abs(T.x - x) < 2) || (T.dir !== 's' && T.x === x && y > T.y && y < T.y + 4) || Math.hypot(T.x - x, T.y - y) < 1.5; })) c.push([Math.hypot(x - X, y - Y), x, y]);
    c.sort(function (a, b) { return a[0] - b[0]; });
    for (var i = 0; i < c.length; i++) { var k = c[i][2] * w + c[i][1]; m.solid[k] = 1; var n1 = flood(m, sx, sy).reduce(function (a, b) { return a + b; }, 0); if (n1 === n0 - 1) { m.things.push({ id: id, type: 'sign', x: c[i][1], y: c[i][2], text: text, about: about || null }); return; } delete m.solid[k]; }
  }
  function tthing(m, id, type, x, y, more) { var T = { id: id, type: type, x: x, y: y }; Object.keys(more || {}).forEach(function (q) { T[q] = more[q]; }); m.things.push(T); m.solid[y * m.w + x] = 1; return T; }
  function stargateMap() {   // fixed, like the castle: a green valley, the five seals before the gate, and the two ways on
    var w = 40, h = 30, m = newMap('stargate', w, h, 12); trect(m, 4, 14, 32, 14, 10); tline(m, [20, 28], [20, 15], 1, 5); trect(m, 12, 6, 17, 8, 5);
    tline(m, [13, 6], [6, 2], 1, 5); tline(m, [27, 6], [34, 2], 1, 5); gapOut(m, 'back', 'trailback', 20, 5, { to: 'castle' }); edges(m);
    for (var n = 0; n < 5; n++) tthing(m, 'seal' + n, 'seal', 13 + n * 3 + (n > 1 ? 1 : 0), 8, { n: n });
    tthing(m, 'over', 'route', 6, 2, { to: 'heights' }); tthing(m, 'under', 'route', 34, 2, { to: 'deeps' }); tthing(m, 'camp0', 'camp', 9, 20);
    m.start = { x: 20.5, y: h - 3.4 }; signBy(m, 'sign_back', 23, h - 4, 'South: the old pass, and home to Castle Inchworth.'); signBy(m, 'sign_over', 12, 10, 'UP: the High Pass. Snow, wind, and a very long way down.'); signBy(m, 'sign_under', 28, 10, 'DOWN: the Deep Road, and the old dwarven kingdom. Mind your head.'); m.land = 'mountains'; return m;
  }
  function heightsMap(seed) {   // over the mountain: switchbacks up, the summit and its old watchtower, switchbacks down; two chasms with rope bridges
    var r = seeded(seed), w = 96, h = 48, m = newMap('heights', w, h, 12), pts = [[4, h - 4]], y = h - 4, x, dir = 1, i;
    while (y > 9) { y -= 6 + Math.floor(r() * 3); x = dir > 0 ? 30 + Math.floor(r() * 12) : 6 + Math.floor(r() * 8); pts.push([x, Math.max(6, y)]); dir = -dir; }
    var top = pts.length; pts.push([48, 7]); y = 7; dir = 1; while (y < h - 10) { y += 6 + Math.floor(r() * 3); x = dir > 0 ? 82 + Math.floor(r() * 8) : 56 + Math.floor(r() * 10); pts.push([x, Math.min(h - 4, y)]); dir = -dir; } pts.push([91, h - 4]);
    for (i = 1; i < pts.length; i++) tline(m, pts[i - 1], pts[i], 1, 10);
    for (i = 0; i < w * h; i++) if (m.t[i] === 10 && Math.floor(i / w) < 17) m.t[i] = 5;   // snow up high (slow going)
    trect(m, 43, 3, 11, 6, 10);   // the summit, round the old watchtower
    [[22, 26], [70, 66]].forEach(function (c) { for (var yy = 1; yy < h - 1; yy++) { var xx = Math.round(c[0] + (c[1] - c[0]) * (1 - yy / h)); for (var k = -1; k <= 1; k++) { var t = m.t[yy * w + xx + k]; m.t[yy * w + xx + k] = t === 10 || t === 5 ? 6 : 13; } } });   // chasms, and bridges where the trail crosses
    gapOut(m, 'back', 'trailback', 4, 10, { to: 'stargate' }); gapOut(m, 'exit', 'trailexit', 91, 10, { to: 'farside' }); edges(m); m.start = { x: 4.5, y: h - 3.4 };
    tthing(m, 'relic_spyglass', 'relic', 46, 4, { relic: 'spyglass' }); tthing(m, 'camp0', 'camp', pts[2][0], pts[2][1] - 2); tthing(m, 'camp1', 'camp', pts[pts.length - 3][0], pts[pts.length - 3][1] - 2); signBy(m, 'sign_back', 7, h - 4, 'This way down: the Star Gate.'); signBy(m, 'sign_exit', 88, h - 4, 'This way down: the far side of the mountains.', 'exit');
    var trail = []; for (i = 0; i < w * h; i++) if ((m.t[i] === 10 || m.t[i] === 5) && !m.solid[i]) trail.push(i);
    ['cliffgoat', 'galehawk', 'cliffgoat', 'snowsprite', 'rockslide', 'galehawk', 'snowsprite', 'rockslide', 'cliffgoat', 'galehawk'].forEach(function (k, j) { var q = trail[Math.floor((j + 0.5) / 10 * trail.length)]; m.foes.push({ id: 'heights' + j, kind: k, x: q % w + 0.5, y: Math.floor(q / w) + 0.5 }); });
    m.foes.push({ id: 'heightsboss', kind: 'summitroc', x: 48.5, y: 7.5, boss: true }); m.land = 'mountains'; return m;
  }
  function deepsMap(seed) {   // under the mountain: wild caverns, then a dwarven road, then the kingdom's halls; a great chasm before the throne hall
    var r = seeded(seed), w = 112, h = 64, m = newMap('deeps', w, h, 12), c = [], i, x, y, it;
    for (i = 0; i < 40 * h; i++) c.push(r() < 0.47 ? 1 : 0);
    for (it = 0; it < 5; it++) { var nc = c.slice(); for (y = 1; y < h - 1; y++) for (x = 1; x < 39; x++) { var k = 0; for (var dy = -1; dy <= 1; dy++) for (var dx = -1; dx <= 1; dx++) k += c[(y + dy) * 40 + x + dx]; nc[y * 40 + x] = k >= 5 ? 1 : 0; } c = nc; }
    for (y = 1; y < h - 1; y++) for (x = 1; x < 39; x++) if (c[y * 40 + x]) m.t[y * w + x] = 10;
    tline(m, [3, 4], [18, 20], 1, 10); tline(m, [18, 20], [12, 40], 1, 10); tline(m, [12, 40], [38, 32], 1, 10);   // a way through, always
    for (i = 0; i < 4; i++) { x = 6 + Math.floor(r() * 28); y = 8 + Math.floor(r() * 46); tline(m, [x, y], [x + 3, y + 2], 1, 14, function (t) { return t !== 12; }); }   // underground pools, off the way through
    tline(m, [38, 32], [52, 32], 1, 5);   // the first dwarven road
    var halls = [{ x: 52, y: 26, w: 12, h: 12 }, { x: 70, y: 8, w: 14, h: 10 }, { x: 70, y: 44, w: 14, h: 10 }, { x: 90, y: 24, w: 18, h: 16 }, { x: 54, y: 6, w: 10, h: 8 }, { x: 54, y: 48, w: 10, h: 10 }];   // entry, forges, library, throne, farms, treasury
    halls.forEach(function (H) { trect(m, H.x, H.y, H.w, H.h, 6); });
    var join = function (a, b) { var A = [a.x + (a.w >> 1), a.y + (a.h >> 1)], B = [b.x + (b.w >> 1), b.y + (b.h >> 1)]; tline(m, A, [B[0], A[1]], 1, 5, function (t) { return t === 6; }); tline(m, [B[0], A[1]], B, 1, 5, function (t) { return t === 6; }); };
    join(halls[0], halls[4]); join(halls[0], halls[5]); join(halls[4], halls[1]); join(halls[5], halls[2]); join(halls[1], halls[3]); join(halls[2], halls[3]);
    for (y = 1; y < h - 1; y++) for (var kk = -2; kk <= 2; kk++) { x = 86 + Math.round(Math.sin(y / 7) * 2) + kk; var t0 = m.t[y * w + x]; m.t[y * w + x] = t0 === 5 ? 6 : t0 === 6 ? 6 : 13; }   // the great chasm: only the two roads cross it, on bridges
    for (i = 0; i < 3; i++) m.t[12 * w + 74 + i * 4] = 15;   // the forges' fires
    for (y = 0; y <= 2; y++) for (x = 0; x <= 7; x++) m.t[y * w + x] = 12; for (y = 3; y <= 4; y++) for (x = 2; x <= 4; x++) m.t[y * w + x] = 10;
    edges(m);
    tthing(m, 'back', 'trailback', 3, 2, { to: 'stargate' }); m.start = { x: 3.5, y: 5.6 }; tthing(m, 'exit', 'trailexit', 103, 23, { to: 'farside' }); tthing(m, 'dwarfgate', 'dwarfgate', 94, 23);
    [['lantern', 74, 10], ['hammer', 80, 14], ['book', 74, 46], ['crown', 58, 51], ['dmap', 104, 26]].forEach(function (q) { tthing(m, 'relic_' + q[0], 'relic', q[1], q[2], { relic: q[0] }); });
    tthing(m, 'camp0', 'camp', 20, 22); tthing(m, 'camp1', 'camp', 56, 28); signBy(m, 'sign_back', 6, 5, 'Up and out: the Star Gate.'); signBy(m, 'sign_exit', 100, 24, 'THE FAR GATE. Beyond it: daylight, and the far side of the mountains.', 'exit');
    halls.forEach(function (H) { [[2, 2], [H.w - 3, 2], [2, H.h - 3], [H.w - 3, H.h - 3]].forEach(function (d) { var k2 = (H.y + d[1]) * w + H.x + d[0]; if (m.t[k2] === 6 && !m.solid[k2] && !m.things.some(function (q) { return Math.abs(q.x - H.x - d[0]) < 2 && Math.abs(q.y - H.y - d[1]) < 2; })) m.t[k2] = 4; }); }); m.halls = halls;   // a carved standing stone in each corner of the halls
    var reach = {}, Q = [Math.floor(m.start.y) * w + Math.floor(m.start.x)]; reach[Q[0]] = 1; while (Q.length) { var q0 = Q.shift(); [1, -1, w, -w].forEach(function (d) { var n2 = q0 + d; if (!reach[n2] && realmOpen(m, n2 % w + 0.5, Math.floor(n2 / w) + 0.5)) { reach[n2] = 1; Q.push(n2); } }); }
    [['glowworm', 10, 12], ['rockgnawer', 18, 30], ['glowworm', 28, 42], ['rockgnawer', 34, 18], ['dripling', 22, 50], ['dripling', 14, 36], ['stonesentinel', 58, 31], ['forgeimp', 77, 13], ['stonesentinel', 60, 10], ['forgeimp', 80, 50], ['stonesentinel', 60, 53], ['runeflitter', 66, 32], ['runeflitter', 96, 30]].forEach(function (q, j) {
      var best = null; Object.keys(reach).forEach(function (k) { var X = k % w, Y = Math.floor(k / w), d = Math.abs(X - q[1]) + Math.abs(Y - q[2]); if (!best || d < best[0]) best = [d, X, Y]; }); m.foes.push({ id: 'deeps' + j, kind: q[0], x: best[1] + 0.5, y: best[2] + 0.5 }); });   // the nearest spot Kreos can walk to
    m.foes.push({ id: 'deepsboss', kind: 'hollowking', x: 100.5, y: 32.5, boss: true }); m.land = 'mountains'; return m;
  }
  function farsideMap() {   // the far side: a quiet meadow below the mountains, a lookout, and the tower far off. The end of the road, for now
    var w = 40, h = 26, m = newMap('farside', w, h, 12); trect(m, 3, 6, 34, 18, 10); tline(m, [4, 22], [36, 22], 1, 5); tline(m, [20, 22], [20, 8], 1, 5); [8, 20, 32].forEach(function (x) { tline(m, [x, 22], [x, h - 2], 1, 5); });
    gapOut(m, 'from_heights', 'trailback', 8, 5, { to: 'heights' }); gapOut(m, 'home', 'trailback', 20, 5, { to: 'castle' }); gapOut(m, 'from_deeps', 'trailback', 32, 5, { to: 'deeps' }); edges(m); tthing(m, 'lookout', 'lookout', 20, 6); tthing(m, 'camp0', 'camp', 12, 14);
    m.start = { x: 20.5, y: 20.6 }; signBy(m, 'sign_heights', 11, 20, 'The High Pass: back over the mountains.'); signBy(m, 'sign_home', 23, 20, 'The old road home, to Castle Inchworth.'); signBy(m, 'sign_deeps', 29, 20, 'The Deep Road: back under the mountains.'); m.land = 'plains'; return m;
  }
  // ---- the wastelands: the biggest place of all, and the quietest. Gray from end to end, because the lute player in the tower has
  // been playing one sad song for so long that it drained the land. Five strings come down out of the sky, one in each region, each
  // with a guardian. Kreos feels one note in each. Hum all five and the storm round the tower holds its breath.
  // regions (m.b): 0 the diggers' camp, 1 meadow, 2 Stumpwood, 3 Threadbare, 4 dust flats, 5 dark lake, 6 inside the storm
  var WASTE = { w: 192, h: 128, jobs: 4, tower: [160, 52], storm: [160, 56, 18], foes: 46, chests: 16 };
  var WASTES = {
    meadow: { name: 'The Faded Meadow', n: 1, at: [44, 106], boss: 'graybull', color: '#ff5a5a', clue: 'a drum', knight: 4, clueAt: [38, 82], found: 'A drum, with a crack right across it. Kreos tapped it. Nothing. Not even a thud.', says: '“I used to tap on everything,” said Sir Bram. “My shield. My knees. When did I stop?”' },
    stumpwood: { name: 'Stumpwood', n: 2, at: [50, 16], boss: 'hollowstump', color: '#ffd23f', clue: 'a wooden flute', knight: 0, clueAt: [66, 32], found: 'A wooden flute, stuck in a stump. Kreos blew into it. Only air came out.', says: '“There’s a tune I can’t get out of my head,” said Sir Rowan. “But I can’t remember how it goes.”' },
    threadbare: { name: 'Threadbare', n: 3, at: [118, 42], boss: 'greatsnarl', color: '#5cdc7a', clue: 'a dented horn', knight: 2, clueAt: [104, 78], found: 'A dented horn, half buried. Kreos took a deep breath and blew. Not a peep.', says: '“When I was small, a horn called us home for supper,” said Sir Hale. “I’d forgotten that.”' },
    dustflats: { name: 'The Dust Flats', n: 4, at: [96, 116], boss: 'dustserpent', color: '#4fb8ff', clue: 'a tambourine', knight: 1, clueAt: [122, 98], found: 'A tambourine, full of dust. Kreos shook it. Its little bells moved, and made no sound at all.', says: '“My feet want to dance,” said Dame Sefa. “Isn’t that strange? Here, of all places.”' },
    darklake: { name: 'The Dark Lake', n: 5, at: [181, 90], boss: 'silentbell', color: '#c08aff', clue: 'a fiddle', knight: 3, clueAt: [150, 116], found: 'A fiddle with no strings. Someone took very good care of it, once.', says: '“I know where its strings went,” said Dame Wren, looking up. “Look at the sky.”' } };
  var WASTE_ORDER = ['meadow', 'stumpwood', 'threadbare', 'dustflats', 'darklake'], WASTE_NAMES = ['The Diggers’ Camp', 'The Faded Meadow', 'Stumpwood', 'Threadbare', 'The Dust Flats', 'The Dark Lake', 'The Eye of the Storm'];
  function notesOf(R) { return WASTE_ORDER.filter(function (k) { return R.notes && R.notes[k]; }).length; }
  function allNotes(R) { return notesOf(R) === WASTE_ORDER.length; }
  // the passage opens once Kreos has the Starforged Armor and has helped the blacksmith often enough
  function passageNeeds(s) { var R = s.realm, L = []; if (!R || !R.told) return ['news of the tower, from Inchworth']; if (!s.fantasy.kit.forged) L.push('the Starforged Armor, from the blacksmith in Foldover'); var n = WASTE.jobs - smithHelps(s); if (n > 0) L.push(n + ' more job' + (n > 1 ? 's' : '') + ' done for the blacksmith (' + smithHelps(s) + ' of ' + WASTE.jobs + ' so far)'); return L; }
  function passageOpen(s) { return !!s.realm && (!!s.realm.waste || !passageNeeds(s).length); }
  // the band: in each region Kreos finds the instrument, the student writes a part for it, and that region's knight plays it, and stays.
  // band[region] = { got: day the instrument was found, done: day the knight began to play, part: one number for each row of the pattern,
  // with a bit for each of its 8 steps }. READY: the regions whose music is built so far
  var BAND_READY = ['meadow', 'dustflats', 'stumpwood', 'threadbare', 'darklake'], BAND = { darklake: { tool: 'fiddle', tune: true, hold: 4, steps: 16, half: 1, along: 'stumpwood', sings: 4, rows: ['C', 'D', 'E', 'G', 'A'], pairs: [[0, 3], [0, 1], [2, 4], [3, 4], [0, 2]], learn: [], start: [0, 0, 0, 0, 0], least: 6 }, threadbare: { tool: 'horn', tune: true, hold: 8, steps: 16, half: 1, rows: ['C', 'D', 'E', 'G', 'A'], learn: [[0, 0], [3, 2], [4, 4], [3, 6]], start: [1, 0, 0, 68, 16], least: 5, most: 8 }, stumpwood: { tool: 'flute', voice: 'pipe', tune: true, steps: 16, rows: ['C', 'D', 'E', 'G', 'A'], learn: [[4, 0], [3, 2], [2, 3], [1, 6], [2, 7]], start: [0, 64, 136, 4, 1], least: 6 }, dustflats: { tool: 'tambourine', rows: ['Shake', 'Ching', 'Roll'], learn: [[0, 0], [0, 1], [1, 2], [0, 4], [0, 5], [1, 6]], start: [51, 68, 0], least: 4 }, meadow: { tool: 'drum', rows: ['Boom', 'Tap', 'Tss'], learn: [[0, 0], [1, 2], [1, 3], [0, 4]], start: [17, 12, 0], least: 4 } };
  function partOk(k, a) { var B = BAND[k]; return !!B && Array.isArray(a) && a.length === B.rows.length && a.every(function (v) { return v >= 0 && v < Math.pow(2, B.steps || 8) && Math.floor(v) === v; }) && partHits(a) >= B.least && partHits(a) <= (B.most || 999) && (!B.tune || oneAtATime(a)); }
  // two notes at once: next-door notes rub, the same note is just the same, and notes with some space between them sing
  function blend(a, b) { return a === b ? 'same' : (a + b === 1 || a + b === 3 && a !== 0 && b !== 0 || a + b === 7) ? 'rub' : 'sing'; }
  function noteAt(part, i) { var n = 16; for (var k = 0; k < n; k++) for (var r = 0; r < part.length; r++) if (part[r] >> ((i - k + n) % n) & 1) return r; return -1; }   // what a tune is holding at that step
  function singing(part, tune) { var n = 0; part.forEach(function (v, r) { for (var i = 0; i < 16; i++) if (v >> i & 1 && blend(r, noteAt(tune, i)) === 'sing') n++; }); return n; }
  function oneAtATime(a) { var u = 0; return a.every(function (v) { var ok2 = !(u & v); u |= v; return ok2; }); }   // a flute plays one note at a time
  function partHits(a) { return a.reduce(function (n, v) { for (; v; v >>= 1) n += v & 1; return n; }, 0); }
  function bandRegion(n) { return WASTE_ORDER.filter(function (k) { return WASTES[k].knight === n; })[0]; }
  function played(R, k) { return !!(R && R.band && R.band[k] && R.band[k].done); }   // is that region's music back?
  function inBand(R, n) { return played(R, bandRegion(n)); }
  function wasteThe(k) { return WASTES[k].name.replace(/^The /, 'the '); }
  function songHere(s) { var R = s.realm; if (!R || R.map !== 'wastes' || s.place !== 'village') return null; var k = WASTE_ORDER[wasteRegion(realmHere(s), R.x, R.y) - 1]; return k && played(R, k) ? k : null; }
  function wasteRegion(m, x, y) { return m.b[Math.floor(y) * m.w + Math.floor(x)]; }
  // the tower's island, once the storm is gone: one screen, drawn as the picture in the telescope, with Kreos walking along the foot of the
  // tower. The door is in the middle, the causeway goes off to the left (when it's mended), the bridge comes toward us, and the dock is on the right (boats to come)
  var ISLE = { w: 20, h: 16, start: { x: 11.2, y: 11.6 }, west: { x: 1.6, y: 11.5 }, south: { x: 10, y: 12.4 }, east: { x: 14.4, y: 11.6 } };
  function isleMap(mended) {
    var w = ISLE.w, m = newMap('isle', w, ISLE.h, 12), x, gate = function (id, x, y, to) { tthing(m, id, 'islegate', x, y, { to: to }); }; for (x = mended ? 0 : 7; x < 15; x++) m.t[11 * w + x] = 10; [12, 13].forEach(function (y) { m.t[y * w + 9] = m.t[y * w + 10] = 10; });
    tthing(m, 'towerdoor', 'towerdoor', 9, 10); if (mended) gate('isle_west', 0, 11, [148.2, 60.9]); gate('isle_south', 9, 13, [160.9, 70.9]); m.solid[13 * w + 10] = 1; m.start = ISLE.start; m.land = 'mountains'; return m;
  }
  function onIsle(R) { return R.map === 'wastes' && !R.foe && !!R.beaten.wastesboss && Math.hypot((R.x - 160.5) / 11, (R.y - 57) / 12) < 1; }   // near enough to the tower that the picture takes over
  A.toIsle = function (s) {
    var R = s.realm; if (!onIsle(R)) return no(''); var p = R.x < 152 ? ISLE.west : R.y > 64 ? ISLE.south : R.x > 168 ? ISLE.east : ISLE.start; toPlace(s, 'isle', p); return ok('');
  };
  // the same wastelands with the storm gone: still water where it blew, and the bridge to the tower's island in one piece
  // mended: once the lake is itself again, the lake people finish the old causeway, and Kreos can walk straight across from Homespun
  function calmMap(seed, mended) {
    var m = wastesMap(seed), w = m.w, x, y, i; for (i = 0; i < m.t.length; i++) if (m.t[i] === 13) m.t[i] = 2; for (y = 66; y < 77; y++) for (x = 160; x < 162; x++) if (m.t[y * w + x] === 2) m.t[y * w + x] = 6;
    m.things = m.things.filter(function (q) { return q.id !== 'stormgate'; }); delete m.solid[74 * w + 160]; m.things.forEach(function (q) { if (q.id === 'dead') q.text = 'THE OLD CAUSEWAY. The rest of it is at the bottom of the lake. Try the bridges.'; }); if (mended) { for (y = 60; y < 62; y++) for (x = 124; x < 160; x++) { var o = y * w + x; if (m.t[o] === 2 || m.t[o] === 6) m.t[o] = 6; else if (!m.solid[o]) m.t[o] = 1; } m.things.forEach(function (q) { if (q.id === 'dead') q.text = 'THE NEW CAUSEWAY. Mended by Skipper, Minnow, and everybody who had a hammer. Straight on for the tower. Mind the frogs.'; }); } return m;
  }
  function wastesMap(seed) {
    var C = WASTE, w = C.w, h = C.h, r = seeded(Math.imul(seed ^ 0x7f4a7c15, 2654435761) >>> 0), m = newMap('wastes', w, h, 0), s1 = Math.floor(r() * 1e9), wob = noise2(s1, 11), tre = noise2(s1 + 1, 4), roc = noise2(s1 + 2, 6), edge = noise2(s1 + 3, 5), dun = noise2(s1 + 4, 4), x, y, i, k, S0 = C.storm;
    var mid = [[14, 62, 0], [40, 92, 1], [58, 78, 1], [30, 112, 1], [44, 28, 2], [66, 20, 2], [24, 34, 2], [94, 60, 3], [110, 40, 3], [96, 26, 3], [96, 106, 4], [116, 92, 4], [78, 116, 4], [150, 56, 5], [170, 20, 5], [160, 108, 5], [184, 70, 5]];
    for (y = 0; y < h; y++) for (x = 0; x < w; x++) {
      i = y * w + x; var X = x + (wob(x, y) - 0.5) * 16, Y = y + (wob(x + 90, y + 40) - 0.5) * 16, bd = 1e9, b = 0; mid.forEach(function (q) { var d = Math.hypot(X - q[0], Y - q[1]) + (q[2] === 0 ? 8 : 0); if (d < bd) { bd = d; b = q[2]; } });
      var ds = Math.hypot(x - S0[0], y - S0[1]), t = 0, rim = Math.min(x, y, w - 1 - x, h - 1 - y), lake = Math.hypot((x - 160) / 31, (y - 58) / 44) + (wob(x + 20, y + 70) - 0.5) * 0.24; if (ds < S0[2] + 2) b = 6; m.b[i] = b;   //  camp meadow stump thread dust lake
      if (roc(x, y) > [0.8, 0.85, 0.82, 0.84, 0.8, 0.8, 2][b]) t = 4; else if (tre(x, y) > [0.8, 0.8, 0.56, 0.8, 0.93, 0.74, 2][b] || r() < [0.02, 0.03, 0.07, 0.03, 0.012, 0.03, 0][b]) t = 3; else if (dun(x, y) > [2, 0.84, 2, 2, 0.6, 2, 2][b]) t = 5;
      if (rim < 2 + edge(x, y) * 3) t = 4; if (lake < 1 && ds > 10 && t !== 4) t = 2; if (lake < 0.94 && ds > 10) t = 2; if (ds <= S0[2] && ds > S0[2] - 3.4) t = 13; else if (b === 6 && ds <= 10) t = 0; m.t[i] = t;
    }
    var road = function (pts) { for (var n = 1; n < pts.length; n++) { var a = pts[n - 1], z = pts[n], mx = [(a[0] + z[0]) / 2 + (r() - 0.5) * 8, (a[1] + z[1]) / 2 + (r() - 0.5) * 8], q = a; for (var u = 1; u <= 12; u++) { var v = u / 12, p = [Math.round((1 - v) * (1 - v) * a[0] + 2 * v * (1 - v) * mx[0] + v * v * z[0]), Math.round((1 - v) * (1 - v) * a[1] + 2 * v * (1 - v) * mx[1] + v * v * z[1])]; pave(q, p); q = p; } } };
    var pave = function (a, z) { var n = Math.max(Math.abs(z[0] - a[0]), Math.abs(z[1] - a[1])) || 1; for (var j = 0; j <= n; j++) { var cx = Math.round(a[0] + (z[0] - a[0]) * j / n), cy = Math.round(a[1] + (z[1] - a[1]) * j / n); for (var dy = 0; dy < 2; dy++) for (var dx = 0; dx < 2; dx++) { var o = (cy + dy) * w + cx + dx; if (cx + dx > 0 && cy + dy > 0 && cx + dx < w - 1 && cy + dy < h - 1 && m.t[o] !== 13) m.t[o] = m.t[o] === 2 || m.t[o] === 6 ? 6 : 1; } } };
    var clear = function (cx, cy, R0, v) { for (var yy = -R0; yy <= R0; yy++) for (var xx = -R0; xx <= R0; xx++) if (Math.hypot(xx, yy) <= R0 + 0.3 && cx + xx > 0 && cy + yy > 0 && cx + xx < w - 1 && cy + yy < h - 1) { var o = (cy + yy) * w + cx + xx; if (m.t[o] !== 1 || v !== undefined) m.t[o] = v || 0; } };
    clear(14, 62, 7); clear(94, 62, 13); WASTE_ORDER.forEach(function (q) { clear(WASTES[q].at[0], WASTES[q].at[1], q === 'darklake' ? 6 : 5); }); clear(172, 104, 4); clear(160, 78, 3); clear(170, 88, 3); clear(130, 60, 3);
    road([[14, 64], [34, 72], [58, 74], [82, 64], [94, 64]]); road([[34, 72], [38, 86], [44, 102]]); road([[14, 62], [24, 42], [40, 32], [50, 20]]); road([[50, 20], [66, 34], [84, 46], [94, 62]]); road([[94, 62], [108, 52], [118, 46]]);
    road([[94, 64], [98, 84], [112, 96], [98, 112]]); road([[112, 96], [130, 108], [150, 114], [172, 106]]); pave([172, 104], [172, 90]); pave([172, 90], [181, 90]); pave([170, 88], [160, 82]); pave([160, 82], [160, 75]); road([[94, 64], [112, 62], [128, 60]]); pave([128, 60], [138, 60]);   // the old causeway, which stops short
    pave([160, 69], [160, 55]);
    // Threadbare: six thin houses round a dry well
    m.huts = [[84, 58], [98, 57], [84, 70], [102, 68], [90, 53], [93, 73]].map(function (q) { return { x: q[0], y: q[1] }; }); m.huts.forEach(function (q) { for (var yy = -1; yy <= 0; yy++) for (var xx = 0; xx < 4; xx++) m.t[(q.y + yy) * w + q.x + xx] = 7; for (xx = -1; xx < 5; xx++) if (m.t[(q.y + 1) * w + q.x + xx] !== 1) m.t[(q.y + 1) * w + q.x + xx] = 0; });
    tthing(m, 'back', 'trailback', 14, 55, { to: 'world' }); for (y = 56; y < 62; y++) for (x = 13; x < 17; x++) m.t[y * w + x] = 1; for (y = 50; y < 56; y++) for (x = 9; x < 20; x++) if (!m.solid[y * w + x]) m.t[y * w + x] = 4; m.start = { x: 14.5, y: 57.6 };
    tthing(m, 'stormgate', 'stormgate', 160, 74); tthing(m, 'towerdoor', 'towerdoor', C.tower[0], C.tower[1]); [[159, 52], [161, 52], [159, 51], [160, 51], [161, 51], [158, 52], [162, 52]].forEach(function (q) { m.t[q[1] * w + q[0]] = 7; });
    [[170, 56], [171, 56], [172, 56], [173, 55], [173, 56], [173, 57], [174, 55], [174, 56], [174, 57]].forEach(function (q) { m.t[q[1] * w + q[0]] = 6; }); tthing(m, 'docklamp', 'docklamp', 174, 55);   // a dock, on the east shore of the tower's island
    tthing(m, 'dead', 'sign', 139, 58, { text: 'THE OLD CAUSEWAY. The rest of it is at the bottom of the lake. Try the bridges, south of here.', about: null }); m.t[58 * w + 139] = 0; clear(139, 60, 1, 1); m.t[58 * w + 139] = 0;
    var fl = flood(m, 14, 57), spot = function (cx, cy, far) {   // the open ground closest to there that Kreos can walk to, with room all round it
      var best = null; for (var yy = -far; yy <= far; yy++) for (var xx = -far; xx <= far; xx++) { var a = cx + xx, z = cy + yy, o = z * w + a, d = Math.hypot(xx, yy); if (a < 2 || z < 2 || a > w - 3 || z > h - 3 || (best && d >= best[0]) || m.t[o] === 6) continue; var room = true; for (var j = -1; j <= 1 && room; j++) for (var n = -1; n <= 1; n++) if (!fl[o + j * w + n] || m.solid[o + j * w + n]) { room = false; break; } if (room) best = [d, a, z]; } return best; };
    var place = function (id, type, cx, cy, more, far) { var q = spot(cx, cy, far || 9); return q && tthing(m, id, type, q[1], q[2], more); };
    WASTE_ORDER.forEach(function (q) { var A = WASTES[q], T = place('string_' + q, 'string', A.at[0], A.at[1] - 1, { region: q }); m.foes.push({ id: 'w_' + q, kind: A.boss, x: T.x + 0.5, y: T.y + 2.3, boss: true }); });
    m.foes.push({ id: 'wastesboss', kind: 'stormheart', x: 160.5, y: 60.5, boss: true });
    WASTE_ORDER.forEach(function (q) { place('clue_' + q, 'clue', WASTES[q].clueAt[0], WASTES[q].clueAt[1], { region: q }, 14); });
    [[18, 65], [60, 82], [38, 38], [88, 64], [116, 104], [168, 108]].forEach(function (q, j) { place('camp' + j, 'camp', q[0], q[1], null, 14); });
    [['sign_fork', 19, 60, 'NORTH: Stumpwood. EAST: the Faded Meadow, and Threadbare beyond it. Somebody has added: “Why is it so quiet?”'], ['sign_thread', 90, 66, 'THREADBARE. Visitors welcome. Please don’t pull any threads.'], ['sign_flats', 100, 82, 'SOUTH: the Dust Flats. The ground is dry and slow going.'], ['sign_lake', 146, 110, 'The Dark Lake. The bridges north of here still hold. The storm does not let people by.'], ['sign_storm', 163, 78, 'Scratched into a stone: “Five strings. Five notes. Hum them to the storm, and it listens.”']].forEach(function (q) { place(q[0], 'sign', q[1], q[2], { text: q[3], about: null }, 10); });
    var n0 = 0, tries = 0, far = function (a, z, d) { return m.things.every(function (T) { return Math.hypot(T.x - a, T.y - z) > d; }); }; while (n0 < C.chests && tries++ < 6000) { x = 5 + Math.floor(r() * (w - 10)); y = 5 + Math.floor(r() * (h - 10)); if (!fl[y * w + x] || m.t[y * w + x] === 1) continue; var q0 = spot(x, y, 0); if (!q0 || !far(x, y, 9)) continue; tthing(m, 'wchest' + n0, 'chest', x, y, { gold: 30 + Math.floor(r() * 30), extra: r() }); n0++; }
    var kinds = [null, ['wiltling', 'dustbunny'], ['stumpgrump', 'twigstrider'], ['loosethread', 'ragcrow'], ['dusttwister', 'crackcrawler'], ['inkblot', 'gloomfin']]; n0 = tries = 0; while (n0 < C.foes && tries++ < 9000) { x = 4 + Math.floor(r() * (w - 8)); y = 4 + Math.floor(r() * (h - 8)); k = y * w + x; var L = kinds[m.b[k]]; if (!fl[k] || !L || Math.hypot(x - 14, y - 62) < 14 || Math.hypot(x - 94, y - 63) < 15 || !far(x, y, 3) || m.foes.some(function (f) { return Math.hypot(f.x - x, f.y - y) < 7; })) continue; m.foes.push({ id: 'w' + n0, kind: L[Math.floor(r() * 2)], x: x + 0.5, y: y + 0.5 }); n0++; }
    m.land = 'wastes'; return m;
  }
  var BAND_LINES = { meadow: {
    got: ['Sir Bram picked up the drum, and turned it over and over. “Look at that crack. Somebody loved this drum.”', '“I can fix it.” Sir Bram took a strap off the shield and pulled it tight around the drum.', 'Boom. It was only a small boom. It was the loudest thing in the whole meadow.', '“It wants to go to the string,” said Sir Bram. “Don’t ask me how I know.”'],
    done: ['“Kreos! Look!” Sir Bram didn’t stop playing. “The grass! Look at the grass!”', 'Then, a little more quietly: “If I stop, it fades. I can feel it. Somebody has to keep the beat.”', '“So I’m staying. No, don’t look like that. I’ve swung a sword for years. I think this is what my hands were for.”', '“Go and find the others something to play. I’ll be here. You’ll hear me.”', 'Sir Bram left the team, and joined the band.'] }, dustflats: {
    got: ['Dame Sefa picked up the tambourine, and a long stream of dust ran out of it.', 'Shhhhh. Dame Sefa stood very still. “Do that again,” said Dame Sefa, to nobody.', 'One more shake. Shhhhh. “You know what that sounds like? Out here, of all places?”', '“Take me to the string, Kreos. My feet already know the way.”'],
    done: ['Something cold landed on Kreos’s nose.', '“It’s raining!” Dame Sefa spun round and round, and never once lost the beat. “Kreos, it’s RAINING!”', '“This place wasn’t dead. It was thirsty. It forgot what rain sounded like, that’s all, and somebody had to remind it.”', '“I always said I missed the desert. Well, now I’ve got one that needs me. Go on. I’ll dance for both of us.”', 'Dame Sefa left the team, and joined the band.'] }, stumpwood: {
    got: ['Sir Rowan pulled the flute out of the stump, and wiped it on a sleeve.', 'Sir Rowan blew. This time, something came out: five notes, slow and sad. Then it stopped.', '“That’s it! That’s the tune! It’s been in my head for years. But it always stops there. I never know how it goes on.”', 'Kreos had heard it before. At the bottom of the tower.', '“Let’s take it to the string,” said Sir Rowan. “Maybe the string remembers.”'],
    done: ['A leaf came down. It was green.', '“That’s how it goes on,” said Sir Rowan, very quietly. “It was never meant to stop there. It was only waiting for somebody.”', '“Listen to the branches, Kreos. They’re leaning in. Trees grow toward the light. These ones grow toward a tune.”', '“I’ve carried a shield all my life so nobody would get hurt. I can put it down here. You’ll manage. You always do.”', 'Sir Rowan left the team, and joined the band.'] }, threadbare: {
    got: ['Sir Hale dug the horn out of the ground with both hands, and knocked the dents out against a knee.', '“My family had one just like it. When supper was ready, somebody blew it from the top step. You could hear it three fields away.”', '“It didn’t play a tune, exactly. It just said: come home. And wherever you were, you did.”', 'Sir Hale looked down the hill, at the gray little village. “Nobody’s called them home in a long time.”'],
    done: ['Down in the village, every door opened at once.', '“They’re coming out! Look at them, Kreos. Look at the COLORS!” Sir Hale took one more enormous breath.', '“That’s what I remember. Not the supper. Just… somebody wanting you to come home.”', '“I’d better stay and see that everybody does. You go on. And Kreos? When it’s your turn, I’ll blow it for you, too.”', 'Sir Hale left the team, and joined the band.'] }, darklake: {
    got: ['Dame Wren picked up the fiddle, and ran a thumb over the place where the strings should be.', '“Someone took such good care of this. And then they took the strings off, and tied them to the sky.”', '“I’ve patched up a lot of things, Kreos. I’ve never patched up a sky.”', '“Take me to the string. I’m going to ask it for a little of itself.”'],
    done: ['At the bottom of the lake, a bell rang.', 'The water cleared, all the way down. It was full of stars.', '“Hear how it leans on the flute?” said Dame Wren. “It isn’t the same tune. It isn’t a different one, either. It’s what a friend sounds like.”', '“I’m the last one. That means you’ll have to go up there by yourself.”', '“But look around you, Kreos. Listen. You won’t be alone for one single note of it.”', 'Dame Wren left the team, and joined the band. All five are playing.'] } };
  var WASTE_TALK = ['Even the fire is quiet out here.', 'The strings overhead tremble a little, all at the same time. Then they stop.', 'Kreos caught himself tapping a paw. He couldn’t say to what.', 'No birds. No crickets. He hadn’t known that quiet could be so loud.', 'He tried to whistle. The wind took it away.'];
  var CAMP_TALK = ['“Five of us together again,” said Sir Rowan. “It feels like the old days.”', '“My feet are cold,” said Dame Sefa. “I miss the desert.”', '“The dwarves built all this,” said Sir Hale. “Where did they go?”', '“I keep thinking about those strings,” said Dame Wren. “Who could reach so far?”', '“The tower,” said Sir Bram, looking out. “I saw it in my dreams.”', '“Kreos, you rest. We’ll keep watch,” said the knights.'];
  var PATH_MINIS = { k0: ['thornhound', 'lanternmoth', 'squire', 'mossback'], k1: ['scarab', 'jackal', 'cobra', 'sphinxcat'], k2: ['frostwolf', 'iciclebat', 'snowowl', 'mammoth'], k3: ['bogfrog', 'mireeel', 'heron', 'lilycroc'], k4: ['mole', 'badger', 'goldbeetle', 'rockhare'] },
    PATH_GATE = { k0: 'hollowstag', k1: 'obelisk', k2: 'glacierram', k3: 'bogwisp', k4: 'cairn' };
  function knightsMap(seed, key) {
    var w = REALM.dw, h = REALM.dh, V = VAULTS[+key[1]], r = seeded(seed), m = newMap(key, w, h, 12), rooms = [], cols = 4, rows = 3, cw = Math.floor((w - 4) / cols), ch = Math.floor((h - 6) / rows), x, y, k;
    var dig = function (x, y) { if (x > 1 && y > 2 && x < w - 2 && y < h - 2) m.t[y * w + x] = 10; };
    var room = function (c, rw, rh) { var gx = c % cols, gy = Math.floor(c / cols), rx = 2 + gx * cw + 1 + Math.floor(r() * (cw - rw - 2)), ry = 4 + gy * ch + Math.floor(r() * (ch - rh - 2)); var q = { x: rx, y: ry, w: rw, h: rh, cx: rx + (rw >> 1), cy: ry + (rh >> 1), cell: c }; rooms.push(q); for (var yy = 0; yy < rh; yy++) for (var xx = 0; xx < rw; xx++) dig(rx + xx, ry + yy); return q; };
    var join = function (A, B) { var x = A.cx, y = A.cy, side = r() < 0.5, go = function (hor) { while (hor ? x !== B.cx : y !== B.cy) { if (hor) x += B.cx > x ? 1 : -1; else y += B.cy > y ? 1 : -1; dig(x, y); dig(x + 1, y); dig(x, y + 1); dig(x + 1, y + 1); } }; go(side); go(!side); };
    var nb = function (c) { var gx = c % cols, gy = Math.floor(c / cols), o = []; if (gx > 0) o.push(c - 1); if (gx < cols - 1) o.push(c + 1); if (gy > 0) o.push(c - cols); if (gy < rows - 1) o.push(c + cols); return o; };
    // the path: a random walk over a 4 by 3 grid, never back on itself, 7 rooms long or as long as it can go
    var path, tries = 0; do { path = [Math.floor(r() * cols)]; while (path.length < 7) { var o = nb(path[path.length - 1]).filter(function (c) { return path.indexOf(c) < 0; }); if (!o.length) break; path.push(o[Math.floor(r() * o.length)]); } } while (path.length < 7 && ++tries < 50);
    var chain = path.map(function (c, i) { var last = i === path.length - 1; return room(c, last ? 12 : 6 + Math.floor(r() * 5), last ? 9 : 5 + Math.floor(r() * 3)); });
    for (var i = 1; i < chain.length; i++) join(chain[i - 1], chain[i]);
    // side rooms: off the path, each a dead end with a chest
    var sides = []; chain.slice(1, -1).forEach(function (q) { if (sides.length >= 3) return; var o = nb(q.cell).filter(function (c) { return path.indexOf(c) < 0 && !sides.some(function (s2) { return s2.cell === c; }); }); if (o.length && r() < 0.75) { var sq = room(o[Math.floor(r() * o.length)], 5 + Math.floor(r() * 3), 4 + Math.floor(r() * 2)); join(q, sq); sides.push(sq); } });
    for (y = 1; y < h - 1; y++) for (x = 1; x < w - 1; x++) { k = y * w + x; if (m.t[k] === 12 && [-w - 1, -w, -w + 1, -1, 1, w - 1, w, w + 1].some(function (d) { return m.t[k + d] === 10; })) m.t[k] = 11; }
    var A = chain[0], Z = chain[chain.length - 1], add = function (id, type, x, y, more) { var T = { id: id, type: type, x: x, y: y }; Object.keys(more || {}).forEach(function (q) { T[q] = more[q]; }); m.things.push(T); m.solid[y * w + x] = 1; };
    add('up', 'up', A.cx, A.y); m.start = { x: A.cx + 0.5, y: A.y + 1.6 };
    m.foes.push({ id: key + 'knight', kind: 'thrall', x: Z.cx + 0.5, y: Z.y + 3, boss: true });
    add(key + 'prize', 'treasure', Z.cx, Z.y);
    sides.forEach(function (q, j) { add(key + 'chest' + j, 'chest', q.x + (r() < 0.5 ? 0 : q.w - 1), q.y, { gold: 30 + Math.floor(r() * 20), extra: r() }); });
    // its own floor here and there, and things standing about, kept out of the way as in the star dungeons
    var pn = noise2(Math.floor(r() * 1e9), 3); for (y = 2; y < h - 2; y++) for (x = 2; x < w - 2; x++) if (m.t[y * w + x] === 10 && pn(x, y) > 0.66 && Math.hypot(x - A.cx, y - A.y) > 3) m.t[y * w + x] = 5;
    chain.concat(sides).forEach(function (q) { for (var n = 0; n < 10; n++) { var px = q.x + 1 + Math.floor(r() * (q.w - 2)), py = q.y + 1 + Math.floor(r() * (q.h - 2)), pk = py * w + px; if (Math.abs(px - q.cx) < 2 || Math.abs(py - q.cy) < 2 || q === Z || [0, 1, -1, w, -w, w + 1, w - 1, 1 - w, -1 - w].some(function (d) { var t = m.t[pk + d]; return (t !== 10 && t !== 5) || m.solid[pk + d]; })) continue; m.t[pk] = 4; } });
    // a mini boss in every room along the path, each a different one, and the Hollow Stag in the room before the hall
    var minis = PATH_MINIS[key].slice();
    chain.slice(1, -1).forEach(function (q, i, L) { var c = 1; for (var j = 0; j < c; j++) { var fx = q.x + 1 + r() * (q.w - 2), fy = q.y + 1.5 + r() * (q.h - 2.5), kd = i === L.length - 1 ? PATH_GATE[key] : minis.splice(Math.floor(r() * minis.length), 1)[0]; if (!realmOpen(m, fx, fy)) { fx = q.cx + 0.5; fy = q.cy + 0.5; } m.foes.push({ id: key + 'f' + m.foes.length, kind: kd, x: fx, y: fy }); } });
    m.rooms = chain.concat(sides); m.path = chain.length; return clearWays(m);
  }
  function realmMap(seed, key) { var id = seed + key; if (!REALM_CACHE[id]) { var ks = Object.keys(REALM_CACHE); if (ks.length > 16) delete REALM_CACHE[ks[0]]; REALM_CACHE[id] = key === 'world' ? worldMap(seed) : key === 'castle' ? castleMap() : key === 'underpeak' ? peakMap(seed) : key === 'deepmine' ? mineMap(seed) : key === 'elfwood' ? elfMap() : key === 'elftown' ? townMap() : key === 'dryriver' ? dryMap(seed) : key === 'newriver' ? newRiverMap() : key === 'rotgate' ? rotGateMap() : key === 'rotdeep' ? rotDeepMap(seed) : crewDen(key) ? crewDenMap(key) : key === 'rotpit' ? rotPitMap() : key === 'stargate' ? stargateMap() : key === 'heights' ? heightsMap(seed) : key === 'deeps' ? deepsMap(seed) : key === 'farside' ? farsideMap() : key === 'wastes' ? wastesMap(seed) : key === 'isle' ? isleMap(seed) : key === 'calm' || key === 'mended' ? calmMap(seed, key === 'mended') : key === 'tower' ? towerMap(seed) : pathOf(key) ? knightsMap(seed, key) : dungeonMap(seed, key); } return REALM_CACHE[id]; }
  // a knights' path has a seed of its own, picked at random the first time Kreos goes down (until then, one made from the realm's)
  function seedOwn(key) { return !!pathOf(key) || key === 'heights' || key === 'deeps' || key === 'wastes' || key === 'underpeak'; }   // maps made at random the first time Kreos goes in
  function mapOf(R, key) { if (key === 'isle') return realmMap(played(R, 'darklake') ? 1 : 0, key); if (key === 'wastes' && R.beaten && R.beaten.wastesboss) return realmMap(R.kseed && R.kseed[key] || Math.imul(R.seed ^ 0x6a09e667, 2246822519) >>> 0, played(R, 'darklake') ? 'mended' : 'calm'); if (key === 'tower') return realmMap(R.lament ? 6 : Math.min(5, R.climb || 0), key); if (key === 'deepmine') return realmMap(mineBits(R), key); if (key === 'dryriver') return realmMap(dryBits(R), key); if (key === 'rotdeep') return realmMap(deepBits(R), key); if (key === 'newriver' || key === 'rotgate' || key === 'rotpit' || crewDen(key)) return realmMap(0, key); return realmMap(seedOwn(key) ? R.kseed && R.kseed[key] || Math.imul(R.seed ^ 0x6a09e667, 2246822519) >>> 0 : R.seed, key); }
  function realmHere(s) { return mapOf(s.realm, s.realm.map); }
  function blank(key) { var C = REALM, n = ({ world: C.w * C.h, castle: C.cw * C.ch, wastes: WASTE.w * WASTE.h, tower: ROUND.w * ROUND.h, isle: ISLE.w * ISLE.h, underpeak: PEAK.w * PEAK.h, deepmine: MINE.w * MINE.h, elfwood: ELF.w * ELF.h, elftown: TOWNE.w * TOWNE.h, dryriver: DRY.w * DRY.h, newriver: NEWR.w * NEWR.h, rotgate: ROTG.w * ROTG.h, rotdeep: RDEEP.w * RDEEP.h, chewden: 28 * 20, wormden: 28 * 20, threadden: 28 * 20, tinyden: 28 * 20, rotpit: 32 * 24, heights: 96 * 48, deeps: 112 * 64 }[key] || C.dw * C.dh) / C.block / C.block; return new Array(n + 1).join('0'); }
  function freshRealm(seed) { var seen = {}; MAPS.forEach(function (k) { seen[k] = blank(k); }); return { seed: (Math.imul(seed ^ 0x3c6ef372, 1597334677) >>> 0), map: 'world', x: 0, y: 0, lv: 1, trip: 0, mix: 0, looked: 0, told: 0, key: 0, boss: 0, royal: 0, foe: null, retry: null, opened: {}, beaten: {}, seen: seen, kseed: {}, kfreed: [], allHome: false, seals: {}, relics: {}, notes: {}, clues: {}, waste: 0, hushed: 0, tower: 0, plan: 0, door: 0, climb: 0, lute: null, song: 0, lament: 0, flew: 0, dwarf: freshDwarf(), elf: freshElf(), band: {}, crossed: 0, party: [] }; }
  function reveal(s) {
    var R = s.realm, m = realmHere(s), B = REALM.block, cols = m.w / B, rows = m.h / B, a = R.seen[R.map].split(''), sight = R.map === 'world' ? REALM.sight : R.map === 'castle' ? 30 : 5, n = 0;
    for (var y = 0; y < rows; y++) for (var x = 0; x < cols; x++) if (a[y * cols + x] === '0' && Math.hypot((x + 0.5) * B - R.x, (y + 0.5) * B - R.y) < sight + 1) { a[y * cols + x] = '1'; n++; }
    if (n) R.seen[R.map] = a.join(''); return n;
  }
  function realmOpen(m, x, y) { var X = Math.floor(x), Y = Math.floor(y); return X >= 0 && Y >= 0 && X < m.w && Y < m.h && !!OPEN[m.t[Y * m.w + X]] && !m.solid[Y * m.w + X]; }
  function inVillage(s) { return townAt(s) !== null; }
  function townAt(s) { var R = s.realm, m; if (!R || R.map !== 'world') return null; m = realmHere(s); for (var i = 0; i < m.towns.length; i++) { var T = m.towns[i]; if (R.x > T.x && R.y > T.y && R.x < T.x + T.w && R.y < T.y + T.h) return T; } return null; }
  // which shopkeeper Kreos stands by
  function realmNear(s) { if (s.place !== 'village' || !s.realm || s.realm.map !== 'world') return null; var n = null; realmHere(s).houses.forEach(function (q) { if (q.who && Math.abs(s.realm.x - q.x - 2.5) < 3.2 && s.realm.y > q.y && s.realm.y < q.y + 3.6) n = q.who; }); return n; }
  // who's about right now. The map's own creatures, thinned out as Kreos gets stronger: the weaker a creature, the more
  // of them stay away, and here and there a tough one takes over instead. It depends on the level he came in at (R.lv)
  var TOUGH_AT = { plains: 'stormkite', forest: 'brute', desert: 'whirl', mountains: 'ogre', marsh: 'lurker', hills: 'cragjaw', d1: 'shade', d2: 'gilded' };
  // Out in the open, nobody keeps to one spot. Every time Kreos comes out into the realm (or the Hushed Wastes) the creatures are
  // dealt out again (R.mix): new places, a few more or a few less, some stretches busy and some empty, some in twos and threes,
  // and here and there one that has wandered in from another land. Bosses never move
  var ROAMS = { world: 1, wastes: 1 }, WASTE_FOES = [null, ['wiltling', 'dustbunny'], ['stumpgrump', 'twigstrider'], ['loosethread', 'ragcrow'], ['dusttwister', 'crackcrawler'], ['inkblot', 'gloomfin']];
  function roamers(s) {
    var R = s.realm, m = realmHere(s), id = R.map + '/' + R.trip + '/' + R.mix; if (m.roam && m.roam.id === id) return m.roam.list;
    var r = seeded((Math.imul(R.seed ^ 0x51ed270b, 2654435761) ^ Math.imul(R.trip * 7919 + (R.mix || 0) * 104729 + 1, 1597334677)) >>> 0), w = m.w, h = m.h, wild = R.map === 'world', st = m.start;
    if (!m.reach) m.reach = flood(m, Math.floor(st.x), Math.floor(st.y)); var list = m.foes.filter(function (f) { return f.boss; }), busy = {}, n = Math.round((wild ? REALM.foes : WASTE.foes) * (0.8 + r() * 0.4)), made = [];
    var good = function (x, y, gap) {
      if (x < 2 || y < 2 || x >= w - 2 || y >= h - 2 || !m.reach[y * w + x] || (wild ? false : !WASTE_FOES[m.b[y * w + x]])) return false;
      if (m.towns.some(function (T) { return x >= T.x - 6 && y >= T.y - 6 && x < T.x + T.w + 6 && y < T.y + T.h + 6; })) return false;
      if (!wild && (Math.hypot(x - 14, y - 62) < 14 || Math.hypot(x - 94, y - 63) < 15)) return false;
      if (m.things.some(function (q) { return Math.hypot(q.x - x, q.y - y) < (/^(sign|chest|spring|find|clue)$/.test(q.type) ? 3 : 8); }) || (m.castle && Math.hypot(x - m.castle.x, y - m.castle.y) < 10)) return false;
      return !list.concat(made).some(function (q) { return Math.hypot(q.x - x, q.y - y) < (q.boss ? 8 : gap); });
    };
    for (var tries = 0; made.length < n && tries < 30000; tries++) {
      var x = Math.floor(r() * w), y = Math.floor(r() * h), B = Math.floor(x / 12) + ',' + Math.floor(y / 12); if (busy[B] === undefined) { var u = r(); busy[B] = u < 0.22 ? 0.06 : u > 0.75 ? 1 : 0.45; } if (r() > busy[B] || !good(x, y, 4.5)) continue;
      var L = wild ? LAND_FOES[LANDS[r() < 0.12 ? Math.floor(r() * LANDS.length) : m.b[y * w + x]]] : WASTE_FOES[m.b[y * w + x]], k = L[Math.floor(r() * L.length)], v = r(), pack = v < 0.05 ? 3 : v < 0.2 ? 2 : 1;
      made.push({ id: 'w' + made.length, kind: k, x: x + 0.5, y: y + 0.5 });
      for (var j = 1; j < pack && made.length < n; j++) for (var a = 0; a < 12; a++) { var X = x + Math.round((r() - 0.5) * 6), Y = y + Math.round((r() - 0.5) * 6); if (good(X, Y, 1.8)) { made.push({ id: 'w' + made.length, kind: k, x: X + 0.5, y: Y + 0.5 }); break; } }
    }
    m.roam = { id: id, list: list.concat(made) }; return m.roam.list;
  }
  function realmFoes(s) {
    if (s.realm.map === 'underpeak' && s.realm.dwarf.throne) return [];   // the dwarves are home, and nothing prowls about in their city any more (1.52)
    var R = s.realm, m = realmHere(s), lv = R.lv || 1, V = vaultOf(R.map) || pathOf(R.map), hash = function (id, n) { var h = (R.seed ^ n) >>> 0; for (var i = 0; i < id.length; i++) h = Math.imul(h ^ id.charCodeAt(i), 16777619) >>> 0; h = Math.imul(h ^ (h >>> 15), 2246822507) >>> 0; return ((h ^ (h >>> 13)) >>> 0) / 4294967296; };
    var tough = lv < 4 ? 0 : 0.07 + (lv - 4) * 0.011, thin = Math.min(0.6, Math.max(0, (lv - 3) * 0.075));
    return (ROAMS[R.map] && m.foes.length ? roamers(s) : m.foes).map(function (f) {
      if (R.map === 'wastes' && !f.boss && played(R, WASTE_ORDER[CREATURES[f.kind].region - 1]) && hash(f.id, 41) < 0.6) return null;   // where the music is back, most of them have calmed down
      if (R.map === 'elftown' && R.elf.rot.open) return null;   // they were only lost. They've gone home (1.97)
      if (R.map === 'dryriver' && R.elf.grow.done && Math.hypot(f.x - ODD.x - 0.5, f.y - ODD.y - 0.5) < ODD.r + 1.6) return null;   // nobody goes near the gray circle
      if (f.boss || pathOf(R.map) || trekOf(R.map) || R.map === 'elftown' || R.map === 'dryriver' || R.map === 'newriver' || R.map === 'rotdeep') return f;   // a knights' path keeps every one of its mini bosses, just as they are
      var deal = '/' + R.trip + (ROAMS[R.map] ? '/' + R.mix : ''), a = hash(f.id + deal, 7), b = hash(f.id + (ROAMS[R.map] ? deal : ''), 977), xp = CREATURES[f.kind].xp;
      if (a < tough) { var k = TOUGH_AT[V ? V.land : R.map === 'world' ? LANDS[m.b[Math.floor(f.y) * m.w + Math.floor(f.x)]] : R.map]; return { id: f.id, kind: k, x: f.x, y: f.y }; }
      return b < thin * (xp <= 9 ? 1.35 : xp <= 13 ? 1 : 0.75) ? null : f;
    }).filter(Boolean);
  }
  function realmLeft(s, f) { var b = s.realm.beaten[f.id]; return !(b && (f.boss || b === s.realm.trip)); }   // beaten creatures stay away until the next dream
  function thing(s, id) { return realmHere(s).things.filter(function (q) { return q.id === id; })[0]; }
  // the freed Star Knights go back to the castle one at a time: each stays in its hall until Kreos frees the next one;
  // the last of the five goes once Kreos leaves its path. kfreed: the knights in the order Kreos freed them
  function knightOrder(R) { var o = (R.kfreed || []).filter(function (n) { return R.beaten['k' + n + 'knight']; }); [0, 1, 2, 3, 4].forEach(function (n) { if (R.beaten['k' + n + 'knight'] && o.indexOf(n) < 0) o.unshift(n); }); return o; }
  function knightHome(R, n) { var o = knightOrder(R), i = o.indexOf(n); return i >= 0 && (i < o.length - 1 || (o.length === 5 && !!R.allHome)); }
  function allKnightsHome(R) { return [0, 1, 2, 3, 4].every(function (n) { return knightHome(R, n); }); }
  function passOpen(R) { return [0, 1, 2, 3, 4].every(function (n) { return R.seals && R.seals[n]; }); }
  function onTrek(s) { return s.place === 'village' && !!s.realm && !!trekOf(s.realm.map); }
  // the Magic Key is for keeps. If a save ever turns up without it, but its chest is empty or a star door is open, Kreos has it back
  function keepKey(R, day) { if (!R.key && (R.opened.treasure || [0, 1, 2, 3, 4].some(function (n) { return R.opened['door' + n] || R.opened['prize' + n]; }))) R.key = day || 1; }
  function toPlace(s, key, p) { var R = s.realm; keepKey(R, s.day); if (pathOf(R.map) && key !== R.map && knightOrder(R).length === 5) R.allHome = true; R.map = key; if (ROAMS[key]) R.mix = ((R.mix || 0) + 1) % 1e6; R.x = p.x; R.y = p.y; R.foe = null; R.lv = level(s); reveal(s); }
  A.realmStep = function (s, x, y) {
    var R = s.realm, m = realmHere(s); if (R.foe) return no('Not in the middle of a battle!');
    if (typeof x !== 'number' || typeof y !== 'number' || !realmOpen(m, x, y)) return no('Kreos can’t walk there.');
    R.x = x; R.y = y; R.retry = null; var r = ok(''); r.news = reveal(s);
    if (inVillage(s) && s.cave.hp < maxHp(s)) { s.cave.hp = maxHp(s); r.healed = true; } return r;
  };
  A.realmMeet = function (s, id) {
    var f = realmFoes(s).filter(function (q) { return q.id === id; })[0]; if (!f || s.realm.foe || !realmLeft(s, f)) return no('Nothing there.');
    var K = CREATURES[f.kind], c = s.cave, first = !s.fantasy.met[f.kind]; s.realm.foe = { id: id, kind: f.kind, boss: !!f.boss }; s.realm.retry = null; c.foeHp = foeHp(s, f.kind); calm(c); c.guard = false; c.summoned = false; delete c.fx; c.knighted = false; delete c.crew; delete c.crewed; delete c.dim; delete c.fury; if (first) s.fantasy.met[f.kind] = s.day;
    var r = ok((/^[aeiou]/i.test(K.name) ? 'An ' : 'A ') + K.name + ' jumps out!' + (first ? ' (New in the bestiary!)' : '')); r.foe = f.kind; return r;
  };
  A.realmRun = function (s, roll) {
    var R = s.realm, c = s.cave; if (!R.foe) return no('There’s nothing to run from.'); var K = CREATURES[R.foe.kind];
    if (R.foe.boss) return no('There’s no running from the ' + K.name + '!');
    if (!(roll < 0.75) && c.hp > 1) { var bd = hurt(s, c, 1); c.hp -= bd; return ok(bd ? 'Kreos tripped! The ' + K.name + ' got in a bonk: −1 heart.' : 'Kreos tripped! The ' + K.name + ' got in a bonk, but the armor took it.'); }
    R.foe = null; c.foeHp = 0; c.guard = false; c.summoned = false; delete c.fx; var r = ok('Kreos got away!'); r.ran = true; return r;
  };
  A.realmJobTake = function (s, id) {
    if (!JOBS[id] || realmNear(s) !== 'smith') return no('The blacksmith’s forge is in Foldover.'); var st = jobState(s, id); if (st === 'later') return no('The blacksmith doesn’t need that yet.'); if (st !== 'new') return no('Kreos is already on it.');
    smithOf(s).jobs[id] = { on: s.day, n: 0, done: 0 }; return ok('“' + (jobProg(s, id) >= JOBS[id].need ? 'You have it already? Hand it over!' : 'Thank you! I’ll keep the fire warm.') + '” said the blacksmith.');
  };
  A.realmJobGive = function (s, id) {
    if (!JOBS[id] || realmNear(s) !== 'smith') return no('The blacksmith’s forge is in Foldover.'); if (jobState(s, id) !== 'ready') return no('That job isn’t finished yet.'); var J = JOBS[id], F = s.fantasy, lv0 = level(s);
    smithOf(s).jobs[id].done = s.day; F.coins += J.coins; F.xp = Math.min(1e6, F.xp + J.xp); if (level(s) > lv0) s.cave.hp = maxHp(s); log(s, 'In a dream, Kreos helped the blacksmith: ' + J.name + '.');
    return ok('“' + J.thanks + '” +' + J.coins + ' gold, +' + J.xp + ' experience.' + (level(s) > lv0 ? ' Level ' + level(s) + '!' : ''));
  };
  A.realmShoes = function (s) {   // horseshoes for the stables in the other two villages
    var j = smithOf(s).jobs.shoes, T = townAt(s), i = T ? realmHere(s).towns.indexOf(T) : -1; if (!j || j.done || i < 1 || (j.n & i)) return no('Nothing to deliver here.'); j.n |= i;
    return ok('Kreos handed over the horseshoes. ' + (jobProg(s, 'shoes') === 2 ? 'That’s both! Back to the blacksmith in Foldover.' : 'One more stable to go: ' + realmHere(s).towns[i === 1 ? 2 : 1].name + '.'));
  };
  A.realmForge = function (s) {
    var F = s.fantasy, H = smithOf(s), n = smithHelps(s), first = !F.kit.forged; if (realmNear(s) !== 'smith') return no('The blacksmith’s forge is in Foldover.'); if (!s.realm.told) return no('“Not yet,” said the blacksmith. “An armor like that needs a reason.”');
    if (!forgeReady(s)) return no('The armor is as strong as it can be for now. Help the blacksmith some more, and it can be made stronger.'); H.made = n; F.kit.forged = F.kit.forged || s.day; F.wear.armor = 'forged'; s.cave.hp = maxHp(s);
    log(s, 'In a dream, the blacksmith forged Kreos a suit of Starforged Armor that blocks ' + Math.round(forgePower(n) * 100) + '% of every hit.'); var r = ok(first ? 'The blacksmith forged the Starforged Armor! It blocks ' + Math.round(forgePower(n) * 100) + '% of every hit.' : 'Stronger than ever! The Starforged Armor now blocks ' + Math.round(forgePower(n) * 100) + '% of every hit.'); r.first = first; return r;
  };
  A.realmTouch = function (s, id) {
    var R = s.realm, T = thing(s, id), F = s.fantasy, c = s.cave, r; if (R.foe) return no('Not in the middle of a battle!');
    if (!T) return no('Nothing there.'); if (Math.hypot(T.x + 0.5 - R.x, T.y + 0.5 - R.y) > 2.6) return no('That’s too far away.');
    if (T.type === 'find') { if (!findWanted(s, T)) return no('Nothing there.'); smithOf(s).jobs[T.job].n |= T.bit; var jp = jobProg(s, T.job), J0 = JOBS[T.job]; r = ok(T.job === 'tongs' ? 'The blacksmith’s tongs! Back to Foldover with them.' : 'A lump of shiny ore! (' + jp + ' of ' + J0.need + ')' + (jp === J0.need ? ' That’s all of it. Back to the blacksmith!' : '')); r.find = T.job; return r; }
    if (T.type === 'cave') { toPlace(s, 'd1', realmMap(R.seed, 'd1').start); return ok('Kreos stepped into the cave. It’s dark in here!'); }
    if (T.type === 'castle') { toPlace(s, 'castle', realmMap(R.seed, 'castle').start); return ok('Kreos walked in through the castle gate.'); }
    if (T.type === 'gate') { var G = realmMap(R.seed, 'world').castle; toPlace(s, 'world', { x: G.x + 0.5, y: G.y + 1.6 }); return ok('Out through the castle gate.'); }
    if (T.type === 'towerout') { if (R.lute && !R.lute.down) R.lute.down = s.day; toPlace(s, 'isle', ISLE.start); return ok('Kreos stepped out, into the open air.'); }
    if (T.type === 'towerup' && !(ROUND.at(T.n, R.x, R.y % ROUND.fh).up > 0.5 && ROUND.at(T.n, R.x, R.y % ROUND.fh).d > ROUND.ring - 0.06)) return no('');
    if (T.type === 'towerup') { toPlace(s, 'tower', { x: 6.4, y: floorRow(T.n + 1) + 11.4 }); return ok(''); }
    if (T.type === 'towerdown') { toPlace(s, 'tower', { x: 13.4, y: floorRow(T.n - 1) + 11.6 }); return ok(''); }
    if (T.type === 'roof') { r = ok(''); r.roof = true; return r; }
    if (T.type === 'lutebars') return no('Five strings, stretched tight across the stairs. They’re waiting for something. Try the shutters.');
    if (T.type === 'mural') { if (R.climb < T.n) return no('There’s a painting here, but it’s too dark to make out. If only those shutters were open.'); r = ok(''); r.lore = CLIMB[T.n - 1].lore; return r; }
    if (T.type === 'listen') { r = ok(''); if (R.climb >= T.n) r.view = CLIMB[T.n - 1].region; else r.hear = T.n; return r; }
    if (T.type === 'islegate') { toPlace(s, 'wastes', { x: T.to[0], y: T.to[1] }); return ok(''); }
    if (T.type === 'docklamp') return ok(played(R, 'darklake') ? 'A lantern, at the end of the dock. The lake is so clear that there are two of them, one up here and one down there.' : 'A lantern, at the end of the dock. The water under it is black, and very still.');
    if (T.type === 'ruler' && R.tower && !R.plan) R.plan = s.day;   // and that it takes a band
    if (T.type === 'ruler' && allKnightsHome(R) && R.looked && !R.told) R.told = s.day;   // Inchworth has told Kreos what lies ahead
    if (T.type === 'ruler') {   // the ruler marks the map: first the cave, and once Kreos has the key, the sealed doors
      var was = R.royal, five = treasuresIn(R) === 5; R.royal = five ? 3 : R.key ? 2 : 1;   // 3: all five treasures are found, and the ruler has said thank you
      c.hp = maxHp(s); r = ok(five ? 'The ruler thanked Kreos.' : R.royal > was ? (R.key ? 'The five sealed doors are on the map now.' : 'The cave is on the map now.') : 'The ruler nodded.'); r.ruler = R.royal; r.news = true; return r;
    }
    if (T.type === 'wastes') {
      if (!R.told) return no('An old passage, choked with rubble. Workers are digging it out, one rock at a time. Nobody remembers where it comes out.'); if (!passageOpen(s)) return no('The diggers won’t let anybody through without good armor. Kreos still needs ' + passageNeeds(s).join(', and ') + '.');
      var firstW = !R.waste; R.waste = R.waste || s.day; if (!R.kseed.wastes) R.kseed.wastes = 1 + Math.floor(Math.random() * 4294967294); toPlace(s, 'wastes', mapOf(R, 'wastes').start); r = ok(firstW ? 'Through the dark, and out the other side. Gray ground. Gray sky. Not one sound but the wind.' : 'Through the passage, into the wastelands.'); r.first = firstW; return r; }
    if (T.type === 'pass') { var home = [0, 1, 2, 3, 4].filter(function (n) { return knightHome(R, n); }).length; if (!allKnightsHome(R)) return no('Rubble blocks an old mountain pass. Workers are clearing it, one rock at a time. “We’ll be done by the time the Star Knights are all home,” says the foreman. (' + home + ' of 5 home.)');
      var first = !R.seals[0] && !R.crossed && !R.kseed.heights; toPlace(s, 'stargate', realmMap(R.seed, 'stargate').start); return ok(first ? 'The workers cheered as they went by. Inchworth waved them off. Kreos and the five Star Knights set out for the mountains, and the tower beyond.' : 'Kreos and the Star Knights took the mountain road.'); }
    if (T.type === 'trailback' && T.to === 'world') { var PW = realmMap(R.seed, 'world').wastes; toPlace(s, 'world', { x: PW.x + 0.5, y: PW.y + 1.6 }); return ok('Back through the passage. Birds were singing. Kreos hadn’t noticed how much there was to hear.'); }
    if (T.type === 'string') {
      var Wr = WASTES[T.region]; if (!R.beaten['w_' + T.region]) return no(CREATURES[Wr.boss].name + ' is in the way!'); if (R.notes[T.region]) { r = ok(played(R, T.region) ? 'The song, from the beginning.' : 'The string hums its one soft note again.'); r.note = T.region; if (R.band[T.region] && !R.band[T.region].done) { if (withKnight(s, Wr.knight)) { if (BAND[T.region].along && !played(R, BAND[T.region].along)) r.msg = '“I play along with a tune,” said ' + KNIGHT_NAMES[Wr.knight] + '. “There isn’t one yet. Let’s find Sir Rowan’s flute first, in Stumpwood.”'; else { r.compose = T.region; r.msg = ''; } } else r.msg = KNIGHT_NAMES[Wr.knight] + ' has the ' + BAND[T.region].tool + '. Pick ' + KNIGHT_NAMES[Wr.knight] + ' for the team first.'; } return r; }
      R.notes[T.region] = s.day; c.hp = maxHp(s); var hm = notesOf(R); log(s, 'In a dream, Kreos felt a note in one of the strings: ' + hm + ' of 5.'); r = ok('Kreos put a paw on the string. It hummed, one soft note, and for a moment there was color in the ground. ' + (hm < 5 ? 'Notes: ' + hm + ' of 5.' : 'That’s all five! Now, to the storm.')); r.note = T.region; r.first = true; return r; }
    if (T.type === 'clue' && R.band[T.region]) return no('Only a mark in the dust is left, where the ' + BAND[T.region].tool + ' was.');
    if (T.type === 'clue' && R.tower && BAND_READY.indexOf(T.region) >= 0) { var Wb = WASTES[T.region], Bn = KNIGHT_NAMES[Wb.knight]; R.clues[T.region] = R.clues[T.region] || s.day;
      if (!withKnight(s, Wb.knight)) { r = ok(Wb.found); r.lines = [Wb.found, 'This one was waiting for ' + Bn + '. Pick ' + Bn + ' for the team, under “Star Knights” in Kreos’s panel.']; return r; }
      R.band[T.region] = { got: s.day, done: 0, part: null }; r = ok(Bn + ' picked up the ' + BAND[T.region].tool + '.'); r.lines = BAND_LINES[T.region].got; r.first = true; return r; }
    if (T.type === 'clue') { var Wc = WASTES[T.region], new1 = !R.clues[T.region]; R.clues[T.region] = R.clues[T.region] || s.day; r = ok(Wc.found); r.lines = [Wc.found]; if (withKnight(s, Wc.knight)) r.lines.push(Wc.says); r.lines.push('Kreos left it where it was. It seemed to be waiting for somebody.'); r.first = new1; return r; }
    if (T.type === 'stormgate') {
      var inside = R.y < T.y; if (!inside && !allNotes(R)) return no('The wind pushes Kreos back. ' + (notesOf(R) ? 'He hums ' + (notesOf(R) === 1 ? 'the note he knows' : 'the ' + notesOf(R) + ' notes he knows') + ', and the storm slows down for a moment, but it isn’t enough. (' + notesOf(R) + ' of 5)' : 'It’s almost as if it’s waiting to hear something.'));
      var hush = !R.hushed; R.hushed = R.hushed || s.day; toPlace(s, 'wastes', inside ? { x: T.x + 0.5, y: T.y + 2.3 } : { x: T.x + 0.5, y: T.y - 4.2 }); r = ok(hush ? 'Kreos hummed the five notes, one after another. The storm held its breath, and opened like a curtain.' : inside ? 'Back out through the storm.' : 'Kreos hummed the five notes, and the storm let him by.'); r.hush = true; return r; }
    if (T.type === 'towerdoor' && WASTE_ORDER.every(function (k) { return played(R, k); })) {
      var op1 = !R.door; R.door = R.door || s.day; r = ok('The door of the tower is open.'); r.first = op1; r.opens = op1; if (op1) log(s, 'In a dream, five knights played one song, and the door of the tower opened.');
      r.lines = op1 ? ['Kreos stood at the door, alone.', 'First came the drum, from the meadow. Then the tambourine, and the rain with it.', 'Then the flute, and the horn on its hill. And last of all, the fiddle, over the water.', 'One by one, the five strings on the door began to shine.', 'High up in the tower, the lute stopped. Somebody was listening.', 'The door opened, all by itself.', 'Stairs. A great many stairs. And at the very top, a light.'] : []; if (!op1) { toPlace(s, 'tower', mapOf(R, 'tower').start); r = ok('Kreos stepped inside. It’s very quiet.'); r.enter = true; } return r; }
    if (T.type === 'towerdoor') { if (!R.beaten.wastesboss) return no('The Stormheart is in the way!'); var firstT = !R.tower; R.tower = R.tower || s.day; if (firstT) log(s, 'In a dream, Kreos crossed the wastelands and reached the tower.'); r = ok('Kreos stood at the door of the tower.'); r.first = firstT;
      r.lines = ['The storm is gone. For the first time in the wastelands, there’s something to hear.', 'Far above, somebody is playing a lute. It’s slow, and lonely, and it keeps starting over.', 'Up there, the strings of light tremble with every note. All of them. All the way out to the edge of the sky.', 'They’re lute strings.', 'Kreos knocked. The music stopped. Nobody came down. After a while, very softly, it began again.', 'The door has no handle. Only five strings, stretched across it, that don’t make a sound. Yet.', 'To be continued…']; return r; }
    if (T.type === 'dwarfgate') {
      if (!R.flew || !R.dwarf.tale) return no('A great stone door, carved with a ring of dwarves holding hands. No handle. No keyhole. From somewhere far below: tap… tap… tap.');
      var in1 = !R.dwarf.in; R.dwarf.in = R.dwarf.in || s.day; if (!R.kseed.underpeak) R.kseed.underpeak = 1 + Math.floor(Math.random() * 4294967294); toPlace(s, 'underpeak', mapOf(R, 'underpeak').start); if (in1) log(s, 'In a dream, Kreos opened the gate of the dwarven kingdom.');
      r = ok(in1 ? 'Knock, knock, knock. Wait. Knock. The stone dwarves let go of each other’s hands, and the door swung open.' : 'Knock, knock, knock. Wait. Knock.'); r.first = in1; return r; }
    if (T.type === 'sicktree') { var E1 = R.elf, f1 = !E1.saw; if (!E1.met) return no('An enormous tree. Its lantern has gone out. Somebody might know why.'); E1.saw = E1.saw || s.day; if (f1) log(s, 'In a dream, Kreos looked at the biggest tree in the Lantern Wood. It’s sick.'); r = ok(''); r.first = f1; return r; }
    if (T.type === 'drygate') { if (!R.elf.solved) return no('Thorns, higher than Kreos can reach, right across an old dry riverbed. A sign says: “NOTHING OUT HERE BUT DUST. Signed, the elves.”'); r = ok('The thorns are gone. Somebody has swept a path along the riverbed.'); r.first = dryEnter(s); return r; }
    if (T.type === 'newgate') { if (!R.elf.dry.told) return no('A square stone arch, with a river coming out of it. There’s an iron grating across the path beside it. “CLOSED. By order of the King.”'); toPlace(s, 'newriver', realmMap(0, 'newriver').start); return ok('In beside the water, and along the New River.'); }
    if (T.type === 'newback') { toPlace(s, 'underpeak', archIn(mapOf(R, 'underpeak').things.filter(function (q) { return q.id === 'newgate'; })[0])); return ok('Back to the lake.'); }
    if (T.type === 'lid') { if (!R.elf.rot.open) return no('Gray dust. There’s something flat and hard under it.'); toPlace(s, 'rotgate', realmMap(0, 'rotgate').start); return ok('Down the stairs, and into the dark. It’s warm.'); }
    if (T.type === 'rotdown') { if (!R.elf.rot.air) return no('Blup.'); toPlace(s, 'rotdeep', mapOf(R, 'rotdeep').start); return ok('Down, and down, and down.'); }
    if (T.type === 'crewdoor') { if (!R.elf.rot.deep.end || !CREWDEN[T.crew]) return no('It’s shut.'); toPlace(s, CREWDEN[T.crew].map, realmMap(0, CREWDEN[T.crew].map).start); return ok(CREWDEN[T.crew].name + '.'); }
    if (T.type === 'pitdoor') { if (!R.elf.rot.stink.ask) return no('It’s nailed shut.'); toPlace(s, 'rotpit', realmMap(0, 'rotpit').start); return ok('The bottom of everything.'); }
    if (T.type === 'denout') { var dq = R.map === 'rotpit' ? RPIT.door : RDEEP.crews[crewDen(R.map)]; toPlace(s, 'rotdeep', { x: dq[0] + 0.5, y: dq[1] + 2 }); return ok('Back to the crossroads.'); }
    if (T.type === 'heapup') { toPlace(s, 'rotgate', { x: 20.5, y: 7.1 }); return ok('Back up to the top of the heap.'); }
    if (T.type === 'rotup') { toPlace(s, 'dryriver', { x: ROTG.lid.x + 0.5, y: ROTG.lid.y + 1.9 }); return ok('Up the stairs, and out into the circle.'); }
    if (T.type === 'glowpatch') { var Pc = R.elf.lamp; if (!Pc.king) return no('A patch of glowcaps. They’re the only light down here that nobody had to make.'); if (Pc.cap[T.n]) return no('Kreos left the small ones here, so the patch can grow back.'); Pc.cap[T.n] = s.day; r = ok(''); r.left = CAPS.length - capCount(R); return r; }
    if (T.type === 'gpart') { var Dp = R.elf.dry; if (Dp.part[T.n]) return no('An empty crate.'); if (!Dp.told) return no('A crate.'); Dp.part[T.n] = s.day; r = ok('Kreos found ' + GATEPARTS[T.n] + '!'); r.part = T.n; r.left = 3 - partCount(R); return r; }
    if (T.type === 'sluice' || T.clue === 'wall' && R.elf.dry.water) { if (!R.elf.dry.water) return no('The gate is stuck shut.'); if (T.type === 'sluice') { toPlace(s, 'dryriver', { x: DRY.cave[0] + 0.5, y: DRY.cave[1] + 1.8 }); return ok('Through the gate, with the river.'); } toPlace(s, 'newriver', { x: NEWR.gate[0] + 0.5, y: NEWR.gate[1] + 1.8 }); return ok('Back through the gate.'); }
    if (T.type === 'dryback') { var Dg = realmMap(R.seed, 'world').things.filter(function (q) { return q.id === 'drygate'; })[0]; toPlace(s, 'world', Dg ? archIn(Dg) : realmMap(R.seed, 'world').start); return ok('Back into the realm.'); }
    if (T.type === 'dryfall') { if (!R.beaten.dryboss) return no('A waterfall, with no water in it. There’s a dark place behind it. But somebody very big is lying in the way.'); toPlace(s, 'dryriver', { x: 54.5, y: 11.4 }); return ok('Up over the smooth rocks, and in behind the waterfall.'); }
    if (T.type === 'fallout') { toPlace(s, 'dryriver', { x: DRY.fall[0] + 0.5, y: DRY.fall[1] + 1.8 }); return ok('Back out into the light.'); }
    if (T.type === 'camp' && R.map === 'rotdeep') { c.hp = maxHp(s); return ok('There’s a tent here, with a bed of moss, and a leaf for a blanket. It’s warm. Hearts full!'); }
    if (T.type === 'camp' && R.map === 'dryriver') { R.elf.dry.camp = T.n; c.hp = maxHp(s); return ok(['The elves left a tent here, and a jar of cinnamon biscuits. Hearts full!', 'An old elf camp. The kettle still works. Hearts full!', 'Grens has been here already. There’s a note: “I’m not scared. I’m just going back for more biscuits.” Hearts full!'][T.n] + ' If Kreos runs out of hearts, he’ll wake up here.'); }
    if (T.type === 'elfgate') { if (!R.elf.leaf) return no('A silver gate, shut tight. Behind it, lights go up and up, until they’re as small as stars.'); r = ok('The silver leaf fits the lock. The gate swings open without a sound.'); r.first = elfEnter(s); return r; }
    if (T.type === 'woodtrail') { toPlace(s, 'elfwood', archIn(realmMap(0, 'elfwood').things.filter(function (q) { return q.id === 'elfgate'; })[0])); return ok('Back down to the Lantern Wood.'); }
    if (T.type === 'towngate') { if (!R.elf.solved) return no('The front gate. It’s barred from this side, and there’s moss on the bar. Nobody has agreed on anything for a long time.'); var FG = realmMap(R.seed, 'world').things.filter(function (q) { return q.id === 'frontgate'; })[0]; R.elf.front = R.elf.front || s.day; toPlace(s, 'world', archIn(FG)); return ok('Out through the front gate, and into the forest.'); }
    if (T.type === 'frontgate') {   // the dragon knows this place. tale: he tells all of it. hint: Kreos has to sleep under the stars first. fly: he offers to go over it
      var Eg = R.elf, f2 = !Eg.front; Eg.front = Eg.front || s.day; if (f2) log(s, 'In a dream, Kreos found a silver gate, deep in the forest.'); r = ok(''); r.first = f2;
      if (R.flew && Eg.leaf && Eg.drag < 2) { r.scene = 'tale'; Eg.drag = 2; return r; } if (R.flew && !Eg.leaf && !Eg.drag) { r.scene = 'hint'; Eg.drag = 1; return r; }
      if (Eg.solved) { r.first = elfEnter(s, archIn(realmMap(0, 'elftown').things.filter(function (q) { return q.id === 'towngate'; })[0])); r.msg = 'The front gate is open. Somebody has swept the step.'; return r; }
      if (R.flew && Eg.leaf) { r.scene = 'fly'; return r; }
      r.msg = Eg.leaf ? 'The silver leaf doesn’t fit this one. It’s barred on the inside. There’s another gate, at the top of the Lantern Wood.' : 'A tall silver gate, all grown over. There’s no handle. A long way behind it, somebody is arguing. Maybe somebody camping under the stars would know more.'; return r;
    }
    if (T.type === 'leafdoor') { if (!R.elf.leaf) return no('A round door, made of roots. There’s no keyhole. Only the shape of a leaf.'); toPlace(s, 'elfwood', archIn(realmMap(0, 'elfwood').things.filter(function (q) { return q.id === 'rootdoor'; })[0])); return ok('The silver leaf fits. The roots let go of each other, one at a time, and there’s a wood on the other side.'); }
    if (T.type === 'rootdoor') { if (!R.elf.leaf) return no('A round door, made of roots. From a long way behind it: tap… tap… tap.'); if (!R.dwarf.in) return no('The silver leaf fits, and the roots let go. But there’s a wall of stone behind them. Somebody will have to open Under-Peak from the other side.'); var LD = mapOf(R, 'underpeak').things.filter(function (q) { return q.id === 'leafdoor'; })[0]; toPlace(s, 'underpeak', archIn(LD)); return ok('Down through the roots, and out beside the Glowcap Lake.'); }
    if (T.type === 'peakup') { var DG = mapOf(R, 'deeps').things.filter(function (q) { return q.id === 'dwarfgate'; })[0]; toPlace(s, 'deeps', archIn(DG)); return ok('Up the Long Stair, and back to the Deep Road.'); }
    if (T.type === 'ore') { var why = mineWhy(s, T); if (why) return no(why); var Dw = R.dwarf, O = ORES[T.ore]; var hit = O.gives * (Dw.pick ? 2 : 1); Dw.veins[id] = s.day; Dw.ore[T.ore] += hit; r = ok('Clink, clink, clink! ' + hit + ' ' + O.name + '. (Kreos has ' + Dw.ore[T.ore] + '.)'); r.loot = true; r.ore = T.ore; return r; }
    if (T.type === 'anvil') { r = ok(''); r.anvil = true; return r; }
    if (T.type === 'greatlamp') { var Ld = R.dwarf, H = LAMPS[T.lamp]; if (Ld.lamps[T.lamp]) return ok('The Great Lamp ' + H.where + '. It’s warm, like standing next to somebody nice.'); if (!Ld.hearts[T.lamp]) return no('The Great Lamp ' + H.where + ', as tall as a tree, and dark. It needs a new heart. The forge can make one from ' + oreList(H.cost) + '.');
      Ld.lamps[T.lamp] = s.day; c.hp = maxHp(s); var ln = lampCount(R); log(s, 'In a dream, Kreos lit a Great Lamp in the dwarven kingdom: ' + ln + ' of 3.'); r = ok('The heart clicked into place. The Great Lamp ' + H.where + ' woke up! ' + (ln < 3 ? ln + ' of 3 are lit.' : 'All three! Far away, something enormous unlocked.')); r.lamp = T.lamp; r.first = true; r.all = ln === 3; return r; }
    if (T.type === 'runestone') { var St = STONES[T.n], new2 = !R.dwarf.stones[T.n]; if (new2) { R.dwarf.stones[T.n] = s.day; F.coins += 15; } r = ok(St.title); r.lines = [St.text]; r.first = new2; if (new2) r.lines.push('(Stone ' + Object.keys(R.dwarf.stones).length + ' of ' + STONES.length + '. +15 fantasy coins.)'); return r; }
    if (T.type === 'thronedoor') { if (lampCount(R) < 3) return no('The doors of the throne hall. Three lamps are carved on them: ' + (lampCount(R) || 'none') + ' of 3 shining.'); var inT = R.y < T.y + 1, P2 = PEAK.throne; toPlace(s, 'underpeak', inT ? { x: P2[0] + 0.5, y: P2[1] + 1.7 } : { x: T.x + 0.5, y: T.y - 0.7 }); return ok(inT ? 'The doors opened without a sound.' : 'Back out to the bridge.'); }
    if (T.type === 'throneout') { var TD = thing(s, 'thronedoor'); toPlace(s, 'underpeak', { x: TD.x + 0.5, y: TD.y - 0.7 }); return ok('Back out to the bridge.'); }
    if (T.type === 'throne' && !R.dwarf.throne) {   // the throne is empty. But lighting the lamps cracked somebody's glass…
      var f1 = !R.dwarf.found, Df = R.dwarf; Df.found = Df.found || s.day; if (f1) { Df.torches += MINE.first; log(s, 'In a dream, a miner called Garnet crawled out of a little door in the throne hall, and told Kreos about Emberjaw.'); } r = ok('An empty throne.'); r.found = f1; r.throne = true; return r; }
    if (T.type === 'minedown' || T.type === 'minecart') {
      if (!R.dwarf.found) return no(T.type === 'minecart' ? 'An old mine cart, on rails that go down into the dark. The brake is on.' : 'A little stone door, shut tight. Somebody small would fit through it.'); if (T.type === 'minecart' && !R.dwarf.deep) return no('Rails, going down and down. Garnet’s little door in the throne hall is the way to go, the first time.');
      var d1 = !R.dwarf.deep; R.dwarf.deep = R.dwarf.deep || s.day; toPlace(s, 'deepmine', MINE.start); r = ok(T.type === 'minecart' ? 'Clack, clack, clack, WHOOSH! All the way down.' : 'Down, and down, and down.'); r.first = d1; r.cart = T.type === 'minecart'; return r; }
    if (T.type === 'mineup') { toPlace(s, 'underpeak', archIn(mapOf(R, 'underpeak').things.filter(function (q) { return q.id === 'minedown'; })[0])); return ok('Up the ladders, and back to the throne hall.'); }
    if (T.type === 'torchbox') { if (R.opened[id]) return no('The crate is empty now.'); R.opened[id] = s.day; R.dwarf.torches += 2; r = ok('A miners’ crate, with two dry torches in it! (Kreos has ' + R.dwarf.torches + '.)'); r.torches = 2; return r; }
    if (T.type === 'glass') { var Mg = MINERS[T.miner]; return no(R.dwarf.miners[T.miner] ? 'Only splinters of black glass are left.' : 'Somebody’s in there, sound asleep, inside a lump of black glass! ' + (R.beaten['guard' + T.miner] ? 'The light of a torch would crack it. There’s a stand right beside it.' : 'But the Slag Golem is guarding it.')); }
    if (T.type === 'stand') {
      var Ds = R.dwarf; if (Ds.torch[id]) return no('It’s burning nicely.'); if (T.miner !== undefined && !R.beaten['guard' + T.miner]) return no('The Slag Golem won’t let Kreos near it!'); if (!Ds.torches) return no('An empty torch stand, and Kreos has no torches left. ' + TORCHES_AT);
      Ds.torches--; Ds.torch[id] = s.day; r = ok(T.miner === undefined ? 'Kreos put a torch in the stand. The thick dark hissed, and shrank back into the rock.' : 'The light danced on the black glass. Tick. Tick. CRACK!'); r.lit = true;
      if (T.miner !== undefined) { Ds.miners[T.miner] = s.day; Ds.torches++; c.hp = maxHp(s); r.miner = T.miner; r.count = minerCount(R); log(s, 'In a dream, Kreos freed ' + MINERS[T.miner].name + ' from the black glass. (' + r.count + ' of 7)'); }
      return r; }
    if (T.type === 'minegate') {
      if (minerCount(R) < 7) return no('An iron gate, as big as a house, with a chain on it. It would take seven strong dwarves to pull it up. (Kreos has freed ' + minerCount(R) + ' of 7.)');
      R.dwarf.gate = s.day; log(s, 'In a dream, seven miners pulled up the iron gate, all together.'); r = ok('Seven dwarves took hold of the chain.'); r.heave = true; return r; }   // from now on it stays up (1.52)
    if (T.type === 'kingglass') {
      if (!R.beaten.emberjaw) return no('Emberjaw is in the way!'); if (R.dwarf.throne) return no('Only splinters of black glass are left.');
      R.dwarf.throne = s.day; F.coins += 500; F.potions += 3; c.hp = maxHp(s); log(s, 'In a dream, Kreos and seven miners beat Emberjaw, and set the King under the Mountain free.'); r = ok('The King under the Mountain is free!'); r.king = true; toPlace(s, 'underpeak', { x: 60.8, y: 98.6 }); return r; }
    if (T.type === 'throne') { var t1 = !R.dwarf.throne; R.dwarf.throne = R.dwarf.throne || s.day; if (t1) { F.coins += 200; log(s, 'In a dream, Kreos found out where the dwarves went.'); } r = ok('The throne of the mountain.'); r.first = t1; r.throne = true; return r; }
    if (T.type === 'dhouse') return ok(R.dwarf.throne ? 'A dwarf’s front door. Somebody has hung out the washing.' : 'A dwarf’s front door. It comes up to Kreos’s chin. Nobody’s home, but it’s very tidy.');
    if (T.type === 'trailback') { var to = T.to, dest = to === 'castle' ? (function () { var P0 = realmMap(R.seed, 'world').pass; return { x: P0.x + 0.5, y: P0.y + 1.6 }; })() : to === 'stargate' ? (function () { var G = realmMap(R.seed, 'stargate').things.filter(function (q) { return q.id === (R.map === 'heights' ? 'over' : 'under'); })[0]; return { x: G.x + (G.x < 20 ? 1.5 : -0.5), y: G.y + 1.6 }; })() : (function () { var X = mapOf(R, to).things.filter(function (q) { return q.id === 'exit'; })[0]; return archIn(X); })();
      toPlace(s, to === 'castle' ? 'world' : to, dest); return ok(to === 'castle' ? 'Back down through the old pass, into the mountains.' : 'Back the way they came, to ' + (TREK[to] || {}).name + '.'); }
    if (T.type === 'seal') { if (R.seals[T.n]) return ok('The ' + ['first', 'second', 'third', 'fourth', 'fifth'][T.n] + ' seal is already open, shining gold.');
      R.seals[T.n] = s.day; var left = [0, 1, 2, 3, 4].filter(function (n) { return !R.seals[n]; }).length;
      return ok(KNIGHT_NAMES[T.n] + ' pressed a hand to the ' + ['first', 'second', 'third', 'fourth', 'fifth'][T.n] + ' seal, and it lit up like a star.' + (left ? ' ' + left + ' to go.' : ' All five seals blazed at once. With a low rumble the Star Gate opened, and two ways on appeared: a snowy trail up and over the mountain, and a dark tunnel under it.')); }
    if (T.type === 'route') { if (!passOpen(R)) return no('The way is shut. The five seals must be opened first: one for each knight.'); var to2 = T.to, firstIn = !(R.kseed && R.kseed[to2]); if (firstIn) { R.kseed = R.kseed || {}; R.kseed[to2] = 1 + Math.floor(Math.random() * 4294967294); }
      toPlace(s, to2, mapOf(R, to2).start); return ok(to2 === 'heights' ? (firstIn ? 'Up they went, onto the High Pass. The wind was cold and the trail was steep.' : 'Up onto the High Pass.') : (firstIn ? 'Down they went, into the Deep Road. Somewhere ahead, water dripped in the dark.' : 'Down into the Deep Road.')); }
    if (T.type === 'trailexit') { if (!R.beaten[R.map + 'boss']) return no('The way on is blocked. ' + (R.map === 'heights' ? 'The Summit Roc' : 'The Hollow King') + ' must be beaten first.'); var firstX = !R.crossed; R.crossed = R.crossed || s.day;
      var fs = realmMap(R.seed, 'farside').things.filter(function (q) { return q.id === (R.map === 'heights' ? 'from_heights' : 'from_deeps'); })[0]; toPlace(s, 'farside', archIn(fs));
      return ok(firstX ? 'Out into the light on the far side of the mountains! Far off across the plain stood a tower, thin and dark against the sky.' : 'Out onto the far side.'); }
    if (T.type === 'relic') { if (R.relics[T.relic]) return ok(RELICS[T.relic].name + ': ' + RELICS[T.relic].text); R.relics[T.relic] = s.day; F.coins += 30; var got = RELIC_ORDER.filter(function (k) { return R.relics[k]; }).length;
      r = ok('A dwarven relic: the ' + RELICS[T.relic].name.toLowerCase() + '! ' + RELICS[T.relic].text + ' (+30 fantasy coins. Relics found: ' + got + ' of ' + RELIC_ORDER.length + '.)'); r.loot = true; return r; }
    if (T.type === 'camp' && R.map === 'wastes') { c.hp = maxHp(s); return ok('Kreos rested by the fire. Hearts full! ' + WASTE_TALK[(s.day + R.x * 7 | 0) % WASTE_TALK.length]); }
    if (T.type === 'camp' && R.map === 'deepmine') { c.hp = maxHp(s); return ok('Somebody left a blanket and a tin cup here, long ago. Kreos sat down for a moment. Hearts full!'); }
    if (T.type === 'camp') { c.hp = maxHp(s); var said = CAMP_TALK[(s.day + R.x * 7 | 0) % CAMP_TALK.length]; return ok('The knights made camp and Kreos rested. Hearts full! ' + said); }
    if (T.type === 'lookout') { var rel = RELIC_ORDER.filter(function (k) { return R.relics[k]; }).length, again = !!R.looked; R.looked = R.looked || s.day; r = ok('The tower stands far across the plain, its strings of light running up into the sky. The road there starts at the realm’s eastern edge. (Relics found: ' + rel + ' of ' + RELIC_ORDER.length + '. The other way over the mountains is still open.)'); r.again = again; return r; }
    if (T.type === 'stair' && treasuresIn(R) < 5) return no('A stone seal covers the stair, with five stars cut in it. ' + (treasuresIn(R) ? treasuresIn(R) + ' of them ' + (treasuresIn(R) === 1 ? 'is' : 'are') + ' glowing: one for each treasure Kreos has won.' : 'None of them are glowing. There’s one for each treasure behind the star doors.'));
    if (T.type === 'stair') { var pk = 'k' + T.n, firstK = !(R.kseed && R.kseed[pk]); if (firstK) { R.kseed = R.kseed || {}; R.kseed[pk] = 1 + Math.floor(Math.random() * 4294967294); } toPlace(s, pk, mapOf(R, pk).start); return ok(firstK ? 'Behind the roots, a secret stair! Down and down… onto the knights’ path.' : 'Down the secret stair, onto the knights’ path.'); }
    if (T.type === 'up' && pathOf(R.map)) { var vk0 = 'v' + R.map[1], St = realmMap(R.seed, vk0).things.filter(function (q) { return q.type === 'stair'; })[0]; toPlace(s, vk0, { x: St.x + 0.5, y: St.y + 1.6 }); return ok('Back up the secret stair, into ' + VAULTS[+R.map[1]].name + '.'); }
    if (T.type === 'up' && vaultOf(R.map)) { var O = realmMap(R.seed, 'world').things.filter(function (q) { return q.id === 'door' + R.map[1]; })[0]; toPlace(s, 'world', { x: O.x + 0.5, y: O.y + 1.6 }); return ok('Back out through the star door.'); }
    if (T.type === 'door') {
      keepKey(R, s.day); if (!R.key) return no('A sealed door with a star-shaped keyhole. No ordinary key will open it.');
      var first = !R.opened[id], vk = 'v' + T.n; R.opened[id] = R.opened[id] || s.day; toPlace(s, vk, realmMap(R.seed, vk).start); return ok(first ? 'The Magic Key turned all by itself, then hopped back into Kreos’s paw. It opens all five star doors! Behind this one: ' + VAULTS[T.n].name + '.' : 'Back into ' + VAULTS[T.n].name + '.');
    }
    if (T.type === 'up') { if (R.map === 'd1') { var W = realmMap(R.seed, 'world').things[0]; toPlace(s, 'world', { x: W.x + 0.5, y: W.y + 1.6 }); return ok('Out in the open again.'); } toPlace(s, 'd1', realmMap(R.seed, 'd1').end); return ok('Back up to the first level.'); }
    if (T.type === 'down') { toPlace(s, 'd2', realmMap(R.seed, 'd2').start); return ok('Down the stairs. It’s even darker here.'); }
    if (T.type === 'spring') { if (c.hp >= maxHp(s)) return no('Cool, clear water. Kreos’s hearts are already full.'); c.hp = maxHp(s); return ok('Cool, clear water! All of Kreos’s hearts are back.'); }
    if (R.opened[id]) return no('It’s empty now.');
    if (T.type === 'chest' && T.tool) { R.opened[id] = R.dwarf.tool = s.day; r = ok('A miner’s pickaxe! It’s old, but it’s still sharp. Now Kreos can mine ore.'); r.loot = r.tool = true; return r; }
    if (T.type === 'chest') {
      R.opened[id] = s.day; F.coins += T.gold; var more = '';
      if (T.extra < 0.4) { F.potions++; more = ' and a ' + POTION.name.toLowerCase(); } else if (T.extra < 0.55) { var pk = PART_ORDER[Math.floor((T.extra - 0.4) / 0.15 * PART_ORDER.length)]; F.parts[pk]++; more = ' and ' + (pk === 'horn' || pk === 'heart' ? 'a ' : 'a pair of ') + PARTS[pk].name.toLowerCase(); }
      r = ok('A chest! ' + T.gold + ' fantasy coins' + more + '.'); r.loot = true; return r;
    }
    if (T.type === 'treasure' && pathOf(R.map)) {   // what the freed knight leaves for Kreos
      if (!R.beaten[R.map + 'knight']) return no('The ' + CREATURES.thrall.name + ' is guarding it!');
      var kid = PATH_KIT[+R.map[1]], Kc = KIT[kid]; R.opened[id] = s.day; F.kit[kid] = F.kit[kid] || s.day; F.coins += 50; c.hp = maxHp(s);
      if (SLOTS.every(function (q) { return F.wear[q] !== kid; })) { var pocket = ['charm', 'charm2', 'charm3'].filter(function (q) { return (q === 'charm' || F.kit.holder) && !F.wear[q]; })[0] || 'charm'; F.wear[pocket] = kid; }
      r = ok('A gift from the freed knight: the ' + Kc.name + '! ' + Kc.text + ' (+50 fantasy coins)'); r.loot = true; r.item = kid; return r;
    }
    if (T.type === 'treasure' && vaultOf(R.map)) {   // one of the five best things
      var Vt = vaultOf(R.map); if (!R.beaten[R.map + 'boss']) return no(CREATURES[Vt.boss].name + ' is guarding it!');
      var it = BEST_ORDER[+R.map[1]], K = KIT[it]; R.opened[id] = s.day; F.kit[it] = F.kit[it] || s.day; F.wear[K.slot] = it; c.hp = maxHp(s);
      r = ok('The treasure of ' + Vt.name.replace('The ', 'the ') + ': the ' + K.name + '! ' + K.text + (treasuresIn(R) === 5 ? ' That’s all five! Deep in the stone, something cracked. The seals on the secret stairs have broken.' : '')); r.loot = true; r.item = it; return r;
    }
    if (T.type === 'treasure') { if (!R.boss) return no('The ' + CREATURES.dragon.name + ' is guarding it!'); R.opened[id] = s.day; R.key = s.day; F.coins += 60; r = ok('The Magic Key! It hums in Kreos’s paw. Somewhere out there, five sealed doors just lit up. (+60 fantasy coins)'); r.loot = r.key = true; return r; }
    return no('Nothing happened.');
  };
  // the part the student wrote: the knight plays it, the region comes back, and the knight stays. Later on it can be changed as often as they like
  A.realmBand = function (s, k, part) {
    var R = s.realm, Bk = R.band && R.band[k]; if (!BAND[k] || !Bk) return no('There’s nothing to play here yet.'); if (R.foe) return no('Not in the middle of a battle!'); if (!partOk(k, part)) return no('That needs at least ' + BAND[k].least + ' beats.');
    var T = R.map === 'wastes' && thing(s, 'string_' + k); if (!T || Math.hypot(T.x + 0.5 - R.x, T.y + 0.5 - R.y) > 5) return no('That has to be played at the string.'); var n = WASTES[k].knight; if (!Bk.done && !withKnight(s, n)) return no(KNIGHT_NAMES[n] + ' isn’t here.');
    if (BAND[k].along && !played(R, BAND[k].along)) return no('There’s no tune to play along with yet.'); if (BAND[k].sings && singing(part, R.band[BAND[k].along].part) < BAND[k].sings) return no('It doesn’t sing with the flute yet.');
    var first = !Bk.done; Bk.part = part.slice(); Bk.done = Bk.done || s.day; R.party = (R.party || []).filter(function (q) { return q !== n; }); if (first) log(s, 'In a dream, ' + KNIGHT_NAMES[n] + ' played the ' + BAND[k].tool + ', and ' + wasteThe(k) + ' came back to life.');
    var r = ok(first ? '' : KNIGHT_NAMES[n] + ' plays it the new way now.'); r.first = first; r.lines = BAND_LINES[k].done; return r;
  };
  // after "Game over": try again from the last way in, hearts full
  A.realmWake = function (s) { var R = s.realm, D = R.dwarf; if (R.map !== 'deepmine' || D.woke || minerCount(R) < 7) return no('It’s asleep.'); D.woke = s.day; log(s, 'In a dream, two eyes opened in the dark. Emberjaw woke up.'); return ok('Emberjaw!'); };
  A.realmRetry = function (s) { var R = s.realm; if (!R.retry) return no('Kreos is all right.'); var k = R.retry; R.retry = null; s.cave.hp = maxHp(s); toPlace(s, k, k === 'deepmine' && minerCount(R) === 7 ? { x: 48.5, y: 55.4 } : mapOf(R, k).start); return ok(k === 'world' ? 'Back on his feet, in the village.' : 'Back on his feet, where he came in.'); };
  // the hardware store at the shopping center
  A.buyGear = function (s, id) {
    var G = GEAR[id]; if (!G) return no('The hardware store doesn’t sell that.');
    if (!townOpen(s)) return no('The shopping center opens once your pond is alive.');
    if (!shopsOpen(s)) return no(shopsClosedMsg());
    if (G.garden && !groceryOpen(s)) return no('Kreos has no garden to pull a wagon around yet.');
    if (s.gear[id]) return no('Kreos already has a ' + G.name.toLowerCase() + '.');
    if (s.coins < G.cost) return no('A ' + G.name.toLowerCase() + ' costs ' + G.cost + ' coins.');
    pay(s, 'gear', -G.cost, { x: G.name }); s.gear[id] = s.day; log(s, 'Bought a ' + G.name.toLowerCase() + ' at the hardware store.');
    return ok('Bought a ' + G.name.toLowerCase() + '! ' + G.text);
  };
  // ---- visitors from out of town (1.25): the first look at the wider world ----
  // They come to the shops once the grocery store is open, one a day, and two once the bike and skate shop is there too. Each talks a
  // little more every day they meet (lines), and the last time leaves a postcard from home (s.folk[id]: n lines heard, d the last day)
  var FOLK = [
    { id: 'vinnig', name: 'Vinnig', animal: 'red panda', trait: 'Quick', from: 'city', place: 'the city', card: 'Greetings from the city!', back: 'Hey Kreos! Look up, and you’ll see the clock tower. Look down, and you’ll see me, probably going too fast. Come and visit!',
      lines: ['Hey! I’m Vinnig. I ride deliveries all over the city. I took the early bus out here, because somebody said this is where the good tomatoes come from.', 'It’s only a small city. One clock tower, eleven bridges, and a flat roof on every block. You know what’s up on those roofs? Nothing! All that sun, and nobody growing a thing.', 'I told my whole street about your farm, and now everybody wants to meet you. Here, keep this, so you know what to look for when you come.'], news: 'Guess what? They added a stop! Right here, at the end of this street! I may have asked. Eleven times. Now you can come and see it all for yourself.', after: 'You skate? There’s a skate park in the city! Ramps, a rail, the lot. Everybody there knows a trick I don’t.' },
    { id: 'sonnig', name: 'Sonnig', animal: 'quokka', trait: 'Cheerful', from: 'beach', place: 'the beach town', card: 'Wish you were here!', back: 'Dear Kreos, the tide went out this morning and left a starfish in my favorite pool. I said hello. It has five arms, so I think it waved back.',
      lines: ['Oh, hello! I’m Sonnig, from the beach town. I came in for kite string. The wind out there eats kites for breakfast.', 'When the tide goes out, it leaves little pools in the rocks, full of crabs and stars and tiny fish. They’re like your pond, only the sea comes and checks on them twice a day.', 'We have a boardwalk, and a lighthouse that hasn’t been lit in years. Somebody should do something about that. Here’s a postcard! Sorry about the sand.'], after: 'High tide’s at supper time. I have to run!' },
    { id: 'rustig', name: 'Rustig', animal: 'moose', trait: 'Calm', from: 'camp', place: 'the campground', card: 'The campfire is lit.', back: 'Kreos. This is the way up. It only looks long.',
      lines: ['Morning. I’m Rustig. I look after the campground, up past the far side of the woods. I’m just here for rope. You can never have too much rope.', 'It’s quiet up there. You can hear an owl think. And at night there’s no other light at all, so the stars come right down to the tents.', 'There’s a place by the fire for you, any time. The trail map is on the back of this. It only looks long.'], after: 'No hurry. The stars aren’t going anywhere.', trail: 'I brought you a real trail map. The one on the postcard was mostly me being hopeful. The number 4 bus stops right here, and it goes to the trailhead. After that it’s a mile on foot, and then it’s me.' }
  ];
  function folkToday(s) { if (!groceryOpen(s) || !shopsOpen(s)) return []; return FOLK.filter(function (f, i) { return i === s.day % FOLK.length || (wheelsOpen(s) && i === (s.day + 1) % FOLK.length); }); }
  function postcards(s) { return FOLK.filter(function (f) { return s.folk[f.id] && s.folk[f.id].n >= f.lines.length; }); }
  A.meetFolk = function (s, id) {
    var f = folkToday(s).filter(function (q) { return q.id === id; })[0]; if (!f) return no('Nobody by that name is here today.'); var F = s.folk[id] || (s.folk[id] = { n: 0, d: 0 }), r;
    if (F.d === s.day && F.n) { r = ok(''); r.line = F.n >= f.lines.length ? f.after : f.lines[F.n - 1]; r.again = true; return r; } F.d = s.day; if (F.n >= f.lines.length) { r = ok(''); r.line = f.after; if (f.trail && !s.camp.map) { s.camp.map = s.day; r.line = f.trail; r.trail = true; log(s, 'Rustig brought a trail map. The number 4 bus goes to the campground.'); } if (f.news && !s.city.news) { s.city.news = s.day; r.line = f.news; r.news = true; log(s, 'Vinnig says the bus to the city stops at the shopping center now.'); } return r; }
    F.n++; r = ok(''); r.line = f.lines[F.n - 1]; r.first = F.n === 1; if (r.first) log(s, 'Met ' + f.name + ', who came to the shops from ' + f.place + '.'); if (F.n === f.lines.length) { r.card = f.id; r.all = postcards(s).length === FOLK.length; log(s, f.name + ' gave Kreos a postcard from ' + f.place + '.'); } return r;
  };
  // ---- the campground (1.80): docs/design-camp.md, sections 80, 82, 83 and the first pages of 89 ----
  // camp: { map: the day Rustig brought the trail map, trips, met: the day Kreos and Rustig talked at camp, at: which part of the country, seen: { part: true },
  // saw: { landmark: the day }, pages: { journal page: the day }, tent: { site, step: 1 poles, 2 pegs, 3 rain cover }, slept: { site or 'cabin': the day }, nights, morning: how that went, told once }
  // The number 4 stops at the trailhead, and the last mile is on foot. The timetable is real, and the fare is there and back, like the number 11
  var CAMPBUS = { fare: 12, out: [9, 13, 16], back: [8, 11, 15, 18], ride: 0.75, walk: 0.5 };
  function freshCamp() { return { map: 0, trips: 0, met: 0, nofire: 0, at: 4, seen: {}, saw: {}, pages: {}, tent: null, slept: {}, nights: 0, morning: '', bag: null, told: false, skill: {}, cold: 0, fire: null, tri: {}, pot: 0, cool: 0, supper: null, tracks: null, blaze: 0, turned: 0, course: null, courses: 0, lost: 0, lostkit: null, sky: 0, log: [], storm: null, leaf: 0, leafn: 0, leafrun: 0, brush: 0, ticks: null, tickon: 0, tickn: 0, aid: 0, drip: freshDrip(), stars: freshStars() }; }
  // The country: the camp in the middle, and eight parts around it, in a ring. Creek, beaver pond and marsh are always next to each other, because it's the same water.
  // Which way around it goes, where it starts, and which trails are there, is different for every farm (from the same seed as the woods)
  var CAMPRING = [0, 1, 2, 5, 8, 7, 6, 3], CAMPLANDS = ['hills', 'creek', 'beaver', 'marsh', 'meadow', 'meadow', 'forest', 'forest'], CAMP_CACHE = {};
  var CAMPNAMES = { camp: 'the camp', hills: 'the rocky hills', creek: 'the creek', beaver: 'the beaver pond', marsh: 'the marsh', meadow: 'the meadow', forest: 'the old forest' };
  function campMap(seed) {
    if (CAMP_CACHE[seed]) return CAMP_CACHE[seed];
    var r = seeded(Math.imul(seed ^ 0x1c3a9f27, 2654435761) >>> 0), list = [], back = { n: 's', s: 'n', e: 'w', w: 'e' }, i, from = Math.floor(r() * 8), way = r() < 0.5 ? 1 : 7;
    for (i = 0; i < 9; i++) list.push({ id: i, x: i % 3, y: Math.floor(i / 3), doors: {}, land: 'camp', n: 0, home: '' });
    var ring = CAMPLANDS.map(function (land, k) { var T = list[CAMPRING[(from + k * way) % 8]]; T.land = land; T.n = CAMPLANDS.indexOf(land) === k ? 0 : 1; return T.id; });
    var link = function (a, b) { var A2 = list[a], B2 = list[b]; Object.keys(DIRS).forEach(function (d) { if (A2.x + DIRS[d][0] === B2.x && A2.y + DIRS[d][1] === B2.y) { A2.doors[d] = b; B2.doors[back[d]] = a; } }); };
    var gap = Math.floor(r() * 8), shut = [1, 3, 5, 7][Math.floor(r() * 4)];   // one trail of the ring, and one of the four out of camp, aren't there
    for (i = 0; i < 8; i++) if (i !== gap) link(ring[i], ring[(i + 1) % 8]);
    [1, 3, 5, 7].forEach(function (k) { if (k !== shut) link(4, k); });
    var q = [4], done = { 4: true };   // home: which way the yellow blazes go
    while (q.length) { var Q = list[q.shift()]; Object.keys(Q.doors).forEach(function (d) { var N = list[Q.doors[d]]; if (done[N.id]) return; done[N.id] = true; N.home = back[d]; q.push(N.id); }); }
    return (CAMP_CACHE[seed] = { tiles: list, start: 4, ring: ring });
  }
  function campTile(s) { return campMap(s.cave.seed).tiles[s.camp.at]; }
  function campOpen(s) { return !!s.camp.map; }
  function campNext(s) { var h = hourNow(s) - 0.02; return (s.place === 'camp' ? CAMPBUS.back : CAMPBUS.out).filter(function (q) { return q >= h; })[0] || 0; }
  function campWhy(s) { var a = s.place === 'camp' && campStorm(s.day), h0 = hourNow(s); return stormDue(s) ? 'Not with thunder about. The bus can wait, and so can Kreos.' : a && h0 >= a - 3 && h0 < a && campNext(s) >= a ? 'There’s a storm building, and it’s a long wait at an open bus stop. Stay close to the cabin until it’s over.' : !campOpen(s) ? 'Kreos doesn’t know the way to the campground yet.' : !campNext(s) ? s.place === 'camp' ? 'The last bus has gone. It’s a night at camp, and there’s a bus at 8 in the morning.' : 'The last bus to the trailhead has gone for today.' : s.place !== 'camp' && s.coins < CAMPBUS.fare ? 'A ticket, there and back, costs ' + CAMPBUS.fare + ' coins.' : s.place !== 'camp' && !s.camp.told ? 'First, somebody at home should know where Kreos is going, and when to expect Kreos back.' : s.place === 'camp' && campLit(s) ? 'Not with the fire still hot. It has to be out, and cold, first.' : ''; }
  A.campBus = function (s) {   // there from the shops, and back to the shops. wait: until the bus, on the bus, and the last mile on foot, in hours
    var why = campWhy(s), out = s.place !== 'camp', h = campNext(s), r, c = s.camp; if (why) return no(why);
    r = ok(''); r.out = out; r.at = h; r.wait = Math.max(0, h - hourNow(s)) + CAMPBUS.ride + CAMPBUS.walk; r.first = out && !c.trips;
    r.along = out && folkToday(s).some(function (f) { return f.id === 'rustig'; });   // Rustig was in town, and rides back on the same bus
    if (out) { pay(s, 'bus', -CAMPBUS.fare, { w: 'farm', x: 'Bus to the trailhead' }); c.trips++; c.at = 4; c.seen[4] = true; c.tent = null; campClear(c); c.bag = c.bag || {}; if (r.first) log(s, 'Kreos took the bus to the trailhead, and walked up to the campground for the first time.'); }
    else { c.tent = null; c.morning = ''; campClear(c); c.told = false; }   // the tent comes down, and goes back in its bag
    dropStick(s); r.to = s.place = out ? 'camp' : 'shops'; r.msg = out ? 'The campground! It smells of pine trees and wood smoke.' : 'Back at the shops, with some of the campground still on Kreos’s shoes.'; return r;
  };
  A.campEnter = function (s, id) {
    var T = campMap(s.cave.seed).tiles[id], c = s.camp; if (typeof id !== 'number' || !T) return no('There’s no such place.');
    var r = ok(''); r.first = !c.seen[id]; c.at = id; c.seen[id] = true; r.land = T.land; if (/^(meadow|forest)$/.test(T.land) && season(s).id !== 'winter') c.brush = 1; r.all = r.first && Object.keys(c.seen).length === 9;
    r.msg = r.all ? 'That’s the whole map filled in!' : r.first ? 'Somewhere new: ' + CAMPNAMES[T.land] + '.' : ''; if (r.all) log(s, 'Walked all of the wild country around the campground.'); return r;
  };
  // What Rustig has to say (1.81.1): everything that would help right now, the most useful first. id: changes when the job does, so the screen can tell what he's said already.
  // go: the button that starts it, and what it says. The last few are only good company
  function campRoute(s, id) {   // which trails to take from where Kreos is, as compass letters
    var T = campMap(s.cave.seed).tiles, q = [s.camp.at], way = {}; way[s.camp.at] = [];
    while (q.length) { var a = q.shift(); if (a === id) return way[a]; Object.keys(T[a].doors).forEach(function (d) { var b = T[a].doors[d]; if (!way[b]) { way[b] = way[a].concat(d); q.push(b); } }); } return [];
  }
  function campGuide(s) {
    var c = s.camp, t = s.time || 0, win = season(s).id === 'winter', late = t > 0.42, F = c.fire, U = c.supper, L = [], T = campMap(s.cave.seed).tiles, D = { n: 'north', s: 'south', e: 'east', w: 'west' }, N = ['No', 'One', 'Two', 'Three', 'Four', 'Five', 'Six'],
      add = function (id, line, go, label) { L.push({ id: id, line: line, go: go || '', label: label || '' }); },
      way = function (id) { return campRoute(s, id).map(function (d, i) { return (i ? 'then ' : '') + D[d]; }).join(', '); }, walk = function (id) { var d = campRoute(s, id)[0]; return d ? ['go:' + d, 'Walk ' + D[d]] : ['', '']; }, w;
    if (campClouds(s) === 'tower') add('tower', 'See that tall cloud? It was a puff at breakfast. Stay close to the cabin this afternoon, and if you hear even one rumble, we go in.', 'sky:', 'Look up');
    if (c.tracks) add('tracks', 'Somebody came through in the night, and wasn’t shy about it. Go and read the tracks. Count the toes.', 'tracks:', 'Look at the tracks');
    if (tickDue(s)) add('ticks' + c.tickn, c.tickn ? 'You’ve been in the long grass. You know what I’m going to say. Tick check.' : 'You’ve been in the grass and the leaves, and so have the ticks. They’re tiny, and they like a ride. Let’s see if you brought one home.', 'tick:', 'Do a tick check');
    if (campLit(s) && F.step === 5) add('douse', 'That fire’s only pretending to be out. Water, stir, water again, and then hold the back of your hand above it. Cold is out. Warm isn’t.', 'fire:', 'Go to the fire');
    if (U && !U.shut) { var left = CAMPSMELL.filter(function (q) { return q.smell && !U.box[q.id]; }).length; if (left) add('smell' + left, 'My nose says there’s still something out. ' + N[left] + (left === 1 ? ' thing.' : ' things.') + ' It doesn’t have to be food. It only has to smell like something.'); else add('lid', 'I can’t smell a thing. That’s everything. Shut the lid, and hear it click.', 'bear:', 'Go to the bear box'); }
    var tent = function () { var k = c.tent; if (win) return; if (campReady(s)) { if (!campSite(k.site).ok && c.slept[k.site]) add('move', 'That tent’s in the same spot that kept you up last night. Take it down and try another one. Flat, a little bit high, and bare dirt, where tents have been before.', 'tent:', 'Go to the tent'); return; } if (!k) add('site', (late ? 'Sun’s going, so pick a spot now. ' : 'The tent needs a spot. ') + 'Look up first: nothing dead hanging over it. Then look down: flat, and a little bit high, so rain runs away from it and not into it.'); else if (k.step === 1) add('peg', 'The tent’s standing, but only because it’s being polite. It needs pegs. Lean them away from the tent, so the rope pulls against them.', 'tent:', 'Peg it down'); else add('cover', 'Pegs are in. Now the rain cover. Pull it tight. A saggy one drips on you at two in the morning.', 'tent:', 'Put the cover on'); };
    if (!c.stars.north && s.camp.at === 4 && !(U && !U.shut) && !starWhy(s)) add('stars', 'Don’t go in yet. There isn’t a cloud up there, and there’s one star I want you to meet. Lie back, and I’ll show you.', 'stars:', 'Look at the stars');
    if (elfDue(s) && s.camp.at === 4 && !(U && !U.shut)) add('elfnight', 'Don’t zip the tent up yet. Have one more look at the stars first. They’re very close tonight.', 'stars:', 'Look at the stars');
    if (hourNow(s) >= 20 && s.camp.at === 4 && !campLit(s) && !(U && !U.shut)) add('bed', 'That’s a day. The fire’s out, and the owl’s starting up. Go to bed. The woods will still be here.', 'bed:', 'Go to bed');
    if (late) tent();
    if (c.pot === 1) add('boil', 'That pot’s full of creek, and creek is full of company. Boil it. Big rolling bubbles, one whole minute, and don’t count fast.', 'boil:', 'Put the pot on');
    if (c.pot === 2) add('pour', 'It’s boiled. Leave the lid on and let it cool, and then it can go in your bottle.' + (t < c.cool ? ' Not yet, though. Hot water is patient. Be more patient.' : ' Should be about right by now.'), t < c.cool ? '' : 'pour:', 'Fill the bottle');
    if (campLit(s) && F.step === 4) add('burning', 'That’s a good fire. Nothing to do but feed it and keep an eye on it. Before bed, we put it all the way out, together.' + (c.skill.fire ? '' : ' That’s the half of it most people forget.'));
    else if (!campLit(s) && c.cold !== s.day && !c.skill.fire && t < 0.55) { w = fireWhy(s); if (w) add('nofire', w); else if (!F) add('fire', 'Want to learn to make a fire? You do the thinking, and I hold the matches. Three things to get ready before we even look at a match.', 'fire:', 'Make a campfire'); else if (F.step === 0) { var P = F.prep; add('prep' + Object.keys(P).length, 'We’re not ready for a match yet. ' + (!P.ring ? 'Look at the ring. What’s in there that shouldn’t be?' : !P.water ? 'What do you want right beside you, if a fire gets ideas?' : 'And something to stir the ashes with, for later.'), 'fire:', 'Go on with the fire'); } else add('lay' + F.step, 'Small first, then bigger. One match can light a dry leaf. It can’t light a log, and it gets its feelings hurt trying. And leave gaps. A fire breathes.', 'fire:', 'Go on with the fire'); }
    if (!c.skill.water && !c.pot) { w = potWhy(s); if (w) add('frozen', w); else { var Cr = T.filter(function (q) { return q.land === 'creek'; })[0]; add('water', 'We’ll want water. My pot is down by the creek: go ' + (way(Cr.id) || 'and look on the bank') + '. It looks clean. Have a closer look before you believe it.', walk(Cr.id)[0], walk(Cr.id)[1]); } }
    if (!late) tent();
    if (c.course) add('course' + c.course.at, 'You’re in the middle of the course. Direction first, then count. If you’ve walked too far, don’t guess: go back to the last post, and count again.'); else if (!c.skill.map) add('compass' + (c.turned ? 1 : 0), c.turned ? 'You can turn a map. Now let’s see if you can walk one. I’ve hidden some posts.' : 'Paint wears off, and signs fall over. North stays put. Want to learn the map and the compass?', 'way:', c.turned ? 'Start the course' : 'Learn the map');
    if (c.skill.map && c.lost < 3) add('lost' + c.lost, 'You can find your way. So now the important one: what to do when you can’t. We’ll play it as a game, right here by the camp.', 'lost:', 'Play the lost game');
    if (c.sky < SKYASK.length) add('sky' + c.sky, 'Look up. Go on. That’s tomorrow, up there, if you know how to read it. Want me to show you?', 'skylearn:', c.sky ? 'Go on with the clouds' : 'Learn the clouds'); else if (!skyWhy(s) && !c.log.some(function (e) { return e.d === s.day; })) add('guess', 'What’s the sky doing tomorrow? Don’t ask me. Look up, make a guess, and write it down.', 'sky:', 'Look up');
    if (!aidWhy(s)) add('aid' + c.aid, 'You’re walking funny. Is it your heel? Sit down. I’ve got a box for that.', 'aid:', 'Look at the heel');
    if (c.leaf < LEAFASK.length) add('leaf' + c.leaf, 'There’s one plant out here you should know before it knows you. I’ve got some drawings. The drawings are safe.', 'leaf:', c.leaf ? 'Go on with the leaves' : 'Learn the leaves'); else if (c.leafrun < LEAFWIN) add('leafgame', 'You know what to look for now. So let’s see you find it. Three plants, and one of them bites.', 'leaf:', 'Find the poison ivy');
    var Dc = c.drip, Hc = caveTile(s); if (!win && t < 0.4) {
      if (!Dc.found) { if (Object.keys(c.pages).length >= 3 || c.skill.map) add('cave', 'There’s a place up in the rocky hills where the hill breathes. Cold air, on a warm day, out of the bottom of the high rock.' + (way(Hc) ? ' Go ' + way(Hc) + '.' : '') + ' Find it. Don’t go in it. Then come and tell me.', walk(Hc)[0], walk(Hc)[1]); }
      else if (!dripKit(s)) add('cavekit', 'You found it, and you came back out to tell me. That’s the right way round. Now, what do we bring?', 'cave:', 'Get ready for the cave');
      else if (!Dc.wall && !dripWhy(s)) add('cavego' + dripPages(s), Dc.trips ? 'We’re not done in that cave. Slim and Kwaai are up for it if you are.' : 'Slim and Kwaai came up on the morning bus. Four of us, three lights each, and a note on the door. Ready?', 'cave:', 'Go to the cave'); }
    if (supperFire(s)) { if (!L.some(function (q) { return q.go === 'fire:'; })) add('supfire', 'I’ve got the soup, and I’ve got the pot. What I haven’t got is a fire to put it on.', 'fire:', F ? 'Go on with the fire' : 'Make a campfire'); } else if (!supperWhy(s)) add('supper', (campLit(s) ? 'I’ve got soup on.' : 'No fire tonight, so I cooked inside. The soup’s on the stove.') + ' Sit down. And after, we put away everything that smells, because we’re not the only ones who like soup.', 'supper:', 'Have supper'); else if (!U && !c.skill.food) add('soon', 'Supper’s when the sun starts down. After that I’ll show you what the big metal box is for.', campRestTo(s) ? 'rest:' : '', 'Rest until then');
    if (!c.skill.bag) add('bag', 'Next trip, have a good look at the forecast before you pack. Cold night, warm layers. And whatever the sky says, a light, some water, and a map.');
    CAMPPAGES.filter(function (P) { return !c.pages[P.id] && campOut(s, P); }).map(function (P) { var Q = T.filter(function (q) { return q.land === P.land && q.n === P.n; })[0]; return { P: P, id: Q.id, d: campRoute(s, Q.id).length }; }).sort(function (a, b) { return a.d - b.d; }).slice(0, 4).forEach(function (o, i) {   // the four closest empty pages, each in his own words
      var y = way(o.id), at = y ? 'go ' + y + ', to ' + CAMPNAMES[o.P.land] : 'right around here', sp = o.P.spot.charAt(0).toLowerCase() + o.P.spot.slice(1), g = walk(o.id);
      add('page-' + o.P.id, ['Your journal’s got room in it. ' + cap(at) + ', and look for this: ' + sp + '.', 'I saw something this morning that you’d like. ' + cap(sp) + '. ' + (y ? 'To find it, ' + at : 'It’s ' + at) + '.', cap(sp) + '. That’s all I’ll say about it. ' + cap(at) + '.', 'Most people walk straight past this one: ' + sp + '. You won’t. ' + cap(at) + '.'][i], g[0], g[1]); });
    var To = campTonight(s); if (To.line) add('tonight', To.line, c.at !== 4 ? 'go:home' : campRestTo(s) ? 'rest:' : '', c.at !== 4 ? 'Back to camp' : c.supper ? 'Rest until dark' : 'Rest until supper');
    if (Object.keys(c.pages).length === CAMPPAGES.length) add('full', 'Twelve pages. … I’ve been here a long time, and I still walk past half of that.');
    if (campSkillN(s) === CAMPSKILLS.length) add('all', 'That’s every camp skill I’ve got. I haven’t got anything left to nag you about. I’ll think of something.');
    if (win) add('stove', 'Winter nights, everybody sleeps in the cabin. The stove does the talking.');
    add('blaze', 'Lost the trail? Find a yellow blaze. They all lead back here.'); add('slow', 'Walk slower. No, slower than that. There you go.'); add('close', 'If it runs away, you were too close. If it doesn’t notice you, you’re doing it right.'); add('owl', 'You can hear an owl think, up here. Mostly it thinks about mice.');
    return L;
  }
  // ---- the Dripping Cave (1.87): docs/design-camp.md, section 96. How water builds stone, and what causes what ----
  // drip: { found: the day Kreos found the way in, kit: { what's packed }, ready: the day it all was, trips, p: { page: the day }, years, dark: the day of each, chain: how far, dry: the last question, wall: the day it was drawn }
  function freshDrip() { return { found: 0, kit: {}, ready: 0, trips: 0, p: {}, years: 0, dark: 0, chain: 0, dry: 0, wall: 0 }; }
  var CAVETEMP = 51, CAVEKIT = [   // the temperature is the farm's own average, all year round, because that's what a cave does
    { id: 'helmet', ok: 1, name: 'Helmets, with a light on each', why: 'Low ceilings, and both hands free. Good.' },
    { id: 'lights', ok: 1, name: 'Two more lights each', why: 'That makes three. One breaks, one gets dropped in a puddle, and one gets you home.' },
    { id: 'layer', ok: 1, name: 'A warm layer', why: 'It’s the same cool ' + CAVETEMP + ' degrees in there, summer or not.' },
    { id: 'friends', ok: 1, name: 'Two friends, as well as Rustig', why: 'Never alone, and never just two. If somebody’s hurt, one stays and the others go for help.' },
    { id: 'tell', ok: 1, name: 'A note on the cabin door', why: 'Where we are, and when we’ll be back. Somebody always has to know.' },
    { id: 'candle', name: 'Candles', why: 'They blow out, they drip, and they burn things. A candle isn’t a cave light.' },
    { id: 'hammer', name: 'A hammer, for a souvenir', why: 'No. What’s in the cave stays in the cave. It took longer to make than you’d believe.' },
    { id: 'paint', name: 'Paint, to mark the way', why: 'That would never wash off. We’ll look back at every turn, and remember how it looks from the other side.' }];
  var CAVEPAGES = [
    { id: 'air', room: 0, name: 'Cave air', spot: 'A thermometer', ask: 'It’s ' + CAVETEMP + ' degrees in here today. What will it say in the middle of winter?', opts: ['A lot colder', 'About the same', 'A lot warmer'], a: 1, again: 'Think about what’s all around it. How much rock would the winter have to get through?', fact: 'Deep in a cave it’s about the same temperature all year. The rock around it is so thick that it never notices summer or winter. It stays close to the average of the whole year outside.' },
    { id: 'crack', room: 0, name: 'Where the drips come from', spot: 'A crack with water coming through', ask: 'Rain picks up carbon dioxide on the way down, and that makes it a little bit sour. Look at the drawing. Where does it pick up most of it?', opts: ['In the clouds', 'In the soil', 'In the cave'], a: 1, again: 'Follow the drop. Where are all the roots, and the rotting leaves?', fact: 'Roots and rotting leaves fill the soil with carbon dioxide, the same gas that’s in fizzy drinks. Water soaks it up, and turns into a very weak acid. That’s enough to dissolve limestone, one tiny bit at a time.' },
    { id: 'pair', room: 1, name: 'Stalactite and stalagmite', spot: 'One hanging down, one standing up', ask: 'One is a stalactite and one is a stalagmite. Which one is the stalactite?', opts: ['The one hanging down', 'The one standing up', 'Both of them'], a: 0, again: 'There’s a trick to it: T is for top, and G is for ground.', fact: 'Stalactites hang from the top, and stalagmites grow up from the ground. The same drop makes both. It leaves a little stone where it hangs, and a little more where it lands.' },
    { id: 'column', room: 1, name: 'A column', spot: 'A pillar, floor to ceiling', ask: 'It’s thin in the middle, and wide at both ends. How did it get that way?', opts: ['Somebody carved it', 'It fell from the ceiling', 'Two of them grew until they met'], a: 2, again: 'Cover the bottom half with a paw. What does the top half look like?', fact: 'A stalactite grew down and a stalagmite grew up, under the same drip, until they touched. It’s called a column, and it’s still getting wider.' },
    { id: 'broken', room: 2, name: 'The one that stopped', spot: 'A dull gray one', ask: 'All the others are wet and shiny. This one is gray and dry, and it stopped growing. What happened to it?', opts: ['It was finished', 'Lots of hands touched it', 'It got too cold'], a: 1, again: 'Look at how high up the gray marks are. What’s about that high?', fact: 'Skin has oil on it, even clean skin. The oil sticks to the stone, and water slides off it. Where the water can’t stay, no new stone gets left behind. One touch can’t be put back, so everybody keeps their paws to themselves.' }];
  // what causes what, in order
  var DRIPCHAIN = ['Rain falls on the hill.', 'The water soaks down through the soil, and picks up carbon dioxide.', 'Now it’s a little bit sour, so it dissolves some of the limestone.', 'A drop comes out in the cave, and the carbon dioxide escapes into the air.', 'Without it, the water can’t hold all of that stone, and leaves a tiny bit behind.', 'After thousands of years of drips, there’s a stalactite.'];
  function cavePage(id) { return CAVEPAGES.filter(function (P) { return P.id === id; })[0]; }
  function caveTile(s) { return campMap(s.cave.seed).tiles.filter(function (T) { return T.land === 'hills'; })[0].id; }
  function dripKit(s) { return CAVEKIT.every(function (q) { return !q.ok || s.camp.drip.kit[q.id]; }); }
  function dripPages(s) { return Object.keys(s.camp.drip.p).length; }
  function dripWhy(s) {   // why not now
    var w = campSky(s), h = hourNow(s), D = s.camp.drip; return !s.camp.met ? 'Not alone. Say hello to Rustig first.' : !D.found ? 'Kreos doesn’t know of a cave.' : season(s).id === 'winter' ? 'Not in winter. There may be bats asleep in there, and waking them up uses the fat they need to last until spring. We’ll go when they’re awake.' : w.rain || campStorm(s.day) ? 'Not with rain about. Water gets into a cave the same way we do, and it’s faster.' : campLit(s) ? 'Not with a fire burning. It has to be out, and cold, first.' : s.camp.course ? 'One thing at a time. Finish the course first.' : h >= 15 ? 'It’s too late in the day. A cave always takes longer than you think. We’ll go in the morning.' : '';
  }
  A.dripFind = function (s) { var D = s.camp.drip, r = ok('Cold air is coming out of a gap in the rocks. It’s black in there, and somewhere a long way in, something goes: plip.'); if (s.camp.at !== caveTile(s)) return no('That’s somewhere else.'); r.first = !D.found; if (r.first) { D.found = s.day; log(s, 'Found the way into a cave, up in the rocky hills. Kreos didn’t go in alone.'); } return r; };
  A.dripKit = function (s, id) { var D = s.camp.drip, q = CAVEKIT.filter(function (z) { return z.id === id; })[0], r; if (!q) return no('There’s nothing like that to bring.'); if (!D.found) return no('There’s nowhere to pack for yet.'); r = ok(q.why); r.right = !!q.ok; if (q.ok) D.kit[id] = true; r.all = dripKit(s); if (r.all && !D.ready) { D.ready = s.day; r.first = true; } return r; };
  A.dripGo = function (s) { var D = s.camp.drip, why = dripWhy(s), r; if (why) return no(why); if (!dripKit(s)) return no('Not without the right things. Ask Rustig.'); s.camp.at = caveTile(s); s.camp.seen[s.camp.at] = true; r = ok(''); r.first = !D.trips; D.trips++; if (r.first) log(s, 'Went into the Dripping Cave, with Rustig, Slim and Kwaai, and three lights each.'); return r; };
  A.dripLook = function (s, id, pick) { var P = cavePage(id), D = s.camp.drip, r; if (!P) return no('There’s nothing like that here.'); if (!D.trips) return no('Kreos hasn’t been in there yet.'); if (D.p[id]) return no('That’s in the journal already.'); r = ok(''); r.right = pick === P.a; if (!r.right) { r.msg = P.again; return r; } D.p[id] = s.day; r.n = dripPages(s); r.all = r.n === CAVEPAGES.length; r.msg = P.fact; log(s, 'Drew a page for the field journal, in the Dripping Cave: ' + P.name.toLowerCase() + '.'); return r; };
  A.dripSee = function (s, id) { var D = s.camp.drip; if (id !== 'years' && id !== 'dark' || !D.trips) return no('Not here.'); var r = ok(''); r.first = !D[id]; D[id] = D[id] || s.day; return r; };
  A.dripChain = function (s, pick) {   // pick: which of the steps comes next. After the last: what would happen without the rain (0: it stops growing)
    var D = s.camp.drip, r = ok(''); if (dripPages(s) < CAVEPAGES.length) return no('There’s more to look at first.'); if (D.dry) return no('Kreos has worked that out.');
    if (D.chain < DRIPCHAIN.length) { r.right = pick === D.chain; if (r.right) D.chain++; r.msg = r.right ? '' : 'That does happen. But something else has to happen first. What would cause it?'; return r; }
    r.right = pick === 0; if (r.right) { D.dry = s.day; log(s, 'Worked out what makes a stalactite, one cause at a time.'); } r.msg = r.right ? 'No rain means no drips, and no drips means no new stone. It would hang there, exactly as long as it is now, and wait. Something that small and that far away can stop something this big.' : 'Go back along the chain. What does each drop leave behind? So what happens when there are no drops?'; return r;
  };
  A.dripWall = function (s) { var D = s.camp.drip, r; if (!D.dry) return no('Kreos isn’t ready to draw it yet.'); if (D.wall) return no('That’s in the journal already.'); D.wall = s.day; log(s, 'Drew the wall at the end of the Dripping Cave. Something is dripping on the other side of it.'); r = ok('The cave ends here. Kreos drew every crack in it, and listened. Plip. It came from the other side.'); return r; };
  // ---- night at camp (1.89): docs/design-camp.md, section 90. The sky is worked out, not painted: every star is where it would be from 40 degrees north, on this day and at this hour ----
  // stars: { n: nights spent looking, last: the day of the last one, red: the day of Rustig's red light, north: the day Kreos found the North Star (section 98 will need it), p: { page: the day } }
  function freshStars() { return { n: 0, last: 0, red: 0, north: 0, p: {} }; }
  var STARLAT = 40, STARS = {   // hours of right ascension, degrees of declination, and magnitude (smaller is brighter)
    dubhe: [11.062, 61.75, 1.8], merak: [11.031, 56.38, 2.4], phecda: [11.897, 53.69, 2.4], megrez: [12.257, 57.03, 3.3], alioth: [12.9, 55.96, 1.8], mizar: [13.399, 54.93, 2.2], alkaid: [13.792, 49.31, 1.9],
    polaris: [2.53, 89.26, 2], kochab: [14.845, 74.16, 2.1], pherkad: [15.345, 71.83, 3], umi1: [17.537, 86.59, 4.3], umi2: [16.766, 82.04, 4.2], umi3: [15.734, 77.79, 4.3], umi4: [16.292, 75.76, 4.9],
    schedar: [0.675, 56.54, 2.2], caph: [0.153, 59.15, 2.3], gamcas: [0.945, 60.72, 2.5], ruchbah: [1.43, 60.24, 2.7], segin: [1.907, 63.67, 3.4],
    regulus: [10.139, 11.97, 1.4], etaleo: [10.122, 16.76, 3.5], algieba: [10.333, 19.84, 2], adhafera: [10.278, 23.42, 3.4], rasalas: [9.879, 26.01, 3.9], epsleo: [9.764, 23.77, 3], zosma: [11.235, 20.52, 2.6], chertan: [11.237, 15.43, 3.3], denebola: [11.818, 14.57, 2.1],
    vega: [18.616, 38.78, 0], deneb: [20.69, 45.28, 1.3], altair: [19.846, 8.87, 0.8],
    alpheratz: [0.14, 29.09, 2.1], scheat: [23.063, 28.08, 2.4], markab: [23.079, 15.21, 2.5], algenib: [0.22, 15.18, 2.8],
    betelgeuse: [5.919, 7.41, 0.5], bellatrix: [5.419, 6.35, 1.6], alnitak: [5.679, -1.94, 1.8], alnilam: [5.604, -1.2, 1.7], mintaka: [5.533, -0.3, 2.2], saiph: [5.796, -9.67, 2.1], rigel: [5.242, -8.2, 0.1],
    alderamin: [21.31, 62.59, 2.5], alfirk: [21.478, 70.56, 3.2], errai: [23.656, 77.63, 3.2], iotcep: [22.828, 66.2, 3.5], zetcep: [22.181, 58.2, 3.4], eltanin: [17.943, 51.49, 2.2], rastaban: [17.507, 52.3, 2.8], thuban: [14.073, 64.38, 3.7], etadra: [16.4, 61.51, 2.7], zetdra: [17.146, 65.71, 3.2], chidra: [18.35, 72.73, 3.6], iotdra: [15.416, 58.97, 3.3], deldra: [19.209, 67.66, 3.1], kapdra: [12.558, 69.79, 3.9], lamdra: [11.523, 69.33, 3.8],
    capella: [5.278, 46, 0.1], menkalinan: [5.992, 44.95, 1.9], sadr: [20.37, 40.26, 2.2], gienah: [20.77, 33.97, 2.5], delcyg: [19.75, 45.13, 2.9], albireo: [19.512, 27.96, 3.1], tarazed: [19.771, 10.61, 2.7], arcturus: [14.261, 19.18, -0.1], izar: [14.75, 27.07, 2.4], spica: [13.42, -11.16, 1], corcaroli: [12.934, 38.32, 2.9], alphecca: [15.578, 26.71, 2.2], rasalhague: [17.582, 12.56, 2.1], antares: [16.49, -26.43, 1.1],
    enif: [21.736, 9.88, 2.4], homam: [22.691, 10.83, 3.4], mirach: [1.162, 35.62, 2.1], almach: [2.065, 42.33, 2.1], hamal: [2.12, 23.46, 2], mirfak: [3.405, 49.86, 1.8], algol: [3.136, 40.96, 2.1], fomalhaut: [22.961, -29.62, 1.2], diphda: [0.727, -17.99, 2],
    aldebaran: [4.599, 16.51, 0.9], elnath: [5.438, 28.61, 1.7], alcyone: [3.791, 24.1, 2.9], castor: [7.577, 31.89, 1.6], pollux: [7.755, 28.03, 1.1], alhena: [6.629, 16.4, 1.9], sirius: [6.752, -16.72, -1.5], procyon: [7.655, 5.22, 0.3], murzim: [6.378, -17.96, 2], alphard: [9.46, -8.66, 2] };
  // the pages for the night. stars: what to tap, lines: how they join up. when: the season it's easiest in. Sources are in docs/design-camp.md
  var NIGHTPAGES = [
    { id: 'dipper', name: 'The Big Dipper', stars: ['dubhe', 'merak', 'phecda', 'megrez', 'alioth', 'mizar', 'alkaid'], lines: [['dubhe', 'merak'], ['merak', 'phecda'], ['phecda', 'megrez'], ['megrez', 'dubhe'], ['megrez', 'alioth'], ['alioth', 'mizar'], ['mizar', 'alkaid']], clue: 'Seven stars, in the shape of a soup pan with a long, bent handle. It might be standing on its end, or upside down.', fact: 'Seven stars that look like a pan. It’s part of a bigger picture called Ursa Major, the Great Bear. It isn’t always the same way up: it goes around the North Star, a little farther every hour.' },
    { id: 'north', name: 'The North Star', stars: ['polaris'], lines: [], fact: 'Its other name is Polaris. It sits almost exactly above the Earth’s north pole, so whoever faces it is facing north. It isn’t the brightest star. It’s only about the 50th brightest. But it’s the one that stays put.' },
    { id: 'turn', name: 'The turning sky', stars: [], lines: [], fact: 'The stars seem to go around the North Star all night. But it’s the Earth that’s turning, once a day, and everybody on it goes along. The North Star is almost straight out from the top of the Earth, so it hardly moves at all.' },
    { id: 'cass', name: 'Cassiopeia', stars: ['caph', 'schedar', 'gamcas', 'ruchbah', 'segin'], lines: [['caph', 'schedar'], ['schedar', 'gamcas'], ['gamcas', 'ruchbah'], ['ruchbah', 'segin']], clue: 'Five stars in a zigzag, like a W or an M. It’s on the other side of the North Star from the Big Dipper.', fact: 'A W, or an M, or a squiggle, depending on the hour. When the Big Dipper is down low behind the trees, Cassiopeia is up high, so one of them can always help find the North Star.' },
    { id: 'leo', name: 'Leo, the Lion', when: 'spring', stars: ['regulus', 'etaleo', 'algieba', 'adhafera', 'rasalas', 'zosma', 'chertan', 'denebola'], lines: [['regulus', 'etaleo'], ['etaleo', 'algieba'], ['algieba', 'adhafera'], ['adhafera', 'rasalas'], ['algieba', 'zosma'], ['zosma', 'denebola'], ['denebola', 'chertan'], ['chertan', 'regulus'], ['zosma', 'chertan']], clue: 'A backward question mark is the lion’s head and chest, with a bright star for the dot. A triangle is the other end of the lion.', fact: 'The bright star at the bottom of the question mark is Regulus. Leo is highest on spring evenings.' },
    { id: 'triangle', name: 'The Summer Triangle', when: 'summer', stars: ['vega', 'deneb', 'altair'], lines: [['vega', 'deneb'], ['deneb', 'altair'], ['altair', 'vega']], clue: 'Three of the brightest stars, very far apart, in one enormous triangle.', fact: 'Vega, Deneb and Altair, and each one belongs to a different constellation. Deneb looks the faintest of the three, but only because it’s so much farther away. Really, it’s the brightest by far.' },
    { id: 'square', name: 'The Great Square', when: 'fall', stars: ['alpheratz', 'scheat', 'markab', 'algenib'], lines: [['alpheratz', 'scheat'], ['scheat', 'markab'], ['markab', 'algenib'], ['algenib', 'alpheratz']], clue: 'Four stars in a big square, with hardly anything inside it. It might be standing on one corner.', fact: 'It’s the body of Pegasus, the flying horse. One of the four corners really belongs to the constellation next door, Andromeda. The horse borrows it.' },
    { id: 'orion', name: 'Orion, the Hunter', when: 'winter', stars: ['betelgeuse', 'bellatrix', 'alnitak', 'alnilam', 'mintaka', 'saiph', 'rigel'], lines: [['betelgeuse', 'bellatrix'], ['bellatrix', 'mintaka'], ['mintaka', 'alnilam'], ['alnilam', 'alnitak'], ['alnitak', 'betelgeuse'], ['alnitak', 'saiph'], ['saiph', 'rigel'], ['rigel', 'mintaka']], clue: 'Three stars close together in a straight line are his belt. Two are his shoulders, and two are his legs.', fact: 'Look at the colors. The shoulder called Betelgeuse is orange, because it’s a cooler star. The foot called Rigel is blue-white, and much hotter.' }];
  function nightPage(id) { return NIGHTPAGES.filter(function (P) { return P.id === id; })[0]; }
  function nightPages(s) { return Object.keys(s.camp.stars.p).length; }
  function starHome(s) { return Math.min(0.72, daylight(s).set + 0.125); }   // when the camp goes to bed, whatever anybody's doing
  function starDark(s) { return Math.min(daylight(s).set + 0.0625, starHome(s) - 0.018); }   // an hour and a half after sunset, or as late as it gets before bed
  function starFrom(s) { return Math.min(daylight(s).set, 0.625); }   // from sunset, or 8 PM, Rustig will sit and wait for them
  function starHour(s, tm) { var q = daylight(s); return ((dayOfYear(s) - 1) / 365 * 24 + (tm - (q.rise + q.set) / 2) * 24 + 48) % 24; }   // sidereal time: which hour of right ascension is due south. Day 1 is the first day of spring, when the sun is at 0
  function starAt(id, hour) {   // [compass degrees from north, degrees above the ground]
    var q = typeof id === 'string' ? STARS[id] : id, D = Math.PI / 180, h = (hour - q[0]) * 15 * D, d = q[1] * D, l = STARLAT * D, up = Math.asin(Math.sin(l) * Math.sin(d) + Math.cos(l) * Math.cos(d) * Math.cos(h));
    var az = Math.atan2(-Math.cos(d) * Math.sin(h), Math.sin(d) * Math.cos(l) - Math.cos(d) * Math.cos(h) * Math.sin(l)); return [(az / D + 360) % 360, up / D];
  }
  function starNeed(s, id) { var h = starHour(s, s.time || 0); return nightPage(id).stars.filter(function (k) { return starAt(k, h)[1] > 6; }); }   // the ones that are clear of the trees now
  function starUp(s, id) { return id === 'dipper' || starNeed(s, id).length === nightPage(id).stars.length; }   // in the fall, some of the Dipper's handle is behind the hills. The pointers never are
  function starWhy(s) {   // why there's nothing to see tonight, in Rustig's words
    var c = s.camp, k = campClouds(s), t = s.time || 0; return !c.met ? 'Say hello to Rustig first.' : k === 'rain' || k === 'snow' ? 'Not tonight. There’s a whole lot of cloud between us and the stars. They’re still up there. They’ll wait.' : k === 'veil' ? 'See how the sky’s gone milky? That’s cloud, from one side to the other. We’d see the moon, maybe, with a ring on it, and that’s all. Another night.' : k === 'tower' || k === 'storm' ? 'Not with that cloud about. Ask me when it’s gone.' : t < starFrom(s) ? 'Too early. The stars are out there now, but the sun’s so bright that you can’t see them. Come and find me when it’s gone down.' : campLit(s) ? 'Fire first. It has to be out, and cold. We’re both going to be looking up, so nobody would be looking at it.' : c.course ? 'Finish the course first.' : '';
  }
  A.starGo = function (s) { var c = s.camp, why = starWhy(s), r; if (why) return no(why); if (c.at !== 4) return no('Rustig is back at camp.'); if ((s.time || 0) < starDark(s) - 0.001) return no('It isn’t dark enough yet.'); r = ok(''); r.first = !c.stars.n; if (c.stars.last !== s.day) { c.stars.n++; c.stars.last = s.day; } return r; };
  A.starRed = function (s, pick) { var c = s.camp, r; if (!c.met) return no('Say hello to Rustig first.'); if (pick !== 1) { r = ok(pick ? 'That’s the brightest one we’ve got. One look at that, and your eyes have to start all over again.' : 'White light, right in the eyes? Then the stars go out, for both of us, and it takes a while to get them back.'); r.again = true; return r; } c.stars.red = c.stars.red || s.day; return ok('Eyes need 20 to 30 minutes to get used to the dark, and one white light spoils it. A red light hardly does. So that’s the one we use, and only to see where our feet are.'); };
  function nightDone(s, id) { var c = s.camp, r = ok(nightPage(id).fact); r.first = !c.stars.p[id]; if (r.first) { c.stars.p[id] = s.day; log(s, 'Drew a page for the field journal, under the stars: ' + nightPage(id).name.replace(/^The /, 'the ') + '.'); } r.n = nightPages(s); r.all = r.n === NIGHTPAGES.length; return r; }
  function starNow(s) { return s.camp.stars.last === s.day && !starWhy(s); }
  A.starJoin = function (s, id, picks) { var P = nightPage(id); if (!P || !P.lines.length) return no('There’s nothing like that up there.'); if (!starNow(s)) return no('Kreos isn’t looking at the stars.'); if (id !== 'dipper' && !s.camp.stars.north) return no('The North Star comes first.'); if (!starUp(s, id)) return no('It isn’t all the way up yet.'); if (starNeed(s, id).some(function (k) { return (picks || []).indexOf(k) < 0; })) return no('There’s still a star missing.'); return nightDone(s, id); };
  A.starNorth = function (s, pick) { var r; if (!starNow(s)) return no('Kreos isn’t looking at the stars.'); if (!s.camp.stars.p.dipper) return no('The Big Dipper comes first.'); if (pick !== 'e') { r = ok(pick === 's' ? 'South is right behind you.' : 'That’s the other one. Think of a map: north at the top, and then go around like a clock.'); r.again = true; return r; } r = nightDone(s, 'north'); if (!s.camp.stars.north) { s.camp.stars.north = s.day; log(s, 'Found the North Star, and which way is north, without a compass.'); } return r; };
  A.starTurn = function (s, pick) { var r; if (!starNow(s)) return no('Kreos isn’t looking at the stars.'); if (!s.camp.stars.north) return no('The North Star comes first.'); if (pick !== 1) { r = ok(pick ? 'That’s the only one that stayed where it was.' : 'It does look like that. But that’s a lot of stars, all going around at exactly the same speed. What if it’s us?'); r.again = true; return r; } return nightDone(s, 'turn'); };
  // ---- the elves (1.90): docs/design-camp.md, section 98. The first time, the stars take Kreos there: a clear night in the tent, once he has found the North Star. Later, a silver leaf opens a door in Under-Peak ----
  // elf: { in: the first day there, met: the keeper, saw: the sick tree, leaf: the day he woke up with it, camp: 1 while this dream started in the tent, tell: 1 until the morning has told about the leaf }
  // and from 1.92, the town: { town: the first day in it, front: the day he found the front gate, drag: 1 once the dragon has given the hint, 2 once he has told all of it, heard: who he has listened to, clue: what he has looked at, chain: how far along the chain he is, solved: the day he had it all }
  function freshElf() { return { in: 0, met: 0, saw: 0, leaf: 0, camp: 0, tell: 0, home: 0, bed: null, town: 0, front: 0, drag: 0, heard: {}, clue: {}, chain: 0, solved: 0, dry: { in: 0, clue: {}, camp: 0, end: 0, lake: {}, told: 0, part: {}, split: 0, water: 0, home: 0 }, lamp: { think: 0, king: 0, cap: {}, made: 0, hung: {}, lit: 0 }, grow: { ask: 0, seed: {}, spot: {}, done: 0, test: 0, odd: 0 }, rot: { rub: 0, read: 0, agree: 0, yes: 0, open: 0, met: 0, why: 0, reed: [0, 0, 0], air: 0, deep: { ask: 0, cup: 0, knot: { a: 0, b: 0, c: 0, d: 0, e: 0 }, end: 0 }, crew: { chewers: { met: 0, n: 0, done: 0 }, diggers: { met: 0, n: 0, done: 0 }, threads: { met: 0, n: 0, done: 0 }, tiny: { met: 0, n: 0, done: 0 } }, stink: { ask: 0, met: 0, n: 0, end: 0 }, ring: { ask: 0, soil: '', spread: 0, plant: 0, grown: 0, end: 0 } } }; }
  var ELF = { w: 48, h: 40, keeper: [18, 21.4], name: 'Skemer', lamps: [[12, 28], [15, 24], [21, 23], [25, 19], [29, 16], [22, 13], [22, 8], [34, 22], [38, 27]] };
  function elfMap() {   // the Lantern Wood: a clearing to land in, the keeper's lanterns, the great sick tree, a gate that isn't open yet, and the door to the dwarves
    var w = ELF.w, h = ELF.h, m = newMap('elfwood', w, h, 12), x, y, oval = function (cx, cy, rx, ry) { for (y = 2; y < h - 2; y++) for (x = 2; x < w - 2; x++) { var a = Math.atan2(y - cy, x - cx), k = 1 + Math.sin(a * 5 + cx) * 0.06 + Math.sin(a * 9 + cy) * 0.04; if (Math.pow((x - cx) / rx, 2) + Math.pow((y - cy) / ry, 2) < k * k) m.t[y * w + x] = 10; } };
    oval(9, 31, 6.5, 5); oval(18, 21, 7.5, 5.5); oval(34, 13, 9.5, 7.5); oval(22, 8, 5, 4); oval(39, 30, 6, 5);
    [[[9, 31], [13, 26]], [[13, 26], [18, 22]], [[18, 22], [26, 17]], [[26, 17], [34, 16]], [[20, 20], [22, 7]], [[26, 18], [34, 22]], [[34, 22], [39, 28]]].forEach(function (L) { tline(m, L[0], L[1], 3, 10, function (t) { return t === 10; }); tline(m, L[0], L[1], 1, 5); });
    edges(m); m.start = { x: 9.5, y: 32.5 }; tthing(m, 'sicktree', 'sicktree', 34, 11); [[32, 11], [33, 11], [35, 11], [36, 11]].forEach(function (q) { m.solid[q[1] * w + q[0]] = 1; }); tthing(m, 'spring', 'dryspring', 40, 15); tthing(m, 'elfgate', 'elfgate', 22, 4);
    m.t[4 * w + 22] = 11; tthing(m, 'rootdoor', 'rootdoor', 39, 25); m.t[25 * w + 39] = 11; ELF.lamps.forEach(function (q, n) { var X = q[0] + (n % 2 ? 2 : -2), Y = q[1]; if (m.t[Y * w + X] === 10 && !m.solid[Y * w + X]) tthing(m, 'elflamp' + n, 'elflamp', X, Y); });
    [[13, 19, 0], [28, 12, 1], [18, 9, 2]].forEach(function (q) { if (m.t[q[1] * w + q[0]] === 10) tthing(m, 'carved' + q[2], 'carved', q[0], q[1], { n: q[2] }); });
    var r = seeded(9091), clear = function (X, Y) { return !m.things.some(function (T) { return Math.hypot(T.x - X, T.y - Y) < 3.2; }) && Math.hypot(ELF.keeper[0] - X, ELF.keeper[1] - Y) > 3 && Math.hypot(m.start.x - X, m.start.y - Y) > 3; };
    for (var i = 0; i < 420; i++) { x = 2 + Math.floor(r() * (w - 4)); y = 3 + Math.floor(r() * (h - 6)); if (m.t[y * w + x] !== 10 || !clear(x, y)) continue; var near = 0, tr = 0; for (var b = -2; b <= 2; b++) for (var a = -2; a <= 2; a++) { var q = m.t[(y + b) * w + x + a]; if (q === 5) near++; if (q === 4) tr++; } if (!near && !tr) m.t[y * w + x] = 4; }
    m.land = 'forest'; return m;
  }
  // ---- the elf town (1.92): docs/design-camp.md, section 99. Four elves, each sure of one cause, and each partly right ----
  var TOWNE = { w: 60, h: 48, land: [30, 11.8], moot: [30, 27] };
  var ELVES = [{ id: 'dou', name: 'Dou', x: 25.5, y: 25.5, clue: 'water' }, { id: 'kewer', name: 'Kewer', x: 34.8, y: 25.6, clue: 'beetle' }, { id: 'grens', name: 'Grens', x: 34, y: 30.4, clue: 'edge' }, { id: 'toeval', name: 'Toeval', x: 26.3, y: 30.4, clue: 'names' }];
  // what there is to look at. again: what to think about after a wrong answer. Checked against the sources in section 99
  var ELFCLUES = [
    { id: 'water', name: 'The spring’s stones', x: 9, y: 11, ask: 'There’s a line on the stones for every place the water has been. There are lots of lines, one under another, and a tiny trickle at the bottom. What do they say?', opts: ['The water went down a little at a time', 'Somebody emptied it in one night', 'It has always been this low'], a: 0, again: 'If it had all gone at once, there’d be one line at the top, and nothing under it.', fact: 'It’s been slowing down for years. Trees drink through their roots, so every year there’s been less for them.' },
    { id: 'edge', name: 'The last fence', x: 50, y: 9, ask: 'On this side, there’s moss. On the other side, there’s gray dust, with old tree stumps standing in it. What does that tell Kreos?', opts: ['Nothing has ever grown over there', 'It used to be woods over there, too', 'The stumps came here to get away from it'], a: 1, again: 'A stump used to be something. What was it?', fact: 'It was all woods once. The wastelands are creeping closer, and the water has to cross them to reach the spring. Most of it soaks away into the dust before it gets here.' },
    { id: 'beetle', name: 'The beetle tree', x: 50, y: 24, ask: 'Kreos looked at ten trees. Three of them are droopy, and those three have beetles. The seven green ones have none. The water ran low years ago, but the beetles only came this spring. What happened here?', opts: ['The beetles made the trees thirsty', 'The green trees are hiding theirs', 'The beetles went to the trees that were already weak'], a: 2, again: 'Which came first, the low water or the beetles? A cause has to come before its effect.', fact: 'A strong tree pushes a beetle back out with sticky sap. A thirsty tree can’t make enough of it. Beetles can tell which trees are weak. They didn’t start this, but their tunnels leave holes in the bark.' },
    { id: 'names', name: 'The tree of names', x: 13, y: 24, ask: 'The names go all the way up, and every letter is cut right through the bark. Along the cuts, the wood is dark and soft. How did the rot get in?', opts: ['Down from the leaves', 'Through the cuts in the bark', 'It was in there all along'], a: 1, again: 'Put a finger on the soft part, and follow it back. Where does it start?', fact: 'Bark keeps rot out, a bit like skin keeps germs out. Every letter is a cut. A strong tree can live with a few. A thirsty tree, with hundreds, can’t close them all.' },
    { id: 'fallen', name: 'Where the trees came down', x: 9, y: 36, ask: 'Nine trees fell here. The ground is cracked and dry, but under the trees that are still standing, it’s cool and damp. What dried it out?', opts: ['Sun and wind, now that there’s no shade', 'The beetles drank it', 'The trees took the water with them when they fell'], a: 0, again: 'What did those nine trees do for the ground, just by standing there?', fact: 'Without shade, the ground dries out. And dry ground is just what the wastelands need. (Rot isn’t bad, by the way. On the ground, it’s turning these old trunks into new soil. The trouble is when it gets into living trees.)' },
    { id: 'better', name: 'The one that got better', x: 50, y: 37, ask: 'This tree has only one name on it, very old and very small. It stands by the last damp ground in the wood. There’s a soft spot behind the name, no bigger than a plate. Why didn’t the rot get any farther?', opts: ['It’s a magic tree', 'Rot doesn’t like names', 'It was strong, and it only had one cut to close'], a: 2, again: 'Think of the other tree, with all the names. What’s different? There are two things.', fact: 'It had water, so it was strong, and it had only one cut. A tree can’t mend the old hole. It builds a wall of new wood around it, and keeps on growing.' }];
  // what causes what, in order. The last one leads back to the first
  var ELFCHAIN = ['The wastelands creep closer, and less water reaches the spring.', 'The trees get thirsty, and that makes them weak.', 'Beetles find the weak trees, and tunnel in.', 'Now the bark is full of holes, from the beetles and from the carving.', 'Rot gets in through the holes.', 'Trees fall, and there’s no shade.'];
  var ELFASKS = [
    { q: '“And then what?” said Grens. “What does the ground do, with no shade?”', opts: ['It dries out, and the wastelands creep closer', 'It rests, and everything gets better', 'Nothing. That’s the end of it'], a: 0, no: 'Kreos thought about the cracked ground where the nine trees came down. What likes ground like that?', yes: '“But that’s the first thing again!” said Dou. It isn’t a line. It’s a circle, and it goes faster every time around.' },
    { q: '“So we sweep out all the beetles,” said Kewer. “Tonight! Then it’s fixed. Isn’t it?”', opts: ['Yes, if we don’t miss one', 'Yes, because the beetles started it', 'No. The trees would still be thirsty, and full of cuts'], a: 2, no: 'Take the beetles out of the circle. Is everything else still going around?', yes: 'More beetles would find them. If you only take away one cause, the others keep it going. They’ll have to stop it in more than one place.' }];
  function clueCount(s) { var E = s.realm && s.realm.elf; return E ? ELFCLUES.filter(function (q) { return E.clue[q.id]; }).length : 0; }
  function townMap() {   // a town in a clearing: the meeting stump in the middle, paths out to everything there is to find out, a lawn by the front gate, and a gap at the bottom, back to the lanterns
    var w = TOWNE.w, h = TOWNE.h, m = newMap('elftown', w, h, 12), x, y, oval = function (cx, cy, rx, ry) { for (y = 2; y < h - 2; y++) for (x = 2; x < w - 2; x++) { var a = Math.atan2(y - cy, x - cx), k = 1 + Math.sin(a * 5 + cx) * 0.05 + Math.sin(a * 9 + cy) * 0.03; if (Math.pow((x - cx) / rx, 2) + Math.pow((y - cy) / ry, 2) < k * k) m.t[y * w + x] = 10; } };
    oval(30, 27, 11, 7.5); oval(30, 10.5, 10.5, 5.5); oval(30, 42, 6, 4); oval(9.5, 13.5, 6, 4.5); oval(50, 11.5, 6.5, 4.5); oval(50, 26, 6, 4); oval(13, 26, 5, 4); oval(9.5, 38.5, 6, 4.5); oval(50, 39, 6, 4.5);
    [[[30, 45], [30, 27]], [[30, 27], [30, 6]], [[30, 27], [13, 27]], [[30, 27], [50, 27]], [[30, 13], [9, 14]], [[30, 13], [50, 12]], [[30, 40], [9, 39]], [[30, 40], [50, 40]]].forEach(function (L) { tline(m, L[0], L[1], 2, 10, function (t) { return t === 10; }); }); [[[30, 45], [30, 6]], [[30, 27], [13, 27]], [[30, 27], [50, 27]], [[30, 13], [9, 14]], [[30, 13], [50, 12]], [[30, 40], [9, 39]], [[30, 40], [50, 40]]].forEach(function (L) { tline(m, L[0], L[1], 1, 5); }); trect(m, 27, 25, 7, 5, 5);
    gapOut(m, 'woodtrail', 'woodtrail', 30, 5, { to: 'elfwood' }); edges(m); m.start = { x: 30.5, y: 43.5 }; tthing(m, 'towngate', 'towngate', 30, 4); m.t[4 * w + 30] = 11; tthing(m, 'moot', 'moot', TOWNE.moot[0], TOWNE.moot[1]); [-1, 1].forEach(function (d) { m.solid[27 * w + 30 + d] = 1; });
    ELFCLUES.forEach(function (q) { tthing(m, 'elfclue_' + q.id, 'elfclue', q.x, q.y, { clue: q.id }); (q.id === 'fallen' ? [-2, -1, 1, 2] : [-1, 1]).forEach(function (d) { m.solid[q.y * w + q.x + d] = 1; }); });
    [[21, 23], [39, 23], [22, 29], [38, 29], [26, 42], [34, 42], [40, 9]].forEach(function (q, n) { tthing(m, 'elfhome' + n, 'elfhome', q[0], q[1], { n: n }); [-1, 1].forEach(function (d) { m.solid[q[1] * w + q[0] + d] = 1; }); });
    [[27, 38], [33, 35], [27, 19], [33, 16], [19, 24], [42, 24], [17, 12], [43, 14], [18, 41], [42, 38]].forEach(function (q, n) { var k = q[1] * w + q[0]; if (OPEN[m.t[k]] && m.t[k] !== 5 && !m.solid[k]) tthing(m, 'elflamp' + n, 'elflamp', q[0], q[1]); });
    [['rotling', 15, 14.5], ['rotling', 9.5, 15.5], ['spongecap', 44, 12.5], ['rotling', 52, 13.5], ['rotling', 45, 27.5], ['spongecap', 15, 39.5], ['rotling', 8.5, 40.5]].forEach(function (q, n) { m.foes.push({ id: 'rot' + n, kind: q[0], x: q[1], y: q[2] }); });
    var r = seeded(4207), clear = function (X, Y) { return !m.things.some(function (T) { return Math.hypot(T.x - X, T.y - Y) < 3.4; }) && !m.foes.some(function (T) { return Math.hypot(T.x - X, T.y - Y) < 2; }) && !ELVES.some(function (T) { return Math.hypot(T.x - X, T.y - Y) < 3; }) && Math.hypot(TOWNE.land[0] - X, TOWNE.land[1] - Y) > 7 && Math.hypot(52 - X, 9 - Y) > 6 && Math.hypot(9 - X, 37 - Y) > 5 && Math.hypot(m.start.x - X, m.start.y - Y) > 3; };
    for (var i = 0; i < 600; i++) { x = 2 + Math.floor(r() * (w - 4)); y = 3 + Math.floor(r() * (h - 6)); if (m.t[y * w + x] !== 10 || !clear(x, y)) continue; var near = 0; for (var b = -2; b <= 2; b++) for (var a = -2; a <= 2; a++) { var q = m.t[(y + b) * w + x + a]; if (q === 5 || q === 4) near++; } if (!near) m.t[y * w + x] = 4; }
    m.land = 'forest'; return m;
  }
  // ---- the Dry River (1.93): docs/design-camp.md, section 100. Out of the elves' front gate, along the old riverbed, and off the
  // nearest edge of the realm. In the canyon and before it, dust has covered the bed: every clue about the way the water went uncovers the next stretch
  var DRY = { w: 64, h: 96, fall: [31, 7], cave: [54, 5], camps: [[36, 88], [17, 62], [24, 15]] }, DRY_NAMES = ['The Dry River', 'The Stump Forest', 'The Dust Canyon', 'The Dry Waterfall', 'Behind the Waterfall'];
  var DRYCLUES = [
    { id: 'stones', way: 1, name: 'Tipped stones', x: 30, y: 82, ask: 'Three dry channels meet here. In the middle one, the flat stones are all tipped over the same way, like dominoes. Their top edges point south, back the way Kreos came. Which way was the water going?', opts: ['North, toward the canyon', 'South, back toward the elves', 'Around and around'], a: 1, again: 'Picture water pushing on a flat stone that’s standing up. Which way would the top go?', fact: 'Water tips flat stones until their tops point downstream. So the river came from the north. Kreos brushed away some dust, and there it was: the riverbed, going on.' },
    { id: 'rings', name: 'The great stump', x: 52, y: 57, ask: 'There’s one ring for every year. The rings in the middle are wide. The last hundred, out by the bark, are so thin that Kreos can hardly count them. What happened?', opts: ['It started getting a lot less water, a hundred years ago', 'It got too heavy to grow', 'It was always a slow kind of tree'], a: 0, again: 'It used to grow a lot every year. Then it didn’t. What does a tree need, to grow a wide ring?', fact: 'Trees make wide rings in wet years, and thin ones in dry years. Every stump here says the same thing, and they all say it at the same time. The river didn’t fade away. It stopped. The elves’ spring has been living on what was left in the ground.' },
    { id: 'ripples', way: 2, name: 'Ripples in the mud', x: 33, y: 50, ask: 'The mud has dried into ripples. Every ripple has a long, gentle side, and a short, steep side. All of the steep sides face Kreos. Where did the water come from?', opts: ['From behind Kreos, and into the canyon', 'Out of the canyon, toward Kreos', 'Straight up out of the ground'], a: 1, again: 'Water pushes the mud up the gentle side, and it tumbles down the steep side. Which side is the water going toward?', fact: 'The steep side of a ripple is on the downstream side. The water came out of the canyon. Now Kreos knows what to look for, he can see the bed under the dust.' },
    { id: 'boulders', way: 4, name: 'Where two channels meet', ask: 'Two dry channels meet here. One is shallow, and full of fine sand. The other is deep, and there are boulders in it as big as Kreos. Which one was the real river?', opts: ['The one with the sand', 'They were both the same', 'The one with the boulders'], a: 2, again: 'What would it take to move the sand? And what would it take to move a boulder?', fact: 'A trickle can carry sand. It takes a lot of fast water to roll a boulder. So that’s the way to go.' },
    { id: 'wall', name: 'A very straight wall', x: 54, y: 5, ask: 'At the back of the cave, there’s a wall. Every stone in it is square, and every stone is the same size. There isn’t one crack between them. How did it get here?', opts: ['The river piled it up', 'It fell from the roof', 'Somebody built it'], a: 2, again: 'What did all the other stones look like, the ones the river moved?', fact: 'Rivers make stones round, not square. Somebody built this, and built it very well.' }];
  // a river is a line of round blobs, close together: [x, y, how wide]. It's drawn from these and not from the tiles, so it can wind.
  // m.rv: which blobs each tile has to look at
  function riverLine(P, wide, wind, ends) {   // through the points in a smooth curve, wandering from side to side. ends: which ends get narrow (1 the first, 2 the last)
    var L = [], out = [], n, k, u, at = function (i) { return P[Math.max(0, Math.min(P.length - 1, i))]; }; for (n = 0; n < P.length - 1; n++) { var a = at(n - 1), b = at(n), c = at(n + 1), d = at(n + 2), len = Math.max(2, Math.ceil(Math.hypot(c[0] - b[0], c[1] - b[1]) * 3)); for (k = 0; k < len; k++) { u = k / len; L.push([0, 1].map(function (q) { return 0.5 * (2 * b[q] + (c[q] - a[q]) * u + (2 * a[q] - 5 * b[q] + 4 * c[q] - d[q]) * u * u + (3 * b[q] - a[q] - 3 * c[q] + d[q]) * u * u * u); })); } } L.push(P[P.length - 1].slice());
    L.forEach(function (q, i) { var p0 = L[Math.max(0, i - 1)], p1 = L[Math.min(L.length - 1, i + 1)], dx = p1[0] - p0[0], dy = p1[1] - p0[1], l = Math.hypot(dx, dy) || 1, e = Math.min(1, i / 9, (L.length - 1 - i) / 9), w = (Math.sin(i * 0.21 + P[0][0]) * 0.65 + Math.sin(i * 0.093 + P[0][1]) * 0.35) * wind * e, thin = Math.min(ends & 1 ? i / 10 : 1, ends & 2 ? (L.length - 1 - i) / 10 : 1, 1); out.push([q[0] - dy / l * w, q[1] + dx / l * w, wide * (1 + Math.sin(i * 0.17 + P[0][0] * 2) * 0.16 + Math.sin(i * 0.41) * 0.07) * (0.35 + 0.65 * thin)]); }); return out;
  }
  function riverIn(m, L, each) { m.rv = m.rv || { p: [], at: {} }; L.forEach(function (q) { var n = m.rv.p.push(q) - 1, R = Math.ceil(q[2] + 1.3); for (var y = Math.floor(q[1]) - R; y <= q[1] + R; y++) for (var x = Math.floor(q[0]) - R; x <= q[0] + R; x++) { if (x < 0 || y < 0 || x >= m.w || y >= m.h) continue; var k = y * m.w + x; (m.rv.at[k] = m.rv.at[k] || []).push(n); if (Math.hypot(x + 0.5 - q[0], y + 0.5 - q[1]) < q[2]) each(k); } }); }
  function dryOf(s) { return s.realm && s.realm.elf.dry; }
  function dryBits(R) { var D = R.elf.dry; if (D.water) return R.elf.rot.ring.grown ? 31 : 15; return DRYCLUES.reduce(function (n, q) { return n + (q.way && D.clue[q.id] ? q.way : 0); }, 0); }
  function dryCount(s) { var D = dryOf(s); return D ? DRYCLUES.filter(function (q) { return D.clue[q.id]; }).length : 0; }
  function dryMap(bits) {   // regions (m.b): 0 the riverbed, 1 stumps, 2 the canyon, 3 the waterfall, 4 the cave behind it
    var w = DRY.w, h = DRY.h, m = newMap('dryriver', w, h, 12), r = seeded(7702), x, y, i, j;
    var oval = function (cx, cy, rx, ry) { for (y = 2; y < h - 2; y++) for (x = 2; x < w - 2; x++) { var a = Math.atan2(y - cy, x - cx), k = 1 + Math.sin(a * 5 + cx) * 0.06 + Math.sin(a * 9 + cy) * 0.04; if (Math.pow((x - cx) / rx, 2) + Math.pow((y - cy) / ry, 2) < k * k) m.t[y * w + x] = 10; } };
    oval(32, 86, 11, 7); oval(13, 84, 8, 6); oval(51, 83, 8, 6); oval(33, 73, 9, 4); oval(33, 62, 11, 6); oval(12, 60, 8, 6); oval(52, 60, 8, 7); oval(31, 13, 12, 6); oval(54, 9, 6, 4);
    [[[24, 86], [17, 85]], [[40, 85], [47, 84]], [[32, 82], [33, 73]], [[13, 80], [12, 62]], [[33, 73], [33, 62]], [[18, 61], [26, 62]], [[42, 61], [46, 60]], [[33, 58], [35, 47]], [[41, 73], [50, 66]]].forEach(function (L) { tline(m, L[0], L[1], 2, 10); });
    // the canyon: a maze, always the same one, ten rooms by four
    var N = 10, V = 4, seen = {}, doors = {}, bend = function (a, n) { return Math.floor(((Math.sin(a * 12.9898 + n * 78.233) * 43758.5453) % 1 + 1) % 1 * 3) - 1; }, at = function (a) { return [5 + a % N * 6 + bend(a, 1), 27 + Math.floor(a / N) * 6 + bend(a, 2)]; }, near = function (a) { var X = a % N, L = []; if (X > 0) L.push(a - 1); if (X < N - 1) L.push(a + 1); if (a >= N) L.push(a - N); if (a < N * (V - 1)) L.push(a + N); return L; }, joinUp = function (a, b) { (doors[a] = doors[a] || []).push(b); (doors[b] = doors[b] || []).push(a); }, inn = 3 * N + 5, out = 4, stack = [inn]; seen[inn] = 1;
    while (stack.length) { var c0 = stack[stack.length - 1], L0 = near(c0).filter(function (q) { return !seen[q]; }); if (!L0.length) { stack.pop(); continue; } var n0 = L0[Math.floor(r() * L0.length)]; seen[n0] = 1; joinUp(c0, n0); stack.push(n0); }
    for (i = 0; i < 4; i++) { var a0 = Math.floor(r() * N * V), b0 = near(a0).filter(function (q) { return doors[a0].indexOf(q) < 0; })[0]; if (b0 !== undefined) joinUp(a0, b0); }   // a few loops, so there's more than one way
    Object.keys(doors).forEach(function (a) { doors[a].forEach(function (b) { tline(m, at(+a), at(b), 1, 10); }); }); tline(m, [35, 47], at(inn), 1, 10); tline(m, at(out), [30, 17], 1, 10);
    var from = {}, Q = [inn]; from[inn] = -1; while (Q.length) { var q0 = Q.shift(); doors[q0].forEach(function (b) { if (from[b] === undefined) { from[b] = q0; Q.push(b); } }); } var way = [], p = out; while (p !== -1) { way.unshift(p); p = from[p]; } var half = way.length >> 1, mid = at(way[half]); m.way = way.length;
    var ends = Object.keys(doors).filter(function (a) { return doors[a].length === 1 && way.indexOf(+a) < 0; }).map(function (a) { return at(+a); });
    // the bed, wherever it isn't covered in dust. all: every bit of it, covered or not, so nothing else depends on what he has found out
    var all = {}, bed = function (P, wide, wind, ends, dust) { var L = riverLine(P.map(function (q) { return [q[0] + 0.5, q[1] + 0.5]; }), wide, wind, ends); L.forEach(function (q) { for (var yy = Math.floor(q[1] - q[2]); yy <= q[1] + q[2]; yy++) for (var xx = Math.floor(q[0] - q[2]); xx <= q[0] + q[2]; xx++) all[yy * w + xx] = 1; }); if (!dust) riverIn(m, L, function (k) { if (m.t[k] === 10) m.t[k] = 5; }); };
    bed([[32, 97], [32, 92], [33, 88], [30, 85]], 1.7, 0.5, 0); bed([[30, 85], [24, 87], [18, 84], [10, 87]], 1.5, 0.7, 2); bed([[30, 85], [38, 83], [46, 86], [54, 83]], 1.5, 0.7, 2); bed([[30, 85], [33, 81], [31, 77]], 1.7, 0.2, 2);
    bed([[33, 81], [31, 77], [35, 72], [31, 66], [35, 60], [33, 55], [35, 50]], 1.7, 0.5, 0, !(bits & 1)); bed([[33, 55], [35, 50], [35, 47]].concat(way.slice(0, half + 1).map(at)), 1.25, 0.25, 2, !(bits & 2)); bed(way.slice(half).map(at).concat([[30, 20], [33, 16], [30, 12], [31, 8]]), 1.3, 0.25, 0, !(bits & 4));
    if (bits & 8) { m.wet = true; bed([[54, 5], [53, 8], [55, 11], [54, 14]], 1, 0.2, 0); }   // the river is back, and it runs through the cave
    for (y = 7; y < 9; y++) for (x = 28; x < 35; x++) m.t[y * w + x] = y < 8 ? 12 : m.t[y * w + x]; [[37, 12], [38, 12], [39, 12], [37, 13], [38, 13], [39, 13], [38, 14]].forEach(function (q) { m.t[q[1] * w + q[0]] = 14; });
    for (y = 0; y < h; y++) for (x = 0; x < w; x++) { var yy0 = y + Math.round(Math.sin(x * 1.3) * 1.2 + Math.sin(x * 0.47)); m.b[y * w + x] = yy0 > 68 ? 0 : yy0 > 52 ? 1 : yy0 > 21 ? 2 : x > 46 ? 4 : 3; }
    gapOut(m, 'back', 'dryback', 32, 5, { to: 'realm' }); edges(m); m.start = { x: 32.5, y: h - 3.4 };
    tthing(m, 'dryfall', 'dryfall', DRY.fall[0], DRY.fall[1]); tthing(m, 'fallout', 'fallout', 54, 13); m.t[13 * w + 54] = 11; [-1, 1].forEach(function (d) { m.solid[13 * w + 54 + d] = 1; });
    DRYCLUES.forEach(function (q) { var X = q.x, Y = q.y; if (X === undefined) { X = mid[0] - 1; Y = mid[1] - 1; } tthing(m, 'dryclue_' + q.id, 'dryclue', X, Y, { clue: q.id }); if (q.id === 'rings' || q.id === 'wall') [-2, -1, 1, 2].forEach(function (d) { m.solid[Y * w + X + d] = 1; }); });
    DRY.camps.forEach(function (q, n) { tthing(m, 'camp' + n, 'camp', q[0], q[1], { n: n }); });
    (bits & 8 ? [['whisk', 41, 15]] : []).concat([['boat', 13, 82], ['boat2', 52, 81], ['line', 40, 89], ['hut', 9, 58], ['names', 57, 62], ['fish', 26, 71], ['bell', 37, 60]]).forEach(function (q) { tthing(m, 'dry_' + q[0], 'drylook', q[1], q[2], { look: q[0] }); });
    var chest = function (n, X, Y) { tthing(m, 'dchest' + n, 'chest', X, Y, { gold: 14 + Math.floor(r() * 14), extra: r() }); }; [[8, 86], [56, 85], [7, 62], [56, 56]].forEach(function (q, n) { chest(n, q[0], q[1]); }); ends.slice(0, 5).forEach(function (q, n) { chest(4 + n, q[0], q[1]); });
    m.solid[90 * w + 28] = 0; delete m.solid[90 * w + 28]; signBy(m, 'sign_dry', 28, 90, 'THE RIVER ROAD. Boats this way. (Somebody has crossed out “boats”.)');
    // stumps, and boulders the river left behind
    for (i = 0; i < 900; i++) { x = 2 + Math.floor(r() * (w - 4)); y = 3 + Math.floor(r() * (h - 6)); var B = m.b[y * w + x]; if (m.t[y * w + x] !== 10 || B === 2 || B === 4 || i > 420 && B !== 1) continue; if (m.things.some(function (T) { return Math.hypot(T.x - x, T.y - y) < 3.4; }) || Math.hypot(m.start.x - x, m.start.y - y) < 4 || y > 86 && Math.abs(x - 32) < 4 || B === 3 && Math.hypot(31 - x, 12 - y) < 6) continue; var nr = 0; for (j = 0; j < 25; j++) { var k2 = (y + Math.floor(j / 5) - 2) * w + x + j % 5 - 2, t2 = m.t[k2]; if (all[k2] || t2 === 4 && (B !== 1 || Math.abs(Math.floor(j / 5) - 2) < 2 && Math.abs(j % 5 - 2) < 2)) nr++; } if (!nr) m.t[y * w + x] = 4; }
    var fl = flood(m, 32, 92), put = function (id, kind, X, Y, boss) { var best = null; for (var yy = 2; yy < h - 2; yy++) for (var xx = 2; xx < w - 2; xx++) { var d = Math.hypot(xx - X, yy - Y); if (fl[yy * w + xx] && (!best || d < best[0])) best = [d, xx, yy]; } m.foes.push({ id: id, kind: kind, x: best[1] + 0.5, y: best[2] + 0.5, boss: !!boss }); };
    [['pebbleback', 19, 87], ['bottlecray', 12, 88], ['bottlecray', 46, 86], ['pebbleback', 54, 86], ['pebbleback', 36, 75], ['bottlecray', 13, 72], ['driftsnap', 27, 64], ['driftsnap', 40, 63], ['driftsnap', 14, 57], ['tumblethorn', 48, 63], ['driftsnap', 55, 65], ['tumblethorn', at(way[2])[0], at(way[2])[1]], ['tumblethorn', at(way[half + 2])[0], at(way[half + 2])[1]], ['pebbleback', 11, 39], ['tumblethorn', 53, 33], ['bottlecray', 47, 45], ['pebbleback', 17, 27]].forEach(function (q, n) { put('dry' + n, q[0], q[1], q[2]); }); put('dryboss', 'mudwhisker', 31, 11, true);
    if (bits & 8) SPOTS.map(function (q, n) { return ['spot' + n, 'plantspot', q, n]; }).concat([['oddspot', 'oddspot', ODD.at, 0], ['lid', 'lid', ROTG.lid, 0]]).forEach(function (z) { tthing(m, z[0], z[1], z[2].x, z[2].y, { n: z[3] }); delete m.solid[z[2].y * w + z[2].x]; });   // where the new trees go (1.96). He can walk right over them
    if (bits & 16) {   // the circle has grown (2.3): the oak, and a sign by the stairs. Two old stumps are part of its roots now
      [[RING.oak[0], RING.oak[1]], [50, 62]].forEach(function (q) { m.t[q[1] * w + q[0]] = 10; }); tthing(m, 'ringoak', 'drylook', RING.oak[0], RING.oak[1], { look: 'ringoak' }); [-1, 1].forEach(function (d) { m.solid[RING.oak[1] * w + RING.oak[0] + d] = 1; }); signBy(m, 'sign_ring', RING.sign[0], RING.sign[1], 'WELCOME. Mind the step. Please bring leaves.');
    }
    m.land = 'desert'; return m;
  }
  // ---- part 2 (1.94): docs/design-camp.md, section 100. The wall is a gate. The dwarves built it to share the river, and then they all fell asleep, and
  // nobody oiled the chain. It lasted nine hundred years. Clues by the lake, then the King, then three parts from the New River, and then how to share
  var LAKECLUES = [
    { id: 'fish', name: 'A very small fish', near: [108, 74], ask: 'A tiny catfish looks up out of the lake. It has very long whiskers. It’s the same kind of fish as Old Mudwhisker, only small enough to fit in a teacup. How can the same kind of fish live in both places?', opts: ['They both walked here', 'The two waters used to be joined', 'All fish look the same'], a: 1, again: 'A fish can’t cross dry land. So how would it get from one to the other?', fact: 'When the same kind of fish lives in two waters, it’s a good clue that they used to be one. This lake and the elves’ river come from the same place.' },
    { id: 'steps', name: 'Steps into the lake', near: [101, 88], ask: 'Stone steps go down to the lake. And then they keep going, down under the water, with a handrail and a lamp post. What happened here?', opts: ['The lake got deeper, after the steps were built', 'Dwarves like to swim in the dark', 'The steps floated here'], a: 0, again: 'Would you put a lamp post at the bottom of a lake?', fact: 'Nobody builds steps under water. The lake came up. There’s more water going into it than there used to be. A lot more.' },
    { id: 'plan', name: 'A plan, carved in stone', near: [112, 71], ask: 'There’s a picture of a river that splits in two. One half goes to a hammer. The other half goes to a tree. It says: “HALF FOR US. HALF FOR WHOEVER IS DOWNSTREAM.” What did the dwarves mean to do?', opts: ['Keep all of the water', 'Share it', 'Get rid of the river'], a: 1, again: 'Look at both of the halves. Who gets one?', fact: 'They meant to share it! So it isn’t a wall behind the waterfall. It’s a gate. And something has shut it. Under the picture, somebody has scratched: “REMEMBER TO OIL THE CHAIN.”' }];
  var GATEPARTS = ['the big wheel', 'the new chain', 'the oil can'], FLOW = { all: 12, dwarves: 5, elves: 7 }, NEWR = { w: 72, h: 46, gate: [12, 20], mica: [16.6, 23.4] };
  var LOWASK = { ask: 'One more thing. In a dry summer, only 6 buckets come down the river, and not 12. What should the gate do then?', opts: ['Give the dwarves their 5 first. The elves get what’s left', 'Shut, until it rains', 'Split it the same way as always: 7 parts for the elves, and 5 for the dwarves'], a: 2, again: ['Then the elves get 1 bucket. That’s how it all started.', 'Then nobody gets any. The forges go out, and the spring goes dry.'], fact: 'Then a dry summer is a little bit hard for everybody, and not impossible for anybody.' };
  function lakeLeft(R) { return LAKECLUES.filter(function (q) { return !R.elf.dry.lake[q.id]; }).length; }
  function partCount(R) { var D = R.elf.dry; return [0, 1, 2].filter(function (n) { return D.part[n]; }).length; }
  function newRiverMap() {   // always the same: the dwarves' canal, straight as a ruler, from the old river to the lake, with old workings on both sides
    var w = NEWR.w, h = NEWR.h, m = newMap('newriver', w, h, 12), r = seeded(4410), x, y, i, keep = function (t) { return t === 14; };
    var oval = function (cx, cy, rx, ry) { for (y = 2; y < h - 2; y++) for (x = 2; x < w - 2; x++) { var a = Math.atan2(y - cy, x - cx), k = 1 + Math.sin(a * 5 + cx) * 0.07 + Math.sin(a * 9 + cy) * 0.04; if (Math.pow((x - cx) / rx, 2) + Math.pow((y - cy) / ry, 2) < k * k) m.t[y * w + x] = 10; } };
    oval(16, 25, 8, 5); oval(30, 37, 9, 5); oval(52, 36, 8, 5); oval(46, 9, 11, 5); oval(24, 10, 5, 4); trect(m, 12, 21, 58, 4, 10); [[[20, 28], [26, 34]], [[38, 36], [46, 36]], [[40, 24], [42, 34]], [[56, 24], [54, 33]], [[64, 24], [64, 45]], [[30, 11], [38, 9]], [[45, 14], [45, 17]]].forEach(function (L) { tline(m, L[0], L[1], 1, 10); });
    for (i = 0; i < 60; i++) { x = 4 + Math.floor(r() * (w - 10)); y = 25 + Math.floor(r() * 16); if (m.t[y * w + x] === 10) for (var j = 0; j < 4; j++) m.t[(y + (j >> 1)) * w + x + j % 2] = 10; }
    trect(m, 15, 2, 3, 16, 14); trect(m, 14, 17, 56, 4, 14); trect(m, 44, 17, 3, 4, 6); trect(m, 10, 17, 4, 4, 11);   // the old river comes down from the north, and there's one bridge
    gapOut(m, 'back', 'newback', 64, 5); edges(m); m.start = { x: 64.5, y: h - 3.4 };
    tthing(m, 'sluice', 'sluice', NEWR.gate[0], NEWR.gate[1]); [[46, 6], [28, 39], [53, 39]].forEach(function (q, n) { tthing(m, 'part' + n, 'gpart', q[0], q[1], { n: n }); });
    [[24, 8], [36, 39], [47, 38]].forEach(function (q, n) { tthing(m, 'nchest' + n, 'chest', q[0], q[1], { gold: 30 + n * 8, extra: 0.3 }); }); signBy(m, 'sign_new', 61, 24, 'THE NEW RIVER. West: the gate. Lost something? Try the workings. Everybody else has.');
    var fl = flood(m, 64, 42); [['bottlecray', 50, 22], ['driftsnap', 37, 23], ['pebbleback', 32, 35], ['bottlecray', 40, 10], ['pebbleback', 49, 9], ['bottlecray', 50, 34], ['tumblethorn', 64, 33], ['bottlecray', 22, 36]].forEach(function (q, n) { var b = null; for (y = 2; y < h - 2; y++) for (x = 2; x < w - 2; x++) { var d = Math.hypot(x - q[1], y - q[2]); if (fl[y * w + x] && (!b || d < b[0])) b = [d, x, y]; } m.foes.push({ id: 'new' + n, kind: q[0], x: b[1] + 0.5, y: b[2] + 0.5 }); });
    m.land = 'mountains'; return m;
  }
  function atLake(s, id) { var T = s.realm && s.realm.map === 'underpeak' && thing(s, 'lake_' + id); return T && Math.hypot(T.x + 0.5 - s.realm.x, T.y + 0.5 - s.realm.y) <= 5; }
  function xpUp(s, n, r) { var F = s.fantasy, lv = level(s); F.xp = Math.min(1e6, F.xp + n); if (level(s) > lv) { s.cave.hp = maxHp(s); r.level = level(s); } return r; }
  A.lakeLook = function (s, id, pick) {
    var R = s.realm, q = LAKECLUES.filter(function (z) { return z.id === id; })[0], r; if (!q || !R || s.place !== 'village' || R.foe || !atLake(s, id)) return no('There’s nothing like that here.'); if (!R.elf.dry.end) return no('Just the lake.'); if (R.elf.dry.lake[id]) return no('Kreos has worked that one out.');
    r = ok(''); r.right = pick === q.a; r.msg = r.right ? q.fact : q.again; if (!r.right) return r; R.elf.dry.lake[id] = s.day; r.left = lakeLeft(R); return xpUp(s, 10, r);
  };
  function kingReady(s) { var R = s.realm, D = R && R.elf.dry; return !!(R && R.map === 'underpeak' && R.dwarf.throne && D.end && !lakeLeft(R) && !D.told); }
  A.dryTell = function (s) { if (!kingReady(s)) return no('Not yet.'); s.realm.elf.dry.told = s.day; log(s, 'In a dream, Kreos told the King under the Mountain about the elves. The wall is a gate, and it’s been stuck shut for a hundred years.'); return ok('The King has opened the way to the New River, beside the lake.'); };
  function atSluice(s) { var R = s.realm; return R && s.place === 'village' && R.map === 'newriver' && !R.foe && Math.hypot(NEWR.gate[0] + 0.5 - R.x, NEWR.gate[1] + 0.5 - R.y) <= 7; }
  A.dryFlow = function (s, n) {   // n: how many of the twelve buckets go to the elves
    var D = atSluice(s) && dryOf(s), r; if (!D || partCount(s.realm) < 3 || D.split) return no('Not now.'); n = Math.floor(Number(n)); if (!(n >= 0 && n <= FLOW.all)) return no('Not that many.');
    r = ok(''); r.right = n === FLOW.elves; if (r.right) { D.split = s.day; r.msg = 'Seven for the elves, and five for the dwarves. Everybody has enough, and there isn’t a drop left over.'; } else if (n < FLOW.elves) { var e = FLOW.elves - n; r.msg = 'The water went down the riverbed, and stopped in the canyon. The elves need ' + e + ' more.'; } else { var w = n - FLOW.elves; r.msg = 'The forges went “psssh,” and the fires went out. The dwarves need ' + w + ' more.'; } return r;
  };
  A.dryLow = function (s, pick) {
    var D = atSluice(s) && dryOf(s), r; if (!D || !D.split || D.water) return no('Not now.'); r = ok(''); r.right = pick === LOWASK.a; r.msg = r.right ? LOWASK.fact : LOWASK.again[pick] || LOWASK.again[0]; if (!r.right) return r;
    D.water = s.day; s.fantasy.coins += 80; log(s, 'In a dream, Kreos and Mica mended the gate, and the elves’ river ran again.'); return xpUp(s, 60, r);
  };
  A.dryHome = function (s) { var R = s.realm, D = R && R.elf.dry; if (!D || s.place !== 'village' || R.map !== 'elftown' || !D.water || D.home) return no('Not now.'); D.home = s.day; s.fantasy.coins += 60; log(s, 'In a dream, Kreos walked home beside the river, and the elves’ spring was full.'); return xpUp(s, 40, ok('')); };
  function dryEnter(s, p) { var D = s.realm.elf.dry, f = !D.in; D.in = D.in || s.day; toPlace(s, 'dryriver', p || mapOf(s.realm, 'dryriver').start); if (f) log(s, 'In a dream, Kreos set out along the old riverbed, to find out where the elves’ water went.'); return f; }
  A.dryLook = function (s, id, pick) {   // the same way as the clues in the elf town. The ones about the way uncover the next stretch of the bed
    var R = s.realm, D = dryOf(s), q = DRYCLUES.filter(function (z) { return z.id === id; })[0], T = q && R && s.place === 'village' && R.map === 'dryriver' && !R.foe && thing(s, 'dryclue_' + id), r, F = s.fantasy, lv; if (!T || Math.hypot(T.x + 0.5 - R.x, T.y + 0.5 - R.y) > 5) return no('There’s nothing like that here.'); if (D.clue[id]) return no('Kreos has worked that one out.');
    r = ok(''); r.right = pick === q.a; r.msg = r.right ? q.fact : q.again; if (!r.right) return r; D.clue[id] = s.day; r.way = !!q.way; r.n = dryCount(s); lv = level(s); F.xp = Math.min(1e6, F.xp + (id === 'wall' ? 40 : 10));
    if (id === 'wall') { D.end = s.day; F.coins += 40; r.end = true; log(s, 'In a dream, Kreos followed the dry river all the way up, and found a wall. Somebody built it. The river is behind it.'); } if (level(s) > lv) { s.cave.hp = maxHp(s); r.level = level(s); } return r;
  };
  function elfEnter(s, p) { var E = s.realm.elf, f = !E.town; E.town = E.town || s.day; toPlace(s, 'elftown', p || realmMap(0, 'elftown').start); if (f) log(s, 'In a dream, Kreos came to the elves’ town, high in the trees. Everybody there was arguing.'); return f; }
  // ---- a lantern for every name (1.95): docs/design-camp.md, section 101. The elves stop carving, and hang the names up instead ----
  // Science: rot gets in through broken bark, a tight wire strangles a trunk as it gets thicker, and a tree gets taller only at its tips, so a branch stays at the height where it started
  var LAMPASKS = [
    { q: 'Toeval has a name to hang on a tree, and doesn’t want to hurt it. What’s the best way?', opts: ['One small nail in the trunk', 'A loose loop over a branch', 'A wire, wrapped tight around the trunk'], a: 1, again: ['It’s only a small hole. But it goes right through the bark. What did Kreos find out about holes in bark?', '', 'A trunk gets thicker every year. A tight wire doesn’t. What happens then?'], fact: 'Nothing goes through the bark, and nothing squeezes. Somebody should still check the loop every spring, because branches get thicker, too.' },
    { q: 'Toeval hangs a lantern just as high as Kreos’s nose. In ten years, the tree will be much taller. How high up will the lantern be?', opts: ['Way up high, out of reach', 'Lying on the ground', 'Still as high as Kreos’s nose'], a: 2, again: ['Does the whole trunk stretch, like taffy? Or does a tree only get taller at its very tips?', 'The branch won’t go anywhere. Where does a tree do its growing?', ''], fact: 'A tree gets taller at its tips, and the trunk only gets thicker. A branch stays at the height where it started. So the elves will always be able to reach the names.' }];
  var NAMETREES = [
    { id: 'carved1', map: 'elfwood', name: 'Old Standstill', say: 'It taught the elves how to stand still. Some of them are still learning.' },
    { id: 'carved0', map: 'elfwood', name: 'The Umbrella', say: 'Everybody in town has stood under it in the rain. Nobody has ever said thank you. Now it says it all night.' },
    { id: 'carved2', map: 'elfwood', name: 'Long Story', say: 'The poem on this one was so long that nobody ever got to the end. The lantern only says the last line: “And we like you.”' },
    { id: 'elfclue_names', map: 'elftown', name: 'Everybody', say: 'It has hundreds of names cut into it already. This is the last one it will ever need, and it didn’t hurt a bit.' },
    { id: 'elfclue_beetle', map: 'elftown', name: 'Gerald’s House', say: 'Kewer picked the name. Gerald has moved out, but Gerald still visits.' },
    { id: 'elfclue_better', map: 'elftown', name: 'Little Comeback', say: 'It closed up its one old cut all by itself. Kreos hung this one extra carefully.' },
    { id: 'sicktree', map: 'elfwood', name: 'First', say: 'The oldest tree in the wood. Every other tree here grew up in its shade.' }];
  var CAPS = [[100, 72], [106, 84], [112, 70], [114, 94], [126, 72], [130, 88], [122, 96]];
  function capCount(R) { return CAPS.filter(function (q, n) { return R.elf.lamp.cap[n]; }).length; }
  function hungCount(R) { return NAMETREES.filter(function (q) { return R.elf.lamp.hung[q.id]; }).length; }
  function nameTree(R, id) { return NAMETREES.filter(function (q) { return q.id === id && q.map === R.map; })[0] || null; }
  function inDream(s, map) { var R = s.realm; return !!(R && s.place === 'village' && R.map === map && !R.foe); }
  A.lampThink = function (s, pick) {   // with Toeval, by the stump
    var R = s.realm, P = R && R.elf.lamp, t = ELVES[3], q, r; if (!inDream(s, 'elftown') || !R.elf.dry.home || Math.hypot(t.x - R.x, t.y - R.y) > 6) return no('Not now.'); q = LAMPASKS[P.think]; if (!q) return no('Toeval knows what to do now.');
    r = ok(''); r.right = pick === q.a; r.msg = r.right ? q.fact : q.again[pick] || q.again[0]; if (!r.right) return r; P.think++; r.done = P.think === LAMPASKS.length; if (r.done) log(s, 'In a dream, Kreos and Toeval worked out how to hang a name on a tree without hurting it.'); return xpUp(s, 10, r);
  };
  function lampKing(s) { var R = s.realm, P = R && R.elf.lamp; return !!(inDream(s, 'underpeak') && R.dwarf.throne && P.think === LAMPASKS.length && !P.king); }
  A.lampAsk = function (s) { if (!lampKing(s)) return no('Not yet.'); s.realm.elf.lamp.king = s.day; log(s, 'In a dream, the King under the Mountain promised the elves a lantern for every name.'); return ok('Pick seven glowcaps, around the Glowcap Lake.'); };
  A.lampMake = function (s) {   // Mica, at the bench by the lake
    var R = s.realm, P = R && R.elf.lamp, b = R && R.map === 'underpeak' && mapOf(R, 'underpeak').bench; if (!b || !inDream(s, 'underpeak') || !P.king || P.made || Math.hypot(b[0] - R.x, b[1] - R.y) > 6) return no('Not now.'); if (capCount(R) < CAPS.length) return no('Mica needs ' + (CAPS.length - capCount(R)) + ' more glowcaps.');
    P.made = s.day; return ok('Seven lanterns!');
  };
  A.lampHang = function (s, id) {
    var R = s.realm, P = R && R.elf.lamp, q = R && nameTree(R, id), T = q && thing(s, id), r, F = s.fantasy; if (!q || !T || !inDream(s, q.map) || Math.hypot(T.x + 0.5 - R.x, T.y + 0.5 - R.y) > 5) return no('There’s nothing like that here.'); if (!P.made) return no('Kreos hasn’t got a lantern.'); if (P.hung[id]) return no('It already has one.');
    if (id === 'sicktree' && hungCount(R) < NAMETREES.length - 1) return no('Toeval asked for the biggest tree to be the very last one.'); P.hung[id] = s.day; r = ok(q.say); r.name = q.name; r.left = NAMETREES.length - hungCount(R); if (r.left) return xpUp(s, 5, r);
    P.lit = s.day; F.coins += 80; log(s, 'In a dream, Kreos hung a lantern on every tree with a name, and the lights came back to the Lantern Wood.'); return xpUp(s, 60, r);
  };
  // ---- new trees (1.96): docs/design-camp.md, section 102. The third place to break the circle. Nine trees came down, so nine go in: three kinds, each where it likes to be ----
  // Science: mixed plantings aren't lost to one pest, a cut willow stick roots in wet ground, birches are pioneers on open, poor soil, oaks want deep soil that isn't soggy, and a good acorn sinks in water
  var GROWASK = { q: 'Nine trees came down, so Grens wants to plant nine new ones. Which nine?', opts: ['Nine oaks, because oaks are the strongest', 'Three different kinds, each in a place that it likes', 'The nine biggest trees they can dig up'], a: 1, again: ['And if a beetle comes along that only eats oaks? How many trees would be left?', '', 'Most of a big tree’s roots would stay behind in the ground. And then there’d be a hole where it used to be.'], fact: 'Different trees like different places. And if a beetle or a sickness gets one kind, the other two are still standing.' };
  var TREEKINDS = {
    willow: { name: 'willow', one: 'A willow stick', from: 'elfclue_water', map: 'elftown', where: 'by the spring, in the elf town', got: 'The wind has brought down three long willow sticks, by the spring. Push a fresh one into wet mud, and it grows roots. Really! It doesn’t even need a seed.' },
    birch: { name: 'birch', one: 'Birch seeds', from: 'elfclue_better', map: 'elftown', where: 'under Little Comeback, in the elf town', got: 'Little Comeback is a birch. Kreos gave a branch a very small shake, and seeds came down like confetti. They’re so light that the wind can carry them for miles.' },
    oak: { name: 'oak', one: 'An acorn', from: 'carved1', map: 'elfwood', where: 'under Old Standstill, in the Lantern Wood', got: 'Old Standstill is an oak. Kreos dropped some acorns in a puddle. The bad ones floated. The three good ones sank.' } };
  var KIND_ORDER = ['willow', 'birch', 'oak'];
  var SPOTS = [
    { x: 38, y: 61, kind: 'willow', say: 'Right at the water’s edge. Squelch. The bank is crumbling a bit, and it needs something to hold it together.' },
    { x: 29, y: 76, kind: 'willow', say: 'A low, narrow bank. When the river runs high, this spot will be underwater for a day or two.' },
    { x: 11, y: 84, kind: 'willow', say: 'Soft black mud, beside the river. It’s so wet that Kreos’s footprint filled up with water.' },
    { x: 24, y: 60, kind: 'birch', say: 'Wide open, in the full sun. The soil is thin and poor. There’s no shade at all, only old stumps.' },
    { x: 39, y: 72, kind: 'birch', say: 'Bare, sandy ground, a long way from the water. Nothing else is growing here. Whatever goes here will have to go first.' },
    { x: 13, y: 74, kind: 'birch', say: 'A bright, windy gap, with thin, stony soil.' },
    { x: 14, y: 56, kind: 'oak', say: 'A little rise. The soil is deep and brown, and it isn’t soggy. There’s room here for something ENORMOUS.' },
    { x: 54, y: 80, kind: 'oak', say: 'Deep soil, up out of the wet, with lots of space on every side. This is a spot for something that’s going to stay for hundreds of years.' },
    { x: 41, y: 87, kind: 'oak', say: 'Higher than the bank, so it never floods, and the soil goes down and down. It would be a lovely place to sit, if there were any shade.' }];
  var SPOTNO = {   // the kind of tree it's a good spot for, and then the wrong kind that he picked
    willow: { birch: 'Birch seeds are tiny. In mud like this, they’d wash away or rot. Birches like it bright, and not so wet.', oak: 'An acorn would rot in mud this wet. Which one likes to have wet feet?' },
    birch: { willow: 'Willows are always thirsty. Up here, a willow stick would dry out by lunchtime.', oak: 'An oak wants deep soil, and this is thin. Something tougher has to go first.' },
    oak: { willow: 'It’s too dry for a willow up here. Willows want to be right beside the water.', birch: 'A birch might grow here. But this is the best soil in the valley, with room for a giant. Which tree needs all of that?' } };
  var ODD = { x: 52, y: 60, r: 5.2, at: { x: 52, y: 66 } };   // the one place that won't
  var ODDASKS = [
    { q: 'Everywhere else, the valley is turning green. But here the grass just stops, in a line so round that it could have been drawn with a string. Kreos has two good acorns left. What’s a fair test?', opts: ['Plant both inside the circle, to be sure', 'Plant one inside, and give it lots of extra water', 'Plant one inside and one outside, and treat them just the same'], a: 2, again: ['And if neither one grows? They might both just be slow. There’d be nothing to compare them with.', 'If it’s different, was it the circle that did it, or all that extra water? There’d be no way to tell.', ''], fact: 'Now only ONE thing is different. If one grows and the other doesn’t, Kreos will know why. All he has to do is wait. Come back in another dream.' },
    { q: 'The acorn outside the circle is already up to Kreos’s knee. (Things grow fast in a dream.) The one inside hasn’t rotted, or dried out, or been eaten. It’s exactly the same as it was. What does that tell Kreos?', opts: ['It was a bad acorn', 'It’s something about this place', 'It wasn’t given enough water'], a: 1, again: ['They came from the same tree, and they both sank in the puddle. What was different about them?', '', 'They both got the same amount. That’s what made it a fair test. So what was different?'], fact: 'Same acorns, same water, same sun. The only thing that’s different is the place. Something is wrong with the ground in the circle.' }];
  function growOf(s) { return s.realm && s.realm.elf.grow; }
  function spotCount(R) { return SPOTS.filter(function (q, n) { return R.elf.grow.spot[n]; }).length; }
  function seedCount(R) { return KIND_ORDER.filter(function (k) { return R.elf.grow.seed[k]; }).length; }
  function growStage(s) { var G = growOf(s); return !G || !G.done ? 0 : s.day >= G.done + 3 ? 3 : s.day > G.done ? 2 : 1; }   // how green the valley is: grass, then flowers and saplings, then young trees
  function inOdd(x, y) { return Math.hypot(x - ODD.x - 0.5, y - ODD.y - 0.5) < ODD.r; }
  function spotHere(s, id, n) { var R = s.realm, T = inDream(s, 'dryriver') && thing(s, id); return !!T && Math.hypot(T.x + 0.5 - R.x, T.y + 0.5 - R.y) <= 5; }
  A.growAsk = function (s, pick) {   // with Grens, by the bench
    var R = s.realm, G = growOf(s), g = ELVES[2], r; if (!inDream(s, 'elftown') || !R.elf.lamp.lit || G.ask || Math.hypot(g.x - R.x, g.y - R.y) > 6) return no('Not now.'); r = ok(''); r.right = pick === GROWASK.a; r.msg = r.right ? GROWASK.fact : GROWASK.again[pick] || GROWASK.again[0]; if (!r.right) return r; G.ask = s.day; return xpUp(s, 10, r);
  };
  A.growSeed = function (s, k) {
    var R = s.realm, G = growOf(s), K = TREEKINDS.hasOwnProperty(k) && TREEKINDS[k], T; if (!K || !inDream(s, K.map) || !G.ask) return no('Not now.'); if (G.seed[k]) return no('Kreos has plenty of those.'); T = thing(s, K.from); if (!T || Math.hypot(T.x + 0.5 - R.x, T.y + 0.5 - R.y) > 5) return no('That’s too far away.');
    G.seed[k] = s.day; var r = ok(K.got); r.left = KIND_ORDER.length - seedCount(R); return r;
  };
  A.growPlant = function (s, n, k) {
    var R = s.realm, G = growOf(s), q = SPOTS[n], r; if (!q || !spotHere(s, 'spot' + n)) return no('There’s nowhere to plant here.'); if (!G.ask || seedCount(R) < KIND_ORDER.length) return no('Kreos hasn’t got everything yet.'); if (G.spot[n]) return no('Something is growing here already.'); if (!TREEKINDS.hasOwnProperty(k)) return no('That won’t grow.');
    r = ok(''); r.right = k === q.kind; if (!r.right) { r.msg = SPOTNO[q.kind][k]; return r; } G.spot[n] = s.day; r.left = SPOTS.length - spotCount(R); if (r.left) return xpUp(s, 5, r);
    G.done = s.day; s.fantasy.coins += 60; log(s, 'In a dream, Kreos planted nine trees in the valley, and it began to turn green.'); return xpUp(s, 40, r);
  };
  A.oddLook = function (s, pick) {   // the circle: a fair test, a night's wait, and what it means. Why it's like that comes later
    var R = s.realm, G = growOf(s), n, q, r; if (!spotHere(s, 'oddspot') || !G.done || G.odd) return no('Not now.'); n = G.test ? 1 : 0; if (n && s.day <= G.test) return no('Too soon to tell. Come back in another dream.'); q = ODDASKS[n]; r = ok(''); r.right = pick === q.a; r.msg = r.right ? q.fact : q.again[pick] || q.again[0]; if (!r.right) return r;
    if (!n) { G.test = s.day; return xpUp(s, 10, r); } G.odd = s.day; r.done = true; log(s, 'In a dream, Kreos found out that one place in the valley won’t grow. It isn’t sick, and it isn’t dry. It’s the place.'); return xpUp(s, 30, r);
  };
  // ---- the Rotten Realm, part 1 (1.97): docs/design-camp.md, section 103. Long ago the elves were so scared of rot that they shut it in under a lid, and then they forgot ----
  // Science: rot turns fallen leaves and logs back into soil. Where the living things that do it can't work, the leaves pile up. Healthy bark keeps rot out of a living tree
  var OLDWORDS = [
    { line: 'WE SHUT THE ___ UNDER HERE.', word: 'ROT', opts: ['LOG', 'ROT', 'FOX'], a: 1, again: ['Look at the first letter. Is it the same as the one in OLD, or the one in FIRST?', '', 'The middle letter is right. What about the last one? Look for it at the end of FIRST.'] },
    { line: 'NOW NOTHING CAN ___, EITHER.', word: 'GROW', opts: ['GLOW', 'WORK', 'GROW'], a: 2, again: ['So close! Look at the second letter again. Which name on the lanterns has it?', 'It has some of the same letters. But what does it START with?', ''] }];
  var LIDASKS = [
    { who: 'Kewer', q: '“If we let the rot out, it’ll eat all of our trees!” said Kewer. “Won’t it?” What did Kreos find out about rot?', opts: ['It eats every tree that it touches', 'It’s only a problem if it rains', 'It gets into living trees through cuts, when they’re already weak'], a: 2, again: ['What about Little Comeback? It had rot in it, once. What stopped it?', 'It was dry when the trees got sick. Think about HOW the rot got in.', ''], fact: 'Nobody’s cutting them any more, and they’ve had plenty to drink. Good, whole bark keeps rot out.' },
    { who: 'Dou', q: '“Then what’s it FOR?” said Dou. When a leaf falls on good ground, what does the rot do with it?', opts: ['It turns the leaf back into soil, and the next tree uses it', 'It hides the leaf, so that nobody trips on it', 'Nothing. The leaf just stays there'], a: 0, again: ['', 'Go back to where the nine trees came down. What were those old trunks turning into?', 'If every leaf that ever fell was still there, how deep would they be by now?'], fact: 'A tree is made out of the leaves and logs that came before it. Rot is how the forest hands them on.' },
    { who: 'Grens', q: '“So what happened to my circle?” said Grens. Put it in order.', opts: ['Nothing grows there, so it turned gray, so the rot went away', 'Nothing rots there, so no new soil gets made, so nothing can grow', 'It’s gray, so it’s cold, so the acorns are asleep'], a: 1, again: ['Being gray didn’t cause it. What did the old elves take away FIRST?', '', 'It isn’t any colder in there. What did the old elves take away?'], fact: 'It can happen in the waking world, too. Wherever the tiny things that rot leaves can’t do their work, the leaves just pile up, year after year.' }];
  var ROTG = { w: 40, h: 32, lid: { x: 52, y: 61 }, humus: [22, 15.2], crumb: [13.4, 19.2], shelfie: [28.6, 20.4] };
  function rotOf(s) { return s.realm && s.realm.elf.rot; }
  function rotGateMap() {   // the top of the heap: one big, dark, friendly cave, with the stairs up, and a way down that isn't open yet
    var w = ROTG.w, h = ROTG.h, m = newMap('rotgate', w, h, 12), x, y, oval = function (cx, cy, rx, ry) { for (y = 2; y < h - 2; y++) for (x = 2; x < w - 2; x++) { var a = Math.atan2(y - cy, x - cx), k = 1 + Math.sin(a * 5 + cx) * 0.07 + Math.sin(a * 9 + cy) * 0.05; if (Math.pow((x - cx) / rx, 2) + Math.pow((y - cy) / ry, 2) < k * k) m.t[y * w + x] = 10; } };
    oval(20, 17, 11, 6.5); oval(9, 12, 5, 4); oval(32, 12, 5, 4.4); oval(20, 25, 4, 4); oval(20, 9, 4, 3.4); [[[20, 28], [20, 9]], [[20, 17], [9, 12]], [[20, 17], [32, 12]]].forEach(function (L) { tline(m, L[0], L[1], 1, 10); });
    gapOut(m, 'rotup', 'rotup', 20, 5, { to: 'dryriver' }); edges(m); m.start = { x: 20.5, y: 26.6 }; tthing(m, 'rotdown', 'rotdown', 20, 5); m.t[5 * w + 20] = 11; [-1, 1].forEach(function (d) { m.solid[5 * w + 20 + d] = 1; });
    [['leafheap', 8, 11], ['threads', 32, 10], ['bigcap', 27, 14]].forEach(function (q) { tthing(m, 'rl_' + q[0], 'rotlook', q[1], q[2], { look: q[0] }); [-1, 1].forEach(function (d) { m.solid[q[2] * w + q[1] + d] = 1; }); }); tthing(m, 'rchest0', 'chest', 6, 13, { gold: 45, extra: 0.4 }); tthing(m, 'rcamp', 'camp', 18, 23, { n: 0 }); RDEEP.reeds.forEach(function (q, n) { tthing(m, 'reed' + n, 'reed', q[0], q[1], { n: n }); });
    m.land = 'forest'; return m;
  }
  A.rotRub = function (s) {   // the old writing, on the stump at the edge of the circle
    var R = s.realm, O = rotOf(s), T; if (!inDream(s, 'dryriver') || !R.elf.grow.odd) return no('Not now.'); T = thing(s, 'dry_names'); if (!T || Math.hypot(T.x + 0.5 - R.x, T.y + 0.5 - R.y) > 5) return no('That’s too far away.'); if (O.rub) return no('Kreos has a copy of it already.'); O.rub = s.day; return xpUp(s, 5, ok('')); };
  A.rotRead = function (s, pick) {   // with Toeval, by the stump in town
    var R = s.realm, O = rotOf(s), t = ELVES[3], q, r; if (!inDream(s, 'elftown') || !O.rub || Math.hypot(t.x - R.x, t.y - R.y) > 6) return no('Not now.'); q = OLDWORDS[O.read]; if (!q) return no('Toeval has read all of it.'); r = ok(''); r.right = pick === q.a; r.msg = r.right ? q.word : q.again[pick] || q.again[0]; if (!r.right) return r;
    O.read++; r.done = O.read === OLDWORDS.length; if (r.done) log(s, 'In a dream, Kreos and Toeval read the old writing. The elves made the gray circle themselves, long ago.'); return xpUp(s, 10, r);
  };
  A.rotAgree = function (s, pick) {   // the meeting: everybody has to say yes
    var R = s.realm, O = rotOf(s), q, r; if (!inDream(s, 'elftown') || O.read < OLDWORDS.length || Math.hypot(TOWNE.moot[0] + 0.5 - R.x, TOWNE.moot[1] + 0.5 - R.y) > 6) return no('Not now.'); q = LIDASKS[O.agree]; if (!q) return no('Everybody has said yes.'); r = ok(''); r.right = pick === q.a; r.msg = r.right ? q.fact : q.again[pick] || q.again[0]; if (!r.right) return r;
    O.agree++; r.done = O.agree === LIDASKS.length; if (r.done) { O.yes = s.day; log(s, 'In a dream, all the elves agreed on something. They’re going to open the lid.'); } return xpUp(s, 10, r);
  };
  A.lidOpen = function (s) {
    var R = s.realm, O = rotOf(s), T; if (!inDream(s, 'dryriver') || !O.yes) return no('Gray dust. Nothing grows here.'); T = thing(s, 'lid'); if (!T || Math.hypot(T.x + 0.5 - R.x, T.y + 0.5 - R.y) > 5) return no('That’s too far away.'); if (O.open) return no('It’s open.');
    O.open = s.day; s.fantasy.coins += 50; log(s, 'In a dream, the lid came open, and the Rotten Realm took its first breath in a very long time.'); return xpUp(s, 40, ok('')); };
  A.humusTalk = function (s) { var R = s.realm, O = rotOf(s), r; if (!inDream(s, 'rotgate') || Math.hypot(ROTG.humus[0] - R.x, ROTG.humus[1] - R.y) > 6) return no('There’s nobody here.'); r = ok(''); r.first = !O.met; if (r.first) { O.met = s.day; log(s, 'In a dream, Kreos met Old Humus, at the top of the heap.'); return xpUp(s, 20, r); } return r; };
  // ---- the Rotten Realm, part 2 (1.99): past the Stink, and down into the heap. docs/design-camp.md, section 103 ----
  // Science: rot needs air. A heap that's packed tight and soaking runs out of it and goes sour, and big sticks in the middle let air in (University of Connecticut, soil lab). Threads of fungus need damp:
  // some of them glow in rotting wood, and it's mostly the threads, not the mushroom (University of Georgia; the National Science Foundation)
  var STINKASK = { q: 'Two heaps of the very same leaves. The loose one smells like the woods after rain. The other one got wet and squashed flat, and now it’s the Stink. What does the Stink need?', opts: ['More water', 'Air', 'A tight lid'], a: 1, again: ['It’s dripping wet already! What’s in between the leaves of the loose one?', '', 'It’s squashed flat already. A lid would squash it more. What has the loose heap got, that this one hasn’t?'] };
  var DEEPASK = { q: 'These threads should be glowing. The ones beside the drip still are. The dark is the same over there, and so is the wood. What’s different?', opts: ['Those ones get more light', 'Those ones are older', 'Those ones are wet'], a: 2, again: ['It’s just as dark over by the drip. The only light there comes from the threads.', 'They’re all part of one big thing, so they’re all just as old. Look at the ground.', ''] };
  var RDEEP = { w: 64, h: 72, humus: [29.4, 65.6], ring: [32, 9.6], cup: 2, order: ['a', 'b', 'c', 'd', 'e'], knots: { a: [38, 62], b: [6, 44], c: [58, 43], d: [8, 21], e: [56, 22] }, drips: [[25, 63], [27, 46]], cracks: [54, 31, 17], reeds: [[6, 10], [34, 14], [15, 20]],
    crews: { chewers: [21, 7], threads: [28, 4], diggers: [36, 4], tiny: [43, 7] },
    // the threads, from knot to knot. on: which knots have to be awake
    lines: [{ on: 'a', p: [[25, 63], [31, 65], [38, 62], [33, 59], [32, 53], [32, 47]] }, { on: 'b', p: [[32, 47], [22, 45], [14, 46], [6, 44]] }, { on: 'c', p: [[32, 47], [42, 45], [50, 44], [58, 43]] }, { on: 'bc', p: [[32, 47], [32, 38], [31, 32], [32, 26]] }, { on: 'd', p: [[32, 26], [23, 25], [15, 23], [8, 21]] }, { on: 'e', p: [[32, 26], [41, 25], [49, 24], [56, 22]] }, { on: 'de', p: [[32, 26], [33, 18], [32, 11]] }, { on: 'de', p: [[32, 11], [26, 10], [21, 8]] }, { on: 'de', p: [[32, 11], [29, 7], [28, 5]] }, { on: 'de', p: [[32, 11], [35, 7], [36, 5]] }, { on: 'de', p: [[32, 11], [38, 10], [43, 8]] }] };
  function deepOf(s) { return s.realm && s.realm.elf.rot.deep; }
  function deepBits(R) { var K = R.elf.rot.deep.knot; return (K.a ? 1 : 0) + (K.b && K.c ? 2 : 0) + (K.d && K.e ? 4 : 0); }
  function knotCount(R) { var K = R.elf.rot.deep.knot; return RDEEP.order.filter(function (k) { return K[k]; }).length; }
  function reedCount(R) { return R.elf.rot.reed.filter(Boolean).length; }
  function rotDeepMap(bits) {   // regions (m.b): 0 the bottom of the stairs, 1 the mushroom wood, 2 the long log, 3 the roots, 4 the crossroads. bits: which cracks have a bridge of mushrooms
    var w = RDEEP.w, h = RDEEP.h, m = newMap('rotdeep', w, h, 12), x, y, r = seeded(9143), oval = function (cx, cy, rx, ry) { for (y = 2; y < h - 2; y++) for (x = 2; x < w - 2; x++) { var a = Math.atan2(y - cy, x - cx), k = 1 + Math.sin(a * 5 + cx) * 0.06 + Math.sin(a * 9 + cy) * 0.04; if (Math.pow((x - cx) / rx, 2) + Math.pow((y - cy) / ry, 2) < k * k) m.t[y * w + x] = 10; } };
    oval(32, 64, 10, 5); oval(32, 43, 11, 7.2); oval(8, 45, 5.4, 5); oval(56, 44, 5.4, 5); oval(20, 36, 4, 3); oval(45, 37, 4, 3); oval(32, 25, 9, 4.2); oval(10, 22, 6.6, 5); oval(54, 23, 6.6, 5); oval(32, 9, 14, 5.6);
    [[[32, 61], [32, 48]], [[13, 46], [22, 45]], [[42, 45], [51, 44]], [[22, 38], [25, 40]], [[42, 39], [40, 41]], [[32, 37], [32, 27]], [[16, 23], [24, 25]], [[40, 25], [48, 24]], [[32, 22], [32, 13]]].forEach(function (L) { tline(m, L[0], L[1], 1, 10); });
    for (y = 0; y < h; y++) for (x = 0; x < w; x++) m.b[y * w + x] = y > 56 ? 0 : y > 33 ? x > 12 && x < 22 && y > 42 && y < 49 ? 2 : 1 : y > 18 ? 3 : 4;
    RDEEP.cracks.forEach(function (cy, n) { for (y = cy; y < cy + 3; y++) for (x = 27; x < 38; x++) if (m.t[y * w + x] === 10) m.t[y * w + x] = bits >> n & 1 ? 5 : 14; });
    gapOut(m, 'heapup', 'heapup', 32, 10, { to: 'rotgate' }); edges(m); m.start = { x: 32.5, y: h - 3.4 }; m.land = 'forest';
    var side = function (T, n) { for (var d = 1; d <= n; d++) [-d, d].forEach(function (q) { m.solid[T.y * w + T.x + q] = 1; }); };
    RDEEP.order.forEach(function (k) { side(tthing(m, 'knot_' + k, 'knot', RDEEP.knots[k][0], RDEEP.knots[k][1], { k: k }), 1); }); RDEEP.drips.forEach(function (q, n) { side(tthing(m, 'drip' + n, 'drip', q[0], q[1], { n: n }), 1); });
    Object.keys(RDEEP.crews).forEach(function (k) { var q = RDEEP.crews[k]; side(tthing(m, 'crew_' + k, 'crewdoor', q[0], q[1], { crew: k }), 1); });
    side(tthing(m, 'pitdoor', 'pitdoor', RPIT.door[0], RPIT.door[1]), 1);
    [['grove', 25, 40, 0], ['grove', 39, 40, 1], ['grove', 37, 47, 2], ['grove', 20, 35, 1], ['grove', 27, 24, 0], ['grove', 12, 20, 2], ['grove', 52, 21, 1], ['foxfire', 10, 47], ['puffball', 46, 36], ['oldlog', 53, 46], ['roots', 37, 23]].forEach(function (q, n) { side(tthing(m, 'dl' + n + '_' + q[0], 'rotlook', q[1], q[2], { look: q[0], v: q[3] || 0 }), 1); });
    tthing(m, 'dcamp', 'camp', 35, 66, { n: 0 }); [[18, 36], [47, 38], [4, 47], [60, 45], [6, 24], [58, 25], [40, 8]].forEach(function (q, n) { tthing(m, 'pchest' + n, 'chest', q[0], q[1], { gold: 26 + Math.floor(r() * 20), extra: r() }); });
    [['blupper', 27, 42.5], ['sourpuff', 37.5, 43], ['blupper', 9.5, 43], ['sourpuff', 54.5, 42], ['blupper', 45.5, 39], ['sourpuff', 17.6, 45.4], ['blupper', 35.5, 26.5], ['sourpuff', 29, 27], ['blupper', 11.5, 23.5], ['sourpuff', 8.5, 25], ['blupper', 52.5, 24.8], ['sourpuff', 55.5, 26]].forEach(function (q, n) { m.foes.push({ id: 'stink' + n, kind: q[0], x: q[1], y: q[2] }); });
    signBy(m, 'sign_log', 19, 47, 'THE LONG LOG. Fell down a hundred years ago. Still very busy.'); return m;
  }
  function nearThing(s, map, id, far) { var R = s.realm, T = inDream(s, map) && thing(s, id); return T && Math.hypot(T.x + 0.5 - R.x, T.y + 0.5 - R.y) <= (far || 5) ? T : null; }
  A.stinkAsk = function (s, pick) { var O = rotOf(s), r; if (!O || !O.met || !nearThing(s, 'rotgate', 'rotdown')) return no('Not now.'); if (O.why) return no('Kreos has worked that out.'); r = ok(''); r.right = pick === STINKASK.a; if (!r.right) { r.msg = STINKASK.again[pick] || STINKASK.again[0]; return r; } O.why = s.day; return xpUp(s, 10, r); };
  A.reedGet = function (s, n) { var O = rotOf(s), r; if (!O || !O.why || !nearThing(s, 'rotgate', 'reed' + n, 4)) return no('There’s nothing here.'); if (O.reed[n]) return no('Kreos has that one.'); O.reed[n] = 1; r = ok(''); r.n = reedCount(s.realm); return r; };
  A.stinkAir = function (s) { var O = rotOf(s), r; if (!O || O.air || reedCount(s.realm) < 3 || !nearThing(s, 'rotgate', 'rotdown')) return no('Not yet.'); O.air = s.day; log(s, 'In a dream, Kreos let some air into the Stink, and it turned back into leaves. The way down is open.'); r = ok(''); return xpUp(s, 20, r); };
  A.deepAsk = function (s, pick) { var D = deepOf(s), r; if (!D || !nearThing(s, 'rotdeep', 'knot_a')) return no('Not now.'); if (D.ask) return no('Kreos has worked that out.'); r = ok(''); r.right = pick === DEEPASK.a; if (!r.right) { r.msg = DEEPASK.again[pick] || DEEPASK.again[0]; return r; } D.ask = s.day; return xpUp(s, 10, r); };
  A.dripFill = function (s, n) { var D = deepOf(s); if (!D || !D.ask || !nearThing(s, 'rotdeep', 'drip' + n)) return no('Drip. Drip. Drip.'); if (D.cup >= RDEEP.cup) return no('The acorn cup is full. There’s enough for two knots.'); D.cup = RDEEP.cup; return ok('Kreos filled the acorn cup. There’s enough for two knots.'); };
  A.knotWet = function (s, k) {
    var D = deepOf(s), R = s.realm, r; if (!D || !RDEEP.knots[k] || !nearThing(s, 'rotdeep', 'knot_' + k)) return no('Not now.'); if (D.knot[k]) return no('This one’s wide awake.'); if (!D.ask) return no('It’s fast asleep.'); if (!D.cup) return no('It’s dry as paper. Kreos’s acorn cup is empty.');
    var was = deepBits(R); D.cup--; D.knot[k] = s.day; r = ok(''); r.n = knotCount(R); r.bridge = deepBits(R) !== was; r.all = r.n === RDEEP.order.length; if (r.all) log(s, 'In a dream, Kreos woke up all the threads in the Rotten Realm.'); return xpUp(s, 15, r);
  };
  A.deepEnd = function (s) { var D = deepOf(s), R = s.realm, r; if (!D || !inDream(s, 'rotdeep') || knotCount(R) < 5 || Math.hypot(RDEEP.ring[0] - R.x, RDEEP.ring[1] - R.y) > 6) return no('Not now.'); r = ok(''); r.first = !D.end; if (!r.first) return r; D.end = s.day; s.fantasy.coins += 60; log(s, 'In a dream, Old Humus showed Kreos the crossroads: four doors, and four crews with nothing to do.'); return xpUp(s, 40, r); };
  // ---- the Rotten Realm, part 3 (2.0): the crews. docs/design-camp.md, section 103. The chewers and the diggers ----
  // Science: the small things that rot a log can only work on its outside, so breaking it into smaller bits gives them more to work on (Cornell; University of Illinois Extension).
  // Worm tunnels let air and water down into packed soil, and roots follow them (USDA Natural Resources Conservation Service; Penn State Extension)
  // CHEWS: a slab of log, w squares by h. cuts: how many crunches. goal: how many edge squares there have to be. knots: where two lines cross, and no crunch can go through
  var CHEWS = [{ w: 6, h: 2, cuts: 1, goal: 28, knots: [] }, { w: 6, h: 4, cuts: 3, goal: 56, knots: [] }, { w: 6, h: 4, cuts: 4, goal: 52, knots: [[3, 2]] }];
  // DIGS: packed dirt, seen from the side. o: a stuffy root, l: a leaf to eat, #: a rock. lunch: how many squares the worm can dig before it's too hungry. A leaf is worth 5 more
  var DIGS = [{ lunch: 5, m: ['.......', '.#.....', '..o....', '.......'] }, { lunch: 6, m: ['.......', '.##.#..', '..l.#.o', '.#.....', '.o.#...'] }, { lunch: 7, m: ['........', '.##..#..', 'l.#o.#.l', '..#..#..', '.o..##o.', '........'] }], DIGLEAF = 5;
  var CREWDEN = { chewers: { map: 'chewden', name: 'The Chewers’ Den', w: 28, h: 20, job: [14, 7] }, diggers: { map: 'wormden', name: 'The Diggers’ Den', w: 28, h: 20, job: [14, 7] }, threads: { map: 'threadden', name: 'The Threads’ Den', w: 28, h: 20, job: [14, 7] }, tiny: { map: 'tinyden', name: 'The Tiny Ones’ Den', w: 28, h: 20, job: [14, 7] } };
  function crewDen(map) { return Object.keys(CREWDEN).filter(function (k) { return CREWDEN[k].map === map; })[0]; }
  function chewRun(n, cuts) {   // the pieces after these crunches, and how much edge there is. cuts: [x, y, 'v' or 'h', line]: the piece with its corner at x, y, and the line to split it on. Nothing back: that can't be done
    var L = CHEWS[n], P = [{ x: 0, y: 0, w: L.w, h: L.h }], bad = !Array.isArray(cuts) || cuts.length > L.cuts; if (bad) return null;
    cuts.forEach(function (q) { if (bad) return; var i = -1; P.forEach(function (p, j) { if (p.x === q[0] && p.y === q[1]) i = j; }); var p = P[i], a = q[3], v = q[2] === 'v'; if (!p || a !== Math.floor(a) || (v ? a <= p.x || a >= p.x + p.w : a <= p.y || a >= p.y + p.h) || L.knots.some(function (k) { return v ? k[0] === a && k[1] > p.y && k[1] < p.y + p.h : k[1] === a && k[0] > p.x && k[0] < p.x + p.w; })) { bad = true; return; }
      P.splice(i, 1, v ? { x: p.x, y: p.y, w: a - p.x, h: p.h } : { x: p.x, y: p.y, w: p.w, h: a - p.y }, v ? { x: a, y: p.y, w: p.x + p.w - a, h: p.h } : { x: p.x, y: a, w: p.w, h: p.y + p.h - a }); });
    return bad ? null : { pieces: P, edge: P.reduce(function (s, p) { return s + 2 * (p.w + p.h); }, 0) };
  }
  function digRun(n, path) {   // where the worm has got to. path: every square it went to, in order, [x, y]. y -1 is up in the open air. Nothing back: that can't be done
    var L = DIGS[n], W = L.m[0].length, H = L.m.length, at = [Math.floor(W / 2), -1], dug = {}, e = L.lunch, roots = 0, need = L.m.join('').split('o').length - 1, bad = !Array.isArray(path) || path.length > 400; if (bad) return null;
    path.forEach(function (q) { if (bad) return; var x = q[0], y = q[1], k = x + ',' + y; if (Math.abs(x - at[0]) + Math.abs(y - at[1]) !== 1 || x < 0 || x >= W || y < -1 || y >= H || y >= 0 && L.m[y][x] === '#') { bad = true; return; } if (y >= 0 && !dug[k]) { if (e < 1) { bad = true; return; } e--; dug[k] = 1; if (L.m[y][x] === 'l') e += DIGLEAF; if (L.m[y][x] === 'o') roots++; } at = [x, y]; });
    return bad ? null : { at: at, dug: dug, lunch: e, roots: roots, need: need, done: roots === need };
  }
  function crewsDone(R) { var C = R.elf.rot.crew; return Object.keys(CREWDEN).filter(function (k) { return C[k].done; }).length; }
  function crewDenMap(key) {
    var k = crewDen(key), D = CREWDEN[k], w = D.w, h = D.h, m = newMap(key, w, h, 12), x, y, T; for (y = 2; y < h - 2; y++) for (x = 2; x < w - 2; x++) { var a = Math.atan2(y - 11, x - 14), z = 1 + Math.sin(a * 5 + w) * 0.05; if (Math.pow((x - 14) / 10.4, 2) + Math.pow((y - 11) / 5.4, 2) < z * z) m.t[y * w + x] = 10; }
    gapOut(m, 'denout', 'denout', 14, 10, { to: 'rotdeep' }); edges(m); m.start = { x: 14.5, y: h - 3.4 }; m.land = 'forest'; T = tthing(m, 'bigjob', 'bigjob', D.job[0], D.job[1], { crew: k }); [-3, -2, -1, 1, 2, 3].forEach(function (d) { m.solid[T.y * w + T.x + d] = 1; }); tthing(m, 'nchest', 'chest', 21, 9, { gold: 40, extra: 0.4 }); return m;
  }
  function crewHere(s, k) { var R = s.realm, D = CREWDEN[k]; return D && inDream(s, D.map) && Math.hypot(D.job[0] + 0.5 - R.x, D.job[1] + 0.5 - R.y) < 7; }
  A.crewMeet = function (s, k) { if (!crewHere(s, k)) return no('There’s nobody here.'); var C = rotOf(s).crew[k], r = ok(''); r.first = !C.met; if (r.first) C.met = s.day; return r; };
  function crewWin(s, k, name) { var C = rotOf(s).crew[k], r = ok(''); C.n++; r.n = C.n; r.done = C.n >= 3; if (!r.done) return xpUp(s, 10, r); C.done = s.day; s.fantasy.coins += 40; r.crews = crewsDone(s.realm); log(s, 'In a dream, Kreos got the ' + name + ' back to work, down in the Rotten Realm.'); return xpUp(s, 30, r); }
  A.chewRound = function (s, cuts) { var C, q; if (!crewHere(s, 'chewers')) return no('Not here.'); C = rotOf(s).crew.chewers; if (!C.met || C.done) return no('Not now.'); q = chewRun(C.n, cuts); if (!q || q.edge < CHEWS[C.n].goal) return no('There isn’t room for everybody yet.'); return crewWin(s, 'chewers', 'chewers'); };
  A.digRound = function (s, path) { var C, q; if (!crewHere(s, 'diggers')) return no('Not here.'); C = rotOf(s).crew.diggers; if (!C.met || C.done) return no('Not now.'); q = digRun(C.n, path); if (!q || !q.done) return no('There’s still a stuffy root.'); return crewWin(s, 'diggers', 'diggers'); };
  // ---- the other two crews (2.1): the threads, and the tiny ones ----
  // Science: fungi that rot wood send threads out from one log to look for the next, and thread costs food to grow. Joined-up loops keep working if one thread is cut (Boddy and others, Oxford and Cardiff).
  // Some of them can break down lignin, the tough stuff that makes wood hard (Royal Horticultural Society). Tiny living things in a heap make heat as they eat. A heap under about 3 feet each way can't
  // hold on to it, and in one over about 5 feet the air can't get to the middle (Cornell; University of Minnesota Extension; University of Illinois Extension)
  // THREADS: logs at x, y. links: which two logs a thread could join. A thread's length is the distance, to the nearest whole number. string: how much there is. loop: it has to hold when any one thread is bitten through
  var THREADS = [{ string: 18, logs: [[2, 6], [5, 3], [7, 7], [11, 3], [13, 7]], links: [[0, 1], [0, 2], [1, 2], [1, 3], [2, 3], [2, 4], [3, 4]] },
    { string: 28, logs: [[1, 5], [4, 2], [4, 8], [7, 5], [9, 1], [10, 8], [13, 4], [14, 8]], links: [[0, 1], [0, 2], [0, 3], [1, 3], [2, 3], [1, 4], [3, 4], [3, 5], [2, 5], [4, 6], [3, 6], [5, 6], [5, 7], [6, 7]] },
    { string: 30, loop: 1, logs: [[2, 2], [2, 7], [6, 4], [7, 8], [10, 2], [11, 6], [14, 4]], links: [[0, 1], [0, 2], [1, 2], [1, 3], [2, 3], [0, 4], [2, 4], [2, 5], [3, 5], [4, 5], [4, 6], [5, 6]] }];
  // HEAPS: clumps of old leaves, seen from above. need: how warm it has to get (°F). In the last one, the last clump is a hollow stick, and it lets the air in
  var HEAPS = [{ need: 98, parts: ['###', '##/#.', '##/.#'] }, { need: 114, parts: ['###/#..', '###/#..', '##/##', '####'] }, { need: 130, stick: 6, parts: ['#####', '#####', '###/###', '##/##', '##', '##', '#'] }], HEAPSIZE = 7;
  function threadLong(n, i) { var L = THREADS[n], a = L.logs[L.links[i][0]], b = L.logs[L.links[i][1]]; return Math.round(Math.hypot(a[0] - b[0], a[1] - b[1])); }
  function threadRun(n, E) {   // what's joined up, with these threads. E: the numbers of the links that have grown. on: the logs it has reached. loose: the threads that would cut somebody off, if they broke. Nothing back: that can't be done
    var L = THREADS[n], used = 0, seen = {}; if (!Array.isArray(E)) return null; for (var i = 0; i < E.length; i++) { if (!L.links[E[i]] || seen[E[i]]) return null; seen[E[i]] = 1; used += threadLong(n, E[i]); } if (used > L.string) return null;
    var reach = function (skip) { var on = { 0: 1 }, go = true; while (go) { go = false; E.forEach(function (k) { var a = L.links[k][0], b = L.links[k][1]; if (k === skip || !on[a] === !on[b]) return; on[a] = on[b] = 1; go = true; }); } return on; }, on = reach(-1), size = function (o) { return Object.keys(o).length; }; if (E.some(function (k) { return !on[L.links[k][0]]; })) return null;
    var loose = E.filter(function (k) { return size(reach(k)) < size(on); }), all = size(on) === L.logs.length; return { used: used, left: L.string - used, on: on, joined: size(on), need: L.logs.length, loose: loose, all: all, done: all && (!L.loop || !loose.length) };
  }
  function heapPart(n, k, turn) {   // the squares of a clump, after this many quarter turns
    var P = [], x, y; HEAPS[n].parts[k].split('/').forEach(function (row, y) { row.split('').forEach(function (c, x) { if (c === '#') P.push([x, y]); }); }); for (var i = 0; i < turn % 4; i++) P = P.map(function (q) { return [-q[1], q[0]]; });
    x = Math.min.apply(null, P.map(function (q) { return q[0]; })); y = Math.min.apply(null, P.map(function (q) { return q[1]; })); return P.map(function (q) { return [q[0] - x, q[1] - y]; });
  }
  function heapRun(n, L) {   // the heap, with these clumps down. L: [clump, turns, x, y]. edge: how many sides face the cold. stuffy: squares that no air can get to. Nothing back: that can't be done
    var at = {}, seen = {}, sq = 0, edge = 0, near = [[1, 0], [-1, 0], [0, 1], [0, -1]], bad = !Array.isArray(L), stick = HEAPS[n].stick; if (bad) return null;
    L.forEach(function (q) { if (bad || !HEAPS[n].parts[q[0]] || seen[q[0]] || !(q[1] >= 0 && q[1] < 4)) { bad = true; return; } seen[q[0]] = 1; heapPart(n, q[0], q[1]).forEach(function (c) { var x = c[0] + q[2], y = c[1] + q[3]; if (!(x >= 0 && y >= 0 && x < HEAPSIZE && y < HEAPSIZE) || at[x + ',' + y] !== undefined) { bad = true; return; } at[x + ',' + y] = q[0]; sq++; }); }); if (bad) return null;
    var air = {}, line = []; Object.keys(at).forEach(function (k) { var c = k.split(',').map(Number), out = near.filter(function (d) { return at[(c[0] + d[0]) + ',' + (c[1] + d[1])] === undefined; }).length; edge += out; if (at[k] === stick) { air[k] = 0; line.unshift(c); } else if (out) { air[k] = 1; line.push(c); } });
    while (line.length) { var c = line.shift(), v = air[c.join(',')] + 1; near.forEach(function (d) { var k = (c[0] + d[0]) + ',' + (c[1] + d[1]); if (at[k] !== undefined && (air[k] === undefined || air[k] > v)) { air[k] = v; line.push([c[0] + d[0], c[1] + d[1]]); } }); }
    var temp = sq ? Math.round(50 + 64 * sq / edge) : 50, stuffy = Object.keys(at).filter(function (k) { return air[k] > 2; }); return { at: at, sq: sq, edge: edge, temp: temp, stuffy: stuffy, done: temp >= HEAPS[n].need && !stuffy.length };
  }
  A.threadRound = function (s, E) { var C, q; if (!crewHere(s, 'threads')) return no('Not here.'); C = rotOf(s).crew.threads; if (!C.met || C.done) return no('Not now.'); q = threadRun(C.n, E); if (!q || !q.done) return no('It isn’t all joined up yet.'); return crewWin(s, 'threads', 'threads'); };
  A.heapRound = function (s, L) { var C, q; if (!crewHere(s, 'tiny')) return no('Not here.'); C = rotOf(s).crew.tiny; if (!C.met || C.done) return no('Not now.'); q = heapRun(C.n, L); if (!q || !q.done) return no('It isn’t ready yet.'); return crewWin(s, 'tiny', 'tiny ones'); };
  // ---- the Rotten Realm, part 4 (2.2): the Big Stink. docs/design-camp.md, section 103 ----
  // Science: a heap that smells of rotten eggs is too wet, and can't breathe: it wants air, and dry brown stuff. One that smells of ammonia has too much green in it, and wants brown. One that's cold and dry
  // wants water and green (University of California Master Gardeners; Cornell Composting; Oregon Metro). A hot heap steams its water away (University of Maryland Extension)
  // air and wet go from 0 to 10. mix goes from -6, all brown, to 6, all green. MIXOK: where each has to be
  var MIXES = { brown: { air: 1, wet: -1, mix: -1 }, stick: { air: 2, wet: 0, mix: 0 }, green: { air: -1, wet: 1, mix: 1 }, water: { air: -1, wet: 2, mix: 0 } }, MIXOK = { air: [5, 9], wet: [5, 7], mix: [-1, 1] };
  var STINKS = [{ air: 0, wet: 10, mix: 3 }, { air: 4, wet: 9, mix: 5 }, { air: 10, wet: 0, mix: -4 }];
  var RPIT = { w: 32, h: 24, boss: [16, 11], piles: { brown: [6, 7], stick: [26, 7], green: [6, 16], water: [26, 16] }, door: [32, 4] };
  function mixAdd(q, k) { var d = MIXES[k]; return { air: clamp(q.air + d.air, 0, 10), wet: clamp(q.wet + d.wet, 0, 10), mix: clamp(q.mix + d.mix, -6, 6) }; }
  function mixGood(q) { return Object.keys(MIXOK).every(function (k) { return q[k] >= MIXOK[k][0] && q[k] <= MIXOK[k][1]; }); }
  function mixSmell(q) {   // what it smells of, and what it needs
    var need = [], O = MIXOK; if (q.wet > O.wet[1]) need.push('drying out'); if (q.wet < O.wet[0]) need.push('water'); if (q.mix > O.mix[1]) need.push('more brown'); if (q.mix < O.mix[0]) need.push('more green'); if (q.air < O.air[0]) need.push('more air'); if (q.air > O.air[1] && !need.length) need.push('a bit less air (water or green bits will do that)');
    return { smell: !need.length ? 'the woods after rain' : q.air < O.air[0] && q.wet > O.wet[1] && q.air < 4 ? 'rotten eggs' : q.mix > O.mix[1] ? 'an old litter box' : q.wet < O.wet[0] ? 'dust' : q.air < O.air[0] ? 'rotten eggs' : q.wet > O.wet[1] ? 'a wet dog' : q.mix < O.mix[0] ? 'cardboard' : 'not much', need: need };
  }
  function rotPitMap() {
    var w = RPIT.w, h = RPIT.h, m = newMap('rotpit', w, h, 12), x, y, B = RPIT.boss; for (y = 2; y < h - 2; y++) for (x = 2; x < w - 2; x++) { var a = Math.atan2(y - 12.5, x - 16), z = 1 + Math.sin(a * 7) * 0.035; if (Math.pow((x - 16) / 13.2, 2) + Math.pow((y - 12.5) / 8.4, 2) < z * z) m.t[y * w + x] = 10; }
    gapOut(m, 'denout', 'denout', 16, 10, { to: 'rotdeep' }); edges(m); m.start = { x: 16.5, y: h - 3.4 }; m.land = 'forest'; tthing(m, 'bigstink', 'bigstink', B[0], B[1]); for (y = B[1] - 1; y <= B[1]; y++) for (x = B[0] - 2; x <= B[0] + 2; x++) m.solid[y * w + x] = 1;
    Object.keys(RPIT.piles).forEach(function (k) { var q = RPIT.piles[k], T = tthing(m, 'pile_' + k, 'mixpile', q[0], q[1], { k: k }); m.solid[T.y * w + T.x - 1] = m.solid[T.y * w + T.x + 1] = 1; }); return m;
  }
  function stinkOf(s) { return s.realm && s.realm.elf.rot.stink; }
  A.stinkTell = function (s) { var K = stinkOf(s), r = ok(''); if (!inDream(s, 'rotdeep') || crewsDone(s.realm) < 4) return no('Not now.'); r.first = !K.ask; if (r.first) K.ask = s.day; return r; };
  A.stinkMeet = function (s) { var K = stinkOf(s), r = ok(''); if (!inDream(s, 'rotpit') || !K.ask) return no('Not now.'); r.first = !K.met; if (r.first) K.met = s.day; return r; };
  A.stinkRound = function (s, L) {   // L: everything that went in, in order. It's settled when the air, the water and the mix are all right
    var K = stinkOf(s), q, r; if (!inDream(s, 'rotpit') || !K.met || K.end) return no('Not now.'); if (!Array.isArray(L) || L.length > 400 || L.some(function (k) { return !MIXES[k]; })) return no('That won’t mix.'); q = L.reduce(mixAdd, STINKS[K.n]); if (!mixGood(q)) return no('It’s not right yet.');
    r = ok(''); K.n++; r.n = K.n; r.done = K.n === STINKS.length; if (!r.done) return xpUp(s, 20, r); K.end = s.day; s.fantasy.coins += 120; log(s, 'In a dream, Kreos worked out what the Big Stink needed: air, water, brown and green. It wasn’t a monster. It just couldn’t breathe.'); return xpUp(s, 100, r);
  };
  // ---- part 5 (2.3): the circle grows. One bag of good soil, spread thin; an acorn that has waited a hundred years; and the elves say sorry ----
  // Science: finished compost goes on in a thin layer, mixed into the top of the ground. On bare ground, small quick plants come first, then bushes and birches, and oaks after that. Fallen leaves feed the living things that make soil
  var RINGASKS = [
    { q: 'It’s a big circle, and there’s only one bag of soil. “There’s not enough!” said Kewer. How should Kreos use it?', opts: ['Put it all in one big heap, in the middle', 'Spread it thin, all over, and mix it into the top', 'Bury it, as deep as he can dig'], a: 1, again: ['Then one spot gets everything, and the rest gets nothing. How could the whole circle have some?', '', 'Way down there, new little roots couldn’t reach it. Where do seeds start growing?'], fact: 'A little goes a long way. It isn’t only soil, it’s full of tiny living things, and they’ll spread. It holds water like a sponge, too.' },
    { q: 'The acorn from the middle of the circle is still as good as new. Pat, pat. In it goes. But this ground is brand new. What will come up FIRST, all over the circle?', opts: ['Small, quick things, like grass and flowers', 'A whole forest of big oaks', 'Nothing, until the oak is finished'], a: 0, again: ['', 'Oaks are slow. What could cover bare ground while everybody’s waiting?', 'Look at the rest of the valley. What turned green on the very first day?'], fact: 'The small, quick ones go first. They hold the ground still, and when they die they turn into more soil. Then it’s good enough for bushes, and then for trees.' },
    { q: 'All the oak’s leaves came down at once. They’re up to Kewer’s knees. “What a mess!” said Kewer. “I’ll get a rake. We’ll put them … away somewhere.” Everybody went very quiet. What should they do with the leaves?', opts: ['Put them all under a lid', 'Throw them in the river', 'Leave them under the tree, for the crews'], a: 2, again: ['Hmm. Has anybody tried that before? How did it go?', 'Then they’d be gone, and the circle would have nothing to make new soil out of.', ''], fact: 'A leaf that falls is dinner for the crews. They turn it into soil, and the tree turns the soil into leaves. It only works if nobody tidies it away.' }];
  var RING = { oak: [49, 61], sign: [54, 63], brush: 1.45 }, RINGT = null;
  function ringOf(s) { return s.realm && s.realm.elf.rot.ring; }
  function ringTiles() { if (!RINGT) { RINGT = []; var m = realmMap(15, 'dryriver'); for (var y = ODD.y - 6; y <= ODD.y + 6; y++) for (var x = ODD.x - 6; x <= ODD.x + 6; x++) if (inOdd(x + 0.5, y + 0.5) && realmOpen(m, x + 0.5, y + 0.5)) RINGT.push([x, y]); } return RINGT; }
  function ringDone(R) { var G = R.elf.rot.ring; return G.spread ? 1 : G.soil ? G.soil.replace(/0/g, '').length / G.soil.length : 0; }   // how much of the circle has soil on it, 0 to 1
  function ringNear(s) { var R = s.realm; return inDream(s, 'dryriver') && Math.hypot(R.x - ODD.x - 0.5, R.y - ODD.y - 0.5) < ODD.r + 5; }
  function ringPick(q, pick) { var r = ok(''); r.right = pick === q.a; r.msg = r.right ? q.fact : q.again[pick] || q.again[0]; return r; }
  A.ringAsk = function (s, pick) { var G = ringOf(s), r; if (!ringNear(s) || !stinkOf(s).end || G.ask) return no('Not now.'); r = ringPick(RINGASKS[0], pick); if (!r.right) return r; G.ask = s.day; G.soil = ringTiles().map(function () { return '0'; }).join(''); return xpUp(s, 10, r); };
  A.ringSoil = function (s) {   // wherever he walks in the circle, the soil goes down behind him
    var G = ringOf(s), R = s.realm, was, L = ringTiles(), r = ok(''); if (!ringNear(s) || !G.ask || G.spread) return no('Not now.'); if (G.soil.length !== L.length) G.soil = L.map(function () { return '0'; }).join(''); was = G.soil;
    G.soil = L.map(function (q, i) { return was[i] === '1' || Math.hypot(q[0] + 0.5 - R.x, q[1] + 0.5 - R.y) < RING.brush ? '1' : '0'; }).join(''); r.changed = was !== G.soil; r.part = ringDone(R); if (r.part < 0.94) return r;   // the last few crumbs look after themselves
    G.soil = L.map(function () { return '1'; }).join(''); G.spread = s.day; r.done = true; return xpUp(s, 20, r);
  };
  A.ringPlant = function (s, pick) { var G = ringOf(s), r; if (!ringNear(s) || !G.spread || G.plant) return no('Not now.'); r = ringPick(RINGASKS[1], pick); if (!r.right) return r; G.plant = s.day; return xpUp(s, 10, r); };
  A.ringGrow = function (s) {   // after everybody has said what they came to say
    var G = ringOf(s), R = s.realm, F = s.fantasy, r = ok(''); if (!inDream(s, 'dryriver') || !G.plant || G.grown) return no('Not now.'); G.grown = s.day; F.coins += 150; R.x = ROTG.lid.x + 0.5; R.y = ROTG.lid.y + 2.2; r.moved = true;   // in front of the stairs, where he can see all of it, and never inside the trunk
    log(s, 'In a dream, the elves said sorry, and a hundred years of growing happened in one night. There’s an oak in the gray circle. It isn’t gray any more.'); return xpUp(s, 120, r);
  };
  A.ringLeaves = function (s, pick) { var G = ringOf(s), r; if (!ringNear(s) || !G.grown || G.end) return no('Not now.'); r = ringPick(RINGASKS[2], pick); if (!r.right) return r; G.end = s.day; log(s, 'In a dream, the elves left the leaves where they fell. The lid is staying open.'); return xpUp(s, 40, r); };
  A.townTalk = function (s, id) {   // each of them says what they're sure of, then something else once Kreos has been to look
    var R = s.realm, E = R && R.elf, q = ELVES.filter(function (z) { return z.id === id; })[0], r; if (!q || !R || s.place !== 'village' || R.map !== 'elftown') return no('There’s nobody here.'); if (Math.hypot(q.x - R.x, q.y - R.y) > 5) return no('That’s too far away.');
    r = ok(''); r.first = !E.heard[id]; E.heard[id] = E.heard[id] || s.day; r.step = E.solved ? 'solved' : r.first ? 'sure' : E.clue[q.clue] ? 'looked' : 'go'; r.clue = q.clue; r.all = clueCount(s) === ELFCLUES.length; return r;
  };
  A.townLook = function (s, id, pick) {   // a clue: look, and work out what it means
    var R = s.realm, E = R && R.elf, q = ELFCLUES.filter(function (z) { return z.id === id; })[0], r; if (!q || !R || s.place !== 'village' || R.map !== 'elftown' || R.foe || Math.hypot(q.x + 0.5 - R.x, q.y + 0.5 - R.y) > 5) return no('There’s nothing like that here.'); if (E.clue[id]) return no('Kreos has worked that one out.');
    r = ok(''); r.right = pick === q.a; r.msg = r.right ? q.fact : q.again; if (r.right) { E.clue[id] = s.day; r.n = clueCount(s); r.all = r.n === ELFCLUES.length; } return r;
  };
  function townWhy(s) { var n = ELFCLUES.length - clueCount(s); return n ? 'Nobody is ready to listen yet. There’s more to look at: ' + n + (n === 1 ? ' thing.' : ' things.') : ''; }
  A.townChain = function (s, pick) {   // at the meeting stump: the causes in order, and then two harder questions
    var R = s.realm, E = R && R.elf, r = ok(''), n, Q; if (!R || s.place !== 'village' || R.map !== 'elftown') return no('Not here.'); if (townWhy(s)) return no(townWhy(s)); if (E.solved) return no('Everybody knows now.'); n = E.chain;
    if (n < ELFCHAIN.length) { r.right = pick === n; if (r.right) E.chain++; else r.msg = 'That does happen. But something else has to happen first. What would cause it?'; return r; }
    Q = ELFASKS[n - ELFCHAIN.length]; r.right = pick === Q.a; r.msg = r.right ? Q.yes : Q.no; if (!r.right) return r; E.chain++;
    if (E.chain === ELFCHAIN.length + ELFASKS.length) { var F = s.fantasy, lv = level(s); E.solved = s.day; r.done = true; F.coins += 40; F.xp = Math.min(1e6, F.xp + 40); if (level(s) > lv) { s.cave.hp = maxHp(s); r.level = level(s); } log(s, 'In a dream, Kreos showed the elves how one thing led to another, all the way around. They opened their front gate for him.'); }
    return r;
  };
  function elfDue(s) { var c = s.camp, E = s.realm && s.realm.elf; return !!(c.stars.north && c.stars.north < s.day && campReady(s) && season(s).id !== 'winter' && !(E && E.leaf) && s.place === 'camp' && !starWhy(s)); }   // the next clear night in the tent, after the North Star
  A.elfDream = function (s) {
    if (!elfDue(s) || !starNow(s)) return no('Kreos isn’t asleep.'); var c = s.cave; if (!s.realm) s.realm = freshRealm(c.seed); if (c.role !== 'warrior' && c.role !== 'magician') c.role = 'warrior';
    c.at = -1; c.hp = maxHp(s); c.foeHp = 0; c.guard = false; c.wild = null; c.summoned = false; delete c.fx; c.dream = true; s.place = 'village'; var E = s.realm.elf; toPlace(s, 'elfwood', realmMap(0, 'elfwood').start); E.camp = 1; E.bed = null; if (!E.in) { E.in = s.day; log(s, 'Fell asleep under the stars, and dreamed of a wood full of lanterns.'); } return ok('The Imagination Realm: the Lantern Wood.');
  };
  A.elfTalk = function (s) {   // step: hello, tree (go and look), ask (he's seen it: this is where he wakes up), or later
    var R = s.realm, E = R && R.elf, r; if (!R || s.place !== 'village' || R.map !== 'elfwood') return no('There’s nobody here.'); if (Math.hypot(ELF.keeper[0] - R.x, ELF.keeper[1] - R.y) > 5) return no('That’s too far away.');
    r = ok(''); r.step = E.leaf ? 'later' : !E.met ? 'hello' : E.saw ? 'ask' : 'tree'; if (!E.met) { E.met = s.day; log(s, 'In a dream, Kreos met ' + ELF.name + ', who keeps the lanterns for the elves.'); } return r;
  };
  A.elfWake = function (s) {   // the dream lets go of him
    var R = s.realm, E = R && R.elf; if (!E || s.place !== 'village' || R.map !== 'elfwood' || !E.met || !E.saw || E.leaf) return no('Not yet.'); E.leaf = s.day; log(s, 'Woke up in the tent with a silver leaf in one paw.'); E.tell = 1; if (E.camp) campWake(s); return ok('A silver leaf.');
  };
  // camp: this dream has a bed of its own to go back to (1.91). bed: which one: { p: 'home', 'camp', 'city' (a hotel), 'forest' or 'cave' (in the sleeping bag), and in the cave the room and the hearts he had }. No bed: the tent
  function campWake(s) {
    var c = s.cave, E = s.realm.elf, B = E.bed || { p: 'camp' }; c.at = -1; c.guard = false; c.foeHp = 0; c.wild = null; c.dream = false; s.realm.foe = null; s.realm.retry = null; E.camp = 0; E.bed = null; var st = realmMap(s.realm.seed, 'world').start; s.realm.map = 'world'; s.realm.x = st.x; s.realm.y = st.y; s.place = B.p; if (B.p === 'sofa') A.citySofa(s); if (B.p === 'camp') s.camp.at = 4; if (B.p === 'cave') { c.at = B.at; c.role = B.role; c.hp = clamp(B.hp, 1, maxHp(s)); }
  }
  // once he has the silver leaf, any bed will do. where: what he's lying in, or '' if there's nowhere to sleep here
  function bedHere(s) { var p = s.place, bag = s.gear && s.gear.sleepingbag; return s.cave.dream ? '' : p === 'home' ? 'bed' : p === 'camp' ? s.camp.at === 4 ? 'camp' : '' : p === 'city' ? roomTonight(s) ? 'hotel' : 'sofa' : (p === 'forest' || p === 'cave' && s.cave.at >= 0) && bag ? 'bag' : ''; }
  function elfWhy(s) { var E = s.realm && s.realm.elf; return !E || !E.leaf ? 'Kreos doesn’t know the way.' : !bedHere(s) ? 'There’s nowhere to sleep here.' : (s.time || 0) < Math.min(0.625, starHome(s)) ? 'It’s too early for bed.' : s.place === 'cave' && caveFoe(s) ? 'Not in the middle of a battle!' : s.place === 'camp' && campLit(s) ? 'The fire has to be out, and cold, first.' : ''; }
  A.elfBed = function (s) {
    var why = elfWhy(s), c = s.cave, E; if (why) return no(why); E = s.realm.elf; E.bed = s.place === 'cave' ? { p: 'cave', at: c.at, role: c.role, hp: c.hp } : { p: bedHere(s) === 'sofa' ? 'sofa' : s.place }; E.camp = 1; if (c.role !== 'warrior' && c.role !== 'magician') c.role = 'warrior';
    c.at = -1; c.hp = maxHp(s); c.foeHp = 0; c.guard = false; c.wild = null; c.summoned = false; delete c.fx; c.dream = true; s.place = 'village'; toPlace(s, 'elfwood', realmMap(0, 'elfwood').start); return ok('The Imagination Realm: the Lantern Wood.');
  };
  // the leaf goes home with him, and onto the dresser, like the egg did
  function leafHome(s) { var E = s.realm && s.realm.elf; if (!E || !E.leaf || E.home || s.place !== 'home' || s.cave.dream) return ''; E.home = s.day; log(s, 'Put the silver leaf on the bedroom dresser.'); return 'The silver leaf is on the bedroom dresser now, in a jar. It’s starting to glow… Touch it tonight!'; }
  // ----- what's next (1.90): Rustig always knows. tonight: the big thing to look forward to, in his words, and short, for Kreos
  function campTonight(s) {
    var c = s.camp, E = s.realm && s.realm.elf, k = campClouds(s), wet = k === 'rain' || k === 'snow' || k === 'veil', win = season(s).id === 'winter', sky = wet ? 'It’s cloudy tonight, so that’s for another night. Stay a day or two. The sky always clears.' : '';
    if (!c.met) return { line: '', short: 'Say hello to Rustig, by the fire.' };
    if (!c.stars.north) return { line: 'There’s one star I want you to meet. ' + (sky || 'It’s going to be clear tonight. Have supper, let the fire go out, and then we’ll lie back and look up.'), short: wet ? 'Rustig wants to show Kreos a star, but not in this weather. Stay another night.' : 'Stay until dark. Rustig wants to show Kreos a star.' };
    if (!(E && E.leaf)) return { line: win ? 'You know the North Star. Come back when it’s warm enough for the tent. People have odd dreams, out under those stars.' : c.stars.north >= s.day ? 'You’ve met the North Star. Tomorrow night, sleep in the tent, and have one more look before you shut your eyes. People have odd dreams up here.' : (campReady(s) ? '' : 'Put the tent up. ') + 'Sleep out here tonight, and look at the stars one more time before you do. People have odd dreams up here. ' + sky, short: win ? 'Come back in spring, and sleep in the tent under the stars.' : c.stars.north >= s.day ? 'Stay another night, in the tent, and look at the stars again.' : wet ? 'Wait for a clear night, and sleep in the tent.' : campReady(s) ? 'Look at the stars again tonight, before bed.' : 'Put the tent up. Tonight’s a night for sleeping under the stars.' };
    return { line: (E.home ? '' : 'Take that leaf home, and put it somewhere safe. ') + 'You know the way to that wood of yours now. Any bed will do: the tent, the cabin, or your own.', short: E.home ? 'Dream of the Lantern Wood tonight, from any bed.' : 'Take the silver leaf home, and dream of the Lantern Wood from any bed.' };
  }
  function campRestTo(s) {   // until when there's nothing to do but sit: supper, or dark. 0: not now
    var c = s.camp, t = s.time || 0, a = campStorm(s.day), h = hourNow(s), sup = 0.38, to; if (!c.met || c.at !== 4 || c.course || c.supper && !c.supper.shut || stormDue(s)) return 0;
    to = !c.supper && t < sup ? sup + 0.002 : c.supper && t < starFrom(s) ? starFrom(s) + 0.002 : 0; if (a && h < a && !(c.storm && c.storm.d === s.day)) to = Math.min(to, (a - 5) / 24 - 0.004); return to - t > 0.01 ? to : 0;
  }
// every way to pass the time (1.90.2), from anywhere in the campground: an hour, until supper, or until dark. Never past a storm, or bedtime
  function campRests(s) {
    var c = s.camp, t = s.time || 0, L = [], a = campStorm(s.day), h = hourNow(s), most = starHome(s) - 0.004, add = function (id, to, label) { if (to - t > 0.008 && to <= most + 1e-9) L.push({ id: id, to: to, label: label }); }; if (c.course || stormDue(s)) return L; if (a && h < a && !(c.storm && c.storm.d === s.day)) most = Math.min(most, (a - 5) / 24 - 0.002);
    add('hour', Math.min(most, t + 1 / 24), most < t + 1 / 24 ? 'A little while' : 'One hour'); if (c.met && !c.supper) add('supper', 0.382, 'Until supper'); add('dark', starDark(s), 'Until dark'); return L;
  }
  A.campRest = function (s, id) {
    var to = id ? (campRests(s).filter(function (q) { return q.id === id; })[0] || {}).to : campRestTo(s), r; if (!to) return no(stormDue(s) ? 'Not with thunder about.' : s.camp.course ? 'Finish the course first.' : 'There’s no time for a sit-down now.');
    r = ok(!s.camp.met || s.camp.at !== 4 ? 'Kreos found a good place to sit, and watched the clouds go by.' : campLit(s) ? 'They sat by the fire, and nobody said much. It was nice.' : ['They sat on the log and watched the clouds. Rustig told a story about a rope. It had a surprise ending.', 'Kreos lay down in the grass. An ant walked over one foot, and took its time.', 'Rustig whittled a stick into a smaller stick.'][s.day % 3]); r.to = to; return r;
  };
  // Rustig: hello the first time, with a journal and a tent. After that, whatever is most useful to say
  A.campTalk = function (s) {
    var c = s.camp, r = ok(''), win = season(s).id === 'winter';
    if (!c.met) { c.met = s.day; r.first = true; log(s, 'Rustig gave Kreos a field journal, and the loan of a tent.'); r.line = 'You came. Good. Sit anywhere that isn’t the fire. … Here’s a field journal, and it’s empty, which is the best kind. Don’t pick things and don’t catch them. Just look, until you see something you missed. … ' + (win ? 'Too cold for the tent tonight. There’s a bunk in the cabin.' : 'And there’s a tent you can borrow. Take your time finding a spot for it. The spot’s the hard part.'); return r; }
    r.line = campGuide(s)[0].line; return r;
  };
  // The landmarks, one worth the walk in every part
  var CAMPSIGHTS = {
    creek: { name: 'A waterfall', text: 'It’s only as tall as Kreos, but nobody has told the waterfall that. The rock underneath is smooth as a plate. Water did that, with a little sand and a very long time.' },
    beaver: { name: 'The beaver dam', text: 'Sticks, mud and stones, and not one nail. The water behind it is deep and still, so ducks, frogs and dragonflies live here too. One family of beavers built a home for all of them.' },
    marsh: { name: 'The end of the boardwalk', text: 'It’s noisy, for a place with nobody in it. The ground here is like a sponge: it soaks up water when it rains, and lets it go slowly when it doesn’t.' },
    meadow: { name: 'An old cellar', text: 'A square of stones in the grass, with three steps going down to nothing. Somebody had a house here once. The lilac bush by the door is still waiting for them.' },
    forest: { name: 'A hollow tree', text: 'There’s room inside for Kreos and one friend. It’s hollow, and it’s still growing: a tree carries its water up through the young wood, just under the bark. The middle was only ever holding it up.' },
    hills: { name: 'The high rock', text: 'From up here you can see all of it at once: the creek, the pond, the smoke from the camp. A trail that took all morning is as long as a thumb.' }
  };
  A.campSight = function (s) { var T = campTile(s), L = CAMPSIGHTS[T.land], r; if (!L || T.n) return no('There’s nothing like that here.'); r = ok(L.text); r.name = L.name; r.first = !s.camp.saw[T.land]; if (r.first) { s.camp.saw[T.land] = s.day; log(s, 'Found ' + L.name.charAt(0).toLowerCase() + L.name.slice(1) + ', out past the campground.'); } return r; };
  // The field journal. land, n: which part it's in. in: the seasons it can be found (all of them, without it). spot: what it looks like from a few steps away.
  // ask: something to look at closely in the picture. a: which of the three is right. again: where to look. fact: what the page says. Sources are in docs/design-camp.md
  var WARM = ['spring', 'summer', 'fall'], CAMPPAGES = [
    { id: 'raccoon', land: 'creek', n: 0, name: 'Raccoon tracks', spot: 'Something in the mud', ask: 'Somebody came down to the water last night. Look at one front print. How many toes?', opts: ['Two', 'Four', 'Five'], a: 2, again: 'Count the round tips along the top of one print.', fact: 'Five long toes, like a small hand. A deer leaves two and a fox leaves four, so counting toes is the first thing to do with any track.' },
    { id: 'strider', land: 'creek', n: 0, in: WARM, name: 'Water strider', spot: 'Something on the water', ask: 'It’s standing on the creek! What is the water doing under its feet?', opts: ['Dipping, like a trampoline', 'Splashing', 'Nothing at all'], a: 0, again: 'Look right where each foot touches.', fact: 'Water holds on to itself at the top, like a stretchy skin. The strider is very light, and its feet have tiny hairs that keep the water off, so it stands in a dimple and rows with its middle legs.' },
    { id: 'stump', land: 'beaver', n: 0, name: 'Beaver stump', spot: 'A strange stump', ask: 'No saw did this. What shape is the top?', opts: ['Flat', 'Pointed, like a pencil', 'Round, like a bowl'], a: 1, again: 'A saw leaves it flat. Is this flat?', fact: 'A beaver chews all the way around until the tree falls, and that leaves a point. Its front teeth never stop growing, and all that chewing keeps them short.' },
    { id: 'lodge', land: 'beaver', n: 0, name: 'Beaver lodge', spot: 'A pile of sticks', ask: 'It’s a house. Look at the drawing of the inside. Where’s the front door?', opts: ['On the roof', 'On the bank', 'Under the water'], a: 2, again: 'Follow the tunnel down from the dry room.', fact: 'The room inside is dry, but the way in is underwater, where a coyote can’t follow. The dam keeps the pond deep enough to hide the door.' },
    { id: 'cattail', land: 'marsh', n: 0, name: 'Cattail', spot: 'Tall plants in the water', ask: 'One of these brown parts is coming undone. What’s inside?', opts: ['Water', 'Fluff', 'Berries'], a: 1, again: 'Look at the one with the wind blowing past it.', fact: 'The brown part is thousands of tiny seeds packed together, each with its own bit of fluff. The wind takes them to the next wet place.' },
    { id: 'blackbird', land: 'marsh', n: 0, in: ['spring', 'summer'], name: 'Red-winged blackbird', spot: 'A bird on a cattail', ask: 'Conk-la-REE! Look at the shoulder. Which colors?', opts: ['Red and yellow', 'Blue and white', 'Only black'], a: 0, again: 'There’s a stripe along the bottom of the patch, too.', fact: 'This one’s a male, showing off his patches while he sings. When he wants to keep quiet, he can hide them. The female is brown and streaky, and much harder to spot. That’s on purpose.' },
    { id: 'deer', land: 'meadow', n: 0, name: 'Deer tracks', spot: 'Marks in the dirt', ask: 'Two toes side by side make a heart. The pointed end shows where the deer was going. Which way?', opts: ['Left', 'Right', 'Around in circles'], a: 1, again: 'Find the pointed end of the hearts.', fact: 'A deer walks on two hard toes, and together they look like a heart. The point of the heart is the front, so a track is an arrow, too.' },
    { id: 'monarch', land: 'meadow', n: 1, in: ['summer'], name: 'Monarch caterpillar', spot: 'Somebody eating a leaf', ask: 'It’s having lunch. Which three colors are its stripes?', opts: ['Green, blue and white', 'Red, black and gray', 'Yellow, black and white'], a: 2, again: 'Look at the bands, all the way along.', fact: 'Monarch caterpillars eat milkweed and nothing else. It makes them taste awful, and the bright stripes are a warning to birds. No milkweed means no monarchs.' },
    { id: 'pellet', land: 'forest', n: 0, name: 'Owl pellet', spot: 'A gray lump under a tree', ask: 'It’s not what it looks like. What’s sticking out of the fur?', opts: ['Seeds', 'Little bones', 'Feathers'], a: 1, again: 'They’re thin and white.', fact: 'An owl swallows a mouse whole. It can’t digest the fur and bones, so it coughs them up in a neat package. Look up: there may be an owl asleep right above you.' },
    { id: 'pillbug', land: 'forest', n: 1, in: WARM, name: 'Pill bug', spot: 'An old log', ask: 'Kreos rolled the log over, very gently. One of these has rolled up, too! A pair is two legs, one on each side. How many pairs does the one that’s walking have?', opts: ['Three', 'Four', 'Seven'], a: 2, again: 'Every leg on one side has a partner straight across from it. Count the partners, from the head to the tail.', fact: 'Seven pairs, so it isn’t an insect. It’s a relative of shrimp and crabs that lives on land, and it still breathes with something like gills. That’s why it stays where it’s damp. Kreos rolled the log back the way it was.' },
    { id: 'lichen', land: 'hills', n: 0, name: 'Lichen', spot: 'A crusty patch on a rock', ask: 'Under the magnifier there are two different things, all tangled up. What are they like?', opts: ['Pale threads and green dots', 'Roots and leaves', 'Sand and shells'], a: 0, again: 'Look inside the circle.', fact: 'Two living things in one. The threads are a fungus, which makes the house. The green dots are algae, which make food from sunlight. Together they can live on bare rock.' },
    { id: 'vulture', land: 'hills', n: 0, in: WARM, name: 'Turkey vulture', spot: 'A big dark bird, high up', ask: 'It hasn’t flapped once. How is it holding its wings?', opts: ['Flat, like a table', 'Tucked in', 'Up, in a V'], a: 2, again: 'Are the wing tips higher than the body, or level with it?', fact: 'Warm air rises off the rocks, and the vulture rides it up for free, tipping from side to side. It cleans up animals that have died, and that keeps the whole place healthier.' }];
  function campPage(id) { return CAMPPAGES.filter(function (P) { return P.id === id; })[0]; }
  function campOut(s, P) { return !P.in || P.in.indexOf(season(s).id) >= 0; }   // can it be found today?
  A.campDraw = function (s, id, pick) {   // pick: which answer. The right one puts it in the journal. A wrong one is only a reason to look again
    var P = campPage(id), T = campTile(s), c = s.camp, r; if (!P || P.land !== T.land || P.n !== T.n) return no('That’s somewhere else.'); if (!campOut(s, P)) return no('Not at this time of year.'); if (!c.met) return no('Kreos has nothing to draw in yet. Go and say hello to Rustig.'); if (c.pages[id]) return no('That’s in the journal already.');
    r = ok(''); r.right = pick === P.a; if (!r.right) { r.msg = P.again; return r; }
    c.pages[id] = s.day; r.n = Object.keys(c.pages).length; r.all = r.n === CAMPPAGES.length; r.msg = P.fact; log(s, 'Drew a page for the field journal: ' + P.name.toLowerCase() + '.' + (r.all ? ' That’s all twelve.' : '')); return r;
  };
  // Where to put the tent. look: what there is to see, for and against. Nobody says which is good until morning. ok: it is.
  // never: Rustig says no, because that one isn't funny. night, wet: how it went (wet: if it rained)
  var CAMPSITES = [
    { id: 'pine', ok: true, name: 'By the young pines', look: 'Flat, and a little higher than the ground around it. It’s bare dirt, where tents have been before. The pines are small and green.', night: 'Kreos slept all the way through, and woke up exactly where Kreos had gone to sleep. That’s what a good spot does: nothing at all.', wet: 'It rained half the night. The water ran off the cover, and downhill, and away. Kreos only heard about it from the raindrops.' },
    { id: 'low', name: 'In the hollow', look: 'It’s very soft, and out of the wind. The ground goes down in the middle, like a bowl, and the leaves at the bottom are still damp.', night: 'Cold air is heavy, and it slid down into the hollow and stayed there all night. By morning, everything was damp, and so was Kreos. A little higher is warmer.', wet: 'All the rain on that side of camp went looking for the lowest place, and found Kreos in it. One sock floated. Water runs downhill, every time.' },
    { id: 'slope', name: 'On the slope', look: 'There’s a lovely view. A pine cone rolled past while Kreos was looking at it.', night: 'Kreos went to sleep at the top end of the tent, and woke up at the bottom end, folded, with the pillow on top. Flat is better than a view.' },
    { id: 'flowers', name: 'In the wildflowers', look: 'It’s flat, and it smells wonderful. Nobody has ever camped here. The ants have a road going through the middle.', night: 'The ants didn’t go around. They went over, all night, in a line. And there’s a flat square now, where there were flowers. Bare ground that’s been used before is kinder to everybody.' },
    { id: 'dead', never: true, name: 'Under the big old tree', look: 'Flat, and nice and shady. The tree has no leaves at all, and no bark on one side. A big branch up there is only just holding on.', night: '' }];
  function campSite(id) { return CAMPSITES.filter(function (q) { return q.id === id; })[0]; }
  function campReady(s) { return !!(s.camp.tent && s.camp.tent.step >= 3); }
  function tentWhy(s) { return !s.camp.met ? 'The tent is Rustig’s. Go and say hello first.' : season(s).id === 'winter' ? 'It’s too cold for the tent. In winter, everybody sleeps in the cabin.' : s.camp.at !== 4 ? 'The tent stays in camp.' : ''; }
  A.campPitch = function (s, id) {
    var q = campSite(id), why = tentWhy(s), c = s.camp, r; if (!q) return no('There’s no spot like that.'); if (why) return no(why); if (c.tent) return no('The tent is up already. Take it down first.');
    if (q.never) { r = no('“Not that one,” said Rustig, and looked up. “A dead branch doesn’t tell you when it’s coming down. Always look up before you look down.”'); r.rustig = true; return r; }
    c.tent = { site: id, step: 1 }; return ok('The poles bent, and the tent stood up. Now it needs pegs, so it stays.');
  };
  // the pegs: which way they lean. out: the top leans away from the tent, so the rope pulls against the ground and can't slip off
  A.campPeg = function (s, way) { var t = s.camp.tent; if (!t || t.step !== 1) return no('There’s nothing to peg down.'); if (way !== 'out') { var r = ok(way === 'in' ? 'The rope slid up the peg and right off the top. Which way does the rope pull?' : 'It held, and then the wind blew once, and it wiggled loose. It needs to lean. Which way?'); r.slip = true; return r; } t.step = 2; return ok('Leaning away from the tent, so the harder the rope pulls, the tighter it holds. The tent didn’t move.'); };
  A.campCover = function (s) { var t = s.camp.tent; if (!t || t.step !== 2) return no('The pegs come first.'); t.step = 3; return ok('The rain cover is on, and pulled tight, so water runs off and doesn’t drip through. It’s a bedroom.'); };
  A.campStrike = function (s) { if (!s.camp.tent) return no('There’s no tent up.'); s.camp.tent = null; return ok('Down it came, and back into a bag that was definitely bigger this morning.'); };
  A.campMorning = function (s) { s.camp.morning = ''; return ok(''); };
  // ---- camp skills (1.81): sections 81, 84, 85 and 86 of docs/design-camp.md. What a child might copy comes from the sources listed there ----
  // camp: bag: { item: true } (null until the first trip with one), told: somebody at home knows about this trip (false again once the bag's story has been told),
  // skill: { bag, fire, water, food: the day }, fire: { step: 0 getting ready, 1 tinder, 2 kindling, 3 stacking, 4 burning, 5 being put out, prep, out: 'wsw' }, cold: the day Kreos last put one out,
  // tri: which side of the fire triangle has been tried, pot: 1 creek water, 2 boiled and hot, 3 safe, cool: when it stops being hot, supper: { box: { thing: true }, shut }, tracks: { item, who }
  var CAMPSKILLS = [{ id: 'bag', name: 'Packing a bag' }, { id: 'fire', name: 'A safe campfire' }, { id: 'water', name: 'Safe water' }, { id: 'food', name: 'Putting food away' }, { id: 'map', name: 'Map and compass' }, { id: 'lost', name: 'What to do if you’re lost' }, { id: 'sky', name: 'Reading the sky' }, { id: 'look', name: 'Look, don’t touch' }];
  function campSkillN(s) { return Object.keys(s.camp.skill).length; }
  function campClear(c) { c.course = null; c.fire = null; c.pot = 0; c.cool = 0; c.supper = null; c.tracks = null; c.brush = 0; c.ticks = null; c.tickon = 0; }
  function campSkill(s, id) { if (s.camp.skill[id]) return false; s.camp.skill[id] = s.day; log(s, 'Learned a camp skill: ' + CAMPSKILLS.filter(function (q) { return q.id === id; })[0].name.toLowerCase() + '.'); return true; }
  // The bag. w: pounds. ten: one of the ten essentials. miss: what the trip has to say when it was left at home
  var BAGMAX = 16, CAMPBAG = [
    { id: 'map', ten: 1, w: 1, name: 'Map and compass', miss: 'Kreos went to check the map, and the map was at home, on the table, being no help at all.' },
    { id: 'sun', ten: 1, w: 1, name: 'Hat and sunscreen', miss: 'The sun found the one koala without a hat. Rustig lent Kreos one. It has holes for antlers.' },
    { id: 'layers', ten: 1, w: 2, name: 'Warm layers', miss: 'It got cold after dark, and the warm layers were at home, keeping a chair warm. Rustig found a blanket.' },
    { id: 'rain', ten: 1, w: 1, name: 'Raincoat', miss: 'It rained, and there was no raincoat in the bag. Rustig’s spare one goes all the way down to Kreos’s feet, and then keeps going.' },
    { id: 'lamp', ten: 1, w: 1, name: 'Headlamp', miss: 'It’s very dark up here without a headlamp. Kreos found the door by walking into it.' },
    { id: 'aid', ten: 1, w: 1, name: 'First-aid kit', miss: 'Kreos had a blister, and nothing to put on it. Rustig had a whole box. Rustig always has a whole box.' },
    { id: 'match', ten: 1, w: 1, name: 'Matches in a dry box, for Rustig', miss: 'Rustig’s matches got wet, and Kreos’s were at home. It took a long time to find the spare ones.' },
    { id: 'tape', ten: 1, w: 1, name: 'Tape and a repair kit', miss: 'A strap came off the bag, and there wasn’t any tape. It’s held on with a sock now.' },
    { id: 'food', ten: 1, w: 2, name: 'Extra food', miss: 'The snacks ran out at the second bend in the trail. Rustig shared. Rustig’s snack was a carrot.' },
    { id: 'water', ten: 1, w: 2, name: 'Full water bottles', miss: 'There was a creek right there, and nothing safe to drink. Next time, Kreos fills the bottles at home.' },
    { id: 'blanket', ten: 1, w: 1, name: 'Emergency blanket', miss: 'Rustig asked to see the emergency blanket. It’s the thing you hope you never open, and it was at home.' },
    { id: 'pillow', w: 1, name: 'A favorite pillow' }, { id: 'book', w: 1, name: 'A good book' }, { id: 'pan', w: 6, name: 'The big iron pan' }, { id: 'cans', w: 5, name: 'Five cans of beans' }, { id: 'rock', w: 4, name: 'A rock Kreos likes' }];
  function bagItem(id) { return CAMPBAG.filter(function (q) { return q.id === id; })[0]; }
  function bagWeight(c) { return CAMPBAG.reduce(function (n, q) { return n + (c.bag && c.bag[q.id] ? q.w : 0); }, 0); }
  function campSky(s) {   // today, and tonight up on the hill. What the bag is packed for
    var f = Math.round(airTemp(s.day)), w = weather(s), id = w ? w.id : '', low = f - 15; return { f: f, low: low, rain: id === 'rain', snow: id === 'snow', cold: low < 55, sun: f >= 70, wind: id === 'leaves' || id === 'hot', id: id };
  }
  A.bagPack = function (s, id) {
    var q = bagItem(id), c = s.camp, r; if (!q) return no('There’s nothing like that to pack.'); if (!campOpen(s)) return no('There’s nowhere to pack for yet.'); c.bag = c.bag || {};
    if (c.bag[id]) { delete c.bag[id]; return ok(''); } if (bagWeight(c) + q.w > BAGMAX) { r = no('That’s too heavy. The bag holds ' + BAGMAX + ' pounds, and Kreos has to carry it for a mile. Something has to stay home.'); return r; }
    c.bag[id] = true; return ok('');
  };
  A.bagTell = function (s) { if (!campOpen(s)) return no('There’s nowhere to go yet.'); s.camp.told = true; return ok('Kreos called home. Now somebody knows it’s the campground, with Rustig, and when to start wondering.'); };
  function bagNight(s, rained) {   // the first night of a trip: one thing that was missed, and the weather picks it if it can. Nobody makes a list of the rest
    var c = s.camp, sky = campSky(s), gone; if (!c.bag || !c.told) return ''; c.told = false; gone = CAMPBAG.filter(function (q) { return q.ten && !c.bag[q.id]; });
    if (!gone.length) return campSkill(s, 'bag') ? 'Everything Kreos needed was in the bag, and so were some things nobody needed. That’s exactly right.' : '';
    var pick = function (id) { return gone.filter(function (q) { return q.id === id; })[0]; }; return (rained && pick('rain') || sky.cold && pick('layers') || sky.sun && pick('sun') || gone.filter(function (q) { return ['rain', 'layers', 'sun'].indexOf(q.id) < 0; })[0] || { miss: '' }).miss;
  }
  // The fire. Rustig is there the whole time, and only Rustig touches a match
  function campLit(s) { return !!(s.camp.fire && s.camp.fire.step >= 4); }
  function fireWhy(s) { var k = campSky(s); return !s.camp.met ? 'The fire is Rustig’s job. Go and say hello first.' : k.rain ? 'It’s raining, and wet wood only sulks. Supper’s on the stove tonight, in the cabin.' : campStorm(s.day) ? hourNow(s) < campStorm(s.day) ? 'Not today. The air’s sticky, and it wouldn’t surprise me if a storm built up this afternoon. Keep an eye on the clouds. Supper’s on the stove tonight, in the cabin.' : 'Everything’s soaked. Wet wood only sulks. Supper’s on the stove tonight, in the cabin.' : k.wind ? (k.id === 'hot' ? 'No fire today. It’s hot, and the grass is dry as paper. One spark could take the whole hill. I’ll make supper inside, on the cabin stove.' : 'Not today. Wind picks up a spark and carries it off, and you never see where it lands. I’ll make supper inside, on the cabin stove.') : ''; }
  A.firePrep = function (s, id) {
    var why = fireWhy(s), F = s.camp.fire, r; if (why) return no(why); if (F && F.step > 0) return no('That’s been done.'); F = s.camp.fire = F || { step: 0, prep: {}, out: '' };
    if (id === 'match') { r = ok('Not yet. The match comes last. What if it got away from us?'); r.wait = true; return r; } if (['ring', 'water', 'shovel'].indexOf(id) < 0) return no('That won’t help.');
    F.prep[id] = true; if (F.prep.ring && F.prep.water && F.prep.shovel) F.step = 1; r = ok({ ring: 'The dry leaves are raked out of the ring, and well away from it. A fire should only have what you give it.', water: 'A full bucket, right beside the ring. If you have to go and look for water, it’s too late.', shovel: 'The shovel’s ready, for stirring the ashes later.' }[id]); r.ready = F.step === 1; return r;
  };
  A.fireLay = function (s, pick) {
    var F = s.camp.fire, r, why = fireWhy(s); if (why) return no(why); if (!F || F.step < 1 || F.step > 3) return no('First things first.'); var want = { 1: 'tinder', 2: 'kindling', 3: 'gaps' }[F.step]; r = ok('');
    if (pick !== want) { r.wrong = true; r.msg = F.step === 1 ? pick === 'logs' ? 'A match held to a log just makes a sad black mark. What catches the fastest?' : 'Closer, but a match burns out before a stick that thick gets going. Smaller.' : F.step === 2 ? pick === 'logs' ? 'Too big, too soon. The little flame would be gone before the log noticed.' : 'More of that would be gone in a minute. The fire needs something a bit bigger to climb onto.' : 'Packed that tight, there’s no way in for the air. It would only smoke.'; return r; }
    F.step++; r.lit = F.step === 4; if (r.lit) log(s, 'Laid a campfire, and Rustig lit it.'); r.msg = r.lit ? 'The sticks lean together like a tent, with room for air in between. Kreos stepped back. Rustig struck one match, and held it low. It caught. Then the bigger wood went on, one piece at a time.' : F.step === 2 ? 'Dry grass, pine needles and tiny twigs. That’s tinder. It catches right away, and it doesn’t last.' : 'Sticks thinner than a thumb. That’s kindling. It burns long enough to get the big pieces going.'; return r;
  };
  A.fireTest = function (s, k) {
    if (!s.camp.fire || s.camp.fire.step !== 4) return no('There’s no fire to learn from.'); var T = { air: 'Rustig lit one twig in a little tin, and put the lid on. The flame shrank, and went blue, and was gone. No air, no fire.', fuel: 'Rustig lit one twig in a little tin, and nobody gave it another. It burned to the end, and then there wasn’t anything left to burn. No fuel, no fire.', heat: 'Rustig lit one twig in a little tin, and poured water on it. Hiss! The water took the heat away. No heat, no fire. That’s the one we’ll use tonight.' }; if (!T.hasOwnProperty(k)) return no('That isn’t one of the three.');
    s.camp.tri[k] = true; var r = ok(T[k]); r.all = Object.keys(s.camp.tri).length === 3; return r;
  };
  // out: water, stir, water, and then feel. It counts once there's been a stir with water before it and after it
  A.fireDouse = function (s, what) {
    var c = s.camp, F = c.fire, r; if (!campLit(s)) return no('There’s no fire to put out.'); if (what === 'w' || what === 's') {
      if (what === 's' && F.out.indexOf('w') < 0) { r = ok('Stirring a fire with no water on it only gives it more air. It perked right up.'); r.up = true; return r; }
      F.step = 5; F.out = (F.out + what).slice(-8); if (/w.*s.*w/.test(F.out)) F.out = 'wsw'; return ok(what === 's' ? 'Kreos stirred, all the way to the bottom. There were red ones hiding under there!' : F.out === 'wsw' ? 'More water. This time it didn’t hiss at all.' : 'Hisssss. A big white cloud of steam. The top looks wet and black.'); }
    if (what !== 'feel') return no('That won’t put it out.'); r = ok(''); if (F.out !== 'wsw') { r.hot = true; r.msg = (F.out ? 'Kreos held the back of a hand above the ashes, not touching. Still warm! There’s heat hiding underneath.' : 'Kreos could feel that one from here. It’s still burning!') + ' If it’s too hot to touch, it’s too hot to leave.'; return r; }
    c.fire = null; c.cold = s.day; r.cold = true; r.learned = campSkill(s, 'fire'); r.msg = 'Kreos held the back of a hand above the ashes, and then a little closer. Cold. Rustig checked, too. Now it’s out.'; return r;
  };
  // once he knows how (1.90.1), it's one tap: the same steps, done properly, without the questions
  A.fireQuick = function (s) {
    var c = s.camp, why = fireWhy(s); if (why) return no(why); if (!c.skill.fire) return no('Kreos is still learning this. One step at a time.'); if (c.at !== 4) return no('The fire ring is back at camp.'); if (campLit(s)) return no('It’s burning already.');
    c.fire = { step: 4, prep: { ring: true, water: true, shovel: true }, out: '' }; log(s, 'Laid a campfire, and Rustig lit it.'); return ok('Kreos raked out the ring, filled the bucket, and laid the fire: small, then bigger, with gaps for the air. He didn’t have to think about it. Rustig struck one match, and it caught.');
  };
  A.fireOutQuick = function (s) {
    var c = s.camp, r; if (!campLit(s)) return no('There’s no fire to put out.'); if (!c.skill.fire) return no('Kreos is still learning this. One step at a time.'); c.fire = null; c.cold = s.day; r = ok('Water, stir, water, and the back of a hand above the ashes. Cold. Rustig checked, too. Now it’s out.'); r.cold = true; r.learned = false; return r;
  };
  // Water. The minute is a real one, so the screen counts it (potTick in game.js)
  function potWhy(s) { return !s.camp.met ? 'That’s Rustig’s pot. Go and say hello first.' : iceCover(s) > 0.25 ? 'The creek is frozen over. There’s plenty of water at the cabin until spring.' : ''; }
  A.campPot = function (s, what) {
    var c = s.camp, r, why = potWhy(s); if (what === 'fill') { if (why) return no(why); if (campTile(s).land !== 'creek') return no('The creek isn’t here.'); if (c.pot) return no('The pot is full already.'); c.pot = 1; return ok('One pot of creek water. It isn’t for drinking yet. Back to camp, to boil it.'); }
    if (what === 'boil') { if (c.pot !== 1) return no('There’s nothing to boil.'); c.pot = 2; c.cool = Math.min(0.7, (s.time || 0) + 0.014); return ok('One full minute at a rolling boil. The germs are dead. Now it has to cool, with the lid on.'); }
    if (what === 'pour') { if (c.pot !== 2) return no('There’s no boiled water yet.'); if ((s.time || 0) < c.cool) return no('It’s still much too hot. Give it a few more minutes.'); c.pot = 3; r = ok('Clean water, in a clean bottle. It tastes a little flat, and a lot like doing it right.'); r.learned = campSkill(s, 'water'); return r; }
    return no('That’s not how you use a pot.');
  };
  // Supper, and then everything with a smell goes in the bear box. smell: does it? who: who comes for it, if it's left out
  var CAMPSMELL = [{ id: 'sandwich', smell: 1, who: 'raccoon', name: 'Half a sandwich' }, { id: 'lamp', name: 'The lantern', no: 'The lantern doesn’t smell of anything. It can stay out.' }, { id: 'soup', smell: 1, who: 'raccoon', name: 'The soup pot' }, { id: 'paste', smell: 1, who: 'raccoon', name: 'Toothpaste' }, { id: 'rope', name: 'A coil of rope', no: 'It smells of rope. Nobody eats rope. It can stay out.' }, { id: 'trash', smell: 1, who: 'raccoon', name: 'The trash bag' }, { id: 'core', smell: 1, who: 'deer', name: 'An apple core' }, { id: 'map', name: 'The trail map', no: 'It’s only paper. It can stay out, as long as it doesn’t rain.' }, { id: 'cream', smell: 1, who: 'raccoon', name: 'Sunscreen' }];
  // no fire today: Rustig says so himself, once, and says where supper is
  function noFire(s) { return s.camp.met && s.camp.at === 4 && s.camp.nofire !== s.day && !campLit(s) && !s.camp.supper ? fireWhy(s) : ''; }
  A.campNoFire = function (s) { var w = noFire(s); if (!w) return no(''); s.camp.nofire = s.day; return ok(w); };
  function supperTime(s) { return !!s.camp.met && !s.camp.supper && (s.time || 0) >= 0.38; }
  function supperFire(s) { return supperTime(s) && !fireWhy(s) && !(s.camp.fire && s.camp.fire.step === 4); }   // the soup is cooked on the campfire. In weather that's too wet or too windy for one, it's on the cabin stove
  function supperWhy(s) { return !s.camp.met ? 'Say hello to Rustig first.' : s.camp.supper ? 'Kreos has had supper.' : !supperTime(s) ? 'It’s too early for supper.' : supperFire(s) ? 'Cold soup is only a puddle with vegetables in it. Supper needs a campfire.' : ''; }
  A.campSupper = function (s) { var why = supperWhy(s), c = s.camp; if (why) return no(why); c.supper = { box: {}, shut: false }; c.tracks = null; return ok((campLit(s) ? 'Vegetable soup, hot off the fire, ' : 'Vegetable soup, from the stove in the cabin, ') + (c.pot === 3 ? 'made with water Kreos boiled. It’s the best soup anybody has ever had.' : 'and half a sandwich each.') + ' Then Rustig looked around at all of it, and sniffed. “Smells good. That’s the trouble. Anything I can smell, somebody else can smell better.”'); };
  A.campBox = function (s, id) {
    var q = CAMPSMELL.filter(function (z) { return z.id === id; })[0], U = s.camp.supper, r; if (!U) return no('There’s nothing to put away.'); if (!q) return no('There’s nothing like that here.'); if (U.shut) return no('The lid is shut for the night.'); if (U.box[id]) return no('That’s in the box already.');
    if (!q.smell) { r = ok(q.no); r.stay = true; return r; } U.box[id] = true; return ok({ sandwich: 'Half a sandwich, into the box.', soup: 'Kreos washed the soup pot, well away from the creek, and put it in the box anyway. It still smells of soup.', trash: 'The trash bag, tied shut. It smells of everything.', paste: 'Toothpaste! It isn’t food, but nobody has told the raccoons.', core: 'The apple core goes in, too. Out here, “it’s only a core” is how it starts.', cream: 'Sunscreen. It smells like a coconut, and that’s close enough.' }[id]);
  };
  A.campShut = function (s) { var U = s.camp.supper; if (!U || U.shut) return no('There’s nothing to shut.'); U.shut = true; return ok('Clunk. No paw can work that latch. Kreos hopes that was everything.'); };
  function supperNight(s) {
    var c = s.camp, U = c.supper, left; if (!U) return ''; c.supper = null; left = CAMPSMELL.filter(function (q) { return q.smell && !U.box[q.id]; })[0];
    if (left) { c.tracks = { item: left.id, who: left.who }; return 'Something was in camp last night. There are tracks in the dirt!'; } return campSkill(s, 'food') ? 'Nobody came in the night. Every bit of supper was in the bear box, and not one nose turned toward camp.' : '';
  }
  A.campWho = function (s, who) {
    var c = s.camp, t = c.tracks, q, r; if (!t) return no('There are no tracks to read.'); r = ok(''); if (who !== t.who) { r.wrong = true; r.msg = 'Look at the shape again, and count the toes.'; return r; } q = CAMPSMELL.filter(function (z) { return z.id === t.item; })[0]; c.tracks = null;
    r.msg = 'A ' + who + '! It came for this: ' + q.name.charAt(0).toLowerCase() + q.name.slice(1) + '. It was still out when Kreos went to bed. It’s funny once. But an animal that learns to eat our food stops looking for its own, and comes too close to people, and that’s dangerous for the animal. Closing the box is how we look after them.'; return r;
  };
  // ----- finding the way (1.82): the yellow blazes, the map and the compass, and what to do when you're lost -----
  // blaze: the day Kreos learned what the paint is. turned: the day the map was turned the right way around. course: { long, at: posts found, n: how many }, courses: finished.
  // lost: 0 not played, 1 stayed put, 2 picked what helps, 3 found
  var LOSTKIT = [{ id: 'whistle', name: 'The whistle', good: true, say: 'It goes on a string around your neck, not in the bag. A whistle carries farther than a voice, and it doesn’t get tired.' }, { id: 'book', name: 'A good book', say: 'It’s nice for the waiting. But nobody ever got found by a book.' }, { id: 'blanket', name: 'The shiny blanket', good: true, say: 'Bright and shiny, and spread out where it can be seen. It keeps the wind off, too.' }, { id: 'rock', name: 'A rock Kreos likes', say: 'It’s a very good rock. It looks exactly like all the other rocks.' }, { id: 'layers', name: 'Warm layers', good: true, say: 'On before you’re cold, not after. Sitting still is chilly work.' }, { id: 'pan', name: 'The big iron pan', say: 'Six pounds of pan. Rustig looked at it for a while, and didn’t say anything.' }];
  A.campBlaze = function (s) { var c = s.camp; if (!c.met) return no('Say hello to Rustig first.'); var r = ok(''); r.first = !c.blaze; c.blaze = c.blaze || s.day; return r; };
  A.mapTurn = function (s, off) { var c = s.camp; if (!c.met) return no('Say hello to Rustig first.'); if (off) { var w = ok('Not quite. The needle always points north, and the N on the map has to point the same way.'); w.again = true; return w; } c.turned = c.turned || s.day; return ok('There! North on the map points to north in the real world. Now, if the creek is on the right on paper, it’s on the right out there, too.'); };
  A.courseGo = function (s, long, n) { var c = s.camp; if (!c.turned) return no('The map comes first.'); if (long && !c.skill.map) return no('The short one comes first.'); if (c.at !== 4) return no('It starts at the campfire.'); if (!(n >= 1 && n <= 8)) return no('Rustig is still putting out the posts.'); c.course = { long: long ? 1 : 0, at: 0, n: n }; return ok(''); };
  A.courseFind = function (s) {
    var c = s.camp, q = c.course, r; if (!q) return no('There’s no course going.'); q.at++; r = ok(q.at < q.n ? 'Post ' + q.at + '!' : 'The last post!'); r.done = q.at >= q.n;
    if (r.done) { c.courses++; r.long = q.long; c.course = null; r.learned = campSkill(s, 'map'); } return r;
  };
  A.courseStop = function (s) { if (!s.camp.course) return no('There’s no course going.'); s.camp.course = null; return ok('Rustig will collect the posts.'); };
  A.lostTry = function (s, what) {   // what: walk, run or stay, then a thing from LOSTKIT, then how many blasts
    var c = s.camp, r, had = c.lostkit || {}; if (!c.met) return no('Say hello to Rustig first.');
    if (c.lost === 0 || c.lost >= 3) { if (what !== 'stay') { r = ok(what === 'run' ? 'Kreos ran, and shouted, and got tired, and got a scratch. The shouting was in a different place every time.' : 'Kreos kept walking. Every minute was a minute farther away.'); r.again = true; return r; } c.lost = 1; c.lostkit = {}; return ok('Kreos stopped, and picked a tree, and stayed beside it.'); }
    if (c.lost === 1) { var K = LOSTKIT.filter(function (q) { return q.id === what; })[0]; if (!K || had[what]) return no('Pick something else.'); had[what] = true; c.lostkit = had; r = ok(K.say); r.good = !!K.good; r.done = LOSTKIT.every(function (q) { return !q.good || had[q.id]; }); if (r.done) c.lost = 2; return r; }
    if (what !== 3) { r = ok(!what ? 'Quiet. That’s a good listen, but nobody knows to listen back yet.' : what < 3 ? 'Somebody might think that was a bird. It takes ' + (3 - what) + ' more to mean something.' : 'Rustig lost count. Three, and then stop, and listen.'); r.again = true; return r; }
    c.lost = 3; c.lostkit = null; r = ok('Three blasts, and then quiet. And then, not very far away, three blasts back.'); r.found = true; r.learned = campSkill(s, 'lost'); return r;
  };
  // ----- reading the sky (1.83): section 88. The clouds are worked out from the weather that is really coming -----
  // sky: how much of the lesson is done, log: [{ d: the day of the guess, wet: rain or snow by the next day?, told: 1 once Kreos has heard how it went }], storm: { d, step: 1 inside, 2 it rumbled again, 3 half an hour of quiet, 4 out again }
  // Afternoon thunderstorms belong to the hills around the camp in summer, so they change nothing at the pond
  var CLOUDS = {
    blue: { name: 'Clear blue', look: 'Nothing up there but blue, and one very high bird.' },
    puffs: { name: 'Small puffy clouds', latin: 'cumulus', look: 'Little white puffs with flat bottoms, and lots of blue in between. They’re wider than they are tall.' },
    wisps: { name: 'High, thin wisps', latin: 'cirrus', look: 'Thin white streaks, very high up, like feathers. They’re made of ice, even in summer.' },
    veil: { name: 'A thin white sheet', latin: 'cirrostratus', look: 'The blue has gone milky. Something thin is pulled over the whole sky, and there’s a pale ring around the sun.' },
    tower: { name: 'A tall, growing tower', latin: 'cumulonimbus', look: 'It was a small puff this morning. Now it’s a mountain, dark underneath and still going up, and the top is spreading out flat.' },
    storm: { name: 'A thunderstorm', latin: 'cumulonimbus', look: 'The tower is right on top of the camp.' },
    rain: { name: 'A thick gray blanket', latin: 'nimbostratus', look: 'Gray, from one side to the other, with no edges anywhere. It’s raining, slowly and steadily, the way that takes all day.' },
    snow: { name: 'A thick gray blanket', latin: 'nimbostratus', look: 'Gray, from one side to the other, with no edges anywhere, and it’s snowing out of it.' }
  };
  var SKYASK = [
    { pic: 'puffs', ask: 'Small and puffy, with flat bottoms, and lots of blue in between. What do these mostly mean?', opts: ['A dry day', 'Rain by tomorrow', 'Thunder'], a: 0, again: 'They’re small, and they’re not growing. There isn’t much in there to fall out.', fact: 'Those are cumulus. When they stay small, it’s a fair day.' },
    { pic: 'veil', ask: 'First there were thin wisps, very high up. Then they spread into a sheet, with a ring around the sun. What’s on the way?', opts: ['Nothing much', 'Rain or snow, by tomorrow', 'A heat wave'], a: 1, again: 'The clouds are getting thicker, and lower. Something’s coming in behind them.', fact: 'Wisps are often the first sign, and a sheet with a ring around the sun means rain or snow is likely within a day. Not always. The sky’s allowed to change its mind.' },
    { pic: 'tower', ask: 'This one was a puff at breakfast. Now it’s taller than a mountain, dark underneath and flat on top. What is it turning into?', opts: ['A thunderstorm', 'Fog', 'A nice evening'], a: 0, again: 'Look how tall it is, and it’s still growing.', fact: 'Cumulonimbus. That’s a thunderstorm. This one doesn’t wait for tomorrow, so stay close to the cabin.' },
    { pic: 'storm', ask: 'There’s a rumble, a long way off. No rain yet. Where do we go?', opts: ['Into the tent', 'Under a big tree', 'Into the cabin'], a: 2, again: 'That won’t stop lightning. We need a real building, with solid walls, and wires and pipes in them, or a car with a hard roof.', fact: 'Into the cabin, right away, at the very first rumble. If you can hear thunder, lightning can already reach you. A tent is only cloth, and a tall tree is the worst place of all.' },
    { pic: 'storm', ask: 'It’s gone quiet, and the sun’s peeking out. When can we go back outside?', opts: ['Right away', 'After 10 minutes', '30 minutes after the last thunder'], a: 2, again: 'Longer than that. A storm can still reach back a long way.', fact: 'Thirty minutes after the last rumble. If it rumbles again, start counting again from zero.' }];
  function dayWeather(day) { var w = weatherOn(day, season({ day: day }).id); return w ? w.id : ''; }
  function wetDay(day) { return /^(rain|snow)$/.test(dayWeather(day)); }
  function skyDice(day, k) { return (Math.imul(day, k) >>> 0) % 100; }
  function campStorm(day) { return season({ day: day }).id === 'summer' && airTemp(day) >= 70 && (Math.imul(day, 1597334677) >>> 8) % 100 < 26 ? 14 + (Math.imul(day, 668265263) >>> 8) % 3 : 0; }   // the hour of the first thunder, or 0
  function stormBusy(s) { var q = s.camp.storm; return !!(s.place === 'camp' && q && q.d === s.day && q.step < 4); }   // Kreos is in the cabin, waiting
  function stormDue(s) { var a = campStorm(s.day), h = hourNow(s), q = s.camp.storm; return s.place === 'camp' && (stormBusy(s) || !!a && h >= a && h < a + 0.75 && !(q && q.d === s.day)); }
  function campClouds(s) {
    var d = s.day, w = dayWeather(d), a = campStorm(d), h = hourNow(s); if (w === 'rain' || w === 'snow') return w;
    if (stormBusy(s) || a && h >= a && h < a + 1.1 && !(s.camp.storm && s.camp.storm.d === d)) return 'storm'; if (a && h >= a - 3 && h < a) return 'tower';
    if (wetDay(d + 1)) return h < 13 ? 'wisps' : 'veil'; if (h < 13 && skyDice(d, 668265263) < 12) return 'wisps';   // now and then the wisps come to nothing, and by the afternoon they've gone
    return skyDice(d, 374761393) < 66 ? 'puffs' : 'blue';
  }
  function skyWhy(s) { var k = campClouds(s); return s.camp.sky < SKYASK.length ? 'Rustig knows a thing or two about clouds. Ask him first.' : k === 'rain' || k === 'snow' ? 'It’s all one gray blanket today, so there’s nothing to read in it about tomorrow.' : k === 'tower' || k === 'storm' ? 'Never mind tomorrow. This one’s about today.' : ''; }
  function skyResult(s, e, today) {   // how a guess turned out: '' not yet, 'dry', 'wet', or 'storm', which doesn't count
    var t = e.d + 1, a = campStorm(t); if (t > today) return ''; if (wetDay(t)) return 'wet'; return !a ? 'dry' : t < today ? 'storm' : '';
  }
  function skyScore(s) { var o = { right: 0, of: 0 }; s.camp.log.forEach(function (e) { var r = skyResult(s, e, s.day); if (r === 'dry' || r === 'wet') { o.of++; if (e.wet === (r === 'wet')) o.right++; } }); return o; }
  function skyTell(s, today) {   // the morning after: how the last guess went
    var e = s.camp.log[s.camp.log.length - 1], r = e && !e.told ? skyResult(s, e, today) : '', out; if (!r) return ''; e.told = 1; if (r === 'storm') return 'Kreos’s guess about the sky doesn’t count this time. That thunderstorm grew in one afternoon, and nobody can see one of those the day before.';
    out = e.wet === (r === 'wet') ? 'Kreos guessed ' + (e.wet ? 'wet' : 'dry') + ', and it was. The clouds told the truth.' : e.wet ? 'Kreos guessed wet, and it stayed dry. The sky changed its mind. Even the people on the radio get that one wrong.' : 'Kreos guessed dry, and it was wet. Look again at what was up there the day before. It’s all in the log.';
    if (campSkill(s, 'sky')) out += ' And that’s how you learn the sky: guess, write it down, and check. Kreos learned a camp skill!'; return out;
  }
  A.skyLook = function (s) { var k = campClouds(s), q = CLOUDS[k], r = ok(q.look); r.id = k; r.name = q.name; r.latin = q.latin || ''; r.news = skyTell(s, s.day); return r; };
  A.skyLesson = function (s, pick) {
    var c = s.camp, q = SKYASK[c.sky], r; if (!c.met) return no('Say hello to Rustig first.'); if (!q) return no('Kreos knows this already.'); if (pick !== q.a) { r = ok(q.again); r.again = true; return r; }
    c.sky++; r = ok(q.fact); r.done = c.sky >= SKYASK.length; if (r.done) log(s, 'Rustig taught Kreos to read the clouds, and what to do at the first thunder.'); return r;
  };
  A.skyGuess = function (s, wet) {
    var c = s.camp, why = skyWhy(s), e; if (why) return no(why); wet = !!wet; e = c.log[c.log.length - 1]; if (e && e.d === s.day) e.wet = wet; else c.log.push({ d: s.day, wet: wet, told: 0 }); c.log = c.log.slice(-30);
    return ok('Written down: ' + (wet ? 'rain or snow' : 'dry') + ' tomorrow. Now it’s up to the sky.');
  };
  A.stormGo = function (s, what) {   // mins: how much of the day it takes
    var c = s.camp, q = c.storm, r; if (!stormDue(s)) return no('There’s no thunder now.');
    if (!stormBusy(s)) {
      if (what !== 'cabin') { r = ok({ tent: 'A tent is only cloth and poles. It keeps rain out, and that’s all it does.', tree: 'Lightning often hits the tallest thing around. Don’t stand next to the tallest thing around.', stay: 'If you can hear it, it can already reach you. It doesn’t matter that it isn’t raining yet.' }[what] || 'Not there.'); r.again = true; return r; }
      c.storm = { d: s.day, step: 1 }; c.at = 4; c.course = null; if (c.fire) c.fire = null; r = ok('Kreos and Rustig went straight into the cabin, and shut the door. They sat away from the windows, and Rustig put out two cups. The rain came down all at once.'); r.mins = 25; return r;
    }
    if (what === 'out') { if (q.step < 3) { r = ok('Not yet. It has to be 30 minutes since the last thunder, not since the rain stopped.'); r.again = true; return r; } q.step = 4; log(s, 'Waited out a thunderstorm in Rustig’s cabin, until 30 minutes after the last thunder.'); r = ok('Thirty minutes of quiet. Outside, everything is dripping, and the air smells green.'); r.out = true; return r; }
    if (what !== 'wait' || q.step > 2) return no('It’s time to go out.'); q.step++; r = ok(q.step === 2 ? 'Rrrrumble. There it was again! Rustig turned the little sand timer back over. “From the start.”' : 'Not a sound. The last of the sand ran through.'); r.rumble = q.step === 2; r.mins = q.step === 2 ? 20 : 15; return r;
  };
  // ----- look, don't touch (1.85): section 92. Poison ivy and what looks like it, a tick check, and the first-aid box -----
  // leaf: how much of the lesson is done, leafn: rounds of the leaf game played, leafrun: right in a row (LEAFWIN is enough, for good), brush: 1 if Kreos has been in the grass or the leaves since the last check,
  // ticks: { spot: true } while a check is going on, tickon: 1 if there's a tick waiting for Rustig, tickn: checks finished, aid: how much of the blister is looked after
  var LEAFWIN = 3, LEAFASK = [
    { pic: 'ivy!', ask: 'This is poison ivy. Its leaves grow in little bunches. How many leaves are in one bunch?', opts: ['Two', 'Three', 'Five'], a: 1, again: 'Count the big bunch, on the right.', fact: 'Three. Now see where the arrow is? The leaf in the middle has a little stem of its own. The two on the sides don’t. That’s poison ivy. It’s green in summer and red in fall, and touching it gives most people an itchy rash.' },
    { pic: 'creeper!', ask: 'This one climbs the very same trees. Count the leaves in one bunch. Is it poison ivy?', opts: ['Yes', 'No, it has five'], a: 1, again: 'Count again, all the way around one bunch.', fact: 'Five. That’s Virginia creeper. But a young one can have three, the sneak. So here’s the rule: if you’re not sure, leave it be.' },
    { pic: 'elder!', ask: 'Three leaves in a bunch again! But this is a baby tree, called a box elder. Look at the circles. How do its bunches grow?', opts: ['In twos, right across from each other', 'One at a time'], a: 0, again: 'Look inside a circle. There’s a bunch on this side, and a bunch on that side.', fact: 'In twos, right across from each other. On poison ivy, they take turns: one on this side, and then, higher up, one on that side.' },
    { pic: 'wash', ask: 'Say you brushed against poison ivy anyway. It happens. What do you do first?', opts: ['Wait and see if it itches', 'Rub it with a leaf', 'Wash, right away'], a: 2, again: 'It’s an oil, and it’s on you now. By the time it itches, it’s too late to get it off.', fact: 'Soap and lots of water, right away, and tell a grown-up. The oil sticks to clothes, too, so those get washed. And it never goes on a campfire. The smoke can hurt your lungs.' },
    { pic: 'berries', ask: 'Shiny red berries, and a bird was just eating them. Can we have some?', opts: ['Yes, the bird’s fine', 'Only a small one', 'No, they’re for looking at'], a: 2, again: 'A bird’s insides aren’t like yours. Plenty of things that feed a bird would make you sick.', fact: 'Wild berries and mushrooms are for looking at. Lunch is in the cabin.' },
    { pic: 'thumb', ask: 'Now animals. Hold your arm out straight, thumb up, and shut one eye. Which one is far enough away?', opts: ['A', 'B'], a: 1, again: 'In that one there’s deer sticking out all around the thumb. Back up.', fact: 'If your thumb hides the whole animal, you’re giving it room. If it doesn’t, back away slowly. For a bear, it’s 100 yards at least. That’s a whole football field.' }];
  var LEAFKINDS = {
    ivy: { name: 'Poison ivy', why: 'Three leaves in a bunch, and the middle one has a little stem of its own. The bunches take turns up the stem.' }, ivyred: { name: 'Poison ivy, in fall', why: 'It turns red in fall, but it’s still three leaves in a bunch, and the middle one still has a little stem of its own.' },
    creeper: { name: 'Virginia creeper', why: 'That one has five leaves in a bunch.' }, elder: { name: 'Box elder', why: 'On that one, the bunches grow in twos, right across from each other.' }, bramble: { name: 'A raspberry bush', why: 'That one has prickles all along its stem, and edges like a saw.' }
  };
  var TICKSPOTS = [{ id: 'hair', name: 'In the fur on top' }, { id: 'ears', name: 'In and around the ears' }, { id: 'arms', name: 'Under the arms' }, { id: 'belly', name: 'The belly button' }, { id: 'waist', name: 'Around the waist' }, { id: 'knees', name: 'Behind the knees' }];
  var AIDASK = [
    { pic: 'heel', ask: 'It’s hot, and it’s rubbing, and there’s a small bubble starting. What do we do?', opts: ['Keep walking', 'Pop it', 'Stop, and look after it'], a: 2, again: 'That’ll make it worse. Skin is the best bandage there is, so we want it whole.', fact: 'Good. A hot, sore spot is a blister getting started. Stop early, and it stays small. And we don’t pop it.' },
    { pic: 'heel', ask: 'Hands washed, heel washed, all dry. Now, what keeps the boot from rubbing on it?', opts: ['A soft ring of padding around it', 'A tighter boot', 'A rock Kreos likes'], a: 0, again: 'It needs something soft, and it needs some room in the middle.', fact: 'A ring, like a doughnut, with the blister in the hole. Then a bandage over the top, not too tight. Now the boot pushes on the ring.' },
    { pic: 'aided', ask: 'That’ll do it. It should get better by itself in a week or two. When would you tell a grown-up about it?', opts: ['Never', 'If it gets redder, or hotter, or more sore'], a: 1, again: 'Sometimes a small thing turns into a bigger thing. Somebody should know.', fact: 'If it gets redder, or hotter, or hurts more, that’s for a grown-up, and maybe a doctor. This box is only for small things.' }];
  function lookSkill(s) { var c = s.camp; return c.leaf >= LEAFASK.length && c.leafrun >= LEAFWIN && c.tickn > 0 && c.aid >= AIDASK.length && campSkill(s, 'look'); }
  function askStep(s, L, key, pick) {   // one question of a lesson: the right answer moves it on, and a wrong one is only a reason to look again
    var c = s.camp, q = L[c[key]], r; if (!c.met) return no('Say hello to Rustig first.'); if (!q) return no('Kreos knows this already.'); if (pick !== q.a) { r = ok(q.again); r.again = true; return r; }
    c[key]++; r = ok(q.fact); r.done = c[key] >= L.length; r.learned = lookSkill(s); return r;
  }
  A.leafLesson = function (s, pick) { return askStep(s, LEAFASK, 'leaf', pick); };
  function leafRound(s) {   // three plants, and one of them is poison ivy. The same three until somebody picks
    var n = s.camp.leafn, h = function (k) { return (Math.imul(n * 37 + s.cave.seed % 9973 + 11, k) >>> 9) % 6; }, L = ['creeper', 'elder', 'bramble']; L.splice(h(668265263) % 3, 1); if (h(374761393) % 2) L.reverse(); L.splice(h(1597334677) % 3, 0, n % 3 === 2 ? 'ivyred' : 'ivy'); return L;
  }
  A.leafPick = function (s, i) {
    var c = s.camp, L = leafRound(s), k = L[i], r; if (c.leaf < LEAFASK.length) return no('Rustig’s drawings come first.'); if (!k) return no('Pick one of the three.'); r = ok(LEAFKINDS[k].why); r.kind = k; r.right = /^ivy/.test(k); r.was = L; c.leafn++;
    if (r.right) { var had = c.leafrun >= LEAFWIN; c.leafrun = Math.min(LEAFWIN, c.leafrun + 1); r.done = !had && c.leafrun >= LEAFWIN; r.learned = lookSkill(s); } else { if (c.leafrun < LEAFWIN) c.leafrun = 0; var v = L.filter(function (q) { return /^ivy/.test(q); })[0]; r.msg += ' The poison ivy was ' + 'ABC'.charAt(L.indexOf(v)) + '. ' + LEAFKINDS[v].why; }
    return r;
  };
  function tickDue(s) { return !!(s.camp.met && s.camp.at === 4 && s.place === 'camp' && (s.camp.brush || s.camp.ticks)); }
  function tickSpot(s) { var c = s.camp, h; if (!c.tickn) return 'knees'; h = Math.imul(c.tickn * 131 + s.cave.seed % 9973, 374761393) >>> 7; return h % 100 < 30 ? TICKSPOTS[(h >>> 8) % TICKSPOTS.length].id : ''; }   // the first check always finds one, so Kreos learns what to do
  A.tickLook = function (s, id) {
    var c = s.camp, q = TICKSPOTS.filter(function (z) { return z.id === id; })[0], r; if (!tickDue(s)) return no('Kreos has been checked already.'); if (!q) return no('Pick a place to look.'); if (c.tickon) return no('There’s a tick to deal with first.'); c.ticks = c.ticks || {}; if (c.ticks[id]) return no('Kreos looked there already.');
    c.ticks[id] = true; if (tickSpot(s) === id) { c.tickon = 1; r = ok('There! A tiny dark dot, no bigger than a poppy seed. And it has legs.'); r.found = true; return r; } return tickEnd(s, ok('Nothing there but fur.'));
  };
  function tickEnd(s, r) { var c = s.camp; if (!TICKSPOTS.every(function (q) { return c.ticks[q.id]; })) return r; c.ticks = null; c.brush = 0; c.tickn++; r.done = true; r.learned = lookSkill(s); if (c.tickn === 1) log(s, 'Did a tick check after a walk, from top to toe.'); return r; }
  A.tickOff = function (s, what) {
    var c = s.camp, r; if (!c.tickon) return no('There’s no tick.'); if (what !== 'tell') { r = ok(what === 'wait' ? 'It won’t get bored and leave. The longer it stays, the worse it is for you.' : 'If you squeeze it or twist it, a piece can break off and stay behind. This is a job for a grown-up with tweezers.'); r.again = true; return r; }
    c.tickon = 0; return tickEnd(s, ok('Rustig took the thin tweezers, held the tick close to the skin, and pulled straight up, slowly. Out it came. Then soap and water, for the spot and for everybody’s hands.'));
  };
  function aidWhy(s) { var c = s.camp; return !c.met ? 'Say hello to Rustig first.' : c.aid >= AIDASK.length ? 'Kreos’s heel is fine now.' : !c.aid && Object.keys(c.seen).length < 4 ? 'Nobody needs it right now. That’s the best thing a first-aid box can hear.' : ''; }
  A.aidStep = function (s, pick) { var why = aidWhy(s); if (why) return no(why); var r = askStep(s, AIDASK, 'aid', pick); if (r.done) log(s, 'Rustig and Kreos looked after a blister, with the first-aid box.'); return r; };
  function campNight(s, rained) {   // where Kreos slept, and how it went
    if (campStorm(s.day)) rained = true; var c = s.camp, q = campReady(s) && campSite(c.tent.site), id = q ? q.id : 'cabin', first = !c.nights; c.nights++; c.slept[id] = s.day; c.at = 4;
    c.morning = q ? rained && q.wet || q.night : 'Kreos slept on the spare bunk in Rustig’s cabin. It smelled of pine trees and old maps, and somebody had already put the kettle on.';
    if (q && !q.ok) c.morning += '\n\nThe tent’s still standing. It could come down, and go somewhere better today.'; else if (!q && c.tent) c.morning = 'The tent wasn’t finished, so Kreos slept on the spare bunk in Rustig’s cabin. ' + (c.tent.step === 1 ? 'It still needs pegs, and then the rain cover.' : 'It only needs the rain cover.');   // the tent stays where it is, until somebody takes it down
    if (s.realm && s.realm.elf.tell) { s.realm.elf.tell = 0; c.morning = 'What a dream. Lanterns, and somebody with long ears. Kreos rubbed his eyes, and something was in his paw. It was a leaf, and it was silver.\n\n“That’s not from any tree I know,” said Rustig, for quite a long time. “I’d hold on to that.”\n\nTake it home. And any time Kreos goes to bed, wherever that is, he can dream his way back.'; }
    var more = [bagNight(s, rained), supperNight(s), skyTell(s, s.day + 1)].filter(Boolean); if (more.length) c.morning += '\n\n' + more.join('\n\n'); c.fire = null; c.pot = 0; c.cool = 0; c.course = null;
    log(s, (first ? 'The first night at the campground. ' : 'A night at the campground. ') + c.morning); return c.morning;
  }
  // ---- the bus to the city (1.27) ----
  // Vinnig brings the news. The timetable is real (hours of the day): Kreos waits for the next bus, and the clock moves on to it. The fare is for
  // there and back, so nobody can get stuck. If he misses the last one, he sleeps on Vinnig's sofa and takes the first bus home
  var BUS = { fare: 10, out: [8, 10, 12, 14, 16, 18], back: [9, 11, 13, 15, 17, 19, 21], ride: 0.5, stops: ['home', 'market', 'shops'] };
  var HOTEL_EMPTY = ['', '', '', '', '', '', '', '', '', '', '', '', '', '', ''];
  function freshCity() { return { news: 0, trips: 0, rode: 0, nobike: 0, met: {}, tries: {}, day: 0, today: 0, run: { best: 0, stars: 0, n: 0, who: 'KRE', board: [] }, finds: {}, time: {}, hotel: freshHotel(), room: { d: 0, at: '' }, ate: {}, look: {}, trash: {}, note: 0, sort: { n: 0, best: 0, day: 0, bag: 0 }, slice: { met: 0, dough: 0, mixes: 0, mixed: 0, n: 0, best: 0, day: 0 }, fork: { met: 0, n: 0, best: 0, day: 0 }, lib: { card: 0, read: {}, done: {}, out: {}, glow: 0 }, mus: { met: 0, lent: 0, arch: {}, book: 0, old: {}, model: 0 }, civ: { tour: {}, cases: [], n: 0, permit: null, shows: 0, call: {}, badge: {}, pole: { n: 0, best: 0 } }, swing: 0, dino: { n: 0, lost: 0, watch: 0, best: 0 } }; }
  function busOpen(s) { return !!s.city.news; }
  function hourNow(s) { return 5 + (s.time || 0) * 24; }
  function nextBus(s) { var h = hourNow(s) - 0.02; return (s.place === 'city' ? BUS.back : BUS.out).filter(function (q) { return q >= h; })[0] || 0; }
  function busWhy(s) { return !busOpen(s) ? 'No bus stops here yet.' : !nextBus(s) ? s.place === 'city' ? 'The last bus home has gone. There’s a hotel on Restaurant Row, and Vinnig has a very comfortable sofa.' : 'The last bus to the city has gone for today.' : s.place !== 'city' && s.coins < BUS.fare ? 'A ticket, there and back, costs ' + BUS.fare + ' coins.' : ''; }
  A.busRide = function (s, to) {   // to: on the way back, the bus stops at home, the market and the shops
      // wait: how long until the bus, and then how long it takes, in hours
    var why = busWhy(s); if (why) return no(why); var h = nextBus(s), r = ok(''), out = s.place !== 'city'; r.wait = Math.max(0, h - hourNow(s)) + BUS.ride; r.out = out; if (!out && busHome(s)) pay(s, 'bus', -busHome(s), { w: 'farm', x: 'Bus home, with the bike on the rack' }); r.bike = out ? canRide(s) : bikeInCity(s); s.city.rode = 0; s.city.nobike = out && !r.bike ? 1 : 0;   // bike: is it on the rack at the front?

    if (out) { pay(s, 'bus', -BUS.fare, { w: 'farm', x: 'Bus to the city' }); s.city.trips++; r.first = s.city.trips === 1; if (r.first) log(s, 'Kreos took the bus to the city for the first time.'); } dropStick(s); r.to = s.place = out ? 'city' : BUS.stops.indexOf(to) >= 0 ? to : 'shops'; r.msg = out ? 'The city! The clock on the tower says when to go home.' : { home: 'Home again!', market: 'Here’s the market.', shops: 'Back at the shopping center.' }[r.to]; return r;
  };
  // or by bike (1.67): 6 miles from the house at 12 miles an hour is half an hour. The market and the shops are a mile and two miles farther on. It's free, and there's no timetable.
  // Only by daylight, never in snow, and after one trip on the bus to learn the way. rode: Kreos came to the city by bike today
  var BIKETRIP = { miles: 6, far: { market: 7, shops: 8 }, mph: 12, backFare: 5 };
  function bikeMiles(s, to) { return BIKETRIP.far[s.place === 'city' ? to : s.place] || BIKETRIP.miles; }   // to: where to, on the way back
  function bikeHours(s, to) { return bikeMiles(s, to) / BIKETRIP.mph; }
  function bikeInCity(s) { return !!s.wheels.bike && !s.city.nobike; }   // nobike: it stayed at home, in the garage, because of the snow
  function bikeWhy(s, to) { var d = daylight(s), t = s.time || 0; return !s.wheels.bike ? 'Kreos needs a bike for that.' : s.place === 'camp' ? 'The bike is at home, in the garage.' : s.place === 'city' && !bikeInCity(s) ? 'The bike is at home, in the garage.' : s.place === 'forest' || s.place === 'cave' ? 'Kreos has to come out of the woods first.' : !s.city.trips ? 'Kreos doesn’t know the way yet. The bus goes there first.' : !canRide(s) ? 'It’s too slippery to ride in the snow.' : t < d.rise ? 'It’s still dark out. Kreos can ride once the sun is up.' : t + bikeHours(s, to) / 24 > d.set ? 'It would be dark before Kreos got there. The bus is safer now.' : ''; }
  A.bikeCity = function (s, to) {
    var why = bikeWhy(s, to), miles = bikeMiles(s, to), out = s.place !== 'city', r; if (s.cave.dream) return no('Kreos is dreaming. Wake up first.'); if (why) return no(why); dropStick(s); r = ok(''); r.out = out; r.wait = miles / BIKETRIP.mph; r.miles = miles; s.city.rode = out ? 1 : 0; s.city.nobike = 0; if (out) s.city.trips++;
    r.to = s.place = out ? 'city' : BUS.stops.indexOf(to) >= 0 ? to : 'home'; r.msg = out ? 'The city! ' + miles + ' miles in ' + Math.round(r.wait * 60) + ' minutes.' : { home: 'Home again!', market: 'Here’s the market.', shops: 'Back at the shopping center.' }[r.to]; return r;
  };
  function busHome(s) { return s.city.rode ? Math.min(BIKETRIP.backFare, Math.max(0, Math.floor(s.coins))) : 0; }   // a ticket one way, if Kreos came by bike. Nobody is ever left behind for want of a coin
  A.citySofa = function (s) { s.city.rode = 0; s.city.nobike = 0;  s.place = 'home'; return ok(s.city.hotel.open ? 'Kreos slept in the hotel, in the room with the best view of the clock, and took the first bus home in the morning.' : 'Kreos missed the last bus, so he slept on Vinnig’s sofa and took the first one home in the morning.'); };
  // the city park (1.33; an open place to wander since 1.61). Six things to find, and since 1.61 each of them is under a piece of trash
  var CITYFINDS = [
    { id: 'key', name: 'An old brass key', text: 'It has a tiny clock on the handle. It must open something tall.' }, { id: 'mitten', name: 'One red mitten', text: 'Kwaai has been looking for it since last winter. The other one has been very patient.' },
    { id: 'feather', name: 'A blue feather', text: 'Nobody in the city has ever seen a bird that color. Yet.' }, { id: 'bottle', name: 'A message in a bottle', text: '“Dear whoever finds this: hello! I threw this in a hundred years ago. Is there still a fountain?”' },
    { id: 'clover', name: 'A four-leaf clover', text: 'Kreos counted the leaves twice, and then put it somewhere safe.' }, { id: 'acorn', name: 'A very old acorn', text: 'It’s heavier than it looks. It feels as if it’s waiting for the right spot, or the right time.' }];
  // x, y: where it lies in the park (game.js draws it). gain: a coin for cans and bottles, building material for boards, as in the garage. find: what's underneath.
  // Never change the order: a save remembers each piece by its number
  var PARKTRASH = [
    { kind: 'can', x: 842, y: 1262, gain: 'coin', text: 'A squashed can. Into the recycling: +1 coin.' }, { kind: 'paper', x: 1096, y: 1336, text: 'Somebody’s shopping list. They needed eggs. They really, really needed eggs.' },
    { kind: 'leaves', x: 262, y: 1172, find: 'acorn', text: 'A soggy pile of leaves, and a sandwich wrapper having a nice time in it.' }, { kind: 'box', x: 566, y: 1330, text: 'Half a cardboard box. It says THIS WAY UP. It wasn’t.' },
    { kind: 'bottles', x: 734, y: 1010, gain: 'coin', text: 'Two bottles, clinking. Into the recycling: +1 coin.' }, { kind: 'boards', x: 232, y: 760, gain: 'wood', text: 'Some good old boards: +1 building material.' },
    { kind: 'bag', x: 250, y: 474, find: 'mitten', text: 'An empty chip bag. It crunched, and Kwaai looked up.' }, { kind: 'can', x: 660, y: 566, gain: 'coin', text: 'A can, right under the slide. Into the recycling: +1 coin.' },
    { kind: 'paper', x: 800, y: 330, find: 'clover', text: 'An old newspaper. The weather in it was lovely.' }, { kind: 'tire', x: 456, y: 286, gain: 'coin', text: 'A tire! Kreos rolled it all the way to the recycling truck: +1 coin.' },
    { kind: 'string', x: 1084, y: 560, find: 'bottle', text: 'A big tangle of string and river weed, right on the bank.' }, { kind: 'boards', x: 1052, y: 1150, gain: 'wood', text: 'Part of an old fence: +1 building material.' },
    { kind: 'box', x: 1446, y: 268, find: 'feather', text: 'A box that used to have a kite in it.' }, { kind: 'bag', x: 1874, y: 330, text: 'A bread bag. The ducks say they don’t know anything about it.' },
    { kind: 'bottles', x: 1800, y: 690, gain: 'coin', text: 'Three bottles, standing in a row. Into the recycling: +1 coin.' }, { kind: 'can', x: 1452, y: 938, gain: 'coin', text: 'A can, all the way out here. Into the recycling: +1 coin.' },
    { kind: 'leaves', x: 1838, y: 1010, find: 'key', text: 'A heap of leaves and old ribbon, right behind the roses.' }, { kind: 'paper', x: 1590, y: 1330, text: 'A paper airplane. It must have been a really good throw.' }];
  function trashLeft(s) { return PARKTRASH.filter(function (T, i) { return !s.city.trash[i]; }).length; }
  A.parkTidy = function (s, i) {   // one piece, in any order. Whatever is under it is Kreos's, unless he found it before 1.61
    i = Math.floor(Number(i)); var T = PARKTRASH[i], C = s.city, f, r; if (!T) return no('Nothing there.'); if (C.trash[i]) return no('Kreos already picked that up.'); C.trash[i] = s.day; if (T.gain === 'wood') s.inv.materials += 1; else if (T.gain === 'coin') pay(s, 'recycling', 1);
    r = ok(T.text); r.gain = T.gain || ''; f = T.find && !C.finds[T.find] ? CITYFINDS.filter(function (z) { return z.id === T.find; })[0] : null; if (f) { C.finds[f.id] = s.day; r.find = f; r.all = CITYFINDS.every(function (z) { return C.finds[z.id]; }); log(s, 'Found something in the city park: ' + f.name.toLowerCase() + '.'); }
    r.left = trashLeft(s); r.clean = !r.left; if (r.clean) { pay(s, 'recycling', 10); log(s, 'Cleaned up the whole city park.'); } return r;
  };
  // the sorting station in the park (1.62): a load of trash comes down a belt, and each thing goes to the landfill or the recycling. bin: l or r. why: the reason, told either way
  var SORT = { load: 12, need: 5, most: 6, things: [
    { id: 'can', bin: 'r', name: 'Empty soda can', why: 'Metal can be melted down and made into a new can.' }, { id: 'glass', bin: 'r', name: 'Glass bottle', why: 'Glass can be melted and used again and again.' }, { id: 'news', bin: 'r', name: 'Old newspaper', why: 'Clean, dry paper gets mashed up and made into new paper.' }, { id: 'box', bin: 'r', name: 'Flat cardboard box', why: 'Clean cardboard makes more cardboard.' }, { id: 'jug', bin: 'r', name: 'Empty milk jug', why: 'This kind of plastic can be made into new things.' },
    { id: 'tin', bin: 'r', name: 'Rinsed soup can', why: 'It’s metal, and it’s clean. Rinsing it was a good idea.' }, { id: 'jar', bin: 'r', name: 'Clean jam jar', why: 'It’s glass, and there’s no jam left in it.' }, { id: 'water', bin: 'r', name: 'Empty water bottle', why: 'Empty plastic bottles can be made into new things.' }, { id: 'mag', bin: 'r', name: 'Old magazine', why: 'Shiny paper is still paper.' }, { id: 'cereal', bin: 'r', name: 'Empty cereal box', why: 'It’s thin cardboard, and it’s clean.' },
    { id: 'pizza', bin: 'l', name: 'Greasy pizza box', why: 'Grease soaks into the cardboard and spoils the new paper.' }, { id: 'chips', bin: 'l', name: 'Empty chip bag', why: 'It’s plastic and metal stuck together, and they won’t come apart.' }, { id: 'mug', bin: 'l', name: 'Broken mug', why: 'Mugs don’t melt the way bottles do. One can spoil a batch of glass.' }, { id: 'tissue', bin: 'l', name: 'Used tissue', why: 'It’s dirty, and too thin to make into new paper.' }, { id: 'foam', bin: 'l', name: 'Foam cup', why: 'It’s mostly air. Most towns can’t recycle it.' },
    { id: 'candy', bin: 'l', name: 'Candy wrapper', why: 'It’s so small and light that the machines can’t catch it.' }, { id: 'lights', bin: 'l', name: 'Broken string lights', why: 'They wind around the sorting machines and stop them.' }, { id: 'brush', bin: 'l', name: 'Old toothbrush', why: 'It’s small, and made of a few things stuck together.' }, { id: 'straw', bin: 'l', name: 'Plastic straw', why: 'It’s so thin that it falls right through the machines.' }, { id: 'sack', bin: 'l', name: 'Plastic shopping bag', why: 'It gets tangled in the machines. Some stores take them back, though.' }] };
  function sortWhy(s) { return PARKTRASH.length - trashLeft(s) < SORT.need && !s.city.sort.n ? 'Nothing to sort yet. Pick up ' + SORT.need + ' pieces of trash in the park first.' : ''; }
  function sortLoad(s) {   // today's load, half for each bin, in a mixed-up order. The same save on the same day always gets the same one, and the next load is different
    var r = seeded(Math.imul(s.day * 41 + s.city.sort.n + 7, 2654435761) >>> 0), mix = function (L) { L = L.slice(); for (var i = L.length - 1; i > 0; i--) { var j = Math.floor(r() * (i + 1)), q = L[i]; L[i] = L[j]; L[j] = q; } return L; }, of = function (b) { return mix(SORT.things.filter(function (T) { return T.bin === b; })).slice(0, SORT.load / 2); }; return mix(of('l').concat(of('r'))).map(function (T) { return T.id; });
  }
  A.sortDone = function (s, first) {   // the whole load is in the right bins. first: how many went right the first time
    var why = sortWhy(s), G = s.city.sort, r, pd; if (why) return no(why); first = clamp(Math.floor(first) || 0, 0, SORT.load); pd = G.day === s.day ? 0 : Math.max(1, Math.min(SORT.most, Math.ceil(first / 2))); r = ok(first + ' of ' + SORT.load + ' in the right bin the first time.'); r.best = first > G.best && G.n > 0; r.coins = pd; r.first = !G.n; r.perfect = first === SORT.load;
    G.n++; G.best = Math.max(G.best, first); G.bag = PARKTRASH.length - trashLeft(s); G.day = s.day; if (pd) pay(s, 'recycling', pd); if (r.first) log(s, 'Sorted a whole load of trash at the city park.'); return r;
  };
  // ---- the museum (1.68). Open from the start, half empty. mus: { met: the day Kreos met Stof, lent: the day the thing from the garage was lent, arch: { stones: the day that arch first stood } } ----
  // An arch: a half circle, 180 degrees, shared by an odd number of equal stones, so that one of them is the keystone. picks: the angles to choose from
  var ARCHES = { 5: [30, 36, 45], 9: [18, 20, 25], 15: [10, 12, 15] };
  function archCheck(n, deg, put, sides) {   // the wooden support is pulled away: does it stand? why: what was wrong
    var sum = n * deg, over = sum - 180; return { sum: sum, over: over, why: put < n ? 'key' : over < 0 ? 'gap' : over > 0 ? 'fat' : !sides ? 'sides' : '', stands: put >= n && !over && !!sides };
  }
  A.archTest = function (s, n, deg, put, sides) {
    var L = ARCHES[n], q, r; if (!L || L.indexOf(deg) < 0) return no('Pick the stones first.'); if (!(put > 0)) return no('There’s nothing to test yet.'); q = archCheck(n, deg, Math.min(n, put), sides); r = ok(''); Object.assign(r, q);
    if (q.stands) { r.first = !archDone(s); if (!s.city.mus.arch[n]) s.city.mus.arch[n] = s.day; if (r.first) log(s, 'Built an arch at the museum, and it stood up by itself.'); } return r;
  };
  function archDone(s) { return Object.keys(s.city.mus.arch).length; }   // more than 0: Kreos knows how an arch works
  A.musMeet = function (s) { if (s.city.mus.met) return no('Kreos and Stof have met.'); s.city.mus.met = s.day; return ok('Stof waved, and a small cloud of dust came off.'); };
  // Old Town (1.73). book: the day Stof found the sketchbook, old: { what Kreos drew a hundred years ago: the day }, model: how many of the scale models are on the table
  var MUOLD = ['hats', 'bread', 'wheels', 'tower', 'bridge', 'lot'], MUSCALE = 50, MUMODELS = [{ id: 'hats', name: 'hat shop', way: 'tall', m: 5, cm: 10, pick: [5, 10, 50] }, { id: 'bridge', name: 'bridge', way: 'long', m: 12, cm: 24, pick: [12, 60, 24] }, { id: 'tower', name: 'clock tower', way: 'tall', m: 20, cm: 40, pick: [40, 100, 20] }];
  A.musBook = function (s) { if (!s.city.mus.met) return no('Kreos hasn’t met Stof yet.'); if (s.city.mus.book) return no('Kreos has the sketchbook.'); s.city.mus.book = s.day; log(s, 'Stof found the sketchbook, and gave it to Kreos.'); return ok('Kreos has a sketchbook! It smells a little of cheese.'); };
  A.musDraw = function (s, id) {
    var u = s.city.mus, r; if (MUOLD.indexOf(id) < 0) return no('There’s nothing to draw there.'); if (!u.book) return no('Kreos has nothing to draw in.'); if (!s.city.time.era1) return no('Kreos would have to be there to draw it.'); if (u.old[id]) return no('Kreos has drawn that already.');
    u.old[id] = s.day; var n = Object.keys(u.old).length; r = ok(n === MUOLD.length ? 'That’s all six! Old Town is full.' : 'Drawn! ' + n + ' of ' + MUOLD.length + ' for the museum.'); r.all = n === MUOLD.length; if (r.all) log(s, 'Drew the whole old town for the museum.'); return r;
  };
  A.musModel = function (s, cm) {
    var u = s.city.mus, q = MUMODELS[u.model], r; if (!q) return no('All three models are on the table.'); if (+cm !== q.cm) return no(cm * MUSCALE < q.m * 100 ? '“Hmm,” said Stof. “' + cm + ' × 50 is ' + cm * MUSCALE + ' centimeters. That’s too small. The real one is ' + q.m * 100 + '.”' : '“Hmm,” said Stof. “' + cm + ' × 50 is ' + cm * MUSCALE + ' centimeters. That’s too big. The real one is only ' + q.m * 100 + '.”');
    u.model++; r = ok('“' + q.cm + ' centimeters!” said Stof. “' + q.cm + ' × 50 is ' + q.m * 100 + ', so it’s right.” Stof put the ' + q.name + ' on the table, very carefully, and only sneezed once.'); r.all = u.model === MUMODELS.length; if (r.all) log(s, 'Finished the model town at the museum.'); return r;
  };
  function lendWhy(s) { return s.city.mus.lent ? 'It’s in the case already.' : !s.house.find ? 'Kreos has nothing to lend yet.' : treasureReady(s) ? 'Kreos still needs the map. There’s an X on it, and nobody has dug there yet.' : ''; }
  A.musLend = function (s) { var why = lendWhy(s); if (why) return no(why); s.city.mus.lent = s.day; return ok(FINDS[s.house.find].name + ' is in the museum now. The card says “Lent by Kreos.”'); };
  A.musBack = function (s) { if (!s.city.mus.lent) return no('Nothing of Kreos’s is in the case.'); s.city.mus.lent = 0; return ok(FINDS[s.house.find] ? FINDS[s.house.find].name + ' is going home.' : 'The case is empty again.'); };
  // ---- the library (1.64). It opens once the red book is back on its shelf. What it holds is in library.js; what Kreos has read, and taken home, is here ----
  // lib: { card: the day he got it, read: { book: pages seen }, done: { book: the day he finished it }, out: { book: the day he borrowed it }, glow: the day he found the one that won't open }
  var LIBMOST = 3;
  function libOpen(s) { return !!s.city.time.shelve; }
  function libBook(id) { return LIBRARY.BOOKS.filter(function (b) { return b.id === id; })[0]; }
  function libPages(s, id) { var b = libBook(id); return !b ? [] : b.shelf ? Array.apply(null, Array(b.n)).map(function () { return ''; }) : b.pages.filter(function (p) { return typeof p === 'string' || (!p.needs || s.city.time[p.needs]) && (!p.until || !s.city.time[p.until]); }).map(function (p) { return typeof p === 'string' ? p : p.t; }); }
  function libDone(s) { return LIBRARY.BOOKS.filter(function (b) { return s.city.lib.done[b.id]; }).length; }
  function libFresh(s, id) { var L = s.city.lib; return !!L.done[id] && L.read[id] < libPages(s, id).length; }   // finished once, and there's a page now that wasn't there then
  A.libCard = function (s) { if (!libOpen(s)) return no('The library isn’t open yet.'); if (s.city.lib.card) return no('Kreos has a library card already.'); s.city.lib.card = s.day; log(s, 'Got a library card.'); return ok('A library card, with KREOS on it.'); };
  A.libRead = function (s, id, p) {   // page p (from 0) of a book: at the library, or anywhere if he has borrowed it
    var b = libBook(id), L = s.city.lib, P, r; if (!b) return no('There’s no such book.'); if (!L.out[id] && !(s.place === 'city' && libOpen(s))) return no('That one is at the library.'); P = libPages(s, id); p = Math.floor(Number(p)); if (!(p >= 0 && p < P.length)) return no('There’s no such page.');
    L.read[id] = Math.max(L.read[id] || 0, p + 1); r = ok(P[p]); r.done = p === P.length - 1 && !L.done[id]; if (p === P.length - 1) L.read[id] = P.length; if (!r.done) return r; L.done[id] = s.day; log(s, 'Read “' + b.title + '” from the library.');
    if (LIBRARY.BOOKS.every(function (q) { return q.sec !== b.sec || L.done[q.id]; })) { r.section = LIBRARY.SECTIONS.filter(function (q) { return q.id === b.sec; })[0].name; r.all = libDone(s) === LIBRARY.BOOKS.length; log(s, r.all ? 'Read every book in the library.' : 'Read everything in the ' + r.section + ' section.'); } return r;
  };
  A.libBorrow = function (s, id) { var b = libBook(id), L = s.city.lib; if (!b) return no('There’s no such book.'); if (!libOpen(s)) return no('The library isn’t open yet.'); if (!L.card) return no('Kreos needs a library card first. Ask Blaai at the desk.'); if (L.out[id]) return no('Kreos already has that one.'); if (Object.keys(L.out).length >= LIBMOST) return no('Kreos can only carry ' + LIBMOST + ' books. Take one back to Blaai first.'); L.out[id] = s.day; return ok('“' + b.title + '” is in Kreos’s bag. It can be read at home.'); };
  A.libReturn = function (s, id) { var b = libBook(id), L = s.city.lib, late; if (!b || !L.out[id]) return no('Kreos hasn’t got that one.'); late = s.day - L.out[id] > 21; delete L.out[id]; return ok(late ? '“It had a nice long holiday,” whispered Blaai, and put it back on the shelf.' : '“Thank you,” whispered Blaai. “It missed the others.”'); };
  A.libGlow = function (s) { if (!libOpen(s)) return no('The library isn’t open yet.'); var r = ok(''); r.first = !s.city.lib.glow; s.city.lib.glow = s.city.lib.glow || s.day; if (r.first) log(s, 'Found a book in the library that glows, and won’t open. Not yet.'); return r; };
  // ---- Firststone, the dinosaurs' town in the Imagination Realm (1.76). dino: { n: how much is built, lost: raids lost since the last one won, watch: watches kept after that, best: the most stones saved on a watch } ----
  // kinds: speed: in pixels a second. wet: how many splashes. take: how many stones it carries off. old: from the realm's earlier lands. evil: a dinosaur, not cardboard. raids: [when, who, -1 from the left or 1 from the right]
  var DINO = { stones: 5, pail: [6, 10], pace: [0.85, 0.72, 0.68, 0.76, 0.62], kinds: {   // pace: how close together they come, for each building
    slime: { name: 'Gem Slime', old: true, speed: 36, wet: 1, take: 1, size: 0.6, say: 'It’s slow, and very sticky.' }, puff: { name: 'Pipe Puff', old: true, speed: 56, wet: 1, take: 1, size: 0.6, say: 'It bounces.' }, stalker: { name: 'Straw Stalker', old: true, speed: 70, wet: 1, take: 1, size: 0.6, say: 'All legs!' },
    golem: { name: 'Moss Golem', old: true, speed: 28, wet: 3, take: 2, size: 0.72, say: 'It takes three splashes.' }, knight: { name: 'Tape Knight', old: true, speed: 42, wet: 2, take: 1, size: 0.64, say: 'The tape keeps some water out.' }, bat: { name: 'Fold-wing Flapper', old: true, speed: 66, wet: 1, take: 1, fly: true, size: 0.6, say: 'Look up!' }, stormkite: { name: 'Stormkite', old: true, speed: 60, wet: 2, take: 1, fly: true, size: 0.6, say: 'Look up!' },
    wiggler: { name: 'Tube Wiggler', speed: 48, wet: 1, take: 1, size: 0.62, say: 'It used to be five paper rolls.' }, stomper: { name: 'Carton Stomper', speed: 30, wet: 3, take: 2, size: 0.7, say: 'An egg carton with a temper.' }, flatrex: { name: 'Flat Rex', speed: 52, wet: 2, take: 1, size: 0.72, say: 'Very scary, from the front. From the side, it’s hardly there.' }, pteroflap: { name: 'Pteroflap', speed: 84, wet: 1, take: 1, fly: true, size: 0.62, say: 'Fast, and folded all wrong.' },
    gryp: { name: 'Gryp', evil: true, speed: 88, wet: 2, take: 1, say: 'A real dinosaur, and a thief!' }, bonker: { name: 'Bonker', evil: true, speed: 46, wet: 4, take: 2, wide: 1.1, say: 'Hard head. Not much in it.' }, skrik: { name: 'Skrik', evil: true, speed: 17, wet: 12, take: 5, wide: 1.9, say: '“THINGS SHOULD FALL DOWN!”' } },
  builds: [
    { id: 'well', name: 'The well', ask: 'Help with the well', perk: 'Kreos can carry 10 shells of water.', why: '“First, water,” said Ouma Steen. “Dig down deep enough, and it’s there, in the gaps between the sand and the stones. And here’s a secret. Cardboard can’t stand water. It’s made of paper, and wet paper goes soft.”\n“You splash. We’ll dig.”', done: 'Clear, cold water, right in the middle of Firststone. “Now you can carry more,” said Ouma Steen, and gave Kreos a bigger bag. It holds 10 shells.',
      raid: [[1, 'slime', 1], [5, 'puff', 1], [9, 'slime', -1], [13, 'wiggler', 1], [16, 'puff', -1], [20, 'stalker', 1], [23, 'wiggler', -1], [26, 'puff', 1]] },
    { id: 'wall', name: 'The wall', ask: 'Help with the wall', perk: 'It slows down everybody who comes on foot.', why: '“Now a wall,” said Ouma Steen. “Wide at the bottom, and narrow at the top. That way it’s hard to push over.”\n“And watch out for Gryp. Gryp isn’t cardboard. Gryp is a dinosaur, like us, but not NICE like us. Water won’t make a dinosaur soft. It’ll take a few splashes.”', done: 'The wall is up. Nobody walks straight in any more. They have to climb over, and that takes a while. “Wide at the bottom,” said Ouma Steen, happily, and leaned on it.',
      raid: [[1, 'wiggler', -1], [4, 'stalker', 1], [7, 'bat', 1], [11, 'gryp', 1], [15, 'golem', -1], [19, 'puff', 1], [22, 'bat', -1], [25, 'gryp', -1], [29, 'wiggler', 1], [31, 'flatrex', -1]] },
    { id: 'drum', name: 'The drum tower', ask: 'Help with the tower', perk: 'The drum says who’s coming, and from which side.', why: '“A drum, up high,” said Ouma Steen. “Sound goes about 340 meters in one second. Nobody runs that fast. If somebody sees them coming, the whole town knows at once.”\n“Dons wants to be the drummer. Dons has been practicing. We’ve all heard.”', done: 'BOOM, went Dons, on top of the tower. BOOM BOOM. From now on, the drum will say who’s coming, and from which side.',
      raid: [[1, 'pteroflap', 1], [4, 'knight', -1], [8, 'flatrex', 1], [11, 'gryp', -1], [14, 'pteroflap', -1], [18, 'bonker', 1], [23, 'stalker', -1], [26, 'stormkite', 1], [30, 'gryp', 1], [32, 'wiggler', -1], [35, 'flatrex', -1]] },
    { id: 'channel', name: 'The water channel', ask: 'Help with the channel', perk: 'The long-necked one drinks from it, and helps to splash.', why: '“The river’s over there, and the gardens are over here,” said Ouma Steen. “So we’ll build the river a road. Water only runs downhill by itself, so every post is a little shorter than the one before.”\n“Bonker will try to knock the posts down. Bonker does it head first.”', done: 'The water ran all the way along, by itself. The one with the very long neck had a drink, looked at the raiders’ footprints, and thought about it. From now on, there’s help from above.',
      raid: [[1, 'stomper', 1], [5, 'pteroflap', -1], [8, 'gryp', 1], [12, 'golem', -1], [16, 'stormkite', 1], [19, 'knight', 1], [22, 'bonker', -1], [27, 'pteroflap', 1], [29, 'pteroflap', -1], [32, 'gryp', -1], [35, 'flatrex', 1], [38, 'stomper', -1]] },
    { id: 'hall', name: 'The great hall', ask: 'Help with the hall', perk: 'There’s room for everybody.', why: '“One more,” said Ouma Steen. “A hall, with room for everybody, and an arch for a door. Every stone in an arch leans on the next one. The one at the very top locks them all in place.”\n“Skrik will come for this one. Not the others. SKRIK.” Everybody looked at the hills.', done: 'The last stone slid into the top of the arch, and it held. Skrik ran all the way back to the hills, dripping. “YOU HAVEN’T SEEN THE LAST OF SKRIK!”\nThat night the whole town sat inside, and somebody scratched a picture on the wall. It has round ears, and it’s throwing a shell.',
      raid: [[1, 'flatrex', -1], [4, 'pteroflap', 1], [7, 'gryp', 1], [10, 'knight', -1], [14, 'stomper', 1], [18, 'gryp', -1], [21, 'stormkite', -1], [25, 'bonker', 1], [30, 'pteroflap', -1], [34, 'skrik', 1], [42, 'wiggler', -1], [48, 'puff', -1]] }] };
  function dinoPace(s) { var D = s.city.dino; return DINO.pace[Math.min(D.n, 4)] * (1 + 0.25 * Math.min(4, D.lost)); }   // more room between them after every raid that's lost
  function dinoPail(s) { return DINO.pail[s.city.dino.n ? 1 : 0]; }
  function dinoRaid(s, id) { var D = s.city.dino, B = DINO.builds[D.n]; if (id === 'watch') return D.n < DINO.builds.length ? null : DINO.builds[1 + D.watch % 4].raid; return B && B.id === id ? B.raid : null; }
  A.dinoDone = function (s, id, left) {
    var D = s.city.dino, B = DINO.builds[D.n], r; if (!dinoRaid(s, id)) return no('Ouma Steen isn’t building that now.'); left = clamp(Math.floor(left) || 0, 0, DINO.stones);
    if (!left) { D.lost++; r = ok('Too many stones went over the hill, and the rest fell in a heap. Nobody’s hurt. “Well,” said Ouma Steen, “now we know how NOT to do it. And they’re getting tired. Again?”'); r.won = false; return r; }
    if (id === 'watch') { D.watch++; D.lost = 0; D.best = Math.max(D.best, left); r = ok('Kreos saved ' + (left === DINO.stones ? 'every single stone' : left === 1 ? 'one stone out of ' + DINO.stones : left + ' stones out of ' + DINO.stones) + '. Firststone is still standing in the morning.'); r.won = true; return r; }
    D.n++; D.lost = 0; if (D.n === DINO.builds.length) log(s, 'In the Imagination Realm, the dinosaurs finished their town. It’s called Firststone.'); r = ok(B.done); r.won = true; return r;
  };
  // swinging with Kwaai (1.75): swing: how many times
  A.parkSwing = function (s) { var C = s.city, first = !C.swing; if (C.finds.mitten && !C.mitten) return no('Kwaai can only think about that mitten.'); C.swing++; if (first) log(s, 'Went swinging with Kwaai in the city park.'); return ok(first ? 'They went up together, and they came down together, every single time. “But I’m a TIGER!” shouted Kwaai. “I’m much heavier than you!” That doesn’t matter to a swing. How long it takes, there and back, depends on how long the chains are, and theirs are the same.' : ['“Count it!” said Kwaai. There and back took a little more than two and a half seconds. A longer swing would be slower. A shorter one would be quicker.', 'Kwaai stopped pumping, to see what would happen. The swing went a little less high every time. The air and the chains slowly take the push away, so you have to keep putting it back.', '“Watch when you’re fastest!” said Kwaai. It’s right at the bottom. At the top, for just a moment, you hardly move at all.'][(C.swing - 2) % 3]); };
  A.mittenBack = function (s) { var C = s.city; if (!C.finds.mitten) return no('Kwaai is still looking for that mitten.'); if (C.mitten) return no('Kwaai has both mittens on.'); C.mitten = s.day; log(s, 'Gave Kwaai back the red mitten.'); return ok('“MY MITTEN!” shouted Kwaai. “You found it! I had ONE WARM HAND for a whole YEAR!”'); };
  // time travel (1.34): the key from the park opens the clock tower, and its dial goes to three other times. Small things done there change today.
  // needs: a thing found in the park (f:) or a step done before. main: one of the six that change something. now: what's different today
  var TIMESTEPS = [{ id: 'door', needs: 'f:key', msg: 'The little door swung open.' }, { id: 'era0', msg: '' }, { id: 'era1', msg: '' }, { id: 'era3', msg: '' },
    { id: 'start', main: true, needs: 'f:key', msg: 'The key turned. For a moment, nothing happened. Then: TICK. Tok sat down on the ground. “It ticks,” whispered Tok. “What’s your name? For the statue.”', now: 'The statue in the park has its name back. It says: Kreos.' },
    { id: 'plant', main: true, needs: 'f:acorn', msg: 'Kreos dug a hole, exactly one acorn deep, and patted the earth flat. “See you in a hundred years,” said Kreos.', now: 'There’s a hundred-year-old oak tree on the empty lot.' },
    { id: 'feather', main: true, needs: 'f:feather', msg: 'Dons put it on. Dons stood up very, very straight. “I’m the one with the FEATHER,” said Dons, to the whole of the past.', now: 'The museum has a small new skeleton, with one blue feather.' },
    { id: 'letter', main: true, needs: 'f:bottle', msg: '“That’s MY letter! You READ it!” said Pit. “Is there still a fountain?” Kreos said that there was. Pit did three cartwheels, and ran off to tell everybody.', now: 'Somebody has carved an answer on the fountain in the park.' },
    { id: 'recipe', msg: 'Krummel wrote it all down on a card, and got butter on the corner. “Take good care of it. It’s the only one.”' }, { id: 'bake', main: true, needs: 'recipe', msg: '“That’s my great-great-grandmother’s writing,” said the baker. “That’s her BUTTER.” Ten minutes later, there was a boom, and the whole street came running.', now: 'The bakery is open, and it sells Thunder Buns.' },
    { id: 'book', msg: 'Bip handed over a small red book: “How to Look After a Pond”. “PLEASE TAKE IT BACK TO WHEN IT CAME FROM.”' }, { id: 'shelve', main: true, needs: 'book', msg: 'The librarian looked at the date, and then at Kreos, and then at the date. “It’s a hundred years EARLY,” said the librarian. The book slid into its gap with a click, and all the lamps came on.', now: 'The library is open again.' }];
  function timeWhy(s, id) { var T = TIMESTEPS.filter(function (q) { return q.id === id; })[0], n = T && T.needs; return !T ? 'Nothing happened.' : n && (n.slice(0, 2) === 'f:' ? !s.city.finds[n.slice(2)] : !s.city.time[n]) ? 'Something’s missing.' : ''; }
  A.timeStep = function (s, id) { var why = timeWhy(s, id), T; if (why) return no(why); T = TIMESTEPS.filter(function (q) { return q.id === id; })[0]; var first = !s.city.time[id]; s.city.time[id] = s.city.time[id] || s.day; if (first && T.main) log(s, T.now); var r = ok(T.msg); r.first = first; return r; };
  // ---- the police station, the fire station and City Hall (1.74). civ: { tour: { station: the day Kreos signed up }, cases: [newest first], n: how many so far, permit: the show permit, shows: how many,
  // call: { station: the day the note about the tour came }, badge: { station: the day Kreos finished the tour }, pole: { n: how many slides, best: the quickest soft landing, in tenths of a second } } ----
  // A case: { n, to: 'police' or 'fire', what, where, when, on: the day it was reported, due: the day there's an answer, told: the day Kreos heard it }. Nothing here is ever somebody getting hurt
  var CIVWHERE = { market: 'the city market', park: 'the city park', skate: 'the skate park', square: 'the town square' }, CIVWHEN = { morning: 'this morning', night: 'last night', yesterday: 'yesterday' }, CIVWAIT = { least: 2, most: 6 };
  var CIVCASES = {
    police: [
      { id: 'bell', name: 'A bike bell is missing', end: 'Solved! Officer Speur went to {where} and rolled a marble along the ground, to see which way it slopes. The marble stopped under a bench, and so had the bell. Round things go downhill.' },
      { id: 'noise', name: 'There’s a strange noise', end: 'Solved! Officer Speur sat very still at {where} and wrote down the time of every bang. The bangs came whenever the wind blew. It was a loose shutter. Two screws, and it’s quiet.' },
      { id: 'paint', name: 'Somebody painted on a wall', end: 'Solved! The paint at {where} was still wet, so there were footprints, and they were very small. A young hedgehog thought it was a wall for painting. They washed it off together, and now there’s a sheet of paper as big as a door.' },
      { id: 'found', name: 'I found something that isn’t mine', end: 'It’s home again! Somebody came in about the thing Kreos found at {where}. Officer Speur didn’t show it to them. “Tell me what it looks like first,” said Speur. They got all of it right, even the scratch, and that’s how to be sure.' }],
    fire: [
      { id: 'smoke', name: 'I can smell smoke', now: true, end: 'All safe! The smoke at {where} was toast. Somebody had put it on and gone to look for the jam. Nobody was hurt. Cooking starts more fires at home than anything else does, so the rule is easy: when something’s cooking, stay with it.' },
      { id: 'chirp', name: 'A smoke alarm keeps chirping', end: 'Fixed! One chirp every minute or so, over at {where}, usually means a tired battery. Captain Blus put in a new one, and pushed the button to test it. Everybody jumped, so it works. If it had kept on chirping, the alarm itself would have been too old, and it’s time for a new one.' },
      { id: 'hydrant', name: 'Something is blocking a fire hydrant', end: 'All clear! Somebody had stacked boxes around the hydrant at {where}. A hydrant needs about 3 feet of space on every side, so that the hose can go on fast. The boxes have moved, and so has the sofa behind them.' },
      { id: 'cat', name: 'A cat is stuck in a tree', end: 'Rescued! The crew drove to {where} and put up the long ladder, very carefully. The cat watched all of it, and then walked down by itself. Captain Blus says that’s about usual.' }] };
  function civCase(q) { return CIVCASES[q.to].filter(function (z) { return z.id === q.what; })[0]; }
  function civEnd(q) { return civCase(q).end.replace('{where}', CIVWHERE[q.where]); }
  function civOpen(s, to) { return s.city.civ.cases.filter(function (q) { return q.to === to && s.day < q.due; })[0] || null; }   // still being worked on
  function civNews(s, to) { return s.city.civ.cases.filter(function (q) { return q.to === to && s.day >= q.due && !q.told; })[0] || null; }   // an answer Kreos hasn't heard
  A.civReport = function (s, to, what, where, when) {
    var C = s.city.civ, L = CIVCASES[to], T = L && L.filter(function (z) { return z.id === what; })[0], r; if (!L) return no('That’s not a station.'); if (!T) return no('A report has to say what happened.'); if (!CIVWHERE[where]) return no('A report has to say where.'); if (!CIVWHEN[when]) return no('A report has to say when.');
    if (civOpen(s, to)) return no('They’re still working on the last one.'); var rnd = seeded(Math.imul((s.day * 31 + C.n * 977 + (to === 'fire' ? 7 : 0)) ^ 0x5bd1e995, 2654435761) >>> 0); rnd(); C.n++; C.cases.unshift({ n: C.n, to: to, what: what, where: where, when: when, on: s.day, due: s.day + (T.now ? 1 : CIVWAIT.least + Math.floor(rnd() * (CIVWAIT.most - CIVWAIT.least + 1))), told: 0 }); C.cases.length = Math.min(C.cases.length, 12);
    log(s, 'Made a report to the ' + (to === 'fire' ? 'fire station' : 'police') + ': ' + T.name.toLowerCase() + ', at ' + CIVWHERE[where] + '.'); r = ok('Report number ' + C.n + '. “We’re on it!”'); r.now = !!T.now; return r;
  };
  A.civTold = function (s, n) { var q = s.city.civ.cases.filter(function (z) { return z.n === n; })[0]; if (!q || s.day < q.due) return no('There’s no news yet.'); q.told = q.told || s.day; return ok(civEnd(q)); };
  A.civTour = function (s, to) { if (!CIVCASES[to]) return no('There’s no tour of that.'); if (s.city.civ.tour[to]) return no('Kreos is on the list already.'); s.city.civ.tour[to] = s.day; return ok(TOURS[to] ? 'Kreos is on the list for the tour. A note will come to the farm in ' + TOURS.wait + ' mornings.' : 'Kreos is on the list for the tour. They’ll say when, as soon as the dates are set.'); };
  // the tours (2.6). The ones that are ready: a note comes two mornings after Kreos signs up, and from then on any day is fine. Somebody who signed up long ago gets it the next morning
  var TOURS = { fire: true, police: true, wait: 2 };
  function tourOpen(s, to) { return !!(TOURS[to] && s.city.civ.call[to]); }
  function tourMorning(s) { return ['fire', 'police'].filter(function (k) { var C = s.city.civ; return TOURS[k] && C.tour[k] && !C.call[k] && s.day >= C.tour[k] + TOURS.wait; }).map(function (k) { s.city.civ.call[k] = s.day; log(s, 'The ' + (k === 'fire' ? 'fire' : 'police') + ' station is ready for Kreos’s tour.'); return k === 'fire' ? 'A note from the fire station: “Your tour is ready! Come today, or any day you like. Wear dry socks. Captain Blus.”' : 'A note from the police station: “Your tour is ready. Come today, or any day after. It may get loud. Officer Speur.”'; }); }
  // the police car (2.7). wail and yelp: how many times a minute the siren goes up and down. low and high: waves a second. sound: meters a second
  // the drive past: one steady note, at speed meters a second, from start meters before the gate to the same after it, and away meters from Kreos. far: how far off the car on the hill is
  var SIREN = { wail: 15, yelp: 180, low: 600, high: 1400, sound: 343, note: 900, speed: 20, start: 50, away: 10, far: 1000, tries: ['lights', 'wail', 'yelp', 'horn'] };
  function sirenPitch(kind, t) { return (SIREN.low + SIREN.high) / 2 - (SIREN.high - SIREN.low) / 2 * Math.cos(2 * Math.PI * SIREN[kind] / 60 * t); }
  function sirenHeard(v) { return Math.round(SIREN.note * SIREN.sound / (SIREN.sound + v)); }   // v: how fast it's moving away. Less than nothing is coming closer
  A.civCar = function (s, tried) {
    var C = s.city.civ, left; if (!tourOpen(s, 'police')) return no('The car is for after the tour starts.'); if (C.badge.police) return no('Kreos has the badge already.'); left = SIREN.tries.filter(function (k) { return !Array.isArray(tried) || tried.indexOf(k) < 0; }); if (left.length) return no('There’s still something to try: the ' + left[0] + '.');
    C.badge.police = s.day; log(s, 'Tried out the police car in the yard, and got a Junior Officer badge.'); return ok('A Junior Officer badge!');
  };
  // the pole: 4 meters. Gravity pulls down and the grip pulls up. Holding tight, friction wins until Kreos is down to a slow, steady speed. Holding loosely, gravity wins
  var POLE = { high: 4, g: 9.8, tight: 1.5, loose: 0.3, slow: 1, soft: 2.5, bump: 4.5, stairs: 22, step: 2 };   // tight and loose: the friction, as a share of gravity. slow, soft and bump: meters a second
  function poleStep(p, grip, dt) {   // p: { y: meters down so far, v: meters a second, t: seconds }
    var L = POLE, a = L.g * (1 - (grip ? L.tight : L.loose)); if (p.y >= L.high) return p;
    if (grip) p.v = p.v > L.slow ? Math.max(L.slow, p.v + a * dt) : Math.min(L.slow, p.v + L.g * (1 - L.loose) * dt); else p.v += a * dt;
    p.y += p.v * dt; p.t += dt; if (p.y >= L.high) p.y = L.high; return p;
  }
  function poleLanding(v) { return v <= POLE.soft ? 'soft' : v <= POLE.bump ? 'bump' : 'poof'; }
  A.civPole = function (s, v, secs) {
    var C = s.city.civ, how, r, first; v = +v; secs = +secs; if (!tourOpen(s, 'fire')) return no('The pole is for after the tour starts.'); if (!(v > 0 && v < 9 && secs > 0 && secs < 60)) return no('That wasn’t a slide.');
    how = poleLanding(v); first = !C.badge.fire; C.pole.n++; var tenths = Math.max(1, Math.round(secs * 10)), best = how === 'soft' && (!C.pole.best || tenths < C.pole.best), had = C.pole.best; if (best) C.pole.best = tenths; if (first) { C.badge.fire = s.day; log(s, 'Slid down the pole at the fire station, and got a Junior Firefighter badge.'); }
    r = ok({ soft: 'Kreos landed as softly as a leaf. “THAT’S how you do it!” Captain Blus called down the hole.', bump: 'Boing! Kreos bounced, and the helmet came down over both eyes. “Squeeze a bit sooner!” Captain Blus called down the hole.', poof: 'POOF. Kreos went so deep into the mat that only the ears and the helmet showed. “That mat and I are old friends,” Captain Blus called down the hole.' }[how]); r.how = how; r.first = first; r.best = best && !!had; return r;
  };
  function civMorning(s) { return s.city.civ.cases.filter(function (q) { return q.due === s.day; }).map(function (q) { log(s, 'Report number ' + q.n + '. ' + civEnd(q)); return 'The ' + (q.to === 'fire' ? 'fire' : 'police') + ' station has news about Kreos’s report. Go in and hear what happened.'; }); }
  // the show permit: a short form. The space by the stage is 10 by 6 meters, and everybody needs one and a half square meters, so 40 people fit
  var SHOWFORM = { long: 10, wide: 6, each: 1.5, acts: { juggle: 'Juggling', dance: 'Dancing', cartwheel: 'Cartwheels', yoyo: 'Yo-yo tricks' }, when: { ten: '10 in the morning', four: '4 in the afternoon', midnight: 'Midnight' }, crowd: [20, 40, 60, 100], way: { clear: 'Keep a wide path clear', chairs: 'Fill it with chairs' } };
  function showFits() { return Math.floor(SHOWFORM.long * SHOWFORM.wide / SHOWFORM.each); }
  A.civPermit = function (s, act, when, crowd, way) {
    var F = SHOWFORM, r, bad = function (k, m) { var q = no(m); q.fix = k; return q; }; if (s.city.civ.permit) return no('Kreos has a permit already. The stage is waiting!'); crowd = +crowd; if (!F.acts[act]) return bad('act', 'The form has to say what the show is.'); if (!F.when[when]) return bad('when', 'The form has to say when.'); if (F.crowd.indexOf(crowd) < 0) return bad('crowd', 'The form has to say how many people.'); if (!F.way[way]) return bad('way', 'The form has to say how people get out.');
    if (when === 'midnight') return bad('when', 'Midnight is too late for a show. People live around the square, and they’ll be asleep. Pick a time in the day.');
    if (crowd > showFits()) return bad('crowd', crowd + ' people need ' + crowd + ' × ' + F.each + ' = ' + crowd * F.each + ' square meters. There are only ' + F.long + ' × ' + F.wide + ' = ' + F.long * F.wide + '. Pick a number that fits.');
    if (way !== 'clear') return bad('way', 'The fire station says no to chairs in the way out. If everybody had to leave quickly, they couldn’t. Keep a wide path clear.');
    s.city.civ.permit = { act: act, when: when, crowd: crowd, on: s.day }; log(s, 'City Hall gave Kreos a permit to put on a show.'); r = ok('STAMP! “Approved,” said Stempel. “One show, for ' + crowd + ' people, at ' + F.when[when] + '. Take it to the stage in the town square.”'); return r;
  };
  A.civShow = function (s) { var P = s.city.civ.permit, r, tip; if (!P) return no('A real show needs a permit. City Hall has the form.'); tip = Math.floor(P.crowd / 4); s.city.civ.permit = null; s.city.civ.shows++; pay(s, 'visitors', tip, { w: 'city', x: 'A show in the town square' }); log(s, 'Put on a show in the town square, for ' + P.crowd + ' people.'); r = ok(P.crowd + ' people came, and all of them clapped. One in every four put a coin in the hat: ' + P.crowd + ' ÷ 4 = ' + tip + ' coins.'); r.crowd = P.crowd; r.act = P.act; return r; };
  // ---- the hotel (1.57): once all six things from other times have changed the city, it's worth staying in, and a developer turns up on the lot ----
  // Listen to four guests, draw a plan that suits them all inside a budget, get a building permit, come by and see how the work is going, open it, and then find a fair price.
  // plan: 15 squares, from the ground up, left to right, five to a floor. The middle one on every floor is the oak
  var HOTEL = { cols: 5, floors: 3, tree: 2, budget: 100, rooms: 5, prices: [4, 6, 8, 10, 12, 14, 16], most: 60,
    parts: [
      { id: 'desk', name: 'Front desk', cost: 4, text: 'With a bell. The way in.' }, { id: 'room', name: 'Guest room', cost: 8, text: 'A bed, a lamp and a window.' }, { id: 'kitchen', name: 'Kitchen', cost: 16, noisy: true, text: 'Makes breakfast. Clatters.' },
      { id: 'bath', name: 'Bath', cost: 14, text: 'Deep, with a duck.' }, { id: 'terrace', name: 'Terrace', cost: 12, text: 'Open to the sky, so nothing can go on top of it.' }, { id: 'lift', name: 'Elevator', cost: 14, noisy: true, text: 'Goes to every floor. Hums.' }],
    guests: [   // at: the block where each of them is. What they say is a clue, and what they need has to be worked out
      { id: 'sonnig', at: 'market', from: 'from the beach town', ask: '“A hotel? YES! I get up before the sun, and I like to say good morning to it in person. Oh, and I’ve got four wet kites, and nowhere to hang them.”', yes: '“I can see the whole sky from here! Good morning, sky! Hold my kites!”', no: '“It’s lovely! But where do I hang my kites? Where do I say good morning to the sun?”' },
      { id: 'rustig', at: 'civic', from: 'from the campground', ask: '“Hm. At home I sleep right under the stars. The closer I am to them, the better. And it’s so quiet up there, you can hear an owl think.”', yes: '“Hm,” said Rustig, for quite a long time. “I can hear an owl. It’s thinking about mice. This is good.”', no: '“Is there a room near the stars? … And what’s that noise next door?”' },
      { id: 'cogi', at: 'arts', from: 'from down the stream', ask: '“I’ve thought about this. I’m a turtle, and I’m carrying my house. By the time I get to the top of the stairs, it’s time to come down for breakfast.”', yes: '“I went from the front door to my bed without meeting one single stair. Somebody thought about this.”', no: '“I’ve looked at the plan, and I’ve counted the stairs. I’ll be there by Thursday.”' },
      { id: 'efikas', at: 'galleries', from: 'who is only passing through', ask: '“A bed is fine. A bath is better. And if it’s a long way from one to the other, I drip on everybody’s carpet. It’s not efficient.”', yes: '“Bath. Bed. Bath. Bed. Two seconds each way,” said Efikas. “I timed it. PERFECT.”', no: '“From the bath to the bed is how far? Think of the carpet!”' }],
    names: ['The Hundred Rings', 'The Acorn', 'The Something Hotel', 'Hotel Up a Tree'] };
  // the work (2.6). Hoog is the general contractor: his crews do it all, in the order real builders do, and Kreos comes by to look. It's counted in half days, 7 to 12 and 12 to 5.
  // n: how many half days. The parts take one each, and go up between 'cure' and 'rough'. The day after the permit form is handed in, the digging starts
  var BUILDWORK = [{ id: 'dig', n: 2, name: 'Dig' }, { id: 'pour', n: 1, name: 'Pour the foundation' }, { id: 'cure', n: 3, name: 'Let the concrete cure' }, { id: 'raise', n: 0, name: 'Lift the parts into place' }, { id: 'rough', n: 2, name: 'Pipes and wires' }, { id: 'finish', n: 2, name: 'Paint, doors and lamps' }], BUILDBASE = 6;
  // the permit form at City Hall: right is what Stempel is looking for, and why is what he says when it isn't
  var BUILDFORM = [
    { id: 'deep', q: 'Line 1: How deep is the foundation?', text: 'Everything in the building stands on it.', opts: [['grass', 'It sits on top of the grass'], ['frost', 'Below where the ground freezes']], right: 'frost', why: 'When wet ground freezes, it swells. It would lift the whole building, and crack it. Dig deeper than the frost.' },
    { id: 'out', q: 'Line 2: How do people get out in a fire?', text: 'Think about somebody on the top floor.', opts: [['lift', 'They take the elevator'], ['stairs', 'Two sets of stairs, one at each end']], right: 'stairs', why: 'Never the elevator. In a fire, it can stop. Everybody needs stairs, and a second way, in case the first is full of smoke.' },
    { id: 'light', q: 'Line 3: What about after dark?', text: 'Some guests come in on the last bus.', opts: [['dark', 'They can feel their way'], ['lamps', 'Lamps along the path and over every door']], right: 'lamps', why: 'People have to see the step before they find it with a toe. Put some lamps in.' },
    { id: 'tree', q: 'Line 4: How will you look after the oak?', text: 'Its roots go out a long way, and not very deep.', opts: [['park', 'Park the digger in its shade'], ['fence', 'Put a fence around its roots']], right: 'fence', why: 'A digger is very heavy. It would squash the soil, and the roots couldn’t breathe. Fence it off first.' }];
  function freshHotel() { return { met: 0, asked: {}, plan: HOTEL_EMPTY.slice(), shown: 0, ok: 0, filed: 0, base: 0, open: 0, name: 0, price: 10, paid: 0, owed: 0 }; }
  // ---- Restaurant Row (1.58): four places to eat, and a small hotel where Kreos can rent a room for the night and wake up in the city ----
  var INN = { name: 'Tick-Tock Hotel', cost: 12 }, EATS = [
    { id: 'noodle', name: 'Noodle Canoe', dish: 'The Long One', cost: 5, first: 'It’s one noodle. It’s forty feet long. Kreos found the other end of it two tables away, and somebody was eating it.', again: 'Kreos and somebody two tables away nodded at each other, and began.' },
    { id: 'pizza', name: 'Slice of Town', dish: 'The City Slice', cost: 4, first: 'The pizza is cut like the map of the city: nine square blocks. Kreos ate the skate park first.', again: 'Kreos ate his way from the park to City Hall, and stopped for traffic.' },
    { id: 'leaf', name: 'The Leafy Fork', dish: 'Eucalyptus, Eight Ways', cost: 6, first: 'Soup, salad, crisps, jelly, a very small pie… The eighth way was just a leaf, on a plate. It was the best one.', again: '“The usual?” said the waiter. Kreos has a USUAL.' },
    { id: 'pancake', name: 'Pancake Tower', dish: 'The Clock Tower', cost: 5, first: 'Twelve pancakes, one for every hour. Kreos had to stop at a quarter to nine.', again: 'Kreos got all the way to ten o’clock this time.' }];
  function roomTonight(s) { var q = s.city.room; return q.d === s.day ? q.at : ''; }   // 'inn', 'oak' (the hotel he helped to build), or nothing
  // staying on (1.70): the room is Kreos's every night until he checks out. room.stay: 1 while he stays, n: nights slept so far, due: tonight isn't paid for yet.
  // A new night is paid for once Kreos sleeps in it, so checking out in the daytime costs nothing, and a night somewhere else ends the stay
  function staying(s) { return roomTonight(s) && s.city.room.stay ? s.city.room.at : ''; }
  A.stayOn = function (s) { var at = roomTonight(s); if (!at) return no('Kreos needs a room first.'); if (s.city.room.stay) return no('Kreos is staying already.'); s.city.room.stay = 1; s.city.room.n = s.city.room.n || 0; return ok('“Stay as long as you like,” said the front desk.' + (at === 'inn' ? ' “It’s ' + INN.cost + ' coins for each night you sleep here.”' : ' “It’s your tree.”')); };
  A.checkOut = function (s) {
    var R = s.city.room, n, paid; if (!staying(s)) return no('Kreos isn’t staying at a hotel.'); n = R.n || 0; paid = R.at === 'inn' && !R.due; if (paid) s.city.room = { d: s.day, at: R.at }; else s.city.room = { d: 0, at: '' };
    var r = ok(paid ? 'Checked out from tomorrow. Tonight is already paid for, so the room is still Kreos’s until the morning.' : 'Kreos gave back the key. ' + (n === 1 ? 'One night' : n + ' nights') + (R.at === 'inn' ? ', ' + n + ' × ' + INN.cost + ' = ' + n * INN.cost + ' coins, all paid.' : '.') + ' “Come back soon!” said the front desk.'); r.out = !paid; return r;
  };
  function roomNight(s, inn) {   // at the end of the day, before the date changes: pay for the night, and keep the room if he's staying. Returns news for the morning
    var R = s.city.room, on = staying(s), c, short; if (!on) return ''; if (!inn) return 'Kreos slept somewhere else, so the hotel checked Kreos out.';
    if (R.due && on === 'inn') { c = Math.min(INN.cost, Math.max(0, Math.floor(s.coins))); short = c < INN.cost; if (c) pay(s, 'outing', -c, { w: 'farm', x: 'A room at the ' + INN.name }); }
    if (short) return 'Kreos didn’t have ' + INN.cost + ' coins for the night. “' + (c ? c + ' will do' : 'Never mind') + ',” said the front desk, and checked Kreos out.';
    s.city.room = { d: s.day + 1, at: on, stay: 1, n: (R.n || 0) + 1, due: on === 'inn' ? 1 : 0 }; if (on === 'inn') s.city.slept = s.day; return '';
  }
  A.rentRoom = function (s, at) {
    if (roomTonight(s)) return no('Kreos has a room for tonight already.'); if (at === 'oak') { if (!s.city.hotel.open) return no('It isn’t open yet.'); s.city.room = { d: s.day, at: 'oak' }; return ok('“For you? It’s always free,” said the front desk. Ding!'); } if (at !== 'inn') return no('There’s no hotel there.');
    if (s.coins < INN.cost) return no('A room for the night costs ' + INN.cost + ' coins.'); pay(s, 'outing', -INN.cost, { w: 'farm', x: 'A room at the ' + INN.name }); if (!s.city.slept) log(s, 'Kreos rented a hotel room, all by himself.'); s.city.room = { d: s.day, at: 'inn' }; s.city.slept = s.day; return ok('A real key, with a real number on it! Room 12.');
  };
  A.eatOut = function (s, id) {
    var E = EATS.filter(function (q) { return q.id === id; })[0], a; if (!E) return no('There’s no such restaurant.'); a = s.city.ate[id]; if (a && a.d === s.day) return no('Kreos already ate here today. He’s as round as the plate.'); if (s.coins < E.cost) return no(E.dish + ' costs ' + E.cost + ' coins.');
    pay(s, 'outing', -E.cost, { w: 'farm', x: E.name }); var r = ok(a ? E.again : E.first); r.first = !a; s.city.ate[id] = { n: (a ? a.n : 0) + 1, d: s.day }; r.all = r.first && EATS.every(function (q) { return s.city.ate[q.id]; }); if (r.all) log(s, 'Kreos has eaten at every restaurant in the city.'); return r;
  };
  // ---- The Leafy Fork: setting up the dining room (2.4). Square tables on a floor of squares. A chair goes on every side of a table that isn't touching another table, the wall or the olive tree, so
  // the chairs are the perimeter, and the tabletops are the area ----
  // fork: { met: the day Kreos read the note, n: shifts, best: most parties right the first time, day: the last shift }. A room is W * H squares, left to right and then down.
  // A ticket: { t: what it says, n: [how many people at each big table, smallest first] }, and maybe: tables (exactly this many), most (no more than this many), big (the biggest top there is), mid (not touching a wall),
  // wall (every table touches the window), tree (all the way around it), path (a way through, from the door to the kitchen)
  var FORK = { w: 8, h: 6, pay: 4, last: 19, tree: 19, door: 24, kitchen: 31,
    who: [['The Hoppers', 'We’ve all got very long ears. Mind them.'], ['The chess club', 'We’ll be quiet. For hours.'], ['The bus drivers', 'We’d like to sit somewhere that isn’t moving.'], ['The choir', 'We might sing. Sorry in advance.'], ['City Hall', 'This is NOT a meeting. It’s lunch.'], ['The skaters', 'We’ll carry our boards. Promise.'], ['A family reunion', 'We haven’t all been in one room since the pudding.'], ['The librarians', 'Shhh. We’re hungry.'], ['The fire station', 'We may have to leave in a hurry.'], ['The knitting circle', 'One big circle. Well, one big square.']] };
  function forkNext(i) { var x = i % FORK.w, L = []; if (x) L.push(i - 1); if (x < FORK.w - 1) L.push(i + 1); if (i >= FORK.w) L.push(i - FORK.w); if (i < FORK.w * (FORK.h - 1)) L.push(i + FORK.w); return L; }   // the squares that share a side with this one
  function forkChairs(T, P) {   // P: 1 where there's a table. Every chair: [the table's square, the square the chair stands on]
    var L = []; P.forEach(function (q, i) { if (q) forkNext(i).forEach(function (j) { if (!P[j] && !(T.tree && j === FORK.tree)) L.push([i, j]); }); }); return L;
  }
  function forkGroups(T, P) {   // each big table: { at: its squares, n: chairs }
    var seen = {}, C = forkChairs(T, P), out = []; P.forEach(function (q, i) { if (!q || seen[i]) return; var S0 = [i], at = []; seen[i] = 1; while (S0.length) { var a = S0.pop(); at.push(a); forkNext(a).forEach(function (j) { if (P[j] && !seen[j]) { seen[j] = 1; S0.push(j); } }); } out.push({ at: at, n: C.filter(function (z) { return at.indexOf(z[0]) >= 0; }).length }); }); return out;
  }
  function forkPath(T, P) {   // the way from the door to the kitchen, around the tables and the chairs. Null when there isn't one
    var shut = P.slice(), from = {}, Q = [FORK.door]; forkChairs(T, P).forEach(function (z) { shut[z[1]] = 1; }); if (T.tree) shut[FORK.tree] = 1; if (shut[FORK.door] || shut[FORK.kitchen]) return null; from[FORK.door] = -1;
    while (Q.length) { var a = Q.shift(); if (a === FORK.kitchen) { var L = []; while (a >= 0) { L.unshift(a); a = from[a]; } return L; } forkNext(a).forEach(function (j) { if (!shut[j] && from[j] === undefined) { from[j] = a; Q.push(j); } }); } return null;
  }
  var FORKORDER = {   // each makes one ticket. q: a number to choose with
    one: function (q) { var n = [6, 8, 10][q % 3]; return { t: 'A party of ' + n + '. One big table, please.', n: [n] }; },
    apart: function (q) { var k = [3, 2, 4][q % 3]; return { t: ['', '', 'Two', 'Three', 'Four'][k] + ' parties of 4. They don’t know each other, so keep them apart.', n: [4, 4, 4, 4].slice(0, k) }; },
    few: function (q) { var k = [4, 5, 6][q % 3]; return { t: 'A party of ' + (k * 2 + 2) + ', at one big table. There are only ' + k + ' tables left!', n: [k * 2 + 2], most: k }; },
    feast: function (q) { var k = [[8, 4], [10, 6], [12, 8]][q % 3]; return { t: 'A party of ' + k[0] + ', with a LOT of food. Make one big table out of ' + k[1] + ' small ones.', n: [k[0]], tables: k[1] }; },
    two: function (q) { var k = [[6, 8], [4, 10], [8, 8]][q % 3]; return { t: (k[0] === k[1] ? 'Two parties of ' + k[0] : 'A party of ' + k[0] + ', and a party of ' + k[1]) + '. Two big tables, not touching.', n: k }; },
    window: function (q) { var n = [5, 6, 7][q % 3]; return { t: 'A party of ' + n + ', all at one table by the window. Every table has to touch the window wall.', n: [n], wall: 1 }; },
    big: function (q) { var n = [10, 12, 14][q % 3]; return { t: 'A party of ' + n + ' wants the biggest tabletop that ' + n + ' people can sit around. Keep it away from the walls.', n: [n], mid: 1, big: [6, 9, 12][q % 3] }; },
    tree: function () { return { t: 'A party of 12 wants to sit all the way around the olive tree, at one table.', n: [12], tree: 1 }; },
    path: function (q) { var k = [[8, 10], [6, 12], [10, 10]][q % 3]; return { t: (k[0] === k[1] ? 'Two parties of ' + k[0] : 'A party of ' + k[0] + ', and a party of ' + k[1]) + '. Leave a clear path from the door to the kitchen.', n: k, path: 1 }; } };
  var FORKDAYS = [['one', 'apart', 'one', 'few'], ['two', 'few', 'feast', 'window', 'apart'], ['feast', 'window', 'tree', 'two', 'few'], ['window', 'path', 'feast', 'big', 'tree'], ['big', 'feast', 'path', 'window', 'two']];
  function forkTickets(s) {   // today's parties. The same save on the same day always gets the same ones
    var n = s.city.fork.n, r = seeded(Math.imul(s.day * 61 + n * 13 + 5, 2654435761) >>> 0), day = FORKDAYS[n < FORKDAYS.length ? n : 3 + n % 2], who = FORK.who.slice(); for (var i = who.length - 1; i > 0; i--) { var j = Math.floor(r() * (i + 1)), q = who[i]; who[i] = who[j]; who[j] = q; }
    return day.map(function (k, i) { var T = FORKORDER[k](n ? Math.floor(r() * 12) : i === 2 ? 1 : 0); T.k = k; T.who = who[i][0]; T.say = who[i][1]; return T; });
  }
  function forkCheck(T, P) {   // nothing back means it's right. Otherwise, the first thing that isn't
    var N = P.filter(Boolean).length, G = forkGroups(T, P).sort(function (a, b) { return a.n - b.n || a.at.length - b.at.length; }), tb = function (k) { return k === 1 ? '1 table' : k + ' tables'; }, i, got, want, d, one = T.n.length === 1; if (!N) return 'Everybody’s standing up! Where are the tables?'; if (T.tree && P[FORK.tree]) return 'There’s a tree there.';
    if (T.wall && P.some(function (q, i) { return q && i >= FORK.w; })) return 'One of those isn’t touching the window. The window is along the top.';
    if (T.mid && P.some(function (q, i) { return q && forkNext(i).length < 4; })) return 'That’s right up against the wall. They want to be out in the middle.';
    if (T.tree && !forkNext(FORK.tree).every(function (j) { return P[j]; })) return 'It doesn’t go all the way around the tree yet.';
    if (G.length > T.n.length) return one ? 'They want one big table. There are gaps between those.' : 'That’s ' + G.length + ' big tables, and there are ' + T.n.length + ' parties.'; if (G.length < T.n.length) return 'That’s only ' + (G.length === 1 ? '1 big table' : G.length + ' big tables') + ', and there are ' + T.n.length + ' parties. If two tables touch, they’re one table.';
    for (i = 0; i < G.length; i++) { got = G[i].n; want = T.n[i]; if (got === want) continue; d = Math.abs(got - want); return got < want ? (one ? 'That seats ' + got + '. ' : 'One table seats ' + got + '. ') + (d === 1 ? 'Somebody has' : d + ' people have') + ' nowhere to sit!' : (one ? 'That seats ' : 'One table seats ') + got + ', but there are only ' + want + ' of them. ' + (d === 1 ? 'An empty chair looks' : d + ' empty chairs look') + ' sad.'; }
    if (T.most && N > T.most) return 'The chairs are right! But that’s ' + tb(N) + ', and we’ve only got ' + T.most + '. Every side that touches loses 2 chairs.';
    if (T.tables && N !== T.tables) return 'The chairs are right! But that’s ' + tb(N) + ', and they need ' + T.tables + ' for all that food.';
    if (T.big && N < T.big) return 'Everybody fits! But I think there’s a bigger tabletop that still has ' + T.n[0] + ' chairs. This one’s ' + N + ' squares.';
    if (T.path && !forkPath(T, P)) return 'Everybody fits! But now nobody can get from the door to the kitchen. The chairs are in the way, too.'; return '';
  }
  function forkStep(s) { var P = s.city.fork; return !P.met ? 'note' : P.day === s.day ? 'done' : hourNow(s) >= FORK.last ? 'late' : 'work'; }
  A.forkMeet = function (s) { var P = s.city.fork; if (P.met) return no('Kreos already has the job.'); P.met = s.day; log(s, 'Kreos got a job at The Leafy Fork, moving tables.'); return ok('Kreos has a job!'); };
  A.forkShift = function (s, first) {   // everybody has sat down. first: how many parties were right the first time
    var P = s.city.fork, st = forkStep(s), many, r, E = s.city.ate; if (st !== 'work') return no(st === 'late' ? 'Everybody has gone home.' : 'There’s no shift right now.'); many = forkTickets(s).length; first = clamp(Math.floor(first) || 0, 0, many);
    r = ok(first + ' of ' + many + ' right the first time.'); r.many = many; r.first = !P.n; r.n = P.n + 1; r.perfect = first === many; r.best = P.n > 0 && first > P.best; r.coins = FORK.pay + first; P.n++; P.best = Math.max(P.best, first); P.day = s.day; pay(s, 'job', r.coins, { w: 'city', x: 'The Leafy Fork' });
    r.meal = !(E.leaf && E.leaf.d === s.day); if (r.meal) E.leaf = { n: (E.leaf ? E.leaf.n : 0) + 1, d: s.day }; if (r.first) log(s, 'Worked a whole shift at The Leafy Fork. Everybody had a chair.'); return r;
  };
  // ---- Slice of Town: a job at the pizza shop (1.98). The pizza is square and cut like the map of the city, so there are nine slices, and every order is a fraction of nine ----
  // slice: { met: the day Kreos asked about the sign, dough: the day the last dough was made (it needs a night), mixes: how many Kreos has mixed, mixed: the day of the last one, n: shifts, best, day: the last shift }
  // Dough: 3 cups of water for every 10 cups of flour. A cup of flour weighs about 120 grams and a cup of water about 237, so that's 711 for 1200: close to 60%, an ordinary pizza dough. A ticket: { t: what it says, rules }. A rule: ['n', top, how many, why], ['apart', a, b], ['both', a, b, how many],
  // ['full'] no plain slice, ['on', top, slice], ['gap', top] never side by side, ['away', a, b] never the same slice or side by side. Corners may touch
  var SLICE = { loads: [10, 20, 40, 30, 50], pay: 4, mixpay: 2, last: 19, order: ['mush', 'pepper', 'olive', 'onion'], tops: { mush: ['Mushrooms', 'mushroom'], pepper: ['Peppers', 'pepper'], olive: ['Olives', 'olive'], onion: ['Onions', 'onion'] },
    blocks: ['Restaurant Row', 'the Arts Block', 'City Hall', 'the City Market', 'the Town Square', 'the Skate Park', 'the City Park', 'the Galleries', 'the Empty Lot'], where: ['top left', 'top middle', 'top right', 'middle row, left', 'right in the middle', 'middle row, right', 'bottom left', 'bottom middle', 'bottom right'],
    who: [['Table two', 'We argued about this for an hour.'], ['The library', 'Nothing too crunchy, please.'], ['The police station', 'Quickly! But not TOO quickly.'], ['The fire station', 'Not burnt. We’ve seen enough burnt.'], ['The bus driver', 'I’ve got four minutes.'], ['City Hall', 'We’d like that in writing.'], ['The museum', 'Fresh, please. Not from a hundred years ago.'], ['Table five', 'It’s a birthday. It’s always somebody’s birthday.'], ['The record shop', 'Round, like a record. No? Square’s fine.'], ['Vinnig', 'One for the road. I’m on a LOT of roads.']] };
  function sliceFrac(k) { return k % 3 ? k + '/9' : k / 3 + '/3'; }
  function sliceWhy(k) { return k === 9 ? 'Every slice means all 9.' : k % 3 ? 'Each slice is 1/9 of the pizza, so ' + k + '/9 is ' + (k === 1 ? 'just 1 slice.' : k + ' slices.') : k === 3 ? 'Share 9 slices into 3 equal groups. Each group has 3 slices, so 1/3 is 3 slices.' : 'Share 9 slices into 3 equal groups of 3. 2/3 is two of those groups, so 6 slices.'; }
  var SLICEORDER = {   // each makes one ticket. a, b: toppings, q: a number to choose with
    one: function (a, b, q) { var k = [3, 6, 4][q % 3]; return { t: SLICE.tops[a][0] + ' on ' + sliceFrac(k) + '.', rules: [['n', a, k, sliceWhy(k)]] }; },
    all: function (a) { return { t: SLICE.tops[a][0] + ' on every slice.', rules: [['n', a, 9, sliceWhy(9)]] }; },
    rest: function (a, b, q) { var k = [3, 5, 2][q % 3]; return { t: SLICE.tops[a][0] + ' on ' + sliceFrac(k) + '. ' + SLICE.tops[b][0] + ' on all the rest.', rules: [['n', a, k, sliceWhy(k)], ['apart', a, b], ['n', b, 9 - k, 'Take ' + k + ' away from 9, and ' + (9 - k) + ' are left.']] }; },
    apart: function (a, b, q) { var k = [[3, 4], [2, 6], [1, 3]][q % 3]; return { t: SLICE.tops[a][0] + ' on ' + sliceFrac(k[0]) + ', and ' + SLICE.tops[b][0].toLowerCase() + ' on ' + sliceFrac(k[1]) + '. Never both on one slice.', rules: [['n', a, k[0], sliceWhy(k[0])], ['n', b, k[1], sliceWhy(k[1])], ['apart', a, b]] }; },
    on: function (a, b, q) { var k = [2, 3, 4][q % 3], i = [5, 6, 2, 4][q % 4]; return { t: SLICE.tops[a][0] + ' on ' + sliceFrac(k) + '. One of them has to be ' + SLICE.blocks[i] + ' (' + SLICE.where[i] + ').', rules: [['n', a, k, sliceWhy(k)], ['on', a, i]] }; },
    gap: function (a, b, q) { var k = [3, 4][q % 2]; return { t: SLICE.tops[a][0] + ' on ' + sliceFrac(k) + '. No two ' + SLICE.tops[a][1] + ' slices side by side. (Corners can touch.)', rules: [['n', a, k, sliceWhy(k)], ['gap', a]] }; },
    left: function (a, b, q) { var k = [3, 5][q % 2], m = 9 - k; return { t: SLICE.tops[a][0] + ' on ' + sliceFrac(k) + '. ' + SLICE.tops[b][0] + ' on half of what’s left.', rules: [['n', a, k, sliceWhy(k)], ['apart', a, b], ['n', b, m / 2, 'Take ' + k + ' away from 9, and ' + m + ' are left. Half of ' + m + ' is ' + m / 2 + '.']] }; },
    full: function (a, b) { return { t: SLICE.tops[a][0] + ' on 2/3, and ' + SLICE.tops[b][0].toLowerCase() + ' on 2/3. No plain slices!', rules: [['n', a, 6, sliceWhy(6)], ['n', b, 6, sliceWhy(6)], ['full']] }; },
    both: function (a, b, q) { var k = [[6, 4, 1], [3, 5, 2]][q % 2]; return { t: SLICE.tops[a][0] + ' on ' + sliceFrac(k[0]) + ', and ' + SLICE.tops[b][0].toLowerCase() + ' on ' + sliceFrac(k[1]) + '. Exactly ' + sliceFrac(k[2]) + ' gets both.', rules: [['n', a, k[0], sliceWhy(k[0])], ['n', b, k[1], sliceWhy(k[1])], ['both', a, b, k[2]]] }; },
    away: function (a, b) { return { t: SLICE.tops[a][0] + ' on 1/3, and ' + SLICE.tops[b][0].toLowerCase() + ' on 1/3. They can’t be side by side, or on the same slice. (Corners can touch.)', rules: [['n', a, 3, sliceWhy(3)], ['n', b, 3, sliceWhy(3)], ['apart', a, b], ['away', a, b]] }; } };
  var SLICEDAYS = [['one', 'all', 'one', 'one'], ['one', 'rest', 'on', 'apart', 'gap'], ['on', 'apart', 'gap', 'rest', 'left'], ['left', 'gap', 'full', 'on', 'both'], ['on', 'away', 'left', 'both', 'full']];
  function sliceTickets(s) {   // today's orders. The same save on the same day always gets the same ones
    var n = s.city.slice.n, r = seeded(Math.imul(s.day * 53 + n * 11 + 3, 2654435761) >>> 0), day = SLICEDAYS[n < SLICEDAYS.length ? n : 3 + n % 2], mix = function (L) { L = L.slice(); for (var i = L.length - 1; i > 0; i--) { var j = Math.floor(r() * (i + 1)), q = L[i]; L[i] = L[j]; L[j] = q; } return L; }, who = mix(SLICE.who), tp = mix(SLICE.order);
    return day.map(function (k, i) { var T = SLICEORDER[k](tp[i % 4], tp[(i + 1 + Math.floor(r() * 3)) % 4], n ? Math.floor(r() * 12) : i === 3 ? 2 : i ? 1 : 0); T.k = k; T.who = who[i][0]; T.say = who[i][1]; return T; });
  }
  function sliceNext(i, j) { var a = Math.min(i, j), b = Math.max(i, j); return b - a === 3 || b - a === 1 && b % 3 > 0; }   // side by side
  function sliceCheck(T, P) {   // P: nine lists of toppings. Nothing back means it's right. Otherwise, the first thing that isn't
    var has = function (a) { return P.map(function (L, i) { return L.indexOf(a) >= 0 ? i : -1; }).filter(function (i) { return i >= 0; }); }, nm = function (a) { return SLICE.tops[a][0].toLowerCase(); }, sl = function (k) { return k === 1 ? '1 slice' : k + ' slices'; }, out = '', asked = {};
    T.rules.forEach(function (R) { if (R[0] === 'n') asked[R[1]] = 1; }); SLICE.order.forEach(function (a) { if (!out && !asked[a] && has(a).length) out = 'Nobody asked for ' + nm(a) + '.'; });
    T.rules.forEach(function (R) {
      if (out) return; var A = R[1] ? has(R[1]) : [], B = R[2] && typeof R[2] === 'string' ? has(R[2]) : [], two = A.filter(function (i) { return B.indexOf(i) >= 0; }).length;
      if (R[0] === 'n' && A.length !== R[2]) out = (A.length ? 'There are ' + nm(R[1]) + ' on ' + sl(A.length) + '. ' : 'Where are the ' + nm(R[1]) + '? ') + R[3];
      if (R[0] === 'apart' && two) out = 'There’s a slice with ' + nm(R[1]) + ' and ' + nm(R[2]) + ' on it. Keep them on different slices.';
      if (R[0] === 'both' && two !== R[3]) out = 'The amounts are right. But ' + (two ? sl(two) + (two === 1 ? ' has' : ' have') : 'no slice has') + ' both, and the order says ' + sliceFrac(R[3]) + '.';
      if (R[0] === 'full') { var bare = P.filter(function (L) { return !L.length; }).length; if (bare) out = 'The amounts are right, but ' + (bare === 1 ? '1 slice is plain. ' : bare + ' slices are plain. ') + '6 and 6 is more than 9, so some slices need both.'; }
      if (R[0] === 'on' && A.indexOf(R[2]) < 0) out = 'The amount is right, but there are no ' + nm(R[1]) + ' on ' + SLICE.blocks[R[2]] + '. That’s the slice at the ' + SLICE.where[R[2]].replace('middle row, left', 'left end of the middle row').replace('middle row, right', 'right end of the middle row').replace('right in the middle', 'very middle') + '.';
      if (R[0] === 'gap' && A.some(function (i) { return A.some(function (j) { return j > i && sliceNext(i, j); }); })) out = 'The amount is right, but two ' + SLICE.tops[R[1]][1] + ' slices are side by side.';
      if (R[0] === 'away' && A.some(function (i) { return B.some(function (j) { return sliceNext(i, j); }); })) out = 'The amounts are right, but ' + nm(R[1]) + ' and ' + nm(R[2]) + ' are side by side somewhere.';
    }); return out;
  }
  function sliceLoad(s) { var f = SLICE.loads[s.city.slice.mixes % SLICE.loads.length]; return { flour: f, water: f * 3 / 10 }; }
  function sliceStep(s) { var P = s.city.slice; return !P.met ? 'sign' : !P.dough ? 'dough' : P.day === s.day ? P.mixed === s.day ? 'done' : 'mix' : P.dough >= s.day ? 'wait' : hourNow(s) >= SLICE.last ? 'late' : 'work'; }
  A.sliceMeet = function (s) { var P = s.city.slice; if (P.met) return no('Kreos already has the job.'); P.met = s.day; log(s, 'Kreos got a job at Slice of Town, on Restaurant Row.'); return ok('Kreos has a job!'); };
  A.sliceDough = function (s, water) {
    var P = s.city.slice, st = sliceStep(s), L = sliceLoad(s), r, first; if (st !== 'dough' && st !== 'mix') return no('There’s no dough to make right now.'); water = clamp(Math.floor(Number(water)) || 0, 0, 40);
    if (water !== L.water) { r = ok(water < L.water ? 'It’s all crumbs, and it won’t stick together. It needs more water.' : 'It’s soup! Now it’s stuck to everything. That’s too much water.'); r.dry = water < L.water; r.wet = !r.dry; return r; }
    first = !P.mixes; P.mixes++; P.mixed = P.dough = s.day; pay(s, 'job', SLICE.mixpay, { w: 'farm', x: 'Slice of Town' }); r = ok('Soft, stretchy, and only a little bit sticky. That’s dough!'); r.good = true; r.first = first; r.coins = SLICE.mixpay; return r;
  };
  A.sliceShift = function (s, first) {   // every order has gone out. first: how many were right the first time
    var P = s.city.slice, st = sliceStep(s), many, r, E = s.city.ate; if (st !== 'work') return no(st === 'late' ? 'The last orders have gone out.' : 'There’s no shift right now.'); many = sliceTickets(s).length; first = clamp(Math.floor(first) || 0, 0, many);
    r = ok(first + ' of ' + many + ' right the first time.'); r.many = many; r.first = !P.n; r.perfect = first === many; r.best = P.n > 0 && first > P.best; r.coins = SLICE.pay + first; P.n++; P.best = Math.max(P.best, first); P.day = P.dough = s.day; pay(s, 'job', r.coins, { w: 'farm', x: 'Slice of Town' });
    r.slice = !(E.pizza && E.pizza.d === s.day); if (r.slice) E.pizza = { n: (E.pizza ? E.pizza.n : 0) + 1, d: s.day }; if (r.first) log(s, 'Worked a whole shift at Slice of Town.'); return r;
  };
  function hotelPart(id) { return HOTEL.parts.filter(function (p) { return p.id === id; })[0]; }
  function hotelReady(s) { return TIMESTEPS.every(function (T) { return !T.main || s.city.time[T.id]; }); }   // the city has come to life
  function hotelCost(plan) { return plan.reduce(function (a, id) { return a + (id ? hotelPart(id).cost : 0); }, 0); }
  function hotelRooms(plan) { return plan.filter(function (id) { return id === 'room'; }).length; }
  function hotelOrder(plan) { return plan.map(function (id, i) { return id ? i : -1; }).filter(function (i) { return i >= 0; }); }   // built from the ground up
  function hotelBeside(i) { var x = i % 5, L = []; if (x > 0 && x - 1 !== HOTEL.tree) L.push(i - 1); if (x < 4 && x + 1 !== HOTEL.tree) L.push(i + 1); return L; }   // on the same floor. The oak is a very thick wall
  function hotelNear(i) { return hotelBeside(i).concat(i >= 5 ? [i - 5] : [], i < 10 ? [i + 5] : []); }
  // who's happy with it. ids: the squares that made them happy, so that they can move into them later
  function hotelCheck(plan) {
    var at = function (id) { return hotelOrder(plan).filter(function (i) { return plan[i] === id; }); }, cost = hotelCost(plan), n = hotelRooms(plan), rooms = at('room'), float = hotelOrder(plan).filter(function (i) { return i >= 5 && (!plan[i - 5] || plan[i - 5] === 'terrace'); }), L = [];
    L.push({ id: 'float', ok: !float.length, say: 'That part is standing on nothing at all. Everything above the ground needs something under it, and a terrace doesn’t count.', at: float });
    L.push({ id: 'cost', ok: cost <= HOTEL.budget, say: 'That comes to ' + cost + ', and I’ve got ' + HOTEL.budget + '. I’ve looked in all my pockets, and they’re very far down.' });
    L.push({ id: 'desk', ok: at('desk').some(function (i) { return i < 5; }), say: 'How does anybody get in? The front desk goes on the ground floor.' });
    L.push({ id: 'kitchen', ok: at('kitchen').length > 0, say: 'Where’s breakfast? Everybody, everywhere, wants breakfast.' });
    L.push({ id: 'rooms', ok: n >= HOTEL.rooms, say: 'That’s ' + (n || 'no') + ' guest room' + (n === 1 ? '' : 's') + '. With fewer than ' + HOTEL.rooms + ', we can’t pay for the breakfast.' });
    var need = { sonnig: at('terrace'), rustig: rooms.filter(function (i) { return i >= 10 && hotelNear(i).every(function (j) { return !plan[j] || !hotelPart(plan[j]).noisy; }); }), cogi: at('lift').length ? rooms : rooms.filter(function (i) { return i < 5; }), efikas: rooms.filter(function (i) { return hotelBeside(i).some(function (j) { return plan[j] === 'bath'; }); }) };
    HOTEL.guests.forEach(function (g) { L.push({ id: g.id, guest: true, ok: need[g.id].length > 0, say: need[g.id].length ? g.yes : g.no, at: need[g.id] }); }); return L;
  }
  function hotelAsked(s) { return HOTEL.guests.filter(function (g) { return s.city.hotel.asked[g.id]; }).length; }
  function hotelTotal(s) { return BUILDWORK.reduce(function (a, q) { return a + q.n; }, 0) + hotelOrder(s.city.hotel.plan).length; }   // in half days
  function hotelWork(s) {   // where the work is. at: which step; u: how far through this half day's work, 0 to 1; on: the crew is there right now; done: half days finished; days: how many more, about
    var H = s.city.hotel, N = hotelOrder(H.plan).length, all = hotelTotal(s), h = hourNow(s), d = H.filed ? s.day - H.filed - 1 : -1, today = d < 0 ? 0 : h < 7 ? 0 : h < 12 ? (h - 7) / 5 : h < 17 ? 1 + (h - 12) / 5 : 2, W = H.open ? all : !H.ok ? 0 : Math.min(all, H.base + (d < 0 ? 0 : d * 2 + today)), n = Math.floor(W + 1e-9), k = n, at = 'done', part = 0;
    BUILDWORK.some(function (q) { var m = q.id === 'raise' ? N : q.n; if (k < m) { at = q.id; part = k; return true; } k -= m; return false; }); return { at: at, u: at === 'done' ? 1 : W - n, part: part, on: d >= 0 && at !== 'done' && h >= 7 && h < 17, done: n, all: all, days: Math.ceil((all - W) / 2 - 1e-9), up: Math.max(0, Math.min(N, n - BUILDBASE)) };
  }
  function hotelUp(s) { return s.city.hotel.ok ? hotelWork(s).up : 0; }   // how many parts are standing
  function hotelStage(s) { var H = s.city.hotel; return !hotelReady(s) ? '' : !H.met ? 'new' : hotelAsked(s) < HOTEL.guests.length ? 'ask' : !H.ok ? 'plan' : H.open ? 'open' : !H.filed || s.day <= H.filed && !H.base ? 'permit' : hotelWork(s).at === 'done' ? 'done' : 'build'; }
  function hotelFull(s, price) { var H = s.city.hotel, n = hotelRooms(H.plan), fair = H.plan.indexOf('lift') >= 0 ? 12 : 10; return clamp(n - Math.max(0, Math.ceil(((price || H.price) - fair) / 2)), 0, n); }   // how many rooms are taken each night
  function hotelOwed(s) { var H = s.city.hotel; return H.open ? Math.min(HOTEL.most, H.owed + Math.floor(Math.max(0, s.day - H.paid) * hotelFull(s) * H.price / 10)) : 0; }   // a tenth is Kreos's. The desk keeps it for him
  A.hotelMeet = function (s) { var H = s.city.hotel; if (!hotelReady(s)) return no('Nobody’s here.'); var r = ok(''); r.first = !H.met; if (!H.met) { H.met = s.day; log(s, 'Met Hoog the giraffe, who wants to build a hotel on the empty lot. Around the oak.'); } return r; };
  A.hotelAsk = function (s, id) { var H = s.city.hotel, g = HOTEL.guests.filter(function (q) { return q.id === id; })[0]; if (!g || !H.met || !hotelReady(s)) return no('Nobody by that name is here.'); var r = ok(g.ask); r.first = !H.asked[id]; H.asked[id] = H.asked[id] || s.day; r.all = r.first && hotelAsked(s) === HOTEL.guests.length; return r; };
  A.hotelPut = function (s, i, id) {   // the same part again, or nothing, clears the square
    var H = s.city.hotel; i = Math.floor(Number(i)); if (hotelStage(s) !== 'plan') return no('There’s no plan to draw on.'); if (!(i >= 0 && i < 15)) return no('That’s off the paper.'); if (i % 5 === HOTEL.tree) return no('That’s the oak. It was here first.'); if (id && !hotelPart(id)) return no('Hoog has never heard of one of those.');
    if (id && id === 'terrace' && i < 10) return no('The terrace goes on the top floor, where the sky is.'); H.plan[i] = !id || H.plan[i] === id ? '' : id; return ok(H.plan[i] ? hotelPart(id).name + '.' : 'Rubbed out.');
  };
  A.hotelShow = function (s) {
    var H = s.city.hotel; if (hotelStage(s) !== 'plan') return no('There’s no plan to show.'); if (!hotelOrder(H.plan).length) return no('It’s a very clean piece of paper. Draw something first.'); H.shown++; var r = ok(''); r.list = hotelCheck(H.plan); r.good = r.list.every(function (q) { return q.ok; });
    if (r.good) { H.ok = s.day; log(s, 'Kreos’s plan for the hotel made everybody happy. Next, it needs a building permit from City Hall.'); } return r;
  };
  A.hotelPermit = function (s, F) {   // the big form, at City Hall. It comes back until everything on it is safe
    var H = s.city.hotel, bad; if (hotelStage(s) !== 'permit') return no(H.filed || H.open ? 'The hotel has its permit.' : 'There’s no plan to look at yet.'); if (H.filed) return no('The city is already reading it.'); if (!F || typeof F !== 'object') return no('That form is empty.');
    bad = BUILDFORM.filter(function (q) { return F[q.id] !== q.right; })[0]; if (bad) { var rb = no(bad.why); rb.fix = bad.id; return rb; } H.filed = s.day; log(s, 'Handed in the building permit form for the hotel. If the city says yes, Hoog starts digging tomorrow.'); return ok('Handed in.');
  };
  A.hotelOpen = function (s, n) { var H = s.city.hotel; if (hotelStage(s) !== 'done') return no('It isn’t finished yet.'); n = Math.floor(Number(n)); if (!HOTEL.names[n]) return no('It needs a name.'); H.name = n; H.open = H.paid = s.day; H.owed = 0; log(s, 'Kreos and Hoog opened ' + HOTEL.names[n].replace(/^The /, 'the ') + ' in the city, around a hundred-year-old oak.'); return ok(HOTEL.names[n] + ' is open!'); };
  A.hotelPrice = function (s, p) { var H = s.city.hotel; p = Number(p); if (!H.open) return no('It isn’t open yet.'); if (HOTEL.prices.indexOf(p) < 0) return no('Hoog can’t count that high. Or that low.'); H.owed = hotelOwed(s); H.paid = s.day; H.price = p; return ok('A room is ' + p + ' coins a night now.'); };
  A.hotelPay = function (s) { var H = s.city.hotel, n = hotelOwed(s); if (!H.open) return no('It isn’t open yet.'); if (!n) return no('Nothing in the envelope yet. Come back after a night or two.'); H.owed = 0; H.paid = s.day; pay(s, 'hotel', n, { w: 'farm', x: 'Share of the hotel' }); return ok('An envelope with Kreos’s name on it: ' + n + ' coins.'); };
  // the skate park, and the crew who are always there. Each knows one trick (WHEELS.tricks, park) and teaches it to anybody who says hello
  var CREW = [
    { id: 'stil', name: 'Stil', animal: 'skunk', trait: 'Thoughtful', trick: 'spin', hello: '“…Hi. I’m Stil. I draw every trick in chalk before I try it. See? This one’s half a turn. You look over your shoulder, and the rest of you follows.”', chat: '“I’m drawing a new one. It doesn’t have a name yet. It might not have a landing, either.”', done: '“You looked where you wanted to go,” said Stil. “Most people look at their feet.”' },
    { id: 'waag', name: 'Waag', animal: 'goat', trait: 'Brave', trick: 'kickflip', hello: '“I’m Waag! It’s a name AND a warning! I’ve fallen off everything in this park, and that’s how I know it all works. Flick your toes off the edge, and don’t blink!”', chat: '“Want to see my knee? No? It’s a really good one!”', done: '“YES!” shouted Waag. “Did you see that? I saw that! EVERYBODY saw that!”' },
    { id: 'vlink', name: 'Vlink', animal: 'lynx', trait: 'Smooth', trick: 'grind', hello: '“Vlink. I don’t do ramps. I do rails. It’s only balancing, except that you’re late for something. Ollie on, stand still, ollie off.”', chat: '“Hear that hum? That’s the rail. It’s warm. It’s a good day for it.”', done: '“Smooth,” said Vlink. “You didn’t rush it. That’s the whole secret.”' },
    { id: 'oupa', name: 'Oupa', animal: 'panda', trait: 'Patient', trick: 'air', hello: '“They call me Oupa. I poured this concrete, you know, when I had less gray in me. The ramp is simple. Go up, wait at the top, come down. The waiting is the trick.”', chat: '“I don’t fall any more. I just sit down, very suddenly.”', done: '“Ha!” said Oupa. “You waited! Nobody ever waits. Good.”' }
  ];
  var PARK = { tries: 6 };
  function crewAway(s) { return season(s).id === 'winter'; }   // (1.61) all winter long the crew is up a mountain somewhere. There's a note, and a flyer with the name torn off: a hint of a place to come
  function parkLeft(s) { return PARK.tries - (s.city.day === s.day ? s.city.today : 0); }
  function parkWhy(s, T) {   // why Kreos can't practice this one now
    var wx = weather(s), known = boardTricks(s), C = CREW.filter(function (c) { return c.trick === T.id; })[0]; return !s.wheels.board ? 'Kreos needs a skateboard. The shop back home sells them.' : !known.length ? 'It all starts with an ollie. Kreos can learn that one on the street back home.' : wx && /^(rain|snow)$/.test(wx.id) ? 'The park is too ' + (wx.id === 'rain' ? 'wet' : 'slippery') + ' today.' : C && !s.city.met[C.id] ? crewAway(s) ? 'The skater who teaches this one is away until spring.' : 'Say hello to ' + C.name + ' first.' : T.after && known.length < T.after + 1 ? crewAway(s) ? 'The ramp comes last: two more tricks after the ollie first. That’s Oupa’s rule, even when Oupa isn’t here.' : '“Show me two more tricks after that ollie,” said Oupa. “The ramp will still be here.”' : '';
  }
  A.parkMeet = function (s, id) { var c = CREW.filter(function (q) { return q.id === id; })[0]; if (!c) return no('Nobody by that name is here.'); if (crewAway(s)) return no('Nobody’s here. The crew comes back in spring.'); var first = !s.city.met[id], r = ok(''); if (first) { s.city.met[id] = s.day; log(s, 'Met ' + c.name + ' at the skate park in the city.'); } r.first = first; r.line = first ? c.hello : c.chat; return r; };
  A.crewNote = function (s) { if (!crewAway(s)) return no('There’s no note. The crew is right here!'); var r = ok(''); r.first = !s.city.note; s.city.note = s.city.note || s.day; if (r.first) log(s, 'The skate crew has gone up a mountain for the winter. Kreos would like to know which mountain.'); return r; };
  // free skate (1.30): a run along the sidewalks, for a skater who knows every trick. The run itself is in game.js; here is only the record of it
  function freeWhy(s) { var wx = weather(s); return crewAway(s) ? 'The sidewalks are too icy to skate the city, and the pier is closed. Both open again in spring.' : boardTricks(s).length < WHEELS.tricks.length ? 'Kreos has a few more tricks to learn first.' : wx && /^(rain|snow)$/.test(wx.id) ? 'The sidewalks are too ' + (wx.id === 'rain' ? 'wet' : 'slippery') + ' today.' : ''; }
  // the leaderboard (1.32): the ten best runs, by points, kept in this save only. The crew and two friends have scores on it to beat
  var SKATE = { rows: 10, star: 5, crew: [['oupa', 1500], ['vlink', 900], ['waag', 500], ['stil', 300], ['vinnig', 150], ['cogi', 60]], no: 'ASS A55 AZZ FUK FUC FUX FCK FUQ SEX S3X TIT CUM FAG KKK DIK DIC DCK COK COC CUN CNT NIG NGR PIS JIZ VAG KYS WTF STD HOE'.split(' ') };
  function skatePoints(m, stars) { return m + stars * SKATE.star; }
  function skateBoard(s) { return SKATE.crew.map(function (q) { return { id: q[0], p: q[1] }; }).concat(s.city.run.board).sort(function (a, b) { return b.p - a.p || (a.id ? 1 : 0) - (b.id ? 1 : 0); }).slice(0, SKATE.rows); }
  function lastRun(s) {   // (1.86) the last run, where it came, the score just ahead of it, and the top score
    var R = s.city.run, L = R.last || R.board.filter(function (q) { return q.k === R.n; })[0]; if (!L) return null; var all = SKATE.crew.map(function (q) { return { id: q[0], p: q[1] }; }).concat(R.board).sort(function (a, b) { return b.p - a.p; }), up = all.filter(function (q) { return q.p > L.p || q.p === L.p && !q.id && q.k < L.k; });
    return { run: L, rank: up.length + 1, next: up[up.length - 1] || null, top: up[0] || null };
  }
  function initials(v) { v = String(v || '').toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 3); return v && SKATE.no.indexOf(v) < 0 ? v : ''; }
  A.skateName = function (s, v) { var n = initials(v), R = s.city.run, E = R.board.filter(function (q) { return q.k === R.n; })[0]; if (!n) return no('Try three other letters.'); R.who = n; if (E) E.n = n; if (R.last) R.last.n = n; return ok(n + ' is on the board.'); };
  // the viewer at the end of the pier (1.59): the first day he saw each thing
  var LOOKS = { sea: '', dolphins: 'Dolphins! Four of them, and one is showing off.', land: 'Land, all the way across the water. “I wonder what’s there,” said Kreos.' };
  A.lookOut = function (s, id) { if (!LOOKS.hasOwnProperty(id)) return no('Nothing but water.'); if (crewAway(s)) return no('The pier is closed until spring.'); if (id !== 'sea' && !s.city.look.sea) return no('The viewer is at the end of the pier.'); var r = ok(LOOKS[id]); r.first = !s.city.look[id]; s.city.look[id] = s.city.look[id] || s.day; if (r.first && id === 'dolphins') log(s, 'Saw dolphins from the end of the pier.'); if (r.first && id === 'land') log(s, 'There’s land on the other side of the ocean. Kreos wonders what’s there.'); return r; };
  A.freeSkate = function (s, m, stars) {
    if (crewAway(s) || boardTricks(s).length < WHEELS.tricks.length) return no(freeWhy(s)); m = clamp(Math.floor(m) || 0, 0, 1e6); stars = clamp(Math.floor(stars) || 0, 0, 1e6); var R = s.city.run, best = m > R.best, r, E; R.n++; E = { n: R.who, p: skatePoints(m, stars), m: m, s: stars, d: s.day, k: R.n }; R.last = { n: E.n, p: E.p, m: m, s: stars, d: s.day, k: R.n }; R.board = R.board.concat([E]).sort(function (a, b) { return b.p - a.p; }).slice(0, SKATE.rows); R.stars = Math.max(R.stars, clamp(Math.floor(stars) || 0, 0, 1e6)); if (best) { R.best = m; log(s, 'A new best free skate: ' + m + ' meters.'); }
    r = ok(m >= 800 ? '“That’s the whole city,” said Oupa. “I’m going to have to pour more of it.”' : m >= 500 ? '“I ran along beside you!” shouted Waag. “For a BIT!”' : m >= 300 ? '“Smooth,” said Vlink. From Vlink, that’s a speech.' : m >= 150 ? 'Stil drew the whole run in chalk. It went round the corner.' : '“Pads on, and up you get,” said Oupa. “That’s how everybody starts.”'); r.best = best; r.points = E.p; r.rank = skateBoard(s).indexOf(E) + 1; return r;
  };
  A.parkGo = function (s, id, roll) {   // roll: 0 to 1, for a trick he knows. The ramp still gets him now and then
    var T = WHEELS.tricks.filter(function (q) { return q.id === id; })[0]; if (!T) return no('Nobody here knows that one.'); var known = boardTricks(s).indexOf(T) >= 0, why = known ? s.wheels.board && /too (wet|slippery)/.test(parkWhy(s, T)) ? parkWhy(s, T) : '' : parkWhy(s, T), r; if (why) return no(why);
    if (known) { var slip = id === 'air' && (roll === undefined ? Math.random() : roll) < 0.22; r = ok(crewAway(s) ? slip ? 'Whoops! Down the ramp on both knee pads. Nobody saw. Up again!' : T.name + '! It echoed all round the empty park.' : slip ? 'Whoops! Down the ramp on both knee pads. “Up you get!” said Oupa. “Go again!”' : T.name + '! The whole park clapped.'); r.trick = id; r.landed = !slip; return r; } if (!T.park) return no('Kreos can learn that one on the street back home.'); if (parkLeft(s) < 1) return no('That’s enough falling for one day. The park will be here tomorrow.');
    var c = s.city; c.today = (c.day === s.day ? c.today : 0) + 1; c.day = s.day; c.tries[id] = (c.tries[id] || 0) + 1; var done = c.tries[id] >= T.need, every = done && boardTricks(s).length === WHEELS.tricks.length, C = CREW.filter(function (q) { return q.trick === id; })[0]; r = ok(crewAway(s) && !done ? ['So close! Up again.', 'Down, and up again. It’s easier to try things when nobody’s looking.', 'Nearly! Kreos remembered what ' + C.name + ' said, and nodded.'][c.tries[id] % 3] : done ? 'Kreos landed it! ' + (crewAway(s) ? 'And nobody saw! Wait until ' + C.name + ' hears about this.' : C.done) + (every ? ' That’s every trick in the park. Now the whole city is open for a free skate!' : '') : id === 'air' ? ['Down the ramp on both knee pads. “That’s what they’re for,” said Oupa.', 'Whoops! Knees, elbows, and up again. “Wait a little longer at the top,” said Oupa.', 'So close! Kreos slid all the way down, and gave a thumbs up.'][c.tries[id] % 3] : ['So close! ' + C.name + ' nodded.', 'Down, and up again. ' + C.name + ' held out a hand.', 'Nearly! “Again,” said ' + C.name + '.'][c.tries[id] % 3]);
    if (done) log(s, C.name + ' taught Kreos a skateboard trick: the ' + T.name.toLowerCase() + '.'); r.trick = id; r.landed = done; r.learned = done; return r;
  };
  // ---- the bike and skate shop (1.25) ----
  // It opens the day after the news, once Kreos has filled WHEELS.goal orders for the grocer, who brings the news. A helmet comes with everything.
  // The bike takes deliveries round to friends' houses, once a day, and halves the way to the cave. The skateboard's first trick, the ollie, is learned on the
  // street. The others (park) are taught by new friends at the city's skate park, which isn't built yet. Anyone who learned them before 1.26 keeps them
  var WHEELS = { goal: 3, fresh: 3, stops: 3, dayGoes: 3, tipMax: 6, colors: { red: ['Red', '#d8392e'], blue: ['Blue', '#2f7fd0'], green: ['Green', '#3f9a4c'], yellow: ['Yellow', '#f0b51e'], purple: ['Purple', '#7d4fc4'], pink: ['Pink', '#ee6fa6'] },
    bike: { name: 'Bike', cost: 240, text: 'Comes with a basket and a helmet. Kreos can deliver to friends’ houses, and get to the cave in half the time.' },
    board: { name: 'Skateboard', cost: 120, text: 'Comes with a helmet. Kreos can learn his first trick, right here on the street.' },
    tricks: [{ id: 'ollie', name: 'Ollie', at: 3, tip: 'Pop the tail, and slide the front foot up. The board comes along!' }, { id: 'spin', name: 'One-eighty', at: 7, park: 'stil', need: 4, tip: 'An ollie, with a half turn. Look where you want to land.' }, { id: 'kickflip', name: 'Kickflip', at: 12, park: 'waag', need: 5, tip: 'An ollie with a flick of the toes. The board spins, and Kreos doesn’t.' },
      { id: 'grind', name: 'Rail slide', at: 1e9, park: 'vlink', need: 5, only: true, tip: 'Ollie on, stand still, ollie off. It’s mostly the standing still.' }, { id: 'air', name: 'Ramp air', at: 1e9, park: 'oupa', need: 6, only: true, after: 2, tip: 'Up the ramp, wait at the top, and come back down. The waiting is the trick.' }] };
  function freshWheels() { return { tip: 0, open: 0, bike: 0, color: 'red', board: 0, goes: 0, skated: 0, today: 0, round: 0, rounds: 0 }; }
  function wheelsOpen(s) { return !!s.wheels.open; }
  function canRide(s) { var wx = weather(s); return !!s.wheels.bike && !(wx && wx.id === 'snow') && snowDepth(s) < 1; }   // not while snow is falling, or lying an inch deep
  function wheelsDue(s) { return !s.wheels.tip && groceryOpen(s) && s.garden.orders >= WHEELS.goal; }
  function wheelsHear(s) { s.wheels.tip = s.day; log(s, 'The grocer says a bike and skate shop is opening at the shopping center tomorrow.'); }
  function boardTricks(s) { return s.wheels.board ? WHEELS.tricks.filter(function (T) { return s.wheels.goes >= T.at || T.need && (s.city.tries[T.id] || 0) >= T.need; }) : []; }
  function boardNext(s) { return WHEELS.tricks.filter(function (T) { return s.wheels.goes < T.at && !T.park; })[0] || null; }
  function goesLeft(s) { return WHEELS.dayGoes - (s.wheels.skated === s.day ? s.wheels.today : 0); }
  function roundStops(s) {   // who has asked for what today: only things Kreos has, and never what the grocer ordered. pays: more than the market, because it comes to the door
    var left = {}, L = CROP_ORDER.filter(function (k) { left[k] = standStock(s, k); return left[k] > 0; }); left.eggs = Math.floor(s.inv.eggs || 0); if (left.eggs > 0) L.push('eggs'); var out = [];
    for (var i = 0; i < WHEELS.stops && L.length; i++) { var k = L[(s.day * 3 + i) % L.length], n = Math.min(left[k], k !== 'eggs' && CROPS[k].price > 20 ? 1 : 1 + (s.day + i) % 3); left[k] -= n; if (!left[k]) L = L.filter(function (q) { return q !== k; });
      out.push({ id: FRIENDS[(s.day + i) % FRIENDS.length].id, k: k, n: n, pays: n * ((k === 'eggs' ? price(s, 'eggs') : cropPrice(s, k)) + WHEELS.fresh), words: k === 'eggs' ? n + (n === 1 ? ' duck egg' : ' duck eggs') : many(n, k) }); }
    return out;
  }
  function roundWhy(s) { var W = s.wheels, wx = weather(s), t = s.time || 0; return !W.bike ? 'Kreos needs a bike for that. The shop at the end of the shopping center sells them.' : W.round === s.day ? 'Kreos has made today’s deliveries. More tomorrow!' : !canRide(s) ? 'It’s too slippery to ride in the snow.' : t < STAND.from || t >= STAND.to ? 'Deliveries go out between 8 AM and 6 PM.' : !roundStops(s).length ? 'Kreos has nothing to deliver. Pick something in the garden first.' : ''; }
  A.buyWheels = function (s, id, color) {
    var G = id === 'bike' || id === 'board' ? WHEELS[id] : null, W = s.wheels; if (!G) return no('The shop doesn’t sell that.'); if (!wheelsOpen(s)) return no('The shop isn’t open yet.'); if (!shopsOpen(s)) return no(shopsClosedMsg());
    if (W[id]) return no('Kreos already has one.'); if (s.coins < G.cost) return no('A ' + G.name.toLowerCase() + ' costs ' + G.cost + ' coins.');
    pay(s, 'wheels', -G.cost, { x: G.name }); W[id] = s.day; if (id === 'bike' && WHEELS.colors.hasOwnProperty(color)) W.color = color; log(s, 'Bought a ' + G.name.toLowerCase() + ', with a helmet.');
    return ok(id === 'bike' ? 'A ' + WHEELS.colors[W.color][0].toLowerCase() + ' bike, with a basket! Deliveries start from the garden.' : 'A skateboard! There’s plenty of room to practice right outside.');
  };
  A.bikePaint = function (s, color) { if (!s.wheels.bike) return no('Kreos has no bike to paint.'); if (!WHEELS.colors.hasOwnProperty(color)) return no('There’s no paint like that.'); if (s.wheels.color === color) return no('It’s already that color.'); s.wheels.color = color; return ok('Fresh paint! The bike is ' + WHEELS.colors[color][0].toLowerCase() + ' now.'); };
  A.bikeRound = function (s, clean) {   // clean: how many bumps he hopped over. The smoother the ride, the bigger the tip
    var why = roundWhy(s); if (why) return no(why); var L = roundStops(s), got = 0, tip = Math.max(0, Math.min(WHEELS.tipMax, Math.floor(clean) || 0));
    L.forEach(function (q) { if (q.k === 'eggs') s.inv.eggs -= q.n; else s.garden.crops[q.k] -= q.n; got += q.pays; pay(s, q.k === 'eggs' ? 'eggs' : 'crops', q.pays, { w: 'farm', k: q.k, n: q.n }); }); if (tip) pay(s, 'visitors', tip, { x: 'Delivery tips' });
    s.wheels.round = s.day; s.wheels.rounds++; log(s, 'Kreos made ' + L.length + (L.length === 1 ? ' delivery' : ' deliveries') + ' by bike, for ' + (got + tip) + ' coins.'); var r = ok('Deliveries done! ' + got + ' coins' + (tip ? ', and ' + tip + ' more in tips for a smooth ride.' : '.')); r.coins = got + tip; return r;
  };
  A.skateGo = function (s, id) {   // id: a trick he knows already, just for fun. Without one, he practices the next
    var W = s.wheels, wx = weather(s), T = boardNext(s), known = boardTricks(s).filter(function (q) { return q.id === id && !q.only; })[0]; if (!W.board) return no('Kreos needs a skateboard for that.'); if (wx && /^(rain|snow)$/.test(wx.id)) return no('The street is too ' + (wx.id === 'rain' ? 'wet' : 'slippery') + ' to skate today.');
    if (known) { var rk = ok(known.name + '! Kreos makes it look easy.'); rk.trick = known.id; rk.landed = true; return rk; } if (id) return no('Kreos hasn’t learned that one yet.');
    if (!T) return no('That’s all the street can teach. Vinnig says the best skaters are at the skate park in the city.'); if (goesLeft(s) < 1) return no('Three tries a day is plenty. Legs need a rest, too.');
    W.today = (W.skated === s.day ? W.today : 0) + 1; W.skated = s.day; W.goes++; var done = W.goes >= T.at, r = ok(done ? 'Kreos landed it! The ' + T.name.toLowerCase() + ' is learned.' : ['A little hop. The wheels only just left the ground. Higher next time!', 'Nearly! He popped the board up, but not quite high enough.', 'Better! That one was as high as a sandwich.'][W.goes % 3]);
    if (done) log(s, 'Kreos learned a skateboard trick: the ' + T.name.toLowerCase() + '.'); r.trick = T.id; r.landed = done; r.learned = done; return r;
  };
  // ---- the grocery store ----
  function shopShut(s) { return !groceryOpen(s) ? 'The grocery store isn’t open yet.' : !shopsOpen(s) ? shopsClosedMsg() : ''; }
  A.buySeeds = function (s, k, n) {
    var C = CROPS[k], shut = shopShut(s); if (!C) return no('The grocer doesn’t have those seeds.'); if (shut) return no(shut); if (cropsFor(s).indexOf(k) < 0) return no('It’s the wrong time of year to plant ' + C.name.toLowerCase() + '.');
    n = clamp(Math.floor(n) || 1, 1, 24); var cost = n * C.seed; if (s.coins < cost) return no('Seeds for ' + n + ' bed' + (n > 1 ? 's' : '') + ' cost ' + cost + ' coins.');
    pay(s, 'seeds', -cost, { k: k, n: n }); s.garden.seeds[k] = Math.min(99, (s.garden.seeds[k] || 0) + n); return ok('Bought seeds for ' + n + ' bed' + (n > 1 ? 's' : '') + ' of ' + C.name.toLowerCase() + '.');
  };
  A.sellCrop = function (s, k, qty) {   // at Kreos's stall, like everything else he sells
    var C = CROPS[k], G = s.garden; if (!C) return no('The stall doesn’t sell that.'); if (!marketOpen(s)) return no(marketClosedMsg(s)); var have = G.crops[k] || 0; if (have < 1) return no('Nothing to sell. Pick some in the garden first.');
    var n = Math.min(have, qty === 'all' ? have : Math.max(1, Math.floor(qty) || 1)), got = 0; for (var i = 0; i < n; i++) { got += cropPrice(s, k); G.sold[k] = (G.sold[k] || 0) + 1; } G.crops[k] = have - n; pay(s, 'crops', got, { w: 'market', k: k, n: n }); s.market.earned += got;
    return ok('Sold ' + many(n, k) + ' for ' + got + ' coins.' + (cropPrice(s, k) < C.price ? ' Shoppers have plenty now: the price dropped to ' + cropPrice(s, k) + '.' : ''));
  };
  // ---- the farm stand in the garden: friends walk up and buy what he's picked, a few a day ----
  // from, to: when it's open. visits: how many come, and how many on market day. fresh: what they pay on top of the market's price. These sales don't bring the market's price down
  var STAND = { from: 3 / 24, to: 13 / 24, visits: 3, marketDay: 5, fresh: 1 };
  function standStock(s, k) { var o = s.garden.order, keep = o && o.items[k] ? Math.max(0, o.items[k] - (o.got[k] || 0)) : 0; return Math.max(0, (s.garden.crops[k] || 0) - keep); }   // what the grocer ordered is kept aside
  function standPrice(s, k) { return cropPrice(s, k) + STAND.fresh; }
  function standToday(s) { var c = s.garden.came, t = s.time || 0, on = c && c.d === s.day; return { open: t >= STAND.from && t < STAND.to, n: on ? c.n : 0, got: on ? c.got : 0, miss: on ? c.miss.slice() : [] }; }
  function standDue(s) {   // the next customer, once it's time for one: who, and what they came for. Anyone who came while Kreos was out comes back
    var D = standToday(s), n = marketDay(s) ? STAND.marketDay : STAND.visits; if (season(s).id === 'winter') return null; if (!D.open || D.n >= n || D.n > Math.floor(((s.time || 0) - STAND.from) / (STAND.to - STAND.from) * n)) return null;
    var have = CROP_ORDER.filter(function (k) { return standStock(s, k) > 0; }); if (!have.length || !s.garden.veg && !s.garden.flowers) return null;
    var pond = visitorOfDay(s), busy = barnWorking(s), who = FRIENDS.filter(function (f) { return !(pond && pond.id === f.id) && !(busy && /^(slim|kwaai)$/.test(f.id)); }), like = CROP_ORDER.filter(function (k) { return have.indexOf(k) >= 0 || cropsFor(s).indexOf(k) >= 0; }), h = s.day * 7 + D.n * 5;
    var want = D.n % 2 ? like[h % like.length] : have[h % have.length], sell = have.indexOf(want) >= 0 ? want : have.filter(function (k) { return CROPS[k].kind === CROPS[want].kind; })[0] || have[h % have.length];
    return { id: who[(s.day + D.n) % who.length].id, want: want, sell: sell, n: Math.min(standStock(s, sell), CROPS[sell].price > 20 ? 1 : 1 + h % 3) };
  }
  A.standSell = function (s) {
    var v = standDue(s); if (!v) return no('Nobody is at the farm stand right now.'); var G = s.garden, D = standToday(s), got = v.n * standPrice(s, v.sell), hit = v.want === v.sell; G.crops[v.sell] -= v.n;
    G.came = { d: s.day, n: D.n + 1, got: D.got + got, miss: hit || D.miss.indexOf(v.want) >= 0 ? D.miss : D.miss.concat(v.want) }; pay(s, 'crops', got, { w: 'farm', k: v.sell, n: v.n });
    var r = ok(friendOf(v.id).name + ' bought ' + many(v.n, v.sell) + ' at the farm stand for ' + got + ' coin' + (got === 1 ? '' : 's') + '.' + (hit ? '' : ' ' + CROPS[v.want].name + ' would have sold too!')); r.crop = v.sell; r.coins = got; r.wanted = hit; r.words = many(v.n, v.sell); return r;
  };
  A.fillOrder = function (s) {
    var G = s.garden, o = G.order, shut = shopShut(s); if (shut) return no(shut); if (!o) return no('The grocer has no order right now.'); var gave = [], left = [];
    Object.keys(o.items).forEach(function (k) { var want = o.items[k] - (o.got[k] || 0), n = Math.min(want, G.crops[k] || 0); if (n > 0) { G.crops[k] -= n; o.got[k] = (o.got[k] || 0) + n; gave.push(many(n, k)); } if (want - n > 0) left.push(many(want - n, k)); });
    if (!gave.length) return no('Nothing for the order yet. Still needed: ' + left.join(' and ') + '.'); if (left.length) return ok('Handed over ' + gave.join(' and ') + '. Still needed: ' + left.join(' and ') + '.');
    var rf = ok(orderDone(s)); if (wheelsDue(s)) { wheelsHear(s); rf.wheels = true; } return rf;
  };
  function orderDone(s) {
    var G = s.garden, o = G.order, pays = orderPays(o); Object.keys(o.items).forEach(function (k) { pay(s, 'grocery', Math.ceil(o.items[k] * CROPS[k].price * 1.5), { k: k, n: o.items[k] }); }); pay(s, 'grocery', GROCERY.bonus, { k: 'bonus' });
    G.order = null; G.orders++; log(s, 'Filled the grocer’s order for ' + pays + ' coins.'); return 'The order is filled! The grocer paid ' + pays + ' coins: half again as much as the market, and a bonus.';
  }
  // ---- the farm next door (docs/design-farm.md, 2.5): Buurman, an old plow horse, sells Kreos four fields and a small tractor ----
  // farm: { sold: coins ever made from vegetables and flowers, met: the day Kreos said hello, saw: what he has been shown, own: the day he bought it, owed: coins still to pay }
  var FARM = { sold: 500, coins: 2400, down: 600, each: 450, harvests: 4, looks: ['fields', 'tractor', 'shed'] };
  function freshFarm() { return { sold: 0, met: 0, saw: {}, own: 0, owed: 0 }; }
  function farmLeft(s) { return FARM.looks.filter(function (k) { return !s.farm.saw[k]; }); }   // what Buurman hasn't shown him yet
  function farmStep(s) {   // '': nobody has come yet. come: he's at the garden fence. tour: showing Kreos around. offer: it's for sale. own: it's Kreos's
    var F = s.farm, b = s.garden.barn; return F.own ? 'own' : F.met ? farmLeft(s).length ? 'tour' : 'offer' : b && b.done && F.sold >= FARM.sold ? 'come' : '';
  }
  A.farmMeet = function (s) { if (farmStep(s) !== 'come') return no('There’s nobody at the fence.'); s.farm.met = s.day; log(s, 'Met Buurman, the farmer next door. He wants to show Kreos his land.'); return ok('Buurman opened the gate.'); };
  A.farmLook = function (s, k) {
    if (FARM.looks.indexOf(k) < 0) return no('There’s nothing like that here.'); if (!s.farm.met) return no('That’s somebody else’s land.'); var first = !s.farm.saw[k]; if (first) s.farm.saw[k] = s.day; var r = ok('Kreos had a good look.'); r.first = first; r.all = first && !farmLeft(s).length; return r;
  };
  A.farmBuy = function (s, how) {   // how: 'all' at once, or 'down': some now, and the rest as he goes
    var F = s.farm, st = farmStep(s), c = how === 'all' ? FARM.coins : how === 'down' ? FARM.down : 0; if (st === 'own') return no('The farm is already Kreos’s.'); if (st !== 'offer') return no(st === 'tour' ? 'Have a look around first.' : 'The land isn’t for sale.'); if (!c) return no('Buurman scratched his ear.');
    if (s.coins < c) return no('That takes ' + c + ' coins, and Kreos has ' + s.coins + '. The offer stays open.'); pay(s, 'land', -c, { x: how === 'all' ? 'Four fields and a tractor' : 'The farm: first payment' }); F.own = s.day; F.owed = FARM.coins - c;
    log(s, 'Bought four fields and a small tractor from Buurman' + (F.owed ? ', for ' + c + ' coins now and ' + F.owed + ' more over time.' : ', for ' + c + ' coins.')); var r = ok('Kreos has a farm!'); r.coins = c; r.owed = F.owed; return r;
  };
  A.farmPay = function (s, how) {   // early, whenever he likes: one payment, or everything that's left
    var F = s.farm; if (!F.own) return no('Kreos hasn’t bought the farm.'); if (!F.owed) return no('The farm is all paid for.'); var c = how === 'all' ? F.owed : Math.min(F.owed, FARM.each); if (s.coins < c) return no('That takes ' + c + ' coins, and Kreos has ' + s.coins + '.');
    pay(s, 'land', -c, { x: 'The farm: a payment' }); F.owed -= c; if (!F.owed) log(s, 'Made the last payment on the farm. Every bit of it is Kreos’s.'); var r = ok(F.owed ? 'Paid Buurman ' + c + ' coins. ' + String(F.owed).replace(/(\d)(\d{3})$/, '$1,$2') + ' to go.' : 'The farm is all paid for!'); r.done = !F.owed; return r;
  };
  // ---- the gardens beside the house ----
  A.buildGarden = function (s, kind) {
    var D = GARDENS[kind]; if (!D) return no('There’s no garden like that.'); if (!groceryOpen(s)) return no('There is only grass beside the house for now.'); if (s.garden[kind]) return no('Kreos has already built the ' + D.name.toLowerCase() + '.');
    if (s.coins < D.coins || s.inv.materials < D.materials) return no('The ' + D.name.toLowerCase() + ' takes ' + D.materials + ' building materials and ' + D.coins + ' coins.'); pay(s, 'garden', -D.coins, { x: D.name }); s.inv.materials -= D.materials;
    s.garden[kind] = { built: s.day, beds: [null, null, null, null, null, null] }; if (!s.garden.order) newOrder(s); log(s, 'Built the ' + D.name.toLowerCase() + ' beside the house.');
    return ok('Built the ' + D.name.toLowerCase() + ': six beds, ready to plant!' + (season(s).id === 'winter' ? ' The ground is frozen, so planting waits for spring.' : ' The grocer sells the seeds.'));
  };
  A.lemonade = function (s) {
    var b = s.garden.barn; if (!b || b.done) return no('There are no builders here today.'); if (!barnWorking(s)) return no('Slim and Kwaai are waiting for dry weather.'); if (b.lem === s.day) return no('Slim and Kwaai have had their lemonade today.');
    if (s.coins < LEMONADE.coins) return no('Lemons and honey cost ' + LEMONADE.coins + ' coins.'); pay(s, 'garden', -LEMONADE.coins, { x: 'Lemonade for the builders' }); b.lem = s.day; log(s, 'Brought the barn builders some lemonade.'); return ok('Fresh lemonade, coming up!');
  };
  A.buyBarn = function (s) {
    var G = s.garden; if (!groceryOpen(s)) return no('There is only grass beside the house for now.'); if (G.barn) return no(G.barn.done ? 'The barn is already finished.' : 'The builders are already hard at work.');
    if (s.coins < BARN.coins || s.inv.materials < BARN.materials) return no('A barn takes ' + BARN.materials + ' building materials and ' + BARN.coins + ' coins.'); pay(s, 'garden', -BARN.coins, { x: 'The barn' }); s.inv.materials -= BARN.materials; G.barn = { start: s.day, n: 0, done: 0, lem: 0 };
    log(s, 'Hired Slim and Kwaai to build a barn beside the garden.'); return ok('Slim and Kwaai are here to build the barn! It takes about ' + BARN.days + ' dry days.');
  };
  function plantOk(s, kind, k) {
    var C = CROPS[k], G = s.garden[kind]; if (!G) return 'Build the garden first.'; if (season(s).id === 'winter') return 'The ground is frozen. The beds rest until spring.'; if (!C || C.kind !== kind) return 'Pick some seeds to plant first.';
    if (!(s.garden.seeds[k] > 0)) return 'No seeds left for ' + C.name.toLowerCase() + '. The grocery store sells them.'; if (cropsFor(s).indexOf(k) < 0) return 'It’s the wrong time of year to plant ' + C.name.toLowerCase() + '. Keep the seeds for ' + C.sow.join(' or ') + '.'; return '';
  }
  A.plantBed = function (s, kind, i, k) {
    var why = plantOk(s, kind, k); if (why) return no(why); var B0 = s.garden[kind].beds; if (!(i >= 0 && i < B0.length) || B0[i]) return no('Something is already growing there.');
    s.garden.seeds[k]--; B0[i] = { k: k, g: 0, w: false, c: false }; return ok('Planted ' + CROPS[k].name.toLowerCase() + '. Water the bed every day to make it grow.');
  };
  A.plantAll = function (s, kind, k) {
    var why = plantOk(s, kind, k), n = 0; if (why) return no(why); var B0 = s.garden[kind].beds; B0.forEach(function (b, i) { if (!b && s.garden.seeds[k] > 0) { s.garden.seeds[k]--; B0[i] = { k: k, g: 0, w: false, c: false }; n++; } });
    return n ? ok('Planted ' + CROPS[k].name.toLowerCase() + ' in ' + n + ' bed' + (n > 1 ? 's' : '') + '. Water them every day.') : no('Every bed is full.');
  };
  function growing(s, kind) { return s.garden[kind] ? s.garden[kind].beds.filter(function (b) { return b && !bedReady(b); }) : []; }
  A.waterGarden = function (s, kind) {
    var L = growing(s, kind), dry = L.filter(function (b) { return !b.w; }), wx = weather(s); if (!L.length) return no('Nothing here needs water.'); if (wx && wx.id === 'rain') return no('It’s raining! The garden is getting plenty of water.'); if (!dry.length) return no('The beds are already watered today.');
    dry.forEach(function (b) { b.w = true; }); return ok('Watered the ' + GARDENS[kind].name.toLowerCase() + ' with pond water.' + (pondFeeds(s) ? ' The pond is healthy, so the water feeds the plants too.' : ' If the pond were healthier, its water would feed the plants too.'));
  };
  A.feedGarden = function (s, kind) {
    var L = growing(s, kind).filter(function (b) { return !b.c; }); if (!L.length) return no('Nothing here needs pond mud.'); if (s.inv.mud < 1) return no('Recover mud from the pond first.'); s.inv.mud--; L.forEach(function (b) { b.c = true; });
    return ok('Spread pond mud around the plants. They’ll grow faster until they’re picked.');
  };
  function pick(s, kind, i) { var b = s.garden[kind].beds[i], C = CROPS[b.k]; s.garden.crops[b.k] = Math.min(999, (s.garden.crops[b.k] || 0) + C.gives); s.garden[kind].beds[i] = null; return b.k; }
  A.pickBed = function (s, kind, i) {
    var b = s.garden[kind] && s.garden[kind].beds[i]; if (!b) return no('Nothing is growing there.'); if (!bedReady(b)) return no('Not ripe yet: about ' + bedDays(s, b) + ' more day' + (bedDays(s, b) > 1 ? 's' : '') + ' with water.');
    var k = pick(s, kind, i); return ok('Picked ' + many(CROPS[k].gives, k) + '. Kreos can sell that at his stall.');
  };
  A.pickGarden = function (s, kind) {
    var got = {}; if (!s.garden[kind]) return no('Build the garden first.'); s.garden[kind].beds.forEach(function (b, i) { if (bedReady(b)) { var k = pick(s, kind, i); got[k] = (got[k] || 0) + CROPS[k].gives; } }); var L = Object.keys(got);
    return L.length ? ok('Picked ' + L.map(function (k) { return many(got[k], k); }).join(', ') + '. Kreos can sell that at his stall.') : no('Nothing is ripe yet.');
  };
  // ---- market and house ----
  A.sellGood = function (s, g, qty) {
    var G = GOODS[g]; if (!G) return no('The stall does not buy that.');
    if (!townOpen(s)) return no('The market opens once your pond is alive.');
    if (!marketOpen(s)) return no(marketClosedMsg(s));
    var have = stock(s, g);
    if (have < 1) return no(G.fish ? 'No grown pair of ' + G.name.toLowerCase() + ' to sell. Fish sell in pairs once both are fully grown.' : 'No ' + G.name.toLowerCase() + ' to sell.');
    var n = Math.min(have, qty === 'all' ? have : Math.max(1, Math.floor(qty) || 1)), got = 0;
    for (var i = 0; i < n; i++) { got += price(s, g); s.market.sold[g] = (s.market.sold[g] || 0) + 1; }
    if (G.fish) { var f = s.fish[G.fish]; f.each.sort(function (a, b) { return b - a; }); f.each.splice(0, n * 2); f.n -= n * 2; f.mat = avgMat(f); if (f.sick > f.n) f.sick = f.n; }
    else s.inv[G.inv] -= n;
    pay(s, G.fish ? 'fish' : g, got, { k: g, n: n }); s.market.earned += got; countSales(s, got);
    return groceryTip(s, ok('Sold ' + n + ' ' + G.unit + (n > 1 ? 's' : '') + (G.fish ? ' of ' + G.name.toLowerCase() : '') + ' for ' + got + ' coins.' + (price(s, g) < G.base ? ' Shoppers have plenty now: the price dropped to ' + price(s, g) + '.' : '')));
  };
  A.buyUpgrade = function (s, id) {
    var U = UPGRADES[id]; if (!U) return no('Unknown upgrade.');
    if (!townOpen(s)) return no('The market opens once your pond is alive.');
    if (!marketOpen(s)) return no(marketClosedMsg(s));
    if (s.upgrades[id]) return no('Kreos already has the ' + U.name.toLowerCase() + '.');
    if (s.coins < U.cost) return no('The ' + U.name.toLowerCase() + ' costs ' + U.cost + ' coins.');
    pay(s, 'upgrades', -U.cost, { x: U.name }); s.upgrades[id] = s.day;
    log(s, 'Bought the ' + U.name.toLowerCase() + '. ' + U.does);
    return ok('Bought the ' + U.name.toLowerCase() + '. ' + U.does);
  };
  A.buyDecor = function (s, id) {
    var D = DECOR[id]; if (!D) return no('Unknown item.');
    if (!townOpen(s)) return no('The market opens once your pond is alive.');
    if (!marketOpen(s)) return no(marketClosedMsg(s));
    if (s.house.owned[id]) return no('Kreos already has the ' + D.name.toLowerCase() + '.');
    if (s.coins < D.cost) return no('The ' + D.name.toLowerCase() + ' costs ' + D.cost + ' coins.');
    var first = !DECOR_ORDER.some(function (k) { return s.house.owned[k]; });
    pay(s, 'home', -D.cost, { x: D.name }); s.house.owned[id] = true; s.house.placed[id] = true;
    if (first) log(s, 'Bought the first thing for the house: a ' + D.name.toLowerCase() + '. It is starting to feel like home.');
    return ok('Bought the ' + D.name.toLowerCase() + ' and put it in the house.' + (id === 'records' ? ' Tap it at home to pick a record.' : '') + ' Cozy ' + cozy(s) + '.');
  };
  A.placeDecor = function (s, id, on) {
    var D = DECOR[id]; if (!D || !s.house.owned[id]) return no('Buy it at the market first.');
    s.house.placed[id] = !!on;
    return ok(on ? 'Put out the ' + D.name.toLowerCase() + '.' : 'Stored the ' + D.name.toLowerCase() + ' in the closet.');
  };
  A.buyMaterials = function (s, n) {
    if (!townOpen(s)) return no('The market opens once your pond is alive.');
    if (s.place === 'shops') { if (!shopsOpen(s)) return no(shopsClosedMsg()); } else if (!marketOpen(s)) return no(marketClosedMsg(s));   // at the hardware store, or Oulik's stall (1.86): the same price
    n = clamp(Math.floor(n) || 1, 1, 20); var cost = n * B.lumber.cost;
    if (s.coins < cost) return no(n + ' building material' + (n > 1 ? 's cost ' : ' costs ') + cost + ' coins.');
    pay(s, 'materials', -cost); s.inv.materials += n;
    return ok('Bought ' + n + ' building material' + (n > 1 ? 's' : '') + ' for ' + cost + ' coins.');
  };
  A.fixRepair = function (s, id) {
    var r = openRepairs(s).filter(function (x) { return x.id === id; })[0];
    if (!r) return no('Nothing to fix there.');
    if (s.inv.materials < r.materials) return no('Fixing the ' + r.name.toLowerCase() + ' takes ' + r.materials + ' building materials and Kreos has ' + s.inv.materials + '. Buy more at the hardware store, or at the market’s home goods stall (' + B.lumber.cost + ' coins each).');
    if (s.coins < r.coins) return no('Fixing the ' + r.name.toLowerCase() + ' costs ' + r.coins + ' coins for parts.');
    s.inv.materials -= r.materials; pay(s, 'repairs', -r.coins); s.house.fixed[r.id + '-' + year(s)] = s.day;
    log(s, 'Fixed the ' + r.name.toLowerCase() + '.');
    return ok('Fixed the ' + r.name.toLowerCase() + '. Cozy ' + cozy(s) + '.');
  };

  // ---- the garage toy workshop (design section 8) ----
  // clear one piece of junk. roll (0 to 1) decides whether the hidden treasure turns up in this piece: the
  // chance is 1 in however many hiding places are left, so each is equally likely and the last one is certain.
  A.cleanJunk = function (s, i, roll) {
    var J = JUNK[i]; if (!J) return no('Nothing there.');
    if (!townOpen(s)) return no('The garage opens once your pond is alive.');
    if (s.house.junk[i]) return no('Kreos already cleared that.');
    var left = junkLeft(s), spots = hidesLeft(s), r = typeof roll === 'number' && roll >= 0 && roll < 1 ? roll : ((s.day * 7919 + i * 104729) % 997) / 997, res, msg = J.text;
    s.house.junk[i] = true;
    if (J.gain === 'wood') s.inv.materials += 1; else if (J.gain === 'coin') pay(s, 'recycling', 1);
    var got = null;
    if (J.hide && !s.house.find && r * spots < 1) {
      got = s.house.find = FIND_ORDER[Math.min(FIND_ORDER.length - 1, Math.floor(r * spots * FIND_ORDER.length))];
      log(s, 'Found something in the garage: ' + FINDS[got].name.replace(/^An? /, function (a) { return a.toLowerCase(); }) + '!');
    }
    if (J.boombox) log(s, 'Found an old-school boombox in the garage. It still plays!');
    if (left === 1) { pay(s, 'recycling', 5); log(s, 'Cleared all the junk out of the garage.'); msg += ' The garage is empty! +5 coins.'; }
    res = ok(msg); res.find = got; res.boombox = !!J.boombox; return res;
  };
  A.fixGarage = function (s) {
    if (!townOpen(s)) return no('The garage opens once your pond is alive.');
    if (s.house.workshop) return no('The workshop is already open.');
    if (s.house.kit) return no('It’s all paid for. Bring the rest of the pieces in.');
    if (junkLeft(s)) return no('There’s no room for a workbench yet. Clear out the old junk first (' + junkLeft(s) + ' left).');
    if (s.inv.materials < GARAGE.materials) return no('Setting up the workshop takes ' + GARAGE.materials + ' building materials and Kreos has ' + Math.floor(s.inv.materials) + '. Buy more at the hardware store, or at the market’s home goods stall.');
    if (s.coins < GARAGE.coins) return no('Setting up the workshop costs ' + GARAGE.coins + ' coins for a workbench and tools.');
    s.inv.materials -= GARAGE.materials; pay(s, 'workshop', -GARAGE.coins); s.house.kit = s.day; s.house.setup = 0;
    return ok('Everything for the workshop is outside. Kreos will bring it in one piece at a time.');
  };
  A.bringIn = function (s) {
    if (s.house.workshop) return no('The workshop is already open.');
    if (!s.house.kit) return no('There’s nothing to bring in yet.');
    var P = SETUP[s.house.setup++];
    if (s.house.setup < SETUP.length) return ok(P.text);
    s.house.workshop = s.day; log(s, 'Set up the garage as a toy workshop.');
    return ok(P.text + ' The toy workshop is open! Mix parts to make a toy, and add pond materials to make it worth more.');
  };
  // a toy design from the workshop, checked and tidied: unknown parts are refused
  function cleanName(t) { return String(t == null ? '' : t).replace(/[\u0000-\u001f<>]/g, '').replace(/\s+/g, ' ').trim().slice(0, TOY.nameMax); }
  function toySpec(spec) {
    spec = spec || {};
    var x = { body: spec.body, wheels: spec.wheels === true, paint: spec.paint || 'plain', deco: spec.deco || 'none', extras: [], name: cleanName(spec.name) };
    if (!TOY.bodies[x.body] || !TOY.paints[x.paint] || !TOY.decos[x.deco]) return null;
    var ex = Array.isArray(spec.extras) ? spec.extras : [];
    TOY.extraOrder.forEach(function (k) { if (ex.indexOf(k) >= 0) x.extras.push(k); });
    if (!x.name) x.name = defaultToyName(x);
    return x;
  }
  function defaultToyName(x) { var p = TOY.paints[x.paint]; return (x.paint === 'plain' ? 'Wooden' : x.paint === 'mulberry' ? 'Mulberry' : p.name) + ' ' + TOY.bodies[x.body].toLowerCase(); }
  // what a toy is worth, part by part, so the toy card can say why
  function toyValue(x) {
    var parts = [{ label: TOY.bodies[x.body], value: TOY.base }];
    if (x.body === 'dragon') parts.push({ label: 'Wings', value: TOY.dragon.value });
    if (x.wheels) parts.push({ label: 'Wheels', value: TOY.wheels.value });
    var P = TOY.paints[x.paint]; if (P.value) parts.push({ label: P.name, value: P.value, pond: !!P.pond });
    var D = TOY.decos[x.deco]; if (D.value) parts.push({ label: D.name, value: D.value });
    x.extras.forEach(function (k) { parts.push({ label: TOY.extras[k].name, value: TOY.extras[k].value, pond: true }); });
    return { value: parts.reduce(function (a, p) { return a + p.value; }, 0), parts: parts };
  }
  // what making it uses up
  function toyCost(x) {
    var c = { materials: x.body === 'dragon' ? 1 + TOY.dragon.materials : 1, coins: (x.wheels ? TOY.wheels.coins : 0) + TOY.paints[x.paint].coins, use: {} };
    if (TOY.paints[x.paint].pond) c.use[TOY.paints[x.paint].pond] = 1;
    x.extras.forEach(function (k) { c.use[TOY.extras[k].inv] = 1; });
    return c;
  }
  var USE_NAME = { berries: 'cup of mulberries', feathers: 'duck feather', scales: 'handful of fish scales', reeds: 'reed' };
  function toyBodies(s) { return TOY.bodyOrder.filter(function (b) { return b !== 'dragon' || s.fantasy.dragon; }); }   // nobody can carve a dragon who hasn't met one
  A.makeToy = function (s, spec) {
    if (!s.house.workshop) return no('Fix up the garage first to open the workshop.');
    var x = toySpec(spec); if (!x) return no('Pick a body, a paint and a decoration first.');
    if (x.body === 'dragon' && !s.fantasy.dragon) return no('Kreos has never seen a dragon up close. How would he know what to carve?');
    if (shelfToys(s).length >= TOY.maxToys) return no('The garage shelf is full (' + TOY.maxToys + ' toys). Put some on the toy stall at the market first.');
    var c = toyCost(x);
    if (x.body === 'dragon' && s.inv.materials < c.materials) return no('A toy dragon needs ' + c.materials + ' building materials: one for the body and one for the wings.');
    if (s.inv.materials < c.materials) return no('Every toy needs 1 building material for its body, and Kreos has none. Buy more at the hardware store, or at the market’s home goods stall.');
    if (s.coins < c.coins) return no('The wheels and paint for this toy cost ' + c.coins + ' coins.');
    var short = Object.keys(c.use).filter(function (k) { return Math.floor(s.inv[k] || 0) < c.use[k]; })[0];
    if (short) return no('This toy needs a ' + USE_NAME[short] + ', and Kreos has none. ' + (short === 'berries' ? 'Pick mulberries in July and August.' : TOY.extras[TOY.extraOrder.filter(function (k) { return TOY.extras[k].inv === short; })[0]].from));
    s.inv.materials -= c.materials; pay(s, 'parts', -c.coins);
    Object.keys(c.use).forEach(function (k) { s.inv[k] -= c.use[k]; });
    if (c.use.berries) berryBatches(s);
    var v = toyValue(x), first = !s.toyNext || s.toyNext === 1;
    var toy = { id: s.toyNext || 1, name: x.name, body: x.body, wheels: x.wheels, paint: x.paint, deco: x.deco, extras: x.extras, value: v.value, price: v.value, stall: false, day: s.day };
    s.toyNext = toy.id + 1; s.toys.push(toy);
    if (first) log(s, 'Made the first toy in the workshop: ' + toy.name + '.');
    return ok('Made “' + toy.name + '”. It’s worth about ' + toy.value + ' coins. Price it and put it on the toy stall at the market.');
  };
  // toys on the stall are at the market, so they take up no room on the garage shelf
  function shelfToys(s) { return s.toys.filter(function (t) { return !t.stall; }); }
  function stallToys(s) { return s.toys.filter(function (t) { return t.stall; }); }
  function toyById(s, id) { return s.toys.filter(function (t) { return t.id === Math.floor(id); })[0] || null; }
  // ---- the toy stall at the market (design section 9) ----
  A.setToyPrice = function (s, id, price) {
    var t = toyById(s, id); if (!t) return no('That toy isn’t on the shelf.');
    var p = Math.round(Number(price));
    if (!(p >= TOY.minPrice)) return no('A toy costs at least ' + TOY.minPrice + ' coin.');
    if (p > TOY.maxPrice) return no('Nobody would pay more than ' + TOY.maxPrice + ' coins for a toy.');
    if (p === t.price) return no(t.name + ' already costs ' + p + ' coins.');
    t.price = p;
    return ok(t.name + ' now costs ' + p + ' coins.');
  };
  A.stallToy = function (s, id, on) {
    var t = toyById(s, id); if (!t) return no('That toy isn’t on the shelf.');
    if (!townOpen(s)) return no('The market opens once your pond is alive.');
    if (!marketOpen(s)) return no(marketClosedMsg(s));
    if (!!on === t.stall) return no(on ? t.name + ' is already on the stall.' : t.name + ' isn’t on the stall.');
    if (on && stallToys(s).length >= TOY.maxStall) return no('The toy stall is full (' + TOY.maxStall + ' toys). Wait for some to sell, or take one back.');
    if (!on && shelfToys(s).length >= TOY.maxToys) return no('There’s no room on the garage shelf (' + TOY.maxToys + ' toys). Leave ' + t.name + ' on the stall for now.');
    t.stall = !!on;
    return ok(on ? 'Put ' + t.name + ' on the toy stall for ' + t.price + ' coins. Shoppers come by all day; you’ll see what sold tonight.' : 'Took ' + t.name + ' back off the stall.');
  };
  // who comes to the toy stall today: picked from the day number, more on market day
  function shoppersToday(s) {
    var n = marketDay(s) ? STALL.marketDayShoppers : STALL.shoppers, out = [], start = (s.day * 7) % SHOPPERS.length;
    for (var i = 0; i < n; i++) out.push(SHOPPERS[(start + i * 3) % SHOPPERS.length]);
    return out;
  }
  // ---- friends at the toy stall (design section 51) ----
  // who comes to look today: a few different friends each day, so all five come round within three days
  function friendsToday(s) {
    var n = marketDay(s) ? STALL.marketDayFriends : STALL.friends, out = [];
    for (var i = 0; i < n; i++) out.push(FRIENDS[(s.day * 2 + i) % FRIENDS.length].id);
    return out;
  }
  function friendsDue(s) { return marketOpen(s) && s.toys.some(function (t) { return t.stall; }) ? friendsToday(s).filter(function (id) { return !s.market.looked[id]; }) : []; }
  function wantWords(w) { return WANTS[w].replace(/ \(.*\)/, ''); }   // said out loud, without the explanation in brackets
  function tasteWords(x) { return KINDS[x.likes] + (x.wants === 'cheap' ? ' and always wants a bargain' : ' and ' + wantWords(x.wants)); }
  function sellToFriend(s, id, t) {
    s.toys = s.toys.filter(function (x) { return x !== t; }); pay(s, 'toys', t.price, { w: 'market', x: t.name, n: 1 }); s.market.buzz = Math.min(STALL.maxBuzz, s.market.buzz + 1);
    log(s, friendOf(id).name + ' bought ' + t.name + ' for ' + t.price + ' coins and is telling everyone at the market about it.');
  }
  function friendOf(id) { return FRIENDS.filter(function (f) { return f.id === id; })[0]; }
  // A friend looks over the toys and speaks up about one: buys it if it suits and the price is right, makes
  // an offer if it costs too much, or says what would suit better. Then a tip about one of today's shoppers.
  A.friendLook = function (s, id) {
    var T = TASTES[id]; if (!T || friendsDue(s).indexOf(id) < 0) return no('Nobody is looking right now.');
    var on = s.toys.filter(function (t) { return t.stall; }), fit = function (t) { return toyFit(T, t); };
    var best = function (list) { return list.sort(function (a, b) { return fit(b).score - fit(a).score || a.price - b.price || a.id - b.id; })[0]; };
    var keen = on.filter(function (t) { return fit(t).likes; }), can = keen.filter(function (t) { return t.price <= fit(t).max; }), t = best(can) || best(keen) || on[0], f = fit(t), say, kind;
    var love = f.kind && f.trait ? 'This is exactly my kind of toy!' : f.kind ? (t.body === 'dragon' ? 'A dragon! Who doesn’t love a dragon?' : 'I love ' + KINDS[T.likes] + '!') : 'I do like ' + wantWords(T.wants) + '.';
    if (can.length) {
      kind = 'buy'; say = love + ' ' + t.price + ' coins is a ' + (f.max - t.price >= 3 ? 'great price. I would have paid ' + f.max + '!' : 'fair price.') + ' I’ll take ' + t.name + ', and I’ll show it to everyone.';
      sellToFriend(s, id, t);
    } else if (keen.length) { kind = 'offer'; say = love + ' But ' + t.price + ' coins is more than I want to pay for ' + t.name + '. I’d buy it for ' + f.max + '.'; }
    else { kind = 'pass'; say = t.name + ' is nicely made, but it’s not for me. I’m looking for ' + tasteWords(T) + '. I’d pay about ' + T.budget + ' coins.'; }
    var sh = shoppersToday(s)[friendsToday(s).indexOf(id)], tip = sh ? sh.name + ' the ' + sh.animal + ' is shopping today. ' + sh.name + ' likes ' + tasteWords(sh) + ', and has about ' + sh.budget + ' coins to spend.' : '';
    s.market.looked[id] = true; s.notebook.friends[id] = true; if (sh) s.notebook.shoppers[sh.id] = true;
    var r = ok(say); r.kind = kind; r.toy = t.id; r.pix = t; r.name = t.name; r.offer = kind === 'offer' ? f.max : 0; r.tip = tip; return r;
  };
  // Kreos takes a friend's offer: the toy sells for what the friend would pay
  A.takeOffer = function (s, id, toyId) {
    var T = TASTES[id], t = toyById(s, toyId); if (!T || !t || !t.stall || !s.market.looked[id]) return no('That offer is gone.');
    var f = toyFit(T, t); if (!f.likes) return no('That offer is gone.');
    t.price = Math.min(t.price, f.max); sellToFriend(s, id, t);
    return ok(friendOf(id).name + ' bought ' + t.name + ' for ' + t.price + ' coins. Good deal!');
  };
  // how a toy suits a shopper: likes the kind of toy, likes how it looks, and the most they'd pay
  function toyFit(sh, t) {
    var trait = sh.wants === 'wheels' ? t.wheels : sh.wants === 'sparkly' ? t.extras.indexOf('feathers') >= 0 || t.extras.indexOf('glitter') >= 0 :
      sh.wants === 'bright' ? !!TOY.paints[t.paint].bright : sh.wants === 'natural' ? t.paint === 'plain' : sh.wants === 'decorated' ? t.deco !== 'none' : sh.wants === 'cheap' ? t.price <= STALL.cheapAt : false;
    var kind = t.body === sh.likes || t.body === 'dragon', both = kind && trait;
    return { kind: kind, trait: trait, likes: kind || trait, score: (kind ? 2 : 0) + (trait ? 1 : 0), max: sh.budget + (both ? STALL.bothBonus : 0) + (t.body === 'dragon' ? TOY.dragon.love : 0) };   // the kind of toy matters most
  }
  // At the end of the day the toy stall's shoppers pick toys. Each shopper buys at most one: the toy
  // that suits them best at a price they'll pay. Toys nobody wants stay on the stall.
  function sellToys(s) {
    if (!townOpen(s) || !s.toys || !s.toys.some(function (t) { return t.stall; })) { s.toySales = null; return null; }
    // friends who bought a toy today have talked it up: every shopper will pay a little more
    var buzz = s.market.buzz || 0, shoppers = shoppersToday(s).map(function (x) { var y = Object.assign({}, x); y.budget += buzz; return y; }), sold = [], earned = 0;
    shoppers.forEach(function (sh) {
      var pick = s.toys.filter(function (t) { if (!t.stall) return false; var f = toyFit(sh, t); return f.likes && t.price <= f.max; })
        .sort(function (a, b) { return toyFit(sh, b).score - toyFit(sh, a).score || a.price - b.price || a.id - b.id; })[0];
      if (!pick) return;
      s.toys = s.toys.filter(function (t) { return t !== pick; });
      sold.push({ name: pick.name, price: pick.price, buyer: sh.name, animal: sh.animal }); earned += pick.price;
    });
    var bought = {}; sold.forEach(function (x) { bought[x.buyer] = x.name; });
    var unsold = s.toys.filter(function (t) { return t.stall; }).map(function (t) {
      var keen = shoppers.filter(function (sh) { return toyFit(sh, t).likes; });
      var dear = keen.filter(function (sh) { return t.price > toyFit(sh, t).max; })[0], other = keen.filter(function (sh) { return bought[sh.name]; })[0];
      var note = dear ? dear.name + ' liked it, but ' + t.price + ' coins was more than ' + dear.name + ' wanted to pay.' :
        other ? other.name + ' liked it too, but bought ' + bought[other.name] + ' instead.' : 'Nobody who came by today was looking for a toy like this.';
      return { name: t.name, price: t.price, note: note };
    });
    pay(s, 'toys', earned); countSales(s, earned);
    s.toySales = { day: s.day, shoppers: shoppers.map(function (sh) { return { name: sh.name, animal: sh.animal }; }), sold: sold, unsold: unsold, earned: earned };
    var m = 'Toy stall: ' + (sold.length ? 'sold ' + sold.map(function (x) { return x.name + ' to ' + x.buyer + ' for ' + x.price; }).join(', ') + ' (' + earned + ' coins).' : 'nothing sold today.') + (unsold.length ? ' ' + unsold.length + ' toy' + (unsold.length > 1 ? 's' : '') + ' still on the stall.' : '');
    log(s, m);
    return m;
  }

  A.rescue = function (s) {
    if (!canRescue(s)) return no('Help is for when you are out of coins and pellets.');
    s.inv.pellets += B.rescue.pellets; s.lastRescue = s.day;
    log(s, 'A neighbor dropped off a sack of pellets.');
    return ok('A neighbor shared ' + B.rescue.pellets + ' pellets.');
  };
  function canRescue(s) {
    return s.coins < B.rescue.coinsBelow && s.inv.pellets < B.rescue.pelletsBelow && s.day - s.lastRescue >= B.rescue.everyDays;
  }

  // ---- the day ----
  // Water running in during the first fill. dDay is a fraction of a day. Returns news to show.
  function flow(s, dDay) {
    var news = [];
    if (!s.flags.filling || !(dDay > 0)) return news;
    s.pond.water = clamp(s.pond.water + B.fillPerDay * dDay, 0, 100);
    if (s.pond.water >= 50 && !s.flags.filled) {
      s.flags.filled = true; s.flags.filledDay = s.day; s.flags.halfAt = s.day + (s.time || 0); log(s, 'The pond is half full. Tiny plants and animals are growing in the water.');
      checkMilestones(s); news.push('The pond is half full! Fish can live here now.');
    }
    if (s.pond.water >= 100) { s.flags.filling = false; s.flags.full = true; log(s, 'The pond is full.'); news.push('The pond is full!'); }
    return news;
  }
  function greenness(s) {
    // the land stays bare until the pond is half full, then greens over about two days
    if (!s.flags.filled) return 0;
    if (!s.flags.halfAt) return 1;   // saves from before this rule
    return clamp((s.day + (s.time || 0) - s.flags.halfAt) / 2, 0, 1);
  }
  function nextDay(s) {
    if (s.cave && s.cave.dream && s.realm && s.realm.elf.camp) campWake(s);   // the sun came up on the tent
    dragonNight(s); if (s.place === 'camp') { ['feedCommon', 'feedGrass', 'feedDucks', 'aerated'].forEach(function (k) { s.today[k] = true; }); s.today.aeratedAt = s.today.aeratedAt || 0.3; }   // a friend looks after the pond while Kreos is away
    flow(s, Math.max(0, 1 - (s.time || 0)));
    var p = s.pond, f = s.fish, t = s.today, notes = [];
    var n = totalFish(s), U = s.upgrades, auto = [];
    var SR = seasonRules(s), WX = weather(s), wx = function (k) { return WX && WX[k] || 0; };
    if (s.flags.filled) {
      // 0 upgrades do the chores Kreos has not done by hand today
      if (U.cart && !t.grass && season(s).id !== 'winter') { s.inv.grass += B.grassGather; spare(s, 'reeds'); auto.push('the grass cart gathered grass'); }
      if (U.solar && !t.aerated && s.flags.full) { t.aerated = true; auto.push('the solar aerator ran'); }
      var winter = season(s).id === 'winter';
      if (U.barrel && !winter && !t.topped && !s.flags.filling && p.water < 70) { p.water = clamp(p.water + B.topUp, 0, 100); auto.push('the rain barrel topped up the water'); }
      if (U.pump && !winter && !t.mud && s.flags.full && p.sediment > 30) { p.sediment = clamp(p.sediment - B.mud.sedimentRemoved, 0, 100); s.inv.mud += B.mud.mudGained; spare(s, 'scales'); auto.push('the mud pump recovered mud'); }
      // 1 feed
      var rest = carpRest(s), pel = 0, commonRatio = rest ? 0 : 0.4, grassRatio = rest ? 0 : 0.2; if (rest && f.common.n) s.flags.everFedFish = true;
      if (f.common.n && t.feedCommon && !rest) {
        var need = pelletNeed(s), give = Math.min(need, s.inv.pellets);
        s.inv.pellets -= give; pel += give;
        commonRatio = 0.4 + 0.6 * (give / need);
        if (give < need) notes.push('Not enough pellets for the common carp.');
        if (give > 0) s.flags.everFedFish = true;
      }
      var gneed = 0, ggive = 0;
      if (f.grass.n && t.feedGrass && !rest) {
        gneed = grassNeed(s); ggive = Math.min(gneed, s.inv.grass);
        s.inv.grass -= ggive;
        grassRatio = 0.2 + 0.8 * (ggive / gneed);
        if (ggive < gneed) notes.push('The grass carp need more grass. Gather some at the bank plot.');
      }
      var duckFed = false;
      if (s.ducks.built && t.feedDucks) {
        var df = duckFeed(s); if (s.inv.pellets >= df) { s.inv.pellets -= df; duckFed = true; }
        else notes.push('No pellets left for the ducks.');
      }
      var access = s.ducks.built && s.ducks.access && !ducksOffIce(s);
      if (s.ducks.built && s.ducks.access && !access) notes.push('The pond is frozen, so the ducks stayed on the bank.');
      // 2 natural food
      p.phyto = clamp(p.phyto + 8 + p.sediment * 0.05 + (access ? 4 : 0) + SR.phyto + wx('phyto') + (t.cleared ? 3 : 0), 0, 100);
      p.zoo = clamp(p.zoo + 4 + p.phyto * 0.04 + SR.zoo, 0, 100);
      // 3 eating
      var ratio = { common: commonRatio, grass: grassRatio };
      ['silver', 'bighead'].forEach(function (k) {
        var pool = SPECIES[k].food, demand = f[k].n * SPECIES[k].demand;
        if (!demand) { ratio[k] = 0; return; }
        var eat = Math.min(demand, Math.max(0, p[pool] - 5));
        p[pool] -= eat; ratio[k] = eat / demand;
        if (ratio[k] < 0.6) notes.push(k === 'silver' ? 'Silver carp are eating plant plankton faster than it grows back.' : 'Bighead carp are short of animal plankton.');
      });
      // 3b a dead fish left in the pond rots. It sinks at first, floats up bloated after a day,
      // and rots hardest on days 2 to 4: bacteria use up oxygen, it gives off ammonia, and
      // its nutrients feed algae. If it died sick, its germs spread. After a week what is
      // left sinks into the mud.
      var rot = 0, germs = {};
      s.dead = s.dead.filter(function (d) {
        var age = s.day - d.day, nm = SPECIES[d.k].name.toLowerCase();
        if (age >= B.rot.days) { p.sediment = clamp(p.sediment + 4, 0, 100); notes.push('The dead ' + nm + ' has rotted away. What was left sank into the mud.'); log(s, 'A dead ' + nm + ' rotted away in the pond.'); return false; }
        var str = age <= 1 ? 0.6 : age <= 4 ? 1 : 0.6; rot += str;
        if (d.sick) germs[d.k] = Math.max(germs[d.k] || 0, age);
        notes.push(age <= 1 ? 'The dead ' + nm + ' is starting to rot on the bottom. Net it out.' : 'The dead ' + nm + ' is floating and rotting: it is using up oxygen and fouling the water. Net it out.');
        return true;
      });
      // 4 organic load
      var load = n * 0.6 + pel * 1.0 + (access ? 4 : 0) + rot * B.rot.sediment;
      p.phyto = clamp(p.phyto + rot * B.rot.phyto, 0, 100);
      p.sediment = clamp(p.sediment + load * 0.5 * (SR.load || 1) - 2 + (t.skimmed ? 0 : SR.sediment + wx('sediment')), 0, 100);
      // 5 oxygen and water
      var target = 75 - n * 1.2 - p.sediment * 0.35 - Math.max(0, p.phyto - 70) * 0.5 - (access ? 5 : 0) + (t.aerated ? B.aerateBonus : 0) + (t.stirred ? 10 : 0) - rot * B.rot.oxygen + SR.oxygen + (t.cleared ? 4 : 0);
      // weather: a hot day holds less oxygen; ice cuts off fresh air unless the aerator keeps a hole open
      // ice cuts off fresh air in proportion to how much of the pond it covers, unless the aerator keeps a hole open
      var iceNow = iceCover(s), iceOpen = iceNow > 0 && t.aerated;
      if (WX && WX.id !== 'ice') target += wx('oxygen');
      if (iceNow > 0 && !iceOpen) target -= 16 * iceNow;
      // snow on the ice shuts out the light, so water plants stop making oxygen; clearing it lets light back in
      var dark = iceNow * snowCover(s); if (dark > 0 && !t.cleared) { target -= 14 * dark; if (dark > 0.5) notes.push('Snow on the ice is blocking the light, so the plants underneath stopped making oxygen.'); }
      // a pond sealed under ice with no hole keeps losing oxygen as the bottom muck uses it up
      if (iceNow >= 0.95 && !iceOpen) target -= 6;
      if (WX && WX.id !== 'ice') notes.push(WX.after);
      if (iceNow > 0) notes.push(iceNow >= 0.95 ? (iceOpen ? 'Ice covers the pond, but the aerator kept a hole open for air.' : 'Ice covers the whole pond and cut off fresh air.') : iceNow > 0.5 ? 'Ice reaches well out from the banks' + (iceOpen ? '; the aerator kept a hole open.' : ' and is cutting off fresh air.') : 'A rim of ice formed along the banks.');
      p.oxygen = clamp(p.oxygen + (target - p.oxygen) * 0.6, 0, 100);
      if (!s.flags.filling) p.water = clamp(p.water - Math.max(0, SR.evaporation + wx('evaporation')) + wx('water'), 0, 100);
      // 6 welfare
      var wt = 100 - Math.max(0, 60 - p.water) - Math.max(0, 50 - p.oxygen) * 1.5 - Math.max(0, p.sediment - 50) * 0.8 - Math.max(0, p.phyto - 80) * 0.5 - rot * B.rot.ammonia;
      p.welfare = clamp(p.welfare + (clamp(wt, 0, 100) - p.welfare) * 0.7, 0, 100);
      // 7 sickness: a bad day makes the most crowded kind sick; if it stays bad, a sick fish dies
      var SK = B.sickness, bad = p.welfare < SK.badWelfare || p.oxygen < SK.badOxygen, okDay = p.welfare >= SK.okWelfare && p.oxygen >= SK.okOxygen;
      var diedTonight = false;   // at most one fish dies a night, so a slide gives the player time to act
      ORDER.forEach(function (k) {
        var fk = f[k]; if (!fk.n) { fk.sick = 0; fk.sickDays = 0; return; }
        if (fk.sick && okDay && germs[k] === undefined) { notes.push('Your ' + SPECIES[k].name.toLowerCase() + ' are feeling better.'); fk.sick = 0; fk.sickDays = 0; }
        else if (fk.sick && bad) {
          fk.sickDays++;
          if (fk.sickDays >= 2 && !diedTonight) {   // the smallest sick fish dies
            diedTonight = true;
            fk.each.sort(function (a, b) { return a - b; }); fk.each.shift(); fk.n--; s.dead.push({ k: k, day: s.day, sick: true }); fk.sick = Math.min(fk.sick - 1, fk.n); fk.sickDays = 1; fk.mat = avgMat(fk);
            log(s, 'A sick ' + SPECIES[k].name.toLowerCase() + ' died.');
            notes.push('A sick ' + SPECIES[k].name.toLowerCase() + ' died and sank. Net it out before it rots. The water is still bad: ' + waterFixes(s) + '.');
            if (!fk.n) { fk.sick = 0; fk.sickDays = 0; }
          } else notes.push('Your ' + SPECIES[k].name.toLowerCase() + ' are still sick. Fix the water today or one may die.');
        }
      });
      if (bad && !ORDER.some(function (k) { return f[k].sick; })) {
        var worst = ORDER.filter(function (k) { return f[k].n; }).sort(function (a, b) { return f[b].n - f[a].n; })[0];
        if (worst) { f[worst].sick = Math.min(f[worst].n, p.oxygen < 20 ? 2 : 1); f[worst].sickDays = 0; notes.push('Some ' + SPECIES[worst].name.toLowerCase() + ' are sick, gasping at the surface. Fix the water today (' + waterFixes(s) + ') or they may die.'); }
      }
      // germs from a fish that died sick: its own kind catches it, then other kinds after a few days
      Object.keys(germs).forEach(function (k) {
        var hit = [k].concat(germs[k] >= 3 ? ORDER.filter(function (o) { return o !== k; }).sort(function (a, b) { return f[b].n - f[a].n; }).slice(0, 1) : []);
        hit.forEach(function (h) { if (f[h].n && !f[h].sick) { f[h].sick = 1; f[h].sickDays = 0; notes.push('Germs from the dead ' + SPECIES[k].name.toLowerCase() + ' made a ' + SPECIES[h].name.toLowerCase() + ' sick.'); } });
      });
      // 8 growth (sick fish don't grow)
      ORDER.forEach(function (k) {
        if (f[k].n) { var gr = B.growth * ratio[k] * (p.welfare / 100) * SR.growth; f[k].each.sort(function (a, b) { return a - b; }); f[k].each = f[k].each.map(function (m, i) { return i < f[k].sick ? m : clamp(m + gr, 0, 100); }); f[k].mat = avgMat(f[k]); }
      });
      // 8 eggs
      if (duckFed && U.nest && s.ducks.nest) { s.inv.eggs += s.ducks.nest; spare(s, 'feathers'); auto.push('the roll-away nest collected ' + s.ducks.nest + ' egg' + (s.ducks.nest > 1 ? 's' : '')); s.ducks.nest = 0; }
      // short winter days: one egg every other night
      if (duckFed) { var laid = season(s).id === 'winter' ? (t.straw ? 1 : s.day % 2 ? 0 : 1) : p.welfare >= 50 || !access ? 2 : 1, room = B.nestMax - s.ducks.nest; s.ducks.nest += Math.min(laid, room); if (laid > room) notes.push('The nest is full. Collect the eggs so the ducks keep laying.'); else if (laid) notes.push('The ducks laid ' + laid + ' egg' + (laid > 1 ? 's' : '') + '. Collect them from the duck house.'); }
    }
    s.trees.forEach(function (tr) {
      if (!tr.planted) return;
      var tg = seasonRules(s).growth;
      if (tr.growth < 100) { tr.growth = clamp(tr.growth + (tr.fert ? B.tree.growFed : B.tree.growPlain) * tg, 0, 100); if (tr.growth >= 100) tr.leaf = 100; }
      else tr.leaf = clamp(tr.leaf + (tr.fert ? B.tree.leafFed : B.tree.leafPlain) * tg, 0, 100);
      // fruit ripens in berry season on a full-grown tree; after the season it falls
      if (tr.growth >= 100 && berrySeason(s)) tr.fruit = clamp((tr.fruit || 0) + (tr.fert ? BERRY.ripenFed : BERRY.ripen), 0, 100);
      else tr.fruit = 0;
      tr.fert = false;
    });
    // 9 milestones and streak
    var got = checkMilestones(s);
    // healthy days count once every kind of carp is half grown. The duck house, the mud and the tree can still be on their way (1.89.1)
    if (fishGrown(s)) {
      if (p.welfare >= B.healthy.welfare && p.oxygen >= B.healthy.oxygen) s.streak++;
      else if (!has(s, 'living')) notes.push('Not a healthy day for the pond, so it didn’t count. Check the pond report.');   // a bad day doesn't count, but nothing is lost
      if (s.streak >= B.healthy.days && farmComplete(s)) { var m = award(s, 'living'); if (m) got.push(m); }
    }
    var soft = spoilBerries(s); if (soft) notes.push(soft);
    // 10 journal
    var summary = 'Day ' + s.day + ' ended. ' + (s.flags.filled ? report(s).text : s.flags.filling ? 'Water is running in: ' + Math.round(s.pond.water) + '% full.' : 'The basin is still dry.');
    if (auto.length) summary += ' Upgrades: ' + auto.join(', ') + '.';
    if (notes.length) summary += ' ' + notes.join(' ');
    if (s.market.earned) summary += ' Market sales today: ' + GOODS_ORDER.filter(function (g) { return s.market.sold[g]; }).map(function (g) { var q = s.market.sold[g], G = GOODS[g]; return g === 'eggs' ? q + ' egg' + (q > 1 ? 's' : '') : q + ' ' + G.unit + (q > 1 ? 's' : '') + ' of ' + G.name.toLowerCase(); }).join(', ') + ', for ' + s.market.earned + ' coins.';
    log(s, summary);
    var toyNews = sellToys(s);
    var gnews = gardenNight(s);
    var openBefore = openRepairs(s).map(function (r) { return r.id; });
    var dreamt = !!(s.cave && s.cave.dream); if (dreamt) { s.cave.at = -1; s.cave.guard = false; s.cave.foeHp = 0; s.cave.wild = null; s.cave.dream = false; if (s.realm) { s.realm.foe = null; s.realm.retry = null; } s.place = 'home'; }   // morning: the dream is over and he's in bed
    var camp = s.gear && s.gear.sleepingbag && ((s.place === 'cave' && s.cave.at >= 0) || s.place === 'forest');   // with a sleeping bag, Kreos camps in the cave or the woods and wakes up there
    var inn = s.place === 'city' && roomTonight(s);   // a night in a hotel: he wakes up in the city
    var stayNews = roomNight(s, inn), out = s.place === 'camp', campNews = out ? campNight(s, !!(WX && WX.id === 'rain')) : '';
    s.day++; s.time = 0; s.market = { sold: {}, earned: 0, looked: {}, buzz: 0 }; s.place = camp || inn || out ? s.place : homeOpen(s) ? 'home' : 'pond';   // each morning Kreos wakes up in the house (at the pond until the house opens)
    dropStick(s);
    if (camp && s.place === 'cave') s.cave.hp = maxHp(s);
    else if (s.cave) { s.cave.at = -1; s.cave.foeHp = 0; s.cave.guard = false; }
    var news = [], egg2 = eggHome(s), leaf2 = leafHome(s), idea = dreamt ? workOut(s) : ''; if (idea) news.push(idea); if (leaf2) news.push(leaf2); if (stayNews) { log(s, stayNews); news.push(stayNews); } if (campNews) news.push('A friend looked after the pond last night, and fed everybody.'); civMorning(s).forEach(function (x) { news.push(x); }); tourMorning(s).forEach(function (x) { news.push(x); }); if (egg2) news.push(egg2); if (soft) news.push(soft); if (toyNews) news.push(toyNews); gnews.concat(gardenMorning(s)).forEach(function (x) { log(s, x); news.push(x); });
    var se = season(s);
    if (dayOfYear(s) === se.start) { var ln = dayOfYear(s) === 1 ? 'Year ' + year(s) + ' begins. Spring is back.' : se.name + ' begins.'; log(s, ln); news.push(ln); }
    openRepairs(s).forEach(function (r) { if (openBefore.indexOf(r.id) < 0) { log(s, 'House trouble: ' + r.text); news.push('House trouble: ' + r.name + '. ' + r.text); } });
    if (townOpen(s) && marketDay(s)) news.push('It is market day: more shoppers and better prices.');
    var dl = deliver(s); if (dl) news.push(dl);
    var ds = deliverSupplies(s); if (ds) news.push(ds);
    var keep = s.today;
    s.today = freshToday();
    s.today.feedCommon = keep.feedCommon; s.today.feedGrass = keep.feedGrass; s.today.feedDucks = keep.feedDucks;
    return { ok: true, msg: summary, milestones: got, news: news };
  }

  // The single most important cause, and one thing to do about it.
  var SEASON_NOTE = {
    summer: ' Summer: warm water grows plankton fast and holds less oxygen.',
    fall: ' Fall: leaves add sediment, and fish grow a little slower.',
    winter: ' Winter: common carp and grass carp stop eating and rest until spring.'
  };
  function report(s) {
    var p = s.pond;
    if (!s.flags.filled) return { level: 'info', text: s.flags.filling ? 'Water is running in: ' + Math.round(s.pond.water) + '% full. Fish can come at half full.' : 'The basin is dry. Restore the inlet and bank to bring water back.' };
    if (s.dead.length) { var dk = SPECIES[s.dead[0].k].name.toLowerCase(); return { level: 'bad', text: (s.dead.length > 1 ? s.dead.length + ' dead fish are' : 'A dead ' + dk + ' is') + ' in the pond. ' + (s.dead.length > 1 ? 'Net them out before they rot and foul the water.' : 'Net it out before it rots and fouls the water.') }; }
    var sickK = ORDER.filter(function (k) { return s.fish[k].sick; });
    if (sickK.length) return { level: 'bad', text: 'Sick fish: ' + sickK.map(function (k) { return SPECIES[k].name.toLowerCase(); }).join(', ') + '. Fix the water today or one may die.' };
    if (p.oxygen < 45) return { level: 'bad', text: season(s).id === 'winter' ? 'Oxygen is low. Run the aerator to keep a hole in the ice, and sweep the snow off so light gets in.' : 'Oxygen is low. Try aerating before the next day, or recover mud.' };
    if (p.water < 60) return { level: 'warn', text: 'The water is getting low. Top it up.' };
    if (p.sediment > 50) return { level: 'warn', text: season(s).id === 'winter' ? 'Sediment is building up under the ice. Recover mud when it thaws in spring, and aerate meanwhile.' : 'Sediment is piling up. Recover mud for the trees.' };
    if (s.fish.grass.n && s.inv.grass < grassNeed(s)) return { level: 'warn', text: 'Your grass carp need grass. Gather some at the bank plot.' };
    if (s.fish.common.n && s.inv.pellets < pelletNeed(s)) return { level: 'warn', text: 'Pellets are running out. Buy more at the market.' };
    if (p.phyto > 80) return { level: 'warn', text: 'Plant plankton is blooming. Silver carp eat it; ducks on the pond add to it.' };
    var wxr = weather(s);
    if (wxr) return { level: wxr.id === 'rain' ? 'info' : 'warn', text: wxr.today };
    if (p.oxygen < 55) return { level: 'warn', text: 'Oxygen is slipping. Watch the fish count and sediment.' };
    return { level: 'good', text: 'The pond is in good shape.' + (SEASON_NOTE[season(s).id] || '') };
  }

  // everything it takes to bring the pond alive, as a list to tick off (1.89.1)
  function livingSteps(s) {
    var kinds = ORDER.filter(function (k) { return s.fish[k].n > 0; }).length, grown = ORDER.filter(function (k) { return s.fish[k].n > 0 && s.fish[k].mat >= B.finish.fishMat; }).length;
    var tree = s.trees.reduce(function (m, t) { return t.planted ? Math.max(m, t.growth) : m; }, 0), live = has(s, 'living');
    return [
      { text: 'All four kinds of carp in the pond', now: kinds + ' of 4', done: live || kinds === 4 },
      { text: 'Every kind at least half grown', now: grown + ' of 4', done: live || grown === 4 },
      { text: 'A duck house', now: '', done: live || s.ducks.built },
      { text: 'Pond mud spread around a mulberry tree', now: '', done: live || has(s, 'wasted') },
      { text: 'One full-grown mulberry tree', now: Math.floor(tree) + '%', done: live || tree >= B.finish.treeGrowth },
      { text: B.healthy.days + ' healthy days once the fish are half grown: welfare 65 or more, oxygen 45 or more', now: Math.min(s.streak, B.healthy.days) + ' of ' + B.healthy.days, done: live || s.streak >= B.healthy.days }
    ];
  }

  function objective(s) {
    if (!s.flags.inletClear) return 'Clear the blocked inlet so water can flow again.';
    if (!s.flags.bankRepaired) return 'Repair the broken bank with the materials you recovered.';
    if (!s.flags.filled) return s.flags.filling ? 'The pond is filling. Fish can come when it is half full.' + (s.day >= 2 && s.litter.some(function (x) { return !x; }) ? ' Meanwhile, tidy the yard: tap the litter and sticks.' : '') : 'Open the gate and fill the pond.';
    if (!s.fish.common.n) return 'Stock a pair of common carp.';
    if (!has(s, 'residents')) return 'Feed your common carp and let a day pass (or Sleep) to watch what happens.';
    if (!has(s, 'roles')) {
      var miss = ORDER.filter(function (k) { return !s.fish[k].n; }).map(function (k) { return SPECIES[k].name.toLowerCase(); });
      return 'Add the other feeding roles: ' + miss.join(', ') + '.';
    }
    if (!s.ducks.built) return 'Build the duck house on the bank.';
    if (!has(s, 'wasted')) {
      if (!s.trees.some(function (t) { return t.planted; })) return 'Plant a mulberry tree.';
      if (season(s).id === 'winter') return 'Nothing wasted: once the ground thaws in spring, recover pond mud and spread it around a mulberry.';
      if (s.inv.mud < 1) return 'Recover mud from the pond bottom.';
      return 'Spread the pond mud around your mulberry.';
    }
    if (!has(s, 'living')) {
      var young = ORDER.filter(function (k) { return s.fish[k].mat < B.finish.fishMat; }).map(function (k) { return SPECIES[k].name.toLowerCase(); });
      if (young.length) return 'Grow your fish: every kind needs to be at least half grown (' + young.join(', ') + ' still growing).';
      if (!s.trees.some(function (t) { return t.planted && t.growth >= B.finish.treeGrowth; })) return 'Grow a mulberry to full size. Pond mud helps it grow faster.';
      return 'Keep the whole farm healthy for ' + B.healthy.days + ' days (' + s.streak + ' of ' + B.healthy.days + '). Welfare 65+ and oxygen 45+.';
    }
    if (!s.house.owned.rug && !DECOR_ORDER.some(function (k) { return s.house.owned[k]; })) return 'The market is open! Tap Map to walk there, sell eggs and leaves, and buy something to make Kreos’s plain house feel like home.';
    if (openRepairs(s).length) return 'House trouble: ' + openRepairs(s)[0].name.toLowerCase() + '. Fix it on the Home tab.';
    if (groceryOpen(s)) { var gd = s.garden, ripeNow = GARDEN_ORDER.some(function (k) { return gd[k] && gd[k].beds.some(bedReady); });
      if (farmStep(s) === 'come') return 'Somebody is waiting by the garden fence, with a piece of straw in his mouth. Go to the garden and say hello.';
      if (!gd.veg && !gd.flowers) return 'The grocery store wants local food! Tap Map, go to the garden beside the house, and build some beds.'; if (ripeNow) return 'Something is ripe in the garden. Pick it and take it to the grocery store.'; }
    if (!UPGRADE_ORDER.some(function (k) { return s.upgrades[k]; })) return 'Save up for a pond upgrade at the market. It does a chore for you every day.';
    if (!s.house.workshop && junkLeft(s)) return junkLeft(s) === JUNK.length ? 'The garage beside the house is full of old junk. Tap Map, go to the garage and clear it out. Who knows what’s in there?' : 'Keep clearing out the garage: tap the junk to pick it up (' + junkLeft(s) + ' left).';
    if (!s.house.workshop && s.house.kit) return 'Bring the rest of the workshop into the garage (' + (SETUP.length - s.house.setup) + ' to go).';
    if (!s.house.workshop) return 'The garage is clear. Set up a toy workshop in it (' + GARAGE.materials + ' building materials and ' + GARAGE.coins + ' coins).';
    if (!s.toys.length && !s.toySales && s.toyNext <= 1) return 'Build your first toy in the garage workshop.';
    if (s.toys.length && !s.toys.some(function (t) { return t.stall; }) && s.toyNext <= 3 && !s.toySales) return 'Walk to the market, price your toys and put them on the toy stall.';
    return season(s).name + ' on the farm. Keep the pond healthy, sell at the market, and make the house your own.';
  }

  // ---- saves ----
  function validate(obj) {
    if (!obj || typeof obj !== 'object') return no('That file is not a save.');
    if (obj.schema !== SCHEMA && obj.schema !== 1 && obj.schema !== 2) return no(obj.schema > SCHEMA ? 'That save is from a newer version.' : 'That save is from an unknown version.');
    var s = newState();
    try {
      s.day = clamp(Math.floor(obj.day), 1, 1e6);
      s.time = typeof obj.time === 'number' && isFinite(obj.time) ? clamp(obj.time, 0, 0.999) : 0.12;
      s.coins = clamp(Math.floor(obj.coins), 0, 1e7);
      Object.keys(s.inv).forEach(function (k) { s.inv[k] = clamp(obj.inv[k], 0, 1e6); });
      s.berryBatches = Array.isArray(obj.berryBatches) ? obj.berryBatches.filter(function (b) { return b && isFinite(b.day) && b.n > 0; }).map(function (b) { return { day: Math.floor(b.day), n: Math.floor(b.n) }; }) : []; berryBatches(s);
      Object.keys(s.flags).forEach(function (k) { if (k !== 'fillAt' && k !== 'filledDay' && k !== 'halfAt') s.flags[k] = obj.flags[k] === true; });
      s.flags.halfAt = typeof obj.flags.halfAt === 'number' && isFinite(obj.flags.halfAt) ? clamp(obj.flags.halfAt, 0, 1e6) : 0;
      s.flags.filledDay = typeof obj.flags.filledDay === 'number' && isFinite(obj.flags.filledDay) ? clamp(obj.flags.filledDay, -99, 1e6) : -99;
      s.flags.fillAt = typeof obj.flags.fillAt === 'number' && isFinite(obj.flags.fillAt) ? clamp(obj.flags.fillAt, 0, 1e6) : 0;
      if (s.flags.filled && !('full' in obj.flags)) s.flags.full = true;   // saves from before the slow fill
      Object.keys(s.pond).forEach(function (k) { s.pond[k] = clamp(obj.pond[k], 0, 100); });
      var count = 0;
      ORDER.forEach(function (k) {
        var n = Math.floor(clamp(obj.fish[k].n, 0, CAPACITY));
        var mat = clamp(obj.fish[k].mat, 0, 100), ea = Array.isArray(obj.fish[k].each) && obj.fish[k].each.length === n ? obj.fish[k].each.map(function (m) { return clamp(m, 0, 100); }) : Array.apply(null, Array(n)).map(function () { return mat; });
        s.fish[k] = { n: n, mat: mat, each: ea, sick: Math.floor(clamp(obj.fish[k].sick, 0, n)), sickDays: Math.floor(clamp(obj.fish[k].sickDays, 0, 10)) }; s.fish[k].mat = n ? avgMat(s.fish[k]) : 0; count += n;
      });
      if (count > CAPACITY) return no('That save has too many fish.');
      s.ducks = { built: obj.ducks.built === true, n: obj.ducks.built === true ? B.duckHouse.flock : 0, access: obj.ducks.access === true, nest: typeof obj.ducks.nest === 'number' && isFinite(obj.ducks.nest) ? clamp(Math.floor(obj.ducks.nest), 0, B.nestMax) : 0 };
      if (!Array.isArray(obj.trees) || obj.trees.length !== 3) return no('That save’s trees are damaged.');
      s.trees = obj.trees.map(function (t) { var g = clamp(t.growth, 0, 100); return { planted: t.planted === true, growth: g, leaf: typeof t.leaf === 'number' ? clamp(t.leaf, 0, 100) : (g >= 100 ? 100 : 0), fruit: typeof t.fruit === 'number' ? clamp(t.fruit, 0, 100) : 0, fert: t.fert === true }; });
      Object.keys(s.today).forEach(function (k) { s.today[k] = k === 'aeratedAt' ? clamp(Number(obj.today[k]) || 0, 0, 1) : obj.today[k] === true; });
      FRIENDS.forEach(function (f) { if (obj.friends && obj.friends[f.id] === true) s.friends[f.id] = true; });
      MILESTONES.forEach(function (m) { if (obj.milestones[m.id]) s.milestones[m.id] = clamp(obj.milestones[m.id], 1, 1e6); });
      s.streak = clamp(Math.floor(obj.streak), 0, 1e6);
      s.lastRescue = clamp(Math.floor(obj.lastRescue), -99, 1e6);
      s.completeSeen = obj.completeSeen === true;
      if (obj.place === 'cave' && obj.cave && obj.cave.dream === true) obj.place = 'village';   // (a dream saved before the realm had its own map)
      // the grocery store and gardens. A farm from before 1.16 gets credit for the market sales still in its money log
      var gr = obj.grocery, sale = 0; if (!gr) (Array.isArray(obj.money) ? obj.money : []).forEach(function (d) { if (d && d.items) GOODS_ORDER.concat(['fish', 'toys']).forEach(function (k) { if (!(GOODS[k] && GOODS[k].fish) && d.items[k] > 0) sale += Math.floor(d.items[k]); }); });
      gr = gr || { total: sale }; s.grocery = { total: clamp(Math.floor(gr.total) || 0, 0, 1e7), tip: clamp(Math.floor(gr.tip) || 0, 0, 1e6), open: gr.tip ? clamp(Math.floor(gr.open) || 0, 0, 1e6) : 0 };
      var ga = obj.garden || {}, cnt = function (from, to, hi) { CROP_ORDER.forEach(function (k) { var v = from && clamp(Math.floor(from[k]) || 0, 0, hi); if (v) to[k] = v; }); }; cnt(ga.seeds, s.garden.seeds, 99); cnt(ga.crops, s.garden.crops, 999); cnt(ga.sold, s.garden.sold, 1e4); s.garden.orders = clamp(Math.floor(ga.orders) || 0, 0, 1e6);
      GARDEN_ORDER.forEach(function (kind) { var g0 = ga[kind]; if (!g0 || !s.grocery.open) return; s.garden[kind] = { built: clamp(Math.floor(g0.built) || 1, 1, 1e6), beds: [0, 1, 2, 3, 4, 5].map(function (i) { var b = Array.isArray(g0.beds) && g0.beds[i]; return b && CROPS[b.k] && CROPS[b.k].kind === kind ? { k: b.k, g: clamp(Math.floor(b.g) || 0, 0, 999), w: b.w === true, c: b.c === true } : null; }) }; });
      if (ga.came && s.grocery.open) s.garden.came = { d: clamp(Math.floor(ga.came.d) || 0, 0, 1e6), n: clamp(Math.floor(ga.came.n) || 0, 0, 99), got: clamp(Math.floor(ga.came.got) || 0, 0, 1e6), miss: CROP_ORDER.filter(function (k) { return Array.isArray(ga.came.miss) && ga.came.miss.indexOf(k) >= 0; }) };
      if (ga.barn && s.grocery.open) s.garden.barn = { start: clamp(Math.floor(ga.barn.start) || 1, 1, 1e6), n: clamp(Math.floor(ga.barn.n) || 0, 0, BARN.days), done: clamp(Math.floor(ga.barn.done) || 0, 0, 1e6), lem: clamp(Math.floor(ga.barn.lem) || 0, 0, 1e6) };
      FOLK.forEach(function (f) { var q = obj.folk && obj.folk[f.id]; if (q && s.grocery.open) { var fn = clamp(Math.floor(q.n) || 0, 0, f.lines.length); if (fn) s.folk[f.id] = { n: fn, d: clamp(Math.floor(q.d) || 0, 0, 1e6) }; } });
      var ci = obj.city || {}, Cn = s.city = freshCity(), cn = function (v, most) { return clamp(Math.floor(v) || 0, 0, most || 1e6); }; if (s.grocery.open && cn(ci.news)) { ['news', 'trips', 'day', 'note'].forEach(function (k) { Cn[k] = cn(ci[k]); }); Cn.rode = ci.rode ? 1 : 0; Cn.nobike = ci.nobike ? 1 : 0; if (ci.mus) { ['met', 'lent', 'book'].forEach(function (k) { Cn.mus[k] = cn(ci.mus[k]); }); Cn.mus.model = cn(ci.mus.model, MUMODELS.length); MUOLD.forEach(function (k) { var v = ci.mus.old && cn(ci.mus.old[k]); if (v) Cn.mus.old[k] = v; }); Object.keys(ARCHES).forEach(function (k) { var v = ci.mus.arch && cn(ci.mus.arch[k]); if (v) Cn.mus.arch[k] = v; }); } if (ci.civ) { var cv0 = ci.civ, P0 = cv0.permit; ['police', 'fire'].forEach(function (k) { var v = cv0.tour && cn(cv0.tour[k]); if (v) Cn.civ.tour[k] = v; ['call', 'badge'].forEach(function (q) { var w = TOURS[k] && cv0[q] && cn(cv0[q][k]); if (w) Cn.civ[q][k] = w; }); }); if (cv0.pole) { Cn.civ.pole.n = cn(cv0.pole.n); Cn.civ.pole.best = cn(cv0.pole.best, 600); } Cn.civ.n = cn(cv0.n); Cn.civ.shows = cn(cv0.shows); if (P0 && SHOWFORM.acts[P0.act] && SHOWFORM.when[P0.when] && SHOWFORM.crowd.indexOf(P0.crowd) >= 0) Cn.civ.permit = { act: P0.act, when: P0.when, crowd: Math.min(P0.crowd, showFits()), on: cn(P0.on) }; if (Array.isArray(cv0.cases)) Cn.civ.cases = cv0.cases.slice(0, 12).filter(function (q) { return q && CIVCASES.hasOwnProperty(q.to) && civCase(q) && CIVWHERE.hasOwnProperty(q.where) && CIVWHEN.hasOwnProperty(q.when); }).map(function (q) { return { n: cn(q.n), to: q.to, what: q.what, where: q.where, when: q.when, on: cn(q.on), due: cn(q.due), told: cn(q.told) }; }); } Cn.swing = cn(ci.swing); if (ci.dino) Cn.dino = { n: cn(ci.dino.n, DINO.builds.length), lost: cn(ci.dino.lost), watch: cn(ci.dino.watch), best: cn(ci.dino.best, DINO.stones) }; if (ci.sort) { Cn.sort = { n: cn(ci.sort.n), best: cn(ci.sort.best, SORT.load), day: cn(ci.sort.day), bag: cn(ci.sort.bag, PARKTRASH.length) }; } if (ci.slice && cn(ci.slice.met)) { ['met', 'dough', 'mixes', 'mixed', 'n', 'day'].forEach(function (k) { Cn.slice[k] = cn(ci.slice[k]); }); Cn.slice.best = cn(ci.slice.best, 5); if (!Cn.slice.dough) Cn.slice.n = Cn.slice.day = Cn.slice.mixes = Cn.slice.mixed = Cn.slice.best = 0; } if (ci.fork && cn(ci.fork.met)) { ['met', 'n', 'day'].forEach(function (k) { Cn.fork[k] = cn(ci.fork[k]); }); Cn.fork.best = cn(ci.fork.best, 5); } if (ci.lib) { ['card', 'glow'].forEach(function (k) { Cn.lib[k] = cn(ci.lib[k]); }); LIBRARY.BOOKS.forEach(function (b) { ['read', 'done', 'out'].forEach(function (k) { var v = ci.lib[k] && cn(ci.lib[k][b.id]); if (v && !(k === 'out' && Object.keys(Cn.lib.out).length >= LIBMOST)) Cn.lib[k][b.id] = v; }); }); } Cn.today = cn(ci.today, PARK.tries); ['best', 'stars', 'n'].forEach(function (k) { if (ci.run) Cn.run[k] = cn(ci.run[k]); }); CITYFINDS.forEach(function (f) { if (ci.finds && cn(ci.finds[f.id])) Cn.finds[f.id] = cn(ci.finds[f.id]); }); TIMESTEPS.forEach(function (f) { if (ci.time && cn(ci.time[f.id])) Cn.time[f.id] = cn(ci.time[f.id]); });
      if (obj.xmas) s.xmas = clamp(Math.floor(obj.xmas) || 0, 0, 1e6);
        if (ci.room && /^(inn|oak)$/.test(ci.room.at)) { Cn.room = { d: cn(ci.room.d), at: ci.room.at }; if (ci.room.stay) { Cn.room.stay = 1; Cn.room.n = cn(ci.room.n); if (ci.room.due !== undefined) Cn.room.due = ci.room.due && ci.room.at === 'inn' ? 1 : 0; } } if (cn(ci.slept)) Cn.slept = cn(ci.slept); PARKTRASH.forEach(function (T, i) { if (ci.trash && cn(ci.trash[i])) { Cn.trash[i] = cn(ci.trash[i]); if (T.find && !Cn.finds[T.find]) Cn.finds[T.find] = Cn.trash[i]; } }); if (Cn.finds.mitten && cn(ci.mitten)) Cn.mitten = cn(ci.mitten); Object.keys(LOOKS).forEach(function (k) { if (ci.look && cn(ci.look[k])) Cn.look[k] = cn(ci.look[k]); }); EATS.forEach(function (q) { var e = ci.ate && ci.ate[q.id]; if (e && cn(e.n)) Cn.ate[q.id] = { n: cn(e.n), d: cn(e.d) }; });
        var ho = ci.hotel, Hn = Cn.hotel; if (ho && cn(ho.met) && hotelReady(s)) { Hn.met = cn(ho.met); HOTEL.guests.forEach(function (g) { if (ho.asked && cn(ho.asked[g.id])) Hn.asked[g.id] = cn(ho.asked[g.id]); }); Hn.plan = HOTEL_EMPTY.map(function (q, i) { var id = Array.isArray(ho.plan) && ho.plan[i]; return typeof id === 'string' && hotelPart(id) && i % 5 !== HOTEL.tree && (id !== 'terrace' || i >= 10) ? id : ''; }); Hn.shown = cn(ho.shown);
          if (cn(ho.ok) && hotelAsked(s) === HOTEL.guests.length && hotelCheck(Hn.plan).every(function (q) { return q.ok; })) { Hn.ok = cn(ho.ok); if (ho.filed !== undefined) { Hn.filed = cn(ho.filed); Hn.base = cn(ho.base, 40); } else { var ou = Math.min(hotelOrder(Hn.plan).length, cn(ho.up, 14) + 2 * Math.max(0, s.day - cn(ho.from))); Hn.filed = Math.max(1, s.day - 1); Hn.base = ou === hotelOrder(Hn.plan).length ? BUILDWORK.reduce(function (a, q) { return a + q.n; }, 0) + ou : ou ? BUILDBASE + ou : 0; }   // older saves were already building, so they count as having the permit
            if (cn(ho.open)) { Hn.open = cn(ho.open); Hn.paid = cn(ho.paid); Hn.owed = cn(ho.owed, HOTEL.most); Hn.name = cn(ho.name, HOTEL.names.length - 1); if (HOTEL.prices.indexOf(ho.price) >= 0) Hn.price = ho.price; } } } if (ci.run) { Cn.run.who = initials(ci.run.who) || 'KRE'; Cn.run.board = (Array.isArray(ci.run.board) ? ci.run.board : []).filter(function (q) { return q && cn(q.p); }).slice(0, SKATE.rows).map(function (q) { return { n: initials(q.n) || 'KRE', p: skatePoints(cn(q.m), cn(q.s)), m: cn(q.m), s: cn(q.s), d: cn(q.d), k: cn(q.k) }; }); var la = ci.run.last; if (la && cn(la.k)) Cn.run.last = { n: initials(la.n) || 'KRE', p: skatePoints(cn(la.m), cn(la.s)), m: cn(la.m), s: cn(la.s), d: cn(la.d), k: cn(la.k) }; } CREW.forEach(function (c) { if (ci.met && cn(ci.met[c.id])) Cn.met[c.id] = cn(ci.met[c.id]); if (ci.tries && cn(ci.tries[c.trick])) Cn.tries[c.trick] = cn(ci.tries[c.trick], 99); }); }
      var ca = obj.camp, Cm = s.camp; if (ca && s.grocery.open && cn(ca.map)) { ['map', 'trips', 'met', 'nofire', 'nights', 'cold', 'blaze', 'turned', 'courses'].forEach(function (k) { Cm[k] = cn(ca[k]); }); Cm.lost = cn(ca.lost, 3); Cm.sky = cn(ca.sky, SKYASK.length); Cm.leaf = cn(ca.leaf, LEAFASK.length); Cm.leafn = cn(ca.leafn); Cm.leafrun = Cm.leaf >= LEAFASK.length ? cn(ca.leafrun, LEAFWIN) : 0; Cm.tickn = cn(ca.tickn); Cm.aid = cn(ca.aid, AIDASK.length); if (ca.stars && Cm.met) { ['n', 'last', 'red'].forEach(function (k) { Cm.stars[k] = cn(ca.stars[k]); }); NIGHTPAGES.forEach(function (P) { if (ca.stars.p && cn(ca.stars.p[P.id])) Cm.stars.p[P.id] = cn(ca.stars.p[P.id]); }); Cm.stars.north = Cm.stars.p.dipper && Cm.stars.p.north ? cn(ca.stars.north) || Cm.stars.p.north : 0; if (!Cm.stars.north) { var dq = Cm.stars.p.dipper; Cm.stars.p = {}; if (dq) Cm.stars.p.dipper = dq; } } if (Array.isArray(ca.log)) Cm.log = ca.log.slice(-30).filter(function (e) { return e && cn(e.d); }).map(function (e) { return { d: cn(e.d), wet: e.wet === true, told: e.told ? 1 : 0 }; }); if (ca.storm && cn(ca.storm.d) && cn(ca.storm.step, 4)) Cm.storm = { d: cn(ca.storm.d), step: cn(ca.storm.step, 4) }; if (Cm.lost === 1) { Cm.lostkit = {}; LOSTKIT.forEach(function (q) { if (ca.lostkit && ca.lostkit[q.id] === true) Cm.lostkit[q.id] = true; }); } [0, 1, 2, 3, 4, 5, 6, 7, 8].forEach(function (k) { if (ca.seen && ca.seen[k] === true) Cm.seen[k] = true; }); Object.keys(CAMPSIGHTS).forEach(function (k) { if (ca.saw && cn(ca.saw[k])) Cm.saw[k] = cn(ca.saw[k]); }); if (ca.drip && cn(ca.drip.found)) { var dp = ca.drip, Dp = Cm.drip; ['found', 'trips', 'years', 'dark'].forEach(function (k) { Dp[k] = cn(dp[k]); }); CAVEKIT.forEach(function (q) { if (q.ok && dp.kit && dp.kit[q.id] === true) Dp.kit[q.id] = true; }); if (dripKit(s)) Dp.ready = cn(dp.ready) || Dp.found; else Dp.trips = 0; if (Dp.trips) CAVEPAGES.forEach(function (P) { if (dp.p && cn(dp.p[P.id])) Dp.p[P.id] = cn(dp.p[P.id]); }); if (dripPages(s) === CAVEPAGES.length) { Dp.chain = cn(dp.chain, DRIPCHAIN.length); if (Dp.chain === DRIPCHAIN.length) Dp.dry = cn(dp.dry); if (Dp.dry) Dp.wall = cn(dp.wall); } } if (Cm.met) CAMPPAGES.forEach(function (P) { if (ca.pages && cn(ca.pages[P.id])) Cm.pages[P.id] = cn(ca.pages[P.id]); }); CAMPSITES.map(function (q) { return q.id; }).concat('cabin').forEach(function (k) { if (ca.slept && cn(ca.slept[k])) Cm.slept[k] = cn(ca.slept[k]); });
        CAMPSKILLS.forEach(function (q) { if (ca.skill && cn(ca.skill[q.id])) Cm.skill[q.id] = cn(ca.skill[q.id]); }); ['air', 'fuel', 'heat'].forEach(function (k) { if (ca.tri && ca.tri[k] === true) Cm.tri[k] = true; }); if (ca.bag && typeof ca.bag === 'object') { Cm.bag = {}; CAMPBAG.forEach(function (q) { if (ca.bag[q.id] === true && bagWeight(Cm) + q.w <= BAGMAX) Cm.bag[q.id] = true; }); } Cm.told = ca.told === true;
        if (obj.place === 'camp' && ca.course && Cm.turned) { var cq = cn(ca.course.n, 8); if (cq) Cm.course = { long: ca.course.long ? 1 : 0, at: cn(ca.course.at, cq - 1), n: cq }; }
        if (obj.place === 'camp') { Cm.brush = ca.brush ? 1 : 0; if (ca.ticks && typeof ca.ticks === 'object') { Cm.ticks = {}; TICKSPOTS.forEach(function (q) { if (ca.ticks[q.id] === true) Cm.ticks[q.id] = true; }); Cm.tickon = ca.tickon && Object.keys(Cm.ticks).length ? 1 : 0; if (!Cm.tickon && Object.keys(Cm.ticks).length === TICKSPOTS.length) Cm.ticks = null; } Cm.at = ca.at === Math.floor(ca.at) && ca.at >= 0 && ca.at < 9 ? ca.at : 4; var tn = ca.tent, tq = tn && campSite(tn.site); if (tq && !tq.never && Cm.met) Cm.tent = { site: tq.id, step: clamp(Math.floor(tn.step) || 1, 1, 3) }; if (typeof ca.morning === 'string') Cm.morning = ca.morning.slice(0, 900);
          var cf = ca.fire, cs2 = ca.supper, ct = ca.tracks; if (cf && Cm.met) { Cm.fire = { step: clamp(Math.floor(cf.step) || 0, 0, 5), prep: {}, out: typeof cf.out === 'string' ? cf.out.replace(/[^ws]/g, '').slice(-8) : '' }; ['ring', 'water', 'shovel'].forEach(function (k) { if (cf.prep && cf.prep[k] === true || Cm.fire.step > 0) Cm.fire.prep[k] = true; }); } Cm.pot = clamp(Math.floor(ca.pot) || 0, 0, 3); Cm.cool = clamp(+ca.cool || 0, 0, 1); if (cs2 && Cm.met) { Cm.supper = { box: {}, shut: cs2.shut === true }; CAMPSMELL.forEach(function (q) { if (q.smell && cs2.box && cs2.box[q.id] === true) Cm.supper.box[q.id] = true; }); } if (ct && CAMPSMELL.some(function (q) { return q.id === ct.item && q.who === ct.who; })) Cm.tracks = { item: ct.item, who: ct.who }; } }
      var wh = obj.wheels || {}, Wn = s.wheels = freshWheels(), wn = function (v, most) { return clamp(Math.floor(v) || 0, 0, most || 1e6); }; if (s.grocery.open) { Wn.tip = wn(wh.tip); Wn.open = Wn.tip ? wn(wh.open) : 0; if (Wn.open) { ['bike', 'board', 'skated', 'round', 'rounds'].forEach(function (k) { Wn[k] = wn(wh[k]); }); if (Wn.board) Wn.goes = wn(wh.goes, 99); Wn.today = wn(wh.today, WHEELS.dayGoes); if (WHEELS.colors.hasOwnProperty(wh.color)) Wn.color = wh.color; } }
      if (ga.order && ga.order.items) { var oi = {}, og = {}; cnt(ga.order.items, oi, 99); cnt(ga.order.got, og, 99); if (Object.keys(oi).length) s.garden.order = { until: clamp(Math.floor(ga.order.until) || 0, 0, 1e6), items: oi, got: og }; }
      s.place = PLACES[obj.place] && (obj.place !== 'garden' || s.grocery.open) && (obj.place !== 'city' || s.city.news) && (obj.place !== 'camp' || s.camp.map) && (obj.place === 'pond' || obj.place === 'forest' || obj.place === 'home' && homeOpen(s) || townOpen(s)) && obj.place !== 'cave' ? obj.place : obj.place === 'cave' ? 'forest' : 'pond';
      var mk = obj.market || {}; s.market = { sold: {}, earned: clamp(Math.floor(mk.earned || 0), 0, 1e7), looked: {}, buzz: clamp(Math.floor(mk.buzz) || 0, 0, STALL.maxBuzz) };
      var nb = obj.notebook || {}; FRIENDS.forEach(function (f) { if (mk.looked && mk.looked[f.id] === true) s.market.looked[f.id] = true; if (nb.friends && nb.friends[f.id] === true) s.notebook.friends[f.id] = true; });
      SHOPPERS.forEach(function (x) { if (nb.shoppers && nb.shoppers[x.id] === true) s.notebook.shoppers[x.id] = true; });
      Object.keys(GOODS).forEach(function (g) { if (mk.sold && mk.sold[g]) s.market.sold[g] = clamp(Math.floor(mk.sold[g]), 0, 1e4); });
      UPGRADE_ORDER.forEach(function (k) { if (obj.upgrades && obj.upgrades[k]) s.upgrades[k] = clamp(Math.floor(obj.upgrades[k]), 1, 1e6); });
      if (obj.delivery) { s.delivery.packs = clamp(Math.floor(obj.delivery.packs) || 0, 0, B.delivery.maxPacks); s.delivery.materials = B.delivery.keep.indexOf(obj.delivery.materials) >= 0 ? obj.delivery.materials : 0; }
      var hs = obj.house || {};
      DECOR_ORDER.forEach(function (k) { if (hs.owned && hs.owned[k] === true) { s.house.owned[k] = true; s.house.placed[k] = !!(hs.placed && hs.placed[k] === true); } });
      s.house.workshop = hs.workshop ? clamp(Math.floor(hs.workshop), 1, 1e6) : 0;
      s.house.junk = JUNK.map(function (J, i) { return !!s.house.workshop || (Array.isArray(hs.junk) && hs.junk[i] === true); });
      s.house.kit = s.house.workshop || (hs.kit && !junkLeft(s) ? clamp(Math.floor(hs.kit), 1, 1e6) : 0);
      s.house.setup = s.house.workshop ? SETUP.length : s.house.kit ? clamp(Math.floor(hs.setup) || 0, 0, SETUP.length - 1) : 0;
      s.house.find = typeof hs.find === 'string' && FIND_ORDER.indexOf(hs.find) >= 0 ? hs.find : null;
      s.house.dug = s.house.find === 'map' && hs.dug ? clamp(Math.floor(hs.dug), 1, 1e6) : 0;
      var cv = obj.cave;   // the cave keeps its layout: older saves get theirs now
      if (cv && typeof cv.seed === 'number' && isFinite(cv.seed)) {
        s.cave = freshCave(Math.floor(Math.abs(cv.seed)) % 4294967296);
        var nR = caveMap(s.cave.seed).rooms.length, okId = function (k) { var n = Number(k); return n >= 0 && (n < nR || n >= 90 && n < 90 + DEEP.length) && Math.floor(n) === n; };
        Object.keys(cv.beaten || {}).forEach(function (k) { if (okId(k)) s.cave.beaten[k] = clamp(Math.floor(cv.beaten[k]) || 1, 1, 1e6); });
        Object.keys(cv.seen || {}).forEach(function (k) { if (okId(k) && cv.seen[k] === true) s.cave.seen[k] = true; });
        s.cave.chest = cv.chest ? clamp(Math.floor(cv.chest), 1, 1e6) : 0; s.cave.gem = !!s.cave.chest;
        if (obj.place === 'cave' && cv.dream !== true && okId(cv.at) && ROLES.indexOf(cv.role) >= 0) { s.cave.at = cv.at; s.cave.role = cv.role; s.cave.hp = clamp(Math.floor(cv.hp) || CAVE.hp, 1, 99); s.cave.foeHp = clamp(Math.floor(cv.foeHp) || 0, 0, 99); s.cave.summoned = cv.summoned === true; s.cave.dream = cv.dream === true; s.place = 'cave';
          if (cv.wild && cv.wild.at === cv.at && CREATURE_ORDER.indexOf(cv.wild.kind) >= 0) s.cave.wild = { at: cv.at, kind: cv.wild.kind }; }
      }
      var wd = obj.woods || {}, nT = woodsMap(s.cave.seed).tiles.length, okT = function (k) { var n = Number(k); return n >= 0 && n < nT && Math.floor(n) === n; };
      Object.keys(wd.seen || {}).forEach(function (k) { if (okT(k) && wd.seen[k] === true) s.woods.seen[k] = true; });
      if (s.place === 'forest' || s.place === 'cave') s.woods.stick = okT(wd.stick - 1) ? wd.stick : s.place === 'cave' && s.cave.role !== 'explorer' && !s.cave.dream ? woodsMap(s.cave.seed).cave + 1 : 0;   // (older saves in mid-adventure have one)
      var dn = wd.down; if (dn && s.place === 'forest' && !s.woods.stick && okT(dn.id) && dn.x >= 0 && dn.y >= 0 && dn.x < 1e5 && dn.y < 1e5) s.woods.down = { id: Math.floor(dn.id), x: Math.round(dn.x), y: Math.round(dn.y) };
      s.woods.found = wd.found ? clamp(Math.floor(wd.found), 1, 1e6) : 0;
      s.woods.at = (s.place === 'forest' || s.place === 'cave') && okT(wd.at) ? wd.at : woodsMap(s.cave.seed).start;
      if (s.place === 'cave') s.woods.at = woodsMap(s.cave.seed).cave;
      var fo = obj.fantasy || {}, F = s.fantasy = freshFantasy(), num = function (v, hi) { return clamp(Math.floor(Number(v)) || 0, 0, hi); }; F.egg = num(fo.egg, 1e6); F.dragon = F.egg && fo.dragon && num(fo.dragon.day, 1e6) ? { day: num(fo.dragon.day, 1e6), name: luteName(fo.dragon.name), good: num(fo.dragon.good, 1e6), on: num(fo.dragon.on, 1e6), did: careOf(fo.dragon.did) } : null; if (F.dragon && num(fo.dragon.fly, 99)) { var fly = num(fo.dragon.fly, 99); if (fo.dragon.t5 !== true) fly = fly > 15 ? fly - 3 : Math.min(fly, 12); F.dragon.fly = Math.min(fly, TRICKS.length * GOES); F.dragon.t5 = true; }   // t5: counted since there were five tricks. Before 1.23 the fifth of six was a hoop, lessons 13 to 15
      if (F.dragon && num(fo.dragon.left, 1e6)) F.dragon.left = num(fo.dragon.left, 1e6); if (F.dragon && F.dragon.left && num(fo.saddle, 1e6)) F.saddle = num(fo.saddle, 1e6); if (F.dragon && F.dragon.left && num(fo.door, STORY.length)) F.door = num(fo.door, STORY.length); if (F.dragon && fo.dragon.met) ['garage', 'garden'].forEach(function (k) { if (fo.dragon.met[k]) { F.dragon.met = F.dragon.met || {}; F.dragon.met[k] = true; } }); F.carry = F.egg ? 0 : num(fo.carry, 1e6); F.knows = F.egg ? num(fo.knows, 1e6) : 0; LORE.forEach(function (L) { var lv2 = fo.lore && num(fo.lore[L.id], 1e6); if (lv2) F.lore[L.id] = lv2; });
      F.coins = num(fo.coins, 1e6); F.potions = num(fo.potions, 999);
      BEASTS.forEach(function (k) { if (fo.pieces) F.pieces[k] = num(fo.pieces[k], 9999); if (fo.met && fo.met[k]) F.met[k] = clamp(Math.floor(fo.met[k]) || 1, 1, 1e6); if (fo.won && fo.won[k]) F.won[k] = num(fo.won[k], 1e6); });
      PART_ORDER.forEach(function (k) { if (fo.parts) F.parts[k] = num(fo.parts[k], 999); });
      F.pals = (Array.isArray(fo.pals) ? fo.pals : []).filter(function (P) { return P && CREATURES[P.kind]; }).slice(0, PALS.max).map(function (P) {
        return { kind: P.kind, xp: clamp(Math.floor(P.xp) || 0, 0, PAL_LV.need[PAL_LV.max - 1]), name: String(P.name || CREATURES[P.kind].pal.name).slice(0, PALS.nameMax), parts: (Array.isArray(P.parts) ? P.parts : []).filter(function (x, i, a) { return PARTS[x] && a.indexOf(x) === i; }), day: clamp(Math.floor(P.day) || 1, 1, 1e6) }; });
      F.buddy = fo.buddy >= 0 && fo.buddy < F.pals.length && Math.floor(fo.buddy) === fo.buddy ? fo.buddy : F.pals.length ? 0 : -1;
      F.xp = num(fo.xp, 1e6); var sm = fo.smith || {}; F.smith.met = num(sm.met, 1e6); JOB_ORDER.forEach(function (k) { var j = sm.jobs && sm.jobs[k]; if (j) F.smith.jobs[k] = { on: num(j.on, 1e6) || 1, n: num(j.n, JOBS[k].bits ? Math.pow(2, JOBS[k].need) - 1 : JOBS[k].need), done: num(j.done, 1e6) }; }); F.smith.made = fo.kit && fo.kit.forged ? Math.min(num(sm.made, JOB_ORDER.length), smithHelps(s)) : 0;
      KIT_ORDER.concat(BEST_ORDER, PATH_KIT, FORGE_KIT).forEach(function (k) { if (fo.kit && fo.kit[k]) F.kit[k] = clamp(Math.floor(fo.kit[k]) || 1, 1, 1e6); });
      SLOTS.forEach(function (sl) { var w = fo.wear && fo.wear[sl]; if (F.kit[w] && KIT[w].slot === slotKind(sl) && (sl === 'charm' || slotKind(sl) !== 'charm' || F.kit.holder) && SLOTS.every(function (q) { return F.wear[q] !== w; })) F.wear[sl] = w; });
      var ro = obj.realm; if (ro && typeof ro.seed === 'number') {
        var RR = s.realm = freshRealm(0), okp = function (k) { var n0 = Math.floor(k); return n0 >= 1 ? Math.min(n0, 1e6) : 0; }; RR.seed = Math.floor(Math.abs(ro.seed)) % 4294967296; RR.trip = okp(ro.trip); RR.mix = okp(ro.mix); RR.key = okp(ro.key); RR.boss = okp(ro.boss); RR.lv = clamp(okp(ro.lv) || level(s), 1, LEVELS.max); RR.royal = Math.min(3, okp(ro.royal));
        if (Array.isArray(ro.kfreed)) ro.kfreed.forEach(function (n) { if ([0, 1, 2, 3, 4].indexOf(n) >= 0 && RR.kfreed.indexOf(n) < 0) RR.kfreed.push(n); }); RR.allHome = ro.allHome === true; [0, 1, 2, 3, 4].forEach(function (n) { if (ro.seals && ro.seals[n]) RR.seals[n] = okp(ro.seals[n]) || 1; }); var dw = ro.dwarf || {}, Dv = RR.dwarf, di = function (v, most) { return clamp(Math.floor(v) || 0, 0, most || 1e6); }; ['tale', 'in', 'tool', 'pick', 'throne', 'found', 'deep', 'woke', 'gate'].forEach(function (k) { Dv[k] = di(dw[k]); }); if (di(dw.v) < 2) Dv.throne = Dv.found = 0;   /* before 1.46, sitting down in the throne room was the end of the story. Now it's where the rescue starts */ if (Dv.throne) { Dv.found = Dv.found || Dv.throne; Dv.woke = Dv.woke || Dv.throne; } Dv.gate = Dv.gate || Dv.woke; Dv.torches = di(dw.torches, 99); DARKS.forEach(function (q, n) { if (dw.torch && di(dw.torch['dark' + n])) Dv.torch['dark' + n] = di(dw.torch['dark' + n]); }); MINERS.forEach(function (q, n) { if (dw.miners && di(dw.miners[n])) { Dv.miners[n] = di(dw.miners[n]); Dv.torch['light' + n] = di(dw.torch && dw.torch['light' + n]) || 1; } }); ORE_ORDER.forEach(function (k) { Dv.ore[k] = di(dw.ore && dw.ore[k], 9999); }); LAMP_ORDER.forEach(function (k) { if (dw.hearts && di(dw.hearts[k])) Dv.hearts[k] = di(dw.hearts[k]); if (dw.lamps && di(dw.lamps[k])) Dv.lamps[k] = di(dw.lamps[k]); }); STONES.forEach(function (q, n) { if (dw.stones && di(dw.stones[n])) Dv.stones[n] = di(dw.stones[n]); }); for (var vn = 0; vn < 16; vn++) if (dw.veins && di(dw.veins['ore' + vn])) Dv.veins['ore' + vn] = di(dw.veins['ore' + vn]); if (!Dv.tool && (Dv.pick || Object.keys(Dv.veins).length)) Dv.tool = 1; if (Dv.tool) RR.opened.pickchest = Dv.tool;   /* somebody who was mining before 1.42 has a pickaxe already */
        var eo = ro.elf || {}, Ev = RR.elf; ['in', 'met', 'saw', 'leaf'].forEach(function (k) { Ev[k] = okp(eo[k]); }); if (!Ev.met) Ev.saw = 0; if (!Ev.saw) Ev.leaf = 0; Ev.tell = Ev.leaf && eo.tell ? 1 : 0; Ev.home = Ev.leaf ? okp(eo.home) : 0; Ev.town = Ev.leaf ? okp(eo.town) : 0; Ev.front = okp(eo.front); Ev.drag = clamp(Math.floor(Number(eo.drag)) || 0, 0, Ev.leaf ? 2 : 1); ELVES.forEach(function (q) { if (Ev.town && eo.heard && okp(eo.heard[q.id])) Ev.heard[q.id] = okp(eo.heard[q.id]); }); ELFCLUES.forEach(function (q) { if (Ev.town && eo.clue && okp(eo.clue[q.id])) Ev.clue[q.id] = okp(eo.clue[q.id]); }); if (Object.keys(Ev.clue).length === ELFCLUES.length) Ev.chain = clamp(Math.floor(Number(eo.chain)) || 0, 0, ELFCHAIN.length + ELFASKS.length); Ev.solved = Ev.chain === ELFCHAIN.length + ELFASKS.length ? okp(eo.solved) || 1 : 0; if (Ev.solved && eo.dry) { var Dv = Ev.dry; Dv.in = okp(eo.dry.in); Dv.camp = Dv.in ? clamp(Math.floor(Number(eo.dry.camp)) || 0, 0, DRY.camps.length - 1) : 0; DRYCLUES.forEach(function (q) { if (Dv.in && eo.dry.clue && okp(eo.dry.clue[q.id])) Dv.clue[q.id] = okp(eo.dry.clue[q.id]); }); Dv.end = Dv.clue.wall ? okp(eo.dry.end) || Dv.clue.wall : 0; LAKECLUES.forEach(function (q) { if (Dv.end && eo.dry.lake && okp(eo.dry.lake[q.id])) Dv.lake[q.id] = okp(eo.dry.lake[q.id]); }); Dv.told = LAKECLUES.every(function (q) { return Dv.lake[q.id]; }) ? okp(eo.dry.told) : 0; [0, 1, 2].forEach(function (n) { if (Dv.told && eo.dry.part && okp(eo.dry.part[n])) Dv.part[n] = okp(eo.dry.part[n]); }); Dv.split = Dv.part[0] && Dv.part[1] && Dv.part[2] ? okp(eo.dry.split) : 0; Dv.water = Dv.split ? okp(eo.dry.water) : 0; Dv.home = Dv.water ? okp(eo.dry.home) : 0; } if (Ev.dry.home && eo.lamp) { var Lv = Ev.lamp, el = eo.lamp; Lv.think = clamp(Math.floor(Number(el.think)) || 0, 0, LAMPASKS.length); Lv.king = Lv.think === LAMPASKS.length ? okp(el.king) : 0; CAPS.forEach(function (q, n) { if (Lv.king && el.cap && okp(el.cap[n])) Lv.cap[n] = okp(el.cap[n]); }); Lv.made = capCount(RR) === CAPS.length ? okp(el.made) : 0; NAMETREES.forEach(function (q) { if (Lv.made && el.hung && okp(el.hung[q.id])) Lv.hung[q.id] = okp(el.hung[q.id]); }); Lv.lit = NAMETREES.every(function (q) { return Lv.hung[q.id]; }) ? okp(el.lit) || 1 : 0; } if (Ev.lamp.lit && eo.grow) { var Gv = Ev.grow, eg = eo.grow; Gv.ask = okp(eg.ask); KIND_ORDER.forEach(function (k) { if (Gv.ask && eg.seed && okp(eg.seed[k])) Gv.seed[k] = okp(eg.seed[k]); }); SPOTS.forEach(function (q, n) { if (seedCount(RR) === KIND_ORDER.length && eg.spot && okp(eg.spot[n])) Gv.spot[n] = okp(eg.spot[n]); }); Gv.done = spotCount(RR) === SPOTS.length ? okp(eg.done) || 1 : 0; Gv.test = Gv.done ? okp(eg.test) : 0; Gv.odd = Gv.test ? okp(eg.odd) : 0; } if (Ev.grow.odd && eo.rot) { var Ov = Ev.rot, er = eo.rot; Ov.rub = okp(er.rub); Ov.read = Ov.rub ? clamp(Math.floor(Number(er.read)) || 0, 0, OLDWORDS.length) : 0; Ov.agree = Ov.read === OLDWORDS.length ? clamp(Math.floor(Number(er.agree)) || 0, 0, LIDASKS.length) : 0; Ov.yes = Ov.agree === LIDASKS.length ? okp(er.yes) || 1 : 0; Ov.open = Ov.yes ? okp(er.open) : 0; Ov.met = Ov.open ? okp(er.met) : 0; if (Ov.met) { Ov.why = okp(er.why); if (Ov.why && Array.isArray(er.reed)) Ov.reed = [0, 1, 2].map(function (n) { return er.reed[n] ? 1 : 0; }); Ov.air = Ov.reed.every(Boolean) ? okp(er.air) : 0; if (Ov.air && er.deep) { var Dv = Ov.deep, ed = er.deep, ek = ed.knot || {}; Dv.ask = okp(ed.ask); if (Dv.ask) { Dv.cup = clamp(Math.floor(Number(ed.cup)) || 0, 0, RDEEP.cup); Dv.knot.a = okp(ek.a); if (Dv.knot.a) ['b', 'c'].forEach(function (k) { Dv.knot[k] = okp(ek[k]); }); if (Dv.knot.b && Dv.knot.c) ['d', 'e'].forEach(function (k) { Dv.knot[k] = okp(ek[k]); }); Dv.end = Dv.knot.d && Dv.knot.e ? okp(ed.end) : 0; if (Dv.end && er.crew) Object.keys(Ov.crew).forEach(function (k) { var q = er.crew[k], C = Ov.crew[k]; if (!q) return; C.met = okp(q.met); C.n = C.met ? clamp(Math.floor(Number(q.n)) || 0, 0, 3) : 0; C.done = C.n === 3 ? okp(q.done) || C.met : 0; }); var KS = er.stink, KO = Ov.stink; if (KS && Object.keys(Ov.crew).every(function (k) { return Ov.crew[k].done; })) { KO.ask = okp(KS.ask); KO.met = KO.ask ? okp(KS.met) : 0; KO.n = KO.met ? clamp(Math.floor(Number(KS.n)) || 0, 0, 3) : 0; KO.end = KO.n === 3 ? okp(KS.end) || KO.met : 0; } var GS = er.ring, GO = Ov.ring; if (GS && KO.end) { GO.ask = okp(GS.ask); GO.spread = GO.ask ? okp(GS.spread) : 0; GO.soil = GO.ask && typeof GS.soil === 'string' && GS.soil.length === ringTiles().length && /^[01]+$/.test(GS.soil) ? GS.soil : ''; GO.plant = GO.spread ? okp(GS.plant) : 0; GO.grown = GO.plant ? okp(GS.grown) : 0; GO.end = GO.grown ? okp(GS.end) : 0; } } } } } Ev.camp = obj.place === 'village' && eo.camp ? 1 : 0; var eb = Ev.camp && Ev.leaf && eo.bed; if (eb && ['home', 'camp', 'city', 'sofa', 'forest', 'cave'].indexOf(eb.p) >= 0) { Ev.bed = { p: eb.p }; if (eb.p === 'cave') { if (okId(eb.at) && ROLES.indexOf(eb.role) >= 0) { Ev.bed.at = eb.at; Ev.bed.role = eb.role; Ev.bed.hp = clamp(Math.floor(eb.hp) || 1, 1, 99); } else Ev.bed.p = 'forest'; } }
        RELIC_ORDER.forEach(function (k) { if (ro.relics && ro.relics[k]) RR.relics[k] = okp(ro.relics[k]) || 1; }); RR.looked = okp(ro.looked) || 0; RR.told = okp(ro.told) || 0; RR.crossed = okp(ro.crossed); RR.waste = okp(ro.waste); RR.tower = okp(ro.tower); RR.plan = RR.tower ? okp(ro.plan) : 0; RR.door = RR.tower ? okp(ro.door) : 0; RR.climb = RR.door ? clamp(Math.floor(Number(ro.climb)) || 0, 0, 5) : 0; RR.lute = RR.climb === 5 && ro.lute && luteName(ro.lute.name) ? { name: luteName(ro.lute.name), day: okp(ro.lute.day) || 1, down: okp(ro.lute.down) } : null; RR.lament = RR.lute ? okp(ro.lament) : 0; RR.flew = RR.lament ? okp(ro.flew) : 0; RR.song = RR.lute ? okp(ro.song) : 0; BAND_READY.forEach(function (k) { var d = RR.tower && ro.band && ro.band[k]; if (d && okp(d.got)) { RR.band[k] = { got: okp(d.got), done: partOk(k, d.part) ? okp(d.done) : 0, part: partOk(k, d.part) ? d.part.slice() : null }; } }); WASTE_ORDER.forEach(function (k) { ['notes', 'clues'].forEach(function (g) { var d = ro[g] && okp(ro[g][k]); if (d) RR[g][k] = d; }); }); RR.hushed = allNotes(RR) ? okp(ro.hushed) : 0; if (Array.isArray(ro.party)) ro.party.forEach(function (n) { if ([0, 1, 2, 3, 4].indexOf(n) >= 0 && RR.party.indexOf(n) < 0) RR.party.push(n); }); RR.party.sort();
        MAPS.forEach(function (k) { var ks = ro.kseed && Math.floor(ro.kseed[k]); if (seedOwn(k) && ks >= 1 && ks <= 4294967295) RR.kseed[k] = ks; });
        MAPS.forEach(function (k) { var v = ro.seen && ro.seen[k]; if (typeof v === 'string' && v.length === RR.seen[k].length && /^[01]+$/.test(v)) RR.seen[k] = v; var Mk = mapOf(RR, k); Mk.things.forEach(function (q) { if (ro.opened && okp(ro.opened[q.id])) RR.opened[q.id] = okp(ro.opened[q.id]); }); Mk.foes.forEach(function (q) { if (ro.beaten && okp(ro.beaten[q.id])) RR.beaten[q.id] = okp(ro.beaten[q.id]); }); }); keepKey(RR, s.day);
        if (MAPS.indexOf(ro.map) >= 0 && realmOpen(mapOf(RR, ro.map), ro.x, ro.y)) { RR.map = ro.map; RR.x = ro.x; RR.y = ro.y; } else if (ro.map === 'underpeak' && RR.dwarf.in) { RR.map = 'underpeak'; RR.x = 72.5; RR.y = 81.3; }   /* stuck between the throne hall's doors, before 1.44: out on the bridge */ else if (ro.map === 'tower' && RR.door) { RR.map = 'tower'; var stT = mapOf(RR, 'tower').start; RR.x = stT.x; RR.y = stT.y; } else { var st0 = realmMap(RR.seed, 'world').start; RR.x = st0.x; RR.y = st0.y; }   // somewhere he can't stand: back to the village
        var ff = ro.foe && realmFoes(s).filter(function (q) { return q.id === ro.foe.id; })[0]; if (ff && obj.place === 'village' && cv && cv.foeHp > 0) { RR.foe = { id: ff.id, kind: ff.kind, boss: !!ff.boss }; s.cave.foeHp = clamp(Math.floor(cv.foeHp), 1, foeHp(s, ff.kind)); s.cave.summoned = cv.summoned === true; }
      }
      if (s.place === 'village') { if ((F.egg || s.realm && s.realm.elf.camp) && cv && cv.dream === true && (cv.role === 'warrior' || cv.role === 'magician')) { s.cave.role = cv.role; s.cave.dream = true; s.cave.hp = clamp(Math.floor(cv.hp) || 1, 1, maxHp(s)); if (!s.realm) { s.realm = freshRealm(s.cave.seed); s.realm.trip = 1; toVillage(s); } } else s.place = 'home'; }
      s.cave.hp = Math.min(s.cave.hp, maxHp(s));
      var gr = obj.gear || {}; GEAR_ORDER.forEach(function (k) { if (gr[k]) s.gear[k] = clamp(Math.floor(gr[k]), 1, 1e6); });
      s.toys = (Array.isArray(obj.toys) ? obj.toys : []).slice(0, TOY.maxToys + TOY.maxStall).map(function (t) {
        var x = t && toySpec(t); if (!x) return null;
        return { id: clamp(Math.floor(t.id), 1, 1e6), name: x.name, body: x.body, wheels: x.wheels, paint: x.paint, deco: x.deco, extras: x.extras, value: toyValue(x).value,
          price: clamp(Math.round(Number(t.price) || toyValue(x).value), TOY.minPrice, TOY.maxPrice), stall: t.stall === true, day: clamp(Math.floor(t.day) || 1, 1, 1e6) };
      }).filter(Boolean);
      s.toyNext = Math.max(clamp(Math.floor(obj.toyNext) || 1, 1, 1e6), s.toys.reduce(function (a, t) { return Math.max(a, t.id + 1); }, 1));
      var ts = obj.toySales;
      if (ts && typeof ts === 'object' && Array.isArray(ts.sold) && Array.isArray(ts.unsold)) {
        var str = function (v, n) { return String(v == null ? '' : v).slice(0, n); };
        s.toySales = { day: clamp(Math.floor(ts.day) || 1, 1, 1e6), earned: clamp(Math.floor(ts.earned) || 0, 0, 1e5),
          shoppers: (Array.isArray(ts.shoppers) ? ts.shoppers : []).slice(0, 10).map(function (x) { return { name: str(x && x.name, 20), animal: str(x && x.animal, 20) }; }),
          sold: ts.sold.slice(0, 12).map(function (x) { return { name: str(x && x.name, TOY.nameMax), price: clamp(Math.floor(x && x.price) || 0, 0, TOY.maxPrice), buyer: str(x && x.buyer, 20), animal: str(x && x.animal, 20) }; }),
          unsold: ts.unsold.slice(0, 12).map(function (x) { return { name: str(x && x.name, TOY.nameMax), price: clamp(Math.floor(x && x.price) || 0, 0, TOY.maxPrice), note: str(x && x.note, 200) }; }) };
      }
      if (hs.fixed && typeof hs.fixed === 'object') Object.keys(hs.fixed).slice(0, 200).forEach(function (k) { if (/^(roof|screen|gutter|pipe)-\d+$/.test(k)) s.house.fixed[k] = clamp(Math.floor(hs.fixed[k]), 1, 1e6); });
      s.money = (Array.isArray(obj.money) ? obj.money : []).slice(0, MONEY_DAYS).map(function (d) {   // older saves: the log starts now
        if (!d || !(d.day >= 1) || !d.items || typeof d.items !== 'object') return null;
        var it = {}; Object.keys(MONEY).forEach(function (k) { var v = Math.round(Number(d.items[k])); if (v) it[k] = clamp(v, -1e6, 1e6); });
        return { day: Math.floor(d.day), start: clamp(Math.floor(d.start) || 0, 0, 1e7), items: it };
      }).filter(Boolean);
      var ob = obj.books; s.books = { tx: [], sums: {} };
      if (ob && Array.isArray(ob.tx) && ob.sums && typeof ob.sums === 'object') {
        var bc = function (v, lo) { v = Math.round(Number(v)) || 0; return clamp(v, lo, 1e7); }, bk = function (k) { return CROPS.hasOwnProperty(k) || GOODS.hasOwnProperty(k) || k === 'bonus' ? k : ''; };
        s.books.tx = ob.tx.slice(-BOOKTX).filter(function (x) { return x && x.d >= 1 && BOOKWHO.hasOwnProperty(x.w) && MONEY.hasOwnProperty(x.t); }).map(function (x) { return { d: Math.floor(x.d), w: bookAt(x.w, x.t), t: x.t, k: bk(x.k), x: String(x.x || '').slice(0, 40), n: bc(x.n, 0), c: bc(x.c, -1e7), b: bc(x.b, 0) }; });
        Object.keys(ob.sums).slice(-BOOKSEASONS).forEach(function (q) { if (!/^\d{1,5}-(spring|summer|fall|winter)$/.test(q) || !ob.sums[q]) return; var Q = s.books.sums[q] = {}; Object.keys(ob.sums[q]).slice(0, 200).forEach(function (id) { var a = id.split('|'), v = ob.sums[q][id]; if (a.length === 3 && BOOKWHO.hasOwnProperty(a[0]) && MONEY.hasOwnProperty(a[1]) && bk(a[2]) === a[2] && Array.isArray(v)) { var i2 = bookAt(a[0], a[1]) + '|' + a[1] + '|' + a[2], o2 = Q[i2] || [0, 0]; Q[i2] = [bc(o2[0] + bc(v[0], 0), 0), bc(o2[1] + bc(v[1], -1e7), -1e7)]; } }); });
      } else s.money.slice().reverse().forEach(function (d) { var bal = d.start; Object.keys(d.items).forEach(function (t) { bal += d.items[t]; post(s, d.day, t, d.items[t], { w: /^(toys|eggs|leaves|berries|fish|upgrades|home|materials)$/.test(t) ? 'market' : null }, bal); }); });
      var fm = obj.farm; if (fm && typeof fm === 'object') { var fn2 = function (v, hi) { return clamp(Math.floor(v) || 0, 0, hi || 1e6); }; s.farm.sold = fn2(fm.sold, 1e7); if (s.grocery.open && fn2(fm.met)) { s.farm.met = fn2(fm.met); FARM.looks.forEach(function (k) { if (fm.saw && fn2(fm.saw[k])) s.farm.saw[k] = fn2(fm.saw[k]); }); if (fn2(fm.own) && !farmLeft(s).length) { s.farm.own = fn2(fm.own); s.farm.owed = fn2(fm.owed, FARM.coins - FARM.down); } } }
      else { s.farm.sold = 0; Object.keys(s.books.sums).forEach(function (q) { Object.keys(s.books.sums[q]).forEach(function (id) { if (/^(crops|grocery)$/.test(id.split('|')[1])) s.farm.sold += Math.max(0, s.books.sums[q][id][1]); }); }); }   // older saves: what the books say he has sold
      s.tricksSeen = {}; if (obj.tricksSeen && typeof obj.tricksSeen === 'object') ['yoyo', 'read', 'cartwheel', 'juggle', 'skip', 'dance'].forEach(function (k) { if (obj.tricksSeen[k] === true) s.tricksSeen[k] = true; });
      s.dead = (Array.isArray(obj.dead) ? obj.dead : []).slice(0, 20).filter(function (d) { return d && SPECIES[d.k]; }).map(function (d) { return { k: d.k, day: clamp(Math.floor(d.day), 1, 1e6), sick: d.sick === true }; });
      s.bucket = clamp(Math.floor(obj.bucket || 0), 0, 20);
      s.litter = LITTER.map(function (L, i) { return Array.isArray(obj.litter) ? obj.litter[i] === true : s.day > 3; });   // older saves: a tidy yard
      s.introSeen = obj.introSeen === true || s.day > 1 || s.flags.inletClear;   // older saves skip the welcome
      s.fishTalkSeen = obj.fishTalkSeen === true || (obj.fishTalkSeen === undefined && s.flags.filled);
      s.winterTalkSeen = obj.winterTalkSeen === true;
      s.seasonTalks = {}; ['spring', 'summer', 'fall', 'winter'].forEach(function (k) { if (obj.seasonTalks && obj.seasonTalks[k] === true) s.seasonTalks[k] = true; });
      if (s.winterTalkSeen) s.seasonTalks.winter = true;
      s.journal = (Array.isArray(obj.journal) ? obj.journal : []).slice(0, 40)
        .filter(function (j) { return j && typeof j.text === 'string'; })
        .map(function (j) { return { day: clamp(Math.floor(j.day), 1, 1e6), text: j.text.slice(0, 1600) }; });
    } catch (e) { return no('That save is missing parts.'); }
    if (s.fantasy.dragon && s.fantasy.dragon.fly > GOES && dragonPlace(s) !== 'garden' && !dragonLeft(s)) s.fantasy.dragon.fly = GOES;   // flying used to be taught in the garage: he starts it fresh in the barn
    return { ok: true, state: s };
  }

  // A restored farm on day 22, for playtesting Year One without replaying the restoration (open the game with #preview)
  function demo() {
    var s = newState();
    s.day = 22; s.time = 0.12; s.coins = 160;
    s.inv = { pellets: 30, grass: 12, mud: 2, eggs: 8, leaves: 8, berries: 0, materials: 6, feathers: 0, scales: 0, reeds: 0 };
    Object.keys(s.flags).forEach(function (k) { if (typeof s.flags[k] === 'boolean') s.flags[k] = true; });
    s.flags.filling = false; s.flags.filledDay = 2; s.flags.halfAt = 2.5; s.flags.fillAt = 1.3;
    s.pond = { water: 82, oxygen: 62, phyto: 45, zoo: 38, sediment: 24, welfare: 78 };
    ORDER.forEach(function (k) { s.fish[k] = { n: 4, mat: 70, each: [80, 74, 66, 60], sick: 0, sickDays: 0 }; s.fish[k].mat = avgMat(s.fish[k]); });
    s.ducks = { built: true, n: B.duckHouse.flock, access: false, nest: 2 };
    s.trees[0] = { planted: true, growth: 100, leaf: 100, fruit: 0, fert: false }; s.trees[1] = { planted: true, growth: 60, leaf: 0, fruit: 0, fert: false };
    MILESTONES.forEach(function (m, i) { if (m.id !== 'friends') s.milestones[m.id] = 3 + i * 3; });
    s.friends = { cogi: true, oulik: true, slim: true }; s.streak = 5;
    s.litter = LITTER.map(function () { return true; });
    s.introSeen = true; s.fishTalkSeen = true; s.completeSeen = true;
    s.journal = [{ day: 22, text: 'Preview farm: the pond is alive and the market is open.' }];
    return s;
  }

  var api = {
    SCHEMA: SCHEMA, CAPACITY: CAPACITY, BALANCE: B, SPECIES: SPECIES, ORDER: ORDER, LITTER: LITTER, MILESTONES: MILESTONES, FRIENDS: FRIENDS, visitor: visitor, visitorTime: visitorTime, visitorLeaves: visitorLeaves, daylight: daylight, FRIENDS_FROM: FRIENDS_FROM, VISITOR_LEAVES: VISITOR_LEAVES, undoHelp: undoHelp,
    lamentDue: lamentDue, dragonVisit: dragonVisit, dragonNews: dragonNews, dragonHint: dragonHint, dragonNudge: dragonNudge, callSpots: callSpots, landSpot: landSpot, dragonLeft: dragonLeft, leaveReady: leaveReady, deepOpen: deepOpen, caveAt: caveAt, saddleHere: saddleHere, DEEP: DEEP, DEEPSTONES: DEEPSTONES, STORY: STORY, stonesRead: stonesRead, doorOpen: doorOpen, PLACES: PLACES, AT: AT, berriesSpoilingTonight: berriesSpoilingTonight, pelletsPerDay: pelletsPerDay, marketHours: marketHours, marketOpen: marketOpen, shopsOpen: shopsOpen, shopsClosedMsg: shopsClosedMsg, closeMarket: closeMarket, timeLabel: timeLabel,
    newState: newState, act: function (s, name) {
      if (!A[name]) return no('Unknown action.');
      var here = s.place || 'pond', need = name === 'careDragon' && !dragonLeft(s) ? dragonPlace(s) : AT[name] || (ANYWHERE[name] ? null : 'pond');
      if (Array.isArray(need)) need = need.indexOf(here) >= 0 ? null : need[0];
      if (need && here !== need) return no('Kreos is at ' + PLACES[here].name + '. Open the map and go to ' + PLACES[need].name + ' first.');
      return A[name].apply(null, [s].concat([].slice.call(arguments, 2)));
    },
    RING: RING, RINGASKS: RINGASKS, ringTiles: ringTiles, ringDone: ringDone, MIXES: MIXES, MIXOK: MIXOK, STINKS: STINKS, RPIT: RPIT, mixAdd: mixAdd, mixGood: mixGood, mixSmell: mixSmell, THREADS: THREADS, HEAPS: HEAPS, HEAPSIZE: HEAPSIZE, threadLong: threadLong, threadRun: threadRun, heapPart: heapPart, heapRun: heapRun, CHEWS: CHEWS, DIGS: DIGS, DIGLEAF: DIGLEAF, CREWDEN: CREWDEN, chewRun: chewRun, digRun: digRun, crewsDone: crewsDone, crewDen: crewDen, STINKASK: STINKASK, DEEPASK: DEEPASK, RDEEP: RDEEP, deepBits: deepBits, knotCount: knotCount, reedCount: reedCount, FORK: FORK, FORKORDER: FORKORDER, forkTickets: forkTickets, forkCheck: forkCheck, forkChairs: forkChairs, forkGroups: forkGroups, forkPath: forkPath, forkStep: forkStep, forkNext: forkNext, SLICE: SLICE, SLICEORDER: SLICEORDER, sliceTickets: sliceTickets, sliceCheck: sliceCheck, sliceLoad: sliceLoad, sliceStep: sliceStep, sliceNext: sliceNext, ELF: ELF, DRY: DRY, DRY_NAMES: DRY_NAMES, DRYCLUES: DRYCLUES, dryCount: dryCount, LAKECLUES: LAKECLUES, OLDWORDS: OLDWORDS, LIDASKS: LIDASKS, ROTG: ROTG, GROWASK: GROWASK, TREEKINDS: TREEKINDS, KIND_ORDER: KIND_ORDER, SPOTS: SPOTS, ODD: ODD, ODDASKS: ODDASKS, spotCount: spotCount, seedCount: seedCount, growStage: growStage, inOdd: inOdd, LAMPASKS: LAMPASKS, NAMETREES: NAMETREES, CAPS: CAPS, capCount: capCount, hungCount: hungCount, nameTree: nameTree, lampKing: lampKing, GATEPARTS: GATEPARTS, FLOW: FLOW, NEWR: NEWR, LOWASK: LOWASK, lakeLeft: lakeLeft, partCount: partCount, kingReady: kingReady, TOWNE: TOWNE, ELVES: ELVES, ELFCLUES: ELFCLUES, ELFCHAIN: ELFCHAIN, ELFASKS: ELFASKS, clueCount: clueCount, townWhy: townWhy, elfDue: elfDue, elfWhy: elfWhy, bedHere: bedHere, campTonight: campTonight, campRestTo: campRestTo, campRests: campRests, STARS: STARS, NIGHTPAGES: NIGHTPAGES, nightPage: nightPage, nightPages: nightPages, starDark: starDark, starFrom: starFrom, starHome: starHome, starHour: starHour, starAt: starAt, starNeed: starNeed, starUp: starUp, starWhy: starWhy, walkMins: walkMins, CAVETEMP: CAVETEMP, CAVEKIT: CAVEKIT, CAVEPAGES: CAVEPAGES, DRIPCHAIN: DRIPCHAIN, cavePage: cavePage, caveTile: caveTile, dripKit: dripKit, dripPages: dripPages, dripWhy: dripWhy, CAMPBUS: CAMPBUS, CAMPNAMES: CAMPNAMES, CAMPSIGHTS: CAMPSIGHTS, CAMPPAGES: CAMPPAGES, CAMPSITES: CAMPSITES, LOSTKIT: LOSTKIT, CLOUDS: CLOUDS, SKYASK: SKYASK, LEAFASK: LEAFASK, LEAFKINDS: LEAFKINDS, LEAFWIN: LEAFWIN, leafRound: leafRound, TICKSPOTS: TICKSPOTS, tickDue: tickDue, tickSpot: tickSpot, AIDASK: AIDASK, aidWhy: aidWhy, campClouds: campClouds, campStorm: campStorm, stormDue: stormDue, stormBusy: stormBusy, skyWhy: skyWhy, skyResult: skyResult, skyScore: skyScore, wetDay: wetDay, campRoute: campRoute, campGuide: campGuide, campMap: campMap, campTile: campTile, campOpen: campOpen, campNext: campNext, campWhy: campWhy, campPage: campPage, campOut: campOut, campReady: campReady, tentWhy: tentWhy, CAMPBAG: CAMPBAG, CAMPSMELL: CAMPSMELL, CAMPSKILLS: CAMPSKILLS, BAGMAX: BAGMAX, bagWeight: bagWeight, campLit: campLit, fireWhy: fireWhy, potWhy: potWhy, supperWhy: supperWhy, supperFire: supperFire, noFire: noFire, campSky: campSky, campSkillN: campSkillN,
    MONEY: MONEY, moneySummary: moneySummary, booksReport: booksReport, bookName: bookName, BOOKWHO: BOOKWHO, nextDay: nextDay, flow: flow, greenness: greenness, report: report, objective: objective, totalFish: totalFish, farmComplete: farmComplete,
    canRescue: canRescue, pelletNeed: pelletNeed, grassNeed: grassNeed, carpRest: carpRest, frostDay: frostDay, validate: validate, clamp: clamp,
    YEAR: YEAR, SEASONS: SEASONS, GOODS: GOODS, UPGRADES: UPGRADES, UPGRADE_ORDER: UPGRADE_ORDER, DECOR: DECOR, DECOR_ORDER: DECOR_ORDER, REPAIRS: REPAIRS,
    homeOpen: homeOpen, livingSteps: livingSteps, dayOfYear: dayOfYear, year: year, season: season, weather: weather, visitorOfDay: visitorOfDay, airTemp: airTemp, snowDepth: snowDepth, requestKinds: requestKinds, greeting: greeting, friendHelpFor: friendHelpFor, snowCover: snowCover, iceCover: iceCover, ducksOffIce: ducksOffIce, duckFeed: duckFeed, seasonLook: seasonLook, GOODS_ORDER: GOODS_ORDER, BERRY: BERRY, berrySeason: berrySeason, stock: stock, waterTemp: waterTemp, jumpToSeason: jumpToSeason, jumpToDay: jumpToDay, debugJump: debugJump, debugWords: debugWords, marketDay: marketDay, townOpen: townOpen, price: price, openRepairs: openRepairs, cozy: cozy, demo: demo,
    CIVCASES: CIVCASES, CIVWHERE: CIVWHERE, CIVWHEN: CIVWHEN, CIVWAIT: CIVWAIT, TOURS: TOURS, tourOpen: tourOpen, POLE: POLE, SIREN: SIREN, sirenPitch: sirenPitch, sirenHeard: sirenHeard, poleStep: poleStep, poleLanding: poleLanding, civCase: civCase, civEnd: civEnd, civOpen: civOpen, civNews: civNews, SHOWFORM: SHOWFORM, showFits: showFits, MUOLD: MUOLD, MUSCALE: MUSCALE, MUMODELS: MUMODELS, staying: staying, canRide: canRide, bikeWhy: bikeWhy, bikeHours: bikeHours, bikeMiles: bikeMiles, BIKETRIP: BIKETRIP, busHome: busHome, bikeInCity: bikeInCity, ARCHES: ARCHES, archCheck: archCheck, archDone: archDone, lendWhy: lendWhy, crewAway: crewAway, LIBRARY: LIBRARY, LIBMOST: LIBMOST, libOpen: libOpen, libBook: libBook, libPages: libPages, libDone: libDone, libFresh: libFresh, SORT: SORT, sortWhy: sortWhy, sortLoad: sortLoad, PEAK: PEAK, MINE: MINE, MINERS: MINERS, DARKS: DARKS, minerCount: minerCount, crewOf: crewOf, mineLit: mineLit, TORCHES_AT: TORCHES_AT, mineWhy: mineWhy, ORES: ORES, ORE_ORDER: ORE_ORDER, LAMPS: LAMPS, LAMP_ORDER: LAMP_ORDER, STONES: STONES, WORKS: WORKS, PEAK_NAMES: PEAK_NAMES, lampCount: lampCount, oreList: oreList, BUS: BUS, busOpen: busOpen, nextBus: nextBus, busWhy: busWhy, hourNow: hourNow, CREW: CREW, PARK: PARK, parkLeft: parkLeft, parkWhy: parkWhy, freeWhy: freeWhy, CITYFINDS: CITYFINDS, PARKTRASH: PARKTRASH, trashLeft: trashLeft, HOTEL: HOTEL, INN: INN, EATS: EATS, roomTonight: roomTonight, hotelPart: hotelPart, hotelReady: hotelReady, hotelCost: hotelCost, hotelRooms: hotelRooms, hotelOrder: hotelOrder, hotelCheck: hotelCheck, hotelAsked: hotelAsked, hotelUp: hotelUp, hotelWork: hotelWork, BUILDWORK: BUILDWORK, BUILDFORM: BUILDFORM, hotelStage: hotelStage, hotelFull: hotelFull, hotelOwed: hotelOwed, DINO: DINO, dinoPail: dinoPail, dinoPace: dinoPace, dinoRaid: dinoRaid, TIMESTEPS: TIMESTEPS, timeWhy: timeWhy, skateBoard: skateBoard, lastRun: lastRun, skatePoints: skatePoints, initials: initials, FOLK: FOLK, folkToday: folkToday, postcards: postcards, WHEELS: WHEELS, wheelsOpen: wheelsOpen, boardTricks: boardTricks, boardNext: boardNext, goesLeft: goesLeft, roundStops: roundStops, roundWhy: roundWhy, BARN: BARN, FARM: FARM, farmStep: farmStep, farmLeft: farmLeft, STAND: STAND, standStock: standStock, standPrice: standPrice, standToday: standToday, standDue: standDue, LEMONADE: LEMONADE, barnWorking: barnWorking, lemonadeToday: lemonadeToday, barnStep: barnStep, GROCERY: GROCERY, GARDENS: GARDENS, GARDEN_ORDER: GARDEN_ORDER, CROPS: CROPS, CROP_ORDER: CROP_ORDER, groceryOpen: groceryOpen, cropsFor: cropsFor, cropPrice: cropPrice, many: many, pondFeeds: pondFeeds, bedReady: bedReady, bedDays: bedDays, orderPays: orderPays,
    JOBS: JOBS, JOB_ORDER: JOB_ORDER, FORGE_KIT: FORGE_KIT, jobState: jobState, jobProg: jobProg, smithHelps: smithHelps, forgePower: forgePower, forgeReady: forgeReady, findWanted: findWanted, tongsHint: tongsHint,
    treasuresIn: treasuresIn, TREASURE: TREASURE, treasureReady: treasureReady, CAVE: CAVE, LEVELS: LEVELS, KIT: KIT, KIT_ORDER: KIT_ORDER, SLOTS: SLOTS, slotKind: slotKind, BEST_ORDER: BEST_ORDER, REALM: REALM, LANDS: LANDS, townAt: townAt, REALM_BEASTS: REALM_BEASTS, BEASTS: BEASTS, realmMap: realmMap, realmHere: realmHere, realmFoes: realmFoes, foeHp: foeHp, foeHit: foeHit, eggHere: eggHere, eggName: eggName, LORE: LORE, CLIMB: CLIMB, onIsle: onIsle, canHatch: canHatch, CARE: CARE, CARE_ORDER: CARE_ORDER, DRAGON: DRAGON, SIZES: SIZES, dragonSize: dragonSize, dragonPlace: dragonPlace, dragonHeard: dragonHeard, TRICKS: TRICKS, GOES: GOES, lessonNow: lessonNow, gearSold: gearSold, tricksKnown: tricksKnown, toyBodies: toyBodies, dragonInches: dragonInches, caredToday: caredToday, dragonMeal: dragonMeal, dragonName: dragonName, songNotes: songNotes, ROUND: ROUND, towerFloor: towerFloor, floorRow: floorRow, LUTE: LUTE, luteName: luteName, loreCount: loreCount, realmOpen: realmOpen, VAULTS: VAULTS, vaultOf: vaultOf, realmNear: realmNear, realmLeft: realmLeft, inVillage: inVillage, SLOTS: SLOTS, xpFor: xpFor, level: level, maxHp: maxHp, resist: resist, knightsMap: knightsMap, KNIGHT_HELP: KNIGHT_HELP, partyOf: partyOf, withKnight: withKnight, tidy: tidy, TREK: TREK, trekOf: trekOf, WASTE: WASTE, WASTES: WASTES, WASTE_ORDER: WASTE_ORDER, WASTE_NAMES: WASTE_NAMES, notesOf: notesOf, BAND: BAND, BAND_READY: BAND_READY, partOk: partOk, partHits: partHits, blend: blend, noteAt: noteAt, singing: singing, played: played, inBand: inBand, bandRegion: bandRegion, songHere: songHere, wasteThe: wasteThe, allNotes: allNotes, passageNeeds: passageNeeds, passageOpen: passageOpen, wasteRegion: wasteRegion, RELICS: RELICS, RELIC_ORDER: RELIC_ORDER, KNIGHT_NAMES: KNIGHT_NAMES, allKnightsHome: allKnightsHome, passOpen: passOpen, onTrek: onTrek, landHere: landHere, homeCharms: homeCharms, knightOrder: knightOrder, knightHome: knightHome, pathOf: pathOf, PATH_NAME: PATH_NAME, PATH_KIT: PATH_KIT, PATH_MINIS: PATH_MINIS, PATH_GATE: PATH_GATE, mapOf: mapOf, darkness: darkness, missChance: missChance, heroHit: heroHit, kit: kit, CREATURES: CREATURES, MOVES: MOVES, ROLES: ROLES, GEAR: GEAR, GEAR_ORDER: GEAR_ORDER, caveMap: caveMap, caveRoom: caveRoom, woodsMap: woodsMap, woodsTile: woodsTile, caveFoe: caveFoe, roomFoe: roomFoe, BESTIARY: BESTIARY, PALS: PALS, PARTS: PARTS, PART_ORDER: PART_ORDER, POTION: POTION, palPower: palPower, STYLES: STYLES, STYLE_OF: STYLE_OF, palStyle: palStyle, palHit: palHit, palText: palText, canSummon: canSummon, palLevel: palLevel, trainCost: trainCost, PAL_LV: PAL_LV, buddy: buddy, makeBelieve: makeBelieve, atTrader: atTrader, caveKnown: caveKnown, hasLight: hasLight, GARAGE: GARAGE, JUNK: JUNK, SETUP: SETUP, FINDS: FINDS, FIND_ORDER: FIND_ORDER, junkLeft: junkLeft, hasBoombox: hasBoombox, TOY: TOY, SHOPPERS: SHOPPERS, WANTS: WANTS, TASTES: TASTES, KINDS: KINDS, friendsToday: friendsToday, friendsDue: friendsDue, STALL: STALL, toySpec: toySpec, toyValue: toyValue, toyCost: toyCost, shoppersToday: shoppersToday, toyFit: toyFit
  };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.LivingPond = api;
})(this);
