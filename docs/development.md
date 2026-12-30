# 开发指南

[项目首页与启动步骤](../README.md) · [玩法与数值](gameplay.md) · [会话交接](session-context.md)

## 从功能定位代码

项目由 [Outpost.scene](../assets/scenes/Outpost.scene) 启动。大部分界面由 TypeScript 在运行时创建。排查按钮位置或交互时，先查对应的界面脚本。

| 要查的内容 | 文件与入口 |
| --- | --- |
| 启动、首页、内页、建筑、导航、存档 | [Outpost.ts](../assets/scripts/Outpost.ts) 中的 `start`、`layout`、`makeHome`、`navigate`、`startBattle` |
| 昵称、头像、账号等级 | [PlayerIdentity.ts](../assets/scripts/PlayerIdentity.ts) 负责数据规则，[PlayerPanel.ts](../assets/scripts/PlayerPanel.ts) 负责简介和改名 |
| 永久建筑、图纸费用、离线产量 | [Buildings.ts](../assets/scripts/Buildings.ts) 的 `buildingUpgrade`、`supportEffects`、`offlineHoursLimit` 和 [Outpost.ts](../assets/scripts/Outpost.ts) 的 `offlineOutput` |
| 商品、任务、成就、通行证、领取记录 | [Rewards.ts](../assets/scripts/Rewards.ts)、[DailyTasks.ts](../assets/scripts/DailyTasks.ts)、[PassPanel.ts](../assets/scripts/PassPanel.ts) |
| 按钮、页签、详情标题和碎片进度 | [Visuals.ts](../assets/scripts/Visuals.ts) 的 `paymentButtons`、`tabPair`、`dialogTitle`、`fragmentProgress` 和 `fragmentUpgrade` |
| 局外奖励、碎片结果与战斗结算 | [RewardPanel.ts](../assets/scripts/RewardPanel.ts) 的 `resourceItems`、`rewardTiles` 和 `rewardPopup`，制作和破译分别在 `CraftReveal.ts` 和 `ArchivePanel.ts` 播放动画 |
| 档案、密钥和碎片 | [Archives.ts](../assets/scripts/Archives.ts) 定义各级效果，[ArchivePanel.ts](../assets/scripts/ArchivePanel.ts) 提供界面，[FragmentCollection.ts](../assets/scripts/FragmentCollection.ts) 供档案与哨兵共用 |
| 研究、雇佣、解锁条件和费用 | [Defense.ts](../assets/scripts/Defense.ts) 的 `researchOptions`、`gate`、`cost`、`buy`、`upgradeUnit`，局内外列表共用 [UpgradeList.ts](../assets/scripts/UpgradeList.ts) |
| 战场界面、暂停、结算、任务卡 | [BattleScreen.ts](../assets/scripts/BattleScreen.ts) 的 `makeHeader`、`makeConsole`、`makePausePanel`、`showResults` 和 [BattlePanels.ts](../assets/scripts/BattlePanels.ts) |
| 回合、出怪、首领 | [Waves.ts](../assets/scripts/Waves.ts) 的 `planWave` 和 `enemyAt`，以及 `Defense.startWave`、`completeWave` |
| 技能说明、伤害与状态、详情 | [UnitSkills.ts](../assets/scripts/UnitSkills.ts)、[UnitCombat.ts](../assets/scripts/UnitCombat.ts)、[UnitDetails.ts](../assets/scripts/UnitDetails.ts) |
| 战场绘制、图集、通用控件、数字格式 | [BattleArt.ts](../assets/scripts/BattleArt.ts)、[SpriteSheet.ts](../assets/scripts/SpriteSheet.ts)、[Visuals.ts](../assets/scripts/Visuals.ts) |
| 图集坐标、动作采样、武器挂点和特效 | [MotionSheet.ts](../assets/scripts/MotionSheet.ts)、[BattleMotion.ts](../assets/scripts/BattleMotion.ts)、[ActorArt.ts](../assets/scripts/ActorArt.ts)、[SkillArt.ts](../assets/scripts/SkillArt.ts) |
| 背景音乐、音效、伤害数字偏好 | [Feedback.ts](../assets/scripts/Feedback.ts)，音乐随 `Outpost.layout` 切换 |

## 一局游戏的数据流

