/* v3.64.0 — 주간 한정 히든 19:30 팝업 문구(주차별 · 10개국어)
 *  tools/build-weekly-copy.py 가 만듭니다. api/_lib/weeklycopy.js 와 같은 표입니다. */
(function (global) {
  'use strict';
  if (!global.I18N || !global.I18N.add) return;
  global.I18N.add({
    ko: {
      "dkt.wk3.c.W01.pt": "⚠️ [긴급] 20:00 잠금 해제 예정", "dkt.wk3.c.W01.pb": "선착순 50명만 열 수 있어요 · 30분 뒤 확인하세요", "dkt.wk3.c.W01.ot": "⚠️ [긴급] 20:00 잠금 해제 예정", "dkt.wk3.c.W01.ob": "선착순 50명만 열 수 있어요 · {m}분 뒤 확인하세요",
      "dkt.wk3.c.W02.pt": "🤫 오늘 밤 8시, ???가 열려요", "dkt.wk3.c.W02.pb": "30분 뒤, 50자리만 조용히 열려요", "dkt.wk3.c.W02.ot": "🤫 오늘 밤 8시, ???가 열려요", "dkt.wk3.c.W02.ob": "{m}분 뒤 50자리만 조용히 열려요",
      "dkt.wk3.c.W03.pt": "✉️ 50명에게만 오는 비밀 초대장", "dkt.wk3.c.W03.pb": "30분 뒤 도착해요 · 굿즈 오픈런에서", "dkt.wk3.c.W03.ot": "✉️ 50명에게만 오는 비밀 초대장", "dkt.wk3.c.W03.ob": "{m}분 뒤 도착해요 · 굿즈 오픈런에서",
      "dkt.wk3.c.W04.pt": "👀 딱 50자리만 열리는 건 뭘까요?", "dkt.wk3.c.W04.pb": "30분 뒤, 굿즈 오픈런에서 확인", "dkt.wk3.c.W04.ot": "👀 딱 50자리만 열리는 건 뭘까요?", "dkt.wk3.c.W04.ob": "{m}분 뒤, 굿즈 오픈런에서 확인",
      "dkt.wk3.c.W05.pt": "🔒 30분 뒤, 비밀 하나가 풀려요", "dkt.wk3.c.W05.pb": "50명만 볼 수 있어요 · 굿즈 오픈런", "dkt.wk3.c.W05.ot": "🔒 {m}분 뒤, 비밀 하나가 풀려요", "dkt.wk3.c.W05.ob": "50명만 볼 수 있어요 · 굿즈 오픈런",
      "dkt.wk3.c.W06.pt": "🌙 밤 8시, 딮기 시그널에만 있는 것", "dkt.wk3.c.W06.pb": "30분 뒤 50자리 오픈 · 굿즈 오픈런", "dkt.wk3.c.W06.ot": "🌙 밤 8시, 딮기 시그널에만 있는 것", "dkt.wk3.c.W06.ob": "{m}분 뒤 50자리 오픈 · 굿즈 오픈런",
      "dkt.wk3.c.W07.pt": "🐰 오늘 밤, 딮끼가 숨긴 티켓", "dkt.wk3.c.W07.pb": "30분 뒤 50명에게만 열려요", "dkt.wk3.c.W07.ot": "🐰 오늘 밤, 딮끼가 숨긴 티켓", "dkt.wk3.c.W07.ob": "{m}분 뒤 50명에게만 열려요",
      "dkt.wk3.c.W08.pt": "💡 20:00 정각, 불이 켜지는 자리", "dkt.wk3.c.W08.pb": "50자리만 열려요 · 30분 뒤", "dkt.wk3.c.W08.ot": "💡 20:00 정각, 불이 켜지는 자리", "dkt.wk3.c.W08.ob": "50자리만 열려요 · {m}분 뒤",
      "dkt.wk3.c.W09.pt": "⏱️ 0초대의 전설이 될 30분", "dkt.wk3.c.W09.pb": "50자리 선착순 · 놓치면 없어요", "dkt.wk3.c.W09.ot": "⏱️ 0초대의 전설이 될 {m}분", "dkt.wk3.c.W09.ob": "50자리 선착순 · 놓치면 없어요",
      "dkt.wk3.c.W10.pt": "🔥 꺼지기 전에 잡아야 해요", "dkt.wk3.c.W10.pb": "30분 뒤 50자리만 오픈", "dkt.wk3.c.W10.ot": "🔥 꺼지기 전에 잡아야 해요", "dkt.wk3.c.W10.ob": "{m}분 뒤 50자리만 오픈",
      "dkt.wk3.c.W11.pt": "🎟️ 황금 티켓이 30분 뒤 열려요", "dkt.wk3.c.W11.pb": "50명만 손에 넣을 수 있어요", "dkt.wk3.c.W11.ot": "🎟️ 황금 티켓이 {m}분 뒤 열려요", "dkt.wk3.c.W11.ob": "50명만 손에 넣을 수 있어요",
      "dkt.wk3.c.W12.pt": "👑 마지막 주, 왕관은 누구에게", "dkt.wk3.c.W12.pb": "30분 뒤 50자리 오픈 · 시즌 마지막", "dkt.wk3.c.W12.ot": "👑 마지막 주, 왕관은 누구에게", "dkt.wk3.c.W12.ob": "{m}분 뒤 50자리 오픈 · 시즌 마지막"
    },
    en: {
      "dkt.wk3.c.W01.pt": "⚠️ [Urgent] Locks open at 20:00", "dkt.wk3.c.W01.pb": "Only the first 50 get in · check back in 30 min", "dkt.wk3.c.W01.ot": "⚠️ [Urgent] Locks open at 20:00", "dkt.wk3.c.W01.ob": "Only the first 50 get in · check back in {m} min",
      "dkt.wk3.c.W02.pt": "🤫 Tonight at 8, ??? opens", "dkt.wk3.c.W02.pb": "In 30 min, quietly, only 50 seats", "dkt.wk3.c.W02.ot": "🤫 Tonight at 8, ??? opens", "dkt.wk3.c.W02.ob": "In {m} min, quietly, only 50 seats",
      "dkt.wk3.c.W03.pt": "✉️ A secret invite for just 50", "dkt.wk3.c.W03.pb": "Arrives in 30 min · at the goods drop", "dkt.wk3.c.W03.ot": "✉️ A secret invite for just 50", "dkt.wk3.c.W03.ob": "Arrives in {m} min · at the goods drop",
      "dkt.wk3.c.W04.pt": "👀 What opens just 50 seats?", "dkt.wk3.c.W04.pb": "Find out in 30 min at the goods drop", "dkt.wk3.c.W04.ot": "👀 What opens just 50 seats?", "dkt.wk3.c.W04.ob": "Find out in {m} min at the goods drop",
      "dkt.wk3.c.W05.pt": "🔒 One secret unlocks in 30 min", "dkt.wk3.c.W05.pb": "Only 50 can see it · goods drop", "dkt.wk3.c.W05.ot": "🔒 One secret unlocks in {m} min", "dkt.wk3.c.W05.ob": "Only 50 can see it · goods drop",
      "dkt.wk3.c.W06.pt": "🌙 At 8 PM, only on DK Signal", "dkt.wk3.c.W06.pb": "50 seats open in 30 min · goods drop", "dkt.wk3.c.W06.ot": "🌙 At 8 PM, only on DK Signal", "dkt.wk3.c.W06.ob": "50 seats open in {m} min · goods drop",
      "dkt.wk3.c.W07.pt": "🐰 Tonight, the ticket Dkki hid", "dkt.wk3.c.W07.pb": "Opens to just 50 in 30 min", "dkt.wk3.c.W07.ot": "🐰 Tonight, the ticket Dkki hid", "dkt.wk3.c.W07.ob": "Opens to just 50 in {m} min",
      "dkt.wk3.c.W08.pt": "💡 At 20:00 sharp, the lights turn on", "dkt.wk3.c.W08.pb": "Only 50 seats · in 30 min", "dkt.wk3.c.W08.ot": "💡 At 20:00 sharp, the lights turn on", "dkt.wk3.c.W08.ob": "Only 50 seats · in {m} min",
      "dkt.wk3.c.W09.pt": "⏱️ 30 minutes from a 0-second legend", "dkt.wk3.c.W09.pb": "First 50 seats · miss it and it's gone", "dkt.wk3.c.W09.ot": "⏱️ {m} minutes from a 0-second legend", "dkt.wk3.c.W09.ob": "First 50 seats · miss it and it's gone",
      "dkt.wk3.c.W10.pt": "🔥 Grab it before the flame goes out", "dkt.wk3.c.W10.pb": "Only 50 seats in 30 min", "dkt.wk3.c.W10.ot": "🔥 Grab it before the flame goes out", "dkt.wk3.c.W10.ob": "Only 50 seats in {m} min",
      "dkt.wk3.c.W11.pt": "🎟️ The golden ticket opens in 30 min", "dkt.wk3.c.W11.pb": "Only 50 can hold it", "dkt.wk3.c.W11.ot": "🎟️ The golden ticket opens in {m} min", "dkt.wk3.c.W11.ob": "Only 50 can hold it",
      "dkt.wk3.c.W12.pt": "👑 Final week — who takes the crown?", "dkt.wk3.c.W12.pb": "50 seats in 30 min · last of the season", "dkt.wk3.c.W12.ot": "👑 Final week — who takes the crown?", "dkt.wk3.c.W12.ob": "50 seats in {m} min · last of the season"
    },
    ja: {
      "dkt.wk3.c.W01.pt": "⚠️ [緊急] 20:00 ロック解除予定", "dkt.wk3.c.W01.pb": "先着50人だけ入れます · 30分後に確認してください", "dkt.wk3.c.W01.ot": "⚠️ [緊急] 20:00 ロック解除予定", "dkt.wk3.c.W01.ob": "先着50人だけ入れます · {m}分後に確認してください",
      "dkt.wk3.c.W02.pt": "🤫 今夜8時、???が開きます", "dkt.wk3.c.W02.pb": "30分後、50席だけひっそり開きます", "dkt.wk3.c.W02.ot": "🤫 今夜8時、???が開きます", "dkt.wk3.c.W02.ob": "{m}分後、50席だけひっそり開きます",
      "dkt.wk3.c.W03.pt": "✉️ 50人だけに届く秘密の招待状", "dkt.wk3.c.W03.pb": "30分後に届きます · グッズ開店ダッシュで", "dkt.wk3.c.W03.ot": "✉️ 50人だけに届く秘密の招待状", "dkt.wk3.c.W03.ob": "{m}分後に届きます · グッズ開店ダッシュで",
      "dkt.wk3.c.W04.pt": "👀 たった50席だけ開くものは？", "dkt.wk3.c.W04.pb": "30分後、グッズ開店ダッシュで確認", "dkt.wk3.c.W04.ot": "👀 たった50席だけ開くものは？", "dkt.wk3.c.W04.ob": "{m}分後、グッズ開店ダッシュで確認",
      "dkt.wk3.c.W05.pt": "🔒 30分後、秘密がひとつ解けます", "dkt.wk3.c.W05.pb": "見られるのは50人だけ · グッズ開店ダッシュ", "dkt.wk3.c.W05.ot": "🔒 {m}分後、秘密がひとつ解けます", "dkt.wk3.c.W05.ob": "見られるのは50人だけ · グッズ開店ダッシュ",
      "dkt.wk3.c.W06.pt": "🌙 夜8時、DKシグナルだけのもの", "dkt.wk3.c.W06.pb": "30分後50席オープン · グッズ開店ダッシュ", "dkt.wk3.c.W06.ot": "🌙 夜8時、DKシグナルだけのもの", "dkt.wk3.c.W06.ob": "{m}分後50席オープン · グッズ開店ダッシュ",
      "dkt.wk3.c.W07.pt": "🐰 今夜、ディッキが隠したチケット", "dkt.wk3.c.W07.pb": "30分後、50人だけに開きます", "dkt.wk3.c.W07.ot": "🐰 今夜、ディッキが隠したチケット", "dkt.wk3.c.W07.ob": "{m}分後、50人だけに開きます",
      "dkt.wk3.c.W08.pt": "💡 20:00ちょうど、灯りがつく場所", "dkt.wk3.c.W08.pb": "50席だけ · 30分後", "dkt.wk3.c.W08.ot": "💡 20:00ちょうど、灯りがつく場所", "dkt.wk3.c.W08.ob": "50席だけ · {m}分後",
      "dkt.wk3.c.W09.pt": "⏱️ 0秒台の伝説になる30分", "dkt.wk3.c.W09.pb": "50席先着 · 逃したら終わり", "dkt.wk3.c.W09.ot": "⏱️ 0秒台の伝説になる{m}分", "dkt.wk3.c.W09.ob": "50席先着 · 逃したら終わり",
      "dkt.wk3.c.W10.pt": "🔥 消える前に掴まないと", "dkt.wk3.c.W10.pb": "30分後、50席だけオープン", "dkt.wk3.c.W10.ot": "🔥 消える前に掴まないと", "dkt.wk3.c.W10.ob": "{m}分後、50席だけオープン",
      "dkt.wk3.c.W11.pt": "🎟️ 黄金チケットが30分後に開きます", "dkt.wk3.c.W11.pb": "手にできるのは50人だけ", "dkt.wk3.c.W11.ot": "🎟️ 黄金チケットが{m}分後に開きます", "dkt.wk3.c.W11.ob": "手にできるのは50人だけ",
      "dkt.wk3.c.W12.pt": "👑 最終週、王冠は誰に", "dkt.wk3.c.W12.pb": "30分後50席オープン · シーズン最後", "dkt.wk3.c.W12.ot": "👑 最終週、王冠は誰に", "dkt.wk3.c.W12.ob": "{m}分後50席オープン · シーズン最後"
    },
    zh: {
      "dkt.wk3.c.W01.pt": "⚠️ [紧急] 20:00 解锁预定", "dkt.wk3.c.W01.pb": "仅前50名可进 · 30分钟后再来看", "dkt.wk3.c.W01.ot": "⚠️ [紧急] 20:00 解锁预定", "dkt.wk3.c.W01.ob": "仅前50名可进 · {m}分钟后再来看",
      "dkt.wk3.c.W02.pt": "🤫 今晚8点，???要开了", "dkt.wk3.c.W02.pb": "30分钟后，只悄悄开50席", "dkt.wk3.c.W02.ot": "🤫 今晚8点，???要开了", "dkt.wk3.c.W02.ob": "{m}分钟后，只悄悄开50席",
      "dkt.wk3.c.W03.pt": "✉️ 只寄给50人的秘密邀请函", "dkt.wk3.c.W03.pb": "30分钟后送达 · 在周边抢购", "dkt.wk3.c.W03.ot": "✉️ 只寄给50人的秘密邀请函", "dkt.wk3.c.W03.ob": "{m}分钟后送达 · 在周边抢购",
      "dkt.wk3.c.W04.pt": "👀 只开50席的到底是什么？", "dkt.wk3.c.W04.pb": "30分钟后在周边抢购确认", "dkt.wk3.c.W04.ot": "👀 只开50席的到底是什么？", "dkt.wk3.c.W04.ob": "{m}分钟后在周边抢购确认",
      "dkt.wk3.c.W05.pt": "🔒 30分钟后，一个秘密要解开", "dkt.wk3.c.W05.pb": "只有50人能看见 · 周边抢购", "dkt.wk3.c.W05.ot": "🔒 {m}分钟后，一个秘密要解开", "dkt.wk3.c.W05.ob": "只有50人能看见 · 周边抢购",
      "dkt.wk3.c.W06.pt": "🌙 晚上8点，只有DK Signal有", "dkt.wk3.c.W06.pb": "30分钟后开50席 · 周边抢购", "dkt.wk3.c.W06.ot": "🌙 晚上8点，只有DK Signal有", "dkt.wk3.c.W06.ob": "{m}分钟后开50席 · 周边抢购",
      "dkt.wk3.c.W07.pt": "🐰 今晚，迪吉藏起来的门票", "dkt.wk3.c.W07.pb": "30分钟后只对50人开放", "dkt.wk3.c.W07.ot": "🐰 今晚，迪吉藏起来的门票", "dkt.wk3.c.W07.ob": "{m}分钟后只对50人开放",
      "dkt.wk3.c.W08.pt": "💡 20:00整，灯亮起的位置", "dkt.wk3.c.W08.pb": "只开50席 · 30分钟后", "dkt.wk3.c.W08.ot": "💡 20:00整，燈亮起的位置", "dkt.wk3.c.W08.ob": "只開50席 · {m}分鐘後",
      "dkt.wk3.c.W09.pt": "⏱️ 成为0秒传说的30分钟", "dkt.wk3.c.W09.pb": "50席先到先得 · 错过就没有", "dkt.wk3.c.W09.ot": "⏱️ 成為0秒傳說的{m}分鐘", "dkt.wk3.c.W09.ob": "50席先到先得 · 錯過就沒有",
      "dkt.wk3.c.W10.pt": "🔥 熄灭前要抓住", "dkt.wk3.c.W10.pb": "30分钟后只开50席", "dkt.wk3.c.W10.ot": "🔥 熄滅前要抓住", "dkt.wk3.c.W10.ob": "{m}分鐘後只開50席",
      "dkt.wk3.c.W11.pt": "🎟️ 黄金门票30分钟后开启", "dkt.wk3.c.W11.pb": "只有50人能拿到", "dkt.wk3.c.W11.ot": "🎟️ 黃金門票{m}分鐘後開啟", "dkt.wk3.c.W11.ob": "只有50人能拿到",
      "dkt.wk3.c.W12.pt": "👑 最后一周，王冠归谁", "dkt.wk3.c.W12.pb": "30分钟后开50席 · 赛季最后", "dkt.wk3.c.W12.ot": "👑 最後一週，王冠歸誰", "dkt.wk3.c.W12.ob": "{m}分鐘後開50席 · 賽季最後"
    },
    tw: {
      "dkt.wk3.c.W01.pt": "⚠️ [緊急] 20:00 解鎖預定", "dkt.wk3.c.W01.pb": "僅前50名可進 · 30分鐘後再來看", "dkt.wk3.c.W01.ot": "⚠️ [緊急] 20:00 解鎖預定", "dkt.wk3.c.W01.ob": "僅前50名可進 · {m}分鐘後再來看",
      "dkt.wk3.c.W02.pt": "🤫 今晚8點，???要開了", "dkt.wk3.c.W02.pb": "30分鐘後，只悄悄開50席", "dkt.wk3.c.W02.ot": "🤫 今晚8點，???要開了", "dkt.wk3.c.W02.ob": "{m}分鐘後，只悄悄開50席",
      "dkt.wk3.c.W03.pt": "✉️ 只寄給50人的秘密邀請函", "dkt.wk3.c.W03.pb": "30分鐘後送達 · 在周邊搶購", "dkt.wk3.c.W03.ot": "✉️ 只寄給50人的秘密邀請函", "dkt.wk3.c.W03.ob": "{m}分鐘後送達 · 在周邊搶購",
      "dkt.wk3.c.W04.pt": "👀 只開50席的到底是什麼？", "dkt.wk3.c.W04.pb": "30分鐘後在周邊搶購確認", "dkt.wk3.c.W04.ot": "👀 只開50席的到底是什麼？", "dkt.wk3.c.W04.ob": "{m}分鐘後在周邊搶購確認",
      "dkt.wk3.c.W05.pt": "🔒 30分鐘後，一個秘密要解開", "dkt.wk3.c.W05.pb": "只有50人能看見 · 周邊搶購", "dkt.wk3.c.W05.ot": "🔒 {m}分鐘後，一個秘密要解開", "dkt.wk3.c.W05.ob": "只有50人能看見 · 周邊搶購",
      "dkt.wk3.c.W06.pt": "🌙 晚上8點，只有DK Signal有", "dkt.wk3.c.W06.pb": "30分鐘後開50席 · 周邊搶購", "dkt.wk3.c.W06.ot": "🌙 晚上8點，只有DK Signal有", "dkt.wk3.c.W06.ob": "{m}分鐘後開50席 · 周邊搶購",
      "dkt.wk3.c.W07.pt": "🐰 今晚，迪吉藏起來的門票", "dkt.wk3.c.W07.pb": "30分鐘後只對50人開放", "dkt.wk3.c.W07.ot": "🐰 今晚，迪吉藏起來的門票", "dkt.wk3.c.W07.ob": "{m}分鐘後只對50人開放",
      "dkt.wk3.c.W08.pt": "💡 20:00整，燈亮起的位置", "dkt.wk3.c.W08.pb": "只開50席 · 30分鐘後", "dkt.wk3.c.W08.ot": "💡 20:00整，燈亮起的位置", "dkt.wk3.c.W08.ob": "只開50席 · {m}分鐘後",
      "dkt.wk3.c.W09.pt": "⏱️ 成為0秒傳說的30分鐘", "dkt.wk3.c.W09.pb": "50席先到先得 · 錯過就沒有", "dkt.wk3.c.W09.ot": "⏱️ 成為0秒傳說的{m}分鐘", "dkt.wk3.c.W09.ob": "50席先到先得 · 錯過就沒有",
      "dkt.wk3.c.W10.pt": "🔥 熄滅前要抓住", "dkt.wk3.c.W10.pb": "30分鐘後只開50席", "dkt.wk3.c.W10.ot": "🔥 熄滅前要抓住", "dkt.wk3.c.W10.ob": "{m}分鐘後只開50席",
      "dkt.wk3.c.W11.pt": "🎟️ 黃金門票30分鐘後開啟", "dkt.wk3.c.W11.pb": "只有50人能拿到", "dkt.wk3.c.W11.ot": "🎟️ 黃金門票{m}分鐘後開啟", "dkt.wk3.c.W11.ob": "只有50人能拿到",
      "dkt.wk3.c.W12.pt": "👑 最後一週，王冠歸誰", "dkt.wk3.c.W12.pb": "30分鐘後開50席 · 賽季最後", "dkt.wk3.c.W12.ot": "👑 最後一週，王冠歸誰", "dkt.wk3.c.W12.ob": "{m}分鐘後開50席 · 賽季最後"
    },
    vi: {
      "dkt.wk3.c.W01.pt": "⚠️ [Gấp] 20:00 sẽ mở khoá", "dkt.wk3.c.W01.pb": "Chỉ 50 người đầu vào được · quay lại sau 30 phút", "dkt.wk3.c.W01.ot": "⚠️ [Gấp] 20:00 sẽ mở khoá", "dkt.wk3.c.W01.ob": "Chỉ 50 người đầu vào được · quay lại sau {m} phút",
      "dkt.wk3.c.W02.pt": "🤫 8 giờ tối nay, ??? sẽ mở", "dkt.wk3.c.W02.pb": "Sau 30 phút, chỉ 50 suất lặng lẽ mở", "dkt.wk3.c.W02.ot": "🤫 8 giờ tối nay, ??? sẽ mở", "dkt.wk3.c.W02.ob": "Sau {m} phút, chỉ 50 suất lặng lẽ mở",
      "dkt.wk3.c.W03.pt": "✉️ Thiệp mời bí mật chỉ gửi 50 người", "dkt.wk3.c.W03.pb": "Đến sau 30 phút · tại đợt săn hàng", "dkt.wk3.c.W03.ot": "✉️ Thiệp mời bí mật chỉ gửi 50 người", "dkt.wk3.c.W03.ob": "Đến sau {m} phút · tại đợt săn hàng",
      "dkt.wk3.c.W04.pt": "👀 Điều gì chỉ mở 50 suất?", "dkt.wk3.c.W04.pb": "Xem sau 30 phút tại đợt săn hàng", "dkt.wk3.c.W04.ot": "👀 Điều gì chỉ mở 50 suất?", "dkt.wk3.c.W04.ob": "Xem sau {m} phút tại đợt săn hàng",
      "dkt.wk3.c.W05.pt": "🔒 30 phút nữa, một bí mật mở ra", "dkt.wk3.c.W05.pb": "Chỉ 50 người thấy · đợt săn hàng", "dkt.wk3.c.W05.ot": "🔒 {m} phút nữa, một bí mật mở ra", "dkt.wk3.c.W05.ob": "Chỉ 50 người thấy · đợt săn hàng",
      "dkt.wk3.c.W06.pt": "🌙 8 giờ tối, chỉ có ở DK Signal", "dkt.wk3.c.W06.pb": "50 suất mở sau 30 phút · đợt săn hàng", "dkt.wk3.c.W06.ot": "🌙 8 giờ tối, chỉ có ở DK Signal", "dkt.wk3.c.W06.ob": "50 suất mở sau {m} phút · đợt săn hàng",
      "dkt.wk3.c.W07.pt": "🐰 Tối nay, tấm vé Dkki giấu", "dkt.wk3.c.W07.pb": "Mở cho 50 người sau 30 phút", "dkt.wk3.c.W07.ot": "🐰 Tối nay, tấm vé Dkki giấu", "dkt.wk3.c.W07.ob": "Mở cho 50 người sau {m} phút",
      "dkt.wk3.c.W08.pt": "💡 Đúng 20:00, nơi đèn bật sáng", "dkt.wk3.c.W08.pb": "Chỉ 50 suất · sau 30 phút", "dkt.wk3.c.W08.ot": "💡 Đúng 20:00, nơi đèn bật sáng", "dkt.wk3.c.W08.ob": "Chỉ 50 suất · sau {m} phút",
      "dkt.wk3.c.W09.pt": "⏱️ 30 phút để thành huyền thoại 0 giây", "dkt.wk3.c.W09.pb": "50 suất đầu · bỏ lỡ là hết", "dkt.wk3.c.W09.ot": "⏱️ {m} phút để thành huyền thoại 0 giây", "dkt.wk3.c.W09.ob": "50 suất đầu · bỏ lỡ là hết",
      "dkt.wk3.c.W10.pt": "🔥 Phải giữ trước khi lửa tắt", "dkt.wk3.c.W10.pb": "Chỉ 50 suất sau 30 phút", "dkt.wk3.c.W10.ot": "🔥 Phải giữ trước khi lửa tắt", "dkt.wk3.c.W10.ob": "Chỉ 50 suất sau {m} phút",
      "dkt.wk3.c.W11.pt": "🎟️ Vé vàng mở sau 30 phút", "dkt.wk3.c.W11.pb": "Chỉ 50 người giữ được", "dkt.wk3.c.W11.ot": "🎟️ Vé vàng mở sau {m} phút", "dkt.wk3.c.W11.ob": "Chỉ 50 người giữ được",
      "dkt.wk3.c.W12.pt": "👑 Tuần cuối, vương miện thuộc về ai", "dkt.wk3.c.W12.pb": "50 suất sau 30 phút · cuối mùa", "dkt.wk3.c.W12.ot": "👑 Tuần cuối, vương miện thuộc về ai", "dkt.wk3.c.W12.ob": "50 suất sau {m} phút · cuối mùa"
    },
    es: {
      "dkt.wk3.c.W01.pt": "⚠️ [Urgente] A las 20:00 se abre el candado", "dkt.wk3.c.W01.pb": "Solo entran los primeros 50 · vuelve en 30 min", "dkt.wk3.c.W01.ot": "⚠️ [Urgente] A las 20:00 se abre el candado", "dkt.wk3.c.W01.ob": "Solo entran los primeros 50 · vuelve en {m} min",
      "dkt.wk3.c.W02.pt": "🤫 Hoy a las 8, se abre ???", "dkt.wk3.c.W02.pb": "En 30 min, en silencio, solo 50 plazas", "dkt.wk3.c.W02.ot": "🤫 Hoy a las 8, se abre ???", "dkt.wk3.c.W02.ob": "En {m} min, en silencio, solo 50 plazas",
      "dkt.wk3.c.W03.pt": "✉️ Una invitación secreta para 50", "dkt.wk3.c.W03.pb": "Llega en 30 min · en el lanzamiento", "dkt.wk3.c.W03.ot": "✉️ Una invitación secreta para 50", "dkt.wk3.c.W03.ob": "Llega en {m} min · en el lanzamiento",
      "dkt.wk3.c.W04.pt": "👀 ¿Qué abre solo 50 plazas?", "dkt.wk3.c.W04.pb": "Descúbrelo en 30 min en el lanzamiento", "dkt.wk3.c.W04.ot": "👀 ¿Qué abre solo 50 plazas?", "dkt.wk3.c.W04.ob": "Descúbrelo en {m} min en el lanzamiento",
      "dkt.wk3.c.W05.pt": "🔒 Un secreto se abre en 30 min", "dkt.wk3.c.W05.pb": "Solo 50 pueden verlo · lanzamiento", "dkt.wk3.c.W05.ot": "🔒 Un secreto se abre en {m} min", "dkt.wk3.c.W05.ob": "Solo 50 pueden verlo · lanzamiento",
      "dkt.wk3.c.W06.pt": "🌙 A las 8, solo en DK Signal", "dkt.wk3.c.W06.pb": "50 plazas en 30 min · lanzamiento", "dkt.wk3.c.W06.ot": "🌙 A las 8, solo en DK Signal", "dkt.wk3.c.W06.ob": "50 plazas en {m} min · lanzamiento",
      "dkt.wk3.c.W07.pt": "🐰 Esta noche, el ticket que Dkki escondió", "dkt.wk3.c.W07.pb": "Se abre a solo 50 en 30 min", "dkt.wk3.c.W07.ot": "🐰 Esta noche, el ticket que Dkki escondió", "dkt.wk3.c.W07.ob": "Se abre a solo 50 en {m} min",
      "dkt.wk3.c.W08.pt": "💡 A las 20:00 en punto, se enciende la luz", "dkt.wk3.c.W08.pb": "Solo 50 plazas · en 30 min", "dkt.wk3.c.W08.ot": "💡 A las 20:00 en punto, se enciende la luz", "dkt.wk3.c.W08.ob": "Solo 50 plazas · en {m} min",
      "dkt.wk3.c.W09.pt": "⏱️ 30 minutos para un récord de 0 s", "dkt.wk3.c.W09.pb": "Primeras 50 plazas · si lo pierdes, se fue", "dkt.wk3.c.W09.ot": "⏱️ {m} minutos para un récord de 0 s", "dkt.wk3.c.W09.ob": "Primeras 50 plazas · si lo pierdes, se fue",
      "dkt.wk3.c.W10.pt": "🔥 Tómalo antes de que se apague", "dkt.wk3.c.W10.pb": "Solo 50 plazas en 30 min", "dkt.wk3.c.W10.ot": "🔥 Tómalo antes de que se apague", "dkt.wk3.c.W10.ob": "Solo 50 plazas en {m} min",
      "dkt.wk3.c.W11.pt": "🎟️ El ticket dorado abre en 30 min", "dkt.wk3.c.W11.pb": "Solo 50 pueden tenerlo", "dkt.wk3.c.W11.ot": "🎟️ El ticket dorado abre en {m} min", "dkt.wk3.c.W11.ob": "Solo 50 pueden tenerlo",
      "dkt.wk3.c.W12.pt": "👑 Última semana, ¿quién se lleva la corona?", "dkt.wk3.c.W12.pb": "50 plazas en 30 min · fin de temporada", "dkt.wk3.c.W12.ot": "👑 Última semana, ¿quién se lleva la corona?", "dkt.wk3.c.W12.ob": "50 plazas en {m} min · fin de temporada"
    },
    pt: {
      "dkt.wk3.c.W01.pt": "⚠️ [Urgente] Às 20:00 o cadeado abre", "dkt.wk3.c.W01.pb": "Só os 50 primeiros entram · volte em 30 min", "dkt.wk3.c.W01.ot": "⚠️ [Urgente] Às 20:00 o cadeado abre", "dkt.wk3.c.W01.ob": "Só os 50 primeiros entram · volte em {m} min",
      "dkt.wk3.c.W02.pt": "🤫 Hoje às 8, ??? abre", "dkt.wk3.c.W02.pb": "Em 30 min, em silêncio, só 50 vagas", "dkt.wk3.c.W02.ot": "🤫 Hoje às 8, ??? abre", "dkt.wk3.c.W02.ob": "Em {m} min, em silêncio, só 50 vagas",
      "dkt.wk3.c.W03.pt": "✉️ Um convite secreto para 50", "dkt.wk3.c.W03.pb": "Chega em 30 min · no lançamento", "dkt.wk3.c.W03.ot": "✉️ Um convite secreto para 50", "dkt.wk3.c.W03.ob": "Chega em {m} min · no lançamento",
      "dkt.wk3.c.W04.pt": "👀 O que abre só 50 vagas?", "dkt.wk3.c.W04.pb": "Descubra em 30 min no lançamento", "dkt.wk3.c.W04.ot": "👀 O que abre só 50 vagas?", "dkt.wk3.c.W04.ob": "Descubra em {m} min no lançamento",
      "dkt.wk3.c.W05.pt": "🔒 Um segredo abre em 30 min", "dkt.wk3.c.W05.pb": "Só 50 podem ver · lançamento", "dkt.wk3.c.W05.ot": "🔒 Um segredo abre em {m} min", "dkt.wk3.c.W05.ob": "Só 50 podem ver · lançamento",
      "dkt.wk3.c.W06.pt": "🌙 Às 8, só no DK Signal", "dkt.wk3.c.W06.pb": "50 vagas em 30 min · lançamento", "dkt.wk3.c.W06.ot": "🌙 Às 8, só no DK Signal", "dkt.wk3.c.W06.ob": "50 vagas em {m} min · lançamento",
      "dkt.wk3.c.W07.pt": "🐰 Hoje à noite, o ingresso que o Dkki escondeu", "dkt.wk3.c.W07.pb": "Abre para só 50 em 30 min", "dkt.wk3.c.W07.ot": "🐰 Hoje à noite, o ingresso que o Dkki escondeu", "dkt.wk3.c.W07.ob": "Abre para só 50 em {m} min",
      "dkt.wk3.c.W08.pt": "💡 Às 20:00 em ponto, a luz acende", "dkt.wk3.c.W08.pb": "Só 50 vagas · em 30 min", "dkt.wk3.c.W08.ot": "💡 Às 20:00 em ponto, a luz acende", "dkt.wk3.c.W08.ob": "Só 50 vagas · em {m} min",
      "dkt.wk3.c.W09.pt": "⏱️ 30 minutos para um recorde de 0 s", "dkt.wk3.c.W09.pb": "50 primeiras vagas · se perder, acabou", "dkt.wk3.c.W09.ot": "⏱️ {m} minutos para um recorde de 0 s", "dkt.wk3.c.W09.ob": "50 primeiras vagas · se perder, acabou",
      "dkt.wk3.c.W10.pt": "🔥 Pegue antes que apague", "dkt.wk3.c.W10.pb": "Só 50 vagas em 30 min", "dkt.wk3.c.W10.ot": "🔥 Pegue antes que apague", "dkt.wk3.c.W10.ob": "Só 50 vagas em {m} min",
      "dkt.wk3.c.W11.pt": "🎟️ O ingresso dourado abre em 30 min", "dkt.wk3.c.W11.pb": "Só 50 podem ter", "dkt.wk3.c.W11.ot": "🎟️ O ingresso dourado abre em {m} min", "dkt.wk3.c.W11.ob": "Só 50 podem ter",
      "dkt.wk3.c.W12.pt": "👑 Última semana, quem leva a coroa?", "dkt.wk3.c.W12.pb": "50 vagas em 30 min · fim da temporada", "dkt.wk3.c.W12.ot": "👑 Última semana, quem leva a coroa?", "dkt.wk3.c.W12.ob": "50 vagas em {m} min · fim da temporada"
    },
    th: {
      "dkt.wk3.c.W01.pt": "⚠️ [ด่วน] 20:00 ปลดล็อก", "dkt.wk3.c.W01.pb": "เฉพาะ 50 คนแรกเท่านั้น · กลับมาดูใน 30 นาที", "dkt.wk3.c.W01.ot": "⚠️ [ด่วน] 20:00 ปลดล็อก", "dkt.wk3.c.W01.ob": "เฉพาะ 50 คนแรกเท่านั้น · กลับมาดูใน {m} นาที",
      "dkt.wk3.c.W02.pt": "🤫 คืนนี้ 2 ทุ่ม ??? จะเปิด", "dkt.wk3.c.W02.pb": "อีก 30 นาที เปิดเงียบ ๆ แค่ 50 ที่นั่ง", "dkt.wk3.c.W02.ot": "🤫 คืนนี้ 2 ทุ่ม ??? จะเปิด", "dkt.wk3.c.W02.ob": "อีก {m} นาที เปิดเงียบ ๆ แค่ 50 ที่นั่ง",
      "dkt.wk3.c.W03.pt": "✉️ บัตรเชิญลับสำหรับ 50 คน", "dkt.wk3.c.W03.pb": "ถึงในอีก 30 นาที · ที่งานเปิดขาย", "dkt.wk3.c.W03.ot": "✉️ บัตรเชิญลับสำหรับ 50 คน", "dkt.wk3.c.W03.ob": "ถึงในอีก {m} นาที · ที่งานเปิดขาย",
      "dkt.wk3.c.W04.pt": "👀 อะไรที่เปิดแค่ 50 ที่นั่ง?", "dkt.wk3.c.W04.pb": "รู้ในอีก 30 นาทีที่งานเปิดขาย", "dkt.wk3.c.W04.ot": "👀 อะไรที่เปิดแค่ 50 ที่นั่ง?", "dkt.wk3.c.W04.ob": "รู้ในอีก {m} นาทีที่งานเปิดขาย",
      "dkt.wk3.c.W05.pt": "🔒 อีก 30 นาที ความลับหนึ่งจะคลาย", "dkt.wk3.c.W05.pb": "เห็นได้แค่ 50 คน · งานเปิดขาย", "dkt.wk3.c.W05.ot": "🔒 อีก {m} นาที ความลับหนึ่งจะคลาย", "dkt.wk3.c.W05.ob": "เห็นได้แค่ 50 คน · งานเปิดขาย",
      "dkt.wk3.c.W06.pt": "🌙 2 ทุ่ม มีแค่ใน DK Signal", "dkt.wk3.c.W06.pb": "อีก 30 นาทีเปิด 50 ที่นั่ง · งานเปิดขาย", "dkt.wk3.c.W06.ot": "🌙 2 ทุ่ม มีแค่ใน DK Signal", "dkt.wk3.c.W06.ob": "อีก {m} นาทีเปิด 50 ที่นั่ง · งานเปิดขาย",
      "dkt.wk3.c.W07.pt": "🐰 คืนนี้ ตั๋วที่ดึกกี้ซ่อนไว้", "dkt.wk3.c.W07.pb": "เปิดให้แค่ 50 คนใน 30 นาที", "dkt.wk3.c.W07.ot": "🐰 คืนนี้ ตั๋วที่ดึกกี้ซ่อนไว้", "dkt.wk3.c.W07.ob": "เปิดให้แค่ 50 คนใน {m} นาที",
      "dkt.wk3.c.W08.pt": "💡 20:00 ตรง จุดที่ไฟสว่างขึ้น", "dkt.wk3.c.W08.pb": "แค่ 50 ที่นั่ง · อีก 30 นาที", "dkt.wk3.c.W08.ot": "💡 20:00 ตรง จุดที่ไฟสว่างขึ้น", "dkt.wk3.c.W08.ob": "แค่ 50 ที่นั่ง · อีก {m} นาที",
      "dkt.wk3.c.W09.pt": "⏱️ 30 นาทีสู่ตำนาน 0 วินาที", "dkt.wk3.c.W09.pb": "50 ที่นั่งแรก · พลาดแล้วหมด", "dkt.wk3.c.W09.ot": "⏱️ {m} นาทีสู่ตำนาน 0 วินาที", "dkt.wk3.c.W09.ob": "50 ที่นั่งแรก · พลาดแล้วหมด",
      "dkt.wk3.c.W10.pt": "🔥 ต้องคว้าไว้ก่อนไฟดับ", "dkt.wk3.c.W10.pb": "อีก 30 นาทีเปิดแค่ 50 ที่นั่ง", "dkt.wk3.c.W10.ot": "🔥 ต้องคว้าไว้ก่อนไฟดับ", "dkt.wk3.c.W10.ob": "อีก {m} นาทีเปิดแค่ 50 ที่นั่ง",
      "dkt.wk3.c.W11.pt": "🎟️ ตั๋วทองเปิดใน 30 นาที", "dkt.wk3.c.W11.pb": "มีได้แค่ 50 คน", "dkt.wk3.c.W11.ot": "🎟️ ตั๋วทองเปิดใน {m} นาที", "dkt.wk3.c.W11.ob": "มีได้แค่ 50 คน",
      "dkt.wk3.c.W12.pt": "👑 สัปดาห์สุดท้าย มงกุฎเป็นของใคร", "dkt.wk3.c.W12.pb": "อีก 30 นาทีเปิด 50 ที่นั่ง · ปิดซีซัน", "dkt.wk3.c.W12.ot": "👑 สัปดาห์สุดท้าย มงกุฎเป็นของใคร", "dkt.wk3.c.W12.ob": "อีก {m} นาทีเปิด 50 ที่นั่ง · ปิดซีซัน"
    },
    id: {
      "dkt.wk3.c.W01.pt": "⚠️ [Penting] 20:00 kunci dibuka", "dkt.wk3.c.W01.pb": "Hanya 50 orang pertama · cek lagi 30 menit lagi", "dkt.wk3.c.W01.ot": "⚠️ [Penting] 20:00 kunci dibuka", "dkt.wk3.c.W01.ob": "Hanya 50 orang pertama · cek lagi {m} menit lagi",
      "dkt.wk3.c.W02.pt": "🤫 Malam ini jam 8, ??? terbuka", "dkt.wk3.c.W02.pb": "30 menit lagi, diam-diam, hanya 50 kursi", "dkt.wk3.c.W02.ot": "🤫 Malam ini jam 8, ??? terbuka", "dkt.wk3.c.W02.ob": "{m} menit lagi, diam-diam, hanya 50 kursi",
      "dkt.wk3.c.W03.pt": "✉️ Undangan rahasia untuk 50 orang", "dkt.wk3.c.W03.pb": "Tiba 30 menit lagi · di peluncuran", "dkt.wk3.c.W03.ot": "✉️ Undangan rahasia untuk 50 orang", "dkt.wk3.c.W03.ob": "Tiba {m} menit lagi · di peluncuran",
      "dkt.wk3.c.W04.pt": "👀 Apa yang hanya membuka 50 kursi?", "dkt.wk3.c.W04.pb": "Cek 30 menit lagi di peluncuran", "dkt.wk3.c.W04.ot": "👀 Apa yang hanya membuka 50 kursi?", "dkt.wk3.c.W04.ob": "Cek {m} menit lagi di peluncuran",
      "dkt.wk3.c.W05.pt": "🔒 Satu rahasia terbuka 30 menit lagi", "dkt.wk3.c.W05.pb": "Hanya 50 yang bisa lihat · peluncuran", "dkt.wk3.c.W05.ot": "🔒 Satu rahasia terbuka {m} menit lagi", "dkt.wk3.c.W05.ob": "Hanya 50 yang bisa lihat · peluncuran",
      "dkt.wk3.c.W06.pt": "🌙 Jam 8 malam, hanya di DK Signal", "dkt.wk3.c.W06.pb": "50 kursi buka 30 menit lagi · peluncuran", "dkt.wk3.c.W06.ot": "🌙 Jam 8 malam, hanya di DK Signal", "dkt.wk3.c.W06.ob": "50 kursi buka {m} menit lagi · peluncuran",
      "dkt.wk3.c.W07.pt": "🐰 Malam ini, tiket yang Dkki sembunyikan", "dkt.wk3.c.W07.pb": "Terbuka untuk 50 orang dalam 30 menit", "dkt.wk3.c.W07.ot": "🐰 Malam ini, tiket yang Dkki sembunyikan", "dkt.wk3.c.W07.ob": "Terbuka untuk 50 orang dalam {m} menit",
      "dkt.wk3.c.W08.pt": "💡 Tepat 20:00, tempat lampu menyala", "dkt.wk3.c.W08.pb": "Hanya 50 kursi · 30 menit lagi", "dkt.wk3.c.W08.ot": "💡 Tepat 20:00, tempat lampu menyala", "dkt.wk3.c.W08.ob": "Hanya 50 kursi · {m} menit lagi",
      "dkt.wk3.c.W09.pt": "⏱️ 30 menit menuju legenda 0 detik", "dkt.wk3.c.W09.pb": "50 kursi pertama · lewat berarti habis", "dkt.wk3.c.W09.ot": "⏱️ {m} menit menuju legenda 0 detik", "dkt.wk3.c.W09.ob": "50 kursi pertama · lewat berarti habis",
      "dkt.wk3.c.W10.pt": "🔥 Ambil sebelum apinya padam", "dkt.wk3.c.W10.pb": "Hanya 50 kursi dalam 30 menit", "dkt.wk3.c.W10.ot": "🔥 Ambil sebelum apinya padam", "dkt.wk3.c.W10.ob": "Hanya 50 kursi dalam {m} menit",
      "dkt.wk3.c.W11.pt": "🎟️ Tiket emas terbuka 30 menit lagi", "dkt.wk3.c.W11.pb": "Hanya 50 yang bisa memilikinya", "dkt.wk3.c.W11.ot": "🎟️ Tiket emas terbuka {m} menit lagi", "dkt.wk3.c.W11.ob": "Hanya 50 yang bisa memilikinya",
      "dkt.wk3.c.W12.pt": "👑 Minggu terakhir, siapa dapat mahkota?", "dkt.wk3.c.W12.pb": "50 kursi dalam 30 menit · akhir musim", "dkt.wk3.c.W12.ot": "👑 Minggu terakhir, siapa dapat mahkota?", "dkt.wk3.c.W12.ob": "50 kursi dalam {m} menit · akhir musim"
    }
  });
})(window);
