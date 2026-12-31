import { Color, Graphics, Label, Node, Sprite, UIOpacity } from 'cc';
import { rigSize } from './MotionSheet';
import type { Soldier } from './Defense';
import { drawBaseDestruction } from './BaseDestruction';
import type { DefeatSequence } from './DefeatSequence';
import { battlefieldWidth as WIDTH, Defense, Effect, station } from './Defense';
import { commandFrames, unitFrames } from './SpriteSheet';
import { ActorArt } from './ActorArt';
import { SkillArt } from './SkillArt';
import { fade, Layer } from './BattleLayer';
import { AccessoryArt } from './AccessoryArt';
import { AMBER, color, INK, label, nodeAt, Visuals } from './Visuals';

const hurt = color('#ff9784');
const hitFlash = color('#ff624d');
const repaired = color('#9affc8');
const lossText = color('#ff7969');
const healText = color('#60ffb0');
const scorched = color('#886961');
const smokeTints = Array.from({ length: 33 }, (_, i) => new Color(39 + i, 44 + i, 53 + i, (32 - i) * 6));
const padWidth = 110;
const padHeight = padWidth * commandFrames.pad[3] / commandFrames.pad[2];
const padY = 21;
export const overviewZoom = 0.5;

const landingColors = Array.from({ length: 33 }, (_, i) => new Color(43, 224, 255, Math.round(255 * i / 32)));
const landingLight = Array.from({ length: 33 }, (_, i) => new Color(213, 255, 255, Math.round(255 * i / 32)));

function combatNumber(parent: Node, width: number) {
    return label(parent, '', 0, 0, width, 15, INK, true, true, 1.8);
}

function numberScale(age: number) {
    return 1 + 0.16 * Math.max(0, 1 - age * 3.5);
}

// Keep a single readout per direction, even when several attackers land hits together.
class BasePulse {
    private age = 1;
    private amount = 0;
    private text: Label;
    private opacity: UIOpacity;

    constructor(parent: Node, private healing: boolean) {
        this.text = combatNumber(parent, 112);
        this.text.color = healing ? healText : lossText;
        this.opacity = this.text.node.addComponent(UIOpacity);
        this.text.node.active = false;
    }

    draw(delta: number, amount: number, visible: boolean, x: number, y: number, layer: Layer) {
        this.age += delta;
        if (amount > 1e-8) {
            if (this.age >= 0.85) {
                this.age = 0;
                this.amount = 0;
            }
            this.amount += amount;
            const value = Math.round(this.amount * 10) / 10;
            this.text.string = value ? (this.healing ? '+' : '−') + value : '';
        }
        const t = this.age / 0.85;
        this.text.node.active = visible && t < 1;
        if (t >= 1) return false;
        const side = this.healing ? 1 : -1;
        this.text.node.setPosition(x + side * 31, -y + 47 + 29 * (1 - (1 - t) ** 2));
        const scale = numberScale(t);
        this.text.node.setScale(scale, scale, 1);
        this.opacity.opacity = Math.round(255 * Math.min(1, (1 - t) * 4));
        if (this.healing) {
            layer.put('healBurst', x + 22, y - 6 - 30 * t, 38, 38, 0, fade(1 - t * t));
        } else if (t < 0.32) {
            const size = 30 + 80 * t;
            layer.put('spark', x - 23, y - 4, size, size, 0, fade(1 - t / 0.32));
        }
        return t < 0.2;
    }

    hide() { this.text.node.active = false; }
}

export class BattleArt {
    private world: Node;
    private perimeter: Sprite;
    private pad: Sprite;
    private zoom = 1;
    private screenX = WIDTH / 2;
    private screenY: number;
    private shadows: Layer;
    private groundEffects: Layer;
    private units: Layer;
    private effects: Layer;
    private health: Layer;
    private smoke: Layer;
    private smokeTime = 0;
    private deployment!: Graphics;
    private squadSize?: number;
    private arrivals: { unit: Soldier; age: number }[] = [];
    private numbers: Node;
    private damageLabels: { text: Label; fade: UIOpacity }[] = [];
    private actors: ActorArt;
    private skills: SkillArt;
    private gearArt: AccessoryArt;
    private cx = WIDTH / 2;
    private loss: BasePulse;
    private gain: BasePulse;
    private lastMissingHp?: number;
    private lastDamage = 0;

