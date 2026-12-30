import { Node } from 'cc';
import type { AccessoryKey } from './Accessories';
import { Visuals } from './Visuals';

export function drawAccessoryIcon(ui: Visuals, parent: Node, key: AccessoryKey, x: number, y: number, size: number) {
    return ui.icon(parent, `sentry_${key}`, x, y, size);
}
