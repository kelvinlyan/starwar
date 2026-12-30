import { isSoldierKind, SoldierKind, Upgrade, upgrades } from './Defense';

export type PlayerIdentity = { avatar: SoldierKind; nickname: string };

export const playerAvatars = (Object.keys(upgrades) as Upgrade[]).filter(isSoldierKind);
export const defaultIdentity: Readonly<PlayerIdentity> = { nickname: '哨站守卫', avatar: 'rifle' };
export const nicknamePrice = 100;

export function restoreIdentity(value?: Partial<PlayerIdentity>): PlayerIdentity {
    const nickname = typeof value?.nickname === 'string' ? value.nickname.trim() : '';
    return {
        nickname: nickname || defaultIdentity.nickname,
        avatar: value?.avatar && playerAvatars.includes(value.avatar) ? value.avatar : defaultIdentity.avatar,
    };
}

export function playerProgress(waves: number) {
    return { level: 1 + Math.floor(waves / 10), experience: waves % 10 * 10 };
}

export function planNicknameChange(raw: string, current: string, diamonds: number) {
    const nickname = raw.trim();
    const length = Array.from(nickname).length;
    if (length < 2 || length > 8) return { error: '昵称请输入 2–8 个字' } as const;
    if (nickname === current) return { nickname, cost: 0 } as const;
    if (diamonds < nicknamePrice) return { error: '钻石不足' } as const;
    return { nickname, cost: nicknamePrice } as const;
}
