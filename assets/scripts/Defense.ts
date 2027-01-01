import {
    BossKind, broodSize, enemyAt, eventCountdownSeconds, eventExitSeconds, eventInterval,
    eventTransitionSeconds, finalWave, openingSeconds, openingWaves, planWave, WavePlan, waveSeconds,
} from './Waves';
import { buildings, maxBaseLevel, SupportBuilding, supportBuildings } from './Buildings';
export { finalWave } from './Waves';
import { canTarget, isHeavy, UnitCombat } from './UnitCombat';
import { skillLevels, skillRank, SkillRank, skillTuning } from './UnitSkills';
import { AccessoryKey, AccessoryLevels, BattleAccessories } from './Accessories';
import { archiveEffects, ArchiveLevels, archiveTokenInterval } from './Archives';
import { systemUnlockWaves } from './Rewards';
export { systemUnlockWaves } from './Rewards';
import type { BattleMotion } from './BattleMotion';

export type SoldierKind = 'rifle' | 'heavy' | 'elite' | 'tank' | 'tank2' | 'tank3' | 'fighter2' | 'carrier';
type LegacyTech = 'mechanicalTech' | 'flightTech' | 'carrierTech';
type CampResearch = 'infantryTraining' | 'infantryMastery' | 'tankTraining' | 'tankMastery' | 'airTraining' | 'airMastery';
const settlementResearch = ['waveGold', 'waveBlueprintChance', 'waveChipChance', 'waveDiamondChance'] as const;
type SettlementResearch = typeof settlementResearch[number];
const settlementLimits: Record<SettlementResearch, number> = {
    waveGold: 20, waveBlueprintChance: 10, waveChipChance: 5, waveDiamondChance: 10,
};
const blueprintInterval = 5;
type SettlementBonus = { blueprints: number; tickets: number; diamonds: number };
const emptySettlementBonus: SettlementBonus = { blueprints: 0, tickets: 0, diamonds: 0 };
export type Recruit = 'capacity' | 'miner' | 'driller' | SoldierKind;
export type Research = 'base' | 'armor' | 'repair' | 'damage' | 'rate' | 'waveOre' | 'waveOil'
    | 'oilUnlock' | 'barracks' | 'infantryTech' | 'tankCamp' | 'tankDamage' | 'tankRate' | 'tankTech'
    | 'airCamp' | 'airDamage' | 'airRate' | 'airTech' | CampResearch | LegacyTech | SettlementResearch;
export type Upgrade = Recruit | Research;
export const researchQuantities = [1, 10, 100] as const;
export type ResearchQuantity = typeof researchQuantities[number];
const tankAndAirResearch: readonly Upgrade[] = ['tankDamage', 'tankRate', 'airDamage', 'airRate'];
const repeatableResearch: readonly Upgrade[] = [
    'armor', 'repair', 'waveOre', 'waveOil', 'damage', 'rate', ...tankAndAirResearch,
];
const randomResearchLimit = 15;
export type Cost = { ore: number; oil: number };
type Levels = Record<Upgrade | SupportBuilding, number>;
type Worker = 'miner' | 'driller';
type EnemyKind = 'crawler' | 'runner' | 'brute';
type Position = { x: number; y: number };
export type Soldier = Position & {
    kind: SoldierKind; postAngle: number; facing: number; cooldown: number;
    populationExempt?: boolean; copied?: boolean;
};
export type Enemy = {
    id: number; kind: EnemyKind; x: number; y: number;
    hp: number; maxHp: number; speed: number; damage: number; hit: number; airborne?: boolean;
    attackElapsed?: number; enlarged?: boolean; boss?: BossKind; hatchling?: boolean; entering?: boolean;
    wave?: number;
};
export type Effect = {
    type: 'shot' | 'hit' | 'burst' | 'strike' | 'flame' | 'laser' | 'pierce' | 'lockOn'
        | 'warning' | 'aftershock' | 'shellBreak' | 'frenzy' | 'cannon' | 'melt';
    x: number; y: number; toX: number; toY: number; time: number;
    style?: 'flame' | 'shell' | 'air'; radius?: number; damage?: number; halfAngle?: number; charge?: number;
    source?: SoldierKind; lane?: number; heading?: number; fallen?: Enemy; emitter?: Soldier;
    variant?: 'twin' | 'focus' | 'reserve' | 'salvo' | 'wing';
};

const FULL_TURN = Math.PI * 2;
const radians = (degrees: number) => degrees * Math.PI / 180;
export const flameHalfAngle = radians(30);
export const station = { inner: 84, outer: 112, tolerance: radians(10) };
const postRadius = (station.inner + station.outer) / 2;
const cityAlert = 220;
const enemyEntryInset = 18;
const enemySpawnMargin = 12;
const initialOre = 100;
const initialOil = 0;
const oilUnlockReward = 100;
const initialHp = 10;
const reinforcementHp = 7;
const tutorialSeconds = openingSeconds - 2;
const baseResearchGains = {
    armor: { permanent: 3, battle: 2 },
    repair: { permanent: 0.3, battle: 0.2 },
    waveOre: { permanent: 3, battle: 2 },
    waveOil: { permanent: 3, battle: 2 },
} as const;
const eventChance = 0.2;
const eventBoost = 1.1;
const enlargedBoost = 1.5;
const waveEvents = {
    none: '什么事也没发生',
    ore: '矿物采集效率 +10%',
    oil: '石油采集效率 +10%',
    enemySpeed: '怪物移动速度 +10%',
    enemyHealth: '怪物生命 +10%',
    enemyDamage: '怪物伤害 +10%',
    enlarged: '20% 怪物体型变大，生命与伤害 +50%',
    enemyCount: '每回合怪物数量 +10%',
    freePopulation: '雇佣部队有 20% 概率不占人口',
    copyTroop: '人口充足时，雇佣有 20% 概率额外获得 1 个单位',
    freeRecruit: '雇佣部队有 20% 概率使同兵种下次免费',
    freeResearch: '升级研究有 20% 概率使同项目下次免费',
} as const;
type WaveEvent = keyof typeof waveEvents;
const waveEventKinds = Object.keys(waveEvents) as WaveEvent[];
type AdRewardNode = {
    kind: 'ore' | 'capacity';
    amount: number;
    wave: number;
    requiresFullPopulation?: boolean;
};
const adRewardNodes: readonly AdRewardNode[] = [
    { kind: 'ore', amount: 500, wave: 0 },
    { kind: 'capacity', amount: 3, wave: 10, requiresFullPopulation: true },
];
const timedSupply: AdRewardNode = { kind: 'ore', amount: 2000, wave: 25 };
type AdRewardProgress = { next: number; unlocked: boolean };
const enemyDamageScale = 0.2;
export const designWidth = 720;
export const battlefieldWidth = 540;
const rangeUnit = 70 * battlefieldWidth / designWidth;
const movementUnit = 64;
const combatResearchTier = 10;
const combatResearchBaseGain = 5;
const combatSpeedTierGain = 0.5;
const goldPriceTiers = 5;
const unitUpgrade = { base: 100, increase: 25, damagePerLevel: 12 } as const;

function tieredResearchTotal(level: number, initialStep: number, tierGain = 1) {
    const tiers = Math.floor(level / combatResearchTier);
    const remaining = level % combatResearchTier;
    const extra = combatResearchTier * tiers * (tiers - 1) / 2 + remaining * tiers;
    return level * initialStep + extra * tierGain;
}

function combatResearchBonus(level: number, tierGain = 1) {
    return tieredResearchTotal(level, combatResearchBaseGain, tierGain);
}

// After ten increases, scale the previous step by 1.2, 1.3, 1.5, 1.7, ...
// Integer tenths keep rounding consistent for every resource.
function tieredPrice(base: number, level: number, initialStep: number, currency: 'gold' | 'resources') {
    if (initialStep === 0) return base;
    let price = base;
    let step = initialStep;
    let multiplier = 12;
    for (let tier = 1; level > combatResearchTier && Number.isFinite(price); tier++) {
        // After five tiers, permanent research adds the original step to each new tier.
        if (currency === 'gold' && tier === goldPriceTiers) {
            return price + tieredResearchTotal(level, step, initialStep);
        }
        price += combatResearchTier * step;
        level -= combatResearchTier;
        step = Math.floor(step * multiplier / 10);
        multiplier += multiplier === 12 ? 1 : 2;
    }
    return price + level * step;
}

type Troop = {
    firstAngle: number; alert: number; range: number; speed: number;
    damage: number; reload: number; population: number; role: string;
    branch: 'infantry' | 'tank' | 'air';
    targets?: 'ground' | 'air'; directTargets?: number; splash?: number; style?: Effect['style'];
};
const troops: Record<SoldierKind, Troop> = {
    rifle: { firstAngle: radians(100), alert: 205, range: 2.5 * rangeUnit, speed: 1.3 * movementUnit,
        damage: 7, reload: 1 / 1.7, population: 1, branch: 'infantry', role: '远程连射 · 对地', targets: 'ground' },
    heavy: { firstAngle: radians(190), alert: 190, range: 2.7 * rangeUnit, speed: 0.7 * movementUnit,
        damage: 40, reload: 1 / 0.6, population: 2, branch: 'infantry', role: '地面/空中 · 一次最多攻击 3 个',
        directTargets: 3, style: 'shell' },
    elite: { firstAngle: radians(40), alert: 222, range: 2.3 * rangeUnit, speed: 0.9 * movementUnit,
        damage: 30, reload: 1 / 1.4, population: 3, branch: 'infantry', role: '持续火焰 · 范围对地', targets: 'ground' },
    tank: { firstAngle: radians(235), alert: 227, range: 3.3 * rangeUnit, speed: 1.4 * movementUnit,
        damage: 90, reload: 1, population: 2, branch: 'tank', role: '单体对空', targets: 'air', style: 'shell' },
    tank2: { firstAngle: radians(275), alert: 240, range: 3.1 * rangeUnit, speed: 1.1 * movementUnit,
        damage: 130, reload: 1 / 0.6, population: 3, branch: 'tank', role: '溅射炮击 · 对地', targets: 'ground', splash: 45, style: 'shell' },
    tank3: { firstAngle: radians(325), alert: 245, range: 2.8 * rangeUnit, speed: 0.6 * movementUnit,
        damage: 50, reload: 1 / 2.4, population: 5, branch: 'tank', role: '快速单体炮击 · 对地/空', style: 'shell' },
    fighter2: { firstAngle: radians(350), alert: 250, range: 3.2 * rangeUnit, speed: 1.8 * movementUnit, damage: 1200, reload: 1 / 1.2,
        population: 6, branch: 'air', role: '单体输出 · 持续激光', style: 'air' },
    carrier: { firstAngle: radians(20), alert: 252, range: 10 * rangeUnit, speed: movementUnit, damage: 6000, reload: 1 / 0.4,
        population: 8, branch: 'air', role: '范围输出 · 主炮轰炸', splash: 71, style: 'air' },
};
const branchNames = { infantry: '陆战队', tank: '装甲部队', air: '航空部队' } as const;
const soldierKinds = Object.keys(troops) as SoldierKind[];
const battleBaseCosts: readonly number[] = [100, 500, 1000];
const battleUnlocks = [['oilUnlock', 2], ['barracks', 2], ['tankCamp', 3], ['airCamp', 4]] as const;
const unavailable: Upgrade[] = ['mechanicalTech', 'flightTech', 'carrierTech'];
const trainingByBranch = {
    infantry: ['infantryTraining', 'infantryMastery'],
    tank: ['tankTraining', 'tankMastery'],
    air: ['airTraining', 'airMastery'],
} as const;
const campResearch: readonly CampResearch[] = Object.values(trainingByBranch).flat();
const researchOnce: Upgrade[] = ['oilUnlock', 'infantryTech', 'tankTech', 'airTech', ...campResearch];
const campByBranch = { infantry: 'barracks', tank: 'tankCamp', air: 'airCamp' } as const;
const techCamp = { infantryTech: 'barracks', tankTech: 'tankCamp', airTech: 'airCamp' } as const;
type UnitTech = keyof typeof techCamp;
const unitTechs: readonly UnitTech[] = ['infantryTech', 'tankTech', 'airTech'];
const tankCampItems: Upgrade[] = ['tank', 'tank2', 'tank3', 'tankDamage', 'tankRate', 'tankTech'];
const airCampItems: Upgrade[] = ['fighter2', 'carrier', 'airDamage', 'airRate', 'airTech'];

