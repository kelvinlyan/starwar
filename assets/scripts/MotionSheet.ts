import type { Enemy, SoldierKind } from './Defense';
import type { BossKind } from './Waves';

// Shared by the offline rig renderer, the Cocos loader and the battle renderer.
// The 100-unit drawing area has room around it for swinging limbs and recoil.
export const crew = ['rifle', 'heavy', 'elite', 'tank', 'tank2', 'tank3', 'fighter2', 'carrier'] as const;
export const bugs = ['crawler', 'runner', 'brute', 'flyer', 'larva'] as const;
export const chiefs = ['bulwark', 'reaper', 'brood'] as const;
export const tools = ['miner', 'driller'] as const;
export const guns = ['rifle', 'heavy', 'elite', 'tank', 'tank2', 'tank3'] as const;
export type Gun = typeof guns[number];
export type Creature = typeof bugs[number] | BossKind;
export type Actor = SoldierKind | Creature | 'fighter'; // Carrier wing sprite only.
export const clipFrames = { idle: 8, move: 12, attack: 8, hurt: 4, fall: 6 } as const;
export type Clip = keyof typeof clipFrames;
export type CrewClip = Exclude<Clip, 'hurt' | 'fall'>;
export const artSpan = 120;
export const gunLength = 64;
export const gunHeight = 36;
export const grip = 8;
export const keyframes = ['idle', 'move', 'attack'] as const;
export const creatureClips = [...keyframes, 'hurt', 'fall'] as const;
export const rigSize = {
    rifle: 35, heavy: 39, elite: 38, tank: 48, tank2: 49, tank3: 52,
    fighter: 47, fighter2: 50, carrier: 58, crawler: 29, runner: 34, brute: 43, flyer: 37, larva: 23,
    bulwark: 84, reaper: 84, brood: 84,
} as const satisfies Record<Actor, number>;

// World distance per cycle in body widths. A planted foot covers half of
// this distance. Aircraft bank slowly instead of rolling each body length.
export const travelCycle = {
    rifle: 0.64, heavy: 0.64, elite: 0.64, tank: 0.444, tank2: 0.444, tank3: 0.64,
    fighter: 3.4, fighter2: 3.15, carrier: 2.8, crawler: 0.48, runner: 0.6, brute: 0.34, flyer: 0.86,
    larva: 0.44, bulwark: 0.28, reaper: 0.52, brood: 0.38,
} as const satisfies Record<Actor, number>;

export function creature(enemy: Enemy): Creature {
    return enemy.boss ?? (enemy.hatchling ? 'larva' : enemy.airborne ? 'flyer' : enemy.kind);
}

export type MotionKey = `pose_${Actor}_${Clip}_${number}`
    | `gun_${Gun}` | `work_${typeof tools[number]}_${number}`;
export type SpriteRect = [number, number, number, number];
const crewFrames = {} as Record<MotionKey, SpriteRect>;
const creatureFrames = {} as Record<MotionKey, SpriteRect>;

function grid(sheet: Record<string, SpriteRect>, size: number, top = 0) {
    const columns = Math.floor(2048 / size);
    let index = 0;
    return {
        skip(count: number) { index += count; },
        add(key: MotionKey, height = size - 4) {
            sheet[key] = [index % columns * size + 2, top + Math.floor(index / columns) * size + 2, size - 4, height];
            index++;
        },
        end() { return top + Math.ceil(index / columns) * size; },
    };
}
export function poseKey(kind: Actor, clip: Clip, frame: number): MotionKey {
    return `pose_${kind}_${clip}_${frame}`;
}
function actorRows(sheet: ReturnType<typeof grid>, kinds: readonly Actor[], clips: readonly Clip[]) {
    for (const kind of kinds) {
        for (const clip of clips) {
            for (let i = 0; i < clipFrames[clip]; i++) sheet.add(poseKey(kind, clip, i));
        }
    }
}
const allies = grid(crewFrames, 96);
// Preserve the existing atlas offsets, including the carrier's small aircraft.
for (const kind of crew) {
    if (kind === 'heavy') allies.skip(clipFrames.idle + clipFrames.move + clipFrames.attack);
    if (kind === 'fighter2') actorRows(allies, ['fighter'], keyframes);
    actorRows(allies, [kind], keyframes);
}
for (const gun of guns) {
    if (gun === 'heavy') allies.skip(1);
    allies.add(`gun_${gun}`, 52);
}
for (const worker of tools) for (let i = 0; i < 8; i++) allies.add(`work_${worker}_${i}`);
const insects = grid(creatureFrames, 76);
actorRows(insects, bugs, creatureClips);
const bosses = grid(creatureFrames, 136, insects.end());
actorRows(bosses, chiefs, creatureClips);

