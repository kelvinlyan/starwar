import {
    BlockInputEvents, Color, EventTouch, Graphics, Label, Layers, Mask, Node, Rect, ScrollView, Size, Sprite,
    SpriteFrame, Texture2D, UITransform, Vec2, resources,
} from 'cc';
import type { UnitKey } from './SpriteSheet';
import { abilityFrames, commandFrames, invasionFrames, launchFrames, motionNames, recordFrames, sentinelFrames, textures, unitFrames, waveEventFrames, workshopFrames } from './SpriteSheet';
import { FXKey, motionSheets, MotionKey } from './MotionSheet';

export const INK = '#f1f6f8';
export const MUTED = '#a6b8c8';
export const MINT = '#6ae6be';
export const AMBER = '#ffbc74';
export const BLUE = '#76dbea';
export const RED = '#ff8979';
export const DARK = '#102237';

const colors = new Map<string, Color>();
export function color(hex: string) {
    let value = colors.get(hex);
    if (!value) {
        value = new Color().fromHEX(hex);
        colors.set(hex, value);
    }
    return value;
}

const banners = ['armory', 'sortie', 'cargo', 'missions'] as const;
type Gauge = 'health' | 'wave' | 'progress';
export type ArtKey = keyof typeof commandFrames | keyof typeof abilityFrames | keyof typeof invasionFrames | keyof typeof waveEventFrames
    | keyof typeof sentinelFrames | keyof typeof workshopFrames | keyof typeof recordFrames | UnitKey | MotionKey | FXKey | typeof banners[number]
    | 'frontier' | 'hangar' | 'basin' | 'diamond' | 'shade' | 'danger' | `${Gauge}Fill`;
const borders = {
    // Left & right, top & bottom, and the display scale of the protected corners.
    frame: [54, 42, 0.48], card: [23, 22, 0.59], slot: [20, 20, 0.58],
    dock: [55, 47, 0.49], shortcut: [45, 48, 0.5],
    titleBar: [39, 34, 0.55],
    // Stretch only the space between the slashes and arrows on the 76-unit home button.
    deploy: [124, 40, 76 / commandFrames.deploy[3]],
    steel: [34, 36, 0.58], amber: [34, 36, 0.58], jade: [34, 36, 0.58],
    blue: [34, 36, 0.58], red: [27, 27, 0.59],
    track: [17, 12, 0.31], progress: [17, 12, 0.31],
    silverReward: [51, 51, 0.52], goldReward: [51, 51, 0.52],
    disabled: [17, 17, 0.55],
} as const;
export type Plate = keyof typeof borders;

// Match the battle recruit and research buttons, and the home battle button.
const outlinedPaymentText = { text: '#ffffff', outline: 2 } as const;
const freePayment = {
    plate: 'jade', tint: '#ffffff', grayscale: false, ...outlinedPaymentText, fill: '#20c5a6', edge: '#83ebd4',
} as const;
const bluePayment = { plate: 'blue', tint: '#ffffff', grayscale: false, ...outlinedPaymentText } as const;

export const paymentButtons = {
    free: freePayment,
    ad: freePayment,
    recruit: freePayment,
    gold: bluePayment,
    research: bluePayment,
    blueprints: bluePayment,
    diamonds:   { plate: 'amber', tint: '#ffffff', grayscale: false, ...outlinedPaymentText },
    chip:       { plate: 'jade',  tint: '#0da5c7', grayscale: true,  ...outlinedPaymentText },
    key:        { plate: 'jade',  tint: '#ff468e', grayscale: true,  ...outlinedPaymentText },
    disabled:   { plate: 'steel', tint: '#bbc3d4', grayscale: false, text: MUTED },
} as const;
type PaymentStyle = typeof paymentButtons[keyof typeof paymentButtons];
export type ButtonSkin = Plate | PaymentStyle;
type TabSpec = readonly [title: string, icon: ArtKey];

