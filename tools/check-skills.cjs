// Exercise the real battle loop without an editor, Cocos runtime or build artifacts.
const assert = require('node:assert/strict');
const { test } = require('node:test');
const load = require('./load-game.cjs').gameLoader();

const { Defense, upgrades, isSoldierKind } = load('./Defense');
const { skillsFor } = load('./UnitSkills');
const { abilityFrames } = load('./SpriteSheet');
const kinds = Object.keys(upgrades).filter(isSoldierKind);
const near = (actual, expected, context = '') => assert.ok(Math.abs(actual - expected) < 1e-7,
    context + ' expected ' + expected + ', got ' + actual);
const air = { airborne: true, kind: 'runner' };

// Work with stationary targets and a pending spawn so kills don't also trigger end-of-wave income.
function arena(kind, level) {
    const model = new Defense(() => 0);
    model.unitUpgrades[kind] = level;
    model.wave = 12;
    model.remaining = 1;
    model.timer = 500;
    const unit = { kind, x: 55, y: 0, postAngle: 0, facing: 0, cooldown: 0 };
    model.squad = [unit];
    const stats = model.unitCombatStats(kind);
    const power = stats.damage;
    let id = 0;
    const add = (dx, y = 0, options = {}) => {
        const enemy = { id: ++id, kind: 'crawler', x: unit.x + dx, y, hp: 1e5, maxHp: 1e5,
            speed: 0, damage: 0, hit: 0, ...options };
        model.enemies.push(enemy);
        return enemy;
    };
    const step = (dt = 0.01) => model.step(dt, 270, 248, 248);
    const times = (enemy, ratio) => near((enemy.maxHp - enemy.hp) / power, ratio, kind + ' Lv.' + level);
    const effects = type => model.effects.filter(e => e.type === type);
    return { model, unit, stats, power, add, step, times, effects };
}

test('All 8 units have exactly three named skills and matching atlas entries at 10 / 30 / 50', () => {
    assert.equal(kinds.length, 8);
    const icons = new Set(), names = new Set();
    for (const kind of kinds) {
        const skills = skillsFor(kind);
        assert.deepEqual(Array.from(skills, s => s.level), [10, 30, 50]);
        for (const skill of skills) {
            assert.ok(skill.name && skill.effect && abilityFrames[skill.icon]);
            icons.add(skill.icon);
            names.add(skill.name);
        }
        for (const [level, rank] of [[0, 0], [9, 0], [10, 1], [29, 1], [30, 2], [49, 2], [50, 3]]) {
            const { model } = arena(kind, level);
            model.levels[kind] = 55;
            assert.equal(model.unitSkillRank(kind), rank);
        }
    }
    assert.equal(names.size, 24);
    assert.equal(icons.size, 24);
    assert.equal(Object.keys(abilityFrames).filter(k => k.startsWith('skill_')).length, 24);
});

test('Paid permanent upgrades activate all 24 milestones at the right level and stop at each research cap', () => {
    const profile = new Defense(() => 0);
    const wallet = profile.ore;
    assert.ok(profile.upgradeUnit('carrier'));
    assert.equal(profile.ore, wallet);
    Object.assign(profile.levels, { base: 4, barracks: 4, tankCamp: 4, airCamp: 4, damage: 8, rate: 5, tankDamage: 6, airDamage: 6 });
    profile.ore = 12_000_000;
    for (const [rank, limit] of [10, 30, 50].entries()) {
        if (rank > 0) {
            for (const branch of ['infantry', 'tank', 'air']) {
                assert.equal(profile.buy(branch + (rank === 1 ? 'Training' : 'Mastery')), '');
            }
        }
        for (const kind of kinds) {
            while ((profile.unitUpgrades[kind] ?? 0) < limit) {
                assert.equal(profile.unitSkillRank(kind), rank);
                const ore = profile.ore;
                const cost = profile.unitUpgradeCost(kind);
                assert.equal(profile.upgradeUnit(kind), '');
                assert.equal(profile.ore, ore - cost);
            }
            assert.equal(profile.unitSkillRank(kind), rank + 1);
            const ore = profile.ore;
            assert.ok(profile.upgradeUnit(kind));
            assert.equal(profile.ore, ore);
            assert.equal(profile.unitUpgrades[kind], limit);
        }
    }
    const battle = new Defense(() => 0);
    battle.applyPermanentUpgrades(new Defense(() => 0));
    assert.ok(battle.upgradeUnit('rifle'));
    assert.equal(battle.unitSkillRank('rifle'), 0);
    const poor = new Defense(() => 0);
    poor.ore = 99;
    assert.ok(poor.upgradeUnit('rifle'));
    assert.equal(poor.ore, 99);
    assert.equal(poor.unitUpgrades.rifle, undefined);
});

