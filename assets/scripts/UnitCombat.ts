import type { Defense, Enemy, Effect, Soldier, SoldierKind } from './Defense';
import { archiveRange } from './Archives';
import { shellReduction } from './Waves';
import { SkillRank, skillTuning as spec, wingDockTime, wingLastShot } from './UnitSkills';

type Point = { x: number; y: number };
type Weapon = {
    targets?: 'ground' | 'air'; style?: Effect['style']; directTargets?: number; splash?: number;
};
type Shot = {
    shooter: Soldier; target: Enemy; weapon: Weapon; rank: SkillRank; range: number; damage: number;
};
type Conditions = {
    slow?: { until: number; ratio: number };
    exposedUntil?: number;
    pushImmuneUntil?: number;
};
type Wing = Point & { age: number; angle: number; shots: number; target?: Enemy };
type LaserLock = { target: Enemy; elapsed: number; damage: number; nextNumber: number; windup?: number };
type UnitState = {
    heat: number; lastShot: number; shots: number; charge: number;
    laser?: LaserLock;
    wings?: Wing[];
    nextLaunch: number;
    firedAt?: number;
};
type Explosion = Point & { radius: number; damage: number };
type World = Pick<Defense, 'enemies' | 'effects' | 'time' | 'motion'> & Partial<Pick<Defense, 'archive' | 'accessories' | 'ore'>>;
const ground: Weapon = { targets: 'ground' };
const anyTarget: Weapon = {};
const epsilon = 1e-8;
const distance2 = (a: Point, b: Point) => (a.x - b.x) ** 2 + (a.y - b.y) ** 2;

export function canTarget(weapon: Weapon, enemy: Enemy) {
    return enemy.hp > 0 && !enemy.entering && (!weapon.targets || weapon.targets === (enemy.airborne ? 'air' : 'ground'));
}

export function isHeavy(enemy: Enemy) {
    return enemy.kind === 'brute' || !!enemy.enlarged;
}

/** One instance per battle. Effects expire on simulation time and never enter a permanent save. */
export class UnitCombat {
    private readonly report = new Map<SoldierKind, { kind: SoldierKind; damage: number; kills: number }>();
    get breakdown() {
        return Array.from(this.report.values()).sort((a, b) => b.damage - a.damage);
    }

    private readonly conditions = new WeakMap<Enemy, Conditions>();
    private readonly units = new WeakMap<Soldier, UnitState>();
    private readonly echoes: (Explosion & { due: number })[] = [];

    constructor(private world: World, private rangeUnit: number) {}

    status(enemy: Enemy) { return this.conditions.get(enemy); }
    state(unit: Soldier) { return this.units.get(unit); }

    private condition(enemy: Enemy) {
        let data = this.conditions.get(enemy);
        if (!data) {
            data = {};
            this.conditions.set(enemy, data);
        }
        return data;
    }

    private unitState(unit: Soldier) {
        let data = this.units.get(unit);
        if (!data) {
            const nextLaunch = unit.kind === 'fighter2' ? spec.fighter2.firstReady : 0;
            data = { heat: 0, lastShot: -Infinity, shots: 0, charge: 0, nextLaunch };
            this.units.set(unit, data);
        }
        return data;
    }

    private nearest(center: Point, radius: number, weapon: Weapon, exclude?: Enemy | Enemy[]) {
        let best: Enemy | undefined;
        let closest = radius * radius + epsilon;
        for (const enemy of this.world.enemies) {
            if (!canTarget(weapon, enemy) || (Array.isArray(exclude) ? exclude.includes(enemy) : enemy === exclude)) continue;
            const d = distance2(center, enemy);
            if (d < closest) {
                best = enemy;
                closest = d;
            }
        }
        return best;
    }

    private slow(enemy: Enemy, ratio: number, seconds: number) {
        if (enemy.hp <= 0) return;
        const state = this.condition(enemy);
        state.slow = { until: this.world.time + seconds, ratio };
    }

    /** Account for the last fraction of a slow even on a large speed-up step. */
    movementMultiplier(enemy: Enemy, dt: number) {
        const slow = this.conditions.get(enemy)?.slow;
        if (!slow || dt <= 0) return 1;
        const active = Math.min(dt, Math.max(0, slow.until - (this.world.time - dt)));
        return 1 - slow.ratio * active / dt;
    }

