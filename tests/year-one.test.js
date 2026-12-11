// Year One model tests. Run: node tests/year-one.test.js
'use strict';
var assert = require('assert');
var M = require('../model.js');
var passed = 0;
function test(name, fn) { fn(); passed++; console.log('ok - ' + name); }
function at(day, place) { var s = M.demo(); s.day = day; if (place) s.place = place; return s; }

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
  var s = M.demo(); s.coins = 999; s.place = 'market';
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
  var s = at(22);
  assert.strictEqual(s.place, 'pond');
  assert.strictEqual(M.act(s, 'sellGood', 'eggs', 1).ok, false, 'not at the market');
  assert.ok(M.act(s, 'travel', 'market').ok);
  assert.strictEqual(M.act(s, 'travel', 'market').ok, false, 'already there');
  assert.ok(M.act(s, 'sellGood', 'eggs', 1).ok);
  var r = M.act(s, 'topUp');
  assert.strictEqual(r.ok, false); assert.ok(/at the market/.test(r.msg));
  assert.ok(M.act(s, 'setFeed', 'common', false).ok, 'feeding settings work anywhere');
  M.nextDay(s);
  assert.strictEqual(s.place, 'pond', 'mornings start at the pond');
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
  assert.strictEqual(M.dayOfYear(s), 92); assert.strictEqual(M.season(s).id, 'summer'); assert.strictEqual(s.time, 0);
  assert.ok(M.jumpToSeason(s, 'autumn').ok); assert.strictEqual(M.season(s).id, 'fall');
  var y2 = at(400); M.jumpToSeason(y2, 'winter'); assert.strictEqual(M.year(y2), 2); assert.strictEqual(M.dayOfYear(y2), 275);
  M.jumpToSeason(y2, 'spring'); assert.strictEqual(y2.day, 366);
  var before = s.day; assert.strictEqual(M.jumpToSeason(s, 'monsoon').ok, false); assert.strictEqual(s.day, before);
});

console.log(passed + ' tests passed');
