const supportCosts = [25, 45, 70, 100, 140] as const;

/** Campaign gates and blueprint prices shared by the building map, results and rewards. */
export const buildings = {
    base: { name: '基地', requiredWave: 0, costs: [30, 50, 80, 120] },
    barracks: { name: '陆战营', requiredWave: 30, costs: [25, 45, 70, 100, 140] },
    tankCamp: { name: '装甲营', requiredWave: 60, costs: [40, 60, 85, 115, 155] },
    airCamp: { name: '航空营', requiredWave: 100, costs: [60, 80, 105, 135, 175] },
    goldMine: { name: '矿物挖掘所', requiredWave: 0, costs: supportCosts },
    oilRefinery: { name: '石油精炼厂', requiredWave: 0, costs: supportCosts },
    goldWorks: { name: '金币加工场', requiredWave: 0, costs: supportCosts },
    bountyCenter: { name: '赏金中心', requiredWave: 0, costs: supportCosts },
} as const;

export type Building = keyof typeof buildings;
export const camps = ['barracks', 'tankCamp', 'airCamp'] as const;
export type Camp = typeof camps[number];
export const supportBuildings = ['goldMine', 'oilRefinery', 'goldWorks', 'bountyCenter'] as const;
export type SupportBuilding = typeof supportBuildings[number];
export const buildingKeys: readonly Building[] = ['base', ...camps, ...supportBuildings];
export const maxBaseLevel = buildings.base.costs.length + 1;
type Levels = Readonly<Record<Building, number>>;

export function openedCamps(levels: Readonly<Record<Camp, number>>, previous: number, best: number) {
    return camps.filter(key => levels[key] === 0 && buildings[key].requiredWave > previous
        && buildings[key].requiredWave <= best);
}

const offlineHours = [8, 12, 16, 20, 24, 32] as const;

export const supportEffects: Record<SupportBuilding, readonly string[]> = {
    goldMine: ['开局获得 100 矿物', '开局获得 1 辆矿车，不占人口', '每过一回合有 5% 概率获得 1,000 矿物',
        '每过一回合有 5% 概率获得 1 辆不占人口的矿车', '矿物采集效率 +20%'],
    oilRefinery: ['开局获得 100 石油', '开局获得 1 辆油车，不占人口', '每过一回合有 5% 概率获得 1,000 石油',
        '每过一回合有 5% 概率获得 1 辆不占人口的油车', '石油采集效率 +20%'],
    goldWorks: offlineHours.slice(1).map(hours => `金币累计上限提高至 ${hours} 小时`),
    bountyCenter: ['每击杀 1 个敌人获得 1 矿物', '每击杀 1 个敌人获得 1 石油', '每次击杀有 10% 概率获得 10 矿物',
        '每次击杀有 10% 概率获得 10 石油', '每次击杀有 20% 概率获得 10 矿物和 10 石油'],
};

export function offlineHoursLimit(level: number) {
    return offlineHours[Math.max(0, Math.min(level, offlineHours.length - 1))];
}

export function buildingUpgrade(key: Building, levels: Levels, best: number, blueprints: number) {
    const { requiredWave, costs } = buildings[key];
    const level = levels[key];
    const cost: number | undefined = costs[key === 'base' ? level - 1 : level];
    const reason = cost === undefined ? '已达到最高等级' :
        best < requiredWave ? `通关第 ${requiredWave} 回合后可建设，当前最高 ${best} 回合` :
        key !== 'base' && level >= levels.base ? '请先将基地升至 Lv.' + (level + 1) :
        blueprints < cost ? `图纸不足，还需 ${cost - blueprints} 张` : '';
    return { cost, reason };
}