    private archiveMultiplier(enemy: Enemy, state?: Conditions) {
        const { archive, accessories, ore = 0, time } = this.world;
        if (!archive) return 1;
        let bonus = enemy.boss ? archive.bossDamage : 0;
        if (archive.farDamage || archive.nearDamage) {
            const distance = Math.hypot(enemy.x, enemy.y);
            const { farStep, nearStart, nearStep, maxStacks } = archiveRange;
            bonus += archive.farDamage * Math.min(maxStacks, distance / farStep);
            bonus += archive.nearDamage * Math.min(maxStacks, Math.max(0, nearStart - distance) / nearStep);
        }
        if (archive.stockDamage) bonus += archive.stockDamage * Math.min(10, Math.floor(ore / 100));
        if (archive.stunDamage && accessories?.stunned(enemy)) bonus += archive.stunDamage;
        if (archive.slowDamage && ((state?.slow?.until ?? 0) > time || accessories?.inSlowField(enemy))) {
            bonus += archive.slowDamage;
        }
        if (enemy.hp <= enemy.maxHp * 0.3) bonus += archive.finisherDamage;
        return 1 + bonus;
    }

    private hurt(source: SoldierKind, enemy: Enemy, damage: number, flash = true) {
        if (enemy.hp <= 0 || enemy.entering) return 0;
        const state = this.conditions.get(enemy);
        damage *= this.archiveMultiplier(enemy, state);
        if ((state?.exposedUntil ?? 0) > this.world.time) damage *= 1 + spec.elite.vulnerability;
        const before = enemy.hp;
        if (enemy.boss === 'bulwark' && before > enemy.maxHp / 2) {
            // Only the part of the hit above half health passes through intact armor.
            const shielded = Math.min(damage, (before - enemy.maxHp / 2) / (1 - shellReduction));
            damage -= shielded * shellReduction;
        }
        // Fractional damage accumulates across ticks. A rounding remnant must not
        // keep a target alive or suppress its on-death effect on the last tick.
        const remaining = before - damage;
        enemy.hp = remaining <= epsilon ? 0 : remaining;
        if (flash) {
            enemy.hit = 0.14;
            this.world.motion?.hurt(enemy, this.world.time);
        }
        if (enemy.boss && before > enemy.maxHp / 2 && enemy.hp <= enemy.maxHp / 2) {
            if (enemy.boss === 'bulwark') this.impact('shellBreak', enemy, 0.42);
            if (enemy.boss === 'reaper' && enemy.hp > 0) this.impact('frenzy', enemy, 0.42);
        }
        let row = this.report.get(source);
        if (!row) {
            row = { kind: source, damage: 0, kills: 0 };
            this.report.set(source, row);
        }
        row.damage += before - enemy.hp;
        if (!enemy.hp) row.kills++;
        return before - enemy.hp;
    }

    private impact(type: Effect['type'], point: Point, time: number, radius?: number) {
        this.world.effects.push({ type, x: point.x, y: point.y, toX: point.x, toY: point.y, time, radius });
    }

    private line(type: 'shot' | 'pierce', from: Point, to: Point, source: SoldierKind,
        style?: Effect['style'], variant?: Effect['variant'], lane = 0) {
        this.world.effects.push({ type, x: from.x, y: from.y, toX: to.x, toY: to.y, source, style, variant, lane,
            time: 0.18, heading: 'facing' in from ? (from as Soldier).facing : undefined,
            emitter: style === 'air' && 'kind' in from ? from as Soldier : undefined });
    }

    private hit(source: SoldierKind, enemy: Enemy, damage: number, style?: Effect['style'], radius?: number) {
        const dealt = this.hurt(source, enemy, damage);
        if (dealt > 0) this.world.effects.push({ type: 'hit', x: enemy.x, y: enemy.y, toX: 0, toY: 0,
            time: 0.22, style, radius, damage: dealt, source });
    }

