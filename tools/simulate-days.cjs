// Replay six full battles per day. The player policy is here, all combat and rewards come from the game.
// node tools/simulate-days.cjs [days=30] [seed=111] [balanced|economy|firepower|rifle] [optional goal wave]
const assert = require('node:assert/strict');
const load = require('./load-game.cjs').gameLoader();
const { Defense, isSoldierKind, systemUnlockWaves } = load('./Defense');
const { buildingUpgrade, offlineHoursLimit, buildingKeys } = load('./Buildings');
const { startingWallet, hourlyGold, DailyShop, DailyTasks, claimPass, achievements, claimAchievement, unlockGifts } = load('./Rewards');
const { ArchiveCollection, archiveKeys } = load('./Archives');
const { AccessoryCollection } = load('./AccessoryCollection');
const { accessoryKeys, accessoryLimit } = load('./Accessories');
const { finalWave } = load('./Waves');

const money = ['gold', 'blueprints', 'diamonds', 'tickets', 'archiveTokens'];
const supply = ['goldMine', 'bountyCenter', 'goldWorks', 'oilRefinery'];
const camps = ['barracks', 'tankCamp', 'airCamp'];
function buildingOrder(order) {
    const buildings = [];
    for (let level = 1; level <= 5; level++) {
        if (level > 1) buildings.push(['base', level]);
        for (const key of order) buildings.push([key, level]);
    }
    return buildings;
}

// Alternate combat and income targets. Locked purchases wait until the relevant building opens.
const goals = [
    { armor: 6, repair: 5, rifle: 4, waveGold: 2, waveBlueprintChance: 1 },
    { armor: 10, repair: 10, waveOre: 5, waveOil: 5, rifle: 10, damage: 5, rate: 5, heavy: 5 },
    { waveGold: 5, waveBlueprintChance: 3, waveDiamondChance: 1, armor: 15, repair: 15, infantryTraining: 1 },
    { damage: 15, rate: 15, heavy: 10, waveOre: 12, waveOil: 10, tankDamage: 10, tankRate: 5, tank2: 6 },
    { waveGold: 10, waveBlueprintChance: 5, waveChipChance: 2, waveDiamondChance: 3, armor: 25, repair: 20 },
    { rifle: 20, heavy: 20, damage: 25, rate: 25, elite: 10, tankTraining: 1, airTraining: 1,
        tank: 10, tank2: 10, tank3: 10, airDamage: 10, airRate: 10, fighter2: 10, carrier: 10 },
    { waveGold: 20, waveBlueprintChance: 10, waveChipChance: 5, waveDiamondChance: 10,
        infantryMastery: 1, tankMastery: 1, airMastery: 1 },
];
for (const level of [30, 40, 50]) {
    goals.push(Object.fromEntries(['armor', 'repair', 'waveOre', 'waveOil', 'damage', 'rate', 'rifle', 'heavy', 'elite',
        'tankDamage', 'tankRate', 'tank', 'tank2', 'tank3', 'airDamage', 'airRate', 'fighter2', 'carrier'].map(k => [k, level])));
}

const policies = {
    balanced: { buildings: buildingOrder([...camps, ...supply]), goals },
    economy: {
        buildings: buildingOrder(['goldWorks', 'goldMine', 'bountyCenter', ...camps, 'oilRefinery']),
        goals: [{ armor: 4, repair: 4, waveGold: 6, waveBlueprintChance: 4 },
            goals[0], goals[1], { waveGold: 20, waveBlueprintChance: 10, waveOre: 20, waveOil: 15 }, ...goals.slice(2)],
    },
    firepower: {
        buildings: buildingOrder(['airCamp', 'barracks', 'tankCamp', 'goldMine', 'oilRefinery', 'bountyCenter', 'goldWorks']),
        goals: [{ rifle: 10, damage: 10, rate: 10, heavy: 10 }, ...goals.slice(0, 3),
            { airDamage: 30, airRate: 30, airTraining: 1, fighter2: 30, carrier: 30, tankDamage: 10, tank2: 10 },
            ...goals.slice(3)],
    },
    rifle: {
        buildings: buildingOrder(['barracks', 'goldMine', 'bountyCenter', 'goldWorks']),
        goals: goals.map(group => Object.fromEntries(Object.entries(group)
            .filter(([key]) => (!isSoldierKind(key) || key === 'rifle') && key !== 'waveOil'))),
    },
};

