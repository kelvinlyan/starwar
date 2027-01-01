import { BlockInputEvents, EventTouch, Graphics, Label, Node, Sprite, UIOpacity } from 'cc';
import { BattleObjectivePanel, BattleStatusPanel, eventStatus } from './BattlePanels';
import { hasRewards, resourceItems, rewardTiles } from './RewardPanel';
import { Feedback, Preferences } from './Feedback';
import { BattleButtonFx } from './BattleButtonFx';
import { BattleArt, overviewZoom } from './BattleArt';
import { BattleMotion } from './BattleMotion';
import { GuideStep, Notice, OpeningChannel } from './OpeningChannel';
import { DefeatSequence } from './DefeatSequence';
import { eventEnterSeconds, eventExitSeconds, eventTransitionSeconds } from './Waves';
import { buildings, Camp } from './Buildings';
import {
    battlefieldWidth as WIDTH, Defense, designWidth, populationShortage, SoldierKind, Upgrade,
} from './Defense';
import { showUnitDetails } from './UnitDetails';
import { Tab, UpgradeList } from './UpgradeList';
import { AMBER, amount, ArtKey, BLUE, button, ButtonHold, color, DARK, INK, inventory, label, MINT, MUTED, nodeAt, paymentButtons, RED, setFill, Visuals } from './Visuals';

const CONSOLE_HEIGHT = 386;
const FIELD_PANEL_TINT = '#ffffffe8';
const CONSOLE_TAB_TOP = CONSOLE_HEIGHT - 71;
const HEADER_HEIGHT = 54;
const TOP = 78;
const SCALE = designWidth / WIDTH;
const battlefieldZooms = [overviewZoom, 0.65, 0.8, 1] as const;
const defaultZoomIndex = battlefieldZooms.indexOf(1);
const battleSpeeds = [1, 2, 3, 5] as const;
type Settlement = Defense['settlement'];
function guidedPurchase(step: GuideStep): Upgrade | undefined {
    if (step === 'research' || step === 'recruit') return undefined;
    return step === 'hire' ? 'rifle' : step;
}
type Actions = {
    recruitedReinforcement: () => void;
    home: (loot: Settlement) => void;
    bestWave: () => number;
    showSupplyAd: (parent: Node, receive: () => void) => Node;
    bonusRemaining: () => number;
    claimGoldBonus: (parent: Node, gold: number, credited: () => void) => void;
    opened: () => Camp[];
    inspectCamp: (key: Camp) => void;
    layout: () => void;
    claimed: (kind: Defense['objective']['kind'], ore: number) => void;
    settle: () => Settlement;
};

export class BattleScreen {
    private root!: Node;
    private height = 960;
    private centerY = 0;
    private fieldBottom = 0;
    private art!: BattleArt;
    private readonly buttonFx = new BattleButtonFx();
    private readonly purchaseHold = new ButtonHold();
    private pendingBaseLayout = false;
    private tab: Tab = 'recruit';
    private lists?: Record<Tab, UpgradeList>;
    private tabs!: ReturnType<Visuals['tabPair']>;
    private speed: typeof battleSpeeds[number] = 1;
    private zoomIndex = defaultZoomIndex;
    private zoom = 1;
    private focusX = 0;
    private focusY = 0;
    private paused = false;
    private inspected?: SoldierKind;
    private unitDetails?: Node;
    private withdrawn = false;
    private settlement?: Settlement;
    private results?: Node;
    private defeat?: DefeatSequence;
    private defeatShade!: UIOpacity;
    private fieldControls!: Node;
    private uiClock = 0;
    private wave!: Label;
    private waveBar!: Sprite;
    private statusPanel!: BattleStatusPanel;
    private battleGold!: Label;
    private pauseIcon!: Sprite;
    private pausePanel!: Node;
    private pauseBest!: Label;
    private pauseWave!: Label;
    private eventOpen = false;
    private timedEvent?: { root: Node; fade: UIOpacity; countdown: Label };
    private announced = 0;
    private objectivePanel!: BattleObjectivePanel;
    private objectiveFlashTime = 0;
    private populationNotice!: Node;
    private noticeTime = 0;
    private fixedSupply!: ReturnType<BattleScreen['makeAdButton']>;
    private timedSupply!: ReturnType<BattleScreen['makeAdButton']>;
    private supplyAd?: Node;
    private baseLevel!: Label;
    private baseHealth!: Label;
    private healthBar!: Sprite;
    private population!: Label;
    private oreCard!: Node;
    private ore!: Label;
    private oil!: Label;
    private oreIncome!: Label;
    private oilIncome!: Label;
    private opening?: OpeningChannel;
    private baseRevealed = false;
    private minerRevealed = false;
    private commandPanel?: UIOpacity;

    private revealCommands() {
        if (!this.commandPanel) return;
        const progress = this.opening?.consoleReveal ?? 1;
        this.commandPanel.node.active = progress > 0;
        this.commandPanel.opacity = Math.round(255 * progress);
    }

