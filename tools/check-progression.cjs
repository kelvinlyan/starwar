const assert = require('node:assert/strict');
const { test } = require('node:test');
const { gameLoader } = require('./load-game.cjs');
const load = gameLoader();
const { Defense, upgrades, isSoldierKind, stationPoint } = load('./Defense');
const { accessoryKeys, accessoryLimit, accessorySpecs, sanitizeAccessories } = load('./Accessories');
const {
    bosses, planWave, enemyAt, finalWave, openingSeconds, waveSeconds,
    eventEnterSeconds, eventExitSeconds, eventTransitionSeconds,
} = load('./Waves');
const { claimAchievement, achievements, DailyShop, DailyTasks, passRewards, claimPass, passSummary } = load('./Rewards');
const { planNicknameChange, playerProgress, restoreIdentity } = load('./PlayerIdentity');

const near = (a, b) => assert.ok(Math.abs(a - b) < 1e-6, a + ' != ' + b);
const profileStorage = () => new Map();
const simulate = (game, seconds) => game.advance(seconds, 270, 248, 248);
function battle(levels = {}, accessories = [], accessoryLevels, archives) {
    const profile = new Defense(() => 0);
    Object.assign(profile.levels, levels);
    const game = new Defense(() => 0, () => 1);
    game.applyPermanentUpgrades(profile, accessories, accessoryLevels, archives);
    return game;
}
function target(options = {}) {
    return { id: 1, kind: 'crawler', x: 160, y: 0, hp: 100, maxHp: 100, hit: 0, speed: 0, damage: 1, ...options };
}

test('Troops station closer to base and wait for a spawned enemy to enter the visible field', () => {
    const game = battle();
    assert.equal(game.buy('rifle'), '');
    const rifle = game.squad[0];
    near(Math.hypot(rifle.x, rifle.y), 98);

    game.roundRemaining = 0;
    game.step(1 / 60, 270, 248, 248);
    const enemy = game.enemies[0];
    assert.equal(enemy.entering, true);
    assert.ok(Math.abs(enemy.y) > 248 || Math.abs(enemy.x) > 270);
    game.timer = 100;
    enemy.hp = enemy.maxHp = 1;
    rifle.x = enemy.x * 0.7;
    rifle.y = enemy.y * 0.7;

    game.step(1 / 60, 270, 248, 248);
    assert.equal(enemy.hp, 1);
    assert.equal(game.kills, 0);

    for (let i = 0; i < 180 && enemy.entering; i++) game.step(1 / 60, 270, 248, 248);
    assert.equal(enemy.entering, false);
    assert.ok(Math.abs(enemy.x) <= 252 && Math.abs(enemy.y) <= 230);
    assert.equal(game.kills, 1);
});

test('The opening march crosses the full map and enters combat at constant speed without a second spawn', () => {
    const game = battle();
    game.setMapBounds(540, 544, 496);
    const count = game.forecast.count;
    simulate(game, 1 / 60);
    const first = game.enemies[0];
    assert.ok(first.y > 496);
    assert.equal(first.wave, 1);
    let arrived = false;
    for (let tick = 2; tick <= 540; tick++) {
        const { x, y } = first;
        simulate(game, 1 / 60);
        near(Math.hypot(first.x - x, first.y - y), first.speed / 60);
        assert.equal(game.remaining + game.enemies.length + game.kills, count);
        if (tick === 150) game.setMapBounds(540, 544, 496); // Remount while preparing.
        if (tick <= openingSeconds * 60) assert.ok(first.entering);
        if (!first.entering) {
            assert.equal(game.wave, 1);
            assert.ok(first.y <= 230);
            arrived = true;
            break;
        }
    }
    assert.ok(arrived);
});

test('Resource buildings grant opening and wave bonuses without using population or increasing worker prices', () => {
    const profile = new Defense(() => 0);
    Object.assign(profile.levels, { base: 5, goldMine: 5, oilRefinery: 5 });
    const game = new Defense(() => 0);
    const original = { ore: game.ore, oil: battle().oil, population: game.population, price: game.cost('miner').ore };
    game.applyPermanentUpgrades(profile);
    assert.equal(game.ore, original.ore + 100);
    assert.equal(game.oil, original.oil + 100);
    assert.equal(game.workerCount('miner'), 1);
    assert.equal(game.workerCount('driller'), 1);
    near(game.oreRate, 2.4);
    near(game.oilRate, 2.4);
    assert.equal(game.population, original.population);
    assert.equal(game.cost('miner').ore, original.price);

    game.wave = 3;
    game.timer = 10;
    game.roundRemaining = 1 / 60;
    game.enemies = [target({ hp: 0 })];
    game.step(1 / 60, 270, 248, 248);
    near(game.ore, original.ore + 100 + 1000 + 2.4 / 60);
    near(game.oil, original.oil + 100 + 1000 + 2.4 / 60);
    assert.equal(game.workerCount('miner'), 2);
    assert.equal(game.workerCount('driller'), 2);
    assert.equal(game.population, original.population);
    const settledOre = game.ore;
    game.step(0, 270, 248, 248);
    assert.equal(game.ore, settledOre);
    assert.equal(game.buy('miner'), '');
    assert.equal(game.population, original.population + 1);
    assert.equal(game.workerCount('miner'), 3);
    near(game.oreRate, 4.8);

    const restored = new Defense();
    restored.restore(game.serialize());
    assert.equal(restored.oil, game.oil);
    assert.equal(restored.workerCount('miner'), 3);
    assert.equal(restored.population, game.population);
    near(restored.oilRate, game.oilRate);
    const oilAtBaseOne = battle({ oilRefinery: 1 });
    assert.equal(oilAtBaseOne.oil, battle().oil + 100);
    assert.equal(oilAtBaseOne.oilUnlocked, false);
    assert.equal(oilAtBaseOne.workerCount('driller'), 0);
});

test('Resource wave probabilities and bounty tiers award only the eligible resources', () => {
    const closeWave = game => {
        game.wave = 3;
        game.timer = 10;
        game.roundRemaining = 1 / 60;
        game.remaining = 0;
        game.enemies = [target({ hp: 0 })];
        const before = { ore: game.ore + game.oreRate / 60, oil: game.oil + game.oilRate / 60 };
        game.step(1 / 60, 270, 248, 248);
        return { ore: Math.round(game.ore - before.ore), oil: Math.round(game.oil - before.oil) };
    };
    const resource = battle({ base: 5, goldMine: 3, oilRefinery: 3 });
    resource.random = () => 0.05;
    assert.deepEqual(closeWave(resource), { ore: 0, oil: 0 });
    resource.random = () => 0.049;
    assert.deepEqual(closeWave(resource), { ore: 1000, oil: 1000 });
    assert.equal(resource.workerCount('miner'), 1);
    assert.equal(resource.workerCount('driller'), 1);

    for (const [level, rolls, expected] of [
        [0, [], [0, 0]],
        [1, [], [1, 0]],
        [2, [], [1, 1]],
        [3, [0.099], [11, 1]],
        [4, [0.1, 0.099], [1, 11]],
        [5, [0.1, 0.1, 0.199], [11, 11]],
        [5, [0.1, 0.1, 0.2], [1, 1]],
        [5, [0, 0, 0], [21, 21]],
    ]) {
        const game = battle({ base: 5, bountyCenter: level });
        game.wave = 3;
        game.remaining = 1;
        game.timer = 10;
        game.enemies = [target({ hp: 0 })];
        game.random = () => rolls.shift() ?? 0.9;
        const before = [game.ore, game.oil];
        game.step(0, 270, 248, 248);
        game.step(0, 270, 248, 248);
        assert.deepEqual([game.ore - before[0], game.oil - before[1]], expected);
        assert.equal(game.kills, 1);
    }
});

test('Support buildings upgrade from old saves and offline gold observes the hourly rate and cap', () => {
    const storage = profileStorage();
    const { Outpost } = gameLoader({
        _decorator: { ccclass: () => target => target, property: () => () => {} },
        Component: class {}, Color: class { fromHEX() { return this; } },
        sys: { localStorage: { getItem: key => storage.get(key), setItem: (key, value) => storage.set(key, value) } },
    })('./Outpost');
    const { supportBuildings, offlineHoursLimit } = load('./Buildings');
    const profile = new Outpost();
    profile.layout = () => {};
    const legacy = JSON.parse(profile.profile.serialize());
    legacy.oil = 5000;
    legacy.ore = 1234;
    for (const key of supportBuildings) delete legacy.levels[key];
    delete legacy.bonusWorkers;
    delete legacy.inBattle;
    const key = 'cute.upgrades.v1';
    const storageTime = Date.now() + 1000;
    storage.set(key, JSON.stringify({ research: JSON.stringify(legacy), offlineTime: 60_000, lastActiveAt: storageTime }));
    profile.loadProfile();
    assert.equal(profile.profile.ore, 1234);
    assert.equal(profile.profile.oil, 0);
    assert.equal(profile.offlineGold, 0);
    profile.blueprints = 10000;
    for (const building of supportBuildings) {
        assert.equal(profile.profile.levels[building], 0);
        profile.upgradeBuilding(building);
        assert.equal(profile.profile.levels[building], 1);
        assert.match(profile.buildingOffer(building).reason, /基地/);
    }
    profile.profile.levels.base = 5;
    for (const building of supportBuildings) {
        for (let level = 2; level <= 5; level++) profile.upgradeBuilding(building);
        assert.equal(profile.profile.levels[building], 5);
        assert.match(profile.buildingOffer(building).reason, /最高等级/);
    }
    assert.deepEqual(Array.from({ length: 6 }, (_, level) => offlineHoursLimit(level)),
        [8, 12, 16, 20, 24, 32]);
    assert.equal(profile.offlineGold, 0);
    assert.equal(profile.offlineOutput.goldPerHour, 100);
    profile.bestClearedWave = 20;
    profile.profile.levels.waveGold = 2;
    assert.equal(profile.offlineOutput.goldPerHour, 240);
    profile.accrueOfflineTime(0, 36 * 3600_000);
    assert.equal(profile.offlineTime, 32 * 3600_000);
    // The minute accrued before the upgrades is worth one coin.
    const expectedGold = 1 + (32 * 60 - 1) * 4;
    assert.equal(profile.offlineGold, expectedGold);
    profile.saveProfile();
    assert.equal(Object.hasOwn(JSON.parse(JSON.parse(storage.get(key)).research), 'oil'), false);
    const restored = new Outpost();
    restored.loadProfile();
    assert.equal(restored.offlineGold, expectedGold);
    for (const building of supportBuildings) assert.equal(restored.profile.levels[building], 5);
    const gold = profile.profile.ore;
    profile.claimOfflineReward();
    assert.equal(profile.profile.ore, gold + expectedGold);
    assert.equal(profile.offlineGold, 0);
});

test('Offline claims pay whole half-hours and preserve the remaining time and its historical rate', () => {
    const local = collectionLoader();
    const { Outpost } = local('./Outpost');
    const home = new Outpost();
    home.layout = () => {};
    const minute = 60_000;
    const wallet = home.profile.ore;
    home.accrueOfflineTime(0, 29 * minute);
    home.claimOfflineReward();
    assert.equal(home.offlineGold, 0);
    assert.equal(home.profile.ore, wallet);
    home.accrueOfflineTime(0, minute);
    assert.equal(home.offlineGold, 50);

    home.bestClearedWave = 24;
    home.accrueOfflineTime(0, 45 * minute);
    assert.equal(home.offlineGold, 170);
    home.claimOfflineReward();
    assert.equal(home.profile.ore, wallet + 170);
    assert.equal(home.offlineTime, 15 * minute);
    assert.equal(home.offlineGold, 0);
    home.saveProfile();

    const restored = new Outpost();
    restored.layout = () => {};
    restored.loadProfile();
    restored.bestClearedWave = 12;
    restored.accrueOfflineTime(0, 15 * minute);
    assert.equal(restored.offlineGold, 90);
    restored.claimOfflineReward();
    assert.equal(restored.profile.ore, wallet + 260);
});

test('Battle research unlocks oil and camp branches at the required base levels and resets next battle', () => {
    const storage = profileStorage();
    const { Outpost } = gameLoader({
        _decorator: { ccclass: () => target => target, property: () => () => {} },
        Color: class { fromHEX() { return this; } },
        Component: class {},
        sys: { localStorage: { getItem: key => storage.get(key), setItem: (key, value) => storage.set(key, value) } },
    })('./Outpost');
    const outpost = new Outpost();
    let layouts = 0;
    outpost.layout = () => { layouts++; };
    outpost.blueprints = 0;
    outpost.saveProfile();
    outpost.startBattle();
    const screen = outpost.battle;
    const game = screen.model;
    screen.refresh = () => {};
    screen.art = { draw() {} };
    game.wave = 3;
    game.hp = 5;
    game.ore = 599;
    assert.equal(game.oilUnlocked, false);
    assert.ok(game.researchOptions.includes('base'));
    assert.equal(game.researchOptions.includes('oilUnlock'), false);
    assert.equal(game.buy('barracks'), '需要基地 Lv.2');
    screen.tab = 'research';
    screen.purchase('base');
    assert.equal(layouts, 2);
    assert.equal(game.levels.base, 2);
    assert.equal(game.ore, 499);
    assert.equal(game.oilUnlocked, false);
    for (const key of ['oilUnlock', 'barracks']) assert.ok(game.researchOptions.includes(key));
    for (const key of ['waveOre', 'waveOil', 'damage', 'rate', 'infantryTech', 'tankCamp']) {
        assert.equal(game.researchOptions.includes(key), false);
    }
    assert.equal(game.buy('waveOre'), '需要基地 Lv.3');
    const earlyOil = battle({ base: 2 });
    assert.equal(earlyOil.oilUnlocked, true);
    assert.equal(earlyOil.researchOptions.includes('waveOil'), false);
    assert.equal(earlyOil.buy('waveOil'), '需要基地 Lv.3');
    assert.equal(game.buy('infantryTech'), '需要解锁陆战营');
    assert.equal(game.wave, 3);
    assert.equal(game.hp, 5);
    assert.equal(outpost.blueprints, 0);

    assert.equal(game.blockage('base'), '矿物不足');
    screen.purchase('base');
    assert.equal(game.levels.base, 2);
    assert.equal(game.ore, 499);
    game.ore = 500;
    screen.purchase('base');
    assert.equal(game.levels.base, 3);
    assert.equal(game.ore, 0);

    assert.ok(game.researchOptions.includes('tankCamp'));
    assert.ok(game.researchOptions.includes('waveOre'));
    assert.equal(game.researchOptions.includes('waveOil'), false);
    assert.equal(game.gate('waveOil'), '需要解锁石油');
    assert.equal(game.researchOptions.includes('airCamp'), false);
    assert.equal(game.buy('airCamp'), '需要基地 Lv.4');
    game.ore = 1000;
    screen.purchase('base');
    assert.equal(game.levels.base, 4);
    assert.equal(game.ore, 0);
    assert.equal(game.researchOptions.includes('base'), false);
    assert.ok(game.researchOptions.includes('airCamp'));

    game.ore = 535;
    game.oil = 17;
    assert.ok(screen.purchase('oilUnlock'));
    assert.equal(game.oilUnlocked, true);
    assert.equal(game.oil, 117);
    assert.equal(game.ore, 435);
    assert.equal(screen.purchase('oilUnlock'), false);
    assert.equal(game.oil, 117);
    assert.equal(game.ore, 435);
    assert.ok(game.researchOptions.includes('waveOil'));
    assert.equal(game.gate('driller'), '');
    for (const [camp, unit, ...research] of [
        ['barracks', 'heavy', 'damage', 'rate', 'infantryTech'],
        ['tankCamp', 'tank', 'tankDamage', 'tankRate', 'tankTech'],
        ['airCamp', 'fighter2', 'airDamage', 'airRate', 'airTech'],
    ]) {
        assert.equal(game.unitOptions.includes(unit), false);
        screen.purchase(camp);
        assert.equal(game.researchOptions.includes(camp), false);
        assert.ok(game.unitOptions.includes(unit));
        for (const key of research) assert.ok(game.researchOptions.includes(key));
    }
    assert.equal(game.ore, 0);
    game.ore = 100;
    screen.purchase('armor');
    assert.equal(game.levels.armor, 1);
    assert.equal(game.ore, 90);
    assert.equal(outpost.profile.levels.base, 1);
    const reloaded = new Outpost();
    reloaded.loadProfile();
    assert.equal(reloaded.profile.levels.base, 1);
    assert.equal(reloaded.blueprints, 0);

    outpost.startBattle();
    assert.equal(outpost.battle.model.levels.base, 1);
    assert.equal(outpost.battle.model.oilUnlocked, false);
    assert.equal(outpost.battle.model.barracksUnlocked, false);
    outpost.battle.withdrawn = true;
    outpost.battle.purchase('base');
    assert.equal(outpost.battle.model.levels.base, 1);

    outpost.blueprints = 30;
    outpost.upgradeBuilding('base');
    assert.equal(outpost.blueprints, 0);
    outpost.startBattle();
    assert.equal(outpost.battle.model.levels.base, 2);
    assert.equal(outpost.battle.model.battleBaseUpgradeCost, 500);
    assert.equal(outpost.battle.model.oilUnlocked, true);
    assert.equal(battle({ base: 4 }).gate('base'), '已达到战斗升级上限');
});

test('Player identity keeps avatars, ignores old frame settings, and validates nickname code points', () => {
    assert.deepEqual(restoreIdentity({ nickname: '  ', avatar: 'old-unit', frame: 'old-frame' }),
        { nickname: '哨站守卫', avatar: 'rifle' });
    assert.deepEqual(restoreIdentity({ nickname: '  哨站新兵  ', avatar: 'tank', frame: 'crystal' }),
        { nickname: '哨站新兵', avatar: 'tank' });
    assert.deepEqual([0, 9, 10, 26].map(playerProgress), [
        { level: 1, experience: 0 }, { level: 1, experience: 90 }, { level: 2, experience: 0 }, { level: 3, experience: 60 },
    ]);
    for (const name of ['   ', '甲', '一二三四五六七八九']) assert.equal(planNicknameChange(name, '旧名', 100).error, '昵称请输入 2–8 个字');
    assert.deepEqual(planNicknameChange(' 旧名 ', '旧名', 0), { nickname: '旧名', cost: 0 });
    assert.equal(planNicknameChange('新名', '旧名', 99).error, '钻石不足');
    assert.deepEqual(planNicknameChange(' 🛡甲 ', '旧名', 100), { nickname: '🛡甲', cost: 100 });
    assert.deepEqual(planNicknameChange('一二三四五六七八', '旧名', 100), { nickname: '一二三四五六七八', cost: 100 });
});

test('Nickname, avatar, and cumulative waves persist with one charge and no changes on storage failure', () => {
    const storage = profileStorage();
    let failSave = false;
    const { Outpost } = gameLoader({
        _decorator: { ccclass: () => type => type, property: () => () => {} },
        Color: class { fromHEX() { return this; } },
        Component: class {},
        sys: { localStorage: {
            getItem: key => storage.get(key),
            setItem: (key, value) => {
                if (failSave) throw Error('Storage unavailable');
                storage.set(key, value);
            },
        } },
    })('./Outpost');
    const outpost = new Outpost();
    const seed = outpost.shop.diamonds;
    outpost.bestClearedWave = 12;
    outpost.saveProfile();
    const migrated = new Outpost();
    migrated.loadProfile();
    assert.equal(migrated.clearedWaves, 12);
    migrated.recordBattleProgress({ clearedWaves: 4, kills: 10 });
    migrated.recordBattleProgress({ clearedWaves: 4, kills: 10 });
    assert.equal(migrated.clearedWaves, 16);
    assert.equal(migrated.bestClearedWave, 12);

    failSave = true;
    assert.equal(migrated.renamePlayer('新哨兵'), '保存失败，请重试');
    assert.equal(migrated.shop.diamonds, seed);
    assert.equal(migrated.identity.nickname, '哨站守卫');
    assert.equal(migrated.savePlayerAvatar('heavy'), false);
    assert.equal(migrated.identity.avatar, 'rifle');
    failSave = false;
    assert.equal(migrated.renamePlayer(' 新哨兵 '), '');
    assert.equal(migrated.renamePlayer('新哨兵'), '');
    assert.equal(migrated.shop.diamonds, seed - 100);

    assert.equal(migrated.savePlayerAvatar('heavy'), true);
    assert.equal(migrated.identity.avatar, 'heavy');
    const restored = new Outpost();
    restored.loadProfile();
    assert.deepEqual(restored.identity, { nickname: '新哨兵', avatar: 'heavy' });
    assert.equal(restored.shop.diamonds, seed - 100);
    assert.equal(restored.clearedWaves, 16);
});

