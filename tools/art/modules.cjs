// Equipment, archive and skill symbols. Each modifier is readable by shape, including in grayscale.
const {
    white,
    aqua,
    amber,
    mint,
    ink,
    blue,
    red,
    rect,
    path,
    line,
    circle,
    ring,
    at,
    icon,
    repeat,
    hex,
} = require('./vector.cjs');
const { symbols: s } = require('./skin.cjs');
const pulse = ring(50, 50, 40, aqua, 5) + ring(50, 50, 25, aqua, 5) + circle(50, 50, 10, white);
const clock = line('M23 12H77M23 88H77', white, 8) + path('M29 22H71V30L50 50L71 70V80H29V70L50 50L29 30Z', aqua);
const snow = repeat(3, (i) => at(line('M50 8V92M35 15L50 30L65 15M35 85L50 70L65 85', aqua, 6), 50, 50, 1, 60 * i));
const aim = path('M48 9L90 30L73 76L51 91L26 76L9 30Z', red) + path('M28 34L50 46L72 34L50 74Z', ink);
const up = path('M10 36L50 10L90 36V55L50 30L10 55Z M10 71L50 45L90 71V90L50 64L10 90Z', mint);
const down = at(up, 50, 50, 1, 180);
const orb =
    ring(50, 50, 34, aqua, 7) + circle(50, 50, 10, white) + at(line('M5 50Q50 78 95 50', white, 6), 50, 50, 1, -30);
const stack =
    path('M6 32L50 9L94 32L50 56Z', amber) +
    path('M6 44L50 67L94 44V56L50 79L6 56Z M6 64L50 87L94 64V74L50 97L6 74Z', '#d88346');
const wing =
    path('M4 28L37 37L50 11L63 37L96 28L79 60L60 66L50 84L40 66L21 60Z', white) +
    path('M50 32L62 52L50 68L38 52Z', '#279abc');
const explosion =
    circle(50, 50, 23, amber) + repeat(8, (i) => at(path('M43 24L50 2L57 24Z', i % 2 ? red : amber), 50, 50, 1, i * 45));
const fire =
    path('M54 4C58 28 26 32 29 55L20 42C-5 108 103 115 81 39L70 48Q76 24 54 4Z', red) +
    path('M52 43Q49 57 36 68C29 93 75 93 64 67Z', '#ffcb6a');
const missile =
    path('M36 68V26L50 4L64 26V68L80 86L50 78L20 86Z', white) +
    path('M36 28L50 4L64 28Z', red) +
    path('M44 82L50 98L56 82Z', amber);
const shot = (color = amber) =>
    at(
        path('M33 71V28L50 6L67 28V71Z', color) + rect(33, 77, 34, 10, 1, white) + line('M40 49V32', white, 5),
        50,
        50,
        1,
        38
    );
const shell = ring(50, 50, 35, amber, 9) + circle(50, 50, 15, white);
const plane =
    path('M45 18L50 5L55 18L60 40L93 63V74L57 62L55 76L67 86V93L50 88L33 93V86L45 76L43 62L7 74V63L40 40Z', white) +
    path('M50 24L56 51H44Z', aqua);
