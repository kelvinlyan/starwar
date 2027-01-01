import {
    _decorator, Component, Game, Label, Node, ResolutionPolicy, ScrollView, Texture2D, game, screen, sys, view,
} from 'cc';
import { AccessoryCollection } from './AccessoryCollection';
import { accessoryKeys } from './Accessories';
import { accessoryPanel, AccessoryView } from './AccessoryPanel';
import { ArchiveCollection, archiveEffects, archiveTokenIcon } from './Archives';
import { archivePanel, ArchiveView } from './ArchivePanel';
import { BattleScreen } from './BattleScreen';
import { homeGuide } from './OpeningChannel';
import { Building, buildings, buildingKeys, buildingUpgrade, camps, offlineHoursLimit, openedCamps, supportEffects } from './Buildings';
import { CraftReveal } from './CraftReveal';
import { Feedback } from './Feedback';
import { achievementPanel, dailyPanel } from './DailyTasks';
import { passCursor, passPanel } from './PassPanel';
import { defaultIdentity, planNicknameChange, PlayerIdentity, playerProgress, restoreIdentity } from './PlayerIdentity';
import { drawPlayerAvatar, PlayerPanel } from './PlayerPanel';
import { hasRewards, RewardAmounts, showReward } from './RewardPanel';
import { skillLevels } from './UnitSkills';
import {
    achievements, claimAchievement, claimPass, DailyKey, DailyShop, DailyTasks, localDate, passRewards, passSummary, passTracks, PassTrack, Prize, shopSections, shopRefreshLimit, ShopItem,
    hourlyGold, settlementAdLimit, startingWallet, unlockGifts,
} from './Rewards';
import { battlefieldWidth as WIDTH, Defense, designWidth as DESIGN_WIDTH, finalWave, isSoldierKind, SoldierKind, systemUnlockWaves, Upgrade, upgrades } from './Defense';
import { showUnitDetails } from './UnitDetails';
import { Tab, upgradeGold, UpgradeList } from './UpgradeList';
import { BattleButtonFx } from './BattleButtonFx';
import { AMBER, ArtKey, BLUE, button, buttonLabel, ButtonHold, DARK, INK, inventory, label, launchScreen, MINT, MUTED, nodeAt, paymentButtons, setFill, Visuals } from './Visuals';

const { ccclass } = _decorator;
const DESIGN_HEIGHT = 1280;
const SCALE = DESIGN_WIDTH / WIDTH;
const GAME_NAME = 'cute · 无限冲锋';
const PROFILE_KEY = 'cute.upgrades.v1';
const NAV_HEIGHT = 95;
const HOME_NAV_HEIGHT = 99;
const offlineMinute = 60_000;
const offlineSettlementMinutes = 30;
const offlineSettlementTime = offlineSettlementMinutes * offlineMinute;
const profileCheckpointSeconds = 15;
const homeTabs = [
    { title: '商店', icon: 'shop' },
    { title: '建筑', icon: 'build' },
    { title: '升级', icon: 'upgrade' },
    { title: '哨兵', icon: 'sentry_hub' },
    { title: '档案', icon: 'manual' },
] as const;
type HomeTab = typeof homeTabs[number]['title'];
const campEffects = [
    '开放攻击力和攻速研究',
    '自动激活兵种科技，开放上限 30 级的科技 I',
    '攻击力、攻速、移速 +20%',
    '第 2 项科技 · 兵种上限 50 级',
    '射程 +1',
];
const buildingEffects: Record<Building, readonly string[]> = {
    base: ['基地生命、回血与每回合矿物补给', '石油、油车与每回合石油补给', '暂无新增研究', '暂无新增研究', '允许建筑升至 Lv.5'],
    barracks: campEffects, tankCamp: campEffects, airCamp: campEffects,
    ...supportEffects,
};
const buildingIcons: Record<Building, ArtKey> = {
    base: 'hq', barracks: 'barracks', tankCamp: 'tankCamp', airCamp: 'airCamp',
    goldMine: 'goldMine', oilRefinery: 'oilRefinery', goldWorks: 'goldWorks', bountyCenter: 'bountyCenter',
};
type Page = HomeTab | '任务' | '通行证' | '离线奖励';
// Use a separate save for the pre-unlocked test profile.
const unlockBuildingsAndSentinelsForTesting = false;
const pageUnlockWaves: Partial<Record<Page, number>> = {
    建筑: systemUnlockWaves.buildings,
    哨兵: systemUnlockWaves.sentinels,
    档案: systemUnlockWaves.archives,
};
const pageIcons: Record<Page, ArtKey> = {
    商店: 'shop', 建筑: 'build', 升级: 'upgrade', 哨兵: 'sentry_hub', 档案: 'manual',
    任务: 'daily', 通行证: 'pass', 离线奖励: 'offline',
};
type ShopOffer = { title: string; icon: ArtKey; value: string; action: string; payment: ShopItem['payment']; discount?: number; actionIcon?: 'diamond' | 'video'; tap?: () => void };

function dailyResetCountdown(now: Date) {
    const next = new Date(now.getFullYear(), now.getMonth(), now.getDate() + 1);
    const seconds = Math.ceil((next.getTime() - now.getTime()) / 1000);
    return [Math.floor(seconds / 3600), Math.floor(seconds / 60) % 60, seconds % 60]
        .map(part => String(part).padStart(2, '0')).join(':');
}

@ccclass('Outpost')
export class Outpost extends Component {
    @_decorator.property(Texture2D)
    private launchArt: Texture2D | null = null;
    private loading?: ReturnType<typeof launchScreen>;
    private loadProgress = 0;
    private loadFailed = false;
    private ui!: Visuals;
    private surface!: Node;
    private height = DESIGN_HEIGHT / SCALE;
    private top = 0;
    private bottom = 0;
    private lastSize = '';
    private homeTab?: Page;
    private battle?: BattleScreen;
    private feedback = new Feedback();
    private playerPanel?: PlayerPanel;
    private identity: PlayerIdentity = { ...defaultIdentity };
    private clearedWaves = 0;
    private daily = new DailyTasks(() => this.rewardWave);
    private shop = new DailyShop(new Date(), Math.random, () => this.rewardWave);
    private settlementAds?: { date: number; used: number };
    private achievementClaims = new Set<number>();
    private taskScroll?: ScrollView;
    private shopScroll?: ScrollView;
    private shopCountdown?: Label;
    private shopSecond = -1;
    private lastKills = 0;
    private lastCleared = 0;
    private offlineTime = 0;
    private offlineCredit = 0;
    private offlinePendingCredit = 0;
    private hiddenAt?: number;
    private checkpointClock = 0;
    private taskTab: '每日任务' | '成就' = '每日任务';
    private upgradeTab: Tab = 'research';
    private selectedUnit?: SoldierKind;
    private upgradeList?: UpgradeList;
    private readonly upgradeHold = new ButtonHold();
    private readonly upgradeFx = new BattleButtonFx();
    private coinBalance?: Label;
    private refreshCollectionWallet?: () => void;
    private profile = new Defense(() => 0);
    private accessories = new AccessoryCollection();
    private archives = new ArchiveCollection();
    private accessoryView: AccessoryView = {};
    private archiveView: ArchiveView = {};
    private crafting = false;
    private craftDate = 0;
    private craftReveal?: CraftReveal;
    private blueprints = startingWallet.blueprints;
    private selectedBuilding?: Building;
    private bestClearedWave = 0;
    private giftsThrough = 0;
    private testUnlocks = unlockBuildingsAndSentinelsForTesting;
    private profileKey = PROFILE_KEY;
    private openingPending = false;
    private lesson?: 'upgrade' | 'retry' | 'building';
    private guideTick?: ReturnType<typeof homeGuide>;
    private guideButton?: Parameters<typeof homeGuide>[4];
    private passClaims = new Set<string>();
    private passScroll?: ScrollView;
    private reward?: RewardAmounts;
    private rewardFragment?: ReturnType<AccessoryCollection['grantRandomFragment']>;
    private markers: { node: Node; y: number }[] = [];
    private idleTime = 0;