function invest(profile, best, policy) {
    for (const group of policy.goals) {
        for (const [key, target] of Object.entries(group)) {
            if (isSoldierKind(key)) {
                if (!profile.unlockedUnits.includes(key)) continue;
                while ((profile.unitUpgrades[key] ?? 0) < Math.min(target, profile.unitUpgradeLimit(key))
                    && profile.unitUpgradeCost(key) <= profile.ore) assert.equal(profile.upgradeUnit(key), '');
            } else if (profile.levels[key] < target && profile.permanentResearchOptions(best).includes(key)) {
                while (profile.levels[key] < target && !profile.blockage(key)) assert.equal(profile.buy(key), '');
            }
        }
    }
    // Continue upgrading repeatable research when the first targets are met.
    const repeat = ['damage', 'rate', 'tankDamage', 'tankRate', 'airDamage', 'airRate', 'armor', 'repair', 'waveOre', 'waveOil'];
    const available = profile.permanentResearchOptions(best);
    const enabled = repeat.filter(k => available.includes(k) && !(policy === policies.rifle && k === 'waveOil'));
    while (enabled.every(k => profile.levels[k] >= 50)) {
        const key = enabled.reduce((a, b) => profile.levels[a] <= profile.levels[b] ? a : b);
        if (profile.blockage(key)) break;
        assert.equal(profile.buy(key), '');
    }
}

// Reinforce between waves, starting with infantry and moving into mixed forces.
function deploy(game, home, wave, policy) {
    function buy(orders) {
        for (const [key, count] of Object.entries(orders)) {
            const target = count + (['damage', 'rate', 'armor', 'repair', 'tankDamage', 'tankRate',
                'airDamage', 'airRate'].includes(key) ? home[key] : 0);
            while (game.levels[key] < target && !game.blockage(key)) assert.equal(game.buy(key), '', key);
        }
    }
    // Save for a worker and the first camp instead of emptying the wallet on cheap research every round.
    for (const [key, target] of [['rifle', 2], ['capacity', 1], ['miner', 1], ['base', 2],
        ['barracks', 1], ['oilUnlock', 1]]) {
        buy({ [key]: target });
        if (game.levels[key] < target) return;
    }
    if (policy === policies.rifle) {
        buy({ rifle: 3, damage: 5, rate: 5, armor: 6, repair: 4, waveOre: 4 });
        buy({ capacity: 1 + Math.floor(wave / 12), rifle: 3 + Math.floor(wave / 3),
            damage: 6 + wave, rate: 6 + wave, armor: 7 + wave, repair: 4 + wave });
        assert(game.squad.every(unit => unit.kind === 'rifle'));
        return;
    }
    if (policy === policies.economy && wave >= 10) buy({ miner: 2, driller: 2, waveOre: 8, waveOil: 6 });
    if (policy === policies.firepower && wave >= 26) {
        buy({ base: 4, airCamp: 1, capacity: 8, airDamage: 5, fighter2: 1, airTech: 1, carrier: 1 });
    }
    buy({ damage: 5, rate: 5, heavy: 1, waveOre: 4 });
    buy({ rifle: 3, capacity: 2, driller: 1, armor: 7, repair: 4, damage: 9, rate: 9, heavy: 2 });
    if (wave >= 10) buy({ damage: 13, rate: 13, armor: 11, repair: 6, capacity: 4, heavy: 3, rifle: 4, elite: 1 });
    if (wave >= 18) buy({ damage: 17, rate: 17, armor: 15, repair: 8, base: 3, tankCamp: 1, tankDamage: 2, tank2: 1 });
    if (wave >= 26) buy({ capacity: 6, tankRate: 2, tank: 1, tank2: 2, damage: 23, rate: 23, armor: 22, repair: 12 });
    if (wave >= 40) {
        buy({ capacity: 8, base: 4, airCamp: 1, airDamage: 2, fighter2: 1, tankDamage: 4, tankRate: 4, damage: 30, rate: 30 });
        buy({ capacity: 11, driller: 3, tankTech: 1, tank3: 2, heavy: 5, airDamage: 3, airRate: 3, armor: 32, repair: 20 });
    }
    if (wave >= 70) {
        const tier = Math.floor((wave - 70) / 20);
        buy({ capacity: 14 + tier, airTech: 1, carrier: 1, fighter2: 3, tank: 2, infantryTech: 1, elite: 3 });
        buy({ damage: 42 + tier * 2, rate: 42 + tier * 2, tankRate: 6 + tier, tankDamage: 6 + tier,
            airDamage: 5 + tier, airRate: 5 + tier, armor: 35 + tier, repair: 25 + tier });
        buy({ carrier: 2 + Math.floor(tier / 3), fighter2: 3 + Math.floor(tier / 3), heavy: 6, tank3: 3 });
        // Spend surplus on the aircraft doing most of the boss damage. Keep a reserve for the next hire.
        while (game.airCampUnlocked && Math.min(game.ore, game.oil) > 5000) {
            const key = game.levels.airDamage <= game.levels.airRate ? 'airDamage' : 'airRate';
            if (game.blockage(key)) break;
            assert.equal(game.buy(key), '');
        }
    }
    assert(game.ore >= 0 && game.oil >= 0 && game.population <= game.capacity);
}

