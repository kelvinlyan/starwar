import { Label, Node, RichText, ScrollView, Sprite, UIOpacity } from 'cc';
import { Defense, isSoldierKind, SoldierKind, Upgrade, upgrades } from './Defense';
import { AMBER, amount, ArtKey, BLUE, button, ButtonAction, ButtonHold, ButtonSkin, color, INK, label, MINT, nodeAt, paymentButtons, statValue, styleButtonLabel, Visuals } from './Visuals';

export type Tab = 'research' | 'recruit';
type UnitRow = {
    key: SoldierKind; hit: Node; count: Label; stats: RichText; coin: Sprite; price: Label; face: Sprite;
};
type ResearchRow = {
    key: Upgrade; title: Label; value: Label; hit: Node; face: Sprite; price: Label; oilPrice: Label;
    ore: Sprite; oil: Sprite; state?: string;
};
type RecruitRow = {
    root: Node; y: number;
    key: Upgrade; title: Label; detail: Label; icon: Sprite; income?: Sprite;
    hit: Node; face: Sprite; price: Label; oilPrice: Label; ore: Sprite; oil: Sprite; state?: string;
};
const priceWidth = 141;
const researchPriceWidth = 86;
const researchPriceHeight = 52;
const recruitPriceWidth = 110;
const recruitPriceHeight = 52;
const capacityTitle = '人口上限 (+5)';
const permanentPriceHeight = 52;
const permanentIconX = 44;
const permanentIconSize = 54;
const formatLevel = (level: number) => `Lv.${level}`;
// Show the same precision in the wallet and the five-digit gold buttons.
export const upgradeGold = (value: number) => value < 100_000 ? String(Math.floor(value)) : amount(value);

function iconFor(key: Upgrade): ArtKey {
    switch (key) {
        case 'oilUnlock': case 'waveOil': return 'oil';
        case 'waveOre': return 'ore';
        case 'waveGold': return 'coin';
        case 'waveBlueprintChance': return 'plan';
        case 'waveChipChance': return 'chip';
        case 'waveDiamondChance': return 'diamond';
        case 'airDamage': case 'tankDamage': return 'damage';
        case 'airRate': case 'tankRate': return 'rate';
        case 'infantryTraining': case 'infantryMastery': case 'tankTraining':
        case 'tankMastery': case 'airTraining': case 'airMastery': return 'tech';
        case 'infantryTech': return 'rifle';
        case 'tankTech': case 'mechanicalTech': return 'tank2';
        case 'airTech': case 'flightTech': case 'carrierTech': return 'fighter2';
        default: return key;
    }
}

/** One model drives both the permanent upgrades and the in-battle price/lock state. */
export class UpgradeList {
    readonly scroll: ScrollView;
    readonly rowsHeight: number;
    readonly container: Node;
    private unitRows: UnitRow[] = [];
    private researchRows: ResearchRow[] = [];
    private recruitRows: RecruitRow[] = [];

