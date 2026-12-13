/* 딮기 시그널 · 칭호 이름 10개국어 표 + 역매칭 (v3.65.4) — 자동 생성 파일
 *
 *  생성: node tools/build-titles-l10n.js      ← 손으로 고치지 마세요.
 *  원본: titles-data.js (칭호 101종 + 주간 한정 12주 · 한국어 이름·이모지)
 *        v362/i18n-titles.js (같은 칭호의 9개국어 이름)
 *
 *  왜 필요한가
 *   · 굿즈 오픈런 · 롤파크 티켓팅 랭킹의 칭호는 그 기록을 남긴 사람의 기기 언어 문구로 저장돼 왔습니다.
 *     그래서 베트남 팬 Yuu #1281 의 '🧘 Hoàn thành một phát' 가 한국어 화면 랭킹에도 그대로 보였습니다.
 *   · v3.65.4 부터는 저장할 때 칭호 ID(titleId)를 함께 남기고, 화면은 이 표로 지금 언어의 이름을 그립니다.
 *   · 이미 저장된 옛 기록(ID 없음)은 101종 × 10개국어 이름을 거꾸로 훑어 ID 를 찾아 지금 언어로 바꿉니다.
 *   · 표에 없는 문구(닉네임·자유 텍스트)는 절대 건드리지 않고 저장된 그대로 돌려줍니다.
 */