function buttonText(skin: ButtonSkin) {
    if (typeof skin !== 'string') return skin.text;
    return skin === 'jade' || skin === 'amber' || skin === 'deploy' ? DARK : INK;
}

export function styleButtonLabel(text: Label, skin: ButtonSkin) {
    text.color = color(buttonText(skin));
    if (typeof skin !== 'string' && 'outline' in skin) {
        text.enableOutline = true;
        text.outlineColor = color('#000000');
        text.outlineWidth = skin.outline;
    } else {
        text.enableOutline = false;
    }
}

export const statValue = (value: number) => Number(value.toFixed(2)).toString();

const amountSuffixes = ['k', 'M', 'B', 'T'];

export function amount(value: number) {
    if (Math.abs(value) <= 1000) return String(Math.floor(value));
    let scaled = Math.abs(value) / 1000;
    for (const suffix of amountSuffixes) {
        const rounded = Math.round(scaled * 10) / 10;
        if (rounded < 1000) return (value < 0 ? '-' : '') + rounded.toFixed(1) + suffix;
        scaled /= 1000;
    }
    return value.toExponential(1).replace('e+', 'e');
}

export const inventory = amount;

export function nodeAt(parent: Node, name: string, x: number, y: number, w: number, h: number, ax = 0, ay = 1) {
    const node = new Node(name);
    node.layer = Layers.Enum.UI_2D;
    parent.addChild(node);
    node.setPosition(x, -y);
    const transform = node.addComponent(UITransform);
    transform.setContentSize(w, h);
    transform.setAnchorPoint(ax, ay);
    return node;
}

export function label(parent: Node, content: string, x: number, y: number, w: number, size: number,
    tint = INK, center = false, bold = false, stroke = 0) {
    const node = nodeAt(parent, content ? '文字 · ' + content : '数值', x, y, w, size + 9, center ? 0.5 : 0, 0.5);
    const text = node.addComponent(Label);
    text.fontFamily = '"Microsoft YaHei", "PingFang SC", "Noto Sans CJK SC", "Droid Sans Fallback", sans-serif';
    text.fontSize = size;
    text.lineHeight = size + 4;
    text.isBold = bold;
    text.horizontalAlign = center ? Label.HorizontalAlign.CENTER : Label.HorizontalAlign.LEFT;
    text.verticalAlign = Label.VerticalAlign.CENTER;
    text.overflow = Label.Overflow.SHRINK;
    text.enableWrapText = false;
    text.color = color(tint);
    if (stroke) {
        text.enableOutline = true;
        text.outlineColor = color('#0b1827');
        text.outlineWidth = stroke;
    }
    text.string = content;
    return text;
}

export function buttonLabel(parent: Node, content: string, x: number, y: number, w: number, size: number, skin: ButtonSkin) {
    const text = label(parent, content, x, y, w, size, buttonText(skin), true, true);
    styleButtonLabel(text, skin);
    return text;
}

// A screen may capture the visible face before an action rebuilds its nodes.
// Returning false from the action suppresses feedback for rejected taps.
export type ButtonAction = () => void | boolean;
export const buttonFeedback = new WeakMap<Node, (face: Sprite | Graphics) => () => void>();

// One held button owns the gesture. The screen drives it with unscaled UI time.
export class ButtonHold {
    private press?: { hit: Node; fire: () => boolean; release: () => void; wait: number; repeated: boolean };

    get active() { return !!this.press; }

    start(hit: Node, fire: () => boolean, release: () => void) {
        this.cancel();
        this.press = { hit, fire, release, wait: 0.4, repeated: false };
    }

    cancel() {
        this.press?.release();
        this.press = undefined;
    }

    end() {
        const press = this.press;
        this.cancel();
        if (press && !press.repeated) press.fire();
    }

    update(dt: number) {
        const press = this.press;
        if (!press) return;
        if (!press.hit.activeInHierarchy) return this.cancel();
        press.wait -= dt;
        if (press.wait > 1e-8) return;
        // Never catch up by charging several purchases in one frame.
        press.wait = Math.max(0.04, press.wait + 0.16);
        press.repeated = true;
        if (!press.fire()) this.cancel();
    }
}

