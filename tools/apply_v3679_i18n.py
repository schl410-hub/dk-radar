#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""v3.67.9 — 영상 › 리플레이 안내 문구 2종 교체 (10개국어 · 챗GPT·클로드·제미나이 교차검증 반영)
- video.replaySub  : 12월 9일(26.24) 패치 이후 5인 솔랭이 순차 업로드 + 앱 내 재생 + 새 경기 자동 추가
- video.replayEmpty: 12월 9일(26.24) 패치 이후 경기부터 + 선수가 새 솔랭을 돌리면 바로 추가
"""
import pathlib
import sys

ROOT = pathlib.Path("/workspace/work/dk-radar")
P = ROOT / "i18n.js"
src = P.read_text(encoding="utf-8")

PAIRS = [
    # ko
    ("'video.replaySub': '녹화 봇이 올린 5인 솔로랭크 리플레이예요. 누르면 앱 안에서 바로 재생되고, 유튜브 일부공개 영상으로 열려요.',",
     "'video.replaySub': '12월 9일(26.24) 패치 이후 5인 솔로랭크부터 순차로 올라오고 있어요. 누르면 앱 안에서 바로 재생되고, 새 경기가 열리면 자동으로 추가돼요.',"),
    ("'video.replayEmpty': '아직 올라온 리플레이가 없어요. 녹화 봇이 영상을 올리면 여기에 바로 나타나요.',",
     "'video.replayEmpty': '12월 9일(26.24) 패치 이후 경기부터 올라와요. 선수가 새로 솔랭을 돌리면 여기에 바로 추가됩니다.',"),
    # en
    ("'video.replaySub': 'Solo queue replays recorded by the bot. Tap one to play right here in the app (unlisted YouTube).',",
     "'video.replaySub': \"Replays of all five players' solo queue games since the Dec 9 patch (26.24) are being added in order. Tap one to watch it right here in the app; new games are added automatically.\","),
    ("'video.replayEmpty': 'No replays yet. They show up here as soon as the recording bot uploads one.',",
     "'video.replayEmpty': 'Only games played after the Dec 9 patch (26.24) are uploaded. As soon as a player plays a new solo queue game, it is added here.',"),
    # ja
    ("'video.replaySub': '録画ボットが上げた5人のソロランクリプレイです。押すとアプリ内ですぐ再生されます（YouTube限定公開）。',",
     "'video.replaySub': '12月9日（26.24）パッチ以降の5選手のソロランクリプレイを順次公開中です。タップするとアプリ内ですぐ再生され、新しい試合は自動で追加されます。',"),
    ("'video.replayEmpty': 'まだリプレイがありません。録画ボットが上げるとここに表示されます。',",
     "'video.replayEmpty': '12月9日（26.24）パッチ以降の試合からアップされます。選手が新しくソロランクを回すと、ここにすぐ追加されます。',"),
    # zh
    ("'video.replaySub': '录制机器人上传的5人单排回放。点击即可在应用内直接播放（YouTube不公开视频）。',",
     "'video.replaySub': '12月9日（26.24）版本更新后，5位选手的单排回放正在陆续上传。点击即可在应用内直接播放，有新对局时会自动添加。',"),
    ("'video.replayEmpty': '还没有回放。录制机器人上传后会出现在这里。',",
     "'video.replayEmpty': '从12月9日（26.24）版本更新后的对局开始上传。选手打了新的单排，就会立刻加到这里。',"),
    # tw
    ("'video.replaySub': '錄影機器人上傳的5人單排回放。點一下即可在應用程式內直接播放（YouTube不公開影片）。',",
     "'video.replaySub': '12月9日（26.24）版本更新後，5位選手的單排回放正陸續上傳。點一下即可在應用程式內直接播放，有新對局時會自動加入。',"),
    ("'video.replayEmpty': '還沒有回放。錄影機器人上傳後會出現在這裡。',",
     "'video.replayEmpty': '從12月9日（26.24）版本更新後的對局開始上傳。選手打了新的單排，就會立刻加到這裡。',"),
    # vi
    ("'video.replaySub': 'Video xem lại đấu đơn của 5 người do bot ghi lại. Nhấn để phát ngay trong ứng dụng (YouTube không công khai).',",
     "'video.replaySub': 'Video xem lại đấu đơn của 5 tuyển thủ đang được đăng dần lên, bắt đầu từ bản cập nhật ngày 9/12 (26.24). Nhấn để xem ngay trong ứng dụng; trận mới sẽ tự động được thêm vào.',"),
    ("'video.replayEmpty': 'Chưa có video xem lại. Bot ghi hình tải lên sẽ hiện ở đây.',",
     "'video.replayEmpty': 'Các trận từ sau bản cập nhật ngày 9/12 (26.24) sẽ được đăng lên. Ngay khi tuyển thủ đánh một trận đấu đơn mới, trận đó sẽ được thêm vào đây.',"),
    # es
    ("'video.replaySub': 'Repeticiones de soloQ grabadas por el bot. Toca para verlas dentro de la app (YouTube oculto).',",
     "'video.replaySub': 'Las repeticiones de soloQ de los cinco jugadores van subiendo poco a poco, empezando por las partidas desde el parche del 9 de diciembre (26.24). Toca una para verla aquí en la app; las partidas nuevas se añaden automáticamente.',"),
    ("'video.replayEmpty': 'Aún no hay repeticiones. Aparecen aquí cuando el bot sube una.',",
     "'video.replayEmpty': 'Aquí aparecen las repeticiones de las partidas jugadas desde el parche del 9 de diciembre (26.24). En cuanto un jugador juegue una partida nueva de soloQ, se añadirá al instante.',"),
    # pt
    ("'video.replaySub': 'Replays de soloQ gravadas pelo bot. Toque para assistir dentro do app (YouTube não listado).',",
     "'video.replaySub': 'Os replays de soloQ dos cinco jogadores estão subindo aos poucos, começando pelas partidas a partir do patch de 9 de dezembro (26.24). Toque para assistir aqui no app; partidas novas entram automaticamente.',"),
    ("'video.replayEmpty': 'Ainda sem replays. Elas aparecem aqui quando o bot enviar.',",
     "'video.replayEmpty': 'Só entram replays de partidas a partir do patch de 9 de dezembro (26.24). Assim que um jogador jogar uma nova partida de soloQ, o replay aparece aqui.',"),
    # th
    ("'video.replaySub': 'รีเพลย์โซโลคิวของ 5 คนที่บอทอัดไว้ แตะเพื่อเล่นในแอปได้เลย (YouTube แบบไม่เผยแพร่)',",
     "'video.replaySub': 'ทยอยอัปโหลดรีเพลย์โซโลคิวของทั้ง 5 คน โดยเริ่มจากแมตช์ตั้งแต่แพตช์ 9 ธ.ค. (26.24) เป็นต้นไป แตะเพื่อเล่นในแอปได้ทันที แมตช์ใหม่จะเพิ่มให้อัตโนมัติ',"),
    ("'video.replayEmpty': 'ยังไม่มีรีเพลย์ จะแสดงที่นี่เมื่อบอทอัปโหลด',",
     "'video.replayEmpty': 'เริ่มมีรีเพลย์ตั้งแต่แมตช์หลังแพตช์ 9 ธ.ค. (26.24) พอผู้เล่นลงโซโลคิวใหม่ ระบบจะเพิ่มที่นี่ทันที',"),
    # id
    ("'video.replaySub': 'Replay solo queue kelima pemain hasil rekaman bot. Ketuk untuk diputar langsung di aplikasi (YouTube tidak publik).',",
     "'video.replaySub': 'Replay solo queue kelima pemain diunggah bertahap, mulai dari pertandingan setelah patch 9 Desember (26.24). Ketuk untuk memutar langsung di aplikasi; pertandingan baru ditambahkan otomatis.',"),
    ("'video.replayEmpty': 'Belum ada replay. Akan muncul di sini begitu bot mengunggahnya.',",
     "'video.replayEmpty': 'Replay dimulai dari pertandingan setelah patch 9 Desember (26.24). Begitu pemain memainkan pertandingan solo queue baru, replay-nya langsung ditambahkan di sini.',"),
]

fail = []
for old, new in PAIRS:
    n = src.count(old)
    if n != 1:
        fail.append((n, old[:70]))
        continue
    src = src.replace(old, new)

if fail:
    for n, s in fail:
        print("MISS(%d): %s" % (n, s))
    sys.exit(1)

P.write_text(src, encoding="utf-8")
print("i18n.js updated: %d pairs" % len(PAIRS))
