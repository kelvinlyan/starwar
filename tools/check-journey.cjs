// Play from a fresh profile. --ads uses the first day's settlement doubles only.
// --idle collects eight offline hours between groups of five attempts.
const assert = require('node:assert/strict');
const load = require('./load-game.cjs').gameLoader();
const { Defense, isSoldierKind, systemUnlockWaves } = load('./Defense');
const { buildingUpgrade, offlineHoursLimit } = load('./Buildings');
const { startingWallet, hourlyGold, settlementAdLimit, claimPass, achievements, claimAchievement, unlockGifts } = load('./Rewards');
const { ArchiveCollection, archiveKeys } = load('./Archives');
const { AccessoryCollection } = load('./AccessoryCollection');
const profile = new Defense(() => 0);
const sentinels = new AccessoryCollection(), archives = new ArchiveCollection();
const claims = new Set(), earned = new Set();
profile.ore = startingWallet.gold;
const args = process.argv.slice(2);
const useAds = args.includes('--ads');
const useIdle = args.includes('--idle');
const initialSeed = Number(args.find(arg => !arg.startsWith('--')) ?? 111);
assert(Number.isInteger(initialSeed) && initialSeed > 0 && initialSeed < 2147483647);
const milestones = new Map();
let best = 0, plans = startingWallet.blueprints, seed = initialSeed;
let doubles = 0, extraGold = 0, idleGold = 0;
const random = () => ((seed = seed * 16807 % 2147483647) - 1) / 2147483646;

function build() {
    if (best < systemUnlockWaves.buildings) return;
    const queue = [
        ['goldMine', 1], ['base', 2], ['bountyCenter', 1], ['barracks', 1], ['tankCamp', 1], ['airCamp', 1],
        ['goldMine', 2], ['barracks', 2], ['base', 3], ['goldMine', 3], ['bountyCenter', 3], ['barracks', 3], ['oilRefinery', 2],
    ];
    for (const [key, goal] of queue) {
        if (profile.levels[key] >= goal) continue;
        const offer = buildingUpgrade(key, profile.levels, best, plans);
        if (!offer.reason) {
            profile.levels[key]++;
            plans -= offer.cost;
        }
    }
}

function invest(orders) {
    for (const [key, goal] of Object.entries(orders)) {
        if (isSoldierKind(key)) {
            while ((profile.unitUpgrades[key] ?? 0) < Math.min(goal, profile.unitUpgradeLimit(key)) && profile.unlockedUnits.includes(key)) {
                if (profile.unitUpgradeCost(key) > profile.ore) break;
                assert.equal(profile.upgradeUnit(key), '', key);
            }
        } else {
            while (profile.levels[key] < goal && profile.permanentResearchOptions(best).includes(key)) {
                if (profile.blockage(key)) break;
                assert.equal(profile.buy(key), '', key);
            }
        }
    }
}

function upgrades() {
    build();
    invest({ armor: 6, repair: 5, rifle: 4, waveGold: 2, damage: 5, rate: 5, heavy: 5 });
    invest({ armor: 10, repair: 10, waveOre: 5, waveOil: 5, rifle: 10 });
    invest({ damage: 10, rate: 10, heavy: 5, waveGold: 5, armor: 15, repair: 15, infantryTraining: 1 });
    invest({ damage: 18, rate: 18, tankDamage: 5, tankRate: 5, tank2: 6, heavy: 10, waveGold: 10 });
    invest({ waveOre: 12, waveOil: 10 });
    // Keep spending earned gold on survivability and damage while working toward archives.
    invest({ armor: 35, repair: 30, waveOre: 35, rifle: 20, heavy: 20, damage: 28, rate: 28 });
    if (best >= systemUnlockWaves.archives) {
        archives.draw(archives.batchSize, random);
        for (const key of archiveKeys) while (archives.upgrade(key)) {}
    }
    if (best >= systemUnlockWaves.sentinels) {
        sentinels.draw(sentinels.batchSize, random);
        for (const key of ['mirror', 'research', 'haste', 'boost', 'shield', 'supply', 'mine',
            'copy', 'net', 'slow', 'barrier', 'gravity', 'heal', 'chance']) {
            while (sentinels.upgrade(key)) {}
            if (sentinels.level(key)) sentinels.equip(key);
        }
    }
}