test('Every forecast matches the actual roster, with or without air and enemy-count events', () => {
    assert.equal(finalWave, 1000);
    const encounters = new Set();
    for (let wave = 1; wave <= finalWave; wave++) {
        for (const aa of [true, false]) for (const extra of [true, false]) {
            const plan = planWave(wave, aa, extra);
            encounters.add(plan.formation);
            let commander = 0, air = 0;
            assert.ok(plan.count >= 20 && plan.pack >= 1 && plan.pack < plan.count);
            if (wave <= 10) assert.equal(plan.count, extra ? 22 : 20);
            for (let i = 0; i < plan.count; i++) {
                const creep = enemyAt(plan, i);
                if (creep.boss) {
                    commander++;
                    assert.equal(i, plan.pack);
                    assert.equal(creep.boss, plan.boss);
                    assert.ok(bosses[creep.boss] && !creep.airborne);
                    const normal = enemyAt(plan, 0);
                    assert.ok(creep.hp >= 30 * normal.hp);
                    assert.ok(creep.damage >= 8 * normal.damage);
                }
                if (creep.airborne) {
                    assert.ok(aa && wave > 30);
                    air++;
                }
                if (wave <= 10) {
                    assert.ok(creep.hp >= 5 && creep.hp <= 12);
                    assert.equal(creep.damage, 1);
                }
                assert.ok(creep.hp > 0 && creep.damage > 0 && creep.speed > 0);
            }
            assert.equal(!!air, plan.hasFlyers, 'Air report on wave ' + wave);
            assert.equal(commander, Number(wave >= 20 && wave % 10 === 0));
        }
    }
    assert.equal(encounters.size, 6);
});

test('Opening monsters attack the base once per second and the base never attacks back', () => {
    const game = battle();
    game.wave = 1;
    assert.equal(game.squad.length, 0);
    assert.equal(game.repair, 0);
    game.enemies = [target({ x: 30, hp: 5, maxHp: 5 })];
    simulate(game, 59 / 60);
    assert.equal(game.hp, 10);
    simulate(game, 1 / 60);
    assert.equal(game.hp, 9);
    simulate(game, 1);
    near(game.damageTaken, 2);
    assert.equal(game.hp, 8);
    assert.equal(game.enemies[0].hp, 5);
    assert.deepEqual(game.combat.breakdown, []);
});

test('A damaged base stays damaged until research adds health and starts gradual repair', () => {
    const game = battle();
    game.attackBase(target({ wave: 1, damage: 2 }), 1);
    simulate(game, 1);
    assert.equal(game.hp, 8);
    const before = game.ore;
    assert.equal(game.buy('armor'), '');
    assert.deepEqual([game.hp, game.maxHp, game.repair], [10, 12, 0]);
    assert.equal(game.buy('repair'), '');
    near(before - game.ore, 20);
    assert.equal(game.repair, 0.2);
    assert.equal(game.hp, 10);
    simulate(game, 2);
    near(game.hp, 10.4);
});

test('The first three boss rounds rotate traits and retain their contact damage', () => {
    for (const [wave, boss, hp, damage] of [
        [20, 'bulwark', 990, 14], [30, 'reaper', 1900, 22.5], [40, 'brood', 8400, 26],
    ]) {
        const plan = planWave(wave, false, false);
        const enemy = enemyAt(plan, plan.pack);
        assert.deepEqual([enemy.boss, enemy.hp, enemy.damage], [boss, hp, damage]);
        const game = battle({ armor: 30 });
        game.wave = wave;
        game.attackBase({ ...enemy, wave }, 1);
        near(game.maxHp - game.hp, damage);
    }
});

test('Boss checkpoints stop at 200 without amplifying adjacent rosters or later waves', () => {
    const stats = wave => {
        const plan = planWave(wave, true, false);
        const boss = enemyAt(plan, plan.pack);
        return { normal: enemyAt(plan, 0).hp, hp: boss.hp / bosses[boss.boss].health };
    };
    for (const [wave, normal, base, peak] of [
        [100, 3500, 640_000, 1.6], [120, 12500, 15_000_000, 2], [140, 36000, 110_000_000, 2],
        [160, 85000, 460_000_000, 2.1], [180, 150000, 820_000_000, 2], [200, 215000, 1_400_000_000, 10],
    ]) {
        assert.equal(stats(wave).normal, normal);
        near(stats(wave).hp, base * peak);
    }
    assert(stats(190).hp < stats(200).hp / 2);
    assert(stats(210).hp < stats(200).hp / 2);
    for (let wave = 210; wave <= finalWave; wave += 10) {
        assert(stats(wave).hp < stats(200).hp);
    }
});

test('Fresh rifle squads retain completed-round rewards after defeat', () => {
    const game = battle();
    assert.deepEqual(game.unitOptions, ['rifle']);
    assert.deepEqual([game.ore, game.oil], [100, 0]);
    let lastPurchaseWave = -1;
    while (!game.finished && game.clearedWaves < 30 && game.time < 1500) {
        assert(!game.forecast.hasFlyers);
        if (game.objective.ready) game.claimObjective();
        if (game.clearedWaves !== lastPurchaseWave) {
            lastPurchaseWave = game.clearedWaves;
            while (game.levels.rifle < 12) {
                if (game.buy(game.population === game.capacity ? 'capacity' : 'rifle')) break;
            }
            if (game.levels.rifle === 12) {
                for (const [key, level] of [['armor', 10], ['repair', 5]]) {
                    while (game.levels[key] < level && !game.blockage(key)) assert.equal(game.buy(key), '');
                }
            }
        }
        simulate(game, 0.25);
    }
    assert.equal(game.lost, true);
    assert.equal(game.clearedWaves, 16);
    assert.equal(game.bossesDefeated, 0);
    assert.deepEqual(game.settlement, { gold: 160, blueprints: 2 });
    const fresh = battle();
    assert.equal(fresh.wave, 0);
    assert.equal(fresh.squad.length, 0);
    assert.equal(fresh.kills + fresh.bossesDefeated + fresh.damageTaken, 0);
    assert.deepEqual(fresh.combat.breakdown, []);
    assert.deepEqual(fresh.unitOptions, ['rifle']);
});

test('Fresh accounts start without test grants and optionally claim two battle supplies in order', () => {
    const { Outpost } = collectionLoader()('./Outpost');
    const home = new Outpost();
    home.loadProfile();
    assert.deepEqual([home.profile.ore, home.blueprints, home.shop.diamonds], [500, 0, 100]);
    assert.deepEqual([home.accessories.tickets, home.archives.tokens], [0, 0]);
    assert.ok(accessoryKeys.every(key => !home.accessories.level(key)));
    const game = battle();
    assert.equal(game.adReward.amount, 500);
    assert.equal(game.claimAdReward().kind, 'ore');
    assert.equal(game.ore, 600);
    assert.equal(game.adReward, undefined);
    assert.equal(game.buy('rifle'), '');
    assert.equal(game.adReward, undefined);
    assert.equal(game.buy('miner'), '');
    assert.equal(game.population, 2);
    simulate(game, openingSeconds + waveSeconds);
    assert.equal(game.adReward, undefined);
    assert.equal(game.population, game.capacity);
    assert.deepEqual([game.settlement.gold, game.settlement.blueprints], [10, 0]);
    game.wave = 9;
    assert.equal(game.adReward, undefined);
    game.startWave();
    const capacity = game.capacity;
    assert.equal(game.claimAdReward().kind, 'capacity');
    assert.equal(game.capacity, capacity + 3);
    assert.equal(game.claimAdReward(), undefined);
});

test('Wave 25 supplies last ten real seconds independently of fixed rewards', () => {
    const game = battle({ armor: 10000 });
    game.wave = 24;
    assert.equal(game.timedAdReward, undefined);
    game.startWave();
    assert.equal(game.timedAdReward.amount, 2000);
    assert.equal(game.adReward.amount, 500);
    game.advance(2, 270, 248, 248, false, 5);
    near(game.supplySeconds, 8);
    const restored = battle();
    restored.restore(game.serialize());
    near(restored.supplySeconds, 8);
    const before = restored.ore;
    assert.equal(restored.claimAdReward(true).amount, 2000);
    assert.equal(restored.claimAdReward(true), undefined);
    assert.equal(restored.ore, before + 2000);
    assert.equal(restored.adReward.amount, 500);
    game.claimAdReward();
    assert.equal(game.adReward, undefined);
    assert.equal(game.timedAdReward.amount, 2000);
    simulate(game, 8);
    assert.equal(game.claimAdReward(true), undefined);
});

test('The first armor camp level reveals the anti-air vehicle in both recruitment lists', () => {
    const profile = new Defense(() => 0);
    assert.equal(profile.oilUnlocked, false);
    assert(!profile.unitOptions.includes('tank'));
    profile.levels.tankCamp = 1;
    assert(profile.unitOptions.includes('tank'));
    assert(profile.unlockedUnits.includes('tank'));
    assert.equal(profile.unitUnlockReason('tank'), '');
    profile.ore = 100;
    assert.equal(profile.upgradeUnit('tank'), '');
    assert.equal(profile.ore, 0);

    const game = battle({ base: 3 });
    game.ore = 1000;
    assert(!game.unitOptions.includes('tank'));
    assert.equal(game.buy('tankCamp'), '');
    assert(game.unitOptions.includes('tank'));
    assert.equal(game.gate('tank'), '');
    assert.equal(game.buy('capacity'), '');
    game.oil = 0;
    assert.equal(game.blockage('tank'), '石油不足');
});

test('All troop upgrades use camp and research requirements without an oil unlock', () => {
    const profile = new Defense();
    Object.assign(profile.levels, { barracks: 1, tankCamp: 1, airCamp: 1, damage: 3 });
    assert.equal(profile.oilUnlocked, false);
    assert.equal(profile.infantryDamage, 115);
    assert.equal(profile.unitUnlockReason('heavy'), '陆战攻击力需达到120%解锁');
    assert.equal(profile.unitUnlockReason('elite'), '陆战营需达到2级解锁');
    profile.levels.damage = 4;
    assert.equal(profile.infantryDamage, 120);
    assert.equal(profile.unitUnlockReason('heavy'), '');
    Object.assign(profile.levels, { barracks: 2, tankCamp: 2, airCamp: 2, tankDamage: 10, airDamage: 10 });
    const units = Object.keys(upgrades).filter(isSoldierKind);
    assert.deepEqual(profile.unlockedUnits, units);
    profile.ore = units.length * 100;
    for (const key of units) {
        assert.doesNotMatch(profile.description(key), /解锁石油/);
        assert.equal(profile.upgradeUnit(key), '', key);
        assert.equal(profile.unitUpgrades[key], 1);
    }
    assert.equal(profile.ore, 0);
    assert.equal(profile.oilUnlocked, false);
});

test('Battle recruits can spend stored oil before oil production is unlocked', () => {
    const game = battle({ barracks: 2, tankCamp: 2, airCamp: 2, damage: 10, tankDamage: 10, airDamage: 10 });
    game.levels.capacity = 8;
    assert.equal(game.oilUnlocked, false);
    assert.equal(game.gate('driller'), '需要解锁石油');
    assert.equal(game.gate('waveOil'), '需要基地 Lv.3');
    assert.deepEqual(game.unlockedUnits, game.unitOptions);
    for (const key of game.unitOptions) {
        const { ore, oil } = game.cost(key);
        game.ore = ore;
        game.oil = 0;
        if (oil) {
            assert.equal(game.buy(key), '石油不足', key);
            assert.equal(game.ore, ore);
            game.oil = oil;
        }
        assert.equal(game.buy(key), '', key);
        assert.deepEqual([game.ore, game.oil], [0, 0]);
    }
    assert.equal(game.oilUnlocked, false);
});

test('Combat research accumulates attack and speed bonuses at their respective tier rates', () => {
    const profile = new Defense();
    for (const [level, attack, speed, nextAttack, nextSpeed] of [
        [0, 100, 100, 5, 5], [9, 145, 145, 5, 5], [10, 150, 150, 6, 5.5],
        [11, 156, 155.5, 6, 5.5], [20, 210, 205, 7, 6], [21, 217, 211, 7, 6],
    ]) {
        for (const [attackKey, speedKey, attackStat, speedStat] of [
            ['damage', 'rate', 'infantryDamage', 'infantrySpeed'],
            ['tankDamage', 'tankRate', 'tankDamage', 'tankSpeed'],
            ['airDamage', 'airRate', 'airDamage', 'airSpeed'],
        ]) {
            profile.levels[attackKey] = profile.levels[speedKey] = level;
            assert.equal(profile[attackStat], attack);
            assert.equal(profile[speedStat], speed);
            profile.levels[attackKey]++;
            profile.levels[speedKey]++;
            assert.equal(profile[attackStat] - attack, nextAttack);
            assert.equal(profile[speedStat] - speed, nextSpeed);
        }
    }
    const model = battle({ base: 3, barracks: 3, damage: 10 });
    assert.equal(model.infantryDamage, 170);
    model.ore = 1000;
    assert.equal(model.buy('damage'), '');
    assert.equal(model.infantryDamage, 176);
});

test('Home and battle research rows show only the current attack or speed percentage', () => {
    const { UpgradeList } = collectionLoader()('./UpgradeList');
    const profile = new Defense();
    Object.assign(profile.levels, { base: 4, barracks: 1, tankCamp: 1, airCamp: 1 });
    const element = () => ({ node: { position: { x: 0, y: 0 }, setPosition() {} } });
    for (const model of [profile, battle(profile.levels)]) {
        const list = { model, permanent: model === profile, stylePrice() {} };
        for (const key of ['damage', 'rate', 'tankDamage', 'tankRate', 'airDamage', 'airRate']) {
            const row = { key, title: element(), value: {}, face: element(), price: element(),
                oilPrice: element(), ore: element(), oil: element() };
            UpgradeList.prototype.refreshResearch.call(list, row);
            assert.equal(row.value.string, '100%');
            model.levels[key] = 11;
            UpgradeList.prototype.refreshResearch.call(list, row);
            assert.equal(row.value.string, key.toLowerCase().endsWith('rate') ? '155.5%' : '156%');
        }
    }
});

test('Home upgrade buttons show the exact gold cost across adjacent four- and five-digit prices', () => {
    const { UpgradeList } = collectionLoader()('./UpgradeList');
    const model = new Defense(() => 0);
    Object.assign(model.levels, { base: 4, barracks: 4, infantryTraining: 1, infantryMastery: 1 });
    const element = () => ({ node: { position: { x: 0, y: 0 }, setPosition() {} } });
    const unit = { key: 'rifle', count: {}, stats: {}, price: element(), coin: element(), face: element() };
    const research = { key: 'rate', title: element(), value: {}, face: element(), price: element(),
        oilPrice: element(), ore: element(), oil: element() };
    const list = Object.assign(Object.create(UpgradeList.prototype), {
        permanent: true, model, unitRows: [unit], researchRows: [research], recruitRows: [], stylePrice() {},
    });
    model.ore = 50_000;
    model.levels.rate = 149;
    model.unitUpgrades.rifle = 29;
    for (const [rate, rifle] of [[12245, 1001], [12410, 1040]]) {
        list.refresh();
        assert.equal(research.price.string, String(rate));
        assert.equal(unit.price.string, String(rifle));
        const before = model.ore;
        assert.equal(model.buy('rate'), '');
        assert.equal(model.upgradeUnit('rifle'), '');
        assert.equal(model.ore, before - rate - rifle);
    }
});

test('Gold and battle prices use their own levels and bulk purchases sum the current prices', () => {
    const profile = new Defense();
    Object.assign(profile.levels, { base: 4, barracks: 1, tankCamp: 1, airCamp: 1, damage: 9, airDamage: 9 });
    const game = battle(profile.levels);
    for (const [model, key, prices] of [
        [profile, 'damage', [172, 180, 189]],
        [profile, 'rate', [150, 162, 174]],
        [profile, 'airDamage', [258, 270, 284]],
        [game, 'damage', [15, 22, 29]],
    ]) {
        model.ore = model.oil = 10000;
        for (const price of prices) {
            assert.equal(model.cost(key).ore, price);
            assert.equal(model.buy(key), '');
        }
    }
    game.levels.airDamage += 9;
    assert.deepEqual(game.cost('airDamage'), { ore: 600, oil: 600 });
    const bulk = game.cost('airDamage', 10);
    const total = { ore: 0, oil: 0 };
    for (let i = 0; i < 10; i++) {
        const price = game.cost('airDamage');
        total.ore += price.ore;
        total.oil += price.oil;
        assert.equal(game.buy('airDamage'), '');
    }
    assert.deepEqual(bulk, total);
});

test('Repeatable research prices in battle use ten increases per tier and round down at each transition', () => {
    for (const [key, ore, oil, steps] of [
        ['armor', 10, 0, [8, 9, 11, 16, 27, 51, 107, 246]],
        ['repair', 10, 0, [8, 9, 11, 16, 27, 51, 107, 246]],
        ['waveOre', 10, 0, [10, 12, 15, 22, 37, 70, 147, 338]],
        ['waveOil', 0, 10, [10, 12, 15, 22, 37, 70, 147, 338]],
        ['damage', 15, 0, [7, 8, 10, 15, 25, 47, 98, 225]],
        ['rate', 30, 0, [8, 9, 11, 16, 27, 51, 107, 246]],
        ['tankDamage', 0, 70, [36, 43, 55, 82, 139, 264, 554, 1274]],
        ['tankRate', 0, 120, [38, 45, 58, 87, 147, 279, 585, 1345]],
        ['airDamage', 150, 150, [50, 60, 78, 117, 198, 376, 789, 1814]],
        ['airRate', 200, 200, [53, 63, 81, 121, 205, 389, 816, 1876]],
    ]) {
        const game = battle({ base: 4, barracks: 1, tankCamp: 1, airCamp: 1, [key]: 17 });
        game.ore = game.oil = 1_000_000;
        const price = { ore, oil };
        assert.deepEqual(game.cost(key), price);
        for (const step of steps) {
            for (let i = 0; i < 10; i++) {
                const beforeOre = game.ore, beforeOil = game.oil;
                assert.equal(game.buy(key), '');
                assert.equal(beforeOre - game.ore, price.ore);
                assert.equal(beforeOil - game.oil, price.oil);
                if (ore) price.ore += step;
                if (oil) price.oil += step;
                assert.deepEqual(game.cost(key), price, key + ' at local level ' + (game.levels[key] - 17));
            }
        }
    }
});

test('Battle infantry attack starts at 15 ore and changes its price step after every ten increases', () => {
    const prices = [
        15, 22, 29, 36, 43, 50, 57, 64, 71, 78, 85,
        93, 101, 109, 117, 125, 133, 141, 149, 157, 165,
        175, 185, 195, 205, 215, 225, 235, 245, 255, 265,
        280, 295, 310, 325, 340, 355, 370, 385, 400, 415,
        440, 465, 490, 515, 540, 565, 590, 615, 640, 665,
        712, 759,
    ];
    const game = battle({ barracks: 1, damage: 17 });
    game.ore = 14511;
    for (const [index, ore] of prices.entries()) {
        assert.deepEqual(game.cost('damage'), { ore, oil: 0 }, 'purchase ' + (index + 1));
        const before = game.ore;
        assert.equal(game.buy('damage'), '');
        assert.equal(game.ore, before - ore);
    }
    assert.equal(game.ore, 0);
    assert.equal(game.buy('damage'), '矿物不足');
    assert.equal(game.levels.damage, 17 + prices.length);
    game.levels.damage = 17 + 60;
    assert.equal(game.cost('damage').ore, 1135);
    assert.equal(game.cost('damage', 10).ore, 15760);
    game.ore = 1135;
    assert.equal(game.buy('damage'), '');
    assert.equal(game.cost('damage').ore, 1233);
});

