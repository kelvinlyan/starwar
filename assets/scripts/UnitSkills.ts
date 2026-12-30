import type { Defense, Soldier, SoldierKind } from './Defense';

export const unitUltimates: Partial<Record<SoldierKind, (soldier: Soldier, model: Defense) => boolean>> = {
    carrier: (unit, model) => model.launchSquadron(unit),
    fighter2: (unit, model) => model.chargeCannon(unit),
};

export const skillLevels = [10, 30, 50] as const;
export type SkillRank = 0 | 1 | 2 | 3;
export type SkillLevel = typeof skillLevels[number];
export type SkillIcon = `skill_${SoldierKind}_${SkillLevel}`;

export function skillRank(level: number): SkillRank {
    return level >= skillLevels[2] ? 3 : level >= skillLevels[1] ? 2 : level >= skillLevels[0] ? 1 : 0;
}

// All distances use the same unit as the range shown in the unit details.
// Durations use battle seconds. Ratios are fractions of the unit's current attack.
const ultimateCooldown = 60;
export const skillTuning = {
    rifle: { width: 0.32, pierce: 0.7, extraShot: 0.6 },
    heavy: { rockets: 4, focus: 0.4, splash: 0.35, radius: 0.85 },
    elite: { cone: 90, slow: 0.35, slowDuration: 1, vulnerability: 0.25, duration: 2 },
    tank: { radius: 1.2, splash: 0.6, slow: 0.5, slowDuration: 2, chargeTime: 2, reserve: 2 },
    tank2: { radiusBonus: 0.4, push: 0.4, immunity: 2, delay: 0.6, echo: 0.8 },
    tank3: { speed: 0.08, stacks: 5, expiry: 2, interval: 5, missiles: 2, power: 0.6, salvoInterval: 3, salvo: 4 },
    fighter2: { ramp: 0.25, overdrive: 0.5, seconds: 4, windup: 1.5, firstReady: 10, cooldown: ultimateCooldown, cannon: 8 },
    carrier: { radiusBonus: 0.25, splash: 0.55, enhancedSplash: 0.8, wings: 6, cooldown: ultimateCooldown,
        approach: 0.5, stagger: 0.09, interval: 0.9, shots: 3, shot: 0.4, returnTime: 0.65 },
} as const;

type Description = readonly [name: string, effect: string, enhanced?: { at: SkillLevel; effect: string }];
const pct = (ratio: number) => Math.round(ratio * 100) + '%';
const { rifle, heavy, elite, tank, tank2, tank3, fighter2, carrier } = skillTuning;
export const wingLastShot = carrier.approach + (carrier.shots - 1) * carrier.interval;
export const wingDockTime = wingLastShot + carrier.returnTime;

