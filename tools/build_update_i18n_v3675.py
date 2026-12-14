#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""v3.67.5 ✨ 업데이트 안내 팝업 문구 — i18n.js 의 up.* 10개국어 블록을 한 번에 다시 씁니다.

  python3 tools/build_update_i18n_v3675.py

수아 님 확정(12-15) 4가지 + 금손 팬 안내 1줄:
 · 배지 '✨ WHAT'S NEW' (버전 숫자는 화면에 안 씀 — app.js UP_VER 은 저장 키로만)
 · '새로 달라진 기능 4가지'
 · 1) 📺 5인 솔랭 리플레이 인앱 재생 · 2) 📋 팬 자유게시판 오픈
   3) 🛍️ 굿즈 오픈런 · 티켓팅 랭킹 분리 · 4) 🎫 주간 한정 시크릿 티켓 (월 20:00)
 · 🎨 칭호 뱃지 디자인에 금손 팬분들의 도움을 기다리고 있어요!

바꾸는 키: up.sub · up.i1t/i1s · up.i2t/i2s · up.i3t/i3s · up.i4t/i4s · up.fan
그대로 두는 키: up.title · up.note1 · up.note2 · up.ok · up.hide · up.close
"""
import io
import re

PATH = 'i18n.js'

# 이모지는 .up-ic 아이콘 칸이 이미 들고 있으므로 제목 글자에는 넣지 않습니다.
NEW = {
    'ko': [
        ('up.sub', '새로 달라진 기능 <b>4</b>가지'),
        ('up.i1t', '5인 솔랭 리플레이 인앱 재생'),
        ('up.i1s', '최신 경기부터 순차 업로드 중! 전적·영상 탭에서 바로 보세요'),
        ('up.i2t', '팬 자유게시판 오픈'),
        ('up.i2s', '팬 응원 › 자유게시판에서 10개국어 번역으로 함께 이야기해요'),
        ('up.i3t', '굿즈 오픈런 · 티켓팅 랭킹 분리'),
        ('up.i3s', '쾌적한 연습 화면 & 굿즈 성공 옵션 표시'),
        ('up.i4t', '주간 한정 시크릿 티켓 (월 20:00)'),
        ('up.i4s', '매주 월요일 50석 한정 오픈 · 지금 바로 도전!'),
        ('up.fan', '칭호 뱃지 디자인에 금손 팬분들의 도움을 기다리고 있어요!'),
    ],
    'en': [
        ('up.sub', '<b>4</b> new things in this update'),
        ('up.i1t', 'SoloQ replays of all 5 players play in the app'),
        ('up.i1s', 'Uploading match by match from the latest — watch right in Records and Videos › Replays'),
        ('up.i2t', 'Fan free board is open'),
        ('up.i2s', 'Talk together on Cheer › Free Board, auto-translated into 10 languages'),
        ('up.i3t', 'Goods openrun · ticketing rankings split'),
        ('up.i3s', 'A roomier practice screen & the item and option you got, right on the goods ranking'),
        ('up.i4t', 'Weekly secret ticket (Mon 20:00)'),
        ('up.i4s', 'Only 50 seats every Monday — try it now!'),
        ('up.fan', 'We are waiting for talented fans to help design the title badges!'),
    ],
    'ja': [
        ('up.sub', '新しくなった機能<b>4</b>つ'),
        ('up.i1t', '5人のソロランクリプレイをアプリ内で再生'),
        ('up.i1s', '最新の試合から順にアップロード中！戦績・動画タブですぐ見られます'),
        ('up.i2t', 'ファン自由掲示板オープン'),
        ('up.i2s', 'ファン応援 › 自由掲示板で10言語の翻訳つきで一緒に話しましょう'),
        ('up.i3t', 'グッズオープンラン · チケットランキングを分離'),
        ('up.i3s', '快適な練習画面 & グッズランキングには確保できた商品・オプションを表示'),
        ('up.i4t', '週間限定シークレットチケット（月 20:00）'),
        ('up.i4s', '毎週月曜に50席限定でオープン · 今すぐ挑戦！'),
        ('up.fan', '称号バッジのデザインは、センスのいいファンの皆さんの力を待っています！'),
    ],
    'zh': [
        ('up.sub', '本次更新 <b>4</b> 项新功能'),
        ('up.i1t', '5位选手的单排回放可在应用内播放'),
        ('up.i1s', '从最新比赛开始陆续上传！在战绩·视频标签即可观看'),
        ('up.i2t', '粉丝自由论坛上线'),
        ('up.i2s', '在粉丝应援 › 自由论坛用10种语言翻译一起聊天吧'),
        ('up.i3t', '周边抢购 · 抢票排行榜分离'),
        ('up.i3s', '更清爽的练习画面 & 周边排行榜显示抢到的商品·选项'),
        ('up.i4t', '每周限定秘密门票（周一 20:00）'),
        ('up.i4s', '每周一限量50个名额开放 · 现在就挑战！'),
        ('up.fan', '称号徽章的设计正在等待巧手粉丝们的帮助！'),
    ],
    'tw': [
        ('up.sub', '本次更新 <b>4</b> 項新功能'),
        ('up.i1t', '5位選手的單排回放可在應用程式內播放'),
        ('up.i1s', '從最新比賽開始陸續上傳！在戰績·影片分頁即可觀看'),
        ('up.i2t', '粉絲自由討論區上線'),
        ('up.i2s', '在粉絲應援 › 自由討論區用10種語言翻譯一起聊天吧'),
        ('up.i3t', '周邊開賣 · 搶票排行榜分開'),
        ('up.i3s', '更清爽的練習畫面 & 周邊排行榜顯示搶到的商品·選項'),
        ('up.i4t', '每週限定秘密門票（週一 20:00）'),
        ('up.i4s', '每週一限量50個名額開放 · 現在就挑戰！'),
        ('up.fan', '稱號徽章的設計正在等待巧手粉絲們的幫助！'),
    ],
    'vi': [
        ('up.sub', '<b>4</b> tính năng mới trong bản cập nhật này'),
        ('up.i1t', 'Xem lại replay đấu đơn của 5 tuyển thủ ngay trong app'),
        ('up.i1s', 'Đang tải lên lần lượt từ trận mới nhất! Xem ngay ở tab Thành tích · Video'),
        ('up.i2t', 'Bảng tin tự do cho fan đã mở'),
        ('up.i2s', 'Cùng trò chuyện ở Fan cổ vũ › Bảng tin tự do, có bản dịch 10 ngôn ngữ'),
        ('up.i3t', 'Tách bảng xếp hạng Goods openrun · Mua vé'),
        ('up.i3s', 'Màn hình luyện tập thoáng hơn & hiện món và lựa chọn bạn đã giành được'),
        ('up.i4t', 'Vé bí mật giới hạn tuần (Thứ 2 20:00)'),
        ('up.i4s', 'Chỉ 50 suất mỗi thứ Hai · Thử ngay bây giờ!'),
        ('up.fan', 'Đang chờ các fan khéo tay giúp thiết kế huy hiệu danh hiệu!'),
    ],
    'es': [
        ('up.sub', '<b>4</b> novedades en esta actualización'),
        ('up.i1t', 'Las repeticiones soloQ de los 5 jugadores se ven en la app'),
        ('up.i1s', 'Subiendo partido a partido desde el más reciente: míralas en Registros y Vídeo › Repeticiones'),
        ('up.i2t', 'El tablón libre de fans ya está abierto'),
        ('up.i2s', 'Hablemos juntos en Fan cheer › Tablón libre, con traducción a 10 idiomas'),
        ('up.i3t', 'Goods openrun y ranking de entradas, separados'),
        ('up.i3s', 'Una pantalla de práctica más amplia y el artículo y las opciones que conseguiste'),
        ('up.i4t', 'Entrada secreta semanal (lun 20:00)'),
        ('up.i4s', 'Solo 50 plazas cada lunes · ¡Pruébalo ahora!'),
        ('up.fan', '¡Esperamos la ayuda de fans con buen pulso para diseñar las insignias de títulos!'),
    ],
    'pt': [
        ('up.sub', '<b>4</b> novidades nesta atualização'),
        ('up.i1t', 'Os replays de soloQ dos 5 jogadores tocam no app'),
        ('up.i1s', 'Enviando partida por partida, começando pela mais recente: veja em Registros e Vídeo › Replays'),
        ('up.i2t', 'O mural livre dos fãs está aberto'),
        ('up.i2s', 'Vamos conversar no Fan cheer › Mural livre, com tradução em 10 idiomas'),
        ('up.i3t', 'Goods openrun e ranking de ingressos separados'),
        ('up.i3s', 'Tela de treino mais espaçosa e o item e a opção que você conseguiu no ranking'),
        ('up.i4t', 'Ingresso secreto semanal (seg 20:00)'),
        ('up.i4s', 'Só 50 vagas toda segunda · Tente agora!'),
        ('up.fan', 'Estamos esperando a ajuda de fãs habilidosos para desenhar as insígnias de títulos!'),
    ],
    'th': [
        ('up.sub', 'ฟีเจอร์ใหม่ <b>4</b> อย่างในอัปเดตนี้'),
        ('up.i1t', 'เล่นรีเพลย์โซโลแร็งก์ของทั้ง 5 คนได้ในแอป'),
        ('up.i1s', 'กำลังอัปโหลดทีละแมตช์จากนัดล่าสุด! ดูได้ที่แท็บสถิติ·วิดีโอ'),
        ('up.i2t', 'เปิดกระดานเสรีสำหรับแฟนแล้ว'),
        ('up.i2s', 'คุยกันได้ที่แฟนเชียร์ › กระดานเสรี พร้อมแปล 10 ภาษา'),
        ('up.i3t', 'แยกอันดับกู้ดส์โอเพนรัน · อันดับตั๋ว'),
        ('up.i3s', 'หน้าฝึกที่โปร่งขึ้น & แสดงสินค้าและตัวเลือกที่คว้าได้ในอันดับ'),
        ('up.i4t', 'ตั๋วลับรายสัปดาห์ (จ. 20:00)'),
        ('up.i4s', 'เปิดเพียง 50 ที่นั่งทุกวันจันทร์ · ลองเลยตอนนี้!'),
        ('up.fan', 'เรากำลังรอแฟนฝีมือดีมาช่วยออกแบบป้ายยศ!'),
    ],
    'id': [
        ('up.sub', '<b>4</b> fitur baru di pembaruan ini'),
        ('up.i1t', 'Replay soloQ 5 pemain diputar di dalam aplikasi'),
        ('up.i1s', 'Diunggah bertahap dari pertandingan terbaru! Tonton di tab Statistik · Video'),
        ('up.i2t', 'Papan bebas fans dibuka'),
        ('up.i2s', 'Ngobrol bersama di Dukungan fans › Papan bebas, dengan terjemahan 10 bahasa'),
        ('up.i3t', 'Goods openrun dan peringkat tiket dipisah'),
        ('up.i3s', 'Layar latihan lebih lega & item serta opsi yang kamu dapat tampil di peringkat'),
        ('up.i4t', 'Tiket rahasia mingguan (Sen 20:00)'),
        ('up.i4s', 'Hanya 50 kursi setiap Senin · Coba sekarang!'),
        ('up.fan', 'Kami menunggu bantuan fans berbakat untuk mendesain lencana gelar!'),
    ],
}

KEY_ORDER = ['up.sub', 'up.i1t', 'up.i1s', 'up.i2t', 'up.i2s', 'up.i3t', 'up.i3s',
             'up.i4t', 'up.i4s', 'up.fan']

BODY = re.compile(r"(?:      'up\.(?:title|sub|i\d+t|i\d+s|note1|note2|ok|hide|close|fan)':[^\n]*\n)+")
ENTRY = re.compile(r"'up\.(\w+)':\s*'((?:[^'\\]|\\.)*)'")


def esc(v):
    return v.replace('\\', '\\\\').replace("'", "\\'")


def main():
    src = io.open(PATH, encoding='utf-8').read()
    blocks = list(BODY.finditer(src))
    if len(blocks) != 10:
        raise SystemExit('up.* 블록이 10개가 아닙니다: %d' % len(blocks))

    out = src
    # 뒤에서부터 바꿔 앞쪽 위치가 밀리지 않게 합니다.
    for m in reversed(blocks):
        block = m.group(0)
        keep = {}
        for k, v in ENTRY.findall(block):
            keep[k] = v
        # 이 블록이 어느 언어인지 — up.title 값으로는 알 수 없으니 순서(LANGS)로 맞춥니다.
        idx = blocks.index(m)
        code = ['ko', 'en', 'ja', 'zh', 'tw', 'vi', 'es', 'pt', 'th', 'id'][idx]
        vals = dict(NEW[code])
        lines = []
        lines.append("      'up.title': '%s',\n" % keep['title'])
        for key in KEY_ORDER:
            lines.append("      '%s': '%s',\n" % (key, esc(vals[key])))
        for key in ['note1', 'note2', 'ok', 'hide', 'close']:
            # keep 값은 원본 그대로(이미 이스케이프된 상태) 다시 씁니다.
            lines.append("      'up.%s': '%s',\n" % (key, keep[key]))
        out = out[:m.start()] + ''.join(lines) + out[m.end():]

    io.open(PATH, 'w', encoding='utf-8').write(out)
    print('i18n.js up.* 10개국어 갱신 완료')


if __name__ == '__main__':
    main()
