# 无限冲锋 · cute

Cocos Creator 3.8.8 和 TypeScript 开发的竖屏基地防守游戏。在局外建设基地、升级兵种，在战斗中调配矿物、石油和人口，抵御来自四周的敌人。战役共 1,000 回合。

[会话交接](docs/session-context.md) · [玩法与数值](docs/gameplay.md) · [开发指南](docs/development.md) · [游戏画面](docs/preview/README.md)

<p>
  <img src="docs/preview/home.png" alt="新档首页" width="30%">
  <img src="docs/preview/battle.png" alt="第 1 回合雇佣界面" width="30%">
  <img src="docs/preview/countdown.png" alt="第 10 回合清场后的情报" width="30%">
</p>

## 运行项目

1. 在 Cocos Dashboard 导入仓库根目录，使用 Cocos Creator 3.8.8 打开。
2. 在资源面板中双击 [Outpost.scene](assets/scenes/Outpost.scene)，点击编辑器顶部的预览按钮。
3. 新档直接进入[首战引导](docs/preview/opening-channel.webp)。基地降至 7 点生命后，点机枪兵右侧的「25」雇佣守军。守住第 1 回合后，按手势打开「研究」，依次升级「基地生命值」和「基地恢复速度」，回血期间可自由操作。生命恢复到 8 点后领取友星支援，按引导升级基地、雇佣矿车。结算后跟随手势在「升级」中永久强化基地，再次进攻。单局守住 10 回合后回到首页，即可进入「建筑」。

### 运行本地试玩版

仓库不包含 `build/web-mobile` 构建产物。已有本地构建且已安装 Node.js 时，在 Windows 双击[开始游戏.cmd](开始游戏.cmd)，试玩期间保留命令窗口。也可执行 `npm start` 后打开 <http://127.0.0.1:7862/>。

启动脚本读取上一次构建。验证源码改动时直接使用 Creator 预览。需要发布 Web Mobile 时，可在 Creator 中构建，或在项目根目录使用以下命令。

```powershell
CocosCreator.exe --project . --build "configPath=tools/cute-web.json"
```

## 玩法速查

- [战斗与情报](docs/gameplay.md#一局战斗)　每回合 20 秒。每逢第 10、20、30 等回合，需要计时结束并清场。情报倒计时期间部队继续行动，弹窗关闭后开始下一回合。最终回合清场后直接通关。
- [建筑](docs/gameplay.md#永久建筑) · [哨兵](docs/accessories.md) · [档案](docs/gameplay.md#档案)　单局守住第 10、50、80 回合后依次开放，图纸、芯片、密钥分别从解锁当回合开始掉落。
- [新号成长实测](docs/daily-progression.md)　每天 6 局，比较均衡、经济优先、火力优先和纯机枪打法的每日收益与首次突破时间。
- [局外升级](docs/upgrade-balance.md) · [战斗研究](docs/gameplay.md#战斗研究)　常驻升级消耗金币。局内消耗矿物和石油，临时研究与部署只在当局生效。
- [兵种与技能](docs/gameplay.md#兵种与技能)　8 个兵种在 Lv.10、30、50 解锁技能。用浏览器打开本地[动作预览](docs/preview/motion.html)，可切换兵种、怪物和采集车，支持慢放和逐帧查看。

## 本地检查

在仓库根目录安装锁定的依赖并运行检查。Windows PowerShell 可使用 `npm.cmd`。

```sh
npm ci
npm test
```

完整检查覆盖类型、资源、动作与特效、技能、游戏规则、千回合战役及新档成长模拟。单项命令与界面验证步骤见[检查与预览](docs/development.md#检查与预览)。

## 美术与动画

[原画与提示词](art/prompts.json)保存在 `art/`，图标、界面、特效和图集生成脚本位于 [tools/art](tools/art/)。项目已包含游戏贴图，修改美术时按需重建。

| 命令 | 用途 |
| --- | --- |
| `npm run art` | 重建全部贴图并刷新动作预览 |
| `npm run art:motion` | 重建角色和特效图集并刷新动作预览 |
| `npm run preview:motion` | 只更新动作演示数据 |