// Separate hit boxes keep the interactive area stable during press feedback and scrolling.
export function button(parent: Node, name: string, x: number, y: number, w: number, h: number,
    action: ButtonAction, face?: Sprite | Graphics, hold?: ButtonHold) {
    const hit = nodeAt(parent, name, x, y, w, h);
    let finger: number | null | undefined;
    let scale = 1;
    const restore = () => {
        if (face?.isValid) face.node.setScale(scale, scale, 1);
    };
    const release = () => {
        finger = undefined;
        restore();
    };
    const fire = () => {
        restore();
        let play: (() => void) | undefined;
        if (face) {
            for (let root: Node | null = parent; root && !play; root = root.parent) {
                play = buttonFeedback.get(root)?.(face);
            }
        }
        if (action() === false) return false;
        play?.();
        return true;
    };
    hit.on(Node.EventType.TOUCH_START, (e: EventTouch) => {
        if (finger !== undefined) return;
        finger = e.getID();
        scale = face?.node.scale.x ?? 1;
        face?.node.setScale(scale * 0.96, scale * 0.96, 1);
        hold?.start(hit, fire, release);
    });
    if (hold) hit.on(Node.EventType.TOUCH_MOVE, (e: EventTouch) => {
        if (finger !== e.getID()) return;
        if (Vec2.distance(e.getUILocation(), e.getUIStartLocation()) > 12
            || !hit.getComponent(UITransform)!.hitTest(e.getLocation())) hold.cancel();
    });
    hit.on(Node.EventType.TOUCH_CANCEL, (e: EventTouch) => {
        if (finger !== e.getID()) return;
        if (hold) hold.cancel();
        else release();
    });
    hit.on(Node.EventType.TOUCH_END, (e: EventTouch) => {
        if (!hit.activeInHierarchy || finger !== e.getID()) return;
        if (hold) hold.end();
        else {
            finger = undefined;
            fire();
        }
    });
    return hit;
}

type Bounds = readonly [x: number, y: number, width: number, height: number];

export function dismissOutside(parent: Node, [x, y, w, h]: Bounds, [px, py, pw, ph]: Bounds, dismiss: () => void) {
    const right = px + pw, bottom = py + ph;
    const areas: Bounds[] = [
        [x, y, w, py - y],
        [x, bottom, w, y + h - bottom],
        [x, py, px - x, ph],
        [right, py, x + w - right, ph],
    ];
    for (const [left, top, width, height] of areas) {
        if (width > 0 && height > 0) button(parent, '点击外侧关闭', left, top, width, height, dismiss);
    }
}

export function setFill(sprite: Sprite, progress: number) {
    sprite.fillRange = Math.min(1, Math.max(0, progress));
    sprite.node.active = progress > 0;
}

function cutFrame(texture: Texture2D, x: number, y: number, w: number, h: number) {
    const frame = new SpriteFrame();
    frame.reset({ texture, rect: new Rect(x, y, w, h), originalSize: new Size(w, h) });
    frame.packable = false;
    return frame;
}

function place(parent: Node, name: string, frame: SpriteFrame, x: number, y: number, w: number, h: number) {
    const node = nodeAt(parent, name, x + w / 2, y + h / 2, w, h, 0.5, 0.5);
    const sprite = node.addComponent(Sprite);
    sprite.sizeMode = Sprite.SizeMode.CUSTOM;
    sprite.spriteFrame = frame;
    return sprite;
}

