// Year One model tests. Run: node tests/year-one.test.js
'use strict';
var assert = require('assert');
var M = require('../model.js');
var passed = 0;
// friends only come between 9 AM and sunset; tests that don't set a time ask at mid-morning
var act0 = M.act; M.act = function (s, name) { if (name === 'friendHelp' && (s.time || 0) < M.FRIENDS_FROM) s.time = 0.3; return act0.apply(M, arguments); };
// mornings start in the house; most tests play many days at the pond, so they walk there first thing
var nextDay0 = M.nextDay; M.nextDay = function (s) { var r = nextDay0.apply(M, arguments); s.place = 'pond'; return r; };
function test(name, fn) { fn(); passed++; console.log('ok - ' + name); }
function at(day, place) { var s = M.demo(); s.day = day; if (place) s.place = place; if (place === "market") s.time = 0.2; return s; }   // 9:48 AM at the market: it opens at 9

test('calendar: seasons, day of year and year rollover', function () {
  assert.strictEqual(M.season(at(1)).id, 'spring');
  assert.strictEqual(M.season(at(91)).id, 'spring');
  assert.strictEqual(M.season(at(92)).id, 'summer');
  assert.strictEqual(M.season(at(184)).id, 'fall');
  assert.strictEqual(M.season(at(275)).id, 'winter');
  assert.strictEqual(M.season(at(365)).id, 'winter');
  assert.strictEqual(M.season(at(366)).id, 'spring');
  assert.strictEqual(M.dayOfYear(at(366)), 1);
  assert.strictEqual(M.year(at(365)), 1);
  assert.strictEqual(M.year(at(366)), 2);
});

test('a new season is announced when the day turns', function () {
  var s = at(91), r = M.nextDay(s);
  assert.ok(r.news.some(function (n) { return /Summer begins/.test(n); }));
  assert.ok(/Summer begins/.test(s.journal[0].text));
});

test('market and house stay closed until the pond is alive', function () {
  var s = M.newState(); s.inv.eggs = 3;
  assert.strictEqual(M.act(s, 'sellGood', 'eggs', 1).ok, false);
  assert.strictEqual(M.act(s, 'buyUpgrade', 'cart').ok, false);
  assert.strictEqual(M.act(s, 'buyDecor', 'rug').ok, false);
});

test('market stall pays more than the gate, and the price drops as you sell', function () {
  var s = at(22, 'market');
  var p0 = M.price(s, 'eggs');
  assert.ok(p0 > M.BALANCE.sell.eggs, 'stall beats the gate');
  var coins = s.coins, r = M.act(s, 'sellGood', 'eggs', 'all');
  assert.ok(r.ok, r.msg);
  assert.strictEqual(s.inv.eggs, 0);
  assert.ok(s.coins - coins < p0 * 8, 'selling 8 at once earns less than 8 at full price');
  assert.ok(M.price(s, 'eggs') < p0);
  M.nextDay(s);
  assert.strictEqual(M.price(s, 'eggs') >= p0 - 1, true, 'price recovers overnight');
});

test('market day pays a little more', function () {
  var s = at(28); // day of year 28 is a market day
  assert.ok(M.marketDay(s));
  var t = at(27);
  assert.strictEqual(M.price(s, 'leaves'), M.price(t, 'leaves') + 1);
});

test('each upgrade is bought once and does its chore overnight', function () {
  var s = at(22, 'market'); s.coins = 999;
  M.UPGRADE_ORDER.forEach(function (k) { assert.ok(M.act(s, 'buyUpgrade', k).ok); });
  assert.strictEqual(M.act(s, 'buyUpgrade', 'cart').ok, false, 'no buying twice');
  s.pond.water = 50; s.pond.sediment = 40; s.ducks.nest = 3; s.inv.grass = 0; s.inv.eggs = 0;
  var mud = s.inv.mud;
  M.nextDay(s);
  assert.ok(/grass cart/.test(s.journal[0].text));
  assert.ok(/solar aerator/.test(s.journal[0].text));
  assert.ok(/rain barrel/.test(s.journal[0].text));
  assert.ok(/mud pump/.test(s.journal[0].text));
  assert.ok(/roll-away nest/.test(s.journal[0].text));
  assert.ok(s.inv.eggs >= 3, 'eggs collected');
  assert.ok(s.inv.mud > mud, 'mud recovered');
});

test('without upgrades the chores are not done', function () {
  var s = at(22); s.pond.water = 50; s.ducks.nest = 3; s.inv.eggs = 0;
  M.nextDay(s);
  assert.ok(!/Upgrades:/.test(s.journal[0].text));
  assert.strictEqual(s.inv.eggs, 0);
});

test('decorating raises cozy; storing lowers it', function () {
  var s = at(22, 'market'), c0 = M.cozy(s);
  assert.ok(M.act(s, 'buyDecor', 'rug').ok);
  assert.ok(M.act(s, 'travel', 'home').ok);
  assert.ok(M.cozy(s) > c0);
  assert.ok(M.act(s, 'placeDecor', 'rug', false).ok);
  assert.strictEqual(M.cozy(s), c0);
  assert.strictEqual(M.act(s, 'placeDecor', 'chair', true).ok, false, 'must own it first');
});

test('seasonal repair arrives on its day, costs cozy, and can be fixed', function () {
  var s = at(44); s.coins = 100; s.inv.materials = 5;
  assert.strictEqual(M.openRepairs(s).length, 0);
  var c0 = M.cozy(s), r = M.nextDay(s);
  assert.ok(r.news.some(function (n) { return /Leaky roof/.test(n); }));
  assert.strictEqual(M.openRepairs(s).length, 1);
  assert.ok(M.cozy(s) < c0);
  assert.strictEqual(M.act(s, 'fixRepair', 'roof').ok, false, 'must be home to fix it');
  assert.ok(M.act(s, 'travel', 'home').ok);
  assert.ok(M.act(s, 'fixRepair', 'roof').ok);
  assert.strictEqual(M.openRepairs(s).length, 0);
  assert.strictEqual(s.inv.materials, 2);
  s.day = 46; assert.strictEqual(M.openRepairs(s).length, 0, 'stays fixed this year');
  s.day = 365 + 46; assert.strictEqual(M.openRepairs(s).length, 1, 'comes back next year');
});

test('repair needs materials', function () {
  var s = at(45); s.inv.materials = 0;
  assert.strictEqual(M.act(s, 'fixRepair', 'roof').ok, false);
});

test('schema 2 saves load and get the new parts', function () {
  var old = JSON.parse(JSON.stringify(M.demo()));
  old.schema = 2; delete old.market; delete old.upgrades; delete old.house;
  var v = M.validate(old);
  assert.ok(v.ok, v.msg);
  assert.deepStrictEqual(v.state.upgrades, {});
  assert.deepStrictEqual(v.state.house.owned, {});
});

test('schema 3 save round-trips upgrades and house', function () {
  var s = at(50, 'market'); s.coins = 999; s.inv.materials = 9;
  M.act(s, 'buyUpgrade', 'nest'); M.act(s, 'buyDecor', 'lamp'); M.act(s, 'travel', 'home'); M.act(s, 'fixRepair', 'roof');
  var v = M.validate(JSON.parse(JSON.stringify(s)));
  assert.ok(v.ok, v.msg);
  assert.ok(v.state.upgrades.nest);
  assert.ok(v.state.house.placed.lamp);
  assert.ok(v.state.house.fixed['roof-1']);
});

test('a cared-for farm with upgrades survives a whole year', function () {
  var s = M.demo(); s.coins = 999; s.place = 'market'; s.time = 0.2;
  M.UPGRADE_ORDER.forEach(function (k) { M.act(s, 'buyUpgrade', k); });
  M.act(s, 'travel', 'pond');
  for (var i = 0; i < 365; i++) {
    if (s.inv.pellets < 10) { s.coins += 10; M.act(s, 'buyPellets'); }
    M.nextDay(s);
  }
  assert.strictEqual(M.year(s), 2);
  assert.ok(M.totalFish(s) > 0, 'fish still alive');
  assert.ok(s.pond.welfare > 40, 'welfare ' + s.pond.welfare);
});

test('map: travel between places, and jobs only work where Kreos is', function () {
  var s = at(22); s.time = 0.2;
  assert.strictEqual(s.place, 'pond');
  assert.strictEqual(M.act(s, 'sellGood', 'eggs', 1).ok, false, 'not at the market');
  assert.ok(M.act(s, 'travel', 'market').ok);
  assert.strictEqual(M.act(s, 'travel', 'market').ok, false, 'already there');
  assert.ok(M.act(s, 'sellGood', 'eggs', 1).ok);
  var r = M.act(s, 'topUp');
  assert.strictEqual(r.ok, false); assert.ok(/at the market/.test(r.msg));
  assert.ok(M.act(s, 'setFeed', 'common', false).ok, 'feeding settings work anywhere');
  nextDay0(s);
  assert.strictEqual(s.place, 'home', 'mornings start in the house');
  var n = M.newState(); nextDay0(n); assert.strictEqual(n.place, 'pond', 'until the house opens, mornings start at the pond');
  var g = at(40, 'garage'); nextDay0(g); assert.strictEqual(g.place, 'home');
});

test('the house opens the morning after the first fish settle in, long before the town (1.89.1)', function () {
  var s = M.newState(); s.flags.inletClear = s.flags.bankRepaired = s.flags.filled = s.flags.full = true; s.flags.filledDay = 1; s.pond = { water: 90, oxygen: 70, phyto: 40, zoo: 35, sediment: 10, welfare: 80 };
  assert.strictEqual(M.homeOpen(s), false); assert.ok(M.act(s, 'stock', 'common').ok);
  assert.strictEqual(M.act(s, 'travel', 'home').ok, false, 'not before the fish have settled');
  nextDay0(s); assert.ok(s.milestones.residents); assert.ok(M.homeOpen(s)); assert.strictEqual(M.townOpen(s), false);
  assert.strictEqual(s.place, 'home', 'he wakes up in his own bed');
  assert.strictEqual(M.validate(JSON.parse(JSON.stringify(s))).state.place, 'home', 'and a save keeps him there');
  s.time = 0.3; ['market', 'garage', 'shops'].forEach(function (p) { assert.strictEqual(M.act(s, 'travel', p).ok, false, p); });
  assert.ok(M.act(s, 'travel', 'pond').ok); assert.ok(M.act(s, 'travel', 'home').ok);
  assert.strictEqual(M.openRepairs(s).length, 0, 'no repairs before he can buy materials');
});

test('a bad day at the pond does not count, but the healthy days so far are kept (1.89.1)', function () {
  var s = at(20); delete s.milestones.living; s.streak = 3;
  s.pond.oxygen = 5; s.pond.welfare = 20; s.pond.sediment = 95; nextDay0(s);
  assert.strictEqual(s.streak, 3); assert.strictEqual(M.townOpen(s), false);
  s.ducks.built = false; nextDay0(s); assert.strictEqual(s.streak, 3, 'not even when something is missing');
  s = at(20); delete s.milestones.living; s.streak = 4; nextDay0(s); assert.ok(M.townOpen(s), 'the fifth healthy day opens the town');
  assert.ok(M.livingSteps(s).every(function (q) { return q.done; }));
  var L = M.livingSteps(M.newState()); assert.strictEqual(L.length, 6); assert.ok(L.every(function (q) { return !q.done; }));
});

test('map: town places stay closed before the pond is alive', function () {
  var s = M.newState();
  assert.strictEqual(M.act(s, 'travel', 'market').ok, false);
  assert.strictEqual(M.act(s, 'travel', 'home').ok, false);
});

test('place survives a save, but not for a farm where town is closed', function () {
  var s = at(22, 'home');
  assert.strictEqual(M.validate(JSON.parse(JSON.stringify(s))).state.place, 'home');
  var t = M.newState(); t.place = 'market';
  assert.strictEqual(M.validate(JSON.parse(JSON.stringify(t))).state.place, 'pond');
});

test('debug jump goes to the first morning of a season in the current year', function () {
  var s = at(30);
  assert.ok(M.jumpToSeason(s, 'Summer').ok);
  assert.strictEqual(M.dayOfYear(s), 92); assert.strictEqual(M.season(s).id, 'summer'); assert.strictEqual(s.time, 4 / 24);
  assert.ok(M.jumpToSeason(s, 'autumn').ok); assert.strictEqual(M.season(s).id, 'fall');
  var y2 = at(400); M.jumpToSeason(y2, 'winter'); assert.strictEqual(M.year(y2), 2); assert.strictEqual(M.dayOfYear(y2), 275);
  M.jumpToSeason(y2, 'spring'); assert.strictEqual(y2.day, 366);
  var before = s.day; assert.strictEqual(M.jumpToSeason(s, 'monsoon').ok, false); assert.strictEqual(s.day, before);
});

// ---- seasons change the pond (design section 2) ----
function dayWith(seasonId, weatherId) {   // first day in year 1 of that season with (or without) that weather
  for (var d = 1; d <= 365; d++) { var s = at(d); if (M.season(s).id !== seasonId) continue; var w = M.weather(s); if (weatherId ? w && w.id === weatherId : !w) return d; }
  throw new Error('no ' + seasonId + ' day with ' + weatherId);
}
function after(day, setup) { var s = at(day); s.ducks.access = false; if (setup) setup(s); M.nextDay(s); return s; }

test('spring keeps the old rules, so restoring the pond keeps its pace', function () {
  var sp = M.BALANCE.seasons.spring;
  assert.strictEqual(sp.evaporation, M.BALANCE.evaporation);
  assert.strictEqual(sp.growth, 1); assert.strictEqual(sp.food, 1);
  assert.strictEqual(sp.phyto + sp.zoo + sp.sediment + sp.oxygen, 0);
});

test('weather is picked from the day number: same day, same weather', function () {
  for (var d = 1; d <= 365; d += 17) assert.deepStrictEqual(M.weather(at(d)), M.weather(at(d)));
  ['rain', 'hot', 'leaves', 'ice'].forEach(function (id) {
    var n = 0; for (var d = 1; d <= 365; d++) { var w = M.weather(at(d)); if (w && w.id === id) n++; }
    assert.ok(n > 5, id + ' happens some days (' + n + ')');
  });
});

test('summer: a hot day evaporates more water and holds less oxygen', function () {
  var calm = after(dayWith('summer', null)), hot = after(dayWith('summer', 'hot'));
  var spring = after(dayWith('spring', null));
  assert.ok(hot.pond.water < calm.pond.water, 'hot ' + hot.pond.water + ' vs calm ' + calm.pond.water);
  assert.ok(calm.pond.water < spring.pond.water, 'summer evaporates more than spring');
  assert.ok(hot.pond.oxygen < calm.pond.oxygen);
  assert.ok(/Hot day/.test(hot.journal[0].text));
});

test('fall: leaves add sediment', function () {
  var spring = after(dayWith('spring', null)), fall = after(dayWith('fall', null)), windy = after(dayWith('fall', 'leaves'));
  assert.ok(fall.pond.sediment > spring.pond.sediment);
  assert.ok(windy.pond.sediment > fall.pond.sediment);
});

test('winter: fish grow slower and eat half as much', function () {
  var w = at(dayWith('winter', null)), sp = at(dayWith('spring', null));
  assert.ok(M.pelletNeed(w) < M.pelletNeed(sp)); assert.ok(M.grassNeed(w) < M.grassNeed(sp));
  var a = after(dayWith('winter', null)), b = after(dayWith('spring', null));
  assert.ok(a.fish.common.mat - 70 < b.fish.common.mat - 70, 'winter growth is slower');
});

test('winter ice cuts oxygen unless the aerator keeps a hole open', function () {
  var d = 275; while (!(M.iceCover(at(d)) >= 0.95 && M.weather(at(d)) && M.weather(at(d)).id === 'ice')) d++;
  var shut = after(d), open = after(d, function (s) { s.today.aerated = true; });
  assert.ok(open.pond.oxygen - shut.pond.oxygen > 8, 'aerating on a frozen day matters: ' + (open.pond.oxygen - shut.pond.oxygen));
  assert.ok(/cut off fresh air/.test(shut.journal[0].text), shut.journal[0].text);
  assert.ok(/kept a hole open/.test(open.journal[0].text));
});

test('ice follows the temperature: freezes over a stretch, holds through midwinter, thaws in a range', function () {
  var ice = function (d) { return M.iceCover(at(d)); };
  var first = 275; while (ice(first) === 0 && first < 330) first++;
  assert.ok(ice(first) < 0.3, 'it starts as a rim: ' + ice(first));
  var full = first; while (ice(full) < 0.95 && full < 340) full++;
  assert.ok(full - first >= 7, 'freezing over takes a stretch of cold days (' + (full - first) + ')');
  var mid = 0; for (var m = 300; m <= 345; m++) if (ice(m) >= 0.9) mid++;
  assert.ok(mid >= 40, 'midwinter stays frozen (' + mid + ' of 46 days)');
  var flips = 0, last = 0; for (var k = 275; k <= 365; k++) { var dlt = ice(k) - ice(k - 1); if (dlt && last && (dlt > 0) !== (last > 0)) flips++; if (dlt) last = dlt; }
  assert.ok(flips <= 10, 'no daily flip-flopping (' + flips + ' changes of direction)');
  assert.strictEqual(ice(200), 0); assert.strictEqual(ice(5), 0, 'no ice in year 1 spring');
  var gone = 0; for (var g = 365 + 1; g <= 365 + 40; g++) if (ice(g) === 0) { gone = g - 365; break; }
  assert.ok(gone > 0 && gone <= 30, 'thawed in early spring (day ' + gone + ')');
});

test('midwinter air gets well below freezing, and the water stays just above it', function () {
  var coldest = 99; for (var d = 290; d <= 350; d++) coldest = Math.min(coldest, M.airTemp(d));
  assert.ok(coldest < 15, 'cold snaps reach the low teens or below: ' + coldest.toFixed(1));
  var hottest = 0; for (var h = 100; h <= 160; h++) hottest = Math.max(hottest, M.airTemp(h)); assert.ok(hottest > 84, 'summer heat: ' + hottest.toFixed(1));
  var w = M.waterTemp(at(305)); assert.ok(w.underIce && w.f === 39 && w.air < w.f, 'under the ice the deep water sits at 39°F: ' + JSON.stringify(w));
  var open = M.waterTemp(at(276)); assert.ok(!open.underIce && open.f >= 32 && open.f <= 36, JSON.stringify(open));
});

test('a midwinter thaw softens the snow, and spring melt takes more than a few days', function () {
  var thaw = false; for (var d = 310; d <= 355; d++) if (M.airTemp(d) > 40) thaw = true;
  assert.ok(thaw, 'there is at least one mild spell in midwinter');
  var s = at(300), before = M.snowDepth(s), drop = false; for (var e = 300; e <= 352; e++) { s.day = e; var x = M.snowDepth(s); if (x < before - 2) drop = true; before = x; }
  assert.ok(drop, 'snow sinks during a thaw');
  var melting = 0; for (var g = 350; g <= 400; g++) { s.day = g; if (M.snowDepth(s) > 0.5 || M.iceCover(s) > 0) melting = g; }
  assert.ok(melting >= 368, 'ice or snow hangs on into early spring: last day ' + melting);
});

test('the pond report explains the season and the weather', function () {
  var hot = at(dayWith('summer', 'hot')); assert.ok(/Hot day/.test(M.report(hot).text));
  var ice = at(dayWith('winter', 'ice')); assert.ok(/more ice will form/.test(M.report(ice).text));
  var calm = at(dayWith('winter', null)); assert.ok(/Winter: common carp and grass carp stop eating/.test(M.report(calm).text), M.report(calm).text);
});

test('a careful player keeps the pond healthy all year without upgrades', function () {
  var s = M.demo(), low = { oxygen: 100, welfare: 100 };
  for (var i = 0; i < 365; i++) {
    if (s.inv.pellets < 10) s.inv.pellets += 12;
    if (s.pond.water < 75) M.act(s, 'topUp');
    M.act(s, 'aerate'); M.act(s, 'recoverMud'); M.act(s, 'gatherGrass'); M.act(s, 'collectEggs');
    if (s.dead.length) M.act(s, 'netDead');
    M.nextDay(s);
    low.oxygen = Math.min(low.oxygen, s.pond.oxygen); low.welfare = Math.min(low.welfare, s.pond.welfare);
  }
  assert.strictEqual(M.year(s), 2);
  assert.strictEqual(M.totalFish(s), 16, 'no fish lost');
  assert.ok(low.oxygen >= 45 && low.welfare >= 65, 'lowest oxygen ' + low.oxygen.toFixed(1) + ', welfare ' + low.welfare.toFixed(1));
});

test('water temperature follows the year and the weather', function () {
  var t = function (d) { return M.waterTemp(at(d)).f; };
  var calm = function (se) { return t(dayWith(se, null)); };
  assert.ok(t(dayWith('summer', null)) > t(1), 'summer is warmer than early spring');
  for (var d = 1; d <= 365; d++) { var x = M.waterTemp(at(d)); assert.ok(x.f >= 30 && x.f <= 90, 'day ' + d + ': ' + x.f); }
  var hot = dayWith('summer', 'hot'); var s = at(hot); assert.strictEqual(M.weather(s).id, 'hot');
  assert.strictEqual(M.waterTemp(at(dayWith('winter', 'ice'))).label, 'Icy edges', 'the first freezing night');
  var fd = 275; while (M.iceCover(at(fd)) < 0.95) fd++;
  assert.strictEqual(M.waterTemp(at(fd)).label, 'Iced over'); assert.strictEqual(M.waterTemp(at(fd)).f, 39, 'the deep water under the ice');
  assert.ok(calm('winter') < calm('fall') && calm('spring') < calm('summer'));
});

// ---- market stall: mulberries and grown fish (design section 4) ----
test('mulberries ripen on grown trees in berry season, and can be picked', function () {
  var s = at(120); s.trees[0].fruit = 0;
  M.nextDay(s); assert.ok(s.trees[0].fruit > 0 && s.trees[0].fruit < 100, 'ripening ' + s.trees[0].fruit);
  assert.strictEqual(M.act(s, 'pickBerries', 0).ok, false, 'not ripe yet');
  s.trees[0].fruit = 100; var r = M.act(s, 'pickBerries', 0); assert.ok(r.ok, r.msg);
  assert.strictEqual(s.inv.berries, M.BERRY.cups);
  assert.strictEqual(M.act(s, 'pickBerries', 1).ok, false, 'a young tree has no fruit');
  var w = at(300); w.trees[0].fruit = 100; M.nextDay(w); assert.strictEqual(w.trees[0].fruit, 0, 'fruit falls after the season');
  assert.ok(/July and August/.test(M.act(w, 'pickBerries', 0).msg));
});

test('the stall sells mulberries and grown fish pairs; fish prices drop faster', function () {
  var s = at(120, 'market'); s.inv.berries = 6;
  var c0 = s.coins; assert.ok(M.act(s, 'sellGood', 'berries', 'all').ok); assert.ok(s.coins > c0); assert.strictEqual(s.inv.berries, 0);
  var f = s.fish.common; f.each = [100, 100, 100, 100]; f.n = 4;
  assert.strictEqual(M.stock(s, 'common'), 2);
  var p1 = M.price(s, 'common'); assert.ok(p1 > M.SPECIES.common.price * 2, 'stall beats the gate');
  c0 = s.coins; assert.ok(M.act(s, 'sellGood', 'common', 1).ok);
  assert.strictEqual(s.coins - c0, p1); assert.strictEqual(f.n, 2);
  assert.strictEqual(M.price(s, 'common'), p1 - M.GOODS.common.drop, 'one pair sold lowers the price');
  f.each = [80, 60]; assert.strictEqual(M.act(s, 'sellGood', 'common', 1).ok, false, 'pairs must be fully grown');
});

test('the journal records what sold at the market', function () {
  var s = at(70, 'market'); s.inv.eggs = 3;
  M.act(s, 'sellGood', 'eggs', 'all'); M.nextDay(s);
  assert.ok(/Market sales today: 3 eggs, for \d+ coins/.test(s.journal[0].text), s.journal[0].text);
});

test('older saves without fruit or mulberries still load', function () {
  var old = JSON.parse(JSON.stringify(M.demo())); delete old.inv.berries; old.trees.forEach(function (t) { delete t.fruit; });
  var v = M.validate(old); assert.ok(v.ok, v.msg); assert.strictEqual(v.state.inv.berries, 0); assert.strictEqual(v.state.trees[0].fruit, 0);
});

// ---- the seasonal look (design sections 30 to 32) ----
test('the look blends between seasons over about ten days', function () {
  var w = function (d) { return M.seasonLook(at(d)).w; };
  assert.strictEqual(w(140).summer, 1, 'mid-summer is all summer');
  var edge = w(91); assert.ok(edge.spring > 0.4 && edge.summer > 0.4, 'the last day of spring is half summer');
  var a = w(80).summer, b = w(88).summer, c = w(100).summer, e = w(110).summer;
  assert.ok(a < b && b < c && c < e, 'summer comes in step by step');
  [1, 50, 91, 92, 200, 300, 365].forEach(function (d) { var x = w(d); assert.ok(Math.abs(x.spring + x.summer + x.fall + x.winter - 1) < 1e-9, 'weights add to 1 on day ' + d); });
  var y1 = w(3); assert.strictEqual(y1.winter, 0, 'year 1 starts in plain spring');
  var y2 = M.seasonLook(at(365 + 3)).w; assert.ok(y2.winter > 0, 'year 2 spring starts with a bit of winter');
});

test('snow falls on snowy winter days, piles up, and melts in spring', function () {
  var snow = function (d) { return M.seasonLook(at(d)).snow; };
  var snowy = []; for (var d = 275; d <= 365; d++) { var w = M.weather(at(d)); if (w && w.id === 'snow') snowy.push(d); }
  assert.ok(snowy.length > 10, 'snow days in winter: ' + snowy.length);
  assert.strictEqual(snow(250), 0, 'no snow before winter'); assert.strictEqual(snow(5), 0, 'no snow at the start of year 1');
  var sd = snowy[2]; assert.ok(snow(sd + 1) > snow(sd - 1) || snow(sd) > snow(sd - 1), 'a snowfall adds to the cover');
  var peak = 0; for (var e = 275; e <= 365; e++) peak = Math.max(peak, snow(e)); assert.ok(peak > 0.6, 'deep snow by midwinter: ' + peak);
  assert.ok(snow(355) > 0.3, 'still snowy in late winter'); assert.strictEqual(snow(365 + 20), 0, 'melted by day 20 of spring');
});

test('trees turn colour, drop their leaves and bud again', function () {
  var L = function (d) { return M.seasonLook(at(d)); };
  assert.strictEqual(L(150).leafTurn, 0); assert.strictEqual(L(150).leafCover, 1);
  assert.ok(L(215).leafTurn > 0 && L(215).leafTurn < 1, 'turning in fall');
  assert.ok(L(260).leafCover > 0 && L(260).leafCover < 1, 'dropping leaves');
  assert.strictEqual(L(300).leafCover, 0, 'bare in winter');
  assert.strictEqual(L(272).leafCover, 0, 'bare before winter starts on day 275');
  assert.strictEqual(L(186).leafCover, 1, 'still leafy at the start of fall');
  assert.strictEqual(L(10).leafCover, 1, 'year 1 trees start leafy');
  assert.ok(L(365 + 30).leafCover > 0 && L(365 + 30).leafCover < 1, 'year 2: budding');
  assert.ok(L(240).fallen > 0.5 && L(240).floating > 0, 'leaves on the ground and the water');
  assert.strictEqual(L(150).fallen, 0);
});

// ---- care changes with the season (design section 33) ----
test('summer: daily topping up and aerating carry a full pond through the hot days', function () {
  var s = at(92), low = 99, fish = M.totalFish(s);
  for (var d = 0; d < 92; d++) { s.inv.pellets = s.inv.grass = 20; s.time = 0.3; M.act(s, 'topUp'); M.act(s, 'aerate'); if (d % 3 === 0) M.act(s, 'recoverMud'); M.nextDay(s); low = Math.min(low, s.pond.oxygen); }
  assert.ok(low >= 55, 'lowest oxygen ' + low); assert.strictEqual(M.totalFish(s), fish);
  assert.strictEqual(M.act(at(dayWith('summer', 'hot')), 'shade').ok, false, 'shading was removed');
});

test('fall: skimming leaves keeps them out of the sediment and makes mud', function () {
  var d = dayWith('fall', 'leaves'); if (M.dayOfYear(at(d)) < 200) d = 241;
  var plain = after(d), skim = after(d, function (s) { var m = s.inv.mud; assert.ok(M.act(s, 'skimLeaves').ok); assert.strictEqual(s.inv.mud, m + 1); });
  assert.ok(skim.pond.sediment < plain.pond.sediment);
  assert.strictEqual(M.act(at(186), 'skimLeaves').ok, false, 'no leaves yet early in fall');
});

test('winter: topping up and recovering mud rest; clearing snow off the ice helps', function () {
  var s = at(dayWith('winter', null));
  assert.ok(/frozen/.test(M.act(s, 'topUp').msg)); assert.ok(/too cold/.test(M.act(s, 'recoverMud').msg));
  var bare = 275; while (bare < 366 && (M.iceCover(at(bare)) > 0 || (M.weather(at(bare)) && M.weather(at(bare)).id === 'snow'))) bare++;
  if (bare < 366) assert.strictEqual(M.act(at(bare), 'clearSnow').ok, false, 'nothing to clear with no ice or snow');
  assert.strictEqual(M.act(at(200), 'clearSnow').ok, false, 'not outside winter');
  var d = dayWith('winter', 'snow');
  var plain = after(d), clear = after(d, function (x) { assert.ok(M.act(x, 'clearSnow').ok); });
  assert.ok(clear.pond.oxygen > plain.pond.oxygen);
});

test('the rain barrel and mud pump rest in winter', function () {
  var s = at(dayWith('winter', null)); s.upgrades.barrel = 1; s.upgrades.pump = 1; s.pond.water = 50; s.pond.sediment = 60;
  M.nextDay(s); assert.ok(!/rain barrel|mud pump/.test(s.journal[0].text), s.journal[0].text);
});

test('debug jump to a day of the year', function () {
  var s = at(30);
  assert.ok(M.debugJump(s, '235').ok); assert.strictEqual(M.dayOfYear(s), 235); assert.strictEqual(s.time, 4 / 24);
  assert.ok(M.debugJump(s, 'Day 12').ok); assert.strictEqual(M.dayOfYear(s), 12);
  assert.ok(M.debugJump(s, 'winter').ok); assert.strictEqual(M.dayOfYear(s), 275);
  var y2 = at(400); M.debugJump(y2, '100'); assert.strictEqual(y2.day, 365 + 100);
  var before = s.day; assert.strictEqual(M.debugJump(s, '0').ok, false); assert.strictEqual(M.debugJump(s, '366').ok, false); assert.strictEqual(s.day, before);
});

test('the winter talk is remembered in the save', function () {
  var s = at(280); assert.strictEqual(s.winterTalkSeen, false);
  s.winterTalkSeen = true; var v = M.validate(JSON.parse(JSON.stringify(s))); assert.ok(v.ok); assert.strictEqual(v.state.winterTalkSeen, true);
  var old = JSON.parse(JSON.stringify(at(280))); delete old.winterTalkSeen; assert.strictEqual(M.validate(old).state.winterTalkSeen, false);
});

// ---- ducks in winter (design section 35) ----
test('ducks stay off a mostly frozen pond', function () {
  var d = 275; while (M.iceCover(at(d)) < 0.6) d++;
  var s = at(d); s.ducks.access = true; var before = s.pond.phyto;
  assert.ok(M.ducksOffIce(s));
  M.nextDay(s); assert.ok(/ducks stayed on the bank/.test(s.journal[0].text));
  assert.strictEqual(M.ducksOffIce(at(150)), false);
});

test('in winter ducks lay every other night and eat more', function () {
  var w = at(dayWith('winter', null)); assert.strictEqual(M.duckFeed(w), 2); assert.strictEqual(M.duckFeed(at(150)), 1);
  var laid = 0; var s = at(300); s.ducks.nest = 0; s.inv.pellets = 99;
  for (var i = 0; i < 6; i++) { M.nextDay(s); laid += s.ducks.nest; s.ducks.nest = 0; }
  assert.strictEqual(laid, 3, 'three eggs in six winter nights');
  var p = at(150); p.ducks.nest = 0; p.inv.pellets = 99; M.nextDay(p); assert.strictEqual(p.ducks.nest, 2, 'two a night in summer');
});

test('no grass gathering or leaf picking in winter; visitors ask for what the season has', function () {
  var w = at(dayWith('winter', null)), f = at(150);
  assert.ok(/dormant/.test(M.act(w, 'gatherGrass').msg)); assert.ok(M.act(f, 'gatherGrass').ok);
  w.friends.oulik = true; var g1 = w.inv.grass; assert.ok(M.act(w, 'friendHelp', 'oulik').ok); assert.strictEqual(w.inv.grass, g1, 'no grass in winter: straw instead'); assert.strictEqual(w.today.straw, true);
  assert.ok(/dropped its leaves/.test(M.act(w, 'harvestTree', 0).msg));
  w.upgrades.cart = 1; var g0 = w.inv.grass; w.today.feedGrass = false; M.nextDay(w); assert.ok(w.inv.grass <= g0, 'the grass cart rests');
  assert.strictEqual(M.grassNeed(at(300)), 0, 'grass carp rest in winter'); assert.ok(M.grassNeed(at(150)) > 0);
  for (var d = 275; d <= 365; d++) { var x = at(d); x.time = 0.5; var v = M.visitor(x); if (v) assert.ok(v.kind !== 'grass' && v.kind !== 'leaves', 'day ' + d + ' asks for ' + v.kind); }
});

test('winter: common and grass carp stop eating, use no feed, and lose nothing', function () {
  var s = at(300); s.inv.grass = 9; s.inv.pellets = 50; s.fish.common.n = 2; s.fish.common.each = [40, 40]; s.fish.common.mat = 40; var g0 = s.fish.grass.mat, ducks = s.ducks.built ? M.duckFeed(s) : 0;
  assert.strictEqual(M.pelletNeed(s), 0); assert.ok(M.carpRest(s)); M.nextDay(s); assert.strictEqual(s.inv.grass, 9); assert.strictEqual(s.inv.pellets, 50 - ducks, 'only the ducks eat'); assert.strictEqual(s.fish.common.mat, 40, 'no growth while resting'); assert.strictEqual(s.fish.grass.mat, g0);
  assert.ok(isFinite(s.pond.oxygen) && isFinite(s.fish.grass.mat)); assert.ok(!M.carpRest(at(150))); assert.ok(!/Store about|stored grass/.test(M.report(at(250)).text));
});

// ---- friends follow the seasons (design section 36) ----
test('visitors ask for what the season has, and eggs pay more in winter', function () {
  var kinds = function (d) { return M.requestKinds(at(d)); };
  assert.ok(kinds(40).indexOf('grass') >= 0 && kinds(40).indexOf('leaves') < 0, 'spring: grass, no leaves');
  assert.ok(kinds(140).indexOf('berries') >= 0, 'summer: mulberries from a grown tree');
  assert.ok(kinds(200).indexOf('leaves') >= 0, 'early fall: leaves'); assert.ok(kinds(265).indexOf('leaves') < 0, 'late fall: trees bare');
  assert.deepStrictEqual(kinds(320).sort(), ['eggs', 'pellets'], 'winter: pellets and eggs');
  var egg = null; for (var d = 300; d < 365 && !egg; d++) { var x = at(d); x.time = 0.5; var vv = M.visitor(x); if (vv && vv.kind === 'eggs') egg = vv; }
  assert.ok(egg && egg.req.reward / egg.req.qty > 9 / 2, 'winter eggs pay more per egg');
  var sx = at(140); sx.time = 0.5; var vs = M.visitor(sx); assert.ok(typeof vs.greet === 'string' && vs.greet.length > 5);
});

test('friends help in seasonal ways', function () {
  // a day near d when the friend being asked is not today's visitor (visitors can't help as friends that day)
  function friendly(d, id) { var s = at(d); while (id && M.visitorOfDay(s) && M.visitorOfDay(s).id === id) s = at(++d); ['oulik', 'slim', 'efikas', 'kwaai'].forEach(function (k) { s.friends[k] = true; }); return s; }
  var f = friendly(241, 'slim'), sed0 = 0, m0 = f.inv.mud; assert.ok(M.act(f, 'friendHelp', 'slim').ok); assert.ok(f.today.skimmed && f.inv.mud === m0 + 2, 'Slim rakes leaves in fall');
  var w = friendly(290, 'efikas'); assert.ok(M.act(w, 'friendHelp', 'efikas').ok); assert.ok(w.today.aerated, 'Efikas breaks the ice');
  var w2 = friendly(290, 'slim'); assert.ok(M.act(w2, 'friendHelp', 'slim').ok); assert.ok(w2.today.cleared, 'Slim sweeps the ice');
  var w3 = friendly(301, 'oulik'); w3.ducks.nest = 0; w3.inv.pellets = 99; assert.ok(M.act(w3, 'friendHelp', 'oulik').ok); M.nextDay(w3); assert.strictEqual(w3.ducks.nest, 1, 'straw: the ducks lay tonight');
  var sp = friendly(140, 'oulik'); var g = sp.inv.grass; assert.ok(M.act(sp, 'friendHelp', 'oulik').ok); assert.strictEqual(sp.inv.grass, g + 6, 'Oulik gathers grass in summer');
  assert.strictEqual(M.friendHelpFor(at(290), 'efikas').label, 'Break the ice'); assert.strictEqual(M.friendHelpFor(at(140), 'efikas').label, 'Stir the water');
});

test('season talks are remembered in the save', function () {
  var s = at(150); s.seasonTalks.summer = true; var v = M.validate(JSON.parse(JSON.stringify(s))); assert.strictEqual(v.state.seasonTalks.summer, true);
  var old = JSON.parse(JSON.stringify(at(300))); delete old.seasonTalks; old.winterTalkSeen = true; assert.strictEqual(M.validate(old).state.seasonTalks.winter, true);
});

test('the time the aerator started is kept, so the ice hole can open slowly', function () {
  var s = at(290); s.time = 0.4; assert.ok(M.act(s, 'aerate').ok); assert.strictEqual(s.today.aeratedAt, 0.4);
  var v = M.validate(JSON.parse(JSON.stringify(s))); assert.strictEqual(v.state.today.aeratedAt, 0.4); assert.strictEqual(v.state.today.aerated, true);
});

test('the frozen ground: no spreading mud or planting trees in winter', function () {
  var w = at(dayWith('winter', null)); w.inv.mud = 5; w.coins = 99; w.trees[2] = { planted: false, growth: 0, leaf: 0, fruit: 0, fert: false };
  assert.ok(/frozen/.test(M.act(w, 'fertilize', 0).msg)); assert.strictEqual(w.inv.mud, 5);
  assert.ok(/frozen/.test(M.act(w, 'plantTree', 2).msg));
  var sp = at(140); sp.inv.mud = 5; assert.ok(M.act(sp, 'fertilize', 0).ok, 'fine in summer');
});

test('today’s visitor cannot help as a friend at any time that day', function () {
  var s = at(140); ['oulik', 'slim', 'efikas', 'kwaai'].forEach(function (k) { s.friends[k] = true; });
  while (M.visitorOfDay(s).id === 'cogi') { s.day++; }
  var id = M.visitorOfDay(s).id;
  [0.1, 0.5, 0.95].forEach(function (tm) { s.time = tm; assert.ok(/today’s visitor/.test(M.act(s, 'friendHelp', id).msg), 'time ' + tm); });
  s.time = 0.5; var helped = M.visitor(s); if (helped) { s.inv[helped.req.inv] = 99; M.act(s, 'helpVisitor'); }
  assert.ok(/today’s visitor/.test(M.act(s, 'friendHelp', id).msg), 'even after the visit');
  var other = ['oulik', 'slim', 'efikas', 'kwaai'].filter(function (k) { return k !== id; })[0];
  assert.ok(M.act(s, 'friendHelp', other).ok, 'other friends still help');
});

test('snow piles up on every snowy day and only melts above freezing', function () {
  var depth = function (d) { return M.snowDepth(at(d)); };
  var checked = 0;
  for (var d = 276; d <= 365; d++) {
    var w = M.weather(at(d)), T = M.airTemp(d), a = depth(d - 1), b = depth(d);
    if (w && w.id === 'snow') { assert.ok(b > a, 'day ' + d + ': a snowy day adds snow'); checked++; }
    else if (T <= 32) assert.strictEqual(b, a, 'day ' + d + ': at or below freezing the snow stays');
    else assert.ok(b <= a, 'day ' + d + ': it only melts above freezing');
  }
  assert.ok(checked > 5);
});

test('winter advice never asks for frozen jobs (top up, recover or spread mud)', function () {
  var s = at(320); s.pond.oxygen = 30; assert.ok(!/recover mud|top up/i.test(M.report(s).text), M.report(s).text);
  s.pond.oxygen = 80; s.pond.sediment = 70; assert.ok(!/Recover mud for/.test(M.report(s).text) && /spring/.test(M.report(s).text), M.report(s).text);
  var o = at(320); o.milestones.wasted = false; o.milestones.living = false;
  var obj = M.objective(o); assert.ok(!/^Recover mud|^Spread the pond mud/.test(obj), obj);
});

test('a friend’s help message matches the season’s help', function () {
  var w = at(314); ['oulik', 'slim', 'efikas', 'kwaai'].forEach(function (k) { w.friends[k] = true; });
  var r = M.act(w, 'friendHelp', 'efikas'); assert.ok(r.ok && /hole in the ice/.test(r.msg), r.msg);
});

test('friends come by only between 9 AM and sunset, and sunset is earlier in winter', function () {
  var w = at(140); ['oulik', 'slim', 'efikas', 'kwaai'].forEach(function (k) { w.friends[k] = true; });
  var other = ['oulik', 'slim', 'efikas', 'kwaai'].filter(function (k) { var vd = M.visitorOfDay(w); return !vd || vd.id !== k; })[0];
  w.time = 0.1; assert.ok(/before 9 AM/.test(act0(w, 'friendHelp', other).msg));
  w.time = M.daylight(w).set + 0.01; assert.ok(/sun has set/.test(act0(w, 'friendHelp', other).msg));
  var sum = M.daylight(at(92)), win = M.daylight(at(275));
  assert.ok(sum.set > win.set + 0.1 && sum.rise < win.rise, 'longer days in summer');
  assert.ok(M.visitorLeaves(at(275)) < M.visitorLeaves(at(92)), 'winter visitors leave at sunset');
});

test('debug snow makes it snow today and the snow piles up', function () {
  var s = at(300), before = M.snowDepth(s);
  var r = M.debugJump(s, 'snow'); assert.ok(r.ok, r.msg);
  assert.strictEqual(M.weather(s).id, 'snow'); assert.ok(M.snowDepth(s) >= before + 3 - 1e-9);
});

test('winter neglect costs fish; clearing snow and aerating keeps them alive', function () {
  function run(care) {
    var s = at(276); s.inv.pellets = 400; s.inv.grass = 200; var lost = 0;
    for (var d = 0; d < 80; d++) { s.time = 0.3; if (care) { M.act(s, 'aerate'); if (M.iceCover(s) > 0 || M.snowCover(s) > 0) M.act(s, 'clearSnow'); if (s.dead.length) { M.act(s, 'netDead'); M.act(s, 'buryDead'); } }
      var n0 = 0, n1 = 0, k; for (k in s.fish) n0 += s.fish[k].n; M.nextDay(s); for (k in s.fish) n1 += s.fish[k].n; lost += n0 - n1; }
    return lost;
  }
  assert.ok(run(false) >= 3, 'an untended winter pond loses fish');
  assert.strictEqual(run(true), 0, 'a tended one loses none');
});

test('the first freeze kills the tender plants, and kale lives on until winter', function () {
  var s = M.demo(); s.grocery = { total: 300, tip: 90, open: 91 }; s.day = 200; var fd = M.frostDay(s); assert.ok(fd > 184 && fd < 275); assert.ok(M.airTemp(fd) <= 32 && M.airTemp(fd - 1) > 32);
  s.garden.veg = { beds: [{ k: 'tomatoes', g: 99, w: false, c: false }, { k: 'kale', g: 4, w: false, c: false }, null, null, null, null] };
  s.day = fd - 7; var warn = M.nextDay(s).news.join(' '); assert.ok(/first freeze is coming in 6 days, and it will kill the tomatoes/.test(warn), warn); assert.ok(s.garden.veg.beds[0], 'not yet');
  s.day = fd - 1; var cold = M.nextDay(s).news.join(' '); assert.ok(/killed the tender plants \(tomatoes\)/.test(cold), cold); assert.strictEqual(s.garden.veg.beds[0], null); assert.strictEqual(s.garden.veg.beds[1].k, 'kale');
  s.day = 274; M.nextDay(s); assert.strictEqual(s.garden.veg.beds[1], null, 'winter ends the garden');
  M.CROP_ORDER.forEach(function (k) { assert.ok(/\d/.test(M.CROPS[k].real), k + ' says how long the real one takes'); }); M.ORDER.forEach(function (k) { assert.ok(/year/.test(M.SPECIES[k].real)); });
});

test('the bike: Kreos rides to the cave, but walks when there is snow', function () {
  var go = function (d, bike) { var s = at(d); s.woods = { at: -1, seen: {}, found: 1, stick: 0, down: null }; s.cave.seed = 4242; s.wheels.bike = bike; s.place = 'home'; s.time = 0.3; var q = M.act(s, 'travel', 'cave'); assert.ok(q.ok, q.msg); return q; };
  var ride = go(100, 5), walk = go(100, 0); assert.strictEqual(ride.rode, true); assert.ok(/rode/.test(ride.msg)); assert.strictEqual(ride.steps * 2, walk.steps); assert.ok(!walk.rode);
  var d = 276; while (d < 366 && M.snowDepth(at(d)) < 1) d++; var snow = go(d, 5); assert.ok(!snow.rode && /walked/.test(snow.msg), snow.msg); assert.strictEqual(snow.steps, walk.steps); var w = at(d); w.wheels.bike = 5; assert.ok(!M.canRide(w)); assert.ok(/slippery/.test(M.roundWhy(w)));
});

test('winter visitors ask for one egg', function () {
  var s = at(276), found = false;
  for (var d = 276; d < 366; d++) { s.day = d; s.time = 0.45; s.today.helped = false; var v = M.visitor(s); if (v && v.kind === 'eggs') { found = true; assert.strictEqual(v.req.qty, 1); } }
  assert.ok(found);
});

test('the shops are open from 7 AM to 7 PM, whatever the season', function () {
  [170, 355].forEach(function (d) { var s = at(d); s.place = 'home'; s.coins = 200; s.time = 0.05; assert.ok(M.act(s, 'travel', 'shops').ok, 'he can go there any time'); s.time = 1.9 / 24; assert.ok(/7 in the morning/.test(M.act(s, 'buyGear', 'lantern').msg), 'but not in, before 7'); s.time = 2 / 24; assert.ok(M.shopsOpen(s) && !M.marketOpen(s), 'open at 7, before the market'); s.time = 14 / 24;
    assert.ok(/7 PM/.test(M.act(s, 'buyGear', 'lantern').msg)); s.grocery.tip = s.grocery.open = 1; assert.ok(/7 PM/.test(M.act(s, 'buySeeds', 'carrots', 1).msg)); assert.strictEqual(M.closeMarket(s), null); assert.strictEqual(s.place, 'shops', 'nobody sends him home'); s.time = 13.9 / 24; assert.ok(M.act(s, 'buyGear', 'lantern').ok); s.time = 0.9; assert.strictEqual(M.validate(JSON.parse(JSON.stringify(s))).state.place, 'shops'); });
  var e = at(170); e.time = 14.2 / 24; e.place = 'home'; e.day = 100; assert.ok(M.act(e, 'travel', 'market').ok, 'the market stays open later in summer'); e.place = 'home'; e.time = 15 / 24 - 5 / 1440; assert.ok(/shut before/.test(M.act(e, 'travel', 'market').msg), 'too far to make it');
});
test('the market opens at 9 AM and closes at sunset, by 8 PM at the latest', function () {
  var s = at(200); s.time = 0.3; var h = M.marketHours(s), set = M.daylight(s).set;
  assert.ok(Math.abs(h.close - set) < 1e-9);
  s.time = 0.1; assert.strictEqual(M.act(s, 'travel', 'market').ok, false, 'closed before 9 AM');
  s.time = 0.3; assert.strictEqual(M.act(s, 'travel', 'market').ok, true);
  s.time = h.close + 0.01; assert.strictEqual(M.act(s, 'sellGood', 'eggs', 1).ok, false, 'no selling after closing');
  assert.ok(M.closeMarket(s)); assert.strictEqual(s.place, 'home', 'Kreos walks home at closing');
  s.place = 'pond'; assert.strictEqual(M.act(s, 'travel', 'market').ok, false, 'closed at night');
  assert.strictEqual(M.marketHours(at(92)).close, 15 / 24, '8 PM in midsummer'); assert.strictEqual(M.walkMins('home', 'shops'), 15); assert.strictEqual(M.walkMins('shops', 'market'), 5); assert.strictEqual(M.walkMins('garage', 'home'), 0); assert.ok(M.walkMins('pond', 'market') > 10);
  assert.ok(M.marketHours(at(355)).close < M.marketHours(at(170)).close, 'closes earlier in winter');
});

test('pellet delivery is set up at the market and comes when pellets run low', function () {
  var s = at(40); s.time = 0.3;
  assert.strictEqual(M.act(s, 'setDelivery', 2).ok, false, 'only at the market');
  s.place = 'market'; assert.ok(M.act(s, 'setDelivery', 2).ok);
  var need = M.pelletsPerDay(s); assert.ok(need > 0);
  s.inv.pellets = need * 5; var c0 = s.coins; M.nextDay(s);
  assert.strictEqual(s.coins, c0, 'no delivery while there is plenty');
  s.inv.pellets = 0; s.coins = 100; M.nextDay(s);
  assert.ok(s.inv.pellets >= 12 - need, 'two packs arrived'); assert.strictEqual(s.coins, 90);
  s.inv.pellets = 0; s.coins = 3; M.nextDay(s);
  assert.strictEqual(s.coins, 3, 'no delivery without the coins');
  var back = M.validate(JSON.parse(JSON.stringify(s))).state; assert.strictEqual(back.delivery.packs, 2, 'the order is saved');
  s.place = 'market'; s.time = 0.3; assert.ok(M.act(s, 'setDelivery', 0).ok); M.nextDay(s); assert.strictEqual(s.coins, 3);
});

test('the skate leaderboard: where the last run came, who is just ahead, and the top score', function () {
  var s = M.demo(), R = s.city.run; assert.strictEqual(M.lastRun(s), null); M.debugJump(s, 'grocery'); assert.ok(M.debugJump(s, 'free skate').ok); s.time = 0.3; s.place = 'city';
  var go = function (m, st) { var r = M.act(s, 'freeSkate', m, st); assert.ok(r.ok, r.msg); return M.lastRun(s); }, L = go(200, 11); assert.deepStrictEqual([L.run.p, L.rank, L.next.id, L.next.p, L.top.id, L.top.p], [255, 5, 'stil', 300, 'oupa', 1500]);
  L = go(1500, 10); assert.deepStrictEqual([L.rank, L.next, L.top], [1, null, null]); L = go(20, 0); assert.deepStrictEqual([L.run.p, L.rank, L.next.id, L.top.p], [20, 9, 'cogi', 1550]);
  for (var i = 0; i < 12; i++) go(900, 0); L = go(10, 0); assert.ok(!R.board.some(function (q) { return q.k === L.run.k; })); assert.strictEqual(L.run.p, 10, 'kept, even when it is not one of his best'); assert.ok(M.act(s, 'skateName', 'ABC').ok);
  var b = M.lastRun(M.validate(JSON.parse(JSON.stringify(s))).state); assert.deepStrictEqual([b.run.p, b.run.n, b.next.id], [10, 'ABC', 'cogi']);
});
test('building materials at the hardware store: the same price, and in its account', function () {
  var s = at(50, 'shops'); s.time = 0.05; s.coins = 30; s.inv.materials = 0; assert.ok(!M.act(s, 'buyMaterials', 3).ok, 'before seven'); s.time = 0.3; assert.ok(M.shopsOpen(s)); var r = M.act(s, 'buyMaterials', 6); assert.ok(r.ok, r.msg); assert.strictEqual(s.inv.materials, 6); assert.strictEqual(s.coins, 30 - 6 * M.BALANCE.lumber.cost);
  assert.strictEqual(s.books.tx[s.books.tx.length - 1].w, 'hardware'); s.coins = 2; assert.ok(!M.act(s, 'buyMaterials', 1).ok); s.place = 'home'; s.coins = 30; assert.ok(!M.act(s, 'buyMaterials', 1).ok);
});
test('building materials can be bought at the market for repairs', function () {
  var s = at(50); s.time = 0.3; s.inv.materials = 0; s.coins = 30;
  var r = M.act(s, 'travel', 'home'); r = M.act(s, 'fixRepair', 'roof'); assert.strictEqual(r.ok, false); assert.ok(/market/.test(r.msg));
  assert.strictEqual(M.act(s, 'buyMaterials', 3).ok, false, 'only at the market');
  M.act(s, 'travel', 'market'); assert.ok(M.act(s, 'buyMaterials', 3).ok); assert.strictEqual(s.inv.materials, 3); assert.strictEqual(s.coins, 21);
  M.act(s, 'travel', 'home'); assert.ok(M.act(s, 'fixRepair', 'roof').ok);
});

test('mulberries ripen in July and August, keep 2 days, and are worth more than leaves', function () {
  assert.ok(!M.berrySeason(at(70)) && M.berrySeason(at(120)) && !M.berrySeason(at(170)), 'about July and August');
  assert.ok(M.price(at(120, 'market'), 'berries') > M.price(at(120, 'market'), 'leaves'), 'the fruit is the treat');
  var s = at(120); s.time = 0.3; s.inv.berries = 0; s.trees[0].fruit = 100; var mud = s.inv.mud;
  assert.ok(M.act(s, 'pickBerries', 0).ok); assert.strictEqual(s.inv.berries, 6);
  M.nextDay(s); assert.strictEqual(s.inv.berries, 6, 'fresh the next day');
  assert.strictEqual(M.berriesSpoilingTonight(s), 6, 'warned that they go soft tonight');
  M.nextDay(s); assert.strictEqual(s.inv.berries, 0, 'soft after 2 days'); assert.strictEqual(s.inv.mud, mud + 1, 'onto the compost');
  var t = at(120); t.time = 0.3; t.trees[0].fruit = 100; M.act(t, 'pickBerries', 0); t.place = 'market';
  assert.ok(M.act(t, 'sellGood', 'berries', 3).ok); M.nextDay(t); M.nextDay(t); assert.strictEqual(t.inv.berries, 0);
  var back = M.validate(JSON.parse(JSON.stringify(t))); assert.ok(back.ok);
});

// ---- Phase 2: the garage toy workshop (section 8) and selling toys (section 9) ----
function workshop(day) { var s = garage(day); setUp(s); return s; }
function setUp(s) { assert.ok(M.act(s, 'fixGarage').ok); M.SETUP.forEach(function () { assert.ok(!s.house.workshop); assert.ok(M.act(s, 'bringIn').ok); }); }
function garage(day) { var s = at(day || 22, 'garage'); s.time = 0.3; s.house.junk = M.JUNK.map(function () { return true; }); return s; }   // cleared out, not set up yet

test('fixing up the garage opens the workshop, and only in the garage once the pond is alive', function () {
  var s = M.newState(); s.place = 'garage';
  assert.strictEqual(M.act(s, 'fixGarage').ok, false, 'not before the town opens');
  var t = at(22, 'pond'); assert.strictEqual(M.act(t, 'fixGarage').ok, false, 'Kreos has to be in the garage');
  var u = garage(); u.inv.materials = 1; assert.strictEqual(M.act(u, 'fixGarage').ok, false, 'needs materials');
  var w = garage(), coins = w.coins, mats = w.inv.materials;
  assert.strictEqual(M.act(w, 'makeToy', { body: 'boat' }).ok, false, 'no toys before the workshop');
  assert.strictEqual(M.act(w, 'bringIn').ok, false, 'nothing to bring in before it is paid for');
  setUp(w); assert.strictEqual(M.act(w, 'bringIn').ok, false);
  assert.strictEqual(w.coins, coins - M.GARAGE.coins); assert.strictEqual(w.inv.materials, mats - M.GARAGE.materials);
  assert.ok(w.house.workshop); assert.strictEqual(M.act(w, 'fixGarage').ok, false, 'only once');
});

test('the junk is cleared piece by piece: wood and recycling pay, and the workshop waits until it is all gone', function () {
  var s = at(22, 'garage'), mats = s.inv.materials, coins = s.coins;
  assert.strictEqual(M.act(at(22, 'home'), 'cleanJunk', 0).ok, false, 'only in the garage');
  var n = M.newState(); n.place = 'garage'; assert.strictEqual(M.act(n, 'cleanJunk', 0).ok, false, 'not before the town opens');
  assert.strictEqual(M.act(s, 'cleanJunk', 99).ok, false);
  M.JUNK.forEach(function (J, i) {
    assert.strictEqual(M.act(s, 'fixGarage').ok, false, 'no workbench while there is junk');
    assert.ok(M.act(s, 'cleanJunk', i).ok); assert.strictEqual(M.act(s, 'cleanJunk', i).ok, false, 'only once');
  });
  var count = function (g) { return M.JUNK.filter(function (J) { return J.gain === g; }).length; };
  assert.strictEqual(s.inv.materials, mats + count('wood')); assert.strictEqual(s.coins, coins + count('coin') + 5);
  assert.ok(M.act(s, 'fixGarage').ok);
});

test('a half set-up workshop is saved and can be finished later, without paying twice', function () {
  var s = garage(); M.act(s, 'fixGarage'); M.act(s, 'bringIn'); M.act(s, 'bringIn'); var c = s.coins;
  assert.strictEqual(M.act(s, 'makeToy', { body: 'boat' }).ok, false, 'not open yet');
  s = M.validate(JSON.parse(JSON.stringify(s))).state; assert.strictEqual(s.house.setup, 2); assert.strictEqual(M.act(s, 'fixGarage').ok, false);
  while (!s.house.workshop) assert.ok(M.act(s, 'bringIn').ok);
  assert.strictEqual(s.coins, c); assert.strictEqual(M.validate(JSON.parse(JSON.stringify(s))).state.house.setup, M.SETUP.length);
});

test('exactly one treasure turns up, in any box or on the shelf but nowhere else, and every treasure is possible', function () {
  var where = {}, what = {}, seed = 7, rnd = function () { seed = seed * 16807 % 2147483647; return seed / 2147483647; };
  for (var k = 0; k < 3000; k++) {
    var s = at(22, 'garage'), finds = 0;
    M.JUNK.forEach(function (J, i) { var r = M.act(s, 'cleanJunk', i, rnd()); if (r.find) { finds++; where[i] = (where[i] || 0) + 1; what[r.find] = (what[r.find] || 0) + 1; assert.strictEqual(s.house.find, r.find); } });
    assert.strictEqual(finds, 1);
  }
  var hides = M.JUNK.filter(function (J) { return J.hide; }).length; assert.strictEqual(hides, 7);
  M.JUNK.forEach(function (J, i) { if (!J.hide) return assert.ok(!where[i], J.kind + ' hides nothing'); assert.ok(/box|clutter/.test(J.kind)); assert.ok(Math.abs(where[i] - 3000 / hides) < 90, 'piece ' + i + ': ' + where[i]); });
  M.FIND_ORDER.forEach(function (f) { assert.ok(what[f] > 400 && what[f] < 600, f + ': ' + what[f]); });
  var last = at(22, 'garage'); M.JUNK.forEach(function (J, i) { M.act(last, 'cleanJunk', i, 0.999); }); assert.ok(last.house.find, 'the last piece is certain');
});

test('a half-cleared garage and the treasure survive a save; a save with a workshop has no junk', function () {
  var s = at(22, 'garage'); M.act(s, 'cleanJunk', 0, 0); assert.strictEqual(s.house.find, null); M.act(s, 'cleanJunk', 1, 0); assert.ok(s.house.find);
  var b = M.validate(JSON.parse(JSON.stringify(s))).state;
  assert.deepStrictEqual(b.house.junk, s.house.junk); assert.strictEqual(b.house.find, s.house.find); assert.strictEqual(b.place, 'garage');
  var o = JSON.parse(JSON.stringify(s)); o.house.workshop = 20; delete o.house.junk; o.house.find = 'dragon';
  o = M.validate(o).state; assert.strictEqual(M.junkLeft(o), 0); assert.strictEqual(o.house.find, null);
  var old = JSON.parse(JSON.stringify(at(22))); delete old.house.junk; delete old.house.find; old = M.validate(old).state;
  assert.strictEqual(M.junkLeft(old), M.JUNK.length, 'older saves start with a full garage');
});

test('the builder combines any parts freely and making a toy uses its parts', function () {
  var s = workshop(); s.inv.materials = 40; s.coins = 500;
  M.TOY.bodyOrder.forEach(function (b) { [true, false].forEach(function (wh) { ['plain', 'red', 'blue'].forEach(function (p) { M.TOY.decoOrder.forEach(function (d) {
    assert.ok(M.toySpec({ body: b, wheels: wh, paint: p, deco: d }), b + ' ' + p + ' ' + d);
  }); }); }); });
  assert.strictEqual(M.toySpec({ body: 'rocket' }), null, 'unknown parts are refused');
  var coins = s.coins, mats = s.inv.materials;
  var r = M.act(s, 'makeToy', { body: 'car', wheels: true, paint: 'red', deco: 'stripes', name: '  Zoomer   <b>' });
  assert.ok(r.ok, r.msg);
  assert.strictEqual(s.toys.length, 1); assert.strictEqual(s.toys[0].name, 'Zoomer b', 'names are tidied');
  assert.strictEqual(s.inv.materials, mats - 1); assert.strictEqual(s.coins, coins - 3, 'wheels 2 + paint 1');
  assert.ok(M.act(s, 'makeToy', { body: 'kite', paint: 'yellow' }).ok); assert.strictEqual(s.toys[1].name, 'Yellow kite', 'a default name');
});

test('pond materials are optional, come from pond chores, and raise a toy’s value with reasons', function () {
  var s = workshop(); s.inv.feathers = 0; s.inv.scales = 0; s.inv.reeds = 0;
  assert.strictEqual(M.act(s, 'makeToy', { body: 'boat', extras: ['sail'] }).ok, false, 'no reed yet');
  s.place = 'pond'; s.today.grass = false; assert.ok(/reed/.test(M.act(s, 'gatherGrass').msg)); assert.strictEqual(s.inv.reeds, 1);
  s.ducks.nest = 2; M.act(s, 'collectEggs'); assert.strictEqual(s.inv.feathers, 1);
  s.pond.sediment = 40; M.act(s, 'recoverMud'); assert.strictEqual(s.inv.scales, 1);
  s.place = 'garage';
  var plain = M.toyValue(M.toySpec({ body: 'boat' })), rich = M.toyValue(M.toySpec({ body: 'boat', extras: ['sail', 'feathers', 'glitter'] }));
  assert.strictEqual(rich.value, plain.value + 9);
  assert.strictEqual(rich.parts.filter(function (p) { return p.pond; }).length, 3, 'the card lists each pond material');
  assert.ok(M.act(s, 'makeToy', { body: 'boat', extras: ['sail', 'feathers', 'glitter'] }).ok);
  assert.strictEqual(s.inv.reeds + s.inv.feathers + s.inv.scales, 0, 'used up');
  assert.strictEqual(s.toys[0].value, rich.value); assert.strictEqual(s.toys[0].price, rich.value, 'priced at its value to start');
  var t = at(22); t.ducks.nest = 2; M.act(t, 'collectEggs'); assert.strictEqual(t.inv.feathers, 0, 'no saving feathers before the workshop');
});

test('mulberry dye uses a cup of mulberries', function () {
  var s = workshop(120); s.inv.berries = 0;
  assert.strictEqual(M.act(s, 'makeToy', { body: 'duck', paint: 'mulberry' }).ok, false);
  s.inv.berries = 2; assert.ok(M.act(s, 'makeToy', { body: 'duck', paint: 'mulberry' }).ok); assert.strictEqual(s.inv.berries, 1);
});

function stocked(toys) {
  var s = workshop(); s.inv.materials = 40; s.coins = 500; s.inv.feathers = 9; s.inv.scales = 9; s.inv.reeds = 9;
  toys.forEach(function (t) { assert.ok(M.act(s, 'makeToy', t).ok); });
  s.place = 'market'; s.time = 0.2;
  return s;
}
test('toys can be priced and put on the stall, only at the market while it is open', function () {
  var s = stocked([{ body: 'car', wheels: true }]), id = s.toys[0].id;
  assert.ok(M.act(s, 'setToyPrice', id, 15).ok); assert.strictEqual(s.toys[0].price, 15);
  assert.strictEqual(M.act(s, 'setToyPrice', id, 0).ok, false, 'at least 1 coin');
  assert.ok(M.act(s, 'stallToy', id, true).ok); assert.ok(s.toys[0].stall);
  var h = JSON.parse(JSON.stringify(s)); h.place = 'home'; assert.strictEqual(M.act(h, 'stallToy', id, false).ok, false, 'only at the market');
  var n = JSON.parse(JSON.stringify(s)); n.time = 0.98; assert.strictEqual(M.act(n, 'stallToy', id, false).ok, false, 'closed at night');
  assert.ok(M.act(s, 'stallToy', id, false).ok);
});

test('shoppers choose by taste and price; unmatched toys stay unsold; the summary says who bought what', function () {
  // pick a day whose shoppers we know, and make one toy each shopper loves and one nobody wants
  var s = stocked([]), sh = M.shoppersToday(s), fan = sh[0];
  var want = { wheels: { wheels: true }, sparkly: { extras: ['glitter'] }, bright: { paint: 'red' }, natural: { paint: 'plain' }, decorated: { deco: 'dots' }, cheap: {} }[fan.wants];
  var good = Object.assign({ body: fan.likes, name: 'Just right' }, want);
  var nobody = M.TOY.bodyOrder.filter(function (b) { return !sh.some(function (x) { return x.likes === b; }); })[0];
  s.place = 'garage'; assert.ok(M.act(s, 'makeToy', good).ok);
  if (nobody) assert.ok(M.act(s, 'makeToy', { body: nobody, paint: 'blue', name: 'Odd one' }).ok);
  s.place = 'market';
  s.toys.forEach(function (t) { if (t.name === 'Just right') t.price = Math.min(t.price, 8); else t.price = 10; M.act(s, 'stallToy', t.id, true); });   // 10 is no bargain, so the bargain hunter passes too
  var coins = s.coins, r = M.nextDay(s);
  assert.ok(s.toySales, 'a sales summary');
  assert.ok(s.toySales.sold.some(function (x) { return x.name === 'Just right' && x.buyer; }), 'the matching toy sold, to someone');
  assert.ok(s.coins > coins);
  if (nobody) {
    assert.ok(s.toys.some(function (t) { return t.name === 'Odd one' && t.stall; }), 'unmatched toy stays on the stall');
    assert.ok(s.toySales.unsold.some(function (x) { return x.name === 'Odd one' && /Nobody/.test(x.note); }));
  }
  assert.ok(s.toySales.shoppers.length >= 3); assert.ok(r.news.some(function (n) { return /Toy stall/.test(n); }));
});

test('a toy priced too high stays unsold, and the summary says it was too much', function () {
  var s = stocked([]), fan = M.shoppersToday(s)[0];
  s.place = 'garage'; M.act(s, 'makeToy', { body: fan.likes }); s.place = 'market';
  var t = s.toys[0]; t.price = 60; M.act(s, 'stallToy', t.id, true);
  M.nextDay(s);
  assert.strictEqual(s.toySales.sold.length, 0);
  assert.ok(/more than .* wanted to pay/.test(s.toySales.unsold[0].note), s.toySales.unsold[0].note);
  // the same toy at a fair price sells
  s.place = 'market'; s.time = 0.2; s.day = s.toySales.day; s.toys[0].price = 5;
  M.nextDay(s); assert.strictEqual(s.toySales.sold.length, 1);
});

test('each shopper buys at most one toy; market day brings more shoppers', function () {
  var s = stocked([{ body: 'car', wheels: true }, { body: 'car', wheels: true }, { body: 'car', wheels: true }]);
  s.toys.forEach(function (t) { t.price = 1; M.act(s, 'stallToy', t.id, true); });
  var sh = M.shoppersToday(s);
  M.nextDay(s);
  var buyers = s.toySales.sold.map(function (x) { return x.buyer; });
  assert.strictEqual(buyers.length, new Set(buyers).size, 'one each');
  var md = at(28); assert.ok(M.marketDay(md)); assert.strictEqual(M.shoppersToday(md).length, M.STALL.marketDayShoppers);
  assert.strictEqual(sh.length, M.marketDay(at(22)) ? 5 : 3);
});

test('toys, the workshop and the last sales summary survive a save', function () {
  var s = stocked([{ body: 'boat', extras: ['sail'], name: 'Sea Breeze' }, { body: 'top' }]);
  M.act(s, 'stallToy', s.toys[0].id, true); M.nextDay(s);
  var back = M.validate(JSON.parse(JSON.stringify(s))); assert.ok(back.ok, back.msg);
  assert.ok(back.state.house.workshop); assert.deepStrictEqual(back.state.toys, s.toys); assert.deepStrictEqual(back.state.toySales, s.toySales);
  assert.strictEqual(back.state.toyNext, s.toyNext);
  var bad = JSON.parse(JSON.stringify(s)); bad.toys.push({ id: 99, body: 'rocket' }); bad.toys.push(null);
  assert.ok(M.validate(bad).ok); assert.strictEqual(M.validate(bad).state.toys.length, s.toys.length, 'broken toys are dropped');
  var old = JSON.parse(JSON.stringify(at(22))); delete old.toys; delete old.toySales; delete old.house.workshop; delete old.inv.feathers;
  var o = M.validate(old); assert.ok(o.ok); assert.deepStrictEqual(o.state.toys, []); assert.strictEqual(o.state.house.workshop, 0);
});

test('the objective leads to the workshop and the toy stall once the house is set up', function () {
  var s = at(22); s.house.owned.rug = true; s.upgrades.cart = 22;
  assert.ok(/garage/.test(M.objective(s)), M.objective(s));
  s.house.junk = s.house.junk.map(function () { return true; }); assert.ok(/Set up a toy workshop/.test(M.objective(s)));
  s.house.workshop = 22; assert.ok(/first toy/.test(M.objective(s)));
  s.place = 'garage'; s.time = 0.3; M.act(s, 'makeToy', { body: 'duck' }); assert.ok(/toy stall/.test(M.objective(s)));
});

test('a shopper picks the kind of toy they like over one that only looks right, and the summary says who bought something else', function () {
  var s = stocked([]), sh = M.shoppersToday(s)[0], look = { wheels: { wheels: true }, sparkly: { extras: ['glitter'] }, bright: { paint: 'red' }, natural: { paint: 'plain' }, decorated: { deco: 'dots' }, cheap: {} }[sh.wants];
  var other = M.TOY.bodyOrder.filter(function (b) { return b !== sh.likes; })[0];
  s.place = 'garage'; M.act(s, 'makeToy', Object.assign({ body: other, name: 'Looks right' }, look)); M.act(s, 'makeToy', { body: sh.likes, paint: 'blue', name: 'Right kind' }); s.place = 'market';
  s.toys.forEach(function (t) { t.price = 5; M.act(s, 'stallToy', t.id, true); });
  var only = JSON.parse(JSON.stringify(s)); only.day = s.day;
  M.nextDay(s);
  var mine = s.toySales.sold.filter(function (x) { return x.buyer === sh.name; })[0];
  assert.strictEqual(mine.name, 'Right kind');
  s.toySales.unsold.forEach(function (u) { assert.ok(!/more than/.test(u.note), 'a cheap toy is never called too dear: ' + u.note); });
});

// ---- the money log (section 52) ----
function addsUp(s, why) {   // every day in the log runs on from the one before, and the last one ends at today's coins
  var c = s.coins; s.money.forEach(function (d) { var sum = Object.keys(d.items).reduce(function (a, k) { assert.ok(M.MONEY[k], k); return a + d.items[k]; }, 0); assert.strictEqual(d.start + sum, c, why + ', day ' + d.day); c = d.start; });
  return c;
}
test('the money log always adds up to the coins, whatever Kreos does', function () {
  var seed = 11, rnd = function () { seed = seed * 16807 % 2147483647; return seed / 2147483647; }, pick = function (a) { return a[Math.floor(rnd() * a.length)]; }, used = {};
  for (var g = 0; g < 12; g++) {
    var s = at(22 + g * 31), first = s.coins = 400; s.money = []; if (g % 2) s.house.junk = M.JUNK.map(function () { return true; }); if (g % 4 === 3) { s.house.kit = s.house.workshop = 22; s.house.setup = M.SETUP.length; s.inv.materials = 60; }
    for (var d = 0; d < 12; d++) {
      for (var k = 0; k < 60; k++) {
        s.time = 0.2 + rnd() * 0.3; s.place = pick(['pond', 'home', 'garage', 'market']); s.inv.eggs += 1; s.inv.leaves += 1; s.inv.berries += 1; s.inv.pellets += 1; s.inv.grass += 1;
        var t = s.toys[0], acts = [['sellGood', pick(Object.keys(M.GOODS)), pick([1, 'all'])], ['stock', pick(M.ORDER)], ['sellFish', pick(M.ORDER)], ['buyPellets'], ['setDelivery', pick([0, 1, 2])], ['sellEggs'], ['sellLeaves'], ['helpVisitor'], ['plantTree', 2],
          ['buyUpgrade', pick(M.UPGRADE_ORDER)], ['buyDecor', pick(M.DECOR_ORDER)], ['buyMaterials', 3], ['fixRepair', pick(M.REPAIRS).id], ['cleanJunk', Math.floor(rnd() * M.JUNK.length), rnd()], ['fixGarage'], ['bringIn'], ['makeToy', { body: pick(M.toyBodies(s)), paint: 'red', wheels: true }],
          ['stallToy', t && t.id, true], ['friendLook', pick(['cogi', 'oulik', 'slim', 'efikas', 'kwaai'])], ['takeOffer', pick(['slim', 'kwaai']), t && t.id]];
        var a = pick(acts), before = s.coins, r = M.act.apply(null, [s].concat(a)); if (s.coins !== before) used[a[0]] = 1; addsUp(s, a[0]);
        if (a[0] === 'helpVisitor' && r.ok && rnd() < 0.5) { M.undoHelp(s, r.undo); addsUp(s, 'undoHelp'); }
        if (s.coins < 40) s.money.length ? (s.money[0].start += 200, s.money.slice(1).forEach(function (m) { m.start += 200; }), first += 200, s.coins += 200) : (s.coins += 200, first += 200);
      }
      M.nextDay(s); addsUp(s, 'nextDay');
    }
    assert.strictEqual(addsUp(s, 'end'), first);
    var b = M.validate(JSON.parse(JSON.stringify(s))).state; assert.deepStrictEqual(b.money, s.money); addsUp(b, 'after a save');
  }
  ['sellGood', 'stock', 'sellFish', 'buyPellets', 'sellEggs', 'sellLeaves', 'helpVisitor', 'buyUpgrade', 'buyDecor', 'buyMaterials', 'fixRepair', 'cleanJunk', 'fixGarage', 'makeToy', 'friendLook'].forEach(function (n) { assert.ok(used[n], n + ' was tried'); });
});
test('the money summary splits what came in from what went out', function () {
  var s = at(22, 'market'); s.money = []; s.coins = 200; s.inv.eggs = 4; M.act(s, 'sellGood', 'eggs', 'all'); var eggs = s.coins - 200; M.act(s, 'buyMaterials', 3); var spent = 200 + eggs - s.coins;
  var m = M.moneySummary(s, 7); assert.strictEqual(m.earned, eggs); assert.strictEqual(m.spent, spent); assert.strictEqual(m.from[0].name, 'Eggs'); assert.strictEqual(m.to[0].id, 'materials');
  s.day += 8; assert.strictEqual(M.moneySummary(s, 7).earned, 0, 'older days drop out');
  var old = JSON.parse(JSON.stringify(at(22))); delete old.money; assert.deepStrictEqual(M.validate(old).state.money, []);
});

// ---- friends at the toy stall (section 51) ----
function showing(id, toy, price) {   // a day when this friend comes, with one toy on the stall
  var s = workshop(22); while (M.friendsToday(s).indexOf(id) < 0) s.day++;
  s.inv.feathers = s.inv.scales = 5; assert.ok(M.act(s, 'makeToy', toy).ok); s.place = 'market'; s.time = 0.3;
  if (s.toys[0].price !== price) assert.ok(M.act(s, 'setToyPrice', 1, price).ok); assert.ok(M.act(s, 'stallToy', 1, true).ok); return s;
}
test('a friend buys a toy that suits at a fair price, once a day, and talks it up', function () {
  var s = showing('oulik', { body: 'boat', paint: 'red', deco: 'stars' }, 15), c = s.coins, r = M.act(s, 'friendLook', 'oulik');
  assert.strictEqual(r.kind, 'buy', r.msg); assert.strictEqual(s.coins, c + 15); assert.strictEqual(s.toys.length, 0); assert.strictEqual(s.market.buzz, 1);
  assert.strictEqual(M.act(s, 'friendLook', 'oulik').ok, false); assert.ok(s.notebook.friends.oulik);
});
test('a friend who likes a toy that costs too much makes an offer Kreos can take or leave', function () {
  var s = showing('kwaai', { body: 'car', paint: 'blue' }, 30), c = s.coins, r = M.act(s, 'friendLook', 'kwaai');
  assert.strictEqual(r.kind, 'offer'); assert.strictEqual(r.offer, M.TASTES.kwaai.budget); assert.strictEqual(s.coins, c); assert.strictEqual(s.toys.length, 1);
  var k = JSON.parse(JSON.stringify(s)); assert.ok(M.act(k, 'takeOffer', 'kwaai', r.toy).ok); assert.strictEqual(k.coins, c + r.offer); assert.strictEqual(k.toys.length, 0);
  assert.strictEqual(M.act(k, 'takeOffer', 'kwaai', r.toy).ok, false, 'only once');
});
test('a friend who is not interested says what would suit, and every friend tips a real shopper of the day', function () {
  var s = showing('efikas', { body: 'top', paint: 'plain' }, 5), r = M.act(s, 'friendLook', 'efikas');
  assert.strictEqual(r.kind, 'pass'); assert.ok(/kites/.test(r.msg)); assert.strictEqual(s.toys.length, 1);
  assert.ok(M.shoppersToday(s).some(function (x) { return r.tip.indexOf(x.name) === 0 && r.tip.indexOf(x.budget + ' coins') > 0 && s.notebook.shoppers[x.id]; }), r.tip);
  var b = M.validate(JSON.parse(JSON.stringify(s))).state; assert.deepStrictEqual(b.notebook, s.notebook); assert.deepStrictEqual(b.market.looked, s.market.looked);
});
test('no toys out or a closed market means no friends looking; all five come within three days', function () {
  var s = workshop(22); s.place = 'market'; assert.deepStrictEqual(M.friendsDue(s), []);
  for (var d = 22; d < 40; d++) { var seen = {}; for (var k = 0; k < 3; k++) M.friendsToday(at(d + k)).forEach(function (f) { seen[f] = 1; }); assert.strictEqual(Object.keys(seen).length, 5, 'from day ' + d); }
  var t = showing('slim', { body: 'duck' }, 6); t.time = 0.05; assert.deepStrictEqual(M.friendsDue(t), []);
});
test('a good word from friends means shoppers will pay more that day', function () {
  var s = workshop(22), sh = M.shoppersToday(s)[0]; M.act(s, 'makeToy', { body: sh.likes, paint: 'blue' }); var t = s.toys[0]; t.stall = true;
  t.paint = 'blue'; t.wheels = false; t.deco = 'none'; t.price = sh.budget + 2; var plain = JSON.parse(JSON.stringify(s));
  M.nextDay(plain); assert.strictEqual(plain.toySales.sold.length, 0); s.market.buzz = 2; M.nextDay(s); assert.strictEqual(s.toySales.sold.length, 1);
  assert.strictEqual(s.market.buzz, 0, 'a new day starts fresh');
});

test('automatic building supplies top up each morning, and never take more coins than there are', function () {
  var s = at(40, 'market'); s.inv.materials = 1; s.coins = 100;
  assert.strictEqual(M.act(at(40, 'home'), 'setSupplies', 6).ok, false, 'only at the market');
  assert.ok(M.act(s, 'setSupplies', 6).ok); assert.strictEqual(M.act(s, 'setSupplies', 6).ok, false); assert.strictEqual(s.coins, 100, 'setting it up is free');
  var cost = M.BALANCE.lumber.cost; M.nextDay(s); assert.strictEqual(s.inv.materials, 6); assert.strictEqual(s.coins, 100 - 5 * cost); assert.strictEqual(s.money[0].items.materials, -5 * cost);
  var c = s.coins; M.nextDay(s); assert.strictEqual(s.coins, c, 'nothing to buy when there is enough');
  s.inv.materials = 0; s.coins = 2 * cost + 1; M.nextDay(s); assert.strictEqual(s.inv.materials, 2); assert.strictEqual(s.coins, 1, 'buys what Kreos can afford');
  M.nextDay(s); assert.strictEqual(s.coins, 1); assert.strictEqual(s.inv.materials, 2);
  assert.strictEqual(M.validate(JSON.parse(JSON.stringify(s))).state.delivery.materials, 6, 'it is saved');
  s.place = 'market'; s.time = 0.3; assert.ok(M.act(s, 'setSupplies', 0).ok); s.coins = 100; M.nextDay(s); assert.strictEqual(s.coins, 100, 'stopped');
});

// Browsers keep old copies of files for a while. The version on each file's address makes a new release load all together.
test('every code and style file in index.html carries the version in the footer', function () {
  var h = require('fs').readFileSync(require('path').join(__dirname, '..', 'index.html'), 'utf8'), v = /id="ver">([^<]+)</.exec(h)[1];
  ['styles.css', 'model.js', 'game.js'].forEach(function (f) { assert.ok(h.indexOf('"' + f + '?v=' + v + '"') > 0, f + ' needs ?v=' + v); });
});

test('the woods are open from the first day, through the back gate', function () {
  var s = M.newState();
  assert.strictEqual(M.act(s, 'travel', 'forest').ok, true);
  assert.strictEqual(s.place, 'forest');
  assert.strictEqual(M.act(s, 'clearInlet').ok, false);   // pond jobs wait until Kreos is back
  assert.strictEqual(M.act(s, 'travel', 'pond').ok, true);
  s.place = 'forest'; var v = M.validate(JSON.parse(JSON.stringify(s)));
  assert.strictEqual(v.state.place, 'forest');   // a save in the woods loads in the woods
});

test('the treasure map leads to a chest by the back gate, once', function () {
  var s = at(30, 'pond'), c = s.coins;
  assert.strictEqual(M.act(s, 'digTreasure').ok, false);   // no map, no digging
  s.house.find = 'map';
  assert.strictEqual(M.treasureReady(s), true);
  assert.strictEqual(M.act(s, 'digTreasure').ok, true);
  assert.strictEqual(s.coins, c + M.TREASURE.coins);
  assert.strictEqual(M.treasureReady(s), false);
  assert.strictEqual(M.act(s, 'digTreasure').ok, false);
  var v = M.validate(JSON.parse(JSON.stringify(s)));
  assert.strictEqual(v.state.house.dug, 30);
});

test('the cave is laid out once from its seed and stays the same, and survives a save', function () {
  var a = M.caveMap(12345), b = M.caveMap(12345), s = M.newState();
  assert.strictEqual(JSON.stringify(a), JSON.stringify(b));
  assert.strictEqual(a.rooms.length, M.CAVE.rooms);
  assert.ok(a.rooms[a.chest].chest && a.rooms[a.chest].foe === 'wyrm' && a.rooms[a.chest].dark);
  var v = M.validate(JSON.parse(JSON.stringify(s)));
  assert.strictEqual(v.state.cave.seed, s.cave.seed);
  var old = JSON.parse(JSON.stringify(s)); delete old.cave; assert.ok(typeof M.validate(old).state.cave.seed === 'number');   // older saves get a cave too
});

test('in the cave: pick a role, fight made-up creatures, dark rooms need a light, and the chest pays once', function () {
  var s = M.newState(); s.cave.seed = 1; s.place = 'forest'; s.woods.at = M.woodsMap(1).cave;
  assert.strictEqual(M.act(s, 'caveMove', 'n').ok, false);   // not in the cave yet
  s.woods.at = M.woodsMap(1).start; assert.strictEqual(M.act(s, 'enterCave', 'warrior').ok, false);   // the cave is out in the woods somewhere
  s.woods.at = M.woodsMap(1).cave;
  assert.strictEqual(M.act(s, 'enterCave', 'knight').ok, false);
  M.act(s, 'pickStick'); assert.strictEqual(M.act(s, 'enterCave', 'warrior').ok, true);
  assert.strictEqual(s.place, 'cave');
  var m = M.caveMap(1), path = [], seen = {}, q = [[0, []]];   // the way to the chest
  while (q.length) { var x = q.shift(); if (seen[x[0]]) continue; seen[x[0]] = true; if (x[0] === m.chest) { path = x[1]; break; } var R = m.rooms[x[0]]; Object.keys(R.doors).forEach(function (d) { q.push([R.doors[d], x[1].concat([d])]); }); }
  var blockedByDark = false;
  path.forEach(function (d) {
    while (M.caveFoe(s)) { s.cave.hp = M.CAVE.hp; assert.strictEqual(M.act(s, 'caveFight', 'attack', 0.9).ok, true); }
    var r = M.act(s, 'caveMove', d, 0.9);
    if (!r.ok && /dark/.test(r.msg)) { blockedByDark = true; s.gear.lantern = 1; r = M.act(s, 'caveMove', d, 0.9); }
    assert.ok(r.ok, r.msg);
  });
  assert.ok(blockedByDark);
  assert.strictEqual(M.act(s, 'openChest').ok, false);   // the Crystal Wyrm guards it
  while (M.caveFoe(s)) { s.cave.hp = M.CAVE.hp; M.act(s, 'caveFight', 'attack', 0.9); }
  var c = s.coins, fc = s.fantasy.coins; assert.strictEqual(M.act(s, 'openChest').ok, true);
  assert.strictEqual(s.coins, c); assert.strictEqual(s.fantasy.coins, fc + M.CAVE.coins);   // make-believe treasure: fantasy coins, not real ones
  assert.strictEqual(M.act(s, 'openChest').ok, false);
  Object.keys(M.CREATURES).forEach(function (k) { assert.ok(!/bat|spider|snake|rat|wolf|bear/i.test(M.CREATURES[k].name)); });   // all made up
});

test('running out of hearts in the cave sends Kreos back out to the woods', function () {
  var s = M.newState(); s.cave.seed = 1; s.place = 'forest'; s.woods.at = M.woodsMap(1).cave; M.act(s, 'pickStick'); M.act(s, 'enterCave', 'magician');
  var m = M.caveMap(1), d = Object.keys(m.rooms[0].doors).filter(function (k) { return m.rooms[m.rooms[0].doors[k]].foe; })[0];
  assert.ok(d); M.act(s, 'caveMove', d, 0.9); s.cave.hp = 1;
  var r = M.act(s, 'caveFight', 'attack', 0.1);
  if (M.caveFoe(s) || r.lost) { assert.strictEqual(r.lost, true); assert.strictEqual(s.place, 'forest'); assert.strictEqual(s.cave.hp, M.CAVE.hp); }
});

test('the hardware store sells a lantern and a flashlight once the town is open', function () {
  var s = at(30, 'pond'); s.coins = 100;
  var closedTown = M.newState(); assert.strictEqual(M.act(closedTown, 'travel', 'shops').ok, false);   // no town before the pond is alive
  s.milestones.living = 20; s.time = 0.3;
  assert.strictEqual(M.act(s, 'travel', 'shops').ok, true);
  assert.strictEqual(M.act(s, 'buyGear', 'lantern').ok, true); assert.strictEqual(s.coins, 100 - M.GEAR.lantern.cost);
  assert.strictEqual(M.act(s, 'buyGear', 'lantern').ok, false);
  assert.strictEqual(M.act(s, 'buyGear', 'flashlight').ok, true);
  assert.strictEqual(M.validate(JSON.parse(JSON.stringify(s))).state.gear.flashlight, 30);
});

test('the debug box gives any game object for free', function () {
  var s = M.newState(), c = s.coins;
  assert.strictEqual(M.debugJump(s, 'lantern').ok, true); assert.ok(s.gear.lantern); assert.strictEqual(s.coins, c);
  assert.strictEqual(M.debugJump(s, '/flashlight').ok, true); assert.ok(s.gear.flashlight);
  var e = s.inv.eggs; M.debugJump(s, 'eggs 20'); assert.strictEqual(s.inv.eggs, e + 20);
  M.debugJump(s, 'coins 500'); assert.strictEqual(s.coins, c + 500);
  M.debugJump(s, 'treasure map'); assert.strictEqual(s.house.find, 'map');
  M.debugJump(s, 'solar'); assert.ok(s.upgrades.solar);
  M.debugJump(s, 'rug'); assert.ok(s.house.owned.rug && s.house.placed.rug);
  assert.ok(/lantern.*eggs.*geode.*solar.*chair/.test(M.debugJump(s, 'items').msg));
  assert.strictEqual(M.debugJump(s, 'summer').ok, true);   // seasons and days still work
});

test('a record player can be bought at home goods and goes in the house', function () {
  var s = at(22, 'market'), c0 = s.coins, r = M.act(s, 'buyDecor', 'records');
  assert.strictEqual(r.ok, true); assert.ok(/pick a record/.test(r.msg));
  assert.strictEqual(s.coins, c0 - M.DECOR.records.cost);
  assert.strictEqual(s.house.owned.records, true); assert.strictEqual(s.house.placed.records, true);
  var v = M.validate(JSON.parse(JSON.stringify(s))); assert.strictEqual(v.state.house.placed.records, true);   // survives a save
});

test('the boombox turns up under the box of wrapping paper on every farm, and stays found', function () {
  var s = at(22, 'garage'), i = M.JUNK.map(function (J) { return !!J.boombox; }).indexOf(true);
  assert.ok(i >= 0); assert.strictEqual(M.hasBoombox(s), false);
  var r = M.act(s, 'cleanJunk', i, 0.99);
  assert.strictEqual(r.ok, true); assert.strictEqual(r.boombox, true); assert.ok(/boombox/.test(r.msg));
  assert.strictEqual(M.hasBoombox(s), true);
  assert.strictEqual(M.hasBoombox(M.validate(JSON.parse(JSON.stringify(s))).state), true);
  var other = at(22, 'garage'); assert.strictEqual(M.act(other, 'cleanJunk', 0).boombox, false);
});

test('the woods are a few clearings to explore, laid out once, with the cave in the farthest one', function () {
  var s = M.newState(), W2 = M.woodsMap(s.cave.seed);
  assert.strictEqual(W2.tiles.length, 9); assert.ok(W2.tiles[W2.cave].depth >= 2);
  assert.strictEqual(M.act(s, 'travel', 'forest').ok, true); assert.strictEqual(s.woods.at, W2.start);
  // walk to the cave clearing, one path at a time
  var seen = {}, q = [[W2.start, []]], path = null;
  while (q.length) { var x = q.shift(); if (seen[x[0]]) continue; seen[x[0]] = true; if (x[0] === W2.cave) { path = x[1]; break; } var T = W2.tiles[x[0]]; Object.keys(T.doors).forEach(function (d) { q.push([T.doors[d], x[1].concat([d])]); }); }
  var found = false; path.forEach(function (d) { var r = M.act(s, 'woodsMove', d); assert.ok(r.ok); if (r.found) found = true; });
  assert.ok(found && s.woods.found);
  M.act(s, 'pickStick'); assert.strictEqual(M.act(s, 'enterCave', 'magician').ok, true);
  var v = M.validate(JSON.parse(JSON.stringify(s))); assert.strictEqual(v.state.place, 'cave'); assert.strictEqual(v.state.woods.at, W2.cave);
  M.act(s, 'leaveCave'); M.act(s, 'travel', 'pond'); M.act(s, 'travel', 'forest'); assert.strictEqual(s.woods.at, W2.start);   // back in through the gate
});

test('the woods are one big wood: walking straight into the cave clearing finds the cave', function () {
  var s = M.newState(), W2 = M.woodsMap(s.cave.seed); M.act(s, 'travel', 'forest');
  assert.strictEqual(M.act(s, 'woodsEnter', 99).ok, false); assert.strictEqual(M.act(s, 'woodsEnter', '1').ok, false);
  var other = W2.tiles.filter(function (T) { return !T.cave && T.id !== W2.start; })[0];
  var r = M.act(s, 'woodsEnter', other.id); assert.ok(r.ok && !r.found); assert.strictEqual(s.woods.at, other.id); assert.ok(s.woods.seen[other.id]);
  r = M.act(s, 'woodsEnter', W2.cave); assert.ok(r.ok && r.found && s.woods.found);
  assert.strictEqual(M.act(s, 'woodsEnter', W2.cave).found, false);   // only found once
  var p = M.newState(); assert.strictEqual(M.act(p, 'woodsEnter', W2.start).ok, false);   // only in the woods
});

test('just exploring the cave: everything stays real, so no creatures and no make-believe treasure', function () {
  var s = M.newState(); s.cave.seed = 1; s.place = 'forest'; s.woods.at = M.woodsMap(1).cave; s.gear.lantern = 1;
  assert.strictEqual(M.act(s, 'enterCave', 'explorer').ok, true);
  var m = M.caveMap(1), path = [], seen = {}, q = [[0, []]];
  while (q.length) { var x = q.shift(); if (seen[x[0]]) continue; seen[x[0]] = true; if (x[0] === m.chest) { path = x[1]; break; } var R = m.rooms[x[0]]; Object.keys(R.doors).forEach(function (d) { q.push([R.doors[d], x[1].concat([d])]); }); }
  path.forEach(function (d) { assert.strictEqual(M.caveFoe(s), null); assert.strictEqual(M.act(s, 'caveMove', d, 0.1).ok, true); });
  assert.strictEqual(s.cave.at, m.chest); assert.strictEqual(M.caveFoe(s), null); assert.strictEqual(s.cave.hp, M.CAVE.hp);
  var c = s.coins; assert.strictEqual(M.act(s, 'openChest').ok, false); assert.strictEqual(s.coins, c);
  var v = M.validate(JSON.parse(JSON.stringify(s))).state; assert.strictEqual(v.place, 'cave'); assert.strictEqual(v.cave.role, 'explorer');
});

test('bedtime in the cave: home to bed, unless Kreos has a sleeping bag to camp in there', function () {
  var s = M.newState(); s.cave.seed = 1; s.place = 'forest'; s.woods.at = M.woodsMap(1).cave;
  M.act(s, 'pickStick'); M.act(s, 'enterCave', 'warrior'); nextDay0(s);
  assert.notStrictEqual(s.place, 'cave'); assert.strictEqual(s.cave.at, -1);
  assert.strictEqual(M.debugJump(s, '/sleeping bag').ok, true); assert.ok(s.gear.sleepingbag);
  s.place = 'forest'; s.woods.at = M.woodsMap(1).cave; M.act(s, 'pickStick'); M.act(s, 'enterCave', 'magician'); s.cave.hp = 2; var at = s.cave.at;
  nextDay0(s);   // the real one: this file's M.nextDay walks Kreos to the pond
  assert.strictEqual(s.place, 'cave'); assert.strictEqual(s.cave.at, at); assert.strictEqual(s.cave.hp, M.CAVE.hp);   // camped, and slept well
  assert.ok(M.GEAR.sleepingbag.cost > 0 && M.GEAR_ORDER.indexOf('sleepingbag') >= 0);   // sold at the hardware store
});

test('make-believe creatures sometimes wander into a cave room, and going away clears them', function () {
  var seed = 1, d; for (; seed < 500; seed++) { var mm = M.caveMap(seed), Rs = mm.rooms[mm.start]; d = Object.keys(Rs.doors).filter(function (k) { var N = mm.rooms[Rs.doors[k]]; return !N.foe && !N.chest; })[0]; if (d) break; }
  var s = M.newState(); s.cave.seed = seed; s.place = 'forest'; s.woods.at = M.woodsMap(seed).cave; s.gear.lantern = 1;
  M.act(s, 'pickStick'); M.act(s, 'enterCave', 'warrior');
  var roll = 0.02;   // (roll * 9.73) % 1 is small: something wanders in
  assert.strictEqual(M.act(s, 'caveMove', d, roll).ok, true);
  var f = M.caveFoe(s); assert.ok(f && !M.CREATURES[f].boss, 'a wandering creature');
  while (M.caveFoe(s)) { s.cave.hp = M.CAVE.hp; M.act(s, 'caveFight', 'attack', 0.9); }
  assert.ok(!s.cave.beaten[s.cave.at], 'the room itself is not marked beaten');
  var v = M.validate(JSON.parse(JSON.stringify(s))).state; assert.strictEqual(M.caveFoe(v), null);
  var s2 = M.newState(); s2.cave.seed = seed; s2.place = 'forest'; s2.woods.at = M.woodsMap(seed).cave; M.act(s2, 'enterCave', 'explorer'); M.act(s2, 'caveMove', d, roll);
  assert.strictEqual(M.caveFoe(s2), null);   // just exploring: nothing wanders in
});

test('once the cave is found, Kreos can head straight to it, and the walk still takes its time', function () {
  var s = M.newState(); s.cave.seed = 777;
  assert.strictEqual(M.act(s, 'travel', 'cave').ok, false);   // not found yet
  s.woods.found = 1; var r = M.act(s, 'travel', 'cave');
  assert.strictEqual(r.ok, true); assert.strictEqual(s.place, 'forest'); assert.strictEqual(s.woods.at, M.woodsMap(777).cave);
  assert.ok(r.steps >= 2, 'the walk counts the clearings on the way');
  assert.strictEqual(M.act(s, 'travel', 'cave').ok, false);   // already there
});

// ---- 1.8: fantasy coins, creature pieces, creature companions and the bestiary (issue #70) ----
function inCave(role) { var s = M.newState(); s.cave.seed = 1; s.place = 'forest'; s.woods.at = M.woodsMap(1).cave; s.gear.lantern = 1; M.act(s, 'pickStick'); M.act(s, 'enterCave', role || 'warrior'); return s; }
function toFoe(s) {   // walk to the first room next to the entrance that has a creature
  var m = M.caveMap(1), R = m.rooms[0], d = Object.keys(R.doors).filter(function (k) { return m.rooms[R.doors[k]].foe; })[0];
  assert.ok(d); M.act(s, 'caveMove', d, 0.9); assert.ok(M.caveFoe(s)); return d;
}
test('beaten creatures drop fantasy coins and a piece, never real coins, and land in the bestiary', function () {
  var s = inCave('warrior'), coins = s.coins; toFoe(s); var f = M.caveFoe(s);
  assert.ok(s.fantasy.met[f]);
  var r; while (M.caveFoe(s)) { s.cave.hp = M.CAVE.hp; r = M.act(s, 'caveFight', 'attack', 0.9); }
  assert.strictEqual(r.won, f); assert.strictEqual(s.coins, coins);
  assert.strictEqual(s.fantasy.coins, M.CREATURES[f].fc); assert.strictEqual(s.fantasy.pieces[f], 1); assert.strictEqual(s.fantasy.won[f], 1);
});
test('a beaten creature settles back into its room after a few days', function () {
  var s = inCave('warrior'); toFoe(s); var R = M.caveRoom(s);
  while (M.caveFoe(s)) { s.cave.hp = M.CAVE.hp; M.act(s, 'caveFight', 'attack', 0.9); }
  assert.strictEqual(M.roomFoe(s, R), null); s.day += M.CAVE.back; assert.strictEqual(M.roomFoe(s, R), R.foe);
});
test('the Sparkle Trader sells parts and potions for fantasy coins, by the cave entrance only', function () {
  var s = inCave('magician');
  assert.strictEqual(M.act(s, 'buyFantasy', 'horn').ok, false);   // no fantasy coins yet
  s.fantasy.coins = 30; var coins = s.coins;
  assert.strictEqual(M.act(s, 'buyFantasy', 'horn').ok, true); assert.strictEqual(s.fantasy.parts.horn, 1); assert.strictEqual(s.fantasy.coins, 20); assert.strictEqual(s.coins, coins);
  assert.strictEqual(M.act(s, 'buyFantasy', 'potion').ok, true); assert.strictEqual(s.fantasy.potions, 1);
  toFoe(s); assert.strictEqual(M.act(s, 'buyFantasy', 'wings').ok, false);   // the stall is back at the entrance
  var e = M.newState(); e.cave.seed = 1; e.place = 'forest'; e.woods.at = M.woodsMap(1).cave; M.act(e, 'enterCave', 'explorer'); e.fantasy.coins = 50;
  assert.strictEqual(M.act(e, 'buyFantasy', 'horn').ok, false);   // just exploring: no make-believe trader
});
test('three pieces build a companion; parts stick on; summoning it hits once per battle', function () {
  var s = inCave('warrior');
  assert.strictEqual(M.act(s, 'buildPal', 'golem').ok, false);
  s.fantasy.pieces.golem = 3; s.fantasy.parts.horn = 1; s.fantasy.parts.heart = 1;
  assert.strictEqual(M.act(s, 'buildPal', 'golem', 'Mr <b>Moss</b>').ok, true);
  var P = s.fantasy.pals[0]; assert.strictEqual(s.fantasy.pieces.golem, 0); assert.strictEqual(s.fantasy.buddy, 0); assert.ok(!/[<>]/.test(P.name));
  assert.strictEqual(M.act(s, 'palPart', 0, 'horn').ok, true); assert.strictEqual(M.act(s, 'palPart', 0, 'horn').ok, false);
  M.act(s, 'palPart', 0, 'heart'); assert.strictEqual(M.palPower(P), M.CREATURES.golem.pal.power + 1);
  toFoe(s); s.cave.hp = 3; var hp = s.cave.foeHp, r = M.act(s, 'caveFight', 'summon', 0.1);
  assert.ok(r.ok, r.msg);
  if (M.caveFoe(s)) { assert.strictEqual(s.cave.foeHp, Math.max(0, hp - M.palPower(P))); assert.strictEqual(s.cave.hp, 4); assert.strictEqual(M.act(s, 'caveFight', 'summon', 0.1).ok, false); }
});
test('potions give back hearts, only in the make-believe cave', function () {
  var s = inCave('warrior'); s.fantasy.potions = 1; assert.strictEqual(M.act(s, 'drinkPotion').ok, false);   // hearts already full
  s.cave.hp = 2; assert.strictEqual(M.act(s, 'drinkPotion').ok, true); assert.strictEqual(s.cave.hp, 5); assert.strictEqual(s.fantasy.potions, 0);
});
test('a stick from the woods makes a warrior or a magician; it stays behind at the gate', function () {
  var s = M.newState(); s.cave.seed = 1; s.place = 'forest'; s.woods.at = M.woodsMap(1).cave; var C = M.woodsMap(1).cave;
  assert.strictEqual(M.act(s, 'enterCave', 'warrior').ok, false); assert.strictEqual(M.act(s, 'enterCave', 'magician').ok, false);
  assert.ok(M.act(s, 'enterCave', 'explorer').ok); M.act(s, 'leaveCave');   // looking around needs nothing
  assert.ok(M.act(s, 'pickStick', C).ok); assert.strictEqual(M.act(s, 'pickStick', C).ok, false); assert.strictEqual(M.act(s, 'pickStick', 999).ok, false);
  assert.ok(M.act(s, 'enterCave', 'warrior').ok); M.act(s, 'leaveCave'); assert.strictEqual(s.woods.stick, C + 1);   // still in his hand
  assert.strictEqual(M.validate(JSON.parse(JSON.stringify(s))).state.woods.stick, C + 1);
  assert.ok(M.act(s, 'putStick', 500, 400).ok); assert.strictEqual(s.woods.stick, 0); assert.strictEqual(M.act(s, 'putStick', 1, 1).ok, false); assert.strictEqual(M.act(s, 'enterCave', 'warrior').ok, false);   // empty-handed again
  assert.deepStrictEqual(M.validate(JSON.parse(JSON.stringify(s))).state.woods.down, { id: C, x: 500, y: 400 });
  assert.ok(M.act(s, 'pickStick', C).ok); assert.strictEqual(s.woods.down, null);
  M.act(s, 'travel', 'pond'); assert.strictEqual(s.woods.stick, 0);
});
test('creature drops are random, but always worth something', function () {
  var kinds = {}, seed = 5, rnd = function () { seed = (seed * 16807) % 2147483647; return seed / 2147483647; };
  for (var i = 0; i < 600; i++) {
    var s = inCave('warrior'), boss = i % 3 === 0, k = boss ? 'wyrm' : 'slime', K = M.CREATURES[k]; s.cave.wild = { at: s.cave.at, kind: k }; s.cave.foeHp = 1;
    var r = M.act(s, 'caveFight', 'attack', 0.5, [rnd(), rnd(), rnd(), rnd()]), F = s.fantasy; assert.strictEqual(r.won, k);
    assert.ok(F.coins >= Math.ceil(K.fc / 2) && F.coins <= Math.round(K.fc * 1.5), 'coins ' + F.coins); assert.ok(F.pieces[k] >= (boss ? 1 : 0) && F.pieces[k] <= (boss ? 3 : 2));
    kinds[k + F.pieces[k]] = (kinds[k + F.pieces[k]] || 0) + 1; if (F.potions) kinds.potion = (kinds.potion || 0) + 1; if (M.PART_ORDER.some(function (p) { return F.parts[p]; })) kinds[k + 'part'] = (kinds[k + 'part'] || 0) + 1;
  }
  ['slime0', 'slime1', 'slime2', 'wyrm1', 'wyrm2', 'wyrm3', 'potion', 'slimepart', 'wyrmpart'].forEach(function (x) { assert.ok(kinds[x] > 0, x + ' ' + JSON.stringify(kinds)); });
  assert.ok(kinds.slime1 > kinds.slime0 && kinds.slime0 > kinds.slimepart);
});
test('there is room for companions of every kind, and for several of the same kind', function () {
  var s = inCave('warrior'), n = 0; M.BESTIARY.forEach(function (k) { s.fantasy.pieces[k] = 9; for (var i = 0; i < 3; i++) { assert.ok(M.act(s, 'buildPal', k, '').ok); n++; } });
  assert.strictEqual(s.fantasy.pals.length, n); assert.strictEqual(M.validate(JSON.parse(JSON.stringify(s))).state.fantasy.pals.length, n);
});
test('the dragon egg: a dream that starts in the village, into the cave, and back to bed', function () {
  var s = M.demo(); s.place = 'home'; assert.strictEqual(M.act(s, 'enterDream', 'warrior').ok, false);   // no egg yet
  M.debugJump(s, 'dragon egg'); assert.strictEqual(M.act(s, 'enterDream', 'explorer').ok, false);
  s.place = 'pond'; assert.strictEqual(M.act(s, 'enterDream', 'warrior').ok, false); s.place = 'home';
  assert.ok(M.act(s, 'enterDream', 'warrior').ok); assert.strictEqual(s.place, 'village'); assert.ok(s.cave.dream && M.makeBelieve(s) && !M.atTrader(s));
  assert.strictEqual(M.act(s, 'travel', 'pond').ok, false);
  var load = function () { return M.validate(JSON.parse(JSON.stringify(s))).state; }; assert.strictEqual(load().place, 'village'); assert.strictEqual(load().cave.dream, true);   // a saved dream goes on
  assert.strictEqual(M.act(s, 'leaveCave').ok, false); s.cave.hp = 1; var f = M.realmHere(s).foes[0]; assert.ok(M.act(s, 'realmMeet', f.id).ok); s.cave.foeHp = 99; assert.strictEqual(load().realm.foe.id, f.id);   // losing: back in the village
  var r = M.act(s, 'caveFight', 'attack', 0.5); assert.ok(r.lost); assert.strictEqual(s.place, 'village'); assert.ok(s.cave.dream && M.inVillage(s) && !s.realm.foe); assert.ok(M.act(s, 'realmRetry').ok); assert.strictEqual(s.cave.hp, M.maxHp(s));
  assert.ok(M.act(s, 'wakeUp').ok); assert.strictEqual(s.place, 'home'); assert.strictEqual(s.cave.dream, false); assert.strictEqual(M.act(s, 'wakeUp').ok, false);
  M.act(s, 'enterDream', 'warrior'); s.gear.sleepingbag = 1; nextDay0(s); assert.strictEqual(s.place, 'home'); assert.strictEqual(s.cave.dream, false); assert.strictEqual(s.cave.at, -1);   // morning ends a dream, sleeping bag or not
  var bad = JSON.parse(JSON.stringify(s)); bad.place = 'village'; assert.strictEqual(M.validate(bad).state.place, 'home');   // no dream, no village
  assert.strictEqual(M.act(s, 'travel', 'village').ok, false);
});
test('experience: beaten creatures give it, levels give hearts and harder hits', function () {
  var s = inCave('warrior'); assert.strictEqual(M.level(s), 1); assert.strictEqual(M.maxHp(s), M.CAVE.hp);
  s.fantasy.xp = M.xpFor(2) - 1; s.cave.wild = { at: s.cave.at, kind: 'slime' }; s.cave.foeHp = 1; s.cave.hp = 3;
  var r = M.act(s, 'caveFight', 'attack', 0.5); assert.strictEqual(r.level, 2); assert.strictEqual(r.xp, M.CREATURES.slime.xp); assert.strictEqual(M.maxHp(s), M.CAVE.hp + 1); assert.strictEqual(s.cave.hp, M.maxHp(s));
  s.fantasy.xp = M.xpFor(3); assert.strictEqual(M.level(s), 3); assert.strictEqual(M.heroHit(s), 1); s.fantasy.xp = 1e6; assert.strictEqual(M.level(s), M.LEVELS.max);
  var v = M.validate(JSON.parse(JSON.stringify(s))).state; assert.strictEqual(M.level(v), M.LEVELS.max); assert.strictEqual(v.cave.hp, s.cave.hp);
  var old = JSON.parse(JSON.stringify(s)); delete old.fantasy.xp; delete old.fantasy.kit; delete old.fantasy.wear; var o = M.validate(old).state; assert.strictEqual(M.level(o), 1); assert.strictEqual(M.maxHp(o), M.CAVE.hp);   // older saves start at level 1
});
test('in the dark it is harder to hit, more so deeper in', function () {
  var s = inCave('warrior'), dark = M.caveMap(1).rooms.filter(function (R) { return R.dark; }).sort(function (a, b) { return a.depth - b.depth; }), first = dark[0], last = dark[dark.length - 1];
  assert.strictEqual(M.missChance(s), 0); s.cave.at = first.id; var m1 = M.missChance(s); s.cave.at = last.id; var m2 = M.missChance(s); assert.ok(m1 > 0 && m2 > m1 && m2 <= 0.55, m1 + ' ' + m2);
  s.gear.lantern = 0; s.gear.flashlight = 1; assert.ok(M.missChance(s) > m2 || m2 === 0.55);
  s.cave.wild = { at: last.id, kind: 'golem' }; s.cave.foeHp = 5; s.cave.hp = 6; var r = M.act(s, 'caveFight', 'attack', 0.9, [0.5, 0.5, 1, 1, 0.01]); assert.ok(r.missed); assert.strictEqual(s.cave.foeHp, 5);
  r = M.act(s, 'caveFight', 'attack', 0.9, [0.5, 0.5, 1, 1, 0.99]); assert.ok(!r.missed && s.cave.foeHp < 5);
});
test('equipment: bought in the village, one thing in each slot, better gear needs a level', function () {
  var s = M.demo(); s.place = 'home'; s.fantasy.egg = 1; M.act(s, 'enterDream', 'warrior'); s.fantasy.coins = 200;
  assert.strictEqual(M.act(s, 'buyKit', 'foil').ok, false); shopAt(s, 'kit');   // only at the Gear Maker's
  assert.ok(M.act(s, 'buyKit', 'foil').ok); assert.strictEqual(s.fantasy.wear.weapon, 'foil'); assert.strictEqual(M.heroHit(s), 1); assert.strictEqual(M.act(s, 'buyKit', 'foil').ok, false);
  assert.strictEqual(M.act(s, 'buyKit', 'rhinestone').ok, false); s.fantasy.xp = M.xpFor(4); var h = M.maxHp(s);
  assert.ok(M.act(s, 'buyKit', 'rhinestone').ok); assert.strictEqual(s.fantasy.wear.weapon, 'rhinestone'); assert.ok(M.act(s, 'buyKit', 'caps').ok); assert.strictEqual(M.maxHp(s), h); assert.strictEqual(s.cave.hp, h); assert.strictEqual(M.resist(s), 0.4);   // gear blocks damage, never adds hearts
  assert.strictEqual(M.act(s, 'wearKit', 'armor', 'foil').ok, false); assert.strictEqual(M.act(s, 'wearKit', 'armor', 'vest').ok, false);
  s.realm.foe = { id: 'w0', kind: 'golem', boss: false }; s.cave.foeHp = 20; assert.strictEqual(M.act(s, 'wearKit', 'armor', null).ok, false);   // not in battle
  var hp = s.cave.hp; M.act(s, 'caveFight', 'attack', 0.5); assert.strictEqual(s.cave.hp, hp - 1); assert.strictEqual(s.cave.foeHp, 20 - (2 + 1 + M.heroHit(s)));   // a golem hits for 2; the armor blocks 40%, so 1 now and 0.4 carried over
  s.realm.foe = null; assert.ok(M.act(s, 'wearKit', 'armor', null).ok); assert.ok(s.cave.hp <= M.maxHp(s));
  var v = M.validate(JSON.parse(JSON.stringify(s))).state; assert.deepStrictEqual(v.fantasy.wear, s.fantasy.wear); assert.deepStrictEqual(v.fantasy.kit, s.fantasy.kit);
  s.fantasy.coins = 0; assert.strictEqual(M.act(s, 'buyKit', 'button').ok, false);
});
function shopAt(s, who) { var h = M.realmHere(s).houses.filter(function (q) { return q.who === who; })[0]; assert.ok(M.act(s, 'realmStep', h.x + 2.5, h.y + 1.5).ok); }
function won(s) { [0, 1, 2, 3, 4].forEach(function (n) { s.realm.opened['prize' + n] = 1; }); return s; }   // all five treasures: the secret stairs are open
function dreamer(seed) { var s = M.demo(); s.place = 'home'; s.fantasy.egg = 1; s.cave.seed = seed || 1; assert.ok(M.act(s, 'enterDream', 'warrior').ok); return s; }
test('the realm: the same seed makes the same world, with six lands, three villages, a castle and a two-level cave much bigger than the real one', function () {
  var a = M.realmMap(77, 'world'); for (var i = 0; i < 18; i++) M.realmMap(900 + i, 'world'); var b = M.realmMap(77, 'world'); assert.notStrictEqual(a, b); assert.deepStrictEqual(a, b); assert.notDeepStrictEqual(a.t, M.realmMap(78, 'world').t);
  assert.strictEqual(a.towns.length, 3); assert.strictEqual(a.things.filter(function (q) { return q.type === 'door'; }).length, 5); assert.ok(a.castle); assert.strictEqual(Object.keys(a.b.reduce(function (o, v) { o[v] = 1; return o; }, {})).length, 6);
  assert.ok(M.realmMap(77, 'd1').rooms.length + M.realmMap(77, 'd2').rooms.length > M.caveMap(77).rooms.length * 1.5);
});
test('the realm: everything can be walked to, whatever the seed', function () {
  for (var seed = 1; seed <= 30; seed++) ['world', 'd1', 'd2', 'castle', 'v0', 'v1', 'v2', 'v3', 'v4'].forEach(function (k) {
    var m = M.realmMap(seed * 7919, k), w = m.w, seen = {}, s0 = Math.floor(m.start.y) * w + Math.floor(m.start.x), q = [s0]; seen[s0] = 1; assert.ok(M.realmOpen(m, m.start.x, m.start.y));
    while (q.length) { var i = q.pop(); [1, -1, w, -w].forEach(function (d) { var j = i + d; if (!seen[j] && M.realmOpen(m, j % w, Math.floor(j / w))) { seen[j] = 1; q.push(j); } }); }
    m.things.forEach(function (T) { var c = T.y * w + T.x; assert.ok([1, -1, w, -w].some(function (d) { return seen[c + d]; }), seed + k + T.id); }); m.foes.forEach(function (f) { assert.ok(seen[Math.floor(f.y) * w + Math.floor(f.x)], seed + k + f.id); });
  });
});
test('the realm: the ruler, the dragon, the Magic Key and the five star-door dungeons', function () {
  var s = dreamer(5), go = function (map, T, dy) { s.realm.map = map; s.realm.x = T.x + 0.5; s.realm.y = T.y + (dy || 1.6); }, th = function (map, type) { return M.realmMap(s.realm.seed, map).things.filter(function (q) { return q.type === type; }); };
  var door = th('world', 'door')[0]; go('world', door); assert.strictEqual(M.act(s, 'realmTouch', door.id).ok, false);   // locked
  go('castle', th('castle', 'ruler')[0]); assert.ok(M.act(s, 'realmTouch', 'ruler').ok); assert.strictEqual(s.realm.royal, 1);
  var cave = th('world', 'cave')[0]; go('world', cave); assert.ok(M.act(s, 'realmTouch', 'cave').ok); assert.strictEqual(s.realm.map, 'd1'); assert.ok(M.missChance(s) > 0);
  var dn = th('d1', 'down')[0]; go('d1', dn); assert.ok(M.act(s, 'realmTouch', dn.id).ok); assert.strictEqual(s.realm.map, 'd2');
  var key = th('d2', 'treasure')[0], boss = M.realmHere(s).foes.filter(function (f) { return f.boss; })[0]; go('d2', key); assert.strictEqual(M.act(s, 'realmTouch', key.id).ok, false);
  assert.ok(M.act(s, 'realmMeet', boss.id).ok); assert.strictEqual(M.act(s, 'realmRun', 0).ok, false); s.cave.foeHp = 1; assert.ok(M.act(s, 'caveFight', 'attack', 0.9, [0.9, 0.9, 0.9, 0.9, 0.9]).ok); assert.ok(s.realm.boss);
  assert.ok(M.act(s, 'realmTouch', key.id).key); assert.ok(s.realm.key);
  th('world', 'door').forEach(function (d, i) { go('world', d); assert.ok(M.act(s, 'realmTouch', d.id).ok); var vk = 'v' + i, pz = th(vk, 'treasure')[0], vb = M.realmHere(s).foes.filter(function (f) { return f.boss; })[0]; assert.strictEqual(s.realm.map, vk); assert.strictEqual(vb.kind, M.VAULTS[i].boss); assert.ok(M.realmHere(s).foes.every(function (f) { return f.boss || M.VAULTS[i].foes.indexOf(f.kind) >= 0; }));
    go(vk, pz); assert.strictEqual(M.act(s, 'realmTouch', pz.id).ok, false); assert.ok(M.act(s, 'realmMeet', vb.id).ok); s.cave.foeHp = 1; M.act(s, 'caveFight', 'attack', 0.9, [0.9, 0.9, 0.9, 0.9, 0.9]); assert.ok(!M.realmLeft(s, vb));
    var r = M.act(s, 'realmTouch', pz.id); assert.strictEqual(r.item, M.BEST_ORDER[i]); assert.ok(s.fantasy.kit[r.item]); assert.strictEqual(M.act(s, 'realmTouch', pz.id).ok, false); var u = th(vk, 'up')[0]; go(vk, u); assert.ok(M.act(s, 'realmTouch', 'up').ok); assert.strictEqual(s.realm.map, 'world'); assert.ok(M.realmOpen(M.realmHere(s), s.realm.x, s.realm.y)); });
  shopAt(s, 'kit'); assert.strictEqual(M.act(s, 'buyKit', 'rainbow').ok, false);   // never for sale
  var v = M.validate(JSON.parse(JSON.stringify(s))).state; assert.deepStrictEqual(v.realm, s.realm); assert.deepStrictEqual(v.fantasy.kit, s.fantasy.kit);
  var lost = JSON.parse(JSON.stringify(s)); lost.realm.x = 0.5; lost.realm.y = 0.5; var f2 = M.validate(lost).state; assert.ok(M.inVillage(f2));   // a bad spot: back to the village
  M.act(s, 'wakeUp'); M.act(s, 'enterDream', 'magician'); assert.ok(s.realm.key && s.realm.opened[door.id]); assert.strictEqual(s.realm.map, 'world');   // the realm is kept from dream to dream
});
test('the realm: creatures beaten stay away for this dream, and Kreos can run from all but the boss', function () {
  var s = dreamer(9), f = M.realmHere(s).foes[0]; M.act(s, 'realmMeet', f.id); assert.ok(M.act(s, 'realmRun', 0.1).ran); assert.ok(M.realmLeft(s, f));
  M.act(s, 'realmMeet', f.id); s.cave.foeHp = 1; M.act(s, 'caveFight', 'attack', 0.9, [0.9, 0.9, 0.9, 0.9, 0.9]); assert.ok(!M.realmLeft(s, f)); M.act(s, 'wakeUp'); M.act(s, 'enterDream', 'warrior'); assert.ok(M.realmLeft(s, f));
});
test('the realm: every time Kreos comes out, the creatures are somewhere else, and always where he can reach them', function () {
  var deal = function (s) { return M.realmFoes(s).map(function (f) { return f.kind + f.x + ',' + f.y; }); }, counts = {};
  [3, 9, 21, 40].forEach(function (seed) {
    var s = dreamer(seed), last = null; for (var i = 0; i < 6; i++) {
      var m = M.realmHere(s), D = deal(s), L = M.realmFoes(s), ids = {}; counts[L.length] = 1; assert.deepStrictEqual(deal(s), D, 'they stay put while he is out');
      assert.deepStrictEqual(M.realmFoes(M.validate(JSON.parse(JSON.stringify(s))).state), L, 'and through a save');
      if (last) assert.ok(D.filter(function (k) { return last.indexOf(k) >= 0; }).length < 4, 'new places'); last = D;
      L.forEach(function (f) { assert.ok(!ids[f.id]); ids[f.id] = 1; assert.ok(M.realmOpen(m, f.x, f.y)); m.towns.forEach(function (T) { assert.ok(!(f.x > T.x - 5 && f.x < T.x + T.w + 5 && f.y > T.y - 5 && f.y < T.y + T.h + 5), 'not by a village'); }); m.things.forEach(function (q) { if (/cave|castle|door/.test(q.type)) assert.ok(Math.hypot(q.x - f.x, q.y - f.y) > 6, 'not right by a door'); }); });
      M.act(s, 'wakeUp'); M.act(s, 'enterDream', 'warrior'); }
  }); assert.ok(Object.keys(counts).length > 6, 'not always as many');
  var b = dreamer(9), f = M.realmFoes(b)[5]; M.act(b, 'realmMeet', f.id); b.cave.foeHp = 1; M.act(b, 'caveFight', 'attack', 0.9, [0.9, 0.9, 0.9, 0.9, 0.9]); var c = M.realmHere(b).things.filter(function (q) { return q.type === 'cave'; })[0], d0 = deal(b); b.realm.x = c.x + 0.5; b.realm.y = c.y + 1.5; assert.ok(M.act(b, 'realmTouch', c.id).ok);
  var up = M.realmHere(b).things.filter(function (q) { return q.type === 'up'; })[0]; b.realm.x = up.x + 0.5; b.realm.y = up.y + 1.5; assert.ok(M.act(b, 'realmTouch', up.id).ok); assert.strictEqual(b.realm.map, 'world'); assert.notDeepStrictEqual(deal(b), d0, 'a trip into the cave is enough'); assert.ok(!M.realmLeft(b, f), 'the beaten one stays gone');
});
test('the dragon egg: guarded by the Crystal Wyrm, carried home, then on the dresser', function () {
  var s = M.demo(); s.cave.seed = 1; s.place = 'forest'; s.woods.at = M.woodsMap(1).cave; s.gear.lantern = 1; M.act(s, 'pickStick'); M.act(s, 'enterCave', 'warrior'); var room = M.caveMap(s.cave.seed).rooms.filter(function (R) { return R.chest; })[0]; assert.strictEqual(M.eggHere(s), false); assert.strictEqual(M.act(s, 'takeEgg').ok, false);
  s.cave.at = room.id; s.cave.foeHp = 1; assert.ok(M.eggHere(s)); assert.strictEqual(M.caveFoe(s), 'wyrm'); assert.strictEqual(M.act(s, 'takeEgg').ok, false);
  s.cave.role = 'explorer'; assert.strictEqual(M.eggHere(s), false); s.cave.role = 'warrior'; M.act(s, 'caveFight', 'attack', 0.5); assert.ok(M.act(s, 'takeEgg').ok); assert.strictEqual(M.eggHere(s), false);
  var v = M.validate(JSON.parse(JSON.stringify(s))).state; assert.ok(v.fantasy.carry && !v.fantasy.egg);
  M.act(s, 'leaveCave'); assert.strictEqual(s.fantasy.egg, 0); assert.ok(M.act(s, 'travel', 'home').egg); assert.ok(s.fantasy.egg && !s.fantasy.carry); assert.ok(M.act(s, 'enterDream', 'warrior').ok);
  v.place = 'pond'; v.cave.at = -1; nextDay0(v); assert.ok(v.fantasy.egg && !v.fantasy.carry);   // or it comes home with him at bedtime
});
test('dragon lore: told in the villages and the castle, and three pages solve the mystery of the egg', function () {
  var s = dreamer(8), town = function (n) { var T = M.realmMap(s.realm.seed, 'world').towns[n]; s.realm.map = 'world'; s.realm.x = T.gate[0] + 0.5; s.realm.y = T.gate[1] + 1.5; }; assert.strictEqual(M.eggName(s), 'mysterious egg');
  town(1); assert.strictEqual(M.act(s, 'realmLore', 'scales').ok, false); assert.ok(M.act(s, 'realmLore', 'glow').ok); assert.strictEqual(M.act(s, 'realmLore', 'glow').ok, false); assert.strictEqual(M.act(s, 'realmLore', 'friend').ok, false);
  town(0); assert.ok(M.act(s, 'realmLore', 'scales').ok); M.act(s, 'wakeUp'); assert.strictEqual(s.fantasy.knows, 0);
  M.act(s, 'enterDream', 'warrior'); s.realm.map = 'd2'; s.realm.foe = { id: 'boss', kind: 'dragon', boss: true }; s.cave.foeHp = 1; M.act(s, 'caveFight', 'attack', 0.5); assert.ok(s.fantasy.lore.friend); assert.strictEqual(M.eggName(s), 'mysterious egg');
  assert.ok(/DRAGON egg/.test(M.act(s, 'wakeUp').msg)); assert.strictEqual(M.eggName(s), 'dragon egg'); var v = M.validate(JSON.parse(JSON.stringify(s))).state; assert.deepStrictEqual(v.fantasy.lore, s.fantasy.lore); assert.strictEqual(v.fantasy.knows, s.fantasy.knows);
});
test('creatures keep up with Kreos: tougher as he levels, fewer weak ones, and a few tough ones', function () {
  var s = dreamer(21), all = M.realmFoes(s).length, kinds = function () { return M.realmFoes(s).map(function (f) { return M.CREATURES[f.kind]; }); }, tough = function (L) { return L.filter(function (K) { return K.tough; }).length; };
  assert.ok(all > 55 && all < 92, 'about the usual number: ' + all); assert.strictEqual(tough(kinds()), 0); var last = all + 1, hp = M.foeHp(s, 'puff'), weak = function (L) { return L.filter(function (K) { return K.xp <= 9 && !K.tough; }).length / L.length; }, w0 = weak(kinds());
  [6, 9, 12].forEach(function (lv) { s.fantasy.xp = M.xpFor(lv); s.realm.lv = lv; var L = kinds(), n = tough(L); assert.ok(L.length < last, lv + ': ' + L.length); last = L.length; assert.ok(n > 2 && n < L.length * 0.6, lv + ': ' + n + '/' + L.length); assert.deepStrictEqual(M.realmFoes(s), M.realmFoes(s)); });
  assert.ok(weak(kinds()) < w0); assert.ok(M.foeHp(s, 'puff') > hp && M.foeHit(s, 'puff') > M.CREATURES.puff.hit);
});
test('a big move is announced: guarding stops it and leaves the creature dizzy, not guarding hurts', function () {
  var go = function (move) { var s = dreamer(4); s.realm.foe = { id: 'w0', kind: 'brute', boss: false }; s.cave.foeHp = 40; s.cave.hp = 9; var r = M.act(s, 'caveFight', 'attack', 0.5, [0, 0, 1, 1, 1, 0]); assert.ok(s.cave.wind && /winding up/.test(r.msg)); assert.strictEqual(s.cave.hp, 9); if (move === 'guard') { M.act(s, 'caveFight', 'guard', 0.5, [0, 0, 1, 1, 1, 1]); assert.strictEqual(s.cave.hp, 9); assert.ok(s.cave.dizzy); } var h = s.cave.foeHp; M.act(s, 'caveFight', 'attack', 0.9, [0, 0, 1, 1, 1, 1]); return [h - s.cave.foeHp, s.cave.hp]; };
  var a = go('guard'), b = go('attack'); assert.ok(a[0] > b[0]); assert.ok(a[1] > b[1]);
});
test('debug box gives fantasy coins, pieces, parts, potions, companions and a full bestiary', function () {
  var s = M.newState();
  assert.ok(M.debugJump(s, 'fantasy coins 50').ok); assert.strictEqual(s.fantasy.coins, 50);
  assert.ok(M.debugJump(s, 'pieces 4').ok); assert.strictEqual(s.fantasy.pieces.wyrm, 4);
  assert.ok(M.debugJump(s, 'sprite pieces 2').ok); assert.strictEqual(s.fantasy.pieces.sprite, 6);
  assert.ok(M.debugJump(s, 'foil wings').ok); assert.strictEqual(s.fantasy.parts.wings, 1);
  assert.ok(M.debugJump(s, 'potion 2').ok); assert.strictEqual(s.fantasy.potions, 2);
  assert.ok(M.debugJump(s, 'companion wyrm').ok); assert.strictEqual(s.fantasy.pals[0].kind, 'wyrm');
  assert.ok(M.debugJump(s, 'bestiary').ok); assert.strictEqual(Object.keys(s.fantasy.met).length, M.BEASTS.length);
  var eggs = s.inv.eggs; assert.strictEqual(s.fantasy.egg, 0); assert.ok(M.debugJump(s, 'dragon egg').ok); assert.strictEqual(s.fantasy.egg, s.day); assert.strictEqual(s.inv.eggs, eggs);   // not a duck egg
  assert.ok(M.debugJump(s, 'eggs 5').ok); assert.strictEqual(s.inv.eggs, eggs + 5);
  var back = M.validate(JSON.parse(JSON.stringify(s))); assert.strictEqual((back.state || back).fantasy.egg, s.day);
  var v = M.validate(JSON.parse(JSON.stringify(s))); assert.ok(v.ok); assert.strictEqual(v.state.fantasy.pals[0].name, 'Twinkle'); assert.strictEqual(v.state.fantasy.coins, 50);
  var old = JSON.parse(JSON.stringify(M.newState())); delete old.fantasy; var v2 = M.validate(old); assert.ok(v2.ok); assert.strictEqual(v2.state.fantasy.buddy, -1);   // older saves
});

test('gear blocks damage instead of adding hearts, and the blocked share adds up over many hits', function () {
  var s = M.newState(), c = { hp: 50 }; assert.strictEqual(M.maxHp(s), M.CAVE.hp);
  M.KIT_ORDER.concat(M.BEST_ORDER).forEach(function (k) { assert.ok(!M.KIT[k].hp, k + ' should not add hearts'); });
  s.fantasy.wear.armor = 'caps'; assert.strictEqual(M.maxHp(s), M.CAVE.hp); assert.strictEqual(M.resist(s), 0.4);
  s.fantasy.wear.armor = 'dragonmail'; s.fantasy.wear.charm = 'glow'; assert.strictEqual(M.maxHp(s), M.CAVE.hp); assert.ok(Math.abs(M.resist(s) - 0.7) < 1e-9);
});
test('the knights’ path: a secret stair in the Rootwork, a map made at random once and then kept, and a masked knight to free', function () {
  var s = won(dreamer(5)), R = s.realm, v0 = M.realmMap(R.seed, 'v0'), st = v0.things.filter(function (q) { return q.type === 'stair'; })[0];
  assert.ok(st, 'the Rootwork has a secret stair'); [1, 2, 3, 4].forEach(function (n) { var vm = M.realmMap(R.seed, 'v' + n), sn = vm.things.filter(function (q) { return q.type === 'stair'; })[0]; assert.ok(sn && sn.n === n, 'star dungeon ' + n + ' has its stair'); assert.ok(M.realmOpen(vm, sn.x + 0.5, sn.y + 1.6)); });
  R.map = 'v0'; R.x = st.x - 0.5; R.y = st.y + 1.6; assert.ok(M.realmOpen(v0, R.x, R.y), 'Kreos can stand by the stair');
  var r = M.act(s, 'realmTouch', st.id); assert.ok(r.ok, r.msg); assert.strictEqual(R.map, 'k0'); var seed = R.kseed.k0; assert.ok(seed >= 1);
  var k = M.realmHere(s); assert.ok(k.path >= 5); assert.ok(M.realmOpen(k, R.x, R.y));
  var boss = k.foes.filter(function (f) { return f.boss; })[0]; assert.strictEqual(boss.kind, 'thrall');
  // the map stays put: same seed after a save and load, and the same rooms
  var v = M.validate(JSON.parse(JSON.stringify(s))).state; assert.strictEqual(v.realm.kseed.k0, seed); assert.strictEqual(v.realm.map, 'k0'); assert.deepStrictEqual(M.realmHere(v).rooms, k.rooms);
  // going down again keeps the seed
  var up = k.things.filter(function (q) { return q.type === 'up'; })[0]; R.x = up.x + 0.5; R.y = up.y + 1.6; assert.ok(M.act(s, 'realmTouch', 'up').ok); assert.strictEqual(R.map, 'v0');
  assert.ok(M.act(s, 'realmTouch', st.id).ok); assert.strictEqual(R.kseed.k0, seed);
  // the treasure waits for the knight to be freed
  var tr = k.things.filter(function (q) { return q.type === 'treasure'; })[0]; R.x = tr.x + 0.5; R.y = tr.y + 1.6; assert.strictEqual(M.act(s, 'realmTouch', tr.id).ok, false);
  R.beaten.k0knight = 1; var h = M.maxHp(s); r = M.act(s, 'realmTouch', tr.id); assert.ok(r.ok, r.msg); assert.strictEqual(s.fantasy.wear.charm, 'crest'); assert.strictEqual(M.maxHp(s), h); assert.ok(M.resist(s) > 0);
  v = M.validate(JSON.parse(JSON.stringify(s))).state; assert.ok(v.fantasy.kit.crest); assert.strictEqual(v.fantasy.wear.charm, 'crest');
});
test('every knights’ path can be walked from the stair to the knight, whatever the seed', function () {
  for (var sd = 1; sd < 60; sd++) { var m = M.knightsMap(sd * 7919, 'k' + sd % 5), seen = {}, Q = [[Math.floor(m.start.x), Math.floor(m.start.y)]], boss = m.foes.filter(function (f) { return f.boss; })[0];
    seen[Q[0]] = 1; while (Q.length) { var p = Q.shift(); [[1, 0], [-1, 0], [0, 1], [0, -1]].forEach(function (d) { var x = p[0] + d[0], y = p[1] + d[1]; if (!seen[[x, y]] && M.realmOpen(m, x + 0.5, y + 0.5)) { seen[[x, y]] = 1; Q.push([x, y]); } }); }
    assert.ok(seen[[Math.floor(boss.x), Math.floor(boss.y)]], 'seed ' + sd + ': the knight can be reached'); assert.ok(m.path >= 5, 'seed ' + sd); }
});
test('bigger villages: homes, a stable and two empty lots each, and no walking into a lot', function () {
  var m = M.realmMap(dreamer(3).realm.seed, 'world');
  m.towns.forEach(function (T, n) { var H = m.houses.filter(function (q) { return q.town === n; }); assert.strictEqual(H.filter(function (q) { return q.kind === 'lot'; }).length, n ? 2 : 1, 'the blacksmith took one of Foldover’s'); if (!n) assert.strictEqual(H.filter(function (q) { return q.who === 'smith'; }).length, 1); assert.strictEqual(H.filter(function (q) { return q.kind === 'stable'; }).length, 1); assert.ok(H.filter(function (q) { return q.kind === 'home' && !q.who; }).length >= 2); });
  m.houses.filter(function (q) { return q.kind === 'lot'; }).forEach(function (q) { for (var yy = 0; yy < 4; yy++) for (var xx = 0; xx < 5; xx++) assert.ok(!M.realmOpen(m, q.x + xx + 0.5, q.y - yy + 0.5)); });
});
test('companions grow: experience from battles they help win, training at a village stable, and up to level 5', function () {
  var s = dreamer(4), F = s.fantasy; F.pieces.puff = 3; shopAt(s, 'trader'); assert.ok(M.act(s, 'buildPal', 'puff', 'Fluff').ok); var P = F.pals[0], p0 = M.palPower(P);
  assert.strictEqual(M.palLevel(P), 1); assert.strictEqual(M.act(s, 'trainPal', 0).ok, false, 'only at a stable');
  var st = M.realmHere(s).houses.filter(function (q) { return q.who === 'stable' && q.town === 0; })[0]; assert.ok(st); assert.ok(M.act(s, 'realmStep', st.x + 2.5, st.y + 1.5).ok); assert.strictEqual(M.realmNear(s), 'stable');
  F.coins = 0; assert.strictEqual(M.act(s, 'trainPal', 0).ok, false, 'training costs coins'); F.coins = 500;
  assert.ok(M.act(s, 'trainPal', 0).ok); assert.strictEqual(P.xp, 15); assert.ok(M.act(s, 'trainPal', 0).ok); assert.strictEqual(M.palLevel(P), 2); assert.strictEqual(M.palPower(P), p0 + 1);
  for (var n = 0; n < 40; n++) M.act(s, 'trainPal', 0); assert.strictEqual(M.palLevel(P), 5); assert.strictEqual(M.palPower(P), p0 + 4); assert.strictEqual(M.act(s, 'trainPal', 0).ok, false);
  var v = M.validate(JSON.parse(JSON.stringify(s))).state; assert.strictEqual(M.palLevel(v.fantasy.pals[0]), 5);
  // a battle won with the companion's help
  var s2 = dreamer(4); s2.fantasy.pieces.puff = 3; shopAt(s2, 'trader'); M.act(s2, 'buildPal', 'puff'); var f = M.realmFoes(s2)[0]; s2.realm.x = f.x; s2.realm.y = f.y; s2.place = 'village';
  assert.ok(M.act(s2, 'realmMeet', f.id).ok); s2.cave.foeHp = 1; s2.cave.summoned = true; var r = M.act(s2, 'caveFight', 'attack', 0.5); assert.ok(s2.fantasy.pals[0].xp > 0, r.msg);
});
test('a charm holder: up to three charms at once, each counted once', function () {
  var s = dreamer(4), F = s.fantasy; s.fantasy.xp = M.xpFor(6); shopAt(s, 'kit'); F.coins = 1000;
  assert.ok(M.act(s, 'buyKit', 'button').ok); assert.strictEqual(F.wear.charm, 'button'); F.kit.glow = 1; F.kit.crest = 1;
  assert.strictEqual(M.act(s, 'wearKit', 'charm2', 'glow').ok, false, 'needs the holder');
  assert.ok(M.act(s, 'buyKit', 'holder').ok); assert.ok(F.kit.holder);
  assert.ok(M.act(s, 'wearKit', 'charm2', 'glow').ok); assert.ok(M.act(s, 'wearKit', 'charm3', 'crest').ok);
  assert.ok(Math.abs(M.resist(s) - 0.25) < 1e-9, 'glow and crest both count'); assert.ok(M.act(s, 'wearKit', 'charm3', 'glow').ok); assert.strictEqual(F.wear.charm2, null, 'one charm, one pocket');
  var v = M.validate(JSON.parse(JSON.stringify(s))).state; assert.strictEqual(v.fantasy.wear.charm3, 'glow'); assert.strictEqual(v.fantasy.wear.charm, 'button');
});
test('the knights’ path is all mini bosses, a different one in each room', function () {
  for (var sd = 1; sd < 30; sd++) { var pk = 'k' + sd % 5, m = M.knightsMap(sd * 104729, pk), f = m.foes.filter(function (q) { return !q.boss; }); assert.ok(f.every(function (q) { return M.CREATURES[q.kind].tough; }), 'seed ' + sd); assert.ok(f.every(function (q) { return M.PATH_MINIS[pk].indexOf(q.kind) >= 0 || q.kind === M.PATH_GATE[pk]; }), 'only the path’s own mini bosses'); assert.ok(f.some(function (q) { return q.kind === M.PATH_GATE[pk]; })); assert.strictEqual(new Set(f.map(function (q) { return q.kind; })).size, f.length); }
});
test('mini bosses on a knights’ path are stronger than the same ones out in the realm, and worth more', function () {
  var s = dreamer(4), hp = M.foeHp(s, 'ogre'), hit = M.foeHit(s, 'ogre'); s.realm.map = 'k0'; s.place = 'village';
  assert.strictEqual(M.foeHp(s, 'ogre'), Math.round(hp * 1.6)); assert.strictEqual(M.foeHit(s, 'ogre'), hit + 1); s.realm.map = 'world'; assert.strictEqual(M.foeHp(s, 'ogre'), hp);
  s.realm.map = 'k0'; var kh = M.foeHp(s, 'thrall'); s.realm.map = 'world'; assert.strictEqual(M.foeHp(s, 'thrall'), kh, 'the knight is set on its own');
});
test('the path’s own mini bosses have names of their own: the Sogworks still has its Gloopsnapper', function () {
  assert.strictEqual(M.CREATURES.snapper.name, 'Gloopsnapper'); assert.ok(M.CREATURES.snapper.boss);
  var src = require('fs').readFileSync(__dirname + '/../model.js', 'utf8'); [].concat.apply(['thrall'], Object.keys(M.PATH_MINIS).map(function (k) { return M.PATH_MINIS[k].concat([M.PATH_GATE[k]]); })).forEach(function (k) { assert.strictEqual(src.split('\n    ' + k + ': {').length, 2, k + ' is defined once'); });
});
test('every star dungeon has its knights’ path, its own knight to free and its own charm', function () {
  var s = won(dreamer(5)), R = s.realm, F = s.fantasy; F.kit.holder = 1;
  [0, 1, 2, 3, 4].forEach(function (n) { var vm = M.realmMap(R.seed, 'v' + n), st = vm.things.filter(function (q) { return q.type === 'stair'; })[0]; R.map = 'v' + n; R.x = st.x - 0.5; R.y = st.y + 1.6;
    assert.ok(M.act(s, 'realmTouch', st.id).ok); assert.strictEqual(R.map, 'k' + n); assert.ok(R.kseed['k' + n] >= 1); var k = M.realmHere(s), tr = k.things.filter(function (q) { return q.type === 'treasure'; })[0];
    R.beaten['k' + n + 'knight'] = 1; R.x = tr.x + 0.5; R.y = tr.y + 1.6; var r = M.act(s, 'realmTouch', tr.id); assert.ok(r.ok, r.msg); assert.ok(F.kit[M.PATH_KIT[n]]); });
  assert.strictEqual(['charm', 'charm2', 'charm3'].filter(function (q) { return F.wear[q]; }).length, 3, 'the holder fills up');
  assert.ok(M.debugJump(s, 'reset knight 3').ok); assert.ok(!R.beaten.k2knight && R.beaten.k1knight); assert.ok(M.debugJump(s, 'reset knights').ok); assert.ok(!R.beaten.k1knight && !F.kit.crest);
});
test('potions by the handful: 1, 5, 10 or as many as the coins buy, up to 999', function () {
  var s = dreamer(4), F = s.fantasy; shopAt(s, 'trader'); F.coins = 100; F.potions = 2; var c = M.POTION.cost;
  assert.ok(M.act(s, 'buyFantasy', 'potion', 5).ok); assert.strictEqual(F.potions, 7); assert.strictEqual(F.coins, 100 - 5 * c);
  assert.strictEqual(M.act(s, 'buyFantasy', 'potion', 1000).ok, false, 'not without the coins');
  var left = F.coins; assert.ok(M.act(s, 'buyFantasy', 'potion', 'max').ok); assert.strictEqual(F.potions, 7 + Math.floor(left / c)); assert.strictEqual(F.coins, left % c);
  F.coins = 1e5; F.potions = 995; assert.ok(M.act(s, 'buyFantasy', 'potion', 'max').ok); assert.strictEqual(F.potions, 999); assert.strictEqual(M.act(s, 'buyFantasy', 'potion', 1).ok, false);
  F.potions = 0; assert.ok(M.act(s, 'buyFantasy', 'potion').ok); assert.strictEqual(F.potions, 1, 'one when no number is given');
});
test('freed Star Knights go back to the castle one at a time: when the next is freed, and the last when Kreos leaves its path', function () {
  var s = won(dreamer(5)), R = s.realm, free = function (n) { var vm = M.realmMap(R.seed, 'v' + n), st = vm.things.filter(function (q) { return q.type === 'stair'; })[0]; R.map = 'v' + n; R.x = st.x - 0.5; R.y = st.y + 1.6; M.act(s, 'realmTouch', st.id);
    var b = M.realmHere(s).foes.filter(function (f) { return f.boss; })[0]; R.x = b.x; R.y = b.y; assert.ok(M.act(s, 'realmMeet', b.id).ok); s.cave.foeHp = 1; s.cave.hp = 99; M.act(s, 'caveFight', 'attack', 0.5); assert.ok(R.beaten['k' + n + 'knight']); };
  free(0); assert.ok(!M.knightHome(R, 0), 'stays in the hall for now');
  var up = M.realmHere(s).things.filter(function (q) { return q.type === 'up'; })[0]; R.x = up.x + 0.5; R.y = up.y + 1.6; M.act(s, 'realmTouch', 'up'); assert.ok(!M.knightHome(R, 0), 'still there after Kreos leaves');
  free(1); assert.ok(M.knightHome(R, 0), 'the first goes home once the second is free'); assert.ok(!M.knightHome(R, 1));
  free(3); free(2); assert.deepStrictEqual(M.knightOrder(R), [0, 1, 3, 2]); assert.ok(M.knightHome(R, 3) && !M.knightHome(R, 2));
  free(4); assert.ok(M.knightHome(R, 2) && !M.knightHome(R, 4)); up = M.realmHere(s).things.filter(function (q) { return q.type === 'up'; })[0]; R.x = up.x + 0.5; R.y = up.y + 1.6; M.act(s, 'realmTouch', 'up'); assert.ok(M.knightHome(R, 4), 'the last goes home once Kreos leaves');
  var v = M.validate(JSON.parse(JSON.stringify(s))).state; assert.deepStrictEqual(M.knightOrder(v.realm), [0, 1, 3, 2, 4]); assert.ok(M.knightHome(v.realm, 4));
});
test('charms from one list: tap to put on or take off, three at most with the holder', function () {
  var s = dreamer(4), F = s.fantasy; ['button', 'glow', 'crest', 'frostfeather'].forEach(function (k) { F.kit[k] = 1; });
  assert.ok(M.act(s, 'toggleCharm', 'button').ok); assert.ok(M.act(s, 'toggleCharm', 'glow').ok); assert.strictEqual(F.wear.charm, 'glow', 'one at a time without a holder: swapped');
  F.kit.holder = 1; assert.ok(M.act(s, 'toggleCharm', 'crest').ok); assert.ok(M.act(s, 'toggleCharm', 'frostfeather').ok);
  assert.strictEqual(M.act(s, 'toggleCharm', 'button').ok, false, 'three pockets, all full'); assert.ok(M.act(s, 'toggleCharm', 'crest').ok, 'off again'); assert.ok(M.act(s, 'toggleCharm', 'button').ok);
  var worn = ['charm', 'charm2', 'charm3'].map(function (q) { return F.wear[q]; }).sort(); assert.deepStrictEqual(worn, ['button', 'frostfeather', 'glow']);
  assert.strictEqual(M.act(s, 'toggleCharm', 'rainbow').ok, false, 'only charms Kreos has');
});
test('a knight’s charm is strongest in its own land: +2 hits each, in the world’s land or its star dungeon', function () {
  var s = dreamer(4), F = s.fantasy, R = s.realm, m = M.realmHere(s); F.kit.crest = 1; F.kit.frostfeather = 1; F.kit.holder = 1; F.wear.charm = 'crest'; F.wear.charm2 = 'frostfeather';
  var spot = function (land) { for (var i = 0; i < m.w * m.h; i++) if (M.LANDS[m.b[i]] === land && M.realmOpen(m, i % m.w + 0.5, Math.floor(i / m.w) + 0.5)) return [i % m.w + 0.5, Math.floor(i / m.w) + 0.5]; };
  var f = spot('forest'); R.x = f[0]; R.y = f[1]; assert.strictEqual(M.landHere(s), 'forest'); var hit = M.heroHit(s); assert.deepStrictEqual(M.homeCharms(s), ['crest']);
  var d = spot('desert'); R.x = d[0]; R.y = d[1]; assert.strictEqual(M.heroHit(s), hit - 2); assert.deepStrictEqual(M.homeCharms(s), []);
  R.map = 'v2'; assert.deepStrictEqual(M.homeCharms(s), ['frostfeather'], 'the Frostfold Halls are mountain land'); R.map = 'k0'; assert.deepStrictEqual(M.homeCharms(s), ['crest']); R.map = 'castle'; assert.deepStrictEqual(M.homeCharms(s), []);
});
test('the road to the tower: closed until all five knights are home; five seals; over or under; relics; the knights’ charge; out on the far side', function () {
  var s = dreamer(9), R = s.realm, F = s.fantasy, at = function (id) { var T = M.realmHere(s).things.filter(function (q) { return q.id === id; })[0]; R.x = T.x + 0.5; R.y = T.y + 1.4; if (!M.realmOpen(M.realmHere(s), R.x, R.y)) { R.x = T.x - 0.5; R.y = T.y + 0.5; } if (!M.realmOpen(M.realmHere(s), R.x, R.y)) { R.x = T.x + 0.5; R.y = T.y - 0.5; } return M.act(s, 'realmTouch', id); };
  R.map = 'world'; assert.strictEqual(at('pass').ok, false, 'rubble until the knights are home');
  [0, 1, 2, 3, 4].forEach(function (n) { R.beaten['k' + n + 'knight'] = 1; }); R.kfreed = [0, 1, 2, 3, 4]; R.allHome = true; assert.ok(M.allKnightsHome(R));
  assert.ok(at('pass').ok); assert.strictEqual(R.map, 'stargate'); assert.strictEqual(at('over').ok, false, 'the seals first');
  [0, 1, 2, 3, 4].forEach(function (n) { assert.ok(at('seal' + n).ok); }); assert.ok(M.passOpen(R));
  assert.ok(at('under').ok); assert.strictEqual(R.map, 'deeps'); var seed = R.kseed.deeps; assert.ok(seed >= 1);
  assert.ok(at('relic_lantern').ok); assert.ok(R.relics.lantern); var coins = F.coins; assert.ok(at('relic_lantern').ok); assert.strictEqual(F.coins, coins, 'a relic counts once');
  // the knights' charge: once per battle, only on the road
  var f = M.realmFoes(s).filter(function (q) { return !q.boss; })[0]; R.x = f.x; R.y = f.y; assert.ok(M.act(s, 'realmMeet', f.id).ok); var hp = s.cave.foeHp; assert.strictEqual(M.act(s, 'caveFight', 'knights', 0.5).ok, false, 'no team, no charge'); R.party = [0, 1, 2, 3, 4]; assert.ok(M.act(s, 'caveFight', 'knights', 0.5).ok); assert.ok(s.cave.foeHp < hp || !R.foe); if (R.foe) assert.strictEqual(M.act(s, 'caveFight', 'knights', 0.5).ok, false);
  R.foe = null; assert.strictEqual(at('exit').ok, false, 'the Hollow King first'); R.beaten.deepsboss = 1; assert.ok(at('exit').ok); assert.strictEqual(R.map, 'farside'); assert.ok(R.crossed);
  assert.strictEqual(at('lookout').again, false, 'the first look is the whole scene'); assert.strictEqual(at('lookout').again, true, 'after that, straight to the wide view'); assert.ok(M.validate(JSON.parse(JSON.stringify(s))).state.realm.looked, 'and it is remembered'); R.map = 'castle'; assert.ok(at('ruler').ok); assert.ok(R.told, 'Inchworth tells what lies ahead'); assert.ok(M.validate(JSON.parse(JSON.stringify(s))).state.realm.told); R.map = 'farside'; assert.ok(at('from_heights').ok); assert.strictEqual(R.map, 'heights', 'the other way is still open from the far side');
  var v = M.validate(JSON.parse(JSON.stringify(s))).state; assert.strictEqual(v.realm.kseed.deeps, seed); assert.ok(v.realm.relics.lantern && v.realm.crossed && M.passOpen(v.realm)); assert.strictEqual(v.realm.map, 'heights');
  R.map = 'world'; s.place = 'village'; var w = M.realmFoes(s)[0]; R.x = w.x; R.y = w.y; R.party = [0, 1]; M.act(s, 'realmMeet', w.id); s.cave.foeHp = 200; assert.ok(M.act(s, 'caveFight', 'knights', 0.5).ok, 'out in the realm too'); assert.strictEqual(M.act(s, 'caveFight', 'knights', 0.5).ok, false, 'once per battle');
});
test('every part of the High Pass and the Deep Road can be walked to, whatever the seed', function () {
  for (var sd = 1; sd < 40; sd++) ['heights', 'deeps'].forEach(function (k) { var m = M.realmMap(sd * 7717, k), seen = {}, Q = [[Math.floor(m.start.x), Math.floor(m.start.y)]]; seen[Q[0]] = 1;
    while (Q.length) { var p = Q.shift(); [[1, 0], [-1, 0], [0, 1], [0, -1]].forEach(function (d) { var x = p[0] + d[0], y = p[1] + d[1]; if (!seen[[x, y]] && M.realmOpen(m, x + 0.5, y + 0.5)) { seen[[x, y]] = 1; Q.push([x, y]); } }); }
    m.things.forEach(function (t) { assert.ok([[0, 1], [1, 0], [-1, 0], [0, -1], [1, 1], [-1, 1], [1, -1], [-1, -1]].some(function (d) { return seen[[t.x + d[0], t.y + d[1]]]; }), k + ' ' + sd + ': ' + t.id); });
    m.foes.forEach(function (f) { assert.ok(seen[[Math.floor(f.x), Math.floor(f.y)]], k + ' ' + sd + ': ' + f.id); }); });
});
test('the road to the tower: every way out is a passage with a signpost near it, and arriving never lands Kreos in a wall', function () {
  for (var sd = 1; sd < 30; sd++) ['stargate', 'heights', 'deeps', 'farside'].forEach(function (k) { var m = M.realmMap(sd * 7717, k), ways = m.things.filter(function (t) { return /^(trailback|trailexit|route)$/.test(t.type); }), signs = m.things.filter(function (t) { return t.type === 'sign'; });
    assert.ok(M.realmOpen(m, m.start.x, m.start.y), k + ' start'); assert.strictEqual(signs.length, ways.length, k + ' ' + sd); signs.forEach(function (t) { assert.ok(t.text); });
    ways.forEach(function (t) { assert.ok(M.realmOpen(m, t.x + 0.5, t.dir === 's' ? t.y - 0.7 : t.y + 1.7), k + ' ' + sd + ': ' + t.id); }); });
});
test('companions: every kind has a way of helping in battle, and each one works', function () {
  Object.keys(M.CREATURES).forEach(function (k) { assert.ok(M.STYLES[M.STYLE_OF[k]], k + ' has no style'); });
  var go = function (kind, hp) { var s = dreamer(3), F = s.fantasy; F.xp = M.xpFor(8); F.pals = [{ kind: kind, xp: 0, name: 'Zip', parts: [], day: 1 }]; F.buddy = 0; var f = M.realmFoes(s).filter(function (q) { return !q.boss; })[0]; s.realm.x = f.x; s.realm.y = f.y; assert.ok(M.act(s, 'realmMeet', f.id).ok); s.cave.foeHp = 200; s.cave.hp = hp || 5; var r = M.act(s, 'caveFight', 'summon', 0.5); assert.ok(r.ok, r.msg); return s; }, hit = function (s) { return M.act(s, 'caveFight', 'attack', 0.5); }, s, a;
  s = go('golem'); assert.strictEqual(200 - s.cave.foeHp, Math.ceil(M.CREATURES.golem.pal.power * 1.5));
  s = go('gargoyle'); hit(s); assert.strictEqual(s.cave.hp, 5, 'the protector took it'); hit(s); assert.ok(s.cave.hp < 5);
  s = go('sprite', 3); assert.strictEqual(s.cave.hp, 5); s = go('spinner'); hit(s); assert.strictEqual(s.cave.hp, 5, 'frozen'); hit(s); assert.ok(s.cave.hp < 5);
  s = go('ghost'); assert.ok(s.cave.dizzy); s = go('bat'); assert.ok(M.act(s, 'caveFight', 'summon', 0.5).ok, 'twice'); assert.strictEqual(M.act(s, 'caveFight', 'summon', 0.5).ok, false);
  s = go('cactus'); a = s.cave.foeHp; M.act(s, 'caveFight', 'guard', 0.5); assert.strictEqual(a - s.cave.foeHp, 2);
  s = go('slime'); s.cave.foeHp = 1; a = s.fantasy.coins; hit(s); assert.ok(s.fantasy.coins - a >= 9);
});
test('the grocery store: market sales bring the tip, it opens the next morning, and buys what grows in the gardens', function () {
  var s = M.demo(); s.time = 0.4; s.place = 'market'; s.grocery = { total: 298, tip: 0, open: 0 }; s.inv.eggs = 3; assert.strictEqual(M.act(s, 'travel', 'garden').ok, false);
  var r = M.act(s, 'sellGood', 'eggs', 1); assert.ok(r.tip, 'the friend tells'); assert.ok(!M.groceryOpen(s)); M.nextDay(s); assert.ok(M.groceryOpen(s), 'the next morning');
  s.day = 100; s.time = 0.4; s.coins = 500; s.inv.materials = 20; s.pond.welfare = 90; s.place = 'garden'; ['veg', 'flowers'].forEach(function (k) { assert.ok(M.act(s, 'buildGarden', k).ok); }); assert.strictEqual(M.act(s, 'buildGarden', 'veg').ok, false); assert.ok(s.garden.order, 'an order to grow for');
  s.place = 'shops'; assert.strictEqual(M.act(s, 'buySeeds', 'kale', 1).ok, false, 'not in summer'); assert.ok(M.act(s, 'buySeeds', 'tomatoes', 6).ok); s.place = 'garden'; assert.strictEqual(M.act(s, 'plantBed', 'flowers', 0, 'tomatoes').ok, false); assert.ok(M.act(s, 'plantBed', 'veg', 0, 'tomatoes').ok); assert.ok(M.act(s, 'plantAll', 'veg', 'tomatoes').ok); assert.strictEqual(s.garden.seeds.tomatoes, 0);
  s.today = s.today || {}; s.place = 'garden'; M.act(s, 'waterGarden', 'veg'); s.garden.veg.beds[0].w = true; s.garden.veg.beds[1].w = false; var g0 = s.garden.veg.beds[0].g; M.nextDay(s); assert.ok(s.garden.veg.beds[0].g - g0 >= 2, 'watered plants grow'); assert.strictEqual(s.garden.veg.beds[0].w, false);
  s.garden.veg.beds.forEach(function (b) { b.g = 99; }); s.place = 'garden'; assert.ok(M.act(s, 'pickBed', 'veg', 0).ok); assert.ok(M.act(s, 'pickGarden', 'veg').ok); assert.strictEqual(s.garden.crops.tomatoes, 18); s.time = 0.4; s.place = 'shops';
  assert.ok(!M.act(s, 'sellCrop', 'tomatoes', 1).ok, 'the grocer only takes orders; the rest is sold at the stall');
  s.garden.order = { until: s.day + 5, items: { tomatoes: 6 }, got: {} }; var c0 = s.coins, pays = M.orderPays(s.garden.order); assert.ok(M.act(s, 'fillOrder').ok); assert.strictEqual(s.coins - c0, pays); s.place = 'market'; assert.ok(M.act(s, 'sellCrop', 'tomatoes', 'all').ok); s.place = 'shops'; assert.ok(M.cropPrice(s, 'tomatoes') < M.CROPS.tomatoes.price);
  s.garden.veg.beds[2] = { k: 'carrots', g: 3, w: true, c: true }; s.garden.seeds.corn = 2; var v = M.validate(JSON.parse(JSON.stringify(s))).state; assert.deepStrictEqual(v.garden.veg, s.garden.veg); assert.strictEqual(v.garden.seeds.corn, 2); assert.ok(M.groceryOpen(v));
  s.day = 274; M.nextDay(s); assert.ok(s.garden.veg.beds.every(function (b) { return !b; }), 'frost'); s.place = 'garden'; assert.strictEqual(M.act(s, 'plantAll', 'veg', 'corn').ok, false);
  M.CROP_ORDER.forEach(function (k) { var C = M.CROPS[k]; assert.ok(C.gives * C.price > C.seed * 2, k + ' is worth growing'); });
});
test('the barn: expensive, goes up a little every dry day, and then waters the beds', function () {
  var s = M.demo(); s.time = 0.4; s.day = 100; s.grocery = { total: 300, tip: 90, open: 91 }; s.place = 'garden'; s.coins = 700; s.inv.materials = 40; assert.strictEqual(M.barnStep(s), -1); assert.strictEqual(M.act(s, 'buyBarn').ok, false, 'not enough coins');
  s.coins = 900; assert.ok(M.act(s, 'buyBarn').ok); assert.strictEqual(s.coins, 100); assert.strictEqual(s.inv.materials, 15); assert.strictEqual(M.act(s, 'buyBarn').ok, false); var steps = {}, n = 0;
  while (!s.garden.barn.done && n < 40) { steps[M.barnStep(s)] = 1; M.nextDay(s); n++; if (n === 3) assert.deepStrictEqual(M.validate(JSON.parse(JSON.stringify(s))).state.garden.barn, s.garden.barn); } assert.ok(n >= M.BARN.days, n + ' days'); assert.deepStrictEqual(Object.keys(steps), ['0', '1', '2', '3']); assert.strictEqual(M.barnStep(s), 4);
  s.garden.veg = { built: 1, beds: [{ k: 'corn', g: 0, w: false, c: false }, null, null, null, null, null] }; M.nextDay(s); assert.ok(s.garden.veg.beds[0].g >= 2, 'watered by the barn');
});
test('the passage to the wastelands: by the east edge on every map, reachable', function () {
  for (var sd = 1; sd < 60; sd++) { var m = M.realmMap(sd * 7919, 'world'), W = m.wastes; assert.ok(W, 'seed ' + sd); assert.ok(W.x > m.w - 41, 'seed ' + sd + ' x ' + W.x); assert.ok(M.realmOpen(m, W.x + 0.5, W.y + 1.5)); assert.ok(m.things.some(function (q) { return q.id === 'find_tongs' && M.realmOpen(m, q.x + 0.5, q.y + 0.5); }), 'tongs ' + sd);
    var d = M.realmMap(sd * 7919, 'd1'); assert.strictEqual(d.things.filter(function (q) { return q.type === 'find' && M.realmOpen(d, q.x + 0.5, q.y + 0.5); }).length, 3, 'ore ' + sd); }
});
test('the blacksmith: side quests from the start, and the more Kreos helps, the stronger the armor', function () {
  var s = dreamer(1), R = s.realm, F = s.fantasy, w = M.realmMap(R.seed, 'world'), H = w.houses.filter(function (q) { return q.who === 'smith'; })[0], forge = function () { R.map = 'world'; R.x = H.x + 2.5; R.y = H.y + 1.6; }, give = function (k) { forge(); var r = M.act(s, 'realmJobGive', k); assert.ok(r.ok, k + ': ' + r.msg); };
  assert.strictEqual(H.town, 0, 'in Foldover'); assert.strictEqual(M.jobState(s, 'kindling'), 'new'); assert.strictEqual(M.jobState(s, 'spark'), 'later'); forge(); assert.strictEqual(M.act(s, 'realmForge').ok, false, 'not before Inchworth asks');
  ['kindling', 'shoes', 'tongs', 'ore'].forEach(function (k) { var r = M.act(s, 'realmJobTake', k); assert.ok(r.ok, k + ': ' + r.msg); }); assert.strictEqual(M.act(s, 'realmJobGive', 'kindling').ok, false);
  for (var i = 0; i < 4; i++) { var f = M.realmFoes(s).filter(function (q) { return R.beaten[q.id] !== R.trip; })[i]; R.x = f.x; R.y = f.y; assert.ok(M.act(s, 'realmMeet', f.id).ok); s.cave.foeHp = 1; s.cave.hp = 9; M.act(s, 'caveFight', 'attack', 0.5); assert.ok(!R.foe); } give('kindling');
  [1, 2].forEach(function (n) { var T = w.towns[n]; R.x = T.gate[0]; R.y = T.gate[1]; assert.ok(M.act(s, 'realmShoes').ok, T.name); assert.strictEqual(M.act(s, 'realmShoes').ok, false, 'once each'); }); give('shoes');
  var tg = w.things.filter(function (q) { return q.id === 'find_tongs'; })[0]; R.x = tg.x + 0.5; R.y = tg.y + 0.5; assert.ok(M.act(s, 'realmTouch', 'find_tongs').ok); assert.strictEqual(M.act(s, 'realmTouch', 'find_tongs').ok, false); give('tongs');
  R.map = 'd1'; M.realmHere(s).things.filter(function (q) { return q.type === 'find'; }).forEach(function (q) { R.x = q.x + 0.5; R.y = q.y + 0.5; assert.ok(M.act(s, 'realmTouch', q.id).ok); }); give('ore'); assert.strictEqual(M.smithHelps(s), 4);
  R.told = 1; forge(); assert.ok(M.act(s, 'realmForge').ok); assert.strictEqual(F.wear.armor, 'forged'); assert.strictEqual(M.resist(s), 0.7); assert.strictEqual(M.act(s, 'realmForge').ok, false, 'nothing to add yet');
  R.key = 1; R.beaten.v0boss = 1; assert.ok(M.act(s, 'realmJobTake', 'spark').ok); give('spark'); assert.strictEqual(M.resist(s), 0.7, 'not until it’s hammered again'); assert.ok(M.act(s, 'realmForge').ok); assert.strictEqual(M.resist(s), 0.75);
  var v = M.validate(JSON.parse(JSON.stringify(s))).state; assert.deepStrictEqual(v.fantasy.smith, F.smith); assert.strictEqual(v.fantasy.wear.armor, 'forged'); assert.strictEqual(M.resist(v), 0.75);
});
test('the Star Knights team: all, some or none; each one helps in a way of their own', function () {
  var s = dreamer(6), R = s.realm; assert.strictEqual(M.act(s, 'setParty', 0).ok, false, 'not until all five are home');
  [0, 1, 2, 3, 4].forEach(function (n) { R.beaten['k' + n + 'knight'] = 1; }); R.kfreed = [0, 1, 2, 3, 4]; R.allHome = true;
  var res = M.resist(s), hit = M.heroHit(s); assert.ok(M.act(s, 'setParty', 0).ok); assert.ok(Math.abs(M.resist(s) - res - 0.1) < 1e-9, 'Sir Rowan shields');
  assert.ok(M.act(s, 'setParty', 4).ok); assert.strictEqual(M.heroHit(s), hit + 2, 'Sir Bram hits hard'); assert.deepStrictEqual(M.partyOf(s), [0, 4]);
  assert.ok(M.act(s, 'setParty', 0).ok); assert.deepStrictEqual(M.partyOf(s), [4], 'and can stay behind'); assert.strictEqual(Math.abs(M.resist(s) - res) < 1e-9, true);
  var v = M.validate(JSON.parse(JSON.stringify(s))).state; assert.deepStrictEqual(v.realm.party, [4]);
});
test('the wastelands: every place can be walked to, on every map, and only the storm keeps Kreos from the tower', function () {
  for (var sd = 1; sd <= 25; sd++) { var m = M.realmMap(sd * 99991, 'wastes'), w = m.w, walk = function (x, y) { var S = {}, q = [Math.floor(y) * w + Math.floor(x)]; S[q[0]] = 1; while (q.length) { var i = q.pop(); [1, -1, w, -w].forEach(function (d) { var j = i + d; if (!S[j] && M.realmOpen(m, j % w + 0.5, Math.floor(j / w) + 0.5)) { S[j] = 1; q.push(j); } }); } return S; }, out = walk(m.start.x, m.start.y), eye = walk(160.5, 69.8);
    assert.ok(!out[69 * w + 160], 'the storm has no hole in it, map ' + sd); assert.strictEqual(m.things.filter(function (q) { return q.type === 'string'; }).length, 5); assert.strictEqual(m.things.filter(function (q) { return q.type === 'clue'; }).length, 5); assert.strictEqual(m.things.filter(function (q) { return q.type === 'camp'; }).length, 6);
    m.things.forEach(function (T) { var S = T.id === 'towerdoor' || T.id === 'docklamp' ? eye : out; assert.ok([1, -1, w, -w].some(function (d) { return S[T.y * w + T.x + d]; }), T.id + ' on map ' + sd); }); m.foes.forEach(function (f) { assert.ok((f.id === 'wastesboss' ? eye : out)[Math.floor(f.y) * w + Math.floor(f.x)], f.id + ' on map ' + sd); }); }
});
test('the way to the tower: armor and four jobs open the passage, five notes hush the storm', function () {
  var s = dreamer(3), R = s.realm, F = s.fantasy, W = M.realmMap(R.seed, 'world').wastes, at = function (id) { var T = M.realmHere(s).things.filter(function (q) { return q.id === id; })[0]; R.x = T.x + 0.5; R.y = T.y + 1.6; return M.act(s, 'realmTouch', id); };
  var go = function () { R.map = 'world'; R.x = W.x + 0.5; R.y = W.y + 1.6; return M.act(s, 'realmTouch', 'wastes'); }; assert.strictEqual(go().ok, false); R.told = 1; assert.ok(/Starforged Armor/.test(go().msg), 'says what is missing'); F.kit.forged = 1; assert.ok(/4 more jobs/.test(go().msg));
  ['kindling', 'shoes', 'tongs'].forEach(function (k) { F.smith.jobs[k] = { on: 1, n: M.JOBS[k].bits ? Math.pow(2, M.JOBS[k].need) - 1 : M.JOBS[k].need, done: 1 }; }); assert.ok(/1 more job /.test(go().msg)); assert.ok(!M.passageOpen(s)); F.smith.jobs.ore = { on: 1, n: 7, done: 1 }; assert.ok(M.passageOpen(s)); var r = go(); assert.ok(r.ok && r.first, r.msg); assert.strictEqual(R.map, 'wastes');
  assert.ok(at('back').ok); assert.strictEqual(R.map, 'world'); assert.ok(Math.hypot(R.x - W.x - 0.5, R.y - W.y - 1.6) < 0.1); assert.ok(go().ok); assert.strictEqual(at('stormgate').ok, false, 'not without the notes');
  M.WASTE_ORDER.forEach(function (k, i) { assert.ok(at('clue_' + k).ok); assert.strictEqual(at('string_' + k).ok, false, 'the guardian first'); R.beaten['w_' + k] = 1; r = at('string_' + k); assert.ok(r.ok && r.first && r.note === k); assert.strictEqual(M.notesOf(R), i + 1); });
  r = at('stormgate'); assert.ok(r.ok && r.hush); assert.ok(R.y < 71 && M.realmOpen(M.realmHere(s), R.x, R.y)); assert.strictEqual(at('towerdoor').ok, false); R.beaten.wastesboss = 1; r = at('towerdoor'); assert.ok(r.ok && R.tower); assert.ok(r.lines.length > 3);
  F.smith.jobs.buckles = { on: 1, n: 0, done: 0 }; var fo = M.realmFoes(s).filter(function (q) { return !q.boss; })[0]; R.x = fo.x; R.y = fo.y; assert.ok(M.act(s, 'realmMeet', fo.id).ok); s.cave.foeHp = 1; r = M.act(s, 'caveFight', 'attack', 0.5); assert.ok(r.won); assert.strictEqual(F.smith.jobs.buckles.n, 0); assert.ok(!/blacksmith/.test(r.msg), 'no side quests out here');
  var v = M.validate(JSON.parse(JSON.stringify(s))).state.realm; assert.deepStrictEqual([v.notes, v.clues, v.waste, v.hushed, v.tower, v.map], [R.notes, R.clues, R.waste, R.hushed, R.tower, 'wastes']); delete v.notes; var old = JSON.parse(JSON.stringify(s)); ['notes', 'clues', 'waste', 'hushed', 'tower'].forEach(function (k) { delete old.realm[k]; }); delete old.realm.seen.wastes; assert.ok(M.validate(old).state.realm.notes, 'older saves still load');
});
test('creature names read well', function () { assert.strictEqual(M.tidy('Kreos bopped the The Great Snarl: −9. The The Great Snarl hit back.'), 'Kreos bopped the Great Snarl: −9. The Great Snarl hit back.'); assert.strictEqual(M.tidy('An Old Gray jumps out! It hit the Old Gray.'), 'Old Gray jumps out! It hit Old Gray.'); assert.strictEqual(M.tidy('The Ink Blot missed!'), 'The Ink Blot missed!'); });
test('the band: Sir Bram finds the drum, the student writes the beat, the meadow comes back and Sir Bram stays', function () {
  var s = dreamer(4); assert.ok(M.debugJump(s, 'wastes band').ok); var R = s.realm, at = function (id) { var T = M.realmHere(s).things.filter(function (q) { return q.id === id; })[0]; R.x = T.x + 0.5; R.y = T.y + 1.6; return M.act(s, 'realmTouch', id); }, beat = [17, 44, 2];
  assert.strictEqual(M.act(s, 'setParty', 2).ok, false, 'nobody gets left behind out here'); assert.deepStrictEqual(M.partyOf(s), [0, 1, 2, 3, 4]);
  R.party = [0]; assert.ok(!R.band.meadow); at('clue_meadow'); assert.ok(!R.band.meadow, 'the drum waits for Sir Bram'); assert.ok(M.act(s, 'setParty', 4).ok, 'joining is fine'); assert.ok(at('clue_meadow').first); assert.ok(R.band.meadow.got); assert.strictEqual(at('clue_meadow').ok, false, 'only once'); assert.ok(at('clue_threadbare').ok && !R.band.threadbare, 'the others later');
  assert.strictEqual(M.act(s, 'realmBand', 'meadow', beat).ok, false, 'only at the string'); assert.strictEqual(at('string_meadow').compose, 'meadow'); assert.strictEqual(M.act(s, 'realmBand', 'meadow', [1, 0, 0]).ok, false, 'too few beats'); assert.strictEqual(M.act(s, 'realmBand', 'meadow', [1, 999, 0]).ok, false);
  R.lv = 1; var near = function () { return M.realmFoes(s).filter(function (f) { return !f.boss && M.CREATURES[f.kind].region === 1; }).length; }, n0 = near(), h0 = M.heroHit(s), r = M.act(s, 'realmBand', 'meadow', beat); assert.ok(r.ok && r.first && r.lines.length > 3); assert.deepStrictEqual(M.partyOf(s), [0], 'Sir Bram stays'); assert.ok(near() < n0, 'fewer creatures'); assert.strictEqual(M.songHere(s), 'meadow'); assert.strictEqual(M.heroHit(s), h0 - 1, 'only a small boost is left'); assert.strictEqual(M.act(s, 'setParty', 4).ok, false);
  assert.ok(M.act(s, 'realmBand', 'meadow', [17, 12, 128]).ok, 'and it can be changed'); var v = M.validate(JSON.parse(JSON.stringify(s))).state.realm; assert.deepStrictEqual(v.band, R.band); var bad = JSON.parse(JSON.stringify(s)); bad.realm.band.meadow.part = ['x', 2]; assert.strictEqual(M.validate(bad).state.realm.band.meadow.done, 0);
});
test('the band: Dame Sefa and the tambourine, before Sir Bram or after', function () {
  [false, true].forEach(function (first) { var s = dreamer(first ? 8 : 9); assert.ok(M.debugJump(s, 'wastes tambourine').ok); var R = s.realm, at = function (id) { var T = M.realmHere(s).things.filter(function (q) { return q.id === id; })[0]; R.x = T.x + 0.5; R.y = T.y + 1.6; return M.act(s, 'realmTouch', id); }; assert.ok(M.played(R, 'meadow')); if (first) { R.band = {}; R.party = [0, 1, 2, 3, 4]; }
    assert.ok(M.withKnight(s, 1)); assert.ok(at('clue_dustflats').first); assert.strictEqual(at('string_dustflats').compose, 'dustflats'); var r = M.act(s, 'realmBand', 'dustflats', [51, 68, 128]); assert.ok(r.ok && r.first); assert.ok(!M.withKnight(s, 1)); assert.strictEqual(M.songHere(s), 'dustflats'); assert.deepStrictEqual(M.validate(JSON.parse(JSON.stringify(s))).state.realm.band, R.band);
    assert.strictEqual(M.partyOf(s).length, first ? 4 : 3); if (first) { assert.ok(at('clue_meadow').first, 'then Sir Bram'); } });
});
test('the band: Sir Rowan finishes the tune, one note at a time', function () {
  var s = dreamer(11); assert.ok(M.debugJump(s, 'wastes flute').ok); var R = s.realm, at = function (id) { var T = M.realmHere(s).things.filter(function (q) { return q.id === id; })[0]; R.x = T.x + 0.5; R.y = T.y + 1.6; return M.act(s, 'realmTouch', id); }; assert.deepStrictEqual(M.partyOf(s), [0, 2, 3], 'two are in the band already');
  assert.ok(at('clue_stumpwood').first); assert.strictEqual(at('string_stumpwood').compose, 'stumpwood'); var st = M.BAND.stumpwood.start; M.BAND.stumpwood.learn.forEach(function (q) { assert.ok(st[q[0]] >> q[1] & 1, 'the tune he learns is the one he starts from'); }); assert.strictEqual(M.partHits(st), 5);
  assert.strictEqual(M.act(s, 'realmBand', 'stumpwood', st).ok, false, 'not finished'); assert.strictEqual(M.act(s, 'realmBand', 'stumpwood', [256, 64 + 256, 136, 4, 1]).ok, false, 'two notes at once'); assert.strictEqual(M.act(s, 'realmBand', 'stumpwood', [65536, 64, 136, 4, 1]).ok, false);
  var res = M.resist(s), tune = [32768, 64 + 8192, 136 + 1024, 4 + 256, 1], r = M.act(s, 'realmBand', 'stumpwood', tune); assert.ok(r.ok && r.first, r.msg); assert.strictEqual(M.songHere(s), 'stumpwood'); assert.ok(!M.withKnight(s, 0)); assert.ok(M.resist(s) <= res); assert.deepStrictEqual(M.validate(JSON.parse(JSON.stringify(s))).state.realm.band, R.band);
});
test('the band: Sir Hale calls everybody home, with a breath between the notes', function () {
  var s = dreamer(12); assert.ok(M.debugJump(s, 'wastes horn').ok); var R = s.realm, at = function (id) { var T = M.realmHere(s).things.filter(function (q) { return q.id === id; })[0]; R.x = T.x + 0.5; R.y = T.y + 1.6; return M.act(s, 'realmTouch', id); }; assert.deepStrictEqual(M.partyOf(s), [2, 3], 'three are in the band already'); assert.ok(M.partOk('stumpwood', R.band.stumpwood.part));
  assert.ok(at('clue_threadbare').first); assert.strictEqual(at('string_threadbare').compose, 'threadbare'); var B = M.BAND.threadbare; assert.strictEqual(M.partHits(B.start), 4); B.learn.forEach(function (q) { assert.ok(B.start[q[0]] >> q[1] & 1); });
  assert.strictEqual(M.act(s, 'realmBand', 'threadbare', [1 + 256 + 1024 + 4096 + 16384, 0, 0, 68, 16 + 512 + 2048]).ok, false, 'too many to breathe'); var r = M.act(s, 'realmBand', 'threadbare', [1 + 4096, 0, 256, 68, 16]); assert.ok(r.ok && r.first, r.msg); assert.deepStrictEqual(M.partyOf(s), [3], 'only Dame Wren is left'); assert.strictEqual(M.songHere(s), 'threadbare'); assert.deepStrictEqual(M.validate(JSON.parse(JSON.stringify(s))).state.realm.band, R.band);
});
test('the band: Dame Wren plays harmony to the flute, and then the door opens', function () {
  assert.strictEqual(M.blend(0, 1), 'rub'); assert.strictEqual(M.blend(3, 4), 'rub'); assert.strictEqual(M.blend(2, 3), 'sing'); assert.strictEqual(M.blend(0, 4), 'sing'); assert.strictEqual(M.blend(2, 2), 'same');
  var s = dreamer(13); assert.ok(M.debugJump(s, 'wastes fiddle').ok); var R = s.realm, at = function (id) { var T = M.realmHere(s).things.filter(function (q) { return q.id === id; })[0]; R.x = T.x + 0.5; R.y = T.y + 1.6; return M.act(s, 'realmTouch', id); }; assert.deepStrictEqual(M.partyOf(s), [3]); assert.ok(!at('towerdoor').opens, 'not with four'); assert.ok(at('clue_darklake').first);
  var fl = R.band.stumpwood; delete R.band.stumpwood; assert.ok(!at('string_darklake').compose, 'nothing to play along with'); R.band.stumpwood = fl; assert.strictEqual(at('string_darklake').compose, 'darklake');
  var sing = [0, 0, 0, 0, 0], rub = [0, 0, 0, 0, 0]; [0, 2, 4, 6, 8, 10, 12, 14].forEach(function (i) { var f = M.noteAt(fl.part, i), pick = function (w) { return [0, 1, 2, 3, 4].filter(function (r) { return M.blend(r, f) === w; })[0]; }; sing[pick('sing')] |= 1 << i; rub[pick('rub')] |= 1 << i; });
  assert.strictEqual(M.singing(sing, fl.part), 8); assert.strictEqual(M.act(s, 'realmBand', 'darklake', rub).ok, false, 'all rubbing'); var r = M.act(s, 'realmBand', 'darklake', sing); assert.ok(r.ok && r.first, r.msg); assert.deepStrictEqual(M.partyOf(s), [], 'Kreos is alone');
  r = at('towerdoor'); assert.ok(r.opens && R.door); assert.ok(!at('towerdoor').opens, 'only once'); var v = M.validate(JSON.parse(JSON.stringify(s))).state.realm; assert.deepStrictEqual(v.band, R.band); assert.strictEqual(v.door, R.door); assert.ok(M.partOk('darklake', [528, 0, 2049, 0, 16640]));
});
test('every version that goes live has a note for players (1.89.2)', function () {
  var fs = require('fs'), P = require('path'), N = require('../news.js'), h = fs.readFileSync(P.join(__dirname, '..', 'index.html'), 'utf8'), src = fs.readFileSync(P.join(__dirname, '..', 'game.js'), 'utf8'), had = {};
  assert.strictEqual(N[0].v, /id="ver">([^<]+)</.exec(h)[1], 'add an entry at the top of news.js for this version');
  assert.ok(h.indexOf('news.js?v=') > 0 && h.indexOf('news.js?v=') < h.indexOf('game.js?v='));
  N.forEach(function (n) { assert.ok(!had[n.v], n.v); had[n.v] = 1; assert.ok(n.name && n.lines.length >= 1 && n.lines.length <= 4, n.v); n.lines.forEach(function (q) { assert.ok(new RegExp("[{,\\s]'?" + q[0] + "'?: ?'<").test(src) , 'no picture called ' + q[0]); assert.ok(q[1].length <= 130, q[1]); }); });
});

test('no canvas filters: they are far too slow to draw every frame', function () { assert.ok(!/\bc\d?\.filter\s*=/.test(require('fs').readFileSync(__dirname + '/../game.js', 'utf8'))); });
test('the tower: listen on each floor, learn the lore, and name the lute player', function () {
  var s = dreamer(13); assert.ok(M.debugJump(s, 'wastes tower').ok); var R = s.realm, w = 20, walk = function () { var m = M.realmHere(s), S = {}, q = [Math.floor(R.y) * w + Math.floor(R.x)]; assert.ok(M.realmOpen(m, R.x, R.y), 'standing somewhere'); S[q[0]] = 1; while (q.length) { var i = q.pop(); [1, -1, w, -w].forEach(function (d) { var j = i + d; if (!S[j] && M.realmOpen(m, j % w + 0.5, Math.floor(j / w) + 0.5)) { S[j] = 1; q.push(j); } }); } return S; },
    find = function (id) { return M.realmHere(s).things.filter(function (q) { return q.id === id; })[0]; }, by = function (id) { var T = find(id), S = walk(), up = T.type === 'towerup', k = [[0, 1], [0, 2], [1, 0], [-1, 0], [1, 1], [-1, 1], [0, -1]].filter(function (d) { var o = (T.y + d[1]) * w + T.x + d[0]; return S[o] && (!up || M.realmHere(s).t[o] === 1); })[0]; return k ? [T.x + k[0] + 0.5, T.y + k[1] + 0.5] : null; }, touch = function (id) { var p = by(id); assert.ok(p, 'can get to ' + id); R.x = p[0]; R.y = p[1]; return M.act(s, 'realmTouch', id); };
  assert.strictEqual(R.map, 'tower'); assert.strictEqual(M.realmFoes(s).length, 0); var had = M.loreCount(s); assert.ok(!M.act(s, 'towerHear', 2, 2).ok, 'one floor at a time'); assert.ok(!M.act(s, 'nameLute', 'Wick').ok); assert.ok(by('towerout')); assert.ok(touch('towerup0').ok);
  M.CLIMB.forEach(function (C, i) { var n = i + 1, K = M.WASTES[C.region].knight; assert.ok(C.who.indexOf(K) >= 0); assert.strictEqual(M.towerFloor(R.y), n); assert.ok(!by('towerup' + n), 'the strings block floor ' + n); assert.ok(by('towerdown' + n) && by('page' + n)); assert.ok(!touch('mural' + n).ok, 'too dark'); assert.strictEqual(touch('listen' + n).hear, n); assert.ok(!touch('lutebars' + n).ok);
    assert.ok(!M.act(s, 'towerHear', n, C.who.filter(function (k) { return k !== K; })[0]).ok); var r = M.act(s, 'towerHear', n, K); assert.ok(r.ok && r.lines.length > 2); assert.ok(s.fantasy.lore[C.lore]); assert.strictEqual(touch('mural' + n).lore, C.lore); assert.strictEqual(touch('listen' + n).view, C.region); assert.ok(touch('towerup' + n).ok); });
  assert.strictEqual(M.towerFloor(R.y), 6); assert.ok(touch('towerdown6').ok); assert.strictEqual(M.towerFloor(R.y), 5); assert.ok(touch('towerup5').ok);
  assert.ok(!M.act(s, 'nameLute', '  <> ').ok); assert.ok(M.act(s, 'nameLute', '  <b>Zoë   O’Fern the Long One').ok); assert.strictEqual(R.lute.name, M.luteName(R.lute.name)); assert.ok(R.lute.name.length <= 14); assert.ok(!M.act(s, 'nameLute', 'Other').ok); assert.strictEqual(M.loreCount(s), had + 6);
  R.x = 10; R.y = 10; var v = M.validate(JSON.parse(JSON.stringify(s))).state.realm; assert.deepStrictEqual([v.map, v.climb, v.lute, v.x, v.y], ['tower', 5, R.lute, 10, 10]); R.y = M.floorRow(0) + 11; assert.ok(touch('towerout').ok); assert.strictEqual(R.map, 'isle'); assert.ok(M.realmOpen(M.realmHere(s), R.x, R.y)); var Td = find('towerdoor'); R.x = Td.x + 0.5; R.y = Td.y + 1.6; assert.ok(M.act(s, 'realmTouch', 'towerdoor').enter);
});
test('lemonade for the builders: once a day, and two days of work in one', function () {
  var s = M.demo(); s.day = 100; s.grocery = { total: 300, tip: 90, open: 91 }; s.place = 'garden'; s.coins = 900; s.inv.materials = 40; assert.ok(!M.act(s, 'lemonade').ok); assert.ok(M.act(s, 'buyBarn').ok);
  while (!M.barnWorking(s)) { M.nextDay(s); s.place = 'garden'; } s.coins = 2; assert.ok(!M.act(s, 'lemonade').ok, 'lemons cost money'); s.coins = 10; assert.ok(M.act(s, 'lemonade').ok); assert.strictEqual(s.coins, 10 - M.LEMONADE.coins); assert.ok(!M.act(s, 'lemonade').ok, 'once a day'); assert.ok(M.lemonadeToday(s));
  assert.strictEqual(M.validate(JSON.parse(JSON.stringify(s))).state.garden.barn.lem, s.day); var n = s.garden.barn.n; M.nextDay(s); assert.strictEqual(s.garden.barn.n, n + 2); assert.ok(!M.lemonadeToday(s));
});
test('the hatching song: the lute player goes down to Homespun, and Kreos learns the tune the student finished', function () {
  var s = dreamer(13); assert.ok(M.debugJump(s, 'wastes top').ok); var R = s.realm; assert.ok(!M.act(s, 'learnSong').ok); assert.ok(M.act(s, 'nameLute', 'Wick').ok); assert.ok(!M.act(s, 'learnSong').ok, 'not up here'); assert.ok(M.act(s, 'luteDown').ok); assert.ok(!M.act(s, 'luteDown').ok);
  M.debugJump(s, 'wastes song'); var L = M.songNotes(R); assert.strictEqual(L.length, M.partHits(R.band.stumpwood.part)); L.forEach(function (q, i) { assert.ok(!i || q[1] > L[i - 1][1], 'in order'); }); assert.ok(L.some(function (q) { return q[1] < 8; }) && L.some(function (q) { return q[1] >= 8; }), 'two halves');
  var r = M.act(s, 'learnSong'); assert.ok(r.ok && r.first, r.msg); assert.ok(!M.act(s, 'learnSong').first); var v = M.validate(JSON.parse(JSON.stringify(s))).state.realm; assert.deepStrictEqual([v.song, v.lute], [R.song, R.lute]);
});
test('the way off the island: a bridge once the storm is gone, and the causeway once it is mended', function () {
  for (var sd = 1; sd <= 12; sd++) { var s = dreamer(sd); assert.ok(M.debugJump(s, 'wastes door').ok); var R = s.realm, m = M.realmHere(s), w = m.w, S = {}, q = [Math.floor(m.start.y) * w + Math.floor(m.start.x)]; S[q[0]] = 1; while (q.length) { var i = q.pop(); [1, -1, w, -w].forEach(function (d) { var j = i + d; if (!S[j] && M.realmOpen(m, j % w + 0.5, Math.floor(j / w) + 0.5)) { S[j] = 1; q.push(j); } }); }
    assert.ok(S[56 * w + 160], 'the island can be walked to, map ' + sd); for (var cx = 128; cx < 156; cx++) assert.ok(S[60 * w + cx], 'the causeway is mended, map ' + sd); var go = function (id) { var q = M.realmHere(s).things.filter(function (z) { return z.id === id; })[0]; assert.ok(q, id); var n = [[-0.5, 0.5], [1.5, 0.5], [0.5, -0.4], [0.5, 1.5]].filter(function (d) { return M.realmOpen(M.realmHere(s), q.x + d[0], q.y + d[1]); })[0]; assert.ok(n, 'can stand by ' + id); R.x = q.x + n[0]; R.y = q.y + n[1]; var r = M.act(s, 'realmTouch', id); assert.ok(r.ok, id); assert.ok(M.realmOpen(M.realmHere(s), R.x, R.y), 'steps out onto something, after ' + id); };
    [[151, 60.5], [160.9, 67], [160.5, 56]].forEach(function (q, i) { R.x = q[0]; R.y = q[1]; assert.ok(M.act(s, 'toIsle').ok); assert.strictEqual(R.map, 'isle'); assert.ok(M.realmOpen(M.realmHere(s), R.x, R.y)); go(['isle_west', 'isle_south', 'isle_west'][i]); assert.ok(S[Math.floor(R.y) * w + Math.floor(R.x)], 'back on the big map'); assert.ok(!M.onIsle(R), 'and clear of the island'); assert.ok(!M.act(s, 'toIsle').ok); }); }
});
test('hatching: the song wakes the egg, once, and the dragon gets a name', function () {
  var s = dreamer(13); assert.ok(!M.act(s, 'hatchEgg').ok); M.debugJump(s, 'wastes song'); assert.ok(!M.canHatch(s)); assert.ok(M.act(s, 'learnSong').ok); assert.ok(M.canHatch(s)); assert.ok(!M.act(s, 'hatchEgg').ok, 'not in a dream'); assert.ok(M.act(s, 'wakeUp').ok); assert.strictEqual(s.place, 'home');
  assert.ok(!M.act(s, 'nameDragon', 'Ember').ok); assert.ok(M.act(s, 'hatchEgg').ok); assert.ok(!M.act(s, 'hatchEgg').ok, 'only once'); assert.strictEqual(M.eggName(s), 'the baby dragon'); assert.ok(!M.act(s, 'nameDragon', ' ').ok); assert.ok(M.act(s, 'nameDragon', 'Biscuit').ok); assert.ok(!M.act(s, 'nameDragon', 'Other').ok); assert.strictEqual(M.dragonName(s), 'Biscuit');
  assert.deepStrictEqual(M.validate(JSON.parse(JSON.stringify(s))).state.fantasy.dragon, s.fantasy.dragon); assert.ok(M.act(s, 'enterDream', 'warrior').ok, 'and the way into the dream still works');
});
test('no name is used twice at the top of game.js (it froze the pond once)', function () {
  var seen = {}, twice = []; require('fs').readFileSync(require('path').join(__dirname, '../game.js'), 'utf8').split('\n').forEach(function (l) {
    var f = /^  function (\w+)\(/.exec(l), v = /^  var (.*)/.exec(l), add = function (n) { if (seen[n]) twice.push(n); seen[n] = 1; }; if (f) add(f[1]); if (!v) return;
    var d = 0, t = '', q = null; (v[1] + ',').split('').some(function (c) { if (q) { if (c === q) q = null; t += c; return false; } if (c === '"' || c === "'") { q = c; t += c; return false; } if ('([{'.indexOf(c) >= 0) d++; if (')]}'.indexOf(c) >= 0) d--; if ((c === ',' || c === ';') && !d) { var n = /^\s*(\w+)\s*(=|$)/.exec(t); if (n) add(n[1]); t = ''; return c === ';'; } t += c; return false; }); });
  assert.deepStrictEqual(twice, []);
});
test('catching in the garage, flying lessons in the barn, and toy dragons at the workbench', function () {
  var s = dreamer(13); M.act(s, 'wakeUp'); s.place = 'garage'; s.house.junk = s.house.junk.map(function () { return true; }); s.house.kit = s.house.workshop = 12; s.house.setup = M.SETUP.length; s.inv.materials = 9; s.coins = 50;
  assert.ok(!M.act(s, 'makeToy', { body: 'dragon' }).ok, 'no dragon to copy yet'); assert.ok(M.toyBodies(s).indexOf('dragon') < 0);
  s.fantasy.egg = 1; s.fantasy.dragon = { day: s.day, name: 'Ember', good: M.SIZES[1].at, on: 0, did: {} }; var r = M.act(s, 'makeToy', { body: 'dragon' }); assert.ok(r.ok, r.msg); assert.strictEqual(s.inv.materials, 7, 'wood for the wings too'); assert.strictEqual(s.toys[0].value, M.TOY.base + M.TOY.dragon.value); assert.strictEqual(M.validate(JSON.parse(JSON.stringify(s))).state.toys[0].body, 'dragon');
  var play = function (how) { s.fantasy.dragon.on = 0; return M.act(s, 'careDragon', 'play', how); }, copy = function () { return M.validate(JSON.parse(JSON.stringify(s))).state; }, all = M.TRICKS.length * M.GOES, i;
  for (i = 0; i < M.GOES; i++) assert.deepStrictEqual(play().lesson, { t: 0, q: i }, 'in the garage he learns to catch');
  for (i = 0; i < 4; i++) assert.deepStrictEqual(play().lesson, { t: 0, q: 2 }, 'and nothing more: no flying in here'); assert.strictEqual(s.fantasy.dragon.fly, M.GOES); assert.ok(play('fetch').fetch, 'or fetch');
  s.fantasy.dragon.fly = all; assert.strictEqual(copy().fantasy.dragon.fly, M.GOES, 'an old save that learned to fly in the garage starts it fresh'); s.fantasy.dragon.fly = M.GOES;
  s.grocery.tip = s.grocery.open = 1; s.garden.veg = { day: 1, beds: [null, null, null, null, null, null] }; s.garden.barn = { start: 1, n: 12, done: 1, lem: 0 }; s.fantasy.dragon.good = M.SIZES[2].at; s.place = 'garden';
  for (i = M.GOES; i < all; i++) { r = play(); assert.deepStrictEqual(r.lesson, { t: Math.floor(i / 3), q: i % 3 }); assert.ok(/Ember|hop/.test(r.msg)); assert.ok(!/garage/.test(r.msg), r.msg); }
  assert.strictEqual(M.tricksKnown(s), M.TRICKS.length); r = play(); assert.ok(r.lesson.t > 0 && r.lesson.q === 2, 'now he shows off his flying'); assert.strictEqual(copy().fantasy.dragon.fly, all);
  assert.ok(M.SIZES[3].at - M.SIZES[2].at < M.SIZES[1].at && M.SIZES[3].at - M.SIZES[2].at < M.SIZES[2].at - M.SIZES[1].at, 'the barn is the shortest stretch');
  s.fantasy.dragon.good = 0; s.place = 'home'; assert.ok(!play().lesson, 'no lessons in the house');
});
test('the farm stand: friends come to the garden and buy what is picked, and the grocer’s order is kept aside', function () {
  var s = at(22, 'garden'), copy = function () { return M.validate(JSON.parse(JSON.stringify(s))).state; }; s.grocery.tip = s.grocery.open = 1; s.garden.veg = { built: 1, beds: [null, null, null, null, null, null] }; s.garden.crops = {}; s.garden.order = null; s.time = 0.5;
  assert.ok(!M.marketDay(s)); assert.strictEqual(M.standDue(s), null, 'nothing picked, nobody comes'); s.garden.crops = { carrots: 6 }; s.garden.order = { until: 99, items: { carrots: 6 }, got: {} }; assert.strictEqual(M.standDue(s), null, 'the grocer’s carrots are not for sale');
  s.garden.crops = { carrots: 40 }; s.time = 0.05; assert.strictEqual(M.standDue(s), null, 'too early'); s.time = 0.13; assert.ok(M.standDue(s)); assert.ok(M.act(s, 'standSell').ok); assert.strictEqual(M.standDue(s), null, 'the next one comes later'); s.time = 0.53;
  var coins = s.coins, sold = 40 - s.garden.crops.carrots, price = M.cropPrice(s, 'carrots'), first = M.standToday(s).got; assert.strictEqual(first, sold * (price + M.STAND.fresh)); while (M.standDue(s)) assert.ok(M.act(s, 'standSell').ok);
  var D = M.standToday(s); assert.strictEqual(D.n, M.STAND.visits); assert.strictEqual(s.coins - coins, D.got - first); assert.strictEqual(M.cropPrice(s, 'carrots'), price, 'the market price stays up'); assert.ok(s.garden.crops.carrots >= 6); assert.ok(D.miss.every(function (k) { return k !== 'carrots'; }));
  assert.ok(s.books.tx.some(function (l) { return l.w === 'farm' && l.k === 'carrots' && l.c > 0; }), 'in the books'); assert.deepStrictEqual(copy().garden.came, s.garden.came); assert.ok(!M.act(s, 'standSell').ok); s.place = 'market'; assert.ok(!M.act(s, 'standSell').ok);
});
test('the hoop is gone: old saves keep their other tricks', function () {
  var s = dreamer(13); s.fantasy.egg = 1; s.grocery.tip = s.grocery.open = 1; s.house.junk = s.house.junk.map(function () { return true; }); s.garden.barn = { start: 1, n: 12, done: 1, lem: 0 };
  [[3, 3], [10, 10], [12, 12], [14, 12], [15, 12], [17, 14], [18, 15]].forEach(function (p) { s.fantasy.dragon = { day: 1, name: 'Ember', good: 60, on: 0, did: {}, fly: p[0] }; var c = M.validate(JSON.parse(JSON.stringify(s))).state; assert.strictEqual(c.fantasy.dragon.fly, p[1]); assert.strictEqual(M.validate(JSON.parse(JSON.stringify(c))).state.fantasy.dragon.fly, p[1], 'only once'); });
});
test('the goodbye: the grown dragon goes home to the tower, and his tear opens the way to a saddle', function () {
  var s = dreamer(13), copy = function () { return M.validate(JSON.parse(JSON.stringify(s))).state; }; M.act(s, 'wakeUp'); s.fantasy.egg = 1; s.grocery.tip = s.grocery.open = 1; s.house.junk = s.house.junk.map(function () { return true; }); s.garden.barn = { start: 1, n: 12, done: 1, lem: 0 }; s.place = 'home';
  var D = s.fantasy.dragon = { day: 1, name: 'Ember', good: M.SIZES[3].at - 1, on: 0, did: {}, fly: 15, t5: true }; assert.ok(!M.leaveReady(s), 'not grown yet'); D.good++; D.fly = 14; assert.ok(!M.leaveReady(s), 'one trick to go'); assert.ok(!M.act(s, 'dragonLeave').ok); D.fly = 15; assert.ok(M.leaveReady(s)); assert.strictEqual(M.dragonPlace(s), 'garden');
  assert.ok(M.act(s, 'dragonLeave').ok); assert.ok(M.dragonLeft(s)); assert.ok(!M.leaveReady(s), 'only once'); assert.strictEqual(M.dragonPlace(s), 'tower'); assert.strictEqual(M.dragonHeard(s), null); assert.ok(/tower/.test(M.act(s, 'careDragon', 'feed').msg)); assert.strictEqual(copy().fantasy.dragon.left, s.day); assert.strictEqual(copy().fantasy.dragon.fly, 15, 'he keeps his tricks');
  assert.ok(M.act(s, 'enterDream', 'warrior').ok, 'the shell still hums'); M.act(s, 'wakeUp');
  var start = M.caveMap(s.cave.seed).start, go = function (role, stick) { s.place = 'forest'; s.woods.found = 1; s.woods.at = M.woodsMap(s.cave.seed).cave; s.woods.stick = stick; return M.act(s, 'enterCave', role); };
  assert.ok(!go('warrior', 0).ok, 'needs a stick'); assert.ok(go('explorer', 0).ok); assert.ok(!M.act(s, 'caveMove', 'd').ok, 'only somebody with a stick sees it'); M.act(s, 'leaveCave');
  assert.ok(go('magician', 1).ok); assert.strictEqual(s.cave.at, start); var step = function (d) { return M.act(s, 'caveMove', d, 0.01); }, win = function (kind) { assert.strictEqual(M.caveFoe(s), kind); assert.ok(!step('s').ok, kind + ' is in the way'); s.cave.foeHp = 1; assert.strictEqual(M.act(s, 'caveFight', 'attack', 0.9).won, kind); assert.strictEqual(M.caveFoe(s), null); }, read = function (id, n) { var r = M.act(s, 'seePainting'); assert.ok(r.ok && r.first && r.lore === id, r.msg); assert.strictEqual(M.stonesRead(s), n); assert.ok(!M.act(s, 'seePainting').first); };
  assert.ok(step('d').ok); assert.ok(step('n').ok); win('glowworm'); step('w'); assert.ok(!M.act(s, 'seePainting').ok, 'not in the middle of a battle'); win('dripling'); read('tear', 1); step('e'); assert.strictEqual(M.caveFoe(s), null, 'beaten ones stay away'); s.day += 30; assert.strictEqual(M.caveFoe(s), null); s.day -= 30;
  step('n'); s.cave.hp = 1; step('s'); step('n'); assert.strictEqual(s.cave.hp, M.maxHp(s), 'the pool'); assert.ok(/Kreos has 1 of the 4/.test(step('n').msg)); assert.ok(!M.act(s, 'tellDoor', 'bow').ok, 'not listening yet'); step('w'); win('stonesentinel'); read('bow', 2); step('e'); step('e'); win('runeflitter'); read('keeper', 3); step('s'); win('rockgnawer'); read('flight', 4); step('n'); step('w');
  assert.ok(/all four memories/.test(step('n').msg)); assert.ok(M.act(s, 'tellDoor', 'bow').right); var wrong = M.act(s, 'tellDoor', 'keeper'); assert.ok(wrong.ok && !wrong.right && wrong.msg.indexOf(M.STORY[1].hint) > 0); assert.strictEqual(s.fantasy.door, 0, 'from the beginning again');
  M.STORY.forEach(function (Q, n) { assert.ok(!M.doorOpen(s)); assert.strictEqual(M.act(s, 'tellDoor', Q.id).open, n === 3); }); assert.strictEqual(copy().fantasy.door, 4);
  assert.ok(step('n').ok); win('kraken'); assert.ok(!M.saddleHere(s)); assert.ok(step('n').ok); assert.ok(M.saddleHere(s)); assert.ok(M.act(s, 'takeSaddle').ok); assert.ok(!M.act(s, 'takeSaddle').ok); assert.ok(M.act(s, 'seePainting').first); assert.strictEqual(copy().fantasy.saddle, s.day); assert.ok(copy().cave.beaten[97] && copy().cave.seen[98], 'kept in the save'); assert.ok(copy().fantasy.lore.rider);
  ['s', 's', 's', 's', 's'].forEach(function (d) { assert.ok(step(d).ok); }); assert.strictEqual(s.cave.at, start);
  delete s.fantasy.dragon.left; delete s.fantasy.saddle; assert.ok(!M.act(s, 'caveMove', 'd').ok, 'closed until he goes');
});
test('the reunion: the lament in Homespun, up the tower to the roof, home over all the land, and he comes when he is called', function () {
  var s = dreamer(5); s.fantasy.dragon = null; var d = M.debugJump(s, 'lament'); assert.ok(d.ok, d.msg); var R = s.realm, copy = function () { return M.validate(JSON.parse(JSON.stringify(s))).state; }; assert.strictEqual(R.map, 'wastes'); assert.ok(M.lamentDue(s)); assert.strictEqual(M.act(s, 'dragonFlight').ok, false); assert.strictEqual(M.callSpots(s).length, 0);
  assert.ok(M.act(s, 'playLament').ok); assert.ok(!M.lamentDue(s)); assert.strictEqual(M.act(s, 'playLament').ok, false, 'only once'); assert.strictEqual(copy().realm.lament, s.day);
  R.map = 'tower'; var m = M.realmHere(s), w = m.w, th = function (id) { return m.things.filter(function (q) { return q.id === id; })[0]; }; assert.ok(th('trace1') && th('trace3') && th('trace5')); var T = th('roof'), y0 = M.floorRow(6); assert.ok(T);
  var seen = {}, Q = [[6, y0 + 11]]; assert.ok(M.realmOpen(m, 6.4, y0 + 11.4), 'the top of the stairs'); while (Q.length) { var q = Q.pop(), k = q[1] * w + q[0]; if (seen[k] || !M.realmOpen(m, q[0] + 0.5, q[1] + 0.5)) continue; seen[k] = 1; [[1, 0], [-1, 0], [0, 1], [0, -1]].forEach(function (z) { Q.push([q[0] + z[0], q[1] + z[1]]); }); } assert.ok([1, -1, w].some(function (z) { return seen[T.y * w + T.x + z]; }), 'the ladder can be reached');
  R.x = T.x + 0.5; R.y = T.y + 1.5; assert.ok(M.act(s, 'realmTouch', 'roof').roof); var f = M.act(s, 'dragonFlight'); assert.ok(f.ok && f.first, f.msg); assert.strictEqual(s.place, 'home'); assert.ok(R.flew); assert.ok(M.dragonVisit(s)); assert.ok(M.dragonLeft(s), 'he still lives at the tower'); assert.deepStrictEqual([copy().realm.lament, copy().realm.flew], [R.lament, R.flew]);
  M.act(s, 'enterDream', 'warrior'); var L = M.callSpots(s); assert.ok(L.length >= 5, L.length); L.forEach(function (q) { var r = M.act(s, 'callDragon', q.id); assert.ok(r.ok, q.id + r.msg); assert.strictEqual(R.map, q.map); assert.ok(q.map === 'isle' || M.realmOpen(M.realmHere(s), R.x, R.y), q.id); }); assert.strictEqual(M.act(s, 'callDragon', 'moon').ok, false);
});
test('the bus to the city: Vinnig brings the news, a real timetable, a fare for there and back, and the sofa', function () {
  var s = at(99, 'shops'); s.time = 0.3; s.grocery = { total: 300, tip: 90, open: 91 }; s.coins = 30; assert.strictEqual(M.act(s, 'busRide').ok, false); s.folk.vinnig = { n: 3, d: 90 }; while (!M.folkToday(s).some(function (f) { return f.id === 'vinnig'; })) s.day++; var r = M.act(s, 'meetFolk', 'vinnig'); assert.ok(r.news); assert.ok(M.busOpen(s)); s.day += 3; assert.ok(!M.act(s, 'meetFolk', 'vinnig').news, 'only once');
  s.time = 3.5 / 24; assert.strictEqual(M.nextBus(s), 10); var b = M.act(s, 'busRide'); assert.ok(b.ok && b.first && b.out); assert.ok(Math.abs(b.wait - 2) < 1e-6, 'half past eight: an hour and a half to wait, and half an hour to ride: ' + b.wait); assert.strictEqual(s.coins, 20); assert.strictEqual(s.place, 'city'); assert.strictEqual(M.act(s, 'travel', 'home').ok, false, 'too far to walk'); assert.strictEqual(M.validate(JSON.parse(JSON.stringify(s))).state.place, 'city');
  s.time = 9 / 24; assert.strictEqual(M.nextBus(s), 15); s.coins = 0; assert.ok(M.act(s, 'busRide').ok, 'the way back is paid for'); assert.strictEqual(s.place, 'shops'); ['home', 'market'].forEach(function (p) { s.place = 'city'; s.time = 9 / 24; assert.strictEqual(M.act(s, 'busRide', p).to, p); assert.strictEqual(s.place, p); }); s.place = 'shops'; s.time = 13 / 24; assert.strictEqual(M.nextBus(s), 18, 'the last one out'); s.time = 14 / 24; s.coins = 50; assert.strictEqual(M.act(s, 'busRide').ok, false, 'the last bus has gone'); s.place = 'city'; s.time = 16 / 24; assert.strictEqual(M.nextBus(s), 21, 'the last one home'); s.time = 17 / 24; assert.strictEqual(M.act(s, 'busRide').ok, false); assert.ok(M.act(s, 'citySofa').ok); assert.strictEqual(s.place, 'home');
});
test('the skate park: four new friends, and each one teaches a trick', function () {
  var s = at(100, 'city'); s.grocery = { total: 300, tip: 90, open: 91 }; s.city.news = 95; var dry = function () { while (/^(rain|snow)$/.test((M.weather(s) || {}).id)) s.day++; }, go = function (id) { if (M.parkLeft(s) < 1) { s.day++; dry(); } return M.act(s, 'parkGo', id); }; dry();
  assert.strictEqual(go('spin').ok, false, 'no board'); assert.strictEqual(M.act(s, 'freeSkate', 50, 1).ok, false); s.wheels.board = 1; assert.strictEqual(go('spin').ok, false, 'no ollie'); s.wheels.goes = 3; assert.strictEqual(go('spin').ok, false, 'say hello first'); M.CREW.forEach(function (c) { var r = M.act(s, 'parkMeet', c.id); assert.ok(r.first && r.line); assert.ok(!M.act(s, 'parkMeet', c.id).first); });
  assert.strictEqual(go('air').ok, false, 'Oupa wants to see two more first'); ['spin', 'kickflip', 'grind', 'air'].forEach(function (id) { var T = M.WHEELS.tricks.filter(function (q) { return q.id === id; })[0]; for (var i = 1; i <= T.need; i++) { var r = go(id); assert.ok(r.ok, r.msg); assert.strictEqual(!!r.learned, i === T.need, id + i); } assert.ok(M.act(s, 'parkGo', id, 0.9).landed); });
  assert.strictEqual(M.act(s, 'parkGo', 'air', 0.1).landed, false, 'the ramp still gets him sometimes'); assert.ok(/again/i.test(M.act(s, 'parkGo', 'air', 0.1).msg), 'and somebody says to try again'); assert.ok(M.act(s, 'parkGo', 'spin', 0.1).landed); assert.strictEqual(M.freeWhy(s), ''); M.PARKTRASH.forEach(function (T, i) { assert.ok(M.act(s, 'parkTidy', i).ok); }); assert.ok(M.act(s, 'freeSkate', 210, 14).best); assert.ok(!M.act(s, 'freeSkate', 90, 3).best); assert.strictEqual(s.city.run.best, 210); assert.strictEqual(s.city.run.n, 2); var B = M.skateBoard(s); assert.strictEqual(B[0].id, 'oupa'); assert.deepStrictEqual(B.filter(function (q) { return !q.id; }).map(function (q) { return q.p; }), [280, 105]); assert.strictEqual(M.act(s, 'freeSkate', 1500, 40).rank, 1); assert.strictEqual(M.act(s, 'skateName', 'fuk').ok, false); assert.ok(M.act(s, 'skateName', 'm!x7z').ok); assert.strictEqual(M.skateBoard(s)[0].n, 'MX7'); for (var fr = 0; fr < 14; fr++) M.act(s, 'freeSkate', 2000, 0); assert.strictEqual(M.skateBoard(s).length, 10); assert.strictEqual(M.act(s, 'freeSkate', 5, 0).rank, 0);
  assert.strictEqual(M.boardTricks(s).length, 5); assert.deepStrictEqual(M.validate(JSON.parse(JSON.stringify(s))).state.city, s.city); s.place = 'shops'; assert.ok(M.act(s, 'skateGo', 'spin').landed); assert.strictEqual(M.act(s, 'skateGo', 'grind').ok, false, 'there’s no rail on the street');
});
test('Under-Peak: every map can be explored, and the throne hall stays shut until the lamps are lit', function () {
  [1, 2, 77, 4242, 999999].forEach(function (sd) {
    var m = M.realmMap(sd, 'underpeak'), w = m.w, seen = {}, q = [[72, 8]]; seen[8 * w + 72] = 1; while (q.length) { var p = q.pop(); [[1, 0], [-1, 0], [0, 1], [0, -1]].forEach(function (d) { var X = p[0] + d[0], Y = p[1] + d[1]; if (!seen[Y * w + X] && M.realmOpen(m, X + 0.5, Y + 0.5)) { seen[Y * w + X] = 1; q.push([X, Y]); } }); }
    m.things.forEach(function (T) { var near = [[1, 0], [-1, 0], [0, 1], [0, -1]].some(function (d) { return seen[(T.y + d[1]) * w + T.x + d[0]]; }); assert.strictEqual(near, !/^(throne(out)?|minedown)$/.test(T.type), sd + ' ' + T.id); }); assert.strictEqual(m.things.filter(function (T) { return T.type === 'ore'; }).length, 16); var pc = m.things.filter(function (T) { return T.tool; }); assert.ok(pc.length === 1 && Math.hypot(pc[0].x - 41, pc[0].y - 46) < 5, 'the pickaxe, by the way in ' + sd); assert.strictEqual(m.things.filter(function (T) { return T.type === 'runestone'; }).length, 7); assert.strictEqual(m.foes.length, 14);
    var tot = { iron: 0, moon: 0, ember: 0 }; m.things.forEach(function (T) { if (T.ore) tot[T.ore] += M.ORES[T.ore].gives; }); M.LAMP_ORDER.forEach(function (k) { M.ORE_ORDER.forEach(function (o) { tot[o] -= M.LAMPS[k].cost[o] || 0; }); }); assert.ok(tot.iron >= 4 && tot.moon >= 0 && tot.ember >= 0, 'one trip round the mines is enough');
  });
});
test('the dragon only lands on clear ground, and Kreos hops down beside him', function () {
  [777, 1234, 5150, 90210].forEach(function (sd) { var s = at(120, 'home'); s.fantasy.egg = 1; M.act(s, 'enterDream', 'warrior'); var R = s.realm; R.seed = sd; R.flew = 1; R.crossed = 1; R.map = 'world'; var g = M.realmMap(sd, 'world').towns[0].gate; R.x = g[0] + 0.5; R.y = g[1] + 1.5;
    M.callSpots(s).filter(function (q) { return q.map !== 'isle'; }).forEach(function (q) { var L = M.landSpot(s, q.map, q.x, q.y, true), was = [R.map, R.x, R.y]; assert.ok(L.bad < 3, sd + ' ' + q.id + ' ' + L.bad); assert.ok(M.act(s, 'callDragon', q.id).ok); assert.strictEqual(R.map, q.map); assert.ok(Math.hypot(R.x - L.x - 2.9, R.y - L.y) < 0.01, q.id); assert.ok(M.realmOpen(M.realmHere(s), R.x, R.y)); R.map = was[0]; R.x = was[1]; R.y = was[2]; }); });
});
test('the Deep Mines: torches, seven miners, Emberjaw and the king', function () {
  var s = at(120, 'home'); s.fantasy.egg = 1; M.act(s, 'enterDream', 'warrior'); assert.ok(M.debugJump(s, 'throne room').ok); var R = s.realm, D = R.dwarf, T = function (id) { return M.realmHere(s).things.filter(function (q) { return q.id === id; })[0]; }, go = function (id, up) { var q = T(id); R.x = q.x + 0.5; R.y = q.y + (up ? -0.7 : 1.4); return M.act(s, 'realmTouch', id); };
  assert.ok(go('throne').found); assert.strictEqual(go('minecart').ok, false, 'on foot the first time'); assert.ok(go('minedown').first); assert.strictEqual(R.map, 'deepmine'); assert.strictEqual(D.torches, 3);
  // everywhere Kreos can walk to right now
  var walk = function () { var m = M.realmHere(s), w = m.w, seen = {}, q = [6 * w + 48]; seen[q[0]] = 1; while (q.length) { var p = q.pop(); [1, -1, w, -w].forEach(function (d) { var n = p + d; if (!seen[n] && M.realmOpen(m, n % w + 0.5, Math.floor(n / w) + 0.5)) { seen[n] = 1; q.push(n); } }); } return { m: m, by: function (q) { return [1, -1, w, -w].some(function (d) { return seen[q.y * w + q.x + d]; }); }, at: function (f) { return seen[Math.floor(f.y) * w + Math.floor(f.x)]; } }; };
  assert.strictEqual(go('light0').ok, false, 'the golem is in the way'); assert.strictEqual(M.minerCount(R), 0);
  for (var round = 0, least = 99; round < 60 && M.minerCount(R) < 7; round++) {   // with only the torches that are lying about, and none from the anvil
    var W = walk(); W.m.things.forEach(function (q) { if (q.type === 'torchbox' && !R.opened[q.id] && W.by(q)) assert.ok(go(q.id).ok); }); W.m.foes.forEach(function (f) { if (/^guard/.test(f.id) && W.at(f)) R.beaten[f.id] = R.trip; });
    var next = W.m.things.filter(function (q) { return q.type === 'stand' && !D.torch[q.id] && W.by(q); }).sort(function (a, b) { return (a.miner === undefined ? 1 : 0) - (b.miner === undefined ? 1 : 0); })[0]; assert.ok(next, 'something left to light'); assert.ok(D.torches > 0, 'never out of torches'); var r0 = go(next.id); assert.ok(r0.ok && r0.lit, r0.msg); least = Math.min(least, D.torches); }
  assert.strictEqual(M.minerCount(R), 7); var W1 = walk(); W1.m.things.forEach(function (q) { assert.strictEqual(W1.by(q), q.type !== 'kingglass', q.id); }); W1.m.foes.forEach(function (f) { assert.strictEqual(!!W1.at(f), f.kind !== 'emberjaw', f.id); });
  // the ones who are free come along, and help in every fight
  assert.strictEqual(M.crewOf(s).length, 7); delete R.beaten.guard0; delete D.miners[2]; delete D.miners[5]; var gd = M.realmFoes(s).filter(function (f) { return f.id === 'guard0'; })[0]; R.x = gd.x; R.y = gd.y; assert.strictEqual(M.crewOf(s).length, 5); assert.ok(M.act(s, 'realmMeet', 'guard0').ok); var gs = '', gt = 0; while (R.foe && gt++ < 99) { s.cave.hp = M.maxHp(s); gs += M.act(s, 'caveFight', 'attack', 0.5, [0.5, 0.5, 0.9, 0.9, 0.9, 0.9]).msg; } assert.ok(gs.indexOf('Mica') >= 0 && gs.indexOf('Basalt') >= 0 && gs.indexOf('Gneiss') < 0 && gs.indexOf('Emberjaw') < 0, gs); D.miners[2] = D.miners[5] = s.day;
  assert.deepStrictEqual(M.validate(JSON.parse(JSON.stringify(s))).state.realm.dwarf, D); assert.ok(!M.realmOpen(M.realmHere(s), 48.5, 57.5)); var gate = go('minegate', true); assert.ok(gate.heave); [47.5, 48.5, 49.5].forEach(function (x) { assert.ok(M.realmOpen(M.realmHere(s), x, 57.5), 'the gate stays up'); }); assert.ok(!T('minegate')); var W2 = walk(); W2.m.things.forEach(function (q) { assert.ok(W2.by(q), 'all the way to the King: ' + q.id); }); assert.strictEqual(go('kingglass').ok, false);
  // the battle: a different miner helps after every move
  R.x = 48.5; R.y = 86; assert.ok(M.act(s, 'realmWake').ok); assert.ok(D.woke && !M.act(s, 'realmWake').ok); s.fantasy.xp = M.xpFor(9); s.cave.hp = M.maxHp(s); assert.ok(M.act(s, 'realmMeet', 'emberjaw').ok); assert.strictEqual(M.act(s, 'realmRun', 0.1).ok, false); var said = '', turns = 0, dim = false; while (R.foe && turns++ < 200) { s.cave.hp = M.maxHp(s); var b = M.act(s, 'caveFight', turns % 3 ? 'attack' : 'guard', 0.5, [0.5, 0.5, 0.9, 0.9, 0.9, 0.9]); assert.ok(b.ok); said += b.msg; dim = dim || !!s.cave.dim; }
  assert.ok(turns < 60 && turns > 7, 'a long battle, but not too long: ' + turns); ['Mica', 'Basalt', 'Gneiss', 'Pumice', 'Quartz', 'Jasper', 'Topaz'].forEach(function (n) { assert.ok(said.indexOf(n) >= 0, n + ' helped'); }); assert.ok(dim, 'it swallowed the light'); assert.ok(/sleepy spark/.test(said));
  var k = go('kingglass'); assert.ok(k.king); assert.strictEqual(R.map, 'underpeak'); assert.strictEqual(M.realmFoes(s).length, 0, 'safe at home'); var thr = D.throne; D.throne = 0; assert.ok(M.realmFoes(s).length > 5); D.throne = thr; assert.ok(M.realmOpen(M.realmHere(s), R.x, R.y)); assert.ok(D.throne); assert.ok(go('minecart').cart);
  // somebody who had sat down on the throne before 1.46: the rescue is still to come
  var old = JSON.parse(JSON.stringify(s)); delete old.realm.dwarf.v; ['found', 'deep', 'torches', 'torch', 'miners'].forEach(function (q) { delete old.realm.dwarf[q]; }); old = M.validate(old).state.realm.dwarf; assert.strictEqual(old.throne, 0); assert.strictEqual(old.found, 0);
});
test('the dwarven kingdom: the tale, the knock, the ore, the forge, the three lamps and the throne', function () {
  var s = at(120, 'home'); s.fantasy.egg = 1; M.act(s, 'enterDream', 'warrior'); assert.ok(M.debugJump(s, 'dwarves').ok); var R = s.realm, go = function (id) { var T = M.realmHere(s).things.filter(function (q) { return q.id === id; })[0]; R.x = T.x + 0.5; R.y = T.y + 1.4; return M.act(s, 'realmTouch', id); };
  R.map = 'deeps'; assert.strictEqual(go('dwarfgate').ok, false, 'nobody has told him the knock'); assert.ok(M.act(s, 'dwarfTale').ok); var g = go('dwarfgate'); assert.ok(g.ok && g.first, g.msg); assert.strictEqual(R.map, 'underpeak'); assert.strictEqual(go('thronedoor').ok, false); assert.strictEqual(go('lamp_city').ok, false, 'no heart');
  var ores = M.realmHere(s).things.filter(function (q) { return q.type === 'ore'; }); assert.ok(/pickaxe/.test(go('ore0').msg)); assert.strictEqual(R.dwarf.ore.iron, 0, 'no mining with bare paws'); assert.ok(go('pickchest').tool); assert.strictEqual(go('pickchest').ok, false, 'one pickaxe'); assert.ok(M.validate(JSON.parse(JSON.stringify(s))).state.realm.dwarf.tool); ores.forEach(function (o) { assert.ok(go(o.id).ok); assert.strictEqual(go(o.id).ok, false, 'the vein rests'); }); go('anvil'); M.LAMP_ORDER.forEach(function (k) { assert.ok(M.act(s, 'peakForge', k).ok, k); assert.strictEqual(M.act(s, 'peakForge', k).ok, false); }); assert.ok(M.act(s, 'peakForge', 'pick').ok); assert.ok(M.act(s, 'peakForge', 'coins').ok);
  M.LAMP_ORDER.forEach(function (k, i) { var r = go('lamp_' + k); assert.ok(r.ok, r.msg); assert.strictEqual(!!r.all, i === 2); }); var d = go('thronedoor'); assert.ok(d.ok); assert.strictEqual(go('minedown').ok, false, 'the little door is shut'); assert.ok(go('throne').found); assert.ok(!go('throne').found); assert.strictEqual(R.dwarf.throne, 0, 'finding the throne frees nobody'); assert.strictEqual(R.dwarf.torches, 3); go('stone2'); assert.strictEqual(Object.keys(R.dwarf.stones).length, 1); assert.deepStrictEqual(M.validate(JSON.parse(JSON.stringify(s))).state.realm.dwarf, R.dwarf); assert.ok(go('throneout').ok); assert.ok(M.realmOpen(M.realmHere(s), R.x, R.y), 'out on the bridge, not inside the rock'); R.y = 83.7; var stuck = M.validate(JSON.parse(JSON.stringify(s))).state.realm; assert.ok(stuck.map === 'underpeak' && M.realmOpen(M.realmHere(s), stuck.x, stuck.y), 'a stuck save gets out'); assert.ok(go('peakup').ok); assert.strictEqual(R.map, 'deeps');
  s.day += 2; R.map = 'underpeak'; assert.ok(/4 iron/.test(go(ores.filter(function (o) { return o.ore === 'iron'; })[0].id).msg), 'twice as much, with the pickaxe'); var old = JSON.parse(JSON.stringify(s)); delete old.realm.dwarf.tool; delete old.realm.opened.pickchest; old = M.validate(old).state; assert.ok(old.realm.dwarf.tool && old.realm.opened.pickchest, 'a miner from before 1.42 keeps mining'); R.map = 'world'; assert.ok(M.callSpots(s).some(function (q) { return q.id === 'mountain'; }));
});
test('the dragon never offers to take Kreos to where he already is', function () {
  [777, 1234, 5150, 1077].forEach(function (sd) { var s = at(120, 'home'); s.fantasy.egg = 1; M.act(s, 'enterDream', 'warrior'); var R = s.realm; R.seed = sd; R.flew = 1; R.crossed = 1; R.map = 'world'; var T = M.realmMap(sd, 'world').towns[0]; R.x = T.gate[0] + 0.5; R.y = T.gate[1] + 6; var ids = ['town1', 'castle', 'town2', 'homespun', 'tower', 'mountain', 'town0'];
    ids.forEach(function (id) { var r = M.act(s, 'callDragon', id); assert.ok(r.ok, sd + ' ' + id + ' ' + r.msg); var L = M.callSpots(s).map(function (q) { return q.id; }); assert.ok(L.indexOf(id) < 0, sd + ': still offers ' + id); assert.ok(L.length >= 5, sd + ' ' + id + ' ' + L); assert.ok(!M.act(s, 'callDragon', id).ok); }); });
});
test('Restaurant Row: rent a room, wake up in the city, and one meal a day at each place', function () {
  var s = at(120, 'home'); M.debugJump(s, 'grocery'); assert.ok(M.debugJump(s, 'free skate').ok); s.place = 'city'; s.coins = 60; var load = function () { return M.validate(JSON.parse(JSON.stringify(s))).state; };
  assert.ok(!M.act(s, 'rentRoom', 'oak').ok, 'not built yet'); assert.ok(!M.act(s, 'rentRoom', 'moon').ok); assert.ok(M.act(s, 'rentRoom', 'inn').ok); assert.strictEqual(s.coins, 60 - M.INN.cost); assert.strictEqual(M.roomTonight(s), 'inn'); assert.ok(!M.act(s, 'rentRoom', 'inn').ok, 'one room is enough'); assert.strictEqual(M.roomTonight(load()), 'inn');
  nextDay0(s); assert.strictEqual(s.place, 'city', 'he wakes up in the city'); assert.strictEqual(M.roomTonight(s), '', 'only for one night'); nextDay0(s); assert.strictEqual(s.place, 'home', 'with no room, home again'); s.place = 'city'; assert.ok(M.act(s, 'rentRoom', 'inn').ok); s.place = 'home'; nextDay0(s); assert.strictEqual(s.place, 'home', 'he went home after all');
  s.place = 'city'; s.coins = 100; M.EATS.forEach(function (E, n) { var c = s.coins, r = M.act(s, 'eatOut', E.id); assert.ok(r.ok && r.first, E.id); assert.strictEqual(!!r.all, n === 3); assert.strictEqual(s.coins, c - E.cost); assert.ok(!M.act(s, 'eatOut', E.id).ok, 'full'); }); s.day++; assert.ok(!M.act(s, 'eatOut', 'pizza').first); assert.deepStrictEqual(load().city.ate, s.city.ate); s.coins = 1; assert.ok(!M.act(s, 'eatOut', 'leaf').ok); assert.ok(!M.act(s, 'rentRoom', 'inn').ok);
  var old = JSON.parse(JSON.stringify(s)); delete old.city.room; delete old.city.ate; old = M.validate(old).state; assert.strictEqual(M.roomTonight(old), ''); assert.deepStrictEqual(old.city.ate, {}); M.debugJump(s, 'hotel open'); s.place = 'city'; var c1 = s.coins; assert.ok(M.act(s, 'rentRoom', 'oak').ok); assert.strictEqual(s.coins, c1, 'his own hotel is free'); nextDay0(s); assert.strictEqual(s.place, 'city');
});
test('the viewer on the pier: dolphins, and land across the water', function () {
  var s = at(120, 'home'); M.debugJump(s, 'grocery'); M.debugJump(s, 'free skate'); s.place = 'city'; assert.ok(!M.act(s, 'lookOut', 'land').ok, 'not from the skate park'); assert.ok(!M.act(s, 'lookOut', 'whale').ok); assert.ok(M.act(s, 'lookOut', 'sea').first); ['dolphins', 'land'].forEach(function (k) { assert.ok(M.act(s, 'lookOut', k).first); assert.ok(!M.act(s, 'lookOut', k).first); }); assert.ok(/wonders what/.test(s.journal[0].text));
  assert.deepStrictEqual(M.validate(JSON.parse(JSON.stringify(s))).state.city.look, s.city.look); delete s.city.look; assert.deepStrictEqual(M.validate(JSON.parse(JSON.stringify(s))).state.city.look, {}); s.place = 'home'; assert.ok(!M.act(s, 'lookOut', 'sea').ok);
});
test('the city park: trash in any order, everything that matters is under it, and old saves lose nothing', function () {
  var city = function () { var s = at(120, 'home'); M.debugJump(s, 'grocery'); M.debugJump(s, 'free skate'); s.place = 'city'; s.city.finds = {}; return s; }, load = function (s) { var v = M.validate(JSON.parse(JSON.stringify(s))); assert.ok(v.ok, v.msg); return v.state; }, N = M.PARKTRASH.length, order = M.PARKTRASH.map(function (T, i) { return i; });
  M.CITYFINDS.forEach(function (f) { assert.strictEqual(M.PARKTRASH.filter(function (T) { return T.find === f.id; }).length, 1, f.id + ' is under exactly one piece'); });
  [order, order.slice().reverse(), order.map(function (i) { return (i * 5 + 3) % N; })].forEach(function (O) {
    var s = city(), c0 = s.coins, w0 = s.inv.materials, found = 0; O.forEach(function (i, n) { var r = M.act(s, 'parkTidy', i); assert.ok(r.ok, r.msg); if (r.find) found++; assert.strictEqual(r.left, N - n - 1); assert.strictEqual(r.clean, n === N - 1); assert.ok(!M.act(s, 'parkTidy', i).ok, 'only once'); if (n === 8) s = load(s); }); assert.strictEqual(found, 6); ['key', 'feather', 'bottle', 'acorn'].forEach(function (k) { assert.ok(s.city.finds[k], k); });
    assert.strictEqual(s.coins - c0, 10 + M.PARKTRASH.filter(function (T) { return T.gain === 'coin'; }).length); assert.strictEqual(s.inv.materials - w0, 2); assert.deepStrictEqual(load(s).city.trash, s.city.trash); M.TIMESTEPS.forEach(function (T) { assert.ok(M.act(s, 'timeStep', T.id).ok, T.id); }); assert.ok(M.hotelReady(s), 'and on to the hotel');
  });
  var o = city(); M.CITYFINDS.forEach(function (f, i) { o.city.finds[f.id] = 90 + i; }); delete o.city.trash; o = load(o); assert.strictEqual(M.trashLeft(o), N); order.forEach(function (i) { assert.ok(!M.act(o, 'parkTidy', i).find, 'nothing twice'); }); assert.strictEqual(o.city.finds.key, 90); assert.strictEqual(M.trashLeft(o), 0);
  var h = city(); assert.ok(!M.act(h, 'parkTidy', 99).ok); assert.ok(!M.act(h, 'mittenBack').ok); h.city.finds.mitten = 5; assert.ok(M.act(h, 'mittenBack').ok); assert.ok(!M.act(h, 'mittenBack').ok); assert.ok(load(h).city.mitten); h.city.trash = { 0: 3, 400: 3, x: 1 }; assert.deepStrictEqual(load(h).city.trash, { 0: 3 });
  var lost = city(); lost.city.trash = {}; M.PARKTRASH.forEach(function (T, i) { lost.city.trash[i] = 4; }); assert.ok(load(lost).city.finds.key, 'a cleared piece always means its item was found');
});
test('the library: opens with the red book, remembers what was read, and lends three at a time', function () {
  var L = M.LIBRARY, ids = {}, s = at(120, 'home'), load = function (s) { var v = M.validate(JSON.parse(JSON.stringify(s))); assert.ok(v.ok, v.msg); return v.state; }; M.debugJump(s, 'grocery'); M.debugJump(s, 'free skate'); s.place = 'city'; s.city.time = {};
  L.BOOKS.forEach(function (b) { assert.ok(!ids[b.id], b.id); ids[b.id] = 1; assert.ok(b.title && b.by && b.call && b.about && L.SECTIONS.some(function (q) { return q.id === b.sec; }), b.id); if (b.shelf) return assert.ok(b.n > 0); assert.ok(b.pages.length >= 4, b.id); b.pages.forEach(function (p) { var x = p.t || p; assert.ok(x.length <= 340 && x.split(/\s+/).length <= 62, b.id + ' has a long page'); [p.needs, p.until].forEach(function (z) { assert.ok(!z || M.TIMESTEPS.some(function (T) { return T.id === z; }), z); }); }); });
  L.SECTIONS.forEach(function (q) { assert.ok(L.BOOKS.filter(function (b) { return b.sec === q.id; }).length >= 3, q.name); }); assert.ok(L.BOOKS.filter(function (b) { return b.mag && b.sec === 'play'; }).length >= 3, 'skate magazines');
  assert.ok(!M.act(s, 'libRead', 'concrete', 0).ok); assert.ok(!M.act(s, 'libCard').ok); assert.ok(!M.act(s, 'libGlow').ok); s.city.time.shelve = 5; assert.ok(!M.act(s, 'libBorrow', 'concrete').ok, 'no card'); assert.ok(M.act(s, 'libCard').ok); assert.ok(!M.act(s, 'libCard').ok);
  assert.ok(M.act(s, 'libRead', 'concrete', 0).ok); assert.strictEqual(s.city.lib.read.concrete, 1); assert.ok(!M.act(s, 'libRead', 'concrete', 9).ok); assert.ok(!M.act(s, 'libRead', 'nothing', 0).ok); var r = M.act(s, 'libRead', 'concrete', 4); assert.ok(r.done && !r.section); assert.ok(!M.act(s, 'libRead', 'concrete', 4).done, 'finished once');
  ['concrete', 'crew1', 'ducks'].forEach(function (id) { assert.ok(M.act(s, 'libBorrow', id).ok); }); assert.ok(!M.act(s, 'libBorrow', 'moby').ok, 'three at a time'); s = load(s); assert.deepStrictEqual(Object.keys(s.city.lib.out).sort(), ['concrete', 'crew1', 'ducks']); s.place = 'home'; assert.ok(M.act(s, 'libRead', 'crew1', 1).ok, 'at home'); assert.ok(!M.act(s, 'libRead', 'clock', 0).ok, 'that one is not here'); assert.ok(!M.act(s, 'libReturn', 'crew1').ok, 'only at the library'); s.place = 'city'; assert.ok(M.act(s, 'libReturn', 'crew1').ok); assert.ok(!M.act(s, 'libReturn', 'crew1').ok); s.day += 60; assert.ok(M.act(s, 'libReturn', 'ducks').ok, 'late is fine');
  var n = M.libPages(s, 'photos').length; M.act(s, 'libRead', 'photos', n - 1); assert.ok(!M.libFresh(s, 'photos')); s.city.time.plant = 6; assert.strictEqual(M.libPages(s, 'photos').length, n + 1); assert.ok(M.libFresh(s, 'photos'), 'a new page after time travel'); assert.strictEqual(M.libPages(s, 'clock').length, 4); s.city.time.start = 6; assert.strictEqual(M.libPages(s, 'clock').length, 4); assert.ok(/Kreos/.test(M.libPages(s, 'clock')[3]));
  var secs = 0, all = 0; L.BOOKS.forEach(function (b) { var P = M.libPages(s, b.id); for (var i = 0; i < P.length; i++) { var q = M.act(s, 'libRead', b.id, i); assert.ok(q.ok); if (q.section) secs++; if (q.all) all++; } }); assert.strictEqual(secs, L.SECTIONS.length); assert.strictEqual(all, 1); assert.strictEqual(M.libDone(s), L.BOOKS.length); assert.ok(M.act(s, 'libGlow').first); assert.deepStrictEqual(load(s).city.lib, s.city.lib);
  var o = JSON.parse(JSON.stringify(s)); delete o.city.lib; assert.deepStrictEqual(M.validate(o).state.city.lib, { card: 0, read: {}, done: {}, out: {}, glow: 0 }, 'older saves'); var bad = JSON.parse(JSON.stringify(s)); bad.city.lib = { out: { a: 1, concrete: 1, moby: 2, ducks: 3, clock: 4 }, read: 7 }; assert.strictEqual(Object.keys(M.validate(bad).state.city.lib.out).length, 3);
});
test('the sorting station: a mixed load, coins once a day, and nothing lost by a mistake', function () {
  var s = at(120, 'home'); M.debugJump(s, 'grocery'); M.debugJump(s, 'free skate'); s.place = 'city'; assert.ok(M.sortWhy(s)); assert.ok(!M.act(s, 'sortDone', 12).ok); for (var i = 0; i < M.SORT.need; i++) M.act(s, 'parkTidy', i); assert.strictEqual(M.sortWhy(s), '');
  var bin = {}; M.SORT.things.forEach(function (T) { bin[T.id] = T.bin; assert.ok(/^[lr]$/.test(T.bin) && T.name && T.why); }); for (var d = 1; d < 40; d++) { s.day = 120 + d; var L = M.sortLoad(s); assert.strictEqual(L.length, M.SORT.load); assert.strictEqual(L.filter(function (q) { return bin[q] === 'r'; }).length, 6); assert.strictEqual(L.filter(function (q, i) { return L.indexOf(q) === i; }).length, 12); assert.deepStrictEqual(M.sortLoad(s), L); }
  var a = M.sortLoad(s), c = s.coins, r = M.act(s, 'sortDone', 12); assert.ok(r.ok && r.perfect && r.first); assert.strictEqual(r.coins, 6); assert.strictEqual(s.coins, c + 6); assert.notDeepStrictEqual(M.sortLoad(s), a, 'another load'); r = M.act(s, 'sortDone', 3); assert.strictEqual(r.coins, 0); assert.strictEqual(s.coins, c + 6, 'paid once a day'); assert.strictEqual(s.city.sort.best, 12); s.day++; assert.strictEqual(M.act(s, 'sortDone', 0).coins, 1, 'always something for finishing');
  assert.deepStrictEqual(M.validate(JSON.parse(JSON.stringify(s))).state.city.sort, s.city.sort); var o = JSON.parse(JSON.stringify(s)); delete o.city.sort; assert.strictEqual(M.validate(o).state.city.sort.n, 0, 'older saves');
});
test('the farm stand is shut in winter, and what was picked is still there to sell at the market', function () {
  var s = at(200, 'garden'); s.grocery = { total: 300, tip: 90, open: 91 }; s.garden.veg = s.garden.veg || { beds: [] }; s.garden.crops = { carrots: 9 }; s.garden.order = null; s.time = 0.4; assert.ok(M.standDue(s), 'open in fall'); s.day = 300; assert.strictEqual(M.standDue(s), null); assert.ok(!M.act(s, 'standSell').ok); s.place = 'market'; assert.ok(M.act(s, 'sellCrop', 'carrots').ok);
});
test('the skate park in winter: the crew is away, there is a note, and Kreos can practice alone', function () {
  var s = at(300, 'home'); M.debugJump(s, 'grocery'); M.debugJump(s, 'free skate'); s.place = 'city'; assert.ok(M.crewAway(s)); while (M.weather(s) && /^(rain|snow)$/.test(M.weather(s).id)) s.day++; assert.ok(M.crewAway(s));
  var r = M.act(s, 'crewNote'); assert.ok(r.ok && r.first); assert.ok(!M.act(s, 'crewNote').first); assert.strictEqual(M.validate(JSON.parse(JSON.stringify(s))).state.city.note, s.day); assert.ok(!M.act(s, 'parkMeet', 'stil').ok);
  M.CREW.forEach(function (q) { [0.1, 0.9].forEach(function (z) { var g = M.act(s, 'parkGo', q.trick, z); assert.ok(g.ok, g.msg); assert.ok(!/said|clapped/.test(g.msg), g.msg); }); }); assert.ok(/spring/.test(M.freeWhy(s))); assert.ok(!M.act(s, 'freeSkate', 900, 3).ok, 'no city skate in winter'); assert.ok(!M.act(s, 'lookOut', 'sea').ok, 'and the pier is closed');
  s.city.tries.spin = 0; r = M.act(s, 'parkGo', 'spin'); assert.ok(r.ok && !r.landed, r.msg); delete s.city.met.waag; s.city.tries.kickflip = 0; assert.ok(/spring/.test(M.act(s, 'parkGo', 'kickflip').msg));
  s.day = 365 + 40; assert.ok(!M.crewAway(s)); assert.ok(!M.act(s, 'crewNote').ok); assert.ok(M.act(s, 'parkMeet', 'waag').first, 'back in spring'); assert.ok(M.act(s, 'lookOut', 'sea').ok, 'open again');
});
test('the hotel: nobody there until the city comes to life, then ask, plan, build, open and price it', function () {
  var s = at(120, 'home'), H, ok = ['desk', 'room', '', 'kitchen', 'room', 'room', 'bath', '', 'room', 'room', 'room', 'terrace', '', '', '']; assert.ok(M.debugJump(s, 'hotel').ok); H = s.city.hotel; assert.strictEqual(M.hotelStage(s), 'new');
  delete s.city.time.bake; assert.strictEqual(M.hotelStage(s), ''); assert.ok(!M.act(s, 'hotelMeet').ok); s.city.time.bake = s.day;
  assert.ok(!M.act(s, 'hotelAsk', 'cogi').ok); assert.ok(M.act(s, 'hotelMeet').first); assert.ok(!M.act(s, 'hotelPut', 0, 'desk').ok); M.HOTEL.guests.forEach(function (g, n) { assert.strictEqual(!!M.act(s, 'hotelAsk', g.id).all, n === 3); }); assert.strictEqual(M.hotelStage(s), 'plan');
  assert.ok(!M.act(s, 'hotelPut', 2, 'room').ok, 'the oak stays'); assert.ok(!M.act(s, 'hotelPut', 6, 'terrace').ok, 'under the sky'); assert.ok(!M.act(s, 'hotelPut', 99, 'room').ok); assert.ok(!M.act(s, 'hotelShow').ok, 'an empty page');
  M.act(s, 'hotelPut', 13, 'bath'); var r = M.act(s, 'hotelShow'); assert.ok(r.ok && !r.good); assert.ok(!r.list[0].ok, 'it floats'); M.act(s, 'hotelPut', 13, 'bath'); assert.strictEqual(H.plan[13], '');
  ok.forEach(function (id, i) { if (id) assert.ok(M.act(s, 'hotelPut', i, id).ok); }); assert.strictEqual(M.hotelCost(H.plan), 94); assert.ok(M.act(s, 'hotelShow').good); assert.strictEqual(M.hotelStage(s), 'permit'); assert.ok(!M.act(s, 'hotelPut', 0, '').ok, 'too late to change it');
  assert.strictEqual(M.hotelStage(s), 'permit', 'nobody digs without a permit'); s.day += 5; assert.strictEqual(M.hotelStage(s), 'permit'); assert.strictEqual(M.hotelUp(s), 0); s.day -= 5;
  var F = {}; assert.strictEqual(M.act(s, 'hotelPermit', F).fix, 'deep'); M.BUILDFORM.forEach(function (q, n) { var wrong = Object.assign({}, F); wrong[q.id] = q.opts.filter(function (z) { return z[0] !== q.right; })[0][0]; assert.strictEqual(M.act(s, 'hotelPermit', wrong).fix, q.id); F[q.id] = q.right; }); assert.strictEqual(H.filed, 0); assert.ok(M.act(s, 'hotelPermit', F).ok); assert.ok(!M.act(s, 'hotelPermit', F).ok, 'once');
  assert.strictEqual(M.hotelStage(s), 'permit', 'the city reads it overnight'); s.day++; s.time = 2.5 / 24; assert.strictEqual(M.hotelStage(s), 'build'); var saw = [], d0 = s.day, last = 0; while (M.hotelStage(s) === 'build' && saw.length < 99) { [2.5, 8].forEach(function (z) { s.time = z / 24; var w = M.hotelWork(s); assert.ok(w.up >= last); last = w.up; if (w.at !== 'done') { assert.ok(w.on); if (saw[saw.length - 1] !== w.at) saw.push(w.at); } }); s.time = 13 / 24; assert.ok(!M.hotelWork(s).on, 'nobody works at night'); s.day++; s.time = 0.01; }
  assert.deepStrictEqual(saw, ['dig', 'pour', 'cure', 'raise', 'rough', 'finish'], 'in the order real builders do it'); assert.strictEqual(s.day - d0, 10); assert.strictEqual(M.hotelStage(s), 'done'); assert.strictEqual(M.hotelUp(s), 10); assert.ok(!M.act(s, 'hotelOpen', 9).ok); assert.ok(M.act(s, 'hotelOpen', 2).ok);
  assert.strictEqual(M.hotelOwed(s), 0); s.day += 2; assert.strictEqual(M.hotelOwed(s), 12); var c0 = s.coins; assert.ok(M.act(s, 'hotelPrice', 16).ok); assert.strictEqual(M.hotelOwed(s), 12, 'a new price doesn’t change old nights'); assert.ok(M.act(s, 'hotelPay').ok); assert.strictEqual(s.coins, c0 + 12); assert.ok(!M.act(s, 'hotelPay').ok); s.day += 500; assert.strictEqual(M.hotelOwed(s), M.HOTEL.most);
  var take = M.HOTEL.prices.map(function (p) { return p * M.hotelFull(s, p); }); assert.ok(take[0] < Math.max.apply(null, take) && take[take.length - 1] < Math.max.apply(null, take), 'the best price is in the middle');
  var load = function (q) { var v = M.validate(JSON.parse(JSON.stringify(q))); assert.ok(v.ok, v.msg); return v.state.city.hotel; }; s.place = 'city'; assert.deepStrictEqual(load(s), H, 'saved and loaded, open'); s.city.hotel.open = 0; s.city.hotel.filed = s.day - 3; s.city.hotel.paid = s.city.hotel.owed = s.city.hotel.name = 0; s.city.hotel.price = 10; assert.deepStrictEqual(load(s), H, 'saved half built');
  var old = JSON.parse(JSON.stringify(s)), oh = old.city.hotel; delete oh.filed; delete oh.base; oh.up = 4; oh.from = s.day - 1; var v2 = M.validate(old).state; v2.time = 0.01; assert.strictEqual(M.hotelStage(v2), 'build', 'a save from before permits carries on'); assert.strictEqual(M.hotelUp(v2), 6); oh.from = s.day - 9; assert.strictEqual(M.hotelStage(M.validate(old).state), 'done'); oh.up = 0; oh.from = s.day; assert.strictEqual(M.hotelStage(M.validate(old).state), 'build');
  s.city.hotel.plan[0] = 'castle'; assert.strictEqual(load(s).ok, 0, 'a broken plan goes back to the drawing board'); delete s.city.hotel; assert.strictEqual(load(s).met, 0, 'an older save');
});
test('the hotel: each guest wants something different, and there is more than one good plan', function () {
  var say = function (p, id) { return M.hotelCheck(p).filter(function (q) { return q.id === id; })[0].ok; }, all = function (p) { return M.hotelCheck(p).every(function (q) { return q.ok; }); };
  var a = ['desk', 'room', '', 'kitchen', 'room', 'room', 'bath', '', 'room', 'room', 'room', 'terrace', '', '', ''], b = ['desk', 'kitchen', '', 'lift', 'room', 'room', 'bath', '', 'room', 'room', 'room', 'terrace', '', '', '']; assert.ok(all(a)); assert.ok(all(b)); assert.strictEqual(M.hotelCost(b), 100);
  var c = b.slice(); c[3] = 'room'; c[4] = ''; c[9] = ''; assert.ok(say(c, 'cogi')); c[3] = 'bath'; assert.ok(!say(c, 'cogi'), 'no stairs for Cogi'); var d = a.slice(); d[5] = 'kitchen'; d[11] = 'lift'; assert.ok(!say(d, 'rustig'), 'a noisy neighbor'); assert.ok(!say(d, 'sonnig')); var e = a.slice(); e[5] = 'kitchen'; e[1] = 'kitchen'; assert.ok(!say(['', '', '', 'bath', '', '', '', '', 'room', '', '', '', '', '', ''], 'efikas'), 'upstairs is too far to drip');
});
test('time travel: the key, the things to do in other times, and what they change today', function () {
  var s = at(110, 'city'); s.grocery = { total: 300, tip: 90, open: 91 }; s.city.news = 95; assert.strictEqual(M.act(s, 'timeStep', 'door').ok, false, 'no key'); assert.strictEqual(M.act(s, 'timeStep', 'bake').ok, false, 'no recipe'); assert.strictEqual(M.act(s, 'timeStep', 'nothing').ok, false);
  M.PARKTRASH.forEach(function (T, i) { M.act(s, 'parkTidy', i); }); M.TIMESTEPS.forEach(function (T) { var r = M.act(s, 'timeStep', T.id); assert.ok(r.ok && r.first, T.id); assert.ok(!M.act(s, 'timeStep', T.id).first); }); assert.strictEqual(M.TIMESTEPS.filter(function (T) { return T.main; }).length, 6); assert.ok(M.TIMESTEPS.every(function (T) { return !T.main || T.now; })); assert.deepStrictEqual(M.validate(JSON.parse(JSON.stringify(s))).state.city, s.city);
});
test('the garden wagon: sold once there is a garden, and kept in the save', function () {
  var s = at(22, 'shops'); s.time = 0.2; s.coins = 200; s.grocery.tip = 0; s.grocery.open = 0; assert.ok(M.gearSold(s).indexOf('wagon') < 0); assert.ok(!M.act(s, 'buyGear', 'wagon').ok);
  s.grocery.tip = 1; s.grocery.open = 1; assert.ok(M.gearSold(s).indexOf('wagon') >= 0); assert.ok(M.act(s, 'buyGear', 'wagon').ok); assert.strictEqual(s.coins, 200 - M.GEAR.wagon.cost); assert.ok(M.validate(JSON.parse(JSON.stringify(s))).state.gear.wagon); assert.ok(!M.hasLight(Object.assign({}, s, { gear: { wagon: 1 } })));
});
test('the campground: Rustig brings a map, the number 4 keeps its timetable, and nobody gets stuck', function () {
  var s = at(100, 'shops'), again = function () { var v = M.validate(JSON.parse(JSON.stringify(s))); assert.ok(v.ok, v.msg); return v.state; }; s.grocery = { total: 300, tip: 90, open: 91 }; s.time = 0.2; s.coins = 100;
  assert.ok(!M.campOpen(s)); assert.ok(!M.act(s, 'campBus').ok, 'no map yet'); s.folk.rustig = { n: 3, d: 1 }; while (!M.folkToday(s).some(function (f) { return f.id === 'rustig'; })) s.day++;
  var r = M.act(s, 'meetFolk', 'rustig'); assert.ok(r.trail && s.camp.map === s.day); s.day += 3; assert.ok(!M.act(s, 'meetFolk', 'rustig').trail, 'only once');
  s.time = 3.5 / 24; assert.ok(!M.act(s, 'campBus').ok, 'nobody at home knows'); assert.ok(M.act(s, 'bagTell').ok); r = M.act(s, 'campBus'); assert.ok(r.ok, r.msg); assert.strictEqual(r.at, 9); assert.ok(Math.abs(r.wait - (0.5 + M.CAMPBUS.ride + M.CAMPBUS.walk)) < 1e-9); assert.strictEqual(s.coins, 100 - M.CAMPBUS.fare); assert.strictEqual(s.place, 'camp'); assert.strictEqual(again().place, 'camp'); assert.deepStrictEqual(again().camp, s.camp);
  assert.ok(!M.act(s, 'travel', 'home').ok, 'too far to walk'); assert.ok(!M.act(s, 'bikeCity').ok); s.coins = 0; s.time = 6 / 24; r = M.act(s, 'campBus'); assert.ok(r.ok && !r.out, 'the way back is paid for'); assert.strictEqual(s.place, 'shops', 'back where he got on'); assert.ok(!s.camp.told, 'every time'); M.act(s, 'bagTell'); assert.ok(!M.act(s, 'campBus').ok, 'no coins'); s.coins = 50; s.time = 0.6; assert.ok(!M.act(s, 'campBus').ok, 'the last one has gone');
  var old = JSON.parse(JSON.stringify(s)); delete old.camp; old.place = 'camp'; old = M.validate(old); assert.ok(old.ok); assert.strictEqual(old.state.place, 'pond', 'no map, no campground'); assert.strictEqual(old.state.camp.map, 0);
});
test('the wild country: different for every farm, all of it joined up, and the blazes lead home', function () {
  var seen = {}; for (var i = 0; i < 300; i++) {
    var C = M.campMap(i * 104729 + 3), T = C.tiles; seen[T.map(function (q) { return q.land.charAt(0) + q.land.charAt(1) + Object.keys(q.doors).join(''); }).join()] = 1; assert.strictEqual(T[4].land, 'camp');
    T.forEach(function (q) { var at = q, n = 0; while (at.id !== 4) { assert.ok(at.home && at.doors[at.home] !== undefined); at = T[at.doors[at.home]]; assert.ok(++n < 9); } });
    var ix = function (l) { return C.ring.indexOf(T.filter(function (q) { return q.land === l; })[0].id); }, next = function (a, b) { return (Math.abs(a - b) % 8 === 1) || Math.abs(a - b) === 7; }; assert.ok(next(ix('creek'), ix('beaver')) && next(ix('beaver'), ix('marsh')), 'the same water');
  } assert.ok(Object.keys(seen).length > 100);
});
test('the field journal: look closely, only in season, and a wrong answer is just another look', function () {
  var s = at(100, 'camp'); s.grocery = { total: 300, tip: 90, open: 91 }; s.camp.map = 1; var tile = function (P) { s.camp.at = M.campMap(s.cave.seed).tiles.filter(function (T) { return T.land === P.land && T.n === P.n; })[0].id; }, first = M.CAMPPAGES[0];
  assert.strictEqual(M.CAMPPAGES.length, 12); M.CAMPPAGES.forEach(function (P) { assert.strictEqual(P.opts.length, 3); assert.ok(P.opts[P.a] && P.fact && P.again); }); tile(first); assert.ok(!M.act(s, 'campDraw', first.id, first.a).ok, 'nothing to draw in'); assert.ok(M.act(s, 'campTalk').first); assert.ok(!M.act(s, 'campTalk').first);
  M.CAMPPAGES.forEach(function (P) { s.camp.at = 4; assert.ok(!M.act(s, 'campDraw', P.id, P.a).ok, 'not in camp'); tile(P); if (P.in) { s.day = 300; assert.ok(!M.act(s, 'campDraw', P.id, P.a).ok, P.id + ' in winter'); s.day = 100; } var w = M.act(s, 'campDraw', P.id, (P.a + 1) % 3); assert.ok(w.ok && !w.right && !s.camp.pages[P.id]); var r = M.act(s, 'campDraw', P.id, P.a); assert.ok(r.right, P.id); });
  assert.deepStrictEqual(M.validate(JSON.parse(JSON.stringify(s))).state.camp, s.camp); assert.ok(!M.act(s, 'campDraw', 'constructor', 0).ok); Object.keys(M.CAMPSIGHTS).forEach(function (k) { tile({ land: k, n: 0 }); assert.ok(M.act(s, 'campSight').first); assert.ok(!M.act(s, 'campSight').first); });
});
test('the tent: a dead branch is never all right, a poor spot is only funny, and the cabin is always there', function () {
  var night = function (day, site) { var s = at(day, 'camp'); s.grocery = { total: 300, tip: 90, open: 91 }; s.camp.map = s.camp.met = 1; if (site) { assert.ok(M.act(s, 'campPitch', site).ok, site); assert.ok(M.act(s, 'campPeg', 'in').slip); assert.ok(M.act(s, 'campPeg', 'up').slip); assert.ok(!M.act(s, 'campCover').ok, 'pegs first'); assert.ok(!M.act(s, 'campPeg', 'out').slip); assert.ok(M.act(s, 'campCover').ok); assert.ok(M.campReady(s)); assert.deepStrictEqual(M.validate(JSON.parse(JSON.stringify(s))).state.camp, s.camp); } var p = s.inv.pellets; nextDay0(s); assert.strictEqual(s.place, 'camp', 'Kreos wakes up at camp'); assert.ok(s.inv.pellets < p || M.season(s).id === 'winter', 'the fish were fed'); assert.ok(s.camp.morning); return s; };
  var s = at(100, 'camp'); s.camp.map = s.camp.met = 1; var d = M.act(s, 'campPitch', 'dead'); assert.ok(!d.ok && d.rustig && !s.camp.tent);
  assert.ok(night(100, 'pine').camp.tent, 'a good spot: the tent stays'); ['low', 'slope', 'flowers'].forEach(function (k) { var q = night(100, k); assert.ok(q.camp.tent && q.camp.slept[k]); }); assert.ok(night(100).camp.slept.cabin);
  var w = at(300, 'camp'); w.camp.map = w.camp.met = 1; assert.ok(!M.act(w, 'campPitch', 'pine').ok, 'too cold'); assert.ok(night(300).camp.slept.cabin); for (var day = 1; day < 90; day++) if ((M.weather({ day: day }) || {}).id === 'rain') break; assert.ok(/rain|sock/.test(night(day, 'low').camp.morning));
});
function camper(day) { var s = at(day, 'camp'); s.grocery = { total: 300, tip: 90, open: 91 }; s.camp.map = s.camp.met = 1; s.time = 0.2; return s; }
function sameCamp(s) { var v = M.validate(JSON.parse(JSON.stringify(s))); assert.ok(v.ok, v.msg); assert.deepStrictEqual(v.state.camp, s.camp); }
function dryDay() { for (var d = 95; d < 180; d++) if (!M.weather({ day: d })) return d; }
test('packing the bag: it has a limit, and the trip says what was missing, once', function () {
  var ten = M.CAMPBAG.filter(function (q) { return q.ten; }), s = camper(100); s.place = 'shops'; assert.ok(ten.reduce(function (n, q) { return n + q.w; }, 0) < M.BAGMAX, 'everything that matters fits');
  M.CAMPBAG.forEach(function (q) { M.act(s, 'bagPack', q.id); }); assert.ok(M.bagWeight(s.camp) <= M.BAGMAX); assert.ok(ten.every(function (q) { return s.camp.bag[q.id]; }) && !s.camp.bag.pan); assert.ok(!M.act(s, 'bagPack', 'constructor').ok); sameCamp(s);
  var go = function (day, without) { var t = camper(day); t.camp.told = true; t.camp.bag = {}; ten.forEach(function (q) { if (without.indexOf(q.id) < 0) t.camp.bag[q.id] = true; }); nextDay0(t); return t; };
  assert.ok(go(100, []).camp.skill.bag); var t = go(100, ['lamp']); assert.ok(!t.camp.skill.bag && /headlamp/.test(t.camp.morning)); t.camp.morning = ''; nextDay0(t); assert.ok(!/headlamp/.test(t.camp.morning), 'only the first night'); for (var d = 1; d < 90; d++) if ((M.weather({ day: d }) || {}).id === 'rain') break; assert.ok(/raincoat/.test(go(d, ['rain', 'lamp']).camp.morning), 'the weather picks');
});
test('the campfire: ready before it is lit, small things first, and cold before bed', function () {
  var s = camper(dryDay()); assert.ok(!M.act(s, 'fireLay', 'tinder').ok); assert.ok(M.act(s, 'firePrep', 'match').wait); ['ring', 'water'].forEach(function (k) { assert.ok(!M.act(s, 'firePrep', k).ready); }); assert.ok(!M.act(s, 'fireLay', 'tinder').ok, 'no shovel yet'); assert.ok(M.act(s, 'firePrep', 'shovel').ready);
  assert.ok(M.act(s, 'fireLay', 'logs').wrong); M.act(s, 'fireLay', 'tinder'); assert.ok(M.act(s, 'fireLay', 'tinder').wrong); M.act(s, 'fireLay', 'kindling'); assert.ok(M.act(s, 'fireLay', 'tight').wrong); assert.ok(M.act(s, 'fireLay', 'gaps').lit); assert.ok(M.campLit(s)); sameCamp(s);
  ['air', 'fuel'].forEach(function (k) { assert.ok(!M.act(s, 'fireTest', k).all); }); assert.ok(M.act(s, 'fireTest', 'heat').all); assert.ok(!M.act(s, 'campBus').ok, 'not with a fire going');
  assert.ok(M.act(s, 'fireDouse', 's').up); assert.ok(M.act(s, 'fireDouse', 'feel').hot); M.act(s, 'fireDouse', 'w'); assert.ok(M.act(s, 'fireDouse', 'feel').hot, 'one bucket is not enough'); M.act(s, 'fireDouse', 'w'); assert.ok(M.act(s, 'fireDouse', 'feel').hot); M.act(s, 'fireDouse', 's'); assert.ok(M.act(s, 'fireDouse', 'feel').hot); sameCamp(s); assert.ok(M.campLit(s)); M.act(s, 'fireDouse', 'w'); var r = M.act(s, 'fireDouse', 'feel'); assert.ok(r.cold && r.learned && !M.campLit(s) && s.camp.skill.fire); assert.ok(M.act(s, 'campBus').ok);
  ['rain', 'leaves', 'hot'].forEach(function (id) { for (var d = 1; d < 275; d++) if ((M.weather({ day: d }) || {}).id === id) break; assert.ok(d < 275, id); assert.ok(!M.act(camper(d), 'firePrep', 'ring').ok, id); });
});
test('creek water: boiled before it is poured, and never from the creek', function () {
  var s = camper(100), creek = M.campMap(s.cave.seed).tiles.filter(function (T) { return T.land === 'creek'; })[0].id; assert.ok(!M.act(s, 'campPot', 'fill').ok, 'not in camp'); s.camp.at = creek; assert.ok(M.act(s, 'campPot', 'fill').ok); assert.ok(!M.act(s, 'campPot', 'pour').ok); assert.ok(!M.act(s, 'campPot', 'drink').ok); assert.ok(M.act(s, 'campPot', 'boil').ok); sameCamp(s); assert.ok(!M.act(s, 'campPot', 'pour').ok, 'too hot'); s.time += 0.02; assert.ok(M.act(s, 'campPot', 'pour').learned); assert.strictEqual(s.camp.pot, 3); sameCamp(s);
});
function lightFire(s) { ['ring', 'water', 'shovel'].forEach(function (k) { M.act(s, 'firePrep', k); }); ['tinder', 'kindling', 'gaps'].forEach(function (k) { M.act(s, 'fireLay', k); }); if (!M.fireWhy(s)) assert.ok(M.campLit(s)); }
test('supper: on the campfire when there can be one, and on the cabin stove when there can’t', function () {
  var s = camper(dryDay()); s.camp.at = 4; s.time = 0.5; assert.ok(M.supperFire(s)); s.camp.skill.fire = 1; assert.ok(M.campGuide(s).some(function (q) { return q.id === 'supfire'; })); lightFire(s); M.act(s, 'fireDouse', 'w'); assert.ok(!M.act(s, 'campSupper').ok, 'a wet fire won’t cook'); ['w', 's', 'w', 'feel'].forEach(function (k) { M.act(s, 'fireDouse', k); }); assert.ok(!M.campLit(s)); lightFire(s); assert.ok(/off the fire/.test(M.act(s, 'campSupper').msg), 'a second fire works');
  for (var d = 1; d < 275; d++) if ((M.weather({ day: d }) || {}).id === 'rain') break; s = camper(d); s.time = 0.5; assert.ok(!M.supperFire(s)); assert.ok(/stove/.test(M.act(s, 'campSupper').msg));
  ['hot', 'leaves', 'rain'].forEach(function (id) { for (var d = 1; d < 275; d++) if ((M.weather({ day: d }) || {}).id === id) break; s = camper(d); s.camp.at = 4; assert.ok(/stove/.test(M.noFire(s)), id); assert.ok(!M.act(s, 'firePrep', 'ring').ok); assert.ok(M.act(s, 'campNoFire').ok); assert.ok(!M.noFire(s), 'he says it once'); sameCamp(s); s.time = 0.5; assert.ok(/stove/.test(M.act(s, 'campSupper').msg)); });
  s = camper(dryDay()); s.camp.at = 4; assert.ok(!M.noFire(s));
});
test('the bear box: a missed thing leaves tracks, and the tracks say who', function () {
  var s = camper(dryDay()); assert.ok(!M.act(s, 'campSupper').ok, 'too early'); s.time = 0.5; assert.ok(M.supperFire(s) && !M.act(s, 'campSupper').ok, 'no fire, no soup'); lightFire(s); assert.ok(M.act(s, 'campSupper').ok); assert.ok(M.act(s, 'campBox', 'rope').stay && !s.camp.supper.box.rope); ['sandwich', 'soup', 'trash', 'paste', 'cream'].forEach(function (k) { assert.ok(M.act(s, 'campBox', k).ok); }); assert.ok(M.act(s, 'campShut').ok); assert.ok(!M.act(s, 'campBox', 'core').ok); sameCamp(s);
  nextDay0(s); assert.deepStrictEqual(s.camp.tracks, { item: 'core', who: 'deer' }); assert.ok(!s.camp.skill.food && /tracks/.test(s.camp.morning)); sameCamp(s); assert.ok(M.act(s, 'campWho', 'fox').wrong); assert.ok(M.act(s, 'campWho', 'deer').ok && !s.camp.tracks);
  s.time = 0.5; lightFire(s); M.act(s, 'campSupper'); s.camp.fire = null; M.CAMPSMELL.forEach(function (q) { M.act(s, 'campBox', q.id); }); nextDay0(s); assert.ok(s.camp.skill.food && !s.camp.tracks);
  var old = camper(100); ['bag', 'told', 'skill', 'cold', 'fire', 'tri', 'pot', 'cool', 'supper', 'tracks'].forEach(function (k) { delete old.camp[k]; }); var v = M.validate(JSON.parse(JSON.stringify(old))); assert.ok(v.ok && v.state.place === 'camp' && v.state.camp.pot === 0, 'a save from 1.80'); nextDay0(v.state); assert.ok(v.state.camp.morning);
});
test('reading the sky: the lesson, the log, and the clouds tell the truth', function () {
  var d = dryDay(), s = camper(d), a = function () { return M.act.apply(null, [s].concat([].slice.call(arguments))); }, copy = function () { return M.validate(JSON.parse(JSON.stringify(s))).state.camp; }; s.camp.at = 4; s.time = 0.2;
  assert.ok(!a('skyGuess', false).ok, 'the lesson first'); assert.ok(a('skyLesson', 1).again && !s.camp.sky); M.SKYASK.forEach(function (q) { assert.ok(!a('skyLesson', q.a).again); }); assert.ok(!a('skyLesson', 0).ok); assert.strictEqual(copy().sky, M.SKYASK.length);
  for (var day = 1; day <= 730; day++) { var z = { day: day, time: 0.4, place: 'camp', camp: { storm: null, sky: 5, log: [] } }, k = M.campClouds(z); if (M.wetDay(day)) assert.ok(/rain|snow/.test(k)); else if (M.wetDay(day + 1)) assert.strictEqual(k, 'veil', 'day ' + day); else assert.ok(!/veil|rain|snow/.test(k), 'day ' + day); if (M.campStorm(day)) { assert.strictEqual(M.season(z).id, 'summer'); assert.ok(!M.wetDay(day)); } }
  var wet = 1; while (M.wetDay(wet) || !M.wetDay(wet + 1)) wet++; s.day = wet; s.place = 'camp'; s.time = 0.4; assert.ok(a('skyGuess', false).ok && a('skyGuess', true).ok); assert.strictEqual(s.camp.log.length, 1, 'a guess can be changed'); assert.deepStrictEqual(copy().log, [{ d: wet, wet: true, told: 0 }]); nextDay0(s); assert.ok(/guessed wet, and it was/.test(s.camp.morning), s.camp.morning); assert.ok(s.camp.skill.sky); assert.deepStrictEqual(M.skyScore(s), { right: 1, of: 1 });
  delete s.camp.sky; delete s.camp.log; delete s.camp.storm; var o = copy(); assert.ok(o.sky === 0 && o.log.length === 0 && o.storm === null, 'an older save');
});
test('a thunderstorm: into the cabin, and out 30 minutes after the last thunder', function () {
  var d = 92; while (!M.campStorm(d)) d++; var s = camper(d), a = function (w) { return M.act(s, 'stormGo', w); }, at0 = M.campStorm(d), clock = function (h) { s.time = (h - 5) / 24; }; s.camp.at = 1; assert.ok(M.fireWhy(s));
  clock(at0 - 1); assert.strictEqual(M.campClouds(s), 'tower'); assert.ok(!a('cabin').ok && !M.stormDue(s)); clock(at0 + 0.1); assert.ok(M.stormDue(s) && /thunder/.test(M.campWhy(s))); ['tent', 'tree', 'stay'].forEach(function (w) { assert.ok(a(w).again && !M.stormBusy(s)); });
  assert.ok(a('cabin').mins && s.camp.at === 4); assert.deepStrictEqual(M.validate(JSON.parse(JSON.stringify(s))).state.camp.storm, { d: d, step: 1 }); assert.ok(a('out').again); assert.ok(a('wait').rumble); assert.ok(a('out').again, 'the count starts again'); a('wait'); assert.ok(a('out').out); assert.ok(!M.stormDue(s) && !M.campWhy(s));
  s.day = 93; s.camp.storm = null; s.place = 'pond'; assert.ok(!M.stormDue(s), 'only at the camp');
});
test('the debug box: every word in its list is one it knows', function () {
  var W = M.debugWords(), had = {}, src = require('fs').readFileSync(require('path').join(__dirname, '..', 'game.js'), 'utf8'), city = src.match(/CITYJUMPS = \{([^}]*)\}/)[1]; assert.ok(W.length > 90);
  W.forEach(function (q) { assert.ok(!had[q[0]], 'twice: ' + q[0]); had[q[0]] = true; assert.ok(q[1]); if (/^(hide|show) saved$/.test(q[0]) || new RegExp("(^|[ ,'])" + q[0].replace(/ /g, '') + "'?:").test(city)) return; var s = M.demo(); M.debugJump(s, 'grocery'); if (/^(wastes|knights|reset|lament|reunion|dwarves|under|deep|emberjaw|throne)/.test(q[0])) M.debugJump(s, 'realm'); if (/^flying/.test(q[0])) M.debugJump(s, 'dragon 5'); var r = M.debugJump(s, q[0]); assert.ok(!/Unknown season/.test(r.msg), q[0] + ': ' + r.msg); });
  var z = M.demo(); M.debugJump(z, 'level 8'); assert.strictEqual(M.level(z), 8); M.debugJump(z, 'dragon 30'); assert.strictEqual(z.fantasy.dragon.good, 30);
});
test('the Dripping Cave: found first, packed second, never alone, and every cause in order', function () {
  var s = M.demo(), D; M.debugJump(s, 'grocery'); s.camp.map = 1; s.camp.met = 1; s.place = 'camp'; s.time = 0.12; s.camp.nofire = s.day; D = s.camp.drip; assert.ok(!M.act(s, 'dripFind').ok, 'only up in the hills'); assert.ok(!M.act(s, 'dripKit', 'helmet').ok);
  s.camp.at = M.caveTile(s); assert.ok(M.act(s, 'dripFind').first); assert.ok(!M.act(s, 'dripGo').ok, 'not without the right things'); assert.strictEqual(M.act(s, 'dripKit', 'candle').right, false); assert.ok(!D.kit.candle);
  M.CAVEKIT.filter(function (q) { return q.ok; }).forEach(function (q) { assert.ok(M.act(s, 'dripKit', q.id).right); }); assert.ok(D.ready); for (var i = 0; i < 60 && M.dripWhy(s); i++) s.day++; assert.strictEqual(M.dripWhy(s), ''); s.time = 0.5; assert.ok(/late/.test(M.dripWhy(s))); s.time = 0.12;
  var d0 = s.day; for (i = 0; i < 400 && M.season(s).id !== 'winter'; i++) s.day++; assert.ok(/winter/.test(M.dripWhy(s)), 'the bats are asleep'); s.day = d0;
  assert.ok(!M.act(s, 'dripLook', 'air', 1).ok); assert.ok(M.act(s, 'dripGo').first); assert.ok(!M.act(s, 'dripChain', 0).ok); M.CAVEPAGES.forEach(function (P) { assert.strictEqual(M.act(s, 'dripLook', P.id, (P.a + 1) % 3).right, false); assert.ok(!D.p[P.id]); assert.ok(M.act(s, 'dripLook', P.id, P.a).right); });
  assert.ok(!M.act(s, 'dripWall').ok); assert.strictEqual(M.act(s, 'dripChain', 3).right, false); assert.strictEqual(D.chain, 0); M.DRIPCHAIN.forEach(function (q, n) { assert.ok(M.act(s, 'dripChain', n).right); }); assert.strictEqual(M.act(s, 'dripChain', 2).right, false); assert.ok(M.act(s, 'dripChain', 0).right); assert.ok(D.dry); assert.ok(M.act(s, 'dripWall').ok);
  var b = M.validate(JSON.parse(JSON.stringify(s))).state.camp.drip; assert.deepStrictEqual(b, D); var bad = JSON.parse(JSON.stringify(s)); delete bad.camp.drip.p.air; bad = M.validate(bad).state.camp.drip; assert.strictEqual(bad.chain + bad.dry + bad.wall, 0, 'no wall without the pages');
  var old = JSON.parse(JSON.stringify(s)); delete old.camp.drip; assert.strictEqual(M.validate(old).state.camp.drip.found, 0, 'an older save');
});
test('look, don’t touch: the leaves, the tick check and the blister make one skill', function () {
  var s = camper(dryDay()), a = function () { return M.act.apply(null, [s].concat([].slice.call(arguments))); }, copy = function () { return M.validate(JSON.parse(JSON.stringify(s))).state.camp; }; s.camp.at = 4; s.time = 0.2;
  assert.ok(!a('leafPick', 0).ok, 'the drawings first'); assert.ok(a('leafLesson', 0).again && !s.camp.leaf); M.LEAFASK.forEach(function (q) { assert.ok(!a('leafLesson', q.a).again); }); assert.strictEqual(copy().leaf, M.LEAFASK.length);
  var where = {}, i, L; for (i = 0; i < 300; i++) { s.camp.leafn = i; L = M.leafRound(s); assert.strictEqual(L.length, 3); assert.strictEqual(L.filter(function (k) { return /^ivy/.test(k); }).length, 1); assert.strictEqual(new Set(L).size, 3); where[L.findIndex(function (k) { return /^ivy/.test(k); })] = 1; } assert.strictEqual(Object.keys(where).length, 3, 'it isn’t always in the same place');
  var ivy = function () { return M.leafRound(s).findIndex(function (k) { return /^ivy/.test(k); }); }; a('leafPick', ivy()); assert.strictEqual(s.camp.leafrun, 1); assert.ok(!a('leafPick', (ivy() + 1) % 3).right); assert.strictEqual(s.camp.leafrun, 0, 'in a row'); for (i = 0; i < 3; i++) a('leafPick', ivy()); assert.strictEqual(s.camp.leafrun, 3); a('leafPick', (ivy() + 1) % 3); assert.strictEqual(s.camp.leafrun, 3, 'once it’s learned, it stays learned');
  assert.ok(!M.tickDue(s) && !a('tickLook', 'hair').ok); var T = M.campMap(s.cave.seed).tiles, id = T.filter(function (q) { return q.land === 'meadow'; })[0].id; a('campEnter', id); assert.ok(!M.tickDue(s), 'back at camp, not out there'); a('campEnter', 4); assert.ok(M.tickDue(s)); assert.strictEqual(copy().brush, 1);
  M.TICKSPOTS.forEach(function (q) { var r = a('tickLook', q.id); assert.ok(r.ok, r.msg); if (r.found) { assert.strictEqual(copy().tickon, 1); assert.ok(!a('tickLook', 'hair').ok); assert.ok(a('tickOff', 'pull').again && a('tickOff', 'wait').again); assert.ok(a('tickOff', 'tell').ok); } }); assert.strictEqual(s.camp.tickn, 1); assert.ok(!M.tickDue(s) && !s.camp.skill.look);
  [0, 1, 2, 3].forEach(function (k) { s.camp.seen[k] = true; }); var r; M.AIDASK.forEach(function (q) { r = a('aidStep', q.a); }); assert.ok(r.done && r.learned && s.camp.skill.look); assert.ok(!a('aidStep', 0).ok); assert.ok(copy().skill.look && copy().aid === 3);
  ['leaf', 'leafn', 'leafrun', 'brush', 'ticks', 'tickon', 'tickn', 'aid'].forEach(function (k) { delete s.camp[k]; }); var o = copy(); assert.ok(o.leaf === 0 && o.tickn === 0 && o.ticks === null, 'an older save');
});
test('the secret stairs stay sealed until all five treasures are found', function () {
  var s = dreamer(5), R = s.realm; [0, 1, 2, 3, 4, 5].forEach(function (got) { if (got) R.opened['prize' + (got - 1)] = 1; [0, 1, 2, 3, 4].forEach(function (n) { var st = M.realmMap(R.seed, 'v' + n).things.filter(function (q) { return q.type === 'stair'; })[0]; R.map = 'v' + n; R.x = st.x - 0.5; R.y = st.y + 1.6; var r = M.act(s, 'realmTouch', st.id); assert.strictEqual(r.ok, got === 5, got + ' found, door ' + n); assert.strictEqual(R.map, (got === 5 ? 'k' : 'v') + n); }); });
  // somebody already down there when the seals came in can still walk out
  delete R.opened.prize2; var up = M.realmHere(s).things.filter(function (q) { return q.type === 'up'; })[0]; R.x = up.x + 0.5; R.y = up.y + 1.6; assert.ok(M.act(s, 'realmTouch', 'up').ok); assert.strictEqual(R.map, 'v4');
});
test('the Magic Key opens all five star doors, and can’t be lost', function () {
  var s = dreamer(5), R = s.realm, doors = M.realmMap(R.seed, 'world').things.filter(function (q) { return q.type === 'door'; }), at = function (d) { R.map = 'world'; R.x = d.x + 0.5; R.y = d.y + 1.6; return M.act(s, 'realmTouch', d.id); };
  assert.ok(!at(doors[0]).ok, 'no key yet'); assert.ok(!M.validate(JSON.parse(JSON.stringify(s))).state.realm.key); R.key = s.day; doors.forEach(function (d) { assert.ok(at(d).ok); assert.ok(R.key); });
  R.key = 0; assert.ok(M.validate(JSON.parse(JSON.stringify(s))).state.realm.key, 'back when the game loads'); R.opened = { treasure: 1 }; assert.ok(at(doors[3]).ok, 'and at the next door'); assert.ok(R.key);
});
// 1.85.7: stairs, slabs, chests and treasures keep clear of the tunnels
test('nothing stands in a way through', function () {
  ['d1', 'd2', 'v0', 'v3', 'k0'].forEach(function (key) {
    var crowded = 0, all = 0; for (var n = 0; n < 40; n++) {
      var m = M.realmMap(1000 + n * 7919, key), at = {}, ids = {}; m.things.forEach(function (T) { if (T.type === 'find') return; assert.ok(!at[T.x + ',' + T.y], 'two things in one spot'); at[T.x + ',' + T.y] = 1; ids[T.id] = 1; });
      assert.ok(M.realmOpen(m, m.start.x, m.start.y), 'the start is open');
      m.things.forEach(function (T) { if (!/^(up|down|stair|treasure)$/.test(T.type)) return; var R = m.rooms.filter(function (q) { return T.x >= q.x && T.x < q.x + q.w && T.y === q.y; })[0]; all++; if (R && [-1, 0, 1].some(function (d) { return T.x + d >= R.x && T.x + d < R.x + R.w && M.realmOpen(m, T.x + d + 0.5, R.y - 0.5); })) crowded++; });
    }
    assert.ok(crowded / all < 0.04, key + ': ' + crowded + ' of ' + all + ' crowd a tunnel');
  });
});
test('the Dry River: shut until the elves know it’s a circle, and then the riverbed starts not far from their gate, in every realm', function () {
  var n = 0; for (var i = 1; i <= 24; i++) { var m = M.realmMap(i * 7919, 'world'); assert.ok(m.dry, 'seed ' + i); assert.ok(m.bed[(m.dry.y + 1) * m.w + m.dry.x] && m.bed[(m.front.y + 1) * m.w + m.front.x], 'from one to the other'); Object.keys(m.bed).forEach(function (k) { assert.ok(M.realmOpen(m, k % m.w + 0.5, Math.floor(k / m.w) + 0.5)); }); n++; } assert.strictEqual(n, 24);
  var s = M.demo(), a = function () { return M.act.apply(null, [s].concat([].slice.call(arguments))); }, load = function () { return M.validate(JSON.parse(JSON.stringify(s))).state; }; assert.ok(M.debugJump(s, 'dry gate').ok); assert.strictEqual(s.realm.map, 'world');
  s.realm.elf.solved = 0; var r = a('realmTouch', 'drygate'); assert.ok(!r.ok && /Thorns/.test(r.msg)); assert.strictEqual(s.realm.map, 'world'); s.realm.elf.solved = 4; r = a('realmTouch', 'drygate'); assert.ok(r.ok && r.first); assert.strictEqual(s.realm.map, 'dryriver'); assert.deepStrictEqual(load().realm.elf, s.realm.elf); assert.strictEqual(load().realm.map, 'dryriver');
  a('realmStep', 32.5, 93.4); assert.ok(a('realmTouch', 'back').ok); assert.strictEqual(s.realm.map, 'world'); assert.ok(!a('realmTouch', 'drygate').first, 'only once');
});
test('the Dry River: everything can be walked to, each clue uncovers more of the bed, and the wall is at the end of it', function () {
  var s = M.demo(), a = function () { return M.act.apply(null, [s].concat([].slice.call(arguments))); }; assert.ok(M.debugJump(s, 'dry river').ok);
  var walk = function (m, x0, y0) { var seen = {}, q = [[x0, y0]]; while (q.length) { var p = q.pop(), k = p.join(); if (seen[k] || !M.realmOpen(m, p[0] + 0.5, p[1] + 0.5)) continue; seen[k] = 1; [[1, 0], [-1, 0], [0, 1], [0, -1]].forEach(function (d) { q.push([p[0] + d[0], p[1] + d[1]]); }); } return seen; }, beside = function (seen, T) { for (var y = T.y - 2; y <= T.y + 2; y++) for (var x = T.x - 2; x <= T.x + 2; x++) if (seen[x + ',' + y] && Math.hypot(T.x - x, T.y - y) <= 2) return [x + 0.5, y + 0.5]; return null; };
  var bedN = function () { var m = M.realmHere(s); return m.t.reduce(function (n, t) { return n + (t === 5 ? 1 : 0); }, 0); }, was = 0, open0 = null;
  for (var b = 0; b < 8; b++) { var mb = M.realmMap(b, 'dryriver'), sn = walk(mb, 32, 92), cave = walk(mb, 54, 11); mb.things.forEach(function (T) { assert.ok(beside(/wall|fallout/.test(T.id) ? cave : sn, T), b + ': ' + T.id); }); assert.ok(!sn['54,11'], 'the cave is only behind the waterfall'); var o = Object.keys(sn).sort().join(); open0 = open0 || o; assert.strictEqual(o, open0, 'dust never moves a wall'); assert.strictEqual(mb.foes.length, 18); mb.foes.forEach(function (f) { assert.ok(sn[Math.floor(f.x) + ',' + Math.floor(f.y)]); }); }
  M.DRYCLUES.forEach(function (q) { assert.ok(q.opts.length === 3 && q.opts[q.a]); if (q.id === 'wall') return; var T = M.realmHere(s).things.filter(function (z) { return z.clue === q.id; })[0], at = beside(walk(M.realmHere(s), 32, 92), T), xp = s.fantasy.xp; assert.ok(a('realmStep', at[0], at[1]).ok); was = bedN(); var r = a('dryLook', q.id, (q.a + 1) % 3); assert.ok(r.ok && !r.right && r.msg === q.again); assert.ok(!s.realm.elf.dry.clue[q.id]); r = a('dryLook', q.id, q.a); assert.ok(r.right); assert.strictEqual(s.fantasy.xp, xp + 10); assert.ok(q.way ? bedN() > was : bedN() === was, q.id); assert.ok(!a('dryLook', q.id, q.a).ok, 'once'); });
  a('realmStep', 31.5, 8.6); var f = a('realmTouch', 'dryfall'); assert.ok(!f.ok && /in the way/.test(f.msg)); s.realm.beaten.dryboss = s.day; assert.ok(a('realmTouch', 'dryfall').ok); assert.ok(s.realm.x > 46); a('realmStep', 54.5, 6.6); assert.ok(a('dryLook', 'wall', 2).end); assert.ok(s.realm.elf.dry.end);
  assert.deepStrictEqual(M.validate(JSON.parse(JSON.stringify(s))).state.realm.elf, s.realm.elf); a('realmStep', 54.5, 12.2); assert.ok(a('realmTouch', 'fallout').ok); assert.ok(s.realm.x < 40);
});
test('the Dry River: out of hearts, he wakes up at the last camp he rested at, and Old Mudwhisker steps aside', function () {
  var s = M.demo(), a = function () { return M.act.apply(null, [s].concat([].slice.call(arguments))); }; M.debugJump(s, 'dry river'); s.fantasy.wear = {}; a('realmStep', 17.5, 63.6); assert.ok(a('realmTouch', 'camp1').ok); assert.strictEqual(s.realm.elf.dry.camp, 1);
  s.realm.x = 31.5; s.realm.y = 13.5; assert.ok(a('realmMeet', 'dryboss').ok); for (var i = 0; i < 80 && s.realm.foe; i++) { s.cave.hp = 1; s.cave.foeHp = 50; a('caveFight', 'attack', 0.5); } assert.ok(!s.realm.foe && !s.realm.beaten.dryboss); assert.strictEqual(s.realm.map, 'dryriver'); assert.ok(Math.hypot(s.realm.x - 17.5, s.realm.y - 63.7) < 0.5); assert.ok(M.realmOpen(M.realmHere(s), s.realm.x, s.realm.y)); assert.strictEqual(s.cave.hp, M.maxHp(s));
  s.realm.x = 31.5; s.realm.y = 13.5; a('realmMeet', 'dryboss'); var r; for (i = 0; i < 80 && s.realm.foe; i++) { s.cave.hp = 5; s.cave.foeHp = 1; r = a('caveFight', 'attack', 0.5); } assert.ok(s.realm.beaten.dryboss && /last puddle/.test(r.msg)); assert.ok(!/(a|an|the) Old Mud/i.test(r.msg), 'he has a name');
});
test('the Dry River, part 2: clues by the lake, the King, three parts, a fair gate, and the river comes back', function () {
  var s = M.demo(), a = function () { return M.act.apply(null, [s].concat([].slice.call(arguments))); }, load = function () { return M.validate(JSON.parse(JSON.stringify(s))).state; }, same = function (w) { assert.deepStrictEqual(load().realm.elf, s.realm.elf, w); assert.strictEqual(load().realm.map, s.realm.map, w); };
  var walk = function (m, x0, y0) { var seen = {}, q = [[Math.floor(x0), Math.floor(y0)]]; while (q.length) { var p = q.pop(), k = p.join(); if (seen[k] || !M.realmOpen(m, p[0] + 0.5, p[1] + 0.5)) continue; seen[k] = 1; [[1, 0], [-1, 0], [0, 1], [0, -1]].forEach(function (d) { q.push([p[0] + d[0], p[1] + d[1]]); }); } return seen; };
  var goTo = function (id) { var m = M.realmHere(s), T = m.things.filter(function (q) { return q.id === id; })[0], seen = walk(m, s.realm.x, s.realm.y); assert.ok(T, id); for (var y = T.y - 2; y <= T.y + 2; y++) for (var x = T.x - 2; x <= T.x + 2; x++) if (seen[x + ',' + y] && Math.hypot(T.x - x, T.y - y) < 1.9) { s.realm.x = x + 0.5; s.realm.y = y + 0.5; return; } assert.fail('can’t walk to ' + id); };
  assert.ok(M.debugJump(s, 'dry lake').ok); assert.strictEqual(s.realm.map, 'underpeak'); same('lake'); goTo('newgate'); assert.ok(!a('realmTouch', 'newgate').ok, 'shut until the King says so'); assert.ok(!M.kingReady(s) && !a('dryTell').ok);
  M.LAKECLUES.forEach(function (q, n) { assert.ok(q.opts.length === 3 && q.opts[q.a]); assert.ok(n < 1 || !M.kingReady(s)); goTo('lake_' + q.id); assert.ok(!a('lakeLook', q.id, (q.a + 1) % 3).right); var r = a('lakeLook', q.id, q.a); assert.ok(r.right); assert.strictEqual(r.left, 2 - n); assert.ok(!a('lakeLook', q.id, q.a).ok, 'once'); });
  var th = s.realm.dwarf.throne; s.realm.dwarf.throne = 0; assert.ok(!M.kingReady(s), 'the King has to be awake'); s.realm.dwarf.throne = th; assert.ok(a('dryTell').ok); same('told'); goTo('newgate'); assert.ok(a('realmTouch', 'newgate').ok); assert.strictEqual(s.realm.map, 'newriver'); same('in');
  M.realmHere(s).things.filter(function (q) { return q.type === 'chest'; }).forEach(function (q) { goTo(q.id); }); assert.strictEqual(M.realmFoes(s).length, 8); M.realmFoes(s).forEach(function (f) { assert.ok(M.CREATURES[f.kind], f.kind); }); goTo('sluice'); assert.ok(!a('dryFlow', 7).ok && !a('realmTouch', 'sluice').ok, 'nothing to mend it with');
  [0, 1, 2].forEach(function (n) { goTo('part' + n); var r = a('realmTouch', 'part' + n); assert.ok(r.ok); assert.strictEqual(r.left, 2 - n); assert.ok(!a('realmTouch', 'part' + n).ok); }); same('parts'); goTo('sluice'); assert.ok(!a('dryLow', 2).ok, 'not before it’s set');
  for (var n = 0; n <= 12; n++) if (n !== 7) { var r0 = a('dryFlow', n); assert.ok(r0.ok && !r0.right); assert.ok(r0.msg.indexOf((n < 7 ? 'elves need ' : 'dwarves need ') + Math.abs(7 - n) + ' more') > 0, r0.msg); } assert.ok(a('dryFlow', 7).right); same('set'); assert.ok(!a('dryLow', 0).right && !a('dryLow', 1).right && !s.realm.elf.dry.water); var xp = s.fantasy.xp, r = a('dryLow', 2); assert.ok(r.right); assert.strictEqual(s.fantasy.xp, xp + 60); same('water');
  assert.ok(a('realmTouch', 'sluice').ok); assert.strictEqual(s.realm.map, 'dryriver'); same('through'); assert.ok(M.realmHere(s).wet); goTo('dryclue_wall'); assert.ok(a('realmTouch', 'dryclue_wall').ok); assert.strictEqual(s.realm.map, 'newriver'); goTo('back'); assert.ok(a('realmTouch', 'back').ok); assert.strictEqual(s.realm.map, 'underpeak'); same('back at the lake');
  assert.ok(!a('dryHome').ok); s.realm.map = 'elftown'; var m = M.realmHere(s); s.realm.x = m.start.x; s.realm.y = m.start.y; assert.ok(a('dryHome').ok); assert.ok(!a('dryHome').ok); same('home');
});
test('the Dry River, part 2: water never moves a wall, and nobody is left behind it', function () {
  var dry = M.realmMap(7, 'dryriver'), wet = M.realmMap(15, 'dryriver'), open = function (m) { var o = []; for (var y = 0; y < m.h; y++) for (var x = 0; x < m.w; x++) o.push(M.realmOpen(m, x + 0.5, y + 0.5) ? 1 : 0); return o; }, A0 = open(dry), B0 = open(wet), n = 0; A0.forEach(function (v, i) { if (v !== B0[i]) { n++; assert.ok(Math.hypot(i % 64 - 41, Math.floor(i / 64) - 15) < 1, 'only Old Mudwhisker, in his puddle'); } }); assert.ok(n <= 1);
  for (var i = 1; i <= 20; i++) { var u = M.realmMap(i * 7919, 'underpeak'); assert.strictEqual(u.things.filter(function (q) { return q.type === 'newgate' || q.type === 'lakeclue'; }).length, 4, 'seed ' + i); }
  var s = M.demo(); M.debugJump(s, 'new river'); var f = M.realmFoes(s)[0]; s.realm.x = f.x; s.realm.y = f.y; assert.ok(M.act(s, 'realmMeet', f.id).ok); for (i = 0; i < 80 && s.realm.foe; i++) { s.cave.hp = 1; s.cave.foeHp = 50; M.act(s, 'caveFight', 'attack', 0.5); } assert.strictEqual(s.realm.map, 'newriver'); assert.ok(!s.realm.foe && s.cave.hp === M.maxHp(s));
});
test('the dragon’s hints: he always knows the next step with the elves and the river, and says it first', function () {
  var s = M.demo(); M.debugJump(s, 'dragon visit'); assert.ok(M.dragonVisit(s)); assert.strictEqual(s.place, 'garden'); assert.ok(M.barnStep(s) === 4); assert.ok(M.dragonVisit(M.validate(JSON.parse(JSON.stringify(s))).state), 'still home after saving');
  var E = s.realm.elf, D = E.dry, W = s.realm.dwarf, had = {}, hint = function (re) { var h = M.dragonHint(s); assert.ok(re.test(h), h); assert.ok(!had[h]); had[h] = 1; assert.strictEqual(M.act(s, 'dragonTell', 0).msg, h); assert.ok(M.dragonNudge(s) && !/undefined/.test(h + M.dragonNudge(s))); };
  assert.strictEqual(M.dragonHint(s), ''); assert.strictEqual(M.dragonNudge(s), ''); s.camp.stars.north = 1; hint(/camping again/); E.met = 1; hint(/biggest tree/); E.saw = E.leaf = 1; hint(/silver leaf/); E.town = 1; hint(/look at everything yourself/); M.ELFCLUES.forEach(function (q) { E.clue[q.id] = 1; }); hint(/the stump/); E.solved = 1; hint(/empty line/); D.in = 1; hint(/Keep going up/);
  s.realm.beaten.dryboss = 1; hint(/behind that dry waterfall/); D.end = 1; W.in = 0; hint(/way into the mountain/); W.in = 1; hint(/much too full/); M.LAKECLUES.forEach(function (q) { D.lake[q.id] = 1; }); W.throne = 0; hint(/wake up the King/); W.throne = 1; hint(/tell the King/); D.told = 1; hint(/old workings/); D.part[0] = 1; hint(/one of the three/); D.part[1] = D.part[2] = 1; hint(/west end/); D.split = 1; hint(/dry summer/); D.water = 1; hint(/MOVING/); D.home = 1; hint(/Toeval/);
  s = M.demo(); M.debugJump(s, 'water gate'); var was = JSON.stringify(s.realm.elf); assert.ok(M.debugJump(s, 'dragon visit').ok); assert.strictEqual(JSON.stringify(s.realm.elf), was, 'the cheat word leaves the realm alone'); assert.ok(M.dragonVisit(M.validate(JSON.parse(JSON.stringify(s))).state));
});
test('a lantern for every name: think it through, ask the King, pick glowcaps, and hang all seven', function () {
  var s = M.demo(), a = function () { return M.act.apply(null, [s].concat([].slice.call(arguments))); }, same = function (w) { var v = M.validate(JSON.parse(JSON.stringify(s))).state; assert.deepStrictEqual(v.realm.elf, s.realm.elf, w); };
  var goTo = function (id) { var m = M.realmHere(s), T = m.things.filter(function (q) { return q.id === id; })[0], seen = {}, q = [[Math.floor(s.realm.x), Math.floor(s.realm.y)]]; assert.ok(T, id); while (q.length) { var p = q.pop(), k = p.join(); if (seen[k] || !M.realmOpen(m, p[0] + 0.5, p[1] + 0.5)) continue; seen[k] = 1; if (Math.hypot(T.x - p[0], T.y - p[1]) < 1.9) { s.realm.x = p[0] + 0.5; s.realm.y = p[1] + 0.5; return; } [[1, 0], [-1, 0], [0, 1], [0, -1]].forEach(function (d) { q.push([p[0] + d[0], p[1] + d[1]]); }); } assert.fail('can’t walk to ' + id); };
  assert.ok(M.debugJump(s, 'name lanterns').ok); same('start'); assert.ok(/Toeval/.test(M.dragonHint(s)));
  M.LAMPASKS.forEach(function (q, n) { assert.ok(q.opts.length === 3 && q.fact); q.opts.forEach(function (o, i) { if (i === q.a) return; var w = a('lampThink', i); assert.ok(w.ok && !w.right && w.msg.length > 10); assert.strictEqual(s.realm.elf.lamp.think, n); }); var r = a('lampThink', q.a); assert.ok(r.right); assert.strictEqual(!!r.done, n === M.LAMPASKS.length - 1); }); assert.ok(!a('lampThink', 0).ok); same('thought'); assert.ok(/King/.test(M.dragonHint(s)));
  assert.ok(!a('lampAsk').ok, 'the King isn’t here'); M.debugJump(s, 'ask the king'); assert.ok(!M.kingReady(s) && M.lampKing(s)); var th = s.realm.dwarf.throne; s.realm.dwarf.throne = 0; assert.ok(!a('lampAsk').ok); s.realm.dwarf.throne = th; assert.ok(a('lampAsk').ok); assert.ok(!a('lampAsk').ok, 'once'); same('asked');
  M.debugJump(s, 'glowcaps'); assert.ok(!a('lampMake').ok); M.CAPS.forEach(function (q, n) { goTo('cap' + n); var r = a('realmTouch', 'cap' + n); assert.ok(r.ok, r.msg); assert.strictEqual(r.left, M.CAPS.length - 1 - n); assert.ok(!a('realmTouch', 'cap' + n).ok, 'the small ones stay'); }); same('picked'); assert.ok(!a('lampMake').ok, 'too far from the bench'); var b = M.realmHere(s).bench; s.realm.x = b[0]; s.realm.y = b[1]; assert.ok(a('lampMake').ok); assert.ok(!a('lampMake').ok); same('made');
  M.debugJump(s, 'hang lanterns'); goTo('sicktree'); assert.ok(!a('lampHang', 'sicktree').ok, 'the biggest one is last'); assert.ok(!a('lampHang', 'elfclue_names').ok, 'that one is in the town'); ['elfwood', 'elftown'].forEach(function (map) { if (map === 'elftown') { s.realm.map = map; var m = M.realmHere(s); s.realm.x = m.start.x; s.realm.y = m.start.y; } M.NAMETREES.filter(function (q) { return q.map === map && q.id !== 'sicktree'; }).forEach(function (q) { goTo(q.id); assert.ok(a('lampHang', q.id).ok, q.id); assert.ok(!a('lampHang', q.id).ok); }); }); same('six up'); assert.strictEqual(M.hungCount(s.realm), 6);
  s.realm.map = 'elfwood'; s.realm.x = M.realmHere(s).start.x; s.realm.y = M.realmHere(s).start.y; goTo('sicktree'); var c = s.fantasy.coins, r = a('lampHang', 'sicktree'); assert.ok(r.ok); assert.strictEqual(r.left, 0); assert.strictEqual(s.fantasy.coins, c + 80); assert.ok(s.realm.elf.lamp.lit); same('lit'); assert.ok(/Grens/.test(M.dragonHint(s)));
});
test('the lanterns: glowcaps and a bench in every world, and old farms still open', function () {
  for (var i = 1; i <= 20; i++) { var u = M.realmMap(i * 7919, 'underpeak'); assert.strictEqual(u.things.filter(function (q) { return q.type === 'glowpatch'; }).length, M.CAPS.length, 'seed ' + i); assert.ok(M.realmOpen(u, u.bench[0], u.bench[1])); }
  var s = M.demo(); M.debugJump(s, 'river home'); s.realm.elf.dry.home = s.day; var o = JSON.parse(JSON.stringify(s)); delete o.realm.elf.lamp; var v = M.validate(o).state; assert.ok(v.realm.elf.dry.home); assert.strictEqual(v.realm.elf.lamp.think, 0); o.realm.elf.lamp = { think: 99, king: 1, cap: { 0: 1 }, made: 1, hung: { sicktree: 1 }, lit: 1 }; v = M.validate(o).state; assert.ok(!v.realm.elf.lamp.made && !v.realm.elf.lamp.lit, 'no skipping ahead');
});
test('new trees: think first, find three kinds of seed, and plant each one where it likes to be', function () {
  var s = M.demo(), a = function () { return M.act.apply(null, [s].concat([].slice.call(arguments))); }, same = function (w) { var v = M.validate(JSON.parse(JSON.stringify(s))).state; assert.deepStrictEqual(v.realm.elf, s.realm.elf, w); };
  var goTo = function (id, x0, y0) { var m = M.realmHere(s), T = m.things.filter(function (q) { return q.id === id; })[0], seen = {}, q = [[Math.floor(x0 || s.realm.x), Math.floor(y0 || s.realm.y)]]; assert.ok(T, id); while (q.length) { var p = q.pop(), k = p.join(); if (seen[k] || !M.realmOpen(m, p[0] + 0.5, p[1] + 0.5)) continue; seen[k] = 1; if (Math.hypot(T.x - p[0], T.y - p[1]) < 1.9) { s.realm.x = p[0] + 0.5; s.realm.y = p[1] + 0.5; return; } [[1, 0], [-1, 0], [0, 1], [0, -1]].forEach(function (d) { q.push([p[0] + d[0], p[1] + d[1]]); }); } assert.fail('can’t walk to ' + id); };
  assert.ok(M.debugJump(s, 'new trees').ok); same('start'); assert.ok(/Grens/.test(M.dragonHint(s))); [0, 2].forEach(function (i) { var w = a('growAsk', i); assert.ok(w.ok && !w.right && w.msg); }); assert.ok(a('growAsk', M.GROWASK.a).right); assert.ok(!a('growAsk', 1).ok); same('asked');
  ['willow', 'birch'].forEach(function (k) { goTo(M.TREEKINDS[k].from); assert.ok(a('growSeed', k).ok, k); assert.ok(!a('growSeed', k).ok); }); assert.ok(!a('growSeed', 'oak').ok, 'that one’s in the wood'); assert.ok(!a('growSeed', 'constructor').ok); s.realm.map = 'elfwood'; var m = M.realmHere(s); goTo('carved1', m.start.x, m.start.y); assert.strictEqual(a('growSeed', 'oak').left, 0); same('seeds');
  s.realm.map = 'dryriver'; m = M.realmHere(s); s.realm.x = m.start.x; s.realm.y = m.start.y; assert.strictEqual(M.growStage(s), 0); var n3 = {}; M.SPOTS.forEach(function (q, n) { n3[q.kind] = (n3[q.kind] || 0) + 1; assert.ok(M.realmOpen(m, q.x + 0.5, q.y + 0.5), 'spot ' + n); goTo('spot' + n); M.KIND_ORDER.forEach(function (k) { if (k === q.kind) return; var w = a('growPlant', n, k); assert.ok(w.ok && !w.right && w.msg.length > 20); }); assert.ok(!s.realm.elf.grow.spot[n]); var r = a('growPlant', n, q.kind); assert.ok(r.right); assert.strictEqual(r.left, 8 - n); assert.ok(!a('growPlant', n, q.kind).ok); }); assert.deepStrictEqual(n3, { willow: 3, birch: 3, oak: 3 }); same('planted');
  assert.ok(M.realmFoes(s).length > 8 && M.realmFoes(s).every(function (f) { return !M.inOdd(f.x, f.y); }), 'nothing goes near the circle'); assert.strictEqual(M.growStage(s), 1); var d = s.day; s.day = d + 1; assert.strictEqual(M.growStage(s), 2); s.day = d + 3; assert.strictEqual(M.growStage(s), 3); assert.ok(/plate on the lawn/.test(M.dragonHint(s)));
  goTo('oddspot'); [0, 1].forEach(function (i) { assert.ok(!a('oddLook', i).right); }); assert.ok(a('oddLook', M.ODDASKS[0].a).right); assert.ok(!a('oddLook', 1).ok, 'it takes a night'); same('test'); s.day++; assert.ok(!a('oddLook', 0).right); var r = a('oddLook', M.ODDASKS[1].a); assert.ok(r.right && r.done); assert.ok(!a('oddLook', 1).ok); same('the place'); assert.ok(/shadow/.test(M.dragonHint(s)));
  M.SPOTS.forEach(function (q) { assert.ok(!M.inOdd(q.x + 0.5, q.y + 0.5), 'nothing is planted in the circle'); });
});
test('new trees: no skipping ahead, and older farms still open', function () {
  var s = M.demo(); M.debugJump(s, 'last lantern'); var o = JSON.parse(JSON.stringify(s)); o.realm.elf.grow = { ask: 1, seed: { oak: 1 }, spot: { 0: 1 }, done: 1, test: 1, odd: 1 }; var v = M.validate(o).state; assert.ok(!v.realm.elf.grow.ask && !v.realm.elf.grow.done, 'not before the lanterns'); delete o.realm.elf.grow; assert.strictEqual(M.growStage(M.validate(o).state), 0);
  M.debugJump(s, 'plant trees'); o = JSON.parse(JSON.stringify(s)); o.realm.elf.grow.done = 5; o.realm.elf.grow.odd = 5; v = M.validate(o).state; assert.ok(!v.realm.elf.grow.done && !v.realm.elf.grow.odd);
});
test('the Rotten Realm, part 1: copy the old writing, read it, agree, and open the lid', function () {
  var s = M.demo(), a = function () { return M.act.apply(null, [s].concat([].slice.call(arguments))); }, same = function (w) { var v = M.validate(JSON.parse(JSON.stringify(s))).state; assert.deepStrictEqual(v.realm.elf, s.realm.elf, w); assert.strictEqual(v.realm.map, s.realm.map, w); };
  var goTo = function (id) { var m = M.realmHere(s), T = m.things.filter(function (q) { return q.id === id; })[0], seen = {}, q = [[Math.floor(s.realm.x), Math.floor(s.realm.y)]]; assert.ok(T, id); while (q.length) { var p = q.pop(), k = p.join(); if (seen[k] || !M.realmOpen(m, p[0] + 0.5, p[1] + 0.5)) continue; seen[k] = 1; if (Math.hypot(T.x - p[0], T.y - p[1]) < 1.9) { s.realm.x = p[0] + 0.5; s.realm.y = p[1] + 0.5; return; } [[1, 0], [-1, 0], [0, 1], [0, -1]].forEach(function (d) { q.push([p[0] + d[0], p[1] + d[1]]); }); } assert.fail('can’t walk to ' + id); };
  var ask = function (act, L) { L.forEach(function (q, n) { assert.strictEqual(q.opts.length, 3); [0, 1, 2].forEach(function (i) { if (i === q.a) return; var w = a(act, i); assert.ok(w.ok && !w.right && w.msg.length > 20, act + n); }); var r = a(act, q.a); assert.ok(r.right && r.msg); assert.strictEqual(!!r.done, n === L.length - 1); }); assert.ok(!a(act, 0).ok); };
  assert.ok(M.debugJump(s, 'old writing').ok); same('start'); assert.ok(!a('lidOpen').ok && !a('realmTouch', 'lid').ok, 'just dust, for now'); s.realm.y = 67.5; s.realm.x = 52.5; goTo('dry_names'); assert.ok(a('rotRub').ok); assert.ok(!a('rotRub').ok); same('copied'); assert.ok(/Toeval/.test(M.dragonHint(s)));
  s.realm.map = 'elftown'; s.realm.x = 27.5; s.realm.y = 31.2; assert.ok(!a('rotAgree', 0).ok, 'nobody knows yet'); assert.ok(M.realmFoes(s).length > 3); M.OLDWORDS.forEach(function (q) { assert.strictEqual(q.opts[q.a], q.word); }); ask('rotRead', M.OLDWORDS); same('read'); goTo('moot'); ask('rotAgree', M.LIDASKS); assert.ok(s.realm.elf.rot.yes); same('yes');
  s.realm.map = 'dryriver'; s.realm.x = 52.5; s.realm.y = 67.5; goTo('lid'); assert.ok(a('lidOpen').ok); assert.ok(!a('lidOpen').ok); same('open'); assert.ok(a('realmTouch', 'lid').ok); assert.strictEqual(s.realm.map, 'rotgate'); same('down'); assert.ok(!a('humusTalk').ok, 'too far off'); s.realm.x = M.ROTG.humus[0]; s.realm.y = M.ROTG.humus[1] + 1.4; assert.ok(a('humusTalk').first); assert.ok(!a('humusTalk').first); same('met');
  ['rl_leafheap', 'rl_threads', 'rl_bigcap', 'rchest0', 'rcamp', 'rotdown'].forEach(goTo); goTo('rotup'); assert.ok(a('realmTouch', 'rotup').ok); assert.strictEqual(s.realm.map, 'dryriver'); assert.ok(M.realmOpen(M.realmHere(s), s.realm.x, s.realm.y)); s.realm.map = 'elftown'; assert.strictEqual(M.realmFoes(s).length, 0, 'the lost ones have gone home');
  var o = JSON.parse(JSON.stringify(s)); delete o.realm.elf.rot; assert.ok(!M.validate(o).state.realm.elf.rot.rub); o.realm.elf.rot = { rub: 0, read: 9, agree: 9, yes: 1, open: 1, met: 1 }; assert.ok(!M.validate(o).state.realm.elf.rot.open, 'no skipping ahead');
});
test('Slice of Town: the sign, the dough, a shift once a day, and orders that can always be made', function () {
  var s = at(120, 'home'), P; M.debugJump(s, 'grocery'); M.debugJump(s, 'free skate'); s.place = 'city'; s.time = 0.25; P = s.city.slice; assert.strictEqual(M.sliceStep(s), 'sign'); assert.ok(!M.act(s, 'sliceDough', 6).ok); assert.ok(!M.act(s, 'sliceShift', 4).ok);
  assert.ok(M.act(s, 'sliceMeet').ok); assert.ok(!M.act(s, 'sliceMeet').ok); assert.strictEqual(M.sliceStep(s), 'dough'); var c = s.coins; assert.deepStrictEqual(M.sliceLoad(s), { flour: 10, water: 3 }); assert.ok(M.act(s, 'sliceDough', 2).dry); assert.ok(M.act(s, 'sliceDough', 4).wet); assert.strictEqual(s.coins, c); var r = M.act(s, 'sliceDough', 3); assert.ok(r.good && r.first); assert.strictEqual(s.coins, c + M.SLICE.mixpay);
  assert.strictEqual(M.sliceStep(s), 'wait'); assert.ok(!M.act(s, 'sliceShift', 4).ok, 'the dough needs a night'); s.day++; assert.strictEqual(M.sliceStep(s), 'work'); s.time = 0.62; assert.strictEqual(M.sliceStep(s), 'late'); s.time = 0.25;
  assert.strictEqual(M.sliceTickets(s).length, 4); assert.deepStrictEqual(M.sliceTickets(s), M.sliceTickets(s)); c = s.coins; r = M.act(s, 'sliceShift', 99); assert.ok(r.perfect && r.first && r.slice); assert.strictEqual(s.coins, c + M.SLICE.pay + 4); assert.ok(!M.act(s, 'eatOut', 'pizza').ok, 'the last slice was supper'); assert.ok(!M.act(s, 'sliceShift', 4).ok, 'once a day'); assert.strictEqual(M.sliceStep(s), 'mix');
  assert.deepStrictEqual(M.sliceLoad(s), { flour: 20, water: 6 }); assert.ok(M.act(s, 'sliceDough', 6).good); assert.strictEqual(M.sliceStep(s), 'done'); assert.deepStrictEqual(M.validate(JSON.parse(JSON.stringify(s))).state.city.slice, P); s.day++; assert.strictEqual(M.sliceStep(s), 'work');
  // every load of dough comes to whole cups, and every kind of order has an answer
  M.SLICE.loads.forEach(function (f, i) { P.mixes = i; var L = M.sliceLoad(s); assert.strictEqual(L.water * 10, L.flour * 3); assert.strictEqual(L.water, Math.floor(L.water)); });
  var ones = function (m) { return m.toString(2).replace(/0/g, '').length; }; Object.keys(M.SLICEORDER).forEach(function (k) { for (var q = 0; q < 12; q++) { var T = M.SLICEORDER[k]('mush', 'olive', q), N = T.rules.filter(function (R) { return R[0] === 'n'; }), yes = false; for (var a = 0; a < 512 && !yes; a++) if (ones(a) === N[0][2]) for (var b = 0; b < 512 && !yes; b++) if (ones(b) === (N[1] ? N[1][2] : 0)) yes = !M.sliceCheck(T, [0, 1, 2, 3, 4, 5, 6, 7, 8].map(function (i) { return (a >> i & 1 ? ['mush'] : []).concat(b >> i & 1 ? ['olive'] : []); })); assert.ok(yes, T.t); } });
  var bare = function () { return [[], [], [], [], [], [], [], [], []]; }, T = M.SLICEORDER.one('mush', 'olive', 0), pie = bare(); assert.ok(/Where are/.test(M.sliceCheck(T, pie))); pie[0] = pie[1] = pie[2] = ['mush']; assert.strictEqual(M.sliceCheck(T, pie), ''); pie[5] = ['onion']; assert.ok(/Nobody asked for onions/.test(M.sliceCheck(T, pie)));
  assert.ok(M.sliceNext(0, 1) && M.sliceNext(4, 7) && !M.sliceNext(2, 3) && !M.sliceNext(0, 4)); for (var d = 0; d < 40; d++) { s.day++; P.n = d % 9; M.sliceTickets(s).forEach(function (q) { assert.ok(q.who && q.t.length < 130, q.t); assert.ok(new Set(q.rules.filter(function (R) { return R[0] === 'n'; }).map(function (R) { return R[1]; })).size === q.rules.filter(function (R) { return R[0] === 'n'; }).length); }); }
});
test('the Rotten Realm, part 2: air for the Stink, water for the threads, and a bridge of mushrooms each time', function () {
  var s = M.demo(), O, D, a = function () { return M.act.apply(null, [s].concat([].slice.call(arguments))); }, go = function (id) { var m = M.realmHere(s), T = m.things.filter(function (q) { return q.id === id; })[0], b = null; assert.ok(T, id); for (var y = T.y - 2; y <= T.y + 2; y++) for (var x = T.x - 2; x <= T.x + 2; x++) if (M.realmOpen(m, x + 0.5, y + 0.5) && Math.hypot(x - T.x, y - T.y) < 2.3 && (!b || Math.hypot(x - T.x, y - T.y) < b[0])) b = [Math.hypot(x - T.x, y - T.y), x, y]; assert.ok(b, id); s.realm.x = b[1] + 0.5; s.realm.y = b[2] + 0.5; },
    reach = function () { var m = M.realmHere(s), T = m.start, Q = [[Math.floor(T.x), Math.floor(T.y)]], seen = {}, near = {}; while (Q.length) { var q = Q.pop(), k = q[0] + ',' + q[1]; if (seen[k] || !M.realmOpen(m, q[0] + 0.5, q[1] + 0.5)) continue; seen[k] = 1; [[1, 0], [-1, 0], [0, 1], [0, -1]].forEach(function (d) { Q.push([q[0] + d[0], q[1] + d[1]]); }); } m.things.forEach(function (T) { [[0, 1], [0, -1], [2, 0], [-2, 0], [1, 0], [-1, 0]].forEach(function (d) { if (seen[(T.x + d[0]) + ',' + (T.y + d[1])]) near[T.id] = 1; }); }); return near; },
    same = function () { assert.deepStrictEqual(M.validate(JSON.parse(JSON.stringify(s))).state.realm.elf.rot, s.realm.elf.rot); };
  assert.ok(M.debugJump(s, 'the stink').ok); O = s.realm.elf.rot; D = O.deep; go('rotdown'); assert.ok(!a('realmTouch', 'rotdown').ok, 'the Stink is in the way'); assert.ok(!a('stinkAir').ok); assert.ok(!a('reedGet', 0).ok, 'he doesn’t know yet'); assert.ok(!a('stinkAsk', 0).right); assert.ok(a('stinkAsk', 1).right); same();
  [0, 1, 2].forEach(function (n) { go('reed' + n); assert.strictEqual(a('reedGet', n).n, n + 1); assert.ok(!a('reedGet', n).ok); }); go('rotdown'); assert.ok(a('stinkAir').ok); same(); assert.ok(a('realmTouch', 'rotdown').ok); assert.strictEqual(s.realm.map, 'rotdeep');
  var N = reach(); assert.ok(N.knot_a && N.drip0 && !N.knot_b && !N.drip1); go('knot_a'); assert.ok(!a('knotWet', 'a').ok, 'nobody knows what it needs'); assert.ok(!a('deepAsk', 0).right); assert.ok(a('deepAsk', 2).right); assert.ok(!a('knotWet', 'a').ok, 'no water'); go('drip0'); assert.ok(a('dripFill', 0).ok); assert.ok(!a('dripFill', 0).ok, 'full'); assert.strictEqual(D.cup, 2); go('knot_a'); assert.ok(a('knotWet', 'a').bridge); same();
  N = reach(); assert.ok(N.knot_b && N.knot_c && N.drip1 && !N.knot_d && !N.crew_tiny); go('knot_b'); assert.ok(!a('knotWet', 'b').bridge); go('knot_c'); assert.ok(!a('knotWet', 'c').ok, 'two sips to a cup'); go('drip1'); a('dripFill', 1); go('knot_c'); assert.ok(a('knotWet', 'c').bridge); go('drip1'); a('dripFill', 1); same();
  N = reach(); assert.ok(N.knot_d && N.knot_e && !N.crew_tiny); go('knot_d'); a('knotWet', 'd'); go('knot_e'); assert.ok(a('knotWet', 'e').all); N = reach(); M.realmHere(s).things.forEach(function (T) { assert.ok(N[T.id], 'can’t get to ' + T.id); }); M.realmHere(s).foes.forEach(function (f) { assert.ok(M.realmOpen(M.realmHere(s), f.x, f.y), f.id); });
  s.realm.x = 32.5; s.realm.y = 11.5; assert.ok(a('deepEnd').first); assert.ok(!a('deepEnd').first); same(); go('heapup'); assert.ok(a('realmTouch', 'heapup').ok); assert.strictEqual(s.realm.map, 'rotgate');
  var z = JSON.parse(JSON.stringify(s)); z.realm.elf.rot.air = 0; assert.strictEqual(M.validate(z).state.realm.elf.rot.deep.ask, 0, 'nothing below without the way down');
  ['blupper', 'sourpuff'].forEach(function (k) { assert.ok(M.CREATURES[k] && M.palText({ kind: k, wins: 0 })); });
});
test('the donate button: the right PayPal button, in a new tab, and nothing loaded from PayPal before it’s pressed', function () {
  var h = require('fs').readFileSync(require('path').join(__dirname, '..', 'index.html'), 'utf8'); assert.ok(/<a href="https:\/\/www\.paypal\.com\/donate\/\?hosted_button_id=QH6U5RQ5W7B5U" target="_blank" rel="noopener"/.test(h)); assert.ok(!/paypalobjects|pixel\.gif/.test(h));
});
test('the Rotten Realm, part 3: the chewers’ log and the diggers’ dirt, and every puzzle can be solved', function () {
  // the log: the goals are the best there is, or close to it, and one long crunch beats a short one
  var best = function (n) { var L = M.CHEWS[n], top = 0, how = null, seen = {}, rec = function (cuts) { var q = M.chewRun(n, cuts); if (!q) return; var k = q.pieces.map(function (p) { return [p.x, p.y, p.w, p.h].join(); }).sort().join('|'); if (seen[k]) return; seen[k] = 1; if (q.edge > top) { top = q.edge; how = cuts; } if (cuts.length < L.cuts) q.pieces.forEach(function (p) { var i; for (i = 1; i < p.w; i++) rec(cuts.concat([[p.x, p.y, 'v', p.x + i]])); for (i = 1; i < p.h; i++) rec(cuts.concat([[p.x, p.y, 'h', p.y + i]])); }); }; rec([]); return [top, how]; }, ways = [0, 1, 2].map(best); ways.forEach(function (w, n) { assert.strictEqual(w[0], M.CHEWS[n].goal, 'log ' + n); });
  assert.strictEqual(M.chewRun(0, []).edge, 16); assert.strictEqual(M.chewRun(0, [[0, 0, 'v', 3]]).edge, 20); assert.strictEqual(M.chewRun(0, [[0, 0, 'h', 1]]).edge, 28); assert.strictEqual(M.chewRun(2, [[0, 0, 'h', 2]]), null, 'through the knot'); assert.strictEqual(M.chewRun(0, [[0, 0, 'v', 6]]), null); assert.strictEqual(M.chewRun(0, [[0, 0, 'h', 1], [0, 0, 'v', 3]]), null, 'too many crunches');
  // the dirt: one way through each
  var walk = function (n, stops) { var at = [Math.floor(M.DIGS[n].m[0].length / 2), -1], P = []; stops.forEach(function (q) { while (at[0] !== q[0] || at[1] !== q[1]) { at = at[0] !== q[0] ? [at[0] + (q[0] > at[0] ? 1 : -1), at[1]] : [at[0], at[1] + (q[1] > at[1] ? 1 : -1)]; P.push(at); } }); return P; };
  var digs = [walk(0, [[2, -1], [2, 2]]), walk(1, [[3, 2], [2, 2], [2, 4], [1, 4], [2, 4], [2, 2], [3, 2], [3, -1], [6, -1], [6, 2]]), walk(2, [[0, -1], [0, 2], [1, 2], [1, 4], [1, 2], [0, 2], [0, -1], [7, -1], [7, 2], [6, 2], [6, 4], [6, 2], [7, 2], [7, -1], [3, -1], [3, 2]])];
  digs.forEach(function (P, n) { var q = M.digRun(n, P); assert.ok(q && q.done, 'dirt ' + n); }); assert.strictEqual(M.digRun(0, [[1, -1], [1, 0], [1, 1]]), null, 'a rock'); assert.strictEqual(M.digRun(0, [[3, 0], [3, 2]]), null, 'no jumping'); assert.strictEqual(M.digRun(0, walk(0, [[3, 3], [4, 3], [5, 3], [6, 3]])), null, 'too hungry');
  // playing it
  var s = M.demo(), a = function () { return M.act.apply(null, [s].concat([].slice.call(arguments))); }, C; assert.ok(M.debugJump(s, 'the crossroads').ok); s.realm.elf.rot.deep.end = 0; s.realm.x = 21.5; s.realm.y = 8.6; assert.ok(!a('realmTouch', 'crew_chewers').ok, 'not before Old Humus says'); s.realm.elf.rot.deep.end = s.day;
  [['chewers', 'chewRound', ways.map(function (w) { return w[1]; }), [21, 7]], ['diggers', 'digRound', digs, [36, 4]]].forEach(function (Q, i) { s.realm.x = Q[3][0] + 0.5; s.realm.y = Q[3][1] + 1.6; assert.ok(a('realmTouch', 'crew_' + Q[0]).ok); assert.strictEqual(s.realm.map, M.CREWDEN[Q[0]].map); C = s.realm.elf.rot.crew[Q[0]]; s.realm.x = 14.5; s.realm.y = 9; assert.ok(!a(Q[1], Q[2][0]).ok, 'say hello first'); assert.ok(a('crewMeet', Q[0]).first); assert.ok(!a(Q[1], []).ok); var g = s.fantasy.coins; Q[2].forEach(function (z, n) { var r = a(Q[1], z); assert.ok(r.ok && r.n === n + 1 && r.done === (n === 2)); }); assert.strictEqual(s.fantasy.coins, g + 40); assert.ok(C.done); assert.ok(!a(Q[1], Q[2][2]).ok);
    assert.deepStrictEqual(M.validate(JSON.parse(JSON.stringify(s))).state.realm.elf.rot, s.realm.elf.rot); s.realm.x = 14.5; s.realm.y = 18; assert.ok(a('realmTouch', 'denout').ok); assert.strictEqual(s.realm.map, 'rotdeep'); assert.ok(M.realmOpen(M.realmHere(s), s.realm.x, s.realm.y)); assert.strictEqual(M.crewsDone(s.realm), i + 1); });
});
test('the Rotten Realm, part 3: the threads and the tiny ones, and every puzzle can be solved', function () {
  // the threads: there's just enough, and never more than you need
  var best = M.THREADS.map(function (L, n) { var top = null, m, E, q; for (m = 0; m < 1 << L.links.length; m++) { E = L.links.map(function (z, i) { return i; }).filter(function (i) { return m >> i & 1; }); q = M.threadRun(n, E); if (q && q.done && (!top || q.used < top[0])) top = [q.used, E]; } assert.ok(top, 'threads ' + n); assert.strictEqual(top[0], L.string, 'threads ' + n); return top[1]; });
  assert.strictEqual(M.threadRun(0, [6]), null, 'it has to start from home'); assert.strictEqual(M.threadRun(0, [0, 0]), null); assert.ok(M.threadRun(0, [0]).loose.length === 1);
  // growing the shortest thread to somebody new always works, in the first two
  [0, 1].forEach(function (n) { var E = [], q = M.threadRun(n, E); while (!q.done) { var k = M.THREADS[n].links.map(function (z, i) { return i; }).filter(function (i) { var z = M.THREADS[n].links[i]; return !q.on[z[0]] !== !q.on[z[1]]; }).sort(function (a, b) { return M.threadLong(n, a) - M.threadLong(n, b); })[0]; E.push(k); q = M.threadRun(n, E); assert.ok(q, 'ran out'); } });
  // the heaps: a heap this warm has to be a full square, and the biggest one needs its stick near the middle
  var fill = function (n) { var W = Math.sqrt(M.HEAPS[n].parts.join('').split('#').length - 1), g = {}, L = [], out = [], rec = function (i) { while (i < W * W && g[i]) i++; if (i === W * W) { out.push(L.slice()); return; } M.HEAPS[n].parts.forEach(function (p, k) { if (L.some(function (q) { return q[0] === k; })) return; for (var r = 0; r < 4; r++) { var P = M.heapPart(n, k, r), top = P.filter(function (q) { return q[1] === 0; }).map(function (q) { return q[0]; }).sort()[0], x = i % W - top, y = Math.floor(i / W), at = P.map(function (q) { return [q[0] + x, q[1] + y]; }); if (at.some(function (q) { return q[0] < 0 || q[0] >= W || q[1] >= W || g[q[1] * W + q[0]]; })) continue; at.forEach(function (q) { g[q[1] * W + q[0]] = 1; }); L.push([k, r, x + 1, y + 1]); if (out.length < 4000) rec(i + 1); L.pop(); at.forEach(function (q) { g[q[1] * W + q[0]] = 0; }); } }); }; assert.strictEqual(W, [3, 4, 5][n]); rec(0); return out; };
  var heaps = [0, 1, 2].map(function (n) { var all = fill(n), good = all.filter(function (L) { var q = M.heapRun(n, L); assert.ok(q && q.temp === M.HEAPS[n].need); return q.done; }); assert.ok(good.length, 'heap ' + n); if (n === 2) assert.ok(good.length < all.length, 'some of them are stuffy'); return good[0]; });
  assert.strictEqual(M.heapRun(0, [[0, 0, 5, 0]]), null, 'off the edge'); assert.strictEqual(M.heapRun(0, [[0, 0, 0, 0], [1, 0, 0, 0]]), null, 'on top of each other'); assert.strictEqual(M.heapRun(0, []).temp, 50);
  // playing it
  var s = M.demo(), a = function () { return M.act.apply(null, [s].concat([].slice.call(arguments))); }, C; assert.ok(M.debugJump(s, 'the crossroads').ok); s.realm.elf.rot.deep.end = s.day;
  [['threads', 'threadRound', best, [28, 4]], ['tiny', 'heapRound', heaps, [43, 7]]].forEach(function (Q, i) { s.realm.x = Q[3][0] + 0.5; s.realm.y = Q[3][1] + 1.6; assert.ok(a('realmTouch', 'crew_' + Q[0]).ok); assert.strictEqual(s.realm.map, M.CREWDEN[Q[0]].map); C = s.realm.elf.rot.crew[Q[0]]; s.realm.x = 14.5; s.realm.y = 9; assert.ok(!a(Q[1], Q[2][0]).ok, 'say hello first'); assert.ok(a('crewMeet', Q[0]).first); assert.ok(!a(Q[1], []).ok); Q[2].forEach(function (z, n) { var r = a(Q[1], z); assert.ok(r.ok && r.done === (n === 2)); if (r.done) assert.strictEqual(r.crews, i + 1); }); assert.ok(C.done);
    assert.deepStrictEqual(M.validate(JSON.parse(JSON.stringify(s))).state.realm.elf.rot, s.realm.elf.rot); s.realm.x = 14.5; s.realm.y = 18; assert.ok(a('realmTouch', 'denout').ok); assert.ok(M.realmOpen(M.realmHere(s), s.realm.x, s.realm.y)); });
  // somebody who saved in 2.0 has only two crews in the file
  var old = JSON.parse(JSON.stringify(s)); delete old.realm.elf.rot.crew.threads; delete old.realm.elf.rot.crew.tiny; old = M.validate(old).state; assert.strictEqual(old.realm.elf.rot.crew.threads.done, 0); assert.ok(M.debugJump(s, 'threads').ok && s.realm.map === 'threadden'); assert.ok(M.debugJump(s, 'tiny ones').ok && s.realm.map === 'tinyden');
});
test('the Rotten Realm, part 4: the Big Stink can always be put right, whatever goes in', function () {
  var next = function (q, stop) { var L = [[q, []]], seen = {}; while (L.length) { var z = L.shift(); if (M.mixGood(z[0])) return z[1]; Object.keys(M.MIXES).forEach(function (k) { var b = M.mixAdd(z[0], k), id = JSON.stringify(b); if (seen[id]) return; seen[id] = 1; L.push([b, z[1].concat(k)]); }); } return null; };
  var ways = M.STINKS.map(function (q) { return next(q); }); ways.forEach(function (w) { assert.ok(w && w.length >= 4 && w.length <= 6, 'four to six trips'); }); for (var a0 = 0; a0 <= 10; a0++) for (var w0 = 0; w0 <= 10; w0++) for (var m0 = -6; m0 <= 6; m0++) assert.ok(next({ air: a0, wet: w0, mix: m0 }), 'no way out of ' + [a0, w0, m0]);
  // each one smells different, and one thing alone doesn't always do it
  assert.deepStrictEqual(M.STINKS.map(function (q) { return M.mixSmell(q).smell; }), ['rotten eggs', 'an old litter box', 'dust']); assert.ok(ways[0].indexOf('brown') >= 0); assert.ok(ways[1].every(function (k) { return k === 'brown'; })); assert.ok(ways[2].indexOf('water') >= 0 && ways[2].indexOf('green') >= 0); assert.strictEqual(M.mixSmell({ air: 7, wet: 6, mix: 0 }).need.length, 0);
  // playing it
  var s = M.demo(), a = function () { return M.act.apply(null, [s].concat([].slice.call(arguments))); }; assert.ok(M.debugJump(s, 'the crossroads').ok); var O = s.realm.elf.rot; O.deep.end = s.day; s.realm.x = 32.5; s.realm.y = 5.6; assert.ok(!a('stinkTell').ok, 'not without the crews'); Object.keys(O.crew).forEach(function (k) { O.crew[k] = { met: s.day, n: 3, done: s.day }; });
  assert.ok(!a('realmTouch', 'pitdoor').ok, 'nailed shut'); assert.ok(a('stinkTell').first); assert.ok(a('realmTouch', 'pitdoor').ok); assert.strictEqual(s.realm.map, 'rotpit'); assert.ok(!a('stinkRound', ways[0]).ok, 'say hello first'); assert.ok(a('stinkMeet').first); assert.ok(!a('stinkRound', []).ok); assert.ok(!a('stinkRound', ['jam']).ok); assert.ok(!a('stinkRound', ways[1]).ok || M.mixGood(ways[1].reduce(M.mixAdd, M.STINKS[0])));
  s = M.validate(s).state; s.realm.elf.rot.stink.n = 0; var g = s.fantasy.coins; ways.forEach(function (w, n) { var r = a('stinkRound', w); assert.ok(r.ok && r.done === (n === 2), 'round ' + n); }); assert.strictEqual(s.fantasy.coins, g + 120); assert.ok(s.realm.elf.rot.stink.end); assert.ok(!a('stinkRound', ways[2]).ok); assert.deepStrictEqual(M.validate(JSON.parse(JSON.stringify(s))).state.realm.elf.rot, s.realm.elf.rot);
  s.realm.x = 16.5; s.realm.y = 21.6; assert.ok(a('realmTouch', 'denout').ok); assert.strictEqual(s.realm.map, 'rotdeep'); assert.ok(M.realmOpen(M.realmHere(s), s.realm.x, s.realm.y)); var old = JSON.parse(JSON.stringify(s)); delete old.realm.elf.rot.stink; assert.strictEqual(M.validate(old).state.realm.elf.rot.stink.ask, 0); assert.ok(M.debugJump(s, 'big stink').ok && s.realm.map === 'rotpit');
});
console.log(passed + ' tests passed');
test('looking after the dragon: good days add up, he grows slowly, and a missed day does no harm', function () {
  var s = dreamer(13); M.act(s, 'wakeUp'); s.place = 'home'; assert.ok(!M.act(s, 'careDragon', 'feed').ok, 'no dragon yet'); s.fantasy.egg = 1; s.fantasy.dragon = { day: s.day, name: 'Ember', good: 0, on: 0, did: {} };
  assert.strictEqual(M.dragonInches(s), 12, 'exactly one ruler'); s.garden.crops = { carrots: 1 }; var c = s.coins; assert.ok(/garden/.test(M.act(s, 'careDragon', 'feed').msg)); assert.strictEqual(s.garden.crops.carrots, 0); assert.strictEqual(s.coins, c); assert.ok(!M.act(s, 'careDragon', 'feed').ok, 'once a day');
  M.nextDay(s); assert.strictEqual(s.fantasy.dragon.good, 0, 'one thing is not quite a good day'); s.place = 'home'; s.coins = 20; assert.ok(M.act(s, 'careDragon', 'feed').ok); assert.strictEqual(s.coins, 18, 'a snack from the shop'); assert.ok(/good day/.test(M.act(s, 'careDragon', 'brush').msg)); M.nextDay(s); assert.strictEqual(s.fantasy.dragon.good, 1);
  M.nextDay(s); assert.strictEqual(s.fantasy.dragon.good, 1, 'a missed day takes nothing away'); assert.ok(!M.act(s, 'careDragon', 'toString').ok);
  s.fantasy.dragon.good = M.SIZES[1].at - 1; assert.strictEqual(M.dragonSize(s), 0); s.place = 'home'; M.act(s, 'careDragon', 'play'); M.act(s, 'careDragon', 'brush'); assert.deepStrictEqual(M.validate(JSON.parse(JSON.stringify(s))).state.fantasy.dragon, s.fantasy.dragon); M.nextDay(s); assert.strictEqual(M.dragonSize(s), 1);
  // his days: the house, then the garage once it's cleared, then the barn once it's built
  s.house.junk = s.house.junk.map(function () { return false; }); assert.strictEqual(M.dragonPlace(s), 'home', 'the garage is full of junk'); s.house.junk = s.house.junk.map(function () { return true; }); assert.strictEqual(M.dragonPlace(s), 'garage'); s.place = 'home'; assert.ok(!M.act(s, 'careDragon', 'play').ok); s.place = 'garage'; assert.ok(M.act(s, 'careDragon', 'play').ok);
  s.fantasy.dragon.good = M.SIZES[2].at; assert.strictEqual(M.dragonPlace(s), 'garage', 'no barn yet'); s.garden.barn = { start: 1, n: 12, done: 1, lem: 0 }; assert.strictEqual(M.dragonPlace(s), 'garden'); s.place = 'garden'; assert.ok(M.act(s, 'careDragon', 'brush').ok);
  // each time he moves, Kreos hears something until he goes and looks
  s.fantasy.dragon.good = M.SIZES[1].at; s.place = 'home'; delete s.fantasy.dragon.met; assert.strictEqual(M.dragonHeard(s), 'garage'); assert.ok(M.act(s, 'travel', 'garage').ok); assert.strictEqual(M.dragonHeard(s), null); s = M.validate(JSON.parse(JSON.stringify(s))).state; assert.strictEqual(M.dragonHeard(s), null, 'saved'); assert.ok(M.act(s, 'travel', 'home').ok); assert.strictEqual(M.dragonHeard(s), null, 'back in the house, he doesn’t say it again'); s = M.validate(JSON.parse(JSON.stringify(s))).state; assert.strictEqual(M.dragonHeard(s), null, 'nor the next time the game is opened');
  s.garden.barn = { start: 1, n: 12, done: 1, lem: 0 }; s.fantasy.dragon.good = M.SIZES[2].at; assert.strictEqual(M.dragonHeard(s), 'garden', 'and again for the barn');
  s.fantasy.dragon.good = 500; assert.strictEqual(M.dragonInches(s), 192); assert.strictEqual(M.dragonSize(s), 3);
});
test('the bike and skate shop: opens after the barn and the farm stand, then deliveries and tricks', function () {
  var s = at(100, 'garden'), again = function () { return M.validate(JSON.parse(JSON.stringify(s))).state; }; s.time = 0.3; s.grocery = { total: 300, tip: 90, open: 91 }; s.garden.veg = { built: 95, beds: [null, null, null, null, null, null] }; s.garden.crops = { tomatoes: 9, carrots: 4 }; s.coins = 500; s.inv.eggs = 0;
  s.garden.orders = 2; assert.ok(!M.act(s, 'travel', 'home').wheels, 'two orders is not enough'); s.place = 'shops'; s.garden.crops.tomatoes = 9; s.garden.order = { until: s.day + 5, items: { tomatoes: 6 }, got: {} }; var fo = M.act(s, 'fillOrder'); assert.ok(fo.ok && fo.wheels, 'the grocer says so, right there'); assert.ok(!M.act(s, 'travel', 'home').wheels, 'news only once'); s.place = 'shops'; assert.strictEqual(M.act(s, 'buyWheels', 'bike', 'blue').ok, false); var old = JSON.parse(JSON.stringify(s)); old.wheels.tip = 0; old = M.validate(old).state; assert.ok(M.act(old, 'travel', 'home').wheels, 'a farm that had filled them already');
  M.nextDay(s); s.time = 0.3; assert.ok(M.wheelsOpen(s)); s.place = 'shops'; assert.strictEqual(M.act(s, 'buyWheels', 'rocket').ok, false); assert.ok(M.act(s, 'buyWheels', 'bike', 'blue').ok); assert.ok(M.act(s, 'buyWheels', 'board').ok); assert.strictEqual(M.act(s, 'buyWheels', 'bike').ok, false); assert.strictEqual(s.wheels.color, 'blue'); assert.deepStrictEqual(again().wheels, s.wheels);
  s.place = 'garden'; s.garden.crops = { tomatoes: 5, carrots: 1 }; s.garden.order = { until: s.day + 5, items: { tomatoes: 3 }, got: {} }; if (/slippery/.test(M.roundWhy(s))) s.day++; var L = M.roundStops(s), c0 = s.coins, sum = L.reduce(function (n, q) { return n + q.pays; }, 0); assert.ok(L.length); L.forEach(function (q) { assert.ok(q.pays > 0 && q.n > 0); });
  var r = M.act(s, 'bikeRound', 99); assert.ok(r.ok, r.msg); assert.strictEqual(s.coins, c0 + sum + M.WHEELS.tipMax); assert.ok(s.garden.crops.tomatoes >= 3, 'the grocer’s are kept aside'); assert.strictEqual(M.act(s, 'bikeRound', 0).ok, false, 'once a day'); assert.ok(M.act(s, 'bikePaint', 'pink').ok); assert.strictEqual(M.act(s, 'bikePaint', 'constructor').ok, false); assert.deepStrictEqual(again().wheels, s.wheels);
  s.place = 'shops'; var learned = [], days = 0; while (M.boardNext(s) && days++ < 400) { s.day++; if (/too (wet|slippery)/.test((M.act(s, 'skateGo') || {}).msg)) continue; [1, 2].forEach(function () { var q = M.act(s, 'skateGo'); if (q.learned) learned.push(q.trick); }); if (M.boardNext(s)) assert.ok(s.wheels.goes <= 3); } assert.deepStrictEqual(learned, ['ollie'], 'the rest are taught at the skate park'); assert.strictEqual(M.boardTricks(s).length, 1); assert.ok(M.act(s, 'skateGo', 'ollie').landed); assert.strictEqual(M.act(s, 'skateGo', 'kickflip').ok, false); assert.strictEqual(M.act(s, 'skateGo').ok, false); s.wheels.goes = 12; assert.ok(M.act(s, 'skateGo', 'kickflip').landed, 'learned before: kept'); assert.strictEqual(M.act(s, 'skateGo', 'moonwalk').ok, false);
});
test('visitors from out of town: one a day, a little more each time, and a postcard at the end', function () {
  var s = at(99, 'shops'); s.time = 0.3; assert.strictEqual(M.folkToday(s).length, 0, 'not before the grocery store'); s.grocery = { total: 300, tip: 90, open: 91 }; assert.strictEqual(M.folkToday(s).length, 1); s.wheels.tip = 90; s.wheels.open = 91; assert.strictEqual(M.folkToday(s).length, 2); s.time = 0.9; assert.strictEqual(M.folkToday(s).length, 0, 'the shops are shut'); s.time = 0.3;
  var got = {}; for (var i = 0; i < 9; i++) { M.folkToday(s).forEach(function (f) { var r = M.act(s, 'meetFolk', f.id); assert.ok(r.ok && r.line); if (r.card) got[r.card] = r.all; assert.ok(M.act(s, 'meetFolk', f.id).again, 'once a day'); }); s.day++; }
  assert.strictEqual(M.postcards(s).length, 3); assert.deepStrictEqual(Object.keys(got).sort(), ['rustig', 'sonnig', 'vinnig']); assert.deepStrictEqual(M.validate(JSON.parse(JSON.stringify(s))).state.folk, s.folk); assert.strictEqual(M.act(s, 'meetFolk', 'nobody').ok, false);
});
test('the books: every coin is written down, the statement adds up, and accounts and crops are kept apart', function () {
  var s = at(100, 'shops'); s.time = 0.4; s.grocery = { total: 300, tip: 90, open: 91 }; s.coins = 200; s.money = []; s.books = { tx: [], sums: {} }; s.garden.veg = { built: 95, beds: [null, null, null, null, null, null] };
  assert.ok(M.act(s, 'buySeeds', 'tomatoes', 6).ok); s.garden.crops.tomatoes = 10; s.garden.order = { until: s.day + 5, items: { tomatoes: 6 }, got: {} }; var pays = M.orderPays(s.garden.order); assert.ok(M.act(s, 'fillOrder').ok); s.place = 'market'; var c = s.coins; assert.ok(M.act(s, 'sellCrop', 'tomatoes', 'all').ok); var stall = s.coins - c; assert.ok(M.act(s, 'buyMaterials', 2).ok);
  ['week', 'season', 'year'].forEach(function (per) { var R = M.booksReport(s, per); assert.strictEqual(R.change, s.coins - 200, per); assert.strictEqual(R.sum.sales, pays + stall); assert.strictEqual(R.profit, R.sum.sales - R.sum.costs); assert.strictEqual(R.who.grocer.inn, pays); assert.strictEqual(R.who.grocer.out, 18); assert.strictEqual(R.who.market.inn, stall); assert.strictEqual(R.crops[0].k, 'tomatoes'); assert.strictEqual(R.crops[0].n, 10); assert.strictEqual(R.crops[0].profit, pays - M.GROCERY.bonus + stall - 18); });
  assert.strictEqual(s.books.tx[s.books.tx.length - 1].b, s.coins); assert.deepStrictEqual(M.validate(JSON.parse(JSON.stringify(s))).state.books, s.books, 'kept in a save'); s.day += 8; assert.strictEqual(M.booksReport(s, 'week').sum.sales, 0); assert.ok(M.booksReport(s, 'year').sum.sales > 0);
  var old = JSON.parse(JSON.stringify(s)); delete old.books; var v = M.validate(old).state; assert.strictEqual(M.booksReport(v, 'year').change, v.coins - 200, 'an older farm gets its books from the money log'); old.books = { tx: [{ d: 3, w: 'toString', t: 'eggs', c: 5 }], sums: { '1-summer': { 'market|constructor|': [1, 5] }, nope: {} } }; v = M.validate(old).state; assert.deepStrictEqual(v.books, { tx: [], sums: { '1-summer': {} } });
});
test('the bike: half an hour from the house to the city, by daylight, for free', function () {
  var go = function () { var s = at(100, 'home'); s.time = 0.3; s.coins = 20; s.wheels.bike = 5; s.city.trips = 1; s.city.news = 1; return s; }, s = go(), r = M.act(s, 'bikeCity');
  assert.ok(r.ok && r.out, r.msg); assert.ok(Math.abs(r.wait - 0.5) < 1e-9); assert.strictEqual(s.place, 'city'); assert.strictEqual(s.coins, 20); assert.strictEqual(s.city.rode, 1);
  r = M.act(s, 'bikeCity', 'shops'); assert.ok(r.ok && !r.out); assert.strictEqual(s.place, 'shops'); assert.ok(Math.abs(r.wait - 8 / 12) < 1e-9, 'the shops are two miles farther'); assert.strictEqual(s.city.rode, 0);
  s = go(); s.city.trips = 0; assert.ok(/bus goes there first/.test(M.act(s, 'bikeCity').msg)); s = go(); s.wheels.bike = 0; assert.ok(!M.act(s, 'bikeCity').ok); s = go(); s.time = 0.95; assert.ok(!M.act(s, 'bikeCity').ok); s = go(); s.place = 'cave'; assert.ok(!M.act(s, 'bikeCity').ok);
  [[20, 15], [3, 0]].forEach(function (q) { s = go(); M.act(s, 'bikeCity'); s.coins = q[0]; s.grocery = { total: 300, tip: 90, open: 91 }; s.time = 9 / 24; r = M.act(s, 'busRide', 'home'); assert.ok(r.ok, r.msg); assert.strictEqual(s.coins, q[1]); assert.strictEqual(s.city.rode, 0); });
  s = go(); M.act(s, 'bikeCity'); s.grocery = { total: 300, tip: 90, open: 91 }; assert.strictEqual(M.validate(JSON.parse(JSON.stringify(s))).state.city.rode, 1);
});
test('the museum: an arch stands when the stones make 180 degrees, the keystone is in, and the sides hold', function () {
  Object.keys(M.ARCHES).forEach(function (n) { assert.ok(n % 2, 'an odd number has a keystone'); assert.strictEqual(M.ARCHES[n].filter(function (d) { return d * n === 180; }).length, 1, n + ' stones: one right answer'); });
  var s = at(100, 'city'), T = function (n, d, p, q) { return M.act(s, 'archTest', n, d, p, q); }; assert.strictEqual(T(9, 20, 8, true).why, 'key'); assert.strictEqual(T(9, 25, 9, true).why, 'fat'); assert.strictEqual(T(9, 25, 9, true).over, 45); assert.strictEqual(T(9, 18, 9, true).over, -18); assert.strictEqual(T(9, 20, 9, false).why, 'sides'); assert.ok(!T(9, 21, 9, true).ok); assert.strictEqual(M.archDone(s), 0);
  var r = T(9, 20, 9, true); assert.ok(r.stands && r.first); assert.ok(!T(5, 36, 5, true).first); assert.strictEqual(M.archDone(s), 2);
  assert.ok(!M.act(s, 'musLend').ok); s.house.find = 'map'; s.house.dug = 0; assert.ok(/still needs the map/.test(M.act(s, 'musLend').msg)); s.house.find = 'fossil'; assert.ok(M.act(s, 'musLend').ok); assert.ok(!M.act(s, 'musLend').ok); assert.strictEqual(s.house.find, 'fossil', 'never lost'); assert.ok(M.act(s, 'musMeet').ok);
  s.city.news = 1; s.grocery = { total: 300, tip: 90, open: 91 }; var v = M.validate(JSON.parse(JSON.stringify(s))).state; assert.deepStrictEqual(v.city.mus, s.city.mus); var old = JSON.parse(JSON.stringify(s)); delete old.city.mus; assert.deepStrictEqual(M.validate(old).state.city.mus, { met: 0, lent: 0, arch: {}, book: 0, old: {}, model: 0 }); assert.ok(M.act(s, 'musBack').ok); assert.strictEqual(s.city.mus.lent, 0);
});

test('the hotel: stay until checking out', function () {
  var s = at(120, 'home'), C = M.INN.cost, load = function () { return M.validate(JSON.parse(JSON.stringify(s))).state; }; M.debugJump(s, 'grocery'); assert.ok(M.debugJump(s, 'free skate').ok); s.place = 'city'; s.coins = 100;
  assert.ok(!M.act(s, 'stayOn').ok, 'no room yet'); assert.ok(!M.act(s, 'checkOut').ok); assert.ok(M.act(s, 'rentRoom', 'inn').ok); assert.ok(M.act(s, 'stayOn').ok); assert.ok(!M.act(s, 'stayOn').ok); assert.strictEqual(M.staying(s), 'inn'); assert.deepStrictEqual(load().city.room, s.city.room);
  var paid = function () { return s.books.tx.filter(function (l) { return l.x === 'A room at the ' + M.INN.name; }).reduce(function (a, l) { return a - l.c; }, 0); };
  assert.strictEqual(paid(), C, 'the first night'); for (var i = 1; i < 4; i++) { nextDay0(s); assert.strictEqual(s.place, 'city'); assert.strictEqual(M.staying(s), 'inn'); assert.strictEqual(s.city.room.n, i); assert.strictEqual(paid(), C * i, 'one payment a night'); assert.deepStrictEqual(load().city.room, s.city.room); }
  var r = M.act(s, 'checkOut'); assert.ok(r.ok && r.out); assert.ok(/3 × 12 = 36/.test(r.msg), r.msg); assert.strictEqual(M.roomTonight(s), ''); assert.strictEqual(paid(), C * 3); nextDay0(s); assert.strictEqual(s.place, 'home');
  s.place = 'city'; s.coins = 50; M.act(s, 'rentRoom', 'inn'); M.act(s, 'stayOn'); r = M.act(s, 'checkOut'); assert.ok(r.ok && !r.out); assert.strictEqual(M.roomTonight(s), 'inn', 'tonight is paid for'); assert.strictEqual(M.staying(s), ''); nextDay0(s); assert.strictEqual(s.place, 'city'); assert.strictEqual(M.roomTonight(s), '');
  M.act(s, 'rentRoom', 'inn'); M.act(s, 'stayOn'); nextDay0(s); var p = paid(); s.place = 'home'; r = nextDay0(s); assert.strictEqual(paid(), p, 'no charge for a night at home'); assert.ok(/checked Kreos out/.test(r.news.join(' '))); assert.strictEqual(M.staying(s), '');
  s.place = 'city'; s.coins = C; M.act(s, 'rentRoom', 'inn'); M.act(s, 'stayOn'); nextDay0(s); s.coins = 5; r = nextDay0(s); assert.strictEqual(s.place, 'city', 'nobody is put out at night'); assert.ok(s.coins >= 0); assert.ok(/5 will do/.test(r.news.join(' '))); assert.strictEqual(M.roomTonight(s), '');
  M.debugJump(s, 'hotel open'); s.place = 'city'; assert.ok(M.act(s, 'rentRoom', 'oak').ok); assert.ok(M.act(s, 'stayOn').ok); p = paid(); nextDay0(s); nextDay0(s); assert.strictEqual(M.staying(s), 'oak'); assert.strictEqual(paid(), p, 'his own hotel is free'); r = M.act(s, 'checkOut'); assert.ok(r.out); assert.strictEqual(M.roomTonight(s), '');
});

test('the museum: the sketchbook, six drawings of the old town, and models at 1 to 50', function () {
  var s = at(100, 'city'), load = function (q) { var v = M.validate(JSON.parse(JSON.stringify(q))); assert.ok(v.ok, v.msg); return v.state.city.mus; }; s.city.news = 1; s.grocery = { total: 300, tip: 90, open: 91 };
  assert.ok(!M.act(s, 'musDraw', 'hats').ok, 'no sketchbook'); assert.ok(!M.act(s, 'musBook').ok, 'has to meet Stof first'); M.act(s, 'musMeet'); assert.ok(M.act(s, 'musBook').ok); assert.ok(!M.act(s, 'musBook').ok, 'only one'); assert.ok(!M.act(s, 'musDraw', 'hats').ok, 'not from here'); s.city.time.era1 = 100;
  assert.ok(!M.act(s, 'musDraw', 'moon').ok); assert.strictEqual(M.MUOLD.length, 6); M.MUOLD.forEach(function (k, i) { var r = M.act(s, 'musDraw', k); assert.ok(r.ok, k); assert.strictEqual(r.all, i === 5); assert.ok(!M.act(s, 'musDraw', k).ok, 'once each'); });
  M.MUMODELS.forEach(function (q) { assert.strictEqual(q.cm * M.MUSCALE, q.m * 100, q.name + ': the sum is right'); assert.strictEqual(q.pick.filter(function (v) { return v === q.cm; }).length, 1); q.pick.forEach(function (v) { if (v !== q.cm) { var r = M.act(s, 'musModel', v); assert.ok(!r.ok); assert.ok(r.msg.indexOf(v * M.MUSCALE + ' centimeters. That’s too ' + (v < q.cm ? 'small' : 'big')) > 0, r.msg); } }); assert.ok(M.act(s, 'musModel', q.cm).ok); });
  assert.ok(!M.act(s, 'musModel', 40).ok); assert.deepStrictEqual(load(s), s.city.mus, 'saved and loaded'); s.city.mus.old.castle = 3; s.city.mus.model = 99; var v = load(s); assert.ok(!v.old.castle); assert.strictEqual(v.model, 3); var old = JSON.parse(JSON.stringify(s)); ['book', 'old', 'model'].forEach(function (k) { delete old.city.mus[k]; }); v = load(old); assert.deepStrictEqual([v.book, v.old, v.model, v.met], [0, {}, 0, 100]);
});

test('police and fire: a report, a few days, and an answer', function () {
  var s = at(100, 'city'), load = function (q) { var v = M.validate(JSON.parse(JSON.stringify(q))); assert.ok(v.ok, v.msg); return v.state.city.civ; }; s.city.news = 1; s.grocery = { total: 300, tip: 90, open: 91 };
  assert.ok(!M.act(s, 'civReport', 'police', 'smoke', 'park', 'night').ok, 'not theirs'); assert.ok(!M.act(s, 'civReport', 'police', 'bell', 'moon', 'night').ok); assert.ok(!M.act(s, 'civReport', 'police', 'bell', 'park').ok, 'no when'); assert.ok(!M.act(s, 'civReport', 'hall', 'bell', 'park', 'night').ok);
  var waits = {}; ['police', 'fire'].forEach(function (to) { M.CIVCASES[to].forEach(function (T) { Object.keys(M.CIVWHERE).forEach(function (w) {
    var r = M.act(s, 'civReport', to, T.id, w, 'night'), q = s.city.civ.cases[0], n = q.due - s.day, said = 0; assert.ok(r.ok, r.msg); if (T.now) assert.strictEqual(n, 1); else { assert.ok(n >= M.CIVWAIT.least && n <= M.CIVWAIT.most, n); waits[n] = 1; } assert.ok(!M.act(s, 'civReport', to, T.id, w, 'night').ok, 'one at a time'); assert.ok(!M.act(s, 'civTold', q.n).ok, 'too soon'); assert.deepStrictEqual(load(s), s.city.civ);
    while (n--) { assert.ok(M.civOpen(s, to)); var d = nextDay0(s); s.place = 'city'; if (d.news.join(' ').indexOf('station has news about Kreos') >= 0) said++; } assert.strictEqual(said, 1, 'told once, on the right morning'); assert.ok(!M.civOpen(s, to)); assert.strictEqual(M.civNews(s, to), q); r = M.act(s, 'civTold', q.n); assert.ok(r.ok && r.msg.indexOf(M.CIVWHERE[w]) > 0 && r.msg.indexOf('{') < 0, r.msg); assert.strictEqual(M.civNews(s, to), null); }); }); });
  assert.ok(Object.keys(waits).length >= 4, 'the wait varies'); assert.ok(s.city.civ.cases.length <= 12); assert.ok(M.act(s, 'civTour', 'fire').ok); assert.ok(!M.act(s, 'civTour', 'fire').ok); assert.ok(!M.act(s, 'civTour', 'hall').ok); assert.deepStrictEqual(load(s), s.city.civ);
  s.city.civ.cases[0].what = 'dragon'; assert.strictEqual(load(s).cases.length, s.city.civ.cases.length - 1, 'a broken one is dropped'); var old = JSON.parse(JSON.stringify(s)); delete old.city.civ; assert.deepStrictEqual(load(old), { tour: {}, cases: [], n: 0, permit: null, shows: 0, call: {}, badge: {}, pole: { n: 0, best: 0 } });
});
test('the fire station tour: a note two mornings later, or the next one for an older list, and only once', function () {
  var s = at(100, 'city'), load = function (q) { var v = M.validate(JSON.parse(JSON.stringify(q))); assert.ok(v.ok, v.msg); return v.state.city.civ; }, morning = function (q) { var d = nextDay0(q); q.place = 'city'; return d.news.join(' ').indexOf('Your tour is ready') >= 0; }; s.city.news = 1; s.grocery = { total: 300, tip: 90, open: 91 };
  assert.ok(!M.act(s, 'civPole', 2, 2).ok, 'not before the tour'); assert.ok(!morning(s), 'nobody signed up'); assert.ok(M.act(s, 'civTour', 'fire').ok); assert.ok(M.act(s, 'civTour', 'police').ok); assert.ok(!M.tourOpen(s, 'fire')); assert.ok(!morning(s)); assert.ok(morning(s), 'the second morning'); assert.ok(M.tourOpen(s, 'fire')); assert.ok(M.tourOpen(s, 'police')); assert.ok(!morning(s), 'told once');
  var old = at(100, 'city'); old.city.news = 1; old.grocery = { total: 300, tip: 90, open: 91 }; old.city.civ.tour.fire = 40; ['call', 'badge', 'pole'].forEach(function (k) { delete old.city.civ[k]; }); old = M.validate(JSON.parse(JSON.stringify(old))).state; assert.ok(morning(old), 'on the list for weeks');
  var r = M.act(s, 'civPole', 2, 2.04); assert.ok(r.ok && r.first && r.how === 'soft' && !r.best); assert.strictEqual(s.city.civ.pole.best, 20); assert.ok(s.city.civ.badge.fire); r = M.act(s, 'civPole', 6, 1); assert.ok(!r.first && r.how === 'poof'); assert.strictEqual(s.city.civ.pole.best, 20, 'only soft ones count'); assert.ok(M.act(s, 'civPole', 2.4, 1.5).best); assert.ok(!M.act(s, 'civPole', NaN, 1).ok); assert.deepStrictEqual([s.city.civ.pole.n, s.city.civ.pole.best], [3, 15]); assert.deepStrictEqual(load(s), s.city.civ, 'saved and loaded');
});
test('the police car: everything gets pressed before the badge, and the siren’s numbers are true', function () {
  var s = at(100, 'city'), K = M.SIREN, C = function (L) { return M.act(s, 'civCar', L); }; s.city.news = 1; s.grocery = { total: 300, tip: 90, open: 91 }; assert.ok(!C(K.tries).ok, 'not before the tour'); s.city.civ.tour.police = 98; s.city.civ.call.police = 100; assert.ok(!C().ok); assert.ok(!C(['lights', 'wail', 'horn']).ok); assert.ok(!s.city.civ.badge.police); assert.ok(C(['radio'].concat(K.tries)).ok); assert.strictEqual(s.city.civ.badge.police, 100); assert.ok(!C(K.tries).ok, 'once');
  assert.deepStrictEqual(M.validate(JSON.parse(JSON.stringify(s))).state.city.civ, s.city.civ, 'saved and loaded'); assert.ok(K.wail >= 10 && K.wail <= 30 && K.yelp >= 150 && K.yelp <= 250, 'like a real one'); assert.strictEqual(60 % K.wail, 0); assert.strictEqual(K.yelp % 60, 0);
  ['wail', 'yelp'].forEach(function (k) { var each = 60 / K[k]; assert.ok(Math.abs(M.sirenPitch(k, 0) - K.low) < 1e-6 && Math.abs(M.sirenPitch(k, each / 2) - K.high) < 1e-6 && Math.abs(M.sirenPitch(k, each) - K.low) < 1e-6, k); }); assert.ok(M.sirenHeard(-K.speed) > K.note && M.sirenHeard(K.speed) < K.note); assert.strictEqual(M.sirenHeard(0), K.note); assert.ok(Math.abs(K.far / K.sound - 3) < 0.1, 'about 3 seconds a kilometer');
});
test('the pole: tight is slow and soft, loose is a poof, and a squeeze at the right time beats both', function () {
  var L = M.POLE, slide = function (loose) { var p = { y: 0, v: 0, t: 0 }, n = 0; while (p.y < L.high && n++ < 20000) M.poleStep(p, p.t >= loose, 1 / 240); assert.strictEqual(p.y, L.high, 'always gets there'); return p; }, tight = slide(0), all = slide(99), mix = slide(0.4);
  assert.strictEqual(M.poleLanding(tight.v), 'soft'); assert.ok(Math.abs(tight.v - L.slow) < 0.01, 'a steady speed'); assert.strictEqual(M.poleLanding(all.v), 'poof'); assert.strictEqual(M.poleLanding(mix.v), 'soft'); assert.ok(mix.t < tight.t && all.t < mix.t); assert.ok(tight.t < L.stairs / L.step, 'quicker than the stairs');
  assert.ok(Math.abs(all.v - Math.sqrt(2 * L.g * (1 - L.loose) * L.high)) < 0.1, 'real physics: v = √(2ad)'); var got = {}; for (var q = 0; q < 1.3; q += 0.02) got[M.poleLanding(slide(q).v)] = 1; assert.strictEqual(Object.keys(got).length, 3, 'all three landings can happen');
});
test('City Hall: a form comes back until it is safe, and then there is a show', function () {
  var s = at(100, 'city'), P = function (a, w, c, y) { return M.act(s, 'civPermit', a, w, c, y); }; s.city.news = 1; s.grocery = { total: 300, tip: 90, open: 91 }; assert.strictEqual(M.showFits(), 40); assert.ok(!M.act(s, 'civShow').ok, 'no permit');
  assert.strictEqual(P('juggle', 'midnight', 20, 'clear').fix, 'when'); var r = P('juggle', 'ten', 60, 'clear'); assert.strictEqual(r.fix, 'crowd'); assert.ok(/60 × 1.5 = 90/.test(r.msg) && /10 × 6 = 60/.test(r.msg), r.msg); assert.strictEqual(P('juggle', 'ten', 40, 'chairs').fix, 'way'); assert.strictEqual(P('opera', 'ten', 40, 'clear').fix, 'act'); assert.strictEqual(s.city.civ.permit, null);
  assert.ok(P('juggle', 'ten', 40, 'clear').ok); assert.ok(!P('dance', 'ten', 20, 'clear').ok, 'one at a time'); assert.deepStrictEqual(M.validate(JSON.parse(JSON.stringify(s))).state.city.civ, s.city.civ); var c = s.coins; r = M.act(s, 'civShow'); assert.ok(r.ok); assert.strictEqual(s.coins, c + 10); assert.strictEqual(s.city.civ.permit, null); assert.strictEqual(s.city.civ.shows, 1); assert.ok(!M.act(s, 'civShow').ok, 'one permit, one show');
});

test('swinging with Kwaai: not before the mitten is home, and it is counted and saved', function () {
  var s = at(100, 'city'); s.city.news = 1; s.grocery = { total: 300, tip: 90, open: 91 }; assert.ok(M.act(s, 'parkSwing').ok); s.city.finds.mitten = 100; assert.ok(!M.act(s, 'parkSwing').ok); assert.ok(M.act(s, 'mittenBack').ok); var said = {}; for (var i = 0; i < 3; i++) said[M.act(s, 'parkSwing').msg] = 1; assert.strictEqual(Object.keys(said).length, 3); assert.strictEqual(s.city.swing, 4);
  var v = M.validate(JSON.parse(JSON.stringify(s))).state; assert.strictEqual(v.city.swing, 4); var old = JSON.parse(JSON.stringify(s)); delete old.city.swing; assert.strictEqual(M.validate(old).state.city.swing, 0); assert.ok(Math.abs(2 * Math.PI * Math.sqrt(1.7 / 9.8) - 2.62) < 0.01, 'a 1.7 meter swing: a little more than two and a half seconds');
});

test('Firststone: five buildings in order, a lost raid costs nothing, and it is saved', function () {
  var s = at(100, 'city'); s.city.news = 1; s.grocery = { total: 300, tip: 90, open: 91 }; assert.strictEqual(M.dinoPail(s), 6); assert.ok(!M.act(s, 'dinoDone', 'hall', 5).ok); assert.ok(!M.act(s, 'dinoDone', 'watch', 5).ok); var r = M.act(s, 'dinoDone', 'well', 0); assert.ok(r.ok && !r.won); assert.strictEqual(s.city.dino.n, 0); assert.ok(M.dinoPace(s) > M.DINO.pace[0], 'gentler after a loss');
  M.DINO.builds.forEach(function (B) { assert.ok(M.dinoRaid(s, B.id)); assert.ok(M.act(s, 'dinoDone', B.id, 3).won); }); assert.strictEqual(s.city.dino.n, 5); assert.strictEqual(M.dinoPail(s), 10); assert.ok(M.act(s, 'dinoDone', 'watch', 4).won); assert.strictEqual(s.city.dino.best, 4);
  var used = {}; M.DINO.builds.forEach(function (B) { B.raid.forEach(function (q, i) { assert.ok(M.DINO.kinds[q[1]], q[1]); used[q[1]] = 1; assert.ok(!i || q[0] > B.raid[i - 1][0]); assert.ok(Math.abs(q[2]) === 1); }); }); assert.strictEqual(Object.keys(used).length, Object.keys(M.DINO.kinds).length, 'everybody turns up'); Object.keys(M.DINO.kinds).forEach(function (k) { if (M.DINO.kinds[k].old) assert.ok(M.CREATURES[k], k); });
  var v = M.validate(JSON.parse(JSON.stringify(s))).state; assert.deepStrictEqual(v.city.dino, s.city.dino); var old = JSON.parse(JSON.stringify(s)); delete old.city.dino; assert.strictEqual(M.validate(old).state.city.dino.n, 0);
});

test('the bike rides on the bus both ways, unless it stayed at home in the snow', function () {
  var go = function (d) { var s = at(d, 'shops'); s.coins = 100; s.wheels.bike = 5; s.city.trips = 1; s.city.news = 1; s.grocery = { total: 300, tip: 90, open: d - 5 }; s.time = 9 / 24; return s; }, s = go(100), r = M.act(s, 'busRide'); assert.ok(r.ok && r.out && r.bike, r.msg); assert.ok(M.bikeInCity(s)); s.time = 10 / 24; r = M.act(s, 'busRide', 'home'); assert.ok(r.ok && r.bike);
  s = at(100, 'home'); s.time = 0.3; s.coins = 20; s.wheels.bike = 5; s.city.trips = 1; s.city.news = 1; assert.ok(M.act(s, 'bikeCity').ok); s.grocery = { total: 300, tip: 90, open: 91 }; s.time = 9 / 24; assert.ok(M.act(s, 'busRide', 'home').bike, 'rode in, bus home');
  var d = 276; while (d < 366 && M.canRide(go(d))) d++; s = go(d); r = M.act(s, 'busRide'); assert.ok(r.ok && !r.bike, r.msg); assert.ok(!M.bikeInCity(s)); assert.strictEqual(M.validate(JSON.parse(JSON.stringify(s))).state.city.nobike, 1); assert.ok(/in the garage/.test(M.bikeWhy(s, 'home'))); s.time = 10 / 24; r = M.act(s, 'busRide', 'home'); assert.ok(r.ok && !r.bike); assert.ok(!s.city.nobike);
  s = go(100); s.wheels.bike = 0; assert.ok(!M.act(s, 'busRide').bike);
});
test('the dragon’s visits: he has true news from the realm, and one of each treat a day', function () {
  var s = M.demo(); M.debugJump(s, 'song'); M.debugJump(s, 'saddle'); var D = s.fantasy.dragon, R = s.realm; D.name = 'Windstorm'; D.left = 5; R.flew = R.lament = s.day; s.place = 'garden'; s.coins = 50; assert.ok(M.dragonVisit(s));
  var n = M.dragonNews(s); assert.ok(n.length >= 4 && /tapping/.test(n[0])); assert.strictEqual(M.act(s, 'dragonTell', n.length).msg, n[0], 'it goes around');
  var W = R.dwarf; W.tale = 5; assert.ok(/knocks back/.test(M.dragonNews(s)[0])); W.in = 5; assert.ok(/opened the gate/.test(M.dragonNews(s)[0])); W.lamps[M.LAMP_ORDER[0]] = 5; assert.ok(/One of the three/.test(M.dragonNews(s)[0])); M.LAMP_ORDER.forEach(function (k) { W.lamps[k] = 5; }); assert.ok(/All three/.test(M.dragonNews(s)[0]));
  W.found = 5; W.miners = {}; assert.ok(/seven miners down there/.test(M.dragonNews(s)[0])); W.miners[0] = 5; assert.ok(/One of the seven miners is out/.test(M.dragonNews(s)[0])); W.throne = 5; assert.ok(/North Star/.test(M.dragonNews(s)[0]) && /The King snores/.test(M.dragonNews(s)[1])); assert.strictEqual(M.dragonNews(s).length, n.length + 1);
  ['play', 'brush', 'feed'].forEach(function (q) { D.on = D.on || 0; assert.ok(M.act(s, 'dragonTreat', q).ok, q); assert.ok(!M.act(s, 'dragonTreat', q).ok, 'once a day'); }); assert.ok(M.validate(JSON.parse(JSON.stringify(s))).ok !== false);
  s.day++; assert.ok(!M.dragonVisit(s)); assert.ok(!M.act(s, 'dragonTell', 0).ok); assert.ok(!M.act(s, 'dragonTreat', 'play').ok);
});
test('Rustig’s guidance: the next useful thing first, and never the same thing twice in a row', function () {
  var s = camper(dryDay()), ids = function () { return M.campGuide(s).map(function (q) { return q.id; }); }, first = function () { return M.campGuide(s)[0]; }; s.time = 0.2; s.camp.at = 4;
  var L = M.campGuide(s); assert.strictEqual(first().id, 'fire'); assert.ok(L.length > 8); assert.strictEqual(new Set(ids()).size, L.length); assert.strictEqual(new Set(L.map(function (q) { return q.line; })).size, L.length); L.forEach(function (q) { assert.strictEqual(!!q.go, !!q.label || q.id === 'pour', q.id); assert.ok(!/undefined/.test(q.line + q.go)); });
  var T = M.campMap(s.cave.seed).tiles, W = L.filter(function (q) { return q.id === 'water'; })[0], at = 4, D = { north: 'n', south: 's', east: 'e', west: 'w' }; W.line.match(/go ([a-z, ]+)\./)[1].split(', ').forEach(function (d) { at = T[at].doors[D[d.replace('then ', '')]]; }); assert.strictEqual(T[at].land, 'creek', 'his directions are right');
  M.act(s, 'firePrep', 'ring'); assert.ok(/right beside you/.test(first().line)); M.act(s, 'firePrep', 'water'); assert.ok(/stir the ashes/.test(first().line)); M.act(s, 'firePrep', 'shovel'); assert.strictEqual(first().id, 'lay1');
  s.camp.pot = 1; assert.strictEqual(first().id, 'boil'); s.camp.pot = 0; s.time = 0.45; assert.strictEqual(first().id, 'site'); s.camp.tent = { site: 'pine', step: 1 }; assert.strictEqual(first().id, 'peg'); s.camp.tent.step = 3; assert.ok(ids().indexOf('site') < 0);
  assert.ok(M.campGuide(s).some(function (q) { return q.go === 'fire:'; })); lightFire(s); M.act(s, 'campSupper'); assert.strictEqual(first().id, 'smell6'); M.act(s, 'campBox', 'soup'); assert.strictEqual(first().id, 'smell5'); M.CAMPSMELL.forEach(function (q) { M.act(s, 'campBox', q.id); }); assert.strictEqual(first().id, 'lid');
});
test('the tent is still there in the morning, even after a bad night', function () {
  var s = camper(dryDay()); s.camp.at = 4; s.camp.tent = { site: 'slope', step: 3 }; s.time = 0.8; nextDay0(s);
  if (s.camp.morning) { assert.ok(s.camp.tent && s.camp.tent.site === 'slope'); assert.ok(/still standing/.test(s.camp.morning)); s.time = 0.45; assert.ok(M.campGuide(s).some(function (q) { return q.id === 'move'; })); assert.ok(M.act(s, 'campStrike').ok); } else assert.fail('no morning');
});
test('finding the way: the blazes, the map, the course and the lost game', function () {
  var s = camper(dryDay()), a = function () { return M.act.apply(null, [s].concat([].slice.call(arguments))); }, copy = function () { return M.validate(JSON.parse(JSON.stringify(s))).state.camp; }; s.camp.at = 4; s.time = 0.2;
  assert.ok(a('campBlaze').first && !a('campBlaze').first); assert.ok(!a('courseGo', 0, 4).ok, 'the map comes first'); assert.ok(a('mapTurn', true).again && !s.camp.turned); a('mapTurn', false); assert.ok(s.camp.turned);
  assert.ok(!a('courseGo', 1, 6).ok, 'the short one first'); assert.ok(a('courseGo', 0, 3).ok); a('courseFind'); assert.deepStrictEqual(copy().course, { long: 0, at: 1, n: 3 }); a('courseFind'); var r = a('courseFind'); assert.ok(r.done && r.learned && s.camp.skill.map && !s.camp.course); assert.strictEqual(copy().courses, 1); assert.ok(a('courseGo', 1, 6).ok); a('courseStop');
  assert.ok(M.campGuide(s).some(function (q) { return q.id === 'lost0'; })); assert.ok(a('lostTry', 'walk').again && a('lostTry', 'run').again && !s.camp.lost); a('lostTry', 'stay'); assert.ok(!a('lostTry', 'rock').good && !a('lostTry', 'rock').ok); a('lostTry', 'whistle'); assert.deepStrictEqual(copy().lostkit, { rock: true, whistle: true }); a('lostTry', 'layers'); assert.ok(a('lostTry', 'blanket').done);
  [0, 1, 2, 4].forEach(function (n) { assert.ok(a('lostTry', n).again, n); }); r = a('lostTry', 3); assert.ok(r.found && r.learned); assert.strictEqual(copy().lost, 3); assert.ok(a('lostTry', 'stay').ok, 'it can be played again');
  delete s.camp.blaze; delete s.camp.course; delete s.camp.courses; delete s.camp.lost; delete s.camp.turned; delete s.camp.lostkit; var o = copy(); assert.ok(o.course === null && !o.lost && !o.blaze, 'an older save');
});
test('night at camp: the stars are where they should be, and the North Star comes before the rest', function () {
  var s = M.demo(), a = function () { return M.act.apply(null, [s].concat([].slice.call(arguments))); }, d, h, p; assert.ok(M.debugJump(s, 'grocery').ok); assert.ok(M.debugJump(s, 'camp stars').ok); s.time = M.starDark(s) + 0.001;
  for (h = 0; h < 24; h++) { p = M.starAt('polaris', h); assert.ok(Math.abs(p[1] - 40) < 1 && (p[0] < 1.5 || p[0] > 358.5), 'Polaris stays put, due north'); assert.ok(M.starAt('dubhe', h)[1] > 6 && M.starAt('merak', h)[1] > 6, 'the pointers never set'); }
  p = M.starAt('regulus', M.STARS.regulus[0]); assert.ok(Math.abs(p[0] - 180) < 0.01 && Math.abs(p[1] - 61.97) < 0.01, 'due south at its highest'); assert.ok(M.starAt('rigel', 1)[0] < 180 && M.starAt('rigel', 9)[0] > 180, 'up in the east, down in the west');
  var up = function (id) { var n = 0; for (d = 1; d <= 365; d += 7) { var q = { day: d, camp: s.camp }; q.time = M.starDark(q); assert.ok(q.time < M.starHome(q) - 0.01 && q.time > M.daylight(q).set, 'dark before bed, day ' + d); if (M.season(q).id === M.nightPage(id).when && M.starUp(q, id)) n++; } return n; };
  ['leo', 'triangle', 'square', 'orion'].forEach(function (id) { assert.ok(up(id) >= 8, id + ' is up in its own season: ' + up(id)); }); var J = { day: 95, camp: s.camp }; J.time = M.starDark(J); assert.ok(!M.starUp(J, 'orion'), 'no Orion on a summer evening');
  assert.strictEqual(M.starWhy(s), ''); assert.ok(!a('starJoin', 'dipper', M.nightPage('dipper').stars).ok, 'not before he lies down'); assert.ok(a('starGo').first); assert.ok(a('starRed', 0).again); assert.ok(!a('starRed', 1).again);
  assert.ok(!a('starNorth', 'e').ok, 'the Dipper first'); assert.ok(!a('starJoin', 'cass', M.nightPage('cass').stars).ok, 'the North Star first'); assert.ok(!a('starJoin', 'dipper', ['dubhe', 'merak']).ok, 'all of it'); assert.ok(a('starJoin', 'dipper', M.nightPage('dipper').stars).ok);
  assert.ok(a('starNorth', 'w').again && !s.camp.stars.north); assert.ok(a('starNorth', 'e').first && s.camp.stars.north); assert.ok(a('starTurn', 0).again); assert.ok(a('starTurn', 1).ok); assert.ok(a('starJoin', 'cass', M.nightPage('cass').stars).ok);
  assert.deepStrictEqual(M.validate(JSON.parse(JSON.stringify(s))).state.camp.stars, s.camp.stars, 'saved'); var old = JSON.parse(JSON.stringify(s)); delete old.camp.stars; assert.strictEqual(M.validate(old).state.camp.stars.north, 0, 'an older save');
  s.camp.fire = { step: 4, prep: {}, out: '' }; assert.ok(/Fire first/.test(M.starWhy(s))); s.camp.fire = null; s.time = 0.3; assert.ok(/Too early/.test(M.starWhy(s))); s.time = M.starDark(s); for (d = 0; d < 200 && !M.wetDay(s.day); d++) s.day++; assert.ok(M.starWhy(s), 'not in the rain');
});
test('the elves: the North Star first, then a clear night in the tent, and he wakes up with a silver leaf', function () {
  var s = M.demo(), a = function () { return M.act.apply(null, [s].concat([].slice.call(arguments))); }, load = function () { return M.validate(JSON.parse(JSON.stringify(s))).state; }; M.debugJump(s, 'grocery'); assert.ok(M.debugJump(s, 'elves').ok); s.time = M.starDark(s) + 0.001; s.realm = null; s.fantasy.egg = 0;
  assert.ok(M.elfDue(s)); s.camp.stars.north = s.day; assert.ok(!M.elfDue(s), 'not the same night'); s.camp.stars.north = s.day - 1; s.camp.tent.step = 2; assert.ok(!M.elfDue(s), 'the tent has to be up'); s.camp.tent.step = 3; assert.ok(!a('elfDream').ok, 'not before he looks up');
  assert.ok(a('starGo').ok); assert.ok(a('elfDream').ok, 'even for somebody with no egg, who has never been to the realm'); assert.strictEqual(s.place + s.realm.map, 'villageelfwood'); var b = load(); assert.strictEqual(b.place + b.realm.map + b.realm.elf.camp, 'villageelfwood1', 'saved in the middle of it');
  var m = M.realmMap(0, 'elfwood'), K = M.ELF.keeper, at = function (id, dy) { var T = m.things.filter(function (q) { return q.id === id; })[0]; return a('realmStep', T.x + 0.5, T.y + (dy || 1.6)); }; assert.ok(a('realmStep', K[0], K[1] + 1).ok, 'there is somewhere to stand'); assert.ok(!a('elfWake').ok);
  var seen = {}, q = [[Math.floor(m.start.x), Math.floor(m.start.y)]]; while (q.length) { var p = q.pop(), k = p.join(); if (seen[k] || !M.realmOpen(m, p[0], p[1])) continue; seen[k] = 1; [[1, 0], [-1, 0], [0, 1], [0, -1]].forEach(function (d) { q.push([p[0] + d[0], p[1] + d[1]]); }); } ['sicktree', 'elfgate', 'rootdoor', 'dryspring'].forEach(function (t) { var T = m.things.filter(function (z) { return z.type === t; })[0]; assert.ok(seen[[T.x, T.y + 1].join()], 'a way to the ' + t); });
  assert.ok(at('sicktree').ok); assert.ok(!a('realmTouch', 'sicktree').ok, 'hello first'); a('realmStep', K[0], K[1] + 1); assert.strictEqual(a('elfTalk').step, 'hello'); assert.strictEqual(a('elfTalk').step, 'tree'); at('sicktree'); assert.ok(a('realmTouch', 'sicktree').first); a('realmStep', K[0], K[1] + 1); assert.strictEqual(a('elfTalk').step, 'ask');
  assert.ok(at('rootdoor').ok); assert.ok(!a('realmTouch', 'rootdoor').ok, 'no leaf yet'); assert.ok(a('elfWake').ok); assert.strictEqual(s.place, 'camp'); assert.ok(!s.cave.dream && s.realm.elf.leaf); var n = s.day; nextDay0(s); assert.strictEqual(s.day, n + 1); assert.strictEqual(s.place, 'camp'); assert.ok(/silver/.test(s.camp.morning)); assert.ok(!M.elfDue(s), 'only once'); assert.strictEqual(load().realm.elf.leaf, s.realm.elf.leaf);
  var t = M.demo(); M.debugJump(t, 'grocery'); M.debugJump(t, 'elves'); t.time = M.starDark(t) + 0.001; M.act(t, 'starGo'); M.act(t, 'elfDream'); nextDay0(t); assert.ok(t.place === 'camp' && !t.cave.dream && !t.realm.elf.leaf, 'morning came first'); t.time = 0.2; M.debugJump(t, 'elves'); t.time = M.starDark(t) + 0.001; M.act(t, 'starGo'); M.act(t, 'elfDream'); assert.ok(M.act(t, 'wakeUp').ok && t.place === 'camp', 'he can wake up himself');
});
test('the leaf door: beside the lake in Under-Peak, there and back, and never in anybody’s way', function () {
  for (var i = 1; i < 120; i++) { var m = M.realmMap(i * 7919, 'underpeak'), D = m.things.filter(function (q) { return q.type === 'leafdoor'; })[0]; assert.ok(D && D.x > 112, 'a door, seed ' + i); assert.ok(M.realmOpen(m, D.x + 0.5, D.y + 1.7)); }
  var s = M.demo(), a = function (id) { return M.act(s, 'realmTouch', id); }; M.debugJump(s, 'realm'); assert.ok(M.debugJump(s, 'leaf door').ok); assert.strictEqual(s.realm.map, 'underpeak'); s.realm.elf.leaf = 0; assert.ok(!a('leafdoor').ok); s.realm.elf.leaf = 3; assert.ok(a('leafdoor').ok); assert.strictEqual(s.realm.map, 'elfwood'); assert.ok(a('rootdoor').ok); assert.strictEqual(s.realm.map, 'underpeak'); assert.ok(M.act(s, 'wakeUp').ok); assert.strictEqual(s.place, 'home', 'a dream that began at home ends at home');
});
test('Rustig always has something next: rest until supper, then the star, then a night in the tent', function () {
  var s = camper(dryDay()), a = function () { return M.act.apply(null, [s].concat([].slice.call(arguments))); }, ids = function () { return M.campGuide(s).map(function (q) { return q.id; }); }; s.camp.at = 4; s.camp.met = 1; s.camp.fire = null; s.camp.course = null; s.camp.pot = 0; s.camp.supper = null; s.time = 0.3; M.CAMPPAGES.forEach(function (P) { s.camp.pages[P.id] = 1; });
  if (!M.campStorm(s.day)) { var to = M.campRestTo(s); assert.ok(to >= 0.38, 'supper'); assert.strictEqual(a('campRest').to, to); assert.ok(M.campGuide(s).some(function (q) { return q.go === 'rest:'; })); s.time = to; assert.strictEqual(M.campRestTo(s), 0, 'no more sitting about: it’s suppertime'); }
  assert.ok(/star/.test(M.campTonight(s).short)); s.camp.stars.p = { dipper: 1, north: 1 }; s.camp.stars.north = 1; s.camp.tent = null; if (M.season(s).id !== 'winter') assert.ok(/tent/.test(M.campTonight(s).line)); s.camp.fire = { step: 4, prep: {}, out: '' }; s.time = 0.3; assert.ok(ids().indexOf('tonight') >= 0);
});
test('the campfire: every step the first time, and one tap after that', function () {
  var s = camper(dryDay()), a = function () { return M.act.apply(null, [s].concat([].slice.call(arguments))); }; s.camp.at = 4; s.time = 0.4; s.camp.fire = null; delete s.camp.skill.fire; assert.ok(!a('fireQuick').ok, 'he has to learn it first'); lightFire(s); assert.ok(!a('fireOutQuick').ok);
  ['w', 's', 'w', 'feel'].forEach(function (k) { a('fireDouse', k); }); assert.ok(s.camp.skill.fire && !M.campLit(s)); assert.ok(a('fireQuick').ok && M.campLit(s)); assert.ok(a('campSupper').ok, 'it cooks like any other'); assert.ok(a('fireOutQuick').cold && !M.campLit(s)); for (var d = 1; d < 275; d++) if ((M.weather({ day: d }) || {}).id === 'rain') break; s.day = d; assert.ok(!a('fireQuick').ok, 'still not in the rain');
});
test('passing the time at camp: an hour, until supper or until dark, but never past a storm or bedtime', function () {
  var n = 0; for (var d = 1; d <= 365; d += 3) { var s = camper(d); s.camp.course = null; s.camp.storm = null; s.camp.supper = null; for (var g = 0; g < 40; g++) { var L = M.campRests(s), a = M.campStorm(d), t = s.time; if (!L.length) break; L.forEach(function (q) { assert.ok(q.to > t && q.to < M.starHome(s), 'before bed'); if (a && !M.stormDue(s) && 5 + t * 24 < a) assert.ok(5 + q.to * 24 < a, 'before the thunder, day ' + d); }); var r = M.act(s, 'campRest', L[0].id); assert.ok(r.ok && r.to === L[0].to); s.time = r.to; n++; } }
  assert.ok(n > 300); s = camper(dryDay()); s.time = 0.2; s.camp.supper = null; assert.deepStrictEqual(M.campRests(s).map(function (q) { return q.id; }), ['hour', 'supper', 'dark']); s.camp.course = { long: 0, at: 1, n: 3 }; assert.ok(!M.act(s, 'campRest', 'hour').ok);
});
test('back to the elves: with the silver leaf, from any bed, and he wakes up in the same one', function () {
  var fresh = function () { var s = M.demo(); M.debugJump(s, 'grocery'); M.debugJump(s, 'camp'); s.camp.met = 1; M.debugJump(s, 'elves'); s.time = M.starDark(s) + 0.001; M.act(s, 'starGo'); M.act(s, 'elfDream'); var E = s.realm.elf; E.met = E.saw = 1; assert.ok(!M.act(s, 'elfBed').ok, 'already dreaming'); assert.ok(M.act(s, 'elfWake').ok); s.camp.tent = null; s.fantasy.egg = 0; s.time = 0.7; return s; };
  var beds = { home: function (s) { s.place = 'home'; }, camp: function (s) { s.place = 'camp'; s.camp.at = 4; }, city: function (s) { s.place = 'city'; s.city.news = 1; s.city.room = { d: s.day, at: 'inn' }; }, forest: function (s) { s.place = 'forest'; s.gear.sleepingbag = 1; }, cave: function (s) { s.place = 'cave'; s.gear.sleepingbag = 1; s.cave.at = 0; s.cave.role = 'explorer'; s.cave.hp = 3; } };
  Object.keys(beds).forEach(function (p) {
    var s = fresh(); beds[p](s); s.time = 0.4; assert.ok(!M.act(s, 'elfBed').ok, 'not in the daytime'); s.time = 0.7; assert.ok(M.act(s, 'elfBed').ok, p); assert.strictEqual(s.realm.map, 'elfwood'); var b = M.validate(JSON.parse(JSON.stringify(s))).state; assert.strictEqual(b.place + b.realm.map, 'villageelfwood', p + ', saved in the middle, with no egg'); assert.deepStrictEqual(b.realm.elf, s.realm.elf);
    assert.ok(M.act(b, 'wakeUp').ok); assert.strictEqual(b.place, p); if (p === 'cave') assert.deepStrictEqual([b.cave.at, b.cave.role, b.cave.hp], [0, 'explorer', 3]); assert.ok(!b.cave.dream); nextDay0(s); assert.strictEqual(s.place, p, 'or the sun wakes him, ' + p);
  });
  var t = fresh(); t.place = 'forest'; t.gear.sleepingbag = 0; assert.ok(!M.act(t, 'elfBed').ok, 'no sleeping bag'); t.place = 'city'; t.city.news = 1; t.city.room = { d: 0, at: '' }; assert.strictEqual(M.bedHere(t), 'sofa'); assert.ok(M.act(t, 'elfBed').ok, 'Vinnig’s sofa'); t = M.validate(JSON.parse(JSON.stringify(t))).state; assert.ok(M.act(t, 'wakeUp').ok); assert.strictEqual(t.place, 'home', 'the first bus home'); t.place = 'home'; t.realm.elf.leaf = 0; assert.ok(!M.act(t, 'elfBed').ok, 'no leaf');
  t = fresh(); assert.ok(!t.realm.elf.home); t.place = 'home'; nextDay0(t); assert.ok(t.realm.elf.home, 'the leaf is on the dresser'); assert.strictEqual(M.validate(JSON.parse(JSON.stringify(t))).state.realm.elf.home, t.realm.elf.home);
});
test('the elf town: every clue can be walked to, and the causes only go in order once he has looked at all of them', function () {
  var s = M.demo(), a = function () { return M.act.apply(null, [s].concat([].slice.call(arguments))); }, load = function () { return M.validate(JSON.parse(JSON.stringify(s))).state; }; M.debugJump(s, 'realm'); assert.ok(M.debugJump(s, 'elf town').ok); assert.strictEqual(s.realm.map, 'elftown');
  var m = M.realmMap(0, 'elftown'), seen = {}, q = [[30, 43]]; while (q.length) { var p = q.pop(), k = p.join(); if (seen[k] || !M.realmOpen(m, p[0] + 0.5, p[1] + 0.5)) continue; seen[k] = 1; [[1, 0], [-1, 0], [0, 1], [0, -1]].forEach(function (d) { q.push([p[0] + d[0], p[1] + d[1]]); }); }
  m.things.forEach(function (T) { if (T.type === 'elflamp') return; if (T.type === 'woodtrail') return assert.ok(seen['30,46'], 'the way out'); assert.ok(seen[[T.x, T.y + 1].join()], 'somewhere to stand below ' + T.id); }); M.ELVES.forEach(function (E) { assert.ok(seen[[Math.floor(E.x), Math.floor(E.y)].join()], E.name); }); m.foes.forEach(function (F) { assert.ok(seen[[Math.floor(F.x), Math.floor(F.y)].join()], F.id); assert.ok(Math.hypot(F.x - 30, F.y - 27) > 12 && Math.hypot(F.x - 30, F.y - 43) > 12, F.id + ' keeps away from the stump and the way in'); });
  assert.strictEqual(M.ELFCLUES.length, 6); assert.ok(!a('townChain', 0).ok, 'nothing looked at yet');
  M.ELVES.forEach(function (E) { a('realmStep', E.x, E.y + 1); assert.strictEqual(a('townTalk', E.id).step, 'sure'); assert.strictEqual(a('townTalk', E.id).step, 'go'); });
  M.ELFCLUES.forEach(function (C, i) { assert.ok(!a('townLook', C.id, C.a).ok, 'too far away'); a('realmStep', C.x + 0.5, C.y + 1.6); var no = a('townLook', C.id, (C.a + 1) % 3); assert.ok(no.ok && !no.right && no.msg === C.again); var r = a('townLook', C.id, C.a); assert.ok(r.right && r.n === i + 1 && r.all === (i === 5)); assert.ok(!a('townLook', C.id, C.a).ok); });
  var b = load(); assert.deepStrictEqual(b.realm.elf, s.realm.elf, 'saved'); assert.strictEqual(b.realm.map, 'elftown'); a('realmStep', M.ELVES[3].x, M.ELVES[3].y + 1); assert.strictEqual(a('townTalk', 'toeval').step, 'looked');
  assert.ok(!a('realmTouch', 'towngate').ok, 'barred'); a('realmStep', 30.5, 31.5); assert.ok(!a('townChain', 1).right); M.ELFCHAIN.forEach(function (L, i) { assert.ok(a('townChain', i).right, L); }); M.ELFASKS.forEach(function (Q, i) { assert.ok(!a('townChain', (Q.a + 1) % 3).right); var c0 = s.fantasy.coins, r = a('townChain', Q.a); assert.ok(r.right); assert.strictEqual(!!r.done, i === 1); assert.strictEqual(s.fantasy.coins - c0, i ? 40 : 0); });
  assert.ok(s.realm.elf.solved && !a('townChain', 0).ok); assert.deepStrictEqual(load().realm.elf, s.realm.elf); a('realmStep', 30.5, 5.8); assert.ok(a('realmTouch', 'towngate').ok); assert.strictEqual(s.realm.map, 'world'); assert.ok(a('realmTouch', 'frontgate').ok); assert.strictEqual(s.realm.map, s.realm.flew ? 'world' : 'elftown', 'and back in');
});
test('the elves’ front gate: in every realm, deep in the woods, and it cuts nothing off', function () {
  for (var i = 1; i < 80; i++) { var m = M.realmMap(i * 7919, 'world'), G = m.front; assert.ok(G, 'seed ' + i); assert.strictEqual(m.b[G.y * m.w + G.x], 1, 'in the forest'); var T0 = m.start, q = [[Math.floor(T0.x), Math.floor(T0.y)]], seen = {}; while (q.length) { var p = q.pop(), k = p[1] * m.w + p[0]; if (seen[k] || !M.realmOpen(m, p[0] + 0.5, p[1] + 0.5)) continue; seen[k] = 1; [[1, 0], [-1, 0], [0, 1], [0, -1]].forEach(function (d) { q.push([p[0] + d[0], p[1] + d[1]]); }); }
    assert.ok(seen[(G.y + 1) * m.w + G.x], 'he can walk to it, seed ' + i); m.things.forEach(function (T) { if (T.type === 'chest' || T.type === 'door' || T.type === 'pass' || T.type === 'wastes') assert.ok(seen[(T.y + 1) * m.w + T.x], T.id + ', seed ' + i); }); m.towns.forEach(function (T) { assert.ok(Math.hypot(T.x + T.w / 2 - G.x, T.y + T.h / 2 - G.y) > 14, 'not beside a village'); }); }
});
test('the dragon at the front gate: a hint before the leaf, the whole story after it, and then he flies there', function () {
  var s = M.demo(), a = function () { return M.act.apply(null, [s].concat([].slice.call(arguments))); }, spots = function () { return M.callSpots(s).map(function (q) { return q.id; }); }; assert.ok(M.debugJump(s, 'elf gate early').ok); assert.ok(s.realm.flew && !s.realm.elf.leaf); assert.strictEqual(a('realmTouch', 'frontgate').scene, 'hint'); assert.ok(!a('realmTouch', 'frontgate').scene, 'once'); assert.ok(spots().indexOf('elftown') < 0);
  ['in', 'met', 'saw', 'leaf'].forEach(function (k) { s.realm.elf[k] = 3; }); assert.strictEqual(a('realmTouch', 'frontgate').scene, 'tale'); assert.strictEqual(a('realmTouch', 'frontgate').scene, 'fly'); assert.ok(spots().indexOf('elftown') >= 0); assert.ok(a('callDragon', 'elftown').ok); assert.strictEqual(s.realm.map, 'elftown'); assert.ok(s.realm.elf.town); assert.ok(M.realmOpen(M.realmMap(0, 'elftown'), s.realm.x, s.realm.y)); assert.ok(spots().indexOf('castle') >= 0 && spots().indexOf('elftown') < 0, 'and out again');
  assert.deepStrictEqual(M.validate(JSON.parse(JSON.stringify(s))).state.realm.elf, s.realm.elf); s.realm.flew = 0; s.realm.elf.drag = 0; var f = M.realmMap(s.realm.seed, 'world').front; s.realm.map = 'world'; s.realm.x = f.x + 0.5; s.realm.y = f.y + 1.7; var r = a('realmTouch', 'frontgate'); assert.ok(r.ok && !r.scene && /barred/.test(r.msg), 'no dragon yet'); assert.strictEqual(s.realm.map, 'world');
});
test('out of hearts in the elf town: he stays there, and the elves look after him', function () {
  var s = M.demo(); M.debugJump(s, 'realm'); M.debugJump(s, 'elf town'); s.realm.elf.camp = 1; var F = M.realmFoes(s); assert.strictEqual(F.length, 7); assert.ok(F.every(function (f) { return /^(rotling|spongecap)$/.test(f.kind); }), 'only the rot'); assert.ok(M.act(s, 'realmMeet', F[0].id).ok); s.cave.hp = 1; s.fantasy.wear = {};
  for (var i = 0; i < 60 && s.realm.foe; i++) { s.cave.hp = 1; s.cave.foeHp = 50; M.act(s, 'caveFight', 'attack', 0.5); } assert.ok(!s.realm.foe, 'it ended'); assert.strictEqual(s.realm.map, 'elftown'); assert.strictEqual(s.cave.hp, M.maxHp(s)); assert.ok(s.cave.dream);
});
test('the books say where the coins went, and a visitor who left early leaves no trade behind', function () {
  var s = at(100, 'city'); s.books = { tx: [{ d: 99, w: 'farm', t: 'bus', k: '', x: 'Bus to the city', n: 0, c: -10, b: 50 }, { d: 99, w: 'farm', t: 'outing', k: '', x: 'Noodle Canoe', n: 0, c: -5, b: 45 }], sums: { '1-summer': { 'farm|bus|': [0, -10], 'bus|bus|': [0, -5], 'farm|outing|': [0, -5], 'farm|eggs|': [2, 6] } } };
  var v = M.validate(JSON.parse(JSON.stringify(s))).state; assert.deepStrictEqual(v.books.tx.map(function (l) { return l.w; }), ['bus', 'city']); assert.deepStrictEqual(v.books.sums['1-summer'], { 'bus|bus|': [0, -15], 'city|outing|': [0, -5], 'farm|eggs|': [2, 6] }); assert.deepStrictEqual(M.validate(JSON.parse(JSON.stringify(v))).state.books, v.books);
  s = at(30, 'pond'); s.time = 0.3; ['eggs', 'pellets', 'grass', 'berries', 'leaves', 'mud'].forEach(function (k) { s.inv[k] = 40; }); var n0 = s.journal.length, r = M.act(s, 'helpVisitor'), c = s.coins; assert.ok(r.ok, r.msg); assert.ok(/^Gave /.test(r.undo.said)); M.undoHelp(s, r.undo); assert.strictEqual(s.coins, c - r.undo.reward); assert.ok(!s.journal.some(function (q) { return q.text === r.undo.said; })); assert.ok(/no trade today/.test(s.journal[0].text));
});
test('the circle grows: soil all over, the old acorn, sorry, a hundred years, and the leaves stay down', function () {
  var s = M.demo(), a = function () { return M.act.apply(null, [s].concat([].slice.call(arguments))); }, load = function () { return M.validate(JSON.parse(JSON.stringify(s))).state; }, same = function () { assert.deepStrictEqual(load().realm.elf.rot, s.realm.elf.rot, 'saved'); }, Q = M.RINGASKS;
  assert.ok(M.debugJump(s, 'big stink').ok); assert.ok(!a('ringAsk', 1).ok, 'not down here'); assert.ok(M.debugJump(s, 'bag of soil').ok); var G = s.realm.elf.rot.ring, h = M.realmHere(s);
  assert.ok(!a('ringSoil').ok && !a('ringPlant', 0).ok && !a('ringGrow').ok && !a('ringLeaves', 2).ok, 'one thing at a time'); assert.ok(!a('ringAsk', 0).right); assert.ok(a('ringAsk', Q[0].a).right); same();
  // he can walk to all of it: go everywhere that can be reached from where he starts
  var seen = {}, W = [[52, 65]], half = null; while (W.length) { var q = W.pop(), k = q.join(); if (seen[k] || Math.hypot(q[0] - M.ODD.x, q[1] - M.ODD.y) > 9 || !M.realmOpen(h, q[0] + 0.5, q[1] + 0.5)) continue; seen[k] = 1; if (!G.spread) { s.realm.x = q[0] + 0.5; s.realm.y = q[1] + 0.5; assert.ok(a('ringSoil').ok); if (!half && M.ringDone(s.realm) > 0.4) { half = 1; same(); } } [[1, 0], [-1, 0], [0, 1], [0, -1]].forEach(function (d) { W.push([q[0] + d[0], q[1] + d[1]]); }); }
  assert.ok(half && G.spread && G.soil.indexOf('0') < 0); assert.ok(!a('ringSoil').ok); s.realm.x = 52.5; s.realm.y = 65.4; assert.ok(!a('ringPlant', 1).right); assert.ok(a('ringPlant', Q[1].a).right); same();
  s.realm.x = M.RING.oak[0] + 0.5; s.realm.y = M.RING.oak[1] - 0.5; var g = s.fantasy.coins; assert.ok(a('ringGrow').ok); assert.strictEqual(s.fantasy.coins, g + 150); assert.ok(!a('ringGrow').ok, 'once'); same(); var m2 = M.realmHere(s); assert.ok(m2 !== h && M.realmOpen(m2, s.realm.x, s.realm.y), 'not stuck in the tree'); assert.ok(m2.things.some(function (T) { return T.look === 'ringoak'; }) && m2.things.some(function (T) { return T.id === 'sign_ring'; })); assert.strictEqual(m2.things.length, h.things.length + 2);
  assert.ok(a('realmTouch', 'lid').ok, 'the stairs still work'); var ru = M.realmHere(s).things.filter(function (T) { return T.id === 'rotup'; })[0]; s.realm.x = ru.x + 0.5; s.realm.y = ru.y - 0.6; assert.ok(a('realmTouch', 'rotup').ok); assert.strictEqual(s.realm.map, 'dryriver'); assert.ok(M.realmOpen(M.realmHere(s), s.realm.x, s.realm.y)); assert.ok(!a('ringLeaves', 0).right); assert.ok(a('ringLeaves', Q[2].a).right); same();
  var old = JSON.parse(JSON.stringify(s)); delete old.realm.elf.rot.ring; assert.strictEqual(M.validate(old).state.realm.elf.rot.ring.ask, 0); old.realm.elf.rot.ring = { ask: 3, soil: '01x', spread: 0, grown: 9, end: 9 }; var b = M.validate(old).state.realm.elf.rot.ring; assert.ok(b.ask === 3 && b.soil === '' && !b.grown && !b.end);
  ['old acorn', 'big night', 'fallen leaves'].forEach(function (w) { assert.ok(M.debugJump(s, w).ok && s.realm.map === 'dryriver', w); assert.ok(M.realmOpen(M.realmHere(s), s.realm.x, s.realm.y)); });
});
test('The Leafy Fork: chairs are the outside, tables are the inside, and there is a way to seat everybody', function () {
  var F = M.FORK, room = function (L) { var P = []; while (P.length < F.w * F.h) P.push(0); L.forEach(function (i) { P[i] = 1; }); return P; }, rows = function (x, y, w, h) { var L = []; for (var j = 0; j < h; j++) for (var i = 0; i < w; i++) L.push((y + j) * F.w + x + i); return L; }, O = M.FORKORDER, ch = function (L, T) { return M.forkChairs(T || {}, room(L)).length; };
  for (var n = 1; n <= 6; n++) assert.strictEqual(ch(rows(1, 2, n, 1)), 2 * n + 2, 'a row of ' + n); assert.strictEqual(ch(rows(1, 1, 3, 2)), 10); assert.strictEqual(ch(rows(1, 1, 3, 3)), 12); assert.strictEqual(ch([9, 11]), 8, 'apart'); assert.strictEqual(ch(rows(2, 0, 4, 1)), 6, 'the wall takes a side');
  var fits = { one: [rows(1, 2, 2, 1), rows(1, 2, 3, 1), rows(1, 2, 4, 1)], apart: [[9, 12, 27], [9, 12], [9, 12, 27, 30]], few: [rows(1, 2, 4, 1), rows(1, 2, 5, 1), rows(1, 2, 6, 1)], feast: [rows(1, 1, 2, 2), rows(1, 1, 3, 2), rows(1, 1, 4, 2)], two: [rows(1, 1, 2, 1).concat(rows(1, 3, 3, 1)), [9].concat(rows(1, 3, 4, 1)), rows(1, 1, 3, 1).concat(rows(1, 3, 3, 1))], window: [rows(1, 0, 3, 1), rows(1, 0, 4, 1), rows(1, 0, 5, 1)], big: [rows(1, 1, 3, 2), rows(1, 1, 3, 3), rows(1, 1, 4, 3)], tree: [[10, 11, 12, 18, 20, 26, 27, 28]], path: [rows(1, 1, 3, 1).concat(rows(2, 3, 4, 1)), rows(2, 2, 2, 1).concat(rows(1, 4, 5, 1)), rows(1, 1, 4, 1).concat(rows(2, 3, 4, 1))] };
  Object.keys(O).forEach(function (k) { for (var q = 0; q < 3; q++) { var T = O[k](q), L = fits[k][q % fits[k].length], ok = false; assert.ok(T.t.length < 130 && T.n.slice().sort(function (a, b) { return a - b; }).join() === T.n.join(), T.t); if (L) ok = !M.forkCheck(T, room(L)); else for (var a = 0; a < 48 && !ok; a++) for (var b = a + 1; b < 48 && !ok; b++) [[4, 1], [1, 4], [2, 3], [3, 2]].forEach(function (A) { [[4, 1], [1, 4], [2, 3], [3, 2]].forEach(function (B) { if (ok || a % 8 + A[0] > 8 || (a >> 3) + A[1] > 6 || b % 8 + B[0] > 8 || (b >> 3) + B[1] > 6) return; ok = !M.forkCheck(T, room(rows(a % 8, a >> 3, A[0], A[1]).concat(rows(b % 8, b >> 3, B[0], B[1])))); }); }); assert.ok(ok, T.t + ' ' + (L && M.forkCheck(T, room(L)))); assert.ok(M.forkCheck(T, room([]))); } });
  assert.ok(/2 people have nowhere/.test(M.forkCheck(O.one(1), room(rows(1, 1, 2, 1))))); assert.ok(/2 empty chairs look/.test(M.forkCheck(O.one(1), room(rows(1, 1, 4, 1))))); assert.ok(/only got 4/.test(M.forkCheck(O.few(0), room(rows(1, 1, 3, 2))))); assert.ok(/bigger tabletop/.test(M.forkCheck(O.big(1), room(rows(1, 1, 5, 1))))); assert.ok(/up against the wall/.test(M.forkCheck(O.big(0), room(rows(0, 0, 3, 3))))); assert.ok(/window/.test(M.forkCheck(O.window(0), room(rows(1, 1, 3, 1))))); assert.ok(/kitchen/.test(M.forkCheck(O.path(0), room(rows(1, 1, 3, 1).concat(rows(7, 1, 1, 4))))) || /seats/.test(M.forkCheck(O.path(0), room(rows(1, 1, 3, 1).concat(rows(7, 1, 1, 4)))))); assert.ok(!M.forkPath({}, room([24]))); assert.strictEqual(M.forkPath({}, room([])).length, 8);
  // nothing bigger, away from the walls, has that few chairs: a shape's outside is never shorter than its box's
  [0, 1, 2].forEach(function (q) { var T = O.big(q), top = 0; for (var w = 1; w <= F.w - 2; w++) for (var h = 1; h <= F.h - 2; h++) if (2 * (w + h) === T.n[0]) top = Math.max(top, w * h); assert.strictEqual(T.big, top); });
  var s = at(120, 'home'); M.debugJump(s, 'grocery'); M.debugJump(s, 'free skate'); s.place = 'city'; s.time = 0.25; var P = s.city.fork, back = function () { return M.validate(JSON.parse(JSON.stringify(s))).state.city.fork; }; assert.strictEqual(M.forkStep(s), 'note'); assert.ok(!M.act(s, 'forkShift', 4).ok); assert.ok(M.act(s, 'forkMeet').ok && !M.act(s, 'forkMeet').ok); assert.strictEqual(M.forkStep(s), 'work');
  assert.strictEqual(M.forkTickets(s).length, 4); assert.deepStrictEqual(M.forkTickets(s), M.forkTickets(s)); s.time = 0.62; assert.strictEqual(M.forkStep(s), 'late'); s.time = 0.25; var c = s.coins, r = M.act(s, 'forkShift', 99); assert.ok(r.perfect && r.first && r.meal && r.n === 1); assert.strictEqual(s.coins, c + F.pay + 4); assert.ok(!M.act(s, 'forkShift', 4).ok, 'once a day'); assert.strictEqual(M.forkStep(s), 'done'); assert.ok(!M.act(s, 'eatOut', 'leaf').ok); assert.deepStrictEqual(back(), P); assert.strictEqual(s.books.tx[s.books.tx.length - 1].w, 'city');
  for (var d = 0; d < 40; d++) { s.day++; P.n = d % 9; M.forkTickets(s).forEach(function (T) { assert.ok(T.who && T.say && T.n.length); }); } var old = JSON.parse(JSON.stringify(s)); delete old.city.fork; assert.deepStrictEqual(M.validate(old).state.city.fork, { met: 0, n: 0, best: 0, day: 0 });
});
test('the farm next door: Buurman waits for the barn and 500 coins of crops, and paying over time comes to the same 2,400', function () {
  var F = M.FARM, load = function (s) { return M.validate(JSON.parse(JSON.stringify(s))).state; }, s = M.demo(), a = function () { return M.act.apply(null, [s].concat([].slice.call(arguments))); }; assert.strictEqual(F.down + F.each * F.harvests, F.coins);
  M.debugJump(s, 'grocery'); s.place = 'garden'; s.farm.sold = 499; s.garden.barn = { start: 1, n: M.BARN.days, done: 5, lem: 0 }; assert.strictEqual(M.farmStep(s), ''); assert.ok(!a('farmMeet').ok);
  s.time = 0.3; s.place = 'market'; s.garden.crops.carrots = 1; assert.ok(a('sellCrop', 'carrots', 1).ok, 'what he sells is counted'); assert.ok(s.farm.sold >= 500); assert.strictEqual(M.farmStep(s), 'come'); s.garden.barn.done = 0; assert.strictEqual(M.farmStep(s), '', 'the barn comes first'); s.garden.barn.done = 5;
  assert.ok(!a('farmMeet').ok, 'not from the market'); s.place = 'garden'; assert.ok(!a('farmLook', 'shed').ok); assert.ok(a('farmMeet').ok); assert.ok(!a('farmBuy', 'all').ok, 'look around first'); assert.strictEqual(M.farmLeft(s).length, 3);
  F.looks.forEach(function (k, i) { var r = a('farmLook', k); assert.ok(r.ok && r.first); assert.strictEqual(r.all, i === 2); }); assert.ok(!a('farmLook', 'silo').ok); assert.strictEqual(M.farmStep(s), 'offer'); s = load(s); assert.strictEqual(M.farmStep(s), 'offer');
  s.coins = 599; assert.ok(!a('farmBuy', 'down').ok); assert.ok(!a('farmBuy', 'free').ok); assert.strictEqual(s.coins, 599); s.coins = 3000; assert.ok(a('farmBuy', 'down').ok); assert.strictEqual(s.coins, 2400); assert.strictEqual(s.farm.owed, 1800); assert.ok(!a('farmBuy', 'all').ok); s = load(s); assert.strictEqual(M.farmStep(s), 'own'); assert.strictEqual(s.farm.owed, 1800);
  for (var i = 0; i < 4; i++) { var r = a('farmPay', 'part'); assert.ok(r.ok); assert.strictEqual(r.done, i === 3); } assert.strictEqual(s.coins, 600); assert.ok(!a('farmPay', 'all').ok); assert.strictEqual(M.booksReport(s, 'year').who.land.out, F.coins, 'the books know where it went');
  s = M.demo(); M.debugJump(s, 'farm tour'); F.looks.forEach(function (k) { a('farmLook', k); }); s.coins = 2400; assert.ok(a('farmBuy', 'all').ok); assert.strictEqual(s.coins, 0); assert.strictEqual(s.farm.owed, 0);
  s = M.demo(); M.debugJump(s, 'grocery'); s.time = 0.3; s.place = 'market'; s.garden.crops.carrots = 5; var c = s.coins; a('sellCrop', 'carrots', 'all'); c = s.coins - c; var o = JSON.parse(JSON.stringify(s)); delete o.farm; assert.strictEqual(M.validate(o).state.farm.sold, c, 'an older save counts what is in the books');
});
test('a long night in the journal is still whole after saving', function () {
  var s = M.demo(), T = new Array(120).join('A long night. ').slice(0, 1200); s.journal.unshift({ day: s.day, text: T }); assert.strictEqual(M.validate(JSON.parse(JSON.stringify(s))).state.journal[0].text, T);
});