    constructor(viewport: Node, ui: Visuals, private cy: number, private top: number, private bottom: number) {
        this.screenY = cy;
        const root = this.world = nodeAt(viewport, '战场镜头', 0, -top, WIDTH, bottom);
        // The entire map exists at every zoom. Fit the terrain once, cropping the bleed on shorter screens.
        const texture = ui.frame('basin').rect;
        const scale = Math.max(WIDTH / texture.width, (bottom - top) / texture.height) / overviewZoom;
        const w = texture.width * scale, h = texture.height * scale;
        const mapY = cy + ((top + bottom) / 2 - cy) / overviewZoom;
        ui.picture(root, 'basin', this.cx - w / 2, mapY - h / 2, w, h);
        // The ring occupies 89% of the sprite. The four edge markers lie just outside it.
        const diameter = station.outer * 2 / 0.89;
        this.perimeter = ui.picture(root, 'perimeter', this.cx - diameter / 2, cy - diameter / 2, diameter, diameter, '#ffffffbd');
        ui.picture(root, 'shadow', this.cx - 50, cy + 19, 113, 28, '#1e364b87');
        this.pad = ui.icon(root, 'pad', this.cx, cy + padY, padWidth);
        this.shadows = new Layer(nodeAt(root, '驻扎与阴影', 0, 0, WIDTH, bottom), ui);
        this.groundEffects = new Layer(nodeAt(root, '范围伤害与残迹', 0, 0, WIDTH, bottom), ui);
        const gearGround = nodeAt(root, '哨兵场地', this.cx, cy, 0, 0);
        this.units = new Layer(nodeAt(root, '作战单位', 0, 0, WIDTH, bottom), ui);
        this.deployment = nodeAt(root, '增援落点', 0, 0, WIDTH, bottom).addComponent(Graphics);
        this.smoke = new Layer(nodeAt(root, '基地浓烟', 0, 0, WIDTH, bottom), ui);
        this.effects = new Layer(nodeAt(root, '战斗特效', 0, 0, WIDTH, bottom), ui);
        this.gearArt = new AccessoryArt(ui, gearGround, nodeAt(root, '哨兵特效', this.cx, cy, 0, 0));
        this.health = new Layer(nodeAt(root, '敌方生命', 0, 0, WIDTH, bottom), ui);
        this.loss = new BasePulse(root, false);
        this.gain = new BasePulse(root, true);
        this.actors = new ActorArt(this.cx, cy, this.shadows, this.groundEffects, this.units, this.effects, this.health);
        this.skills = new SkillArt(this.cx, cy, this.groundEffects, this.effects);
        this.numbers = nodeAt(viewport, '伤害数字', 0, -top, WIDTH, bottom);
    }

    setView(zoom: number, focusX: number, focusY: number) {
        this.zoom = zoom;
        this.screenX = this.cx - focusX * zoom;
        this.screenY = this.cy - focusY * zoom;
        this.world.setScale(zoom, zoom, 1);
        this.world.setPosition(this.screenX - this.cx * zoom, this.top - this.screenY + this.cy * zoom, 0);
    }

    drawSmoke(delta: number) {
        this.smokeTime = (this.smokeTime + delta) % 1.65;
        for (let i = 0; i < 9; i++) {
            const t = (this.smokeTime / 1.65 + i / 9) % 1;
            const x = this.cx - 20 + 22 * t + Math.sin(t * 7 + i * 2.1) * (3 + 4 * t);
            const y = this.cy - 17 - 72 * t;
            const size = (15 + 30 * t) * Math.min(1, t * 13);
            this.smoke.put('shadow', x, y, size, size * 0.92, 0, smokeTints[Math.round(t * 32)]);
        }
        this.smoke.finish();
    }