test('Anti-air research changes the next roster and leaves the current roster fixed', () => {
    const game = battle({ base: 2, barracks: 1, damage: 3 });
    game.wave = 35;
    const preceding = game.forecast;
    assert(!preceding.hasFlyers);
    assert.equal(game.gate('heavy'), '陆战攻击力需达到120%解锁');
    assert.equal(game.buy('damage'), '');
    assert.equal(game.infantryDamage, 120);
    assert.equal(game.gate('heavy'), '');
    assert.equal(game.forecast, preceding);
    game.roundRemaining = 1 / 60;
    simulate(game, 1 / 60);
    assert.equal(game.wave, 36);
    assert.equal(game.forecast.formation, 'air');
    assert.ok(game.needsAirDefense);
    game.ore = 295;
    game.oil = 60;
    assert.equal(game.buy('capacity'), '');
    assert.equal(game.buy('heavy'), '');
    assert(!game.needsAirDefense);
    const plan = game.forecast;
    simulate(game, 1 / 60);
    assert.equal(game.forecast, plan);
    assert.equal(game.enemies.length + game.remaining, plan.count);
    const late = battle({ base: 2, barracks: 1, damage: 3 });
    late.wave = 35;
    late.roundRemaining = 1 / 60;
    simulate(late, 1 / 60);
    late.buy('damage');
    assert(!late.forecast.hasFlyers);
    assert(!battle({ barracks: 1, damage: 5, rate: 5 }).canFieldAntiAir);
    assert(!battle({ base: 2, barracks: 1, damage: 3 }).canFieldAntiAir);
    assert(battle({ base: 2, barracks: 1, damage: 4 }).canFieldAntiAir);
    assert(!battle({ tankCamp: 1 }).canFieldAntiAir);
    const storedOil = battle({ tankCamp: 1, oilRefinery: 1 });
    assert(storedOil.canFieldAntiAir);
    storedOil.levels.capacity = 1;
    assert.equal(storedOil.buy('tank'), '');
    assert(storedOil.canFieldAntiAir);
    assert(battle({ base: 2, tankCamp: 1 }).canFieldAntiAir);
    assert(!battle({ base: 4, airCamp: 1 }).canFieldAntiAir);
    assert(battle({ base: 4, airCamp: 1, airDamage: 10 }).canFieldAntiAir);
    assert(battle({ base: 4, airCamp: 2 }).canFieldAntiAir);
});

test('Retired units cannot be recruited or selected as avatars, old saves retain the active roster', () => {
    const game = battle({ base: 5, barracks: 5, tankCamp: 5, airCamp: 5 });
    assert.equal(game.buy('rifle'), '');
    const state = JSON.parse(game.serialize());
    state.ore = 1234;
    state.freePurchases = ['flamer', 'heavy', 'fighter'];
    for (const kind of ['flamer', 'fighter']) {
        assert(!isSoldierKind(kind));
        assert(!game.unitOptions.includes(kind));
        assert.equal(restoreIdentity({ avatar: kind }).avatar, 'rifle');
        state.levels[kind] = 1;
        state.squad.push({ ...state.squad[0], kind });
    }
    const restored = new Defense();
    restored.restore(JSON.stringify(state));
    assert.equal(restored.ore, 1234);
    assert.equal(restored.population, 1);
    assert.deepEqual(restored.unitOptions, ['rifle', 'heavy', 'elite', 'tank', 'tank2', 'tank3', 'fighter2', 'carrier']);
    assert.deepEqual(JSON.parse(restored.serialize()).freePurchases, ['heavy']);
});

test('Heavy aircraft and carriers require six and eight free population respectively', () => {
    for (const [key, cost] of [['fighter2', 6], ['carrier', 8]]) {
        const game = battle({ base: 4, airCamp: 2, airDamage: 10 });
        game.ore = game.oil = 10000;
        game.levels.capacity = 1;
        assert.equal(game.buy('rifle'), '');
        if (key === 'fighter2') {
            assert.equal(game.buy('miner'), '');
            assert.equal(game.buy('rifle'), '');
        }
        assert.match(game.buy(key), /人口/);
        assert.equal(game.buy('capacity'), '');
        const before = game.population;
        assert.equal(game.buy(key), '');
        assert.equal(game.population - before, cost);
    }
});

test('The first event waits for wave 10 to clear, then counts down for three seconds before wave 11', () => {
    // This roll selects extra enemies, making a premature event visible in the roster.
    const game = new Defense(() => 0.6, () => 1);
    game.applyPermanentUpgrades(new Defense(() => 0));
    assert.equal(game.hasRolledEvent, false);
    assert.equal(game.eventKind, 'none');
    assert.equal(game.forecast.count, 20);
    simulate(game, openingSeconds);
    for (let wave = 1; wave < 10; wave++) {
        assert.equal(game.wave, wave);
        assert.equal(game.eventKind, 'none');
        assert.equal(game.eventCountdown, 0);
        assert.equal(game.forecast.count, 20);
        game.remaining = 0;
        game.roundRemaining = 1 / 60;
        simulate(game, 1 / 60);
    }
    simulate(game, 1 / 60);
    const previous = game.forecast;
    const survivor = game.enemies[0];
    assert.equal(game.waveSize, 20);
    game.remaining = 0;
    game.roundRemaining = 1 / 60;
    simulate(game, 1 / 60);
    assert.equal(game.wave, 10);
    assert.equal(game.roundRemaining, 0);
    assert.equal(game.clearedWaves, 9);
    assert.equal(game.eventCountdown, 0);
    assert.equal(game.hasRolledEvent, false);
    assert.equal(game.eventKind, 'none');
    assert.equal(previous.count, 20);
    assert.equal(survivor.wave, 10);
    assert.ok(game.enemies.includes(survivor));
    const clearing = new Defense(() => 0);
    const previousSave = JSON.parse(game.serialize());
    previousSave.waveEvent = 'enemyCount'; // Older builds rolled an event at battle start.
    clearing.restore(JSON.stringify(previousSave));
    assert.equal(clearing.eventKind, 'none');
    simulate(clearing, 1 / 60);
    assert.equal(clearing.wave, 10);
    assert.equal(clearing.roundRemaining, 0);
    assert.equal(clearing.clearedWaves, 9);
    for (const enemy of game.enemies) enemy.hp = 0;
    simulate(game, 1 / 60);
    assert.equal(game.wave, 10);
    assert.equal(game.clearedWaves, 10);
    near(game.eventRemaining, eventEnterSeconds + 3 + eventExitSeconds);
    assert.equal(game.eventCountdown, 3);
    assert.equal(game.hasRolledEvent, true);
    assert.equal(game.eventKind, 'enemyCount');
    simulate(game, 1); // The panel must finish opening before its three-second countdown.
    near(game.eventCountdown, 2 + eventEnterSeconds);
    const restored = new Defense(() => 0);
    restored.restore(game.serialize());
    near(restored.eventRemaining, game.eventRemaining);
    near(restored.eventCountdown, game.eventCountdown);
    assert.equal(restored.eventKind, 'enemyCount');
    const legacySave = JSON.parse(game.serialize());
    delete legacySave.eventRemaining;
    const legacy = new Defense(() => 0);
    legacy.restore(JSON.stringify(legacySave));
    near(legacy.eventCountdown, game.eventCountdown);
    near(legacy.eventRemaining, game.eventRemaining);

    simulate(restored, 2.5); // The countdown has finished and the panel is fading out.
    assert.equal(restored.wave, 10);
    assert.equal(restored.eventCountdown, 0);
    assert.ok(restored.eventRemaining > 0 && restored.eventRemaining < eventExitSeconds);
    assert.equal(restored.enemies.length, 0);
    const returning = new Defense(() => 0);
    returning.restore(restored.serialize());
    near(returning.eventRemaining, restored.eventRemaining);
    returning.advance(returning.eventRemaining + 1 / 60, 270, 248, 248, true);
    assert.equal(returning.eventRemaining, 0);
    assert.equal(returning.wave, 10);
    assert.equal(returning.enemies.length, 0);
    simulate(returning, 1 / 60);
    assert.equal(returning.forecast.wave, 11);
    assert.equal(returning.forecast.count, 22);
});

test('Event fades and countdown use real time while combat keeps running at the selected speed', () => {
    for (const speed of [1, 3]) {
        const game = battle({ base: 3, armor: 10, repair: 1, waveOre: 1, waveOil: 1 });
        assert.equal(game.buy('rifle'), '');
        game.wave = 10;
        game.roundRemaining = 1 / 60;
        game.hp = 2;
        game.enemies = [target({ hp: 0 })];
        const rifle = game.squad[0];
        Object.assign(rifle, { x: 220, y: 0, cooldown: 30 });
        game.advance(1, 270, 248, 248, true, speed);
        near(game.eventRemaining, eventTransitionSeconds);
        assert.ok(game.effects.some(effect => effect.type === 'burst'));
        const { ore, oil, hp, time, settlement } = game;
        const { x, cooldown } = rifle;
        // Sample fade-in, countdown and fade-out. No second wave payout or early spawn.
        let elapsed = 0;
        for (const duration of [0.25, 1.5, 1.75]) {
            game.advance(duration, 270, 248, 248, true, speed);
            elapsed += duration;
            const simulated = elapsed * speed;
            near(game.eventRemaining, eventTransitionSeconds - elapsed);
            near(game.eventCountdown, Math.max(0, Math.min(3, 3 + eventEnterSeconds - elapsed)));
            near(game.time - time, simulated);
            near(game.ore - ore, game.oreRate * simulated);
            near(game.oil - oil, game.oilRate * simulated);
            near(game.hp - hp, game.repair * simulated);
            near(cooldown - rifle.cooldown, simulated);
            assert.ok(rifle.x < x);
            assert.deepEqual(game.settlement, settlement);
            assert.equal(game.wave, 10);
            assert.equal(game.enemies.length, 0);
        }
        assert.equal(game.effects.length, 0);
        game.advance(1, 270, 248, 248, true, speed);
        assert.equal(game.eventRemaining, 0);
        assert.equal(game.wave, 10);
        near(game.time - time, Math.ceil(eventTransitionSeconds * 60 * speed) / 60);
        game.advance(1 / 60, 270, 248, 248, false, speed);
        assert.equal(game.wave, 11);
    }
});

test('Ordinary rounds last 20 seconds, survive reload, and advance with enemy survivors', () => {
    const game = battle({ armor: 1000 });
    assert.deepEqual(game.squad, []);
    assert.equal(game.population, 0);
    assert.equal(game.cost('rifle').ore, 25);
    simulate(game, openingSeconds - 1 / 60);
    assert.equal(game.wave, 0);
    assert.equal(game.enemies.length, 0);
    assert.equal(game.clearedWaves, 0);
    simulate(game, 1 / 60);
    assert.equal(game.wave, 1);
    assert.equal(game.roundRemaining, waveSeconds);
    simulate(game, waveSeconds - 0.5);
    assert.equal(game.wave, 1);
    assert.equal(game.clearedWaves, 0);
    near(game.roundRemaining, 0.5);
    const restored = new Defense(() => 0);
    restored.restore(game.serialize());
    near(restored.roundRemaining, 0.5);
    const firstRoster = restored.forecast.count;
    simulate(restored, 0.5);
    assert.equal(restored.wave, 2);
    assert.equal(restored.clearedWaves, 1);
    assert.equal(restored.roundRemaining, 20);
    assert.equal(restored.enemies.filter(enemy => enemy.wave === 1).length, firstRoster);

    const empty = battle();
    empty.wave = 2;
    empty.roundRemaining = waveSeconds;
    simulate(empty, 10);
    assert.equal(empty.wave, 2);
    assert.equal(empty.clearedWaves, 1);
    simulate(empty, 10);
    assert.equal(empty.wave, 3);
    assert.equal(empty.clearedWaves, 2);
});

test('Shell armor only reduces damage above 50%, and overkill never inflates statistics', () => {
    const game = battle();
    const boss = target({ boss: 'bulwark', kind: 'brute' });
    game.combat.hurt('rifle', boss, 40);
    near(boss.hp, 74);
    game.combat.hurt('rifle', boss, 50);
    near(boss.hp, 24 / 0.65);
    game.combat.hurt('tank3', boss, 999);
    game.combat.hurt('rifle', boss, 999);
    const rows = game.combat.breakdown;
    assert.equal(rows[0].kind, 'rifle');
    assert.equal(rows[1].kills, 1);
    assert.equal(rows[0].kills, 0);
    near(rows[0].damage + rows[1].damage, 100);
});

test('The hunter takes twice the distance per second at half health', () => {
    const game = battle();
    game.wave = 30;
    const hunter = target({ boss: 'reaper', kind: 'brute', speed: 25 });
    game.enemies = [hunter];
    simulate(game, 1);
    near(hunter.x, 135);
    hunter.hp = 50;
    simulate(game, 1);
    near(hunter.x, 85);
});

test('The brood mother’s four larvae must be defeated before the next event', () => {
    const game = battle({ base: 2 });
    game.wave = 40;
    game.enemies = [target({ boss: 'brood', kind: 'brute' })];
    const before = game.ore;
    game.combat.hurt('fighter2', game.boss, 500);
    simulate(game, 1 / 60);
    assert.equal(game.bossesDefeated, 1);
    assert.equal(game.kills, 1);
    assert.equal(game.clearedWaves, 39);
    assert.equal(game.enemies.length, 4);
    assert.equal(game.waveSize, planWave(40, false, false).count + 4);
    assert.ok(game.enemies.every(e => e.hatchling && e.hp > 0));
    near(game.ore - before, 1 / 60);
    game.roundRemaining = 1 / 60;
    simulate(game, 1 / 60);
    assert.equal(game.kills, 1);
    assert.equal(game.clearedWaves, 39);
    assert.equal(game.wave, 40);
    assert.equal(game.enemies.filter(enemy => enemy.hatchling && enemy.wave === 40).length, 4);
    for (const enemy of game.enemies) enemy.hp = 0;
    simulate(game, 1 / 60);
    assert.equal(game.clearedWaves, 40);
    assert.equal(game.eventCountdown, 3);
    assert.equal(game.earnedGold, 400);
    assert.deepEqual(game.settlement, { gold: 400, blueprints: 7 });
});

test('A delayed artillery kill on the tick of defeat is credited once while the unfinished wave gives no bonus', () => {
    const game = battle();
    game.wave = 14;
    game.hp = 0.5;
    game.enemies = [target({ hp: 2 }), target({ id: 2, x: 30, damage: 200 })];
    game.combat.echoes.push({ x: 160, y: 0, damage: 10, radius: 20, due: game.time + 1 / 60 });
    simulate(game, 1);
    assert.ok(game.lost);
    assert.equal(game.clearedWaves, 13);
    assert.equal(game.kills, 1);
    assert.deepEqual(game.combat.breakdown, [{ kind: 'tank2', damage: 2, kills: 1 }]);
    assert.equal(game.earnedGold, 130);
    assert.deepEqual(game.settlement, { gold: 130, blueprints: 1 });
});

test('All eight unit shortcuts use the single-level cost curve, respect the cap and activate matching skills', () => {
    const model = new Defense(() => 0);
    Object.assign(model.levels, { base: 5, barracks: 5, tankCamp: 5, airCamp: 5,
        damage: 8, rate: 5, tankDamage: 6, airDamage: 6, infantryTraining: 1, tankTraining: 1, airTraining: 1,
        infantryMastery: 1, tankMastery: 1, airMastery: 1 });
    const kinds = Object.keys(upgrades).filter(isSoldierKind);
    for (const kind of kinds) {
        const singles = new Defense(() => 0);
        Object.assign(singles.levels, model.levels);
        singles.ore = model.ore = 1_100_000;
        for (const [rank, level] of [10, 30, 50].entries()) {
            const offer = model.nextSkillUpgrade(kind);
            assert.equal(offer.target, level);
            assert.equal(offer.cost, [2125, 13_105, 33_620][rank]);
            const before = model.ore;
            assert.ok(model.upgradeUnit(kind, level + 1));
            assert.equal(model.ore, before);
            model.ore = offer.cost - 1;
            assert.equal(model.upgradeUnit(kind, level), '金币不足');
            assert.equal(model.ore, offer.cost - 1);
            model.ore = before;
            assert.equal(model.upgradeUnit(kind, level), '');
            for (let i = 0; i < offer.steps; i++) assert.equal(singles.upgradeUnit(kind), '');
            assert.equal(model.ore, before - offer.cost);
            assert.equal(model.ore, singles.ore);
            assert.equal(model.unitUpgrades[kind], level);
            assert.equal(model.unitSkillRank(kind), rank + 1);
            assert.equal(model.unitDamagePercent(kind), [220, 460, 700][rank]);
            near(model.unitCombatStats(kind).damage, offer.damage);
        }
        assert.equal(model.nextSkillUpgrade(kind), undefined);
        assert.ok(model.upgradeUnit(kind));
    }
    const capped = new Defense(() => 0);
    capped.ore = 100_000;
    assert.ok(capped.upgradeUnit('carrier', 10));
    assert.equal(capped.upgradeUnit('rifle', 10), '');
    assert.equal(capped.nextSkillUpgrade('rifle'), undefined);
    assert.ok(capped.upgradeUnit('rifle', 30));
    const deployed = battle();
    assert.equal(deployed.nextSkillUpgrade('rifle'), undefined);
    assert.ok(deployed.upgradeUnit('rifle', 10));
});

test('Manual objective payout and two-minute cooldown are on the battle clock', () => {
    const game = battle();
    game.mission = { kind: 'hireTroop', goal: 1, progress: 0, cooldown: 0 };
    const before = game.ore;
    assert.equal(game.buy('rifle'), '');
    assert.ok(game.objective.ready);
    assert.equal(game.ore, before - 25);
    assert.equal(game.claimObjective(), 75);
    assert.equal(game.claimObjective(), 0);
    assert.equal(game.ore, before + 50);
    // Invest the reward in a second defender so the base survives the entire cooldown.
    assert.equal(game.cost('rifle').ore, 100);
    assert.equal(game.buy('rifle'), '');
    simulate(game, 39 * 3);
    near(game.objective.cooldown, 3);
    simulate(game, 3);
    assert.equal(game.objective.cooldown, 0);
    assert.equal(game.objective.progress, 0);
    assert.equal(game.objective.ore, 110);
});

test('Pass receipts are separate, milestone-gated, and never paid twice after reload', () => {
    assert.equal(passRewards.length, 200);
    assert.deepEqual(passRewards.slice(-4).map(r => [r.wave, r.free, r.ad]),
        [[20, 2, 4], [15, 60, 200], [10, 40, 150], [5, 20, 100]]);
    for (const wave of [100, 200, 1000]) {
        const tier = passRewards.find(item => item.wave === wave);
        assert.equal(tier.free, 2 + Math.floor(wave / 200));
        assert.equal(tier.ad, 4 + Math.floor(wave / 100));
    }
    const claims = new Set();
    assert.deepEqual(passSummary(4, claims), { first: -1, free: 0, ad: 0, next: 5 });
    assert.equal(claimPass(4, claims, 5, 'free'), undefined);
    assert.equal(claimPass(20, claims, 'allFree', 'ad'), undefined);
    assert.deepEqual(claimPass(20, claims, 5, 'ad'), { gold: 100, blueprints: 0, count: 1 });
    assert.deepEqual(claimPass(20, claims, 'allFree', 'free'), { gold: 120, blueprints: 2, count: 4 });
    const persisted = new Set(JSON.parse(JSON.stringify([...claims])));
    assert.equal(claimPass(20, persisted, 'allFree', 'free'), undefined);
    assert.equal(claimPass(20, persisted, 5, 'ad'), undefined);
    assert.deepEqual(passSummary(20, persisted), { first: 196, free: 0, ad: 3, next: 25 });
    assert.equal(claimPass(1000, persisted, 'allFree', 'free').count, 196);
    for (const row of passRewards) {
        if (row.wave !== 5) assert.equal(claimPass(1000, persisted, row.wave, 'ad').count, 1);
    }
    assert.equal(persisted.size, 400);
    assert.deepEqual(passSummary(1000, persisted), { first: -1, free: 0, ad: 0, next: 0 });
});

