import type { Defense, Enemy, Soldier } from './Defense';
import { unitUltimates } from './UnitSkills';

export const accessoryLimit = 5;
export const accessoryMaxLevel = 5;

function buildSpecs(level: number) {
    const step = level - 1;
    const stun = 3 + step * 0.5;
    const snare = 4 + step * 0.5;
    const slow = 50 + step * 5;
    const gravityTime = 4 + step * 0.5;
    const barrierHp = 30 + step * 10;
    const supply = 1 + step * 0.5;
    const supplyCap = 50 + step * 25;
    const heal = 10 + step * 5;
    const speed = 50 + step * 10;
    const copies = 2 + Math.floor(step / 2);
    const mirrorTime = 6 + step;
    const buff = 30 + step * 5;
    const debuff = 15 - step * 2;
    const shield = 20 + step * 5;
    const reduction = 3 + step * 0.5;

    return {
        mine: {
            name: '电磁地雷', cooldown: 10 - step, duration: stun,
            description: `随机布雷，触发后眩晕周围敌人 ${stun} 秒`,
        },
        net: {
            name: '捕获网', cooldown: 8 - step, duration: snare,
            description: `随机捕获一名敌人，使其无法移动 ${snare} 秒`,
        },
        slow: {
            name: '减速力场', cooldown: 12 - step, duration: 5 + step, slow: slow / 100,
            description: `随机生成减速区，减速 ${slow}%，持续 ${5 + step} 秒`,
        },
        gravity: {
            name: '引力黑洞', cooldown: 15 - step, duration: gravityTime,
            description: `随机生成黑洞，吸引周围敌人 ${gravityTime} 秒`,
        },
        barrier: {
            name: '防御路障', cooldown: 12 - step, ratio: barrierHp / 100,
            description: `随机设置路障，生命为基地最大生命的 ${barrierHp}%`,
        },
        supply: {
            name: '矿藏增殖', cooldown: 12 - step, ratio: supply / 100, cap: supplyCap,
            description: `获得当前矿物的 ${supply}%，每次最多 ${supplyCap}`,
        },
        heal: {
            name: '应急修复', cooldown: 15 - step, ratio: heal / 100,
            description: `恢复相当于基地当前生命值 ${heal}% 的生命`,
        },
        boost: {
            name: '超频芯片', cooldown: 10 - step, duration: 5, speed: speed / 100,
            description: `随机一名友军攻速提高 ${speed}%，持续 5 秒`,
        },
        mirror: {
            name: '镜像投影', cooldown: 16 - step, count: copies, duration: mirrorTime,
            description: `随机复制 ${copies} 名友军参战 ${mirrorTime} 秒，免人口`,
        },
        copy: {
            name: '哨兵复制器', cooldown: 20 - step * 2,
            description: '随机复制另一个已装配哨兵的技能一次',
        },
        chance: {
            name: '命运骰子', cooldown: 15 - step, duration: 6, buff: buff / 100, debuff: debuff / 100,
            description: `全军攻击或攻速随机 +${buff}% 或 -${debuff}%，持续 6 秒`,
        },
        research: {
            name: '科研终端', cooldown: 24 - step * 3,
            description: '随机提升一项可重复研究 1 级，基地等级除外',
        },
        shield: {
            name: '护盾发生器', cooldown: 20 - step * 2, ratio: shield / 100,
            description: `获得基地最大生命 ${shield}% 的护盾，上限 100%`,
        },
        ultimate: {
            name: '战术指令', cooldown: 20 - step * 2,
            description: '随机触发一次已解锁的兵种大招，无可用目标时等待',
        },
        haste: {
            name: '冷却加速器', cooldown: 15 - step, seconds: reduction,
            description: `其他已装配哨兵的剩余冷却缩短 ${reduction} 秒`,
        },
    };
}

const byLevel = Array.from({ length: accessoryMaxLevel }, (_, index) => buildSpecs(index + 1));
export const accessorySpecs = byLevel[0];
export type AccessoryKey = keyof typeof accessorySpecs;
export const accessoryKeys = Object.keys(accessorySpecs) as AccessoryKey[];
export type AccessoryLevels = Partial<Record<AccessoryKey, number>>;

export function accessorySpec<K extends AccessoryKey>(key: K, level: number) {
    return (byLevel[level - 1] ?? accessorySpecs)[key];
}

