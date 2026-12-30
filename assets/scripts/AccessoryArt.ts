import { Node } from 'cc';
import { AccessoryCue, AccessoryKey, accessoryLimit, accessorySpecs, BattleAccessories } from './Accessories';
import { fade, Layer } from './BattleLayer';
import { ArtKey, nodeAt, Visuals } from './Visuals';

const orbitRadius = 105;
const socketAngle = 2 * Math.PI / accessoryLimit;
const orbitSpeed = 0.6;
const sentinelSize = 19;
const castFlash = ['cast0', 'cast1', 'cast2', 'cast3'] as const;
const discharge = ['emp0', 'emp1', 'emp2', 'emp3'] as const;
const shatter = ['shatter0', 'shatter1', 'shatter2', 'shatter3'] as const;
type Field = BattleAccessories['fields'][number];

// All sprites are anchored to the base. Only the simulation clock drives skill animation.
export class AccessoryArt {
    private ground: Layer;
    private fx: Layer;
    private sentinels = new Map<AccessoryKey, Node>();

    constructor(private ui: Visuals, ground: Node, private overlay: Node) {
        this.ground = new Layer(ground, ui);
        this.fx = new Layer(nodeAt(overlay, '技能释放', 0, 0, 0, 0), ui);
    }

    draw(gear: BattleAccessories, time: number) {
        this.drawSentinels(gear, time);
        for (const field of gear.fields) this.drawField(field, time);
        if (gear.shield > 0) {
            const cast = gear.cues.find(cue => cue.kind === 'shield');
            const pulse = cast ? Math.max(0, 1 - (time - cast.time) / 0.55) : 0;
            this.fx.put('shieldDome', 0, -4, 144, 124, 0, fade(0.52 + 0.05 * Math.sin(time * 4) + pulse * 0.25));
        }
        for (const cue of gear.cues) this.drawCue(cue, time - cue.time);
    }

    drawSentinels(gear: BattleAccessories, time: number, defeatTime = 0) {
        for (const [key, node] of this.sentinels) {
            if (gear.slots.some(slot => slot.key === key)) continue;
            node.destroy();
            this.sentinels.delete(key);
        }
        gear.slots.forEach(slot => {
            let node = this.sentinels.get(slot.key);
            if (!node) {
                node = this.ui.icon(this.overlay, `mini_${slot.key}`, 0, 0, sentinelSize).node;
                node.name = '环绕哨兵 · ' + accessorySpecs[slot.key].name;
                this.sentinels.set(slot.key, node);
            }
            const angle = Math.PI / 3 + slot.socket * socketAngle + time * orbitSpeed;
            const x = Math.cos(angle) * orbitRadius, y = Math.sin(angle) * orbitRadius;
            if (defeatTime > 0) {
                const fall = Math.min(1, defeatTime / 0.42);
                node.active = fall < 1;
                node.setPosition(x, y - fall * fall * 17);
                node.angle = -Math.sin(angle) * 8 + fall * 105;
                node.setScale(1 - fall * fall, 1 - fall * fall, 1);
                this.sequence(shatter, x, -y + 15, 35, (defeatTime - 0.24) / 0.38);
                return;
            }
            node.setPosition(x, y);
            node.angle = -Math.sin(angle) * 8;
            const flash = Math.max(0, (slot.flashUntil - time) * 2);
            const scale = 1 + 0.15 * Math.sin(flash * Math.PI);
            node.setScale(scale, scale, 1);
            if (flash) this.sequence(castFlash, x, -y, sentinelSize * 2, 1 - flash);
        });
    }

    net(x: number, y: number, size: number, time: number) {
        const span = 38 * size;
        this.fx.put('captureNet', x, y, span, span, 0, fade(0.84 + 0.1 * Math.sin(time * 8)));
    }

    finish() {
        this.ground.finish();
        this.fx.finish();
    }

    private drawField(field: Field, time: number) {
        const { kind, x, y, radius } = field;
        const age = time - field.start;
        const appear = 1 - Math.pow(1 - Math.min(1, age / 0.26), 3);
        const alpha = Math.min(1, (field.until - time) * 3);
        const span = radius * 2 * (0.6 + 0.4 * appear);
        switch (kind) {
            case 'mine': {
                const size = span * 0.72;
                this.ground.put('armedMine', x, y, size, size, 0, fade(alpha));
                const blink = Math.pow(Math.max(0, Math.sin(time * 6)), 4);
                if (blink > 0) this.ground.put('ignition', x, y - 8, 16, 16, 0, fade(blink * alpha));
                break;
            }
            case 'barrier': {
                const height = y - (1 - appear) * 22;
                this.ground.put('barricade', x, height, 54, 54, 0, fade(alpha));
                const hp = Math.max(0, Math.min(1, field.hp / field.maxHp));
                this.ground.put('track', x, height + 23, 44, 6, 0, fade(alpha));
                this.ground.put('healthFill', x - 20 * (1 - hp), height + 23, 40 * hp, 3.5, 0, fade(alpha));
                break;
            }
            case 'slow':
                this.ground.put('frostField', x, y, span, span, age * 12, fade(alpha * 0.7));
                break;
            case 'gravity':
                this.ground.put('vortex', x, y, span * 1.08, span * 1.08, -age * 104, fade(alpha * 0.84));
                break;
        }
    }