export function isSoldierKind(key: Upgrade): key is SoldierKind {
    return Object.prototype.hasOwnProperty.call(troops, key);
}

export const upgrades: Record<Upgrade, { title: string; cost: Cost; secondCost?: Cost; growth?: number; increase?: Cost }> = {
    capacity: { title: '购买人口', cost: { ore: 100, oil: 0 }, increase: { ore: 250, oil: 0 } },
    miner: { title: '矿车', cost: { ore: 75, oil: 0 }, increase: { ore: 185, oil: 0 } },
    driller: { title: '油车', cost: { ore: 70, oil: 65 }, increase: { ore: 195, oil: 185 } },
    rifle: { title: '陆战队 1 · 机枪兵', cost: { ore: 25, oil: 0 }, increase: { ore: 75, oil: 0 } },
    heavy: { title: '陆战队 2 · 火箭兵', cost: { ore: 95, oil: 60 }, increase: { ore: 240, oil: 150 } },
    elite: { title: '陆战队 3 · 焚烧兵', cost: { ore: 80, oil: 110 }, increase: { ore: 197, oil: 301 } },
    tank: { title: '装甲部队 1 · 防空战车', cost: { ore: 59, oil: 69 }, increase: { ore: 157, oil: 186 } },
    tank2: { title: '装甲部队 2 · 攻城坦克', cost: { ore: 98, oil: 147 }, increase: { ore: 261, oil: 396 } },
    tank3: { title: '装甲部队 3 · 重装机甲', cost: { ore: 155, oil: 194 }, increase: { ore: 411, oil: 516 } },
    fighter2: { title: '航空部队 1 · 重型战斗机', cost: { ore: 300, oil: 200 }, secondCost: { ore: 1100, oil: 800 }, growth: 1.37 },
    carrier: { title: '航空部队 2 · 空中航母', cost: { ore: 400, oil: 600 }, secondCost: { ore: 1400, oil: 2200 }, growth: 1.40 },
    base: { title: '基地等级', cost: { ore: battleBaseCosts[0], oil: 0 } },
    armor: { title: '基地生命值', cost: { ore: 10, oil: 0 }, increase: { ore: 8, oil: 0 } },
    repair: { title: '基地恢复速度', cost: { ore: 10, oil: 0 }, increase: { ore: 8, oil: 0 } },
    damage: { title: '陆战攻击力', cost: { ore: 15, oil: 0 }, increase: { ore: 7, oil: 0 } },
    rate: { title: '陆战攻速', cost: { ore: 30, oil: 0 }, increase: { ore: 8, oil: 0 } },
    waveOre: { title: '每回合获得矿物', cost: { ore: 10, oil: 0 }, increase: { ore: 10, oil: 0 } },
    waveOil: { title: '每回合获得石油', cost: { ore: 0, oil: 10 }, increase: { ore: 0, oil: 10 } },
    waveGold: { title: '每回合获得金币', cost: { ore: 100, oil: 0 } },
    waveBlueprintChance: { title: '每回合获得图纸概率', cost: { ore: 150, oil: 0 } },
    waveChipChance: { title: '每回合获得芯片概率', cost: { ore: 200, oil: 0 } },
    waveDiamondChance: { title: '每回合获得钻石概率', cost: { ore: 250, oil: 0 } },
    oilUnlock: { title: '解锁石油', cost: { ore: 100, oil: 0 } },
    barracks: { title: '解锁陆战营', cost: { ore: 100, oil: 0 } },
    infantryTech: { title: '陆战科技', cost: { ore: 1000, oil: 500 } },
    tankCamp: { title: '解锁装甲营', cost: { ore: 135, oil: 0 }, growth: 1 },
    tankDamage: { title: '装甲攻击力', cost: { ore: 0, oil: 70 }, increase: { ore: 0, oil: 36 } },
    tankRate: { title: '装甲攻速', cost: { ore: 0, oil: 120 }, increase: { ore: 0, oil: 38 } },
    tankTech: { title: '装甲科技', cost: { ore: 0, oil: 200 }, growth: 1 },
    airCamp: { title: '解锁航空营', cost: { ore: 200, oil: 0 } },
    airDamage: { title: '航空攻击力', cost: { ore: 150, oil: 150 }, increase: { ore: 50, oil: 50 } },
    airRate: { title: '航空攻速', cost: { ore: 200, oil: 200 }, increase: { ore: 53, oil: 53 } },
    airTech: { title: '航空科技', cost: { ore: 135, oil: 135 } },
    infantryTraining: { title: '陆战科技 I', cost: { ore: 250, oil: 0 } },
    infantryMastery: { title: '陆战科技 II', cost: { ore: 500, oil: 0 } },
    tankTraining: { title: '装甲科技 I', cost: { ore: 0, oil: 350 } },
    tankMastery: { title: '装甲科技 II', cost: { ore: 0, oil: 700 } },
    airTraining: { title: '航空科技 I', cost: { ore: 225, oil: 225 } },
    airMastery: { title: '航空科技 II', cost: { ore: 450, oil: 450 } },
    mechanicalTech: { title: '装甲制造', cost: { ore: 115, oil: 33 }, growth: 1 },
    flightTech: { title: '航空工程', cost: { ore: 170, oil: 55 }, growth: 1 },
    carrierTech: { title: '空中舰载', cost: { ore: 230, oil: 95 }, growth: 1 },
};

// Gold costs are independent of battle currency. One-time technologies have no price step.
type GoldPrice = { base: number; increase?: number };
const permanentResearchPrices: Partial<Record<Upgrade, GoldPrice>> = {
    armor: { base: 10, increase: 8 },
    repair: { base: 10, increase: 8 },
    waveOre: { base: 10, increase: 10 },
    waveOil: { base: 10, increase: 10 },
    damage: { base: 100, increase: 8 },
    rate: { base: 150, increase: 12 },
    tankDamage: { base: 120, increase: 10 },
    tankRate: { base: 180, increase: 15 },
    airDamage: { base: 150, increase: 12 },
    airRate: { base: 225, increase: 18 },
    infantryTraining: { base: 250 },
    infantryMastery: { base: 500 },
    tankTraining: { base: 350 },
    tankMastery: { base: 700 },
    airTraining: { base: 450 },
    airMastery: { base: 900 },
    waveGold: { base: 100, increase: 100 },
    waveBlueprintChance: { base: 150, increase: 200 },
    waveChipChance: { base: 200, increase: 500 },
    waveDiamondChance: { base: 250, increase: 250 },
};

type SaveProgress = {
    levels: Levels; ore: number; oil?: number; hp: number;
    wave: number; kills: number; time: number; remaining: number; timer: number;
    enemies: Enemy[];
};
const objectiveTypes = {
    kills: { label: '击杀怪物', goal: 15, oil: false },
    earnOre: { label: '获得矿物', goal: 80, oil: false },
    spendOre: { label: '消耗矿物', goal: 60, oil: false },
    earnOil: { label: '获得石油', goal: 30, oil: true },
    spendOil: { label: '消耗石油', goal: 30, oil: true },
    hireTroop: { label: '雇佣战斗部队', goal: 1, oil: false },
    hireMiner: { label: '部署矿车', goal: 1, oil: false },
    hireDriller: { label: '部署油车', goal: 1, oil: true },
} as const;
type ObjectiveKind = keyof typeof objectiveTypes;
type Objective = { kind: ObjectiveKind; goal: number; progress: number; cooldown: number };
const objectiveKinds = Object.keys(objectiveTypes) as ObjectiveKind[];
const objectiveCooldown = 120;
type Save = SaveProgress & {
    version: 11; squad: Soldier[]; claimedObjectives: number; mission: Objective;
    waveEvent: WaveEvent; freePurchases?: Upgrade[];
    inBattle?: boolean; bonusWorkers?: Record<Worker, number>;
    battleResearchStart?: Partial<Record<Upgrade, number>>;
    roundRemaining?: number; eventCountdown?: number; eventRemaining?: number; waveFlyers?: boolean;
    adRewards?: { openingClaimed: boolean; populationClaimed: boolean };
    adRewardProgress?: AdRewardProgress;
    supplySeconds?: number;
    settlementBonus?: SettlementBonus; bestBeforeBattle?: number;
    archives?: { levels: ArchiveLevels; rescueUntil: number; damagedThisWave: boolean };
};

const initialLevels: Levels = {
    capacity: 0, miner: 0, driller: 0, rifle: 0, heavy: 0, elite: 0, tank: 0, carrier: 0,
    base: 1, infantryTech: 0, mechanicalTech: 0, flightTech: 0, carrierTech: 0,
    armor: 0, repair: 0, damage: 0, rate: 0, waveOre: 0, waveOil: 0, oilUnlock: 0, barracks: 0,
    waveGold: 0, waveBlueprintChance: 0, waveChipChance: 0, waveDiamondChance: 0,
    tank2: 0, tank3: 0, tankCamp: 0, tankDamage: 0, tankRate: 0, tankTech: 0,
    fighter2: 0, airCamp: 0, airDamage: 0, airRate: 0, airTech: 0,
    infantryTraining: 0, infantryMastery: 0, tankTraining: 0, tankMastery: 0, airTraining: 0, airMastery: 0,
    goldMine: 0, oilRefinery: 0, goldWorks: 0, bountyCenter: 0,
};
const legacyKeys: Upgrade[] = ['capacity', 'miner', 'driller', 'rifle', 'heavy', 'armor', 'repair', 'damage', 'rate'];
const levelKeys = Object.keys(initialLevels).filter(key => !supportBuildings.some(building => building === key)) as Upgrade[];
const version11Keys = levelKeys.filter(key => !campResearch.some(research => research === key)
    && !settlementResearch.some(research => research === key));
const version9Keys = version11Keys.filter(key => !['fighter2', 'airCamp', 'airDamage', 'airRate', 'airTech'].includes(key));
const version5Keys = version9Keys.filter(key => !['tank2', 'tank3', 'tankCamp', 'tankDamage', 'tankRate', 'tankTech'].includes(key));
const version4Keys = version5Keys.filter(key => !['elite', 'oilUnlock', 'barracks'].includes(key));
const version3Keys = version4Keys.filter(key => key !== 'waveOre' && key !== 'waveOil');