    private requiredWaveForPage(page: Page) {
        return this.testUnlocks ? 0 : pageUnlockWaves[page] ?? 0;
    }

    private get rewardWave() { return this.testUnlocks ? finalWave : this.bestClearedWave; }

    private grantUnlockGifts() {
        if (this.rewardWave <= this.giftsThrough) return;
        const gifts = unlockGifts(this.giftsThrough, this.rewardWave);
        this.blueprints += gifts.blueprints;
        this.archives.tokens += gifts.archiveTokens;
        this.giftsThrough = this.rewardWave;
    }

    private get activeArchiveLevels() {
        return this.bestClearedWave >= this.requiredWaveForPage('档案') ? this.archives.levels : {};
    }

    start() {
        if (typeof document !== 'undefined') document.title = GAME_NAME;
        if (this.testUnlocks) this.profileKey = PROFILE_KEY + '.test-unlocks';
        this.loadProfile();
        if (this.testUnlocks) {
            for (const key of buildingKeys) this.profile.levels[key] = Math.max(1, this.profile.levels[key]);
            for (const key of accessoryKeys) this.accessories.levels[key] = Math.max(1, this.accessories.level(key));
        }
        this.feedback.load(this.node);
        game.on(Game.EVENT_HIDE, this.onGameHide, this);
        game.on(Game.EVENT_SHOW, this.onGameShow, this);
        screen.on('window-resize', this.onResize, this);
        this.loadArt();
    }

    private showLaunch() {
        const total = this.measureScreen();
        this.loading?.destroy();
        this.loading = launchScreen(this.node, this.launchArt, GAME_NAME, DESIGN_WIDTH, total * SCALE,
            this.bottom * SCALE, () => this.loadArt());
        this.loading.update(this.loadProgress, this.loadFailed);
    }

    private async loadArt() {
        this.loadProgress = 0;
        this.loadFailed = false;
        this.showLaunch();
        let finished = false;
        try {
            this.ui = await Visuals.load(progress => {
                if (!finished && this.isValid) {
                    this.loadProgress = progress;
                    this.loading?.update(progress, false);
                }
            });
        } catch (error) {
            if (!this.isValid) return;
            console.error('美术资源加载失败', error);
            this.loadFailed = true;
            this.loading?.update(this.loadProgress, true);
            return;
        } finally {
            finished = true;
        }
        if (!this.isValid) {
            this.ui.destroy();
            return;
        }
        this.loading?.destroy();
        this.loading = undefined;
        if (this.openingPending) {
            this.startBattle(true);
            if (this.hiddenAt === undefined) this.saveProfile();
        } else this.layout();
    }

    private loadProfile() {
        this.profile.ore = startingWallet.gold;
        try {
            const raw = sys.localStorage.getItem(this.profileKey);
            if (!raw) {
                this.openingPending = !this.testUnlocks;
                this.grantUnlockGifts();
                return;
            }
            const data = JSON.parse(raw);
            // Existing profiles predate the mandatory hire and should keep opening on the home screen.
            this.openingPending = !this.testUnlocks && data.openingPending === true;
            if (!this.testUnlocks && ['upgrade', 'retry', 'building'].includes(data.lesson)) this.lesson = data.lesson;
            this.feedback.restore(data.preferences);
            if (typeof data.research === 'string') this.profile.restore(data.research);
            this.accessories.restore(data.accessories);
            this.archives.restore(data.archives);
            this.daily.restore(data.daily);
            this.shop.restore(data.shop);
            const ads = data.settlementAds;
            if (ads?.date === localDate(new Date()) && Number.isInteger(ads.used) && ads.used >= 0 && ads.used <= settlementAdLimit) {
                this.settlementAds = { date: ads.date, used: ads.used };
            }
            if (Number.isSafeInteger(data.offlineTime) && data.offlineTime >= 0) {
                this.offlineTime = Math.min(this.offlineLimit, data.offlineTime);
            }
            this.offlineCredit = Number.isFinite(data.offlineCredit) && data.offlineCredit >= 0
                ? data.offlineCredit : this.offlineTime;
            const pendingTime = this.offlineTime % offlineSettlementTime;
            if (Number.isFinite(data.offlinePendingCredit) && data.offlinePendingCredit >= 0) {
                this.offlinePendingCredit = pendingTime ? Math.min(this.offlineCredit, data.offlinePendingCredit) : 0;
            } else if (this.offlineTime) {
                // Older saves only store total credit. Use its average rate for the unfinished interval.
                this.offlinePendingCredit = this.offlineCredit * (pendingTime / this.offlineTime);
            }
            if (Number.isSafeInteger(data.blueprints) && data.blueprints >= 0) this.blueprints = data.blueprints;
            if (Number.isSafeInteger(data.bestClearedWave) && data.bestClearedWave >= 0 && data.bestClearedWave <= finalWave) {
                this.bestClearedWave = data.bestClearedWave;
            }
            // Older saves received both starter packs at creation, even before the pages opened.
            this.giftsThrough = Number.isSafeInteger(data.giftsThrough) && data.giftsThrough >= 0
                ? data.giftsThrough : systemUnlockWaves.archives;
            this.grantUnlockGifts();
            if (Number.isSafeInteger(data.lastActiveAt) && data.lastActiveAt > 0) {
                this.accrueOfflineTime(data.lastActiveAt);
            }
            this.identity = restoreIdentity(data.identity);
            this.clearedWaves = Number.isSafeInteger(data.clearedWaves) && data.clearedWaves >= this.bestClearedWave
                ? data.clearedWaves : this.bestClearedWave;
            if (Array.isArray(data.achievements)) {
                this.achievementClaims = new Set(achievements.map(row => row.wave).filter(wave => data.achievements.includes(wave)));
            }
            if (Array.isArray(data.passClaims)) {
                const validClaims = passRewards.flatMap(reward => passTracks.map(track => `${reward.wave}:${track}`));
                this.passClaims = new Set(validClaims.filter(key => data.passClaims.includes(key)));
            }
            for (const key of Object.keys(upgrades) as Upgrade[]) {
                if (!isSoldierKind(key)) continue;
                const level = data.units?.[key];
                if (Number.isSafeInteger(level) && level > 0) {
                    this.profile.unitUpgrades[key] = Math.min(level, skillLevels[skillLevels.length - 1]);
                }
            }
        } catch { /* Use the available profile when local storage is unavailable. */ }
    }

    private saveProfile(identity = this.identity, shop = this.shop.save) {
        try {
            sys.localStorage.setItem(this.profileKey, JSON.stringify({
                research: this.profile.serialize(), units: this.profile.unitUpgrades, daily: this.daily.save, shop,
                accessories: this.accessories.save, archives: this.archives.save, settlementAds: this.settlementAds,
                identity, clearedWaves: this.clearedWaves, openingPending: this.openingPending,
                lesson: this.lesson,
                achievements: [...this.achievementClaims],
                preferences: this.feedback.prefs,
                blueprints: this.blueprints, bestClearedWave: this.bestClearedWave, giftsThrough: this.giftsThrough,
                passClaims: [...this.passClaims],
                offlineTime: this.offlineTime, offlineCredit: this.offlineCredit,
                offlinePendingCredit: this.offlinePendingCredit, lastActiveAt: this.hiddenAt ?? Date.now(),
            }));
            return true;
        } catch {
            return false;
        }
    }

    onDestroy() {
        game.off(Game.EVENT_HIDE, this.onGameHide, this);
        game.off(Game.EVENT_SHOW, this.onGameShow, this);
        screen.off('window-resize', this.onResize, this);
        this.loading?.destroy();
        this.ui?.destroy();
        this.feedback.destroy();
    }