    private recoveryPending: boolean;

    constructor(private ui: Visuals, readonly model: Defense, private actions: Actions, private feedback: Feedback,
        private savePreferences: () => void, private readonly showOpening = false) {
        this.recoveryPending = showOpening;
        if (showOpening) this.opening = new OpeningChannel(feedback);
    }

    mount(root: Node, height: number) {
        this.model.motion ??= new BattleMotion();
        this.purchaseHold.cancel();
        this.pendingBaseLayout = false;
        this.root = root;
        this.buttonFx.mount(root);
        this.supplyAd = undefined;
        this.height = height;
        this.results = undefined;
        this.unitDetails = undefined;
        this.timedEvent = undefined;
        this.fieldBottom = height - CONSOLE_HEIGHT;
        this.centerY = (TOP + this.fieldBottom) / 2;
        this.model.setMapBounds(WIDTH / 2 / overviewZoom, (this.centerY - HEADER_HEIGHT) / overviewZoom,
            (this.fieldBottom - this.centerY) / overviewZoom);
        const viewport = this.ui.viewport(root, '战场视口', 0, HEADER_HEIGHT, WIDTH, this.fieldBottom - HEADER_HEIGHT);
        this.art = new BattleArt(viewport, this.ui, this.centerY, HEADER_HEIGHT, this.fieldBottom);
        this.fieldControls = nodeAt(root, '战场操作', 0, 0, WIDTH, this.fieldBottom);
        this.makeHeader();
        this.makeZoomControls(viewport);
        this.makeConsole();
        const noticeWidth = 288;
        this.populationNotice = nodeAt(this.fieldControls, '人口提示', (WIDTH - noticeWidth) / 2, this.fieldBottom - 62, noticeWidth, 44);
        this.ui.panel(this.populationNotice, 'slot', 0, 0, noticeWidth, 44, FIELD_PANEL_TINT);
        label(this.populationNotice, populationShortage, noticeWidth / 2, 22, noticeWidth - 16, 20, AMBER, true, true);
        this.populationNotice.active = this.noticeTime > 0;
        this.fieldControls.active = !this.opening;
        this.makePausePanel();
        const shade = nodeAt(root, '失守遮罩', 0, 0, WIDTH, height);
        shade.active = false;
        shade.addComponent(BlockInputEvents);
        this.defeatShade = shade.addComponent(UIOpacity);
        this.ui.picture(shade, 'shade', 0, 0, WIDTH, HEADER_HEIGHT, '#141d34');
        this.ui.picture(shade, 'shade', 0, this.fieldBottom, WIDTH, CONSOLE_HEIGHT, '#141d34');
        this.applyCamera();
        if (!this.model.lost) this.art.draw(this.model, this.feedback.prefs.numbers);
        this.switchTab(this.tab);
        if (this.opening) this.mountGuide();
        if (this.inspected) this.inspect(this.inspected);
        if (this.model.eventRemaining > 0) this.updateEventPopup();
        else if (this.eventOpen) this.openEvent();
    }

    private get transitioning() { return this.model.eventRemaining > 0; }

    private mountGuide() {
        const { recruit, research } = this.lists!;
        const opening = this.opening!;
        const recovery = this.model.clearedWaves >= 1;
        if (recovery) {
            this.updateTutorialCommands();
            research.scroll.stopAutoScroll();
            if (opening.showingUnlocks) {
                research.scroll.scrollToBottom(0);
                opening.highlightUnlocks([
                    research.purchaseButton('oilUnlock')!.hit.parent!,
                    research.purchaseButton('barracks')!.hit.parent!,
                ]);
            } else research.scroll.scrollToTop(0);
        }
        const targets = recovery ? {
            ...(this.baseRevealed ? { base: research.purchaseButton('base') } : {}),
            recruit: this.tabs.controls[0],
            capacity: recruit.purchaseButton('capacity'),
            research: this.tabs.controls[1],
            armor: research.purchaseButton('armor'),
            repair: research.purchaseButton('repair'),
            miner: { ...recruit.purchaseButton('miner')!, readout: this.oreCard },
        } : { hire: recruit.purchaseButton('rifle') };
        opening.mount(this.ui, this.root, this.fieldBottom, targets, step => this.guideTap(step), this.purchaseHold);
    }

    private guideTap(step: GuideStep) {
        if (this.opening?.target !== step) return false;
        const purchase = guidedPurchase(step);
        if (purchase) return this.purchase(purchase);
        if (step === 'recruit') {
            this.minerRevealed = true;
            this.updateTutorialCommands();
            this.switchTab('recruit');
        } else this.switchTab('research');
        this.opening.completed(step, this.model);
        return true;
    }

    private get fortified() {
        return this.model.levels.armor > 0 && this.model.levels.repair > 0;
    }

    private continueRecovery(cue: Notice | 'base' | 'recruit') {
        this.purchaseHold.cancel();
        this.opening = new OpeningChannel(this.feedback, cue);
        this.fieldControls.active = false;
        if (cue === 'base') {
            this.baseRevealed = true;
            this.tab = 'research';
            this.actions.layout();
            return;
        }
        this.mountGuide();
    }

