// Exercise the atlas, simulation observers and real renderer together in Node.
const { test } = require('node:test');
const assert = require('node:assert/strict');
const path = require('node:path');
const sharp = require('sharp');
const {
    load,
    crew,
    bugs,
    chiefs,
    bosses,
    atlases,
    upgrades,
    skillsFor,
    scenario,
    record,
    createModel,
    foe,
    ally,
    addTargets,
} = require('./motion-scenes.cjs');
const { motionSheets, fxClips, clipFrames, creature, guns, tools, rigSize, travelCycle } = load('./MotionSheet');
const { isSoldierKind } = load('./Defense');
const { weaponPose } = load('./BattleMotion');
const { DefeatSequence } = load('./DefeatSequence');
const { skillLevels } = load('./UnitSkills');
const actors = [...crew, ...bugs, ...chiefs];
const allKeys = new Set(['danger', ...Object.values(atlases).flatMap(Object.keys)]);
const step = (model, seconds = 1 / 60) => model.advance(seconds, 270, 248, 248);

test('Every recruit, enemy form, boss, mounted weapon and worker has art', () => {
    assert.deepEqual(Object.keys(upgrades).filter(isSoldierKind).sort(), [...crew].sort());
    assert.deepEqual(Object.keys(bosses).sort(), [...chiefs].sort());
    for (const kind of [...bugs, ...chiefs]) assert.equal(creature(foe(kind, 10)), kind);
    for (const kind of actors) {
        for (const [clip, n] of Object.entries(clipFrames)) {
            if (crew.includes(kind) && ['hurt', 'fall'].includes(clip)) continue;
            for (let i = 0; i < n; i++) assert(allKeys.has('pose_' + kind + '_' + clip + '_' + i));
        }
    }
    for (const gun of guns) assert(allKeys.has('gun_' + gun));
    for (const key of tools) for (let i = 0; i < 8; i++) assert(allKeys.has('work_' + key + '_' + i));
});

// Count major connected components of an articulated silhouette. Small
// antialiasing specks are allowed. A detached boot or limb is not.
function checkBody(name, data, width, x, y, w, h) {
    const points = new Set(),
        stride = w + 2;
    for (let row = 0; row < h; row++)
        for (let col = 0; col < w; col++) {
            if (data[(y + row) * width + x + col] <= 100) continue;
            if (!row || !col || row === h - 1 || col === w - 1) assert.fail(name + ' touches a tile edge');
            points.add(row * stride + col);
        }
    const neighbors = [1, -1, stride, -stride, stride + 1, stride - 1, -stride + 1, -stride - 1];
    let large = 0;
    while (points.size) {
        const queue = [points.values().next().value];
        points.delete(queue[0]);
        for (let i = 0; i < queue.length; i++)
            for (const d of neighbors) {
                const next = queue[i] + d;
                if (points.delete(next)) queue.push(next);
            }
        if (queue.length >= 16) large++;
    }
    assert.equal(large, 1, name + ' has a disconnected silhouette');
}

for (const [file, { width, height, frames }] of Object.entries(motionSheets)) {
    test(file + ' fits 2048², contains visible art and has no clipped or disconnected limbs', async () => {
        assert(width <= 2048 && height <= 2048);
        const image = sharp(path.join(__dirname, '../assets/resources', file + '.png'));
        const { data, info } = await image.extractChannel('alpha').raw().toBuffer({ resolveWithObject: true });
        assert.deepEqual([info.width, info.height], [width, height]);
        for (const [key, [x, y, w, h]] of Object.entries(frames)) {
            if (file !== 'ordnance') checkBody(key, data, width, x, y, w, h);
            else {
                let brightest = 0;
                for (let i = y; i < y + h; i++)
                    for (let j = x; j < x + w; j++) brightest = Math.max(brightest, data[i * width + j]);
                assert(brightest > 15, 'Empty effect ' + key);
            }
        }
    });
}

function checkFrame(commands) {
    for (const { key, x, y, w, h, angle, color } of commands) {
        assert(allKeys.has(key), 'Unknown sprite ' + key);
        assert([x, y, w, h, angle].every(Number.isFinite), key + ' transform');
        assert(w !== 0 && h !== 0, key + ' empty sprite');
        assert(
            [color.r, color.g, color.b, color.a].every(c => c >= 0 && c <= 255),
            key + ' tint'
        );
    }
}