function deploy(game, wave) {
    function buy(orders) {
        for (const [key, target] of Object.entries(orders)) {
            const inherited = ['damage', 'rate', 'armor', 'repair', 'tankDamage', 'tankRate', 'airDamage', 'airRate'];
            const goal = target + (inherited.includes(key) ? profile.levels[key] : 0);
            while (game.levels[key] < goal) {
                if (game.blockage(key)) break;
                assert(game.unitOptions.includes(key) || ['capacity', 'miner', 'driller'].includes(key) || game.researchOptions.includes(key));
                assert.equal(game.buy(key), '', key);
                assert(game.ore >= 0 && game.oil >= 0 && game.population <= game.capacity);
            }
        }
    }
    buy({ rifle: 2, capacity: 1, base: 2, barracks: 1, oilUnlock: 1, rate: 5, heavy: 1, damage: 5 });
    if (wave >= 2) buy({ miner: 1, waveOre: Math.max(4, profile.levels.waveOre) });
    buy({ rifle: 3, oilUnlock: 1, capacity: 2, driller: 1, rate: 5, heavy: 1 });
    buy({ armor: 7, repair: 4, damage: 9, rate: 9, capacity: 3, heavy: 2 });
    if (wave < 10) return;
    buy({ damage: 13, rate: 13, armor: 11, repair: 6, capacity: 4, heavy: 3, rifle: 4 });
    if (wave < 18) return;
    buy({ damage: 17, rate: 17, armor: 15, repair: 8, base: 3, tankCamp: 1, tankDamage: 2, tank2: 1 });
    if (wave < 26) return;
    buy({ capacity: 6, tankRate: 2, tank: 1, tank2: 2, damage: 23, rate: 23, armor: 22, repair: 12 });
    if (wave < 40) return;
    buy({ capacity: 8, base: 4, airCamp: 1, airDamage: 2, fighter2: 1, tankDamage: 4, tankRate: 4, damage: 30, rate: 30 });
    buy({ capacity: 11, driller: 3, tankTech: 1, tank3: 2, heavy: 5, airDamage: 3, airRate: 3, armor: 32, repair: 20 });
    if (wave < 70) return;
    buy({ damage: 42, rate: 42, tankRate: 6, tankDamage: 6, airDamage: 5, airRate: 5, capacity: 14, heavy: 8, fighter2: 3 });
}