    private checkRecovery() {
        const m = this.model;
        if (!this.recoveryPending || this.opening || m.clearedWaves < 1 || !this.canPurchase) return;
        const remaining = (['armor', 'repair'] as const).filter(key => !m.levels[key]);
        if (!remaining.length) {
            if (m.hp >= 8) this.continueRecovery('repaired');
            return;
        }
        // A player can spend ore before the first clear. Never freeze production with an unaffordable step.
        if (m.ore < remaining.reduce((cost, key) => cost + m.cost(key).ore, 0)) return;
        this.purchaseHold.cancel();
        this.opening = new OpeningChannel(this.feedback, this.tab === 'research' ? remaining[0] : 'research');
        this.fieldControls.active = false;
        this.mountGuide();
    }

    cancelHeldPurchase() {
        this.purchaseHold.cancel();
    }

    update(delta: number) {
        this.buttonFx.update(delta);
        if (this.noticeTime > 0) {
            this.noticeTime = Math.max(0, this.noticeTime - delta);
            if (this.noticeTime < 1e-8) {
                this.noticeTime = 0;
                this.populationNotice.active = false;
            }
        }
        const dt = Math.min(delta, 0.12);
        const canPurchase = this.canPurchase;
        if (!canPurchase) this.purchaseHold.cancel();
        if (this.opening) {
            const notice = this.opening.update(dt);
            const m = this.model;
            switch (notice) {
                case 'repaired':
                    m.ore += 300;
                    this.continueRecovery('support');
                    this.refresh();
                    break;
                case 'support': this.continueRecovery('base'); break;
                case 'upgraded': this.continueRecovery('recruit'); break;
                case 'mining': this.continueRecovery('farewell'); break;
                case 'farewell': this.recoveryPending = false; break;
            }
            this.revealCommands();
            if (this.opening.frozen) {
                this.art.drawDeployments(this.model, dt);
                if (this.model.hp < this.model.maxHp * 0.3) this.art.drawSmoke(dt);
                return;
            }
            if (this.opening.done) {
                this.opening = undefined;
                this.fieldControls.active = true;
                this.refresh();
            }
        }
        if (this.results || this.eventOpen || this.supplyAd?.activeInHierarchy) return;
        if (this.defeat) {
            this.updateDefeat(dt);
            return;
        }
        if (!this.paused && !this.model.finished) {
            const m = this.model;
            const wasTransitioning = this.transitioning;
            if (this.pendingBaseLayout && !this.purchaseHold.active) this.actions.layout();
            this.purchaseHold.update(dt);
            const target = battlefieldZooms[this.zoomIndex];
            if (!wasTransitioning && target !== this.zoom) {
                const step = dt * 3;
                this.zoom += Math.max(-step, Math.min(step, target - this.zoom));
                this.applyCamera();
            }
            m.advance(dt, WIDTH / 2, this.centerY - TOP, this.fieldBottom - this.centerY, true, this.speed,
                !!this.opening || this.recoveryPending);
            this.opening?.observe(m);
            this.checkRecovery();
            if (wasTransitioning || this.transitioning) {
                if (!wasTransitioning) {
                    this.purchaseHold.cancel();
                    this.closeDetails();
                }
                this.updateEventPopup();
                if (wasTransitioning !== this.transitioning) this.uiClock = 0.1;
            }
            this.statusPanel.update(m, dt);
            this.feedback.combat(m);
            if (!m.finished && m.forecast.wave !== this.announced) {
                this.announced = m.forecast.wave;
                if (m.forecast.boss || m.forecast.formation === 'air' || m.needsAirDefense) this.feedback.play('notice');
            }
            if (!m.lost) this.art.draw(m, this.feedback.prefs.numbers, dt);
        }
        this.objectiveFlashTime = Math.max(0, this.objectiveFlashTime - dt);
        this.uiClock += dt;
        if (this.uiClock >= 0.1 || this.model.finished || this.model.objective.ready || this.opening?.frozen) {
            this.uiClock = 0;
            this.refresh();
        }
    }

    private collectObjective() {
        if (this.withdrawn) return;
        const { kind } = this.model.objective;
        const reward = this.model.claimObjective();
        if (!reward) return;
        this.objectiveFlashTime = 0.9;
        this.actions.claimed(kind, reward);
        this.feedback.play('reward');
    }

