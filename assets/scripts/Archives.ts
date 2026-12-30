import { FragmentCollection, validCount } from './FragmentCollection';
import type { ArtKey } from './Visuals';

export const archiveTokenIcon = 'record_token';
export const archiveTokenInterval = 10;
const costs = [1, 3, 6, 10, 15] as const;
export const archiveMaxLevel = costs.length;
const startingTokens = 1;
// Enemies stop 30 units from the base. Use a shorter near zone so the two bonuses don't cancel.
export const archiveRange = { farStep: 50, nearStart: 180, nearStep: 30, maxStacks: 5 } as const;

// One tuning table drives both the preview for each tier and the battle snapshot.
type Entry = { name: string; icon: ArtKey; step: number; describe: (value: number) => string };
const entries = {
    cooldown: { name: '快速充能', icon: 'record_cooldown', step: 4,
        describe: n => `哨兵冷却时间减少 ${n}%` },
    bossDamage: { name: '斩首行动', icon: 'record_bossDamage', step: 6,
        describe: n => `对首领造成的伤害增加 ${n}%` },
    mineralRate: { name: '精密采掘', icon: 'record_mineralRate', step: 8,
        describe: n => `基地和矿车的矿物产量增加 ${n}%` },
    enemySlow: { name: '行军阻滞', icon: 'record_enemySlow', step: 3,
        describe: n => `敌人移动速度降低 ${n}%` },
    research: { name: '灵感迸发', icon: 'record_research', step: 5,
        describe: n => `每通关一回合有 ${n}% 概率使一项可重复的局内研究升 1 级` },
    farDamage: { name: '纵深打击', icon: 'record_farDamage', step: 1,
        describe: n => `敌人距基地每远 ${archiveRange.farStep}，伤害增加 ${n}%，最高 ${archiveRange.maxStacks * n}%` },
    nearDamage: { name: '近防火网', icon: 'record_nearDamage', step: 1,
        describe: n => `从距离基地 ${archiveRange.nearStart} 起，每靠近 ${archiveRange.nearStep}，伤害增加 ${n}%，最高 ${archiveRange.maxStacks * n}%` },
    stockDamage: { name: '储备火力', icon: 'record_stockDamage', step: 0.5,
        describe: n => `每持有 100 矿物，伤害增加 ${n}%，最高 ${10 * n}%` },
    stunDamage: { name: '震荡追击', icon: 'record_stunDamage', step: 10,
        describe: n => `对眩晕敌人造成的伤害增加 ${n}%` },
    slowDamage: { name: '迟滞打击', icon: 'record_slowDamage', step: 6,
        describe: n => `对被兵种或哨兵减速的敌人，伤害增加 ${n}%` },
    finisherDamage: { name: '残敌追击', icon: 'record_finisherDamage', step: 8,
        describe: n => `对生命值不高于 30% 的敌人，伤害增加 ${n}%` },
    combinedArms: { name: '协同作战', icon: 'record_combinedArms', step: 2,
        describe: n => `陆战队、装甲部队、航空部队每多上阵一类，全军攻速增加 ${n}%，最高 ${2 * n}%` },
    flawless: { name: '无损补给', icon: 'record_flawless', step: 25,
        describe: n => `本回合基地未损失生命值，通关时额外获得 ${n} 矿物` },
    bossRecharge: { name: '胜利脉冲', icon: 'record_bossRecharge', step: 1,
        describe: n => `击杀首领后，所有哨兵的剩余冷却缩短 ${n} 秒` },
    rescue: { name: '紧急抢修', icon: 'record_rescue', step: 10,
        describe: n => `每场战斗首次受到致命伤时，恢复 ${n}% 最大生命并免伤 2 秒` },
} satisfies Record<string, Entry>;

export type ArchiveKey = keyof typeof entries;
export type ArchiveLevels = Partial<Record<ArchiveKey, number>>;
export const archiveKeys = Object.keys(entries) as ArchiveKey[];

export function archiveSpec(key: ArchiveKey, level: number) {
    const { name, icon, step, describe } = entries[key];
    return { name, icon, description: describe(step * Math.max(1, Math.min(level, archiveMaxLevel))) };
}

export function archiveEffects(levels: ArchiveLevels) {
    const effects = {} as Record<ArchiveKey, number>;
    for (const key of archiveKeys) {
        const level = Math.min(archiveMaxLevel, validCount(levels[key]));
        const value = level * entries[key].step;
        effects[key] = key === 'flawless' || key === 'bossRecharge' ? value : value / 100;
    }
    return effects;
}

export class ArchiveCollection extends FragmentCollection<ArchiveKey> {
    constructor() {
        super(archiveKeys, costs);
        this.tokens = startingTokens;
    }

    get save() { return { ...this.fragmentSave, tokens: this.tokens, daily: this.dailySave }; }

    restore(raw: unknown) {
        const data = raw as Partial<ArchiveCollection['save']> | undefined;
        this.tokens = data ? validCount(data.tokens) : startingTokens;
        this.restoreFragments(data);
        this.restoreDaily(data?.daily);
    }
}