    private area(source: SoldierKind, center: Point, radius: number, weapon: Weapon, damage: number, except?: Enemy,
        after?: (enemy: Enemy) => void) {
        for (const enemy of this.world.enemies) {
            if (enemy === except || !canTarget(weapon, enemy) || distance2(center, enemy) > radius * radius) continue;
            this.hurt(source, enemy, damage);
            if (after && enemy.hp > 0) after(enemy);
        }
    }

    step(dt: number) {
        for (const enemy of this.world.enemies) enemy.hit = Math.max(0, enemy.hit - dt);
        for (let i = this.echoes.length - 1; i >= 0; i--) {
            const echo = this.echoes[i];
            if (echo.due > this.world.time + epsilon) continue;
            this.echoes.splice(i, 1);
            this.impact('aftershock', echo, 0.32, echo.radius);
            this.area('tank2', echo, echo.radius, ground, echo.damage, undefined, enemy => this.push(enemy));
        }
    }

    prepare(soldier: Soldier, rank: SkillRank, dt: number) {
        if (soldier.kind === 'tank' && rank >= 3) {
            const state = this.unitState(soldier);
            state.charge = Math.min(spec.tank.chargeTime * spec.tank.reserve, state.charge + dt);
        } else if (soldier.kind === 'tank3' && rank) {
            const state = this.unitState(soldier);
            if (this.world.time - state.lastShot >= spec.tank3.expiry - epsilon) state.heat = 0;
        }
    }

    /** A continuous cone has no discrete attacks, so all its damage scales with actual firing time. */
    burn(shooter: Soldier, range: number, halfAngle: number, damage: number, rank: SkillRank, duration: number) {
        const vx = Math.cos(shooter.facing), vy = Math.sin(shooter.facing);
        const edge = Math.cos(halfAngle);
        for (const enemy of this.world.enemies) {
            if (!canTarget(ground, enemy)) continue;
            const dx = enemy.x - shooter.x, dy = enemy.y - shooter.y;
            const distance = Math.hypot(dx, dy);
            if (distance > range + 1e-6 || dx * vx + dy * vy + epsilon < distance * edge) continue;
            if (rank >= 2) this.slow(enemy, spec.elite.slow, spec.elite.slowDuration);
            if (rank >= 3) {
                const armor = this.condition(enemy);
                if ((armor.exposedUntil ?? 0) <= this.world.time) this.impact('melt', enemy, 0.24);
                armor.exposedUntil = this.world.time + spec.elite.duration;
            }
            this.hurt('elite', enemy, damage);
        }
        this.world.effects.push({ type: 'flame', x: shooter.x, y: shooter.y, source: shooter.kind, emitter: shooter,
            toX: shooter.x + vx * range, toY: shooter.y + vy * range, time: duration, halfAngle });
    }

    private rifleRound(shot: Shot, target: Enemy, power: number, offset = 0) {
        const { shooter, rank, range } = shot;
        this.line('shot', shooter, target, shooter.kind, undefined, offset ? 'twin' : undefined, offset);
        this.hit(shooter.kind, target, power);
        if (!rank) return;
        const vx = Math.cos(shooter.facing), vy = Math.sin(shooter.facing);
        const dx = target.x - shooter.x, dy = target.y - shooter.y, length = Math.hypot(dx, dy);
        const ux = length ? dx / length : vx, uy = length ? dy / length : vy;
        const halfWidth = spec.rifle.width * this.rangeUnit / 2;
        let first: Enemy | undefined, second: Enemy | undefined;
        let firstDist = Infinity, secondDist = Infinity;
        for (const enemy of this.world.enemies) {
            if (enemy === target || !canTarget(ground, enemy)) continue;
            const x = enemy.x - shooter.x, y = enemy.y - shooter.y;
            const d = x * ux + y * uy;
            if (d <= length || x * x + y * y > range * range || Math.abs(x * uy - y * ux) > halfWidth) continue;
            if (d < firstDist) {
                second = first;
                secondDist = firstDist;
                first = enemy;
                firstDist = d;
            } else if (d < secondDist) {
                second = enemy;
                secondDist = d;
            }
        }
        if (!first) return;
        this.line('pierce', target, rank >= 2 && second ? second : first, shooter.kind);
        this.hit(shooter.kind, first, power * (rank >= 2 ? 1 : spec.rifle.pierce));
        if (rank >= 2 && second) this.hit(shooter.kind, second, power);
    }