export function accessoryCooldown(key: AccessoryKey, level: number, reduction: number) {
    return accessorySpec(key, level).cooldown * (1 - reduction);
}

export function sanitizeAccessories(raw: unknown): AccessoryKey[] {
    if (!Array.isArray(raw)) return [];
    const result: AccessoryKey[] = [];
    for (const key of raw) {
        if (accessoryKeys.includes(key) && !result.includes(key)) result.push(key);
        if (result.length === accessoryLimit) break;
    }
    return result;
}

type Point = { x: number; y: number };
// World-space snapshots live briefly across simulation ticks, even when a cast
// and its target disappear before the next rendered frame.
export type AccessoryCue = Point & {
    kind: AccessoryKey | 'detonate' | 'absorb' | 'break';
    source?: AccessoryKey;
    time: number;
    positive?: boolean;
    amount?: number;
    copied?: AccessoryKey;
};
const cueLifetime = 1.2;
type FieldKind = 'mine' | 'slow' | 'gravity' | 'barrier';
type Field = Point & { kind: FieldKind; radius: number; start: number; until: number; hp: number; maxHp: number; level: number };
type Slot = { key: AccessoryKey; socket: number; level: number; cooldown: number; remaining: number; flashUntil: number };
type Control = { stunUntil?: number; netUntil?: number };
type Modifier = { name: string; positive: boolean; duration: number; until: number; damage: number; speed: number };
const turn = Math.PI * 2;
const distance = (a: Point, b: Point) => Math.hypot(a.x - b.x, a.y - b.y);
const visible = (enemy: Enemy) => enemy.hp > 0 && !enemy.entering;
const radii = { mine: 24, slow: 78, gravity: 92, barrier: 25 };

export class BattleAccessories {
    readonly slots: Slot[];
    readonly cues: AccessoryCue[] = [];
    fields: Field[] = [];
    mirrors: Soldier[] = [];
    shield = 0;
    modifier?: Modifier;
    recentResearch?: { name: string; until: number };
    private control = new WeakMap<Enemy, Control>();
    private boosts = new WeakMap<Soldier, { until: number; speed: number }>();
    private mirrorExpiry = new WeakMap<Soldier, number>();
    private lastAbsorb?: AccessoryCue;

    constructor(private model: Defense, private random: () => number, keys: readonly (AccessoryKey | null)[] = [],
        levels: AccessoryLevels = {}, private gain: (ore: number, oil: number) => void = () => {},
        private research: () => string | undefined = () => undefined) {
        this.slots = sanitizeAccessories(keys).map((key, index) => {
            const socket = keys.length <= accessoryLimit ? keys.indexOf(key) : index;
            const requested = levels[key] ?? 1;
            const level = Number.isInteger(requested) ? Math.max(1, Math.min(accessoryMaxLevel, requested)) : 1;
            const cooldown = accessoryCooldown(key, level, model.archive.cooldown);
            return { key, socket, level, cooldown, remaining: cooldown, flashUntil: 0 };
        });
    }

    status(enemy: Enemy) { return this.control.get(enemy); }

    private applyControl(enemy: Enemy, effect: keyof Control, seconds: number) {
        const state = this.control.get(enemy) ?? {};
        state[effect] = Math.max(state[effect] ?? 0, this.model.time + seconds);
        this.control.set(enemy, state);
    }

    boosted(soldier: Soldier) { return (this.boosts.get(soldier)?.until ?? 0) > this.model.time; }
    speed(soldier: Soldier) {
        return this.model.formationSpeed * (1 + (this.boosted(soldier) ? this.boosts.get(soldier)!.speed : 0))
            * (this.modifier?.speed ?? 1);
    }
    get damage() { return this.modifier?.damage ?? 1; }

    private cue(event: Omit<AccessoryCue, 'time' | 'x' | 'y'>, at?: Point) {
        const cue = { ...event, time: this.model.time, x: at?.x ?? 0, y: at?.y ?? 0 };
        this.cues.push(cue);
        return cue;
    }

    showGain(kind: 'supply' | 'heal', amount: number, source?: AccessoryKey) {
        this.cue({ kind, source, amount });
    }

    triggerResearch(source?: AccessoryKey) {
        const name = this.research();
        if (!name) return false;
        this.recentResearch = { name, until: this.model.time + 2 };
        this.cue({ kind: 'research', source });
        return true;
    }

