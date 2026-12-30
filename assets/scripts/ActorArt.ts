import { Color } from 'cc';
import { AccessoryArt } from './AccessoryArt';
import { fade, Layer } from './BattleLayer';
import { cannonOffset, circle, flightHeight, weaponPose } from './BattleMotion';
import { Defense, Enemy, Soldier, stationPoint } from './Defense';
import { artSpan, fxKey, gunHeight, gunLength, poseKey, rigSize } from './MotionSheet';
import { skillTuning, wingDockTime } from './UnitSkills';
import { color } from './Visuals';

const shade = color('#0c17277a');
const hit = color('#ffab93');
const ghost = color('#84edffca');
const scarlet = color('#ffa995');
const degrees = 180 / Math.PI;
const turn = Math.PI * 2;
function tintRamp(tint: Color) {
    const steps = Array.from({ length: 33 }, (_, i) => new Color(tint.r, tint.g, tint.b, Math.round(tint.a * i / 32)));
    return (opacity: number) => steps[Math.round(opacity * 32)];
}
const wreckTint = tintRamp(color('#748092'));
const shadowTint = tintRamp(shade);
const mirrorTint = tintRamp(ghost);

// Body and weapon share a texture. Layer pools all of their nodes across waves.
export class ActorArt {
    constructor(private cx: number, private cy: number, private shadows: Layer,
        private ground: Layer, private bodies: Layer, private fx: Layer, private health: Layer) {}

    soldier(model: Defense, unit: Soldier, mirror = false) {
        const { time } = model;
        const { kind, postAngle } = unit;
        const pose = model.motion!.soldier(unit, time);
        const { clip, frame, facing, stride } = pose;
        const weapon = weaponPose(kind, clip, frame, facing);
        const { sign, gun } = weapon;
        const width = rigSize[kind], pixel = width / 100, span = pixel * artSpan;
        const aircraft = !gun;
        const state = kind === 'fighter2' ? model.combat.state(unit) : undefined;
        const windup = (state?.laser?.windup ?? 0) / skillTuning.fighter2.windup;
        const back = cannonOffset(windup, time - (state?.firedAt ?? -Infinity));
        const x = this.cx + unit.x - Math.cos(facing) * back, y = this.cy + unit.y - Math.sin(facing) * back;
        const hover = aircraft ? flightHeight(kind, postAngle, time) : 0;
        const tint = mirror ? ghost : Color.WHITE;
        if (mirror) {
            this.ground.put('projector', x, y + 3, width * 1.35, width, 0, fade(0.72 + 0.16 * Math.sin(time * 8)));
        } else {
            const post = stationPoint(postAngle);
            if (Math.abs(post.x - unit.x) + Math.abs(post.y - unit.y) > 24) {
                this.shadows.put('compass', this.cx + post.x, this.cy + post.y, 12, 7, 0, fade(0.54));
            }
            const track = kind === 'tank' || kind === 'tank2';
            const feet = track ? 0.32 : 0.4;
            this.shadows.put('shadow', x, y + (aircraft ? 20 : width * feet),
                width * (aircraft ? 0.77 : 0.91), width * 0.22, 0, shade);
            if (clip === 'move' && !aircraft) {
                const dust = circle(stride * 2 + postAngle / Math.PI);
                const trail = track ? 0.41 : 0.23;
                this.ground.put(fxKey('dust', dust), x - sign * width * (trail + dust * 0.24),
                    y + width * feet, 20, 14, 0, fade(0.56));
            }
        }

        this.bodies.put(poseKey(kind, clip, frame), x, y + hover, sign * span, span,
            aircraft ? weapon.angle : 0, tint);
        if (gun) {
            this.bodies.put(`gun_${gun}`, x + weapon.x, y + weapon.y,
                sign * gunLength * pixel, gunHeight * pixel, weapon.angle, tint);
        } else {
            const jet = kind !== 'carrier';
            const aim = -weapon.angle / degrees, a = Math.cos(aim), b = Math.sin(aim);
            const length = width * (jet ? clip === 'move' ? 0.63 : 0.39 : 0.28);
            const offset = sign * (width * (jet ? 0.335 : 0.42) + length * 0.43);
            const pulse = circle(time * 3.2 + postAngle / turn);
            for (const wing of [-1, 1]) {
                const spread = jet ? wing * 0.076 * width : (0.057 + wing * 0.045) * width;
                this.fx.put(fxKey('exhaust', pulse), x - a * offset - b * spread, y + hover - b * offset + a * spread,
                    sign * length, jet ? 9 : 7, weapon.angle, fade(mirror ? 0.6 : 0.93));
            }
        }
        if (windup > 0) {
            const mx = x + weapon.muzzleX, my = y + hover + weapon.muzzleY;
            const ring = 44 - 27 * windup, core = 5 + 19 * windup * windup;
            this.fx.put(fxKey('beacon', windup), mx, my, ring, ring, windup * 270);
            this.fx.put(fxKey('rupture', 0.25 * (1 - windup)), mx, my, core, core, windup * 120);
            for (let i = 0; i < 4; i++) {
                const radius = 4 + 22 * (1 - circle(windup * 3 + i / 4));
                const angle = windup * 5 + i * Math.PI / 2;
                this.fx.put('beam', mx + radius * Math.cos(angle), my + radius * Math.sin(angle),
                    9, 3, 180 - angle * degrees);
            }
        }
        if (model.accessories.boosted(unit)) {
            this.fx.put('overclock', x, y - 21 + Math.sin(time * 7) * 2, 18, 18);
        }
        if (kind === 'carrier') {
            this.carrierWings(model, unit, tint);
        } else if (kind === 'tank3' || kind === 'tank') {
            const state = model.combat.state(unit);
            if (state?.heat) {
                const heat = state.heat / skillTuning.tank3.stacks;
                this.fx.put(fxKey('brass', (time * 3 % 1) * 0.45), x + weapon.muzzleX, y + weapon.muzzleY,
                    sign * (10 + heat * 9), 7 + heat * 9, weapon.angle, fade(0.33 + heat * 0.4));
                for (let i = 0; i < state.heat; i++) {
                    this.fx.put('tracer', x + sign * (-14 + i * 3.2), y - 9, 6, 4, 74);
                }
            }
            if (state?.charge) {
                const count = state.charge / skillTuning.tank.chargeTime;
                for (let i = 0; i < count; i++) {
                    const fill = Math.min(1, count - i);
                    this.fx.put('rocket', x - sign * (10 - 6 * i), y - 12 - 4 * fill,
                        13, 6, sign * 71, fade(fill));
                }
            }
        }
    }

