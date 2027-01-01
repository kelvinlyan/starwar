import { finalWave } from './Waves';
import { buildings } from './Buildings';

export const startingWallet = { gold: 500, blueprints: 0, diamonds: 100 };
export const systemUnlockWaves = { buildings: 10, sentinels: 50, archives: 80 } as const;

/** Starter supplies belong to the first clear that opens their system. */
export function unlockGifts(previous: number, best: number) {
    const crossed = (wave: number) => previous < wave && best >= wave;
    return {
        blueprints: crossed(systemUnlockWaves.buildings) ? 20 : 0,
        archiveTokens: crossed(systemUnlockWaves.archives) ? 1 : 0,
    };
}
export const settlementAdLimit = 3;
export function hourlyGold(goldPerWave: number, bestClearedWave: number) {
    return goldPerWave * Math.max(10, bestClearedWave);
}

export type RewardKind = 'gold' | 'blueprints';
export type Prize = { kind: RewardKind; amount: number };
export type PassTrack = 'free' | 'ad';
export const dailySupplyGold = { free: 50, ad: 150 } as const;
export const shopSections = ['每日商店', '图纸商店', '金币商店'] as const;
export const shopRefreshLimit = 10;
const shopAdLimit = 3;
const shopUnitPrices = { fragment: 50, blueprints: 50, tickets: 100, archiveTokens: 100, goldHours: 50 } as const;
const discountProducts = [
    { id: 'fragment', kind: 'fragment', amount: 1 },
    { id: 'planDeal', kind: 'blueprints', amount: 1 },
    { id: 'chip', kind: 'tickets', amount: 1 },
    { id: 'key', kind: 'archiveTokens', amount: 1 },
    { id: 'goldDeal', kind: 'goldHours', amount: 1 },
] as const;
const fixedProducts = [
    { id: 'plans3', kind: 'blueprints', amount: 3, tab: 1 },
    { id: 'plans6', kind: 'blueprints', amount: 6, tab: 1 },
    { id: 'gold4', kind: 'goldHours', amount: 4, tab: 2 },
    { id: 'gold8', kind: 'goldHours', amount: 8, tab: 2 },
] as const;
const gifts = [
    { id: 'diamonds', kind: 'diamonds', amount: 100 },
    { id: 'plans', kind: 'blueprints', amount: 1 },
    { id: 'gold', kind: 'goldHours', amount: 2 },
] as const;
type GiftId = typeof gifts[number]['id'];
type DealId = typeof discountProducts[number]['id'];
export type ShopPayment = 'free' | 'ad' | 'diamonds';
type ShopProduct = typeof gifts[number] | typeof discountProducts[number] | typeof fixedProducts[number];
export type ShopItem = {
    id: ShopProduct['id']; kind: ShopProduct['kind']; amount: number; price: number; payment: ShopPayment;
    sold: boolean; discount?: number; adsLeft?: number;
};
type ShopSave = {
    date: number; diamonds: number; resets: number; claims: Partial<Record<GiftId, number>>;
    sold: DealId[]; discounts: number[];
};

export function localDate(now: Date) {
    return now.getFullYear() * 10000 + (now.getMonth() + 1) * 100 + now.getDate();
}

export class DailyShop {
    private stock: ShopSave;

    constructor(now = new Date(), private readonly random = Math.random, private readonly bestWave = () => 0) {
        this.stock = this.newStock(now, startingWallet.diamonds);
    }

    private rollDiscounts() { return discountProducts.map(() => 5 + Math.floor(this.random() * 4)); }

    private newStock(now: Date, diamonds: number): ShopSave {
        return { date: localDate(now), diamonds, resets: 0, claims: {}, sold: [], discounts: this.rollDiscounts() };
    }

    get save() {
        return { ...this.stock, claims: { ...this.stock.claims }, sold: [...this.stock.sold], discounts: [...this.stock.discounts] };
    }
    get diamonds() { return this.stock.diamonds; }
    get refreshesLeft() { return shopRefreshLimit - this.stock.resets; }
    get freeDiamondsAvailable() { return !this.stock.claims.diamonds; }

    creditDiamonds(amount: number) {
        this.stock.diamonds += amount;
    }

    restore(value?: Partial<ShopSave>) {
        if (!value) return;
        if (typeof value.diamonds === 'number' && Number.isSafeInteger(value.diamonds) && value.diamonds >= 0) {
            this.stock.diamonds = value.diamonds;
        }
        if (value.date !== this.stock.date) return;
        const savedCount = (n: unknown, max: number) => typeof n === 'number' && Number.isSafeInteger(n)
            ? Math.max(0, Math.min(max, n)) : 0;
        this.stock.resets = savedCount(value.resets, shopRefreshLimit);
        this.stock.claims = {};
        for (const gift of gifts) {
            const count = savedCount(value.claims?.[gift.id], shopAdLimit + 1);
            if (count) this.stock.claims[gift.id] = count;
        }
        this.stock.sold = Array.isArray(value.sold) ? discountProducts.filter(p => value.sold!.includes(p.id)).map(p => p.id) : [];
        if (Array.isArray(value.discounts) && value.discounts.length === discountProducts.length
            && value.discounts.every(n => Number.isInteger(n) && n >= 5 && n <= 8)) this.stock.discounts = [...value.discounts];
    }

