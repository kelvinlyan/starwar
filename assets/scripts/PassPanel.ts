import { Node } from 'cc';
import { passRewards, passSummary, PassTrack, passTracks } from './Rewards';
import { amount, button, buttonLabel, INK, label, MINT, MUTED, nodeAt, paymentButtons, Visuals } from './Visuals';

const top = 282;
const claimWidth = 116;
function passLayout(navTop: number) {
    const h = navTop - top - 14;
    return { h, pitch: h / Math.max(3, Math.floor(h / 158)) };
}

// Preserve the reward at the center when resizing changes both the row height and visible count.
export function passCursor(navTop: number, offset: number) {
    const { h, pitch } = passLayout(navTop);
    return (offset + h / 2) / pitch;
}

export function passPanel(ui: Visuals, root: Node, navTop: number, scale: number, cursor: number | undefined,
    best: number, claims: Set<string>, claim: (wave: number, track: PassTrack) => void) {
    const summary = passSummary(best, claims);
    ui.panel(root, 'titleBar', 14, 218, 512, 55);
    ui.icon(root, 'medal', 111, 245, 33);
    label(root, '回合', 265, 245, 88, 16, MUTED, true);
    ui.icon(root, 'video', 419, 245, 38);
    const { h, pitch } = passLayout(navTop);
    const focus = summary.first >= 0 ? summary.first : Math.max(0, passRewards.findIndex(row => row.wave === summary.next));
    const centerOn = (at: number) => Math.min(pitch * passRewards.length - h, Math.max(0, at * pitch - h / 2));
    const initial = centerOn(focus + 0.5);
    const { scroll, content } = ui.scroll(root, '通行证奖励', 15, top, 510, h, pitch * passRewards.length,
        cursor === undefined ? initial : centerOn(cursor), scale);

    function createRow(index: number) {
        const reward = passRewards[index];
        const reached = best >= reward.wave;
        const cy = pitch / 2;
        const cardH = Math.min(pitch - 8, 213);
        const row = nodeAt(content, '通行证第 ' + reward.wave + ' 回合', 0, index * pitch, 498, pitch);
        const y = cy - cardH / 2;
        ui.panel(row, reached ? 'blue' : 'slot', 199, cy - 23, 103, 46);
        label(row, '第 ' + reward.wave + ' 回合', 250, cy, 94, 16, reached ? INK : MUTED, true, true);
        for (const track of passTracks) {
            const ad = track === 'ad';
            const x = ad ? 310 : 2;
            const claimed = claims.has(reward.wave + ':' + track);
            const ready = reached && !claimed;
            const gold = reward.kind === 'gold';
            const bg = ui.panel(row, claimed ? 'disabled' : ad ? 'goldReward' : 'silverReward', x, y,
                187, cardH, ready ? undefined : '#abb9c7');
            const iconSize = Math.min(71, cardH * 0.33);
            ui.icon(row, gold ? 'coin' : 'plan', x + 94, cy - cardH * 0.22, iconSize).grayscale = claimed;
            label(row, (gold ? '金币' : '图纸') + ' ×' + amount(reward[track]), x + 94, cy + cardH * 0.05,
                164, 17, INK, true, true);
            const actionY = cy + cardH * 0.28;
            if (ready) {
                const style = paymentButtons[track];
                const actionX = x + 94;
                ui.panel(row, style, actionX - claimWidth / 2, actionY - 19, claimWidth, 38);
                // The padded video tile has about 15 visible pixels at this size.
                if (ad) ui.icon(row, 'video', actionX, actionY - 1, 26);
                else buttonLabel(row, '领取', actionX, actionY - 1, claimWidth - 15, 15, style);
                button(row, '第 ' + reward.wave + ' 回合' + (ad ? '广告' : '免费') + '奖励',
                    x, y, 187, cardH, () => claim(reward.wave, track), bg);
            } else {
                ui.icon(row, claimed ? 'check' : 'lock', x + 56, actionY, 19);
                label(row, claimed ? '已领取' : '未解锁', x + 108, actionY, 79, 15, claimed ? MINT : MUTED, true, true);
            }
        }
        return row;
    }

    // Only instantiate the visible rewards and one extra row on either side.
    // A touch remains bound to its original wave even when the rail is dragged rapidly.
    const rows = new Map<number, Node>();
    let previous = -1;
    const visible = () => {
        const topRow = Math.max(0, Math.floor(scroll.getScrollOffset().y / pitch));
        if (topRow === previous) return;
        previous = topRow;
        const first = Math.max(0, topRow - 1);
        const end = Math.min(passRewards.length, topRow + Math.ceil(h / pitch) + 2);
        for (const [i, row] of rows) {
            if (i >= first && i < end) continue;
            row.active = false;
            row.destroy();
            rows.delete(i);
        }
        for (let i = first; i < end; i++) if (!rows.has(i)) rows.set(i, createRow(i));
    };
    content.on(Node.EventType.TRANSFORM_CHANGED, visible);
    visible();

    return scroll;
}
