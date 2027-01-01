import { BlockInputEvents, Graphics, Node, Sprite, UIOpacity, UITransform } from 'cc';
import type { Defense } from './Defense';
import type { Feedback } from './Feedback';
import { guideHand } from './GuideHand';
import { AMBER, BLUE, button, ButtonHold, color, INK, label, MINT, nodeAt, Visuals } from './Visuals';

export type GuideStep = 'hire' | 'research' | 'armor' | 'repair' | 'base' | 'recruit' | 'capacity' | 'miner';
export type Notice = 'repaired' | 'support' | 'upgraded' | 'mining' | 'farewell';
type HomeStep = 'upgrade' | 'fortify' | 'fortifyAgain' | 'restore' | 'restoreAgain' | 'openRecruit' | 'trainRifle' | 'trainAgain' | 'back' | 'retry' | 'building';
type Highlight = GuideStep | HomeStep;
type GuideTarget = { hit: Node; face: Sprite | Graphics; readout?: Node };
type BattleCue = 'contact' | 'call' | 'reply' | Notice | GuideStep;
type Cue = 'rifleInfo' | BattleCue | HomeStep;
type TextFrame = { at: number; first: string; second: string; keyDown?: boolean };
const cueDuration = 3;

// Keep the two lines fixed while typing. Punctuation and line breaks leave short gaps.
function transmission(speaker: string, top: string, bottom: string) {
    const text = { first: '', second: '' };
    const frames: TextFrame[] = [{ at: 0, ...text }];
    let at = 0.1, down = true;
    function append(line: keyof typeof text, content: string) {
        for (const char of content) {
            text[line] += char;
            const keyDown = /[\s，。！…「」.]/.test(char) ? undefined : down;
            frames.push({ at, ...text, keyDown });
            if (keyDown !== undefined) down = !down;
            at += /[，。！…]/.test(char) ? 0.15 : 0.06;
        }
    }
    append('first', top);
    at += 0.09;
    append('second', bottom);
    return { speaker, frames };
}

const messages = {
    upgrade: transmission('月背哨站', '指挥官，防线失守了。', '用战斗赚到的金币升级基地。'),
    fortify: transmission('月背哨站', '这里的升级每局都生效。', '先用金币加固基地。'),
    fortifyAgain: transmission('月背哨站', '再加固一次。', '下次出击就有 16 点生命。'),
    restore: transmission('月背哨站', '上次受损后只能临时抢修。', '这次让基地开局就能回血。'),
    restoreAgain: transmission('月背哨站', '再升一级恢复速度。', '每秒可以恢复 0.6 点生命。'),
    openRecruit: transmission('月背哨站', '基地加固完毕！', '接下来，强化机枪兵。'),
    trainRifle: transmission('月背哨站', '先升级一次机枪兵。', ''),
    rifleInfo: transmission('月背哨站', '升级将提高机枪兵的攻击力', '及解锁更多能力'),
    trainAgain: transmission('月背哨站', '再升级几次吧！', ''),
    back: transmission('月背哨站', '准备就绪！', '让我们重新出击吧！'),
    building: transmission('月背哨站', '我们守住了第 10 回合！', '「建筑」已开放，去看看吧。'),
    contact: transmission('月背哨站', '指挥官，这里是月背哨站。', '附近十二座哨站都失联了。'),
    call: transmission('月背哨站', '等等……我看到它们了！', '是虫群！'),
    hire: transmission('月背哨站', '基地遭到攻击！', '请求增援！'),
    reply: transmission('机枪兵', '指挥官，收到你的呼叫。', '援军已到位。'),
    research: transmission('机枪兵', '暂且守住了！基地还在冒烟。', '指挥官，快打开「研究」！'),
    armor: transmission('月背哨站', '研究「基地生命值」。', '生命值和上限各增加 2 点。'),
    repair: transmission('月背哨站', '研究「基地恢复速度」。', '让基地每秒恢复 0.2 点生命。'),
    repaired: transmission('月背哨站', '基地已修复完成大半。', ''),
    support: transmission('月背哨站', '为抵抗虫群，', '友星支援了300矿物。'),
    base: transmission('月背哨站', '先升级基地吧。', ''),
    upgraded: transmission('月背哨站', '升级基地，将解锁更多的', '研究与兵种。'),
    capacity: transmission('月背哨站', '人口已满，先扩充人口，', '给矿车留一个名额。'),
    recruit: transmission('月背哨站', '接着，雇佣一辆矿车吧', ''),
    mining: transmission('月背哨站', '矿车每秒采集1点矿物', ''),
    farewell: transmission('月背哨站', '接下去，请好好守护我们的基地吧！', '祝你好运！'),
};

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

