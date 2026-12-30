import type { Enemy, Soldier, SoldierKind } from './Defense';
import { bodyMotion, clipFrames, creature, Creature, CrewClip, grip, gunLength, mountPoint, rigSize, travelCycle } from './MotionSheet';
import { openingWaves } from './Waves';

type Footwork = { distance: number; at: number };
type Fire = { at: number; facing: number; start: number; speed: number };
type Contact = { x: number; y: number; elapsed: number; at: number; wave: number; struck: boolean };
export type CrewPose = {
    clip: CrewClip; frame: number; facing: number; stride: number;
};
const radians = Math.PI / 180;
const fireTime: Record<SoldierKind, number> = {
    rifle: 0.245, heavy: 0.39, elite: 0.28, tank: 0.32,
    tank2: 0.42, tank3: 0.235, fighter2: 0.34, carrier: 0.44,
};
const clawTime: Record<Creature, number> = {
    crawler: 0.61, runner: 0.42, larva: 0.46, brute: 0.79, flyer: 0.62,
    bulwark: 1.05, reaper: 0.72, brood: 0.95,
};
export const circle = (v: number) => v - Math.floor(v);
const loop = (t: number, n: number) => Math.floor(circle(t) * n);
export const bodyScale = (enemy: Enemy) => enemy.enlarged && !enemy.boss ? 1.5 : 1;

// Interpolate the offset in screen space so the base stays in view even after a long pan.
export function baseCameraView(zoom: number, focusX: number, focusY: number, progress: number) {
    const t = Math.max(0, Math.min(1, progress));
    const ease = t * t * (3 - 2 * t);
    const scale = zoom + (2.1 - zoom) * ease;
    const pan = zoom * (1 - ease) / scale;
    return { zoom: scale, x: focusX * pan, y: focusY * pan - 5 * ease };
}

// Both the sprite and the beam use the same visual offset. Combat positions stay fixed.
export function cannonOffset(progress: number, sinceShot: number) {
    if (progress > 0) return 6 * progress * progress * (3 - 2 * progress);
    if (sinceShot >= 0.3) return 0;
    return sinceShot < 0.05 ? 6 + 140 * sinceShot : 13 * ((0.3 - sinceShot) / 0.25) ** 2;
}

export function flightHeight(kind: SoldierKind, angle: number, time: number) {
    return Math.sin(time * (kind === 'carrier' ? 2.3 : 3.4) + angle) * 2;
}

// A battle owns the tracks, not its camera. These weak keys never enter a save,
// and headless simulations do not need to install the animation observer.
export class BattleMotion {
    private readonly walking = new WeakMap<Soldier | Enemy, Footwork>();
    private readonly firing = new WeakMap<Soldier, Fire>();
    private readonly biting = new WeakMap<Enemy, Contact>();
    private readonly wounded = new WeakMap<Enemy, number>();

    // Continue the same stride and swing on a detached actor during the final camera move.
    copyEnemy(enemy: Enemy) {
        const copy = { ...enemy };
        const walk = this.walking.get(enemy);
        if (walk) this.walking.set(copy, { ...walk });
        const contact = this.biting.get(enemy);
        if (contact) this.biting.set(copy, { ...contact });
        return copy;
    }

    travel(actor: Soldier | Enemy, distance: number, now: number) {
        if (distance <= 0) return;
        const step = this.walking.get(actor);
        if (!step) this.walking.set(actor, { distance, at: now });
        else {
            step.distance += distance;
            step.at = now;
        }
    }

    fire(unit: Soldier, now: number, speed: number) {
        const previous = this.firing.get(unit);
        const stream = (unit.kind === 'elite' || unit.kind === 'fighter2') && previous && now - previous.at < 0.06;
        if (!previous) this.firing.set(unit, { at: now, facing: unit.facing, start: now, speed });
        else {
            if (!stream) previous.start = now;
            previous.at = now;
            previous.facing = unit.facing;
            previous.speed = speed;
        }
    }

    contact(enemy: Enemy, wave: number, now: number, dt: number, x = 0, y = 0) {
        const last = this.biting.get(enemy);
        // contactDamage has just advanced the clock. A wrap is an actual hit,
        // even when an earlier stun interrupted this attack's wind-up.
        const struck = enemy.attackElapsed !== undefined && enemy.attackElapsed < dt - 1e-9;
        if (!last || last.x !== x || last.y !== y || now - last.at > dt + 0.001) {
            this.biting.set(enemy, { x, y, at: now, elapsed: dt, wave, struck });
        } else {
            last.elapsed += dt;
            last.at = now;
            last.struck ||= struck;
        }
    }

    hurt(enemy: Enemy, now: number) {
        // Continuous flames should not hold an enemy in the first stagger frame.
        if (now - (this.wounded.get(enemy) ?? -Infinity) > 0.42) this.wounded.set(enemy, now);
    }