test('All achievement prizes require a completed wave and a manual claim', () => {
    assert.equal(achievements.length, 10);
    const claimed = new Set();
    for (const entry of achievements) {
        const { wave, kind, amount } = entry;
        assert.equal(claimAchievement(wave - 1, claimed, wave), undefined);
        assert.deepEqual(claimAchievement(wave, claimed, wave), { kind, amount });
        assert.equal(claimAchievement(1000, claimed, wave), undefined);
    }
    assert.equal(claimed.size, achievements.length);
});

test('Shop and mission prizes follow the single-battle record, including stale purchase callbacks', () => {
    let best = 9;
    const shop = new DailyShop(new Date(), () => 0, () => best);
    const tasks = new DailyTasks(() => best);
    const kinds = () => shop.offers(0).map(item => item.kind);
    tasks.advance(80, 16);
    assert.deepEqual(shop.offers(1), []);
    assert.equal(tasks.claim('waves'), undefined);
    assert(!tasks.missions.some(m => m.key === 'waves'));
    assert(!kinds().some(k => ['blueprints', 'tickets', 'archiveTokens'].includes(k)));
    best = 10;
    assert.equal(shop.offers(1).length, 3);
    assert(kinds().includes('blueprints'));
    assert.deepEqual(tasks.claim('waves'), { kind: 'blueprints', amount: 3 });
    assert.equal(tasks.claim('waves'), undefined);
    best = 49;
    assert(!kinds().includes('tickets'));
    best = 50;
    assert(kinds().includes('tickets'));
    best = 79;
    assert(!kinds().includes('archiveTokens'));
    best = 80;
    const key = shop.offers(0).find(offer => offer.kind === 'archiveTokens');
    assert(key);
    best = 79;
    assert.equal(shop.purchase(0, key), undefined);
    assert.equal(shop.diamonds, 100);
});

test('Only completed, unlocked waves roll research, chip and fixed drops, including repeat battles', () => {
    function finish(wave, best) {
        const profile = new Defense(() => 0);
        profile.levels.waveBlueprintChance = profile.levels.waveChipChance = 1;
        const game = new Defense(() => 0, () => 0);
        game.applyPermanentUpgrades(profile, [], {}, {}, best);
        game.wave = wave;
        game.remaining = 0;
        game.roundRemaining = 1 / 60;
        simulate(game, 1 / 60);
        const { blueprints, tickets, archiveTokens } = game.settlement;
        return [blueprints, tickets ?? 0, archiveTokens ?? 0];
    }
    assert.deepEqual(finish(9, 0), [0, 0, 0]);
    assert.deepEqual(finish(10, 0), [2, 0, 0]); // First eligible fixed and bonus blueprint.
    assert.deepEqual(finish(49, 0), [9, 0, 0]);
    assert.deepEqual(finish(50, 0), [10, 2, 0]);
    assert.deepEqual(finish(79, 0), [15, 1, 0]);
    assert.deepEqual(finish(80, 0), [16, 2, 1]);
    assert.deepEqual(finish(5, 10), [2, 0, 0]);
    assert.deepEqual(finish(10, 80), [3, 2, 1]);
});

test('Unlock gifts are saved at the clear, shown in the result and never paid a second time', () => {
    const storage = profileStorage();
    const { Outpost } = collectionLoader(storage)('./Outpost');
    const enter = () => {
        const home = new Outpost();
        home.layout = () => {};
        home.loadProfile();
        home.startBattle();
        return home;
    };
    const home = enter();
    const { model, actions } = home.battle;
    model.wave = 10;
    model.remaining = 0;
    model.roundRemaining = 0;
    model.enemies = [target()];
    home.recordBattleProgress(model);
    assert.equal(home.blueprints, 0);
    model.enemies = [];
    home.recordBattleProgress(model);
    home.recordBattleProgress(model);
    assert.equal(home.blueprints, 20);
    assert.equal(home.saveProfile(), true);
    const reloaded = enter();
    assert.equal(reloaded.blueprints, 20);
    assert.equal(actions.settle().blueprints, 21);
    assert.equal(home.blueprints, 21);
    const next = enter();
    next.battle.model.wave = 81;
    const loot = next.battle.actions.settle();
    assert.equal(loot.blueprints, 16);
    assert.equal(next.blueprints, 37);
    assert.equal(loot.archiveTokens, 2);
    assert.equal(next.archives.tokens, 2);
    const repeat = enter();
    repeat.battle.model.wave = 81;
    assert.equal(repeat.battle.actions.settle().archiveTokens, 8);
    assert.deepEqual([repeat.blueprints, repeat.archives.tokens], [53, 10]);

    // Existing saves include the old starter packs even when still below the unlock thresholds.
    storage.set('cute.upgrades.v1', JSON.stringify({ bestClearedWave: 6, blueprints: 21, archives: { tokens: 1 } }));
    const legacy = enter();
    legacy.battle.model.wave = 81;
    legacy.battle.actions.settle();
    assert.deepEqual([legacy.blueprints, legacy.archives.tokens], [36, 2]);
});

test('Daily missions and supply gifts keep their own receipts and reset at local midnight', () => {
    const tasks = new DailyTasks(() => 10);
    tasks.advance(49, 8);
    tasks.record('kills', 75);
    tasks.record('hireMiner', 110);
    tasks.record('earnOil', 0);
    assert(!tasks.missions.some(m => m.ready));
    assert.equal(tasks.claim('kills'), undefined);
    tasks.advance(1, 2);
    tasks.record('earnOil', 145);
    assert(tasks.missions.every(m => m.ready));
    assert.equal(tasks.summary.ore, 330);
    assert.deepEqual(tasks.supply('free'), { kind: 'gold', amount: 50 });
    assert.deepEqual(tasks.supply('ad'), { kind: 'gold', amount: 150 });
    assert.deepEqual(tasks.claim('kills'), { kind: 'gold', amount: 100 });
    assert.deepEqual(tasks.claim('waves'), { kind: 'blueprints', amount: 3 });
    assert.deepEqual(tasks.claim('objectives'), { kind: 'gold', amount: 180 });
    const restored = new DailyTasks(() => 10);
    restored.restore(JSON.parse(JSON.stringify(tasks.save)));
    assert(restored.missions.every(m => m.claimed && !m.ready));
    assert.equal(restored.claim('objectives'), undefined);
    assert.equal(restored.supply('free'), undefined);
    assert.equal(restored.supply('ad'), undefined);
    const tomorrow = new Date();
    tomorrow.setDate(tomorrow.getDate() + 1);
    tomorrow.setHours(0, 0, 0, 0);
    assert(restored.refresh(tomorrow));
    assert(!restored.refresh(tomorrow));
    assert(restored.available('free') && restored.available('ad'));
    assert(restored.missions.every(m => !m.claimed && !m.ready && m.value === 0));
    assert.equal(restored.summary.ore, 0);
    const legacy = new DailyTasks();
    legacy.restore({ ...tasks.summary, kills: -1, waves: 0.5, claimed: ['fake'] });
    assert.equal(legacy.summary.ore, 330);
    assert.equal(legacy.save.kills + legacy.save.waves + legacy.save.claimed.length, 0);
    assert(legacy.missions.find(m => m.key === 'objectives').ready);
});

test('Six-game simulation separates wallet, free claims, unlock gifts and overnight income', () => {
    const { simulate } = require('./simulate-days.cjs');
    const { rows: [first, second] } = simulate(2, 111);
    assert.equal(first.battles.length, 6);
    assert.equal(first.battles[0].waves, 6);
    assert.equal(first.battles[0].blueprints, 0);
    assert.deepEqual(first.gifts, { blueprints: 20, archiveTokens: 0 });
    assert.equal(first.balance.gold + first.spentGold, 500 + first.gold);
    assert.equal(first.balance.blueprints + first.spentPlans, first.blueprints);
    assert.equal(first.balance.diamonds, 100 + first.diamonds);
    assert.equal(first.offlineGold, 0);
    assert.equal(second.battles.length, 6);
    assert.equal(second.offlineGold, 8 * first.best * first.perWave);
    assert.equal(second.shopGold, 2 * first.best * first.perWave);
    assert.equal(second.dailyGold, 280);
    assert.equal(second.tickets + second.archiveTokens, 0);
    const timed = simulate(2, 111, undefined, 'balanced', 10);
    assert.deepEqual(timed.reached, { wave: 10, day: 1, battle: 2 });
    assert.deepEqual(timed.rows, []);
    assert.ok(timed.lineup.units.rifle >= 2 && timed.lineup.miners >= 1);
    assert.ok(timed.lineup.population <= timed.lineup.capacity);
    assert.ok(timed.lineup.breakdown.some(entry => entry.kind === 'rifle' && entry.damage > 0));
    assert.deepEqual(timed.lineup.sentinels, []);
});

test('Daily strategies make distinct purchases with the same opening and seed', () => {
    const { simulate } = require('./simulate-days.cjs');
    const [economy, second] = simulate(2, 111, undefined, 'economy').rows;
    const [firepower] = simulate(1, 111, undefined, 'firepower').rows;
    assert.deepEqual(economy.battles[0], firepower.battles[0]);
    assert.equal(economy.buildings.goldWorks, 1);
    assert.equal(second.offlineHours, 12);
    assert.equal(second.offlineGold, 12 * economy.best * economy.perWave);
    assert.ok(economy.perWave > firepower.perWave);
    assert.ok(firepower.units.rifle > economy.units.rifle);
    const rifle = simulate(4, 111, undefined, 'rifle', 20);
    assert.equal(rifle.reached?.wave, 20);
    assert.deepEqual(Object.keys(rifle.lineup.units), ['rifle']);
    assert.ok(rifle.lineup.miners > 0);
});

test('Three shop tabs track free and ad claims separately and refresh daily deals ten times', () => {
    const today = new Date(2026, 0, 3, 23, 59, 59);
    const tomorrow = new Date(2026, 0, 4);
    let roll = 0;
    const shop = new DailyShop(today, () => roll, () => 80);
    assert.deepEqual([0, 1, 2].map(tab => shop.offers(tab).map(item => item.amount)),
        [[100, 1, 1, 1, 1, 1], [1, 3, 6], [2, 4, 8]]);
    assert.equal(shop.offers(0)[1].discount, 5);
    assert.deepEqual([0, 1, 2].map(tab => shop.offers(tab).map(item => item.price)),
        [[0, 25, 25, 50, 50, 25], [0, 150, 300], [0, 200, 400]]);
    for (let tab = 0; tab < 3; tab++) {
        const gift = shop.offers(tab)[0];
        assert.equal(shop.purchase(tab, { ...gift, payment: 'ad' }, today), undefined);
        assert.equal(shop.purchase(tab, gift, today).payment, 'free');
        for (let ad = 3; ad > 0; ad--) {
            const offer = shop.offers(tab)[0];
            assert.equal(offer.adsLeft, ad);
            assert.equal(shop.purchase(tab, offer, today).payment, 'ad');
        }
        assert.equal(shop.purchase(tab, shop.offers(tab)[0], today), undefined);
    }
    const deal = shop.offers(0)[1];
    assert.equal(shop.purchase(0, deal, today).price, 25);
    assert.equal(shop.purchase(0, deal, today), undefined);
    roll = 0.99;
    for (let i = 0; i < 10; i++) assert.equal(shop.reset(today), true);
    assert.equal(shop.reset(today), false);
    assert.equal(shop.offers(0)[1].discount, 8);
    assert.equal(shop.offers(0)[1].sold, false);
    const restored = new DailyShop(today, undefined, () => 80);
    restored.restore(shop.save);
    assert.deepEqual(restored.save, shop.save);
    assert([0, 1, 2].every(tab => restored.offers(tab)[0].sold));
    assert.equal(restored.refresh(tomorrow), true);
    assert.equal(restored.diamonds, 75);
    assert.equal(restored.refreshesLeft, 10);
    assert([0, 1, 2].every(tab => restored.offers(tab)[0].payment === 'free'));

    const migrated = new DailyShop(today);
    migrated.restore({ date: 20260103, diamonds: 123, resetUsed: true, sold: ['goldGift'] });
    assert.equal(migrated.diamonds, 123);
    assert.equal(migrated.offers(0)[0].payment, 'free');
});
test('Audio settings, missing clips, simultaneous shots and destruction are handled independently', () => {
    const played = [], clips = [];
    const source = { isValid: true, playOneShot(clip, volume) {
        assert(volume > 0 && volume <= 1);
        played.push(clip.name);
    } };
    let late;
    const { Feedback } = gameLoader({ resources: { load(name, type, resolve) {
        if (name === 'sfx/notice') return resolve(new Error('unavailable'));
        const clip = { name, refs: 0, addRef() { this.refs++; }, decRef() { this.refs--; } };
        clips.push(clip);
        if (name === 'sfx/lost') late = () => resolve(null, clip);
        else resolve(null, clip);
    } } })('./Feedback');
    const fx = new Feedback();
    fx.load({ addComponent: () => source });
    assert.equal(source.playOnAwake, false);
    fx.play('notice');
    fx.play('reward');
    fx.play('reward', 999999);
    fx.radioKey(true);
    fx.radioKey(false);
    const shot = { type: 'shot' };
    fx.combat({ effects: [shot, { type: 'shot' }] });
    fx.combat({ effects: [shot] });
    fx.restore({ sound: false, numbers: 'bad' });
    assert.equal(fx.prefs.numbers, true);
    fx.play('deploy');
    fx.radioKey(true);
    fx.combat({ effects: [{ type: 'strike' }] });
    fx.restore({ sound: true });
    fx.combat({ effects: [{ type: 'strike' }, { type: 'cannon' }] });
    fx.destroy();
    late();
    fx.play('lost');
    assert.deepEqual(played, ['sfx/reward', 'sfx/radioDown', 'sfx/radioUp', 'sfx/burst', 'sfx/damage']);
    assert(clips.every(clip => clip.refs === 0));
});

test('Background music follows the current scene, loops, and respects its own setting', () => {
    const pending = new Map();
    const { Feedback } = gameLoader({ resources: { load(name, type, finish) {
        pending.set(name, finish);
    } } })('./Feedback');
    const sounds = { isValid: true };
    const calls = [];
    const music = { isValid: true, clip: null,
        play() { calls.push('play:' + this.clip.name); },
        pause() { calls.push('pause'); },
        stop() { calls.push('stop'); },
    };
    const clip = name => ({ name, refs: 0, addRef() { this.refs++; }, decRef() { this.refs--; } });
    const home = clip('home'), battle = clip('battle');
    const sources = [sounds, music];
    const feedback = new Feedback();
    feedback.load({ addComponent: () => sources.shift() });
    assert.equal(music.loop, true);
    assert.equal(music.playOnAwake, false);

    feedback.setMusicScene('home');
    feedback.setMusicScene('battle');
    pending.get('music/home')(null, home);
    assert.deepEqual(calls, []);
    pending.get('music/battle')(null, battle);
    feedback.setMusicScene('battle');
    assert.deepEqual(calls, ['play:battle']);
    feedback.suspendMusic(true);
    feedback.suspendMusic(false);
    feedback.restore({ sound: false });
    feedback.setMusicScene('home');
    feedback.restore({ music: false });
    feedback.restore({ music: true });
    feedback.destroy();
    assert.deepEqual(calls, ['play:battle', 'pause', 'play:battle', 'stop', 'play:home', 'pause', 'play:home', 'stop']);
    assert.equal(music.clip, null);
    assert.equal(home.refs + battle.refs, 0);
});

test('Settlement camp links, map costs and level requirements agree at all three milestones', () => {
    const { buildings, camps, openedCamps, buildingUpgrade } = load('./Buildings');
    const levels = { base: 1, barracks: 0, tankCamp: 0, airCamp: 0 };
    assert.deepEqual(openedCamps(levels, 0, 29), []);
    assert.deepEqual(openedCamps(levels, 0, 100), [...camps]);
    assert.deepEqual(openedCamps(levels, 30, 99), ['tankCamp']);
    for (const key of camps) {
        const { requiredWave, costs } = buildings[key];
        const achievement = achievements.find(entry => entry.icon === key);
        assert.equal(achievement.wave, requiredWave);
        assert.equal(achievement.amount, costs[0]);
        assert.deepEqual(openedCamps(levels, requiredWave - 1, requiredWave), [key]);
        assert.ok(buildingUpgrade(key, levels, requiredWave - 1, 500).reason);
        assert.ok(buildingUpgrade(key, levels, requiredWave, costs[0] - 1).reason);
        assert.deepEqual(buildingUpgrade(key, levels, requiredWave, costs[0]), { cost: costs[0], reason: '' });
        levels[key]++;
        assert.ok(buildingUpgrade(key, levels, 1000, 999).reason.includes('基地'));
    }
    assert.deepEqual(openedCamps(levels, 0, 1000), []);
    for (let i = 2; i <= 5; i++) {
        assert.equal(buildingUpgrade('base', levels, 0, 500).cost, buildings.base.costs[i - 2]);
        levels.base++;
        for (const key of camps) {
            assert.equal(buildingUpgrade(key, levels, 100, 500).reason, '');
            levels[key]++;
        }
    }
    for (const key of Object.keys(buildings)) assert.ok(buildingUpgrade(key, levels, 100, 500).reason);
});

test('10 and 100 level research transactions match single purchases and never partially spend', () => {
    const camps = { base: 4, barracks: 3, tankCamp: 3, airCamp: 3 };
    for (const key of battle(camps).researchOptions) for (const count of [10, 100]) {
        const multi = battle(camps), single = battle(camps);
        multi.levels[key] = single.levels[key] = 2;
        const cost = multi.cost(key, count);
        let ore = 0, oil = 0;
        for (let i = 0; i < count; i++) {
            const step = single.cost(key);
            ore += step.ore;
            oil += step.oil;
            single.ore = step.ore;
            single.oil = step.oil;
            assert.equal(single.buy(key), '');
        }
        assert.deepEqual(cost, { ore, oil });
        if (Math.max(ore, oil) > Number.MAX_SAFE_INTEGER) {
            assert.ok(multi.buy(key, count));
            continue;
        }
        const currency = ore > 0 ? 'ore' : 'oil';
        multi.ore = ore;
        multi.oil = oil;
        for (const resource of ['ore', 'oil']) {
            if (!cost[resource]) continue;
            multi[resource]--;
            assert.ok(multi.buy(key, count));
            assert.equal(multi[resource], cost[resource] - 1);
            const other = resource === 'ore' ? 'oil' : 'ore';
            assert.equal(multi[other], cost[other]);
            assert.equal(multi.levels[key], 2);
            multi[resource]++;
        }
        multi.mission = { kind: ore > 0 ? 'spendOre' : 'spendOil', goal: cost[currency], progress: 0, cooldown: 0 };
        assert.equal(multi.buy(key, count), '');
        assert(multi.objective.ready);
        assert.equal(multi.ore, 0);
        assert.equal(multi.oil, 0);
        assert.deepEqual(multi.levels, single.levels);
        assert.equal(multi.hp, single.hp);
        assert.equal(multi.description(key), single.description(key));
    }
});