function play(run) {
    const game = run === 1 ? Defense.firstBattle() : new Defense(random, random);
    game.setMapBounds(540, 544, 496);
    game.applyPermanentUpgrades(profile, sentinels.loadout, sentinels.levels, archives.levels, best);
    let cleared = 0;
    assert.equal(game.population, 0);
    if (run === 1) {
        // The first entry goes directly to battle, before any permanent purchases.
        assert.equal(game.ore, 50);
        assert.equal(game.oil, 0);
        assert.equal(game.repair, 0);
    } else if (run === 2) {
        assert.equal(game.maxHp, 16);
        assert.equal(game.repair, 0.6);
        assert.equal(game.buy('rifle'), '');
    } else deploy(game, 0);
    while (!game.finished && cleared < 100) {
        const opening = run === 1 && cleared === 0;
        game.advance(0.5, 270, 248, 248, false, 1, opening);
        if (opening && !game.levels.rifle && game.needsReinforcement) {
            assert.equal(game.hp, 7);
            const beforeHire = game.ore;
            assert.equal(game.buy('rifle'), '');
            assert.equal(game.ore, beforeHire - 25);
            assert.equal(game.cost('rifle').ore, 100);
        }
        if (game.objective.ready) game.claimObjective();
        if (run === 1 && !game.finished && game.levels.repair) {
            if (game.levels.base === 1 && game.hp >= 8) {
                game.ore += 300;
                assert.equal(game.buy('base'), '');
                assert.equal(game.buy('miner'), '');
            }
            if (game.levels.miner && !game.levels.capacity && !game.blockage('capacity')) game.buy('capacity');
            if (game.levels.capacity && game.levels.rifle === 1 && !game.blockage('rifle')) game.buy('rifle');
        }
        if (run === 2 && game.levels.rifle === 1 && !game.blockage('rifle')) game.buy('rifle');
        if (game.clearedWaves === cleared) continue;
        cleared = game.clearedWaves;
        if (opening) {
            assert.equal(game.levels.rifle, 1);
            const beforeResearch = game.ore;
            const damagedHp = game.hp;
            assert.equal(game.buy('armor'), '');
            assert.equal(game.hp, damagedHp + 2);
            assert.equal(game.buy('repair'), '');
            assert.equal(game.ore, beforeResearch - 20);
            assert.equal(game.repair, 0.2);
        }
        if (run > 2 && !game.finished && cleared < 100) deploy(game, cleared);
    }
    if (run === 1) {
        assert.equal(game.levels.capacity, 1);
        assert.equal(game.levels.miner, 1);
        assert(game.levels.rifle === 2 || (game.levels.rifle === 1 && game.ore < game.cost('rifle').ore));
        assert(cleared === 6 || cleared === 7);
    }
    if (run === 2 && initialSeed === 111) assert(cleared >= systemUnlockWaves.buildings);
    for (const wave of [20, 30, systemUnlockWaves.sentinels, systemUnlockWaves.archives, 100]) {
        if (best < wave && cleared >= wave) milestones.set(wave, run);
    }
    const gifts = unlockGifts(best, cleared);
    best = Math.max(best, cleared);
    assert(game.lost || cleared === 100);
    const rewards = game.settlement;
    assert.equal(rewards.gold, cleared * profile.goldPerWave);
    console.log(run, cleared, 'bosses', game.bossesDefeated, 'gold', rewards.gold, 'plans', rewards.blueprints);
    if (cleared === 100) return;
    if (run > 1 && useAds && doubles < settlementAdLimit && rewards.gold > 0) {
        doubles++;
        extraGold += rewards.gold;
        profile.ore += rewards.gold;
    }
    plans += rewards.blueprints + gifts.blueprints;
    profile.ore += rewards.gold;
    sentinels.tickets += rewards.tickets ?? 0;
    archives.tokens += (rewards.archiveTokens ?? 0) + gifts.archiveTokens;
    if (run === 1) {
        for (const key of ['armor', 'armor', 'repair', 'repair']) assert.equal(profile.buy(key), '');
        assert.equal(profile.ore, startingWallet.gold + rewards.gold - 56);
        while ((profile.unitUpgrades.rifle ?? 0) < profile.unitUpgradeLimit('rifle')
            && profile.ore >= profile.unitUpgradeCost('rifle')) assert.equal(profile.upgradeUnit('rifle'), '');
        return;
    }
    const pass = claimPass(best, claims, 'allFree', 'free');
    if (pass) {
        plans += pass.blueprints;
        profile.ore += pass.gold;
    }
    for (const { wave } of achievements) {
        const reward = claimAchievement(best, earned, wave);
        if (reward?.kind === 'gold') profile.ore += reward.amount;
        if (reward?.kind === 'blueprints') plans += reward.amount;
    }
    upgrades();
    assert(profile.ore >= 0 && plans >= 0);
}

for (let run = 1; run <= 125 && best < 100; run++) {
    if (useIdle && run > 1 && (run - 1) % 5 === 0) {
        const gold = Math.min(8, offlineHoursLimit(profile.levels.goldWorks)) * hourlyGold(profile.goldPerWave, best);
        profile.ore += gold;
        idleGold += gold;
        upgrades();
    }
    play(run);
}
assert(doubles <= settlementAdLimit);
if (initialSeed === 111) {
    assert(best >= systemUnlockWaves.sentinels, 'Failed to unlock sentinels');
    if (!useAds && !useIdle) assert(best >= systemUnlockWaves.archives, 'Failed to unlock archives');
}
console.log(JSON.stringify({ initialSeed, doubles, extraGold, idleGold, best, firstClears: Object.fromEntries(milestones) }));