    // The squad is append-only during play. The first draw after a HUD rebuild
    // establishes the baseline without replaying deployment for existing troops.
    drawDeployments(model: Defense, dt: number) {
        for (let i = this.squadSize ?? model.squad.length; i < model.squad.length; i++) {
            this.arrivals.push({ unit: model.squad[i], age: 0 });
        }
        this.squadSize = model.squad.length;
        if (!this.arrivals.length) return;
        const g = this.deployment;
        g.clear();
        for (let i = this.arrivals.length - 1; i >= 0; i--) {
            const entry = this.arrivals[i];
            const t = entry.age / 0.72;
            if (t >= 1) {
                this.arrivals.splice(i, 1);
                continue;
            }
            entry.age += dt;
            const { unit } = entry;
            const size = rigSize[unit.kind];
            const x = this.cx + unit.x, y = -this.cy - unit.y - Math.min(20, size * 0.4);
            const radius = size * (0.41 + 0.52 * (1 - (1 - t) ** 3));
            const light = Math.round(32 * (1 - t * t));
            g.strokeColor = landingColors[Math.round(light * 0.45)];
            g.lineWidth = 6;
            g.ellipse(x, y, radius, radius * 0.38);
            g.stroke();
            g.strokeColor = landingLight[light];
            g.lineWidth = 1.6;
            g.ellipse(x, y, radius, radius * 0.38);
            g.stroke();
            // The column retracts first, leaving the unit silhouette clear.
            if (t < 0.45) {
                const beam = 1 - t / 0.45;
                for (const side of [-1, 1]) {
                    const edge = x + side * size * 0.36;
                    g.fillColor = landingColors[Math.round(8 * beam)];
                    g.rect(edge - 5, y, 10, size * 2.15 * beam);
                    g.fill();
                    g.fillColor = landingLight[Math.round(30 * beam)];
                    g.rect(edge - 1, y, 2, size * 1.9 * beam);
                    g.fill();
                }
            }
            for (let j = 0; j < 10; j++) {
                const angle = j * Math.PI / 5;
                const rise = size * (0.7 + (j * 7 % 5) * 0.28) * t;
                g.fillColor = j % 2 ? landingColors[light] : landingLight[light];
                g.rect(x + Math.cos(angle) * radius - 1, y + Math.sin(angle) * radius * 0.38 + rise, 2.5, 3 + 6 * (1 - t));
                g.fill();
            }
        }
    }

    draw(model: Defense, showNumbers = true, delta = 0) {
        this.drawDeployments(model, delta);
        const { cx, cy } = this;
        const { time } = model;
        const gear = model.accessories;
        this.gearArt.draw(gear, time);
        const critical = model.hp < model.maxHp * 0.3;
        if (critical) this.drawSmoke(delta);
        else this.smoke.finish();
        // Leave the existing red low-HP warning unobstructed.
        if (!critical) {
            this.shadows.put('padLights', cx, cy + padY, padWidth, padHeight,
                0, fade(0.44 + 0.34 * Math.sin(time * 1.55)));
        }
        const [, , w, h, size] = unitFrames.base;
        // Armor raises current and maximum HP equally, leaving missing HP unchanged.
        const missingHp = model.maxHp - model.hp;
        const lost = this.lastMissingHp === undefined ? 0 : model.damageTaken - this.lastDamage;
        const gained = (this.lastMissingHp ?? missingHp) - missingHp + lost;
        this.lastMissingHp = missingHp;
        this.lastDamage = model.damageTaken;
        const hit = this.loss.draw(delta, lost, showNumbers, cx, cy, this.effects);
        const healing = this.gain.draw(delta, gained, showNumbers, cx, cy, this.effects);
        const tint = hit ? hitFlash : healing ? repaired : critical && Math.sin(time * 7) > 0 ? hurt : Color.WHITE;
        this.units.put('base', cx, cy - 8, size, size * h / w, 0, tint);
        this.drawEnemies(model, model.enemies, time);
        for (const unit of model.squad) this.actors.soldier(model, unit);
        for (const unit of gear.mirrors) this.actors.soldier(model, unit, true);
        const hasAd = !!model.adReward || !!model.timedAdReward;
        let count = 0;
        for (const fx of model.effects) {
            this.skills.draw(fx, model);
            if (!showNumbers || !fx.damage || count >= 24) continue;
            if (this.showDamage(fx, count, hasAd)) count++;
        }
        this.finish(count);
    }

