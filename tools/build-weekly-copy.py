#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""주간 한정 히든 — 주차별 19:30 알림·팝업 문구(10개국어) → api/_lib/weeklycopy.js

  1주차는 수아 님이 고른 D안(푸시)·E안(팝업), 2~12주차는 호기심 자극 문구가 매주 돌아갑니다.
  푸시와 팝업이 같은 표를 쓰므로 문구가 어긋날 일이 없습니다.

  python3 tools/build-weekly-copy.py
"""
import json, os, re

# (id, {lang: (pushTitle, pushBody, popTitle, popBody)})
ROWS = [
 ("W01", {
  "ko": ("⚠️ [긴급] 20:00 잠금 해제 예정", "선착순 50명만 열 수 있어요 · 30분 뒤 확인하세요", "🎁 오늘 밤 8시, 안 들어오면 후회할지도?", "딱 50명한테만 열리는 비밀 · 30분 뒤에 봐요!"),
  "en": ("⚠️ [Urgent] Locks open at 20:00", "Only the first 50 get in · check back in 30 min", "🎁 Tonight at 8 — you might regret missing it", "A secret for just 50 people · see you in 30 min!"),
  "ja": ("⚠️ [緊急] 20:00 ロック解除予定", "先着50人だけ入れます · 30分後に確認してください", "🎁 今夜8時、入らないと後悔するかも？", "たった50人だけに開く秘密 · 30分後に会いましょう！"),
  "zh": ("⚠️ [紧急] 20:00 解锁预定", "仅前50名可进 · 30分钟后再来看", "🎁 今晚8点，不进会后悔？", "只对50人开放的秘密 · 30分钟后见！"),
  "tw": ("⚠️ [緊急] 20:00 解鎖預定", "僅前50名可進 · 30分鐘後再來看", "🎁 今晚8點，不進會後悔？", "只對50人開放的秘密 · 30分鐘後見！"),
  "vi": ("⚠️ [Gấp] 20:00 sẽ mở khoá", "Chỉ 50 người đầu vào được · quay lại sau 30 phút", "🎁 8 giờ tối nay, bỏ lỡ sẽ tiếc?", "Bí mật chỉ mở cho 50 người · gặp sau 30 phút!"),
  "es": ("⚠️ [Urgente] A las 20:00 se abre el candado", "Solo entran los primeros 50 · vuelve en 30 min", "🎁 Hoy a las 8, ¿te arrepentirás si no entras?", "Un secreto solo para 50 personas · ¡nos vemos en 30 min!"),
  "pt": ("⚠️ [Urgente] Às 20:00 o cadeado abre", "Só os 50 primeiros entram · volte em 30 min", "🎁 Hoje às 8, vai se arrepender se não entrar?", "Um segredo só para 50 pessoas · até daqui a 30 min!"),
  "th": ("⚠️ [ด่วน] 20:00 ปลดล็อก", "เฉพาะ 50 คนแรกเท่านั้น · กลับมาดูใน 30 นาที", "🎁 คืนนี้ 2 ทุ่ม ไม่เข้ามาอาจเสียใจ?", "ความลับที่เปิดให้แค่ 50 คน · เจอกันใน 30 นาที!"),
  "id": ("⚠️ [Penting] 20:00 kunci dibuka", "Hanya 50 orang pertama · cek lagi 30 menit lagi", "🎁 Malam ini jam 8, menyesal kalau tidak masuk?", "Rahasia untuk 50 orang saja · sampai jumpa 30 menit lagi!"),
 }),
 ("W02", {
  "ko": ("🤫 오늘 밤 8시, ???가 열려요", "30분 뒤, 50자리만 조용히 열려요", "🤫 오늘 밤 8시, ???가 열려요", "30분 뒤 50자리만 조용히 열려요"),
  "en": ("🤫 Tonight at 8, ??? opens", "In 30 min, quietly, only 50 seats", "🤫 Tonight at 8, ??? opens", "In 30 min, quietly, only 50 seats"),
  "ja": ("🤫 今夜8時、???が開きます", "30分後、50席だけひっそり開きます", "🤫 今夜8時、???が開きます", "30分後、50席だけひっそり開きます"),
  "zh": ("🤫 今晚8点，???要开了", "30分钟后，只悄悄开50席", "🤫 今晚8点，???要开了", "30分钟后，只悄悄开50席"),
  "tw": ("🤫 今晚8點，???要開了", "30分鐘後，只悄悄開50席", "🤫 今晚8點，???要開了", "30分鐘後，只悄悄開50席"),
  "vi": ("🤫 8 giờ tối nay, ??? sẽ mở", "Sau 30 phút, chỉ 50 suất lặng lẽ mở", "🤫 8 giờ tối nay, ??? sẽ mở", "Sau 30 phút, chỉ 50 suất lặng lẽ mở"),
  "es": ("🤫 Hoy a las 8, se abre ???", "En 30 min, en silencio, solo 50 plazas", "🤫 Hoy a las 8, se abre ???", "En 30 min, en silencio, solo 50 plazas"),
  "pt": ("🤫 Hoje às 8, ??? abre", "Em 30 min, em silêncio, só 50 vagas", "🤫 Hoje às 8, ??? abre", "Em 30 min, em silêncio, só 50 vagas"),
  "th": ("🤫 คืนนี้ 2 ทุ่ม ??? จะเปิด", "อีก 30 นาที เปิดเงียบ ๆ แค่ 50 ที่นั่ง", "🤫 คืนนี้ 2 ทุ่ม ??? จะเปิด", "อีก 30 นาที เปิดเงียบ ๆ แค่ 50 ที่นั่ง"),
  "id": ("🤫 Malam ini jam 8, ??? terbuka", "30 menit lagi, diam-diam, hanya 50 kursi", "🤫 Malam ini jam 8, ??? terbuka", "30 menit lagi, diam-diam, hanya 50 kursi"),
 }),
 ("W03", {
  "ko": ("✉️ 50명에게만 오는 비밀 초대장", "30분 뒤 도착해요 · 굿즈 오픈런에서", "✉️ 50명에게만 오는 비밀 초대장", "30분 뒤 도착해요 · 굿즈 오픈런에서"),
  "en": ("✉️ A secret invite for just 50", "Arrives in 30 min · at the goods drop", "✉️ A secret invite for just 50", "Arrives in 30 min · at the goods drop"),
  "ja": ("✉️ 50人だけに届く秘密の招待状", "30分後に届きます · グッズ開店ダッシュで", "✉️ 50人だけに届く秘密の招待状", "30分後に届きます · グッズ開店ダッシュで"),
  "zh": ("✉️ 只寄给50人的秘密邀请函", "30分钟后送达 · 在周边抢购", "✉️ 只寄给50人的秘密邀请函", "30分钟后送达 · 在周边抢购"),
  "tw": ("✉️ 只寄給50人的秘密邀請函", "30分鐘後送達 · 在周邊搶購", "✉️ 只寄給50人的秘密邀請函", "30分鐘後送達 · 在周邊搶購"),
  "vi": ("✉️ Thiệp mời bí mật chỉ gửi 50 người", "Đến sau 30 phút · tại đợt săn hàng", "✉️ Thiệp mời bí mật chỉ gửi 50 người", "Đến sau 30 phút · tại đợt săn hàng"),
  "es": ("✉️ Una invitación secreta para 50", "Llega en 30 min · en el lanzamiento", "✉️ Una invitación secreta para 50", "Llega en 30 min · en el lanzamiento"),
  "pt": ("✉️ Um convite secreto para 50", "Chega em 30 min · no lançamento", "✉️ Um convite secreto para 50", "Chega em 30 min · no lançamento"),
  "th": ("✉️ บัตรเชิญลับสำหรับ 50 คน", "ถึงในอีก 30 นาที · ที่งานเปิดขาย", "✉️ บัตรเชิญลับสำหรับ 50 คน", "ถึงในอีก 30 นาที · ที่งานเปิดขาย"),
  "id": ("✉️ Undangan rahasia untuk 50 orang", "Tiba 30 menit lagi · di peluncuran", "✉️ Undangan rahasia untuk 50 orang", "Tiba 30 menit lagi · di peluncuran"),
 }),
 ("W04", {
  "ko": ("👀 딱 50자리만 열리는 건 뭘까요?", "30분 뒤, 굿즈 오픈런에서 확인", "👀 딱 50자리만 열리는 건 뭘까요?", "30분 뒤, 굿즈 오픈런에서 확인"),
  "en": ("👀 What opens just 50 seats?", "Find out in 30 min at the goods drop", "👀 What opens just 50 seats?", "Find out in 30 min at the goods drop"),
  "ja": ("👀 たった50席だけ開くものは？", "30分後、グッズ開店ダッシュで確認", "👀 たった50席だけ開くものは？", "30分後、グッズ開店ダッシュで確認"),
  "zh": ("👀 只开50席的到底是什么？", "30分钟后在周边抢购确认", "👀 只开50席的到底是什么？", "30分钟后在周边抢购确认"),
  "tw": ("👀 只開50席的到底是什麼？", "30分鐘後在周邊搶購確認", "👀 只開50席的到底是什麼？", "30分鐘後在周邊搶購確認"),
  "vi": ("👀 Điều gì chỉ mở 50 suất?", "Xem sau 30 phút tại đợt săn hàng", "👀 Điều gì chỉ mở 50 suất?", "Xem sau 30 phút tại đợt săn hàng"),
  "es": ("👀 ¿Qué abre solo 50 plazas?", "Descúbrelo en 30 min en el lanzamiento", "👀 ¿Qué abre solo 50 plazas?", "Descúbrelo en 30 min en el lanzamiento"),
  "pt": ("👀 O que abre só 50 vagas?", "Descubra em 30 min no lançamento", "👀 O que abre só 50 vagas?", "Descubra em 30 min no lançamento"),
  "th": ("👀 อะไรที่เปิดแค่ 50 ที่นั่ง?", "รู้ในอีก 30 นาทีที่งานเปิดขาย", "👀 อะไรที่เปิดแค่ 50 ที่นั่ง?", "รู้ในอีก 30 นาทีที่งานเปิดขาย"),
  "id": ("👀 Apa yang hanya membuka 50 kursi?", "Cek 30 menit lagi di peluncuran", "👀 Apa yang hanya membuka 50 kursi?", "Cek 30 menit lagi di peluncuran"),
 }),
 ("W05", {
  "ko": ("🔒 30분 뒤, 비밀 하나가 풀려요", "50명만 볼 수 있어요 · 굿즈 오픈런", "🔒 30분 뒤, 비밀 하나가 풀려요", "50명만 볼 수 있어요 · 굿즈 오픈런"),
  "en": ("🔒 One secret unlocks in 30 min", "Only 50 can see it · goods drop", "🔒 One secret unlocks in 30 min", "Only 50 can see it · goods drop"),
  "ja": ("🔒 30分後、秘密がひとつ解けます", "見られるのは50人だけ · グッズ開店ダッシュ", "🔒 30分後、秘密がひとつ解けます", "見られるのは50人だけ · グッズ開店ダッシュ"),
  "zh": ("🔒 30分钟后，一个秘密要解开", "只有50人能看见 · 周边抢购", "🔒 30分钟后，一个秘密要解开", "只有50人能看见 · 周边抢购"),
  "tw": ("🔒 30分鐘後，一個秘密要解開", "只有50人能看見 · 周邊搶購", "🔒 30分鐘後，一個秘密要解開", "只有50人能看見 · 周邊搶購"),
  "vi": ("🔒 30 phút nữa, một bí mật mở ra", "Chỉ 50 người thấy · đợt săn hàng", "🔒 30 phút nữa, một bí mật mở ra", "Chỉ 50 người thấy · đợt săn hàng"),
  "es": ("🔒 Un secreto se abre en 30 min", "Solo 50 pueden verlo · lanzamiento", "🔒 Un secreto se abre en 30 min", "Solo 50 pueden verlo · lanzamiento"),
  "pt": ("🔒 Um segredo abre em 30 min", "Só 50 podem ver · lançamento", "🔒 Um segredo abre em 30 min", "Só 50 podem ver · lançamento"),
  "th": ("🔒 อีก 30 นาที ความลับหนึ่งจะคลาย", "เห็นได้แค่ 50 คน · งานเปิดขาย", "🔒 อีก 30 นาที ความลับหนึ่งจะคลาย", "เห็นได้แค่ 50 คน · งานเปิดขาย"),
  "id": ("🔒 Satu rahasia terbuka 30 menit lagi", "Hanya 50 yang bisa lihat · peluncuran", "🔒 Satu rahasia terbuka 30 menit lagi", "Hanya 50 yang bisa lihat · peluncuran"),
 }),
 ("W06", {
  "ko": ("🌙 밤 8시, 딮기 시그널에만 있는 것", "30분 뒤 50자리 오픈 · 굿즈 오픈런", "🌙 밤 8시, 딮기 시그널에만 있는 것", "30분 뒤 50자리 오픈 · 굿즈 오픈런"),
  "en": ("🌙 At 8 PM, only on DK Signal", "50 seats open in 30 min · goods drop", "🌙 At 8 PM, only on DK Signal", "50 seats open in 30 min · goods drop"),
  "ja": ("🌙 夜8時、DKシグナルだけのもの", "30分後50席オープン · グッズ開店ダッシュ", "🌙 夜8時、DKシグナルだけのもの", "30分後50席オープン · グッズ開店ダッシュ"),
  "zh": ("🌙 晚上8点，只有DK Signal有", "30分钟后开50席 · 周边抢购", "🌙 晚上8点，只有DK Signal有", "30分钟后开50席 · 周边抢购"),
  "tw": ("🌙 晚上8點，只有DK Signal有", "30分鐘後開50席 · 周邊搶購", "🌙 晚上8點，只有DK Signal有", "30分鐘後開50席 · 周邊搶購"),
  "vi": ("🌙 8 giờ tối, chỉ có ở DK Signal", "50 suất mở sau 30 phút · đợt săn hàng", "🌙 8 giờ tối, chỉ có ở DK Signal", "50 suất mở sau 30 phút · đợt săn hàng"),
  "es": ("🌙 A las 8, solo en DK Signal", "50 plazas en 30 min · lanzamiento", "🌙 A las 8, solo en DK Signal", "50 plazas en 30 min · lanzamiento"),
  "pt": ("🌙 Às 8, só no DK Signal", "50 vagas em 30 min · lançamento", "🌙 Às 8, só no DK Signal", "50 vagas em 30 min · lançamento"),
  "th": ("🌙 2 ทุ่ม มีแค่ใน DK Signal", "อีก 30 นาทีเปิด 50 ที่นั่ง · งานเปิดขาย", "🌙 2 ทุ่ม มีแค่ใน DK Signal", "อีก 30 นาทีเปิด 50 ที่นั่ง · งานเปิดขาย"),
  "id": ("🌙 Jam 8 malam, hanya di DK Signal", "50 kursi buka 30 menit lagi · peluncuran", "🌙 Jam 8 malam, hanya di DK Signal", "50 kursi buka 30 menit lagi · peluncuran"),
 }),
 ("W07", {
  "ko": ("🐰 오늘 밤, 딮끼가 숨긴 티켓", "30분 뒤 50명에게만 열려요", "🐰 오늘 밤, 딮끼가 숨긴 티켓", "30분 뒤 50명에게만 열려요"),
  "en": ("🐰 Tonight, the ticket Dkki hid", "Opens to just 50 in 30 min", "🐰 Tonight, the ticket Dkki hid", "Opens to just 50 in 30 min"),
  "ja": ("🐰 今夜、ディッキが隠したチケット", "30分後、50人だけに開きます", "🐰 今夜、ディッキが隠したチケット", "30分後、50人だけに開きます"),
  "zh": ("🐰 今晚，迪吉藏起来的门票", "30分钟后只对50人开放", "🐰 今晚，迪吉藏起来的门票", "30分钟后只对50人开放"),
  "tw": ("🐰 今晚，迪吉藏起來的門票", "30分鐘後只對50人開放", "🐰 今晚，迪吉藏起來的門票", "30分鐘後只對50人開放"),
  "vi": ("🐰 Tối nay, tấm vé Dkki giấu", "Mở cho 50 người sau 30 phút", "🐰 Tối nay, tấm vé Dkki giấu", "Mở cho 50 người sau 30 phút"),
  "es": ("🐰 Esta noche, el ticket que Dkki escondió", "Se abre a solo 50 en 30 min", "🐰 Esta noche, el ticket que Dkki escondió", "Se abre a solo 50 en 30 min"),
  "pt": ("🐰 Hoje à noite, o ingresso que o Dkki escondeu", "Abre para só 50 em 30 min", "🐰 Hoje à noite, o ingresso que o Dkki escondeu", "Abre para só 50 em 30 min"),
  "th": ("🐰 คืนนี้ ตั๋วที่ดึกกี้ซ่อนไว้", "เปิดให้แค่ 50 คนใน 30 นาที", "🐰 คืนนี้ ตั๋วที่ดึกกี้ซ่อนไว้", "เปิดให้แค่ 50 คนใน 30 นาที"),
  "id": ("🐰 Malam ini, tiket yang Dkki sembunyikan", "Terbuka untuk 50 orang dalam 30 menit", "🐰 Malam ini, tiket yang Dkki sembunyikan", "Terbuka untuk 50 orang dalam 30 menit"),
 }),
 ("W08", {
  "ko": ("💡 20:00 정각, 불이 켜지는 자리", "50자리만 열려요 · 30분 뒤", "💡 20:00 정각, 불이 켜지는 자리", "50자리만 열려요 · 30분 뒤"),
  "en": ("💡 At 20:00 sharp, the lights turn on", "Only 50 seats · in 30 min", "💡 At 20:00 sharp, the lights turn on", "Only 50 seats · in 30 min"),
  "ja": ("💡 20:00ちょうど、灯りがつく場所", "50席だけ · 30分後", "💡 20:00ちょうど、灯りがつく場所", "50席だけ · 30分後"),
  "zh": ("💡 20:00整，灯亮起的位置", "只开50席 · 30分钟后", "💡 20:00整，燈亮起的位置", "只開50席 · 30分鐘後"),
  "tw": ("💡 20:00整，燈亮起的位置", "只開50席 · 30分鐘後", "💡 20:00整，燈亮起的位置", "只開50席 · 30分鐘後"),
  "vi": ("💡 Đúng 20:00, nơi đèn bật sáng", "Chỉ 50 suất · sau 30 phút", "💡 Đúng 20:00, nơi đèn bật sáng", "Chỉ 50 suất · sau 30 phút"),
  "es": ("💡 A las 20:00 en punto, se enciende la luz", "Solo 50 plazas · en 30 min", "💡 A las 20:00 en punto, se enciende la luz", "Solo 50 plazas · en 30 min"),
  "pt": ("💡 Às 20:00 em ponto, a luz acende", "Só 50 vagas · em 30 min", "💡 Às 20:00 em ponto, a luz acende", "Só 50 vagas · em 30 min"),
  "th": ("💡 20:00 ตรง จุดที่ไฟสว่างขึ้น", "แค่ 50 ที่นั่ง · อีก 30 นาที", "💡 20:00 ตรง จุดที่ไฟสว่างขึ้น", "แค่ 50 ที่นั่ง · อีก 30 นาที"),
  "id": ("💡 Tepat 20:00, tempat lampu menyala", "Hanya 50 kursi · 30 menit lagi", "💡 Tepat 20:00, tempat lampu menyala", "Hanya 50 kursi · 30 menit lagi"),
 }),
 ("W09", {
  "ko": ("⏱️ 0초대의 전설이 될 30분", "50자리 선착순 · 놓치면 없어요", "⏱️ 0초대의 전설이 될 30분", "50자리 선착순 · 놓치면 없어요"),
  "en": ("⏱️ 30 minutes from a 0-second legend", "First 50 seats · miss it and it's gone", "⏱️ 30 minutes from a 0-second legend", "First 50 seats · miss it and it's gone"),
  "ja": ("⏱️ 0秒台の伝説になる30分", "50席先着 · 逃したら終わり", "⏱️ 0秒台の伝説になる30分", "50席先着 · 逃したら終わり"),
  "zh": ("⏱️ 成为0秒传说的30分钟", "50席先到先得 · 错过就没有", "⏱️ 成為0秒傳說的30分鐘", "50席先到先得 · 錯過就沒有"),
  "tw": ("⏱️ 成為0秒傳說的30分鐘", "50席先到先得 · 錯過就沒有", "⏱️ 成為0秒傳說的30分鐘", "50席先到先得 · 錯過就沒有"),
  "vi": ("⏱️ 30 phút để thành huyền thoại 0 giây", "50 suất đầu · bỏ lỡ là hết", "⏱️ 30 phút để thành huyền thoại 0 giây", "50 suất đầu · bỏ lỡ là hết"),
  "es": ("⏱️ 30 minutos para un récord de 0 s", "Primeras 50 plazas · si lo pierdes, se fue", "⏱️ 30 minutos para un récord de 0 s", "Primeras 50 plazas · si lo pierdes, se fue"),
  "pt": ("⏱️ 30 minutos para um recorde de 0 s", "50 primeiras vagas · se perder, acabou", "⏱️ 30 minutos para um recorde de 0 s", "50 primeiras vagas · se perder, acabou"),
  "th": ("⏱️ 30 นาทีสู่ตำนาน 0 วินาที", "50 ที่นั่งแรก · พลาดแล้วหมด", "⏱️ 30 นาทีสู่ตำนาน 0 วินาที", "50 ที่นั่งแรก · พลาดแล้วหมด"),
  "id": ("⏱️ 30 menit menuju legenda 0 detik", "50 kursi pertama · lewat berarti habis", "⏱️ 30 menit menuju legenda 0 detik", "50 kursi pertama · lewat berarti habis"),
 }),
 ("W10", {
  "ko": ("🔥 꺼지기 전에 잡아야 해요", "30분 뒤 50자리만 오픈", "🔥 꺼지기 전에 잡아야 해요", "30분 뒤 50자리만 오픈"),
  "en": ("🔥 Grab it before the flame goes out", "Only 50 seats in 30 min", "🔥 Grab it before the flame goes out", "Only 50 seats in 30 min"),
  "ja": ("🔥 消える前に掴まないと", "30分後、50席だけオープン", "🔥 消える前に掴まないと", "30分後、50席だけオープン"),
  "zh": ("🔥 熄灭前要抓住", "30分钟后只开50席", "🔥 熄滅前要抓住", "30分鐘後只開50席"),
  "tw": ("🔥 熄滅前要抓住", "30分鐘後只開50席", "🔥 熄滅前要抓住", "30分鐘後只開50席"),
  "vi": ("🔥 Phải giữ trước khi lửa tắt", "Chỉ 50 suất sau 30 phút", "🔥 Phải giữ trước khi lửa tắt", "Chỉ 50 suất sau 30 phút"),
  "es": ("🔥 Tómalo antes de que se apague", "Solo 50 plazas en 30 min", "🔥 Tómalo antes de que se apague", "Solo 50 plazas en 30 min"),
  "pt": ("🔥 Pegue antes que apague", "Só 50 vagas em 30 min", "🔥 Pegue antes que apague", "Só 50 vagas em 30 min"),
  "th": ("🔥 ต้องคว้าไว้ก่อนไฟดับ", "อีก 30 นาทีเปิดแค่ 50 ที่นั่ง", "🔥 ต้องคว้าไว้ก่อนไฟดับ", "อีก 30 นาทีเปิดแค่ 50 ที่นั่ง"),
  "id": ("🔥 Ambil sebelum apinya padam", "Hanya 50 kursi dalam 30 menit", "🔥 Ambil sebelum apinya padam", "Hanya 50 kursi dalam 30 menit"),
 }),
 ("W11", {
  "ko": ("🎟️ 황금 티켓이 30분 뒤 열려요", "50명만 손에 넣을 수 있어요", "🎟️ 황금 티켓이 30분 뒤 열려요", "50명만 손에 넣을 수 있어요"),
  "en": ("🎟️ The golden ticket opens in 30 min", "Only 50 can hold it", "🎟️ The golden ticket opens in 30 min", "Only 50 can hold it"),
  "ja": ("🎟️ 黄金チケットが30分後に開きます", "手にできるのは50人だけ", "🎟️ 黄金チケットが30分後に開きます", "手にできるのは50人だけ"),
  "zh": ("🎟️ 黄金门票30分钟后开启", "只有50人能拿到", "🎟️ 黃金門票30分鐘後開啟", "只有50人能拿到"),
  "tw": ("🎟️ 黃金門票30分鐘後開啟", "只有50人能拿到", "🎟️ 黃金門票30分鐘後開啟", "只有50人能拿到"),
  "vi": ("🎟️ Vé vàng mở sau 30 phút", "Chỉ 50 người giữ được", "🎟️ Vé vàng mở sau 30 phút", "Chỉ 50 người giữ được"),
  "es": ("🎟️ El ticket dorado abre en 30 min", "Solo 50 pueden tenerlo", "🎟️ El ticket dorado abre en 30 min", "Solo 50 pueden tenerlo"),
  "pt": ("🎟️ O ingresso dourado abre em 30 min", "Só 50 podem ter", "🎟️ O ingresso dourado abre em 30 min", "Só 50 podem ter"),
  "th": ("🎟️ ตั๋วทองเปิดใน 30 นาที", "มีได้แค่ 50 คน", "🎟️ ตั๋วทองเปิดใน 30 นาที", "มีได้แค่ 50 คน"),
  "id": ("🎟️ Tiket emas terbuka 30 menit lagi", "Hanya 50 yang bisa memilikinya", "🎟️ Tiket emas terbuka 30 menit lagi", "Hanya 50 yang bisa memilikinya"),
 }),
 ("W12", {
  "ko": ("👑 마지막 주, 왕관은 누구에게", "30분 뒤 50자리 오픈 · 시즌 마지막", "👑 마지막 주, 왕관은 누구에게", "30분 뒤 50자리 오픈 · 시즌 마지막"),
  "en": ("👑 Final week — who takes the crown?", "50 seats in 30 min · last of the season", "👑 Final week — who takes the crown?", "50 seats in 30 min · last of the season"),
  "ja": ("👑 最終週、王冠は誰に", "30分後50席オープン · シーズン最後", "👑 最終週、王冠は誰に", "30分後50席オープン · シーズン最後"),
  "zh": ("👑 最后一周，王冠归谁", "30分钟后开50席 · 赛季最后", "👑 最後一週，王冠歸誰", "30分鐘後開50席 · 賽季最後"),
  "tw": ("👑 最後一週，王冠歸誰", "30分鐘後開50席 · 賽季最後", "👑 最後一週，王冠歸誰", "30分鐘後開50席 · 賽季最後"),
  "vi": ("👑 Tuần cuối, vương miện thuộc về ai", "50 suất sau 30 phút · cuối mùa", "👑 Tuần cuối, vương miện thuộc về ai", "50 suất sau 30 phút · cuối mùa"),
  "es": ("👑 Última semana, ¿quién se lleva la corona?", "50 plazas en 30 min · fin de temporada", "👑 Última semana, ¿quién se lleva la corona?", "50 plazas en 30 min · fin de temporada"),
  "pt": ("👑 Última semana, quem leva a coroa?", "50 vagas em 30 min · fim da temporada", "👑 Última semana, quem leva a coroa?", "50 vagas em 30 min · fim da temporada"),
  "th": ("👑 สัปดาห์สุดท้าย มงกุฎเป็นของใคร", "อีก 30 นาทีเปิด 50 ที่นั่ง · ปิดซีซัน", "👑 สัปดาห์สุดท้าย มงกุฎเป็นของใคร", "อีก 30 นาทีเปิด 50 ที่นั่ง · ปิดซีซัน"),
  "id": ("👑 Minggu terakhir, siapa dapat mahkota?", "50 kursi dalam 30 menit · akhir musim", "👑 Minggu terakhir, siapa dapat mahkota?", "50 kursi dalam 30 menit · akhir musim"),
 }),
]
LANGS = ["ko","en","ja","zh","tw","vi","es","pt","th","id"]

# v3.67.3 — 팝업 문구의 '30분' 은 19:30 푸시 시각에만 맞는 값이라
#  앱에서는 실제 남은 시간({m})으로 채웁니다. 푸시 문구는 19:30 정각 기준 그대로.
#  (zh 행에는 간체·번체가 섞여 있어 '分' 뒤 글자를 둘 다 받습니다.)
MIN_WORD = {
    "ko": "분", "en": "min", "ja": "分", "zh": "分", "tw": "分",
    "vi": "phút", "es": "min", "pt": "min", "th": "นาที", "id": "menit",
}


def dyn(text, lang):
    """'30분' 류의 고정 시간을 '{m}분' 으로 — 앱이 남은 시간으로 채우게."""
    pat = re.compile(r"(?<!\d)30(\s?)(" + MIN_WORD[lang] + r")")
    return pat.sub(lambda m: "{m}" + m.group(1) + m.group(2), text)


def row_of(wid, lang):
    """(푸시제목, 푸시본문, 팝업제목, 팝업본문) — 1주차 통일 · 팝업 문구는 {m} 로."""
    bag = dict(ROWS)[wid][lang]
    pt, pb, ot, ob = bag
    if wid == "W01":
        ot, ob = pt, pb
    return pt, pb, dyn(ot, lang), dyn(ob, lang)


def main():
    root = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
    out = []
    out.append("/* v3.64.0 — 주간 한정 히든 주차별 19:30 알림·팝업 문구 (10개국어)")
    out.append(" *  tools/build-weekly-copy.py 가 만듭니다. 표를 고친 뒤 다시 생성하세요.")
    out.append(" *  1주차 = 수아 님 확정 D안(푸시)·E안(팝업), 2~12주차 = 매주 다른 호기심 자극 문구.")
    out.append(" *  v3.67.3 — 팝업 문구(popTitle·popBody)의 {m} 은 앱이 실제 남은 분으로 채웁니다(푸시 문구는 19:30 기준 그대로). */")
    out.append("const COPY = {")
    for wid, bag in ROWS:
        out.append("  " + json.dumps(wid) + ": {")
        for lang in LANGS:
            # 1주차는 푸시·팝업 모두 D안으로 통일 (2026-12-13 수아 님 정정)
            pt, pb, ot, ob = row_of(wid, lang)
            out.append("    %s: { pt: %s, pb: %s, ot: %s, ob: %s }," % (
                lang, json.dumps(pt, ensure_ascii=False), json.dumps(pb, ensure_ascii=False),
                json.dumps(ot, ensure_ascii=False), json.dumps(ob, ensure_ascii=False)))
        out.append("  },")
    out.append("};")
    out.append("const IDS = Object.keys(COPY);")
    out.append("function get(week, lang) {")
    out.append("  const id = String(week || 'W01').toUpperCase();")
    out.append("  const bag = COPY[id] || COPY.W01;")
    out.append("  const l = String(lang || 'ko');")
    out.append("  const row = bag[l] || bag.en || bag.ko;")
    out.append("  return { pushTitle: row.pt, pushBody: row.pb, popTitle: row.ot, popBody: row.ob, week: id, lang: bag[l] ? l : 'en' };")
    out.append("}")
    out.append("function weekAt(idx) { return IDS[idx] || 'W01'; }")
    out.append("module.exports = { get, weekAt, COPY, IDS };")
    path = os.path.join(root, 'api', '_lib', 'weeklycopy.js')
    with open(path, 'w', encoding='utf-8') as f:
        f.write('\n'.join(out) + '\n')
    print('wrote', path, '×', len(ROWS), 'weeks ×', len(LANGS), 'langs')

    # 앱(팝업)용 — 같은 표를 i18n 키로도 내보냅니다.
    jl = ['/* v3.64.0 — 주간 한정 히든 19:30 팝업 문구(주차별 · 10개국어)',
          ' *  tools/build-weekly-copy.py 가 만듭니다. api/_lib/weeklycopy.js 와 같은 표입니다. */',
          '(function (global) {', "  'use strict';",
          '  if (!global.I18N || !global.I18N.add) return;',
          '  global.I18N.add({']
    for li, lang in enumerate(LANGS):
        jl.append('    %s: {' % lang)
        rows = []
        for wid, bag in ROWS:
            pt, pb, ot, ob = row_of(wid, lang)
            rows.append('      %s: %s, %s: %s, %s: %s, %s: %s' % (
                json.dumps('dkt.wk3.c.' + wid + '.pt', ensure_ascii=False), json.dumps(pt, ensure_ascii=False),
                json.dumps('dkt.wk3.c.' + wid + '.pb', ensure_ascii=False), json.dumps(pb, ensure_ascii=False),
                json.dumps('dkt.wk3.c.' + wid + '.ot', ensure_ascii=False), json.dumps(ot, ensure_ascii=False),
                json.dumps('dkt.wk3.c.' + wid + '.ob', ensure_ascii=False), json.dumps(ob, ensure_ascii=False)))
        jl.append(',\n'.join(rows))
        jl.append('    }' + (',' if li < len(LANGS) - 1 else ''))
    jl.append('  });')
    jl.append('})(window);')
    jpath = os.path.join(root, 'v362', 'i18n-weekly-copy.js')
    with open(jpath, 'w', encoding='utf-8') as f:
        f.write('\n'.join(jl) + '\n')
    print('wrote', jpath)
    for wid, bag in ROWS:
        assert set(bag.keys()) == set(LANGS), wid
        for lang in LANGS:
            assert len(bag[lang]) == 4 and all(bag[lang]), (wid, lang)
            pt, pb, ot, ob = row_of(wid, lang)
            assert '{m}' in (ot + ob), ('팝업 문구에 {m} 없음', wid, lang)
            assert '{m}' not in (pt + pb), ('푸시 문구에 {m} 이 들어감', wid, lang)

if __name__ == '__main__':
    main()
