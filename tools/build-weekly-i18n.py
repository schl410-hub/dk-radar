#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""주간 한정 히든(4단계 오픈런) 10개국어 문구 → v362/i18n-weekly3.js

  python3 tools/build-weekly-i18n.py
"""
import json, os

LANGS = ["ko", "en", "ja", "zh", "tw", "vi", "es", "pt", "th", "id"]

# key: [ko, en, ja, zh, tw, vi, es, pt, th, id]
T = {
 # ---------- 굿즈 화면 카드 ----------
 "dkt.wk3.kicker": ["주간 한정 히든","Weekly hidden title","週間限定ヒドゥン","周限定隐藏称号","週限定隱藏稱號","Gelar ẩn tuần này","Título oculto semanal","Título oculto semanal","ฉายาลับประจำสัปดาห์","Gelar tersembunyi mingguan"],
 "dkt.wk3.pre": ["19:00 예고","19:00 preview","19:00 予告","19:00 预告","19:00 預告","Báo trước 19:00","Avance 19:00","Prévia 19:00","พรีวิว 19:00","Pratinjau 19:00"],
 "dkt.wk3.preSub": ["오늘 20:00 정각 · 선착순 50자리","Today at 20:00 sharp · first 50 seats","本日20:00ちょうど・先着50席","今天20:00整·仅前50席","今天20:00整·僅前50席","Hôm nay đúng 20:00 · 50 suất đầu tiên","Hoy a las 20:00 en punto · 50 plazas","Hoje às 20:00 em ponto · 50 vagas","วันนี้ 20:00 ตรง · 50 ที่นั่งแรก","Hari ini 20:00 tepat · 50 kursi pertama"],
 "dkt.wk3.soon": ["🔒 20:00 오픈","🔒 Opens 20:00","🔒 20:00オープン","🔒 20:00 开放","🔒 20:00 開放","🔒 Mở 20:00","🔒 Abre 20:00","🔒 Abre 20:00","🔒 เปิด 20:00","🔒 Buka 20:00"],
 "dkt.wk3.openNow": ["⚡ 지금 오픈","⚡ Open now","⚡ 今オープン","⚡ 现已开放","⚡ 現已開放","⚡ Đang mở","⚡ Abierto","⚡ Aberto","⚡ เปิดแล้ว","⚡ Sedang buka"],
 "dkt.wk3.openSub": ["40석 먼저 · 취소표 10석은 1~3분 뒤 조금씩","40 seats first · 10 cancel seats trickle in 1–3 min","まず40席・キャンセル席10席は1〜3分後に少しずつ","先开40席·取消席10席将在1~3分钟后陆续放出","先開40席·取消席10席將在1~3分鐘後陸續放出","40 suất trước · 10 suất huỷ rải ra trong 1–3 phút","40 plazas primero · 10 canceladas salen en 1–3 min","40 vagas primeiro · 10 canceladas saem em 1–3 min","40 ที่นั่งก่อน · 10 ที่นั่งยกเลิกทยอยออกใน 1–3 นาที","40 kursi dulu · 10 kursi batal keluar dalam 1–3 menit"],
 "dkt.wk3.left": ["남은 자리","Seats left","残り席","剩余席位","剩餘席位","Suất còn lại","Plazas","Vagas","ที่นั่งเหลือ","Kursi tersisa"],
 "dkt.wk3.soldN": ["{n}자리 나감","{n} taken","{n}席販売済み","已售出 {n} 席","已售出 {n} 席","Đã bán {n}","{n} vendidas","{n} vendidas","ขายแล้ว {n}","{n} terjual"],
 "dkt.wk3.mineCard": ["내 티켓 #{n} · 50자리 중","My ticket #{n} of 50","マイチケット #{n} / 50","我的门票 #{n} / 50","我的門票 #{n} / 50","Vé của tôi #{n} / 50","Mi ticket #{n} de 50","Meu ingresso #{n} de 50","ตั๋วของฉัน #{n} / 50","Tiket saya #{n} / 50"],
 "dkt.wk3.cta": ["🎫 도전하기","🎫 Try for a seat","🎫 挑戦する","🎫 去抢座","🎫 去搶座","🎫 Thử giữ suất","🎫 Intentar plaza","🎫 Tentar vaga","🎫 ลองจองที่นั่ง","🎫 Coba ambil kursi"],
 "dkt.wk3.receipt": ["영수증 보기","View receipt","レシートを見る","查看收据","查看收據","Xem hoá đơn","Ver recibo","Ver recibo","ดูใบเสร็จ","Lihat struk"],
 "dkt.wk3.how": ["어떻게 받나요?","How it works","受け取り方","如何获得","如何獲得","Cách nhận","Cómo se consigue","Como conseguir","วิธีรับ","Cara mendapatkannya"],
 "dkt.wk3.howT": ["주간 한정 히든 받는 순서","How to get the weekly hidden title","週間限定ヒドゥンの受け取り方","周限定隐藏称号获取步骤","週限定隱藏稱號取得步驟","Cách nhận gelar ẩn tuần này","Cómo conseguir el título oculto semanal","Como conseguir o título oculto semanal","ขั้นตอนรับฉายาลับประจำสัปดาห์","Cara mendapat gelar tersembunyi mingguan"],
 "dkt.wk3.how1": ["월요일 20:00 정각에 40석이 열려요","40 seats open Monday at 20:00 sharp","月曜20:00ちょうどに40席が開きます","周一20:00整开放40席","週一20:00整開放40席","40 suất mở đúng 20:00 thứ Hai","40 plazas abren el lunes a las 20:00 en punto","40 vagas abrem na segunda às 20:00 em ponto","40 ที่นั่งเปิดวันจันทร์ 20:00 ตรง","40 kursi dibuka Senin 20:00 tepat"],
 "dkt.wk3.how2": ["취소표 10석은 1~3분 안에 3번 나눠서 풀려요","10 cancel seats are released in 3 waves within 1–3 min","キャンセル席10席は1〜3分の間に3回に分けて解放","取消席10席在1~3分钟内分3次放出","取消席10席在1~3分鐘內分3次放出","10 suất huỷ mở thành 3 đợt trong 1–3 phút","10 canceladas salen en 3 tandas en 1–3 min","10 canceladas saem em 3 levas em 1–3 min","10 ที่นั่งยกเลิกปล่อยเป็น 3 รอบใน 1–3 นาที","10 kursi batal dilepas dalam 3 gelombang di 1–3 menit"],
 "dkt.wk3.how3": ["보안숫자 → 빈 번호 → 0원 확정 순서로 자리를 잡아요","Security digits → pick a number → confirm for ₩0","暗証番号 → 空き番号 → 0ウォン確定の順で席を取ります","安全数字 → 选空号 → 0韩元确认","安全數字 → 選空號 → 0韓元確認","Số bảo mật → chọn số trống → xác nhận 0 won","Dígitos de seguridad → elige número → confirma por 0 ₩","Dígitos de segurança → escolha o número → confirme por 0 ₩","รหัสความปลอดภัย → เลือกเลขว่าง → ยืนยัน 0 วอน","Digit keamanan → pilih nomor → konfirmasi 0 won"],
 "dkt.wk3.how4": ["50/50 완판되면 티켓 이름이 모두에게 공개돼요","When 50/50 sells out, the ticket name is revealed to everyone","50/50完売でチケット名が全員に公開されます","50/50售罄后门票名称向所有人公开","50/50售罄後門票名稱向所有人公開","Khi 50/50 bán hết, tên vé hiện cho mọi người","Al agotarse 50/50 el nombre se revela a todos","Ao esgotar 50/50 o nome é revelado a todos","เมื่อ 50/50 หมด ชื่อตั๋วจะเปิดให้ทุกคนเห็น","Saat 50/50 habis, nama tiket dibuka untuk semua"],
 "dkt.wk3.free": ["0원 · 1인 1석","₩0 · 1 seat per person","0ウォン・1人1席","0韩元·每人1席","0韓元·每人1席","0 won · 1 suất/người","0 ₩ · 1 plaza por persona","0 ₩ · 1 vaga por pessoa","0 วอน · 1 ที่นั่งต่อคน","0 won · 1 kursi per orang"],
 "dkt.wk3.closedBtn": ["이번 주 마감","Closed this week","今週は終了","本周已结束","本週已結束","Tuần này đã đóng","Cerrado esta semana","Encerrado nesta semana","ปิดสัปดาห์นี้","Tutup minggu ini"],
 "dkt.wk3.soldoutCta": ["🔓 완판 화면 보기","🔓 See sold-out reveal","🔓 完売画面を見る","🔓 查看售罄画面","🔓 查看售罄畫面","🔓 Xem màn hình cháy vé","🔓 Ver el agotado","🔓 Ver esgotado","🔓 ดูหน้าหมดเกลี้ยง","🔓 Lihat layar habis"],
 "dkt.wk3.err": ["주간 한정을 불러오지 못했어요","Couldn't load the weekly title","週間限定を読み込めませんでした","无法加载周限定内容","無法載入週限定內容","Không tải được gelar tuần này","No se pudo cargar el título semanal","Não foi possível carregar o título semanal","โหลดฉายารายสัปดาห์ไม่ได้","Gagal memuat gelar mingguan"],
 "dkt.wk3.retry": ["다시 시도","Try again","再試行","重试","重試","Thử lại","Reintentar","Tentar de novo","ลองใหม่","Coba lagi"],
 "dkt.wk3.loading": ["불러오는 중…","Loading…","読み込み中…","加载中…","載入中…","Đang tải…","Cargando…","Carregando…","กำลังโหลด…","Memuat…"],
 "dkt.wk3.won": ["원","KRW","ウォン","韩元","韓元","KRW","KRW","KRW","วอน","KRW"],
 # ---------- 19:30 팝업 · 푸시 ----------
 "dkt.wk3.popTitle": ["🔒 30분 뒤 시크릿 오픈 (선착순 50명)","🔒 Secret opens in 30 min (first 50)","🔒 30分後にシークレットオープン（先着50名）","🔒 30分钟后秘密开放（仅前50名）","🔒 30分鐘後秘密開放（僅前50名）","🔒 30 phút nữa mở bí mật (50 suất đầu)","🔒 El secreto abre en 30 min (primeros 50)","🔒 O segredo abre em 30 min (50 primeiros)","🔒 อีก 30 นาทีเปิดลับ (50 คนแรก)","🔒 Rahasia terbuka 30 menit lagi (50 pertama)"],
 "dkt.wk3.popBody": ["20:00 정각, 굿즈 오픈런에서 만나요!","See you at the goods drop at 20:00 sharp!","20:00ちょうど、グッズ開店ダッシュで会いましょう！","20:00整，周边抢购见！","20:00整，周邊搶購見！","Đúng 20:00, hẹn gặp ở đợt săn hàng!","¡Nos vemos en el lanzamiento a las 20:00 en punto!","Encontro vocês no lançamento às 20:00 em ponto!","เจอกันที่งานเปิดขาย 20:00 ตรง!","Sampai jumpa di peluncuran pukul 20:00 tepat!"],
 "dkt.wk3.popGo": ["🎫 시크릿 티켓 받으러 가기","🎫 Go to Secret Ticket Drop","🎫 シークレットチケットを受け取りに","🎫 去领取秘密门票","🎫 去領取祕密門票","🎫 Đi nhận Vé Bí Mật","🎫 Ir al ticket secreto","🎫 Ir ao ingresso secreto","🎫 ไปรับตั๋วลับ","🎫 Ambil tiket rahasianya"],
 "dkt.wk3.popNote": ["이 안내는 오픈 30분 전에 한 번만 떠요","This notice shows once, 30 minutes before the drop","この案内はオープン30分前に1回だけ出ます","此提示仅在开放前30分钟显示一次","此提示僅在開放前30分鐘顯示一次","Thông báo này chỉ hiện một lần, 30 phút trước giờ mở","Este aviso aparece una vez, 30 min antes","Este aviso aparece uma vez, 30 min antes","แจ้งเตือนนี้จะขึ้นครั้งเดียว 30 นาทีก่อนเปิด","Pemberitahuan ini muncul sekali, 30 menit sebelumnya"],
 # ---------- v3.67.3 팝업의 오픈 · 완판 상태 (카운트다운 00:00 뒤 · 오픈 중 새로고침) ----------
 "dkt.wk3.popOpenTitle": ["🔓 지금 열렸어요 — 선착순 50자리","🔓 Open now — first 50 seats","🔓 ただいまオープン — 先着50席","🔓 现在开放 — 仅前50席","🔓 現在開放 — 僅前50席","🔓 Đang mở — 50 suất đầu tiên","🔓 Ya está abierto — primeras 50 plazas","🔓 Já está aberto — 50 primeiras vagas","🔓 เปิดแล้ว — 50 ที่นั่งแรก","🔓 Sudah dibuka — 50 kursi pertama"],
 "dkt.wk3.popOpenBody": ["20:00 정각 오픈! 지금 입장하면 자리를 잡을 수 있어요","Opened at 20:00 sharp! Join now to grab a seat","20:00ちょうどにオープン！今入場すれば席を取れます","20:00整开放！现在进场就能抢到座位","20:00整開放！現在進場就能搶到座位","Đúng 20:00 mở cửa! Vào ngay để giữ suất","¡Abrió a las 20:00 en punto! Entra ahora y consigue plaza","Abriu às 20:00 em ponto! Entre agora e garanta sua vaga","เปิดตรง 20:00! เข้าตอนนี้เพื่อจองที่นั่ง","Dibuka tepat 20:00! Masuk sekarang untuk ambil kursi"],
 "dkt.wk3.popOpenNote": ["오늘 24:00까지만 받을 수 있어요","You can claim until 24:00 tonight","今夜24:00まで受け取れます","今晚24:00前可领取","今晚24:00前可領取","Chỉ nhận đến 24:00 tối nay","Puedes reclamarlo hasta las 24:00 de hoy","Dá para resgatar até 24:00 de hoje","รับได้ถึง 24:00 คืนนี้","Bisa diambil sampai 24:00 malam ini"],
 "dkt.wk3.popSoldTitle": ["😢 이번 주 50자리는 모두 나갔어요","😢 All 50 seats are gone this week","😢 今週の50席はすべてなくなりました","😢 本周50席已全部售完","😢 本週50席已全部售完","😢 50 suất tuần này đã hết","😢 Las 50 plazas de esta semana se agotaron","😢 As 50 vagas desta semana acabaram","😢 50 ที่นั่งสัปดาห์นี้หมดแล้ว","😢 50 kursi minggu ini sudah habis"],
 "dkt.wk3.popSoldBody": ["완판된 주의 티켓 이름이 모두에게 공개됐어요","The sold-out week's ticket name is revealed to everyone","完売した週のチケット名が全員に公開されました","售罄周的门票名称已向所有人公开","售罄週的門票名稱已向所有人公開","Tên vé của tuần cháy vé đã công bố cho mọi người","El nombre del ticket agotado ya se reveló a todos","O nome do ingresso esgotado foi revelado a todos","ชื่อตั๋วของสัปดาห์ที่หมดแล้วเปิดให้ทุกคนเห็น","Nama tiket minggu yang habis sudah dibuka untuk semua"],
 "dkt.wk3.popSoldNote": ["다음 주 월요일 20:00에 다시 열려요","It reopens next Monday at 20:00","来週月曜20:00にまた開きます","下周一20:00再次开放","下週一20:00再次開放","Mở lại thứ Hai tuần sau lúc 20:00","Vuelve a abrir el próximo lunes a las 20:00","Abre de novo na próxima segunda às 20:00","เปิดอีกครั้งวันจันทร์หน้า 20:00","Dibuka lagi Senin depan pukul 20:00"],
 "dkt.wk3.popGoPre": ["🛍️ 굿즈 드롭 입장하기","🛍️ Enter the goods drop","🛍️ グッズドロップに入る","🛍️ 进入周边掉落","🛍️ 進入周邊掉落","🛍️ Vào đợt săn hàng","🛍️ Entrar al drop","🛍️ Entrar no drop","🛍️ เข้างานเปิดขาย","🛍️ Masuk ke drop"],
 "dkt.wk3.popGoSold": ["🛍️ 완판된 드롭 보기","🛍️ See the sold-out drop","🛍️ 完売したドロップを見る","🛍️ 查看已售罄的掉落","🛍️ 查看已售罄的掉落","🛍️ Xem đợt đã cháy vé","🛍️ Ver el drop agotado","🛍️ Ver o drop esgotado","🛍️ ดูงานที่หมดแล้ว","🛍️ Lihat drop yang habis"],
 "dkt.wk3.seatUnit": ["석","seats","席","席","席","suất","plazas","vagas","ที่นั่ง","kursi"],
 # ---------- 대기열 ----------
 "dkt.wk3.q.title": ["접속 대기열","Entry queue","接続待機列","接入排队","接入排隊","Hàng chờ truy cập","Cola de acceso","Fila de acesso","คิวเข้าใช้งาน","Antrean masuk"],
 "dkt.wk3.q.now": ["현재 {n}번째 입장 중","Now entering: No. {n}","現在{n}番目の入場","当前第 {n} 位入场","當前第 {n} 位入場","Đang vào lượt thứ {n}","Entrando el número {n}","Entrando o número {n}","กำลังเข้าคิวที่ {n}","Sedang masuk nomor {n}"],
 "dkt.wk3.q.ahead": ["내 앞 대기 {m}명","{m} people ahead of you","前に{m}人待ち","前面还有 {m} 人","前面還有 {m} 人","{m} người phía trước","{m} personas delante","{m} pessoas à frente","มี {m} คนข้างหน้า","{m} orang di depan"],
 "dkt.wk3.q.pass": ["{n}번째 입장 · 통과!","No. {n} · through!","{n}番目・通過！","第 {n} 位 · 通过！","第 {n} 位 · 通過！","Lượt {n} · qua cổng!","Número {n} · ¡dentro!","Número {n} · passou!","คิวที่ {n} · ผ่าน!","Nomor {n} · lolos!"],
 "dkt.wk3.q.hold": ["잠시만요 · 순서대로 입장 중","One moment · entering in order","少々お待ちください・順番に入場中","请稍候·正在按顺序入场","請稍候·正在按順序入場","Chờ chút · đang vào theo thứ tự","Un momento · entrando por orden","Um instante · entrando por ordem","สักครู่ · กำลังเข้าตามลำดับ","Tunggu sebentar · masuk berurutan"],
 "dkt.wk3.q.fail": ["입장하지 못했어요 · 다시 시도해 주세요","Couldn't enter · please try again","入場できませんでした・もう一度","入场失败·请重试","入場失敗·請重試","Không vào được · thử lại","No se pudo entrar · inténtalo otra vez","Não entrou · tente de novo","เข้าไม่ได้ · ลองอีกครั้ง","Gagal masuk · coba lagi"],
 # ---------- 단계 ----------
 "dkt.wk3.st1": ["1 보안숫자","1 Security digits","1 暗証番号","1 安全数字","1 安全數字","1 Số bảo mật","1 Dígitos","1 Dígitos","1 รหัสตัวเลข","1 Digit"],
 "dkt.wk3.st2": ["2 번호 잡기","2 Pick a number","2 番号取り","2 选号","2 選號","2 Chọn số","2 Elegir número","2 Escolher número","2 เลือกเลข","2 Pilih nomor"],
 "dkt.wk3.st3": ["3 최종 확정","3 Confirm","3 最終確定","3 最终确认","3 最終確認","3 Xác nhận","3 Confirmar","3 Confirmar","3 ยืนยัน","3 Konfirmasi"],
 "dkt.wk3.st4": ["4 영수증","4 Receipt","4 レシート","4 收据","4 收據","4 Hoá đơn","4 Recibo","4 Recibo","4 ใบเสร็จ","4 Struk"],
 # ---------- 보안숫자 ----------
 "dkt.wk3.cap.k": ["🔒 안심예매 숫자","🔒 Booking security digits","🔒 安心予約番号","🔒 安心购票数字","🔒 安心購票數字","🔒 Số an tâm đặt vé","🔒 Dígitos de reserva","🔒 Dígitos de reserva","🔒 รหัสจองอย่างปลอดภัย","🔒 Digit aman pemesanan"],
 "dkt.wk3.cap.s": ["좌석보다 먼저!","Before seats!","席より先に！","先于座位！","先於座位！","Trước cả ghế!","¡Antes que la plaza!","Antes da vaga!","ก่อนที่นั่ง!","Sebelum kursi!"],
 "dkt.wk3.cap.ok": ["확인됨","Verified","確認済み","已验证","已驗證","Đã xác nhận","Verificado","Verificado","ยืนยันแล้ว","Terverifikasi"],
 "dkt.wk3.cap.foot": ["화면의 4자리를 아래 키패드로 눌러 주세요 · 틀리면 새 숫자로 바뀌어요","Tap the 4 digits above on the keypad · a wrong tap gives you new digits","画面の4桁を下のキーパッドで押してください・違うと新しい番号になります","用下方键盘输入画面上的4位数字·输错会换成新数字","用下方鍵盤輸入畫面上的4位數字·輸錯會換成新數字","Bấm 4 số trên màn hình bằng bàn phím dưới · sai sẽ đổi số mới","Pulsa los 4 dígitos de arriba en el teclado · si fallas cambian","Toque os 4 dígitos acima no teclado · se errar, os dígitos mudam","กด 4 ตัวบนหน้าจอด้วยแป้นด้านล่าง · ผิดจะเปลี่ยนเลขใหม่","Tekan 4 digit di atas dengan papan bawah · salah akan ganti digit"],
 "dkt.wk3.cap.bad": ["숫자가 달라요 · 새 숫자로 바뀌었어요","Wrong digits · new digits issued","番号が違います・新しい番号に変わりました","数字不对·已换成新数字","數字不對·已換成新數字","Sai số · đã đổi số mới","Dígitos incorrectos · dígitos nuevos","Dígitos errados · novos dígitos","เลขไม่ตรง · เปลี่ยนเลขใหม่แล้ว","Digit salah · digit baru"],
 "dkt.wk3.cap.try": ["{n}번째","Try {n}","{n}回目","第 {n} 次","第 {n} 次","Lần {n}","Intento {n}","Tentativa {n}","ครั้งที่ {n}","Percobaan {n}"],
 "dkt.wk3.pad.k": ["🔒 보안키패드","🔒 Security keypad","🔒 セキュリティキーパッド","🔒 安全键盘","🔒 安全鍵盤","🔒 Bàn phím bảo mật","🔒 Teclado de seguridad","🔒 Teclado de segurança","🔒 แป้นตัวเลขปลอดภัย","🔒 Papan angka aman"],
 "dkt.wk3.pad.s": ["숫자 위치가 매번 섞여요","Key positions shuffle every time","数字の位置が毎回シャッフル","数字位置每次都打乱","數字位置每次都打亂","Vị trí số xáo mỗi lần","Las posiciones cambian cada vez","As posições mudam sempre","ตำแหน่งเลขสลับทุกครั้ง","Posisi angka diacak tiap kali"],
 "dkt.wk3.pad.mix": ["🔀 재배열","🔀 Shuffle","🔀 並べ替え","🔀 重排","🔀 重排","🔀 Xáo lại","🔀 Mezclar","🔀 Embaralhar","🔀 สลับ","🔀 Acak"],
 "dkt.wk3.pad.clear": ["초기화","Clear","クリア","清空","清空","Xoá","Borrar","Limpar","ล้าง","Hapus"],
 "dkt.wk3.pad.note": ["은행 앱 보안키패드처럼 누를 때마다 숫자 위치가 바뀌어요","Like a bank app keypad, the numbers move on every tap","銀行アプリのように押すたびに数字の位置が変わります","像银行App一样每次点击数字位置都会变","像銀行App一樣每次點擊數字位置都會變","Như app ngân hàng, vị trí số đổi sau mỗi lần bấm","Como en la app del banco, los números se mueven en cada pulsación","Como no app do banco, os números mudam a cada toque","เหมือนแอปธนาคาร ตำแหน่งเลขเปลี่ยนทุกครั้งที่กด","Seperti app bank, posisi angka berubah tiap ketukan"],
 "dkt.wk3.pad.pass": ["✓ 확인! 1~50번 번호판이 열렸어요","✓ Verified! The 1–50 board is open","✓ 確認！1〜50番の番号盤が開きました","✓ 验证成功！1~50号选号板已打开","✓ 驗證成功！1~50號選號板已打開","✓ Xác nhận! Bảng số 1–50 đã mở","✓ ¡Verificado! El tablero 1–50 está abierto","✓ Verificado! O quadro 1–50 está aberto","✓ ยืนยัน! กระดานเลข 1–50 เปิดแล้ว","✓ Terverifikasi! Papan 1–50 terbuka"],
 "dkt.wk3.pad.open": ["숫자를 넣으면 번호판이 열려요","Enter the digits to open the board","番号を入れると番号盤が開きます","输入数字后打开选号板","輸入數字後打開選號板","Nhập số để mở bảng số","Introduce los dígitos para abrir el tablero","Digite os números para abrir o quadro","ใส่ตัวเลขเพื่อเปิดกระดาน","Masukkan digit untuk membuka papan"],
 "dkt.wk3.pad.locked": ["아직 잠김","Locked","まだロック中","仍锁定","仍鎖定","Còn khoá","Bloqueado","Bloqueado","ยังล็อก","Masih terkunci"],
 "dkt.wk3.notouch": ["지금 누르는 건 확정이 아니에요","Tapping now is not a confirmation","今押しても確定ではありません","现在点击还不是确认","現在點擊還不是確認","Bấm bây giờ chưa phải xác nhận","Pulsar ahora no confirma nada","Tocar agora não confirma","กดตอนนี้ยังไม่ใช่การยืนยัน","Menekan sekarang belum konfirmasi"],
 # ---------- 번호판 ----------
 "dkt.wk3.seat.h": ["🎫 빈 번호 고르기","🎫 Pick an empty number","🎫 空き番号を選ぶ","🎫 选择空号","🎫 選擇空號","🎫 Chọn số trống","🎫 Elige un número libre","🎫 Escolha um número livre","🎫 เลือกเลขว่าง","🎫 Pilih nomor kosong"],
 "dkt.wk3.seat.left": ["남은 {n} / 50","{n} left / 50","残り {n} / 50","剩余 {n} / 50","剩餘 {n} / 50","Còn {n} / 50","Quedan {n} / 50","Restam {n} / 50","เหลือ {n} / 50","Sisa {n} / 50"],
 "dkt.wk3.seat.out": ["{n}자리 나감","{n} taken","{n}席販売済み","已售出 {n} 席","已售出 {n} 席","Đã bán {n}","{n} vendidas","{n} vendidas","ขายแล้ว {n}","{n} terjual"],
 "dkt.wk3.seat.taken": ["이미 나간 자리","Taken","売り切れ","已售出","已售出","Đã bán","Vendida","Vendida","ขายแล้ว","Terjual"],
 "dkt.wk3.seat.free": ["남은 자리","Available","空き","可选","可選","Trống","Libre","Livre","ว่าง","Kosong"],
 "dkt.wk3.seat.mine": ["내가 고른 #{n}","Selected #{n}","選択中 #{n}","已选 #{n}","已選 #{n}","Đang chọn #{n}","Elegida #{n}","Escolhida #{n}","เลือก #{n}","Dipilih #{n}"],
 "dkt.wk3.seat.pick": ["번호를 골라 주세요","Pick a number","番号を選んでください","请选择号码","請選擇號碼","Hãy chọn số","Elige un número","Escolha um número","เลือกเลขก่อน","Pilih nomor"],
 "dkt.wk3.seat.cta": ["🎫 #{n} 자리 잡기","🎫 Grab #{n}","🎫 #{n} を取る","🎫 抢 #{n}","🎫 搶 #{n}","🎫 Giữ #{n}","🎫 Tomar #{n}","🎫 Pegar #{n}","🎫 จอง #{n}","🎫 Ambil #{n}"],
 "dkt.wk3.seat.note": ["고른 번호도 최종 확정 전까지는 다른 팬이 먼저 잡을 수 있어요","Another fan can still take your pick before you confirm","選んだ番号も確定までは他のファンが先に取れます","在你最终确认前，其他粉丝也可能先抢走这个号","在你最終確認前，其他粉絲也可能先搶走這個號","Người khác vẫn có thể giữ số bạn chọn trước khi bạn xác nhận","Otro fan puede tomarlo antes de que confirmes","Outro fã pode pegar antes de você confirmar","แฟนคนอื่นอาจจองเลขที่เลือกก่อนคุณยืนยัน","Penggemar lain bisa mengambil nomor pilihanmu sebelum konfirmasi"],
 "dkt.wk3.seat.cancelTag": ["취소표","Cancel seat","キャンセル席","取消席","取消席","Suất huỷ","Cancelada","Cancelada","ที่นั่งยกเลิก","Kursi batal"],
 "dkt.wk3.seat.cancelWait": ["취소표 대기","Cancel seat waiting","キャンセル席待ち","取消席等待中","取消席等待中","Chờ suất huỷ","Esperando canceladas","Aguardando canceladas","รอที่นั่งยกเลิก","Menunggu kursi batal"],
 "dkt.wk3.seat.cancelSoon": ["40석 마감! 잠시 후 취소표가 조금씩 풀려요","40 seats sold out! Cancel seats will trickle out shortly","40席完売！まもなくキャンセル席が少しずつ出ます","40席售罄！取消席稍后会陆续放出","40席售罄！取消席稍後會陸續放出","Hết 40 suất! Suất huỷ sẽ rải ra ngay sau đây","¡40 vendidas! Las canceladas saldrán poco a poco","40 vendidas! As canceladas vão sair aos poucos","40 ที่นั่งหมด! ที่นั่งยกเลิกจะทยอยออกเร็ว ๆ นี้","40 kursi habis! Kursi batal akan keluar sebentar lagi"],
 "dkt.wk3.seat.cancelSub": ["1~3분 내 순차 오픈 · 다음 {t}","Released in 1–3 min · next {t}","1〜3分で順次解放・次は {t}","1~3分钟内依次开放·下次 {t}","1~3分鐘內依次開放·下次 {t}","Mở dần trong 1–3 phút · tiếp theo {t}","Salen en 1–3 min · siguiente {t}","Saem em 1–3 min · próxima {t}","ปล่อยใน 1–3 นาที · รอบถัดไป {t}","Dilepas dalam 1–3 menit · berikutnya {t}"],
 "dkt.wk3.seat.cancelHit": ["⚡ 취소표 {n}석 발생!","⚡ {n} cancel seats released!","⚡ キャンセル席 {n}席発生！","⚡ 放出取消席 {n} 席！","⚡ 放出取消席 {n} 席！","⚡ {n} suất huỷ vừa mở!","⚡ ¡{n} plazas canceladas!","⚡ {n} vagas canceladas!","⚡ ปล่อยที่นั่งยกเลิก {n} ที่!","⚡ {n} kursi batal dilepas!"],
 "dkt.wk3.seat.sold40": ["40석 마감","40 seats sold out","40席完売","40席售罄","40席售罄","Hết 40 suất","40 vendidas","40 vendidas","40 ที่นั่งหมด","40 kursi habis"],
 "dkt.wk3.seat.full50": ["50석 마감","All 50 taken","50席完売","50席售罄","50席售罄","Hết 50 suất","50 vendidas","50 vendidas","50 ที่นั่งหมด","50 kursi habis"],
 "dkt.wk3.takers.h": ["🟢 지금 잡은 사람","🟢 Just claimed","🟢 いま取った人","🟢 刚刚抢到","🟢 剛剛搶到","🟢 Vừa giữ","🟢 Recién tomadas","🟢 Recém-pegas","🟢 เพิ่งจอง","🟢 Baru diambil"],
 "dkt.wk3.takers.now": ["방금","just now","たった今","刚刚","剛剛","vừa xong","ahora","agora","เมื่อสักครู่","baru saja"],
 "dkt.wk3.takers.sec": ["{s}초 전","{s}s ago","{s}秒前","{s}秒前","{s}秒前","{s} giây trước","hace {s}s","há {s}s","{s} วินาทีที่แล้ว","{s} detik lalu"],
 "dkt.wk3.takers.empty": ["아직 없어요 · 첫 자리를 노려 보세요","Nobody yet · be the first","まだいません・一番乗りを狙ってください","还没有人·来抢第一席吧","還沒有人·來搶第一席吧","Chưa có ai · hãy là người đầu tiên","Nadie aún · sé el primero","Ninguém ainda · seja o primeiro","ยังไม่มี · เป็นคนแรกสิ","Belum ada · jadilah yang pertama"],
 "dkt.wk3.takers.live": ["실시간","Live","リアルタイム","实时","即時","Trực tiếp","En vivo","Ao vivo","สด","Langsung"],
 "dkt.wk3.steal.toast": ["앗! 방금 다른 팬이 먼저 잡았어요 (이선좌)","Oops! Another fan just took it (already sold)","あっ！他のファンに先に取られました（二重販売）","啊！其他粉丝刚刚先抢走了（重复售出）","啊！其他粉絲剛剛先搶走了（重複售出）","Ôi! Fan khác vừa lấy trước (đã bán)","¡Ups! Otro fan la tomó justo antes (ya vendida)","Ops! Outro fã pegou antes (já vendida)","อุ๊ย! แฟนคนอื่นจองไปก่อนแล้ว (ขายแล้ว)","Aduh! Penggemar lain mengambilnya lebih dulu (sudah terjual)"],
 # ---------- 최종 확정 ----------
 "dkt.wk3.cf.badge": ["🎫 0원 결제","🎫 ₩0 checkout","🎫 0ウォン決済","🎫 0韩元结算","🎫 0韓元結算","🎫 Thanh toán 0 won","🎫 Pago de 0 ₩","🎫 Pagamento de 0 ₩","🎫 ชำระ 0 วอน","🎫 Bayar 0 won"],
 "dkt.wk3.cf.check": ["자리 확인 중...","Checking your seat...","席を確認中...","正在确认座位...","正在確認座位...","Đang kiểm tra ghế...","Comprobando plaza...","Verificando vaga...","กำลังตรวจที่นั่ง...","Memeriksa kursi..."],
 "dkt.wk3.cf.wait": ["잠시만요","One moment","少々お待ちを","请稍候","請稍候","Chờ chút","Un momento","Um instante","สักครู่","Sebentar"],
 "dkt.wk3.cf.ready": ["#{n} 자리 확인됨","Seat #{n} confirmed","#{n} 席を確認しました","已确认 #{n} 席","已確認 #{n} 席","Đã xác nhận ghế #{n}","Plaza #{n} confirmada","Vaga #{n} confirmada","ยืนยันที่นั่ง #{n} แล้ว","Kursi #{n} dikonfirmasi"],
 "dkt.wk3.cf.agree": ["1인 1회 무료 발권 확인","Confirm one free ticket per person","1人1回の無料発券を確認","确认每人1次免费发券","確認每人1次免費發券","Xác nhận 1 vé miễn phí mỗi người","Confirmo 1 ticket gratis por persona","Confirmo 1 ingresso grátis por pessoa","ยืนยันตั๋วฟรี 1 ใบต่อคน","Konfirmasi 1 tiket gratis per orang"],
 "dkt.wk3.cf.agreeSub": ["확인해야 아래 확정 버튼이 열려요","Check this to unlock the confirm button","チェックすると確定ボタンが開きます","勾选后确认按钮才会打开","勾選後確認按鈕才會打開","Tích để mở nút xác nhận","Márcalo para abrir el botón de confirmar","Marque para liberar o botão confirmar","ติ๊กเพื่อเปิดปุ่มยืนยัน","Centang untuk membuka tombol konfirmasi"],
 "dkt.wk3.cf.final": ["🎫 0원 최종 확정하기","🎫 Confirm for ₩0","🎫 0ウォンで最終確定","🎫 0韩元最终确认","🎫 0韓元最終確認","🎫 Xác nhận 0 won","🎫 Confirmar por 0 ₩","🎫 Confirmar por 0 ₩","🎫 ยืนยัน 0 วอน","🎫 Konfirmasi 0 won"],
 "dkt.wk3.cf.busy": ["접속자 폭주! 서버 확인 중...","Traffic spike! Checking the server...","アクセス集中！サーバー確認中...","访问暴增！服务器确认中...","訪問暴增！伺服器確認中...","Quá tải truy cập! Đang kiểm tra máy chủ...","¡Mucho tráfico! Comprobando el servidor...","Muito tráfego! Verificando o servidor...","คนเข้าเยอะ! กำลังตรวจเซิร์ฟเวอร์...","Pengunjung melonjak! Memeriksa server..."],
 "dkt.wk3.cf.busySub": ["잠시만 기다려 주세요","Please hold on","そのままお待ちください","请稍等","請稍等","Vui lòng đợi","Espera un momento","Aguarde um instante","กรุณารอสักครู่","Mohon tunggu"],
 "dkt.wk3.cf.back": ["← 번호 다시 고르기","← Pick another number","← 番号を選び直す","← 重新选号","← 重新選號","← Chọn số khác","← Elegir otro número","← Escolher outro número","← เลือกเลขใหม่","← Pilih nomor lain"],
 "dkt.wk3.cf.taken": ["앗! 방금 다른 팬이 먼저 잡았어요 (이선좌)","Oops! Another fan just took it (already sold)","あっ！他のファンに先に取られました（二重販売）","啊！其他粉丝刚刚先抢走了（重复售出）","啊！其他粉絲剛剛先搶走了（重複售出）","Ôi! Fan khác vừa lấy trước (đã bán)","¡Ups! Otro fan la tomó justo antes (ya vendida)","Ops! Outro fã pegou antes (já vendida)","อุ๊ย! แฟนคนอื่นจองไปก่อนแล้ว (ขายแล้ว)","Aduh! Penggemar lain mengambilnya lebih dulu (sudah terjual)"],
 "dkt.wk3.cf.next": ["확정하면 영수증이 나오고, 50/50 완판되면 이름이 공개돼요","Confirming gives you a receipt; the name is revealed at 50/50","確定するとレシートが出て、50/50完売で名前が公開されます","确认后出收据，50/50售罄后名称公开","確認後出收據，50/50售罄後名稱公開","Xác nhận sẽ ra hoá đơn; bán hết 50/50 thì tên được công khai","Al confirmar sale el recibo; con 50/50 se revela el nombre","Ao confirmar sai o recibo; com 50/50 o nome é revelado","ยืนยันแล้วจะได้ใบเสร็จ · 50/50 หมดแล้วชื่อจะเปิด","Setelah konfirmasi keluar struk; saat 50/50 nama dibuka"],
 "dkt.wk3.cf.step": ["STEP 3 / 4","STEP 3 / 4","STEP 3 / 4","STEP 3 / 4","STEP 3 / 4","STEP 3 / 4","STEP 3 / 4","STEP 3 / 4","STEP 3 / 4","STEP 3 / 4"],
 "dkt.wk3.cf.pay": ["0원","₩0","0ウォン","0韩元","0韓元","0 won","0 ₩","0 ₩","0 วอน","0 won"],
 "dkt.wk3.cf.limit": ["1인 1개","1 per person","1人1枚","每人1张","每人1張","1 vé/người","1 por persona","1 por pessoa","1 ใบต่อคน","1 per orang"],
 # ---------- 영수증 ----------
 "dkt.wk3.rc.title": ["구매 결과","Purchase result","購入結果","购买结果","購買結果","Kết quả","Resultado","Resultado","ผลการรับ","Hasil"],
 "dkt.wk3.rc.sub": ["{w} · 50자리","{w} · 50 seats","{w}・50席","{w}·50席","{w}·50席","{w} · 50 suất","{w} · 50 plazas","{w} · 50 vagas","{w} · 50 ที่นั่ง","{w} · 50 kursi"],
 "dkt.wk3.rc.seq": ["받은 자리","Seat","取った席","获得席位","獲得席位","Suất nhận","Plaza","Vaga","ที่นั่ง","Kursi"],
 "dkt.wk3.rc.time": ["받은 시각","Received at","受取時刻","获得时间","獲得時間","Nhận lúc","Recibido","Recebido","รับเมื่อ","Diterima"],
 "dkt.wk3.rc.rel": ["정각 대비","After the hour","定刻から","距整点","距整點","Sau giờ mở","Tras la hora","Após a hora","หลังเวลาเปิด","Setelah jam"],
 "dkt.wk3.rc.no": ["티켓 번호","Ticket no.","チケット番号","门票编号","門票編號","Số vé","N.º de ticket","N.º do ingresso","เลขตั๋ว","No. tiket"],
 "dkt.wk3.rc.via": ["통과 기록","Verified in","通過記録","通过记录","通過記錄","Kỷ lục qua cổng","Verificado en","Verificado em","ผ่านใน","Lolos dalam"],
 "dkt.wk3.rc.gold": ["👑 금","👑 Gold","👑 金","👑 金","👑 金","👑 Vàng","👑 Oro","👑 Ouro","👑 ทอง","👑 Emas"],
 "dkt.wk3.rc.silver": ["👑 은","👑 Silver","👑 銀","👑 银","👑 銀","👑 Bạc","👑 Plata","👑 Prata","👑 เงิน","👑 Perak"],
 "dkt.wk3.rc.bronze": ["👑 동","👑 Bronze","👑 銅","👑 铜","👑 銅","👑 Đồng","👑 Bronce","👑 Bronze","👑 ทองแดง","👑 Perunggu"],
 "dkt.wk3.rc.last": ["🚌 막차","🚌 Last","🚌 最終","🚌 末班","🚌 末班","🚌 Chuyến cuối","🚌 Último","🚌 Último","🚌 เที่ยวสุดท้าย","🚌 Terakhir"],
 "dkt.wk3.rc.normal": ["🎫 티켓","🎫 Ticket","🎫 チケット","🎫 门票","🎫 門票","🎫 Vé","🎫 Ticket","🎫 Ingresso","🎫 ตั๋ว","🎫 Tiket"],
 "dkt.wk3.rc.tagGold": ["레전드","Legend","レジェンド","传奇","傳奇","Huyền thoại","Leyenda","Lenda","ตำนาน","Legenda"],
 "dkt.wk3.rc.tagSilver": ["실버","Silver","シルバー","白银","白銀","Bạc","Plata","Prata","เงิน","Perak"],
 "dkt.wk3.rc.tagBronze": ["브론즈","Bronze","ブロンズ","青铜","青銅","Đồng","Bronce","Bronze","ทองแดง","Perunggu"],
 "dkt.wk3.rc.tagLast": ["막차 탑승","Last seat","最終乗車","末班上车","末班上車","Chuyến cuối","Último","Último","เที่ยวสุดท้าย","Kursi terakhir"],
 "dkt.wk3.rc.tagNormal": ["오픈런 성공","Drop win","ダッシュ成功","抢购成功","搶購成功","Giữ suất thành công","Victoria","Vitória","จองสำเร็จ","Berhasil"],
 "dkt.wk3.rc.diagGold": ["🏆 #1 자리 주인공 — 1호 시크릿 티켓!","🏆 Seat #1 — the Secret Ticket No. 1 owner!","🏆 #1 席の主役 — 1番目のシークレットチケット！","🏆 #1 席主角 — 1号秘密门票！","🏆 #1 席主角 — 1號秘密門票！","🏆 Ghế #1 — chủ nhân Vé Bí Mật số 1!","🏆 Plaza #1 — ¡dueño del Ticket Secreto N.º 1!","🏆 Vaga #1 — dono do Ingresso Secreto N.º 1!","🏆 ที่นั่ง #1 — เจ้าของตั๋วลับใบที่ 1!","🏆 Kursi #1 — pemilik Tiket Rahasia No. 1!"],
 "dkt.wk3.rc.diagSilver": ["🥈 #2 자리 — 은 왕관을 받았어요","🥈 Seat #2 — you earned the silver crown","🥈 #2 席 — 銀の王冠を獲得","🥈 #2 席 — 获得银冠","🥈 #2 席 — 獲得銀冠","🥈 Ghế #2 — bạn có vương miện bạc","🥈 Plaza #2 — corona de plata","🥈 Vaga #2 — coroa de prata","🥈 ที่นั่ง #2 — ได้มงกุฎเงิน","🥈 Kursi #2 — mahkota perak"],
 "dkt.wk3.rc.diagBronze": ["🥉 #3 자리 — 동 왕관이에요","🥉 Seat #3 — bronze crown!","🥉 #3 席 — 銅の王冠！","🥉 #3 席 — 铜冠！","🥉 #3 席 — 銅冠！","🥉 Ghế #3 — vương miện đồng!","🥉 Plaza #3 — ¡corona de bronce!","🥉 Vaga #3 — coroa de bronze!","🥉 ที่นั่ง #3 — มงกุฎทองแดง!","🥉 Kursi #3 — mahkota perunggu!"],
 "dkt.wk3.rc.diagLast": ["🚌 #50 막차 — 마지막 한 장을 잡았어요!","🚌 #50 — you got the last ticket!","🚌 #50 — 最後の1枚を取れました！","🚌 #50 — 抢到最后一张！","🚌 #50 — 搶到最後一張！","🚌 #50 — bạn giữ tấm vé cuối!","🚌 #50 — ¡el último ticket es tuyo!","🚌 #50 — o último ingresso é seu!","🚌 #50 — ได้ตั๋วใบสุดท้าย!","🚌 #50 — tiket terakhir milikmu!"],
 "dkt.wk3.rc.diagNormal": ["🎫 #{n} 자리를 잡았어요 — 영수증이 나왔어요","🎫 You grabbed seat #{n} — here's your receipt","🎫 #{n} 席を取りました — レシートです","🎫 抢到 #{n} 席 — 这是你的收据","🎫 搶到 #{n} 席 — 這是你的收據","🎫 Bạn đã giữ ghế #{n} — hoá đơn đây","🎫 Tomaste la plaza #{n} — aquí está tu recibo","🎫 Você pegou a vaga #{n} — aqui está o recibo","🎫 คุณจองที่นั่ง #{n} แล้ว — นี่คือใบเสร็จ","🎫 Kamu mengambil kursi #{n} — ini struknya"],
 "dkt.wk3.rc.share": ["X 공유하기","Share on X","Xで共有","分享到 X","分享到 X","Chia sẻ lên X","Compartir en X","Compartilhar no X","แชร์บน X","Bagikan ke X"],
 # v3.64.1 — 📸 영수증 인증샷(Canvas PNG) 저장·공유 + 카드 등급 배지
 "dkt.wk3.rc.shot": ["인증샷 저장","Save card","記念ショット保存","保存认证照","保存認證照","Lưu ảnh","Guardar foto","Salvar foto","บันทึกภาพ","Simpan foto"],
 "dkt.wk3.rc.shotSaved": ["인증샷 PNG를 저장했어요","Snapshot card saved as PNG","記念ショットをPNGで保存しました","认证照已存为PNG","認證照已存為PNG","Đã lưu ảnh PNG","Foto guardada en PNG","Foto salva em PNG","บันทึกภาพ PNG แล้ว","Foto tersimpan sebagai PNG"],
 "dkt.wk3.rc.shotDone": ["인증샷을 공유했어요","Snapshot card shared","記念ショットを共有しました","认证照已分享","認證照已分享","Đã chia sẻ ảnh","Foto compartida","Foto compartilhada","แชร์ภาพแล้ว","Foto dibagikan"],
 "dkt.wk3.rc.shotFail": ["인증샷을 만들지 못했어요","Couldn't make the snapshot card","記念ショットを作れませんでした","无法生成认证照","無法產生認證照","Không tạo được ảnh","No se pudo crear la foto","Não foi possível criar a foto","สร้างภาพไม่ได้","Gagal membuat foto"],
 "dkt.wk3.sh.gold": ["👑 1위 금","👑 1st · Gold","👑 1位・金","👑 第1名·金","👑 第1名·金","👑 Hạng 1 · Vàng","👑 1.º · Oro","👑 1.º · Ouro","👑 ที่ 1 · ทอง","👑 Juara 1 · Emas"],
 "dkt.wk3.sh.silver": ["🥈 2위 은","🥈 2nd · Silver","🥈 2位・銀","🥈 第2名·银","🥈 第2名·銀","🥈 Hạng 2 · Bạc","🥈 2.º · Plata","🥈 2.º · Prata","🥈 ที่ 2 · เงิน","🥈 Juara 2 · Perak"],
 "dkt.wk3.sh.bronze": ["🥉 3위 동","🥉 3rd · Bronze","🥉 3位・銅","🥉 第3名·铜","🥉 第3名·銅","🥉 Hạng 3 · Đồng","🥉 3.º · Bronce","🥉 3.º · Bronze","🥉 ที่ 3 · ทองแดง","🥉 Juara 3 · Perunggu"],
 "dkt.wk3.sh.last": ["🚌 막차","🚌 Last seat","🚌 終電席","🚌 末班席","🚌 末班席","🚌 Chuyến cuối","🚌 Último","🚌 Último","🚌 เที่ยวสุดท้าย","🚌 Kursi terakhir"],
 "dkt.wk3.sh.normal": ["🎫 오픈런 성공","🎫 Drop cleared","🎫 開店ダッシュ成功","🎫 抢购成功","🎫 搶購成功","🎫 Săn hàng thành công","🎫 Compra lograda","🎫 Compra garantida","🎫 คว้าสำเร็จ","🎫 Berhasil dapat"],
 "dkt.wk3.sh.free": ["0원 · 1인 1석","₩0 · 1 seat","0ウォン・1人1席","0韩元·1人1席","0韓元·1人1席","0 won · 1 suất","0 ₩ · 1 plaza","0 ₩ · 1 vaga","0 วอน · 1 ที่","0 won · 1 kursi"],
 "dkt.wk3.rc.saved": ["칭호 도감에 자동 저장했어요","Saved to your title collection","称号図鑑に自動保存しました","已自动存入称号图鉴","已自動存入稱號圖鑑","Đã lưu vào bộ sưu tập gelar","Guardado en tu colección","Salvo na sua coleção","บันทึกในคลังฉายาแล้ว","Tersimpan di koleksi gelar"],
 "dkt.wk3.rc.equip": ["대표 칭호로 장착","Wear as main title","代表称号に装着","设为代表称号","設為代表稱號","Đeo làm gelar chính","Usar como título principal","Usar como título principal","ใช้เป็นฉายาหลัก","Pakai sebagai gelar utama"],
 "dkt.wk3.rc.dex": ["도감에서 보기","Open collection","図鑑で見る","在图鉴中查看","在圖鑑中查看","Xem bộ sưu tập","Abrir colección","Abrir coleção","ดูในคลัง","Buka koleksi"],
 "dkt.wk3.rc.note": ["1·2·3번은 금·은·동 왕관, 50번은 막차 배지 · 실제 결제는 없어요","Gold, silver and bronze crowns for 1·2·3, and a last-seat badge for 50 · no real payment","1・2・3番は金・銀・銅の王冠、50番は最終バッジ・実際の決済はありません","1·2·3号是金·银·铜冠，50号是末班徽章·没有实际支付","1·2·3號是金·銀·銅冠，50號是末班徽章·沒有實際支付","Ghế 1·2·3 nhận vương miện vàng·bạc·đồng, ghế 50 nhận huy hiệu chuyến cuối · không thanh toán thật","Coronas oro·plata·bronce para 1·2·3 y placa de último para 50 · sin pago real","Coroas ouro·prata·bronze para 1·2·3 e emblema de último para 50 · sem pagamento real","ที่นั่ง 1·2·3 ได้มงกุฎทอง·เงิน·ทองแดง ที่นั่ง 50 ได้ป้ายเที่ยวสุดท้าย · ไม่มีการชำระจริง","Mahkota emas·perak·perunggu untuk 1·2·3, lencana kursi terakhir untuk 50 · tanpa pembayaran nyata"],
 "dkt.wk3.rc.owned": ["{n} / 101","{n} / 101","{n} / 101","{n} / 101","{n} / 101","{n} / 101","{n} / 101","{n} / 101","{n} / 101","{n} / 101"],
 # ---------- 완판 ----------
 "dkt.wk3.so.sold": ["50 / 50 완판","50 / 50 sold out","50 / 50 完売","50 / 50 售罄","50 / 50 售罄","50 / 50 cháy vé","50 / 50 agotado","50 / 50 esgotado","50 / 50 หมดเกลี้ยง","50 / 50 habis"],
 "dkt.wk3.so.unseal": ["봉인 해제","Seal broken","封印解除","解除封印","解除封印","Mở phong ấn","Sello roto","Selo aberto","ปลดผนึก","Segel terbuka"],
 "dkt.wk3.so.name": ["이름 공개","Name revealed","名前公開","名称公开","名稱公開","Công khai tên","Nombre revelado","Nome revelado","เปิดชื่อ","Nama dibuka"],
 "dkt.wk3.so.desc": ["성공한 50명에게만 보이던 이름이 공개됐어요","The name only the 50 winners could see is now public","当選した50人だけが見られた名前が公開されました","只有中签的50人能看到的名字现在公开了","只有中籤的50人能看到的名字現在公開了","Tên chỉ 50 người thắng thấy giờ đã công khai","El nombre que solo veían los 50 ganadores ya es público","O nome que só os 50 vencedores viam agora é público","ชื่อที่ผู้ชนะ 50 คนเห็นเท่านั้น ตอนนี้เปิดให้ทุกคนแล้ว","Nama yang hanya dilihat 50 pemenang kini terbuka untuk semua"],
 "dkt.wk3.so.range": ["{w}-0001 ~ 0050 · 50자리","{w}-0001 ~ 0050 · 50 seats","{w}-0001 ~ 0050・50席","{w}-0001 ~ 0050·50席","{w}-0001 ~ 0050·50席","{w}-0001 ~ 0050 · 50 suất","{w}-0001 ~ 0050 · 50 plazas","{w}-0001 ~ 0050 · 50 vagas","{w}-0001 ~ 0050 · 50 ที่นั่ง","{w}-0001 ~ 0050 · 50 kursi"],
 "dkt.wk3.so.mine": ["내 기록","My result","自分の記録","我的记录","我的記錄","Kết quả của tôi","Mi resultado","Meu resultado","ผลของฉัน","Hasil saya"],
 "dkt.wk3.so.mineN": ["{w} 도전 · #{n} · +{s}초","{w} · #{n} · +{s}s","{w}・#{n}・+{s}秒","{w}·#{n}·+{s}秒","{w}·#{n}·+{s}秒","{w} · #{n} · +{s} giây","{w} · #{n} · +{s}s","{w} · #{n} · +{s}s","{w} · #{n} · +{s} วินาที","{w} · #{n} · +{s} detik"],
 "dkt.wk3.so.miss": ["완판 직전에 놓쳤어요","Missed it right before sell-out","完売直前に逃しました","售罄前一刻错过","售罄前一刻錯過","Vuột ngay trước khi cháy vé","Se escapó justo antes del agotado","Perdi pouco antes de esgotar","พลาดก่อนหมดเพียงนิด","Lewat tepat sebelum habis"],
 "dkt.wk3.so.next": ["다음 주 한정 히든","Next week's hidden title","来週の限定ヒドゥン","下周限定隐藏","下週限定隱藏","Gelar ẩn tuần sau","Oculto de la próxima semana","Oculto da próxima semana","ฉายาลับสัปดาห์หน้า","Tersembunyi minggu depan"],
 "dkt.wk3.so.nextSub": ["{date} 20:00 OPEN · 선착순 50자리","{date} 20:00 OPEN · first 50 seats","{date} 20:00 OPEN・先着50席","{date} 20:00 OPEN·仅前50席","{date} 20:00 OPEN·僅前50席","{date} 20:00 OPEN · 50 suất đầu","{date} 20:00 OPEN · 50 plazas","{date} 20:00 OPEN · 50 vagas","{date} 20:00 OPEN · 50 ที่นั่งแรก","{date} 20:00 OPEN · 50 kursi"],
 "dkt.wk3.so.again": ["↺ 처음부터 다시","↺ Start over","↺ 最初からやり直す","↺ 从头再来","↺ 從頭再來","↺ Làm lại từ đầu","↺ Empezar de nuevo","↺ Começar de novo","↺ เริ่มใหม่","↺ Mulai lagi"],
 "dkt.wk3.so.note": ["완판된 주의 티켓만 이름이 열려요 · 다음 주는 다시 🔒 ??? 로 봉인돼요","Only sold-out weeks reveal the name · next week is sealed again as 🔒 ???","完売した週だけ名前が開きます・来週はまた🔒 ???で封印されます","只有售罄的周才公开名称·下周会再次以🔒 ???封印","只有售罄的週才公開名稱·下週會再次以🔒 ???封印","Chỉ tuần cháy vé mới công khai tên · tuần sau lại phong ấn 🔒 ???","Solo las semanas agotadas revelan el nombre · la próxima vuelve a 🔒 ???","Só semanas esgotadas revelam o nome · a próxima volta a 🔒 ???","เฉพาะสัปดาห์ที่หมดเกลี้ยงจึงเปิดชื่อ · สัปดาห์หน้าจะปิดผนึก 🔒 ??? อีกครั้ง","Hanya minggu yang habis yang membuka nama · minggu depan disegel lagi 🔒 ???"],
 # ---------- 시간 · 공통 ----------
 "dkt.wk3.t.d": ["일","d","日","天","天","ngày","d","d","วัน","hr"],
 "dkt.wk3.t.h": ["시간","h","時間","时","時","giờ","h","h","ชม.","jam"],
 "dkt.wk3.t.m": ["분","m","分","分","分","phút","min","min","นาที","mnt"],
 "dkt.wk3.t.s": ["초","s","秒","秒","秒","giây","s","s","วิ","dtk"],
 "dkt.wk3.t.open": ["{date} 20:00 OPEN · 한국 시간(KST)","{date} 20:00 OPEN · KST","{date} 20:00 OPEN・韓国時間(KST)","{date} 20:00 OPEN·韩国时间(KST)","{date} 20:00 OPEN·韓國時間(KST)","{date} 20:00 OPEN · giờ Hàn (KST)","{date} 20:00 OPEN · hora de Corea (KST)","{date} 20:00 OPEN · hora da Coreia (KST)","{date} 20:00 OPEN · เวลาเกาหลี (KST)","{date} 20:00 OPEN · waktu Korea (KST)"],
 "dkt.wk3.sealed": ["🔒 ???","🔒 ???","🔒 ???","🔒 ???","🔒 ???","🔒 ???","🔒 ???","🔒 ???","🔒 ???","🔒 ???"],
 "dkt.wk3.sealedNote": ["50자리가 차면 이름이 열려요","The name opens when all 50 seats are taken","50席が埋まると名前が公開されます","50席坐满后公开名称","50席坐滿後公開名稱","Đủ 50 suất thì tên được công khai","El nombre se abre al llenarse las 50 plazas","O nome abre quando as 50 vagas enchem","ชื่อจะเปิดเมื่อ 50 ที่นั่งเต็ม","Nama terbuka saat 50 kursi penuh"],
 "dkt.wk3.freeWon": ["0원","₩0","0ウォン","0韩元","0韓元","0 won","0 ₩","0 ₩","0 วอน","0 won"],
 "dkt.wk3.seatsTag": ["50자리","50 seats","50席","50席","50席","50 suất","50 plazas","50 vagas","50 ที่นั่ง","50 kursi"],
}

# 주차별 티켓 이름 — 도감(i18n-titles.js)과 같은 문구를 굿즈 화면에서도 그대로 쓰려고 함께 싣습니다.
WEEK_NAMES = {
 "W01": ["1호 시크릿 티켓","Secret Ticket No. 1","1番目のシークレットチケット","1号秘密门票","1號祕密門票","Vé Bí Mật Số 1","Ticket secreto N.º 1","Ingresso Secreto Nº 1","ตั๋วลับใบที่ 1","Tiket Rahasia No. 1"],
 "W02": ["시크릿 도토리","Secret Dotori","シークレットどんぐり","秘密橡果","祕密橡果","Dotori bí mật","Dotori secreto","Dotori secreto","โดโตริลับ","Dotori rahasia"],
 "W03": ["미드나잇 울프","Midnight Wolf","ミッドナイトウルフ","午夜之狼","午夜之狼","Sói nửa đêm","Lobo de medianoche","Lobo da meia-noite","หมาป่าเที่ยงคืน","Serigala tengah malam"],
 "W04": ["20시의 북극성","North Star of 8 p.m.","20時の北極星","20点的北极星","20點的北極星","Sao Bắc Đẩu 20 giờ","Estrella polar de las 20:00","Estrela polar das 20h","ดาวเหนือเวลา 20:00","Bintang utara jam 20.00"],
 "W05": ["한 발의 승부","One-shot showdown","一発勝負","一球定胜负","一球定勝負","Một phát định thắng thua","Duelo a un tiro","Duelo em um lance","ดวลนัดเดียว","Duel satu tembakan"],
 "W06": ["라칸의 황금 깃털","Rakan’s golden feather","ラカンの黄金の羽","洛的黄金羽毛","洛的黃金羽毛","Lông vàng của Rakan","La pluma dorada de Rakan","A pena dourada de Rakan","ขนทองของ Rakan","Bulu emas Rakan"],
 "W07": ["딮끼 수호단","Ddimbungi guardians","ディムブンイ守護団","Ddimbungi守护团","Ddimbungi守護團","Đội bảo vệ Ddimbungi","Guardianes Ddimbungi","Guardiões Ddimbungi","หน่วยพิทักษ์ Ddimbungi","Penjaga Ddimbungi"],
 "W08": ["딮붕이 점등식","Ddimbungi lighting ceremony","ディムブンイ点灯式","Ddimbungi点灯仪式","Ddimbungi點燈儀式","Lễ thắp sáng Ddimbungi","Ceremonia de luces Ddimbungi","Cerimônia de luzes Ddimbungi","พิธีจุดไฟ Ddimbungi","Upacara lampu Ddimbungi"],
 "W09": ["0초대의 전설","Legend of 0 seconds","0秒台の伝説","0秒的传说","0秒的傳說","Huyền thoại 0 giây","La leyenda del 0","A lenda dos 0 s","ตำนาน 0 วินาที","Legenda 0 detik"],
 "W10": ["꺾이지 않는 딮기심","Unbreakable DK spirit","折れないDKスピリット","不折的DK之心","不折的DK之心","Tinh thần DK không gục ngã","El espíritu DK que no se dobla","O espírito DK que não dobra","ใจ DK ที่ไม่ยอมหัก","Semangat DK yang tak patah"],
 "W11": ["황금 티켓의 주인","Owner of the golden ticket","黄金チケットの持ち主","黄金门票的主人","黃金門票的主人","Chủ nhân vé vàng","El dueño del ticket dorado","O dono do ingresso dourado","เจ้าของตั๋วทอง","Pemilik tiket emas"],
 "W12": ["디플러스 로스터 완전체","Dplus full roster","ディプラス・ロスター完全体","Dplus完整阵容","Dplus完整陣容","Đội hình Dplus đầy đủ","Plantilla completa de Dplus","Elenco completo da Dplus","ไลน์อัป Dplus ครบชุด","Roster lengkap Dplus"]
}

def main():
    root = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
    out = ['/* v3.64.0 — 🗓️ 주간 한정 히든 4단계 오픈런 문구(10개국어)',
           ' *  tools/build-weekly-i18n.py 가 만듭니다. 직접 고치지 말고 표를 고친 뒤 다시 생성하세요.',
           ' *  키 접두사 dkt.wk3.* — i18n.js 뒤에 실립니다. */',
           '(function (global) {',
           "  'use strict';",
           '  if (!global.I18N || !global.I18N.add) return;',
           '  global.I18N.add({']
    for li, code in enumerate(LANGS):
        out.append('    %s: {' % code)
        lines = []
        items = list(T.items()) + [('dkt.wt.' + wid, v) for wid, v in WEEK_NAMES.items()]
        for k, vals in items:
            v = vals[li]
            lines.append('      %s: %s' % (json.dumps(k, ensure_ascii=False), json.dumps(v, ensure_ascii=False)))
        out.append(',\n'.join(lines))
        out.append('    }' + (',' if li < len(LANGS) - 1 else ''))
    out.append('  });')
    out.append('})(window);')
    path = os.path.join(root, 'v362', 'i18n-weekly3.js')
    with open(path, 'w', encoding='utf-8') as f:
        f.write('\n'.join(out) + '\n')
    print('wrote', path, '×', len(T), 'keys ×', len(LANGS), 'langs')
    # 검증: 언어별 키 수 동일 · 빈 값 없음
    for k, vals in T.items():
        assert len(vals) == len(LANGS), k
        for v in vals:
            assert v.strip(), k

if __name__ == '__main__':
    main()