    refresh(now = new Date()) {
        if (localDate(now) === this.stock.date) return false;
        this.stock = this.newStock(now, this.diamonds);
        return true;
    }

    reset(now = new Date()) {
        this.refresh(now);
        if (!this.refreshesLeft) return false;
        this.stock.resets++;
        this.stock.sold = [];
        this.stock.discounts = this.rollDiscounts();
        return true;
    }

    offers(tab: number): ShopItem[] {
        const gift = gifts[tab];
        const used = this.stock.claims[gift.id] ?? 0;
        const result: ShopItem[] = [{ ...gift, price: 0, payment: used ? 'ad' : 'free',
            sold: used > shopAdLimit, adsLeft: shopAdLimit - Math.max(0, used - 1) }];
        if (tab === 0) {
            discountProducts.forEach((item, i) => {
                const discount = this.stock.discounts[i];
                result.push({ ...item, discount, price: Math.ceil(shopUnitPrices[item.kind] * item.amount * discount / 10),
                    sold: this.stock.sold.includes(item.id), payment: 'diamonds' });
            });
        } else {
            for (const item of fixedProducts) {
                if (item.tab === tab) result.push({ ...item, price: shopUnitPrices[item.kind] * item.amount,
                    sold: false, payment: 'diamonds' });
            }
        }
        const best = this.bestWave();
        return result.filter(item => {
            if (item.kind === 'blueprints') return best >= systemUnlockWaves.buildings;
            if (item.kind === 'tickets') return best >= systemUnlockWaves.sentinels;
            if (item.kind === 'archiveTokens') return best >= systemUnlockWaves.archives;
            return true;
        });
    }

    purchase(tab: number, selected: ShopItem, now = new Date()) {
        if (this.refresh(now)) return;
        const offer = this.offers(tab).find(product => product.id === selected.id);
        if (!offer || offer.sold || offer.payment !== selected.payment || offer.price !== selected.price || this.diamonds < offer.price) return;
        this.stock.diamonds -= offer.price;
        const gift = gifts[tab];
        if (offer.id === gift.id) this.stock.claims[gift.id] = (this.stock.claims[gift.id] ?? 0) + 1;
        else if (tab === 0) this.stock.sold.push(offer.id as DealId);
        return offer;
    }
}
type PassReward = { wave: number; kind: RewardKind; free: number; ad: number };
export const passTracks: readonly PassTrack[] = ['free', 'ad'];
export const passRewards = Array.from({ length: Math.floor(finalWave / 5) }, (_, i): PassReward => {
    const wave = finalWave - i * 5;
    if (wave % 20 === 0) {
        return { wave, kind: 'blueprints', free: 2 + Math.floor(wave / 200), ad: 4 + Math.floor(wave / 100) };
    }
    return { wave, kind: 'gold', free: 4 * wave, ad: 50 + 10 * wave };
});

export function passSummary(best: number, claims: ReadonlySet<string>) {
    let free = 0, ad = 0, first = -1;
    let next = 0;
    for (const [i, row] of passRewards.entries()) {
        if (row.wave > best) {
            next = row.wave;
            continue;
        }
        const left = !claims.has(row.wave + ':free'), right = !claims.has(row.wave + ':ad');
        if (left) free++;
        if (right) ad++;
        if (first < 0 && (left || right)) first = i;
    }
    return { free, ad, first, next };
}

export function claimPass(best: number, claims: Set<string>, wave: number | 'allFree', track: PassTrack) {
    let gold = 0, blueprints = 0, count = 0;
    if (!passTracks.includes(track) || (wave === 'allFree' && track !== 'free')) return undefined;
    for (const row of passRewards) {
        if (row.wave > best || (wave !== 'allFree' && row.wave !== wave)) continue;
        const key = row.wave + ':' + track;
        if (claims.has(key)) continue;
        claims.add(key);
        count++;
        if (row.kind === 'gold') gold += row[track];
        else blueprints += row[track];
    }
    return count ? { gold, blueprints, count } : undefined;
}

export const achievements = [
    { wave: 5, title: '站稳阵脚', hint: '首次守住 5 回合', icon: 'rifle', kind: 'gold', amount: 100 },
    { wave: 20, title: '破甲先锋', hint: '首次守住第 20 回合', icon: 'bulwark', kind: 'gold', amount: 200 },
    { wave: buildings.barracks.requiredWave, title: '陆战集结', hint: '开放建设陆战营', icon: 'barracks', kind: 'blueprints', amount: 25 },
    { wave: buildings.tankCamp.requiredWave, title: '钢铁洪流', hint: '开放建设装甲营', icon: 'tankCamp', kind: 'blueprints', amount: 40 },
    { wave: buildings.airCamp.requiredWave, title: '制空权', hint: '开放建设航空营', icon: 'airCamp', kind: 'blueprints', amount: 60 },
    { wave: 200, title: '百战老兵', hint: '单局守住第 200 回合', icon: 'tank3', kind: 'gold', amount: 1500 },
    { wave: 350, title: '深空舰队', hint: '单局守住第 350 回合', icon: 'carrier', kind: 'gold', amount: 2500 },
    { wave: 500, title: '半程坚守', hint: '单局守住第 500 回合', icon: 'armor', kind: 'gold', amount: 4000 },
    { wave: 750, title: '虫潮终结者', hint: '单局守住第 750 回合', icon: 'brood', kind: 'gold', amount: 6000 },
    { wave: finalWave, title: '无限冲锋', hint: '完成全部 1000 回合', icon: 'rank', kind: 'gold', amount: 10000 },
] as const;