function buttonGuide(root: Node, { hit, face, readout }: GuideTarget, step: Highlight, press: () => boolean, hold?: ButtonHold) {
    const { width, height } = hit.getComponent(UITransform)!;
    const surface = root.getComponent(UITransform)!;
    const focus = nodeAt(root, '操作指引', 0, 0, width, height, 0.5, 0.5);
    const fade = focus.addComponent(UIOpacity);
    const shade = focus.addComponent(Graphics);
    const w = width / 2, h = height / 2;
    const span = surface.width + 80, reach = surface.height + 160;
    shade.fillColor = color('#24272cb0');
    function drawShade() {
        if (readout) {
            // The resource card is above the button. Only the button receives input.
            const center = surface.convertToNodeSpaceAR(readout.worldPosition);
            const size = readout.getComponent(UITransform)!;
            const dx = center.x - focus.position.x, dy = center.y - focus.position.y;
            const half = size.width * readout.scale.x / 2, tall = size.height * readout.scale.y;
            const bottom = dy - tall / 2;
            shade.rect(-span, bottom + tall, span * 2, reach);
            shade.rect(-span, bottom, span + dx - half, tall);
            shade.rect(dx + half, bottom, span - dx - half, tall);
            shade.rect(-span, h, span * 2, bottom - h);
        } else shade.rect(-span, h, span * 2, reach);
        shade.rect(-span, -h - reach, span * 2, reach);
        shade.rect(-span, -h, span - w, height);
        shade.rect(w, -h, span - w, height);
        shade.fill();
    }
    let shaded = false;
    const border = outline(focus, 0, 0, width, height, AMBER);
    const hand = guideHand(focus);
    // Point up at the two-column research buttons so their names and values stay visible.
    const pointUp = step === 'armor' || step === 'repair' || step === 'fortify' || step === 'fortifyAgain'
        || step === 'restore' || step === 'restoreAgain';
    if (pointUp) hand.angle = 90;
    if (step === 'recruit' || step === 'back') hand.angle = -90;
    // Same hit box, face, drag cancellation and purchase path. The hold clock is frozen.
    button(focus, hit.name, -w, -h, width, height, press, face, hold);
    return (age: number) => {
        focus.active = age >= 0;
        if (!focus.active) return;
        const pos = surface.convertToNodeSpaceAR(hit.worldPosition);
        focus.setPosition(pos.x + w, pos.y - h);
        if (!shaded) {
            drawShade();
            shaded = true;
        }
        fade.opacity = pointUp ? 255 : Math.round(255 * Math.min(1, age / 0.18));
        const pulse = (1 - Math.cos(age * 7)) / 2;
        border.opacity = Math.round(170 + 85 * pulse);
        if (pointUp) hand.setPosition(0, -h - 14 + 10 * pulse);
        else if (step === 'recruit' || step === 'back') hand.setPosition(0, h + 14 - 10 * pulse);
        else hand.setPosition(-w - 14 + 10 * pulse, 3);
    };
}

