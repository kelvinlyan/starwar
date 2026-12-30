import type { Enemy, Soldier } from './Defense';
import { motionSheets } from './MotionSheet';

export type UnitKey = Soldier['kind'] | Enemy['kind'] | 'flyer' | 'base' | 'miner';
// Padded atlas rectangles followed by width in battlefield units.
export const unitFrames: Record<UnitKey, [number, number, number, number, number]> = {
    rifle:    [4, 4, 264, 264, 35],
    heavy:    [548, 4, 264, 264, 39],
    elite:    [820, 4, 264, 264, 38],
    tank:     [4, 276, 264, 264, 48],
    tank2:    [276, 276, 264, 264, 49],
    tank3:    [548, 276, 264, 264, 52],
    base:     [820, 276, 264, 264, 96],
    fighter2: [276, 548, 264, 264, 50],
    carrier:  [548, 548, 264, 264, 58],
    miner:    [820, 548, 264, 264, 38],
    crawler:  [4, 820, 264, 264, 29],
    runner:   [276, 820, 264, 264, 34],
    brute:    [548, 820, 264, 264, 43],
    flyer:    [820, 820, 264, 264, 37],
};
export const motionNames = Object.keys(motionSheets) as (keyof typeof motionSheets)[];
export const textures = ['army', 'command', 'frontier', 'basin', 'hangar', 'dispatches', 'abilities', 'invasion', 'diamond', 'wave-events', 'sentinels', 'workshop', 'records', ...motionNames] as const;
export const workshopFrames = { fabricator: [0, 0, 384, 384], chip: [384, 0, 128, 128] } as const;

// sentinels.png packs two icon resolutions, battlefield props and transient skill effects.
function tiles<K extends string>(x: number, y: number, size: number, columns: number, names: readonly K[]) {
    const frames = {} as Record<K, [number, number, number, number]>;
    names.forEach((name, i) => {
        frames[name] = [x + i % columns * size, y + Math.floor(i / columns) * size, size, size];
    });
    return frames;
}
export const recordFrames = tiles(0, 0, 160, 4, [
    'record_cooldown', 'record_bossDamage', 'record_mineralRate', 'record_enemySlow',
    'record_research', 'record_farDamage', 'record_nearDamage', 'record_stockDamage',
    'record_stunDamage', 'record_slowDamage', 'record_finisherDamage', 'record_combinedArms',
    'record_flawless', 'record_bossRecharge', 'record_rescue', 'record_token',
]);
const sentries = [
    'mine', 'net', 'slow', 'gravity', 'barrier', 'supply', 'heal', 'boost',
    'mirror', 'copy', 'chance', 'research', 'shield', 'ultimate', 'haste', 'hub',
] as const;
export const sentinelFrames = {
    ...tiles(0, 0, 112, 4, sentries.map(key => `sentry_${key}` as const)),
    ...tiles(0, 448, 56, 8, sentries.map(key => `mini_${key}` as const)),
    ...tiles(448, 0, 192, 3, [
        'armedMine', 'captureNet', 'frostField', 'vortex', 'barricade',
    ]),
    shieldDome: [832, 234, 192, 108] as [number, number, number, number],
    ...tiles(640, 384, 192, 2, ['projector', 'stunStars']),
    ...tiles(0, 576, 128, 8, [
        'iceShards', 'netBurst', 'oreBurst', 'healBurst', 'overclock', 'hologram', 'replicate', 'dice',
        'discovery', 'commandStar', 'hourglass', 'shieldHit', 'ignition', 'debuff', 'buff', 'comet',
    ]),
    ...tiles(0, 832, 96, 8, [
        'cast0', 'cast1', 'cast2', 'cast3', 'emp0', 'emp1', 'emp2', 'emp3',
        'shatter0', 'shatter1', 'shatter2', 'shatter3',
    ]),
};

export const waveEventFrames = {
    event_none: [0, 0, 96, 96],
    event_ore: [96, 0, 96, 96],
    event_oil: [192, 0, 96, 96],
    event_enemySpeed: [288, 0, 96, 96],
    event_enemyHealth: [0, 96, 96, 96],
    event_enemyDamage: [96, 96, 96, 96],
    event_enlarged: [192, 96, 96, 96],
    event_enemyCount: [288, 96, 96, 96],
    event_freePopulation: [0, 192, 96, 96],
    event_copyTroop: [96, 192, 96, 96],
    event_freeRecruit: [192, 192, 96, 96],
    event_freeResearch: [288, 192, 96, 96],
} as const;

// This small separate atlas loads with Outpost.scene, before the resources bundle.
export const launchFrames = {
    poster: [0, 0, 720, 1280],
    track: [8, 1288, 110, 32],
    fill: [136, 1296, 76, 16],
} as const;