test('Technology raises caps independently of unlocked skills. Battles inherit unit levels, never transient state', () => {
    const profile = new Defense(() => 0);
    profile.ore = 100_000;
    Object.assign(profile.levels, { base: 4, barracks: 4, tankCamp: 4, airCamp: 4, damage: 8, rate: 5, tankDamage: 6, airDamage: 6 });
    assert.equal(profile.unlockedUnits.length, 8);
    for (const [key, branch] of [['rifle', 'infantry'], ['tank3', 'tank'], ['carrier', 'air']]) {
        assert.equal(profile.unitUpgradeLimit(key), 10);
        assert.ok(profile.buy(branch + 'Mastery'));
        assert.equal(profile.buy(branch + 'Training'), '');
        assert.equal(profile.unitUpgradeLimit(key), 30);
        assert.equal(profile.buy(branch + 'Mastery'), '');
        assert.equal(profile.unitUpgradeLimit(key), 50);
        assert.equal(profile.unitSkillRank(key), 0);
        profile.unitUpgrades[key] = 50;
    }
    const battle = new Defense(() => 0);
    battle.applyPermanentUpgrades(profile);
    assert.equal(battle.unitSkillRank('rifle'), 3);
    assert.equal(battle.unitSkillRank('heavy'), 0);
    assert.equal(battle.unitSkillRank('carrier'), 3);
    battle.ore = 1200;
    battle.oil = 600;
    assert.equal(battle.buy('capacity'), '');
    assert.equal(battle.buy('capacity'), '');
    assert.equal(battle.buy('carrier'), '');
    battle.step(0.1, 270, 240, 240);
    const carrier = battle.squad.find(unit => unit.kind === 'carrier');
    assert.ok(battle.combat.state(carrier));
    assert.equal(profile.combat.state(carrier), undefined);
    assert.ok(!battle.serialize().includes('nextLaunch'));
    assert.equal(profile.levels.carrier, 0);
    const next = new Defense(() => 0);
    next.applyPermanentUpgrades(profile);
    assert.equal(next.wave, 0);
    assert.equal(next.population, 0);
    assert.equal(next.combat.state(carrier), undefined);
    assert.notEqual(battle.unitUpgrades, profile.unitUpgrades);
});

test('机枪兵 · nearest targets behind the lead, no off-axis / airborne / out-of-range hits', () => {
    for (const level of [9, 10, 29, 30, 49]) {
        const { add, step, times } = arena('rifle', level);
        const third = add(80), second = add(60), first = add(40), lead = add(20);
        const off = add(33, 13), flyer = add(30, 0, air), far = add(132);
        step();
        times(lead, 1);
        times(first, level < 10 ? 0 : level < 30 ? 0.7 : 1);
        times(second, level < 30 ? 0 : 1);
        for (const enemy of [third, flyer, off, far]) times(enemy, 0);
    }
    const { add, step, times } = arena('rifle', 50);
    const first = add(20), behind = add(40), second = add(0, 30), rear = add(0, 55);
    step();
    times(first, 1); times(behind, 1); times(second, 0.6); times(rear, 0.6);
    const solo = arena('rifle', 50), target = solo.add(25);
    solo.step();
    solo.times(target, 1.6);
});

