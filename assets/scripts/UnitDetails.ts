import { Node } from 'cc';
import { battlefieldWidth as WIDTH, Defense, SoldierKind, upgrades } from './Defense';
import { skillsFor, tactics } from './UnitSkills';
import { AMBER, BLUE, color, INK, label, MINT, MUTED, statValue, Visuals } from './Visuals';

type Actions = { close: () => void; inBattle?: boolean };

export function showUnitDetails(ui: Visuals, parent: Node, height: number, model: Defense, key: SoldierKind, actions: Actions) {
    const { inBattle } = actions;
    const panelHeight = 640;
    const y = (height - panelHeight) / 2;
    const root = ui.overlay(parent, inBattle ? '战场兵种详情' : '兵种详情', WIDTH, height,
        [24, y, 492, panelHeight], actions.close);
    const level = model.unitUpgrades[key] ?? 0;
    const skills = skillsFor(key, level);
    const stats = model.unitCombatStats(key);
    ui.dialogTitle(root, upgrades[key].title.split(' · ')[1], 24, y, 492);
    label(root, stats.branch, 55, y + 37, 82, 17, BLUE, false, true);
    ui.panel(root, 'card', 48, y + 77, 444, 137);
    ui.icon(root, 'portrait', 122, y + 145, 116);
    ui.icon(root, key, 122, y + 144, 103, 99);
    const title = !inBattle && stats.branchKey === 'air' ? `Lv.${level}    ${stats.role} · ${stats.population} 人口` : 'Lv.' + level;
    label(root, title, 198, y + 124, 276, 17, AMBER, false, true);
    const bonus = stats.damage - stats.baseDamage;
    label(root, '攻击力  ' + statValue(stats.damage) + (bonus > 0 ? '  (+' + statValue(bonus) + ')' : ''),
        198, y + 165, 278, 21, MINT, false, true);
    const attributes = [
        ['攻击速度', statValue(stats.attackSpeed)], ['射程', statValue(stats.range)],
        ['移动速度', statValue(stats.movement)], ['攻击目标', stats.target],
    ];
    attributes.forEach(([name, value], i) => {
        const x = 48 + i % 2 * 225, cy = y + 240 + Math.floor(i / 2) * 46;
        ui.panel(root, 'slot', x, cy - 21, 219, 42);
        label(root, name, x + 15, cy, 95, 15, MUTED);
        label(root, value, x + 157, cy, 101, 16, INK, true, true);
    });
    label(root, '升级系统', 54, y + 330, 200, 19, INK, false, true);
    skills.forEach((skill, i) => {
        const cy = y + 390 + i * 84;
        const active = level >= skill.level;
        const gray = MUTED;
        ui.panel(root, active ? 'card' : 'slot', 48, cy - 39, 444, 78, active ? '#adebdd' : gray);
        const icon = ui.icon(root, skill.icon, 86, cy, 53, 53);
        icon.grayscale = !active;
        if (!active) icon.color = color(gray);
        label(root, 'Lv.' + skill.level, 123, cy - 15, 53, 15, active ? MINT : gray, false, true);
        label(root, skill.name, 181, cy - 16, 296, 17, active ? INK : gray, false, true);
        label(root, skill.effect, 123, cy + 14, 357, 15, active ? MUTED : gray);
    });
    if (skills.every(skill => level >= skill.level)) {
        label(root, tactics[key], 270, y + 615, 448, 15, MUTED, true);
    }
    return root;
}