export function claimAchievement(best: number, claimed: Set<number>, wave: number): Prize | undefined {
    const achievement = achievements.find(item => item.wave === wave);
    if (!achievement || best < wave || claimed.has(wave)) return;
    claimed.add(wave);
    return { kind: achievement.kind, amount: achievement.amount };
}

export const dailyMissions = [
    { key: 'kills', name: '清剿异虫', goal: 50, icon: 'skull', kind: 'gold', amount: 100, hint: '累计击退 50 个敌人' },
    { key: 'waves', name: '坚守基地', goal: 10, icon: 'armor', kind: 'blueprints', amount: 3, hint: '累计守住 10 回合' },
    { key: 'objectives', name: '完成委托', goal: 3, icon: 'daily', kind: 'gold', amount: 180, hint: '完成 3 次战场任务' },
] as const;
export type DailyKey = typeof dailyMissions[number]['key'];

type Category = 'combat' | 'supply' | 'recruit';
const categories = {
    kills: 'combat', earnOre: 'supply', spendOre: 'supply', earnOil: 'supply', spendOil: 'supply',
    hireTroop: 'recruit', hireMiner: 'recruit', hireDriller: 'recruit',
} as const satisfies Record<string, Category>;
function emptyReport(now: Date) {
    return { date: localDate(now), combat: 0, supply: 0, recruit: 0, ore: 0 };
}
function emptyDaily() {
    return { kills: 0, waves: 0, claimed: [] as DailyKey[], supplies: [] as PassTrack[] };
}
type DailySave = ReturnType<typeof emptyReport> & ReturnType<typeof emptyDaily>;

/** Only counters and receipts persist. The wave, units and resources of a battle never enter this data. */
export class DailyTasks {
    private report: ReturnType<typeof emptyReport>;
    private progress = emptyDaily();

    constructor(private readonly bestWave = () => 0, private readonly now = () => new Date()) {
        this.report = emptyReport(this.now());
    }

    restore(value?: Partial<DailySave>) {
        if (!value || value.date !== this.report.date) return;
        for (const key of ['combat', 'supply', 'recruit', 'ore', 'kills', 'waves'] as const) {
            const n = value[key];
            if (typeof n !== 'number' || !Number.isSafeInteger(n) || n < 0) continue;
            if (key === 'kills' || key === 'waves') this.progress[key] = n;
            else this.report[key] = n;
        }
        if (Array.isArray(value.claimed)) {
            this.progress.claimed = dailyMissions.map(m => m.key).filter(k => value.claimed!.includes(k));
        }
        if (Array.isArray(value.supplies)) {
            this.progress.supplies = passTracks.filter(k => value.supplies!.includes(k));
        }
    }

    refresh(now = this.now()) {
        const fresh = emptyReport(now);
        if (fresh.date === this.report.date) return false;
        this.report = fresh;
        this.progress = emptyDaily();
        return true;
    }

    record(kind: keyof typeof categories, ore: number) {
        if (ore <= 0) return;
        this.refresh();
        this.report[categories[kind]]++;
        this.report.ore += ore;
    }

    advance(kills: number, waves: number) {
        if (kills <= 0 && waves <= 0) return;
        this.refresh();
        this.progress.kills += Math.max(0, kills);
        this.progress.waves += Math.max(0, waves);
    }

    get summary() { return this.report; }
    get save(): DailySave { return { ...this.report, ...this.progress }; }
    get missions() {
        return dailyMissions.filter(mission => mission.kind !== 'blueprints'
            || this.bestWave() >= systemUnlockWaves.buildings).map(mission => {
            const { key, goal } = mission;
            const value = key === 'objectives' ? this.report.combat + this.report.supply + this.report.recruit : this.progress[key];
            const claimed = this.progress.claimed.includes(key);
            return { ...mission, value, claimed, ready: value >= goal && !claimed };
        });
    }

    claim(key: DailyKey): Prize | undefined {
        this.refresh();
        const item = this.missions.find(m => m.key === key);
        if (!item?.ready) return;
        this.progress.claimed.push(key);
        return { kind: item.kind, amount: item.amount };
    }

    available(track: PassTrack) { return passTracks.includes(track) && !this.progress.supplies.includes(track); }
    supply(track: PassTrack): Prize | undefined {
        this.refresh();
        if (!this.available(track)) return;
        this.progress.supplies.push(track);
        return { kind: 'gold', amount: dailySupplyGold[track] };
    }
}