test('火箭兵 · 3→4 targets, spare rockets focus the primary, cluster splash scales with each rocket', () => {
    for (const level of [9, 10, 29, 30, 49, 50]) {
        const { add, step, times } = arena('heavy', level);
        const group = [20, 25, 30, 35].map((x, i) => add(x, 0, i % 2 ? air : {}));
        const airTarget = add(40, 0, air);
        step();
        group.forEach((enemy, i) => times(enemy, level === 50 ? 2.05 : i < 3 || level >= 10 ? 1 : 0));
        times(airTarget, level === 50 ? 1.4 : 0);
        const solo = arena('heavy', level), enemy = solo.add(30, 0, air);
        solo.step();
        solo.times(enemy, level >= 30 ? 2.2 : 1);
    }
    const duo = arena('heavy', 50);
    const lead = duo.add(10), other = duo.add(15);
    duo.step();
    duo.times(lead, 1.8 + 0.35);
    duo.times(other, 1 + 1.8 * 0.35);
});

test('焚烧兵 · 60°→90° cone, ground-only slow, nonstacking vulnerability shared with allies', () => {
    for (const level of [9, 10, 29, 30, 49, 50]) {
        const { add, step, model, times } = arena('elite', level);
        const at = degrees => add(65 * Math.cos(degrees * Math.PI / 180), 65 * Math.sin(degrees * Math.PI / 180));
        const main = add(20), left = at(-42), right = at(45), outside = at(46), far = add(125), flyer = add(30, 0, air);
        step(0.1);
        const multiplier = level === 50 ? 1.25 : 1;
        times(main, 0.14 * multiplier);
        times(left, level < 10 ? 0 : 0.14 * multiplier);
        times(right, level < 10 ? 0 : 0.14 * multiplier);
        for (const target of [outside, far, flyer]) times(target, 0);
        near(model.combat.status(main)?.slow?.ratio ?? 0, level >= 30 ? 0.35 : 0);
        step(0.1);
        model.squad = [{ kind: 'rifle', x: 55, y: 0, postAngle: 0, facing: 0, cooldown: 0 }];
        const before = main.hp;
        step();
        near(before - main.hp, 7 * multiplier);
        model.squad = [];
        main.speed = 10;
        const x = main.x;
        step(1.2);
        near(x - main.x, 12 - (level >= 30 ? 9.9 * 0.35 : 0));
        main.speed = 0;
        step(1);
        model.squad = [{ kind: 'rifle', x: 55, y: 0, postAngle: 0, facing: 0, cooldown: 0 }];
        const after = main.hp;
        step();
        near(after - main.hp, 7);
    }
});

test('防空战车 · air-only splash, EMP and stored missiles, unused missiles are retained', () => {
    for (const level of [9, 10, 29, 30, 49, 50]) {
        const { add, step, unit, model, times } = arena('tank', level);
        const ground = add(15);
        step(5);
        const main = add(25, 0, air), side = add(80, 0, air), far = add(95, 0, air);
        step();
        times(main, level === 50 ? 3 : 1);
        times(side, level < 10 ? 0 : level < 50 ? 0.6 : 1.8);
        times(ground, 0); times(far, 0);
        assert.equal(model.combat.status(ground), undefined);
        unit.cooldown = 5;
        main.speed = side.speed = 10;
        const x = main.x, x2 = side.x;
        step(2.3);
        near(x - main.x, level >= 30 ? 13 : 23);
        near(x2 - side.x, level >= 30 ? 13 : 23);
    }
    const { add, step, unit, model, times } = arena('tank', 50);
    step(4);
    add(20, 0, { ...air, hp: 1 });
    step();
    near(model.combat.state(unit).charge, 4);
    const next = add(20, 0, air);
    step(1);
    times(next, 3);
    near(model.combat.state(unit).charge, 0);
    step(1);
    times(next, 4);
});