// Packed command.png regions in pixels, with a transparent gutter between sprites.
export const commandFrames = {
    frame: [504, 834, 305, 93],
    card: [1548, 247, 176, 49],
    amber: [504, 935, 246, 76],
    jade: [758, 995, 246, 75],
    blue: [4, 1005, 246, 75],
    steel: [258, 1019, 246, 75],
    slot: [223, 1318, 153, 43],
    titleBar: [4, 480, 264, 78],
    deploy: [4, 569, 532, 164],
    red: [276, 480, 192, 56],
    coin: [1253, 1040, 107, 110],
    ore: [570, 1137, 110, 100],
    oil: [1084, 1266, 84, 110],
    plan: [1581, 1178, 110, 96],
    capacity: [570, 1245, 110, 88],
    shop: [862, 1191, 110, 96],
    upgrade: [117, 1088, 104, 110],
    build: [862, 1078, 110, 105],
    daily: [122, 1206, 93, 110],
    pass: [4, 1206, 110, 95],
    clock: [229, 1102, 104, 110],
    research: [1368, 1147, 100, 110],
    armor: [1622, 1060, 102, 110],
    repair: [1614, 707, 110, 109],
    damage: [459, 1137, 103, 110],
    rate: [459, 1255, 88, 110],
    tech: [341, 1102, 110, 104],
    trophy: [980, 1079, 110, 105],
    lock: [980, 1192, 96, 110],
    check: [341, 1214, 110, 92],
    skull: [1216, 1158, 110, 98],
    target: [1614, 589, 110, 110],
    video: [4, 1088, 105, 110],
    beacon: [1098, 1158, 110, 100],
    medal: [1216, 1264, 110, 88],
    barracks: [1196, 4, 344, 318],
    tankCamp: [840, 263, 344, 285],
    airCamp: [488, 263, 344, 298],
    hq: [1192, 330, 324, 281],
    driller: [1548, 142, 144, 97],
    pad: [1160, 619, 394, 203],
    supplies: [1391, 830, 215, 191],
    chest: [840, 556, 312, 279],
    drone: [1160, 830, 223, 202],
    back: [1021, 843, 108, 110],
    pause: [1614, 942, 108, 110],
    play: [1021, 961, 108, 110],
    musicNote: [4, 1348, 100, 100],
    damageDigits: [112, 1348, 100, 100],
    close: [512, 1019, 108, 110],
    plus: [628, 1019, 108, 110],
    minus: [1391, 1029, 108, 110],
    health: [270, 974, 110, 32],
    wave: [4, 1309, 110, 32],
    progress: [924, 1310, 110, 32],
    track: [555, 1341, 110, 32],
    compass: [1137, 1040, 108, 110],
    arrow: [1476, 1178, 97, 110],
    rank: [806, 1295, 110, 69],
    alert: [1507, 1060, 107, 110],
    flash: [1581, 1282, 110, 82],
    tracer: [1548, 304, 110, 17],
    beam: [673, 1349, 110, 22],
    fireball: [1452, 1296, 110, 50],
    fireA: [1524, 494, 196, 87],
    fireB: [817, 843, 196, 144],
    rocket: [688, 1297, 110, 44],
    claws: [688, 1193, 110, 96],
    hit: [744, 1078, 110, 107],
    blast: [223, 1220, 110, 90],
    explosion: [1524, 330, 194, 156],
    splat: [1334, 1265, 110, 85],
    shadow: [276, 544, 110, 17],
    spark: [1614, 824, 109, 110],
    silverReward: [544, 569, 258, 257],
    goldReward: [4, 741, 258, 256],
    portrait: [270, 741, 226, 225],
    disabled: [1548, 4, 132, 130],
    perimeter: [4, 4, 476, 468],
    logo: [488, 4, 700, 251],
    goldMine: [4, 1476, 256, 256],
    oilRefinery: [268, 1476, 256, 256],
    goldWorks: [532, 1476, 256, 256],
    bountyCenter: [796, 1476, 256, 256],
    dock: [1060, 1476, 300, 112],
    shortcut: [1368, 1476, 154, 154],
    offline: [1530, 1476, 115, 115],
    heart: [1060, 1600, 92, 92],
    padLights: [1160, 1640, 174, 90],
    exhaust: [1342, 1640, 112, 80],
    visor: [1462, 1640, 56, 24],
} as const;

// Packed abilities.png regions for the 24 level unlocks and combat effects.
export const abilityFrames = {
    arcFX: [4, 678, 214, 68],
    igniteFX: [676, 589, 48, 72],
    impactFX: [347, 4, 216, 167],
    lockFX: [228, 488, 92, 90],
    orbitalFX: [4, 4, 142, 258],
    pulseFX: [571, 4, 196, 137],
    skill_carrier_10: [4, 589, 104, 81],
    skill_carrier_30: [116, 589, 104, 80],
    skill_carrier_50: [633, 270, 104, 101],
    skill_elite_10: [116, 382, 104, 98],
    skill_elite_30: [4, 270, 76, 104],
    skill_elite_50: [88, 270, 94, 104],
    skill_fighter2_10: [300, 270, 102, 104],
    skill_fighter2_30: [564, 589, 104, 73],
    skill_fighter2_50: [410, 270, 103, 104],
    skill_heavy_10: [4, 382, 104, 98],
    skill_heavy_30: [328, 488, 104, 88],
    skill_heavy_50: [228, 589, 104, 79],
    skill_rifle_10: [664, 488, 104, 83],
    skill_rifle_30: [776, 488, 104, 83],
    skill_rifle_50: [340, 589, 104, 75],
    skill_tank2_10: [788, 382, 104, 93],
    skill_tank2_30: [452, 589, 104, 74],
    skill_tank2_50: [340, 382, 104, 96],
    skill_tank3_10: [440, 488, 104, 88],
    skill_tank3_30: [745, 270, 104, 100],
    skill_tank3_50: [4, 488, 104, 93],
    skill_tank_10: [452, 382, 104, 95],
    skill_tank_30: [676, 382, 104, 93],
    skill_tank_50: [564, 382, 104, 94],
    slowFX: [338, 678, 72, 66],
    warningFX: [154, 4, 185, 186],
    wingFX: [226, 678, 104, 67],
} as const;

// Invasion atlas
export const invasionFrames = {
    bulwark: [6, 6, 228, 163],
    reaper: [246, 6, 228, 180],
    brood: [486, 6, 228, 164],
    carapace: [6, 206, 99, 112],
    frenzy: [125, 206, 112, 91],
    hatch: [244, 206, 112, 92],
    gear: [363, 206, 112, 110],
    speaker: [482, 206, 112, 89],
    manual: [601, 206, 112, 103],
} as const;
