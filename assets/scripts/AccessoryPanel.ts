import { Canvas, EventTouch, Node, UITransform, Vec3 } from 'cc';
import { accessoryCooldown, accessoryKeys, accessoryLimit, accessoryMaxLevel, accessorySpec, AccessoryKey } from './Accessories';
import { AccessoryCollection, craftAdLimit } from './AccessoryCollection';
import { drawAccessoryIcon } from './AccessoryIcons';
import { diamondDrawPrice } from './FragmentCollection';
import { AMBER, BLUE, INK, MINT, MUTED, color, label, nodeAt, paymentButtons, statValue, Visuals } from './Visuals';

type Change = (action: () => boolean, sound?: 'tap' | 'upgrade', price?: number) => boolean;
type Rewards = ReturnType<AccessoryCollection['draw']>;
export type AccessoryView = { selected?: AccessoryKey };

export function accessoryPanel(ui: Visuals, parent: Node, height: number, navTop: number,
    collection: AccessoryCollection, change: Change, crafting: boolean,
    select: (crafting: boolean) => void, ad: (receive: () => void) => void,
    present: (rewards: Rewards, chips: number, machine: Node) => void, diamonds: () => number,
    view: AccessoryView, cooldownReduction = 0) {
    ui.tabPair(parent, 87, [['哨兵', 'sentry_hub'], ['制作', 'chip']], crafting ? 1 : 0, i => select(i === 1));

    let page: Node, machine: Node;
    const render = () => {
        if (page) { page.active = false; page.destroy(); }
        page = nodeAt(parent, crafting ? '制作台' : '哨兵仓库', 0, 0, 540, navTop);
        if (crafting) workshop();
        else roster();
    };

    function details(key: AccessoryKey) {
        view.selected = key;
        const level = collection.level(key), spec = accessorySpec(key, level);
        const interval = (tier: number) => statValue(accessoryCooldown(key, tier, cooldownReduction));
        const y = (height - 646) / 2;
        const modal = ui.overlay(parent, '哨兵详情', 540, height, [38, y, 464, 646], () => { view.selected = undefined; });
        const root = nodeAt(modal, '等级详情', 38, y, 464, 646);
        ui.dialogTitle(root, spec.name, 0, 0, 464);
        label(root, level ? 'Lv.' + level : '未激活', 30, 37, 76, 17, level ? AMBER : MUTED, false, true);
        drawAccessoryIcon(ui, root, key, 232, 121, 111);
        ui.panel(root, 'slot', 20, 183, 424, 76);
        label(root, interval(level) + ' 秒 / 次', 232, 204, 340, 17, BLUE, true, true);
        label(root, spec.description, 232, 233, 400, 17, INK, true);
        label(root, '各级效果', 232, 282, 260, 18, BLUE, true, true);
        for (let i = 1; i <= accessoryMaxLevel; i++) {
            const row = 300 + (i - 1) * 39;
            const info = accessorySpec(key, i);
            const tint = i <= level ? MINT : MUTED;
            ui.panel(root, i === level ? 'card' : 'slot', 20, row, 424, 35);
            label(root, 'Lv.' + i, 55, row + 17, 55, 16, i === level ? AMBER : tint, true, true);
            label(root, interval(i) + ' 秒 · ' + info.description, 93, row + 17, 339, 15, tint);
        }
        ui.fragmentUpgrade(root, 646, level, collection.fragments(key), collection.upgradeCost(key), '升级哨兵', () => {
            if (!change(() => collection.upgrade(key), 'upgrade')) return;
            modal.active = false;
            modal.destroy();
            render();
            details(key);
        });
    }

    function roster() {
        const slots = collection.equipped;
        const trayTop = 157, socketTop = trayTop + 48, trayBottom = socketTop + 91 + 14;
        const socketLeft = 30, gap = 8;
        const stride = (540 - 2 * socketLeft + gap) / accessoryLimit;
        const socketWidth = stride - gap;
        const listTop = trayBottom + 48;
        const rowHeight = Math.floor((navTop - listTop - 6) / 3);
        ui.panel(page, 'card', 14, trayTop, 512, trayBottom - trayTop);
        label(page, '已装配', 28, trayTop + 24, 200, 19, INK, false, true);
        label(page, slots.length + '/' + accessoryLimit, 474, trayTop + 24, 72, 18, MINT, true, true);
        const faces: ReturnType<Visuals['panel']>[] = [];
        const camera = parent.parent!.getComponent(Canvas)!.cameraComponent!;
        const transform = page.getComponent(UITransform)!;
        const toLocal = (e: EventTouch) => {
            // On tall screens the fixed-width viewport extends beyond the design canvas.
            const p = e.getLocation();
            return transform.convertToNodeSpaceAR(camera.screenToWorld(new Vec3(p.x, p.y, 0)));
        };
        let finger: number | null | undefined;
        function bind(key: AccessoryKey, socket: boolean, x: number, y: number, w: number, h: number) {
            const hit = nodeAt(page, (socket ? '孔位 · ' : '列表 · ') + accessorySpec(key, 1).name, x, y, w, h);
            let start: Vec3 | undefined, ghost: Node | undefined;
            const target = (p: Vec3) => {
                const i = Math.floor((p.x - socketLeft + gap / 2) / stride);
                return i >= 0 && i < accessoryLimit && -p.y >= socketTop - 12 && -p.y <= trayBottom ? i : -1;
            };
            const highlight = (index: number) => faces.forEach((face, i) => {
                ui.skin(face, i === index ? 'blue' : 'slot', socketWidth, 91);
            });
            hit.on(Node.EventType.TOUCH_START, (e: EventTouch) => {
                if (finger != null) return;
                finger = e.getID();
                start = toLocal(e);
            });
            hit.on(Node.EventType.TOUCH_MOVE, (e: EventTouch) => {
                if (!start || finger !== e.getID() || !collection.level(key)) return;
                const p = toLocal(e);
                if (!ghost && Vec3.distance(p, start) < 8) return;
                if (!ghost) ghost = drawAccessoryIcon(ui, page, key, 0, 0, 80).node;
                ghost.setPosition(p.x, p.y, 0);
                highlight(target(p));
            });
            // Creator delivers TOUCH_CANCEL when the release is outside the source tile.
            const release = (e: EventTouch) => {
                if (!start || finger !== e.getID()) return;
                const p = toLocal(e), tap = !ghost && Vec3.distance(p, start) < 8;
                finger = start = undefined;
                if (tap) { details(key); return; }
                if (!ghost) return;
                ghost.destroy();
                ghost = undefined;
                highlight(-1);
                const index = target(p);
                if (index >= 0) {
                    if (change(() => collection.equip(key, index))) render();
                } else if (socket && -p.y > trayBottom && -p.y < navTop && p.x >= 0 && p.x < 540) {
                    if (change(() => collection.unequip(key))) render();
                }
            };
            hit.on(Node.EventType.TOUCH_END, release);
            hit.on(Node.EventType.TOUCH_CANCEL, release);
        }
        for (let i = 0; i < accessoryLimit; i++) {
            const key = collection.loadout[i], x = socketLeft + i * stride;
            const center = x + socketWidth / 2;
            faces.push(ui.panel(page, 'slot', x, socketTop, socketWidth, 91));
            if (key) {
                drawAccessoryIcon(ui, page, key, center, socketTop + 34, 62);
                label(page, 'Lv.' + collection.level(key), center, socketTop + 74, 68, 15, MINT, true, true);
                bind(key, true, x, socketTop, socketWidth, 91);
            } else label(page, '＋', center, socketTop + 45, 55, 26, MUTED, true);
        }
        label(page, '哨兵列表', 28, trayBottom + 24, 200, 19, INK, false, true);
        label(page, '拖动上阵或下阵', 455, trayBottom + 24, 135, 15, MUTED, true);
        const visibleKeys = accessoryKeys.filter(key => collection.inPool(key) || collection.level(key) || collection.fragments(key));
        visibleKeys.sort((a, b) => collection.level(b) - collection.level(a));
        visibleKeys.forEach((key, i) => {
            const x = 14 + i % 5 * 104, y = listTop + Math.floor(i / 5) * rowHeight;
            const level = collection.level(key), equipped = slots.includes(key);
            const h = rowHeight - 8;
            ui.panel(page, equipped ? 'card' : 'slot', x, y, 96, h);
            if (level) label(page, 'Lv.' + level, x + 9, y + 16, 56, 14, MINT, false, true);
            else ui.icon(page, 'lock', x + 17, y + 16, 17);
            const cost = collection.upgradeCost(key);
            const ready = cost > 0 && collection.fragments(key) >= cost;
            if (equipped) ui.icon(page, 'check', x + (ready ? 57 : 78), y + 16, 18);
            if (ready) ui.icon(page, 'alert', x + 78, y + 17, 18);
            const sprite = drawAccessoryIcon(ui, page, key, x + 48, y + (h - 31) / 2, Math.min(86, h - 82));
            if (!level) sprite.color = color('#bccbdb');
            label(page, accessorySpec(key, level).name, x + 48, y + h - 45, 89, 15, level ? INK : MUTED, true, true);
            ui.fragmentProgress(page, collection.fragments(key), cost, x + 6, y + h - 31, 84, 24);
            bind(key, false, x, y, 96, h);
        });
    }

    function workshop() {
        const used = collection.dailyUsed(), left = 1 + craftAdLimit - used;
        const count = collection.batchSize, full = !collection.availableDraws;
        const bottom = navTop - 96;
        ui.panel(page, 'card', 14, 157, 512, bottom - 171);
        const machineTop = 171, machineBottom = bottom - 28;
        machine = ui.icon(page, 'fabricator', 270, (machineTop + machineBottom) / 2,
            Math.min(400, machineBottom - machineTop)).node;
        const produce = (pick: () => Rewards, price = 0) => {
            const tickets = collection.tickets;
            let rewards: Rewards = [];
            if (!change(() => {
                rewards = pick();
                return rewards.length > 0;
            }, 'upgrade', price)) return;
            render();
            present(rewards, tickets - collection.tickets, machine);
        };
        const compactAction = ui.compactPaymentGroup(page, '制作', bottom, full);
        if (!compactAction) return;
        if (used && left) {
            compactAction(14, left + '/' + craftAdLimit, paymentButtons.ad, '广告制作',
                () => ad(() => produce(() => collection.craftDaily(true))), 'video');
        } else if (!used) {
            compactAction(14, '免费', paymentButtons.free, '免费制作', () => produce(() => collection.craftDaily(false)));
        } else {
            compactAction(14, '今日已用完', 'steel', '每日制作');
        }
        if (count > 0) {
            compactAction(172, String(count), paymentButtons.chip, '芯片制作',
                () => produce(() => collection.draw(count)), 'chip');
        } else {
            const craft = diamonds() >= diamondDrawPrice
                ? () => produce(() => collection.drawWithDiamonds(), diamondDrawPrice)
                : undefined;
            compactAction(172, String(diamondDrawPrice), paymentButtons.diamonds, '钻石制作', craft, 'diamond');
        }
    }

    render();
    if (!crafting && view.selected) details(view.selected);
}