    update(delta: number) {
        if (this.hiddenAt !== undefined) return;
        this.checkpointClock += delta;
        if (this.checkpointClock >= profileCheckpointSeconds) {
            this.checkpointClock = 0;
            if (this.daily.refresh() && !this.battle && this.ui) this.layout();
        }
        if (!this.battle) {
            this.guideTick?.(Math.min(delta, 0.12));
            if (this.upgradeList) {
                this.upgradeFx.update(delta);
                this.upgradeHold.update(Math.min(delta, 0.12));
            }
            if ((this.homeTab === '档案' || (this.homeTab === '哨兵' && this.crafting))
                && this.craftDate !== localDate(new Date())) this.layout();
            this.craftReveal?.advance?.(delta);
            if (this.shopCountdown) {
                const now = Date.now();
                const second = Math.floor(now / 1000);
                if (second !== this.shopSecond) {
                    this.shopSecond = second;
                    const date = new Date(now);
                    if (this.shop.refresh(date)) {
                        this.layout();
                    } else this.shopCountdown.string = dailyResetCountdown(date);
                }
            }
            this.idleTime += delta;
            for (const { node, y } of this.markers) node.setPosition(node.position.x, y + 2 * Math.sin(this.idleTime * 4));
            return;
        }
        this.battle.update(delta);
        if (this.recordBattleProgress(this.battle.model)) this.saveProfile();
    }

    private recordBattleProgress(model: Defense) {
        const cleared = model.clearedWaves;
        const newWaves = Math.max(0, cleared - this.lastCleared);
        this.daily.advance(model.kills - this.lastKills, newWaves);
        this.lastKills = model.kills;
        this.lastCleared = cleared;
        this.clearedWaves += newWaves;
        this.bestClearedWave = Math.max(this.bestClearedWave, cleared);
        this.grantUnlockGifts();
        return newWaves > 0;
    }

    private accrueOfflineTime(since: number, now = Date.now()) {
        const duration = Math.min(Math.max(0, this.offlineLimit - this.offlineTime), Math.max(0, now - since));
        const remaining = offlineSettlementTime - this.offlineTime % offlineSettlementTime;
        const rate = this.offlineOutput.goldPerHour / 60;
        this.offlineTime += duration;
        this.offlineCredit += duration * rate;
        if (duration < remaining) this.offlinePendingCredit += duration * rate;
        else this.offlinePendingCredit = (this.offlineTime % offlineSettlementTime) * rate;
    }

    private onGameHide() {
        this.upgradeHold.cancel();
        if (this.hiddenAt !== undefined) return;
        this.hiddenAt = Date.now();
        this.feedback.suspendMusic(true);
        this.battle?.cancelHeldPurchase();
    }

    private onGameShow() {
        if (this.hiddenAt === undefined) return;
        this.accrueOfflineTime(this.hiddenAt);
        this.hiddenAt = undefined;
        this.feedback.suspendMusic(false);
        this.daily.refresh();
        this.shop.refresh();
        // Returning during loading must not consume the opening if the assets still need a retry.
        if (!this.openingPending || this.battle) this.saveProfile();
        if (!this.battle && this.ui) this.layout();
    }

    private get offlineOutput() {
        return { hours: offlineHoursLimit(this.profile.levels.goldWorks),
            goldPerHour: hourlyGold(this.profile.goldPerWave, this.bestClearedWave) };
    }

    private get offlineLimit() { return this.offlineOutput.hours * 60 * offlineMinute; }

    private get offlineGold() {
        if (this.offlineTime < offlineSettlementTime) return 0;
        return Math.floor((this.offlineCredit - this.offlinePendingCredit) / offlineMinute + 1e-9);
    }

    private claimOfflineReward() {
        const gold = this.offlineGold;
        if (!gold) return;
        this.offlineTime %= offlineSettlementTime;
        this.offlineCredit = Math.max(this.offlinePendingCredit, this.offlineCredit - gold * offlineMinute);
        this.profile.ore += gold;
        this.presentReward({ gold });
    }

    private onResize() {
        const { width, height } = screen.windowSize;
        if (!width || !height || this.lastSize === width + 'x' + height) return;
        if (this.ui) this.layout();
        else if (this.loading) this.showLaunch();
    }

    private measureScreen() {
        const { width, height } = screen.windowSize;
        const size = width + 'x' + height;
        const total = Math.round(Math.max(DESIGN_HEIGHT / SCALE, WIDTH * height / Math.max(1, width)));
        if (size !== this.lastSize) {
            this.lastSize = size;
            view.setDesignResolutionSize(DESIGN_WIDTH, DESIGN_HEIGHT,
                total > DESIGN_HEIGHT / SCALE ? ResolutionPolicy.FIXED_WIDTH : ResolutionPolicy.SHOW_ALL);
        }
        const safe = sys.getSafeAreaRect(false);
        const spare = Math.max(0, total - 890);
        this.top = Math.min(spare * 0.62, Math.max(0, Math.round(total - (safe.y + safe.height) / SCALE)));
        this.bottom = Math.min(spare - this.top, Math.max(0, Math.round(safe.y / SCALE)));
        this.height = total - this.top - this.bottom;
        return total;
    }

    private layout(reset = false) {
        this.upgradeHold.cancel();
        this.guideTick = this.guideButton = undefined;
        const passPosition = !reset && this.homeTab === '通行证' && this.passScroll
            ? passCursor(this.height - NAV_HEIGHT, this.passScroll.getScrollOffset().y) : undefined;
        const upgradeOffset = !reset && this.homeTab === '升级' ? this.upgradeList?.scroll.getScrollOffset().y ?? 0 : 0;
        const taskOffset = !reset && this.homeTab === '任务' ? this.taskScroll?.getScrollOffset().y : undefined;
        const shopOffset = !reset ? this.shopScroll?.getScrollOffset().y ?? 0 : 0;
        this.taskScroll = this.passScroll = undefined;
        this.upgradeList = undefined;
        this.shopScroll = this.shopCountdown = undefined;
        this.coinBalance = undefined;
        this.refreshCollectionWallet = undefined;
        const total = this.measureScreen();
        const previous = this.surface;
        if (previous) previous.active = false;
        this.markers.length = 0;
        this.surface = nodeAt(this.node, this.battle ? '战斗界面' : this.homeTab ?? '主界面',
            -DESIGN_WIDTH / 2, (-total / 2 + this.top) * SCALE, WIDTH, this.height);
        this.surface.setScale(SCALE, SCALE, 1);
        this.feedback.setMusicScene(this.battle ? 'battle' : 'home');
        if (this.battle) this.battle.mount(this.surface, this.height);
        else this.makeHome(passPosition, upgradeOffset, taskOffset, shopOffset);
        previous?.destroy();
    }

    private navigate(page?: Page, building?: Building, reward?: RewardAmounts) {
        if (page && this.bestClearedWave < this.requiredWaveForPage(page)) return;
        this.playerPanel = undefined;
        this.reward = reward;
        this.rewardFragment = undefined;
        this.feedback.play(reward ? 'reward' : 'tap');
        this.homeTab = page;
        this.accessoryView = {};
        this.archiveView = {};
        this.crafting = false;
        this.craftReveal = undefined;
        this.selectedUnit = undefined;
        this.selectedBuilding = building;
        if (page === '任务') this.taskTab = this.hasAchievement && !this.hasDaily ? '成就' : '每日任务';
        this.layout(true);
    }

    private back() {
        this.navigate();
    }