    private rockets({ shooter, target, damage, rank, weapon, range }: Shot) {
        const count = rank ? spec.heavy.rockets : weapon.directTargets!;
        const targets = [target];
        while (targets.length < count) {
            const next = this.nearest(shooter, range, weapon, targets);
            if (!next) break;
            targets.push(next);
        }
        const radius = rank >= 3 ? spec.heavy.radius * this.rangeUnit : undefined;
        // Resolve all primary impacts before splash so the volley can hit every assigned enemy.
        for (const enemy of targets) {
            this.line('shot', shooter, enemy, shooter.kind, 'shell');
            this.hit(shooter.kind, enemy, damage, 'shell', radius);
        }
        let extras = 0;
        if (rank >= 2) {
            for (let i = targets.length; i < count && target.hp > 0; i++) {
                this.line('shot', shooter, target, shooter.kind, 'shell', 'focus', [7, -7, 13][extras++]);
                this.hit(shooter.kind, target, damage * spec.heavy.focus, 'shell');
            }
        }
        if (radius) {
            for (const enemy of targets) {
                const power = enemy === target ? 1 + extras * spec.heavy.focus : 1;
                this.area(shooter.kind, enemy, radius, weapon, damage * power * spec.heavy.splash, enemy);
            }
        }
    }

    private flak({ shooter, target, damage, range, weapon, rank }: Shot) {
        const data = spec.tank;
        const state = rank >= 3 ? this.unitState(shooter) : undefined;
        const stored = state ? Math.floor((state.charge + epsilon) / data.chargeTime) : 0;
        const radius = rank ? data.radius * this.rangeUnit : undefined;
        const slow = rank >= 2 ? (enemy: Enemy) => this.slow(enemy, data.slow, data.slowDuration) : undefined;
        let fired = 0;
        for (let i = 0; i <= stored; i++) {
            const next = target.hp > 0 ? target : this.nearest(shooter, range, weapon);
            if (!next) break;
            this.line('shot', shooter, next, shooter.kind, 'shell', i ? 'reserve' : undefined, i === 0 ? 0 : i === 1 ? -9 : 9);
            this.hit(shooter.kind, next, damage, 'shell', radius);
            if (slow) slow(next);
            if (radius) this.area(shooter.kind, next, radius, weapon, damage * data.splash, next, slow);
            fired++;
        }
        // Keep unused missiles when the first hit has already cleared the sky.
        if (state) state.charge = (stored - Math.max(0, fired - 1)) * data.chargeTime;
    }

    private push(enemy: Enemy) {
        if (enemy.hp <= 0) return;
        const state = this.condition(enemy);
        if ((state.pushImmuneUntil ?? 0) > this.world.time + epsilon) return;
        const length = Math.hypot(enemy.x, enemy.y);
        if (length < epsilon) return;
        const scale = 1 + spec.tank2.push * this.rangeUnit / length;
        enemy.x *= scale;
        enemy.y *= scale;
        state.pushImmuneUntil = this.world.time + spec.tank2.immunity;
    }

    private siege({ shooter, target, damage, weapon, rank }: Shot) {
        const data = spec.tank2;
        const radius = weapon.splash! * (rank ? 1 + data.radiusBonus : 1);
        const center = { x: target.x, y: target.y };
        this.line('shot', shooter, center, shooter.kind, 'shell');
        this.hit(shooter.kind, target, damage, 'shell', radius);
        this.area(shooter.kind, center, radius, weapon, damage * 0.55, target, rank >= 2 ? enemy => this.push(enemy) : undefined);
        if (rank >= 2) this.push(target);
        if (rank >= 3) {
            this.echoes.push({ ...center, radius, damage: damage * data.echo, due: this.world.time + data.delay });
            this.impact('warning', center, data.delay, radius);
        }
    }