    constructor(private ui: Visuals, root: Node, private model: Defense, tab: Tab, private permanent: boolean,
        keys: readonly Upgrade[], top: number, height: number, offset: number, scale: number, onTap: (key: Upgrade) => boolean | void,
        private inspect?: (key: SoldierKind) => void, private hold?: ButtonHold) {
        const compact = tab === 'research';
        const pitch = permanent && !compact ? height / Math.max(1, Math.floor(height / 80)) : 68;
        const columns = compact ? 2 : 1;
        const isBattleUnlock = (key: Upgrade) => compact && !permanent && upgrades[key].title.startsWith('解锁');
        const unlocks = keys.filter(isBattleUnlock);
        const mainKeys = unlocks.length > 0 ? keys.filter(key => !isBattleUnlock(key)) : keys;
        const orderedKeys = [...mainKeys, ...unlocks];
        const baseRows = compact && !permanent && mainKeys[0] === 'base' ? 1 : 0;
        const mainRows = baseRows + Math.ceil((mainKeys.length - baseRows) / columns);
        const rowAt = (index: number) => {
            if (index < baseRows) return index;
            if (index >= mainKeys.length) return mainRows + index - mainKeys.length;
            return baseRows + Math.floor((index - baseRows) / columns);
        };
        const rowCount = mainRows + unlocks.length;
        const total = this.rowsHeight = Math.round(rowCount * pitch);
        // Keep the draggable rail outside the mask, but toggle it together with its list.
        const title = tab === 'research' ? '研究清单' : '雇佣清单';
        this.container = nodeAt(root, title + '区域', 14, top, 512, height);
        const { scroll, content } = ui.scroll(this.container, title, 0, 0, 512, height, total, offset, scale);
        this.scroll = scroll;
        const gap = compact ? 6 : 0;
        const contentWidth = 512 - (total > height ? 14 : 0);
        const w = (contentWidth - gap) / columns;
        orderedKeys.forEach((key, index) => {
            const fullWidth = index < baseRows || index >= mainKeys.length;
            const x = fullWidth ? 0 : (index - baseRows) % columns * (w + gap);
            const y = rowAt(index) * pitch + 2;
            const purchase = () => onTap(key);
            if (compact) this.addResearchRow(content, key, x, y, fullWidth ? contentWidth : w, pitch - 5, purchase);
            else if (!permanent) this.addRecruitRow(content, key, x, y, w, pitch - 5, purchase);
            else if (isSoldierKind(key)) this.addUnitRow(content, key, x, y, w, pitch - 5, purchase);
        });
        if (total > height) {
            // The mask clips partial rows. Skip rendering the fully hidden rows without
            // disabling nodes which may still own the current finger's scroll gesture.
            const visibility = content.children.map(node => node.addComponent(UIOpacity));
            const updateVisible = () => {
                const top = scroll.getScrollOffset().y;
                const first = Math.floor(top / pitch);
                const pastLast = Math.ceil((top + height) / pitch);
                for (let i = 0; i < visibility.length; i++) {
                    const row = rowAt(i);
                    visibility[i].opacity = row >= first && row < pastLast ? 255 : 0;
                }
            };
            content.on(Node.EventType.TRANSFORM_CHANGED, updateVisible);
            updateVisible();
        }
        this.refresh();
    }

    private addUnitRow(parent: Node, key: SoldierKind, x: number, y: number, w: number, h: number, purchase: ButtonAction) {
        const { ui, inspect } = this;
        const name = upgrades[key].title.split(' · ')[1];
        const root = nodeAt(parent, name, x, y, w, h);
        const bx = w - priceWidth - 10;
        const by = (h - permanentPriceHeight) / 2;
        const center = h / 2;
        const titleY = center - 11;
        ui.panel(root, 'card', 0, 0, w, h);
        this.addIcon(root, key, permanentIconX, center, permanentIconSize);
        label(root, name, 85, titleY, bx - 175, 18, INK, false, true);
        const count = label(root, '', bx - 47, titleY, 86, 15, BLUE, true, true);
        const stats = nodeAt(root, '兵种属性', 85, titleY + 26, bx - 91, 24, 0, 0.5).addComponent(RichText);
        stats.fontFamily = count.fontFamily;
        stats.fontSize = 15;
        stats.lineHeight = 19;
        stats.fontColor = color(MINT);
        stats.handleTouchEvent = false;

        const face = ui.panel(root, 'steel', bx, by, priceWidth, permanentPriceHeight);
        const coin = ui.icon(root, 'coin', bx + priceWidth / 2 - 36, center, 21);
        const price = label(root, '', bx + priceWidth / 2 + 11, center - 1, 86, 17, INK, true, true);
        const left = bx - 4, top = by - 4;
        const right = bx + priceWidth + 4, bottom = by + permanentPriceHeight + 4;
        const hit = button(root, '升级' + name, left, top, right - left, bottom - top, purchase, face, this.hold);
        if (inspect) {
            const open = () => inspect(key);
            const inspectTitle = '查看' + name + '详情';
            button(root, inspectTitle, 0, 0, left, h, open);
            button(root, inspectTitle, right, 0, w - right, h, open);
            button(root, inspectTitle, left, 0, right - left, top, open);
            button(root, inspectTitle, left, bottom, right - left, h - bottom, open);
        }
        this.unitRows.push({ key, hit, count, stats, coin, price, face });
    }