    private startBattle(showOpening = false) {
        if (!showOpening && this.lesson === 'retry') {
            this.lesson = undefined;
            this.saveProfile();
        }
        this.playerPanel = undefined;
        this.reward = undefined;
        this.feedback.play('deploy');
        this.lastCleared = this.lastKills = 0;
        const model = showOpening ? Defense.firstBattle() : new Defense();
        const loadout = this.bestClearedWave >= this.requiredWaveForPage('哨兵') ? this.accessories.loadout : [];
        model.applyPermanentUpgrades(this.profile, loadout, this.accessories.levels, this.activeArchiveLevels, this.rewardWave);
        if (this.testUnlocks) {
            model.levels.oilUnlock = 1;
            model.ore += 100_000;
            model.oil += 100_000;
        }
        const bestBefore = this.bestClearedWave;
        const giftsBefore = this.giftsThrough;
        this.homeTab = undefined;
        this.battle = new BattleScreen(this.ui, model, {
            recruitedReinforcement: () => {
                this.openingPending = false;
                this.saveProfile();
            },
            home: loot => {
                this.saveProfile();
                this.battle = undefined;
                this.navigate(undefined, undefined, !this.lesson && hasRewards(loot) ? loot : undefined);
            },
            bestWave: () => this.bestClearedWave,
            showSupplyAd: (parent, receive) => this.showRewardAd(parent, receive),
            bonusRemaining: () => this.settlementAdsRemaining(),
            claimGoldBonus: (parent, gold, credited) => {
                const battle = this.battle;
                if (!battle || this.settlementAdsRemaining() === 0) return;
                this.showRewardAd(parent, () => {
                    if (this.battle !== battle) return;
                    const date = localDate(new Date());
                    const remaining = this.settlementAdsRemaining();
                    if (remaining === 0) return;
                    const previous = this.settlementAds;
                    this.settlementAds = { date, used: settlementAdLimit - remaining + 1 };
                    const previousGold = this.profile.ore;
                    this.profile.ore += gold;
                    if (!this.saveProfile()) {
                        this.settlementAds = previous;
                        this.profile.ore = previousGold;
                        return;
                    }
                    credited();
                });
            },
            opened: () => openedCamps(this.profile.levels, bestBefore, model.clearedWaves),
            inspectCamp: key => {
                if (this.lesson === 'building') {
                    this.lesson = undefined;
                    this.saveProfile();
                }
                this.battle = undefined;
                this.navigate('建筑', key);
            },
            layout: () => this.layout(),
            claimed: (kind, ore) => {
                this.daily.record(kind, ore);
                this.saveProfile();
            },
            settle: () => {
                const loot = model.settlement;
                this.recordBattleProgress(model);
                if (showOpening) this.lesson = 'upgrade';
                this.profile.ore += loot.gold;
                this.blueprints += loot.blueprints;
                this.accessories.tickets += loot.tickets ?? 0;
                this.archives.tokens += loot.archiveTokens ?? 0;
                if (loot.diamonds) this.shop.creditDiamonds(loot.diamonds);
                this.saveProfile();
                // Include supplies already credited at the unlock checkpoint in the result tiles.
                const gifts = unlockGifts(giftsBefore, this.giftsThrough);
                loot.blueprints += gifts.blueprints;
                if (gifts.archiveTokens) loot.archiveTokens = (loot.archiveTokens ?? 0) + gifts.archiveTokens;
                return loot;
            },
        }, this.feedback, () => this.saveProfile(), showOpening);
        this.layout(true);
    }

    private get hasDaily() { return this.daily.missions.some(row => row.ready); }
    private get hasAchievement() {
        return achievements.some(row => row.wave <= this.bestClearedWave && !this.achievementClaims.has(row.wave));
    }
    private get readyRewardIndex() {
        return passSummary(this.bestClearedWave, this.passClaims).first;
    }

    private makeHome(passPosition: number | undefined, upgradeOffset: number, taskOffset: number | undefined, shopOffset: number) {
        this.daily.refresh();
        this.shop.refresh();
        const { ui, surface: root } = this;
        const page = this.homeTab;
        const navTop = this.height - NAV_HEIGHT;
        const fullHeight = this.height + this.top + this.bottom;
        if (!page) {
            // Offset the wide bleed towards the right so tall phones keep the pilot in frame.
            const w = Math.max(WIDTH, fullHeight * 9 / 16);
            ui.picture(root, 'frontier', (WIDTH - w) * 0.36, -this.top, w, fullHeight);
            const homeNavTop = this.height - HOME_NAV_HEIGHT;
            this.makeLanding(root, fullHeight, homeNavTop);
            this.makeNavigation(root, homeNavTop);
        } else {
            ui.picture(root, 'hangar', 0, -this.top, WIDTH, fullHeight);
            this.makePageHeader(root, page);
            this.makePageFooter(root, navTop, page);
            switch (page) {
                case '商店': this.makeShop(root, navTop, shopOffset); break;
                case '任务': this.makeTaskPanel(root, navTop, taskOffset); break;
                case '升级': this.makeUpgradePanel(root, navTop, upgradeOffset); break;
                case '建筑': this.makeBuildingMap(root, navTop); break;
                case '档案':
                    this.craftDate = localDate(new Date());
                    archivePanel(ui, root, this.height, navTop, this.archives,
                        (change, sound, price) => this.changeCollection(this.archives, change, sound, price),
                        receive => this.showRewardAd(root, receive),
                        () => this.shop.diamonds, this.archiveView);
                    break;
                case '哨兵':
                    this.craftDate = localDate(new Date());
                    accessoryPanel(ui, root, this.height, navTop, this.accessories,
                        (change, sound, price) => this.changeCollection(this.accessories, change, sound, price), this.crafting,
                        crafting => { this.crafting = crafting; this.feedback.play('tap'); this.layout(); },
                        receive => this.showRewardAd(root, receive),
                        (rewards, chips, machine) => this.showCraft(new CraftReveal(rewards, chips), machine),
                        () => this.shop.diamonds, this.accessoryView, archiveEffects(this.activeArchiveLevels).cooldown);
                    break;
                case '通行证': this.makePassPanel(root, navTop, passPosition); break;
                case '离线奖励': this.makeOfflinePage(root, navTop); break;
            }
            if (this.craftReveal) this.showCraft(this.craftReveal);
        }
        if (page === '建筑' && this.selectedBuilding) this.makeBuildingDetails(root, this.selectedBuilding);
        if (page === '升级' && this.selectedUnit) this.makeUnitDetails(root, this.selectedUnit);
        if (!page) this.playerPanel?.mount(root, this.height);
        if (!page && this.guideButton && this.lesson) {
            const lesson = this.lesson;
            this.guideTick = homeGuide(ui, root, this.feedback, lesson, this.guideButton, () => {
                if (lesson === 'retry') this.startBattle();
                else if (lesson === 'upgrade') {
                    this.navigate('升级');
                } else {
                    this.lesson = undefined;
                    this.saveProfile();
                    this.navigate('建筑');
                }
                return true;
            });
        }
        if (this.reward) showReward(ui, root, this.height, this.reward, () => {
            this.reward = undefined;
            this.rewardFragment = undefined;
        }, this.rewardFragment);
    }

    private openPlayerPanel() {
        if (this.playerPanel) return;
        this.feedback.play('tap');
        this.playerPanel = new PlayerPanel(this.ui, {
            read: () => ({
                identity: this.identity,
                diamonds: this.shop.diamonds,
            }),
            saveAvatar: avatar => this.savePlayerAvatar(avatar),
            rename: nickname => this.renamePlayer(nickname),
            refresh: () => this.layout(),
            close: () => { this.playerPanel = undefined; },
            after: (callback, seconds) => this.scheduleOnce(callback, seconds),
        });
        this.playerPanel.mount(this.surface, this.height);
    }

    private savePlayerAvatar(avatar: SoldierKind) {
        const identity = { ...this.identity, avatar };
        if (!this.saveProfile(identity)) return false;
        this.identity = identity;
        return true;
    }

    private showCraft(reveal: CraftReveal, machine?: Node) {
        this.craftReveal = reveal;
        reveal.mount(this.ui, this.surface, this.height, machine,
            () => this.feedback.play('reward'), () => { this.craftReveal = undefined; });
    }