function assignedAngle(base: number, index: number, total: number): number {
    return (base + FULL_TURN * index / total) % FULL_TURN;
}

export function stationPoint(angle: number): Position {
    return { x: Math.cos(angle) * postRadius, y: Math.sin(angle) * postRadius };
}

function stationedSquad(levels: Levels): Soldier[] {
    return soldierKinds.flatMap(kind => Array.from({ length: levels[kind] }, (_, index) => {
        const postAngle = assignedAngle(troops[kind].firstAngle, index, levels[kind]);
        return { kind, postAngle, ...stationPoint(postAngle), facing: postAngle, cooldown: 0 };
    }));
}

function insideStation(x: number, y: number, postAngle: number): boolean {
    const radius = Math.hypot(x, y);
    const offset = Math.atan2(y, x) - postAngle;
    const angleError = Math.atan2(Math.sin(offset), Math.cos(offset));
    return radius >= station.inner && radius <= station.outer && Math.abs(angleError) <= station.tolerance;
}

function objectiveTarget(index: number) {
    return 25 * (index + 1) * (index + 2) / 2;
}

export const populationShortage = '人口不足，请升级人口上限！';

export class Defense {
    private tutorial = false;

    static firstBattle() {
        // Seed 31 leaves 2/10 HP after the guided hire.
        let seed = 31;
        const game = new Defense(() => ((seed = seed * 16807 % 2147483647) - 1) / 2147483646);
        game.tutorial = true;
        game.ore = 50;
        game.mission = { kind: 'kills', goal: 50, progress: 0, cooldown: 0 };
        game.roundRemaining = tutorialSeconds;
        return game;
    }
    levels = { ...initialLevels };
    unitUpgrades: Partial<Record<SoldierKind, number>> = {};
    combat = new UnitCombat(this, rangeUnit);
    motion?: BattleMotion;
    accessories: BattleAccessories;
    archive = archiveEffects({});
    private archiveLevels: ArchiveLevels = {};
    private rescueUntil = 0;
    private damagedThisWave = false;
    private settlementBonus = { ...emptySettlementBonus };
    private bestBeforeBattle = 0;
    private barrierTargets = new WeakMap<Enemy, object>();
    private inBattle = false;
    private battleResearchStart: Partial<Record<Upgrade, number>> = {};
    private bonusWorkers: Record<Worker, number> = { miner: 0, driller: 0 };
    ore = initialOre;
    oil = 0;
    hp = initialHp;
    wave = 0;
    kills = 0;
    time = 0;
    remaining = 0;
    timer = 0;
    roundRemaining = openingSeconds;
    eventRemaining = 0;
    get eventCountdown() {
        return Math.max(0, Math.min(eventCountdownSeconds, this.eventRemaining - eventExitSeconds));
    }
    enemies: Enemy[] = [];
    effects: Effect[] = [];
    squad = stationedSquad(this.levels);
    private claimedObjectives = 0;
    private mission: Objective;
    private nextId = 1;
    private dispatches = 0;
    private mapBounds?: { halfWidth: number; north: number; south: number };
    private wavePlan?: WavePlan;
    private spawnedExtras = 0;
    bossesDefeated = 0;
    damageTaken = 0;
    private pendingTime = 0;
    private waveEvent: WaveEvent = 'none';
    private freePurchases = new Set<Upgrade>();
    purchaseBonus = '';
    private adRewardProgress: AdRewardProgress = { next: 0, unlocked: false };

    constructor(private readonly random = Math.random, private readonly rewardRandom = Math.random) {
        this.mission = this.rollObjective();
        this.accessories = this.makeAccessories();
    }

    private makeAccessories(keys: readonly (AccessoryKey | null)[] = [], levels: AccessoryLevels = {}) {
        return new BattleAccessories(this, this.random, keys, levels,
            (ore, oil) => this.addIncome(ore, oil), () => this.upgradeRandomResearch());
    }

    private rollWaveEvent() {
        return waveEventKinds[Math.floor(this.random() * waveEventKinds.length)];
    }

    get eventKind() { return this.waveEvent; }
    get hasRolledEvent() { return this.clearedWaves >= eventInterval; }

    get eventDescription() {
        const count = this.freePurchases.size;
        return waveEvents[this.waveEvent] + (count ? ` · ${count} 项待用免费` : '');
    }

    get population() {
        return this.squad.reduce((total, soldier) => total + (soldier.populationExempt ? 0 : troops[soldier.kind].population),
            this.levels.miner + this.levels.driller);
    }
    get capacity() {
        let capacity = 2 + this.levels.capacity * 5;
        for (let i = 0; i < this.adRewardProgress.next; i++) {
            const reward = adRewardNodes[i];
            if (reward.kind === 'capacity') capacity += reward.amount;
        }
        return capacity;
    }

    get adReward() {
        if (this.tutorial || this.finished) return undefined;
        const node = adRewardNodes[this.adRewardProgress.next];
        if (!node) return undefined;
        const eligible = this.wave >= node.wave
            && (!node.requiresFullPopulation || this.population >= this.capacity);
        return this.adRewardProgress.unlocked || eligible ? node : undefined;
    }

    supplySeconds = 0;
    get timedAdReward() {
        return !this.tutorial && !this.finished && this.supplySeconds > 0 ? timedSupply : undefined;
    }

    claimAdReward(timed = false) {
        if (timed) {
            if (!this.timedAdReward) return undefined;
            this.supplySeconds = 0;
            this.addIncome(timedSupply.amount, 0);
            return timedSupply;
        }
        const reward = this.adReward;
        if (!reward) return undefined;
        this.adRewardProgress = { next: this.adRewardProgress.next + 1, unlocked: false };
        if (reward.kind === 'ore') this.addIncome(reward.amount, 0);
        this.unlockAdReward();
        return reward;
    }

    private unlockAdReward() {
        if (this.adReward) this.adRewardProgress.unlocked = true;
    }
    workerCount(worker: Worker) {
        return this.levels[worker] + this.bonusWorkers[worker];
    }

    workerRate(worker: Worker) {
        const mining = worker === 'miner';
        const level = this.levels[mining ? 'goldMine' : 'oilRefinery'];
        const event = mining ? 'ore' : 'oil';
        const production = mining ? 1 + this.archive.mineralRate : 1;
        return production * (level >= 5 ? 1.2 : 1) * (this.waveEvent === event ? eventBoost : 1);
    }

    get oreRate() { return (1 + this.workerCount('miner')) * this.workerRate('miner'); }
    get oilUnlocked() { return this.inBattle ? this.levels.oilUnlock > 0 : this.levels.base >= 2; }
    get battleBaseUpgradeCost(): number | undefined { return battleBaseCosts[this.levels.base - 1]; }
    get barracksUnlocked() { return this.levels.barracks > 0; }
    get tankCampUnlocked() { return this.levels.tankCamp > 0; }
    get airCampUnlocked() { return this.levels.airCamp > 0; }
    get oilRate() { return this.oilUnlocked ? (1 + this.workerCount('driller')) * this.workerRate('driller') : 0; }

    private campBonus(branch: Troop['branch']) { return this.levels[campByBranch[branch]] >= 3 ? 20 : 0; }
    get infantryDamage() { return 100 + combatResearchBonus(this.levels.damage) + this.campBonus('infantry'); }
    get infantrySpeed() { return 100 + combatResearchBonus(this.levels.rate, combatSpeedTierGain) + this.campBonus('infantry'); }
    get tankDamage() { return 100 + combatResearchBonus(this.levels.tankDamage) + this.campBonus('tank'); }
    get tankSpeed() { return 100 + combatResearchBonus(this.levels.tankRate, combatSpeedTierGain) + this.campBonus('tank'); }
    get airDamage() { return 100 + combatResearchBonus(this.levels.airDamage) + this.campBonus('air'); }
    get airSpeed() { return 100 + combatResearchBonus(this.levels.airRate, combatSpeedTierGain) + this.campBonus('air'); }
    private baseResearchGain(key: keyof typeof baseResearchGains) {
        const level = this.levels[key];
        const inherited = this.inBattle ? this.battleResearchStart[key] ?? 0 : level;
        const gain = baseResearchGains[key];
        return inherited * gain.permanent + (level - inherited) * gain.battle;
    }
    get maxHp() { return initialHp + this.baseResearchGain('armor'); }
    get repair() { return this.baseResearchGain('repair'); }
    get needsReinforcement() { return this.hp <= reinforcementHp; }
    get lost() { return this.hp <= 0; }
    private get eventBoundary() { return this.wave > 0 && this.wave % eventInterval === 0; }
    private get waitingForClear() {
        return this.eventBoundary && (this.remaining > 0 || this.enemies.length > 0);
    }
    get clearedWaves() {
        return Math.max(0, this.wave - Number(this.lost || this.roundRemaining > 0 || this.waitingForClear));
    }
    // Keep legacy saves intact while applying the same yield ceiling to every account.
    private settlementLevel(key: SettlementResearch) {
        return Math.min(this.levels[key], settlementLimits[key]);
    }
    get goldPerWave() { return 10 + this.settlementLevel('waveGold'); }
    get earnedGold() { return this.clearedWaves * this.goldPerWave; }
    private periodicDrops(interval: number, unlock: number) {
        // The unlocking round counts. Earlier milestones in this run never pay retroactively.
        const skipped = this.bestBeforeBattle >= unlock ? 0 : Math.floor((unlock - 1) / interval);
        return Math.max(0, Math.floor(this.clearedWaves / interval) - skipped);
    }
    get settlement(): { gold: number; blueprints: number; tickets?: number; diamonds?: number; archiveTokens?: number } {
        const { blueprints, tickets, diamonds } = this.settlementBonus;
        const best = Math.max(this.bestBeforeBattle, this.clearedWaves);
        const archiveTokens = this.periodicDrops(archiveTokenInterval, systemUnlockWaves.archives);
        const plans = this.periodicDrops(blueprintInterval, systemUnlockWaves.buildings);
        return { gold: this.earnedGold, blueprints: best >= systemUnlockWaves.buildings ? plans + blueprints : 0,
            ...(archiveTokens ? { archiveTokens } : {}),
            ...(tickets && best >= systemUnlockWaves.sentinels ? { tickets } : {}), ...(diamonds ? { diamonds } : {}) };
    }
    get won() { return !this.lost && this.wave >= finalWave && this.roundRemaining === 0 && !this.waitingForClear; }
    get finished() { return this.lost || this.won; }
    private get openingWave() { return this.wave >= 1 && this.wave <= openingWaves.through; }
    get canFieldAntiAir() {
        // Before production starts, avoid flying waves if no anti-air unit can be supplied.
        return this.hasAntiAir || this.unlockedUnits.some(kind => troops[kind].targets !== 'ground'
            && (this.oilUnlocked || this.oil >= this.cost(kind).oil));
    }
    get hasAntiAir() { return this.squad.some(s => troops[s.kind].targets !== 'ground'); }
    get needsAirDefense() { return this.forecast.hasFlyers && !this.hasAntiAir; }
    get forecast() {
        if (this.wave === 0) return planWave(1, this.canFieldAntiAir, this.waveEvent === 'enemyCount');
        if (this.wavePlan?.wave !== this.wave) {
            this.wavePlan = planWave(this.wave, this.canFieldAntiAir, this.waveEvent === 'enemyCount');
        }
        return this.wavePlan;
    }
    get waveSize() {
        const plan = this.wavePlan?.wave === this.wave ? this.wavePlan
            : planWave(this.wave, this.canFieldAntiAir, this.waveEvent === 'enemyCount');
        return plan.count + this.spawnedExtras;
    }
    get boss() { return this.enemies.find(enemy => enemy.boss); }
    waveSupply(): Cost {
        return {
            ore: this.baseResearchGain('waveOre'),
            oil: this.oilUnlocked ? this.baseResearchGain('waveOil') : 0,
        };
    }

