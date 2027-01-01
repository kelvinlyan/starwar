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
| 按钮、页签、详情标题和碎片进度 | [Visuals.ts](../assets/scripts/Visuals.ts) 的 `paymentButtons`、`tabPair`、`dialogTitle`、`fragmentProgress` 和 `fragmentUpgrade`。局内外升级共用 `ButtonHold` 长按逻辑和 [BattleButtonFx.ts](../assets/scripts/BattleButtonFx.ts) 点击特效 |
| 局外奖励、碎片结果与战斗结算 | [RewardPanel.ts](../assets/scripts/RewardPanel.ts) 的 `resourceItems`、`rewardTiles` 和 `rewardPopup`，制作和破译分别在 `CraftReveal.ts` 和 `ArchivePanel.ts` 播放动画 |
| 档案、密钥和碎片 | [Archives.ts](../assets/scripts/Archives.ts) 定义各级效果，[ArchivePanel.ts](../assets/scripts/ArchivePanel.ts) 提供界面，[FragmentCollection.ts](../assets/scripts/FragmentCollection.ts) 供档案与哨兵共用 |
| 哨兵、装配与技能 | [AccessoryPanel.ts](../assets/scripts/AccessoryPanel.ts) 和 [AccessoryCollection.ts](../assets/scripts/AccessoryCollection.ts) 管理界面与收集进度，[Accessories.ts](../assets/scripts/Accessories.ts) 和 [AccessoryArt.ts](../assets/scripts/AccessoryArt.ts) 负责战斗逻辑与绘制 |
| 研究、雇佣、解锁条件和费用 | [Defense.ts](../assets/scripts/Defense.ts) 的 `researchOptions`、`permanentResearchOptions`、`unitOptions`、`gate`、`cost`、`buy` 和 `upgradeUnit`，局内外列表共用 [UpgradeList.ts](../assets/scripts/UpgradeList.ts) |
| 战场界面、暂停、结算、任务卡 | [BattleScreen.ts](../assets/scripts/BattleScreen.ts) 的 `makeHeader`、`makeConsole`、`makePausePanel`、`showResults` 和 [BattlePanels.ts](../assets/scripts/BattlePanels.ts) |
| 回合、出怪、首领、情报 | [Waves.ts](../assets/scripts/Waves.ts) 定义时长和出怪计划，`Defense.step`、`startWave`、`completeWave` 推进回合，`BattleScreen.updateEventPopup` 控制情报弹窗 |
| 基地失守 | `BattleScreen.updateDefeat` 触发结算，[DefeatSequence.ts](../assets/scripts/DefeatSequence.ts) 驱动镜头和敌人，[BaseDestruction.ts](../assets/scripts/BaseDestruction.ts) 绘制爆炸和残骸 |
| 技能说明、伤害与状态、详情 | [UnitSkills.ts](../assets/scripts/UnitSkills.ts)、[UnitCombat.ts](../assets/scripts/UnitCombat.ts)、[UnitDetails.ts](../assets/scripts/UnitDetails.ts) |
| 战场绘制、图集、通用控件、数字格式 | [BattleArt.ts](../assets/scripts/BattleArt.ts)、[SpriteSheet.ts](../assets/scripts/SpriteSheet.ts)、[Visuals.ts](../assets/scripts/Visuals.ts) |
| 图集坐标、动作采样、武器挂点和特效 | [MotionSheet.ts](../assets/scripts/MotionSheet.ts)、[BattleMotion.ts](../assets/scripts/BattleMotion.ts)、[ActorArt.ts](../assets/scripts/ActorArt.ts)、[SkillArt.ts](../assets/scripts/SkillArt.ts) |
| 背景音乐、音效、伤害数字偏好 | [Feedback.ts](../assets/scripts/Feedback.ts)，音乐随 `Outpost.layout` 切换 |

## 一局游戏的数据流

1. `Outpost.loadProfile` 加载局外存档。局外的 `profile` 和战斗中的 `model` 都使用 `Defense` 类。**同名的 `ore` 字段在局外代表金币，在局内代表矿物。**
2. `Outpost.startBattle` 创建新的 `Defense`，调用 `applyPermanentUpgrades` 复制永久进度、哨兵配置和档案等级，发放建筑开局奖励。`battleResearchStart` 记录本局继承的研究等级，局内费用从本场第一级开始计算。战斗中临时解锁的营地、基地等级等只写入本局模型。
3. `BattleScreen.mount` 用 `Defense.setMapBounds` 设置敌人进场的地图边界。`BattleScreen.update` 将帧时长、交战区尺寸和倍速分别传给 `Defense.advance`，由它按倍速累计模拟时间，以 1/60 秒固定步长调用 `step`。`roundRemaining` 控制回合，`timer` 控制出怪。
4. 每逢第 10、20、30 等回合，计时结束并清场后由 `completeWave` 抽取情报，最终回合直接结算。`eventRemaining` 按实际时间覆盖淡入、3 秒倒计时和淡出。期间部队移动、采集、维修和技能冷却按战斗倍速推进，弹窗关闭后再出下一波敌人。手动点开情报详情时，`eventOpen` 暂停模拟。
5. `BattleScreen.collectObjective` 检查任务是否达标，自动调用 `claimObjective`。`Outpost.recordBattleProgress` 按增量更新每日进度、累计回合和最高回合。
6. 失守或在暂停页点「放弃」时，`updateDefeat` 先调用 `settle` 入账并缓存结果，再用敌人副本播放约 3.25 秒的动画。`showResults` 复用缓存。通关时直接结算。`Outpost.startBattle` 提供的 `claimGoldBonus` 和 `home` 回调分别处理额外金币和返回首页。

