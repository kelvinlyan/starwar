import { buildings } from './Buildings';

/** One schedule drives the wave forecast and spawning. */
export const finalWave = 1000;
export const waveSeconds = 20;
export const openingSeconds = 5;
export const firstAirWave = buildings.barracks.requiredWave + 1;
export const openingWaves = { through: 10, count: 20, hp: 5, damage: 1, attackInterval: 1 };
export const eventInterval = 10;
export const eventEnterSeconds = 0.32;
export const eventCountdownSeconds = 3;
export const eventExitSeconds = 0.26;
export const eventTransitionSeconds = eventEnterSeconds + eventCountdownSeconds + eventExitSeconds;
export const firstBossWave = 20;
export const bossInterval = 10;
export const bosses = {
    bulwark: {
        title: '铁甲虫王', trait: '甲壳', icon: 'carapace', hint: '半血前减伤 35%，集中火力破甲',
        health: 0.9, speed: 32, damage: 8,
    },
    reaper: {
        title: '狂刃猎手', trait: '狂暴', icon: 'frenzy', hint: '半血后移速翻倍，用减速和击退拦截',
        health: 1, speed: 36, damage: 9,
    },
    brood: {
        title: '裂巢母皇', trait: '分裂', icon: 'hatch', hint: '死亡时分裂出 4 只幼虫，准备范围攻击',
        health: 1.05, speed: 32, damage: 8,
    },
} as const;
export type BossKind = keyof typeof bosses;
const rotation: BossKind[] = ['bulwark', 'reaper', 'brood'];
export const shellReduction = 0.35;
export const broodSize = 4;
export const formations = {
    standard: { name: '常规进攻', hint: '敌人从四面八方攻向基地' },
    swarm: { name: '密集虫潮', hint: '敌人成群进攻，范围伤害更有效' },
    sprint: { name: '急速突袭', hint: '迅捷虫增多，在基地周围补充火力' },
    armor: { name: '重甲推进', hint: '重型敌人增多，集中火力攻击' },
    air: { name: '空中突袭', hint: '飞行怪增多，提前部署对空部队' },
    commander: { name: '首领来袭', hint: '优先处理首领' },
} as const;
type Formation = keyof typeof formations;
export type WavePlan = {
    wave: number; formation: Formation; count: number; pack: number; gap: number;
    flyers: boolean; hasFlyers: boolean; boss?: BossKind; name: string; hint: string;
};

export function planWave(wave: number, airDefense: boolean, extraEnemies: boolean): WavePlan {
    const n = Math.max(1, Math.min(finalWave, wave));
    const opening = n <= openingWaves.through;
    const bossIndex = (n - firstBossWave) / bossInterval;
    const boss = bossIndex >= 0 && Number.isInteger(bossIndex) ? rotation[bossIndex % rotation.length] : undefined;
    const flyers = n >= firstAirWave && airDefense;
    let formation: Formation = 'standard';
    if (boss) formation = 'commander';
    else if (!opening) {
        switch (n % 10) {
            case 2: case 7: formation = 'swarm'; break;
            case 4: formation = 'sprint'; break;
            case 6: formation = flyers ? 'air' : 'sprint'; break;
            case 9: formation = 'armor'; break;
        }
    }
    const regular = opening ? openingWaves.count : Math.min(60, 20 + Math.floor((n - 10) / 6));
    const count = Math.round(regular * (formation === 'swarm' ? 1.25 : 1) * (extraEnemies ? 1.1 : 1));
    const pack = opening ? 1 : n <= 35 ? 2 : n <= 65 ? 3 : n <= 120 ? 4 : n <= 200 ? 5 : n <= 300 ? 7 : 9;
    return {
        wave: n, formation, boss, flyers, count, pack,
        hasFlyers: flyers && formation !== 'armor' && formation !== 'sprint',
        gap: opening ? Math.max(0.27, 0.92 - n * 0.036) : n <= 35 ? 1.05 : n <= 100 ? 0.92 : 0.8,
        name: boss ? bosses[boss].title : formations[formation].name,
        hint: boss ? bosses[boss].hint : formations[formation].hint,
    };
}

// Normal enemies and ordinary bosses follow separate geometric curves. After wave 200
// the curves flatten so a squad that cleared the main challenges can keep advancing.
const healthCurve = [
    // Wave, normal HP, boss HP before traits
    [1, 5, 0], [5, 7, 0], [10, 12, 0], [11, 15, 0],
    [20, 32, 1_100], [30, 58, 1_900], [40, 195, 8_000],
    [50, 440, 24_000], [60, 780, 65_000], [80, 1_700, 190_000],
    [100, 3_500, 640_000], [120, 12_500, 15_000_000], [140, 36_000, 110_000_000],
    [160, 85_000, 460_000_000], [180, 150_000, 820_000_000], [200, 215_000, 1_400_000_000],
    [300, 295_000, 1_500_000_000], [500, 460_000, 1_650_000_000],
    [750, 630_000, 1_850_000_000], [1000, 800_000, 2_000_000_000],
] as const;

// Apply only to the boss on this wave. Interpolating a peak would also harden its neighbours.
const bossHealthMultiplier: Readonly<Partial<Record<number, number>>> = {
    100: 1.6, 120: 2, 140: 2, 160: 2.1, 180: 2, 200: 10,
};

function healthAt(wave: number, column: 1 | 2) {
    const i = healthCurve.findIndex(([end]) => wave <= end);
    const upper = healthCurve[i];
    if (upper[0] === wave) return upper[column];
    const lower = healthCurve[i - 1];
    const progress = (wave - lower[0]) / (upper[0] - lower[0]);
    return lower[column] * (upper[column] / lower[column]) ** progress;
}

export function enemyAt(plan: WavePlan, index: number) {
    // Boss arrives with the second pack, giving a full approach before it reaches the city.
    const boss = index === plan.pack ? plan.boss : undefined;
    const { wave, formation } = plan;
    const opening = wave <= openingWaves.through;
    const ordinal = index + 1;
    const heavy = !!boss || (wave >= 3 && ordinal % (formation === 'armor' ? 3 : 6) === 0);
    const runner = wave >= 2 && !heavy && ordinal % (formation === 'sprint' || formation === 'air' ? 2 : 3) === 0;
    const kind = heavy ? 'brute' : runner ? 'runner' : 'crawler';
    const airborne = runner && plan.flyers && (formation === 'air' || formation !== 'sprint' && ordinal % 4 !== 0);
    const age = Math.max(0, wave - 10);
    const hp = Math.round(boss ? healthAt(wave, 2) * bosses[boss].health * (bossHealthMultiplier[wave] ?? 1)
        : healthAt(wave, 1) * (opening ? 1 : heavy ? 2.2 : runner ? 0.72 : 1));
    const damage = opening ? openingWaves.damage : (1 + age * 0.075) * (boss ? bosses[boss].damage : heavy ? 1.7 : runner ? 0.8 : 1);
    const speed = boss ? bosses[boss].speed : (heavy ? 21 : runner ? 65 : 40) + Math.min(16, wave);
    return { kind, airborne, boss, hp, damage, speed } as const;
}