    get objective() {
        const { kind, goal, progress, cooldown } = this.mission;
        const index = this.claimedObjectives - Number(cooldown > 0);
        const openingMission = this.tutorial && index === 0;
        return {
            kind, goal, progress, cooldown, cooldownLength: objectiveCooldown,
            label: openingMission ? `击杀${goal}个敌人` : objectiveTypes[kind].label,
            ready: !this.finished && cooldown === 0 && progress === goal,
            ore: openingMission ? 100 : 75 + index * 35,
        };
    }

    private rollObjective(): Objective {
        const available = objectiveKinds.filter(kind => !objectiveTypes[kind].oil || this.oilUnlocked);
        const kind = available[Math.floor(this.random() * available.length)];
        const base = objectiveTypes[kind].goal;
        const goal = base === 1 ? 1 : Math.round(base * (0.8 + 0.2 * Math.floor(this.random() * 3)));
        return { kind, goal, progress: 0, cooldown: 0 };
    }

    private tickObjective(seconds: number) {
        if (this.mission.cooldown === 0) return;
        this.mission.cooldown = Math.max(0, this.mission.cooldown - seconds);
        if (this.mission.cooldown <= 1e-8) this.mission = this.rollObjective();
    }

    private advanceObjective(kind: ObjectiveKind, amount = 1) {
        const mission = this.mission;
        if (mission.kind !== kind || mission.cooldown > 0 || amount <= 0) return;
        mission.progress = Math.min(mission.goal, mission.progress + amount);
        if (mission.progress + 1e-8 < mission.goal) return;
        mission.progress = mission.goal;
    }

    claimObjective(): number {
        const { ready, ore } = this.objective;
        if (!ready) return 0;
        this.ore += ore;
        this.claimedObjectives++;
        this.mission.cooldown = objectiveCooldown;
        return ore;
    }

    private addIncome(ore: number, oil: number) {
        this.ore += ore;
        this.oil += oil;
        this.advanceObjective('earnOre', ore);
        this.advanceObjective('earnOil', oil);
    }
    get waveProgress() {
        const preparation = this.tutorial ? tutorialSeconds : openingSeconds;
        return 1 - this.roundRemaining / (this.wave === 0 ? preparation : waveSeconds);
    }

    description(key: Upgrade): string {
        if (isSoldierKind(key)) return `${this.unitRole(key)} · 占 ${troops[key].population} 人口`;
        switch (key) {
            case 'capacity': return `上限 ${this.capacity}  →  ${this.capacity + 5}`;
            case 'miner': return '每辆 +1 矿物 / 秒 · 占 1 人口';
            case 'driller': return '每辆 +1 石油 / 秒 · 占 1 人口';
            case 'base': return '';
            case 'armor': return String(this.maxHp);
            case 'repair': return this.repair.toFixed(1) + '/s';
            case 'damage': return `${this.infantryDamage}%`;
            case 'rate': return `${this.infantrySpeed}%`;
            case 'waveOre': case 'waveOil': return String(this.baseResearchGain(key));
            case 'waveGold': return String(this.goldPerWave);
            case 'waveBlueprintChance': case 'waveChipChance': case 'waveDiamondChance': return `${this.settlementLevel(key)}%`;
            case 'oilUnlock': return `立即获得 ${oilUnlockReward} 石油，开放石油收入、油车和每回合石油研究`;
            case 'barracks': return '开放陆战攻击力、攻速与科技研究';
            case 'infantryTech': return '解锁焚烧兵';
            case 'tankCamp': return '开放装甲招募与研究';
            case 'tankDamage': return `${this.tankDamage}%`;
            case 'tankRate': return `${this.tankSpeed}%`;
            case 'tankTech': return '解锁重装机甲';
            case 'airCamp': return '开放航空招募与研究';
            case 'airDamage': return `${this.airDamage}%`;
            case 'airRate': return `${this.airSpeed}%`;
            case 'airTech': return '解锁空中航母';
            case 'infantryTraining': case 'tankTraining': case 'airTraining':
                return '兵种等级上限升至 30 级';
            case 'infantryMastery': case 'tankMastery': case 'airMastery':
                return '兵种上限升至 50 级';
            case 'mechanicalTech': return '解锁装甲部队';
            case 'flightTech': return '解锁重型战斗机';
            case 'carrierTech': return '解锁空中航母';
        }
    }

    researchComplete(key: Upgrade): boolean {
        if (key in settlementLimits) return this.levels[key] >= settlementLimits[key as SettlementResearch];
        if (key === 'oilUnlock') return this.oilUnlocked;
        if (key === 'infantryTech' || key === 'tankTech' || key === 'airTech') {
            return this.levels[techCamp[key]] >= 2 || (this.inBattle && this.levels[key] > 0);
        }
        if (key === 'base') return this.inBattle ? this.battleBaseUpgradeCost === undefined : this.levels.base >= maxBaseLevel;
        if (key === 'barracks' || key === 'tankCamp' || key === 'airCamp') return this.levels[key] > 0;
        return researchOnce.includes(key) && this.levels[key] > 0;
    }

    get researchOptions(): Research[] {
        const keys: Research[] = [];
        if (this.inBattle) {
            keys.push('base');
            for (const [key, level] of battleUnlocks) {
                if (this.levels.base >= level) keys.push(key);
            }
        }
        keys.push('armor', 'repair');
        if (this.waveSupplyResearchUnlocked) {
            keys.push('waveOre');
            if (this.oilUnlocked) keys.push('waveOil');
        }
        if (this.barracksUnlocked) keys.push('damage', 'rate');
        if (this.tankCampUnlocked) keys.push('tankDamage', 'tankRate');
        if (this.airCampUnlocked) keys.push('airDamage', 'airRate');
        if (this.inBattle) keys.push(...unitTechs.filter(key => this.levels[techCamp[key]] > 0));
        return keys.filter(key => !this.researchComplete(key));
    }

    get unitOptions(): SoldierKind[] {
        const keys: SoldierKind[] = ['rifle'];
        if (this.barracksUnlocked) keys.push('heavy', 'elite');
        if (this.tankCampUnlocked) keys.push('tank', 'tank2', 'tank3');
        if (this.airCampUnlocked) keys.push('fighter2', 'carrier');
        return keys;
    }

    permanentResearchOptions(bestClearedWave: number): Research[] {
        const keys = this.researchOptions;
        for (const branch of Object.keys(trainingByBranch) as Troop['branch'][]) {
            const [first, second] = trainingByBranch[branch];
            const level = this.levels[campByBranch[branch]];
            if (level >= 2 && !this.researchComplete(first)) keys.push(first);
            if (level >= 4 && !this.researchComplete(second)) keys.push(second);
        }
        keys.push('waveGold', 'waveDiamondChance');
        if (bestClearedWave >= systemUnlockWaves.buildings) keys.push('waveBlueprintChance');
        if (bestClearedWave >= systemUnlockWaves.sentinels) keys.push('waveChipChance');
        return keys;
    }

    get unlockedUnits(): SoldierKind[] {
        return this.unitOptions.filter(key => !this.unitUnlockReason(key));
    }

    unitUnlockReason(key: SoldierKind) {
        return this.gate(key);
    }

    applyPermanentUpgrades(profile: Defense, accessories: readonly (AccessoryKey | null)[] = [],
        levels: AccessoryLevels = {}, archives: ArchiveLevels = {}, bestBeforeBattle = 0) {
        const starting = !this.inBattle;
        this.inBattle = true;
        for (const key of levelKeys) {
            if (!isSoldierKind(key) && key !== 'capacity' && key !== 'miner' && key !== 'driller') {
                this.levels[key] = profile.levels[key];
            }
        }
        for (const key of supportBuildings) this.levels[key] = profile.levels[key];
        this.levels.oilUnlock = Number(profile.oilUnlocked);
        for (const tech of unitTechs) this.levels[tech] = 0;
        this.unitUpgrades = { ...profile.unitUpgrades };
        if (starting) {
            this.bestBeforeBattle = bestBeforeBattle;
            for (const key of repeatableResearch) this.battleResearchStart[key] = this.levels[key];
            this.archiveLevels = { ...archives };
            this.archive = archiveEffects(this.archiveLevels);
            this.accessories = this.makeAccessories(accessories, levels);
            const { goldMine, oilRefinery } = this.levels;
            this.ore += goldMine >= 1 ? 100 : 0;
            this.oil = initialOil + (oilRefinery >= 1 ? 100 : 0);
            this.bonusWorkers.miner = Number(goldMine >= 2);
            this.bonusWorkers.driller = Number(oilRefinery >= 2);
        }
        this.hp = this.maxHp;
    }

    private upgradeRandomResearch() {
        const options = this.researchOptions.filter(key => {
            if (!repeatableResearch.includes(key) || this.gate(key)) return false;
            const local = this.levels[key] - (this.battleResearchStart[key] ?? 0);
            return !tankAndAirResearch.includes(key) || local < randomResearchLimit;
        });
        const key = options[Math.floor(this.random() * options.length)];
        if (!key) return;
        this.levels[key]++;
        if (key === 'armor') this.hp += baseResearchGains.armor.battle;
        return upgrades[key].title;
    }

    private levelCost(level: number) {
        return tieredPrice(unitUpgrade.base, level, unitUpgrade.increase, 'gold');
    }

    unitUpgradeCost(key: SoldierKind) {
        return this.levelCost(this.unitUpgrades[key] ?? 0);
    }

    unitUpgradeLimit(key: SoldierKind) {
        const [first, second] = trainingByBranch[troops[key].branch];
        return skillLevels[this.levels[second] > 0 ? 2 : this.levels[first] > 0 ? 1 : 0];
    }

    nextSkillUpgrade(key: SoldierKind) {
        const level = this.unitUpgrades[key] ?? 0;
        const target = skillLevels.find(at => at > level);
        if (target === undefined || target > this.unitUpgradeLimit(key) || this.inBattle) return;
        let cost = 0;
        for (let i = level; i < target; i++) cost += this.levelCost(i);
        return { target, cost, steps: target - level, damage: this.unitPower(key, target) };
    }

    upgradeUnit(key: SoldierKind, target?: number) {
        if (this.inBattle) return '请在主界面升级兵种';
        const reason = this.unitUnlockReason(key);
        if (reason) return reason;
        const level = this.unitUpgrades[key] ?? 0;
        if (level >= this.unitUpgradeLimit(key)) return '已达到当前等级上限';
        const offer = target === undefined ? undefined : this.nextSkillUpgrade(key);
        if (target !== undefined && target !== offer?.target) return '请重新选择升级目标';
        const cost = offer?.cost ?? this.unitUpgradeCost(key);
        if (this.ore < cost) return '金币不足';
        this.ore -= cost;
        this.unitUpgrades[key] = offer?.target ?? level + 1;
        return '';
    }