1. `Outpost.loadProfile` 加载局外存档。局外的 `profile` 和战斗中的 `model` 都使用 `Defense` 类。**同名的 `ore` 字段在局外代表金币，在局内代表矿物。**
2. `Outpost.startBattle` 创建新的 `Defense`，调用 `applyPermanentUpgrades` 复制永久进度、哨兵配置和档案等级，发放建筑开局奖励。`battleResearchStart` 记录本局继承的研究等级，局内费用从本场第一级开始计算。战斗中临时解锁的营地、基地等级等只写入本局模型。
3. `BattleScreen.update` 按倍速传入战斗时间。`Defense.advance` 累积时间，以 1/60 秒固定步长调用 `step`。`roundRemaining` 控制回合，`timer` 控制出怪。跨回合存活的敌人用自己的出生回合处理攻击规则和首领奖励。
4. `BattleScreen.collectObjective` 检查任务是否达标，自动调用 `claimObjective`。`Outpost.recordBattleProgress` 按增量更新每日进度、累计回合和最高回合。
5. `showResults` 缓存首次结算结果，避免界面重建时重复入账。`Outpost.startBattle` 提供的 `settle`、`claimGoldBonus` 和 `home` 回调分别处理基础入账、额外金币和返回首页。

## 存档与兼容

存储位置为 Cocos 的 `sys.localStorage`，键为 `cute.upgrades.v1`。`cute` 使用独立项目 UUID 和独立存档，不读取、不覆盖 `army_td` 的进度。浏览器按站点和端口隔离存储，Creator 预览和本地试玩各自记录进度。外层数据由 `Outpost.loadProfile` 和 `saveProfile` 管理，每 15 秒及关键操作时保存。切到后台记录离开时间，返回时计算离线收益。