    accelerate(seconds: number, source?: AccessoryKey) {
        if (!this.slots.length) return;
        for (const slot of this.slots) {
            if (source && slot.key === 'haste') continue;
            slot.remaining = Math.max(0, slot.remaining - seconds);
        }
        this.cue({ kind: 'haste', source });
    }

    absorb(damage: number, attacker?: Point) {
        const blocked = Math.min(damage, this.shield);
        this.shield -= blocked;
        if (blocked > 0) {
            // Continuous contact can hit once per tick per enemy. Group nearby impacts.
            if (this.shield === 0) {
                this.cue({ kind: 'break', amount: blocked });
                this.lastAbsorb = undefined;
            } else if (this.lastAbsorb && this.model.time - this.lastAbsorb.time < 0.1) {
                this.lastAbsorb.amount = (this.lastAbsorb.amount ?? 0) + blocked;
            } else this.lastAbsorb = this.cue({ kind: 'absorb', amount: blocked }, attacker);
        }
        return damage - blocked;
    }

    step(dt: number, halfWidth: number, north: number, south: number) {
        const now = this.model.time;
        while (this.cues.length && now - this.cues[0].time >= cueLifetime) this.cues.shift();
        if (this.recentResearch && this.recentResearch.until <= now) this.recentResearch = undefined;
        if (!this.slots.length || !this.model.wave) return;
        this.fields = this.fields.filter(field => field.until > now && (field.kind !== 'barrier' || field.hp > 0));
        this.mirrors = this.mirrors.filter(unit => (this.mirrorExpiry.get(unit) ?? 0) > now);
        if (this.modifier && this.modifier.until <= now) this.modifier = undefined;
        for (const slot of this.slots) slot.remaining = Math.max(0, slot.remaining - dt);
        // Each slot can fire once per step, including when haste makes it ready.
        for (const slot of this.slots) {
            if (slot.remaining > 1e-8) continue;
            if (this.cast(slot.key, slot.level, halfWidth, north, south)) {
                slot.remaining = slot.cooldown;
                slot.flashUntil = now + 0.5;
            } else slot.remaining = 0;
        }
        for (const field of this.fields) {
            if (field.kind !== 'mine') continue;
            if (!this.model.enemies.some(enemy => visible(enemy) && !enemy.airborne && distance(enemy, field) <= field.radius)) continue;
            field.until = now;
            this.cue({ kind: 'detonate' }, field);
            for (const enemy of this.model.enemies) {
                if (visible(enemy) && !enemy.airborne && distance(enemy, field) <= 56) {
                    this.applyControl(enemy, 'stunUntil', accessorySpec('mine', field.level).duration);
                }
            }
        }
        this.fields = this.fields.filter(field => field.until > now);
    }

    private pick<T>(items: readonly T[]): T | undefined { return items[Math.floor(this.random() * items.length)]; }