test('Battle research inherits effects but prices only the levels gained in this battle', () => {
    const profile = new Defense(() => 0);
    Object.assign(profile.levels, { base: 4, tankCamp: 1, airCamp: 1, armor: 3, tankDamage: 3, airDamage: 2 });
    assert.deepEqual(profile.cost('armor'), { ore: 34, oil: 0 });
    assert.equal(profile.cost('tankDamage').oil, 0);
    const game = new Defense(() => 0);
    game.applyPermanentUpgrades(profile);
    assert.equal(game.levels.armor, 3);
    assert.deepEqual(game.cost('armor'), { ore: 10, oil: 0 });
    assert.deepEqual(game.cost('tankDamage'), { ore: 0, oil: 70 });
    assert.deepEqual(game.cost('airDamage'), { ore: 150, oil: 150 });
    game.ore = 160;
    game.oil = 220;
    assert.equal(game.buy('armor'), '');
    assert.equal(game.buy('tankDamage'), '');
    assert.equal(game.buy('airDamage'), '');
    assert.deepEqual([game.ore, game.oil], [0, 0]);
    const restored = new Defense(() => 0);
    restored.restore(game.serialize());
    assert.deepEqual(restored.cost('armor'), { ore: 18, oil: 0 });
    assert.deepEqual(restored.cost('tankDamage'), { ore: 0, oil: 106 });
    assert.deepEqual(restored.cost('airDamage'), { ore: 200, oil: 200 });
    assert.equal(profile.levels.armor, 3);
});

test('Permanent research uses five multiplying price tiers then adds the opening step per tier', () => {
    const profile = new Defense();
    Object.assign(profile.levels, { base: 4, barracks: 1, tankCamp: 1, airCamp: 1 });
    for (const [key, base, increases, to50, to100] of [
        ['armor', 10, [8, 9, 11, 16, 27], 13395, 103870],
        ['repair', 10, [8, 9, 11, 16, 27], 13395, 103870],
        ['waveOre', 10, [10, 12, 15, 22, 37], 17620, 138195],
        ['waveOil', 10, [10, 12, 15, 22, 37], 17620, 138195],
        ['damage', 100, [8, 9, 11, 16, 27], 17895, 112870],
        ['rate', 150, [12, 14, 18, 27, 45], 28020, 180745],
        ['tankDamage', 120, [10, 12, 15, 22, 37], 23120, 149195],
        ['tankRate', 180, [15, 18, 23, 34, 57], 35015, 227465],
        ['airDamage', 150, [12, 14, 18, 27, 45], 28020, 180745],
        ['airRate', 225, [18, 21, 27, 40, 68], 41980, 271680],
    ]) {
        let price = base;
        profile.ore = to100;
        for (let level = 0; level < 100; level++) {
            assert.deepEqual(profile.cost(key), { ore: price, oil: 0 }, key + ' Lv.' + level);
            assert.equal(profile.buy(key), '');
            if (level === 49) assert.equal(to100 - profile.ore, to50);
            const tier = Math.floor(level / 10);
            price += increases[tier] ?? increases[4] + (tier - 4) * increases[0];
        }
        assert.equal(profile.ore, 0);
    }
});

test('Permanent base bonuses stack with the smaller temporary upgrades and survive a reload', () => {
    const profile = new Defense();
    profile.ore = 40;
    const keys = ['armor', 'repair', 'waveOre', 'waveOil'];
    for (const base of [1, 2]) {
        profile.levels.base = base;
        for (const key of ['waveOre', 'waveOil']) {
            assert.equal(profile.permanentResearchOptions(10).includes(key), false);
            assert.equal(profile.buy(key), '需要基地 Lv.3');
        }
        assert.equal(profile.ore, 40);
    }
    profile.levels.base = 3;
    for (const key of keys) assert.ok(profile.permanentResearchOptions(10).includes(key));
    for (const key of keys) assert.equal(profile.buy(key), '');
    assert.equal(profile.hp, 13);
    assert.deepEqual(keys.map(key => profile.description(key)), ['13', '0.3/s', '3', '3']);
    // Old saves can already have both upgrades at base Lv.2.
    profile.levels.base = 2;
    const game = new Defense(() => 0);
    game.applyPermanentUpgrades(profile);
    assert.deepEqual(game.waveSupply(), { ore: 3, oil: 3 });
    game.ore = 500;
    assert.equal(game.buy('base'), '');
    game.ore = 30;
    game.oil = 10;
    for (const key of keys) assert.equal(game.buy(key), '');
    assert.deepEqual([game.ore, game.oil, game.hp, game.maxHp], [0, 0, 15, 15]);
    assert.deepEqual(keys.map(key => game.description(key)), ['15', '0.5/s', '5', '5']);
    const restored = new Defense(() => 0);
    restored.restore(game.serialize());
    assert.equal(restored.maxHp, 15);
    near(restored.repair, 0.5);
    assert.deepEqual(restored.waveSupply(), { ore: 5, oil: 5 });
    restored.upgradeRandomResearch();
    assert.deepEqual([restored.hp, restored.maxHp], [17, 17]);
    assert.equal(profile.maxHp, 13);
    assert.deepEqual(profile.waveSupply(), { ore: 3, oil: 3 });
});

test('Wave completion pays only the displayed research amounts on top of passive income', () => {
    for (const [oreLevel, oilLevel] of [[0, 0], [2, 3]]) {
        const game = battle({ base: 2, waveOre: oreLevel, waveOil: oilLevel });
        game.wave = 3;
        game.remaining = 0;
        game.roundRemaining = 1 / 60;
        const { ore, oil } = game;
        assert.equal(game.description('waveOre'), String(oreLevel * 3));
        assert.equal(game.description('waveOil'), String(oilLevel * 3));
        assert.deepEqual(game.cost('waveOil'), { ore: 0, oil: 10 });
        simulate(game, 1 / 60);
        assert.equal(game.clearedWaves, 3);
        near(game.ore, ore + game.oreRate / 60 + oreLevel * 3);
        near(game.oil, oil + game.oilRate / 60 + oilLevel * 3);
    }
    const profile = new Defense();
    profile.levels.base = 3;
    profile.ore = 10;
    assert.deepEqual(profile.cost('waveOil'), { ore: 10, oil: 0 });
    assert.equal(profile.buy('waveOil'), '');
    assert.equal(profile.ore, 0);
    assert.equal(profile.levels.waveOil, 1);
});

test('Free research applies only to battle purchases, including when loading a previous profile', () => {
    const profile = new Defense(() => 0);
    profile.waveEvent = 'freeResearch';
    profile.ore = 54;
    assert.equal(profile.buy('armor'), '');
    assert.equal(profile.cost('armor').ore, 18);
    assert.equal(profile.purchaseBonus, '');
    const saved = JSON.parse(profile.serialize());
    saved.freePurchases = ['armor'];
    saved.hp = 12;
    const restored = new Defense(() => 0);
    restored.restore(JSON.stringify(saved));
    assert.equal(restored.levels.armor, 1);
    assert.deepEqual([restored.hp, restored.maxHp], [13, 13]);
    assert.equal(restored.ore, 44);
    assert.equal(restored.cost('armor').ore, 18);
    assert.equal(restored.buy('armor'), '');
    assert.equal(restored.buy('armor'), '');
    assert.equal(restored.ore, 0);
    const game = new Defense(() => 0);
    game.applyPermanentUpgrades(restored);
    assert.equal(game.hp, 19);
    game.waveEvent = 'freeResearch';
    assert.equal(game.buy('armor'), '');
    const resumed = new Defense(() => 0);
    resumed.restore(game.serialize());
    assert.equal(resumed.cost('armor').ore, 0);
    assert.equal(resumed.buy('armor'), '');
    assert.equal(resumed.ore, game.ore);
});

test('Pending free research, unlocked tech, recruitment and permanent upgrades stay single purchases', () => {
    const game = battle({ base: 2, barracks: 1 });
    game.ore = 2000;
    game.oil = 500;
    game.waveEvent = 'freeResearch';
    assert(!game.canBatchResearch);
    assert.equal(game.buy('armor', 100), '');
    const wallet = game.ore;
    assert.equal(game.levels.armor, 1);
    assert.equal(game.cost('armor', 100).ore, 0);
    game.waveEvent = 'none';
    assert.equal(game.researchSteps('armor', 100), 1);
    assert.equal(game.researchSteps('damage', 100), 100);
    assert.equal(game.buy('armor', 100), '');
    assert.equal(game.ore, wallet);
    assert.equal(game.levels.armor, 2);
    assert.equal(game.researchSteps('armor', 100), 100);
    for (const key of ['infantryTech', 'capacity', 'rifle']) {
        const old = game.levels[key];
        assert.equal(game.buy(key, 100), '');
        assert.equal(game.levels[key], old + 1);
    }
    assert.ok(game.buy('infantryTech'));
    const profile = new Defense(() => 0);
    assert.equal(profile.buy('armor', 100), '');
    assert.equal(profile.levels.armor, 1);
});

// Trigger the equipped skills on the next tick with no new enemies in this round.
function readyAccessories(keys, levels = {}, accessoryLevels) {
    const game = battle(levels, keys, accessoryLevels);
    simulate(game, openingSeconds);
    game.remaining = 0;
    for (const slot of game.accessories.slots) slot.remaining = 0;
    return game;
}

test('Accessory loadouts allow five distinct choices and start their clocks after preparation', () => {
    assert.equal(accessoryKeys.length, 15);
    assert.equal(accessoryLimit, 5);
    assert.deepEqual(sanitizeAccessories(undefined), []);
    const valid = ['shield', 'mine', 'slow', 'gravity', 'net'];
    const oversized = ['missing', null, 'constructor', 'shield', ...valid, 'barrier', 'heal'];
    assert.deepEqual(sanitizeAccessories(oversized), valid);
    assert.deepEqual(battle({}, oversized).accessories.slots.map(slot => slot.key), valid);
    const game = battle({}, ['mine']);
    const slot = game.accessories.slots[0];
    simulate(game, openingSeconds);
    near(slot.remaining, accessorySpecs.mine.cooldown);
    game.remaining = 0;
    simulate(game, slot.remaining - 1 / 60);
    assert.equal(game.accessories.fields.length, 0);
    simulate(game, 1 / 60);
    assert.equal(game.accessories.fields[0].kind, 'mine');
    near(slot.remaining, accessorySpecs.mine.cooldown);
    game.roundRemaining = 1 / 60;
    simulate(game, 1 / 60);
    near(slot.remaining, accessorySpecs.mine.cooldown - 1 / 60);
});

test('Mines stun nearby enemies once and nets wait for a visible target', () => {
    const game = readyAccessories(['mine', 'net']);
    const enemy = target({ x: 280, entering: true, speed: 20 });
    game.enemies = [enemy];
    simulate(game, 1 / 60);
    const [mine] = game.accessories.fields;
    assert.equal(game.accessories.slots[1].remaining, 0);
    assert.deepEqual(game.accessories.cues.map(cue => cue.kind), ['mine']);
    Object.assign(enemy, { x: mine.x, y: mine.y, entering: false });
    const neighbor = target({ id: 2, x: mine.x + 35, y: mine.y, speed: 20 });
    game.enemies.push(neighbor);
    simulate(game, 1 / 60);
    assert.equal(game.accessories.fields.length, 0);
    assert.deepEqual(game.accessories.cues.map(({ kind, x, y }) => [kind, x, y]),
        ['mine', 'net', 'detonate'].map(kind => [kind, mine.x, mine.y]));
    near(game.accessories.status(enemy).netUntil, game.time + 4);
    near(game.accessories.status(neighbor).stunUntil, game.time + 3);
    simulate(game, 3.5);
    near(enemy.x, mine.x);
    near(enemy.y, mine.y);
    assert.ok(Math.hypot(neighbor.x - mine.x - 35, neighbor.y - mine.y) > 0);
    assert.equal(enemy.hp + neighbor.hp, 200);
});

test('Sentinel cues preserve cast origins and targets across simulation ticks, then expire', () => {
    const game = readyAccessories(['copy', 'net']);
    const { cues, slots } = game.accessories;
    slots[1].remaining = 7;
    simulate(game, 1 / 60);
    assert.deepEqual(cues, []); // The copier cannot trigger a net without a target.
    const enemy = target({ x: 120, y: -60 });
    game.enemies = [enemy];
    simulate(game, 1 / 60);
    const cast = { source: 'copy', time: game.time, x: 120, y: -60 };
    enemy.x = 150;
    simulate(game, 1);
    assert.deepEqual(cues, [{ ...cast, kind: 'net' }, { ...cast, kind: 'copy', copied: 'net' }]);
    simulate(game, 0.25);
    assert.deepEqual(cues, []);
    assert.ok(game.accessories.status(enemy).netUntil > game.time);
});

test('Higher accessory levels increase mine stun and actual rifle attack frequency', () => {
    function measure(level) {
        const game = readyAccessories(['mine', 'boost'], {}, { mine: level, boost: level });
        assert.equal(game.buy('rifle'), '');
        simulate(game, 1 / 60);
        const [mine] = game.accessories.fields;
        const enemy = target({ x: mine.x, y: mine.y, hp: 1000, maxHp: 1000 });
        game.enemies = [enemy];
        Object.assign(game.squad[0], { x: mine.x, y: mine.y + 10 });
        simulate(game, 1 / 60);
        const stun = game.accessories.status(enemy).stunUntil - game.time;
        simulate(game, 4.9);
        return { stun, damage: enemy.maxHp - enemy.hp };
    }
    const basic = measure(1), upgraded = measure(5);
    assert.ok(upgraded.stun > basic.stun);
    assert.ok(upgraded.damage > basic.damage);
});

test('Slow and gravity zones affect movement while destructible barriers intercept ground troops', () => {
    for (const key of ['slow', 'gravity', 'barrier']) {
        const game = readyAccessories([key]);
        simulate(game, 1 / 60);
        const [field] = game.accessories.fields;
        assert.deepEqual(game.accessories.cues, [
            { kind: key, source: key, time: game.time, x: field.x, y: field.y },
        ]);
        const enemy = target({ x: field.x, y: field.y, speed: 60 });
        game.enemies = [enemy];
        if (key === 'slow') {
            simulate(game, 0.5);
            near(Math.hypot(enemy.x - field.x, enemy.y - field.y), 15);
        } else if (key === 'gravity') {
            enemy.x += 30;
            enemy.speed = 0;
            simulate(game, 0.25);
            assert.ok(Math.hypot(enemy.x - field.x, enemy.y - field.y) < 30);
        } else {
            near(field.hp, game.maxHp * 0.3);
            enemy.damage = field.hp;
            simulate(game, 1.1);
            assert.ok(field.hp <= 0);
            near(game.hp, game.maxHp);
        }
        assert.equal(enemy.hp, 100);
    }
});

test('Resource and repair sentinels use current balances, and the copier repeats their effects', () => {
    const dt = 1 / 60;
    const game = readyAccessories(['supply', 'copy'], { base: 2 }, { supply: 5 });
    game.ore = 500;
    const oil = game.oil;
    simulate(game, dt);
    near(game.ore, (500 + game.oreRate * dt) * 1.03 ** 2);
    const [first, second, copy] = game.accessories.cues;
    near(first.amount + second.amount, game.ore - 500 - game.oreRate * dt);
    assert.deepEqual([first.source, second.source, copy.copied], ['supply', 'copy', 'supply']);
    near(game.oil, oil + game.oilRate * dt);
    near(game.accessories.slots[0].remaining, accessorySpecs.supply.cooldown - 4);
    const afterCast = game.ore;
    simulate(game, dt);
    near(game.ore, afterCast + game.oreRate * dt);

    const rich = readyAccessories(['supply', 'copy'], {}, { supply: 5 });
    rich.ore = 1_000_000;
    simulate(rich, dt);
    near(rich.ore, 1_000_000 + rich.oreRate * dt + 2 * 150);

    const damaged = readyAccessories(['heal'], { armor: 45, repair: 1 });
    damaged.hp = 30;
    simulate(damaged, dt);
    near(damaged.hp, (30 + damaged.repair * dt) * 1.1);
    damaged.hp = damaged.maxHp - 1;
    damaged.accessories.slots[0].remaining = 0;
    simulate(damaged, dt);
    near(damaged.hp, damaged.maxHp);
    near(damaged.accessories.cues[1].amount, 1 - damaged.repair * dt);
});

test('Boost, mirror and chance expire without changing the roster or recruitment costs', () => {
    const game = readyAccessories(['boost', 'mirror', 'chance'], { goldMine: 1 });
    assert.equal(game.buy('rifle'), '');
    assert.equal(game.buy('rifle'), '');
    const price = game.cost('rifle');
    const squad = [...game.squad];
    const accessories = game.accessories;
    simulate(game, 1 / 60);
    assert.ok(accessories.modifier);
    assert.equal(squad.filter(unit => accessories.boosted(unit)).length, 1);
    assert.equal(accessories.mirrors.length, 2);
    const [boost, ...others] = accessories.cues;
    const boosted = squad.find(unit => accessories.boosted(unit));
    assert.deepEqual([boost.kind, boost.x, boost.y], ['boost', boosted.x, boosted.y]);
    assert.deepEqual(others.filter(cue => cue.kind === 'mirror').map(cue => [cue.x, cue.y]),
        accessories.mirrors.map(unit => [unit.x, unit.y]));
    assert.equal(others.find(cue => cue.kind === 'chance').positive, accessories.modifier.positive);
    assert.ok(accessories.mirrors.every(unit => !squad.includes(unit)));
    assert.equal(game.population, 2);
    assert.deepEqual(game.cost('rifle'), price);
    simulate(game, 5.1);
    assert.equal(squad.some(unit => accessories.boosted(unit)), false);
    simulate(game, 1);
    assert.equal(accessories.mirrors.length, 0);
    assert.equal(accessories.modifier, undefined);
    assert.deepEqual(game.squad, squad);
});

test('Mirrors spawn and idle on their own random starting-ring posts', () => {
    const game = readyAccessories(['mirror'], { goldMine: 1 });
    assert.equal(game.buy('rifle'), '');
    assert.equal(game.buy('rifle'), '');
    const rolls = [0, 0.125, 0, 0.625];
    game.accessories.random = () => rolls.shift() ?? 0;
    simulate(game, 0.5);
    assert.equal(game.accessories.mirrors.length, 2);
    game.accessories.mirrors.forEach((mirror, i) => {
        const angle = Math.PI * (0.25 + i);
        const post = stationPoint(angle);
        near(mirror.postAngle, angle);
        near(mirror.facing, angle);
        near(mirror.x, post.x);
        near(mirror.y, post.y);
    });
});

test('Free research skips base level and unlocks, and shields absorb incoming damage first', () => {
    const game = readyAccessories(['research', 'shield']);
    game.ore = 0;
    const before = { ...game.levels };
    simulate(game, 1 / 60);
    const changes = Object.keys(before).filter(key => game.levels[key] !== before[key]);
    assert.equal(changes.length, 1);
    assert.ok(['armor', 'repair'].includes(changes[0]));
    assert.equal(game.levels[changes[0]], 1);
    near(game.ore, game.oreRate / 60);
    const shield = game.accessories.shield;
    near(shield, game.maxHp * 0.2);
    game.enemies = [target({ x: 30, attackElapsed: 59 / 60, damage: shield + 1 })];
    simulate(game, 1 / 60);
    near(game.accessories.shield, 0);
    near(game.hp, game.maxHp - 1);
    assert.deepEqual(game.accessories.cues.map(cue => cue.kind), ['research', 'shield', 'break']);
});

test('Research feedback refreshes for repeated grants and expires independently of chance', () => {
    const game = readyAccessories(['research', 'chance']);
    simulate(game, 1 / 60);
    const gear = game.accessories;
    const first = gear.recentResearch;
    assert.equal(first.name, upgrades.armor.title);
    near(first.until, game.time + 2);
    simulate(game, 1);
    gear.slots[0].remaining = 0;
    simulate(game, 1 / 60);
    assert.notEqual(gear.recentResearch, first);
    assert.equal(gear.recentResearch.name, first.name);
    simulate(game, 1.5);
    assert.ok(gear.recentResearch && gear.modifier);
    simulate(game, 0.6);
    assert.equal(gear.recentResearch, undefined);
    assert.ok(gear.modifier);
});

test('Random research stops at 15 local tank or air levels, paid upgrades still work', () => {
    const profile = new Defense();
    Object.assign(profile.levels, { base: 4, airCamp: 1, tankCamp: 1, airRate: 8 });
    const game = new Defense(() => 0.999);
    game.applyPermanentUpgrades(profile);
    for (let i = 0; i < 65; i++) game.upgradeRandomResearch();
    assert.deepEqual([game.levels.airRate, game.levels.airDamage, game.levels.tankRate, game.levels.tankDamage],
        [23, 15, 15, 15]);
    assert.equal(game.levels.waveOil, 5);
    game.ore = game.oil = 1_000_000;
    assert.equal(game.buy('airRate'), '');
    assert.equal(game.levels.airRate, 24);
});

