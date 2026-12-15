#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""v3.67.7 — 업데이트 팝업 10개국어 문구 교체(챗GPT·클로드·제미나이 교차검증 반영) · up.fan 에 X DM @schl0203"""
import pathlib
import sys

ROOT = pathlib.Path("/workspace/work/dk-radar")
P = ROOT / "i18n.js"
src = P.read_text(encoding="utf-8")

# (old, new) — old 문자열은 파일 안에서 정확히 1번만 나와야 합니다.
PAIRS = [
    # ko
    ("'up.fan': '칭호 뱃지 디자인에 금손 팬분들의 도움을 기다리고 있어요!'",
     "'up.fan': '칭호 뱃지 디자인에 금손 팬분들의 도움을 기다리고 있어요! → X @schl0203 DM'"),
    # en
    ("'up.i1s': 'Uploading from the latest match — Records · Videos › Replays'",
     "'up.i1s': 'Uploading from the latest match — watch in Records · Videos'"),
    ("'up.i2t': 'Fan free board is open'",
     "'up.i2t': 'Fan Free Board is open'"),
    ("'up.i2s': 'Cheer › Free Board, auto-translated into 10 languages'",
     "'up.i2s': 'Talk in Fan Cheer › Free Board, auto-translated into 10 languages'"),
    ("'up.i3t': 'Goods · ticketing rankings split'",
     "'up.i3t': 'Goods drop · ticketing rankings split'"),
    ("'up.i3s': 'Roomier practice screen & the item and option you got'",
     "'up.i3s': 'Roomier practice screen; rankings show the item & option you got'"),
    ("'up.fan': 'Talented fans, we need your help with the title badge designs!'",
     "'up.fan': 'Talented fans, help us design the title badges! → X @schl0203 DM'"),
    # ja
    ("'up.i3t': 'グッズオープンラン · チケットランキングを分離'",
     "'up.i3t': 'グッズダッシュ · チケットランキングを分離'"),
    ("'up.i3s': '快適な練習画面 & グッズランキングには確保できた商品・オプションを表示'",
     "'up.i3s': '練習画面が広く、ランキングに獲得商品・オプションを表示'"),
    ("'up.i4t': '週間限定シークレットチケット（月 20:00）'",
     "'up.i4t': '毎週限定シークレットチケット（月 20:00）'"),
    ("'up.fan': '称号バッジのデザインは、センスのいいファンの皆さんの力を待っています！'",
     "'up.fan': '称号バッジのデザインを手伝ってくれるファン募集中！→ X @schl0203 DM'"),
    ("'solo.watchReplay': 'ソロQ フルマッチ動画を見る'",
     "'solo.watchReplay': 'ソロQのフルゲームを見る'"),
    # zh
    ("'up.i1s': '从最新比赛开始陆续上传！在战绩·视频标签即可观看'",
     "'up.i1s': '从最新比赛开始陆续上传！在战绩·视频页即可观看'"),
    ("'up.i2t': '粉丝自由论坛上线'", "'up.i2t': '粉丝自由留言板上线'"),
    ("'up.i2s': '在粉丝应援 › 自由论坛用10种语言翻译一起聊天吧'",
     "'up.i2s': '在粉丝应援 › 自由留言板，支持10种语言翻译，一起聊吧'"),
    ("'up.i3s': '更清爽的练习画面 & 周边排行榜显示抢到的商品·选项'",
     "'up.i3s': '更宽敞的练习画面 & 周边排行榜显示抢到的商品·选项'"),
    ("'up.fan': '称号徽章的设计正在等待巧手粉丝们的帮助！'",
     "'up.fan': '称号徽章设计，等你来帮忙！→ X @schl0203 DM'"),
    ("'solo.watchReplay': '观看单双排全场录像'", "'solo.watchReplay': '观看单排全场回放'"),
    # tw
    ("'up.i2t': '粉絲自由討論區上線'", "'up.i2t': '粉絲自由留言板上線'"),
    ("'up.i2s': '在粉絲應援 › 自由討論區用10種語言翻譯一起聊天吧'",
     "'up.i2s': '在粉絲應援 › 自由留言板，支援10種語言翻譯，一起聊吧'"),
    ("'up.i3t': '周邊開賣 · 搶票排行榜分開'", "'up.i3t': '周邊搶購 · 搶票排行榜分開'"),
    ("'up.i3s': '更清爽的練習畫面 & 周邊排行榜顯示搶到的商品·選項'",
     "'up.i3s': '更寬敞的練習畫面 & 周邊排行榜顯示搶到的商品·選項'"),
    ("'up.fan': '稱號徽章的設計正在等待巧手粉絲們的幫助！'",
     "'up.fan': '稱號徽章設計，等你來幫忙！→ X @schl0203 DM'"),
    ("'solo.watchReplay': '觀看單雙排全場影片'", "'solo.watchReplay': '觀看單排全場回放'"),
    # vi
    ("'up.i1s': 'Đang tải từ trận mới nhất — Thành tích · Video'",
     "'up.i1s': 'Đang đăng dần từ trận mới nhất — xem ở tab Thành tích · Video'"),
    ("'up.i2t': 'Bảng tin tự do cho fan đã mở'", "'up.i2t': 'Bảng tự do cho fan đã mở'"),
    ("'up.i2s': 'Fan cổ vũ › Bảng tin tự do, dịch 10 ngôn ngữ'",
     "'up.i2s': 'Cổ vũ › Bảng tự do, cùng trò chuyện với bản dịch 10 ngôn ngữ'"),
    ("'up.i3t': 'Tách xếp hạng Goods · mua vé'", "'up.i3t': 'Tách xếp hạng săn hàng · săn vé'"),
    ("'up.i3s': 'Luyện tập thoáng hơn & hiện món, lựa chọn đã giành'",
     "'up.i3s': 'Màn luyện tập rộng hơn & BXH hiện món, lựa chọn đã giành được'"),
    ("'up.i4t': 'Vé bí mật tuần (Thứ 2 20:00)'", "'up.i4t': 'Vé bí mật hằng tuần (Thứ 2 20:00)'"),
    ("'up.fan': 'Đang chờ các fan khéo tay giúp thiết kế huy hiệu danh hiệu!'",
     "'up.fan': 'Cần fan khéo tay giúp thiết kế huy hiệu danh hiệu! → X @schl0203 DM'"),
    # es
    ("'up.i1s': 'Subiendo desde la más reciente — Registros · Vídeo'",
     "'up.i1s': 'Subiendo desde la partida más reciente — míralo en Récords · Vídeos'"),
    ("'up.i2t': 'Tablón libre de fans abierto'", "'up.i2t': 'Tablón libre de fans ya abierto'"),
    ("'up.i2s': 'Fan cheer › Tablón libre, traducido a 10 idiomas'",
     "'up.i2s': 'Ánimo fan › Tablón libre, con traducción a 10 idiomas'"),
    ("'up.i3t': 'Goods y ranking de entradas, separados'",
     "'up.i3t': 'Rankings de lanzamiento y entradas, separados'"),
    ("'up.i3s': 'Práctica más amplia y el artículo y opciones que conseguiste'",
     "'up.i3s': 'Práctica más amplia; el ranking muestra el producto y la opción que conseguiste'"),
    ("'up.fan': '¡Esperamos fans con buen pulso para las insignias de títulos!'",
     "'up.fan': '¡Buscamos fans con talento para las insignias de títulos! → X @schl0203 DM'"),
    # pt
    ("'up.i1s': 'Enviando desde a mais recente — Registros · Vídeo'",
     "'up.i1s': 'Enviando desde a partida mais recente — veja em Recordes · Vídeos'"),
    ("'up.i2t': 'O mural livre dos fãs está aberto'", "'up.i2t': 'Mural livre dos fãs no ar'"),
    ("'up.i2s': 'Fan cheer › Mural livre, com tradução em 10 idiomas'",
     "'up.i2s': 'Torcida › Mural livre, com tradução para 10 idiomas'"),
    ("'up.i3t': 'Goods e ranking de ingressos separados'",
     "'up.i3t': 'Rankings de lançamento e ingressos separados'"),
    ("'up.i3s': 'Treino mais espaçoso e o item e opção que você conseguiu'",
     "'up.i3s': 'Treino mais espaçoso e o ranking mostra o item e a opção que você conseguiu'"),
    ("'up.fan': 'Esperamos fãs habilidosos para as insígnias de títulos!'",
     "'up.fan': 'Procuramos fãs habilidosos para as insígnias de títulos! → X @schl0203 DM'"),
    # th
    ("'up.i1t': 'เล่นรีเพลย์โซโลแร็งก์ของทั้ง 5 คนได้ในแอป'",
     "'up.i1t': 'เล่นรีเพลย์โซโลคิวของทั้ง 5 คนได้ในแอป'"),
    ("'up.i2t': 'เปิดกระดานเสรีสำหรับแฟนแล้ว'", "'up.i2t': 'เปิดกระดานอิสระสำหรับแฟนแล้ว'"),
    ("'up.i2s': 'คุยกันได้ที่แฟนเชียร์ › กระดานเสรี พร้อมแปล 10 ภาษา'",
     "'up.i2s': 'คุยกันได้ที่แฟนเชียร์ › กระดานอิสระ พร้อมแปล 10 ภาษา'"),
    ("'up.i3t': 'แยกอันดับกู้ดส์โอเพนรัน · อันดับตั๋ว'", "'up.i3t': 'แยกอันดับการซื้อสินค้า · อันดับบัตร'"),
    ("'up.i3s': 'หน้าฝึกที่โปร่งขึ้น & แสดงสินค้าและตัวเลือกที่คว้าได้ในอันดับ'",
     "'up.i3s': 'หน้าฝึกกว้างขึ้น & แสดงสินค้าและตัวเลือกที่คว้าได้ในอันดับ'"),
    ("'up.i4t': 'ตั๋วลับรายสัปดาห์ (จ. 20:00)'", "'up.i4t': 'บัตรลับรายสัปดาห์ (จ. 20:00)'"),
    ("'up.fan': 'เรากำลังรอแฟนฝีมือดีมาช่วยออกแบบป้ายยศ!'",
     "'up.fan': 'ตามหาแฟนฝีมือดีมาช่วยออกแบบป้ายฉายา! → X @schl0203 DM'"),
    # id
    ("'up.i1t': 'Replay soloQ 5 pemain diputar di dalam aplikasi'",
     "'up.i1t': 'Putar replay soloQ 5 pemain di aplikasi'"),
    ("'up.i1s': 'Diunggah bertahap dari pertandingan terbaru! Tonton di tab Statistik · Video'",
     "'up.i1s': 'Sedang diunggah bertahap dari match terbaru! Tonton di tab Rekor · Video'"),
    ("'up.i2t': 'Papan bebas fans dibuka'", "'up.i2t': 'Papan bebas fans sudah dibuka'"),
    ("'up.i2s': 'Ngobrol bersama di Dukungan fans › Papan bebas, dengan terjemahan 10 bahasa'",
     "'up.i2s': 'Ngobrol bareng di Sorakan › Papan bebas, dengan terjemahan 10 bahasa'"),
    ("'up.i3t': 'Goods openrun dan peringkat tiket dipisah'",
     "'up.i3t': 'Peringkat peluncuran merch & tiket dipisah'"),
    ("'up.i3s': 'Layar latihan lebih lega & item serta opsi yang kamu dapat tampil di peringkat'",
     "'up.i3s': 'Layar latihan lebih lega; peringkat tampilkan item & opsi yang kamu dapat'"),
    ("'up.fan': 'Kami menunggu bantuan fans berbakat untuk mendesain lencana gelar!'",
     "'up.fan': 'Dicari fans berbakat untuk bantu desain lencana gelar! → X @schl0203 DM'"),
]

bad = []
for old, new in PAIRS:
    n = src.count(old)
    if n != 1:
        bad.append((n, old))
        continue
    src = src.replace(old, new, 1)

if bad:
    for n, old in bad:
        print("COUNT %d :: %s" % (n, old))
    sys.exit(1)

P.write_text(src, encoding="utf-8")
print("replaced %d strings" % len(PAIRS))