test('攻城坦克 · wider radius, radial push with shared immunity, delayed blast stays at the impact point', () => {
    for (const level of [9, 10, 29, 30, 49, 50]) {
        const { add, step, times, unit, effects } = arena('tank2', level);
        const main = add(20), side = add(75), flyer = add(35, 0, air);
        const x = main.x, x2 = side.x;
        step();
        times(main, 1); times(side, level < 10 ? 0 : 0.55); times(flyer, 0);
        near(main.x - x, level >= 30 ? 21 : 0);
        near(side.x - x2, level >= 30 ? 21 : 0);
        assert.equal(effects('warning').length, level === 50 ? 1 : 0);
        main.x += 110;
        const newcomer = add(20);
        step(0.59);
        times(newcomer, 0);
        step(0.01);
        times(newcomer, level === 50 ? 0.8 : 0);
        times(main, 1); times(flyer, 0);
        assert.equal(effects('aftershock').length, level === 50 ? 1 : 0);
        if (level === 50) {
            near(newcomer.x - x, 21);
            unit.cooldown = 0;
            step();
            near(newcomer.x - x, 21);
        }
    }
    const { add, step, unit, model } = arena('tank2', 30);
    const enemy = add(30);
    model.squad.push({ ...unit });
    step();
    near(enemy.x, 106);
    step(2.01);
    near(enemy.x, 127);
});

test('重装机甲 · heat has a per-soldier cap, expires after 2s, shoulder volleys change frequency and size', () => {
    for (const level of [9, 10, 29, 30, 49, 50]) {
        const { add, step, unit, model, stats, times } = arena('tank3', level);
        const target = add(20, 0, air);
        for (let n = 1; n <= 7; n++) {
            unit.cooldown = 0;
            step();
            const heat = level >= 10 ? Math.min(5, n) : 0;
            near(unit.cooldown, 1 / stats.attackSpeed / (1 + heat * 0.08));
            const missiles = level < 30 ? 0 : level < 50 ? 2 * Math.floor(n / 5) : 4 * Math.floor(n / 3);
            times(target, n + missiles * 0.6);
        }
        if (level < 10) continue;
        const second = { ...unit, cooldown: 0 };
        model.squad.push(second);
        step();
        assert.equal(model.combat.state(second).heat, 1);
        assert.equal(model.combat.state(unit).heat, 5);
        model.enemies = [];
        step(1.98);
        assert.equal(model.combat.state(unit).heat, 5);
        step(0.02);
        assert.equal(model.combat.state(unit).heat, 0);
        assert.equal(model.combat.state(second).heat, 0);
    }
});

test('重型战斗机 · continuous single-target laser ramps only during an uninterrupted lock', () => {
    for (const level of [0, 9, 10, 29, 30, 49, 50]) {
        const { model, unit, add, step, times, effects } = arena('fighter2', level);
        const rate = level < 10 ? 0 : level < 30 ? 0.25 : 0.5;
        // Keep the target alive for the full five-second measurement at Lv.50.
        const first = add(70, 0, { ...air, hp: 200_000, maxHp: 200_000 });
        step(0.5);
        times(first, 1.2 * (0.5 + rate * 0.125));
        const closer = add(25);
        step(3.5);
        times(first, 1.2 * (4 + rate * 8));
        times(closer, 0);
        step(1);
        times(first, 1.2 * (5 + rate * 12));
        assert.ok(first.hp > 0);
        assert.equal(effects('laser').length, 1);
        first.x = 800;
        step(0.5);
        times(closer, 1.2 * (0.5 + rate * 0.125));
        closer.x = 900;
        step();
        assert.equal(effects('laser').length, 0);
        assert.equal(model.combat.state(unit).laser, undefined);
        closer.x = 80;
        step(0.5);
        times(closer, 1.2 * (1 + rate * 0.25));
    }
    const hunt = arena('fighter2', 10);
    const normal = hunt.add(35), brute = hunt.add(80, 0, { kind: 'brute' });
    hunt.step(1);
    hunt.times(normal, 0);
    hunt.times(brute, 1.2 * 1.125);
});

test('聚能主炮 · fixed wind-up pauses the beam, then hits only the locked enemy once', () => {
    const { model, unit, add, step, effects, times } = arena('fighter2', 50);
    const target = add(60, 0, air), side = add(65);
    model.time = 10;
    model.levels.airRate = 5;
    step(1.49);
    times(target, 0);
    assert.equal(effects('laser').length, 0);
    assert.equal(effects('cannon').length, 0);
    assert.ok(model.combat.state(unit).laser.windup > 1.48);
    step(0.01);
    times(target, 8);
    times(side, 0);
    assert.equal(effects('cannon').length, 1);
    step(0.5);
    assert.equal(effects('laser').length, 1);
    times(target, 8 + 1.5 * 0.5625);
    times(side, 0);
});