    private carrierWings(model: Defense, unit: Soldier, tint: Readonly<Color>, fallTime = 0) {
        const wings = model.combat.state(unit)?.wings;
        if (!wings) return;
        for (const wing of wings) {
            const scale = Math.min(1, wing.age * 7, (wingDockTime - wing.age) * 6);
            if (scale <= 0) continue;
            const tx = this.cx + wing.x, ty = this.cy + wing.y;
            const roll = Math.floor(circle(wing.age * 1.5) * 12);
            const body = poseKey('fighter', 'move', roll);
            const dx = Math.cos(wing.angle), dy = Math.sin(wing.angle);
            if (fallTime > 0) {
                const duration = 0.22 + 0.13 * circle(wing.angle + wing.age);
                const drop = Math.min(1, fallTime / duration);
                const x = tx + dx * drop * 18, y = ty + dy * drop * 8 + drop * drop * 19;
                if (drop < 1) {
                    const angle = -wing.angle * degrees - Math.sign(dx) * 105 * drop;
                    this.bodies.put(body, x, y, 22 * scale, 22 * scale, angle, tint);
                } else {
                    const burst = (fallTime - duration) / 0.22;
                    if (burst < 1) this.fx.put(fxKey('siege', burst), x, y, 28, 28, 0, fade(1 - burst));
                }
                continue;
            }
            this.bodies.put(body, tx, ty, 22 * scale, 22 * scale, -wing.angle * degrees, tint);
            this.fx.put(fxKey('exhaust', circle(wing.age * 4)), tx - dx * 10 * scale,
                ty - dy * 10 * scale, 12 * scale, 6 * scale, -wing.angle * degrees, fade(0.9));
        }
    }