    private makeHeader() {
        const ui = this.ui;
        const headerHeight = HEADER_HEIGHT;
        const root = nodeAt(this.root, '战场状态', 0, 0, WIDTH, headerHeight);
        ui.picture(root, 'shade', 0, -150, WIDTH, headerHeight + 150);
        ui.panel(root, 'card', -5, -5, WIDTH + 10, headerHeight + 6, '#d8e8f1');
        const controlTop = 6, controlHeight = 40, goldWidth = 94;
        const controlY = controlTop + controlHeight / 2;
        const gold = nodeAt(root, '当局累计金币', 5, controlTop, goldWidth, controlHeight);
        ui.panel(gold, 'slot', 0, 0, goldWidth, controlHeight);
        ui.icon(gold, 'coin', 17, controlHeight / 2, 20);
        this.battleGold = label(gold, '', 31, controlHeight / 2, goldWidth - 39, 16, AMBER, false, true, 1);
        const waveBarWidth = 132;
        this.wave = label(root, '', WIDTH / 2, 18, waveBarWidth, 19, INK, true, true);
        this.waveBar = ui.meter(root, 'wave', (WIDTH - waveBarWidth) / 2, 31, waveBarWidth, 9);
        ui.panel(root, 'slot', 357, controlTop, 129, controlHeight);
        const speed = label(root, '', 421, controlY, 40, 16, AMBER, true, true);
        this.stepControls(root, 378, 464, controlY, 26, ['降低战斗速度', '提高战斗速度'],
            battleSpeeds.indexOf(this.speed), battleSpeeds.length, index => {
            this.speed = battleSpeeds[index];
            speed.string = this.speed + '×';
        });
        this.pauseIcon = ui.control(root, 'pause', '暂停或继续', 515, controlY, 29, () => {
            if (this.model.finished || this.transitioning) return false;
            this.purchaseHold.cancel();
            this.paused = !this.paused;
            this.refresh();
        });

        const objectiveTop = headerHeight + 8;
        this.statusPanel = new BattleStatusPanel(ui, this.fieldControls, objectiveTop, () => this.openEvent());
        this.statusPanel.update(this.model, 0);
        this.objectivePanel = new BattleObjectivePanel(ui, this.fieldControls, objectiveTop);
    }

    private makeAdButton(console: Node, timed: boolean) {
        const { ui } = this;
        const size = 72;
        const center = size / 2;
        const root = nodeAt(console, timed ? '限时补给' : '固定补给', 10, -size - 3, size, size);
        const face = nodeAt(root, '圆形底板', center, center, size, size, 0.5, 0.5).addComponent(Graphics);
        // Match the tinted slot used by the battle objective.
        face.fillColor = color('#09152bdc');
        face.circle(0, 0, center - 2);
        face.fill();
        face.strokeColor = color('#172d4ddc');
        face.lineWidth = 2;
        face.circle(0, 0, center - 2);
        face.stroke();
        const icon = ui.icon(root, 'ore', center, center - 9, 22);
        const quantity = label(root, '', center, center + 13, 52, 14, INK, true, true, 2);
        ui.icon(root, 'video', 12, 12, 28);
        const clock = timed ? label(root, '', size - 7, 9, 38, 15, AMBER, true, true, 2) : undefined;
        button(root, '领取战场补给', 0, 0, size, size, () => this.claimSupply(timed), face);
        return (stacked = false) => {
            const offer = timed ? this.model.timedAdReward : this.model.adReward;
            root.active = !!offer && !this.opening && !this.showOpening;
            if (!offer) return;
            root.setPosition(10, size + 3 + (stacked ? size + 8 : 0));
            quantity.string = String(offer.amount);
            icon.spriteFrame = ui.frame(offer.kind);
            if (clock) clock.string = Math.ceil(this.model.supplySeconds) + 's';
        };
    }

    private claimSupply(timed = false) {
        const current = () => timed ? this.model.timedAdReward : this.model.adReward;
        const offer = current();
        if (!offer || this.showOpening || this.opening || !this.canPurchase) return false;
        this.purchaseHold.cancel();
        const receive = () => {
            if (current() !== offer || !this.model.claimAdReward(timed)) return;
            this.feedback.play('reward');
            this.refresh();
        };
        this.supplyAd = this.actions.showSupplyAd(this.root, receive);
        return true;
    }

    private applyCamera() {
        // Pan within the area shown by the overview, independent of enemy spawning and target ranges.
        const room = 1 / overviewZoom - 1 / this.zoom;
        const xLimit = WIDTH / 2 * room;
        this.focusX = Math.max(-xLimit, Math.min(xLimit, this.focusX));
        this.focusY = Math.max((HEADER_HEIGHT - this.centerY) * room,
            Math.min((this.fieldBottom - this.centerY) * room, this.focusY));
        this.art.setView(this.zoom, this.focusX, this.focusY);
    }

    private stepControls(parent: Node, left: number, right: number, y: number, size: number,
        names: readonly [string, string], index: number, count: number, select: (index: number) => void) {
        const dim = color('#ffffff55'), lit = color('#ffffff');
        const change = (step: number) => {
            if (step && (this.model.finished || this.transitioning)) return false;
            const next = index + step;
            if (next < 0 || next >= count) return false;
            index = next;
            minus.color = index === 0 ? dim : lit;
            plus.color = index === count - 1 ? dim : lit;
            select(index);
        };
        const minus = this.ui.control(parent, 'minus', names[0], left, y, size, () => change(-1));
        const plus = this.ui.control(parent, 'plus', names[1], right, y, size, () => change(1));
        change(0);
    }