    private cast(key: AccessoryKey, level: number, halfWidth: number, north: number, south: number,
        source: AccessoryKey = key): boolean {
        const { model } = this;
        const now = model.time;
        switch (key) {
            case 'mine': case 'slow': case 'gravity': case 'barrier': {
                // Random point on a valid route, clear of the base and viewport edge.
                const angle = this.random() * turn;
                const ux = Math.cos(angle), uy = Math.sin(angle);
                const limit = Math.min((halfWidth - 28) / Math.abs(ux), ((uy < 0 ? north : south) - 28) / Math.abs(uy));
                if (limit < 75) return false;
                const r = 75 + this.random() * Math.max(0, Math.min(200, limit) - 75);
                const hp = key === 'barrier' ? model.maxHp * accessorySpec(key, level).ratio : 0;
                const duration = key === 'mine' ? 24 : key === 'barrier' ? 18 : accessorySpec(key, level).duration;
                const field = { kind: key, x: ux * r, y: uy * r, radius: radii[key],
                    hp, maxHp: hp, start: now, until: now + duration, level };
                this.fields.push(field);
                this.cue({ kind: key, source }, field);
                return true;
            }
            case 'net': {
                const target = this.pick(model.enemies.filter(visible));
                if (!target) return false;
                this.applyControl(target, 'netUntil', accessorySpec(key, level).duration);
                this.cue({ kind: key, source }, target);
                return true;
            }
            case 'supply': {
                const { ratio, cap } = accessorySpec(key, level);
                const amount = Math.min(cap, model.ore * ratio);
                this.gain(amount, 0);
                this.showGain(key, amount, source);
                return true;
            }
            case 'heal': {
                const before = model.hp;
                model.hp = Math.min(model.maxHp, model.hp * (1 + accessorySpec(key, level).ratio));
                this.showGain(key, model.hp - before, source);
                return true;
            }
            case 'boost': {
                const unit = this.pick(model.squad);
                if (!unit) return false;
                const { duration, speed } = accessorySpec(key, level);
                this.boosts.set(unit, { until: now + duration, speed });
                this.cue({ kind: key, source }, unit);
                return true;
            }
            case 'mirror': {
                const { count, duration } = accessorySpec(key, level);
                const candidates = [...model.squad];
                if (!candidates.length) return false;
                for (let i = 0; i < count && candidates.length; i++) {
                    const [unit] = candidates.splice(Math.floor(this.random() * candidates.length), 1);
                    const mirror = model.createMirror(unit, this.random() * turn);
                    this.mirrors.push(mirror);
                    this.mirrorExpiry.set(mirror, now + duration);
                    this.cue({ kind: key, source }, mirror);
                }
                return true;
            }
            case 'chance': {
                const { buff, debuff, duration } = accessorySpec(key, level);
                const positive = this.random() < 0.5;
                const attack = this.random() < 0.5;
                const change = positive ? buff : -debuff;
                const name = (attack ? '攻击 ' : '攻速 ') + (positive ? '+' : '') + Math.round(change * 100) + '%';
                this.modifier = { name, positive, duration, until: now + duration, damage: attack ? 1 + change : 1,
                    speed: attack ? 1 : 1 + change };
                this.cue({ kind: key, source, positive });
                return true;
            }
            case 'research': return this.triggerResearch(source);
            case 'shield':
                this.shield = Math.min(model.maxHp, this.shield + model.maxHp * accessorySpec(key, level).ratio);
                this.cue({ kind: key, source });
                return true;
            case 'ultimate': {
                const candidates = model.squad.filter(unit => unitUltimates[unit.kind]);
                while (candidates.length) {
                    const [unit] = candidates.splice(Math.floor(this.random() * candidates.length), 1);
                    if (!unitUltimates[unit.kind]?.(unit, model)) continue;
                    this.cue({ kind: key, source }, unit);
                    return true;
                }
                return false;
            }
            case 'haste':
                this.accelerate(accessorySpec(key, level).seconds, source);
                return true;
            case 'copy': {
                const candidates = this.slots.filter(slot => slot.key !== 'copy');
                const first = this.cues.length;
                while (candidates.length) {
                    const [slot] = candidates.splice(Math.floor(this.random() * candidates.length), 1);
                    if (this.cast(slot.key, slot.level, halfWidth, north, south, key)) {
                        this.cue({ kind: key, source, copied: slot.key }, this.cues[first]);
                        return true;
                    }
                }
                return false;
            }
        }
    }

    stunned(enemy: Enemy) { return (this.control.get(enemy)?.stunUntil ?? 0) > this.model.time; }

    inSlowField(enemy: Enemy) {
        return this.fields.some(field => field.kind === 'slow' && field.until > this.model.time
            && distance(enemy, field) <= field.radius);
    }

    movement(enemy: Enemy, dt: number) {
        if (!this.slots.length || !visible(enemy)) return 1;
        const state = this.control.get(enemy);
        if (this.stunned(enemy) || (state?.netUntil ?? 0) > this.model.time) return 0;
        let speed = 1;
        for (const field of this.fields) {
            if (field.kind !== 'slow' && field.kind !== 'gravity') continue;
            const gap = distance(enemy, field);
            if (gap > field.radius) continue;
            if (field.kind === 'slow') speed = Math.min(speed, 1 - accessorySpec('slow', field.level).slow);
            else {
                const pull = gap > 0 ? Math.min(1, 110 * dt / gap) : 0;
                enemy.x += (field.x - enemy.x) * pull;
                enemy.y += (field.y - enemy.y) * pull;
                return 0;
            }
        }
        return speed;
    }

    barrierAt(enemy: Enemy, point: Point) {
        if (enemy.airborne || !visible(enemy)) return;
        return this.fields.find(field => field.kind === 'barrier' && field.hp > 0 && distance(point, field) <= field.radius);
    }
}