    private changeCollection(collection: AccessoryCollection | ArchiveCollection, change: () => boolean,
        sound: 'tap' | 'upgrade' | 'reward' = 'tap', price = 0) {
        if (this.bestClearedWave < this.requiredWaveForPage(collection === this.archives ? '档案' : '哨兵')) return false;
        const shop = this.shop.save;
        if (shop.diamonds < price) return false;
        const previous = collection.save;
        if (!change()) return false;
        shop.diamonds -= price;
        if (!this.saveProfile(this.identity, shop)) {
            collection.restore(previous);
            return false;
        }
        if (price) this.shop.restore(shop);
        this.refreshCollectionWallet?.();
        this.feedback.play(sound);
        return true;
    }

    private renamePlayer(nickname: string) {
        const offer = planNicknameChange(nickname, this.identity.nickname, this.shop.diamonds);
        if (offer.error !== undefined) return offer.error;
        if (offer.cost === 0) return '';
        const identity = { ...this.identity, nickname: offer.nickname };
        const shop = this.shop.save;
        shop.diamonds -= offer.cost;
        if (!this.saveProfile(identity, shop)) return '保存失败，请重试';
        this.identity = identity;
        this.shop.restore(shop);
        return '';
    }

    private wallet(root: Node, x: number, y: number, w: number, icon: 'coin' | 'plan' | 'diamond', value: string) {
        this.ui.panel(root, 'card', x, y, w, 40, '#cedae6e0');
        this.ui.icon(root, icon, x + 22, y + 20, 27, 27);
        const text = label(root, value, x + w / 2 + 15, y + 20, w - 42, 17, icon === 'coin' ? AMBER : BLUE, true, true);
        if (icon === 'coin') this.coinBalance = text;
        return text;
    }

    private makeLanding(root: Node, fullHeight: number, navTop: number) {
        const ui = this.ui;
        const avatarSize = 60, avatarX = 19, avatarY = 14;
        const avatarCenter = avatarX + avatarSize / 2;
        drawPlayerAvatar(ui, root, this.identity.avatar, avatarCenter, avatarY + avatarSize / 2, avatarSize);
        label(root, `Lv.${playerProgress(this.clearedWaves).level}`, 90, 44, 98, 18, INK, false, true);
        button(root, '查看玩家简介', avatarX, avatarY, 166, avatarSize, () => this.openPlayerPanel());
        this.wallet(root, 222, 24, 142, 'coin', inventory(this.profile.ore));
        this.wallet(root, 378, 24, 142, 'diamond', inventory(this.shop.diamonds));

        const logoY = Math.max(116, fullHeight * 0.142 - this.top);
        ui.icon(root, 'logo', WIDTH / 2, logoY, 241);
        const y = Math.min(navTop - 88, fullHeight * 0.786 - this.top);
        const bestY = y - 70;
        ui.icon(root, 'trophy', 199, bestY, 25);
        label(root, `最高回合 ${this.bestClearedWave}`, 287, bestY, 147, 18, INK, true, true, 1);
        const deploy = ui.panel(root, 'deploy', 121, y - 38, 298, 76);
        label(root, '战 斗', 265, y - 1, 171, 30, DARK, true, true);
        const hit = button(root, '战斗', 121, y - 38, 298, 76, () => this.startBattle(), deploy);
        if (this.lesson === 'retry') this.guideButton = { hit, face: deploy };

        const links = [
            { title: '任务', icon: 'daily', ready: this.hasDaily || this.hasAchievement },
            { title: '通行证', icon: 'pass', ready: this.readyRewardIndex >= 0 },
            { title: '离线奖励', icon: 'offline', ready: this.offlineGold > 0 },
        ] as const;
        const shortcutY = fullHeight * 0.352 - this.top;
        const shortcutSize = 73;
        const shortcutHalf = shortcutSize / 2;
        links.forEach(({ title, icon, ready }, index) => {
            const x = WIDTH - shortcutHalf - 14, cy = shortcutY + index * 86;
            const left = x - shortcutHalf, top = cy - shortcutHalf;
            const face = ui.panel(root, 'shortcut', left, top, shortcutSize, shortcutSize, '#ffffffe8');
            ui.icon(root, icon, x, cy - 10, 37);
            label(root, title, x, cy + 18, shortcutSize - 5, 14, INK, true);
            if (ready) this.markers.push({ node: ui.icon(root, 'alert', x + 30, cy - 29, 18).node, y: 29 - cy });
            button(root, title, left, top, shortcutSize, shortcutSize, () => this.navigate(title), face);
        });
    }

    private makeNavigation(root: Node, y: number) {
        const ui = this.ui;
        ui.picture(root, 'shade', 0, y + 6, WIDTH, HOME_NAV_HEIGHT + this.bottom);
        ui.panel(root, 'dock', -7, y, WIDTH + 14, HOME_NAV_HEIGHT + 20 + this.bottom);
        const tabWidth = WIDTH / homeTabs.length;
        for (const [i, tab] of homeTabs.entries()) {
            const x = i * tabWidth;
            const requiredWave = this.requiredWaveForPage(tab.title);
            if (this.bestClearedWave < requiredWave) {
                ui.icon(root, tab.icon, x + tabWidth / 2, y + 35, 42).grayscale = true;
                ui.icon(root, 'lock', x + tabWidth - 15, y + 23, 17);
                label(root, tab.title, x + tabWidth / 2, y + 66, tabWidth - 10, 15, MUTED, true, true);
                label(root, `通关 ${requiredWave} 回合`, x + tabWidth / 2, y + 86, tabWidth - 8, 12, AMBER, true);
                continue;
            }
            const face = ui.icon(root, tab.icon, x + tabWidth / 2, y + 35, 45);
            label(root, tab.title, x + tabWidth / 2, y + 73, tabWidth - 10, 17, INK, true);
            const hasBuilding = tab.title === '建筑' && buildingKeys.some(key =>
                this.profile.levels[key] === 0 && !this.buildingOffer(key).reason);
            if (hasBuilding || tab.title === '商店' && this.shop.freeDiamondsAvailable) ui.icon(root, 'alert', x + tabWidth - 25, y + 20, 17);
            const hit = button(root, tab.title, x, y, tabWidth, HOME_NAV_HEIGHT, () => this.navigate(tab.title), face);
            if ((this.lesson === 'upgrade' && tab.title === '升级') || (this.lesson === 'building' && tab.title === '建筑')) {
                this.guideButton = { hit, face };
            }
        }
    }

    private makePageFooter(root: Node, y: number, page: Page) {
        const ui = this.ui;
        ui.panel(root, 'dock', -8, y, WIDTH + 16, NAV_HEIGHT + 18 + this.bottom);
        const face = ui.icon(root, 'back', 44, y + 46, 28);
        label(root, '返回', 72, y + 46, 92, 20, INK, false, true);
        const hit = button(root, '返回主界面', 8, y + 9, 155, 74, () => this.back());
        if (page === '升级') this.guideButton = { hit, face };
        const nameWidth = page.length * 25;
        const right = WIDTH - 25;
        ui.icon(root, pageIcons[page], right - nameWidth - 27, y + 45, 42);
        label(root, page, right - nameWidth / 2, y + 45, nameWidth + 12, 25, INK, true, true);
    }

