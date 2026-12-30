import { EditBox, Node, ScrollView, UITransform } from 'cc';
import { battlefieldWidth as WIDTH, designWidth, SoldierKind, upgrades } from './Defense';
import { nicknamePrice, playerAvatars, PlayerIdentity } from './PlayerIdentity';
import { button, INK, label, MUTED, nodeAt, paymentButtons, Visuals } from './Visuals';

type ProfileView = {
    identity: PlayerIdentity;
    diamonds: number;
};
type Actions = {
    read: () => ProfileView;
    saveAvatar: (avatar: SoldierKind) => boolean;
    rename: (nickname: string) => string;
    refresh: () => void;
    close: () => void;
    after: (callback: () => void, seconds: number) => void;
};

export function drawPlayerAvatar(ui: Visuals, root: Node, avatar: SoldierKind, x: number, y: number, size: number) {
    ui.icon(root, 'portrait', x, y, size);
    ui.icon(root, avatar, x, y, size * 0.77);
}

export class PlayerPanel {
    private parent!: Node;
    private height = 960;
    private root?: Node;
    private page: 'summary' | 'rename' = 'summary';
    private avatarDraft?: SoldierKind;
    private nicknameDraft = '';
    private grid?: ScrollView;
    private gridOffset = 0;

    constructor(private ui: Visuals, private actions: Actions) {}

    mount(parent: Node, height: number) {
        this.parent = parent;
        this.height = height;
        this.root = undefined;
        this.render();
    }

    private render() {
        if (this.grid?.isValid) this.gridOffset = this.grid.getScrollOffset().y;
        if (this.root) {
            this.root.active = false;
            this.root.destroy();
        }
        this.root = this.makeSummary();
        if (this.page === 'rename') this.makeRename(this.root);
    }

    private makeSummary() {
        const { ui } = this;
        const view = this.actions.read();
        const avatar = this.avatarDraft ?? view.identity.avatar;
        const panelWidth = 404, inset = 18;
        const panelX = (WIDTH - panelWidth) / 2;
        const contentX = panelX + inset, contentWidth = panelWidth - inset * 2;
        const panelHeight = Math.min(500, this.height - 44);
        const y = (this.height - panelHeight) / 2;
        const root = ui.overlay(this.parent, '简介', WIDTH, this.height, [panelX, y, panelWidth, panelHeight], () => this.actions.close());
        ui.dialogTitle(root, '简介', panelX, y, panelWidth);

        ui.panel(root, 'card', contentX, y + 69, contentWidth, 112);
        const infoX = contentX + 121;
        const renameX = contentX + contentWidth - 96;
        drawPlayerAvatar(ui, root, avatar, contentX + 59, y + 125, 96);
        label(root, view.identity.nickname, infoX, y + 125, renameX - infoX - 10, 18, INK, false, true);
        const rename = () => {
            if (this.page !== 'summary') return;
            this.nicknameDraft = '';
            this.page = 'rename';
            this.makeRename(root);
        };
        button(root, '编辑昵称', infoX - 6, y + 99, renameX - infoX, 52, rename);
        ui.action(root, '变更', 'blue', renameX, y + 104, 82, 42, rename, '打开变更昵称', 16);

        ui.panel(root, 'slot', contentX, y + 189, contentWidth, 37);
        label(root, '头像', 270, y + 207, 190, 17, INK, true, true);
        this.makeAvatarGrid(root, contentX, y + 236, contentWidth, panelHeight - 300, avatar);
        const changed = avatar !== view.identity.avatar;
        const notify = this.makeToast(root);
        ui.action(root, '保存头像', changed ? 'amber' : 'steel', 165, y + panelHeight - 56, 210, 42, changed ? () => {
            if (!this.actions.saveAvatar(avatar)) {
                notify('保存失败，请重试');
                return;
            }
            this.actions.refresh();
        } : undefined, '保存头像', 18);
        return root;
    }

