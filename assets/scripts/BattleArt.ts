import { Color, Label, Node, Sprite, UIOpacity } from 'cc';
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
const scorched = color('#886961');
const padWidth = 110;
const padHeight = padWidth * commandFrames.pad[3] / commandFrames.pad[2];
const padY = 21;
export const overviewZoom = 0.5;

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
    private numbers: Node;
    private damageLabels: { text: Label; fade: UIOpacity }[] = [];
    private actors: ActorArt;
    private skills: SkillArt;
    private gearArt: AccessoryArt;
    private cx = WIDTH / 2;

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
        this.effects = new Layer(nodeAt(root, '战斗特效', 0, 0, WIDTH, bottom), ui);
        this.gearArt = new AccessoryArt(ui, gearGround, nodeAt(root, '哨兵特效', this.cx, cy, 0, 0));
        this.health = new Layer(nodeAt(root, '敌方生命', 0, 0, WIDTH, bottom), ui);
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

    draw(model: Defense, showNumbers = true) {
        const { cx, cy } = this;
        const { time } = model;
        const gear = model.accessories;
        this.gearArt.draw(gear, time);
        const critical = model.hp < model.maxHp * 0.3;
        // Leave the existing red low-HP warning unobstructed.
        if (!critical) {
            this.shadows.put('padLights', cx, cy + padY, padWidth, padHeight,
                0, fade(0.44 + 0.34 * Math.sin(time * 1.55)));
        }
        const [, , w, h, size] = unitFrames.base;
        this.units.put('base', cx, cy - 8, size, size * h / w, 0, critical && Math.sin(time * 7) > 0 ? hurt : Color.WHITE);
        this.drawEnemies(model, model.enemies, time);
        for (const unit of model.squad) this.actors.soldier(model, unit);
        for (const unit of gear.mirrors) this.actors.soldier(model, unit, true);
        const hasAd = !!model.adReward;
        let count = 0;
        for (const fx of model.effects) {
            this.skills.draw(fx, model);
            if (!showNumbers || !fx.damage || count >= 24) continue;
            if (this.showDamage(fx, count, hasAd)) count++;
        }
        this.finish(count);
    }

    drawDefeat(model: Defense, scene: DefeatSequence) {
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
            const text = label(this.numbers, '', 0, 0, 62, 15, INK, true, true, 1.8);
            text.overflow = Label.Overflow.NONE;
            text.cacheMode = Label.CacheMode.CHAR;
            entry = { text, fade: text.node.addComponent(UIOpacity) };
            this.damageLabels.push(entry);
        }
        const { text, fade } = entry;
        text.node.active = true;
        text.node.setPosition(x, -y);
        const scale = zoom * (1 + 0.16 * Math.max(0, 1 - age * 3.5));
        text.node.setScale(scale, scale, 1);
        fade.opacity = Math.round(255 * Math.min(1, fx.time / 0.065));
        text.string = String(Math.max(1, Math.round(fx.damage!)));
        text.color = color(fx.radius ? AMBER : INK);
        return true;
    }
}