    private makePageHeader(root: Node, page: Page) {
        const { ui, profile } = this;
        ui.picture(root, 'shade', 0, -this.top, WIDTH, 73 + this.top, '#a4b2cbd8');
        ui.icon(root, 'logo', 78, 36, 115);
        const plansUnlocked = this.rewardWave >= systemUnlockWaves.buildings;
        if (page === '商店' && plansUnlocked) {
            this.wallet(root, 159, 17, 116, 'coin', inventory(profile.ore));
            this.wallet(root, 282, 17, 116, 'plan', inventory(this.blueprints));
            this.wallet(root, 405, 17, 121, 'diamond', inventory(this.shop.diamonds));
        } else if (page === '商店') {
            this.wallet(root, 223, 17, 148, 'coin', inventory(profile.ore));
            this.wallet(root, 378, 17, 148, 'diamond', inventory(this.shop.diamonds));
        } else if (page === '哨兵' || page === '档案') {
            const craft = page === '哨兵';
            const name = craft ? '芯片' : '密钥';
            ui.panel(root, 'card', 159, 17, 212, 40, '#cedae6e0');
            ui.icon(root, craft ? 'chip' : archiveTokenIcon, 181, 37, 27);
            label(root, name, 201, 37, 45, 16, INK, false, true);
            const count = label(root, '', 284, 37, 77, 17, AMBER, true, true);
            ui.control(root, 'plus', '购买' + name, 348, 37, 25, () => this.navigate('商店'));
            const diamonds = this.wallet(root, 378, 17, 148, 'diamond', inventory(this.shop.diamonds));
            this.refreshCollectionWallet = () => {
                count.string = inventory(craft ? this.accessories.tickets : this.archives.tokens);
                diamonds.string = inventory(this.shop.diamonds);
            };
            this.refreshCollectionWallet();
        } else if (page === '升级') {
            this.wallet(root, 378, 17, 148, 'coin', upgradeGold(profile.ore));
        } else if (page === '建筑') {
            this.wallet(root, 378, 17, 148, 'plan', inventory(this.blueprints));
        } else {
            this.wallet(root, plansUnlocked ? 223 : 378, 17, 148, 'coin', inventory(profile.ore));
            if (plansUnlocked) this.wallet(root, 378, 17, 148, 'plan', inventory(this.blueprints));
        }
    }

    private banner(root: Node, key: 'armory' | 'sortie' | 'cargo' | 'missions', title: string, subtitle?: string) {
        this.ui.picture(root, key, 0, 73, WIDTH, 133);
        label(root, title, 28, subtitle ? 120 : 140, 264, 26, INK, false, true);
        if (subtitle) label(root, subtitle, 29, 161, 249, 16, BLUE);
    }

    private makeShop(root: Node, navTop: number, offset: number) {
        const { ui, shop } = this;
        const products = {
            diamonds: ['钻石', 'diamond'], blueprints: ['图纸', 'plan'], goldHours: ['金币', 'coin'],
            fragment: ['哨兵碎片', 'sentry_hub'], tickets: ['芯片', 'chip'], archiveTokens: ['密钥', archiveTokenIcon],
        } as const;
        const makeOffer = (section: number, offer: ShopItem): ShopOffer => {
            const [title, icon] = products[offer.kind];
            const productTitle = offer.kind === 'goldHours' ? title + '(' + offer.amount + '小时)' : title;
            const full = offer.kind === 'fragment' && !this.accessories.availableDraws;
            const available = !offer.sold && !full && shop.diamonds >= offer.price;
            const action = full ? '碎片已集齐' : offer.sold ? (offer.price ? '已购买' : '今日已领完')
                : offer.payment === 'free' ? '免费' : offer.payment === 'ad' ? offer.adsLeft + '/3'
                : inventory(offer.price);
            const receive = () => this.purchaseShopItem(section, offer);
            return {
                title: productTitle, discount: offer.discount,
                icon, value: offer.kind === 'goldHours' ? String(offer.amount * this.offlineOutput.goldPerHour) : inventory(offer.amount),
                action, payment: offer.payment,
                actionIcon: offer.sold || full ? undefined
                    : offer.payment === 'diamonds' ? 'diamond' : offer.payment === 'ad' ? 'video' : undefined,
                tap: !available ? undefined : offer.payment === 'ad' ? () => this.showRewardAd(root, receive) : receive,
            };
        };

        const frameY = 88;
        const frameH = navTop - frameY - 14;
        ui.panel(root, 'frame', 14, frameY, 512, frameH);
        const viewHeight = frameH - 30;
        const sections = shopSections.map((title, i) => {
            const offers = shop.offers(i).map(offer => makeOffer(i, offer));
            return { title, offers, height: 54 + 213 * Math.ceil(offers.length / 3) };
        }).filter(section => section.offers.length);
        const total = sections.reduce((height, section) => height + section.height, 0);
        const { content, scroll } = ui.scroll(root, '商店商品', 29, frameY + 15, 482, viewHeight, total, offset, SCALE);
        this.shopScroll = scroll;
        const width = total > viewHeight ? 468 : 482;
        let y = 0;
        for (const { title, offers, height } of sections) {
            const shelf = nodeAt(content, title, 0, y, width, height);
            this.makeShopShelf(root, shelf, width, title, offers);
            y += height;
        }
    }

    private purchaseShopItem(tab: number, offer: ShopItem) {
        const before = this.shop.save;
        if (offer.kind === 'fragment' && !this.accessories.availableDraws) return;
        const item = this.shop.purchase(tab, offer);
        if (!item) { this.layout(); return; }
        const accessories = this.accessories.save;
        const keys = this.archives.tokens, plans = this.blueprints, gold = this.profile.ore;
        let reward: RewardAmounts = {};
        let fragment: ReturnType<AccessoryCollection['grantRandomFragment']>;
        switch (item.kind) {
            case 'fragment': fragment = this.accessories.grantRandomFragment(); break;
            case 'goldHours':
                reward = { gold: item.amount * this.offlineOutput.goldPerHour };
                this.profile.ore += reward.gold!;
                break;
            case 'diamonds': this.shop.creditDiamonds(item.amount); reward = { diamonds: item.amount }; break;
            case 'blueprints': this.blueprints += item.amount; reward = { blueprints: item.amount }; break;
            case 'tickets': this.accessories.tickets += item.amount; reward = { tickets: item.amount }; break;
            case 'archiveTokens': this.archives.tokens += item.amount; reward = { archiveTokens: item.amount }; break;
        }
        if (!this.saveProfile()) {
            this.shop.restore(before);
            this.accessories.restore(accessories);
            this.archives.tokens = keys;
            this.blueprints = plans;
            this.profile.ore = gold;
            return;
        }
        this.feedback.play('reward');
        this.reward = reward;
        this.rewardFragment = fragment;
        this.layout();
    }
    private makeShopShelf(root: Node, parent: Node, width: number, title: string, offers: readonly ShopOffer[]) {
        const ui = this.ui;
        ui.panel(parent, 'slot', 0, 0, width, 42, '#adc4e6');
        label(parent, title, width / 2, 21, 120, 18, INK, true, true);
        const left = this.shop.refreshesLeft;
        if (title === shopSections[0]) {
            const caption = ui.action(parent, left ? '刷新 ' + left + '/' + shopRefreshLimit : '刷新已用完',
            paymentButtons.ad, 7, 4, 166, 33, left ? () => this.showRewardAd(root, () => {
                const before = this.shop.save;
                if (!this.shop.reset()) return;
                if (!this.saveProfile()) this.shop.restore(before);
                this.layout();
            }) : undefined, '广告刷新每日商店', 15);
            if (left) {
                caption.node.setPosition(caption.node.position.x + 11, caption.node.position.y);
                ui.icon(parent, 'video', 48, 20.5, 21);
            }
            ui.icon(parent, 'clock', width - 106, 20, 20);
            this.shopCountdown = label(parent, dailyResetCountdown(new Date()), width - 53, 21, 78, 15, BLUE, true, true);
        }
        const gap = 10;
        const cardWidth = (width - gap * 2) / 3;
        const buttonWidth = 108, buttonHeight = 44, buttonY = 152;
        offers.forEach(({ title, icon, value, action, payment, discount, actionIcon, tap }, i) => {
            const x = (cardWidth + gap) * (i % 3);
            const y = 54 + 213 * Math.floor(i / 3);
            const card = nodeAt(parent, title, x, y, cardWidth, 202);
            const center = cardWidth / 2;
            ui.panel(card, 'card', 0, 0, cardWidth, 202, '#e6f0fb');
            if (discount !== undefined) {
                const badgeX = cardWidth - 53;
                ui.panel(card, 'red', badgeX, 4, 48, 21);
                label(card, discount + '折', badgeX + 24, 14, 42, 13, INK, true, true);
            }
            label(card, title, center, 35, cardWidth - 14, 17, INK, true, true);
            ui.icon(card, icon, center, 86, 71, 68);
            label(card, value, center, 139, cardWidth - 16, 16, INK, true, true);
            const actionName = actionIcon === 'video' ? '广告 ' + action : action + (actionIcon === 'diamond' ? ' 钻石' : '');
            const caption = ui.action(card, action, paymentButtons[payment], center - buttonWidth / 2, buttonY, buttonWidth, buttonHeight, tap,
                title + ' ' + actionName, 15);
            if (actionIcon) {
                caption.node.setPosition(center + 11, caption.node.position.y);
                ui.icon(card, actionIcon, center - 17, buttonY + buttonHeight / 2, 23);
            }
        });
    }

