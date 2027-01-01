// A late-game account with a deterministic battle seed. Build its army and buy research
// with battle income, using normal timers and the 60 Hz simulation without a renderer.
const assert = require('node:assert/strict');
const load = require('./load-game.cjs').gameLoader();
const { Defense, upgrades, isSoldierKind } = load('./Defense');
const { broodSize, finalWave, openingSeconds, waveSeconds } = load('./Waves');
const { archiveKeys } = load('./Archives');

const seed = Number(process.argv[2] ?? 2026);
assert(Number.isInteger(seed) && seed > 0 && seed < 2147483647);
let rng = seed;
const random = () => ((rng = rng * 16807 % 2147483647) - 1) / 2147483646;
const model = new Defense(random, random);
model.setMapBounds(540, 544, 496);
const profile = new Defense(() => 0);
const units = Object.keys(upgrades).filter(isSoldierKind);
Object.assign(profile.levels, {
    base: 5, barracks: 5, tankCamp: 5, airCamp: 5, armor: 120, repair: 60,
    goldMine: 5, oilRefinery: 5, bountyCenter: 5, waveOre: 30, waveOil: 30,
    // An endgame squad needs permanent weapon research to overcome waves 100–200.
    rate: 120, damage: 120, airDamage: 120, airRate: 120, tankRate: 120, tankDamage: 120,
    infantryTraining: 1, infantryMastery: 1, tankTraining: 1, tankMastery: 1, airTraining: 1, airMastery: 1,
});
for (const key of units) profile.unitUpgrades[key] = 50;
const archives = Object.fromEntries(archiveKeys.map(key => [key, 5]));
const sentinels = ['mirror', 'research', 'haste', 'boost', 'shield'];
const sentryLevels = Object.fromEntries(sentinels.map(key => [key, 5]));
model.applyPermanentUpgrades(profile, sentinels, sentryLevels, archives, finalWave);

function buyUpTo(key, target) {
    while (model.levels[key] < target && !model.blockage(key)) assert.equal(model.buy(key), '');
}

function reinforce(wave) {
    buyUpTo('capacity', Math.min(18, 1 + Math.floor(wave / 3)));
    for (const key of units) buyUpTo(key, Math.min(3, 1 + Math.floor(wave / 15)));
    for (const key of ['damage', 'rate']) buyUpTo(key, profile.levels[key] + Math.floor(wave / 10));
    for (const key of ['airDamage', 'tankDamage', 'airRate', 'tankRate']) {
        buyUpTo(key, profile.levels[key] + Math.floor(wave / 60));
    }
    assert.ok(model.ore >= 0 && model.oil >= 0 && model.population <= model.capacity);
}
// Hire the first defender before spending the starting ore on population.
assert.equal(model.population, 0);
const startingOre = model.ore;
assert.equal(model.buy('rifle'), '');
assert.equal(model.ore, startingOre - 25);
reinforce(0);
let peak = 0, wave = 0, cleared = 0, expectedEnemies = 0;
const bossCounts = { bulwark: 0, reaper: 0, brood: 0 };
while (!model.finished && model.time < 30000) {
    model.advance(0.2, 270, 248, 248);
    if (model.objective.ready) model.claimObjective();
    peak = Math.max(peak, model.enemies.length);
    if (model.wave !== wave) {
        assert.equal(model.wave, wave + 1);
        wave = model.wave;
        const { boss, count, pack, gap } = model.forecast;
        expectedEnemies += count;
        assert.ok((Math.ceil(count / pack) - 1) * gap < waveSeconds, 'Roster does not fit in wave ' + wave);
        if (boss) bossCounts[boss]++;
    }
    if (cleared === model.clearedWaves) continue;
    assert.equal(model.clearedWaves, ++cleared);
    if (!model.finished) reinforce(cleared);
    const rows = model.combat.breakdown;
    assert.equal(rows.reduce((sum, row) => sum + row.kills, 0), model.kills, 'Unassigned kill at ' + wave);
    assert(rows.every(row => Number.isFinite(row.damage) && row.damage > 0));
    assert(model.squad.every(s => Number.isFinite(s.x + s.y + s.cooldown)));
    if (cleared % 200 === 0) console.log('Cleared', cleared, '| kills', model.kills, '| bosses', model.bossesDefeated);
}
assert(model.won, 'Campaign stopped on wave ' + model.wave);
assert.equal(cleared, finalWave);
assert.equal(model.remaining, 0);
const survivingBosses = model.enemies.filter(enemy => enemy.boss);
assert.equal(model.bossesDefeated + survivingBosses.length, 99);
const broodsDefeated = bossCounts.brood - survivingBosses.filter(enemy => enemy.boss === 'brood').length;
assert.equal(model.kills + model.enemies.length, expectedEnemies + broodsDefeated * broodSize);
assert.ok(model.time + 1e-4 >= openingSeconds + waveSeconds * finalWave);
assert.deepEqual(bossCounts, { bulwark: 33, reaper: 33, brood: 33 });
assert.equal(model.combat.breakdown.length, units.length);
assert.ok(units.every(key => model.levels[key] >= 3));
const settlement = model.settlement;
model.advance(60, 270, 248, 248);
assert.deepEqual(model.settlement, settlement);
assert.equal(model.ore >= 0 && model.oil >= 0, true);
console.log({ seed, armySize: model.squad.length, peakEnemies: peak, gameSeconds: Math.round(model.time),
    minutesAt3x: +(model.time / 180).toFixed(2), settlement });