## 存档与兼容

局外进度保存在 Cocos 的 `sys.localStorage`，由 `Outpost.loadProfile` 和 `saveProfile` 管理。浏览器按来源隔离存储，Creator 预览和本地试玩各自记录进度。通关回合、购买升级、领取奖励和结算等操作会触发保存。切到后台记录离开时间，返回时计算离线收益并保存。

新档使用 `Rewards.startingWallet`。[Outpost.ts](../assets/scripts/Outpost.ts) 内的 `unlockBuildingsAndSentinelsForTesting` 默认关闭。普通模式只读写 `cute.upgrades.v1`，不会导入或覆盖 `cute.upgrades.v1.test-unlocks` 的全解锁测试进度。没有普通存档时按[新档资源](gameplay.md#局外资源)初始化。

页面与掉落门槛统一取自 `Rewards.ts` 的 `systemUnlockWaves`。建筑、哨兵、档案分别要求单局守住 10、50、80 回合。战斗开始时保存此前的单局纪录，解锁当回合开始掉落，之前的回合不补发。解锁前 `Outpost.activeArchiveLevels` 为战斗和哨兵冷却显示提供空等级，原有档案进度保留。

| 字段 | 内容 |
| --- | --- |
| `research` | `profile.serialize()` 生成的 JSON 字符串，包含永久研究、建筑和金币等。内部格式当前为 11，`Defense.restore` 处理 1～11 版。读取旧档时忽略局外石油字段 |
| `units`、`blueprints` | 各兵种永久等级和图纸余额 |
| `accessories` | 芯片、哨兵等级、碎片、装配与每日制作次数 |
| `archives` | 密钥、档案等级、碎片和每日破译次数 |
| `giftsThrough` | 已核算解锁赠品的最高回合。新档从 0 开始，旧档缺少此字段时视为建号时已领取图纸和密钥 |
| `identity`、`clearedWaves`、`bestClearedWave` | 头像和昵称、累计回合、单局最高回合。旧档缺少累计值时以最高回合为起点 |
| `daily`、`shop`、`settlementAds` | 每日任务、商店库存和结算翻倍次数按设备本地日期刷新。钻石余额保存在 `shop` 中，跨日保留 |
| `achievements`、`passClaims` | 成就和通行证领取记录。通行证免费与广告分开记录 |
| `offlineTime`、`offlineCredit`、`offlinePendingCredit`、`lastActiveAt` | 离线累计时长、累计收益、其中未满 30 分钟的收益和上次活动时间。领取时保留未满一档的时间与收益 |
| `preferences` | 背景音乐、游戏音效、伤害数字开关 |
| `openingPending` | 新档首次雇佣机枪兵前为真，重启仍从月背哨站通讯开始。雇佣成功立即清除标记，旧档缺少字段时直接进首页 |
| `lesson` | 首战结算后按顺序记录 `upgrade`、`retry`、`building`，局外购买进度取永久研究等级。点击建筑入口后清除，旧档缺少此字段时不触发 |
| `recoveryPending` | 首次雇佣后为真。首战完成两项研究、购入矿车并扩容后清除，中途退出则下局补研究引导。旧档缺少字段时跳过 |

`Defense.serialize` 也能描述战斗状态。客户端只把局外 `profile` 写入 `research`，重新启动后从主界面开新局。

## 资源与布局

界面按逻辑宽 540 排版，`Outpost.measureScreen` 计算高度和安全区。战斗底部控制台高 386，升级列表高 231。局内页签从左到右是「雇佣」「研究」，局外「升级」页则是「研究」「雇佣」。[战斗界面](preview/README.md#战斗界面)

`Visuals.paymentButtons` 统一付款按钮样式。免费、广告和雇佣用青绿色，研究、金币和图纸用蓝色，钻石用橙色。可用按钮采用白字黑描边，禁用时置灰。奖励卡每行最多 5 项，末行居中。

当前效果见[游戏画面](preview/README.md)。[原画目录](../art/)保存四张输入图及[生成提示词](../art/prompts.json)。`horizon.png` 用于首页和启动页，`shelf.png` 用于战场，`vanguard.png` 和 `stations.png` 提供角色、敌人、建筑与机械。运行 `npm run art` 会覆盖 17 张游戏贴图、校验图集并更新动作预览。修改美术时请编辑源图或 [tools/art](../tools/art/) 中的脚本。整个打包过程可离线完成，无须调用生成服务。

| 绘制内容 | 文件 |
| --- | --- |
| 面板、按钮、标题和操作图标 | [skin.cjs](../tools/art/skin.cjs) 和 [vector.cjs](../tools/art/vector.cjs) |
| 档案、哨兵、兵种技能图标 | [modules.cjs](../tools/art/modules.cjs) |
| 月面车辙、碎石、裂纹与浅坑，打包时合入 `basin.jpg` | [terrain.cjs](../tools/art/terrain.cjs) |
| 肢体关节、步伐、履带、机翼、异虫 | [rig.cjs](../tools/art/rig.cjs)、[infantry.cjs](../tools/art/infantry.cjs)、[vehicles.cjs](../tools/art/vehicles.cjs)、[aircraft.cjs](../tools/art/aircraft.cjs)、[creatures.cjs](../tools/art/creatures.cjs) |
| 角色和特效图集、开火与命中、基地灯带及基础特效 | [motion.cjs](../tools/art/motion.cjs)、[ordnance.cjs](../tools/art/ordnance.cjs)、[effects.cjs](../tools/art/effects.cjs) |
| 原画切分、背景、情报和图集打包 | [sheet.cjs](../tools/art/sheet.cjs) 和 [pack.cjs](../tools/art/pack.cjs) |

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
| `assets/resources/invasion.png` | 3 个异虫首领、首领特性标志和音效图标 |
| `assets/resources/command.png` | 标题、面板、资源图标、建筑、进度条、驻扎标记及战斗特效 |
| `assets/resources/frontier.jpg`、`basin.jpg`、`hangar.jpg` | 主界面、战场、建筑和内页背景 |
| `assets/resources/dispatches.jpg` | 升级、通行证、商店、任务横幅 |
| [diamond.png](../assets/resources/diamond.png)、[wave-events.png](../assets/resources/wave-events.png) | 钻石图标和情报图集 |
| [sentinels.png](../assets/resources/sentinels.png) | [哨兵](accessories.md)入口、装配和战场图标、场地与技能动画，共 68 张切片 |
| `assets/resources/sfx/*.wav` | 24 kHz 单声道 PCM 音效。开场通讯交替播放 `radioDown` 和 `radioUp`，由 `Feedback` 统一控制 |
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

`check:journey` 默认使用种子 111，达到第 100 回合或打满 125 局时停止。运行 `node tools/check-journey.cjs 111 --idle` 可在每 5 局后按离线上限计入最多 8 小时金币，改用 `--ads` 可测试前 3 次有金币奖励的结算翻倍。升级价格和加成见[升级数值对照](upgrade-balance.md)。

[每天 6 局的成长模拟](daily-progression.md)从首战开始，领取免费奖励，按离线时长和加工场等级结算。该模拟不使用广告，也不涉及正式存档。参数依次为天数、种子、策略和可选的目标回合。

- `node tools/simulate-days.cjs 18 111 balanced 200` 记录首次守住 200 回合的日期和局次。`lineup` 保存当时的兵力、伤害与击杀统计、采集车、人口和上阵哨兵。达到目标后立即停下，只汇总此前已完成的整天。
- `node tools/simulate-days.cjs 30 111 balanced` 完整模拟 180 局，每局直到战败或通关。进度写到标准错误，标准输出是含逐日收入、余额、建筑、研究与各局回合的 JSON。后期单局可达 1,000 回合，完整模拟耗时较长。
- `balanced` 为均衡养成，`economy` 优先提升收益，`firepower` 优先提升火力，`rifle` 限制战斗单位为机枪兵。

在 Creator 中预览时可按以下路径复核界面与交互。

- 从首页打开简介，再打开改名框。连续点击弹窗外侧，先回简介，再回首页。检查输入框是否出现多余的默认文字。
- 检查首战 3 秒和普通战斗 5 秒准备、首名机枪兵、局内升级、石油解锁和跨回合残敌。验证长按雇佣或研究、滑动取消、兵种详情期间战斗继续。切后台时停止推进并取消长按，返回后直接继续战斗并恢复音乐，保留手动暂停状态。
- 核对基地详情和研究列表时，以 `Defense.waveSupplyResearchUnlocked` 的 Lv.3 门槛为准。`Outpost.ts` 中的 `buildingEffects.base` 文案尚未同步。
- 分别用 1×、2×、3×、5× 通过第 10 回合。检查情报在战场中央淡入，倒计时显示「3」「2」「1」，关闭后进入第 11 回合。缩放或平移战场后再次检查，弹窗开关时应保持玩家视角。
- 分别在零回合和完成一个回合后放弃，核对确认、翻倍、回首页、奖励弹窗和钱包变化。改变窗口尺寸后检查是否重复入账。
- 商店、哨兵、档案、通行证、战场补给和结算翻倍均使用 5 秒本地模拟广告。核对提前关闭时不发奖、完成后领取一次、战场补给广告期间暂停战斗。发行前还需接入真实广告 SDK，验证回调、真机触控和高回合性能。