function channelView<T extends Highlight>(ui: Visuals, surface: Node, bottom: number, targets: Partial<Record<T, GuideTarget>>,
    press: (step: T) => boolean, hold?: ButtonHold) {
    const { width, height } = surface.getComponent(UITransform)!;
    const root = nodeAt(surface, '首战引导', 0, 0, width, height);
    root.addComponent(BlockInputEvents);
    const guides = (Object.keys(targets) as T[]).map(step => ({
        step, draw: buttonGuide(root, targets[step]!, step, () => press(step), hold),
    }));
    const x = (width - 326) / 2;
    const card = nodeAt(root, '哨站通讯', x, 0, 326, 88);
    const fade = card.addComponent(UIOpacity);
    ui.panel(card, 'slot', 0, 0, 326, 88, '#dadffbf7');
    ui.icon(card, 'portrait', 37, 44, 54);
    const outpost = ui.icon(card, 'hq', 37, 44, 44);
    const soldier = ui.icon(card, 'rifle', 37, 44, 44);
    const signal = nodeAt(card, '通讯信号', 74, 24, 16, 14).addComponent(Graphics);
    signal.fillColor = color(BLUE);
    for (let i = 0; i < 4; i++) signal.rect(i * 4, 0, 2.5, 4 + i * 3);
    signal.fill();
    const speaker = label(card, '', 96, 18, 142, 15, BLUE, false, true);
    const first = label(card, '', 73, 44, 245, 17, INK, false, true);
    const second = label(card, '', 73, 67, 245, 17, INK, false, true);

    let last: Cue | undefined;
    return (cue: Cue | 'waiting' | 'done', age: number, index: number, fromSouth: boolean) => {
        if (cue === 'done') {
            root.active = false;
            root.destroy();
            return;
        }
        const showHand = cue !== 'back' || index === messages.back.frames.length - 1;
        for (const guide of guides) guide.draw(showHand && guide.step === cue ? age : -1);
        if (cue === 'waiting' || cue === 'miner' || cue === 'retry') {
            card.active = false;
            return;
        }
        card.active = true;
        const frame = messages[cue].frames[index];
        if (cue !== last) {
            last = cue;
            speaker.string = messages[cue].speaker;
            soldier.node.active = cue === 'reply' || cue === 'research';
            outpost.node.active = !soldier.node.active;
            second.color = color(cue === 'contact' ? INK : cue === 'reply' ? MINT : AMBER);
        }
        first.string = frame.first;
        second.string = frame.second;
        const enter = Math.min(1, age / 0.18);
        fade.opacity = Math.round(255 * enter);
        const top = cue === 'call' && fromSouth ? 68 : bottom - 98;
        card.setPosition(x, -top - 8 * (1 - enter) ** 2);
    };
}

export function homeGuide(ui: Visuals, surface: Node, feedback: Feedback, step: HomeStep, target: GuideTarget,
    press: () => boolean, explainRifle = false) {
    const height = surface.getComponent(UITransform)!.height;
    const bottom = step === 'upgrade' || step === 'building' || step === 'back' ? height - 105 : step === 'retry' ? height * 0.6 : 208;
    const draw = channelView<HomeStep>(ui, surface, bottom, { [step]: target }, press);
    let cue: HomeStep | 'rifleInfo' = explainRifle ? 'rifleInfo' : step;
    let age = 0, index = 0;
    draw(cue, 0, 0, false);
    return (dt: number) => {
        age += dt;
        if (cue === 'retry') {
            draw(cue, age, 0, false);
            return;
        }
        const frames = messages[cue].frames;
        if (cue === 'rifleInfo' && age >= frames[frames.length - 1].at + 1.5) {
            cue = step;
            age = index = 0;
            draw(cue, age, index, false);
            return;
        }
        const before = index;
        while (index + 1 < frames.length && frames[index + 1].at <= age) index++;
        const key = frames[index].keyDown;
        if (index !== before && key !== undefined) feedback.radioKey(key);
        draw(cue, age, index, false);
    };
}

/** Rebuilding the HUD replaces the view, not the conversation. */
export class OpeningChannel {
    private unlockMarks: UIOpacity[] = [];

    get showingUnlocks() { return this.cue === 'upgraded'; }