    private makeAvatarGrid(root: Node, x: number, y: number, width: number, visible: number, selectedAvatar: SoldierKind) {
        const { ui } = this;
        const columns = 4, pitch = 65, tileHeight = 58, iconSize = 44;
        const total = Math.ceil(playerAvatars.length / columns) * pitch;
        const { content, scroll } = ui.scroll(root, '头像候选', x, y, width, visible, total,
            this.gridOffset, designWidth / WIDTH);
        this.grid = scroll;
        const columnWidth = (width - (total > visible ? 14 : 0)) / columns;
        playerAvatars.forEach((avatar, i) => {
            const x = i % columns * columnWidth, top = Math.floor(i / columns) * pitch;
            const cx = x + columnWidth / 2, cy = top + tileHeight / 2;
            const selected = selectedAvatar === avatar;
            const face = ui.panel(content, selected ? 'amber' : 'slot', x + 3, top, columnWidth - 6, tileHeight);
            ui.icon(content, avatar, cx, cy, iconSize);
            if (selected) ui.icon(content, 'check', x + columnWidth - 16, top + 12, 17);
            const name = upgrades[avatar].title.split(' · ')[1];
            button(content, '选择' + name, x + 3, top, columnWidth - 6, tileHeight, () => {
                if (this.page !== 'summary') return;
                this.avatarDraft = avatar;
                this.render();
            }, face);
        });
    }

    private makeRename(parent: Node) {
        const { ui } = this;
        const panelWidth = 354, panelHeight = 276;
        const y = (this.height - panelHeight) / 2;
        const root = ui.overlay(parent, '变更昵称', WIDTH, this.height, [(WIDTH - panelWidth) / 2, y, panelWidth, panelHeight], () => {
            this.page = 'summary';
        });
        ui.dialogTitle(root, '变更昵称', (WIDTH - panelWidth) / 2, y, panelWidth);
        ui.panel(root, 'slot', 121, y + 70, 298, 54);
        const field = nodeAt(root, '昵称输入框', 132, y + 70, 276, 54);
        // Preload creates default labels for any missing EditBox label references.
        field.active = false;
        const edit = field.addComponent(EditBox);
        const text = label(field, '', 0, 0, 276, 20);
        const placeholder = label(field, '输入昵称', 0, 0, 276, 20, MUTED);
        for (const entry of [text, placeholder]) entry.node.getComponent(UITransform)!.setAnchorPoint(0, 1);
        edit.textLabel = text;
        edit.placeholderLabel = placeholder;
        edit.inputMode = EditBox.InputMode.SINGLE_LINE;
        edit.maxLength = 16;
        edit.string = this.nicknameDraft;
        field.active = true;
        field.on(EditBox.EventType.TEXT_CHANGED, () => { this.nicknameDraft = edit.string; });
        label(root, '2–8 个字', WIDTH / 2, y + 148, 240, 15, MUTED, true);

        const notify = this.makeToast(root);
        const submit = () => {
            if (!root.activeInHierarchy) return;
            const error = this.actions.rename(edit.string);
            if (error) {
                notify(error);
                return;
            }
            this.page = 'summary';
            this.actions.refresh();
        };
        const style = this.actions.read().diamonds >= nicknamePrice ? paymentButtons.diamonds : paymentButtons.disabled;
        ui.paymentAction(root, '变更', style, 183, y + 176, 174, 72, String(nicknamePrice), 'diamond', '变更昵称', submit);
        field.on(EditBox.EventType.EDITING_RETURN, submit);
    }

    private makeToast(parent: Node) {
        const root = nodeAt(parent, '编辑提示', 102, this.height / 2 - 24, 336, 48);
        this.ui.panel(root, 'slot', 0, 0, 336, 48, '#383e51ed');
        const message = label(root, '', 168, 24, 310, 17, INK, true, true);
        root.active = false;
        let version = 0;
        return (text: string) => {
            const current = ++version;
            message.string = text;
            root.active = true;
            this.actions.after(() => {
                if (root.isValid && current === version) root.active = false;
            }, 2);
        };
    }
}