    drawDefeat(model: Defense, scene: DefeatSequence) {
        if (this.arrivals.length) {
            this.arrivals.length = 0;
            this.deployment.clear();
        }
        this.smoke.finish();
        this.loss.hide();
        this.gain.hide();
        const { elapsed, blastTime } = scene;
        this.perimeter.color = fade(0.74 * (1 - elapsed / 0.6));
        if (elapsed < 0.7) this.gearArt.drawSentinels(model.accessories, model.time, elapsed);
        // The blast briefly covers the attackers as the walls buckle.
        if (blastTime >= 0) {
            this.pad.color = scorched;
            this.drawEnemies(model, scene.enemies, model.time + elapsed);
        }
        drawBaseDestruction(this.cx, this.cy, blastTime, this.groundEffects, this.units, this.effects);
        if (blastTime < 0) this.drawEnemies(model, scene.enemies, model.time + elapsed);
        for (const unit of model.squad) this.actors.fallingSoldier(model, unit, elapsed);
        for (const unit of model.accessories.mirrors) this.actors.fallingSoldier(model, unit, elapsed, true);
        this.finish(0);
    }

    private drawEnemies(model: Defense, enemies: Defense['enemies'], time: number) {
        for (const enemy of enemies) {
            const margin = (enemy.boss ? 70 : 44) * this.zoom;
            const sx = this.screenX + enemy.x * this.zoom, sy = this.screenY + enemy.y * this.zoom;
            if (sx < -margin || sx > WIDTH + margin || sy < this.top - margin || sy > this.bottom + margin) continue;
            this.actors.enemy(model, enemy, this.gearArt, time);
        }
    }

    private finish(count: number) {
        for (; count < this.damageLabels.length; count++) this.damageLabels[count].text.node.active = false;
        this.gearArt.finish();
        this.shadows.finish();
        this.groundEffects.finish();
        this.units.finish();
        this.effects.finish();
        this.health.finish();
    }

    private showDamage(fx: Effect, count: number, hasAd: boolean) {
        const hitX = this.screenX + fx.x * this.zoom, hitY = this.screenY + fx.y * this.zoom;
        if (hitX < 0 || hitX > WIDTH || hitY < this.top || hitY > this.bottom) return false;
        const zoom = this.zoom;
        const x = Math.max(23 * zoom, Math.min(WIDTH - 23 * zoom, hitX));
        const age = 1 - fx.time / 0.22;
        const origin = hitY - (31 + age * 17) * zoom;
        // Keep rapid volleys readable. Skip overflow above a cluster or under an action button.
        let y = origin;
        for (let i = 0; i < count; i++) {
            const pos = this.damageLabels[i].text.node.position;
            if (Math.abs(x - pos.x) < 35 * zoom && Math.abs(y + pos.y) < 18 * zoom) {
                y = -pos.y - 19 * zoom;
                if (y < origin - 41 * zoom) return false;
                i = -1;
            }
        }
        if (y < this.top + 11 * zoom || (x < 120 && y < 113) || (x > 312 && y < 125)) return false;
        if ((hasAd && x < 105 && y > this.bottom - 86) || (x > 401 && y > this.bottom - 51)) return false;
        let entry = this.damageLabels[count];
        if (!entry) {
            const text = combatNumber(this.numbers, 62);
            text.overflow = Label.Overflow.NONE;
            text.cacheMode = Label.CacheMode.CHAR;
            entry = { text, fade: text.node.addComponent(UIOpacity) };
            this.damageLabels.push(entry);
        }
        const { text, fade } = entry;
        text.node.active = true;
        text.node.setPosition(x, -y);
        const scale = zoom * numberScale(age);
        text.node.setScale(scale, scale, 1);
        fade.opacity = Math.round(255 * Math.min(1, fx.time / 0.065));
        text.string = String(Math.max(1, Math.round(fx.damage!)));
        text.color = color(fx.radius ? AMBER : INK);
        return true;
    }
}