    private attackRange(troop: Troop) {
        return troop.range + (this.levels[campByBranch[troop.branch]] >= 5 ? rangeUnit : 0);
    }

    unitDamagePercent(key: SoldierKind, level = this.unitUpgrades[key] ?? 0) {
        return 100 + level * unitUpgrade.damagePerLevel;
    }

    unitSkillRank(key: SoldierKind) {
        return skillRank(this.unitUpgrades[key] ?? 0);
    }

    private unitRole(key: SoldierKind) {
        const rank = this.unitSkillRank(key);
        if (!rank) return troops[key].role;
        switch (key) {
            case 'rifle': return '穿甲连射 · 对地';
            case 'heavy': return `地面/空中 · 一次最多攻击 ${skillTuning.heavy.rockets} 个`;
            case 'elite': return rank >= 3 ? '熔甲火焰 · 范围对地' : '扇形火焰 · 范围对地';
            case 'tank': return rank >= 2 ? '减速拦截 · 范围对空' : '导弹溅射 · 范围对空';
            case 'tank2': return rank >= 2 ? '击退炮击 · 范围对地' : troops[key].role;
            case 'tank3': return rank >= 2 ? '枪炮联动 · 对地/空' : '预热机炮 · 对地/空';
            case 'fighter2': return troops[key].role;
            case 'carrier': return rank >= 3 ? '范围输出 · 舰载机编队' : troops[key].role;
        }
    }

    private unitPower(key: SoldierKind, level?: number) {
        const troop = troops[key];
        return troop.damage * this.branchDamagePercent(troop.branch) / 100 * this.unitDamagePercent(key, level) / 100;
    }

    private branchDamagePercent(branch: Troop['branch']) {
        return branch === 'infantry' ? this.infantryDamage : branch === 'tank' ? this.tankDamage : this.airDamage;
    }

    private branchSpeedPercent(branch: Troop['branch']) {
        return branch === 'infantry' ? this.infantrySpeed : branch === 'tank' ? this.tankSpeed : this.airSpeed;
    }

    get formationSpeed() {
        if (!this.archive.combinedArms) return 1;
        const units = this.levels;
        const branches = Number(!!(units.rifle || units.heavy || units.elite))
            + Number(!!(units.tank || units.tank2 || units.tank3))
            + Number(!!(units.fighter2 || units.carrier));
        return 1 + Math.max(0, branches - 1) * this.archive.combinedArms;
    }

    private movementSpeed(troop: Troop) {
        return troop.speed * (1 + this.campBonus(troop.branch) / 100);
    }

    unitCombatStats(key: SoldierKind) {
        const troop = troops[key];
        return {
            damage: this.unitPower(key),
            nextDamage: this.unitPower(key, (this.unitUpgrades[key] ?? 0) + 1),
            baseDamage: troop.damage,
            attackSpeed: this.branchSpeedPercent(troop.branch) * this.formationSpeed / (100 * troop.reload),
            range: this.attackRange(troop) / rangeUnit,
            movement: this.movementSpeed(troop) / movementUnit,
            target: troop.targets === 'ground' ? '地面' : troop.targets === 'air' ? '空中' : '地面 / 空中',
            branch: branchNames[troop.branch],
            branchKey: troop.branch,
            population: troop.population,
            role: this.unitRole(key),
        };
    }

    private get waveSupplyResearchUnlocked() { return this.levels.base >= 3; }

    gate(key: Upgrade): string {
        if (this.inBattle && settlementResearch.some(research => research === key)) return '仅可在局外升级';
        if (key === 'base' && this.inBattle) return this.researchComplete(key) ? '已达到战斗升级上限' : '';
        const unlock = battleUnlocks.find(([research]) => research === key);
        if (unlock) {
            if (this.researchComplete(key)) return '已解锁';
            if (!this.inBattle) return '请在建筑页升级';
            return this.levels.base < unlock[1] ? '需要基地 Lv.' + unlock[1] : '';
        }
        if (key === 'base') return '请在建筑页升级';
        if (key === 'infantryTech' || key === 'tankTech' || key === 'airTech') {
            if (this.researchComplete(key)) return '兵种科技已激活';
            if (!this.inBattle) return '对应营地升至 Lv.2 自动激活';
            const camp = techCamp[key];
            return this.levels[camp] === 0 ? '需要解锁' + buildings[camp].name : '';
        }
        if (this.researchComplete(key)) return '已研究';
        if (unavailable.includes(key)) return '当前版本未开放';
        for (const branch of Object.keys(trainingByBranch) as Troop['branch'][]) {
            const [first, second] = trainingByBranch[branch];
            const level = this.levels[campByBranch[branch]];
            if (key === first && level < 2) return '需要对应营地 Lv.2';
            if (key === second && level < 4) return '需要对应营地 Lv.4';
            if (key === second && this.levels[first] === 0) return '需要先完成第 1 项科技';
        }
        if ((key === 'waveOre' || key === 'waveOil') && !this.waveSupplyResearchUnlocked) return '需要基地 Lv.3';
        if ((key === 'waveOil' || key === 'driller') && !this.oilUnlocked) return '需要解锁石油';
        if (['damage', 'rate'].includes(key) && !this.barracksUnlocked) return '需要解锁陆战营';
        if ((key === 'heavy' || key === 'elite') && !this.barracksUnlocked) return '需要解锁陆战营';
        if (key === 'heavy' && this.infantryDamage < 120) return '陆战攻击力需达到120%解锁';
        if (key === 'elite' && !this.researchComplete('infantryTech')) {
            return this.inBattle ? '需要陆战科技' : '陆战营需达到2级解锁';
        }
        if (tankCampItems.includes(key) && !this.tankCampUnlocked) return '需要解锁装甲营';
        if (key === 'tank2' && this.tankDamage < 150) return '装甲攻击力需达到150%解锁';
        if (key === 'tank3' && !this.researchComplete('tankTech')) {
            return this.inBattle ? '需要装甲科技' : '装甲营需达到2级解锁';
        }
        if (airCampItems.includes(key) && !this.airCampUnlocked) return '需要建成航空营';
        if (key === 'fighter2' && this.airDamage < 150) return '航空攻击力需达到150%解锁';
        if (key === 'carrier' && !this.researchComplete('airTech')) {
            return this.inBattle ? '需要航空科技' : '航空营需达到2级解锁';
        }
        return '';
    }

    get canBatchResearch() { return this.inBattle && this.waveEvent !== 'freeResearch'; }

    researchSteps(key: Upgrade, quantity: ResearchQuantity): ResearchQuantity {
        // A promised free purchase is always a single transaction, even after the event ends.
        if (quantity === 1 || !this.canBatchResearch || this.freePurchases.has(key)) return 1;
        return repeatableResearch.includes(key) && researchQuantities.includes(quantity) ? quantity : 1;
    }

    cost(key: Upgrade, quantity: ResearchQuantity = 1): Cost {
        if (key !== 'base' && this.freePurchases.has(key)) return { ore: 0, oil: 0 };
        const first = this.normalCost(key);
        const steps = this.researchSteps(key, quantity);
        if (steps === 1) return first;
        // A batch can cross several price tiers, so add the cost of each level.
        for (let i = 1; i < steps; i++) {
            const part = this.normalCost(key, i);
            first.ore += part.ore;
            first.oil += part.oil;
        }
        return first;
    }

    private normalCost(key: Upgrade, offset = 0): Cost {
        if (key === 'base') return { ore: this.battleBaseUpgradeCost ?? 0, oil: 0 };
        const permanent = !this.inBattle ? permanentResearchPrices[key] : undefined;
        if (permanent) {
            const level = this.levels[key] + offset;
            return { ore: tieredPrice(permanent.base, level, permanent.increase ?? 0, 'gold'), oil: 0 };
        }
        const { cost, secondCost, growth = 1, increase } = upgrades[key];
        const soldier = isSoldierKind(key);
        const copies = soldier ? this.squad.filter(unit => unit.kind === key && unit.copied).length : 0;
        const inherited = this.inBattle ? this.battleResearchStart[key] ?? 0 : 0;
        const level = Math.max(0, this.levels[key] - inherited - copies) + offset;
        if (secondCost && level >= 1) {
            const scale = growth ** (level - 1);
            return { ore: Math.round(secondCost.ore * scale), oil: Math.round(secondCost.oil * scale) };
        }
        if (this.inBattle && increase && repeatableResearch.includes(key)) {
            return {
                ore: tieredPrice(cost.ore, level, increase.ore, 'resources'),
                oil: tieredPrice(cost.oil, level, increase.oil, 'resources'),
            };
        }
        const scale = growth ** level;
        const ore = increase ? cost.ore + increase.ore * level : Math.round(cost.ore * scale);
        const oil = increase ? cost.oil + increase.oil * level : Math.round(cost.oil * scale);
        if (!this.inBattle && !soldier) return { ore: ore + oil, oil: 0 };
        return { ore, oil };
    }

    blockage(key: Upgrade, quantity: ResearchQuantity = 1): string {
        if (this.lost) return '基地已失守';
        if (this.won) return '本局已通关';
        const gate = this.gate(key);
        if (gate) return gate;
        const soldier = isSoldierKind(key);
        const population = soldier ? troops[key].population : key === 'miner' || key === 'driller' ? 1 : 0;
        if (population > 0 && this.population + population > this.capacity) {
            return populationShortage;
        }
        const { ore, oil } = this.cost(key, quantity);
        if (!soldier && !this.oilUnlocked && this.normalCost(key).oil > 0) return '需要解锁石油';
        const currency = this.inBattle ? '矿物' : '金币';
        const missing = [this.ore < ore ? currency : '', this.oil < oil ? '石油' : ''].filter(Boolean);
        return missing.length ? `${missing.join('和')}不足` : '';
    }

    buy(key: Upgrade, quantity: ResearchQuantity = 1): string {
        this.purchaseBonus = '';
        const steps = this.researchSteps(key, quantity);
        const blockage = this.blockage(key, steps);
        if (blockage) return blockage;
        const { ore, oil } = this.cost(key, steps);
        const troop = isSoldierKind(key);
        const free = this.freePurchases.delete(key) && key !== 'base';
        if (free) this.purchaseBonus = '本次免费';
        this.ore -= ore;
        this.oil -= oil;
        this.levels[key] += steps;
        if (this.inBattle && key === 'oilUnlock') this.addIncome(0, oilUnlockReward);
        if (key === 'armor') this.hp += (this.inBattle ? baseResearchGains.armor.battle : baseResearchGains.armor.permanent) * steps;
        if (troop) {
            const exempt = this.waveEvent === 'freePopulation' && this.random() < eventChance;
            const hasCopy = this.waveEvent === 'copyTroop' && this.population + 2 * troops[key].population <= this.capacity
                && this.random() < eventChance;
            this.enlist(key, exempt, hasCopy);
            if (exempt) this.purchaseBonus = '本单位不占人口';
            if (hasCopy) {
                this.levels[key]++;
                this.purchaseBonus = '额外获得 1 个单位';
            }
            if (this.waveEvent === 'freeRecruit' && this.random() < eventChance) {
                this.freePurchases.add(key);
                this.purchaseBonus = free ? '本次免费，该兵种下次也免费' : '该兵种下次免费';
            }
        } else if (this.inBattle && key !== 'base' && key !== 'capacity' && key !== 'miner' && key !== 'driller'
            && !settlementResearch.some(research => research === key)
            && this.waveEvent === 'freeResearch' && !this.researchComplete(key) && this.random() < eventChance) {
            this.freePurchases.add(key);
            this.purchaseBonus = free ? '本次免费，该研究下次也免费' : '该研究下次免费';
        }
        this.advanceObjective('spendOre', ore);
        this.advanceObjective('spendOil', oil);
        if (isSoldierKind(key)) this.advanceObjective('hireTroop');
        if (key === 'miner') this.advanceObjective('hireMiner');
        if (key === 'driller') this.advanceObjective('hireDriller');
        this.unlockAdReward();
        return '';
    }

