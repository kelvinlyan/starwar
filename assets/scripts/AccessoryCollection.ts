import { accessoryKeys, accessoryLimit } from './Accessories';
import { dailyAdLimit, FragmentCollection, validCount } from './FragmentCollection';
import type { AccessoryKey } from './Accessories';
import { unitUltimates } from './UnitSkills';

export const craftAdLimit = dailyAdLimit;

export class AccessoryCollection extends FragmentCollection<AccessoryKey> {
    private sockets: (AccessoryKey | null)[] = [];

    constructor() { super(accessoryKeys, [1, 5, 12, 22, 35]); }

    inPool(key: AccessoryKey) {
        return key !== 'ultimate' || Object.values(unitUltimates).some(Boolean);
    }

    get tickets() { return this.tokens; }
    set tickets(value: number) { this.tokens = value; }

    get equipped() { return this.sockets.filter((key): key is AccessoryKey => !!key); }
    get loadout(): readonly (AccessoryKey | null)[] { return this.sockets; }

    get save() {
        return { ...this.fragmentSave, tickets: this.tickets, equipped: [...this.sockets], daily: this.dailySave };
    }

    restore(raw: unknown) {
        const data = raw as Partial<AccessoryCollection['save']> | undefined;
        this.tickets = validCount(data?.tickets);
        this.restoreFragments(data);
        this.sockets = [];
        if (Array.isArray(data?.equipped)) {
            for (const key of data.equipped.slice(0, accessoryLimit)) {
                this.sockets.push(key && accessoryKeys.includes(key) && this.level(key) && !this.sockets.includes(key) ? key : null);
            }
            // Keep saved positions and move a legacy sixth sentinel into an empty slot.
            for (const key of data.equipped.slice(accessoryLimit, 6)) {
                if (key && accessoryKeys.includes(key)) this.equip(key);
            }
        }
        this.restoreDaily(data?.daily);
    }

    craftDaily(ad: boolean, now = new Date(), random = Math.random) {
        return this.drawDaily(ad, now, random);
    }

    equip(key: AccessoryKey, index?: number) {
        if (!this.level(key)) return false;
        const from = this.sockets.indexOf(key);
        if (index === undefined) {
            if (from >= 0) return false;
            index = this.sockets.indexOf(null);
            if (index < 0) index = this.sockets.length;
        }
        if (!Number.isInteger(index) || index < 0 || index >= accessoryLimit || index === from) return false;
        while (this.sockets.length <= index) this.sockets.push(null);
        if (from >= 0) this.sockets[from] = this.sockets[index];
        this.sockets[index] = key;
        return true;
    }

    unequip(key: AccessoryKey) {
        const index = this.sockets.indexOf(key);
        if (index < 0) return false;
        this.sockets[index] = null;
        return true;
    }
}