test('聚能主炮 · opens at battle second 10, then cools down for 60 seconds after firing', () => {
    const { model, unit, add, effects } = arena('fighter2', 50);
    model.roundRemaining = 90;
    add(70, 0, { hp: 1e7, maxHp: 1e7 });
    const state = () => model.combat.state(unit);
    const advance = seconds => model.advance(seconds, 270, 248, 248);
    advance(10 - 1 / 60);
    assert.equal(state().laser.windup, undefined);
    advance(1 / 60);
    assert.ok(state().laser.windup > 0);
    advance(1.5);
    assert.equal(effects('cannon').length, 1);
    const fired = state().firedAt;
    near(state().nextLaunch, fired + 60);
    advance(15);
    assert.ok(model.chargeCannon(unit));
    advance(1.5);
    assert.equal(effects('cannon').length, 1);
    near(state().nextLaunch, fired + 60);
    advance(43.5 - 2 / 60);
    assert.equal(state().laser.windup, undefined);
    advance(1 / 60);
    assert.ok(state().laser.windup > 0);
    advance(1.5);
    assert.equal(effects('cannon').length, 1);
});

test('聚能主炮 · lost targets cancel the cast, Tactical Command cannot skip the wind-up', () => {
    const { model, unit, add, step, effects, times } = arena('fighter2', 50);
    const first = add(20), other = add(40);
    step();
    assert(model.chargeCannon(unit));
    assert(!model.chargeCannon(unit));
    step(1);
    first.hp = 0;
    step(0.5);
    assert.equal(effects('cannon').length, 0);
    times(other, 0.675);
    assert(model.chargeCannon(unit));
    step(1.5);
    times(other, 8.675);
    const locked = arena('fighter2', 49);
    locked.add(40);
    locked.step();
    assert(!locked.model.chargeCannon(locked.unit));
});

test('空中航母 · area damage and radius increase before squadrons unlock', () => {
    for (const level of [0, 9, 10, 29, 30, 49]) {
        const { model, unit, add, step, times } = arena('carrier', level);
        const target = add(30), near = add(80, 0, air), edge = add(112), far = add(130);
        step();
        times(target, 1);
        times(near, level < 30 ? 0.55 : 0.8);
        times(edge, level < 10 ? 0 : level < 30 ? 0.55 : 0.8);
        times(far, 0);
        assert(!model.launchSquadron(unit));
        assert(!model.combat.state(unit)?.wings);
    }
});

test('舰载机出击 · stagger launches, split targets, return to dock and respect cooldown', () => {
    const { model, unit, add, times } = arena('carrier', 50);
    const advance = dt => model.advance(dt, 270, 248, 248);
    const wings = () => model.combat.state(unit)?.wings;
    model.roundRemaining = unit.cooldown = 70;
    assert(!model.launchSquadron(unit));
    const targets = Array.from({ length: 6 }, (_, i) => add(80 + i * 8, 0, i % 2 ? air : {}));
    const far = add(550);
    advance(0.25);
    assert.equal(wings().length, 6);
    assert.equal(wings().filter(wing => wing.age > 0).length, 3);
    assert(!model.launchSquadron(unit));
    targets.forEach(enemy => times(enemy, 0));
    advance(0.75);
    targets.forEach(enemy => times(enemy, 0.4));
    assert.equal(model.population, 8);
    advance(2.5);
    targets.forEach(enemy => times(enemy, 1.2));
    times(far, 0);
    assert.equal(wings(), undefined);
    near(model.combat.state(unit).nextLaunch, 60 + 1 / 60);
    advance(56.5);
    assert.equal(wings(), undefined);
    advance(1 / 60);
    assert.equal(wings().length, 6);
    const solo = arena('carrier', 50);
    solo.unit.cooldown = 30;
    const only = solo.add(75, 0, { hp: 1e6, maxHp: 1e6 });
    solo.model.advance(3.5, 270, 248, 248);
    solo.times(only, 7.2);
    assert(solo.model.launchSquadron(solo.unit));
    near(solo.model.combat.state(solo.unit).nextLaunch, 60 + 1 / 60);
});

