import { Node, Sprite, UIOpacity, UITransform } from 'cc';
import { accessorySpec } from './Accessories';
import type { AccessoryCollection } from './AccessoryCollection';
import { rewardPopup } from './RewardPanel';
import { fade, Layer } from './BattleLayer';
import { button, nodeAt, Visuals } from './Visuals';

const duration = 1.65;
const phase = (time: number, start: number, end: number) => Math.min(1, Math.max(0, (time - start) / (end - start)));
const easeOut = (t: number) => 1 - (1 - t) ** 3;
const smooth = (t: number) => t * t * (3 - 2 * t);

// Only present the saved draw. A layout rebuild restores its final card without replaying the machine.
export class CraftReveal {
    advance?: (delta: number) => void;

    constructor(private rewards: ReturnType<AccessoryCollection['draw']>, private chips: number) {}

    mount(ui: Visuals, parent: Node, height: number, machine: Node | undefined, rewardSound: () => void, dismiss: () => void) {
        this.advance = undefined;
        const { modal, content: captions, tiles: items } = rewardPopup(ui, parent, height, '制作结果', '获得哨兵碎片',
            this.rewards.map(({ key, amount }) => ({ name: accessorySpec(key, 1).name, icon: `sentry_${key}`, amount })), dismiss);
        if (!machine) return;

        const y = -machine.position.y, size = machine.getComponent(UITransform)!.width;
        machine.active = false;
        const card = modal.addComponent(UIOpacity);
        const text = captions.addComponent(UIOpacity);
        const stage = nodeAt(parent, '哨兵生成', 0, 0, 540, height);
        const back = new Layer(nodeAt(stage, '制作舱', 0, 0, 540, height), ui);
        // The lead icon is printed bottom-up, then all icons fly directly into their result cells.
        for (const { icon } of items) icon.node.parent = stage;
        const lead = items[0].icon;
        lead.type = Sprite.Type.FILLED;
        lead.fillType = Sprite.FillType.VERTICAL;
        const front = new Layer(nodeAt(stage, '扫描光效', 0, 0, 540, height), ui);
        let elapsed = 0, sounded = false;
        const play = (delta: number) => {
            if (!stage.activeInHierarchy) return;
            elapsed += delta;
            if (!sounded && elapsed >= 0.98) {
                sounded = true;
                rewardSound();
            }
            const zoom = smooth(phase(elapsed, 0, 0.42));
            const cy = y + (height / 2 - 46 - y) * zoom;
            const scan = smooth(phase(elapsed, 0.55, 1.01));
            const open = smooth(phase(elapsed, 1.19, 1.49));
            card.opacity = 255 * open;
            text.opacity = 255 * smooth(phase(elapsed, 1.49, duration));
            machine.active = open > 0;
            if (open < 1) {
                back.put('shade', 270, height / 2, 700, height + 320, 0, fade(zoom * 0.93 * (1 - open * open)));
                this.workshop(back, elapsed, cy, size + (400 - size) * zoom, open);
            }
            back.finish();
            lead.fillRange = scan;
            const pop = phase(elapsed, 0.97, 1.25);
            const diameter = 137 + 21 * Math.sin(pop * Math.PI) + 10 * pop;
            const first = smooth(phase(elapsed, 1.16, 1.49));
            const rest = smooth(phase(elapsed, 1.23, 1.55));
            items.forEach(({ icon, x, y }, i) => {
                const fly = i === 0 ? first : rest;
                icon.node.active = i === 0 || fly > 0;
                const scale = i === 0 ? 1 + (diameter / 54 - 1) * (1 - fly) : fly;
                icon.node.setScale(scale, scale, 1);
                icon.node.setPosition(270 + (x - 270) * fly, -cy + (cy - y) * fly + 22 * Math.sin(fly * Math.PI));
            });
            this.scanLight(front, elapsed, cy, scan, diameter);
            front.finish();
            if (elapsed < duration) return;
            this.advance = undefined;
            lead.type = Sprite.Type.SIMPLE;
            for (const { icon, tile } of items) {
                icon.node.parent = tile;
                icon.node.setPosition(42, -32);
            }
            stage.active = false;
            stage.destroy();
        };
        button(stage, '跳过生成', -80, -160, 700, height + 320, () => play(duration));
        this.advance = play;
        play(0);
    }

    private workshop(layer: Layer, t: number, y: number, size: number, open: number) {
        const charge = phase(t, 0.16, 0.52) * (1 - phase(t, 0.85, 1.03));
        const burst = easeOut(phase(t, 0.91, 1.28));
        const width = size - 64 * burst;
        layer.put('fabricator', 270, y, width, width, 0, fade((1 - 0.86 * burst) * (1 - open)));
        // A handful of chips represents even the largest batch. Daily draws use only the charging arcs.
        for (let i = 0; i < Math.min(4, this.chips); i++) {
            const p = phase(t - 0.05 * i, 0, 0.43);
            if (p === 0 || p === 1) continue;
            const arc = Math.sin(p * Math.PI), side = i % 2 ? 1 : -1;
            const x = 181 + 89 * p + side * (110 - 11 * i) * arc;
            const d = (39 + 17 * arc) * (1 - p ** 5);
            layer.put('chip', x, 37 + (y - 37) * p, d, d, -side * p * 240);
        }
        if (charge > 0) {
            const flicker = Math.sin(t * 45);
            const half = width * 0.077;
            for (const side of [-1, 1]) {
                layer.put('arcFX', 270 + side * half, y - 6, half * 2.2, 27 + flicker * 7,
                    side * (9 + flicker * 7), fade(charge));
                const glow = (22 + side * 6 * flicker) * charge;
                layer.put('ignition', 270 + side * 2 * half, y - 10, glow, glow, t * 180);
            }
            const energy = charge * (140 + 10 * flicker);
            layer.put('netBurst', 270, y, energy, energy, -t * 96, fade(charge));
        }
        if (burst > 0 && burst < 1) {
            const d = 135 + 257 * burst;
            layer.put('pulseFX', 270, y + 9, d, d * 0.55, 0, fade(1 - burst));
        }
    }

    private scanLight(layer: Layer, t: number, y: number, scan: number, diameter: number) {
        if (scan > 0 && scan < 1) {
            const line = y + (0.5 - scan) * diameter;
            const glow = Math.sin(scan * Math.PI) ** 0.4;
            layer.put('ignition', 270, line, 230, 24, 0, fade(glow));
            layer.put('ignition', 270 - 75 * Math.sin(scan * Math.PI * 2), line, 44, 44, 0, fade(glow));
        }
        for (let i = 0; i < 16; i++) {
            const p = phase(t - (i % 4) * 0.04, 0.89, 1.42);
            if (p === 0 || p === 1) continue;
            const angle = i * 2.4 + p * 0.2, radius = 52 + (75 + i % 5 * 16) * easeOut(p);
            const d = (i % 3 ? 25 : 46) * Math.sin(p * Math.PI);
            layer.put(i % 3 ? 'ignition' : 'cast0', 270 + radius * Math.cos(angle),
                y + radius * Math.sin(angle) * 0.76, d, d, i * 45 + p * 90);
        }
    }
}