// Distinct palettes and shapes are retained even at the smallest camera setting.
export const fxClips = {
    brass: 6, plasma: 6, cone: 8, heatwave: 6, fracture: 6,
    missile: 6, cluster: 8, flak: 7, pulse: 8, siege: 8, shock: 8, echo: 8,
    scope: 6, rail: 6, rupture: 7, finish: 7,
    beacon: 6, wingShot: 6, exhaust: 6, dust: 6,
    bite: 6, cleave: 6, crush: 6, venom: 6, shell: 7, rage: 8, hatch: 8, dissolve: 7,
} as const;
export type FXClip = keyof typeof fxClips;
export type FXKey = `fx_${FXClip}_${number}`;
export const fxFrames = {} as Record<FXKey, SpriteRect>;
export function fxKey(clip: FXClip, phase: number): FXKey {
    return `fx_${clip}_${Math.min(fxClips[clip] - 1, Math.max(0, Math.floor(phase * fxClips[clip])))}`;
}
// Keep the fixed sheet coordinates without loading discontinued effects.
const skippedFrames: Partial<Record<FXClip, number>> = { cone: 16, scope: 19, beacon: 8, wingShot: 6 };
let slot = 0;
for (const name of Object.keys(fxClips) as FXClip[]) {
    slot += skippedFrames[name] ?? 0;
    for (let i = 0; i < fxClips[name]; i++, slot++) {
        fxFrames[`fx_${name}_${i}`] = [slot % 16 * 96 + 2, Math.floor(slot / 16) * 96 + 2, 92, 92];
    }
}
export const motionSheets = {
    battalion: { frames: crewFrames, width: 2016, height: allies.end() },
    swarm: { frames: creatureFrames, width: 2040, height: bosses.end() },
    ordnance: { frames: fxFrames, width: 1536, height: Math.ceil(slot / 16) * 96 },
};

// Pivots are expressed in rig coordinates so the muzzle and the shot use the same pose.
export const mountPoint = {
    rifle: [45, 59, 51], heavy: [42, 54, 54], elite: [47, 61, 51],
    tank: [49, 37, 50], tank2: [51, 35, 48], tank3: [63, 52, 36],
} as const;

const recoil = [0.32, 1, 0.79, 0.56, 0.25, 0.08, 0.025, 0] as const;
export function bodyMotion(kind: SoldierKind, clip: CrewClip, frame: number) {
    const phase = frame / clipFrames[clip] * Math.PI * 2;
    const drive = clip === 'move', fire = clip === 'attack';
    const step = drive ? Math.sin(phase) : 0;
    const breath = clip === 'idle' ? Math.sin(phase) : 0;
    const kick = fire ? recoil[frame] : 0;
    const tread = kind === 'tank' || kind === 'tank2';
    const mech = kind === 'tank3';
    const sway = clip === 'idle' ? (Math.cos(phase) - 1) * (tread ? 0.5 : 0.94) : 0;
    const dx = (drive ? (mech ? 2 : tread ? 0 : 4) + step * 0.95 : sway)
        - kick * (kind === 'tank2' || kind === 'heavy' ? 6 : 3.5);
    const dy = (tread ? 0.65 : 1.75) * breath + kick * (mech ? 2.2 : 1.3)
        + (drive ? (tread ? Math.sin(3 * phase) * 1.1 : 0.8 + Math.cos(2 * phase) * 2.8) : 0);
    return { phase, drive, fire, step, breath, kick, dx, dy };
}