    private settlementAdsRemaining() {
        const ads = this.settlementAds;
        return ads && ads.date === localDate(new Date()) ? settlementAdLimit - ads.used : settlementAdLimit;
    }

    private showRewardAd(parent: Node, receive: () => void) {
        const { ui, height } = this;
        const y = (height - 302) / 2;
        const root = ui.overlay(parent, '广告预览', WIDTH, height, [38, y, 464, 302], () => this.unschedule(finish));
        ui.dialogTitle(root, '广告预览', 38, y, 464);
        ui.picture(root, 'cargo', 58, y + 73, 424, 137);
        const status = label(root, '模拟广告播放中，5 秒后可领取', 270, y + 247, 392, 16, MUTED, true);
        const finish = () => {
            if (!root.isValid || !root.activeInHierarchy) return;
            status.node.active = false;
                ui.action(root, '领取', paymentButtons.ad, 124, y + 223, 292, 51, () => {
                if (!root.isValid || !root.activeInHierarchy) return;
                root.active = false;
                root.destroy();
                receive();
            }, '领取广告奖励', 19);
        };
        this.scheduleOnce(finish, 5);
        return root;
    }

    private creditPrize(prize?: Prize) {
        if (!prize) return;
        if (prize.kind === 'gold') this.profile.ore += prize.amount;
        else this.blueprints += prize.amount;
        this.presentReward({ [prize.kind]: prize.amount });
    }

    private presentReward(rewards: RewardAmounts) {
        this.reward = rewards;
        this.rewardFragment = undefined;
        this.feedback.play('reward');
        this.saveProfile();
        this.layout();
    }

    private claimDaily(key: DailyKey) {
        if (this.daily.refresh()) {
            this.layout();
            return;
        }
        this.creditPrize(this.daily.claim(key));
    }

    private makeTaskPanel(root: Node, navTop: number, offset: number | undefined) {
        const { ui, taskTab, bestClearedWave: best } = this;
        this.banner(root, 'missions', '任务中心');
        const daily = taskTab === '每日任务';
        ui.tabPair(root, 219, [['每日任务', 'daily'], ['成就', 'trophy']], daily ? 0 : 1, i => {
            this.taskTab = i === 0 ? '每日任务' : '成就';
            this.layout(true);
        });
        if (this.hasDaily) ui.icon(root, 'alert', 243, 228, 23);
        if (this.hasAchievement) ui.icon(root, 'alert', 502, 228, 23);
        if (daily) dailyPanel(ui, root, navTop, this.daily, key => this.claimDaily(key));
        else this.taskScroll = achievementPanel(ui, root, navTop, best, this.achievementClaims,
            offset, SCALE, wave => this.creditPrize(claimAchievement(best, this.achievementClaims, wave)));
    }

    private makeOfflinePage(root: Node, navTop: number) {
        const { ui, offlineGold: gold, offlineOutput } = this;
        const y = (73 + navTop - 527) / 2;
        ui.panel(root, 'frame', 32, y, 476, 527);
        ui.dialogTitle(root, '累计收益', 32, y, 476);
        ui.icon(root, 'chest', 270, y + 165, 191, 162);
        ui.icon(root, 'coin', 214, y + 276, 35);
        label(root, '× ' + inventory(gold), 247, y + 276, 157, 27, AMBER, false, true);
        setFill(ui.meter(root, 'wave', 89, y + 313, 362, 19), this.offlineTime / this.offlineLimit);
        const minutes = Math.floor(this.offlineTime / offlineMinute);
        label(root, `已累计 ${Math.floor(minutes / 60)} 小时 ${minutes % 60} 分钟`, 270, y + 354, 431, 16, INK, true);
        label(root, `最多累计 ${offlineOutput.hours} 小时`, 270, y + 387, 420, 15, MUTED, true);
        label(root, `每满 ${offlineSettlementMinutes} 分钟结算一次`, 270, y + 410, 420, 15, MUTED, true);
        ui.action(root, '领取', paymentButtons.free,
            180, y + 430, 180, 52, gold > 0 ? () => this.claimOfflineReward() : undefined, '领取离线奖励', 20);
    }

    private claimPassReward(wave: number | 'allFree', track: PassTrack) {
        const result = claimPass(this.bestClearedWave, this.passClaims, wave, track);
        if (!result) return;
        this.profile.ore += result.gold;
        this.blueprints += result.blueprints;
        this.presentReward({ gold: result.gold, blueprints: result.blueprints });
    }

    private makePassPanel(root: Node, navTop: number, cursor: number | undefined) {
        this.banner(root, 'sortie', '通关奖励');
        this.passScroll = passPanel(this.ui, root, navTop, SCALE, cursor, this.bestClearedWave,
            this.passClaims, (wave, track) => {
                const receive = () => this.claimPassReward(wave, track);
                if (track === 'ad') this.showRewardAd(root, receive);
                else receive();
            });
    }

    private buildingOffer(key: Building) {
        return buildingUpgrade(key, this.profile.levels, this.testUnlocks ? finalWave : this.bestClearedWave, this.blueprints);
    }

    private upgradeBuilding(key: Building) {
        const { cost, reason } = this.buildingOffer(key);
        if (reason || cost === undefined) return;
        this.blueprints -= cost;
        this.profile.levels[key]++;
        if (!this.saveProfile()) {
            this.profile.levels[key]--;
            this.blueprints += cost;
            return;
        }
        this.feedback.play('upgrade');
        this.layout();
    }

    private makeBuildingMap(root: Node, navTop: number) {
        const ui = this.ui;
        const top = 128;
        const pitch = (navTop - top - 46) / Math.ceil(buildingKeys.length / 2);
        ui.panel(root, 'slot', 160, 83, 220, 36);
        label(root, '最高回合 ' + this.bestClearedWave, 270, 101, 207, 16, AMBER, true, true);
        for (const [index, key] of buildingKeys.entries()) {
            const x = index % 2 === 0 ? 138 : 402;
            const rowTop = top + Math.floor(index / 2) * pitch;
            const y = rowTop + pitch / 2 - 15;
            const captionY = rowTop + pitch - 27;
            const { name, requiredWave } = buildings[key];
            const level = this.profile.levels[key];
            const locked = !this.testUnlocks && requiredWave > this.bestClearedWave;
            const canUpgrade = !this.buildingOffer(key).reason;
            ui.icon(root, 'pad', x, y + 19, 178, 79, locked ? '#a3afc9' : undefined);
            const building = ui.icon(root, buildingIcons[key], x, y - 10, 144, Math.min(108, pitch - 61),
                locked ? '#a7b7d2' : undefined);
            building.grayscale = locked;
            ui.panel(root, 'slot', x - 109, captionY - 18, 218, 36);
            if (locked) {
                ui.icon(root, 'lock', x - 85, captionY, 19);
                label(root, name + ' · 通关 ' + requiredWave + ' 回合', x + 13, captionY, 170, 15, INK, true, true);
            } else {
                const caption = level ? name + '  Lv.' + level : name + '  待建设';
                label(root, caption, x - (canUpgrade ? 12 : 0), captionY, 174, 17, level ? BLUE : AMBER, true, true);
                if (canUpgrade) this.markers.push({ node: ui.icon(root, 'upgrade', x + 87, captionY, 22).node, y: -captionY });
            }
            button(root, name, x - 109, rowTop, 218, pitch - 5, () => {
                this.selectedBuilding = key;
                this.layout();
            }, building);
        }
        label(root, '点击建筑查看升级效果', 270, navTop - 25, 420, 16, MUTED, true);
    }

