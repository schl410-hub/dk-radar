#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""v3.61.0 문구(메시지북 참여 동선 · 시즌 책장 · 홈 슬림화 · 한 줄 통합 안내)를
i18n.js 에 10개국어 같은 키로 넣습니다. (V361 블록)</v361>
"""
import json, pathlib

LANGS = ['ko', 'en', 'ja', 'zh', 'tw', 'vi', 'es', 'pt', 'th', 'id']
K = {}


def add(key, *vals):
    assert len(vals) == 10, (key, len(vals))
    K[key] = list(vals)


# ---------- 📚 시즌 책장 (SEASON SHELF) ----------
add('rc.shelfHint',
    '연도를 누르면 그 해 책이 펼쳐져요 · 지금 펼친 책 {year}',
    'Tap a year to open that book · now open: {year}',
    '年を押すとその年の本が開きます · 今開いている本 {year}',
    '点击年份即可翻开那年的书 · 当前打开的 {year}',
    '點擊年份即可翻開那年的書 · 目前打開的 {year}',
    'Chạm vào năm để mở cuốn sách năm đó · đang mở: {year}',
    'Toca un año para abrir ese libro · ahora abierto: {year}',
    'Toque em um ano para abrir aquele livro · aberto agora: {year}',
    'แตะปีเพื่อเปิดหนังสือปีนั้น · เปิดอยู่: {year}',
    'Ketuk tahun untuk membuka buku itu · sedang dibuka: {year}')
add('rc.volIdx', 'VOL. {n}', 'VOL. {n}', 'VOL. {n}', 'VOL. {n}', 'VOL. {n}',
    'VOL. {n}', 'VOL. {n}', 'VOL. {n}', 'VOL. {n}', 'VOL. {n}')
add('rc.seasonSummary', 'SEASON SUMMARY', 'SEASON SUMMARY', 'SEASON SUMMARY', 'SEASON SUMMARY', 'SEASON SUMMARY',
    'SEASON SUMMARY', 'SEASON SUMMARY', 'SEASON SUMMARY', 'SEASON SUMMARY', 'SEASON SUMMARY')
add('rc.gamesUnit', '경기', 'games', '試合', '场', '場', 'trận', 'partidas', 'partidas', 'เกม', 'game')
add('rc.champUnit', '챔피언', 'champs', 'チャンピオン', '英雄', '英雄', 'tướng', 'campeones', 'campeões', 'แชมเปียน', 'champion')
add('rc.champSub',
    '이 해에 꺼낸 카드', 'cards played this year', 'この年に使ったカード', '这一年用过的英雄', '這一年用過的英雄',
    'tướng đã dùng năm nay', 'campeones usados este año', 'campeões usados neste ano',
    'แชมเปียนที่ใช้ปีนี้', 'champion yang dipakai tahun ini')
add('rc.wrBar', '승률 {pct}', 'Win rate {pct}', '勝率 {pct}', '胜率 {pct}', '勝率 {pct}',
    'Tỉ lệ thắng {pct}', 'Winrate {pct}', 'Winrate {pct}', 'อัตราชนะ {pct}', 'Win rate {pct}')
add('rc.midLine', '50% 기준선', '50% mark', '50%ライン', '50%基准线', '50%基準線',
    'mốc 50%', 'línea 50%', 'linha 50%', 'เส้น 50%', 'garis 50%')
add('rc.nextVol', 'NEXT VOLUME', 'NEXT VOLUME', 'NEXT VOLUME', 'NEXT VOLUME', 'NEXT VOLUME',
    'NEXT VOLUME', 'NEXT VOLUME', 'NEXT VOLUME', 'NEXT VOLUME', 'NEXT VOLUME')
add('rc.nextVolTitle', '2027 Dplus Kia', '2027 Dplus Kia', '2027 Dplus Kia', '2027 Dplus Kia', '2027 Dplus Kia',
    '2027 Dplus Kia', '2027 Dplus Kia', '2027 Dplus Kia', '2027 Dplus Kia', '2027 Dplus Kia')
add('rc.nextVolNote',
    '아직 표지가 비어 있어요 · 2027 첫 경기가 이 책의 첫 장이 됩니다',
    'The cover is still blank · the first 2027 match becomes this book’s first page',
    '表紙はまだ空です · 2027最初の試合がこの本の1ページ目になります',
    '封面还空着 · 2027首场比赛会成为这本书的第一页',
    '封面還空著 · 2027首場比賽會成為這本書的第一頁',
    'Bìa còn trống · trận đầu năm 2027 sẽ là trang đầu của cuốn này',
    'La portada aún está vacía · la primera partida de 2027 será su primera página',
    'A capa ainda está vazia · a primeira partida de 2027 será a primeira página',
    'ปกยังว่างอยู่ · แมตช์แรกปี 2027 จะเป็นหน้าแรกของเล่มนี้',
    'Sampulnya masih kosong · pertandingan pertama 2027 jadi halaman pertama buku ini')
add('rc.seasonGames', 'SEASON GAMES · {from}–{to}', 'SEASON GAMES · {from}–{to}', 'SEASON GAMES · {from}–{to}',
    'SEASON GAMES · {from}–{to}', 'SEASON GAMES · {from}–{to}', 'SEASON GAMES · {from}–{to}',
    'SEASON GAMES · {from}–{to}', 'SEASON GAMES · {from}–{to}', 'SEASON GAMES · {from}–{to}',
    'SEASON GAMES · {from}–{to}')
add('rc.newBook', '신간', 'New', '新刊', '新书', '新書', 'Sách mới', 'Nuevo', 'Novo', 'เล่มใหม่', 'Baru')
add('rc.newBookAria', '{year} {team} · 신간 · {n}경기',
    '{year} {team} · new book · {n} games',
    '{year} {team} · 新刊 · {n}試合',
    '{year} {team} · 新书 · {n}场',
    '{year} {team} · 新書 · {n}場',
    '{year} {team} · sách mới · {n} trận',
    '{year} {team} · libro nuevo · {n} partidas',
    '{year} {team} · livro novo · {n} partidas',
    '{year} {team} · เล่มใหม่ · {n} เกม',
    '{year} {team} · buku baru · {n} game')

# ---------- 📖 메시지북 참여 동선 ----------
add('mk.vol', 'VOL.1', 'VOL.1', 'VOL.1', 'VOL.1', 'VOL.1', 'VOL.1', 'VOL.1', 'VOL.1', 'VOL.1', 'VOL.1')
add('mk.joinTitle',
    '메시지북 · VOL.1 참여하기', 'Message book · join Vol.1', 'メッセージブック · VOL.1 参加',
    '留言册 · VOL.1 参与', '留言冊 · VOL.1 參與', 'Sổ lời nhắn · tham gia VOL.1',
    'Libro de mensajes · participa en el Vol.1', 'Livro de mensagens · participe do Vol.1',
    'สมุดข้อความ · ร่วมเขียน VOL.1', 'Buku pesan · ikut VOL.1')
add('mk.joinSub',
    '이번 주 {n}명 참여 중', '{n} fans joined this week', '今週 {n}人が参加中',
    '本周已有 {n} 人参与', '本週已有 {n} 人參與', 'Tuần này có {n} người tham gia',
    '{n} fans esta semana', '{n} fãs nesta semana', 'สัปดาห์นี้มี {n} คนร่วม', '{n} orang ikut minggu ini')
add('mk.joinSubNone',
    '다섯 코너 · 첫 참여를 기다려요', 'Five corners · be the first', '5つのコーナー · 最初の一人に',
    '五个栏目 · 等你第一个参与', '五個欄目 · 等你第一個參與', 'Năm góc · chờ bạn là người đầu tiên',
    'Cinco rincones · sé el primero', 'Cinco cantos · seja o primeiro',
    'ห้ามุม · รอคุณเป็นคนแรก', 'Lima sudut · jadilah yang pertama')
add('mk.joinGo', '참여하기', 'Join in', '参加する', '参与', '參與', 'Tham gia', 'Participar', 'Participar', 'เข้าร่วม', 'Ikut')
add('mk.lead', '메시지북 다섯 코너', 'Message book corners', 'メッセージブック 5つのコーナー',
    '留言册五个栏目', '留言冊五個欄目', 'Năm góc sổ lời nhắn', 'Cinco rincones del libro',
    'Cinco cantos do livro', 'ห้ามุมสมุดข้อความ', 'Lima sudut buku pesan')
add('mk.leadGo', '바로 열기', 'open', 'すぐ開く', '直接打开', '直接開啟', 'mở ngay', 'abrir', 'abrir', 'เปิดเลย', 'buka')
add('mk.pollLead',
    '메시지북을 열지 않아도 한 표로 끝나요 · 매주 월요일 새 질문',
    'Vote right here, no need to open the book · a new question every Monday',
    '本を開かなくても1タップで投票 · 毎週月曜に新しい質問',
    '不用打开留言册，点一下就能投票 · 每周一更新问题',
    '不用打開留言冊，點一下就能投票 · 每週一更新問題',
    'Không cần mở sổ, một chạm là xong · câu hỏi mới mỗi thứ Hai',
    'Vota sin abrir el libro · nueva pregunta cada lunes',
    'Vote sem abrir o livro · nova pergunta toda segunda',
    'โหวตได้เลยไม่ต้องเปิดสมุด · คำถามใหม่ทุกวันจันทร์',
    'Vote di sini tanpa buka buku · pertanyaan baru tiap Senin')
add('mk.next', '다음 코너 · {name} ›', 'Next · {name} ›', '次のコーナー · {name} ›',
    '下一栏 · {name} ›', '下一欄 · {name} ›', 'Mục tiếp · {name} ›', 'Siguiente · {name} ›',
    'Próximo · {name} ›', 'คอลัมน์ถัดไป · {name} ›', 'Berikutnya · {name} ›')
add('mk.seeAll', '메시지북에서 보기', 'See it in the message book', 'メッセージブックで見る',
    '在留言册中查看', '在留言冊中查看', 'Xem trong sổ lời nhắn', 'Ver en el libro',
    'Ver no livro', 'ดูในสมุดข้อความ', 'Lihat di buku pesan')

# ---------- 🏠 홈 슬림화 · 한 줄 통합 안내 ----------
add('hc.presetSlim', '기본 5개', 'Core five', '基本5つ', '基本五项', '基本五項',
    'Năm mục cơ bản', 'Cinco básicos', 'Cinco básicos', 'ห้าอย่างหลัก', 'Lima inti')
add('hc.moreOn', '홈 편집에서 {n}개 더 켜기', 'Turn on {n} more in Edit home', 'ホーム編集であと{n}個オン',
    '在首页编辑中再开启{n}个', '在首頁編輯中再開啟{n}個', 'Bật thêm {n} mục trong Sửa trang chủ',
    'Activa {n} más en Editar inicio', 'Ative mais {n} em Editar início',
    'เปิดเพิ่ม {n} อย่างในการแก้หน้าแรก', 'Nyalakan {n} lagi di Edit beranda')
add('gd.aria', '한 줄 안내', 'Quick notices', 'ひとまとめのお知らせ', '一行提示', '一行提示',
    'Thông báo nhanh', 'Avisos rápidos', 'Avisos rápidos', 'แจ้งเตือนสั้น', 'Info singkat')
add('gd.survey', '팬 설문', 'Fan survey', 'ファンアンケート', '粉丝问卷', '粉絲問卷',
    'Khảo sát fan', 'Encuesta fan', 'Enquete dos fãs', 'แบบสอบถามแฟน', 'Survei fan')
add('gd.surveyTag', '30초', '30s', '30秒', '30秒', '30秒', '30 giây', '30s', '30s', '30 วิ', '30 dtk')
add('gd.vote', '투표', 'Vote', '投票', '投票', '投票', 'Bình chọn', 'Votar', 'Votar', 'โหวต', 'Vote')
add('gd.game', '티켓팅 연습', 'Ticketing practice', 'チケット練習', '抢票练习', '搶票練習',
    'Luyện mua vé', 'Práctica de entradas', 'Prática de ingressos', 'ฝึกจองตั๋ว', 'Latihan tiket')
add('gd.gameTag', '20초', '20s', '20秒', '20秒', '20秒', '20 giây', '20s', '20s', '20 วิ', '20 dtk')

obj = {lang: {k: v[i] for k, v in K.items()} for i, lang in enumerate(LANGS)}
js = json.dumps(obj, ensure_ascii=False, indent=2)

p = pathlib.Path(__file__).resolve().parent.parent / 'i18n.js'
s = p.read_text()
anchor = '  function setLang(code, opts) {'
assert anchor in s
block = ('  /* v3.61.0 — 📖 메시지북 참여 동선 · 📚 시즌 책장 · 🏠 홈 슬림화 · 한 줄 통합 안내 */\n'
         '  var V361 = ' + js + ';\n'
         '  Object.keys(V361).forEach(function (code) {\n'
         '    if (!DICT[code]) return;\n'
         '    Object.keys(V361[code]).forEach(function (k) { DICT[code][k] = V361[code][k]; });\n'
         '  });\n\n')
s = s.replace(anchor, block + anchor, 1)
p.write_text(s)
print('inserted', len(K), 'keys x', len(LANGS))
