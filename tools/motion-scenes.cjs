// Render the game's real animation and skill commands in a deterministic training
// arena. No Cocos scene or player storage is needed. Also used by check-motion.
const { gameLoader } = require('./load-game.cjs');
class Color {
    constructor(r = 255, g = 255, b = 255, a = 255) {
        Object.assign(this, { r, g, b, a });
    }
    fromHEX(hex) {
        const [r, g, b, a] = hex
            .slice(1)
            .match(/../g)
            .map(n => parseInt(n, 16));
        return new Color(r, g, b, a);
    }
}
Color.WHITE = new Color();
const load = gameLoader({ Color });
const { Defense, upgrades } = load('./Defense');
const { bosses } = load('./Waves');
const { skillsFor, skillTuning } = load('./UnitSkills');
const { BattleMotion } = load('./BattleMotion');
const { ActorArt } = load('./ActorArt');
const { SkillArt } = load('./SkillArt');
const { motionSheets, crew, bugs, chiefs, rigSize, travelCycle } = load('./MotionSheet');
const { commandFrames, abilityFrames, sentinelFrames, invasionFrames } = load('./SpriteSheet');
const names = {
    crawler: '爬行虫',
    runner: '迅捷虫',
    brute: '重甲虫',
    flyer: '飞行怪',
    larva: '幼虫',
    miner: '矿车',
    driller: '油车',
};
const atlases = {
    ...Object.fromEntries(Object.entries(motionSheets).map(([name, s]) => [name, s.frames])),
    command: commandFrames,
    abilities: abilityFrames,
    sentinels: sentinelFrames,
    invasion: invasionFrames,
};
const fps = 60;
const step = 1 / fps;
function createModel() {
    const m = new Defense(
        () => 0.371,
        () => 0.261
    );
    m.motion = new BattleMotion();
    m.wave = 70;
    m.timer = 500;
    m.remaining = 1;
    m.roundRemaining = 20;
    m.enemies = [];
    m.squad = [];
    m.levels.armor = 500;
    m.hp = m.maxHp;
    return m;
}
function foe(kind, x, y = 0, hp = 10000, speed = 0) {
    const boss = !!bosses[kind];
    return {
        id: 1,
        kind: boss ? 'brute' : kind === 'flyer' ? 'runner' : kind === 'larva' ? 'crawler' : kind,
        x,
        y,
        hp,
        maxHp: hp,
        attackElapsed: 0,
        airborne: kind === 'flyer',
        boss: boss ? kind : undefined,
        hatchling: kind === 'larva',
        speed,
        damage: 1,
        hit: 0,
        wave: 70,
    };
}
function ally(kind) {
    return { kind, x: 98, y: 0, facing: 0, postAngle: 0, cooldown: 0.25 };
}
function addTargets(model, kind, level) {
    const power = model.unitCombatStats(kind).damage;
    const add = (x, y = 0, type = 'crawler', life = 50) => {
        const enemy = foe(type, 98 + x, y, power * life);
        enemy.id = model.enemies.length + 1;
        model.enemies.push(enemy);
    };
    switch (kind) {
        case 'rifle':
            add(54);
            add(87);
            add(122);
            if (level === 50) add(72, -38, 'runner');
            break;
        case 'heavy':
            add(91);
            add(124, -35, 'flyer');
            if (level < 30) add(111, 44);
            if (level === 10) add(134, 12);
            if (level === 50) add(110, 30);
            break;
        case 'elite':
            add(73, 0, 'brute');
            add(81, -57);
            add(89, 58, 'runner');
            break;
        case 'tank':
            add(99, 0, 'flyer');
            add(136, -30, 'flyer');
            add(127, 32, 'flyer');
            break;
        case 'tank2':
            add(90, 1, 'brute');
            add(123, -41);
            add(118, 24, 'runner');
            break;
        case 'tank3':
            add(68, -28);
            add(94, 6, 'brute');
            add(91, 41, 'flyer');
            add(140, -15);
            break;
        case 'fighter2':
            add(87, 32, 'runner');
            add(132, -10, 'brute', 10);
            break;
        case 'carrier':
            add(109, -31, 'brute');
            add(114, 21);
            break;
    }
}
function record(model, focusX) {
    const commands = [];
    const surfaces = Array.from({ length: 5 }, () => ({
        rows: [],
        put(key, x, y, w, h, angle = 0, c = Color.WHITE) {
            this.rows.push({ key, x: x - focusX, y, w, h, angle, color: c });
        },
    }));
    const actors = new ActorArt(0, 0, ...surfaces);
    const skills = new SkillArt(0, 0, surfaces[1], surfaces[3]);
    for (const enemy of model.enemies) actors.enemy(model, enemy);
    for (const unit of model.squad) actors.soldier(model, unit);
    for (const unit of model.accessories.mirrors) actors.soldier(model, unit, true);
    for (const effect of model.effects) skills.draw(effect, model);
    for (const surface of surfaces) commands.push(...surface.rows);
    return commands;
}
function scenario(kind, clip, observe) {
    const m = createModel(),
        hero = crew.includes(kind),
        boss = bosses[kind];
    const force = Number(clip),
        attack = hero && Number.isFinite(force);
    const walk = clip === 'move',
        special = clip === 'trait';
    let seconds = 2,
        span = rigSize[kind] * 2.55,
        focus = 0,
        speed = 0;
    const unit = ally(kind);
    const bug = foe(kind, -104, 0, 100);
    if (hero) {
        m.squad = [unit];
        focus = unit.x;
        if (attack) {
            m.unitUpgrades[kind] = force;
            seconds =
                kind === 'carrier' ? 3.6 : kind === 'tank3' ? 2.7 : kind === 'tank' && force === 50 ? 5.25 : 2.15;
            if (kind !== 'tank' || force !== 50) addTargets(m, kind, force);
            span =
                kind === 'carrier'
                    ? 356
                    : kind === 'elite'
                      ? 328
                      : kind === 'fighter2' || kind === 'tank2'
                        ? 308
                        : 268;
            focus += 62;
            if (kind === 'fighter2' && force === 50) m.time = skillTuning.fighter2.firstReady;
        } else if (walk) {
            speed = m.unitCombatStats(kind).movement * 64;
        }
    } else {
        m.enemies = [bug];
        focus = bug.x;
        if (walk) {
            speed = boss ? boss.speed : kind === 'crawler' ? 56 : kind === 'brute' ? 37 : kind === 'larva' ? 58 : 81;
        } else if (clip === 'attack') {
            bug.x = -30;
            focus = bug.x + rigSize[kind] * 0.16;
        } else if (special || clip === 'hurt') {
            seconds = special ? 2.35 : 1.75;
            if (special) span = 206;
            else span = Math.max(71, span);
            if (boss && special) bug.speed = boss.speed;
        }
    }
    // End a preview on a whole number of strides at the unit's travel speed.
    // Real battles always accumulate distance continuously across render frames.
    if (walk) {
        const period = (rigSize[kind] * travelCycle[kind]) / speed;
        seconds = Math.max(1, Math.round(seconds / period)) * period;
    }
    if (clip === 'idle') seconds = hero ? 1.76 : 1.48;
    function advance(i) {
        if (attack && kind === 'tank' && force === 50 && i === 247) addTargets(m, kind, force);
        if (!hero && (special || clip === 'hurt')) {
            if (i === 24) m.combat.hurt('rifle', bug, 12);
            if (i === 51) m.combat.hurt('rifle', bug, special && kind !== 'brood' ? 73 : 130);
        }
        if (walk) {
            m.time += step;
            m.motion.travel(hero ? unit : bug, speed * step, m.time);
        } else m.step(step, 270, 248, 248);
    }
    const frames = [];
    for (let f = 0; f < Math.round(fps * seconds); f++) {
        advance(f);
        if (observe) observe(m);
        const x = special ? bug.x : focus;
        frames.push(record(m, x));
    }
    return { span, speed, frames };
}
module.exports = {
    load,
    atlases,
    crew,
    bugs,
    chiefs,
    bosses,
    skillsFor,
    upgrades,
    names,
    rigSize,
    fps,
    createModel,
    foe,
    ally,
    record,
    scenario,
    addTargets,
};
