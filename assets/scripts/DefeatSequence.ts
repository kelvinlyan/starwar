import type { Defense, Enemy } from './Defense';
import { baseCameraView } from './BattleMotion';
import { openingWaves } from './Waves';

const pushStart = 0.72;
const blastAt = 1.85;
const duration = blastAt + 1.4;

/** Only the actors on screen advance after defeat. The final simulation tick is authoritative. */
export class DefeatSequence {
    elapsed = 0;
    readonly enemies: Enemy[];

    constructor(private model: Defense) {
        this.enemies = model.enemies.map(enemy => model.motion!.copyEnemy(enemy));
    }

    get blastTime() { return this.elapsed - blastAt; }
    get done() { return this.elapsed >= duration; }

    advance(dt: number) {
        dt = Math.min(dt, duration - this.elapsed);
        if (dt <= 0) return;
        this.elapsed += dt;
        const now = this.model.time + this.elapsed;
        const motion = this.model.motion!;
        for (const enemy of this.enemies) {
            const distance = Math.hypot(enemy.x, enemy.y);
            const rage = enemy.boss === 'reaper' && enemy.hp <= enemy.maxHp / 2;
            const speed = enemy.speed * (1 - this.model.archive.enemySlow) * (rage ? 2 : 1);
            const gap = Math.max(0, distance - 30);
            const travel = Math.min(gap, speed * dt);
            if (travel > 0) {
                enemy.x -= enemy.x / distance * travel;
                enemy.y -= enemy.y / distance * travel;
                motion.travel(enemy, travel, now);
            }
            const contact = distance <= 31 ? dt : speed > 0 ? dt - (distance - 31) / speed : 0;
            if (contact <= 0) continue;
            const wave = enemy.wave ?? this.model.wave;
            if (wave <= openingWaves.through) {
                enemy.attackElapsed = ((enemy.attackElapsed ?? 0) + contact) % openingWaves.attackInterval;
            }
            motion.contact(enemy, wave, now, contact);
        }
    }

    camera(zoom: number, focusX: number, focusY: number) {
        const view = baseCameraView(zoom, focusX, focusY, (this.elapsed - pushStart) / (blastAt - pushStart));
        const age = this.blastTime;
        const shake = age < 0 ? 0 : 4.2 * Math.max(0, 1 - age / 0.52) ** 2;
        view.x += shake * Math.sin(93 * age);
        view.y += shake * Math.cos(67 * age);
        return view;
    }
}