    private makeZoomControls(viewport: Node) {
        const ui = this.ui;
        const root = nodeAt(this.fieldControls, '战场缩放', WIDTH - 116, this.fieldBottom - 41, 106, 32);
        ui.panel(root, 'slot', 0, 0, 106, 32, FIELD_PANEL_TINT);
        const indicator = label(root, '', 53, 16, 44, 13, INK, true, true);
        this.stepControls(root, 16, 90, 16, 24, ['缩小战场', '放大战场'], this.zoomIndex, battlefieldZooms.length, index => {
            this.zoomIndex = index;
            indicator.string = Math.round(battlefieldZooms[index] * 100) + '%';
        });

        let finger: number | null | undefined;
        viewport.on(Node.EventType.TOUCH_START, (event: EventTouch) => {
            if (finger === undefined) finger = event.getID();
        });
        viewport.on(Node.EventType.TOUCH_MOVE, (event: EventTouch) => {
            if (finger !== event.getID() || this.zoomIndex === 0 || this.model.finished || this.paused || this.eventOpen
                || this.transitioning || this.inspected || this.results || this.supplyAd?.activeInHierarchy) return;
            const delta = event.getUIDelta();
            this.focusX -= delta.x / (SCALE * this.zoom);
            this.focusY += delta.y / (SCALE * this.zoom);
            this.applyCamera();
        });
        const release = (event: EventTouch) => {
            if (finger === event.getID()) finger = undefined;
        };
        viewport.on(Node.EventType.TOUCH_END, release);
        viewport.on(Node.EventType.TOUCH_CANCEL, release);
    }

    private makePausePanel() {
        const { ui } = this;
        const h = 400;
        const y = (this.height - h) / 2;
        const resume = () => {
            this.paused = false;
            this.refresh();
        };
        const panel = this.pausePanel = ui.overlay(this.root, '暂停弹窗', WIDTH, this.height, [22, y, 496, h], resume, 'reuse');
        ui.dialogTitle(panel, '暂停', 22, y, 496);

        const options: [keyof Preferences, ArtKey, string][] = [
            ['music', 'musicNote', '背景音乐'],
            ['sound', 'speaker', '游戏音效'],
            ['numbers', 'damageDigits', '伤害数字'],
        ];
        options.forEach(([key, icon, name], index) => {
            const x = (WIDTH - 120 - (options.length - 1) * 129) / 2 + index * 129;
            const face = ui.panel(panel, 'steel', x, y + 84, 120, 88);
            const symbol = ui.icon(panel, icon, x + 60, y + 116, 34);
            const text = label(panel, name, x + 60, y + 150, 112, 16, INK, true, true);
            const update = () => {
                const enabled = this.feedback.prefs[key];
                ui.skin(face, enabled ? 'amber' : 'steel', 120, 88);
                symbol.grayscale = !enabled;
                symbol.color = color(enabled ? DARK : MUTED);
                text.color = color(enabled ? DARK : INK);
            };
            button(panel, '切换' + name, x, y + 84, 120, 88, () => {
                this.feedback.prefs[key] = !this.feedback.prefs[key];
                this.savePreferences();
                this.feedback.play('tap');
                if (key === 'music') this.feedback.refreshMusic();
                if (key === 'numbers') this.art.draw(this.model, this.feedback.prefs.numbers);
                update();
            }, face);
            update();
        });
        this.pauseBest = label(panel, '', WIDTH / 2, y + 218, 384, 20, AMBER, true, true);
        this.pauseWave = label(panel, '', WIDTH / 2, y + 255, 384, 20, INK, true, true);
        ui.panel(panel, 'card', 38, y + 295, 464, 88);
        ui.action(panel, '放弃', 'red', 63, y + 307, 197, 62, () => {
            this.withdrawn = true;
            this.refresh();
        }, '放弃', 22);
        ui.action(panel, '继续', 'amber', 280, y + 307, 197, 62, resume, '继续', 22);
    }

    private openEvent(timed = false) {
        if (this.model.finished || !this.model.hasRolledEvent || this.timedEvent || (!timed && this.transitioning)) return;
        this.purchaseHold.cancel();
        this.eventOpen = !timed;
        const { ui, model } = this;
        const panelHeight = timed ? 286 : 266;
        const cardY = this.centerY + 10;
        const root = timed ? ui.backdrop(this.root, '随机事件详情', WIDTH, this.height, '#46547770')
            : ui.overlay(this.root, '随机事件详情', WIDTH, this.height,
                [43, cardY - panelHeight / 2, 454, panelHeight], () => { this.eventOpen = false; });
        const card = nodeAt(root, '事件卡片', WIDTH / 2, cardY, 454, panelHeight, 0.5, 0.5);
        const y = -panelHeight / 2;
        if (timed) ui.panel(card, 'frame', -227, y, 454, panelHeight);
        ui.dialogTitle(card, '情报', -227, y, 454);
        label(card, '接下去10回合', 0, y + 81, 410, 17, BLUE, true, true);
        ui.icon(card, `event_${model.eventKind}`, 0, y + 139, 76);
        const [effect, bonus] = model.eventDescription.split(' · ');
        label(card, effect, 0, y + 199, 410, 18, eventStatus[model.eventKind].tint, true);
        if (bonus) label(card, bonus, 0, y + 227, 393, 15, AMBER, true);
        if (timed) {
            const countdown = label(card, '', 0, y + 260, 395, 28, AMBER, true, true);
            this.timedEvent = { root, countdown, fade: root.addComponent(UIOpacity) };
        }
    }

