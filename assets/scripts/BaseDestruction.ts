import { Color } from 'cc';
import { fade, Layer } from './BattleLayer';
import { fxKey } from './MotionSheet';
import { unitFrames } from './SpriteSheet';
import { color } from './Visuals';

const clamp = (v: number) => Math.max(0, Math.min(1, v));
const smoke = Array.from({ length: 33 }, (_, i) => new Color(57 + i, 52 + i, 62 + i, (32 - i) * 6));
const steel = color('#b3babf');
const char = color('#494a59');
const ember = color('#ff6d32');
const ash = color('#181c2fcf');
const damage = color('#ff9681');

// Sparks jump between the antenna, the fuel annex and the reactor as the camera closes in.
const breaches = [
    [-1.75, -23, -13, 27], [-1.28, 27, 3, 33], [-0.87, -34, 7, 39],
    [-0.55, 13, -14, 38], [-0.31, -6, 2, 46], [-0.15, 6, -16, 52],
];

function burningBase(cx: number, cy: number, t: number, units: Layer, effects: Layer) {
    const [, , w, h, size] = unitFrames.base;
    const warning = Math.sin(t * 10) > 0 || t > -0.22;
    units.put('base', cx, cy - 8, size, size * h / w, 0, warning ? damage : undefined);
    for (const [start, dx, dy, span] of breaches) {
        const age = t - start;
        if (age < 0) continue;
        const x = cx + dx, y = cy + dy;
        if (age < 0.29) {
            const phase = age / 0.29;
            effects.put(fxKey('fracture', phase), x, y, span, span, dx * 3, fade(1 - phase * phase));
            effects.put(fxKey('brass', phase), x, y, span, span, 80 - dx, fade(1 - phase));
        }
        const flicker = Math.sin(31 * age + dx) * 2;
        const height = clamp(age * 9) * (span * 0.54 + flicker);
        effects.put('igniteFX', x, y - height * 0.38, height * 0.74, height, flicker * 4);
    }
}

function wreck(cx: number, cy: number, t: number, ground: Layer) {
    ground.put('shadow', cx, cy + 18, 102, 43, 0, ash);
    ground.put('splat', cx, cy + 17, 104, 56, 14, char);
    // The mast and the buckled walls settle on the landing pad, behind the smoke.
    ground.put('shade', cx - 24, cy + 2, 3, 36, 33, steel);
    ground.put('shade', cx + 18, cy + 7, 26, 9, 37, steel);
    ground.put('barricade', cx - 19, cy + 13, 39, 26, -14, char);
    ground.put('barricade', cx + 17, cy + 16, 49, 22, 9, char);
    for (let i = 0; i < 9; i++) {
        const x = cx + (i - 4) * 9, y = cy + 17 + Math.sin(i * 4) * 6;
        const width = 13 + (i * 7) % 11;
        ground.put('ore', x, y, width, width * 0.81, 67 * i, i % 2 ? ash : char);
        if (i % 2) ground.put('shade', x + 2, y + 5, width, 6, 40 * i, steel);
        if (i % 3 === 1) {
            const height = 12 + i + Math.sin(i * 7 + t * 24) * 4;
            for (let j = 0; j < 3; j++) {
                const lift = (t * 1.1 + j / 3 + i * 0.21) % 1;
                const size = (8 + lift * 12) * clamp(lift * 9);
                ground.put('shadow', x + lift * (12 + 5 * Math.sin(t * 4 + i)), y - 8 - lift * 38,
                    size, size, 0, smoke[Math.round(lift * 32)]);
            }
            ground.put('igniteFX', x, y - height / 2, height * 0.74, height, 5 * Math.sin(t * 16 + i));
        }
    }
}

// Each blast blooms into a cloud, then drifts upward as the embers cool.
function burst(effects: Layer, x: number, y: number, age: number, diameter: number, effect: 'echo' | 'cluster') {
    if (age < 0) return;
    const phase = age / 0.56;
    const rise = clamp(age / 1.21);
    if (rise > 0 && rise < 1) {
        const radius = diameter * (1 - (1 - clamp(phase * 1.9)) ** 2);
        for (let i = 0; i < 5; i++) {
            const angle = i * 1.257 + x * 0.17;
            const px = x + Math.cos(angle) * radius * 0.19 + rise * 12;
            const py = y + Math.sin(angle) * radius * 0.16 - rise * (53 + i * 6);
            const size = radius * (0.3 + 0.075 * (i % 3)) * (1 - rise ** 3);
            effects.put('shadow', px, py, size, size * 0.95, 0, smoke[Math.round(rise * 32)]);
            if (phase < 0.78) {
                const fire = size * (1 - (phase / 0.78) ** 2);
                effects.put('shadow', px, py + 2, fire, fire, 0, ember);
            }
        }
    }
    if (phase < 1) {
        const span = diameter * (0.74 + phase * 0.4);
        effects.put(fxKey(effect, phase), x, y - phase * 15, span, span, 0, fade(1 - phase ** 3));
    }
}

function fragments(effects: Layer, cx: number, cy: number, t: number) {
    for (let i = 0; i < 16; i++) {
        const age = t - (i % 4) * 0.046;
        const flight = 0.5 + (i * 7 % 13) * 0.041;
        if (age < 0 || age >= flight) continue;
        const phase = age / flight;
        const dx = Math.cos(i * 2.4) * (65 + (i * 17 % 59));
        const dy = 13 + (i * 17 % 45);
        const x = cx + dx * phase;
        const y = cy - 8 + dy * phase - 360 * flight ** 2 * phase * (1 - phase);
        const angle = -Math.atan2(dy - 360 * flight ** 2 * (1 - 2 * phase), dx);
        const length = 22 * (1 - phase);
        effects.put('tracer', x - Math.cos(angle) * length / 2,
            y + Math.sin(angle) * length / 2, length, 4, angle * 180 / Math.PI, fade(1 - phase));
        const size = (i % 3 ? 4 : 9) * clamp((1 - phase) * 5);
        effects.put('ore', x, y, size, size, phase * dx * 6, i % 3 ? ember : char);
    }
}

// t is real time relative to the reactor detonation. All samples are independent of frame rate.
export function drawBaseDestruction(cx: number, cy: number, t: number, ground: Layer, units: Layer, effects: Layer) {
    if (t < 0) {
        burningBase(cx, cy, t, units, effects);
        return;
    }
    wreck(cx, cy, t, ground);
    if (t < 0.13) {
        const [, , w, h, size] = unitFrames.base;
        const fall = (t / 0.13) ** 2;
        units.put('base', cx, cy - 8 + fall * 26, size, size * h / w * (1 - 0.7 * fall),
            -8 * fall, fade(1 - fall));
    }
    if (t < 0.6) {
        const phase = t / 0.6;
        effects.put(fxKey('shock', phase), cx, cy + 15, 270, 162, 0, fade(1 - phase * phase));
    }
    burst(effects, cx, cy - 8, t, 155, 'echo');
    burst(effects, cx - 32, cy + 2, t - 0.15, 78, 'cluster');
    burst(effects, cx + 30, cy + 8, t - 0.31, 92, 'cluster');
    fragments(effects, cx, cy, t);
    if (t < 0.2) {
        const flash = 1 - t / 0.2;
        effects.put('spark', cx, cy - 8, 236, 95, 0, fade(flash * flash));
        effects.put('blast', cx, cy - 8, 119 * flash, 100 * flash, 18, fade(flash));
    }
}
