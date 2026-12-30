import { localDate } from './Rewards';

type Counts<K extends string> = Partial<Record<K, number>>;
type Fragments<K extends string> = { levels: Counts<K>; fragments: Counts<K> };

export const validCount = (value: unknown) => Number.isSafeInteger(value) && Number(value) >= 0 ? Number(value) : 0;
export const dailyAdLimit = 3;
export const diamondDrawPrice = 100;
type DailyDraws = { date: number; used: number };

/** Both collections use same-name fragments. Never spend a token on a full collection. */
export class FragmentCollection<K extends string> {
    tokens = 0;
    levels: Counts<K> = {};
    private parts: Counts<K> = {};
    private daily: DailyDraws = { date: 0, used: 0 };
    private readonly remainingCosts: number[];

    constructor(private readonly keys: readonly K[], private readonly costs: readonly number[]) {
        this.remainingCosts = costs.map((_, level) => costs.slice(level).reduce((sum, cost) => sum + cost, 0));
    }

    protected get fragmentSave(): Fragments<K> {
        return { levels: { ...this.levels }, fragments: { ...this.parts } };
    }

    protected get dailySave() { return { ...this.daily }; }

    protected restoreDaily(data?: Partial<DailyDraws>) {
        this.daily = { date: validCount(data?.date), used: Math.min(1 + dailyAdLimit, validCount(data?.used)) };
    }

    dailyUsed(now = new Date()) {
        return this.daily.date === localDate(now) ? this.daily.used : 0;
    }

    drawDaily(ad: boolean, now = new Date(), random = Math.random) {
        const used = this.dailyUsed(now);
        if (ad !== (used > 0) || used >= 1 + dailyAdLimit || !this.availableDraws) return [];
        const { rewards } = this.produce(1, random);
        this.daily = { date: localDate(now), used: used + 1 };
        return rewards;
    }

    protected restoreFragments(data?: Partial<Fragments<K>>) {
        this.levels = {};
        this.parts = {};
        for (const key of this.keys) {
            const level = Math.min(this.costs.length, validCount(data?.levels?.[key]));
            if (level) this.levels[key] = level;
            const fragments = Math.min(this.remainingCosts[0], validCount(data?.fragments?.[key]));
            if (fragments || level) this.parts[key] = fragments;
        }
    }

    level(key: K) { return this.levels[key] ?? 0; }
    fragments(key: K) { return this.parts[key] ?? 0; }
    upgradeCost(key: K) { return this.costs[this.level(key)] ?? 0; }

    protected inPool(_key: K) { return true; }

    private missing(key: K) {
        if (!this.inPool(key)) return 0;
        return Math.max(0, (this.remainingCosts[this.level(key)] ?? 0) - this.fragments(key));
    }

    get availableDraws() { return this.keys.reduce((sum, key) => sum + this.missing(key), 0); }
    get batchSize() { return Math.min(this.tokens, this.availableDraws); }

    grantRandomFragment(random = Math.random) {
        const pool = this.keys.filter(key => this.missing(key) > 0);
        if (!pool.length) return;
        const key = pool[Math.floor(random() * pool.length)];
        this.parts[key] = this.fragments(key) + 1;
        return key;
    }

    drawWithDiamonds(random = Math.random) {
        return this.tokens === 0 ? this.produce(1, random).rewards : [];
    }

    draw(count: number, random = Math.random) {
        if (!Number.isSafeInteger(count) || count <= 0 || count > this.batchSize) return [];
        const { rewards, made } = this.produce(count, random);
        this.tokens -= made;
        return rewards;
    }

    protected produce(count: number, random: () => number) {
        const rewards = new Map<K, number>();
        const pool = this.keys.filter(key => this.missing(key) > 0);
        let made = 0;
        while (made < count && pool.length) {
            const index = Math.floor(random() * pool.length);
            const key = pool[index];
            const remaining = this.missing(key);
            const amount = Math.min(random() < 0.2 ? 2 : 1, remaining);
            this.parts[key] = this.fragments(key) + amount;
            rewards.set(key, (rewards.get(key) ?? 0) + amount);
            if (remaining === amount) pool.splice(index, 1);
            made++;
        }
        return { rewards: Array.from(rewards, ([key, amount]) => ({ key, amount })), made };
    }

    upgrade(key: K) {
        const cost = this.upgradeCost(key);
        if (!cost || this.fragments(key) < cost) return false;
        this.parts[key] = this.fragments(key) - cost;
        this.levels[key] = this.level(key) + 1;
        return true;
    }
}