新档使用 `Rewards.startingWallet`。[Outpost.ts](../assets/scripts/Outpost.ts) 内的 `unlockBuildingsAndSentinelsForTesting` 默认关闭。普通模式只读写 `cute.upgrades.v1`，不会导入或覆盖 `cute.upgrades.v1.test-unlocks` 的全解锁测试进度。没有普通存档时按[新档资源](gameplay.md#局外资源)初始化。

页面门槛统一取自 `Defense.ts` 的 `systemUnlockWaves`，建筑、哨兵、档案分别要求单局守住 10、50、80 回合。档案解锁前仍可获得密钥，`Outpost.activeArchiveLevels` 会为战斗和哨兵冷却显示提供空等级，原有档案进度保留。

| 字段 | 内容 |
| --- | --- |
| `research` | `profile.serialize()` 生成的 JSON 字符串，包含永久研究、建筑和金币等。内部格式当前为 11，`Defense.restore` 处理 1～11 版。读取旧档时忽略局外石油字段 |
| `units`、`blueprints` | 各兵种永久等级和图纸余额 |
| `accessories` | 芯片、哨兵等级、碎片、装配与每日制作次数 |
| `archives` | 密钥余额、档案等级和碎片数量。没有此字段的旧存档补发 1 把密钥 |
| `identity`、`clearedWaves`、`bestClearedWave` | 头像和昵称、累计回合、单局最高回合。旧档缺少累计值时以最高回合为起点 |
| `daily`、`shop`、`settlementAds` | 每日任务、商店库存和钻石、结算翻倍使用记录，均按设备本地日期刷新 |
| `achievements`、`passClaims` | 成就和通行证领取记录。通行证免费与广告分开记录 |
| `offlineTime`、`offlineCredit`、`lastActiveAt` | 离线累计时长、按当时产率累计的收益和上次活动时间 |
| `preferences` | 背景音乐、游戏音效、伤害数字开关 |

`Defense.serialize` 可以描述战斗状态，客户端写入 `research` 的对象是局外 `profile`。重新启动游戏后从主界面开新局，当前没有中途续战入口。底层还保留批量研究、兵种直升和伤害统计接口，相关测试覆盖模型行为，界面入口以 [会话交接](session-context.md) 为准。

## 资源与布局

当前效果见[游戏画面](preview/README.md)。[原画目录](../art/)保存四张输入图及[生成提示词](../art/prompts.json)。`horizon.png` 用于首页和启动页，`shelf.png` 用于战场，`vanguard.png` 和 `stations.png` 提供角色、敌人、建筑与机械。运行 `npm run art` 会覆盖 17 张游戏贴图、校验图集并更新动作预览。修改美术时请编辑源图或 [tools/art](../tools/art/) 中的脚本。整个打包过程可离线完成，无须调用生成服务。

| 绘制内容 | 文件 |
| --- | --- |
| 面板、按钮、标题和操作图标 | [skin.cjs](../tools/art/skin.cjs) 和 [vector.cjs](../tools/art/vector.cjs) |
| 档案、哨兵、兵种技能图标 | [modules.cjs](../tools/art/modules.cjs) |
| 月面车辙、碎石、裂纹与浅坑，打包时合入 `basin.jpg` | [terrain.cjs](../tools/art/terrain.cjs) |
| 肢体关节、步伐、履带、机翼、异虫 | [rig.cjs](../tools/art/rig.cjs)、[infantry.cjs](../tools/art/infantry.cjs)、[vehicles.cjs](../tools/art/vehicles.cjs)、[aircraft.cjs](../tools/art/aircraft.cjs)、[creatures.cjs](../tools/art/creatures.cjs) |
| 角色和特效图集、开火与命中、基地灯带及基础特效 | [motion.cjs](../tools/art/motion.cjs)、[ordnance.cjs](../tools/art/ordnance.cjs)、[effects.cjs](../tools/art/effects.cjs) |
| 原画切分、背景、事件和图集打包 | [sheet.cjs](../tools/art/sheet.cjs) 和 [pack.cjs](../tools/art/pack.cjs) |

设计分辨率为 720 × 1280。战斗和大部分界面以宽 540 的逻辑坐标布局，`Outpost.measureScreen` 计算可用高度和安全区，`layout` 缩放并重建界面。长屏增加可见高度。通用数字格式由 `Visuals.amount` 处理，1,000 以内取整数，超过后按 k、M、B、T 显示一位小数。

| 资源 | 用途 |
| --- | --- |
| `assets/launch.jpg` | 场景预加载图集，包含 720 × 1280 启动插画和独立进度条切片 |
| `assets/resources/army.png` | 兵种、基地与异虫立绘 |
| [battalion.png](../assets/resources/battalion.png) | 8 个兵种和舰载机各 28 帧、6 件可转向武器、2 辆采集车各 8 帧，共 274 张切片 |
| [swarm.png](../assets/resources/swarm.png) | 4 种普通怪物、幼虫和 3 名首领各 38 帧，共 304 张切片 |
| [ordnance.png](../assets/resources/ordnance.png) | 枪口、弹道、范围效果、近战、首领特性等共 189 帧 |
| `assets/resources/records.png`、`workshop.png` | 档案与密钥图标、哨兵制作机械和芯片 |
| `assets/resources/abilities.png` | 24 枚兵种技能图标和 9 张战斗特效切片 |
| `assets/resources/invasion.png` | 3 个异虫首领、3 个阶段标志，以及历史界面图标和音效图标 |
| `assets/resources/command.png` | 标题、面板、资源图标、建筑、进度条、驻扎标记及战斗特效 |
| `assets/resources/frontier.jpg`、`basin.jpg`、`hangar.jpg` | 主界面、战场、建筑和内页背景 |
| `assets/resources/dispatches.jpg` | 升级、通行证、商店、任务横幅 |
| [diamond.png](../assets/resources/diamond.png)、[wave-events.png](../assets/resources/wave-events.png) | 钻石图标和随机事件图集 |
| [sentinels.png](../assets/resources/sentinels.png) | [哨兵](accessories.md)入口、装配和战场图标、场地与技能动画，共 68 张切片 |
| `assets/resources/sfx/*.wav` | 10 段原声音效，24 kHz 单声道 PCM，包含雇佣、升级、火力、预警、受击和结算 |
| `assets/resources/music/*.wav` | 主界面和战斗各一段原创循环配乐 |

`SpriteSheet.ts` 中的图集矩形以左上角为原点，前四项为 x、y、宽、高，兵种图集第五项为战场显示宽度。`Visuals.ts` 管理贴图加载和九宫格边距。启动图通过场景的 `launchArt` 属性加载，资源加载失败可点重试。音频由 `Feedback.ts` 独立加载，音乐和音效可分别开关。

## 战斗动画

角色动作按实际位移与战斗时间采样。每种战斗单位有待机 8 帧、移动 12 帧、攻击 8 帧。怪物另有受击 4 帧、倒地 6 帧。兵种没有独立受伤和阵亡判定，承伤对象为基地或路障。矿车和油车雇佣后在列表中播放作业动作。

`BattleScreen.mount` 为当前战斗安装 `BattleMotion`，位置、开火、受击和接触目标来自 `Defense` 与 `UnitCombat`。状态用对象弱引用保存，不进入玩家存档。枪口和武器共用挂点，开火时记录朝向。弹头的飞行、爆炸、残影和倒地动画都只负责显示。伤害与命中判定沿用原有模拟步。早期回合攻击读怪物自己的攻击计时，后续持续伤害按种类播放挥击。镜头、暂停、变速继续由战斗界面统一控制。

- 修改角色原稿、图集矩形或共享骨架参数后运行 `npm run art:motion`，生成三张不超过 2048 × 2048 的图集，自动校验并刷新预览数据。游戏使用图集和已有精灵池。
- [演示场景](../tools/motion-scenes.cjs)按每秒 60 步运行战斗代码。[导出脚本](../tools/preview-motion.cjs)把绘制指令和预览用矢量数据写入 `docs/preview/motion-data.js`。只改演示或动作时序时可运行 `npm run preview:motion`。
- 用浏览器直接打开[动作预览](preview/motion.html)，可切换 85 段演示，暂停、拖动和慢放。页面从项目读取贴图，支持解压的浏览器放大时使用同一份矢量原稿。页面和演示数据仅用于开发预览，不会打入 Web Mobile。

## 检查与预览

在仓库根目录运行 `npm ci` 安装锁定的依赖，`npm test` 依次运行下表各项。Windows PowerShell 可使用 `npm.cmd`。离线检查无需打开 Creator。

| 单项命令 | 覆盖范围 |
| --- | --- |
| `npm run typecheck` | TypeScript 类型检查 |
| `npm run check:art` | 场景、脚本元数据、贴图引用、图集切片、音效与音乐 |
| `npm run check:motion` | 动作与特效覆盖、图集边缘与肢体连通、技能等级、弹道时序、首领特性、控制与暂停、战斗数据一致性 |
| `npm run check:skills` | 8 个兵种的 24 个技能、伤害和状态、倍速及混编战斗 |
| `npm run check:game` | 战斗节奏、研究、建筑、奖励、简介、旧存档和音频行为 |
| `npm run check:campaign` | 满级部队模拟 1,000 回合，核对出怪、首领、击杀、残敌和伤害统计 |
| `npm run check:journey` | 从新档开始反复战斗、结算和升级，按实际解锁条件使用哨兵、档案，记录第 20、30、50、80、100 回合首次通关进度 |

用 `node tools/check-journey.cjs 111 --idle` 模拟每打 5 局领取 8 小时离线金币，改用 `--ads` 可单独对比前三局结算翻倍。详见[发布候选数值](release-balance.md)。

在 Creator 中预览时可按以下路径复核界面与交互。

- 从首页打开简介，再打开改名框。连续点击弹窗外侧，先回简介，再回首页。检查输入框是否出现多余的默认文字。
- 在战斗中查看 5 秒准备、首名机枪兵、局内升级、石油解锁和跨回合残敌。切换倍速，查看兵种详情后返回，再切到后台检查暂停和音乐。
- 分别在零回合和完成一个回合后放弃，核对确认、翻倍、回首页、奖励弹窗和钱包变化。改变窗口尺寸后检查是否重复入账。
- 商店、哨兵、档案、通行证、战场补给和结算翻倍均使用 5 秒本地模拟广告。核对提前关闭时不发奖、完成后领取一次、战场补给广告期间暂停战斗。发行前还需接入真实广告 SDK，验证回调、真机触控和高回合性能。

## 历史预览与美术资料

旧版静态图采用模拟数据离线排版，保留了作战手册、设置页、直升、旧结算等历史界面。当前操作路径以运行时界面和[玩法文档](gameplay.md)为准。原始美术生成记录见 [art-prompts.json](art-prompts.json)。

| 主题 | 历史预览 |
| --- | --- |
| 页面与弹窗 | [首页、战斗、升级](preview.jpg) · [研究、建筑、奖励](preview-more.jpg) · [启动、商店、暂停](preview-states.jpg) |
| 兵种 | [技能速查](unit-skills.jpg) · [技能特效](skills-preview.jpg) · [旧版直升](skill-upgrade.jpg) |
| 进度与奖励 | [首领与旧版战报](campaign.jpg) · [开荒与营地](progression.jpg) · [任务与通行证](rewards.jpg) |