    private addResearchRow(parent: Node, key: Upgrade, x: number, y: number, w: number, h: number, purchase: ButtonAction) {
        const { ui } = this;
        const name = upgrades[key].title;
        const root = nodeAt(parent, name, x, y, w, h);
        const bx = w - researchPriceWidth - 8;
        const by = (h - researchPriceHeight) / 2;
        ui.panel(root, 'slot', 0, 0, w, h);
        const showBaseIcon = !this.permanent && key === 'base';
        const textX = showBaseIcon ? 68 : 11;
        if (showBaseIcon) ui.icon(root, 'hq', 34, h / 2, 48);
        const title = label(root, name, textX, h / 2 - 11, bx - textX - 7, 17, INK, false, true);
        const value = label(root, '', textX, h / 2 + 11, bx - textX - 7, 15, BLUE);
        const face = ui.panel(root, 'steel', bx, by, researchPriceWidth, researchPriceHeight);
        const ore = ui.icon(root, this.permanent ? 'coin' : 'ore', bx + 17, h / 2, 17);
        const oil = ui.icon(root, 'oil', bx + 17, h / 2, 17);
        const price = label(root, '', bx + 51, h / 2, 58, 16, INK, true, true);
        const oilPrice = label(root, '', bx + 51, h / 2 + 11, 58, 16, INK, true, true);
        const hit = button(root, '购买' + name, bx - 3, by - 3, researchPriceWidth + 6, researchPriceHeight + 6, purchase, face, this.hold);
        this.researchRows.push({ key, title, value, hit, face, price, oilPrice, ore, oil });
    }

    private addIcon(root: Node, key: Upgrade, x: number, y: number, size: number) {
        this.ui.panel(root, 'slot', x - size / 2 - 4, y - size / 2 - 4, size + 8, size + 8);
        return this.ui.icon(root, iconFor(key), x, y, size);
    }

    private addRecruitRow(parent: Node, key: Upgrade, x: number, y: number, w: number, h: number, purchase: ButtonAction) {
        const { ui, model, inspect } = this;
        const soldier = isSoldierKind(key);
        const capacity = key === 'capacity';
        const worker = key === 'miner' || key === 'driller';
        const name = capacity ? capacityTitle : soldier ? upgrades[key].title.split(' · ')[1] : upgrades[key].title;
        const root = nodeAt(parent, name, x, y, w, h);
        const bx = w - recruitPriceWidth - 8;
        const by = (h - recruitPriceHeight) / 2;
        const cy = h / 2;
        ui.panel(root, 'slot', 0, 0, w, h);

        const icon = ui.icon(root, worker ? `work_${key}_0` : iconFor(key),
            capacity ? 21 : 47, capacity ? cy - 11 : cy, capacity ? 21 : 56);
        const start = capacity ? 35 : 94;
        const title = label(root, name, start, cy - 11, bx - start - 62, 17, INK, false, true);
        const detailX = capacity ? 12 : worker ? start + 21 : start;
        const detail = label(root, '', detailX, cy + 11, bx - detailX - 62, 15, BLUE);
        const income = worker ? ui.icon(root, key === 'miner' ? 'ore' : 'oil', start + 8, cy + 11, 16) : undefined;
        if (!capacity) {
            const population = soldier ? model.unitCombatStats(key).population : 1;
            ui.icon(root, 'capacity', bx - 42, cy, 18);
            label(root, String(population), bx - 30, cy, 23, 15, MINT, false, true);
        }
        const face = ui.panel(root, 'steel', bx, by, recruitPriceWidth, recruitPriceHeight);
        const ore = ui.icon(root, 'ore', bx + 18, cy, 17);
        const oil = ui.icon(root, 'oil', bx + 18, cy, 17);
        const price = label(root, '', bx + 63, cy, 68, 16, INK, true, true);
        const oilPrice = label(root, '', bx + 64, cy + 11, 68, 16, INK, true, true);
        if (soldier && inspect) button(root, '查看' + name + '详情', 0, 0, bx - 6, h, () => inspect(key), icon);
        const hit = button(root, capacity ? '扩充人口' : '雇佣' + name, bx - 3, by - 3, recruitPriceWidth + 6, recruitPriceHeight + 6, purchase, face, this.hold);
        this.recruitRows.push({ root, y, key, title, detail, icon, income, hit, face, price, oilPrice, ore, oil });
    }

