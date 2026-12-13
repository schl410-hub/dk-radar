#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""v3.66.1 ✨ 업데이트 안내 팝업 문구 — i18n.js 의 up.* 10개국어 블록을 한 번에 다시 씁니다.

  python3 tools/build_update_i18n.py

시안: downloads/dk-signal/v366-mockup/mockup-update-popup.png
 · 배지(WHAT'S NEW · v3.66.1) · 제목 '딮기 시그널 업데이트 안내' · '새로 달라진 기능 3가지'
 · 3줄 바로가기(영상 › 리플레이 · 게임 · 팬 응원) · 안내 2줄 · [오늘 하루 보지 않기 | 확인]
바뀐 키: up.title · up.sub · up.i1t/i1s · up.i2t/i2s · up.i3t/i3s · up.note1/note2 · up.ok · up.hide · up.close
지운 키: up.kicker(배지로 대체) · up.i4*/up.i5*(이번 안내 3줄로 정리)
"""
import io
import re

PATH = 'i18n.js'

NEW = {
    'ko': [
        ("up.title", "딮기 시그널 업데이트 안내"),
        ("up.sub", "새로 달라진 기능 <b>3</b>가지"),
        ("up.i1t", "5인 솔랭 리플레이 인앱 재생"),
        ("up.i1s", "전적·기록과 영상 › 리플레이 탭에서 바로 풀영상 시청"),
        ("up.i2t", "굿즈 · 🎟️ 티켓팅 랭킹 분리"),
        ("up.i2s", "게임 화면은 더 넓게, 굿즈 랭킹엔 성공한 상품·옵션 표시"),
        ("up.i3t", "칭호 10개국어 자동 변환"),
        ("up.i3s", "팬 응원과 랭킹 칭호가 내 언어로 자동 번역"),
        ("up.note1", "이 안내는 버전이 바뀔 때 1번만 떠요"),
        ("up.note2", "투표·공지 팝업이 떠 있으면 닫은 뒤에 이어서 떠요"),
        ("up.ok", "확인"),
        ("up.hide", "오늘 하루 보지 않기"),
        ("up.close", "닫기"),
    ],
    'en': [
        ("up.title", "DK SIGNAL update"),
        ("up.sub", "<b>3</b> new things in this update"),
        ("up.i1t", "SoloQ replays play in the app"),
        ("up.i1s", "Watch the full replay right in Records and Videos › Replays"),
        ("up.i2t", "Goods · 🎟️ ticketing rankings split"),
        ("up.i2s", "More room in the games screen, and goods rankings show the item and option you got"),
        ("up.i3t", "Titles auto-translate into 10 languages"),
        ("up.i3s", "Cheer and ranking titles now show in your own language"),
        ("up.note1", "This note shows once per version"),
        ("up.note2", "If a vote or notice popup is open, this follows after you close it"),
        ("up.ok", "OK"),
        ("up.hide", "Don't show for today"),
        ("up.close", "Close"),
    ],
    'ja': [
        ("up.title", "DK SIGNAL アップデートのお知らせ"),
        ("up.sub", "新しくなった機能<b>3</b>つ"),
        ("up.i1t", "5人のソロランクリプレイをアプリ内で再生"),
        ("up.i1s", "戦績・記録と動画 › リプレイタブからフル映像をそのまま再生"),
        ("up.i2t", "グッズ · 🎟️ チケットランキングを分離"),
        ("up.i2s", "ゲーム画面はより広く、グッズランキングには確保できた商品・オプションを表示"),
        ("up.i3t", "称号を10言語に自動変換"),
        ("up.i3s", "ファン応援とランキングの称号が自分の言語で自動翻訳"),
        ("up.note1", "この案内はバージョンが変わるときに1回だけ表示されます"),
        ("up.note2", "投票・お知らせのポップアップが出ているときは、閉じたあとに続けて表示されます"),
        ("up.ok", "OK"),
        ("up.hide", "今日は表示しない"),
        ("up.close", "閉じる"),
    ],
    'zh': [
        ("up.title", "DK SIGNAL 更新说明"),
        ("up.sub", "本次更新 <b>3</b> 项新功能"),
        ("up.i1t", "五人单排回放应用内播放"),
        ("up.i1s", "在战绩·记录和视频 › 回放标签直接观看完整视频"),
        ("up.i2t", "周边 · 🎟️ 购票排行分离"),
        ("up.i2s", "游戏画面更宽敞，周边排行显示成功买到的商品与选项"),
        ("up.i3t", "称号自动转换为10种语言"),
        ("up.i3s", "粉丝应援和排行榜称号会自动翻译成我的语言"),
        ("up.note1", "此说明每个版本只显示一次"),
        ("up.note2", "若投票或公告弹窗已打开，关闭后会接着显示"),
        ("up.ok", "确定"),
        ("up.hide", "今天不再显示"),
        ("up.close", "关闭"),
    ],
    'tw': [
        ("up.title", "DK SIGNAL 更新說明"),
        ("up.sub", "本次更新 <b>3</b> 項新功能"),
        ("up.i1t", "五人單排回放應用程式內播放"),
        ("up.i1s", "在戰績·紀錄與影片 › 回放標籤直接觀看完整影片"),
        ("up.i2t", "周邊 · 🎟️ 購票排行分開"),
        ("up.i2s", "遊戲畫面更寬敞，周邊排行顯示成功買到的商品與選項"),
        ("up.i3t", "稱號自動轉換為10種語言"),
        ("up.i3s", "粉絲應援和排行榜稱號會自動翻譯成我的語言"),
        ("up.note1", "此說明每個版本只顯示一次"),
        ("up.note2", "若投票或公告彈窗已開啟，關閉後會接著顯示"),
        ("up.ok", "確定"),
        ("up.hide", "今天不再顯示"),
        ("up.close", "關閉"),
    ],
    'vi': [
        ("up.title", "Cập nhật DK SIGNAL"),
        ("up.sub", "<b>3</b> tính năng mới trong bản cập nhật này"),
        ("up.i1t", "Xem lại SoloQ của 5 người ngay trong app"),
        ("up.i1s", "Xem trọn video ngay ở Thành tích và Video › Xem lại"),
        ("up.i2t", "Tách bảng xếp hạng đồ và 🎟️ mua vé"),
        ("up.i2s", "Màn hình chơi rộng hơn, bảng xếp hạng đồ hiện món và tuỳ chọn đã mua được"),
        ("up.i3t", "Danh hiệu tự dịch sang 10 ngôn ngữ"),
        ("up.i3s", "Danh hiệu ở Cổ vũ và bảng xếp hạng tự dịch sang ngôn ngữ của bạn"),
        ("up.note1", "Thông báo này chỉ hiện 1 lần mỗi phiên bản"),
        ("up.note2", "Nếu popup bình chọn hoặc thông báo đang mở, nó sẽ hiện sau khi bạn đóng"),
        ("up.ok", "OK"),
        ("up.hide", "Hôm nay không hiện lại"),
        ("up.close", "Đóng"),
    ],
    'es': [
        ("up.title", "Novedades de DK SIGNAL"),
        ("up.sub", "<b>3</b> novedades en esta actualización"),
        ("up.i1t", "Repeticiones de SoloQ dentro de la app"),
        ("up.i1s", "Mira el vídeo completo en Récords y Vídeos › Repeticiones"),
        ("up.i2t", "Rankings de tienda y 🎟️ entradas separados"),
        ("up.i2s", "Más espacio en la pantalla de juegos y el ranking de tienda muestra el artículo y la opción que conseguiste"),
        ("up.i3t", "Títulos traducidos a 10 idiomas"),
        ("up.i3s", "Los títulos de Ánimo fan y del ranking se traducen solos a tu idioma"),
        ("up.note1", "Este aviso aparece 1 vez por versión"),
        ("up.note2", "Si hay un popup de votación o aviso abierto, aparece después de cerrarlo"),
        ("up.ok", "OK"),
        ("up.hide", "No mostrar hoy"),
        ("up.close", "Cerrar"),
    ],
    'pt': [
        ("up.title", "Novidades do DK SIGNAL"),
        ("up.sub", "<b>3</b> novidades nesta atualização"),
        ("up.i1t", "Replays do SoloQ dentro do app"),
        ("up.i1s", "Assista ao vídeo completo em Recordes e Vídeos › Replays"),
        ("up.i2t", "Rankings de loja e 🎟️ ingressos separados"),
        ("up.i2s", "Mais espaço na tela de jogos e o ranking da loja mostra o item e a opção que você conseguiu"),
        ("up.i3t", "Títulos traduzidos em 10 idiomas"),
        ("up.i3s", "Os títulos da Torcida e do ranking são traduzidos para o seu idioma"),
        ("up.note1", "Este aviso aparece 1 vez por versão"),
        ("up.note2", "Se houver um popup de votação ou aviso aberto, ele aparece depois que você fechar"),
        ("up.ok", "OK"),
        ("up.hide", "Não mostrar hoje"),
        ("up.close", "Fechar"),
    ],
    'th': [
        ("up.title", "อัปเดต DK SIGNAL"),
        ("up.sub", "ฟีเจอร์ใหม่ <b>3</b> อย่างในอัปเดตนี้"),
        ("up.i1t", "เล่นรีเพลย์โซโลคิวของ 5 คนในแอป"),
        ("up.i1s", "ดูวิดีโอเต็มได้เลยที่สถิติและวิดีโอ › รีเพลย์"),
        ("up.i2t", "แยกอันดับสินค้าและ 🎟️ การจองบัตร"),
        ("up.i2s", "หน้าเกมกว้างขึ้น และอันดับสินค้าแสดงสินค้า·ตัวเลือกที่สำเร็จ"),
        ("up.i3t", "แปลงคำนำหน้าเป็น 10 ภาษาให้อัตโนมัติ"),
        ("up.i3s", "คำนำหน้าในแฟนเชียร์และอันดับจะแปลเป็นภาษาของฉัน"),
        ("up.note1", "ประกาศนี้จะขึ้น 1 ครั้งต่อเวอร์ชัน"),
        ("up.note2", "ถ้ามีป๊อปอัปโหวตหรือประกาศเปิดอยู่ จะขึ้นต่อหลังปิด"),
        ("up.ok", "ตกลง"),
        ("up.hide", "ไม่แสดงวันนี้"),
        ("up.close", "ปิด"),
    ],
    'id': [
        ("up.title", "Pembaruan DK SIGNAL"),
        ("up.sub", "<b>3</b> fitur baru di pembaruan ini"),
        ("up.i1t", "Replay SoloQ 5 pemain diputar di app"),
        ("up.i1s", "Tonton video lengkap di Rekor dan Video › Replay"),
        ("up.i2t", "Peringkat toko dan 🎟️ tiket dipisah"),
        ("up.i2s", "Layar game lebih luas, peringkat toko menampilkan item dan opsi yang berhasil didapat"),
        ("up.i3t", "Gelar otomatis diterjemahkan ke 10 bahasa"),
        ("up.i3s", "Gelar di Sorakan dan peringkat otomatis diterjemahkan ke bahasa saya"),
        ("up.note1", "Pemberitahuan ini muncul 1 kali per versi"),
        ("up.note2", "Jika popup voting atau pengumuman terbuka, ini muncul setelah ditutup"),
        ("up.ok", "OK"),
        ("up.hide", "Jangan tampilkan hari ini"),
        ("up.close", "Tutup"),
    ],
}


def q(s):
    return s.replace('\\', '\\\\').replace("'", "\\'")


def main():
    with io.open(PATH, encoding='utf-8') as f:
        lines = f.read().split('\n')

    is_up = re.compile(r"^\s+'up\.")
    lang_of = re.compile(r'^    ([a-z]{2}): \{')

    done = {}
    i = 0
    while i < len(lines):
        if not is_up.match(lines[i]):
            i += 1
            continue
        # 연속된 up.* 줄 묶음
        j = i
        while j < len(lines) and is_up.match(lines[j]):
            j += 1
        # 위로 올라가 언어 코드 찾기
        code = None
        k = i - 1
        while k >= 0:
            m = lang_of.match(lines[k])
            if m:
                code = m.group(1)
                break
            k -= 1
        if code not in NEW:
            raise SystemExit('unknown lang block at line %d: %r' % (i + 1, code))
        block = []
        for key, val in NEW[code]:
            block.append("      '%s': '%s'," % (key, q(val)))
        lines[i:j] = block
        done[code] = done.get(code, 0) + 1
        i = i + len(block)

    missing = [c for c in NEW if c not in done]
    if missing:
        raise SystemExit('missing languages: %s' % missing)
    dup = {c: n for c, n in done.items() if n != 1}
    if dup:
        raise SystemExit('block replaced more than once: %s' % dup)

    with io.open(PATH, 'w', encoding='utf-8') as f:
        f.write('\n'.join(lines))
    print('v3.66.1 up.* replaced for:', ', '.join(sorted(done)))


if __name__ == '__main__':
    main()