test('Shield VFX group rapid contact hits but always emit a separate break', () => {
    const game = readyAccessories(['shield']);
    simulate(game, 1 / 60);
    const gear = game.accessories;
    const shield = gear.shield;
    gear.absorb(shield / 4, { x: -26, y: 11 });
    gear.absorb(shield / 4, { x: 16, y: 24 });
    gear.absorb(shield);
    gear.absorb(1);
    assert.deepEqual(gear.cues.map(cue => cue.kind), ['shield', 'absorb', 'break']);
    assert.deepEqual([gear.cues[1].x, gear.cues[1].y], [-26, 11]);
    near(gear.cues[1].amount, shield / 2);
    near(gear.cues[2].amount, shield / 2);
});

test('Cooldown reduction excludes itself and ultimate dispatch waits for a compatible soldier', () => {
    const { unitUltimates } = load('./UnitSkills');
    const game = readyAccessories(['haste', 'mine', 'ultimate']);
    const [haste, mine, ultimate] = game.accessories.slots;
    mine.remaining = 7;
    simulate(game, 1 / 60);
    near(haste.remaining, accessorySpecs.haste.cooldown);
    near(mine.remaining, 4 - 1 / 60);
    assert.equal(ultimate.remaining, 0);
    assert.deepEqual(game.accessories.cues.map(cue => cue.kind), ['haste']);
    const casts = [];
    assert.equal(game.buy('rifle'), '');
    unitUltimates.rifle = (soldier, model) => casts.push([soldier, model]);
    try {
        simulate(game, 2 / 60);
        assert.equal(casts.length, 1);
        assert.deepEqual(game.accessories.cues.map(cue => cue.kind), ['haste', 'ultimate']);
        assert.equal(casts[0][0], game.squad[0]);
        assert.equal(casts[0][1], game);
    } finally {
        delete unitUltimates.rifle;
    }
});

function collectionLoader(storage = profileStorage()) {
    return gameLoader({
        _decorator: { ccclass: () => target => target, property: () => () => {} },
        Component: class {}, Color: class { fromHEX() { return this; } },
        Game: { EVENT_HIDE: 'hide', EVENT_SHOW: 'show' }, game: { on() {} }, screen: { on() {} },
        sys: { localStorage: { getItem: key => storage.get(key), setItem: (key, value) => storage.set(key, value) } },
    });
}

test('New profiles require a successful first hire across restarts, leaving old and test saves alone', async () => {
    const storage = profileStorage();
    const local = collectionLoader(storage);
    const { Outpost } = local('./Outpost');
    local('./Visuals').Visuals.load = async () => ({});
    function launch(testUnlocks = false) {
        const root = new Outpost();
        root.isValid = true;
        root.testUnlocks = testUnlocks;
        root.feedback.load = root.showLaunch = () => {};
        root.layouts = [];
        root.layout = () => root.layouts.push(root.battle ? 'battle' : 'home');
        root.loadArt = () => { root.ready = Outpost.prototype.loadArt.call(root); };
        root.start();
        return root;
    }
    const first = launch();
    first.onGameHide();
    first.onGameShow();
    assert.equal(storage.size, 0, 'returning while loading must not consume first entry');
    await first.ready;
    assert.deepEqual(first.layouts, ['battle']);
    assert.ok(first.battle.opening);
    assert.equal(first.battle.model.ore, 50);
    const saved = JSON.parse(storage.get('cute.upgrades.v1'));
    assert.equal(saved.bestClearedWave, 0);
    assert.equal(JSON.parse(saved.research).inBattle, false);
    assert.equal(saved.openingPending, true);
    const retry = launch();
    await retry.ready;
    assert.deepEqual(retry.layouts, ['battle']);
    const screen = retry.battle;
    screen.refresh = () => {};
    screen.art = { draw() {} };
    assert.equal(screen.purchase('rifle'), false);
    screen.opening.update(3);
    screen.model.setMapBounds(540, 544, 496);
    screen.model.advance(20, 270, 248, 248, true, 1, true);
    screen.opening.observe(screen.model);
    screen.opening.update(2.5);
    screen.model.ore = 0;
    assert.equal(screen.purchase('rifle'), false);
    assert.equal(JSON.parse(storage.get('cute.upgrades.v1')).openingPending, true);
    screen.model.ore = 100;
    assert.equal(screen.purchase('rifle'), true);
    assert.equal(JSON.parse(storage.get('cute.upgrades.v1')).openingPending, false);
    const interrupted = JSON.parse(storage.get('cute.upgrades.v1'));
    interrupted.recoveryPending = true; // Legacy saves must not replay the tutorial.
    storage.set('cute.upgrades.v1', JSON.stringify(interrupted));
    const returning = launch();
    await returning.ready;
    assert.deepEqual(returning.layouts, ['home']);
    assert.equal(returning.profile.ore, 500);
    returning.startBattle();
    assert.equal(returning.battle.opening, undefined);
    assert.equal(returning.battle.recoveryPending, false);
    assert.equal(returning.battle.model.population, 0);
    assert.equal(returning.battle.model.levels.rifle, 0);
    assert.equal(returning.battle.model.cost('rifle').ore, 25);
    returning.battle.model.wave = 2;
    returning.battle.checkRecovery();
    assert.equal(returning.battle.opening, undefined);
    delete saved.openingPending;
    delete saved.recoveryPending;
    storage.set('cute.upgrades.v1', JSON.stringify(saved));
    const legacy = launch();
    await legacy.ready;
    assert.deepEqual(legacy.layouts, ['home']);
    legacy.startBattle();
    assert.equal(legacy.battle.recoveryPending, false);
    const testing = launch(true);
    await testing.ready;
    assert.deepEqual(testing.layouts, ['home']);
});

test('First settlement and upgrades resume across restarts and the next deployment ends onboarding', () => {
    const storage = profileStorage();
    const { Outpost } = collectionLoader(storage)('./Outpost');
    function loadHome() {
        const home = new Outpost();
        home.layout = () => {};
        home.loadProfile();
        return home;
    }
    let home = loadHome();
    home.startBattle(true);
    home.battle.actions.recruitedReinforcement();
    home.battle.model.wave = 7;
    home.battle.model.hp = 0;
    home.battle.actions.settle();
    assert.equal(home.bestClearedWave, 6);
    assert.equal(home.profile.ore, 560);
    for (const key of ['armor', 'armor', 'repair', 'repair']) {
        home = loadHome();
        assert.equal(home.lesson, 'upgrade');
        assert.equal(home.nextGuidedUpgrade(), key);
        assert.ok(home.purchasePermanent(key));
    }
    assert.equal(home.profile.ore, 504);
    for (const price of [100, 125, 150]) {
        home = loadHome();
        assert.equal(home.lesson, 'upgrade');
        assert.equal(home.nextGuidedUpgrade(), 'rifle');
        assert.equal(home.profile.unitUpgradeCost('rifle'), price);
        assert.ok(home.purchasePermanent('rifle'));
    }
    home = loadHome();
    assert.equal(home.lesson, 'retry');
    assert.equal(home.profile.unitUpgrades.rifle, 3);
    assert.equal(home.profile.ore, 129);
    assert.equal(home.nextGuidedUpgrade(), undefined);
    home.startBattle();
    assert.equal(home.battle.opening, undefined);
    assert.equal(home.battle.recoveryPending, false);
    assert.equal(home.battle.model.unitUpgrades.rifle, 3);
    assert.equal(home.battle.model.hp, 16);
    near(home.battle.model.repair, 0.6);
    home.battle.model.wave = 10;
    home.battle.model.hp = 0;
    home.battle.actions.settle();
    home = loadHome();
    assert.equal(home.lesson, undefined);
    assert.equal(home.bestClearedWave, 9);
    home.startBattle();
    home.battle.model.wave = 11;
    home.battle.model.hp = 0;
    home.battle.actions.settle();
    home = loadHome();
    assert.equal(home.bestClearedWave, 10);
    assert.equal(home.lesson, undefined);
});

test('Radio pauses for punctuation, waits for sighting, then requires an explicit hire without replaying keys', () => {
    const { OpeningChannel } = collectionLoader()('./OpeningChannel');
    const keys = [];
    const channel = new OpeningChannel({ radioKey: down => keys.push(down) });
    const tick = seconds => {
        for (let i = 0; i < seconds * 60; i++) channel.update(1 / 60);
    };
    tick(0.4);
    assert.deepEqual(keys, [true, false, true]);
    tick(3);
    assert.equal(channel.waiting, true);
    assert.equal(channel.frozen, false);
    assert.equal(keys.length, '指挥官这里是月背哨站附近十二座哨站都失联了'.length);
    const contactKeys = keys.length;
    tick(30);
    const model = battle();
    channel.completed('hire', model);
    assert.equal(channel.waiting, true);
    model.enemies.push(target({ entering: true }));
    channel.observe(model);
    assert.ok(channel.waiting);
    model.enemies[0].entering = false;
    channel.observe(model);
    assert.equal(channel.frozen, false);
    tick(0.5);
    assert.equal(keys.length, contactKeys + 2, 'the ellipsis after 等等 is silent');
    assert.equal(channel.target, undefined);
    tick(3);
    channel.observe(model);
    assert.ok(channel.waiting);
    assert.equal(channel.target, undefined);
    for (const hp of [9, 8]) {
        model.hp = hp;
        channel.observe(model);
        assert.equal(channel.frozen, false);
    }
    model.hp = 7;
    channel.observe(model);
    assert.ok(channel.frozen && channel.target === 'hire');
    tick(2);
    const count = keys.length;
    channel.update(0);
    tick(90);
    assert.equal(keys.length, count);
    assert.equal(channel.target, 'hire');
    channel.completed('hire', model);
    assert.equal(channel.target, undefined);
    tick(2.5);
    assert.equal(channel.frozen, true);
    assert.ok(keys.length > count);
    tick(0.6);
    assert.equal(channel.done, true);
    assert.equal(channel.frozen, false);
});

function openingBattle(height, model = battle(), showOpening = true) {
    const local = collectionLoader();
    const { BattleScreen } = local('./BattleScreen');
    const screen = new BattleScreen({}, model, { recruitedReinforcement() {}, layout() {} },
        { radioKey() {}, play() {}, combat() {}, prefs: {} }, () => {}, showOpening);
    // Only replace rendering. Use the real camera bounds, simulation, input gate and purchase code.
    Object.assign(screen, { art: { draw() {}, drawSmoke() {}, drawDeployments() {} }, fieldControls: {}, statusPanel: { update() {} }, refresh() {},
        mountGuide() {}, tabs: { select() {} }, lists: { research: { container: {} }, recruit: { container: {} } } });
    sizeOpening(screen, height);
    return screen;
}

function sizeOpening(screen, height) {
    screen.fieldBottom = height - 386;
    screen.centerY = (78 + screen.fieldBottom) / 2;
    const north = screen.centerY - 54;
    screen.model.setMapBounds(540, north * 2, (screen.fieldBottom - screen.centerY) * 2);
}

test('First battle keeps sending larger packs after wave seven even against massed rifles', () => {
    const game = Defense.firstBattle();
    game.applyPermanentUpgrades(new Defense());
    game.setMapBounds(540, 544, 496);
    while (!game.finished && game.wave <= 8) {
        game.advance(0.1, 270, 248, 248, false, 1, !game.clearedWaves);
        if (!game.levels.rifle && game.needsReinforcement) game.buy('rifle');
        if (game.objective.ready) game.claimObjective();
        if (!game.clearedWaves) continue;
        if (!game.levels.repair) {
            game.buy('armor');
            game.buy('repair');
        }
        if (game.levels.base === 1 && game.hp >= 8) {
            game.ore += 300;
            for (const key of ['base', 'miner', 'capacity']) assert.equal(game.buy(key), '');
        }
        if (game.levels.capacity && !game.blockage('rifle')) game.buy('rifle');
    }
    assert.equal(game.levels.rifle, 3);
    assert.equal(game.clearedWaves, 7);
    assert.ok(game.lost);
    assert.equal(game.waveSize, 60);
});

test('An undefended first battle follows the ordinary march and counts only paid recruits', () => {
    const screen = openingBattle(960);
    const model = screen.model;
    const ordinary = battle();
    ordinary.setMapBounds(540, 544, 496);
    assert.equal(model.population, 0);
    assert.equal(model.squad.length, 0);
    assert.equal(model.levels.rifle, 0);
    assert.equal(model.capacity, 2);
    assert.equal(model.cost('rifle').ore, 25);
    assert.equal(ordinary.population, 0);
    for (let i = 0; i < 60; i++) {
        screen.update(0.1);
        simulate(ordinary, 0.1);
        if (i === 0) assert.equal(model.enemies.length, 1);
        if (i === 20) sizeOpening(screen, 960);
        assert.deepEqual(model.enemies, ordinary.enemies);
        assert.equal(model.enemies.length + model.remaining, 20);
        near(model.timer, ordinary.timer);
    }
    assert.equal(model.buy('rifle'), '');
    assert.equal(model.cost('rifle').ore, 100);
    const restored = battle();
    restored.restore(model.serialize());
    assert.equal(restored.population, 1);
    assert.equal(restored.cost('rifle').ore, 100);
});

for (const height of [890, 960, 1170]) {
    test('Seeded tutorial reaches the repair lesson at 2 HP at height ' + height, () => {
        const game = Defense.firstBattle();
        game.applyPermanentUpgrades(new Defense());
        const half = (height - 386 - 78) / 2;
        game.setMapBounds(540, 2 * (half + 24), 2 * half);
        const advance = () => game.advance(0.12, 270, half, half, true, 5, true);
        while (game.hp > 7 && game.time < 23) advance();
        assert.equal(game.hp, 7);
        assert.equal(game.buy('rifle'), '');
        while (!game.finished && !game.clearedWaves && game.time < 26) advance();
        assert.equal(game.hp, 2);
        assert.equal(game.damageTaken, 8);
        assert.equal(game.buy('armor'), '');
        assert.equal(game.hp, 4);
    });

    test('Reaching 7 HP freezes the undefended outpost until a successful hire at height ' + height, () => {
        const screen = openingBattle(height);
        const model = screen.model;
        const step = () => screen.update(0.12);
        let seen = false;
        while (!screen.opening.frozen && model.time < 22) {
            assert.equal(screen.purchase('rifle'), false);
            assert.ok(model.damageTaken < 3);
            assert.equal(model.population, 0);
            assert.ok(model.hp > 7);
            if (model.enemies.some(e => !e.entering)) seen = true;
            step();
        }
        assert.ok(seen);
        assert.ok(screen.opening.frozen && screen.opening.target === 'hire');
        assert.equal(model.hp, 7);
        assert.equal(model.damageTaken, 3);
        assert.ok(model.effects.some(e => e.type === 'strike'));
        assert.equal(model.enemies.length + model.remaining, 20);
        assert.equal(model.kills, 0);
        const snapshot = () => [model.time, model.roundRemaining, model.hp, model.ore, model.oil,
            model.enemies.map(e => [e.x, e.y]), model.squad.map(u => [u.x, u.y])];
        const atSight = snapshot();
        for (let i = 0; i < 1000; i++) step();
        screen.cancelHeldPurchase();
        assert.equal(screen.paused, false);
        assert.equal(screen.purchase('miner'), false);
        assert.deepEqual(snapshot(), atSight);
        assert.equal(screen.purchase('rifle'), true);
        assert.equal(screen.purchase('rifle'), false);
        assert.equal(model.levels.rifle, 1);
        assert.equal(model.population, 1);
        assert.equal(model.squad.length, 1);
        assert.equal(model.cost('rifle').ore, 100);
        near(model.ore, atSight[3] - 25);
        const atHire = snapshot();
        for (let i = 0; i < 24; i++) step();
        assert.deepEqual(snapshot(), atHire);
        step();
        assert.equal(screen.opening, undefined);
        assert.ok(model.time > atSight[0]);
        for (let i = 0; i < 20 && !model.kills; i++) step();
        assert.ok(model.kills > 0);
        assert.equal(model.enemies.length + model.kills + model.remaining, 20);
        assert.equal(screen.purchase('miner'), false);
        assert.equal(screen.purchase('capacity'), false);
    });
}

test('Returning from background resumes active combat and preserves manual pause', () => {
    const { Outpost } = collectionLoader()('./Outpost');
    const root = new Outpost();
    root.saveProfile = () => {};
    const screen = root.battle = openingBattle(960);
    screen.opening = undefined;
    for (const paused of [false, true]) {
        screen.paused = paused;
        const before = screen.model.time;
        root.onGameHide();
        root.update(10);
        assert.equal(screen.model.time, before);
        root.onGameShow();
        assert.equal(screen.paused, paused);
        root.update(0.1);
        near(screen.model.time, before + (paused ? 0 : 0.1));
    }
});

test('Tutorial has no supply offers and ordinary battles still wait for the ad', () => {
    const screen = openingBattle(960);
    assert.equal(screen.claimSupply(), false);
    screen.opening = undefined;
    assert.equal(screen.claimSupply(), false);
    const first = Defense.firstBattle();
    assert.equal(first.ore, 50);
    assert.equal(first.objective.label, '击杀50个敌人');
    assert.equal(first.objective.ore, 100);
    assert.equal(first.objective.goal, 50);
    assert.equal(first.objective.progress, 0);
    assert.equal(first.adReward, undefined);
    first.wave = 24;
    first.startWave();
    assert.equal(first.timedAdReward, undefined);
    assert.equal(first.adReward, undefined);
    const { BattleScreen } = collectionLoader()('./BattleScreen');
    let receive;
    const ordinary = new BattleScreen({}, battle(), {
        showSupplyAd(root, callback) { receive = callback; return { activeInHierarchy: true }; },
    }, { play() {} }, () => {});
    ordinary.refresh = () => {};
    ordinary.claimSupply();
    assert.equal(ordinary.model.ore, 100);
    receive();
    receive();
    assert.equal(ordinary.model.ore, 600);
});

test('Population upgrades start at 100 minerals and increase by 250 each time', () => {
    const game = battle();
    game.ore = 1050;
    for (const ore of [100, 350, 600]) {
        assert.deepEqual(game.cost('capacity'), { ore, oil: 0 });
        assert.equal(game.buy('capacity'), '');
    }
    assert.equal(game.ore, 0);
    assert.equal(game.capacity, 17);
});

test('Full population gives one temporary notice for troops and miners without charging ore', () => {
    const screen = openingBattle(960, battle(), false);
    screen.populationNotice = { active: false };
    const m = screen.model;
    m.ore = 5000;
    for (let i = 0; i < 2; i++) assert.ok(screen.purchase('miner'));
    for (const key of ['rifle', 'miner']) {
        const ore = m.ore;
        assert.equal(m.blockage(key), '人口不足，请升级人口上限！');
        assert.equal(screen.purchase(key), false);
        assert.ok(screen.populationNotice.active);
        assert.equal(m.ore, ore);
        screen.update(1.6);
        assert.equal(screen.populationNotice.active, false);
    }
    screen.purchase('rifle');
    assert.ok(screen.purchase('capacity'));
    assert.equal(screen.populationNotice.active, false);
    assert.ok(screen.purchase('rifle'));
});

