import { Node, tween, UIOpacity, UITransform, Vec3 } from 'cc';
import { archiveKeys, archiveMaxLevel, archiveSpec, archiveTokenIcon } from './Archives';
import type { ArchiveCollection, ArchiveKey } from './Archives';
import { dailyAdLimit, diamondDrawPrice } from './FragmentCollection';
import { rewardPopup } from './RewardPanel';
import { AMBER, BLUE, INK, MINT, MUTED, button, color, label, nodeAt, paymentButtons, Visuals } from './Visuals';

type Change = (action: () => boolean, sound: 'upgrade' | 'reward', price?: number) => boolean;
type Rewards = ReturnType<ArchiveCollection['draw']>;
export type ArchiveView = { selected?: ArchiveKey; rewards?: Rewards };

export function archivePanel(ui: Visuals, parent: Node, height: number, navTop: number,
    collection: ArchiveCollection, change: Change, ad: (receive: () => void) => void,
    diamonds: () => number, view: ArchiveView) {
    let page: Node;

    function details(key: ArchiveKey) {
        view.selected = key;
        const level = collection.level(key);
        const { name, icon } = archiveSpec(key, level || 1);
        const h = 366 + archiveMaxLevel * 56, top = (height - h) / 2;
        const modal = ui.overlay(parent, '档案详情', 540, height, [38, top, 464, h], () => { view.selected = undefined; });
        const root = nodeAt(modal, name, 38, top, 464, h);
        ui.dialogTitle(root, name, 0, 0, 464);
        label(root, level ? 'Lv.' + level : '未激活', 30, 37, 76, 17, level ? AMBER : MUTED, false, true);
        ui.icon(root, icon, 232, 116, 90);
        label(root, '激活后永久生效', 232, 179, 340, 17, BLUE, true, true);
        for (let i = 1; i <= archiveMaxLevel; i++) {
            const y = 201 + (i - 1) * 56;
            ui.panel(root, level === i ? 'card' : 'slot', 20, y, 424, 52);
            label(root, 'Lv.' + i, 55, y + 26, 55, 16, level === i ? AMBER : i <= level ? MINT : MUTED, true, true);
            const effect = label(root, archiveSpec(key, i).description, 93, y + 26, 339, 16, i <= level ? MINT : MUTED);
            effect.enableWrapText = true;
            effect.node.getComponent(UITransform)!.setContentSize(339, 46);
        }
        ui.fragmentUpgrade(root, h, level, collection.fragments(key), collection.upgradeCost(key), '强化档案', () => {
            if (!change(() => collection.upgrade(key), 'upgrade')) return;
            modal.active = false;
            modal.destroy();
            render();
            details(key);
        });
    }

    function draw(pick: () => Rewards, price = 0) {
        let rewards: Rewards = [];
        if (!change(() => {
            rewards = pick();
            return rewards.length > 0;
        }, 'reward', price)) return;
        render();
        view.rewards = rewards;
        showResult(rewards, true);
    }

    function showResult(rewards: Rewards, animate: boolean) {
        const { modal, content, tiles } = rewardPopup(ui, parent, height, '破译结果', '获得档案碎片',
            rewards.map(({ key, amount }) => {
                const { name, icon } = archiveSpec(key, 1);
                return { name, icon, amount };
            }), () => { view.rewards = undefined; });
        if (!animate) return;
        content.active = false;
        const stage = nodeAt(modal, '档案扫描', 0, 0, 540, height);
        const cy = height / 2;
        ui.panel(stage, 'slot', 127, cy - 83, 286, 121, '#89cbef');
        ui.icon(stage, 'manual', 270, cy - 23, 96);
        ui.icon(stage, archiveTokenIcon, 304, cy + 8, 38);
        label(stage, '破译中', 270, cy + 65, 320, 22, BLUE, true, true);
        const beam = ui.icon(stage, 'beam', 270, cy - 71, 180).node;
        beam.setScale(1, 0.28, 1);
        const glow = ui.icon(stage, 'spark', 270, cy - 23, 111).node;
        const flash = glow.addComponent(UIOpacity);
        flash.opacity = 0;
        let revealed = false;
        const reveal = () => {
            if (revealed || !modal.isValid || !modal.activeInHierarchy) return;
            revealed = true;
            stage.active = false;
            content.active = true;
            for (const [i, { tile: card }] of tiles.entries()) {
                const opacity = card.addComponent(UIOpacity);
                opacity.opacity = 0;
                const position = card.position.clone();
                const delay = i * 0.035;
                card.setPosition(position.x, position.y - 15, position.z);
                tween(card).delay(delay).to(0.25, { position }, { easing: 'cubicOut' }).start();
                tween(opacity).delay(delay).to(0.19, { opacity: 255 }).start();
            }
        };
        tween(beam).to(0.57, { position: new Vec3(270, -(cy + 27), 0) }, { easing: 'quadInOut' }).start();
        tween(flash).delay(0.51).to(0.13, { opacity: 150 }).to(0.14, { opacity: 0 }).start();
        tween(stage).delay(0.78).call(reveal).start();
        button(stage, '跳过破译动画', -80, -160, 700, height + 320, reveal);
    }

    function render() {
        if (page) { page.active = false; page.destroy(); }
        page = nodeAt(parent, '档案', 0, 0, 540, navTop);
        const active = archiveKeys.filter(key => collection.level(key) > 0).length;
        label(page, '档案列表', 28, 100, 200, 19, INK, false, true);
        label(page, '已激活 ' + active + '/' + archiveKeys.length, 451, 100, 146, 16, MINT, true, true);

        const bottom = navTop - 96;
        const pitch = (bottom - 130) / Math.ceil(archiveKeys.length / 3);
        const h = pitch - 8;
        archiveKeys.forEach((key, i) => {
            const level = collection.level(key), cost = collection.upgradeCost(key);
            const { name, icon } = archiveSpec(key, level || 1);
            const ready = cost > 0 && collection.fragments(key) >= cost;
            const x = 14 + (i % 3) * 174, y = 124 + Math.floor(i / 3) * pitch;
            const face = ui.panel(page, level ? 'card' : 'slot', x, y, 164, h);
            const size = Math.min(81, h - 66);
            const mark = ui.icon(page, icon, x + 82, y + (h - 55) / 2, size);
            if (!level) mark.color = color('#bccbdb');
            if (level) label(page, 'Lv.' + level, x + 10, y + 17, 43, 14, MINT, false, true, 1.4);
            else ui.icon(page, 'lock', x + 19, y + 18, 17);
            if (ready) ui.icon(page, 'alert', x + 146, y + 17, 18);
            label(page, name, x + 82, y + h - 45, 146, 17, level ? INK : MUTED, true, true);
            ui.fragmentProgress(page, collection.fragments(key), cost, x + 10, y + h - 31, 144, 24);
            button(page, '查看' + name, x, y, 164, h, () => details(key), face);
        });

        const compactAction = ui.compactPaymentGroup(page, '破译', bottom, !collection.availableDraws);
        if (!compactAction) return;
        const used = collection.dailyUsed();
        const left = dailyAdLimit - Math.max(0, used - 1);
        if (used && !left) {
            compactAction(14, '今日已用完', 'steel', '每日破译');
        } else if (used) {
            compactAction(14, left + '/' + dailyAdLimit, paymentButtons.ad, '广告破译',
                () => ad(() => draw(() => collection.drawDaily(true))), 'video');
        } else {
            compactAction(14, '免费', paymentButtons.free, '免费破译',
                () => draw(() => collection.drawDaily(false)));
        }

        if (collection.tokens > 0) {
            compactAction(172, '1', paymentButtons.key, '密钥破译', () => draw(() => collection.draw(1)), archiveTokenIcon);
        } else {
            const decrypt = diamonds() >= diamondDrawPrice
                ? () => draw(() => collection.drawWithDiamonds(), diamondDrawPrice)
                : undefined;
            compactAction(172, String(diamondDrawPrice), paymentButtons.diamonds, '钻石破译', decrypt, 'diamond');
        }
    }

    render();
    if (view.selected) details(view.selected);
    else if (view.rewards) showResult(view.rewards, false);
}