export function launchScreen(parent: Node, art: Texture2D | null, title: string, width: number, height: number,
    bottom: number, retry: () => void) {
    const root = nodeAt(parent, '启动', -width / 2, -height / 2, width, height);
    const frames: SpriteFrame[] = [];
    const cy = Math.min(height * 0.836, height - bottom - 96);
    let fill: Sprite | undefined;
    if (art) {
        const picture = (name: keyof typeof launchFrames, x: number, y: number, w: number, h: number) => {
            const [u, v, rw, rh] = launchFrames[name];
            const frame = cutFrame(art, u, v, rw, rh);
            frames.push(frame);
            return place(root, name, frame, x, y, w, h);
        };
        const w = Math.max(width, height * 9 / 16);
        picture('poster', (width - w) * 0.38, 0, w, height);
        const track = picture('track', width / 2 - 207, cy - 5, 414, 10);
        track.spriteFrame!.insetLeft = track.spriteFrame!.insetRight = 17;
        track.type = Sprite.Type.SLICED;
        fill = picture('fill', width / 2 - 205, cy - 3, 410, 6);
        fill.type = Sprite.Type.FILLED;
        fill.fillType = Sprite.FillType.HORIZONTAL;
        fill.fillStart = 0;
    } else {
        label(root, title, width / 2, height / 2, width - 60, 48, AMBER, true, true);
    }
    const status = label(root, '', width / 2, cy + 40, width - 90, 22, INK, true, true, 2);
    const hit = button(root, '重试', width / 2 - 274, cy - 26, 548, 110, retry);
    const update = (value: number, failed: boolean) => {
        if (fill) setFill(fill, value);
        hit.active = failed;
        status.color = color(failed ? AMBER : INK);
        status.string = failed ? '资源加载失败，点击重试' : '正在部署星际基地  ' + Math.round(value * 100) + '%';
    };
    const destroy = () => {
        root.active = false;
        root.destroy();
        for (const frame of frames) frame.destroy();
    };
    return { update, destroy };
}

/** All screens and combat pools share these frames, including across resize and purchases. */
export class Visuals {
    private readonly frames = new Map<ArtKey, SpriteFrame>();

    static async load(onProgress: (fraction: number) => void) {
        let completed = 0;
        const loaded = await Promise.all(textures.map(name => new Promise<Texture2D>((resolve, reject) =>
            resources.load(name + '/texture', Texture2D, (error, texture) => {
                if (error) return reject(error);
                onProgress(++completed / textures.length);
                resolve(texture);
            }))));
        return new Visuals(loaded);
    }

    private constructor(private readonly sheets: Texture2D[]) {
        for (const texture of sheets) texture.addRef();
        const [army, command, frontier, basin, hangar, dispatches, abilities, invasion, diamond, events, sentinels, workshop, records] = sheets;
        const register = (key: ArtKey, texture: Texture2D, x = 0, y = 0, w = texture.width, h = texture.height) => {
            const frame = cutFrame(texture, x, y, w, h);
            if (key in borders) {
                const [horizontal, vertical] = borders[key as Plate];
                frame.insetLeft = frame.insetRight = horizontal;
                frame.insetTop = frame.insetBottom = vertical;
            }
            this.frames.set(key, frame);
        };
        for (const key of Object.keys(unitFrames) as UnitKey[]) {
            const [x, y, w, h] = unitFrames[key];
            register(key, army, x, y, w, h);
        }
        for (const key of Object.keys(commandFrames) as (keyof typeof commandFrames)[]) {
            const [x, y, w, h] = commandFrames[key];
            register(key, command, x, y, w, h);
        }
        for (const key of Object.keys(abilityFrames) as (keyof typeof abilityFrames)[]) {
            const [x, y, w, h] = abilityFrames[key];
            register(key, abilities, x, y, w, h);
        }
        for (const key of Object.keys(invasionFrames) as (keyof typeof invasionFrames)[]) {
            const [x, y, w, h] = invasionFrames[key];
            register(key, invasion, x, y, w, h);
        }
        for (const key of Object.keys(waveEventFrames) as (keyof typeof waveEventFrames)[]) {
            register(key, events, ...waveEventFrames[key]);
        }
        for (const key of Object.keys(sentinelFrames) as (keyof typeof sentinelFrames)[]) {
            register(key, sentinels, ...sentinelFrames[key]);
        }
        for (const key of Object.keys(recordFrames) as (keyof typeof recordFrames)[]) {
            register(key, records, ...recordFrames[key]);
        }
        for (const name of motionNames) {
            const texture = sheets[textures.indexOf(name)];
            for (const [key, region] of Object.entries(motionSheets[name].frames)) {
                register(key as MotionKey | FXKey, texture, ...region);
            }
        }
        // Only clip the colored interior. The track keeps its steel end caps at every fill level.
        for (const key of ['health', 'wave', 'progress'] as const) {
            const [x, y, w, h] = commandFrames[key];
            register(`${key}Fill`, command, x + 17, y + 8, w - 34, h - 16);
        }
        // Solid inner texture for modal dimming, scroll stencils and the low-HP gauge.
        for (const [key, source] of [['shade', 'frame'], ['danger', 'red']] as const) {
            const [x, y, w, h] = commandFrames[source];
            register(key, command, x + Math.floor(w / 2) - 8, y + Math.floor(h / 2) - 8, 16, 16);
        }
        register('frontier', frontier);
        register('basin', basin);
        register('hangar', hangar);
        register('diamond', diamond);
        register('fabricator', workshop, ...workshopFrames.fabricator);
        register('chip', workshop, ...workshopFrames.chip);
        const height = dispatches.height / banners.length;
        banners.forEach((key, i) => register(key, dispatches, 0, i * height + 2, dispatches.width, height - 4));
    }