test('First clear stops at the wave boundary even at 5x until both base upgrades are purchased', () => {
    const m = Defense.firstBattle();
    m.applyPermanentUpgrades(new Defense());
    assert.equal(m.roundRemaining, 3);
    assert.equal(m.waveProgress, 0);
    assert.equal(battle().roundRemaining, 5);
    const screen = openingBattle(960, m);
    for (let i = 0; i < 180 && !screen.opening.frozen; i++) screen.update(0.12);
    assert.ok(screen.guideTap('hire'));
    for (let i = 0; i < 26; i++) screen.update(0.12);
    assert.equal(screen.opening, undefined);
    screen.speed = 5;
    while (!screen.opening && m.time < 27 && !m.finished) screen.update(0.12);
    near(m.time, 23);
    assert.equal(m.clearedWaves, 1);
    assert.equal(screen.opening.target, 'research');
    assert.equal(m.repair, 0);
    const { hp, maxHp, ore } = m;
    assert.ok(hp < maxHp);
    assert.equal(screen.purchase('armor'), false);
    assert.ok(screen.guideTap('research'));
    assert.equal(screen.tab, 'research');
    assert.equal(screen.opening.target, 'armor');
    assert.equal(screen.guideTap('repair'), false);
    assert.equal(screen.purchase('rifle'), false);
    assert.ok(screen.guideTap('armor'));
    assert.equal(screen.opening.target, 'repair');
    assert.equal(screen.purchase('armor'), false);
    for (let i = 0; i < 200; i++) screen.update(0.1);
    near(m.time, 23);
    near(m.ore, ore - 10);
    near(m.hp, hp + 2);
    assert.equal(m.maxHp, maxHp + 2);
    assert.equal(screen.recoveryPending, true);
    assert.ok(screen.guideTap('repair'));
    assert.equal(screen.guideTap('repair'), false);
    near(m.ore, ore - 20);
    near(m.repair, 0.2);
    assert.equal(screen.tab, 'research');
    screen.update(0.1);
    screen.switchTab('recruit');
    assert.equal(screen.tab, 'recruit');
    assert.equal(screen.purchase('miner'), false);
    assert.equal(screen.purchase('capacity'), false);
    screen.switchTab('research');
    assert.equal(screen.purchase('base'), false);
    let payout = 0;
    screen.refresh = () => { payout += m.claimObjective(); };
    for (let i = 0; i < 130 && !screen.opening; i++) screen.update(0.1);
    assert.ok(m.hp >= 8 && m.hp < 8.11);
    assert.equal(screen.opening.cue, 'repaired');
    const beforeSupport = m.ore;
    const pausedTime = m.time;
    advanceGuide(screen, 'support');
    near(m.ore, beforeSupport + 300);
    assert.equal(screen.baseRevealed, false);
    advanceGuide(screen, 'base');
    assert.equal(screen.baseRevealed, true);
    near(m.time, pausedTime);
    assert.ok(screen.guideTap('base'));
    assert.equal(m.levels.base, 2);
    near(m.ore, beforeSupport + 200);
    for (let i = 0; i < 30; i++) screen.update(0.1);
    assert.ok(screen.opening.showingUnlocks);
    near(m.time, pausedTime);
    advanceGuide(screen, 'recruit');
    assert.equal(screen.tab, 'research');
    assert.equal(screen.minerRevealed, false);
    assert.equal(screen.guideTap('miner'), false);
    assert.ok(screen.guideTap('recruit'));
    assert.equal(screen.minerRevealed, true);
    assert.equal(screen.tab, 'recruit');
    assert.equal(payout, m.kills >= 50 ? 100 : 0);
    assert.equal(screen.opening.target, 'miner');
    assert.equal(screen.guideTap('capacity'), false);
    const beforeMiner = m.ore;
    assert.ok(screen.guideTap('miner'));
    near(m.ore, beforeMiner - 75);
    assert.equal(m.oreRate, 2);
    assert.equal(m.population, 2);
    advanceGuide(screen, 'farewell');
    advanceGuide(screen, undefined);
    assert.equal(screen.opening, undefined);
    screen.populationNotice = { active: false };
    assert.equal(screen.purchase('rifle'), false);
    assert.ok(screen.populationNotice.active);
    near(m.ore, beforeMiner - 75 + (m.time - pausedTime) * m.oreRate);
    const time = m.time;
    screen.update(1.4);
    assert.ok(m.time > time);
    assert.ok(screen.populationNotice.active);
    screen.update(0.1);
    assert.equal(screen.populationNotice.active, false);
    m.ore += 500;
    assert.ok(screen.purchase('capacity'));
    assert.ok(screen.purchase('rifle'));
    assert.equal(m.population, 3);
    assert.equal(screen.recoveryPending, false);
    screen.speed = 1;
    screen.update(0.1);
    assert.equal(screen.opening, undefined);
    assert.ok(screen.fieldControls.active);
    assert.ok(m.hp > 0);
});

function advanceGuide(screen, cue) {
    for (let i = 0; i < 40 && screen.opening?.cue !== cue; i++) screen.update(0.1);
    assert.equal(screen.opening?.cue, cue);
}

for (const early of ['none', 'rifle']) {
    test('Free purchases during repair and separate kill reward: ' + early, () => {
        const m = Defense.firstBattle();
        m.applyPermanentUpgrades(new Defense());
        const screen = openingBattle(960, m);
        screen.opening = undefined;
        m.wave = 2;
        m.hp = 2;
        m.buy('rifle');
        m.ore += 500;
        screen.checkRecovery();
        for (const key of ['research', 'armor', 'repair']) assert.ok(screen.guideTap(key));
        screen.update(0);
        assert.ok(screen.purchase('repair'));
        screen.switchTab('recruit');
        assert.equal(screen.purchase('miner'), false);
        assert.equal(screen.purchase('capacity'), false);
        if (early === 'rifle') assert.ok(screen.purchase('rifle'));
        assert.equal(screen.purchase('base'), false);
        m.hp = 7.99;
        screen.checkRecovery();
        assert.equal(screen.opening, undefined);
        m.hp = 8;
        screen.checkRecovery();
        advanceGuide(screen, 'base');
        assert.equal(m.objective.progress, 0);
        assert.ok(screen.guideTap('base'));
        advanceGuide(screen, 'recruit');
        assert.ok(screen.guideTap('recruit'));
        if (early === 'rifle') {
            assert.equal(screen.opening.target, 'capacity');
            assert.ok(screen.guideTap('capacity'));
        }
        assert.ok(screen.guideTap('miner'));
        advanceGuide(screen, 'mining');
        advanceGuide(screen, 'farewell');
        advanceGuide(screen, undefined);
        assert.equal(m.levels.miner, 1);
        assert.equal(screen.recoveryPending, false);
        m.advanceObjective('kills', 49);
        assert.equal(m.claimObjective(), 0);
        m.advanceObjective('kills', 1);
        assert.equal(m.claimObjective(), 100);
        assert.equal(m.claimObjective(), 0);
    });
}

test('Ordinary battles never interrupt play for research or a second hire', () => {
    const screen = openingBattle(960, battle(), false);
    const m = screen.model;
    assert.equal(screen.opening, undefined);
    assert.ok(screen.purchase('rifle'));
    m.ore = 500;
    m.wave = 2;
    screen.update(0.1);
    assert.equal(screen.opening, undefined);
    assert.equal(screen.recoveryPending, false);
    assert.equal(m.levels.rifle, 1);
    assert.ok(screen.purchase('rifle'));
});

test('Default startup ignores test grants and saves normal progress separately from test and original profiles', () => {
    const storage = profileStorage();
    const original = 'border-outpost.upgrades.v1';
    const testKey = 'cute.upgrades.v1.test-unlocks';
    const saved = JSON.stringify({ blueprints: 435, bestClearedWave: 88 });
    storage.set(original, saved);
    const testSave = JSON.stringify({ bestClearedWave: 100, blueprints: 999, units: { rifle: 50 },
        accessories: { levels: { mine: 5 }, equipped: ['mine'], tickets: 100 } });
    storage.set(testKey, testSave);
    const local = collectionLoader(storage);
    const { Outpost } = local('./Outpost');
    const { buildingKeys } = local('./Buildings');
    function launch() {
        const home = new Outpost();
        home.feedback.load = home.loadArt = home.layout = () => {};
        home.start();
        return home;
    }
    const home = launch();
    assert.deepEqual([home.bestClearedWave, home.clearedWaves, home.profile.ore, home.blueprints,
        home.shop.diamonds, home.accessories.tickets, home.archives.tokens], [0, 0, 500, 0, 100, 0, 0]);
    for (const key of buildingKeys) assert.equal(home.profile.levels[key], key === 'base' ? 1 : 0, key);
    assert.ok(accessoryKeys.every(key => !home.accessories.level(key)));
    assert.deepEqual(home.accessories.equipped, []);
    assert.deepEqual(home.profile.unitUpgrades, {});
    assert.deepEqual(home.profile.unitOptions, ['rifle']);
    assert.equal(home.requiredWaveForPage('建筑'), 10);
    assert.equal(home.requiredWaveForPage('哨兵'), 50);
    assert.equal(home.requiredWaveForPage('档案'), 80);
    home.navigate('建筑');
    home.navigate('哨兵');
    home.navigate('档案');
    assert.equal(home.homeTab, undefined);
    home.startBattle();
    const game = home.battle.model;
    assert.deepEqual([game.ore, game.oil, game.oilUnlocked, game.population, game.capacity], [100, 0, false, 0, 2]);
    assert.deepEqual(game.squad, []);
    assert.equal(game.repair, 0);
    assert.equal(game.cost('rifle').ore, 25);
    assert.deepEqual(game.accessories.slots, []);
    assert.deepEqual(game.researchOptions, ['base', 'armor', 'repair']);
    home.blueprints = 57;
    assert.equal(home.saveProfile(), true);
    assert.equal(JSON.parse(storage.get('cute.upgrades.v1')).blueprints, 57);
    assert.equal(launch().blueprints, 57);
    assert.equal(storage.get(testKey), testSave);
    assert.equal(storage.get(original), saved);
});

test('Home tabs share the entire footer equally and keep their positions through unlocks', () => {
    const local = collectionLoader();
    const { Outpost } = local('./Outpost');
    const { battlefieldWidth } = local('./Defense');
    const visuals = local('./Visuals');
    const tabs = ['商店', '建筑', '升级', '哨兵', '档案'];
    const width = battlefieldWidth / tabs.length;
    const home = new Outpost();
    home.ui = { picture() {}, panel() {}, icon: () => ({}) };
    for (const [best, testUnlocks] of [[0, false], [10, false], [50, false], [79, false], [80, false], [0, true]]) {
        home.bestClearedWave = best;
        home.testUnlocks = testUnlocks;
        const labels = [], buttons = [];
        visuals.label = (_, title, center) => { if (tabs.includes(title)) labels.push([title, center]); };
        visuals.button = (_, title, x, y, w) => buttons.push([title, x, w]);
        home.makeNavigation({}, 0);
        assert.deepEqual(labels, tabs.map((tab, i) => [tab, (i + 0.5) * width]));
        assert.deepEqual(buttons, tabs.map((tab, i) => [tab, i * width, width])
            .filter(([tab]) => testUnlocks || best >= ({ 建筑: 10, 哨兵: 50, 档案: 80 }[tab] ?? 0)));
    }
});

function buttonFixture() {
    class Node {
        static EventType = { TOUCH_START: 'start', TOUCH_END: 'end', TOUCH_CANCEL: 'cancel' };
        activeInHierarchy = true;
        handlers = {};
        addChild(child) { child.parent = this; }
        setPosition() {}
        addComponent() { return { setContentSize() {}, setAnchorPoint() {} }; }
        on(name, run) { this.handlers[name] = run; }
    }
    return { Node, ...gameLoader({ Node, Layers: { Enum: { UI_2D: 1 } } })('./Visuals') };
}

test('Button feedback follows confirmed releases, survives layout replacement and ignores scroll cancellation', () => {
    const { Node, button, buttonFeedback } = buttonFixture();
    const screen = new Node(), row = new Node();
    screen.addChild(row);
    const face = { isValid: true, node: { scale: { x: 0.58 }, setScale(s) { this.scale.x = s; } } };
    const calls = [];
    buttonFeedback.set(screen, target => {
        assert.equal(target.node.scale.x, 0.58);
        calls.push('capture');
        return () => calls.push('flash');
    });
    let enabled = false;
    const tap = button(row, '购买', 0, 0, 86, 52, () => {
        calls.push('action');
        if (!enabled) return false;
        screen.activeInHierarchy = false;
    }, face).handlers;
    const touch = { getID: () => 0 };
    tap.start(touch);
    tap.cancel(touch);
    tap.end(touch);
    assert.deepEqual(calls, []);
    tap.start(touch);
    tap.end(touch);
    assert.deepEqual(calls, ['capture', 'action']);
    calls.length = 0;
    enabled = true;
    tap.start(touch);
    tap.end(touch);
    tap.end(touch);
    assert.deepEqual(calls, ['capture', 'action', 'flash']);
});

test('Battle hold buys once per step, never buys on release after repeating and stops on failure or cancel', () => {
    const { Node, button, ButtonHold } = buttonFixture();
    const hold = new ButtonHold();
    const game = battle();
    game.ore = 10 + 18 + 26 + 34;
    const buy = button(new Node(), '研究', 0, 0, 86, 52, () => !game.buy('armor'), undefined, hold).handlers;
    const touch = { getID: () => 0 };
    buy.start(touch);
    hold.update(0.39);
    assert.equal(game.levels.armor, 0);
    buy.end(touch);
    assert.equal(game.levels.armor, 1);
    buy.start(touch);
    for (let i = 0; i < 24; i++) hold.update(1 / 60);
    assert.equal(game.levels.armor, 2);
    hold.update(0.16);
    assert.equal(game.levels.armor, 3);
    buy.end(touch);
    assert.equal(game.levels.armor, 3);
    buy.start(touch);
    hold.update(0.4);
    assert.equal(game.ore, 0);
    hold.update(0.16);
    assert.equal(hold.active, false);
    game.ore = 1000;
    hold.update(0.4);
    buy.end(touch);
    assert.equal(game.levels.armor, 4);
    buy.start(touch);
    hold.update(0.4);
    buy.cancel(touch);
    hold.update(0.4);
    buy.end(touch);
    assert.equal(game.levels.armor, 5);
});

test('Available prices share outlined text and can return to the muted state on the same label', () => {
    const { paymentButtons, styleButtonLabel, color } = collectionLoader()('./Visuals');
    const caption = {};
    for (const [name, skin] of Object.entries(paymentButtons)) {
        if (name === 'disabled') continue;
        styleButtonLabel(caption, skin);
        assert.equal(caption.color, color('#ffffff'), name);
        assert.equal(caption.enableOutline, true, name);
        assert.equal(caption.outlineColor, color('#000000'), name);
        assert.ok(caption.outlineWidth > 0, name);
        styleButtonLabel(caption, paymentButtons.disabled);
        assert.equal(caption.enableOutline, false, name);
        assert.equal(caption.color, color(paymentButtons.disabled.text), name);
    }
    assert.equal(paymentButtons.gold.plate, paymentButtons.research.plate);
    assert.equal(paymentButtons.free.plate, paymentButtons.recruit.plate);
    assert.equal(paymentButtons.ad.plate, paymentButtons.free.plate);
});

test('Fragment controls show one max-level state and only allow affordable upgrades', () => {
    const { Visuals } = collectionLoader()('./Visuals');
    const render = (level, count, cost) => {
        const calls = [];
        const ui = {
            fragmentProgress(_, have, need) { calls.push([have, need]); },
            action(_, title, skin, x, y, w, h, run) { calls.push([title, !!run]); },
        };
        Visuals.prototype.fragmentUpgrade.call(ui, {}, 646, level, count, cost, '强化', () => {});
        return calls;
    };
    assert.deepEqual(render(0, 0, 1), [[0, 1], ['激活', false]]);
    assert.deepEqual(render(0, 1, 1), [[1, 1], ['激活', true]]);
    assert.deepEqual(render(1, 6, 5), [[6, 5], ['升级', true]]);
    assert.deepEqual(render(5, 0, 0), [['已满级', false]]);
});

test('Reward popups center partial rows and keep every item inside the frame', () => {
    const local = collectionLoader();
    const { rewardPopup, resourceItems } = local('./RewardPanel');
    const visuals = local('./Visuals');
    const resources = resourceItems({ blueprints: 15, gold: 0, archiveTokens: 1 });
    assert.deepEqual(resources.map(item => item.name), ['图纸', '密钥']);
    let bounds;
    visuals.nodeAt = (_, name, x, y, w, h) => ({ name, x, y, w, h });
    visuals.label = () => {};
    const ui = {
        overlay(parent, name, width, height, frame) { bounds = frame; return {}; },
        panel() {}, icon() {},
    };
    for (let count = 1; count <= 15; count++) {
        const items = Array.from({ length: count }, () => resources[0]);
        const { tiles } = rewardPopup(ui, {}, 890, '领取', '奖励', items, () => {});
        const [x, y, width, height] = bounds;
        assert.equal(x * 2 + width, 540);
        assert.equal(y * 2 + height, 890);
        assert.equal(tiles.length, count);
        for (const { tile } of tiles) {
            assert.ok(tile.x >= x && tile.x + tile.w <= x + width);
            assert.ok(tile.y >= y && tile.y + tile.h <= y + height);
        }
        for (const row of new Set(tiles.map(item => item.y))) {
            const cards = tiles.filter(card => card.y === row);
            assert.equal(cards[0].x + cards.at(-1).x, 540);
            assert.ok(cards.every((card, i) => !i || card.x - cards[i - 1].x >= card.tile.w));
        }
    }
});

test('Archive draws cap fragments, merge duplicates and charge only for usable draws', () => {
    const { ArchiveCollection, archiveKeys } = load('./Archives');
    const book = new ArchiveCollection();
    book.restore(undefined);
    assert.equal(book.tokens, 0);
    book.tokens = 1;
    const rolls = [0, 0.2];
    assert.deepEqual(book.draw(1, () => rolls.shift()), [{ key: 'cooldown', amount: 1 }]);
    assert.equal(book.level('cooldown'), 0);
    assert.equal(book.upgrade('cooldown'), true);
    assert.equal(book.upgrade('cooldown'), false);
    book.tokens = 600;
    const rewards = book.draw(book.batchSize, () => 0);
    assert.equal(rewards.length, 15);
    assert.equal(book.tokens, 600 - 17 - 14 * 18);
    assert.equal(book.availableDraws, 0);
    for (const key of archiveKeys) {
        while (book.level(key) < 5) assert.equal(book.upgrade(key), true);
        assert.equal(book.fragments(key), 0);
        assert.equal(book.upgrade(key), false);
    }
    assert.deepEqual(book.draw(1), []);
    const saved = new ArchiveCollection();
    saved.restore(book.save);
    assert.deepEqual(saved.save, book.save);
});

test('Daily archive draws require the free draw first and preserve keys across saves and midnight', () => {
    const { ArchiveCollection } = load('./Archives');
    const book = new ArchiveCollection();
    book.restore({ tokens: 0 });
    const today = new Date(2026, 11, 27, 23, 59);
    const tomorrow = new Date(2026, 11, 28);
    const roll = () => 0;
    assert.deepEqual(book.drawDaily(true, today, roll), []);
    assert.equal(book.drawDaily(false, today, roll).length, 1);
    assert.deepEqual(book.drawDaily(false, today, roll), []);
    const restored = new ArchiveCollection();
    restored.restore(book.save);
    for (let i = 0; i < 3; i++) assert.equal(restored.drawDaily(true, today, roll).length, 1);
    assert.deepEqual(restored.drawDaily(true, today, roll), []);
    assert.equal(restored.tokens, 0);
    assert.equal(restored.fragments('cooldown'), 8);
    assert.deepEqual(restored.drawDaily(true, tomorrow, roll), []);
    assert.equal(restored.drawDaily(false, tomorrow, roll).length, 1);
    assert.equal(restored.tokens, 0);
});

test('Diamond draws charge only when a collection has no tokens and rewards save successfully', () => {
    const { Outpost } = collectionLoader()('./Outpost');
    const home = new Outpost();
    home.loadProfile();
    home.bestClearedWave = 80;
    home.shop.creditDiamonds(100);
    for (const collection of [home.archives, home.accessories]) {
        const price = 100;
        const draw = () => home.changeCollection(collection, () => collection.drawWithDiamonds(() => 0).length > 0, 'upgrade', price);
        const before = home.shop.diamonds;
        collection.tokens = 1;
        assert.equal(draw(), false);
        collection.tokens = 0;
        assert.equal(draw(), true);
        assert.equal(home.shop.diamonds, before - price);
        assert.equal(collection.tokens, 0);
        const saved = collection.save;
        const save = home.saveProfile;
        home.saveProfile = () => false;
        assert.equal(draw(), false);
        assert.deepEqual(collection.save, saved);
        assert.equal(home.shop.diamonds, before - price);
        home.saveProfile = save;
    }
});