const skills: Record<SoldierKind, readonly [Description, Description, Description]> = {
    rifle: [
        ['穿甲弹', `贯穿后方 1 个敌人，造成 ${pct(rifle.pierce)} 伤害`,
            { at: 30, effect: '子弹贯穿射程内同一直线上的地面敌人' }],
        ['钨芯弹', '改为贯穿后方 2 个敌人，伤害不再衰减'],
        ['双联枪管', `每次多射 1 发 ${pct(rifle.extraShot)} 伤害的穿甲弹`],
    ],
    heavy: [
        ['四联齐射', `每轮最多攻击 ${heavy.rockets} 个不同的地面或空中目标`],
        ['集中轰炸', `剩余火箭集火主目标，每枚造成 ${pct(heavy.focus)} 伤害`],
        ['集束弹头', `每枚火箭对周围敌人造成 ${pct(heavy.splash)} 溅射伤害`],
    ],
    elite: [
        ['扩散喷口', `持续火焰的扇形角度从 60° 扩至 ${elite.cone}°`],
        ['热浪压制', `火焰使敌人减速 ${pct(elite.slow)}，持续 ${elite.slowDuration} 秒`],
        ['熔甲', `命中后 ${elite.duration} 秒内，敌人受到的伤害提高 ${pct(elite.vulnerability)}`],
    ],
    tank: [
        ['近炸引信', `导弹对附近空中敌人造成 ${pct(tank.splash)} 溅射伤害`],
        ['电磁脉冲', `主弹和溅射使敌人减速 ${pct(tank.slow)}，持续 ${tank.slowDuration} 秒`],
        ['待机装填', `停火每 ${tank.chargeTime} 秒储存 1 枚导弹，最多追加 ${tank.reserve} 枚`],
    ],
    tank2: [
        ['高爆弹药', `炮弹的爆炸半径增加 ${pct(tank2.radiusBonus)}`],
        ['震荡炮击', `爆炸击退地面敌人，每个敌人每 ${tank2.immunity} 秒限 1 次`],
        ['二次爆破', `${tank2.delay} 秒后原地再爆炸，造成 ${pct(tank2.echo)} 范围伤害`],
    ],
    tank3: [
        ['机炮预热', `每次开火攻速 +${pct(tank3.speed)}，最多 ${tank3.stacks} 层，停火 ${tank3.expiry} 秒清空`],
        ['肩炮联动', `每 ${tank3.interval} 次开火追加 ${tank3.missiles} 枚 ${pct(tank3.power)} 伤害的导弹`,
            { at: 50, effect: `肩炮发射的每枚导弹造成 ${pct(tank3.power)} 伤害` }],
        ['全弹发射', `肩炮改为每 ${tank3.salvoInterval} 次开火追加 ${tank3.salvo} 枚导弹`],
    ],
    fighter2: [
        ['聚焦激光', `优先锁定重型或巨化目标，连续照射每秒增伤 ${pct(fighter2.ramp)}，最多 ${fighter2.seconds} 秒`,
            { at: 30, effect: '优先锁定重型或巨化目标，持续照射同一目标时增伤' }],
        ['过载光束', `每秒增伤提高至 ${pct(fighter2.overdrive)}，最多增加 ${pct(fighter2.overdrive * fighter2.seconds)}`],
        ['大招 · 聚能主炮', `前摇 ${fighter2.windup} 秒，对锁定目标造成 ${pct(fighter2.cannon)} 伤害，冷却 ${fighter2.cooldown} 秒`],
    ],
    carrier: [
        ['扩散炮击', `主炮爆炸半径增加 ${pct(carrier.radiusBonus)}`],
        ['高能弹头', `主炮对周围敌人造成的伤害提高至 ${pct(carrier.enhancedSplash)}`],
        ['大招 · 舰载机出击', `每 ${carrier.cooldown} 秒派出 ${carrier.wings} 架舰载机，各攻击 ${carrier.shots} 次，每次 ${pct(carrier.shot)} 伤害`],
    ],
};

export const tactics: Record<SoldierKind, string> = {
    rifle: '第二发优先打另一个敌人，只有一个目标时两发集火',
    heavy: `只剩一个目标时，一轮火箭可造成 ${pct(1 + (heavy.rockets - 1) * heavy.focus)} 直击伤害`,
    elite: '熔甲能放大队友的伤害，搭配火箭兵清理密集敌群',
    tank: '空中目标被清空时，没用完的储备导弹会保留',
    tank2: '搭配焚烧兵减速，让敌人留在二次爆破的范围内',
    tank3: `每台机甲独立预热，持续开火最多提高 ${pct(tank3.speed * tank3.stacks)} 攻速`,
    fighter2: '切换目标或中断照射后，激光增伤重新累积',
    carrier: '舰载机优先分散攻击，只有一个目标时集中火力，不额外占人口',
};

export function skillsFor(kind: SoldierKind, unitLevel = 0) {
    return skills[kind].map(([name, baseEffect, upgrade], index) => {
        const level = skillLevels[index];
        const icon: SkillIcon = `skill_${kind}_${level}`;
        const enhanced = !!upgrade && unitLevel >= upgrade.at;
        return { level, name, effect: enhanced ? upgrade.effect : baseEffect, icon, enhanced };
    });
}