    createMirror(unit: Soldier, postAngle: number): Soldier {
        return { ...unit, ...stationPoint(postAngle), postAngle, facing: postAngle, populationExempt: true };
    }

    private enlist(kind: SoldierKind, populationExempt: boolean, hasCopy: boolean) {
        const company = this.squad.filter(soldier => soldier.kind === kind);
        const base = company[0]?.postAngle ?? troops[kind].firstAngle;
        const total = company.length + (hasCopy ? 2 : 1);
        company.forEach((soldier, index) => {
            soldier.postAngle = assignedAngle(base, index, total);
        });
        for (let index = company.length; index < total; index++) {
            const postAngle = assignedAngle(base, index, total);
            this.squad.push({ kind, ...stationPoint(postAngle), postAngle, facing: postAngle, cooldown: 0,
                populationExempt, copied: index > company.length });
        }
    }

    // The perimeter determines where reinforcements start. The inner field passed to
    // advance() still governs targeting and sentry placement, independent of the camera.
    setMapBounds(halfWidth: number, north: number, south: number) {
        this.mapBounds = { halfWidth, north, south };
    }

    /** A speed change adds simulation steps, keeping targeting and timed skills on the same clock. */
    advance(seconds: number, halfWidth: number, north: number, south: number, stopAtTransition = false, speed = 1,
        watchOpening = false) {
        const tick = 1 / 60;
        const realTick = tick / speed;
        // Give the tutorial an exact frame at impact and at the first round boundary, even at 5×.
        const watchReinforcement = watchOpening && this.levels.rifle === 0 && !this.needsReinforcement;
        const watchFirstClear = watchOpening && this.clearedWaves === 0;
        // Keep the opening playable through the repair lesson even if several bugs attack together.
        const hpFloor = watchFirstClear ? (watchReinforcement ? reinforcementHp : 1) : 0;
        this.pendingTime += seconds * speed;
        while (this.pendingTime + 1e-9 >= tick && !this.finished) {
            this.pendingTime = Math.max(0, this.pendingTime - tick);
            const showingEvent = this.eventRemaining > 0;
            this.step(tick, halfWidth, north, south, realTick, hpFloor);
            if ((stopAtTransition && showingEvent !== (this.eventRemaining > 0))
                || (watchReinforcement && this.needsReinforcement) || (watchFirstClear && this.clearedWaves > 0)) {
                this.pendingTime = 0;
                break;
            }
        }
    }

    step(dt: number, halfWidth: number, north: number, south: number, realDt = dt, hpFloor = 0) {
        if (this.finished) return;
        // Use the 540 × 960 reference field through the opening waves on every aspect ratio.
        const firstMarch = this.tutorial && this.wave <= openingWaves.through;
        if (firstMarch) {
            halfWidth = 270;
            north = south = 248;
        }
        if (this.supplySeconds > 0) {
            this.supplySeconds -= realDt;
            if (this.supplySeconds < 1e-8) this.supplySeconds = 0;
        }
        const betweenWaves = this.eventRemaining > 0;
        if (!betweenWaves && this.roundRemaining === 0 && !this.waitingForClear) this.startWave();
        this.time += dt;
        this.tickObjective(dt);
        this.addIncome(this.oreRate * dt, this.oilRate * dt);
        this.hp = Math.min(this.maxHp, this.hp + this.repair * dt);
        for (const effect of this.effects) effect.time -= dt;
        this.effects = this.effects.filter(effect => effect.time > 0 && effect.type !== 'flame' && effect.type !== 'laser');

        // Use the preparation time for the first march across the larger map.
        if (this.mapBounds && this.wave === 0 && !this.dispatches && !this.remaining) {
            this.remaining = this.forecast.count;
            this.timer = 0;
        }
        const bounds = firstMarch ? { halfWidth: 540, north: 544, south: 496 } : this.mapBounds;
        this.spawnDueEnemies(bounds?.halfWidth ?? halfWidth, bounds?.north ?? north, bounds?.south ?? south);
        this.timer -= dt;
        this.combat.step(dt);
        const gear = this.accessories;
        gear.step(dt, halfWidth, north, south);
        const entryHalfWidth = Math.max(0, halfWidth - enemyEntryInset);
        const entryNorth = Math.max(0, north - enemyEntryInset);
        const entrySouth = Math.max(0, south - enemyEntryInset);
        const enemySpeed = 1 - this.archive.enemySlow;
        for (const enemy of this.enemies) {
            if (enemy.hp <= 0) continue;
            const equipmentSpeed = gear.movement(enemy, dt);
            const distance = Math.hypot(enemy.x, enemy.y);
            const frenzy = enemy.boss === 'reaper' && enemy.hp <= enemy.maxHp / 2;
            const speed = enemy.speed * enemySpeed * (frenzy ? 2 : 1) * this.combat.movementMultiplier(enemy, dt) * equipmentSpeed;
            const advance = Math.min(Math.max(0, distance - 30), speed * dt);
            const factor = distance > 0 ? 1 - advance / distance : 1;
            const next = { x: enemy.x * factor, y: enemy.y * factor };
            const barrier = gear.slots.length ? gear.barrierAt(enemy, next) : undefined;
            if (barrier) {
                if (this.barrierTargets.get(enemy) !== barrier) enemy.attackElapsed = 0;
                this.barrierTargets.set(enemy, barrier);
                if (!gear.stunned(enemy)) {
                    barrier.hp = Math.max(0, barrier.hp - this.contactDamage(enemy, dt));
                    this.motion?.contact(enemy, enemy.wave ?? this.wave, this.time, dt, barrier.x, barrier.y);
                }
                continue;
            }
            if (this.barrierTargets.delete(enemy)) enemy.attackElapsed = 0;
            if (advance > 0) {
                enemy.x -= enemy.x / distance * advance;
                enemy.y -= enemy.y / distance * advance;
                this.motion?.travel(enemy, advance, this.time);
            }
            if (enemy.entering && Math.abs(enemy.x) <= entryHalfWidth && enemy.y >= -entryNorth && enemy.y <= entrySouth) {
                enemy.entering = false;
            }
            const timeToContact = distance <= 31 ? 0 : (distance - 31) / speed;
            if (timeToContact < dt && !gear.stunned(enemy)) {
                this.attackBase(enemy, dt - timeToContact, hpFloor);
            }
        }
        // A delayed hit can score a kill in the same tick as the final attack on the base.
        // Settle those kills below, without allowing defeated troops to return fire.
        const combatants = gear.mirrors.length ? [...this.squad, ...gear.mirrors] : this.squad;
        for (const soldier of combatants) {
            if (this.lost) break;
            const rank = this.unitSkillRank(soldier.kind);
            this.combat.prepare(soldier, rank, dt);
            this.act(soldier, dt, rank);
            if (soldier.kind === 'carrier' && rank >= 3) {
                this.combat.updateSquadron(soldier, this.attackRange(troops.carrier),
                    this.unitPower('carrier') * gear.damage, dt);
            }
        }
        const hatch: Enemy[] = [];
        this.enemies = this.enemies.filter(enemy => {
            if (enemy.hp > 0) return true;
            this.kills++;
            if (enemy.boss) {
                this.bossesDefeated++;
                if (this.archive.bossRecharge) gear.accelerate(this.archive.bossRecharge);
                if (enemy.boss === 'brood') hatch.push(enemy);
            }
            this.rewardBounty();
            this.advanceObjective('kills');
            this.effects.push({ type: 'burst', x: enemy.x, y: enemy.y, toX: 0, toY: 0, time: 0.32, fallen: enemy });
            return false;
        });
        for (const parent of hatch) this.split(parent);
        if (this.lost) return;
        // Keep the world running, but never settle the cleared wave twice or spawn its successor early.
        if (betweenWaves) {
            const remaining = this.eventRemaining - realDt;
            this.eventRemaining = remaining <= 1e-8 ? 0 : remaining;
            return;
        }
        this.roundRemaining = Math.max(0, this.roundRemaining - dt);
        if (this.roundRemaining > 1e-8) return;
        this.roundRemaining = 0;
        if (this.waitingForClear) return;
        if (this.wave > 0) this.completeWave();
        if (this.won) return;
        if (this.eventBoundary) this.eventRemaining = eventTransitionSeconds;
        else this.startWave();
    }

    private startWave() {
        this.wave++;
        if (!this.tutorial && this.wave === timedSupply.wave) this.supplySeconds = 10;
        this.unlockAdReward();
        this.damagedThisWave = false;
        this.roundRemaining = waveSeconds;
        this.wavePlan = planWave(this.wave, this.canFieldAntiAir, this.waveEvent === 'enemyCount');
        // Keep the pressure up after the first paired swarm, even if players buy a third rifle.
        if (this.tutorial && this.wave >= 7 && this.wave <= openingWaves.through) {
            const pack = this.wave === 7 ? 2 : 3;
            this.wavePlan = { ...this.wavePlan, pack, count: this.wavePlan.count * pack };
        }
        if (this.wave === 1 && this.dispatches > 0) return;
        this.remaining = this.wavePlan.count;
        this.timer = 0;
        this.dispatches = this.spawnedExtras = 0;
    }

    private spawnDueEnemies(halfWidth: number, north: number, south: number) {
        while (this.remaining > 0 && this.timer <= 1e-8) {
            const plan = this.forecast;
            const batch = Math.min(plan.pack, this.remaining);
            for (let i = 0; i < batch; i++) this.spawn(halfWidth, north, south, plan, i);
            this.remaining -= batch;
            this.timer += plan.gap;
        }
    }

    private completeWave() {
        const supply = this.waveSupply();
        const { goldMine, oilRefinery } = this.levels;
        const ore = goldMine >= 3 && this.random() < 0.05 ? 1000 : 0;
        const oil = oilRefinery >= 3 && this.random() < 0.05 ? 1000 : 0;
        this.addIncome(supply.ore + ore, supply.oil + oil);
        if (this.archive.flawless && !this.damagedThisWave) {
            this.addIncome(this.archive.flawless, 0);
            this.accessories.showGain('supply', this.archive.flawless);
        }
        if (this.archive.research && this.random() < this.archive.research) this.accessories.triggerResearch();
        if (goldMine >= 4 && this.random() < 0.05) this.bonusWorkers.miner++;
        if (oilRefinery >= 4 && this.random() < 0.05) this.bonusWorkers.driller++;
        const best = Math.max(this.bestBeforeBattle, this.wave);
        if (this.wave % eventInterval === 0) {
            if (this.wave < finalWave) this.waveEvent = this.rollWaveEvent();
            if (best >= systemUnlockWaves.sentinels && this.rewardRandom() < 0.5) this.settlementBonus.tickets++;
        }
        const waveBlueprintChance = best >= systemUnlockWaves.buildings && this.settlementLevel('waveBlueprintChance');
        const waveChipChance = best >= systemUnlockWaves.sentinels && this.settlementLevel('waveChipChance');
        const waveDiamondChance = this.settlementLevel('waveDiamondChance');
        if (waveBlueprintChance && this.rewardRandom() < waveBlueprintChance / 100) this.settlementBonus.blueprints++;
        if (waveChipChance && this.rewardRandom() < waveChipChance / 100) this.settlementBonus.tickets++;
        if (waveDiamondChance && this.rewardRandom() < waveDiamondChance / 100) this.settlementBonus.diamonds++;
        this.unlockAdReward();
    }