function sample(kind, clip) {
    const events = {},
        framesByEvent = {},
        styles = new Set();
    const { frames } = scenario(kind, clip, m => {
        const counts = {};
        for (const e of m.effects) {
            const key = e.variant ?? e.type;
            counts[key] = (counts[key] ?? 0) + 1;
            if (!(key in framesByEvent)) framesByEvent[key] = e;
        }
        for (const [key, count] of Object.entries(counts)) events[key] = Math.max(events[key] ?? 0, count);
    });
    for (const frame of frames) {
        checkFrame(frame);
        for (const cmd of frame) {
            styles.add(cmd.key);
        }
    }
    const has = prefix => [...styles].some(k => k.startsWith(prefix));
    const peak = prefix => Math.max(...frames.map(f => f.filter(cmd => cmd.key.startsWith(prefix)).length));
    return { has, peak, events, frames, first: framesByEvent };
}

test('Every mobile unit really cycles through idle and travel, and uses the intended body', () => {
    for (const kind of actors) {
        for (const action of ['idle', 'move']) {
            const { frames } = sample(kind, action);
            const keys = new Set(
                frames
                    .flat()
                    .filter(c => c.key.startsWith('pose_' + kind + '_' + action + '_'))
                    .map(c => c.key)
            );
            assert.equal(keys.size, clipFrames[action], kind + ' ' + action);
            const poseIndex = row => Number(row.find(c => keys.has(c.key)).key.split('_').at(-1));
            const count = clipFrames[action];
            const advance = (poseIndex(frames[0]) - poseIndex(frames.at(-1)) + count) % count;
            assert(advance <= 2, kind + ' ' + action + ' jumps at the loop boundary');
        }
    }
});

// Each assertion observes a visible consequence, an actual trigger count or
// both. Higher ranks keep lower-rank traits, so check the unlock point too.
const signatures = {
    rifle: [
        a => a.events.pierce === 1 && a.events.hit === 2 && a.has('tracer'),
        a => a.events.hit === 3 && a.has('beam') && a.has('fx_plasma'),
        a => a.events.twin === 1 && a.events.hit === 4,
    ],
    heavy: [
        a => a.events.shot === 4 && a.peak('fx_missile') === 4,
        a => a.events.focus === 2 && a.peak('fx_missile') === 4,
        a => a.has('fx_cluster'),
    ],
    elite: [
        a => a.first.flame?.halfAngle === Math.PI / 4 && a.has('fx_cone'),
        a => a.has('fx_heatwave') && a.has('slowFX'),
        a => a.events.melt === 3 && a.has('fx_fracture') && a.has('skill_elite_50'),
    ],
    tank: [
        a => a.has('fx_flak'),
        a => a.has('fx_pulse') && a.has('slowFX'),
        a => a.peak('rocket') === 2 && a.events.reserve === 2 && a.peak('fx_missile') === 3,
    ],
    tank2: [
        a => a.first.hit.radius > 60 && a.has('fx_siege'),
        a => a.has('fx_shock'),
        a => a.has('warningFX') && a.has('fx_echo'),
    ],
    tank3: [
        a => a.peak('tracer') >= 5,
        a => a.events.salvo === 2 && a.peak('fx_missile') === 2,
        a => a.events.salvo === 4 && a.peak('fx_missile') === 4,
    ],
    fighter2: [
        a => a.has('fx_scope') && a.events.lockOn === 1,
        a => a.frames.some(row => row.some(c => c.key.startsWith('fx_rail') && c.h > 11)),
        a => a.has('fx_beacon') && a.has('fx_finish') && a.events.cannon === 1,
    ],
    carrier: [
        a => a.first.hit.radius > 80 && a.has('fx_pulse'),
        a => a.has('fx_shock'),
        a => a.events.wing > 0 && a.peak('pose_fighter_move') === 6 && a.has('fx_wingShot'),
    ],
};
for (const kind of crew) {
    test(kind + ' shows the basic attack and each level 10, 30 and 50 skill at the right rank', () => {
        let previous = sample(kind, '0');
        const attack = 'pose_' + kind + '_attack_';
        assert(previous.has(attack), kind + ' did not attack');
        for (const [i, level] of skillLevels.entries()) {
            const current = sample(kind, String(level)),
                matches = signatures[kind][i];
            const name = skillsFor(kind)[i].name;
            assert(current.has(attack), name + ' did not attack');
            assert(!matches(previous), name + ' appeared before it unlocked');
            assert(matches(current), name + ' was not rendered');
            previous = current;
        }
    });
}
test('Enemy melee, airborne attacks, stagger, death and all three boss transitions', () => {
    const hits = {
        crawler: 'bite',
        larva: 'bite',
        runner: 'cleave',
        flyer: 'venom',
        brute: 'crush',
        reaper: 'cleave',
        bulwark: 'crush',
        brood: 'venom',
    };
    for (const kind of [...bugs, ...chiefs]) {
        const attack = sample(kind, 'attack');
        assert(attack.has('pose_' + kind + '_attack_') && attack.has('fx_' + hits[kind] + '_'), kind);
        const death = sample(kind, 'hurt');
        for (const clip of ['hurt', 'fall'])
            for (let i = 0; i < clipFrames[clip]; i++)
                assert(death.has('pose_' + kind + '_' + clip + '_' + i), kind + ' ' + clip);
        assert(death.has(kind === 'brood' ? 'fx_hatch' : 'fx_dissolve'));
    }
    const armor = sample('bulwark', 'trait'),
        rage = sample('reaper', 'trait'),
        hatch = sample('brood', 'trait');
    assert(armor.has('carapace') && armor.has('fx_shell') && armor.events.shellBreak === 1);
    assert(rage.has('frenzy') && rage.has('fx_rage') && rage.events.frenzy === 1);
    assert(hatch.has('fx_hatch') && hatch.peak('pose_larva_') === 4);
});
test('No orphaned effect clips', () => {
    const reached = new Set();
    for (const kind of actors) {
        const actions = crew.includes(kind) ? ['move', '50'] : ['attack', 'hurt', ...(bosses[kind] ? ['trait'] : [])];
        for (const action of actions) {
            for (const { key } of scenario(kind, action).frames.flat())
                if (key.startsWith('fx_')) reached.add(key.split('_')[1]);
        }
    }
    assert.deepEqual([...reached].sort(), Object.keys(fxClips).sort());
});