    private updateEventPopup() {
        const remaining = this.model.eventRemaining;
        if (remaining <= 0) {
            if (this.timedEvent) {
                this.timedEvent.root.active = false;
                this.timedEvent.root.destroy();
                this.timedEvent = undefined;
            }
            return;
        }
        if (!this.timedEvent) this.openEvent(true);
        if (!this.timedEvent) return;
        const { countdown, fade } = this.timedEvent;
        // Only opacity changes. The card and the player's view stay anchored throughout.
        const t = Math.min(1, (eventTransitionSeconds - remaining) / eventEnterSeconds, remaining / eventExitSeconds);
        fade.opacity = Math.round(255 * t * t * (3 - 2 * t));
        const left = this.model.eventCountdown;
        countdown.string = String(Math.max(1, Math.ceil(left - 1e-8)));
    }

    private makeConsole() {
        const { ui, model } = this;
        const root = nodeAt(this.root, '战斗控制台', 0, this.fieldBottom, WIDTH, CONSOLE_HEIGHT);
        ui.picture(root, 'shade', 0, 0, WIDTH, CONSOLE_HEIGHT + 150);
        ui.panel(root, 'frame', -4, -3, WIDTH + 8, CONSOLE_HEIGHT + 12);
        ui.panel(root, 'card', 13, 10, 182, 63);
        ui.icon(root, 'armor', 34, 32, 25);
        this.baseLevel = label(root, '', 52, 31, 69, 14, INK, false, true);
        this.baseHealth = label(root, '', 151, 31, 72, 15, MINT, true, true);
        this.healthBar = ui.meter(root, 'health', 24, 47, 160, 15);
        ui.panel(root, 'card', 197, 10, 91, 63);
        ui.icon(root, 'capacity', 219, 41, 25);
        this.population = label(root, '', 237, 41, 46, 16, MINT, false, true);
        const stock = (key: 'ore' | 'oil', x: number, w: number) => {
            const locked = key === 'oil' && !model.oilUnlocked;
            const valueY = locked ? 41 : 31;
            const card = ui.panel(root, 'card', x, 10, w, 63);
            if (key === 'ore') this.oreCard = card.node;
            ui.icon(root, key, x + 23, valueY, 25, 25);
            const total = label(root, '', x + 41, valueY, w - 48, 17, locked ? MUTED : key === 'ore' ? AMBER : BLUE, false, true);
            const rate = label(root, '', x + w / 2, 53, w - 13, 14, MUTED, true);
            rate.node.active = !locked;
            return [total, rate];
        };
        [this.ore, this.oreIncome] = stock('ore', 290, 117);
        [this.oil, this.oilIncome] = stock('oil', 409, 118);
        this.fixedSupply = this.makeAdButton(root, false);
        this.timedSupply = this.makeAdButton(root, true);
        const recruits: Upgrade[] = ['capacity', 'miner'];
        if (model.oilUnlocked) recruits.push('driller');
        recruits.push(...model.unitOptions);
        const commands = nodeAt(root, '战斗指令', 0, 0, WIDTH, CONSOLE_HEIGHT);
        const list = (tab: Tab, keys: Upgrade[]) => new UpgradeList(ui, commands, model, tab, false,
            keys, 77, CONSOLE_TAB_TOP - 84, this.lists?.[tab].scroll.getScrollOffset().y ?? 0, SCALE,
            key => this.purchase(key), key => this.inspect(key), this.purchaseHold);
        this.lists = { recruit: list('recruit', recruits), research: list('research',
            this.recoveryPending && !this.baseRevealed ? model.researchOptions.filter(key => key !== 'base') : model.researchOptions) };

        this.tabs = ui.tabPair(commands, CONSOLE_TAB_TOP, [['雇佣', 'rifle'], ['研究', 'research']],
            this.tab === 'recruit' ? 0 : 1, i => this.switchTab(i === 0 ? 'recruit' : 'research'));
        this.commandPanel = commands.addComponent(UIOpacity);
        this.updateTutorialCommands();
        this.revealCommands();
    }

    private updateTutorialCommands() {
        if (!this.showOpening || !this.commandPanel) return;
        const { hit, face, symbol, text } = this.tabs.controls[1];
        const canResearch = !this.recoveryPending || this.model.clearedWaves >= 1;
        for (const node of [hit, face.node, symbol.node, text.node]) node.active = canResearch;
        this.lists!.recruit.showRifleOnly(!this.minerRevealed, !this.fortified);
    }

