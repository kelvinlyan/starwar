# 《无限冲锋》会话交接

`cute` 是 Cocos Creator 3.8.8 + TypeScript 竖屏基地防守游戏。工作目录为 `D:\games\cute`，仓库为 [kelvinlyan/starwar](https://github.com/kelvinlyan/starwar)，主分支为 `main`。

## 接手时先确认

- **用户自行在 Creator 验证，默认不更新 Web Mobile 试玩版。** 预览源码请打开 [Outpost.scene](../assets/scenes/Outpost.scene)。双击启动脚本只运行本机上次构建。
- **默认按新号规则开发。** [Outpost.ts](../assets/scripts/Outpost.ts) 的 `unlockBuildingsAndSentinelsForTesting` 为 `false`。普通存档键为 `cute.upgrades.v1`，只保存局外进度。浏览器按来源隔离存档。
- **界面由脚本创建。** 设计分辨率 720 × 1280，布局按逻辑宽 540 计算。改界面时同时考虑常规竖屏、长屏及安全区，尺寸变化会触发 `Outpost.layout` 重建界面。

## 当前体验

**新档与成长**　首页底栏依次为商店、建筑、升级、哨兵、档案。按单局最高通关回合开放建筑（10）、哨兵（50）、档案（80）。哨兵最多手动上阵 5 个，均在第二条轨道环绕。离线奖励每满 30 分钟结算一次，领取后保留零头。

**首战**　没有普通存档时，资源载入后跳过首页直接开战并保存局外档。[开场通讯](preview/opening-channel.webp)由 `OpeningChannel.ts` 控制，最晚在第 1 回合结束时收起。已有存档和全解锁测试模式均从首页开始。[引导文案](onboarding.md)目前只实现了「两个人的频道」。

**战斗**　开局直接进入 5 秒准备，默认 100% 视野，1 名机枪兵占用 1/3 人口。左侧「雇佣」默认选中，右侧「研究」的解锁项各占一行，排在末尾。倍速可选 1×、2×、3×、5×。战场可拖动，缩放档位为 50%、65%、80%、100%，伤害数字同步缩放。

**回合与情报**　每回合 20 秒，普通回合允许残敌跨回合。第 10 回合计时结束并清场后首次抽取情报，此后每 10 回合一次。第 1,000 回合清场后直接结算。首领从第 20 回合起每 10 回合出现。

- 自动「情报」弹窗在战场中央原地淡入，按实际时间显示大号数字「3」「2」「1」，淡出后开下一回合。视角保持固定，部队、哨兵、采集、维修和技能冷却继续按所选倍速运行。[过渡动图](preview/event-transition.webp)
- 左上依次显示情报、哨兵增减益和临时研究升级提示。增益用绿色，减益用红色。手动查看情报时战斗暂停，查看兵种详情时战斗继续。
- 基地失守时先结算入账，再播放部队倒下、镜头推近和基地爆炸，最后显示结算面板。[失守动图](preview/base-defeat.webp)

**升级与雇佣**　局外升级花金币，局内雇佣和研究花矿物或石油。两处都支持长按连买、滑动取消和成功点击特效。每回合矿物、石油研究均需对应基地达到 Lv.3，局内石油研究还需石油生产。兵种解锁按营地、科技和属性判定，石油只参与标价扣款。8 个兵种在 Lv.10、30、50 解锁技能。

**视觉**　简洁、抽象的星际题材。角色采用短身比例和封闭面罩，用装备与剪影区分兵种。首页用橙色环形行星，战场用蓝灰月面。界面用深蓝底、橙色选中页签和青色提示。等级写作「Lv.1」，战斗进度称「回合」。[界面截图](preview/README.md) · [动作与技能](preview/motion.html)

## 按任务查阅

下列脚本位于 [assets/scripts](../assets/scripts/)。局外 `profile` 和局内 `model` 共用 `Defense`，其中 `ore` 分别代表金币和矿物。

| 任务 | 优先查看 | 文档 |
| --- | --- | --- |
| 首页、导航、存档、局外奖励 | `Outpost.ts`、`Rewards.ts`、`Buildings.ts` | [数据流与存档](development.md#一局游戏的数据流) |
| 战场布局、倍速、情报、结算 | `BattleScreen.ts`、`BattlePanels.ts`、`DefeatSequence.ts` | [战斗流程](gameplay.md#一局战斗) |
| 回合、出怪、研究、雇佣 | `Defense.ts`、`Waves.ts`、`UpgradeList.ts` | [局内研究](gameplay.md#战斗研究) · [局外金币价格](upgrade-balance.md) |
| 兵种、技能、哨兵、档案 | `UnitSkills.ts`、`UnitCombat.ts`、`Accessories.ts`、`Archives.ts` | [兵种](gameplay.md#兵种与技能) · [哨兵](accessories.md) · [档案](gameplay.md#档案) |
| 通用控件、贴图和动画 | `Visuals.ts`、`BattleArt.ts`、`BattleMotion.ts`、[美术脚本](../tools/art/) | [资源与布局](development.md#资源与布局) · [战斗动画](development.md#战斗动画) |

## 验证

在仓库根目录运行 `npm.cmd test`，单项检查见[开发指南](development.md#检查与预览)。广告使用 5 秒本地模拟。真机触控、安全区、音频和长局性能仍需在目标设备上验证。