const pair = (shape) => at(shape, 29, 58, 0.65) + at(shape, 71, 39, 0.65);
const triple = (shape) => at(shape, 20, 63, 0.43) + at(shape, 52, 36, 0.66) + at(shape, 82, 63, 0.43);
const tagged = (shape, tag) => at(shape, 43, 43, 0.88) + circle(72, 72, 26, ink) + at(tag, 72, 72, 0.54);
const skillShapes = {
    rifle: [shot(), shot(aqua), pair(shot())],
    heavy: [
        repeat(4, (i) => at(missile, 27 + 46 * (i % 2), 25 + 48 * Math.floor(i / 2), 0.5, 42)),
        tagged(at(missile, 50, 50, 0.96, 45), s.target),
        triple(missile),
    ],
    elite: [at(fire, 50, 50, 1, 90), tagged(fire, down), tagged(s.armor, fire)],
    tank: [tagged(missile, explosion), pulse, pair(missile)],
    tank2: [tagged(shell, fire), tagged(explosion, up), pair(explosion)],
    tank3: [tagged(s.rate, fire), pair(at(missile, 50, 50, 0.97, 42)), triple(at(missile, 50, 50, 1, 27))],
    fighter2: [s.target, tagged(s.armor, s.damage), tagged(s.skull, s.target)],
    carrier: [
        at(plane, 50, 50, 1, 45),
        pair(at(plane, 50, 50, 1, 30)),
        at(pulse, 50, 78, 0.53) + path('M24 5H62L57 78H43Z', aqua) + path('M36 5H53L52 78H46Z', white),
    ],
};
const archive = {
    cooldown: clock,
    bossDamage: aim,
    mineralRate: tagged(s.ore, up),
    enemySlow: down,
    research: tagged(s.research, s.rate),
    farDamage: s.target,
    nearDamage: triple(shot(red)),
    stockDamage: stack,
    stunDamage: tagged(pulse, s.rate),
    slowDamage: snow,
    finisherDamage: s.damage,
    combinedArms: wing,
    flawless: tagged(s.armor, s.check),
    bossRecharge: tagged(pulse, aim),
    rescue: s.repair,
    token: s.tech,
};
const skills = {},
    records = {};
for (const [unit, set] of Object.entries(skillShapes)) {
    set.forEach((body, i) => (skills['skill_' + unit + '_' + [10, 30, 50][i]] = icon(body)));
}
for (const [key, glyph] of Object.entries(archive)) records['record_' + key] = icon(glyph);

const grid = path(hex, 'none', blue, 7) + line('M12 28L50 50L88 28M50 50V94M50 6V50M12 72L50 50L88 72', blue, 6);
const dice = rect(14, 14, 72, 72, 12, white) + circle(30, 30, 8, ink) + circle(70, 70, 8, ink) + circle(50, 50, 8, ink);
const split = path('M7 25L42 16V84L7 75ZM93 25L58 16V84L93 75Z', aqua);
const duplicate = rect(27, 12, 60, 60, 8, 'none', white, 8) + rect(10, 28, 60, 60, 8, ink, blue, 8);
const modules = {
    mine: [red, explosion],
    net: [blue, grid],
    slow: [aqua, snow],
    gravity: ['#b1a0ff', orb],
    barrier: [amber, s.armor],
    supply: ['#eabd66', s.ore],
    heal: [mint, s.repair],
    boost: [amber, s.rate],
    mirror: [aqua, split],
    copy: [blue, duplicate],
    chance: ['#dfacdd', dice],
    research: [mint, s.research],
    shield: [blue, s.armor],
    ultimate: [red, wing],
    haste: [mint, clock],
};
function sentinel(key, index) {
    const [tint, mark] = modules[key];
    const wing = [
        'M2 21L20 35V75L4 61Z',
        'M3 36L19 16V68L5 82Z',
        'M1 49L24 24V46L7 68Z',
        'M5 29H21V71H5Z',
        'M3 62L21 44V73L8 87Z',
    ][index % 5];
    const panel = path(wing, white) + rect(10, 44, 5, 13, 1, tint);
    const hull = [path(hex, '#4b6074'), circle(50, 50, 42, '#546a81'), rect(11, 12, 78, 76, 19, '#516579')][
        Math.floor(index / 5)
    ];
    const body =
        at(hull, 50, 50, 0.94) +
        at(hull.replace(/#[\da-f]{6}/i, white), 50, 46, 0.87) +
        at(hull.replace(/#[\da-f]{6}/i, ink), 50, 48, 0.69) +
        at(mark, 50, 48, 0.49);
    return icon(panel + groupFlip(panel) + body + rect(36, 81, 28, 6, 2, tint));
}
const groupFlip = (shape) => '<g transform="translate(100 0) scale(-1 1)">' + shape + '</g>';
const drones = {};
Object.keys(modules).forEach((key, i) => (drones[key] = sentinel(key, i)));
drones.hub = icon(s.sentry_hub);
module.exports = {
    skills,
    records,
    drones,
    tagged,
    up,
    down,
    grid,
    explosion,
    pulse,
    fire,
    clock,
    duplicate,
    dice,
    snow,
    aim,
};