function battle(account, first, random, daily, best, policy, goal) {
    const { profile, sentinels, archives } = account;
    const game = first ? Defense.firstBattle() : new Defense(random, random);
    game.setMapBounds(540, 544, 496);
    game.applyPermanentUpgrades(profile, sentinels.loadout, sentinels.levels, archives.levels, best);
    const speed = first ? 1 : 5;
    let last = 0;
    if (!first) deploy(game, profile.levels, 0, policy);
    while (!game.finished) {
        const opening = first && !last;
        game.advance(0.5 / speed, 270, 248, 248, true, speed, opening);
        if (goal && game.clearedWaves >= goal) {
            // Snapshot the squad before any purchases for the next wave. Do not settle a partial battle.
            const units = {};
            for (const { kind } of game.squad) units[kind] = (units[kind] ?? 0) + 1;
            return { lineup: {
                units, breakdown: game.combat.breakdown, sentinels: [...sentinels.equipped],
                miners: game.workerCount('miner'), drillers: game.workerCount('driller'),
                population: game.population, capacity: game.capacity,
            } };
        }
        assert(game.time < 40000, 'battle did not terminate');
        if (game.finished || game.eventRemaining > 0) continue;
        if (game.objective.ready) daily.record(game.objective.kind, game.claimObjective());
        if (first) {
            if (!game.levels.rifle && game.needsReinforcement) assert.equal(game.buy('rifle'), '');
            if (opening && game.clearedWaves) {
                assert.equal(game.buy('armor'), '');
                assert.equal(game.buy('repair'), '');
            }
            if (game.levels.repair && game.levels.base === 1 && game.hp >= 8) {
                game.ore += 300;
                assert.equal(game.buy('base'), '');
                assert.equal(game.buy('miner'), '');
            }
            if (game.levels.miner && !game.levels.capacity && !game.blockage('capacity')) game.buy('capacity');
            if (game.levels.capacity && game.levels.rifle === 1 && !game.blockage('rifle')) game.buy('rifle');
        } else if (game.clearedWaves !== last) deploy(game, profile.levels, game.clearedWaves, policy);
        last = game.clearedWaves;
    }
    const waves = game.clearedWaves;
    assert(game.lost || waves === finalWave);
    assert.equal(game.settlement.gold, waves * profile.goldPerWave);
    daily.advance(game.kills, waves);
    return { waves, seconds: game.time / speed, ...game.settlement };
}

