import { fade, Layer } from './BattleLayer';
import { bodyScale, cannonOffset, flightHeight, weaponPose } from './BattleMotion';
import { Defense, Effect, flameHalfAngle, SoldierKind } from './Defense';
import { artSpan, clipFrames, creature, fxKey, poseKey, rigSize } from './MotionSheet';
import { skillTuning } from './UnitSkills';

const degrees = 180 / Math.PI;
const clamp = (x: number) => Math.min(1, Math.max(0, x));

// Only the artwork is delayed. Damage remains hitscan. A projectile and its
// impact share one arrival time, including secondary launch tubes in a volley.
function flightTime(kind: SoldierKind | undefined) {
    if (kind === 'heavy' || kind === 'tank') return 6 / 60;
    if (kind === 'tank2' || kind === 'tank3') return 5 / 60;
    return 3 / 60;
}

// Effects are sampled on simulation time. They never schedule callbacks or
// perform damage, and all positions are in the same space as the battlefield.
export class SkillArt {
    constructor(private cx: number, private cy: number, private ground: Layer, private fx: Layer) {}

    draw(effect: Effect, model: Defense) {
        const { type, time: left, source } = effect;
        const x = this.cx + effect.x, y = this.cy + effect.y, now = model.time;
        const rank = source ? model.unitSkillRank(source) : 0;
        const diameter = (effect.radius ?? 0) * 2;
        switch (type) {
            case 'strike':
                // Contact timing is rendered by the attacker, including hits on barricades.
                return;
            case 'burst': {
                const target = effect.fallen;
                if (!target) return;
                const t = clamp(1 - left / 0.32);
                const kind = creature(target);
                const width = rigSize[kind] * bodyScale(target);
                const span = width * artSpan / 100;
                const index = Math.min(clipFrames.fall - 1, Math.floor(t * clipFrames.fall));
                this.ground.put(poseKey(kind, 'fall', index), x, y, target.x > 0 ? -span : span,
                    span, 0, fade(1 - t * t));
                const size = kind === 'brood' ? 78 : width * 1.27;
                this.fx.put(fxKey(kind === 'brood' ? 'hatch' : 'dissolve', t), x, y, size, size, 0, fade(1 - t));
                return;
            }
            case 'shellBreak': case 'frenzy': {
                const t = 1 - left / 0.42;
                const span = 82 + t * 40;
                this.fx.put(fxKey(type === 'shellBreak' ? 'shell' : 'rage', t), x, y, span, span, 0, fade(1 - t * t));
                return;
            }
            case 'melt': {
                const t = 1 - left / 0.24;
                this.fx.put(fxKey('fracture', t), x, y, 36, 36, 0, fade(1 - t * t));
                return;
            }
            case 'laser': case 'cannon': {
                const unit = effect.emitter!;
                const shot = type === 'cannon';
                const aim = effect.heading ?? unit.facing;
                const gun = weaponPose('fighter2', 'attack', 0, aim);
                const back = shot ? 6 : cannonOffset(0, now - (model.combat.state(unit)?.firedAt ?? -Infinity));
                const ax = x + gun.muzzleX - Math.cos(aim) * back;
                const ay = y + gun.muzzleY - Math.sin(aim) * back + flightHeight('fighter2', unit.postAngle, shot ? now + left - 0.3 : now);
                const bx = this.cx + effect.toX, by = this.cy + effect.toY;
                const bearing = -Math.atan2(by - ay, bx - ax) * degrees;
                const distance = Math.max(1, Math.hypot(bx - ax, by - ay));
                const cycle = (now * 3.5 + unit.postAngle) % 1;
                const strength = effect.charge ?? 0;
                const width = shot ? 44 * left / 0.3 : 8 + 4 * strength;
                const alpha = shot ? fade(left * 6) : fade(0.95);
                this.fx.put(fxKey('rail', cycle), (ax + bx) / 2, (ay + by) / 2, distance, width, bearing, alpha);
                this.fx.put(fxKey('plasma', cycle), ax, ay, width * 1.8, width * 1.4, bearing, alpha);
                if (shot) {
                    const t = 1 - left / 0.3;
                    this.fx.put(fxKey('finish', t), bx, by, 74, 74, 0, alpha);
                    this.fx.put(fxKey('rupture', t), bx, by, 64, 64, bearing, alpha);
                } else {
                    const size = 13 + strength * 6;
                    this.fx.put(fxKey('rupture', cycle), bx, by, size, size, bearing);
                }
                return;
            }
            case 'warning': {
                const t = 1 - left / skillTuning.tank2.delay;
                const width = diameter * (1 - 0.38 * t);
                this.ground.put('warningFX', x, y, width, width, -t * 85, fade(0.37 + t * 0.36));
                return;
            }
            case 'aftershock': {
                const t = 1 - left / 0.32;
                this.ground.put(fxKey('echo', t), x, y, diameter, diameter,
                    0, fade(0.92 * (1 - t * t)));
                return;
            }
            case 'lockOn': {
                const t = 1 - left / 0.3;
                const d = 57 - t * 15;
                this.fx.put(fxKey('scope', t), x, y, d, d, 0, fade(1 - t * t));
                return;
            }
            case 'hit': {
                if (source === 'fighter2') return;
                const delay = flightTime(source);
                if (0.22 - left < delay - 1e-8) return;
                const k = clamp(1 - left / (0.22 - delay));
                const alpha = fade(1 - k * k);
                if (diameter && source === 'tank') {
                    this.fx.put(fxKey('flak', k), x, y, diameter * 0.59, diameter * 0.59, 0, alpha);
                    if (rank >= 2) this.ground.put(fxKey('pulse', k), x, y, diameter, diameter, 0, alpha);
                } else if (diameter && source === 'heavy') {
                    this.ground.put(fxKey('cluster', k), x, y, diameter, diameter, 0, alpha);
                    this.fx.put(fxKey('siege', k), x, y, 33, 33, 0, alpha);
                } else if (diameter && source === 'tank2') {
                    this.ground.put(fxKey('siege', k), x, y, diameter, diameter, 0, fade(0.82 * (1 - k * k)));
                    if (rank >= 2) this.fx.put(fxKey('shock', k), x, y, diameter, diameter, 0, fade(0.72 * (1 - k)));
                } else if (diameter && source === 'carrier') {
                    if (rank >= 2) this.fx.put(fxKey('shock', k), x, y, diameter * 0.78, diameter * 0.78, 0, alpha);
                    this.ground.put(fxKey('pulse', k), x, y, diameter, diameter, 0, alpha);
                } else {
                    const icon = source === 'heavy' ? 'siege'
                        : source === 'carrier' ? 'wingShot' : effect.style === 'air' || (source === 'rifle' && rank >= 2) ? 'plasma' : 'brass';
                    const radius = source === 'heavy' ? 38 : 19;
                    this.fx.put(fxKey(icon, k), x, y, radius, radius, 130, alpha);
                }
                return;
            }
        }
        const dx = effect.toX - effect.x, dy = effect.toY - effect.y;
        const range = Math.hypot(dx, dy);
        if (range < 0.01) return;
        const dir = Math.atan2(dy, dx), angle = -dir * degrees;
        const ux = dx / range, uy = dy / range;
        const elapsed = 0.18 - left;
        const delay = type === 'pierce' ? flightTime(source) : 0;
        if (elapsed < delay - 1e-8) return;
        const t = clamp(1 - left / (0.18 - delay));
        if (type === 'pierce') {
            const w = rank >= 2 ? 6 : 4;
            const key = rank >= 2 ? 'beam' : 'tracer';
            this.fx.put(key, x + dx / 2, y + dy / 2, range, w, angle, fade(1 - t * t));
            this.fx.put(fxKey(rank >= 2 ? 'plasma' : 'brass', t), x, y, 24, 24, angle, fade(1 - t));
            return;
        }
        if (!source) return;
        if (type === 'flame') {
            const frame = effect.emitter ? model.motion!.soldier(effect.emitter, now).frame : 0;
            const gun = weaponPose(source, 'attack', frame, dir);
            const startX = x + gun.muzzleX, startY = y + gun.muzzleY;
            const width = Math.hypot(this.cx + effect.toX - startX, this.cy + effect.toY - startY);
            const spread = range * 2 * Math.sin(effect.halfAngle ?? flameHalfAngle);
            const cycle = (now * 2.45 + Math.abs(x * 0.019)) % 1;
            const midX = (startX + this.cx + effect.toX) / 2, midY = (startY + this.cy + effect.toY) / 2;
            const aim = -Math.atan2(this.cy + effect.toY - startY, this.cx + effect.toX - startX) * degrees;
            this.ground.put(fxKey('cone', cycle), midX, midY, width, spread, aim, fade(0.7));
            this.fx.put(fxKey('brass', cycle * 0.6), startX, startY, 23, 18, angle);
            if (rank >= 2) this.ground.put(fxKey('heatwave', cycle), midX, midY, width, spread, aim, fade(0.56));
            return;
        }

        const { variant, lane = 0 } = effect;
        const muzzle = weaponPose(source, 'attack', 0, effect.heading ?? dir);
        const volley = variant === 'salvo', wing = variant === 'wing';
        // The two shoulder pods fire from their own hardpoints. Extra rounds
        // curve out of a launch tube and converge on their assigned targets.
        const ox = wing ? 0 : volley ? muzzle.sign * (lane < 0 ? -14 : 6) : muzzle.muzzleX;
        const hover = effect.emitter ? flightHeight(source, effect.emitter.postAngle, now + left - 0.18) : 0;
        const oy = wing ? 0 : volley ? -14 : muzzle.muzzleY + hover;
        const offset = variant === 'twin' ? -3 : 0;
        const ax = x + ox - uy * offset, ay = y + oy + ux * offset;
        const vx = x + dx - ax, vy = y + dy - ay;
        const d = Math.hypot(vx, vy), bearing = -Math.atan2(vy, vx) * degrees;
        if (d < 0.01) return;
        const flight = flightTime(source);
        const wait = lane && !wing ? 0.012 : 0;
        const s = flight ? clamp((elapsed - wait) / (flight - wait)) : t;
        const arc = wing ? 0 : lane * 1.52 * Math.sin(s * Math.PI);
        const bx = ax + vx * s - uy * arc, by = ay + vy * s + ux * arc;
        const alpha = fade(flight ? 1 - (elapsed - flight) * 30 : (1 - t) * 4);
        const hot = source === 'heavy' || source === 'tank2' || source === 'tank3';
        if (t < 0.62 && variant !== 'focus' && variant !== 'reserve') {
            const key = wing ? 'wingShot' : hot || (source === 'rifle' && rank < 2) ? 'brass' : 'plasma';
            const flash = wing ? 10 : source === 'tank2' ? 29 : volley ? 13 : 18;
            this.fx.put(fxKey(key, t * 1.6), ax, ay, flash, flash, bearing);
        }
        if (!alpha.a) return;
        if (source === 'heavy' || source === 'tank' || volley) {
            const slope = lane * Math.cos(s * Math.PI) * 4.8;
            const tangent = -Math.atan2(vy + ux * slope, vx - uy * slope) * degrees;
            const len = Math.min(d * 0.8, volley ? 22 : 31);
            const tip = len * 0.45 * s;
            this.fx.put(fxKey('missile', s), bx - tip * Math.cos(tangent / degrees),
                by + tip * Math.sin(tangent / degrees), len, volley ? 16 : 22, tangent, alpha);
        } else {
            const plasma = source === 'carrier' || (source === 'rifle' && rank >= 2);
            const w = Math.min(d * 0.85, wing ? 18 : plasma ? 43 : 31);
            const height = wing ? 5 : source === 'tank2' || source === 'carrier' ? 11 : plasma ? 7 : 5;
            this.fx.put(plasma ? 'beam' : 'tracer', bx, by, w, height, bearing, alpha);
        }
    }
}
