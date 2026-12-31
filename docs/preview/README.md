# 《无限冲锋》画面参考

[会话交接](../session-context.md) · [玩法与数值](../gameplay.md) · [美术资源](../development.md#资源与布局)

## 战斗界面

<p>
  <img src="start.png" width="30%" alt="开局准备，人口 0/2，石油未解锁">
  <img src="research.png" width="30%" alt="基地 Lv.3 的局内研究">
  <img src="countdown.png" width="30%" alt="第 10 回合清场后的情报倒计时">
</p>

- [新档开场动图](opening-channel.webp)展示哨站通讯、虫群逼近、基地受伤、雇佣机枪兵，以及守住第 1 回合后的基地加固与回血引导。要听电报按键声，可用浏览器隐私窗口打开 Creator 预览地址，体验独立新档。
- [战斗准备](start.png) · [长屏准备](tall-battle.png) · [雇佣](battle.png) · [研究](research.png) · [暂停](pause.png)
- [自动情报动图](event-transition.webp)展示第 10 回合清场到第 11 回合开始。弹窗在战场中央淡入淡出，部队继续行动。点左上角可打开[情报详情](event.png)。
- [按钮反馈](button-feedback.webp)展示价格按钮的亮边和光线。[失守动画](base-defeat.webp)展示部队倒下、基地爆炸和结算。

## 首页与局外页面

| 页面 | 参考画面 |
| --- | --- |
| 首页 | [常规](home.png) · [长屏](tall-home.png) · [简介](profile.png) · [改名](rename.png) |
| 进度 | [任务](tasks.png) · [成就](achievements.png) · [通行证](pass.png) · [离线奖励](idle.png) |
| 建设与升级 | [建筑](buildings.png) · [常驻研究](upgrade.png) · [兵种解锁条件](units.png) · [技能详情](unit.png) |
| 商店与奖励 | [商店](shop.png) · [获得奖励](reward.png) |
| 哨兵 | [五个装配位](sentries.png) · [详情](sentry-details.png) · [制作](workshop.png) · [获得碎片](crafted.png) · [批量制作](multi-craft.png) |
| 档案 | [列表与破译](archive.png) · [详情](archive-details.png) · [获得碎片](decrypted.png) · [集齐并升满](max-archive.png) |

截图使用独立测试进度，分别展示新档和达到对应解锁条件后的界面。常规视口为 540 × 960，长屏为 390 × 844。布局按逻辑宽 540 排版，核对数值请查[升级表](../upgrade-balance.md)和[哨兵技能表](../accessories.md)。

## 动作与特效

用浏览器打开本地[动作预览](motion.html)，在「兵种」「怪物」「采集」之间切换。选择单位后可比较普攻与各级技能，使用左右箭头逐帧查看，或选择 0.25×、0.5×、1× 播放。演示读取项目贴图与预览数据，独立于玩家存档。

[重装机甲全弹发射](motion.html#tank3/50) · [重型战斗机聚能主炮](motion.html#fighter2/50) · [空中航母舰载机出击](motion.html#carrier/50) · [裂巢母皇分裂](motion.html#brood/trait)