(function (global) {
  'use strict';

  /* 언어 순서 — 앱 전체와 같습니다(ko 가 맨 앞) */
  var LANGS = ['ko', 'en', 'ja', 'zh', 'tw', 'vi', 'es', 'pt', 'th', 'id'];

  /* 칭호 id → [ko, en, ja, zh, tw, vi, es, pt, th, id] */
  var NAMES = {
    "s101": ["딮붕이1", "DKBungi1", "DKBungi1", "DKBungi1", "DKBungi1", "DKBungi1", "DKBungi1", "DKBungi1", "DKBungi1", "DKBungi1"],
    "t001": ["도토리단 입단", "Dorotidan joined", "ドトリ団 入団", "加入橡子团", "加入橡實團", "Gia nhập Dorotidan", "Unirse a Dorotidan", "Entrar no Dorotidan", "เข้าร่วมโดโตริแดน", "Gabung Dorotidan"],
    "t002": ["풀스택 도토리", "Full-Stack Dotori", "フルスタックどんぐり", "满栈橡果", "滿棧橡果", "Dotori toàn năng", "Dotori full-stack", "Dotori full-stack", "โดโตริเต็มสแต็ก", "Dotori full-stack"],
    "t003": ["피끓카단 입단", "Pikkeulkkadan joined", "ピッカルカダン 入団", "加入Pikkeulkkadan", "加入Pikkeulkkadan", "Gia nhập Pikkeulkkadan", "Unirse a Pikkeulkkadan", "Entrar no Pikkeulkkadan", "เข้าร่วมพิกกึลคาดัน", "Gabung Pikkeulkkadan"],
    "t004": ["정글 3관왕", "Jungle triple crown", "ジャングル三冠王", "打野三冠王", "打野三冠王", "Vua rừng ba vương miện", "Triple corona de la jungla", "Tríplice coroa da selva", "แชมป์สามมงกุฎป่า", "Triple crown jungle"],
    "t005": ["쇼랑단 입단", "Showrangdan joined", "ショーラン団 入団", "加入Showrangdan", "加入Showrangdan", "Gia nhập Showrangdan", "Unirse a Showrangdan", "Entrar no Showrangdan", "เข้าร่วมโชรังดัน", "Gabung Showrangdan"],
    "t006": ["미드 종신 계약", "Mid laner lifetime contract", "ミッドの終身契約", "中路终身合约", "中路終身合約", "Hợp đồng trọn đời ở đường giữa", "Contrato vitalicio en el carril central", "Contrato vitalício no meio", "สัญญาตลอดชีพสายกลาง", "Kontrak seumur hidup di mid lane"],
    "t007": ["스매쉬 원딜 입덕", "Smash ADC fan origin", "スマッシュADC推しになった日", "成为Smash ADC粉丝", "成為Smash ADC粉絲", "Ngày mê Smash ADC", "Me hice fan de Smash ADC", "Virei fã do Smash ADC", "วันที่เป็นแฟน Smash ADC", "Jadi fan Smash ADC"],
    "t008": ["바텀 캐리 3관왕", "Bot carry triple crown", "ボットキャリー三冠王", "下路Carry三冠王", "下路Carry三冠王", "Vua carry đường dưới", "Triple corona del carry bot", "Tríplice coroa do carry bot", "แชมป์สามมงกุฎแครี่บอต", "Triple crown carry bot"],
    "t009": ["조용한 캐리 서폿", "The quiet carrying support", "静かにキャリーするサポート", "默默Carry的辅助", "默默Carry的輔助", "Hỗ trợ carry thầm lặng", "El soporte que carga en silencio", "O suporte que carrega em silêncio", "ซัพพอร์ตที่แครี่เงียบ ๆ", "Support yang carry diam-diam"],
    "t010": ["풀스택 서폿", "Full-Stack Support", "フルスタックサポート", "满栈辅助", "滿棧輔助", "Hỗ trợ toàn năng", "Soporte full-stack", "Suporte full-stack", "ซัพพอร์ตเต็มสแต็ก", "Support full-stack"],
    "t011": ["최애 첫 마킹", "First marking for your bias", "推しの初マーキング", "为最爱下第一笔印记", "為最愛下第一筆印記", "Dấu đầu tiên cho người mình mê", "Primera marca para tu favorito", "Primeira marca para o seu favorito", "ลายแรกให้คนที่รัก", "Tanda pertama untuk favoritmu"],
    "t012": ["5인 모두 최애", "All five are my bias", "5人全員が推し", "五个人都是我的最爱", "五個人都是我的最愛", "Cả năm đều là bias của tôi", "Los cinco son mis favoritos", "Os cinco são meus favoritos", "ทั้งห้าคนคือที่รักของฉัน", "Kelimanya favoritku"],
    "t013": ["5인 올응원", "All-5 support", "5人フル応援", "五人全员应援", "五人全員應援", "Cổ vũ cả năm người", "Apoyo a los cinco", "Torcida pelos cinco", "เชียร์ครบทั้งห้าคน", "Dukung kelimanya"],
    "t014": ["메시지북 5권 도장 꾹", "Stamped all 5 message books", "メッセージブック5冊にスタンプ", "五本留言册都盖章", "五本留言冊都蓋章", "Đóng dấu cả 5 cuốn sổ lưu bút", "Sellé los 5 libros de mensajes", "Carimbei os 5 livros de mensagens", "ประทับตราครบทั้ง 5 เล่ม", "Cap kelima buku pesan"],
    "t015": ["환승 금지 구역", "No team-hopping zone", "チーム乗り換え禁止エリア", "禁止换队区", "禁止換隊區", "Khu cấm đổi đội", "Zona sin cambio de equipo", "Zona sem trocar de time", "โซนห้ามย้ายทีม", "Zona dilarang ganti tim"],
    "t016": ["도란 × 쇼메이커 · 0722즈", "Doran × ShowMaker · 0722s", "ドラン × ショーメーカー · 0722ズ", "Doran × ShowMaker · 0722组合", "Doran × ShowMaker · 0722組合", "Doran × ShowMaker · cặp 0722", "Doran × ShowMaker · los 0722", "Doran × ShowMaker · os 0722", "Doran × ShowMaker · สาย 0722", "Doran × ShowMaker · 0722"],
    "t017": ["쇼메이커 × 스매쉬 · 낭만 잔류 듀오", "ShowMaker × Smash · Romantic duo who stayed", "ショーメーカー × スマッシュ · 浪漫残留デュオ", "ShowMaker × Smash · 浪漫留队双人组", "ShowMaker × Smash · 浪漫留隊雙人組", "ShowMaker × Smash · cặp đôi ở lại vì tình cảm", "ShowMaker × Smash · dúo romántico que se quedó", "ShowMaker × Smash · dupla romântica que ficou", "ShowMaker × Smash · คู่หูโรแมนติกที่อยู่ต่อ", "ShowMaker × Smash · duo romantis yang bertahan"],
    "t018": ["카나비 × 딜라이트 · 한솥밥 운영 라인", "Kanavi × Delight · Same-team synergy line", "カナビ × デライト · 同じ釜の飯ライン", "Kanavi × Delight · 同队默契线", "Kanavi × Delight · 同隊默契線", "Kanavi × Delight · cặp đấu cùng đội ăn cơm chung", "Kanavi × Delight · línea de compenetración", "Kanavi × Delight · linha de entrosamento", "Kanavi × Delight · ไลน์ประสานงานร่วมทีม", "Kanavi × Delight · lini sinergi satu tim"],
    "t019": ["도란 × 카나비 · 돌고 돌아 상체", "Doran × Kanavi · Top side reunited", "ドラン × カナビ · 巡り巡ってトップサイド", "Doran × Kanavi · 兜兜转转的上半区", "Doran × Kanavi · 兜兜轉轉的上半區", "Doran × Kanavi · đường trên tái hợp", "Doran × Kanavi · la parte superior se reúne", "Doran × Kanavi · top side reunido", "Doran × Kanavi · ครึ่งบนกลับมาเจอกัน", "Doran × Kanavi · top side bersatu lagi"],
    "t020": ["스매쉬 × 딜라이트 · 27 뉴 바텀", "Smash × Delight · 2027 New Bot duo", "スマッシュ × デライト · 2027新ボットデュオ", "Smash × Delight · 2027全新下路双人组", "Smash × Delight · 2027全新下路雙人組", "Smash × Delight · cặp bot mới 2027", "Smash × Delight · nueva pareja bot 2027", "Smash × Delight · nova dupla bot 2027", "Smash × Delight · คู่บอตใหม่ปี 2027", "Smash × Delight · duo bot baru 2027"],
    "t021": ["도토리단 최고참", "Dorotidan veteran", "ドトリ団 最古参", "橡子团元老", "橡實團元老", "Kỳ cựu Dorotidan", "Veterano de Dorotidan", "Veterano do Dorotidan", "รุ่นพี่โดโตริแดน", "Veteran Dorotidan"],
    "t022": ["협곡의 정글러", "Jungler of the Rift", "峡谷のジャングラー", "峡谷打野", "峽谷打野", "Người đi rừng của Summoner’s Rift", "Jungla de la Grieta", "Jungler da Fenda", "นักป่าหุบเขา", "Jungler Summoner’s Rift"],
    "t023": ["쇼랑단 에이스", "Showrangdan ace", "ショーラン団エース", "Showrangdan王牌", "Showrangdan王牌", "Át chủ bài Showrangdan", "As de Showrangdan", "Ás do Showrangdan", "เอซโชรังดัน", "Ace Showrangdan"],
    "t024": ["바텀 캐리 마스터", "Bot carry master", "ボットキャリーマスター", "下路Carry大师", "下路Carry大師", "Bậc thầy carry đường dưới", "Maestro del carry bot", "Mestre do carry bot", "ปรมาจารย์แครี่บอต", "Master carry bot"],
    "t025": ["든든한 바텀 서폿", "Steady bot support", "頼れるボットサポート", "可靠的下路辅助", "可靠的下路輔助", "Hỗ trợ đường dưới vững chắc", "Soporte bot confiable", "Suporte bot confiável", "ซัพพอร์ตบอตที่ไว้ใจได้", "Support bot yang andal"],
    "t026": ["부정출발 딮붕이", "False-start Ddimbungi", "フライング ディムブンイ", "抢跑Ddimbungi", "搶跑Ddimbungi", "Ddimbungi xuất phát sớm", "Ddimbungi adelantado", "Ddimbungi adiantado", "Ddimbungi ออกตัวก่อน", "Ddimbungi start duluan"],
    "t027": ["지갑은 무사", "Wallet survived", "財布は無事", "钱包平安", "錢包平安", "Ví vẫn an toàn", "La cartera sobrevivió", "A carteira sobreviveu", "กระเป๋าตังค์รอด", "Dompet selamat"],
    "t028": ["결제창 앞의 이별", "Breakup at checkout", "決済画面の前での別れ", "结账前的告别", "結帳前的告別", "Chia tay trước màn thanh toán", "Ruptura ante el pago", "Separação na hora do pagamento", "ร่ำลาหน้าจอชำระเงิน", "Perpisahan di layar bayar"],
    "t029": ["목표 싹쓸이", "Clean sweep of your goal", "目標を総なめ", "目标全扫", "目標全掃", "Quét sạch mục tiêu", "Barrido de tu objetivo", "Objetivo completo", "กวาดเป้าหมายครบ", "Sapu bersih target"],
    "t030": ["포도알의 눈물", "Tears of the seat dot", "ぶどう粒の涙", "葡萄粒的眼泪", "葡萄粒的眼淚", "Nước mắt hạt nho", "Lágrimas del asiento", "Lágrimas do assento", "น้ำตาหมุดที่นั่ง", "Air mata titik kursi"],
    "t031": ["드디어 내 차례", "Finally, my turn", "やっと僕の番", "终于轮到我了", "終於輪到我了", "Cuối cùng cũng đến lượt tôi", "Por fin es mi turno", "Finalmente é minha vez", "ในที่สุดก็ถึงตาฉัน", "Akhirnya giliranku"],
    "t032": ["롤파크 1열 예약자", "LoL Park front-row booker", "LoL PARK 1列予約者", "LoL Park首排预订者", "LoL Park首排預訂者", "Người đặt ghế đầu LoL Park", "Reserva de primera fila en LoL Park", "Reserva da primeira fila do LoL Park", "ผู้จองแถวหน้า LoL Park", "Pemesan baris depan LoL Park"],
    "t033": ["지옥 1회차 생존", "Survived Hell once", "地獄1回目を生き延びた", "地狱第一轮生存", "地獄第一輪生存", "Sống sót Địa ngục lần đầu", "Sobreviví al Infierno una vez", "Sobrevivi ao Inferno uma vez", "รอดนรกครั้งแรก", "Selamat dari Neraka sekali"],
    "t034": ["취소분 스나이퍼", "Restock sniper", "キャンセル分スナイパー", "回流库存狙击手", "回流庫存狙擊手", "Xạ thủ săn hàng hoàn", "Francotirador de reposiciones", "Sniper de reposição", "มือปืนของคืนสต็อก", "Sniper stok kembali"],
    "t035": ["정각 저격수", "Top-of-the-hour sniper", "定刻スナイパー", "整点狙击手", "整點狙擊手", "Xạ thủ đúng giờ", "Francotirador de la hora en punto", "Sniper da hora exata", "มือปืนตรงเวลา", "Sniper tepat jam"],
    "t036": ["불굴의 딮붕이", "Unbreakable Ddimbungi", "不屈のディムブンイ", "不屈Ddimbungi", "不屈Ddimbungi", "Ddimbungi bất khuất", "Ddimbungi incansable", "Ddimbungi incansável", "Ddimbungi ผู้ไม่ยอมแพ้", "Ddimbungi pantang menyerah"],
    "t037": ["지문 닳는 중", "Fingerprint wearing out", "指紋がすり減り中", "指纹快磨没了", "指紋快磨沒了", "Mòn cả vân tay", "La huella se desgasta", "A digital está gastando", "ลายนิ้วมือเริ่มสึก", "Sidik jari menipis"],
    "t038": ["0.10초의 전설", "Legend of 0.10 seconds", "0.10秒の伝説", "0.10秒的传说", "0.10秒的傳說", "Huyền thoại 0,10 giây", "La leyenda de los 0,10 s", "A lenda dos 0,10 s", "ตำนาน 0.10 วินาที", "Legenda 0,10 detik"],
    "t039": ["오픈런 그랜드슬램", "Open-run grand slam", "開店ダッシュ・グランドスラム", "抢购大满贯", "搶購大滿貫", "Grand Slam săn hàng", "Grand slam de lanzamiento", "Grand slam de lançamento", "แกรนด์สแลมแย่งซื้อ", "Grand slam peluncuran"],
    "t040": ["이선좌 3연타", "Three taken seats in a row", "座席取りられ3連打", "连撞三次已被选", "連撞三次已被選", "Ba lần ghế đã có người", "Tres asientos ocupados seguidos", "Três assentos ocupados seguidos", "เจอที่นั่งถูกจองสามครั้งติด", "Tiga kursi sudah diambil berturut-turut"],
    "t041": ["포도알 미아", "Lost seat dot", "ぶどう粒の迷子", "葡萄粒迷路", "葡萄粒迷路", "Hạt nho lạc lối", "Punto de asiento perdido", "Ponto de assento perdido", "หมุดที่นั่งหลงทาง", "Titik kursi tersesat"],
    "t042": ["대기열 붙박이", "Queue stayer", "待機列の常連", "排队钉子户", "排隊釘子戶", "Thường trú hàng chờ", "Residente de la cola", "Morador da fila", "ขาประจำคิว", "Penghuni antrean"],
    "t043": ["예매 취소 3초 전", "3 seconds before the deadline", "予約キャンセル3秒前", "订票取消前3秒", "訂票取消前3秒", "3 giây trước khi hết hạn", "3 segundos antes del cierre", "3 segundos antes do limite", "3 วินาทีก่อนหมดเวลา", "3 detik sebelum batas"],
    "t044": ["플렉스 장바구니", "Flex cart", "フレックスカート", "炫富购物车", "炫富購物車", "Giỏ hàng flex", "Carrito flex", "Carrinho flex", "ตะกร้า flex", "Keranjang flex"],
    "t045": ["타임아웃 단골", "Timeout regular", "タイムアウト常連", "超时常客", "逾時常客", "Khách quen timeout", "Cliente del tiempo agotado", "Cliente do timeout", "ขาประจำหมดเวลา", "Langganan timeout"],
    "t046": ["새로고침 30연타", "30 refreshes", "更新30連打", "连点刷新30次", "連點重新整理30次", "30 lần làm mới", "30 recargas", "30 recarregamentos", "รีเฟรช 30 ครั้ง", "30 kali muat ulang"],
    "t047": ["장바구니 출입금지", "Cart entry banned", "カート出入り禁止", "禁止进购物车", "禁止進購物車", "Cấm vào giỏ hàng", "Prohibido el carrito", "Proibido no carrinho", "ห้ามเข้าตะกร้า", "Dilarang masuk keranjang"],
    "t048": ["오픈런 100판", "100 open-run rounds", "開店ダッシュ100戦", "抢购100局", "搶購100局", "100 ván săn hàng", "100 rondas de lanzamiento", "100 rodadas de lançamento", "แย่งซื้อครบ 100 รอบ", "100 ronde peluncuran"],
    "t049": ["11시 59분 59초", "11:59:59", "11時59分59秒", "11时59分59秒", "11時59分59秒", "11:59:59", "11:59:59", "11:59:59", "11:59:59", "11:59:59"],
    "t050": ["서버 시간 동기화", "Server time synced", "サーバー時刻同期", "服务器时间同步", "伺服器時間同步", "Đồng bộ giờ máy chủ", "Hora del servidor sincronizada", "Hora do servidor sincronizada", "ซิงก์เวลาเซิร์ฟเวอร์", "Waktu server tersinkron"],
    "t051": ["침착한 손", "Calm hands", "落ち着いた手", "冷静的手", "冷靜的手", "Bàn tay bình tĩnh", "Manos tranquilas", "Mãos calmas", "มือที่นิ่ง", "Tangan tenang"],
    "t052": ["만원의 행복", "Small-budget joy", "1万ウォンの幸せ", "万元韩币的幸福", "萬元韓幣的幸福", "Hạnh phúc 10.000 won", "La felicidad de 10.000 wones", "A felicidade de 10.000 wones", "ความสุขหลักหมื่นวอน", "Bahagia 10 ribu won"],
    "t053": ["사이즈 타협러", "Size compromiser", "サイズ妥協派", "尺码妥协党", "尺寸妥協黨", "Người thỏa hiệp size", "El que cede con la talla", "O que cede no tamanho", "สายประนีประนอมไซซ์", "Si tukang kompromi ukuran"],
    "t054": ["손이 미끄러졌다", "My hand slipped", "手が滑った", "手滑了", "手滑了", "Trượt tay", "Se me resbaló la mano", "A mão escorregou", "มือลั่น", "Tangan kepleset"],
    "t055": ["딮기 굿즈 컬렉터", "DK merch collector", "DKグッズコレクター", "DK周边收藏家", "DK周邊收藏家", "Nhà sưu tầm merch DK", "Coleccionista de merch DK", "Colecionador de merch DK", "นักสะสมสินค้า DK", "Kolektor merch DK"],
    "t056": ["오픈런 올클리어", "Open-run all clear", "開店ダッシュ全クリア", "抢购全通关", "搶購全通關", "Hoàn thành săn hàng", "Lanzamiento al 100 %", "Lançamento completo", "แย่งซื้อครบทุกอย่าง", "Peluncuran tuntas"],
    "t057": ["칭호 고인물", "Title veteran", "称号の古参", "称号老手", "稱號老手", "Lão làng danh hiệu", "Veterano de títulos", "Veterano de títulos", "รุ่นเก๋าแห่งฉายา", "Veteran gelar"],
    "t058": ["인생 첫 칭호", "First title of my life", "人生初の称号", "人生第一个称号", "人生第一個稱號", "Danh hiệu đầu tiên trong đời", "El primer título de mi vida", "O primeiro título da minha vida", "ฉายาแรกในชีวิต", "Gelar pertama seumur hidup"],
    "t059": ["칭호 수집가", "Title collector", "称号コレクター", "称号收藏家", "稱號收藏家", "Nhà sưu tầm danh hiệu", "Coleccionista de títulos", "Colecionador de títulos", "นักสะสมฉายา", "Kolektor gelar"],
    "t060": ["도카쇼스딜 풀컬렉션", "Full five-player collection", "5人フルコレクション", "五人全套收藏", "五人全套收藏", "Bộ sưu tập đủ 5 người", "Colección completa de los cinco", "Coleção completa dos cinco", "คอลเลกชันครบทั้งห้า", "Koleksi lengkap kelimanya"],
    "t061": ["첫 편지 세 번 지움", "Love letter, erased three times", "初めての手紙を3回消した", "第一封信删了三次", "第一封信刪了三次", "Lá thư đầu xóa ba lần", "Primera carta borrada tres veces", "Primeira carta apagada três vezes", "จดหมายแรกที่ลบสามครั้ง", "Surat pertama dihapus tiga kali"],
    "t062": ["7일 연속 응원", "7-day cheer streak", "7日連続応援", "连续应援7天", "連續應援7天", "Cổ vũ 7 ngày liên tiếp", "7 días seguidos de ánimo", "7 dias seguidos de torcida", "เชียร์ต่อเนื่อง 7 วัน", "Sorakan 7 hari berturut"],
    "t063": ["응원 100연타", "100 cheers", "応援100連打", "应援100连击", "應援100連擊", "100 lần cổ vũ", "100 ánimos", "100 torcidas", "เชียร์ 100 ครั้ง", "100 sorakan"],
    "t064": ["응원가 DJ", "Cheer song DJ", "応援歌DJ", "应援曲DJ", "應援曲DJ", "DJ nhạc cổ vũ", "DJ de canciones de ánimo", "DJ de músicas de torcida", "ดีเจเพลงเชียร์", "DJ lagu sorakan"],
    "t065": ["오늘의 질문 단골", "Question of the day regular", "今日の質問の常連", "今日问题常客", "今日問題常客", "Khách quen câu hỏi hôm nay", "Asiduo a la pregunta del día", "Cliente da pergunta do dia", "ขาประจำคำถามวันนี้", "Langganan pertanyaan hari ini"],
    "t066": ["오늘의 테마는?", "What’s today’s theme?", "今日のテーマは？", "今天的主题是？", "今天的主題是？", "Hôm nay chủ đề gì?", "¿Tema de hoy?", "Tema de hoje?", "วันนี้ธีมอะไร?", "Tema hari ini?"],
    "t067": ["알림 담당", "Notification duty", "通知担当", "通知担当", "通知擔當", "Người phụ trách thông báo", "Encargado de avisos", "Responsável pelos avisos", "ผู้ดูแลการแจ้งเตือน", "Petugas notifikasi"],
    "t068": ["경기일 텐션 MAX", "Match-day max hype", "試合日のテンションMAX", "比赛日兴奋MAX", "比賽日興奮MAX", "Hứng khởi ngày thi đấu tối đa", "Emoción máxima en día de partido", "Hype máximo em dia de jogo", "ตื่นเต้นสุดในวันแข่ง", "Semangat maksimal hari tanding"],
    "t069": ["팬 응원 한 바퀴", "Full fan cheer lap", "ファン応援一周", "粉丝应援一整圈", "粉絲應援一整圈", "Một vòng cổ vũ", "Una vuelta completa de ánimo", "Uma volta completa de torcida", "เชียร์ครบหนึ่งรอบ", "Satu putaran sorakan"],
    "t070": ["경기 알림 ON", "Match alert ON", "試合通知ON", "比赛通知ON", "比賽通知ON", "Bật thông báo trận", "Aviso de partido ON", "Aviso de jogo ON", "เปิดแจ้งเตือนแมตช์", "Notifikasi tanding ON"],
    "t071": ["3연전 본방 사수", "Watch all three live", "3連戦リアタイ", "三连战看直播", "三連戰看直播", "Xem trực tiếp cả 3 trận", "Ver los tres en directo", "Assistir aos três ao vivo", "ดูสดครบสามแมตช์", "Nonton ketiganya live"],
    "t072": ["우승 기념일 챙김", "Remembering the title day", "優勝記念日を祝う", "记得夺冠纪念日", "記得奪冠紀念日", "Nhớ ngày vô địch", "Recordar el aniversario del título", "Lembrar o aniversário do título", "จำวันครบรอบแชมป์", "Mengingat hari juara"],
    "t073": ["하이라이트 정주행", "Highlight binge", "ハイライト一気見", "高光连看", "精華連看", "Cày highlight", "Maratón de highlights", "Maratona de melhores momentos", "ดูไฮไลต์รวด", "Maraton highlight"],
    "t074": ["풀경기 관람러", "Full-match watcher", "フルマッチ観戦派", "全场回放党", "全場回放黨", "Người xem trọn trận", "Espectador de partidos completos", "Espectador de partidas completas", "สายดูแมตช์เต็ม", "Penonton full match"],
    "t075": ["전적 체크는 습관", "Match history habit", "戦績チェックは習慣", "看战绩成习惯", "看戰績成習慣", "Thói quen xem lịch sử đấu", "El hábito de mirar estadísticas", "O hábito de ver estatísticas", "นิสัยเช็กสถิติ", "Kebiasaan cek statistik"],
    "t076": ["라인전 지표 분석", "Laning stats analyst", "レーン戦指標アナリスト", "对线数据分析师", "對線數據分析師", "Chuyên gia chỉ số đi đường", "Analista de datos de línea", "Analista de dados de rota", "นักวิเคราะห์สถิติเลน", "Analis statistik lane"],
    "t077": ["공식경기 5연승 목격", "Witnessed a 5-game win streak", "公式戦5連勝を目撃", "见证官方赛5连胜", "見證官方賽5連勝", "Chứng kiến 5 trận thắng liên tiếp", "Presencié 5 victorias seguidas", "Presenciei 5 vitórias seguidas", "ได้เห็นชนะ 5 นัดติด", "Menyaksikan 5 kemenangan beruntun"],
    "t078": ["메시지북 5권 완주", "Finished all 5 message books", "メッセージブック5冊制覇", "五本留言册全完成", "五本留言冊全完成", "Hoàn thành cả 5 cuốn sổ", "Terminé los 5 libros", "Terminei os 5 livros", "ครบทั้ง 5 เล่ม", "Tuntaskan kelima buku"],
    "t079": ["메시지북 주접러", "Message-book doting fan", "メッセージブックの熱血ファン", "留言册痴情粉", "留言冊癡情粉", "Fan cuồng sổ lưu bút", "Fan empalagoso del libro", "Fã apaixonado do livro", "แฟนคลับสายเขียนยาว", "Fan lebay buku pesan"],
    "t080": ["설문 3회 참여", "Took 3 surveys", "アンケート3回参加", "参与3次问卷", "參與3次問卷", "Tham gia 3 khảo sát", "Participé en 3 encuestas", "Participei de 3 enquetes", "ตอบแบบสอบถาม 3 ครั้ง", "Ikut 3 survei"],
    "t081": ["설문 아이디어왕", "Survey idea king", "アンケートのアイデア王", "问卷点子王", "問卷點子王", "Vua ý tưởng khảo sát", "Rey de las ideas en encuestas", "Rei das ideias em enquetes", "ราชาไอเดียแบบสอบถาม", "Raja ide survei"],
    "t082": ["7일 개근", "7-day attendance", "7日皆勤", "7天全勤", "7天全勤", "Điểm danh 7 ngày", "Asistencia de 7 días", "Presença de 7 dias", "เข้าใช้งานครบ 7 วัน", "Hadir 7 hari"],
    "t083": ["아침 7시 응원", "7 a.m. cheer", "朝7時の応援", "早上7点应援", "早上7點應援", "Cổ vũ 7 giờ sáng", "Ánimo de las 7 a.m.", "Torcida das 7 da manhã", "เชียร์ตอน 7 โมงเช้า", "Sorakan jam 7 pagi"],
    "t084": ["생일 축하 1초컷", "Birthday cheer in 1 second", "誕生日お祝い1秒", "生日祝福1秒搞定", "生日祝福1秒搞定", "Chúc sinh nhật 1 giây", "Felicidades en 1 segundo", "Parabéns em 1 segundo", "อวยพรวันเกิด 1 วินาที", "Ucapan ulang tahun 1 detik"],
    "t085": ["3연속 풀매수", "3 buys in a row", "3連続フル買い", "连续三次全买", "連續三次全買", "Mua liên tiếp 3 lần", "3 compras seguidas", "3 compras seguidas", "ซื้อติดกัน 3 ครั้ง", "Beli 3 kali berturut"],
    "t086": ["오픈런 50판 클럽", "50 open-run club", "開店ダッシュ50戦クラブ", "抢购50局俱乐部", "搶購50局俱樂部", "Câu lạc bộ 50 ván", "Club de las 50 rondas", "Clube das 50 rodadas", "คลับ 50 รอบ", "Klub 50 ronde"],
    "t087": ["30일 개근상", "30-day attendance award", "30日皆勤賞", "30天全勤奖", "30天全勤獎", "Giải điểm danh 30 ngày", "Premio de 30 días", "Prêmio de 30 dias", "รางวัลเข้าใช้งาน 30 วัน", "Penghargaan hadir 30 hari"],
    "t088": ["프레임 단위 분석관", "Frame-by-frame analyst", "フレーム単位の分析官", "逐帧分析师", "逐幀分析師", "Nhà phân tích từng khung hình", "Analista fotograma a fotograma", "Analista quadro a quadro", "นักวิเคราะห์ระดับเฟรม", "Analis per frame"],
    "t089": ["협곡 CCTV", "Rift CCTV", "峡谷CCTV", "峡谷监控", "峽谷監控", "CCTV Summoner’s Rift", "CCTV de la Grieta", "CCTV da Fenda", "กล้องวงจรปิดหุบเขา", "CCTV Summoner’s Rift"],
    "t090": ["원샷 클리어", "One-shot clear", "ワンショットクリア", "一击通关", "一擊通關", "Hoàn thành một phát", "Victoria de un solo tiro", "Vitória de um só golpe", "จบในครั้งเดียว", "Tuntas sekali klik"],
    "t091": ["서렌 거절", "Surrender refused", "降参拒否", "拒绝投降", "拒絕投降", "Từ chối đầu hàng", "Rendición rechazada", "Desistência recusada", "ปฏิเสธยอมแพ้", "Menolak menyerah"],
    "t092": ["한 판만 하고 잘게", "Just one more game", "1戦だけして寝る", "再打一局就睡", "再打一局就睡", "Thêm một ván rồi ngủ", "Una partida más y duermo", "Mais uma partida e durmo", "อีกเกมเดียวแล้วนอน", "Satu game lagi lalu tidur"],
    "t093": ["다섯 명 다 내 편", "All five on my side", "5人みんな味方", "五个人都是我的人", "五個人都是我的人", "Cả năm đều về phe tôi", "Los cinco de mi lado", "Os cinco do meu lado", "ทั้งห้าอยู่ข้างฉัน", "Kelimanya di pihakku"],
    "t094": ["인간 초시계", "Human stopwatch", "人間ストップウォッチ", "人肉秒表", "人肉碼表", "Đồng hồ bấm giây sống", "Cronómetro humano", "Cronômetro humano", "นาฬิกาจับเวลามนุษย์", "Stopwatch manusia"],
    "t095": ["결제창 앞 3연속", "Three in a row before checkout", "決済画面の前で3連続", "结账前连续三次", "結帳前連續三次", "Ba lần liên tiếp trước thanh toán", "Tres seguidas antes del pago", "Três seguidas antes do pagamento", "สามครั้งติดหน้าจอชำระเงิน", "Tiga kali berturut sebelum bayar"],
    "t096": ["데이터 기반 오픈런", "Data-driven open run", "データ重視の開店ダッシュ", "数据驱动的抢购", "數據驅動的搶購", "Săn hàng dựa trên dữ liệu", "Lanzamiento basado en datos", "Lançamento baseado em dados", "แย่งซื้อด้วยข้อมูล", "Peluncuran berbasis data"],
    "t097": ["연습 5번, 실전 1번", "Practice 5, live 1", "練習5回、実戦1回", "练习5次，实战1次", "練習5次，實戰1次", "Luyện 5, thực chiến 1", "Práctica 5, real 1", "Treino 5, real 1", "ซ้อม 5 แข่งจริง 1", "Latihan 5, live 1"],
    "t098": ["새벽 3시의 딮붕이", "Ddimbungi at 3 a.m.", "午前3時のディムブンイ", "凌晨3点的Ddimbungi", "凌晨3點的Ddimbungi", "Ddimbungi lúc 3 giờ sáng", "Ddimbungi a las 3 a.m.", "Ddimbungi às 3 da manhã", "Ddimbungi ตอนตี 3", "Ddimbungi jam 3 pagi"],
    "t099": ["숨은 칭호 사냥꾼", "Hidden title hunter", "隠れ称号ハンター", "隐藏称号猎人", "隱藏稱號獵人", "Thợ săn danh hiệu ẩn", "Cazador de títulos ocultos", "Caçador de títulos ocultos", "นักล่าฉายาซ่อนเร้น", "Pemburu gelar tersembunyi"],
    "t100": ["100일 개근", "100-day attendance", "100日皆勤", "100天全勤", "100天全勤", "Điểm danh 100 ngày", "Asistencia de 100 días", "Presença de 100 dias", "เข้าใช้งานครบ 100 วัน", "Hadir 100 hari"],
    "W01": ["1호 시크릿 티켓", "Secret Ticket No. 1", "1番目のシークレットチケット", "1号秘密门票", "1號祕密門票", "Vé Bí Mật Số 1", "Ticket secreto N.º 1", "Ingresso Secreto Nº 1", "ตั๋วลับใบที่ 1", "Tiket Rahasia No. 1"],
    "W02": ["시크릿 도토리", "Secret Dotori", "シークレットどんぐり", "秘密橡果", "祕密橡果", "Dotori bí mật", "Dotori secreto", "Dotori secreto", "โดโตริลับ", "Dotori rahasia"],
    "W03": ["미드나잇 울프", "Midnight Wolf", "ミッドナイトウルフ", "午夜之狼", "午夜之狼", "Sói nửa đêm", "Lobo de medianoche", "Lobo da meia-noite", "หมาป่าเที่ยงคืน", "Serigala tengah malam"],
    "W04": ["20시의 북극성", "North Star of 8 p.m.", "20時の北極星", "20点的北极星", "20點的北極星", "Sao Bắc Đẩu 20 giờ", "Estrella polar de las 20:00", "Estrela polar das 20h", "ดาวเหนือเวลา 20:00", "Bintang utara jam 20.00"],
    "W05": ["한 발의 승부", "One-shot showdown", "一発勝負", "一球定胜负", "一球定勝負", "Một phát định thắng thua", "Duelo a un tiro", "Duelo em um lance", "ดวลนัดเดียว", "Duel satu tembakan"],
    "W06": ["라칸의 황금 깃털", "Rakan’s golden feather", "ラカンの黄金の羽", "洛的黄金羽毛", "洛的黃金羽毛", "Lông vàng của Rakan", "La pluma dorada de Rakan", "A pena dourada de Rakan", "ขนทองของ Rakan", "Bulu emas Rakan"],
    "W07": ["딮끼 수호단", "Ddimbungi guardians", "ディムブンイ守護団", "Ddimbungi守护团", "Ddimbungi守護團", "Đội bảo vệ Ddimbungi", "Guardianes Ddimbungi", "Guardiões Ddimbungi", "หน่วยพิทักษ์ Ddimbungi", "Penjaga Ddimbungi"],
    "W08": ["딮붕이 점등식", "Ddimbungi lighting ceremony", "ディムブンイ点灯式", "Ddimbungi点灯仪式", "Ddimbungi點燈儀式", "Lễ thắp sáng Ddimbungi", "Ceremonia de luces Ddimbungi", "Cerimônia de luzes Ddimbungi", "พิธีจุดไฟ Ddimbungi", "Upacara lampu Ddimbungi"],
    "W09": ["0초대의 전설", "Legend of 0 seconds", "0秒台の伝説", "0秒的传说", "0秒的傳說", "Huyền thoại 0 giây", "La leyenda del 0", "A lenda dos 0 s", "ตำนาน 0 วินาที", "Legenda 0 detik"],
    "W10": ["꺾이지 않는 딮기심", "Unbreakable DK spirit", "折れないDKスピリット", "不折的DK之心", "不折的DK之心", "Tinh thần DK không gục ngã", "El espíritu DK que no se dobla", "O espírito DK que não dobra", "ใจ DK ที่ไม่ยอมหัก", "Semangat DK yang tak patah"],
    "W11": ["황금 티켓의 주인", "Owner of the golden ticket", "黄金チケットの持ち主", "黄金门票的主人", "黃金門票的主人", "Chủ nhân vé vàng", "El dueño del ticket dorado", "O dono do ingresso dourado", "เจ้าของตั๋วทอง", "Pemilik tiket emas"],
    "W12": ["디플러스 로스터 완전체", "Dplus full roster", "ディプラス・ロスター完全体", "Dplus完整阵容", "Dplus完整陣容", "Đội hình Dplus đầy đủ", "Plantilla completa de Dplus", "Elenco completo da Dplus", "ไลน์อัป Dplus ครบชุด", "Roster lengkap Dplus"]
  };

  /* 칭호 id → 이모지 (랭킹 배지는 '이모지 + 지금 언어 이름') */
  var EMOJI = {
    "s101": "🚗",
    "t001": "🐿️",
    "t002": "🌰",
    "t003": "🌶️",
    "t004": "👑",
    "t005": "✨",
    "t006": "🏆",
    "t007": "🏹",
    "t008": "💥",
    "t009": "🛡️",
    "t010": "💎",
    "t011": "🚄",
    "t012": "🎨",
    "t013": "🏟️",
    "t014": "📸",
    "t015": "🍀",
    "t016": "🎂",
    "t017": "⚔️",
    "t018": "🧭",
    "t019": "🔥",
    "t020": "🎇",
    "t021": "🌳",
    "t022": "🏛️",
    "t023": "⭐",
    "t024": "🏵️",
    "t025": "🧿",
    "t026": "🏃",
    "t027": "💸",
    "t028": "🥲",
    "t029": "🎯",
    "t030": "🫠",
    "t031": "🥹",
    "t032": "🎟️",
    "t033": "🌋",
    "t034": "🦅",
    "t035": "⚡",
    "t036": "💦",
    "t037": "🖐️",
    "t038": "⏱️",
    "t039": "🥇",
    "t040": "😭",
    "t041": "🍇",
    "t042": "🪑",
    "t043": "⏳",
    "t044": "🧾",
    "t045": "📶",
    "t046": "🔁",
    "t047": "🛒",
    "t048": "👟",
    "t049": "🌅",
    "t050": "⏲️",
    "t051": "🧊",
    "t052": "🎪",
    "t053": "🧦",
    "t054": "📦",
    "t055": "👕",
    "t056": "🎖️",
    "t057": "🐾",
    "t058": "🐣",
    "t059": "🦔",
    "t060": "🌈",
    "t061": "💌",
    "t062": "💞",
    "t063": "❤️",
    "t064": "🎧",
    "t065": "🎓",
    "t066": "🖌️",
    "t067": "🔔",
    "t068": "📅",
    "t069": "📣",
    "t070": "⏰",
    "t071": "🥁",
    "t072": "🎉",
    "t073": "📺",
    "t074": "🎬",
    "t075": "🧐",
    "t076": "📈",
    "t077": "🏅",
    "t078": "📚",
    "t079": "📖",
    "t080": "🗳️",
    "t081": "💡",
    "t082": "📆",
    "t083": "☀️",
    "t084": "🎈",
    "t085": "🧨",
    "t086": "🪖",
    "t087": "🎒",
    "t088": "👀",
    "t089": "🔍",
    "t090": "🧘",
    "t091": "🏳️",
    "t092": "🌙",
    "t093": "🎮",
    "t094": "🧬",
    "t095": "🚪",
    "t096": "📊",
    "t097": "🧪",
    "t098": "🦉",
    "t099": "🎁",
    "t100": "🏔️",
    "W01": "🎫",
    "W02": "🌰",
    "W03": "🐺",
    "W04": "⭐",
    "W05": "🔫",
    "W06": "🪶",
    "W07": "🐰",
    "W08": "💡",
    "W09": "⏱️",
    "W10": "🔥",
    "W11": "🎟️",
    "W12": "👑"
  };

  /* 예전 표기 — v3.63 무렵의 이름('딮붕이 1'·'DDimbungi 1' 등)도 같은 칭호로 */
  var ALIAS = [
    ['딮붕이 1', 's101'], ['딮붕이1', 's101'], ['Ddimbungi 1', 's101'], ['Ddimbungi1', 's101'],
    ['DKBungi1', 's101'], ['ディムブンイ 1', 's101'], ['ディムブンイ1', 's101'], ['t101', 's101']
  ];

  /* 비교용 정규화 — 공백·이모지·문장부호를 지우고 소문자로.
   *  한글·영문·라틴 확장(베트남어)·태국어·가나·한자만 남깁니다. */
  function normName(s) {
    var t = String(s == null ? '' : s).toLowerCase();
    var out = '';
    for (var i = 0; i < t.length; i++) {
      var ch = t.charAt(i);
      if (/[0-9a-z\u00c0-\u024f\u0e00-\u0e7f\u3040-\u30ff\u3400-\u4dbf\u4e00-\u9fff\uac00-\ud7a3]/.test(ch)) out += ch;
    }
    return out;
  }

  /* 이름 → 칭호 id (한국어 이름을 먼저, 그다음 9개국어 순서) */
  var REV = {};
  function revAdd(name, id) {
    var k = normName(name);
    if (k && !REV[k]) REV[k] = id;
  }
  Object.keys(NAMES).forEach(function (id) { revAdd(NAMES[id][0], id); });
  for (var li = 1; li < LANGS.length; li++) {
    Object.keys(NAMES).forEach(function (id) { revAdd(NAMES[id][li], id); });
  }
  ALIAS.forEach(function (p) { revAdd(p[0], p[1]); });

  var ID_RE = /^(?:t\d{3}|s101|W\d{2})$/;

  /* 저장된 값 → 칭호 id ('t101' 은 's101' 하나로) */
  function idOf(raw) {
    var v = String(raw == null ? '' : raw).trim();
    if (v === 't101') v = 's101';
    if (ID_RE.test(v)) return v;
    return REV[normName(v)] || '';
  }

  /* 칭호 id → 그 언어의 이름 (표에 없으면 한국어 → 빈 값) */
  function name(id, lang) {
    var row = NAMES[id];
    if (!row) return '';
    var i = LANGS.indexOf(String(lang || 'ko'));
    if (i < 0) i = 0;
    return row[i] || row[0] || '';
  }

  /* 저장된 칭호(레코드) → 지금 언어의 배지 문구
   *   rec = { titleId, title }  (서버 랭킹 한 줄 또는 이 기기의 badge)
   *   · titleId 가 있으면 그 칭호의 이모지 + 지금 언어 이름
   *   · 이름만 있으면 역매칭으로 ID 를 찾아 같은 방식으로
   *   · 표에 없는 문구는 저장된 그대로 (닉네임·자유 텍스트 보호) */
  function label(rec, lang) {
    if (!rec || typeof rec !== 'object') return typeof rec === 'string' ? rec : '';
    var raw = String(rec.title == null ? '' : rec.title);
    var id = idOf(rec.titleId) || idOf(raw);
    if (!id) return raw;
    var nm = name(id, lang);
    if (!nm) return raw;
    var em = EMOJI[id] || '';
    return (em ? em + ' ' : '') + nm;
  }

  global.DKT_L10N = {
    LANGS: LANGS,
    name: name,
    idOf: idOf,
    label: label,
    norm: normName,
    count: Object.keys(NAMES).length
  };
})(window);
