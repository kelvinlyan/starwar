import { Graphics, Label, Node, UIOpacity } from 'cc';
import type { Defense } from './Defense';
import { AMBER, amount, BLUE, button, color, DARK, INK, inventory, label, MUTED, nodeAt, Visuals } from './Visuals';

// Direction describes the impact on the player, even for increased enemy stats.
const gain = { tint: '#63f583', direction: 1 } as const;
const loss = { tint: '#ff7878', direction: -1 } as const;
type Status = { text: string; tint: string; direction: -1 | 0 | 1 };
export const eventStatus: Record<Defense['eventKind'], Status> = {
    none: { text: '无特殊事件', tint: INK, direction: 0 },
    ore: { text: '矿物产量 +10%', ...gain },
    oil: { text: '石油产量 +10%', ...gain },
    enemySpeed: { text: '怪物移速 +10%', ...loss },
    enemyHealth: { text: '怪物生命 +10%', ...loss },
    enemyDamage: { text: '怪物伤害 +10%', ...loss },
    enlarged: { text: '部分怪物巨化', ...loss },
    enemyCount: { text: '怪物数量 +10%', ...loss },
    freePopulation: { text: '雇佣可免人口', ...gain },
    copyTroop: { text: '雇佣概率送兵', ...gain },
    freeRecruit: { text: '概率免费雇佣', ...gain },
    freeResearch: { text: '概率免费研究', ...gain },
};

const statusWidth = 152, statusHeight = 24, statusGap = 4;
const textLeft = 51, textWidth = statusWidth - textLeft - 5;

function statusRow(ui: Visuals, parent: Node, top: number, source: '情报' | '哨兵' | '研究', width = statusWidth) {
    const row = nodeAt(parent, source + '状态', 10, top, width, statusHeight);
    const face = ui.panel(row, 'slot', 0, 0, width, statusHeight, '#a1b9e4dc');
    const tag = nodeAt(row, '来源', 4, 12, 42, 18, 0, 0.5).addComponent(Graphics);
    const edge = nodeAt(row, '触发提示', 0, 0, width, statusHeight).addComponent(Graphics);
    const flash = edge.node.addComponent(UIOpacity);
    const title = label(row, source, 30, 12, 28, 12, DARK, true, true);
    const effect = label(row, '', textLeft, source === '哨兵' ? 11 : 12, width - textLeft - 5, 14, INK, false, true);

    function show({ text, tint, direction }: Status, highlight: boolean) {
        row.active = true;
        effect.string = text;
        effect.color = color(tint);
        tag.clear();
        tag.fillColor = color(direction ? tint : MUTED);
        tag.roundRect(0, -9, 42, 18, 4);
        tag.fill();
        title.node.setPosition(direction ? 30 : 25, -12);
        if (direction) {
            tag.fillColor = color(DARK);
            tag.moveTo(4, -3 * direction);
            tag.lineTo(8, 3 * direction);
            tag.lineTo(12, -3 * direction);
            tag.close();
            tag.fill();
        }
        if (!highlight || !direction) {
            flash.opacity = 0;
            return;
        }
        edge.clear();
        edge.lineWidth = 2;
        edge.strokeColor = color(tint);
        edge.roundRect(1, -statusHeight + 1, width - 2, statusHeight - 2, 6);
        edge.stroke();
        flash.opacity = 255;
    }

    function fade(dt: number) {
        if (flash.opacity > 0) flash.opacity = Math.max(0, flash.opacity - dt * 510);
    }
    return { row, face, show, fade };
}

export class BattleStatusPanel {
    private readonly event: ReturnType<typeof statusRow>;
    private readonly sentry: ReturnType<typeof statusRow>;
    private readonly research: ReturnType<typeof statusRow>;
    private latestResearch?: Defense['accessories']['recentResearch'];
    private readonly timer: Graphics;
    private kind?: Defense['eventKind'];
    private active?: Defense['accessories']['modifier'];

    constructor(ui: Visuals, parent: Node, top: number, open: () => void) {
        this.event = statusRow(ui, parent, top, '情报');
        this.event.row.active = false;
        button(this.event.row, '查看随机事件', 0, -4, statusWidth, statusHeight + 8, open, this.event.face);
        this.sentry = statusRow(ui, parent, top, '哨兵');
        this.sentry.row.active = false;
        // Leave enough space for the longest upgrade name, including the +1.
        this.research = statusRow(ui, parent, top, '研究', 180);
        this.research.row.active = false;
        const track = nodeAt(this.sentry.row, '持续时间', textLeft, 20, textWidth, 2).addComponent(Graphics);
        track.fillColor = color('#405269');
        track.rect(0, -2, textWidth, 2);
        track.fill();
        this.timer = nodeAt(track.node, '剩余时间', 0, 0, textWidth, 2).addComponent(Graphics);
    }

