# cute · 游戏画面

## 动作与特效

用浏览器直接打开[动作预览](motion.html)，切换「兵种」「怪物」「采集」。选择单位后，可切换动作、比较普攻与 Lv.10、Lv.30、Lv.50 的技能，或观看首领特性。用左右箭头逐帧查看，也可拖动进度条，选择 0.25×、0.5× 或 1× 播放。预览只读取本地演示数据和项目贴图，无需启动游戏或修改存档。

以下动图保留旧版兵种与技能，当前效果以动作预览为准。

[全员移动与采集](march.webp) · [四种技能慢放](skills.webp) · [第 160 回合混编战斗慢放](battle-motion.webp)

可直接查看[重装机甲全弹发射](motion.html#tank3/50)、[重型战斗机聚能主炮](motion.html#fighter2/50)、[空中航母舰载机出击](motion.html#carrier/50)、[裂巢母皇分裂](motion.html#brood/trait)。技能演示使用独立测试阵容。预览放大时优先用生成图集的矢量原稿，游戏内使用预先生成的图集。

![重装机甲、战斗机、焚烧兵和空中航母的技能演示](skills.webp)

## 战斗按钮反馈

[研究按钮点击动图](button-feedback.webp)取自独立测试页，使用当前战斗源码，展示连续升级两项研究时的亮边和光线。

## 基地失守

[查看失守动画](base-defeat.webp)展示第 45 回合的八兵种测试阵容。部队倒下后，镜头推近仍受攻击的主基地。基地坍塌、爆炸，烟尘散开后显示结算。

## 游戏界面

下方截图与第 160 回合动图来自 Cocos Creator 3.8.8 的 Web Mobile 测试构建，使用桌面 Edge 的竖屏触控模拟。常规视口为 540 × 960，长屏为 390 × 844。截图使用独立测试进度，未写入玩家存档。

![左侧为首页，中间为第 40 回合十兵种作战，右侧为建筑页](overview.jpg)

[战场缩放对照](battle-map.jpg)展示同一时刻的 100% 和 50% 视野。

![哨兵、档案和战斗结算](ui-consistency.jpg)

| 页面 | 画面 |
| --- | --- |
| 首页 | [常规](home.png) · [长屏](tall-home.png) · [简介](profile.png) · [更改昵称](rename.png) |
| 建筑与升级 | [建筑](buildings.png) · [基地效果](base.png) · [常驻研究](upgrade.png) · [兵种升级](units.png) · [机枪兵详情](unit.png) |
| 资源 | [商店](shop.png) · [获得奖励](reward.png) · [每日任务](tasks.png) · [成就](achievements.png) · [通行证](pass.png) · [离线奖励](idle.png) |
| 哨兵 | [列表](sentries.png) · [详情](sentry-details.png) · [制作](workshop.png) · [获得碎片](crafted.png) · [批量制作](multi-craft.png) |
| 档案 | [列表与破译](archive.png) · [详情](archive-details.png) · [获得碎片](decrypted.png) · [集齐并升满](max-archive.png) |
| 战斗 | [准备](start.png) · [长屏准备](tall-battle.png) · [雇佣](battle.png) · [研究](research.png) · [暂停](pause.png) · [当前事件](event.png) |
| 测试阵容 | [第 10 回合清场后](countdown.png) · [第 40 回合十兵种混编](formation.png) · [失守](settlement.png) · [主动撤退](no-loot.png) · [通关](victory.png) |

此前的[美术调整对比](polish.jpg)和[战场动图](flight.webp)保留了早期界面，可观察基地灯带、机枪兵面罩的扫光和两架战机的尾焰。

[回到启动说明](../../README.md) · [美术与脚本位置](../development.md#资源与布局) · [原画生成记录](../../art/prompts.json)