    // The battle clock has stopped. Sample the final pose and animate from it in real time.
    fallingSoldier(model: Defense, unit: Soldier, elapsed: number, mirror = false) {
        if (elapsed >= 1.05) return;
        const { kind, postAngle } = unit;
        const age = elapsed - 0.11 * circle(postAngle * 1.73 + unit.x * 0.037);
        if (age <= 0) return this.soldier(model, unit, mirror);
        const { clip, frame, facing } = model.motion!.soldier(unit, model.time);
        const weapon = weaponPose(kind, clip, frame, facing);
        const { sign, gun } = weapon;
        const width = rigSize[kind], pixel = width / 100, span = pixel * artSpan;
        const body = poseKey(kind, clip, frame);
        const state = kind === 'fighter2' ? model.combat.state(unit) : undefined;
        const back = cannonOffset((state?.laser?.windup ?? 0) / skillTuning.fighter2.windup,
            model.time - (state?.firedAt ?? -Infinity));
        const x = this.cx + unit.x - Math.cos(facing) * back;
        const y = this.cy + unit.y - Math.sin(facing) * back;
        const hover = gun ? 0 : flightHeight(kind, postAngle, model.time);
        if (kind === 'carrier') this.carrierWings(model, unit, mirror ? ghost : Color.WHITE, age);

        if (mirror) {
            const phase = age / 0.4;
            if (phase >= 1) return;
            const tint = mirrorTint(1 - phase);
            const lift = phase * width * 0.36;
            this.ground.put('projector', x, y + 3, width * 1.35, width, 0, fade(0.72 * (1 - phase)));
            this.bodies.put(body, x, y + hover - lift, sign * span, span, gun ? 0 : weapon.angle, tint);
            if (gun) this.bodies.put(`gun_${gun}`, x + weapon.x, y + weapon.y - lift,
                sign * gunLength * pixel, gunHeight * pixel, weapon.angle, tint);
            this.fx.put(fxKey('pulse', phase), x, y + width * (0.35 - phase), span, width * 0.43, 0, fade(1 - phase));
            return;
        }

        const armor = kind === 'tank' || kind === 'tank2' || kind === 'tank3';
        const aircraft = !gun;
        const foot = aircraft ? 20 : width * (armor && kind !== 'tank3' ? 0.32 : 0.4);
        const impact = aircraft ? 0.42 : armor ? 0.15 : 0.37;
        const sinceHit = age - impact;
        const fall = Math.min(1, age / impact);
        const bounce = Math.sin(Math.PI * Math.max(0, Math.min(1, sinceHit / 0.15)));
        const opacity = Math.min(1, (1.05 - elapsed) / 0.35);
        const tint = sinceHit >= 0 ? wreckTint(opacity) : age < 0.075 ? hit : Color.WHITE;
        let dx: number, dy: number, angle: number;
        if (aircraft) {
            dx = sign * width * (kind === 'carrier' ? 0.25 : 0.48) * fall;
            dy = hover * (1 - fall) + foot * fall * fall - 6 * bounce;
            const pitch = kind === 'carrier' ? 21 : 56;
            const settle = Math.max(0, Math.min(1, sinceHit / 0.16));
            angle = weapon.angle * (1 - fall) - sign * pitch * (fall - 0.64 * settle);
        } else if (armor) {
            const collapse = Math.min(1, Math.max(0, sinceHit / 0.26));
            dx = -sign * width * 0.12 * fall;
            dy = width * (kind === 'tank3' ? 0.21 : 0.08) * collapse - 5 * Math.sin(fall * Math.PI);
            angle = sign * (12 * fall + (kind === 'tank3' ? 44 : -7) * collapse);
        } else {
            // Tip backward around the boots, then settle after a short bounce.
            const tilt = Math.PI / 2 * fall * fall;
            dx = -sign * foot * Math.sin(tilt);
            dy = width * 0.19 * (1 - Math.cos(tilt)) - 3 * bounce;
            angle = sign * (tilt * degrees - 9 * bounce);
        }
        this.shadows.put('shadow', x + dx, y + foot, width * (aircraft ? 0.77 : 0.91), width * 0.22, 0, shadowTint(opacity));
        this.bodies.put(body, x + dx, y + dy, sign * span, span, angle, tint);
        if (gun) {
            const toss = Math.min(1, age / (armor ? 0.53 : 0.44));
            const arc = width * (armor ? 1.58 : 0.82) * toss * (1 - toss);
            const landing = weapon.y + (foot - width * 0.06 - weapon.y) * toss;
            const spin = weapon.angle * (1 - toss) - sign * (armor ? 185 : 166) * toss;
            this.bodies.put(`gun_${gun}`, x + weapon.x + sign * width * (armor ? 0.45 : 0.26) * toss, y + landing - arc,
                sign * gunLength * pixel, gunHeight * pixel, spin, tint);
        }
        if (sinceHit < 0 || sinceHit >= 0.48) return;
        const dust = sinceHit / 0.48;
        this.ground.put(fxKey('dust', dust), x + dx, y + foot, width * 1.5, width * 0.8, 0, fade(0.8 * (1 - dust)));
        if (aircraft || armor) {
            const burst = sinceHit / 0.34;
            if (burst < 1) this.fx.put(fxKey('siege', burst), x + dx, y + dy, span * 1.25, span * 1.25,
                postAngle * degrees, fade(1 - burst * burst));
        }
    }