function simulate(days, seed, onDay = () => {}, strategy = 'balanced', goal = 0) {
    assert(Object.hasOwn(policies, strategy), 'Unknown strategy: ' + strategy);
    const policy = policies[strategy];
    assert(Number.isInteger(goal) && goal >= 0 && goal <= finalWave);
    assert(Number.isInteger(days) && days > 0);
    assert(Number.isInteger(seed) && seed > 0 && seed < 2147483647);
    const random = () => ((seed = seed * 16807 % 2147483647) - 1) / 2147483646;
    const profile = new Defense(() => 0);
    const sentinels = new AccessoryCollection(), archives = new ArchiveCollection();
    const account = { profile, sentinels, archives };
    const pass = new Set(), earned = new Set();
    let best = 0, plans = startingWallet.blueprints;
    const shop = new DailyShop(new Date(2026, 0, 1), () => 0, () => best);
    profile.ore = startingWallet.gold;
    let away = 0, pending = 0, pendingGold = 0, goldRemainder = 0;
    const history = [];
    for (let day = 1; day <= days; day++) {
        const date = new Date(2026, 0, day), daily = new DailyTasks(() => best, () => date);
        const bestBeforeDay = best;
        shop.refresh(date);
        const row = { day, battles: [], best, high: 0, seconds: 0, offlineHours: 0,
            gold: 0, blueprints: 0, diamonds: 0, tickets: 0, archiveTokens: 0,
            battleGold: 0, offlineGold: 0, shopGold: 0, dailyGold: 0, passGold: 0, achievementGold: 0 };
        const before = profile.ore, oldPlans = plans;
        const rate = () => hourlyGold(profile.goldPerWave, best);
        function credit(source, reward) {
            if (!reward) return;
            const amounts = reward.kind ? { [reward.kind]: reward.amount } : reward;
            for (const key of money) row[key] += amounts[key] ?? 0;
            if (amounts.gold) row[source + 'Gold'] += amounts.gold;
            profile.ore += amounts.gold ?? 0;
            plans += amounts.blueprints ?? 0;
            sentinels.tickets += amounts.tickets ?? 0;
            archives.tokens += amounts.archiveTokens ?? 0;
            shop.creditDiamonds(amounts.diamonds ?? 0);
        }
        function prepare() {
            if (best >= systemUnlockWaves.buildings) {
                for (const [key, level] of policy.buildings) {
                    if (profile.levels[key] >= level) continue;
                    const offer = buildingUpgrade(key, profile.levels, best, plans);
                    if (offer.reason) continue;
                    plans -= offer.cost;
                    profile.levels[key]++;
                }
            }
            invest(profile, best, policy);
            for (const [items, keys, threshold] of [[archives, archiveKeys, systemUnlockWaves.archives],
                [sentinels, accessoryKeys, systemUnlockWaves.sentinels]]) {
                if (best < threshold) continue;
                if (!items.dailyUsed(date)) items.drawDaily(false, date, random);
                items.draw(items.batchSize, random);
                for (const key of keys) while (items.upgrade(key)) {}
            }
            const priority = ['mirror', 'research', 'haste', 'boost', 'shield', ...accessoryKeys];
            const loadout = [...new Set(priority)].filter(k => sentinels.level(k)).slice(0, accessoryLimit);
            loadout.forEach((key, index) => sentinels.equip(key, index));
            assert(profile.ore >= 0 && plans >= 0);
        }
        function freebies() {
            for (let tab = 0; tab < 3; tab++) {
                const selected = shop.offers(tab)[0];
                if (selected?.payment !== 'free') continue;
                const item = shop.purchase(tab, selected, date);
                credit('shop', item.kind === 'goldHours' ? { gold: item.amount * rate() } : item);
            }
        }
        if (day > 1) {
            // Offline credit accrues at yesterday's rate, capped by the factory. Retain fractional slots.
            const hours = Math.min(offlineHoursLimit(profile.levels.goldWorks), away + pending);
            row.offlineHours = Math.floor(hours * 2) / 2;
            const value = goldRemainder + pendingGold + (row.offlineHours - pending) * rate();
            const gold = Math.floor(value + 1e-9);
            goldRemainder = value - gold;
            pending = hours - row.offlineHours;
            pendingGold = pending * rate();
            credit('offline', { gold });
            freebies();
            prepare();
        }
        for (let i = 0; i < 6; i++) {
            const first = day === 1 && i === 0;
            const result = battle(account, first, random, daily, best, policy, goal);
            if (result.lineup) {
                return { rows: history, reached: { wave: goal, day, battle: i + 1 }, lineup: result.lineup };
            }
            row.battles.push(result);
            row.seconds += result.seconds;
            row.high = Math.max(row.high, result.waves);
            credit('gifts', unlockGifts(best, result.waves));
            best = row.best = Math.max(best, result.waves);
            credit('battle', result);
            if (first) {
                for (const key of ['armor', 'armor', 'repair', 'repair']) assert.equal(profile.buy(key), '');
                while ((profile.unitUpgrades.rifle ?? 0) < profile.unitUpgradeLimit('rifle')
                    && profile.ore >= profile.unitUpgradeCost('rifle')) assert.equal(profile.upgradeUnit('rifle'), '');
                continue;
            }
            freebies();
            for (const mission of daily.missions) if (mission.ready) credit('daily', daily.claim(mission.key));
            credit('pass', claimPass(best, pass, 'allFree', 'free'));
            for (const { wave } of achievements) credit('achievement', claimAchievement(best, earned, wave));
            prepare();
        }
        assert.equal(row.gold, row.battleGold + row.offlineGold + row.shopGold + row.dailyGold + row.passGold + row.achievementGold);
        row.balance = { gold: profile.ore, blueprints: plans, diamonds: shop.diamonds,
            tickets: sentinels.tickets, archiveTokens: archives.tokens };
        row.spentGold = before + row.gold - profile.ore;
        row.spentPlans = oldPlans + row.blueprints - plans;
        row.perWave = profile.goldPerWave;
        row.gifts = unlockGifts(bestBeforeDay, best);
        if (best < systemUnlockWaves.buildings) assert.equal(row.blueprints, 0);
        if (best < systemUnlockWaves.sentinels) assert.equal(row.tickets, 0);
        if (best < systemUnlockWaves.archives) assert.equal(row.archiveTokens, 0);
        row.buildings = Object.fromEntries(buildingKeys.map(key => [key, profile.levels[key]]));
        row.research = { ...profile.levels };
        row.units = { ...profile.unitUpgrades };
        // Next login at the same time tomorrow, plus one minute of management per game.
        away = Math.max(0, 24 - (row.seconds + 6 * 60) / 3600);
        history.push(row);
        onDay(row);
    }
    return { rows: history };
}

module.exports = { simulate };
if (require.main === module) {
    const days = Number(process.argv[2] ?? 30), seed = Number(process.argv[3] ?? 111);
    const start = Date.now(), strategy = process.argv[4] ?? 'balanced';
    const result = simulate(days, seed, row => console.error(Math.round((Date.now() - start) / 1000) + 's',
        'day', row.day, row.battles.map(b => b.waves).join('/'), row.gold, row.blueprints, row.perWave),
        strategy, Number(process.argv[5] ?? 0));
    if (result.reached) console.error('First clear', result.reached);
    console.log(JSON.stringify({ seed, strategy, ...result }));
}
