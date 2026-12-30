import { Graphics, Node, Sprite, UIOpacity, UITransform } from 'cc';
import type { Defense } from './Defense';
import { AMBER, BLUE, button, color, INK, label, MINT, MUTED, nodeAt, Visuals } from './Visuals';

type Cue = 'call' | 'recruit' | 'reply' | 'defend';

// The price marker lives inside the scroll mask. The two gauges use their tracks'
// centers, so the marks stay in place even when the fills are empty.
function outline(parent: Node, x: number, y: number, w: number, h: number, tint: string) {
    const root = nodeAt(parent, '引导亮边', x, y, w, h, 0.5, 0.5);
    const ink = root.addComponent(Graphics);
    const radius = Math.min(12, h / 2);
    ink.lineWidth = 6;
    ink.strokeColor = color(tint + '45');
    ink.roundRect(-w / 2, -h / 2, w, h, radius);
    ink.stroke();
    ink.lineWidth = 2;
    ink.strokeColor = color(tint);
    ink.roundRect(-w / 2, -h / 2, w, h, radius);
    ink.stroke();
    return root.addComponent(UIOpacity);
}

function gaugeMark(fill: Sprite) {
    const node = fill.node;
    const { width, height } = node.getComponent(UITransform)!;
    return outline(node.parent!, node.position.x, -node.position.y, width + 10, height + 8, BLUE);
}

function channelView(ui: Visuals, root: Node, bottom: number, price: Node, cost: number,
    health: Sprite, wave: Sprite, skip: () => void) {
    const { width, height } = price.getComponent(UITransform)!;
    const recruit = outline(price, width / 2, height / 2, width, height, AMBER);
    const arrow = nodeAt(recruit.node, '增援方向', 0, 0, 20, 20).addComponent(Graphics);
    arrow.lineWidth = 3;
    arrow.strokeColor = color(AMBER);
    for (const y of [0, -8]) {
        arrow.moveTo(-10, y);
        arrow.lineTo(0, y + 6);
        arrow.lineTo(10, y);
        arrow.stroke();
    }
    const gauges = [gaugeMark(health), gaugeMark(wave)];
    // Leave the ad and zoom controls on either side unobstructed.
    const card = nodeAt(root, '哨站通讯', 90, bottom - 98, 326, 88);
    const fade = card.addComponent(UIOpacity);
    ui.panel(card, 'slot', 0, 0, 326, 88, '#dadffbf7');
    ui.icon(card, 'portrait', 37, 44, 54);
    const portrait = ui.icon(card, 'rifle', 37, 44, 44);
    const signal = nodeAt(card, '通讯信号', 74, 24, 16, 14).addComponent(Graphics);
    signal.fillColor = color(BLUE);
    for (let i = 0; i < 4; i++) signal.rect(i * 4, 0, 2.5, 4 + i * 3);
    signal.fill();
    const speaker = label(card, '', 96, 18, 142, 15, BLUE, false, true);
    label(card, '跳过引导', 282, 18, 76, 13, MUTED, true);
    button(card, '跳过引导', 242, -3, 84, 42, skip);
    const first = label(card, '', 73, 44, 245, 17, INK, false, true);
    const second = label(card, '', 73, 67, 245, 17, INK, false, true);

    const lines = {
        call: ['机枪兵 · 一号', '指挥官，哨站只剩我一个人了。', '虫群逼近，请求增援！'],
        recruit: ['增援指令', '点机枪兵右侧的「' + cost + '」，', '派出援军。'],
        reply: ['机枪兵 · 二号', '收到，一号。', '背后交给我。'],
        defend: ['防守目标', '部队会自动开火。', '保护基地，守住第 1 回合。'],
    };
    let last: Cue | undefined;
    return (cue: Cue | undefined, age: number, highlight: boolean) => {
        const pulse = 195 + Math.round(60 * Math.sin(age * 5));
        recruit.node.active = highlight;
        if (highlight) {
            recruit.opacity = pulse;
            arrow.node.setPosition(0, -height / 2 - 15 + 3 * Math.sin(age * 5));
        }
        for (const gauge of gauges) {
            gauge.node.active = cue === 'defend';
            if (gauge.node.active) gauge.opacity = pulse;
        }
        card.active = !!cue;
        if (!cue) return;
        if (cue !== last) {
            last = cue;
            [speaker.string, first.string, second.string] = lines[cue];
            portrait.node.setScale(cue === 'reply' ? -1 : 1, 1, 1);
            second.color = color(cue === 'call' || cue === 'recruit' ? AMBER : cue === 'reply' ? MINT : INK);
        }
        const enter = Math.min(1, age / 0.18);
        fade.opacity = Math.round(255 * enter);
        card.setPosition(90, 98 - bottom - 8 * (1 - enter) ** 2);
    };
}

/** Lives for the first battle only. Rebuilding the HUD replaces the view, not the conversation. */
export class OpeningChannel {
    private view?: ReturnType<typeof channelView>;
    private cue?: Cue = 'call';
    private age = 0;
    private reinforced = false;
    private fired = false;
    private done = false;

    constructor(private model: Defense) {}

    mount(ui: Visuals, root: Node, bottom: number, price: Node, health: Sprite, wave: Sprite) {
        if (this.done) return;
        this.view = channelView(ui, root, bottom, price, this.model.cost('rifle').ore, health, wave, () => this.finish());
    }

    private show(cue?: Cue) {
        this.cue = cue;
        this.age = 0;
    }

    dismissRequest() {
        if (this.cue === 'call' || this.cue === 'recruit') this.show();
    }

    private finish() {
        this.done = true;
        this.view?.(undefined, 0, false);
        this.view = undefined;
    }

    update(dt: number, visible: boolean) {
        if (this.done) return;
        const m = this.model;
        if (m.finished || m.clearedWaves > 0) return this.finish();
        if (!visible) {
            this.view?.(undefined, 0, false);
            return;
        }
        this.age += dt;
        if (!this.reinforced && m.levels.rifle > 1) {
            this.reinforced = true;
            this.show('reply');
        } else if (this.age >= 3 && this.cue) {
            this.show(this.cue === 'call' ? 'recruit' : undefined);
        }
        // At high speed the opening shot effect can have expired within one render frame.
        if (!this.fired && this.cue !== 'reply' && (m.kills > 0 || m.effects.some(e => e.type === 'shot'))) {
            this.fired = true;
            this.show('defend');
        }
        if (this.fired && this.reinforced && !this.cue) return this.finish();
        const available = !this.reinforced && !m.blockage('rifle');
        this.view?.(this.cue === 'recruit' && !available ? undefined : this.cue, this.age, available);
    }
}