    private makeBuildingDetails(parent: Node, key: Building) {
        const { ui, height } = this;
        const level = this.profile.levels[key];
        const { cost, reason } = this.buildingOffer(key);
        const { name } = buildings[key];
        const base = key === 'base';
        const y = (height - 746) / 2;
        const root = ui.overlay(parent, '建筑详情', WIDTH, height, [23, y, 494, 746], () => {
            this.selectedBuilding = undefined;
        });
        ui.dialogTitle(root, name, 23, y, 494);
        label(root, level ? 'Lv.' + level : '待建设', 54, y + 37, 90, 17, level ? AMBER : MUTED, false, true);
        this.wallet(root, 382, y + 17, 109, 'plan', inventory(this.blueprints));
        ui.icon(root, 'pad', 270, y + 210, 210, 105);
        ui.icon(root, buildingIcons[key], 270, y + 155, 194, 155);
        if (!level) label(root, '建成后可解锁以下效果', 270, y + 292, 422, 18, BLUE, true, true);
        const effects = buildingEffects[key];
        effects.forEach((effect, index) => {
            const done = level > index;
            const next = level === index;
            const cy = y + 345 + index * 51;
            ui.panel(root, next ? 'card' : 'slot', 45, cy - 23, 450, 47, next ? '#b7efef' : undefined);
            ui.icon(root, done ? 'check' : next ? 'arrow' : 'lock', 69, cy, 18);
            label(root, 'Lv.' + (index + 1), 88, cy, 48, 15, done ? INK : MUTED, false, true);
            label(root, effect, 142, cy, 339, 15, done ? MINT : MUTED);
        });
        if (cost !== undefined && !reason.startsWith('图纸不足')) {
            label(root, reason || (base ? '升级基地可提高建筑等级上限' : '建筑等级不能超过基地等级'),
                270, y + 610, 444, 16, reason && cost !== undefined ? AMBER : MUTED, true);
        }
        const title = cost === undefined ? '已满级' : level ? '升级' : '建设';
        const caption = ui.action(root, title, paymentButtons.blueprints, 71, y + 648, 398, 65,
            reason ? undefined : () => this.upgradeBuilding(key), '升级建筑', 20);
        if (cost !== undefined) {
            caption.node.setPosition(235, caption.node.position.y);
            ui.icon(root, 'plan', 276, y + 680, 26);
            buttonLabel(root, String(cost), 312, y + 679, 54, 20, reason ? paymentButtons.disabled : paymentButtons.blueprints);
        }
    }

    private makeUpgradePanel(root: Node, navTop: number, offset: number) {
        this.upgradeFx.mount(root);
        const guided = this.lesson === 'upgrade' ? this.nextGuidedUpgrade() : undefined;
        if (guided && guided !== 'rifle') this.upgradeTab = 'research';
        const research = this.upgradeTab === 'research';
        const model = this.profile;
        const keys = research ? model.permanentResearchOptions(this.bestClearedWave) : model.unitOptions;
        this.banner(root, 'armory', research ? '常驻研究' : '兵种升级', '升级效果在每场战斗中生效');
        const selectTab = (i: number) => {
            this.upgradeTab = i === 0 ? 'research' : 'recruit';
            this.layout(true);
        };
        const tabs = this.ui.tabPair(root, 219, [['研究', 'research'], ['雇佣', 'rifle']], research ? 0 : 1, selectTab);
        const listHeight = navTop - 307;
        const list = new UpgradeList(this.ui, root, model, this.upgradeTab, true, keys, 290, listHeight,
            offset, SCALE, key => this.purchasePermanent(key), key => {
                this.upgradeHold.cancel();
                this.selectedUnit = key;
                this.makeUnitDetails(root, key);
            }, this.upgradeHold);
        const space = listHeight - list.rowsHeight;
        if (space > 172) {
            const cy = 290 + list.rowsHeight + space / 2;
            const next = camps.find(key => !model.levels[key]);
            this.ui.icon(root, next ?? 'drone', 270, cy - 23, 114, 99);
            const hint = next ? (this.bestClearedWave >= buildings[next].requiredWave
                ? '已开放建设，前往「建筑」建造' + buildings[next].name
                : `通关第 ${buildings[next].requiredWave} 回合后可建造${buildings[next].name}`)
                : research ? '升级营地可开放更多研究' : '提升攻击力与攻速，解锁更多兵种';
            label(root, hint, 270, cy + 59, 458, 16, INK, true, true, 1);
        }
        this.upgradeList = list;
        const rifleLevel = model.unitUpgrades.rifle ?? 0;
        if (this.lesson === 'retry') {
            this.guideTick = homeGuide(this.ui, root, this.feedback, 'back', this.guideButton!, () => {
                this.back();
                return true;
            }, rifleLevel === 1);
            return;
        }
        if (guided === 'rifle' && research) {
            this.guideTick = homeGuide(this.ui, root, this.feedback, 'openRecruit', tabs.controls[1], () => {
                selectTab(1);
                return true;
            });
            return;
        }
        if (guided) {
            const key = guided;
            const step = key === 'rifle' ? (rifleLevel ? 'trainAgain' : 'trainRifle')
                : key === 'armor' ? (model.levels.armor ? 'fortifyAgain' : 'fortify')
                : (model.levels.repair ? 'restoreAgain' : 'restore');
            this.guideTick = homeGuide(this.ui, root, this.feedback, step, list.purchaseButton(key)!, () => {
                if (!this.purchasePermanent(key)) return false;
                if (this.lesson === 'retry' || key !== 'rifle' || !rifleLevel) this.layout(true);
                return true;
            }, step === 'trainAgain' && rifleLevel === 1);
        }
    }

    private nextGuidedUpgrade() {
        const model = this.profile;
        const base = (['armor', 'repair'] as const).find(key => model.levels[key] < 2);
        if (base) return model.blockage(base) ? undefined : base;
        if ((model.unitUpgrades.rifle ?? 0) < model.unitUpgradeLimit('rifle')
            && model.ore >= model.unitUpgradeCost('rifle') && !model.unitUnlockReason('rifle')) return 'rifle' as const;
    }

    private makeUnitDetails(parent: Node, key: SoldierKind) {
        showUnitDetails(this.ui, parent, this.height, this.profile, key, {
            close: () => { this.selectedUnit = undefined; },
        });
    }

    private purchasePermanent(key: Upgrade) {
        if (this.selectedUnit) return false;
        const { profile } = this;
        const unit = isSoldierKind(key);
        if (!unit && !profile.permanentResearchOptions(this.bestClearedWave).some(research => research === key)) return false;
        const failure = unit ? profile.upgradeUnit(key) : profile.buy(key);
        if (failure) return false;
        this.feedback.play('upgrade', 170);
        if (this.lesson === 'upgrade' && !this.nextGuidedUpgrade()) this.lesson = 'retry';
        this.saveProfile();
        if (!unit && profile.researchComplete(key)) {
            this.layout();
        } else {
            const blocked = unit
                ? (profile.unitUpgrades[key] ?? 0) >= profile.unitUpgradeLimit(key) || profile.ore < profile.unitUpgradeCost(key)
                : !!profile.blockage(key);
            if (blocked) this.upgradeHold.cancel();
            if (this.coinBalance) this.coinBalance.string = upgradeGold(profile.ore);
            this.upgradeList?.refresh();
        }
        return true;
    }
}