    update(model: Defense, dt: number) {
        // Rebuilding the HUD during a resize or upgrade must not re-announce active effects.
        const highlight = dt > 0 || model.time === 0;
        const kind = model.hasRolledEvent ? model.eventKind : undefined;
        if (kind !== this.kind) {
            this.kind = kind;
            if (kind) this.event.show(eventStatus[kind], highlight);
            else this.event.row.active = false;
            const y = this.event.row.position.y - (kind ? statusHeight + statusGap : 0);
            this.sentry.row.setPosition(10, y);
        }
        this.event.fade(dt);
        const { modifier, recentResearch } = model.accessories;
        const hasModifier = modifier && modifier.until > model.time;
        if (recentResearch && recentResearch.until > model.time) {
            const y = this.sentry.row.position.y - (hasModifier ? statusHeight + statusGap : 0);
            if (this.research.row.position.y !== y) this.research.row.setPosition(10, y);
            if (this.latestResearch !== recentResearch) {
                this.latestResearch = recentResearch;
                this.research.show({ text: recentResearch.name + ' +1', ...gain }, highlight);
            }
            this.research.fade(dt);
        } else if (this.latestResearch) {
            this.latestResearch = undefined;
            this.research.row.active = false;
        }

        if (!hasModifier) {
            if (this.active) {
                this.active = undefined;
                this.sentry.row.active = false;
            }
            return;
        }
        if (this.active !== modifier) {
            this.active = modifier;
            const style = modifier.positive ? gain : loss;
            this.sentry.show({ text: '全军' + modifier.name, ...style }, highlight);
            this.timer.clear();
            this.timer.fillColor = color(style.tint);
            this.timer.rect(0, -2, textWidth, 2);
            this.timer.fill();
        }
        this.sentry.fade(dt);
        this.timer.node.setScale((modifier.until - model.time) / modifier.duration, 1, 1);
    }
}

export class BattleObjectivePanel {
    private readonly active: Node;
    private readonly success: Node;
    private readonly cooldown: Node;
    private readonly reward: Node;
    private readonly rewardValue: Label;
    private readonly title: Label;
    private readonly progress: Label;
    private readonly percentage: Label;
    private readonly ring: Graphics;
    private readonly countdown: Label;
    private percent = -1;

    constructor(ui: Visuals, parent: Node, top: number) {
        const height = 52;
        const middle = height / 2;
        const root = nodeAt(parent, '战场任务', 335, top, 195, height);
        ui.panel(root, 'slot', 0, 0, 195, height, '#a1b9e4dc');
        const content = nodeAt(root, '任务内容', 5, 0, 186, height);
        this.active = nodeAt(content, '任务进度', 0, 0, 128, height);
        this.ring = nodeAt(this.active, '进度圆环', 17, middle, 34, 34, 0.5, 0.5).addComponent(Graphics);
        this.percentage = label(this.active, '', 17, middle, 29, 10, AMBER, true, true, 1);
        this.title = label(this.active, '', 39, middle - 11, 89, 14, AMBER, false, true, 2);
        this.progress = label(this.active, '', 39, middle + 11, 89, 14, INK, false, true, 2);

        this.success = nodeAt(content, '任务成功', 0, 0, 128, height);
        ui.icon(this.success, 'spark', 14, middle, 15);
        label(this.success, '任务成功！', 75, middle, 103, 17, AMBER, true, true, 2);

        this.reward = nodeAt(content, '任务矿物奖励', 132, 0, 54, height);
        ui.icon(this.reward, 'ore', 8, middle, 16);
        this.rewardValue = label(this.reward, '', 19, middle, 35, 14, INK, false, true, 2);

        this.cooldown = nodeAt(content, '下一任务倒计时', 17, 0, 152, height);
        label(this.cooldown, '下个任务剩余', 0, middle, 82, 13, BLUE, false, true, 2);
        ui.icon(this.cooldown, 'clock', 93, middle, 14);
        this.countdown = label(this.cooldown, '', 105, middle, 47, 14, INK, false, true, 2);
    }

    refresh(task: Defense['objective'], flash: boolean) {
        const seconds = Math.ceil(task.cooldown);
        this.active.active = !flash && seconds === 0;
        this.success.active = flash;
        this.cooldown.active = !flash && seconds > 0;
        this.reward.active = !this.cooldown.active;
        if (this.cooldown.active) {
            this.countdown.string = [Math.floor(seconds / 60), seconds % 60]
                .map(value => String(value).padStart(2, '0')).join(':');
            return;
        }
        this.rewardValue.string = inventory(task.ore);
        this.rewardValue.color = color(flash ? AMBER : INK);
        if (flash) return;
        this.title.string = task.label;
        this.progress.string = amount(task.progress) + '/' + amount(task.goal);
        const percent = Math.min(100, Math.floor(task.progress / task.goal * 100));
        if (percent === this.percent) return;
        this.percent = percent;
        this.percentage.string = percent + '%';
        const ring = this.ring;
        ring.clear();
        ring.lineWidth = 2;
        ring.strokeColor = color('#65728a');
        ring.circle(0, 0, 15);
        ring.stroke();
        if (percent > 0) {
            ring.strokeColor = color(AMBER);
            ring.arc(0, 0, 15, Math.PI / 2, Math.PI / 2 + percent / 100 * Math.PI * 2, false);
            ring.stroke();
        }
    }
}