    private inspect(key: SoldierKind) {
        if (this.model.finished || this.withdrawn || this.transitioning) return;
        this.purchaseHold.cancel();
        this.inspected = key;
        this.unitDetails = showUnitDetails(this.ui, this.root, this.height, this.model, key, {
            inBattle: true,
            close: () => {
                this.inspected = undefined;
                this.unitDetails = undefined;
            },
        });
    }

    private switchTab(tab: Tab) {
        this.purchaseHold.cancel();
        this.tab = tab;
        this.lists!.research.container.active = tab === 'research';
        this.lists!.recruit.container.active = tab === 'recruit';
        this.tabs.select(tab === 'recruit' ? 0 : 1);
        this.refresh();
    }

    private get canPurchase() {
        return !this.paused && !this.withdrawn && !this.model.finished && !this.inspected
            && !this.eventOpen && !this.transitioning && !this.supplyAd?.activeInHierarchy;
    }

    private purchase(key: Upgrade) {
        if (!this.canPurchase) return false;
        if (this.recoveryPending && !this.baseRevealed && key === 'base') return false;
        if (this.showOpening && !this.minerRevealed && (key === 'miner' || key === 'capacity')) return false;
        // Keep the first wave deterministic until the repair lesson.
        const step = this.opening?.target;
        if (this.showOpening && this.recoveryPending && !this.fortified && key === 'rifle'
            && this.model.levels.rifle) return false;
        if (this.opening && (!step || key !== guidedPurchase(step))) return false;
        const research = this.tab === 'research';
        const failure = this.model.buy(key);
        if (failure) {
            if (failure === populationShortage) {
                this.noticeTime = 1.5;
                this.populationNotice.active = true;
            }
            this.refresh();
            return false;
        }
        if (this.noticeTime > 0) {
            this.noticeTime = 0;
            this.populationNotice.active = false;
        }
        if (this.opening && step) {
            this.opening.completed(step, this.model);
            if (step === 'hire') this.actions.recruitedReinforcement();
            if (this.opening.done) this.updateTutorialCommands();
        }
        this.feedback.play(research ? 'upgrade' : 'deploy', 165);
        const repeating = this.purchaseHold.active;
        if (repeating && this.model.blockage(key)) this.purchaseHold.cancel();
        if (this.model.researchComplete(key) || (key === 'base' && !this.purchaseHold.active)) {
            this.actions.layout();
        } else {
            // Keep the original base button alive until release. Newly unlocked rows
            // must never take over the current gesture.
            if (key === 'base') this.pendingBaseLayout = true;
            if (!repeating) this.art.draw(this.model, this.feedback.prefs.numbers);
            this.refresh();
        }
        return true;
    }

    private refresh() {
        const { model, ui } = this;
        this.collectObjective();
        const current = Math.max(1, model.wave);
        this.wave.string = model.wave === 0 ? `战斗准备 ${Math.ceil(model.roundRemaining)}秒` : `第 ${current} 回合`;
        this.battleGold.string = inventory(model.earnedGold);
        setFill(this.waveBar, model.waveProgress);
        this.pauseIcon.spriteFrame = ui.frame(this.paused ? 'play' : 'pause');
        this.pausePanel.active = this.paused && !model.finished && !this.withdrawn;
        if (this.pausePanel.active) {
            this.pauseBest.string = '最高回合 ' + Math.max(this.actions.bestWave(), model.clearedWaves);
            this.pauseWave.string = '当前回合 ' + current;
        }
        this.population.string = `${model.population}/${model.capacity}`;
        this.population.color = color(model.population >= model.capacity ? AMBER : MINT);
        this.baseLevel.string = '基地 Lv.' + model.levels.base;
        // Show small repair ticks without displaying full health a second after a hit.
        const health = model.hp > 0 ? Math.max(0.1, Math.floor(model.hp * 10 + 1e-7) / 10) : 0;
        this.baseHealth.string = `${health}/${model.maxHp}`;
        const hp = model.hp / model.maxHp;
        this.baseHealth.color = color(hp < 0.3 ? RED : MINT);
        this.healthBar.spriteFrame = ui.frame(hp < 0.3 ? 'danger' : 'healthFill');
        setFill(this.healthBar, hp);
        this.ore.string = inventory(model.ore);
        this.oreIncome.string = `+${Number(model.oreRate.toFixed(1))}/s`;
        this.oil.string = model.oilUnlocked ? inventory(model.oil) : '未解锁';
        this.oilIncome.string = model.oilUnlocked ? `+${Number(model.oilRate.toFixed(1))}/s` : '';
        this.fixedSupply();
        this.timedSupply(!!model.adReward);
        this.objectivePanel.refresh(model.objective, this.objectiveFlashTime > 0);
        this.lists![this.tab].refresh();
        if (this.results || (!model.finished && !this.withdrawn)) return;
        this.purchaseHold.cancel();
        this.closeDetails();
        if (model.lost || this.withdrawn) this.updateDefeat(0);
        else this.showResults();
    }