    destroy() {
        for (const frame of this.frames.values()) frame.destroy();
        this.frames.clear();
        for (const texture of this.sheets) texture.decRef();
    }

    frame(key: ArtKey) { return this.frames.get(key)!; }

    picture(parent: Node, key: ArtKey, x: number, y: number, w: number, h: number, tint?: string) {
        const sprite = place(parent, key, this.frame(key), x, y, w, h);
        if (tint) sprite.color = color(tint);
        return sprite;
    }

    icon(parent: Node, key: ArtKey, cx: number, cy: number, maxW: number, maxH = maxW, tint?: string) {
        const rect = this.frame(key).rect;
        const ratio = Math.min(maxW / rect.width, maxH / rect.height);
        const w = rect.width * ratio, h = rect.height * ratio;
        return this.picture(parent, key, cx - w / 2, cy - h / 2, w, h, tint);
    }

    panel(parent: Node, skin: ButtonSkin, x: number, y: number, w: number, h: number, tint?: string) {
        const sprite = this.picture(parent, typeof skin === 'string' ? skin : skin.plate, x, y, w, h);
        sprite.type = Sprite.Type.SLICED;
        this.skin(sprite, skin, w, h, tint);
        return sprite;
    }

    skin(sprite: Sprite, skin: ButtonSkin, w: number, h: number, tint?: string) {
        const key = typeof skin === 'string' ? skin : skin.plate;
        sprite.grayscale = typeof skin !== 'string' && skin.grayscale;
        sprite.color = color(typeof skin === 'string' ? tint ?? '#ffffff' : skin.tint);
        const scale = borders[key][2];
        sprite.spriteFrame = this.frame(key);
        sprite.node.getComponent(UITransform)!.setContentSize(w / scale, h / scale);
        sprite.node.setScale(scale, scale, 1);
    }

    // Shared by both full-page tabs and the battle console, which switches lists in place.
    tabPair(parent: Node, y: number, tabs: readonly [TabSpec, TabSpec], selected: number,
        onSelect: (index: number) => void) {
        const width = 252, height = 58;
        const controls = tabs.map(([title, icon], index) => {
            const x = 14 + index * (width + 8);
            const left = x + (width - 44 - title.length * 21) / 2;
            const face = this.panel(parent, 'steel', x, y, width, height);
            const symbol = this.icon(parent, icon, left + 17, y + 29, 34);
            const text = label(parent, title, x + width / 2 + 22, y + 29, 126, 21, INK, true, true);
            const hit = button(parent, title + '页卡', x, y - 3, width, height + 6, () => {
                if (index === selected) return false;
                onSelect(index);
            }, face);
            return { hit, face, text, symbol, icon };
        });
        const select = (active: number) => {
            selected = active;
            controls.forEach(({ face, text, symbol, icon }, i) => {
                this.skin(face, i === active ? 'amber' : 'steel', width, height);
                text.color = color(i === active ? DARK : INK);
                if (icon === 'research' || icon === 'trophy') symbol.color = color(i === active ? DARK : '#ffffff');
            });
        };
        select(selected);
        return { select, controls };
    }