    highlightUnlocks(rows: Node[]) {
        this.unlockMarks = rows.map(row => {
            const { width, height } = row.getComponent(UITransform)!;
            return outline(row, width / 2, height / 2, width - 6, height - 6, AMBER);
        });
    }

    private view?: ReturnType<typeof channelView>;
    private cue: BattleCue | 'waiting' | 'done';
    private sighted = false;
    private fromSouth = false;
    private age = 0;
    private frameIndex = 0;

    constructor(private feedback: Feedback, start: Exclude<GuideStep, 'hire'> | 'contact' | Notice = 'contact') {
        this.cue = start;
    }

    get waiting() { return this.cue === 'waiting'; }
    get consoleReveal() {
        if (this.cue === 'contact' || this.cue === 'waiting' || this.cue === 'call') return 0;
        return this.cue === 'hire' ? Math.min(1, this.age / 0.18) : 1;
    }
    get target(): GuideStep | undefined {
        switch (this.cue) {
            case 'hire': case 'research': case 'armor': case 'repair':
            case 'base': case 'recruit': case 'capacity': case 'miner': return this.cue;
        }
    }
    get frozen() { return !this.done && !this.waiting && this.cue !== 'contact' && this.cue !== 'call'; }
    get done() { return this.cue === 'done'; }

    mount(ui: Visuals, root: Node, bottom: number, targets: Partial<Record<GuideStep, GuideTarget>>,
        press: (step: GuideStep) => boolean, hold: ButtonHold) {
        this.view = channelView(ui, root, bottom, targets, press, hold);
        this.render();
    }

    private render() {
        this.view?.(this.cue, this.age, this.frameIndex, this.fromSouth);
    }

    private show(cue: typeof this.cue) {
        this.cue = cue;
        this.age = 0;
        this.frameIndex = 0;
        this.render();
    }

    observe(model: Defense) {
        if (this.frozen || this.done) return;
        if (model.needsReinforcement) {
            this.show('hire');
        } else if (this.waiting && !this.sighted) {
            const first = model.enemies.find(enemy => !enemy.entering);
            if (!first) return;
            this.sighted = true;
            this.fromSouth = first.y > 0;
            this.show('call');
        }
    }

    completed(step: GuideStep, model: Defense) {
        if (step !== this.target) return;
        if (step === 'hire') this.show('reply');
        else if (step === 'base') this.show('upgraded');
        else if (step === 'recruit') this.show(model.population >= model.capacity ? 'capacity' : 'miner');
        else if (step === 'capacity') this.show('miner');
        else if (step === 'miner') this.show('mining');
        else if (!model.levels.armor) this.show('armor');
        else if (!model.levels.repair) this.show('repair');
        else this.show('done');
    }

    update(dt: number): Notice | undefined {
        const cue = this.cue;
        if (cue === 'waiting' || cue === 'done') return;
        this.age += dt;
        if (cue === 'miner') {
            this.render();
            return;
        }
        const frames = messages[cue].frames;
        if (cue === 'repaired' || cue === 'support' || cue === 'upgraded' || cue === 'mining' || cue === 'farewell') {
            // Pause for one real second after the last character appears.
            const hold = cue === 'upgraded' ? 2 : 1;
            for (const mark of this.unlockMarks) mark.opacity = Math.round(210 + 45 * Math.cos(this.age * 5));
            if (this.age >= frames[frames.length - 1].at + hold) {
                for (const mark of this.unlockMarks) mark.node.destroy();
                this.show('done');
                return cue;
            }
        } else if (!this.target && this.age >= cueDuration) {
            this.show(cue === 'reply' ? 'done' : 'waiting');
            return;
        }
        const before = this.frameIndex;
        while (this.frameIndex + 1 < frames.length && frames[this.frameIndex + 1].at <= this.age) this.frameIndex++;
        const frame = frames[this.frameIndex];
        if (this.frameIndex !== before && frame.keyDown !== undefined) this.feedback.radioKey(frame.keyDown);
        this.render();
    }
}