test('Shop hours grant gold at the current hourly rate without consuming accrued time', () => {
    const { Outpost } = collectionLoader()('./Outpost');
    const home = new Outpost();
    home.layout = () => {};
    home.loadProfile();
    home.bestClearedWave = 25;
    home.profile.levels.waveGold = 2;
    home.accrueOfflineTime(0, 30 * 60_000);
    const gold = home.profile.ore;
    home.purchaseShopItem(2, home.shop.offers(2)[0]);
    assert.equal(home.profile.ore, gold + 600);
    assert.equal(home.offlineGold, 150);
    assert.equal(home.offlineTime, 30 * 60_000);
    const fragment = home.shop.offers(0).find(offer => offer.kind === 'fragment');
    home.purchaseShopItem(0, fragment);
    assert.equal(home.accessories.fragments(home.rewardFragment), 1);
    assert.equal(home.shop.diamonds, 100 - fragment.price);
});

test('Archives unlock after clearing wave 80, retaining banked keys and previously earned bonuses', () => {
    const { Outpost } = collectionLoader()('./Outpost');
    const prior = new Outpost();
    prior.loadProfile();
    prior.bestClearedWave = 79;
    prior.clearedWaves = 500;
    prior.archives.restore({ tokens: 4, levels: { cooldown: 2, mineralRate: 1 }, fragments: { cooldown: 2 } });
    assert.equal(prior.saveProfile(), true);

    const home = new Outpost();
    home.layout = () => {};
    home.loadProfile();
    home.navigate('档案');
    assert.equal(home.homeTab, undefined);
    assert.equal(home.changeCollection(home.archives, () => assert.fail('Locked draw ran'), 'upgrade', 100), false);
    assert.equal(home.shop.diamonds, 100);
    assert.equal(home.archives.tokens, 4);
    assert.deepEqual(home.activeArchiveLevels, {});
    home.startBattle();
    const { model, actions } = home.battle;
    assert.equal(model.archive.cooldown, 0);
    assert.equal(model.archive.mineralRate, 0);
    model.wave = 80;
    model.roundRemaining = 0;
    model.remaining = 0;
    model.enemies = [target()];
    home.recordBattleProgress(model);
    assert.equal(home.bestClearedWave, 79);
    assert.deepEqual(home.activeArchiveLevels, {});
    model.enemies = [];
    assert.equal(actions.settle().archiveTokens, 2); // One starter key and the wave 80 drop.
    assert.equal(home.bestClearedWave, 80);
    assert.equal(model.archive.cooldown, 0);

    const unlocked = new Outpost();
    unlocked.layout = () => {};
    unlocked.loadProfile();
    unlocked.navigate('档案');
    assert.equal(unlocked.homeTab, '档案');
    assert.equal(unlocked.archives.tokens, 6);
    assert.equal(unlocked.archives.fragments('cooldown'), 2);
    assert.deepEqual(unlocked.activeArchiveLevels, prior.archives.levels);
    assert.equal(unlocked.changeCollection(unlocked.archives, () => unlocked.archives.draw(1).length > 0), true);
    assert.equal(unlocked.archives.tokens, 5);
    unlocked.startBattle();
    near(unlocked.battle.model.archive.cooldown, 0.08);
    near(unlocked.battle.model.archive.mineralRate, 0.08);
});

test('Keys survive shopping, activation, battle settlement and failed writes', () => {
    const local = collectionLoader();
    const { Outpost } = local('./Outpost');
    const home = new Outpost();
    home.layout = () => {};
    home.loadProfile();
    const { archives, shop } = home;
    home.bestClearedWave = 80;
    home.grantUnlockGifts();
    shop.creditDiamonds(100);
    const diamonds = shop.diamonds;
    const keyOffer = shop.offers(0).find(offer => offer.kind === 'archiveTokens');
    home.purchaseShopItem(0, keyOffer);
    assert.equal(shop.diamonds, diamonds - keyOffer.price);
    assert.equal(archives.tokens, 2);
    assert.equal(home.changeCollection(archives, () => archives.draw(1, () => 0).length > 0), true);
    assert.equal(home.changeCollection(archives, () => archives.upgrade('cooldown')), true);
    home.startBattle();
    const { model, actions } = home.battle;
    near(model.archive.cooldown, 0.04);
    model.wave = 10;
    assert.equal(model.settlement.archiveTokens ?? 0, 0);
    model.wave = 11;
    assert.equal(model.settlement.archiveTokens, 1);
    model.wave = 21;
    assert.equal(actions.settle().archiveTokens, 2);
    assert.equal(archives.tokens, 3);
    const next = new Outpost();
    next.loadProfile();
    assert.deepEqual(next.archives.save, archives.save);
    next.saveProfile = () => false;
    next.purchaseShopItem(0, next.shop.offers(0).find(offer => offer.kind === 'tickets'));
    assert.equal(next.shop.diamonds, shop.diamonds);
    assert.equal(next.changeCollection(next.archives, () => next.archives.draw(1).length > 0), false);
    assert.deepEqual(next.archives.save, archives.save);
});

test('Archive production, formation speed and boss recharge stack with the active sentries', () => {
    const game = battle({ base: 2, goldMine: 2 }, ['mine', 'haste'], {},
        { cooldown: 5, bossRecharge: 2, combinedArms: 5, mineralRate: 5 });
    near(game.oreRate, 2.8);
    near(game.oilRate, 1);
    assert.equal(game.buy('rifle'), '');
    const gear = game.accessories;
    near(gear.speed(game.squad[0]), 1);
    game.levels.tank = 2;
    near(gear.speed(game.squad[0]), 1.1);
    game.levels.fighter2 = 1;
    near(gear.speed(game.squad[0]), 1.2);
    near(gear.slots[0].remaining, 8);
    const before = gear.slots.map(slot => slot.remaining);
    game.wave = 20;
    game.enemies = [target({ hp: 0, boss: 'reaper' })];
    simulate(game, 1 / 60);
    gear.slots.forEach((slot, i) => near(slot.remaining, before[i] - 2 - 1 / 60));
});

test('Flawless rewards remember healed damage and random research works without sentries', () => {
    const game = battle({}, [], {}, { flawless: 1, research: 5 });
    game.wave = 1;
    for (const hit of [false, true, false]) {
        if (hit) {
            game.attackBase(target({ wave: 20 }), 1);
            game.hp = game.maxHp;
        }
        const wave = game.wave, balance = game.ore;
        game.roundRemaining = 1 / 60;
        game.remaining = 0;
        simulate(game, 1 / 60);
        near(game.ore - balance, game.oreRate / 60 + (hit ? 0 : 25));
        assert.equal(game.levels.armor, wave);
        assert.equal(game.levels.base, 1);
    }
});

test('Emergency repairs prevent one lethal hit and preserve the immunity window across restore', () => {
    const game = battle({}, [], {}, { rescue: 2 });
    const strike = target({ wave: 20, damage: 100 });
    game.time = 1;
    game.wave = 20;
    game.attackBase(strike, 1);
    near(game.hp, game.maxHp * 0.2);
    const restored = new Defense(() => 0);
    restored.restore(game.serialize());
    near(restored.archive.rescue, 0.2);
    restored.time += 1.99;
    restored.attackBase(strike, 1);
    near(restored.hp, game.hp);
    restored.time += 0.02;
    restored.attackBase(strike, 1);
    assert.equal(restored.lost, true);
});

test('Tickets can be bought, earned every ten completed rounds, and drawn into saved level-five gear', () => {
    const { Outpost } = collectionLoader()('./Outpost');
    const outpost = new Outpost();
    outpost.layout = () => {};
    outpost.loadProfile();
    const gear = outpost.accessories;
    outpost.bestClearedWave = 50;
    assert.equal(gear.equip('mine'), false);
    const diamonds = outpost.shop.diamonds;
    const chip = outpost.shop.offers(0).find(offer => offer.kind === 'tickets');
    outpost.purchaseShopItem(0, chip);
    assert.equal(outpost.shop.diamonds, diamonds - chip.price);
    assert.equal(gear.tickets, 1);
    assert.deepEqual(gear.draw(1, () => 0), [{ key: 'mine', amount: 2 }]);
    assert.equal(gear.upgrade('mine'), true);
    assert.equal(gear.equip('mine'), true);
    assert.equal(gear.fragments('mine'), 1);
    gear.tickets = 37;
    assert.deepEqual(gear.draw(37, () => 0), [{ key: 'mine', amount: 73 }]);
    for (const cost of [5, 12, 22, 35]) {
        assert.equal(gear.upgradeCost('mine'), cost);
        assert.equal(gear.upgrade('mine'), true);
    }
    assert.equal(gear.level('mine'), 5);
    assert.equal(gear.upgrade('mine'), false);
    outpost.saveProfile();
    const restored = new Outpost();
    restored.loadProfile();
    assert.deepEqual(restored.accessories.save, gear.save);
    assert.ok(accessoryKeys.every(key => key === 'mine' || restored.accessories.level(key) === 0));
    assert.equal(restored.accessories.level('mine'), 5);
    assert.deepEqual(restored.accessories.equipped, ['mine']);

    for (const roll of [0, 0.9]) {
        const game = new Defense(() => 0, () => roll);
        game.applyPermanentUpgrades(outpost.profile, gear.equipped, gear.levels, {}, outpost.bestClearedWave);
        game.wave = 9;
        game.roundRemaining = 1 / 60;
        simulate(game, 1 / 60);
        assert.equal(game.settlement.tickets ?? 0, 0);
        game.remaining = 0;
        game.roundRemaining = 1 / 60;
        simulate(game, 1 / 60);
        assert.equal(game.settlement.tickets ?? 0, roll === 0 ? 1 : 0);
        assert.equal(game.accessories.slots[0].level, 5);
    }
});

test('Tactical Command enters the pool with aircraft ultimates and keeps legacy progress', () => {
    const { AccessoryCollection } = load('./AccessoryCollection');
    const gear = new AccessoryCollection();
    const levels = Object.fromEntries(accessoryKeys.map(key => [key, 5]));
    gear.restore({ equipped: ['ultimate'], levels: { ...levels, ultimate: 2 }, fragments: { ultimate: 3 }, tickets: 1 });
    assert.deepEqual(gear.equipped, ['ultimate']);
    assert.equal(gear.level('ultimate'), 2);
    assert.equal(gear.fragments('ultimate'), 3);
    assert.equal(gear.grantRandomFragment(), 'ultimate');
    const fresh = new AccessoryCollection();
    fresh.tickets = fresh.availableDraws;
    const rewards = fresh.draw(fresh.batchSize, () => 0);
    assert.deepEqual(rewards.map(row => row.key), accessoryKeys);
    assert.ok(rewards.every(row => row.amount === 75));
});

test('Permanent reward research rolls bonuses only on completed rounds and preserves them on restore', () => {
    const keys = ['waveGold', 'waveBlueprintChance', 'waveChipChance', 'waveDiamondChance'];
    const profile = new Defense(() => 0);
    const legacy = JSON.parse(profile.serialize());
    for (const key of keys) delete legacy.levels[key];
    legacy.ore = 1000;
    profile.restore(JSON.stringify(legacy));
    const visible = best => keys.filter(key => profile.permanentResearchOptions(best).includes(key));
    for (const wave of [0, 9]) assert.deepEqual(visible(wave), ['waveGold', 'waveDiamondChance']);
    for (const wave of [10, 49]) assert.deepEqual(visible(wave), ['waveGold', 'waveBlueprintChance', 'waveDiamondChance']);
    assert.deepEqual(visible(50), keys);
    for (const key of keys) {
        assert.equal(profile.levels[key], 0);
        assert.equal(profile.buy(key), '');
    }
    assert.equal(profile.ore, 300);
    assert.equal(profile.description('waveGold'), '11');
    assert.equal(profile.description('waveDiamondChance'), '1%');
    const savedProfile = new Defense(() => 0);
    savedProfile.restore(profile.serialize());
    const rolls = [0, 0.01, 0, 0.01, 0, 0.01];
    const game = new Defense(() => 0, () => rolls.shift());
    game.applyPermanentUpgrades(savedProfile, [], {}, {}, 50);
    for (const key of keys) {
        assert.equal(game.researchOptions.includes(key), false);
        assert.equal(game.buy(key), '仅可在局外升级');
    }
    game.wave = 1;
    assert.deepEqual(game.settlement, { gold: 0, blueprints: 0 });
    for (let i = 0; i < 2; i++) {
        game.remaining = 0;
        game.roundRemaining = 1 / 60;
        simulate(game, 1 / 60);
    }
    const expected = { gold: 22, blueprints: 1, tickets: 1, diamonds: 1 };
    assert.deepEqual(game.settlement, expected);
    assert.equal(rolls.length, 0);
    const restored = new Defense(() => 0, () => assert.fail('Restore must not reroll rewards'));
    restored.restore(game.serialize());
    assert.deepEqual(restored.settlement, expected);
    profile.ore = 1_000_000;
    for (const [key, cap, last, total] of [
        ['waveGold', 20, 2180, 21900],
        ['waveBlueprintChance', 10, 1950, 10500],
        ['waveChipChance', 5, 2200, 6000],
        ['waveDiamondChance', 10, 2500, 13750],
    ]) {
        profile.levels[key] = 0;
        const before = profile.ore;
        for (let i = 1; i < cap; i++) assert.equal(profile.buy(key), '');
        assert.deepEqual(profile.cost(key), { ore: last, oil: 0 });
        assert.equal(profile.buy(key), '');
        assert.equal(before - profile.ore, total);
        assert.equal(profile.levels[key], cap);
        const gold = profile.ore;
        assert.ok(profile.blockage(key));
        assert.ok(profile.buy(key));
        assert.equal(profile.ore, gold);
        assert.equal(profile.levels[key], cap);
    }
});

test('Pre-release balances and levels survive loading while rewards respect current caps', () => {
    const legacy = new Defense();
    legacy.ore = 123456;
    Object.assign(legacy.levels, { waveGold: 30, waveBlueprintChance: 80, waveDiamondChance: 99, waveChipChance: 50 });
    const profile = new Defense();
    profile.restore(legacy.serialize());
    assert.equal(profile.goldPerWave, 30);
    for (const [key, saved, text] of [
        ['waveGold', 30, '30'], ['waveBlueprintChance', 80, '10%'],
        ['waveDiamondChance', 99, '10%'], ['waveChipChance', 50, '5%'],
    ]) {
        assert.equal(profile.description(key), text);
        assert.ok(profile.buy(key));
        assert.equal(profile.levels[key], saved);
    }
    assert.equal(profile.ore, 123456);
});

test('Six-slot saves keep the first five sentinels and fill gaps from the retired sixth socket', () => {
    const { AccessoryCollection } = load('./AccessoryCollection');
    const gear = new AccessoryCollection();
    const levels = { mine: 1, net: 2, slow: 1, shield: 2, heal: 3, boost: 4 };
    const equipped = Object.keys(levels);
    gear.restore({ levels, equipped, fragments: { boost: 9 }, tickets: 7 });
    assert.deepEqual(gear.loadout, ['mine', 'net', 'slow', 'shield', 'heal']);
    assert.equal(gear.equip('boost'), false);
    assert.equal(gear.equip('heal'), false);
    assert.equal(gear.equip('heal', 4), false);
    assert.equal(gear.equip('boost', 5), false);
    assert.equal(gear.level('heal'), 3);
    assert.equal(gear.level('boost'), 4);
    assert.equal(gear.fragments('boost'), 9);
    assert.equal(gear.tickets, 7);
    assert.equal(gear.equip('heal', 2), true);
    assert.deepEqual(gear.loadout, ['mine', 'net', 'heal', 'shield', 'slow']);
    gear.restore({ levels, equipped: [null, 'net', null, 'shield', 'heal', 'boost'] });
    assert.deepEqual(gear.loadout, ['boost', 'net', null, 'shield', 'heal']);
    gear.restore(JSON.parse(JSON.stringify(gear.save)));
    assert.deepEqual(gear.loadout, ['boost', 'net', null, 'shield', 'heal']);
    gear.restore({ levels, equipped: ['mine', null, null, null, 'mine', 'chance'] });
    assert.deepEqual(gear.loadout, ['mine', null, null, null, null]);
    gear.restore({ levels, equipped: equipped.slice(0, 4) });
    assert.equal(gear.equip('heal', 4), true);
    gear.restore(JSON.parse(JSON.stringify(gear.save)));
    assert.deepEqual(gear.loadout, equipped.slice(0, 5));
    assert.equal(battle({}, gear.loadout, levels).accessories.slots[4].socket, 4);
});

test('Socket moves, swaps, replacements and empty orbit positions survive reload', () => {
    const { AccessoryCollection } = load('./AccessoryCollection');
    const gear = new AccessoryCollection();
    gear.restore({ tickets: 2, equipped: ['mine', 'net'], levels: { mine: 1, net: 2, slow: 1 } });
    assert.equal(gear.equip('mine', 3), true);
    assert.equal(gear.equip('net', 3), true);
    assert.equal(gear.equip('slow', 1), true);
    assert.equal(gear.equip('heal', 0), false);
    assert.equal(gear.unequip('slow'), true);
    gear.restore(JSON.parse(JSON.stringify(gear.save)));
    assert.deepEqual(gear.equipped, ['net']);
    assert.equal(gear.loadout[3], 'net');
    const game = battle({}, gear.loadout, gear.levels);
    assert.equal(game.accessories.slots[0].socket, 3);
    assert.equal(game.accessories.slots[0].level, 2);
});

test('Daily fabrication allows one free craft followed by three ad crafts, independent of chips', () => {
    const { AccessoryCollection } = load('./AccessoryCollection');
    const gear = new AccessoryCollection();
    gear.tickets = 7;
    const today = new Date(2026, 11, 31, 23, 59);
    const next = new Date(2027, 0, 1);
    const craft = ad => gear.craftDaily(ad, today, () => 0).length;
    assert.equal(craft(true), 0);
    assert.equal(craft(false), 1);
    assert.equal(craft(false), 0);
    assert.equal(craft(true), 1);
    gear.restore(gear.save);
    assert.equal(craft(true), 1);
    assert.equal(craft(true), 1);
    assert.equal(craft(true), 0);
    assert.equal(gear.fragments('mine'), 8);
    assert.equal(gear.tickets, 7);
    const oneFragment = () => {
        let chooseSentinel = true;
        return () => {
            const roll = chooseSentinel ? 0 : 0.2;
            chooseSentinel = !chooseSentinel;
            return roll;
        };
    };
    assert.deepEqual(gear.craftDaily(false, next, oneFragment()), [{ key: 'mine', amount: 1 }]);
    assert.equal(gear.dailyUsed(next), 1);
    assert.equal(gear.draw(0).length, 0);
    assert.equal(gear.draw(1.5).length, 0);
    assert.deepEqual(gear.draw(gear.batchSize, oneFragment()), [{ key: 'mine', amount: 7 }]);
    assert.equal(gear.tickets, 0);
    const remaining = gear.availableDraws;
    gear.tickets = remaining + 11;
    const { accessoryKeys } = load('./Accessories');
    const pool = accessoryKeys.filter(key => gear.inPool(key));
    const neededChips = pool.reduce((n, key) => n + Math.ceil((75 - gear.fragments(key)) / 2), 0);
    const all = gear.draw(gear.batchSize, () => 0);
    assert.equal(all.reduce((n, item) => n + item.amount, 0), remaining);
    assert.ok(pool.every(key => gear.fragments(key) === 75));
    assert.equal(gear.tickets, remaining + 11 - neededChips);
    assert.equal(gear.craftDaily(true, next).length, 0);
    assert.equal(gear.dailyUsed(next), 1);
});