    private closeDetails() {
        if (this.unitDetails) {
            this.unitDetails.active = false;
            this.unitDetails.destroy();
            this.unitDetails = undefined;
        }
        this.inspected = undefined;
    }

    private updateDefeat(dt: number) {
        if (!this.defeat) {
            // Persist rewards immediately, even if the player closes the game during the shot.
            this.settlement = this.actions.settle();
            this.defeat = new DefeatSequence(this.model);
            this.feedback.play('damage');
        }
        const scene = this.defeat;
        this.fieldControls.active = false;
        this.defeatShade.node.active = true;
        const before = scene.blastTime;
        scene.advance(dt);
        if (before < 0 && scene.blastTime >= 0) {
            this.feedback.play('impact');
            this.feedback.play('damage');
        }
        if (before < 0.31 && scene.blastTime >= 0.31) this.feedback.play('impact');
        this.defeatShade.opacity = Math.round(174 * Math.min(1, scene.elapsed / 0.48));
        const view = scene.camera(this.zoom, this.focusX, this.focusY);
        this.art.setView(view.zoom, view.x, view.y);
        this.art.drawDefeat(this.model, scene);
        if (scene.done) {
            if (dt > 0) this.feedback.play('lost');
            this.showResults();
        }
    }

    private showResults() {
        const { ui, model } = this;
        const cleared = model.clearedWaves;
        if (!this.settlement) this.feedback.play('clear');
        const loot = this.settlement ?? (this.settlement = this.actions.settle());
        const rewarded = hasRewards(loot);
        const camps = rewarded ? this.actions.opened() : [];
        const extra = camps.length ? 76 : 0;
        const h = rewarded ? 596 + extra : 398;
        const y = (this.height - h) / 2;
        const confirm = () => this.actions.home(loot);
        const root = this.results = ui.overlay(this.root, '战斗结算', WIDTH, this.height, [22, y, 496, h], confirm);
        ui.dialogTitle(root, '战斗结算', 22, y, 496);
        ui.panel(root, 'card', 36, y + 74, 468, 218);
        ui.panel(root, 'slot', 52, y + 90, 436, 186, '#ffffffde');
        const won = model.won && !this.withdrawn;
        label(root, won ? '防守成功' : '基地失守', 72, y + 116, 165, 16, won ? MINT : RED, false, true);
        label(root, '最高回合 ' + Math.max(this.actions.bestWave(), cleared), 391, y + 116, 154, 16, AMBER, true, true);
        label(root, '守住回合', 270, y + 149, 152, 20, BLUE, true, true);
        label(root, String(cleared), 270, y + 212, 318, 73, INK, true, true);

        if (!rewarded) {
            ui.action(root, '确认', 'amber', 172, y + 313, 196, 62, confirm, '确认', 22);
            return;
        }

        label(root, '获得奖励', 270, y + 325, 240, 23, AMBER, true, true);
        rewardTiles(ui, root, y + 356, resourceItems(loot));
        if (camps.length) {
            const w = (432 - 8 * (camps.length - 1)) / camps.length;
            camps.forEach((key, i) => {
                const x = 54 + i * (w + 8);
                const face = ui.panel(root, 'card', x, y + 476, w, 64, '#acf2d4');
                ui.icon(root, key, x + w / 2 - 40, y + 508, 36);
                label(root, buildings[key].name, x + w / 2 + 16, y + 497, w - 50, 15, MINT, true, true);
                label(root, '前往建设', x + w / 2 + 16, y + 518, w - 50, 13, AMBER, true);
                button(root, '前往建设' + buildings[key].name, x, y + 476, w, 64, () => this.actions.inspectCamp(key), face);
            });
        }

        const footer = y + 493 + extra;
        if (this.showOpening) {
            ui.action(root, cleared < 10 ? '前往升级' : '确认', 'amber', 172, footer, 196, 62, confirm, '确认', 22);
            return;
        }
        const remaining = this.actions.bonusRemaining();
        const canDouble = loot.gold > 0 && remaining > 0;
        const double = ui.action(root, '×2', paymentButtons.ad,
            67, footer, 183, 61, canDouble ? () => this.actions.claimGoldBonus(root, loot.gold, () => {
                this.actions.home({ ...loot, gold: loot.gold * 2 });
            }) : undefined, '广告金币翻倍', 22);
        double.node.setPosition(173, double.node.position.y);
        ui.icon(root, 'coin', 135, footer + 30, 25);
        ui.icon(root, 'video', 222, footer + 29, 25, 25, canDouble ? INK : MUTED);
        label(root, '今日剩余 ' + remaining + '/3', 158, footer + 78, 183, 14, MUTED, true);
        ui.action(root, '确认', 'amber', 290, footer, 183, 61, confirm, '确认', 22);
    }

}