test('Squadrons split evenly, reassign after a kill and return early when the sky clears', () => {
    const { model, unit, add } = arena('carrier', 50);
    unit.cooldown = 30;
    const ground = add(80), flyer = add(130, 0, air);
    const wings = () => model.combat.state(unit)?.wings;
    model.advance(0.6, 270, 248, 248);
    for (const target of [ground, flyer]) assert.equal(wings().filter(w => w.target === target).length, 3);
    ground.hp = 0;
    model.advance(0.1, 270, 248, 248);
    assert.ok(wings().every(w => w.target === flyer));
    flyer.hp = 0;
    model.advance(0.8, 270, 248, 248);
    assert.equal(wings(), undefined);
});

test('Tactical Command waits for a valid lock and triggers the full wind-up during cooldown', () => {
    const { model, unit, add, step, times, effects } = arena('fighter2', 50);
    model.accessories = model.makeAccessories(['ultimate']);
    const slot = model.accessories.slots[0];
    slot.remaining = 0;
    const enemy = add(50);
    step(0.1);
    assert.equal(slot.remaining, 0);
    const laserDamage = 0.123;
    times(enemy, laserDamage);
    step(0.1);
    assert.equal(slot.remaining, slot.cooldown);
    near(model.combat.state(unit).laser.windup, 0.1);
    step(1.39);
    times(enemy, laserDamage);
    assert.equal(effects('cannon').length, 0);
    step(0.01);
    times(enemy, laserDamage + 8);
    assert.equal(effects('cannon').length, 1);
});

test('Battle speed and display FPS do not change weapon output or timed skills', () => {
    function simulate(kind, speed, fps) {
        const { model, add, unit } = arena(kind, 50);
        Object.assign(model.levels, { rate: 5, tankRate: 5, airRate: 5 });
        const main = add(30, 0, { hp: 1e7, maxHp: 1e7, airborne: kind === 'tank' });
        for (let i = 0; i < 12 * fps / speed; i++) model.advance(speed / fps, 270, 248, 248);
        near(model.time, 12);
        assert.ok(main.hp < main.maxHp);
        return [main.hp, unit.cooldown, model.combat.state(unit)?.nextLaunch, model.combat.state(unit)?.shots];
    }
    for (const kind of kinds) {
        const baseline = simulate(kind, 1, 60);
        assert.deepEqual(simulate(kind, 2, 120), baseline, kind);
        assert.deepEqual(simulate(kind, 3, 30), baseline, kind);
    }
});

test('A delayed kill pays once and the round reward waits for the timer', () => {
    const { model, add, step, power } = arena('tank2', 50);
    model.levels.bountyCenter = 1;
    const wallet = model.ore;
    model.remaining = 0;
    model.roundRemaining = 1.31;
    add(30, 0, { hp: power * 1.7 });
    step();
    assert.equal(model.clearedWaves, 11);
    model.squad = [];
    step(0.6);
    assert.equal(model.clearedWaves, 11);
    assert.equal(model.kills, 1);
    near(model.ore - wallet, 1 + 0.61);
    step(0.7);
    assert.equal(model.clearedWaves, 12);
    near(model.ore - wallet, 1 + 1.31);
    const next = arena('tank2', 50);
    next.model.squad = [];
    const intruder = next.add(5, 0, { damage: 0, hp: 1 });
    next.model.advance(2, 270, 248, 248);
    near(intruder.hp, 1);
    assert.equal(next.model.effects.length, 0);
});