test('Rockets leave their tubes before the impact', () => {
    for (const [kind, shot, impact, ticks] of [
        ['heavy', 'missile', 'cluster', 6],
        ['tank', 'missile', 'flak', 6],
        ['tank2', 'brass', 'siege', 5],
    ]) {
        const { frames } = scenario(kind, '50');
        const start = fx => frames.findIndex(frame => frame.some(c => c.key.startsWith('fx_' + fx + '_')));
        const launch = start(shot);
        assert(launch >= 0, kind + ' launch');
        assert.equal(start(impact) - launch, ticks, kind + ' flight duration');
    }
});

test('Opening strikes coincide with real damage, including a stun during wind-up', () => {
    const m = createModel(),
        enemy = foe('crawler', -30);
    m.enemies = [enemy];
    m.wave = enemy.wave = 1;
    step(m, 59 / 60);
    const before = m.motion.enemy(enemy, m.time, false, false);
    assert.equal(m.damageTaken, 0);
    assert.equal(before.clip, 'attack');
    assert.equal(before.impact, -1);
    step(m);
    const first = m.motion.enemy(enemy, m.time, false, false);
    assert.equal(m.damageTaken, enemy.damage);
    assert.equal(first.frame, 3);
    assert(first.impact >= 0 && first.impact < 1e-8);
    step(m, 0.8);
    m.accessories.applyControl(enemy, 'stunUntil', 0.4);
    step(m, 0.2);
    assert.equal(m.motion.enemy(enemy, m.time, true, false).clip, 'idle');
    assert.equal(m.damageTaken, enemy.damage);
    for (let i = 0; i < 30 && m.damageTaken === enemy.damage; i++) step(m);
    assert.equal(m.damageTaken, 2 * enemy.damage);
    const hit = m.motion.enemy(enemy, m.time, false, false).impact;
    assert(hit >= 0 && hit < 1e-8);
});

test('Motion uses distance, respects immobilization and turns toward the actual barrier', () => {
    const m = createModel(),
        e = foe('runner', 100, 0, 1500, 12),
        now = 1.5;
    const tracks = m.motion;
    const frame = (caught = false, stun = false) => tracks.enemy(e, now, stun, caught);
    tracks.travel(e, 1, now);
    const a = frame();
    assert.equal(a.clip, 'move');
    assert.equal(frame(true).clip, 'idle');
    assert.equal(frame(false, true).clip, 'idle');
    tracks.travel(e, rigSize.runner * travelCycle.runner, now);
    assert.equal(frame().frame, a.frame);
    tracks.contact(e, 70, now, 1 / 60, 100, 30);
    assert.equal(frame().clip, 'attack');
    assert.equal(frame().facing, Math.PI / 2);
    assert.equal(frame(false, true).impact, -1);
    e.enlarged = true;
    assert.equal(frame().size, 1.5);
});