    // Projectiles are cosmetic. A successful cast has already applied its status in the simulation.
    private drawCue(cue: AccessoryCue, age: number) {
        const { kind, source, x, y } = cue;
        const origin = source && this.sentinels.get(source)?.position;
        if (origin && age < 0.22 && (kind === 'mine' || kind === 'barrier' || kind === 'net' || kind === 'boost')) {
            const t = age / 0.22;
            const dx = x - origin.x, dy = y + origin.y;
            const flare = kind === 'net' ? 'netBurst' : kind === 'boost' ? 'overclock' : 'comet';
            this.fx.put(flare, origin.x + dx * t, -origin.y + dy * t,
                22, 22, -Math.atan2(dy, dx) * 180 / Math.PI, fade(1 - t * 0.45));
        }
        switch (kind) {
            case 'mine': case 'barrier':
                this.burst('ignition', x, y, 46, age - 0.18, 0.25);
                break;
            case 'slow':
                this.rise('iceShards', x, y + 6, 45, age);
                break;
            case 'gravity':
                this.burst('ignition', x, y, 38, age, 0.4);
                break;
            case 'detonate':
                this.sequence(discharge, x, y, 116, age / 0.55);
                break;
            case 'net':
                this.burst('netBurst', x, y, 52, age - 0.12, 0.35);
                break;
            case 'absorb': {
                const angle = Math.atan2(y, x);
                this.burst('shieldHit', Math.cos(angle) * 52, Math.sin(angle) * 35 - 9, 30, age, 0.2, 0.25);
                break;
            }
            case 'break':
                this.sequence(shatter, 0, -9, 126, age / 0.58);
                break;
            case 'supply': case 'heal':
                if ((cue.amount ?? 0) > 0) {
                    if (kind === 'supply') this.rise('oreBurst', -34, -21, 43, age);
                    else this.rise('healBurst', 19, -9, 58, age);
                }
                break;
            case 'boost':
                this.rise('overclock', x, y - 9, 28, age - 0.12);
                break;
            case 'mirror':
                this.rise('hologram', x, y, 36, age);
                break;
            case 'ultimate':
                this.rise('commandStar', x, y - 15, 46, age);
                break;
            case 'chance':
                if (age < 0.48) this.fx.put('dice', 0, -56, 37, 37, (0.36 - age) * 270, fade((0.48 - age) * 7));
                this.rise(cue.positive ? 'buff' : 'debuff', 0, -48, 35, age - 0.38);
                break;
            case 'research':
                this.rise('discovery', 46, -28, 40, age);
                break;
            case 'haste':
                if (origin) this.rise('hourglass', origin.x, -origin.y - 14, 29, age);
                for (const [key, sentinel] of this.sentinels) {
                    if (source && key === 'haste') continue;
                    const pos = sentinel.position;
                    this.burst('buff', pos.x, -pos.y - 14, 21, age - 0.1, 0.52);
                }
                break;
            case 'copy':
                if (origin && cue.copied) {
                    this.rise('replicate', origin.x - 6, -origin.y - 14, 31, age);
                    this.rise(`mini_${cue.copied}`, origin.x + 6, -origin.y - 14, sentinelSize, age - 0.12);
                }
                break;
        }
    }

    private sequence(frames: readonly ArtKey[], x: number, y: number, size: number, progress: number) {
        if (progress < 0 || progress >= 1) return;
        const frame = frames[Math.floor(progress * frames.length)];
        const span = size * (0.65 + progress * 0.45);
        this.fx.put(frame, x, y, span, span, 0, fade(Math.min(0.9, (1 - progress) * 3)));
    }

    private burst(key: ArtKey, x: number, y: number, size: number, age: number, duration: number, growth = 0.8) {
        if (age < 0 || age >= duration) return;
        const remaining = 1 - age / duration;
        const span = size * (1 - growth * remaining * remaining);
        this.fx.put(key, x, y, span, span, 0, fade(Math.min(0.88, remaining * 1.65)));
    }

    private rise(key: ArtKey, x: number, y: number, size: number, age: number) {
        if (age < 0 || age >= 0.8) return;
        const span = size * Math.min(1, 0.65 + age * 2.5);
        this.fx.put(key, x, y - age * 39, span, span, 0, fade((0.8 - age) * 3));
    }
}