    dialogTitle(parent: Node, title: string, x: number, y: number, width: number) {
        this.panel(parent, 'titleBar', x + 14, y + 13, width - 28, 48);
        return label(parent, title, x + width / 2, y + 37, Math.min(246, width - 64), 23, INK, true, true);
    }

    fragmentProgress(parent: Node, count: number, cost: number, x: number, y: number, w: number, h: number) {
        if (!cost) {
            this.icon(parent, 'check', x + w / 2 - 26, y + h / 2, 16);
            label(parent, '已满级', x + w / 2 + 9, y + h / 2, 52, 15, MINT, true, true);
            return;
        }
        const bar = this.meter(parent, count >= cost ? 'health' : 'progress', x, y, w, h);
        setFill(bar, count / cost);
        label(parent, count + '/' + cost, x + w / 2, y + h / 2, w - 8, h - 8, INK, true, true, 1.7);
    }

    fragmentUpgrade(parent: Node, height: number, level: number, count: number, cost: number,
        name: string, upgrade: () => void) {
        if (cost) this.fragmentProgress(parent, count, cost, 89, height - 141, 286, 26);
        const title = !cost ? '已满级' : level ? '升级' : '激活';
        this.action(parent, title, paymentButtons.free, 114, height - (cost ? 93 : 114), 236, 68,
            cost > 0 && count >= cost ? upgrade : undefined, name, 22);
    }

    action(parent: Node, title: string, skin: ButtonSkin, x: number, y: number, w: number, h: number,
        action?: () => void, name = title, size = 19) {
        const style = action ? skin : paymentButtons.disabled;
        const face = this.panel(parent, style, x, y, w, h);
        const caption = buttonLabel(parent, title, x + w / 2, y + h / 2 - 1, w - 21, size, style);
        if (action) button(parent, name, x, y, w, h, action, face);
        return caption;
    }

    compactPaymentGroup(parent: Node, title: string, bottom: number, full: boolean) {
        const controls = nodeAt(parent, title, 106, bottom, 328, 83);
        this.panel(controls, 'slot', 0, 0, 328, 83);
        label(controls, title, 164, 19, 120, 19, INK, true, true);
        if (full) {
            this.icon(controls, 'check', 111, 53, 21);
            label(controls, '碎片已集齐', 177, 53, 118, 18, MINT, true, true);
            return;
        }

        return (x: number, text: string, style: ButtonSkin, name: string,
            run?: () => void, icon?: ArtKey) => {
            const caption = this.action(controls, text, style, x, 32, 142, 42, run, name, 17);
            if (icon) {
                caption.node.setPosition(x + 82, caption.node.position.y);
                this.icon(controls, icon, x + 48, 53, 22);
            }
        };
    }

    paymentAction(parent: Node, title: string, skin: PaymentStyle, x: number, y: number, w: number, h: number,
        detail: string, icon: ArtKey | undefined, name: string, action?: () => void) {
        const style = action ? skin : paymentButtons.disabled;
        const face = this.panel(parent, style, x, y, w, h);
        const center = x + w / 2;
        const line = y + Math.round(h * 0.68);
        buttonLabel(parent, title, center, y + Math.round(h * 0.29), w - 28, 20, style);
        const width = icon ? Math.min(w - 58, Math.max(18, detail.length * 13)) : w - 28;
        if (icon) this.icon(parent, icon, center - width / 2 - 3, line, 24);
        buttonLabel(parent, detail, center + (icon ? 15 : 0), line, width, 19, style);
        if (action) button(parent, name, x, y, w, h, action, face);
    }