    private gatling({ shooter, target, damage, weapon, rank, range }: Shot) {
        this.line('shot', shooter, target, shooter.kind, 'shell');
        this.hit(shooter.kind, target, damage, 'shell');
        if (!rank) return 1;
        const state = this.unitState(shooter);
        const data = spec.tank3;
        state.lastShot = this.world.time;
        state.heat = Math.min(state.heat + 1, data.stacks);
        state.shots++;
        const interval = rank >= 3 ? data.salvoInterval : data.interval;
        if (rank >= 2 && state.shots % interval === 0) {
            const count = rank >= 3 ? data.salvo : data.missiles;
            const selected: Enemy[] = [];
            for (let i = 0; i < count; i++) {
                const next = this.nearest(shooter, range, weapon, selected) ?? this.nearest(shooter, range, weapon);
                if (!next) break;
                selected.push(next);
                this.line('shot', shooter, next, shooter.kind, 'shell', 'salvo', (i % 2 ? -1 : 1) * (8 + Math.floor(i / 2) * 7));
                this.hit(shooter.kind, next, damage * data.power, 'shell');
            }
        }
        return 1 / (1 + state.heat * data.speed);
    }

    laserTarget(unit: Soldier, range: number) {
        const state = this.units.get(unit);
        const target = state?.laser?.target;
        if (!state || !target) return;
        if (canTarget(anyTarget, target) && distance2(unit, target) <= range * range + epsilon
            && this.world.enemies.includes(target)) return target;
        state.laser = undefined;
    }

    chargeCannon(unit: Soldier, range: number) {
        if (!this.laserTarget(unit, range)) return false;
        const lock = this.unitState(unit).laser!;
        if (lock.windup !== undefined) return false;
        lock.windup = 0;
        return true;
    }

    laser(unit: Soldier, target: Enemy, damage: number, rank: SkillRank, dt: number, power: number) {
        const state = this.unitState(unit);
        const data = spec.fighter2;
        if (state.laser?.target !== target) {
            state.laser = { target, elapsed: 0, damage: 0, nextNumber: 0.25 };
            if (rank) this.impact('lockOn', target, 0.3);
        }
        const lock = state.laser;
        if (rank >= 3 && lock.windup === undefined && this.world.time + epsilon >= state.nextLaunch) {
            lock.windup = 0;
        }
        // The cannon has a fixed wind-up, independent of laser damage, attack speed and upgrades.
        if (lock.windup !== undefined) {
            lock.windup += dt;
            if (lock.windup + epsilon < data.windup) return;
            const dealt = this.hurt(unit.kind, target, power * data.cannon);
            this.world.effects.push({ type: 'cannon', x: unit.x, y: unit.y, emitter: unit, source: unit.kind,
                toX: target.x, toY: target.y, time: 0.3, heading: unit.facing });
            this.world.effects.push({ type: 'hit', x: target.x, y: target.y, toX: 0, toY: 0,
                time: 0.22, damage: dealt, source: unit.kind });
            state.firedAt = this.world.time;
            // Like a squadron, a bonus cast during cooldown keeps the original ready time.
            if (state.nextLaunch <= this.world.time + epsilon) state.nextLaunch = this.world.time + data.cooldown;
            state.laser = undefined;
            return;
        }
        const rate = rank >= 2 ? data.overdrive : rank ? data.ramp : 0;
        // Integrate the linear ramp exactly, including a tick straddling the cap.
        const end = lock.elapsed + dt;
        const tail = Math.min(dt, Math.max(0, end - data.seconds));
        const average = Math.min(end, data.seconds) - (dt - tail) ** 2 / (2 * dt);
        const report = end + epsilon >= lock.nextNumber;
        lock.damage += this.hurt(unit.kind, target, damage * (1 + rate * average),
            report || !lock.elapsed);
        lock.elapsed = end;
        this.world.effects.push({ type: 'laser', x: unit.x, y: unit.y, emitter: unit, source: unit.kind,
            toX: target.x, toY: target.y, time: dt, charge: rate * Math.min(end, data.seconds) });
        if (report || !target.hp) {
            this.world.effects.push({ type: 'hit', x: target.x, y: target.y, toX: 0, toY: 0,
                time: 0.22, damage: lock.damage, source: unit.kind });
            lock.damage = 0;
            lock.nextNumber = end + 0.25;
        }
        if (!target.hp) state.laser = undefined;
    }

