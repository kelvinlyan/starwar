import { Node } from 'cc';
import { achievements, DailyKey, DailyTasks, RewardKind } from './Rewards';
import { AMBER, ArtKey, BLUE, button, INK, inventory, label, MINT, MUTED, nodeAt, paymentButtons, setFill, styleButtonLabel, Visuals } from './Visuals';

type Goal = {
    icon: ArtKey; name: string; hint: string; goal: number; value: number;
    claimed: boolean; ready: boolean; kind: RewardKind; amount: number;
};

function taskRow(ui: Visuals, parent: Node, data: Goal, y: number, h: number, claim: () => void) {
    const { claimed, ready, value, goal, kind, amount } = data;
    const cy = y + h / 2;
    ui.panel(parent, ready ? 'card' : 'slot', 0, y, 493, h, ready ? '#c1f6ed' : undefined);
    ui.icon(parent, data.icon, 53, cy, 81, Math.min(78, h - 14)).grayscale = claimed;
    label(parent, data.name, 106, cy - 30, 214, 18, INK, false, true);
    label(parent, data.hint, 106, cy - 3, 222, 14, MUTED);
    setFill(ui.meter(parent, 'progress', 105, cy + 19, 122, 14), value / goal);
    label(parent, Math.min(value, goal) + '/' + goal, 277, cy + 25, 90, 14, ready || claimed ? MINT : BLUE, true, true);
    ui.icon(parent, kind === 'gold' ? 'coin' : 'plan', 364, cy - 24, 27);
    label(parent, '+' + inventory(amount), 425, cy - 24, 88, 16, claimed ? MUTED : AMBER, true, true);
    const style = ready ? paymentButtons.free : paymentButtons.disabled;
    const face = ui.panel(parent, style, 339, cy - 2, 137, 46);
    const caption = label(parent, claimed ? '已领取' : ready ? '领取' : '进行中', 407, cy + 20, 116, 16,
        claimed ? MINT : style.text, true, true);
    if (ready) {
        styleButtonLabel(caption, style);
        button(parent, '领取' + data.name, 333, cy - 9, 149, 58, claim, face);
    }
}

export function dailyPanel(ui: Visuals, root: Node, navTop: number, tasks: DailyTasks,
    claim: (key: DailyKey) => void) {
    label(root, '今日目标', 26, 306, 235, 19, INK, false, true);
    label(root, '每日 0 点重置', 439, 306, 153, 15, MUTED, true);
    const top = 328;
    const pitch = (navTop - top - 14) / tasks.missions.length;
    const content = nodeAt(root, '每日进度', 22, top, 497, tasks.missions.length * pitch);
    tasks.missions.forEach((task, i) => taskRow(ui, content, task, i * pitch, pitch - 7, () => claim(task.key)));
}

export function achievementPanel(ui: Visuals, root: Node, navTop: number, best: number, claims: Set<number>,
    offset: number | undefined, scale: number, claim: (wave: number) => void) {
    const pitch = 119;
    const next = achievements.findIndex(goal => !claims.has(goal.wave));
    label(root, '通关里程碑', 26, 306, 248, 19, INK, false, true);
    label(root, '已领取 ' + claims.size + '/' + achievements.length, 435, 306, 162, 15, BLUE, true, true);
    const { scroll, content } = ui.scroll(root, '成就进度', 17, 330, 506, navTop - 346, pitch * achievements.length,
        offset ?? Math.max(0, next - 1) * pitch, scale);
    achievements.forEach((entry, i) => {
        const claimed = claims.has(entry.wave);
        taskRow(ui, content, { ...entry, name: entry.title, goal: entry.wave, value: best, claimed,
            ready: best >= entry.wave && !claimed }, i * pitch, pitch - 7, () => claim(entry.wave));
    });
    return scroll;
}