    private rifleOnly = false;
    showRifleOnly(only: boolean, limitHiring: boolean) {
        this.rifleOnly = only && limitHiring;
        for (const row of this.recruitRows) {
            const { root } = row;
            root.active = !only || row.key === 'rifle';
            root.setPosition(root.position.x, -(only ? this.recruitRows[0].y : row.y));
        }
    }

    purchaseButton(key: Upgrade) {
        const row = this.researchRows.find(row => row.key === key) ?? this.recruitRows.find(row => row.key === key)
            ?? this.unitRows.find(row => row.key === key);
        return row && { hit: row.hit, face: row.face };
    }

    refresh() {
        const { model } = this;
        for (const row of this.researchRows) this.refreshResearch(row);
        for (const row of this.recruitRows) this.refreshRecruit(row);
        for (const row of this.unitRows) {
            const level = model.unitUpgrades[row.key] ?? 0;
            const cap = model.unitUpgradeLimit(row.key);
            const cost = model.unitUpgradeCost(row.key);
            const { damage, target } = model.unitCombatStats(row.key);
            const capped = level >= cap;
            const requirement = model.unitUnlockReason(row.key);
            const enabled = !requirement && !capped && model.ore >= cost;
            row.count.string = formatLevel(level);
            const targetText = target.replace(' / ', '/').replace('地面', `<color=${BLUE}>地面</color>`);
            row.stats.string = requirement ? `<color=${AMBER}>${requirement}</color>` : `攻击力 ${statValue(damage)} ${targetText}`;
            row.price.string = requirement ? '锁定' : capped ? '已达上限' : upgradeGold(cost);
            this.stylePrice(row.face, paymentButtons.gold, enabled, priceWidth, permanentPriceHeight, row.price);
            const showCost = !requirement && !capped;
            row.coin.node.active = showCost;
            const { x, y } = row.face.node.position;
            row.price.node.setPosition(x + (showCost ? 11 : 0), y + 1);
        }
    }

