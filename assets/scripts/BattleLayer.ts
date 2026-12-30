import { Color, Node, Sprite } from 'cc';
import { ArtKey, Visuals } from './Visuals';

const opacity = Array.from({ length: 33 }, (_, i) => new Color(255, 255, 255, Math.round(i * 255 / 32)));
export const fade = (value: number) => opacity[Math.min(32, Math.max(0, Math.round(value * 32)))];

// Pool by draw layer rather than by unit id. A wave never has to allocate sprites for every shot.
export class Layer {
    private sprites: Sprite[] = [];
    private used = 0;
    constructor(private root: Node, private ui: Visuals) {}

    put(key: ArtKey, x: number, y: number, w: number, h: number, angle = 0, tint: Readonly<Color> = Color.WHITE) {
        const sprite = this.sprites[this.used] ?? (this.sprites[this.used] = this.ui.picture(this.root, key, 0, 0, 1, 1));
        this.used++;
        const frame = this.ui.frame(key);
        if (sprite.spriteFrame !== frame) sprite.spriteFrame = frame;
        const node = sprite.node;
        node.active = true;
        if (node.scale.x !== w || node.scale.y !== h) node.setScale(w, h, 1);
        if (node.position.x !== x || node.position.y !== -y) node.setPosition(x, -y);
        if (node.angle !== angle) node.angle = angle;
        sprite.color = tint;
    }

    finish() {
        for (let i = this.used; i < this.sprites.length && this.sprites[i].node.active; i++) {
            this.sprites[i].node.active = false;
        }
        this.used = 0;
    }
}