    enemy(model: Defense, enemy: Enemy, gear: AccessoryArt, time = model.time) {
        const control = model.accessories.status(enemy);
        const trapped = (control?.netUntil ?? 0) > time, stunned = (control?.stunUntil ?? 0) > time;
        const { kind, size, clip, frame, facing, rage, impact, shot } = model.motion!.enemy(enemy, time, stunned, trapped);
        const x = this.cx + enemy.x, y = this.cy + enemy.y;
        const width = rigSize[kind] * size, span = width * artSpan / 100;
        const sign = Math.cos(facing) < 0 ? -1 : 1;
        const lift = enemy.airborne && !stunned ? Math.sin(time * 4 + enemy.id) * 1.9 : 0;
        const foot = enemy.airborne ? 16 * size : width * 0.35;
        const h = width * 0.38;
        const hurt = enemy.hit > 0.075 && clip === 'hurt';
        this.shadows.put('shadow', x, y + foot, width * 0.86, width * 0.22, 0, shade);

        if (rage && !stunned) {
            const burn = (time * 2.5) % 1;
            this.ground.put(fxKey('rage', burn), x - Math.cos(facing) * 18,
                y - Math.sin(facing) * 18, width, width * 0.8, -facing * degrees, fade(0.48));
        }
        this.bodies.put(poseKey(kind, clip, frame), x, y + lift, sign * span, span,
            0, hurt ? hit : rage ? scarlet : Color.WHITE);
        if (shot && impact >= 0) {
            const reach = Math.min(Math.hypot(shot.x - enemy.x, shot.y - enemy.y) * 0.66, width * 0.62);
            const angle = -facing * degrees;
            const smash = kind === 'bulwark' || kind === 'brute';
            const slash = kind === 'reaper' || kind === 'runner';
            const acid = kind === 'flyer' || kind === 'brood';
            const fx = acid ? 'venom' : smash ? 'crush' : slash ? 'cleave' : 'bite';
            const distance = acid ? reach * Math.min(1, impact * 1.6) : reach;
            const diameter = width * (acid ? 0.53 : smash ? 1.12 : 0.95);
            this.fx.put(fxKey(fx, impact), x + Math.cos(facing) * distance,
                y + Math.sin(facing) * distance, diameter, diameter, angle, fade(1 - impact * impact));
        }
        if (model.lost) return;
        if (enemy.boss) {
            const guarded = kind === 'bulwark' && enemy.hp > enemy.maxHp / 2;
            if (guarded && enemy.hit > 0) {
                this.fx.put(fxKey('shock', 1 - enemy.hit / 0.14), x, y, width * 1.1, width, 0, fade(0.75));
            }
            if (guarded || rage || kind === 'brood') {
                this.health.put(guarded ? 'carapace' : rage ? 'frenzy' : 'hatch', x - 29, y - h, 17, 17);
            }
        } else if (enemy.hp < enemy.maxHp && enemy.hp > 0) {
            const remaining = Math.max(1, 20 * enemy.hp / enemy.maxHp);
            this.health.put('track', x, y - h - 6, 23, 5);
            this.health.put('danger', x - 10 + remaining / 2, y - h - 6, remaining, 2.4);
        }
        const status = model.combat.status(enemy);
        if (trapped) gear.net(enemy.x, enemy.y + lift, enemy.boss ? 2.2 : size, time);
        if (stunned) this.health.put('stunStars', x, y - h - 14, 26, 24, Math.sin(time * 9) * 12);
        if (status?.slow && status.slow.until > time) {
            this.health.put('slowFX', x - 15, y - h - 6, 9, 9);
        }
        if (status?.exposedUntil && status.exposedUntil > time) {
            this.health.put('skill_elite_50', x + 15, y - h - 6, 10, 11);
        }
    }
}