    control(parent: Node, key: ArtKey, name: string, x: number, y: number, size: number, action: ButtonAction) {
        const face = this.icon(parent, key, x, y, size);
        const touch = Math.max(46, size + 4);
        button(parent, name, x - touch / 2, y - touch / 2, touch, touch, action, face);
        return face;
    }

    meter(parent: Node, key: Gauge, x: number, y: number, w: number, h: number) {
        this.panel(parent, 'track', x, y, w, h);
        const fill = this.picture(parent, `${key}Fill`, x + 4, y + 3, w - 8, h - 6);
        fill.type = Sprite.Type.FILLED;
        fill.fillType = Sprite.FillType.HORIZONTAL;
        fill.fillStart = 0;
        fill.fillRange = 1;
        return fill;
    }

    backdrop(parent: Node, name: string, w: number, h: number, tint = '#555a83d9') {
        const root = nodeAt(parent, name, 0, 0, w, h);
        root.addComponent(BlockInputEvents);
        this.picture(root, 'shade', -80, -160, w + 160, h + 320, tint);
        return root;
    }

    overlay(parent: Node, name: string, w: number, h: number, panel: Bounds, dismiss?: () => void,
        lifetime: 'once' | 'reuse' = 'once') {
        const root = this.backdrop(parent, name, w, h);
        if (dismiss) dismissOutside(root, [-80, -160, w + 160, h + 320], panel, () => {
            root.active = false;
            if (lifetime === 'once') root.destroy();
            dismiss();
        });
        this.panel(root, 'frame', ...panel);
        return root;
    }

    viewport(parent: Node, name: string, x: number, y: number, w: number, h: number) {
        const view = nodeAt(parent, name, x, y, w, h);
        // Configure the sprite stencil before onLoad so Creator never constructs a graphics mask.
        view.active = false;
        const mask = view.addComponent(Mask);
        mask.type = Mask.Type.SPRITE_STENCIL;
        const stencil = mask.subComp as Sprite;
        stencil.sizeMode = Sprite.SizeMode.CUSTOM;
        stencil.spriteFrame = this.frame('shade');
        view.active = true;
        return view;
    }

    scroll(parent: Node, name: string, x: number, y: number, w: number, h: number, total: number,
        offset: number, scale: number) {
        const view = this.viewport(parent, name, x, y, w, h);
        const content = nodeAt(view, '滚动内容', 0, 0, w, Math.max(total, h));
        const scroll = view.addComponent(ScrollView);
        scroll.horizontal = false;
        scroll.vertical = total > h;
        scroll.elastic = false;
        scroll.cancelInnerEvents = true;
        scroll.content = content;
        if (total > h) {
            const length = Math.max(28, h * h / total);
            const travel = h - length;
            const max = total - h;
            const cx = x + w - 4;
            const rail = nodeAt(parent, name + ' · 滚动条', cx, y + h / 2, 30, h, 0.5, 0.5);
            this.panel(rail, 'track', -h / 2, -4, h, 8).node.angle = -90;
            const thumb = this.panel(rail, 'progress', -length / 2, -4, length, 8);
            thumb.node.angle = -90;
            const sync = () => {
                const ratio = Math.min(1, Math.max(0, scroll.getScrollOffset().y / max));
                thumb.node.setPosition(0, travel * (0.5 - ratio));
            };
            content.on(Node.EventType.TRANSFORM_CHANGED, sync);
            rail.on(Node.EventType.TOUCH_START, () => scroll.stopAutoScroll());
            rail.on(Node.EventType.TOUCH_MOVE, (e: EventTouch) => {
                const next = scroll.getScrollOffset().y - e.getUIDelta().y / scale * max / travel;
                scroll.scrollToOffset(new Vec2(0, Math.min(max, Math.max(0, next))));
                sync();
            });
            if (offset > 0) scroll.scrollToOffset(new Vec2(0, Math.min(max, offset)));
            sync();
        }
        return { scroll, content };
    }
}