    private rewardBounty() {
        const level = this.levels.bountyCenter;
        if (!level) return;
        const oreBonus = level >= 3 && this.random() < 0.1 ? 10 : 0;
        const oilBonus = level >= 4 && this.random() < 0.1 ? 10 : 0;
        const both = level >= 5 && this.random() < 0.2 ? 10 : 0;
        this.addIncome(1 + oreBonus + both, Number(level >= 2) + oilBonus + both);
    }

    private contactDamage(enemy: Enemy, contactTime: number) {
        const wave = enemy.wave ?? this.wave;
        if (wave >= 1 && wave <= openingWaves.through) {
            const elapsed = (enemy.attackElapsed ?? 0) + contactTime;
            const attacks = Math.floor((elapsed + 1e-9) / openingWaves.attackInterval);
            enemy.attackElapsed = Math.max(0, elapsed - attacks * openingWaves.attackInterval);
            return attacks * enemy.damage;
        }
        return enemy.damage * contactTime;
    }

    private attackBase(enemy: Enemy, contactTime: number, hpFloor = 0) {
        const damage = this.contactDamage(enemy, contactTime);
        this.motion?.contact(enemy, enemy.wave ?? this.wave, this.time, contactTime);
        if (this.time < this.rescueUntil) return;
        const lostHp = Math.min(Math.max(0, this.hp - hpFloor), this.accessories.absorb(damage, enemy));
        this.hp -= lostHp;
        this.damageTaken += lostHp;
        if (lostHp > 0) this.damagedThisWave = true;
        if (this.lost && this.archive.rescue && !this.rescueUntil) {
            this.hp = this.maxHp * this.archive.rescue;
            this.rescueUntil = this.time + 2;
            this.accessories.showGain('heal', this.hp);
        }
        const wave = enemy.wave ?? this.wave;
        if (!damage || (wave > openingWaves.through || wave < 1) && this.random() >= contactTime * 2) return;
        this.effects.push({ type: 'strike', x: enemy.x, y: enemy.y, toX: 0, toY: 0, time: 0.16 });
    }

    private spawn(halfWidth: number, north: number, south: number, plan: WavePlan, slot: number) {
        const index = this.dispatches++;
        const { kind, speed, hp: baseHp, damage: baseDamage, boss, airborne } = enemyAt(plan, index);
        const clustered = plan.formation === 'swarm';
        const anchor = clustered ? Math.floor(index / plan.pack) : index;
        const angle = (anchor * 2.399963 + plan.wave * 1.14 +
            (clustered ? slot * 0.095 + this.random() * 0.04 : this.random() * 0.62)) % FULL_TURN;
        const vx = Math.cos(angle);
        const vy = Math.sin(angle);
        const distance = Math.min((halfWidth + enemySpawnMargin) / Math.abs(vx),
            ((vy < 0 ? north : south) + enemySpawnMargin) / Math.abs(vy));
        const enlarged = !boss && this.waveEvent === 'enlarged' && this.random() < eventChance;
        const hp = baseHp * (enlarged ? enlargedBoost : this.waveEvent === 'enemyHealth' ? eventBoost : 1);
        const damage = baseDamage * (enlarged ? enlargedBoost : this.waveEvent === 'enemyDamage' ? eventBoost : 1);
        this.enemies.push({
            id: this.nextId++, kind, x: vx * distance, y: vy * distance, hp, maxHp: hp, hit: 0,
            speed: speed * (this.waveEvent === 'enemySpeed' ? eventBoost : 1),
            damage, enlarged, airborne, boss, entering: true, wave: plan.wave,
        });
    }

    private split(parent: Enemy) {
        const angle = Math.atan2(parent.y, parent.x);
        const hp = Math.ceil(parent.maxHp * 0.055);
        for (let i = 0; i < broodSize; i++) {
            const offset = angle + (i - (broodSize - 1) / 2) * 0.8;
            this.enemies.push({ id: this.nextId++, kind: 'crawler', hatchling: true,
                x: parent.x + Math.cos(offset) * 20, y: parent.y + Math.sin(offset) * 20,
                hp, maxHp: hp, hit: 0, speed: 58, damage: parent.damage / 5, wave: parent.wave ?? this.wave });
        }
        if ((parent.wave ?? this.wave) === this.wave) this.spawnedExtras += broodSize;
    }

    chargeCannon(unit: Soldier) {
        return unit.kind === 'fighter2' && this.unitSkillRank(unit.kind) >= 3
            && this.combat.chargeCannon(unit, this.attackRange(troops.fighter2));
    }

    launchSquadron(unit: Soldier) {
        return unit.kind === 'carrier' && this.unitSkillRank(unit.kind) >= 3
            && this.combat.launchSquadron(unit, this.attackRange(troops.carrier));
    }

    private act(soldier: Soldier, dt: number, rank: SkillRank) {
        const troop = troops[soldier.kind];
        const range = this.attackRange(troop);
        const alert = Math.max(troop.alert, range);
        const speed = this.movementSpeed(troop);
        const gear = this.accessories;
        const attackSpeed = gear.speed(soldier);
        const previousCooldown = soldier.cooldown / attackSpeed;
        soldier.cooldown = previousCooldown > dt + 1e-8 ? previousCooldown - dt : 0;
        soldier.cooldown *= attackSpeed;
        let personal: Enemy | undefined;
        let support: Enemy | undefined;
        let personalDistance = Number.POSITIVE_INFINITY;
        let supportDistance = Number.POSITIVE_INFINITY;
        const locked = soldier.kind === 'fighter2' ? this.combat.laserTarget(soldier, range) : undefined;
        const hunting = soldier.kind === 'fighter2' && rank >= 1;
        let personalHeavy = false, supportHeavy = false;
        if (locked) {
            personal = locked;
            personalDistance = Math.hypot(locked.x - soldier.x, locked.y - soldier.y);
        } else for (const enemy of this.enemies) {
            if (!canTarget(troop, enemy)) continue;
            const distance = Math.hypot(enemy.x - soldier.x, enemy.y - soldier.y);
            const preferred = hunting && isHeavy(enemy);
            if (distance <= alert && (preferred !== personalHeavy ? preferred : distance < personalDistance)) {
                personal = enemy;
                personalDistance = distance;
                personalHeavy = preferred;
            }
            if ((preferred !== supportHeavy ? preferred : distance < supportDistance)
                && Math.hypot(enemy.x, enemy.y) <= cityAlert) {
                support = enemy;
                supportDistance = distance;
                supportHeavy = preferred;
            }
        }
        const target = personal ?? support;
        if (!target) {
            this.returnToStation(soldier, speed * dt);
            return;
        }
        const distance = personal ? personalDistance : supportDistance;
        const dx = target.x - soldier.x;
        const dy = target.y - soldier.y;
        if (distance > 0) soldier.facing = Math.atan2(dy, dx);
        const approach = Math.max(0, distance - range);
        const travel = Math.min(approach, speed * dt);
        if (travel > 0) {
            soldier.x += dx / distance * travel;
            soldier.y += dy / distance * travel;
            this.motion?.travel(soldier, travel, this.time);
        }
        if (travel < approach || soldier.cooldown > 0) return;
        const power = this.unitPower(soldier.kind) * gear.damage;
        const rate = this.branchSpeedPercent(troop.branch) / 100;
        if (soldier.kind === 'elite' || soldier.kind === 'fighter2') {
            const firingTime = dt - Math.max(approach / speed, previousCooldown);
            if (firingTime <= 0) return;
            this.motion?.fire(soldier, this.time, rate * attackSpeed);
            const damage = power * rate * attackSpeed * firingTime / troop.reload;
            if (soldier.kind === 'fighter2') {
                this.combat.laser(soldier, target, damage, rank, firingTime, power);
            } else {
                const halfAngle = rank ? radians(skillTuning.elite.cone / 2) : flameHalfAngle;
                this.combat.burn(soldier, range, halfAngle, damage, rank, firingTime);
            }
            return;
        }
        const interval = this.combat.fire({ shooter: soldier, target, weapon: troop, rank, range, damage: power });
        this.motion?.fire(soldier, this.time, rate * attackSpeed / interval);
        // Preserve fractional reload time at 1×, 2× and 3×. Time spent idle or approaching
        // a target cannot be banked for faster attacks.
        const overrun = previousCooldown > 0 ? Math.max(0, dt - Math.max(previousCooldown, approach / speed)) : 0;
        soldier.cooldown = Math.max(0, troop.reload * interval / rate - overrun * attackSpeed);
    }

    private returnToStation(soldier: Soldier, movement: number) {
        const angle = soldier.postAngle;
        if (insideStation(soldier.x, soldier.y, angle)) {
            soldier.facing = angle;
            return;
        }
        const post = stationPoint(angle);
        const dx = post.x - soldier.x;
        const dy = post.y - soldier.y;
        const distance = Math.hypot(dx, dy);
        let fraction = Math.min(1, movement / distance);
        soldier.facing = Math.atan2(dy, dx);
        if (insideStation(soldier.x + dx * fraction, soldier.y + dy * fraction, angle)) {
            // Stop just inside the sector along the straight route to its midpoint.
            let outside = 0;
            for (let i = 0; i < 10; i++) {
                const middle = (outside + fraction) / 2;
                if (insideStation(soldier.x + dx * middle, soldier.y + dy * middle, angle)) fraction = middle;
                else outside = middle;
            }
            soldier.facing = angle;
        }
        soldier.x += dx * fraction;
        soldier.y += dy * fraction;
        this.motion?.travel(soldier, distance * fraction, this.time);
    }

    serialize(): string {
        const { levels, ore, oil, hp, wave, kills, time, remaining, timer, enemies, squad, claimedObjectives, mission,
            waveEvent, freePurchases } = this;
        const state: Save = { version: 11, levels, ore, hp, wave, kills, time, remaining, timer, enemies, squad,
            ...(this.inBattle ? { oil, settlementBonus: this.settlementBonus, bestBeforeBattle: this.bestBeforeBattle,
                battleResearchStart: this.battleResearchStart,
                archives: { levels: this.archiveLevels, rescueUntil: this.rescueUntil, damagedThisWave: this.damagedThisWave } } : {}),
            claimedObjectives, mission, waveEvent, freePurchases: [...freePurchases], adRewardProgress: this.adRewardProgress,
            supplySeconds: this.supplySeconds,
            inBattle: this.inBattle, bonusWorkers: this.bonusWorkers,
            roundRemaining: this.roundRemaining, eventCountdown: this.eventCountdown, eventRemaining: this.eventRemaining,
            waveFlyers: this.wavePlan?.flyers };
        return JSON.stringify(state);
    }