    private refreshRecruit(row: RecruitRow) {
        const { model } = this;
        const { key } = row;
        const worker = key === 'miner' || key === 'driller';
        const count = worker ? model.workerCount(key) : model.levels[key];
        const rate = worker ? model.workerRate(key) : 0;
        const stats = isSoldierKind(key) ? model.unitCombatStats(key) : undefined;
        const { ore, oil } = model.cost(key);
        const gate = model.gate(key);
        if (worker && count && !gate) {
            const cycle = Math.floor(model.time * 8) % 8;
            row.icon.spriteFrame = this.ui.frame(`work_${key}_${cycle}`);
        }
        const enabled = !(this.rifleOnly && key === 'rifle' && count > 0) && !model.blockage(key);
        const state = [count, rate, stats?.damage, ore, oil, gate, enabled, model.capacity].join('|');
        if (row.state === state) return;
        row.state = state;

        const capacity = key === 'capacity';
        const name = capacity ? capacityTitle : stats ? upgrades[key].title.split(' · ')[1] : upgrades[key].title;
        row.title.string = count > 0 && !capacity ? `${name} (×${count})` : name;
        row.detail.string = gate || (capacity ? String(model.capacity)
            : stats ? `攻击力 ${statValue(stats.damage)}   ${stats.target.replace(' / ', '/')}` : '+' + statValue(rate) + '/s');
        row.detail.color = color(gate ? AMBER : BLUE);
        row.icon.grayscale = !!gate;
        if (row.income) row.income.node.active = !gate;

        const free = ore === 0 && oil === 0;
        const showCost = !gate && !free;
        const dual = showCost && ore > 0 && oil > 0;
        const plate = free ? paymentButtons.free : capacity ? paymentButtons.research : paymentButtons.recruit;
        this.stylePrice(row.face, plate, enabled, recruitPriceWidth, recruitPriceHeight, row.price, row.oilPrice);
        row.price.string = gate ? '锁定' : free ? '免费' : amount(ore || oil);
        row.oilPrice.string = dual ? amount(oil) : '';
        row.ore.node.active = showCost && ore > 0;
        row.oil.node.active = showCost && oil > 0;
        row.oilPrice.node.active = dual;
        const { x, y } = row.face.node.position;
        row.price.node.setPosition(x + (showCost ? 9 : 0), y + (dual ? 11 : 0));
        row.ore.node.setPosition(x - 28, y + (dual ? 11 : 0));
        row.oil.node.setPosition(x - 28, y - (dual ? 11 : 0));
    }

    private refreshResearch(row: ResearchRow) {
        const { model } = this;
        const { key } = row;
        const { ore, oil } = model.cost(key);
        const gate = model.gate(key);
        const enabled = !model.blockage(key);
        const level = model.levels[key];
        const state = [level, ore, oil, gate, enabled].join('|');
        if (row.state === state) return;
        row.state = state;

        const complete = model.researchComplete(key);
        const unlock = upgrades[key].title.startsWith('解锁');
        const requirement = complete ? '' : gate;
        row.value.string = key === 'base' ? formatLevel(level) : requirement || (unlock ? '' : model.description(key));
        row.value.color = color(requirement ? AMBER : BLUE);

        const free = ore === 0 && oil === 0;
        const showCost = !gate && !free;
        const dual = showCost && ore > 0 && oil > 0;
        const price = this.permanent ? upgradeGold(ore) : amount(ore || oil);
        row.price.string = complete ? '已完成' : gate ? '锁定' : free ? '免费' : price;
        row.oilPrice.string = dual ? amount(oil) : '';
        const plate = free ? paymentButtons.free : this.permanent ? paymentButtons.gold : paymentButtons.research;
        this.stylePrice(row.face, plate, enabled, researchPriceWidth, researchPriceHeight, row.price, row.oilPrice);
        row.ore.node.active = showCost && ore > 0;
        row.oil.node.active = showCost && oil > 0;
        row.oilPrice.node.active = dual;
        const { x, y } = row.face.node.position;
        row.title.node.setPosition(row.title.node.position.x, y + (row.value.string ? 11 : 0));
        row.price.node.setPosition(x + (showCost ? 8 : 0), y + (dual ? 11 : 0));
        row.ore.node.setPosition(x - 26, y + (dual ? 11 : 0));
        row.oil.node.setPosition(x - 26, y - (dual ? 11 : 0));
    }

    private stylePrice(face: Sprite, skin: ButtonSkin, enabled: boolean, width: number, height: number, ...prices: Label[]) {
        const style = enabled ? skin : paymentButtons.disabled;
        this.ui.skin(face, style, width, height);
        for (const price of prices) styleButtonLabel(price, style);
    }
}
