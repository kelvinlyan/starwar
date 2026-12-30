import type { Node } from 'cc';
import { archiveTokenIcon } from './Archives';
import { battlefieldWidth as WIDTH } from './Defense';
import { AMBER, ArtKey, INK, inventory, label, MINT, nodeAt, Visuals } from './Visuals';
import { accessorySpec, type AccessoryKey } from './Accessories';

const rewardIcons = {
    gold: ['金币', 'coin'],
    blueprints: ['图纸', 'plan'],
    tickets: ['芯片', 'chip'],
    diamonds: ['钻石', 'diamond'],
    archiveTokens: ['密钥', archiveTokenIcon],
} as const satisfies Record<string, readonly [string, ArtKey]>;

type Resource = keyof typeof rewardIcons;
export type RewardAmounts = Partial<Record<Resource, number>>;

export function hasRewards(rewards: RewardAmounts) {
    return Object.values(rewards).some(value => value > 0);
}

type RewardItem = { name: string; icon: ArtKey; amount: number };
const columns = 5, pitch = 92, rowHeight = 112;

export function resourceItems(rewards: RewardAmounts): RewardItem[] {
    const keys = (Object.keys(rewardIcons) as Resource[]).filter(key => (rewards[key] ?? 0) > 0);
    return keys.map(key => {
        const [name, icon] = rewardIcons[key];
        return { name, icon, amount: rewards[key]! };
    });
}

export function rewardTiles(ui: Visuals, parent: Node, top: number, items: RewardItem[]) {
    return items.map((item, i) => {
        const row = Math.floor(i / columns);
        const count = Math.min(columns, items.length - row * columns);
        const x = WIDTH / 2 + (i % columns - (count - 1) / 2) * pitch;
        const y = top + row * rowHeight;
        const tile = nodeAt(parent, item.name, x - 42, y, 84, 104);
        ui.panel(tile, 'slot', 0, 0, 84, 104);
        const icon = ui.icon(tile, item.icon, 42, 32, 54);
        label(tile, item.name, 42, 68, 82, 14, INK, true);
        label(tile, '×' + inventory(item.amount), 42, 89, 80, 17, MINT, true, true);
        return { tile, icon, x, y: y + 32 };
    });
}

export function rewardPopup(ui: Visuals, parent: Node, height: number, name: string, title: string,
    items: RewardItem[], dismiss: () => void) {
    const w = Math.max(352, 28 + pitch * Math.min(columns, items.length));
    const h = 90 + rowHeight * Math.ceil(items.length / columns);
    const y = (height - h) / 2;
    const modal = ui.overlay(parent, name, WIDTH, height, [(WIDTH - w) / 2, y, w, h], dismiss);
    const content = nodeAt(modal, '奖励内容', 0, 0, WIDTH, height);
    label(content, title, WIDTH / 2, y + 36, w - 42, 23, AMBER, true, true);
    const tiles = rewardTiles(ui, content, y + 67, items);
    return { modal, content, tiles };
}

export function showReward(ui: Visuals, parent: Node, height: number, rewards: RewardAmounts, close: () => void,
    fragment?: AccessoryKey) {
    if (fragment) {
        const name = accessorySpec(fragment, 1).name;
        rewardPopup(ui, parent, height, '奖励弹窗', '获得哨兵碎片', [{ name, icon: `sentry_${fragment}`, amount: 1 }], close);
    } else rewardPopup(ui, parent, height, '奖励弹窗', '获得奖励', resourceItems(rewards), close);
}