    restore(raw: string) {
        let state: Partial<Omit<Save, 'version'> & { version: 1 | 2 | 3 | 4 | 5 | 6 | 7 | 8 | 9 | 10 | 11 }>;
        try {
            state = JSON.parse(raw);
        } catch {
            // A corrupt research entry must not prevent independent reward receipts from loading.
            return;
        }
        const valid = (value: unknown): value is number => typeof value === 'number' && Number.isFinite(value);
        const count = (value: unknown): value is number => valid(value) && Number.isInteger(value) && value >= 0;
        const inBattle = state?.inBattle ?? this.inBattle;
        const oil = inBattle ? state?.oil : 0;
        const savedLevelKeys = [legacyKeys, legacyKeys, version3Keys, version4Keys, version5Keys,
            version9Keys, version9Keys, version9Keys, version9Keys, version11Keys, version11Keys];
        if (!state?.version || !savedLevelKeys[state.version - 1] || !state.levels || typeof state.levels !== 'object'
            || !savedLevelKeys[state.version - 1]
                .every(key => count(state.levels?.[key]))
            || !valid(state.ore) || state.ore < 0 || !valid(oil) || oil < 0
            || !valid(state.hp) || state.hp < 0 || !count(state.wave) || !count(state.kills)
            || !valid(state.time) || state.time < 0 || !count(state.remaining) || !valid(state.timer)
            || !Array.isArray(state.enemies) || !state.enemies.every(enemy => enemy
                && ['crawler', 'runner', 'brute'].includes(enemy.kind) && count(enemy.id)
                && (enemy.airborne === undefined || typeof enemy.airborne === 'boolean')
                && (enemy.enlarged === undefined || typeof enemy.enlarged === 'boolean')
                && (enemy.attackElapsed === undefined || (valid(enemy.attackElapsed) && enemy.attackElapsed >= 0
                    && enemy.attackElapsed < openingWaves.attackInterval))
                && [enemy.x, enemy.y, enemy.hp, enemy.maxHp, enemy.speed, enemy.damage, enemy.hit].every(valid)
                && enemy.hp > 0 && enemy.maxHp >= enemy.hp && enemy.speed > 0 && enemy.damage > 0)) return;
        // Old saves can still contain retired recruits in several independent lists.
        const retired = (key: unknown) => key === 'flamer' || key === 'fighter';
        const levels = { ...initialLevels };
        for (const key of Object.keys(levels) as (keyof Levels)[]) {
            if (key in state.levels) levels[key] = state.levels[key];
        }
        if (Array.isArray(state.squad)) state.squad = state.squad.filter(unit => !retired(unit?.kind));
        if (Array.isArray(state.freePurchases)) state.freePurchases = state.freePurchases.filter(key => !retired(key));
        if (state.roundRemaining !== undefined && (!valid(state.roundRemaining)
            || state.roundRemaining < 0 || state.roundRemaining > (state.wave === 0 ? openingSeconds : waveSeconds))) return;
        if (state.waveFlyers !== undefined && typeof state.waveFlyers !== 'boolean') return;
        if (campResearch.some(key => !count(levels[key]))) return;
        if (settlementResearch.some(key => !count(levels[key])
            || (key !== 'waveGold' && levels[key] > 100))) return;
        const settlementBonus = state.settlementBonus ?? emptySettlementBonus;
        if (state.bestBeforeBattle !== undefined && (!count(state.bestBeforeBattle) || state.bestBeforeBattle > finalWave)) return;
        if (!count(settlementBonus.blueprints) || !count(settlementBonus.tickets) || !count(settlementBonus.diamonds)) return;
        const archives = inBattle ? state.archives : undefined;
        if (archives && (!valid(archives.rescueUntil) || archives.rescueUntil < 0 || archives.rescueUntil > state.time + 2
            || typeof archives.damagedThisWave !== 'boolean')) return;
        if (supportBuildings.some(key => !count(levels[key]) || levels[key] > buildings[key].costs.length)) return;
        if (state.inBattle !== undefined && typeof state.inBattle !== 'boolean') return;
        const bonusWorkers = state.bonusWorkers ?? { miner: 0, driller: 0 };
        if (!count(bonusWorkers.miner) || !count(bonusWorkers.driller)) return;
        const claimed = state.version >= 4 ? state.claimedObjectives : 0;
        if (!count(claimed) || (state.version < 9 && claimed > 0 && objectiveTarget(claimed - 1) > state.kills)) return;
        const mission = state.mission;
        if (state.version >= 9 && (!mission || !objectiveKinds.includes(mission.kind)
            || !count(mission.goal) || mission.goal === 0 || !valid(mission.progress) || mission.progress < 0
            || mission.progress > mission.goal || !valid(mission.cooldown) || mission.cooldown < 0
            || mission.cooldown > objectiveCooldown
            || (mission.cooldown > 0 && (mission.progress !== mission.goal || claimed === 0))
            || (objectiveTypes[mission.kind].oil && levels.base < 2 && !levels.oilUnlock))) return;
        const savedEvent = state.waveEvent;
        if (state.version >= 11 && (!savedEvent || !waveEventKinds.includes(savedEvent))) return;
        const freePurchases = state.freePurchases;
        if (freePurchases !== undefined && (!Array.isArray(freePurchases) || !freePurchases.every(key =>
            levelKeys.includes(key) && !unavailable.includes(key) && !researchOnce.includes(key)
            && key !== 'capacity' && key !== 'miner' && key !== 'driller'
            && (key !== 'base' || levels.base < maxBaseLevel)))) return;
        const adProgress = state.adRewardProgress;
        if (adProgress !== undefined && (!adProgress || !count(adProgress.next)
            || adProgress.next > adRewardNodes.length || typeof adProgress.unlocked !== 'boolean')) return;
        if (state.version < 5) {
            levels.base = Math.min(levels.base, maxBaseLevel);
            if (levels.base >= 2) {
                levels.oilUnlock = Number(levels.driller > 0 || levels.waveOil > 0);
                levels.barracks = Number(levels.infantryTech > 0 || levels.damage > 0 || levels.rate > 0);
            }
        }
        if (levels.base < 1 || levels.base > maxBaseLevel || researchOnce.some(key => levels[key] > 1)
            || Object.values(campByBranch).some(key => levels[key] > levels.base)) return;
        const squad = state.version === 1 ? stationedSquad(levels) : state.squad;
        if (!Array.isArray(squad) || !squad.every(soldier => soldier
            && soldierKinds.includes(soldier.kind)
            && (soldier.populationExempt === undefined || typeof soldier.populationExempt === 'boolean')
            && (soldier.copied === undefined || typeof soldier.copied === 'boolean')
            && [soldier.x, soldier.y, soldier.postAngle, soldier.facing, soldier.cooldown].every(valid)
            && soldier.postAngle >= 0 && soldier.postAngle < FULL_TURN && soldier.cooldown >= 0)
            || !soldierKinds.every(kind => squad.filter(soldier => soldier.kind === kind).length === levels[kind])) return;
        this.levels = { ...levels };
        this.inBattle = inBattle;
        this.battleResearchStart = {};
        if (inBattle) {
            for (const key of repeatableResearch) {
                const start = state.battleResearchStart?.[key];
                if (typeof start === 'number' && Number.isSafeInteger(start) && start >= 0 && start <= levels[key]) {
                    this.battleResearchStart[key] = start;
                }
            }
        }
        this.settlementBonus = { ...settlementBonus };
        this.bestBeforeBattle = state.bestBeforeBattle ?? 0;
        this.archiveLevels = { ...archives?.levels };
        this.archive = archiveEffects(this.archiveLevels);
        this.rescueUntil = archives?.rescueUntil ?? 0;
        this.damagedThisWave = archives?.damagedThisWave ?? false;
        this.bonusWorkers = { ...bonusWorkers };
        this.squad = squad;
        this.claimedObjectives = claimed;
        this.ore = state.ore;
        this.oil = oil;
        const migratedHp = state.version < 7 ? state.hp / (300 + levels.armor * 100) * this.maxHp : state.hp;
        // Home saves have no combat damage and may predate the current permanent HP bonus.
        this.hp = state.inBattle === false && state.wave === 0 ? this.maxHp : Math.min(migratedHp, this.maxHp);
        this.wave = state.wave;
        this.kills = state.kills;
        this.time = state.time;
        this.remaining = state.remaining;
        this.timer = state.timer;
        this.enemies = state.enemies;
        const legacyQuiet = this.remaining === 0 && this.enemies.length === 0;
        this.roundRemaining = state.roundRemaining ?? (this.wave === 0 ? openingSeconds : legacyQuiet ? 0 : waveSeconds);
        this.eventRemaining = 0;
        if (this.eventBoundary && this.roundRemaining === 0 && legacyQuiet && !this.finished) {
            if (valid(state.eventRemaining) && state.eventRemaining > 0 && state.eventRemaining <= eventTransitionSeconds) {
                this.eventRemaining = state.eventRemaining;
            } else if (valid(state.eventCountdown) && state.eventCountdown > 0 && state.eventCountdown <= eventCountdownSeconds) {
                this.eventRemaining = state.eventCountdown + eventExitSeconds;
            }
        }
        this.waveEvent = 'none';
        if (this.hasRolledEvent) {
            if (state.version >= 11 && savedEvent) this.waveEvent = savedEvent;
            else if (legacyQuiet && this.eventBoundary && !this.won) this.waveEvent = this.rollWaveEvent();
        }
        // Older profiles could accidentally roll the battle's free-research event at home.
        this.freePurchases = new Set(inBattle ? freePurchases : []);
        this.purchaseBonus = '';
        this.supplySeconds = state.wave >= timedSupply.wave && typeof state.supplySeconds === 'number'
            && state.supplySeconds > 0 && state.supplySeconds <= 10 ? state.supplySeconds : 0;
        this.adRewardProgress = adProgress ? { ...adProgress }
            : { next: state.adRewards?.populationClaimed === true ? 2 : state.adRewards?.openingClaimed === true ? 1 : 0,
                unlocked: false };
        this.mission = state.version >= 9 && mission ? { ...mission } : this.rollObjective();
        this.wavePlan = this.wave > 0
            ? planWave(this.wave, state.waveFlyers ?? this.canFieldAntiAir, this.waveEvent === 'enemyCount') : undefined;
        if (state.version < 8 && this.openingWave && !legacyQuiet) {
            const spawned = 6 + this.wave * 3 - this.remaining;
            this.remaining = Math.max(0, this.waveSize - spawned);
            for (const enemy of this.enemies) {
                enemy.hp = openingWaves.hp * (enemy.hp / enemy.maxHp);
                enemy.maxHp = openingWaves.hp;
                enemy.damage = openingWaves.damage;
            }
            if (this.remaining === 0 && this.enemies.length === 0 && !this.lost) {
                this.roundRemaining = 0;
                this.completeWave();
            }
        } else if (state.version < 7) {
            for (const enemy of this.enemies) enemy.damage *= enemyDamageScale;
        }
        this.nextId = this.enemies.reduce((id, enemy) => Math.max(id, enemy.id + 1), 1);
        this.spawnedExtras = this.bossesDefeated = this.damageTaken = 0;
        this.dispatches = this.wave === 0 && this.remaining > 0 ? this.forecast.count - this.remaining
            : Math.max(0, (this.wavePlan?.count ?? 0) - this.remaining);
        this.pendingTime = 0;
        this.effects = [];
        this.combat = new UnitCombat(this, rangeUnit);
    }
}