    soldier(unit: Soldier, now: number): CrewPose {
        const { kind, postAngle } = unit;
        const walk = this.walking.get(unit), shot = this.firing.get(unit);
        const stride = (walk?.distance ?? 0) / (rigSize[kind] * travelCycle[kind]);
        const moving = walk && now - walk.at < 0.025;
        const offset = postAngle / (Math.PI * 2);
        if (shot && (!moving || walk.at <= shot.at)) {
            const phase = (now - shot.at) * Math.max(1, Math.min(2, shot.speed)) / fireTime[kind];
            if (phase < 1) {
                const frame = Math.floor(phase * clipFrames.attack);
                // Recover from the last spray pose, without restarting the recoil.
                const stream = kind === 'elite' || kind === 'fighter2' ? loop((shot.at - shot.start) / 0.32, clipFrames.attack) : 0;
                return { clip: 'attack', frame: Math.max(stream, frame), facing: shot.facing, stride };
            }
        }
        if (moving) return { clip: 'move', frame: loop(stride + offset, clipFrames.move), facing: unit.facing, stride };
        return { clip: 'idle', frame: loop(now / 1.76 + offset, clipFrames.idle), facing: unit.facing, stride };
    }

    enemy(enemy: Enemy, now: number, stunned: boolean, caught: boolean) {
        const kind = creature(enemy), size = bodyScale(enemy);
        const walk = this.walking.get(enemy);
        const stride = (walk?.distance ?? 0) / (rigSize[kind] * size * travelCycle[kind]);
        const contact = this.biting.get(enemy);
        const shot = contact && now - contact.at < 0.001 && !stunned ? contact : undefined;
        const facing = Math.atan2((shot?.y ?? 0) - enemy.y, (shot?.x ?? 0) - enemy.x);
        const rage = kind === 'reaper' && enemy.hp <= enemy.maxHp * 0.5;
        const delay = now - (this.wounded.get(enemy) ?? -Infinity);
        let clip: 'idle' | 'move' | 'attack' | 'hurt' = 'idle';
        let frame = stunned ? 0 : loop(now / 1.48 + enemy.id * 0.371, clipFrames.idle);
        let impact = -1;
        if (shot) {
            const opening = shot.wave > 0 && shot.wave <= openingWaves.through;
            // The opening rounds hit once a second. Later rounds deal continuous
            // contact damage, shown with a species-specific wind-up and follow-through.
            const period = opening ? openingWaves.attackInterval : clawTime[kind] * (rage ? 0.64 : 1);
            const elapsed = opening ? enemy.attackElapsed ?? 0 : shot.elapsed;
            const windup = opening ? 0.23 : period * 0.375;
            const age = opening ? elapsed : circle(elapsed / period - 0.375) * period;
            const hit = opening ? shot.struck : elapsed >= windup;
            if (hit && age < 0.19) impact = age / 0.19;
            if (!opening || age >= period - windup || (hit && age < 0.34)) {
                clip = 'attack';
                frame = age >= period - windup && age > 0.001
                    ? Math.floor((age - period + windup) * 3 / windup)
                    : 3 + Math.floor(age * 5 / (opening ? 0.34 : period - windup));
                frame = Math.min(7, Math.max(0, frame));
            }
        } else if (!stunned && !caught && walk && now - walk.at < 0.025) {
            clip = 'move';
            frame = loop(stride + enemy.id * 0.377, clipFrames.move);
        }
        if (delay < 0.14 && clip !== 'attack' && !stunned) {
            clip = 'hurt';
            frame = Math.floor(delay / 0.14 * clipFrames.hurt);
        }
        return { kind, clip, frame, facing, size, impact, rage, shot };
    }
}

// The pivot stays on the hand or turret. Mirroring is in local space, before
// rotation. Aim is clamped only for the shoulder; the shot ends at the real hit.
export function weaponPose(kind: SoldierKind, clip: CrewClip, frame: number, facing: number) {
    const sign = Math.cos(facing) < 0 ? -1 : 1;
    const scale = rigSize[kind] / 100;
    const pitch = Math.atan2(Math.sin(facing), Math.abs(Math.cos(facing)));
    if (kind === 'fighter2' || kind === 'carrier') {
        const aim = kind === 'carrier' ? pitch * 0.12 : pitch * (clip === 'idle' ? 0.18 : 0.89);
        const nose = (kind === 'carrier' ? 30 : 45) * scale;
        return { sign, angle: -sign * aim / radians, x: 0, y: 0, muzzleX: sign * nose * Math.cos(aim),
            muzzleY: nose * Math.sin(aim), gun: undefined };
    }
    const [mx, my, reach] = mountPoint[kind];
    const { dx, dy, step, kick, breath } = bodyMotion(kind, clip, frame);
    const tilt = clip === 'idle' ? (breath * 3 - 3) * radians
        : clip === 'move' ? (step * 6 - 4) * radians : -kick * 6 * radians;
    const aim = tilt + pitch * (clip === 'attack' ? 0.75 : clip === 'move' ? 0.38 : 0.11);
    const x = sign * (mx - 50 + dx) * scale, y = (my - 50 + dy) * scale;
    const vx = sign * Math.cos(aim) * scale, vy = Math.sin(aim) * scale;
    const center = gunLength / 2 - grip - kick * 2;
    return { sign, angle: -sign * aim / radians, x: x + vx * center, y: y + vy * center,
        muzzleX: x + vx * (reach - kick * 2), muzzleY: y + vy * (reach - kick * 2), gun: kind };
}