test('Defeat continues enemy attacks and recenters the camera without advancing battle progress', () => {
    for (const wave of [1, 70]) {
        const model = createModel();
        const attacker = foe('crawler', -30);
        const runner = foe('runner', 80, 0, 100, 40);
        model.wave = attacker.wave = runner.wave = wave;
        attacker.attackElapsed = 59 / 60;
        attacker.damage = 100;
        model.enemies = [attacker, runner];
        model.hp = 1;
        step(model);
        assert(model.lost);
        const saved = model.serialize();
        const result = model.settlement;
        const scene = new DefeatSequence(model);
        const view = () => scene.camera(0.65, 80, -30);
        const pose = enemy => model.motion.enemy(enemy, model.time + scene.elapsed, false, false);
        assert.deepEqual(view(), { zoom: 0.65, x: 80, y: -30 });
        assert.deepEqual(pose(scene.enemies[0]), pose(attacker));
        const impacts = new Set();
        for (let frame = 1; frame <= 196; frame++) {
            scene.advance(1 / 60);
            if (pose(scene.enemies[0]).impact >= 0) impacts.add(Math.floor(scene.elapsed));
            if (frame === 30) assert.equal(view().zoom, 0.65);
            if (frame === 75) assert(view().zoom > 0.65 && view().x > 0 && view().x < 80);
            if (frame === 90) assert.equal(scene.enemies[1].x, 30);
            if (frame === 180) assert(!scene.done);
        }
        assert(impacts.has(0) && impacts.has(1) && impacts.has(2));
        assert(scene.done && scene.blastTime > 1);
        assert.equal(view().x, 0);
        assert(view().zoom > 1);
        assert.equal(model.serialize(), saved);
        assert.deepEqual(model.settlement, result);
    }
});

test('Muzzle, angle and handedness mirror around each shoulder and turret', () => {
    for (const kind of crew)
        for (const angle of [0, 0.35, -0.7, 1.43, -1.35]) {
            for (let i = 0; i < clipFrames.attack; i++) {
                const a = weaponPose(kind, 'attack', i, angle);
                const b = weaponPose(kind, 'attack', i, Math.PI - angle);
                assert(a.sign === 1 && b.sign === -1);
                for (const k of ['x', 'angle', 'muzzleX']) assert(Math.abs(a[k] + b[k]) < 1e-6, kind + ' ' + k);
                for (const k of ['y', 'muzzleY']) assert(Math.abs(a[k] - b[k]) < 1e-6, kind + ' ' + k);
            }
        }
});

test('A stream stays attached to the muzzle, stagger recovers, mirror poses stay independent', () => {
    const m = createModel(),
        u = ally('elite');
    m.squad = [u];
    m.unitUpgrades.elite = 50;
    addTargets(m, 'elite', 50);
    const mirror = m.createMirror(u, Math.PI);
    const poses = new Set();
    for (let i = 0; i < 75; i++) {
        step(m);
        if (!m.effects.some(e => e.type === 'flame')) continue;
        const pose = m.motion.soldier(u, m.time);
        assert.equal(pose.clip, 'attack');
        const tip = weaponPose(u.kind, pose.clip, pose.frame, pose.facing);
        const flash = record(m, 0).find(cmd => cmd.key.startsWith('fx_brass'));
        assert(Math.abs(flash.x - u.x - tip.muzzleX) < 1e-7);
        assert(Math.abs(flash.y - u.y - tip.muzzleY) < 1e-7);
        assert.equal(m.motion.soldier(mirror, m.time).clip, 'idle');
        const target = m.enemies[0];
        poses.add(m.motion.enemy(target, m.time, false, false).clip);
    }
    assert(poses.has('hurt') && poses.has('idle'));
    m.enemies = [];
    step(m, 0.4);
    assert.equal(m.motion.soldier(u, m.time).clip, 'idle');
    assert(!record(m, 0).some(c => c.key.startsWith('fx_cone')));
});

test('Sampling and pausing do not advance the game or change saves, kills or damage at any speed', () => {
    for (const kind of crew) {
        const models = [createModel(), createModel(), createModel()];
        models[0].motion = undefined;
        for (const m of models) {
            m.squad = [ally(kind)];
            m.unitUpgrades[kind] = 50;
            addTargets(m, kind, 50);
            m.enemies.forEach(e => (e.speed = 16));
        }
        const [headless, normal, fast] = models;
        for (let t = 0; t < 60; t++) {
            step(headless, 0.05);
            for (let i = 0; i < 3; i++) step(normal);
            step(fast, 0.05);
            const freeze = normal.serialize();
            const frame = record(normal, 0);
            step(normal, 0);
            assert.deepEqual(record(normal, 0), frame);
            assert.deepEqual(frame, record(fast, 0));
            assert.equal(normal.serialize(), freeze, kind + ' wrote a pose into the save');
        }
        assert.equal(normal.serialize(), headless.serialize(), kind);
        assert.equal(normal.kills, headless.kills);
        assert.deepEqual(normal.combat.breakdown, headless.combat.breakdown);
    }
});