    // Tactical Command can order an extra launch without delaying the regular one.
    launchSquadron(unit: Soldier, range: number) {
        const state = this.unitState(unit);
        if (state.wings || !this.nearest(unit, range, anyTarget)) return false;
        const data = spec.carrier;
        state.wings = Array.from({ length: data.wings }, (_, i) => ({
            x: unit.x, y: unit.y, age: -i * data.stagger, angle: unit.facing, shots: 0,
        }));
        if (state.nextLaunch <= this.world.time + epsilon) state.nextLaunch = this.world.time + data.cooldown;
        return true;
    }

    // Fill the least occupied target first, then choose by distance to the aircraft.
    private wingTarget(unit: Soldier, range: number, wing: Wing, wings: Wing[]) {
        let best: Enemy | undefined;
        let least = Infinity, closest = Infinity;
        for (const enemy of this.world.enemies) {
            if (!canTarget(anyTarget, enemy) || distance2(unit, enemy) > range * range + epsilon) continue;
            let count = 0;
            for (const other of wings) if (other.target === enemy) count++;
            const distance = distance2(wing, enemy);
            if (count < least || (count === least && distance < closest)) {
                best = enemy;
                least = count;
                closest = distance;
            }
        }
        return best;
    }

    updateSquadron(unit: Soldier, range: number, damage: number, dt: number) {
        const state = this.unitState(unit);
        const data = spec.carrier;
        if (!state.wings && this.world.time + epsilon >= state.nextLaunch) {
            if (!this.launchSquadron(unit, range)) return;
        }
        const wings = state.wings;
        if (!wings) return;
        for (let i = 0; i < wings.length; i++) {
            const wing = wings[i];
            wing.age += dt;
            if (wing.age < 0) {
                wing.x = unit.x;
                wing.y = unit.y;
                continue;
            }
            if (wing.shots < data.shots && (!wing.target || !canTarget(anyTarget, wing.target)
                || distance2(unit, wing.target) > range * range + epsilon)) {
                wing.target = this.wingTarget(unit, range, wing, wings);
                if (!wing.target) {
                    wing.shots = data.shots;
                    wing.age = wing.age <= dt ? wingDockTime : wingLastShot;
                }
            }
            const target = wing.target;
            const phase = i * 2 * Math.PI / data.wings + wing.age * 3;
            const dx = target ? target.x + 39 * Math.cos(phase) - wing.x : unit.x - wing.x;
            const dy = target ? target.y + 31 * Math.sin(phase) - wing.y : unit.y - wing.y;
            const travel = target ? Math.min(1, dt * 600 / Math.max(1, Math.hypot(dx, dy)))
                : Math.min(1, dt / Math.max(dt, wingDockTime - wing.age + dt));
            wing.x += dx * travel;
            wing.y += dy * travel;
            wing.angle = Math.atan2(dy, dx);
            if (!target || wing.age + epsilon < data.approach + wing.shots * data.interval) continue;
            this.line('shot', wing, target, unit.kind, 'air', 'wing', i);
            this.hit(unit.kind, target, damage * data.shot, 'air');
            if (++wing.shots === data.shots) wing.target = undefined;
        }
        if (wings.every(wing => wing.age >= wingDockTime)) state.wings = undefined;
    }

    /** Return the multiplier for this soldier's next firing interval. */
    fire(shot: Shot): number {
        const { shooter, target, weapon, rank, range, damage } = shot;
        switch (shooter.kind) {
            case 'rifle': {
                this.rifleRound(shot, target, damage);
                if (rank >= 3) {
                    const next = this.nearest(shooter, range, weapon, target) ?? (target.hp > 0 ? target : undefined);
                    if (next) this.rifleRound(shot, next, damage * spec.rifle.extraShot, -6);
                }
                break;
            }
            case 'heavy': this.rockets(shot); break;
            case 'tank': this.flak(shot); break;
            case 'tank2': this.siege(shot); break;
            case 'tank3': return this.gatling(shot);
            case 'carrier': {
                const data = spec.carrier;
                const radius = weapon.splash! * (rank ? 1 + data.radiusBonus : 1);
                this.line('shot', shooter, target, shooter.kind, 'air');
                this.hit(shooter.kind, target, damage, 'air', radius);
                this.area(shooter.kind, target, radius, weapon, damage * (rank >= 2 ? data.enhancedSplash : data.splash), target);
                break;
            }
        }
        return 1;
    }
}