test('All 8 top-rank units can fight together in an actual late wave and start a clean new game', () => {
    const profile = new Defense(() => 0);
    Object.assign(profile.levels, { base: 5, barracks: 5, tankCamp: 5, airCamp: 5, rate: 5, damage: 10, tankDamage: 6,
        airDamage: 6, armor: 2000, infantryTraining: 1, infantryMastery: 1, tankTraining: 1, tankMastery: 1,
        airTraining: 1, airMastery: 1 });
    for (const k of kinds) profile.unitUpgrades[k] = 50;
    const battle = new Defense(() => 0);
    battle.applyPermanentUpgrades(profile);
    battle.levels.capacity = 7;
    battle.ore = 10_000;
    battle.oil = 10_000;
    for (const k of kinds) assert.equal(battle.buy(k), '');
    assert.deepEqual(battle.squad.map(unit => unit.kind), kinds);
    battle.wave = 79;
    battle.roundRemaining = 0;
    const startingPopulation = battle.population;
    let frames = 0, roster = 0;
    do {
        battle.advance(0.05, 270, 248, 248);
        if (!roster) roster = battle.forecast.count;
        assert.ok(!battle.lost && Number.isFinite(battle.hp));
        assert.equal(battle.population, startingPopulation);
        assert.ok(battle.effects.every(e => Number.isFinite(e.x + e.y + e.time)));
        assert.ok(battle.enemies.every(e => e.hp > 0 && e.hp <= e.maxHp));
    } while (battle.clearedWaves < 80 && ++frames < 2200);
    assert.equal(battle.wave, 80);
    assert.equal(battle.clearedWaves, 80);
    assert.equal(battle.enemies.length, 0);
    assert.ok(battle.eventCountdown > 0);
    assert.equal(battle.kills, roster);
    const next = new Defense(() => 0);
    next.applyPermanentUpgrades(profile);
    assert.equal(next.population, 0);
    assert.equal(next.squad.length, 0);
    assert.equal(next.kills, 0);
    assert.equal(next.unitSkillRank('rifle'), 3);
    assert.equal(next.effects.length, 0);
    assert.equal(next.enemies.length, 0);
});

test('Archive range bonuses peak at contact and in the distance even with both at the same level', () => {
    for (const [distance, multiplier] of [[0, 1.25], [30, 1.28], [120, 1.22], [180, 1.18], [250, 1.25], [320, 1.25]]) {
        const { model, unit, add, step, times } = arena('rifle', 0);
        model.archive = { ...model.archive, farDamage: 0.05, nearDamage: 0.05 };
        unit.x = distance + 20;
        const enemy = add(-20);
        step();
        times(enemy, multiplier);
    }
});

test('Archive reserves count only full hundreds of minerals, up to ten stacks', () => {
    for (const [stock, stacks] of [[99.5, 0], [100, 1], [199, 1], [999, 9], [1000, 10], [5000, 10]]) {
        const { model, add, step, times } = arena('rifle', 0);
        model.archive = { ...model.archive, stockDamage: 0.02 };
        model.ore = stock;
        const enemy = add(20);
        step();
        times(enemy, 1 + stacks * 0.02);
    }
});

test('Boss, stun, slow field and low-HP bonuses add on impact', () => {
    const { BattleAccessories } = load('./Accessories');
    const { model, add, step, power } = arena('heavy', 10);
    model.archive = { ...model.archive, bossDamage: 0.1, stunDamage: 0.2, slowDamage: 0.3, finisherDamage: 0.4 };
    model.accessories = new BattleAccessories(model, () => 0, ['mine', 'slow']);
    for (const slot of model.accessories.slots) slot.remaining = 0;
    const enemy = add(20, 0, { boss: 'reaper', hp: 300, maxHp: 1000 });
    step();
    near(300 - enemy.hp, power * 2);
});

test('Global movement reduction is separate from the temporary unit slow damage bonus', () => {
    const { model, add, unit, step, times } = arena('tank', 30);
    model.archive = { ...model.archive, enemySlow: 0.2, slowDamage: 0.3 };
    const enemy = add(50, 0, { ...air, speed: 100 });
    step(0.1);
    near(enemy.x, 97);
    times(enemy, 1);
    unit.cooldown = 0;
    step(0.1);
    near(enemy.x, 93);
    times(enemy, 1 + 1.3);
});
