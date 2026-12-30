import { Color, Graphics, Mask, Node, Sprite, UITransform } from 'cc';
import { buttonFeedback, nodeAt } from './Visuals';

type Flash = {
    x: number; y: number; w: number; h: number; round: boolean;
    age: number; phase: number;
};

const duration = 0.34;
const turn = Math.PI * 2;

/** A single non-interactive layer above the HUD, animated in real time even while paused. */
export class BattleButtonFx {
    private root!: Node;
    private ink?: Graphics;
    private flashes: Flash[] = [];
    private phase = 0;

    mount(root: Node) {
        this.root = root;
        this.ink = undefined;
        this.flashes.length = 0;
        buttonFeedback.set(root, face => {
            // Base upgrades rebuild the whole screen synchronously. Keep coordinates,
            // not a reference to the old price button or its scroll view.
            const surface = root.getComponent(UITransform)!;
            const node = face.node;
            const center = surface.convertToNodeSpaceAR(node.worldPosition);
            const size = node.getComponent(UITransform)!;
            const round = face instanceof Graphics || face.type !== Sprite.Type.SLICED;
            let w = size.width * node.scale.x, h = size.height * node.scale.y;
            if (round) w = h = Math.max(w, h);
            let top = center.y + h / 2, bottom = center.y - h / 2;
            let p = node.parent;
            while (p && p !== root && !p.getComponent(Mask)) p = p.parent;
            if (p && p !== root) {
                const view = p.getComponent(UITransform)!;
                const edge = surface.convertToNodeSpaceAR(p.worldPosition).y + (1 - view.anchorY) * view.height;
                top = Math.min(top, edge);
                bottom = Math.max(bottom, edge - view.height);
            }
            return () => {
                if (top <= bottom || !this.root.activeInHierarchy) return;
                this.play(center.x, (top + bottom) / 2, w, top - bottom, round);
            };
        });
    }

    private play(x: number, y: number, w: number, h: number, round: boolean) {
        if (!this.ink) {
            this.ink = nodeAt(this.root, '按钮点击闪光', 0, 0, 0, 0).addComponent(Graphics);
            this.ink.lineJoin = Graphics.LineJoin.ROUND;
        }
        this.ink.node.setSiblingIndex(this.root.children.length - 1);
        // Repeated purchases restart the pulse instead of stacking opaque highlights.
        const previous = this.flashes.findIndex(f => Math.abs(f.x - x) < 1 && Math.abs(f.y - y) < 1);
        if (previous >= 0) this.flashes.splice(previous, 1);
        if (this.flashes.length >= 4) this.flashes.shift();
        this.phase = (this.phase + 0.37) % turn;
        this.flashes.push({ x, y, w, h, age: 0, round, phase: this.phase });
        this.update(0);
    }

    update(delta: number) {
        if (!this.ink || !this.flashes.length) return;
        this.ink.clear();
        for (let i = this.flashes.length - 1; i >= 0; i--) {
            const flash = this.flashes[i];
            flash.age += delta;
            if (flash.age >= duration) this.flashes.splice(i, 1);
            else this.draw(this.ink, flash);
        }
    }

    private draw(g: Graphics, { x, y, w, h, round, age, phase }: Flash) {
        const t = age / duration, travel = 1 - (1 - t) ** 3;
        const fade = 1 - t * t, glow = (1 - t) ** 1.7;
        const scale = Math.min(1, h / 44);
        const outline = (pad: number) => {
            if (round) g.ellipse(x, y, w / 2 + pad, h / 2 + pad);
            else g.roundRect(x - w / 2 - pad, y - h / 2 - pad,
                w + pad * 2, h + pad * 2, Math.min(h / 2, 9) + pad);
        };

        // Soft blue falloff, a sharp cyan rim and a faint expanding afterimage.
        g.fillColor = new Color(107, 218, 255, 46 * glow);
        outline(0);
        g.fill();
        for (let i = 9; i >= 1; i--) {
            g.strokeColor = new Color(32, 143, 255, (47 - i * 4.6) * glow);
            g.lineWidth = (2 + i * 2) * scale;
            outline(1 + i * 0.6 * scale);
            g.stroke();
        }
        g.lineWidth = 1.3;
        g.strokeColor = new Color(79, 188, 255, 125 * glow);
        outline(1 + 9 * travel * scale);
        g.stroke();
        g.lineWidth = 1.6;
        g.strokeColor = new Color(151, 243, 255, 255 * (1 - t));
        outline(0.5);
        g.stroke();

        // Stagger the streaks around the perimeter without consuming gameplay RNG.
        const count = w > 150 ? 11 : round ? 6 : 8;
        const light = new Color(182, 246, 255, 255 * fade);
        const halo = new Color(46, 160, 255, 119 * fade);
        for (let i = 0; i < count; i++) {
            const angle = phase + turn * i / count + 0.14 * Math.sin(i * 4);
            const c = Math.cos(angle), s = Math.sin(angle);
            const edge = round ? 1 : 1 / Math.max(Math.abs(c), Math.abs(s));
            const reach = (0.72 + 0.28 * Math.sin(i * 11 + phase)) * scale;
            const distance = 1 + 16 * reach * travel;
            const ax = x + c * (w / 2 * edge + distance), ay = y + s * (h / 2 * edge + distance);
            if (i % 3 === 0) {
                g.fillColor = light;
                g.circle(ax, ay, 1.35 * scale * fade);
                g.fill();
                continue;
            }
            const length = 19 * reach * fade;
            const bx = ax + c * length, by = ay + s * length;
            g.lineWidth = 3.5 * scale;
            g.strokeColor = halo;
            g.moveTo(ax, ay);
            g.lineTo(bx, by);
            g.stroke();
            g.fillColor = light;
            g.moveTo(ax - s * scale, ay + c * scale);
            g.lineTo(bx, by);
            g.lineTo(ax + s * scale, ay - c * scale);
            g.close();
            g.fill();
        }
    }
}
