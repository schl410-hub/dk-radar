/* v3.63.4 — 🏅 칭호 도감 101종 · 10개국어 정적 번역
 *  · 칭호 이름(t) · 획득 조건(c)을 101종 모두 손으로 옮겼습니다.
 *    (자동번역이 '미드 종신 계약 → MLB lifetime contract', '27 뉴 바텀 → 27 days ago',
 *     '환승 금지 구역 → transfer zone', '쇼랑단 입단 → concert company' 처럼
 *     팬덤·LoL 용어를 다른 뜻으로 옮기던 문제를 없애기 위해 정적 표로 고정)
 *  · 언어 순서: en, ja, zh, tw, vi, es, pt, th, id  (ko 는 titles-data.js 원문)
 *  · 팬덤 표기: Dorotidan(영문·로마자 유지) · ドトリ団(ja) · 橡子团/橡實團(zh/tw) ·
 *    โดโตริแดน(th) · Ddimbungi(딮붕이) · Showrangdan(쇼랑단) · Pikkeulkkadan(피끓카단)
 *  · 로드 순서: i18n.js → v362/i18n-extra*.js → 이 파일 → titles.js
 */
(function (global) {
  'use strict';
  if (!global.I18N || !global.I18N.add) return;

  var T = {
    /* ===== 🚗 완주 칭호 ===== */
    s101: {
      t: ['DKBungi1', 'DKBungi1', 'DKBungi1', 'DKBungi1', 'DKBungi1', 'DKBungi1', 'DKBungi1', 'DKBungi1', 'DKBungi1'],
      c: ['Complete all 7 Critter Friends', '🐾 なかま図鑑7種コンプ', '集齐🐾伙伴图鉴7种', '集滿🐾夥伴圖鑑7種',
          'Hoàn thành 7 bạn thú trong 🐾 bộ sưu tập', 'Completa las 7 criaturas de 🐾 Amigos',
          'Complete as 7 criaturas do 🐾 Álbum', 'สะสม 🐾 เพื่อนสัตว์ครบ 7 ชนิด', 'Selesaikan 7 teman di 🐾 Album Teman']
    },

    /* ===== 01 최애 마킹 ===== */
    t001: {
      t: ['Dorotidan joined', 'ドトリ団 入団', '加入橡子团', '加入橡實團', 'Gia nhập Dorotidan',
          'Unirse a Dorotidan', 'Entrar no Dorotidan', 'เข้าร่วมโดโตริแดน', 'Gabung Dorotidan'],
      c: ['Buy your first merch with a Doran marking', 'ドランのマーキングで初グッズを購入',
          '购买首件Doran印记周边', '購買首件Doran印記周邊', 'Mua merch đầu tiên có dấu Doran',
          'Compra tu primer merch con la marca de Doran', 'Compre seu primeiro merch com a marca do Doran',
          'ซื้อสินค้าชิ้นแรกที่มีลาย Doran', 'Beli merch pertama dengan tanda Doran']
    },
    t002: {
      t: ['Full-Stack Dotori', 'フルスタックどんぐり', '满栈橡果', '滿棧橡果', 'Dotori toàn năng',
          'Dotori full-stack', 'Dotori full-stack', 'โดโตริเต็มสแต็ก', 'Dotori full-stack'],
      c: ['Buy all 3 jerseys with a Doran marking', 'ドランのマーキングでユニフォーム3種をすべて購入',
          '用Doran印记买齐3款队服', '用Doran印記買齊3款隊服', 'Mua đủ 3 mẫu áo đấu có dấu Doran',
          'Compra las 3 camisetas con la marca de Doran', 'Compre as 3 camisas com a marca do Doran',
          'ซื้อเสื้อแข่งครบ 3 แบบที่มีลาย Doran', 'Beli ketiga jersey dengan tanda Doran']
    },
    t003: {
      t: ['Pikkeulkkadan joined', 'ピッカルカダン 入団', '加入Pikkeulkkadan', '加入Pikkeulkkadan',
          'Gia nhập Pikkeulkkadan', 'Unirse a Pikkeulkkadan', 'Entrar no Pikkeulkkadan',
          'เข้าร่วมพิกกึลคาดัน', 'Gabung Pikkeulkkadan'],
      c: ['Buy your first merch with a Kanavi marking', 'カナビのマーキングで初グッズを購入',
          '购买首件Kanavi印记周边', '購買首件Kanavi印記周邊', 'Mua merch đầu tiên có dấu Kanavi',
          'Compra tu primer merch con la marca de Kanavi', 'Compre seu primeiro merch com a marca do Kanavi',
          'ซื้อสินค้าชิ้นแรกที่มีลาย Kanavi', 'Beli merch pertama dengan tanda Kanavi']
    },
    t004: {
      t: ['Jungle triple crown', 'ジャングル三冠王', '打野三冠王', '打野三冠王', 'Vua rừng ba vương miện',
          'Triple corona de la jungla', 'Tríplice coroa da selva', 'แชมป์สามมงกุฎป่า', 'Triple crown jungle'],
      c: ['Clear Practice, Live and Hell modes with a Kanavi marking', 'カナビのマーキングで練習・実戦・地獄の3モードをすべて成功',
          '用Kanavi印记通关练习、实战、地狱3种模式', '用Kanavi印記通關練習、實戰、地獄3種模式',
          'Vượt cả 3 chế độ Luyện tập, Thực chiến và Địa ngục với dấu Kanavi',
          'Supera los modos Práctica, Real e Infierno con la marca de Kanavi',
          'Passe dos modos Treino, Real e Inferno com a marca do Kanavi',
          'ผ่านทั้งโหมดฝึกซ้อม แข่งจริง และนรกด้วยลาย Kanavi', 'Tuntaskan mode Latihan, Live, dan Neraka dengan tanda Kanavi']
    },
    t005: {
      t: ['Showrangdan joined', 'ショーラン団 入団', '加入Showrangdan', '加入Showrangdan', 'Gia nhập Showrangdan',
          'Unirse a Showrangdan', 'Entrar no Showrangdan', 'เข้าร่วมโชรังดัน', 'Gabung Showrangdan'],
      c: ['Buy your first merch with a ShowMaker marking', 'ショーメーカーのマーキングで初グッズを購入',
          '购买首件ShowMaker印记周边', '購買首件ShowMaker印記周邊', 'Mua merch đầu tiên có dấu ShowMaker',
          'Compra tu primer merch con la marca de ShowMaker', 'Compre seu primeiro merch com a marca do ShowMaker',
          'ซื้อสินค้าชิ้นแรกที่มีลาย ShowMaker', 'Beli merch pertama dengan tanda ShowMaker']
    },
    t006: {
      t: ['Mid laner lifetime contract', 'ミッドの終身契約', '中路终身合约', '中路終身合約', 'Hợp đồng trọn đời ở đường giữa',
          'Contrato vitalicio en el carril central', 'Contrato vitalício no meio', 'สัญญาตลอดชีพสายกลาง', 'Kontrak seumur hidup di mid lane'],
      c: ['Buy all 3 jerseys with a ShowMaker marking', 'ショーメーカーのマーキングでユニフォーム3種をすべて購入',
          '用ShowMaker印记买齐3款队服', '用ShowMaker印記買齊3款隊服', 'Mua đủ 3 mẫu áo đấu có dấu ShowMaker',
          'Compra las 3 camisetas con la marca de ShowMaker', 'Compre as 3 camisas com a marca do ShowMaker',
          'ซื้อเสื้อแข่งครบ 3 แบบที่มีลาย ShowMaker', 'Beli ketiga jersey dengan tanda ShowMaker']
    },
    t007: {
      t: ['Smash ADC fan origin', 'スマッシュADC推しになった日', '成为Smash ADC粉丝', '成為Smash ADC粉絲',
          'Ngày mê Smash ADC', 'Me hice fan de Smash ADC', 'Virei fã do Smash ADC', 'วันที่เป็นแฟน Smash ADC', 'Jadi fan Smash ADC'],
      c: ['Buy your first merch with a Smash marking', 'スマッシュのマーキングで初グッズを購入',
          '购买首件Smash印记周边', '購買首件Smash印記周邊', 'Mua merch đầu tiên có dấu Smash',
          'Compra tu primer merch con la marca de Smash', 'Compre seu primeiro merch com a marca do Smash',
          'ซื้อสินค้าชิ้นแรกที่มีลาย Smash', 'Beli merch pertama dengan tanda Smash']
    },
    t008: {
      t: ['Bot carry triple crown', 'ボットキャリー三冠王', '下路Carry三冠王', '下路Carry三冠王',
          'Vua carry đường dưới', 'Triple corona del carry bot', 'Tríplice coroa do carry bot',
          'แชมป์สามมงกุฎแครี่บอต', 'Triple crown carry bot'],
      c: ['Clear Live and Hell modes with a Smash marking', 'スマッシュのマーキングで実戦・地獄モードをすべて成功',
          '用Smash印记通关实战与地狱模式', '用Smash印記通關實戰與地獄模式', 'Vượt chế độ Thực chiến và Địa ngục với dấu Smash',
          'Supera los modos Real e Infierno con la marca de Smash', 'Passe os modos Real e Inferno com a marca do Smash',
          'ผ่านโหมดแข่งจริงและนรกด้วยลาย Smash', 'Tuntaskan mode Live dan Neraka dengan tanda Smash']
    },
    t009: {
      t: ['The quiet carrying support', '静かにキャリーするサポート', '默默Carry的辅助', '默默Carry的輔助',
          'Hỗ trợ carry thầm lặng', 'El soporte que carga en silencio', 'O suporte que carrega em silêncio',
          'ซัพพอร์ตที่แครี่เงียบ ๆ', 'Support yang carry diam-diam'],
      c: ['Buy your first merch with a Delight marking', 'デライトのマーキングで初グッズを購入',
          '购买首件Delight印记周边', '購買首件Delight印記周邊', 'Mua merch đầu tiên có dấu Delight',
          'Compra tu primer merch con la marca de Delight', 'Compre seu primeiro merch com a marca do Delight',
          'ซื้อสินค้าชิ้นแรกที่มีลาย Delight', 'Beli merch pertama dengan tanda Delight']
    },
    t010: {
      t: ['Full-Stack Support', 'フルスタックサポート', '满栈辅助', '滿棧輔助', 'Hỗ trợ toàn năng',
          'Soporte full-stack', 'Suporte full-stack', 'ซัพพอร์ตเต็มสแต็ก', 'Support full-stack'],
      c: ['Buy all 3 jerseys with a Delight marking', 'デライトのマーキングでユニフォーム3種をすべて購入',
          '用Delight印记买齐3款队服', '用Delight印記買齊3款隊服', 'Mua đủ 3 mẫu áo đấu có dấu Delight',
          'Compra las 3 camisetas con la marca de Delight', 'Compre as 3 camisas com a marca do Delight',
          'ซื้อเสื้อแข่งครบ 3 แบบที่มีลาย Delight', 'Beli ketiga jersey dengan tanda Delight']
    },
    t011: {
      t: ['First marking for your bias', '推しの初マーキング', '为最爱下第一笔印记', '為最愛下第一筆印記',
          'Dấu đầu tiên cho người mình mê', 'Primera marca para tu favorito', 'Primeira marca para o seu favorito',
          'ลายแรกให้คนที่รัก', 'Tanda pertama untuk favoritmu'],
      c: ['Buy your first merch with your bias’s marking', '推しに決めた選手のマーキングで初グッズを購入',
          '用设为最爱的选手印记购买首件周边', '用設為最愛的選手印記購買首件周邊',
          'Mua merch đầu tiên với dấu của tuyển thủ bạn chọn làm bias',
          'Compra tu primer merch con la marca del jugador que elegiste como favorito',
          'Compre seu primeiro merch com a marca do jogador escolhido como favorito',
          'ซื้อสินค้าชิ้นแรกด้วยลายของผู้เล่นที่คุณเลือกเป็นที่รัก', 'Beli merch pertama dengan tanda pemain favoritmu']
    },
    t012: {
      t: ['All five are my bias', '5人全員が推し', '五个人都是我的最爱', '五個人都是我的最愛',
          'Cả năm đều là bias của tôi', 'Los cinco son mis favoritos', 'Os cinco são meus favoritos',
          'ทั้งห้าคนคือที่รักของฉัน', 'Kelimanya favoritku'],
      c: ['Set all five players as your bias once each', '推しを5人とも一度ずつ設定してみる',
          '把5位选手都设为最爱一次', '把5位選手都設為最愛一次', 'Đặt cả 5 tuyển thủ làm bias mỗi người một lần',
          'Elige a los cinco jugadores como favorito una vez cada uno',
          'Escolha os cinco jogadores como favorito uma vez cada', 'ตั้งผู้เล่นทั้ง 5 คนเป็นที่รักคนละครั้ง',
          'Set kelima pemain sebagai favorit satu kali masing-masing']
    },
    t013: {
      t: ['All-5 support', '5人フル応援', '五人全员应援', '五人全員應援', 'Cổ vũ cả năm người',
          'Apoyo a los cinco', 'Torcida pelos cinco', 'เชียร์ครบทั้งห้าคน', 'Dukung kelimanya'],
      c: ['Leave a 1-second cheer for each of the five at least once', '5人全員に1秒応援をそれぞれ1回以上送る',
          '给五个人各留下至少一次1秒应援', '給五個人各留下至少一次1秒應援',
          'Gửi cổ vũ 1 giây cho từng người trong năm, mỗi người ít nhất một lần',
          'Deja un ánimo de 1 segundo a cada uno de los cinco al menos una vez',
          'Deixe um incentivo de 1 segundo para cada um dos cinco ao menos uma vez',
          'ส่งกำลังใจ 1 วินาทีให้ทั้งห้าคนอย่างน้อยคนละครั้ง', 'Kirim sorakan 1 detik untuk kelimanya minimal sekali']
    },
    t014: {
      t: ['Stamped all 5 message books', 'メッセージブック5冊にスタンプ', '五本留言册都盖章', '五本留言冊都蓋章',
          'Đóng dấu cả 5 cuốn sổ lưu bút', 'Sellé los 5 libros de mensajes', 'Carimbei os 5 livros de mensagens',
          'ประทับตราครบทั้ง 5 เล่ม', 'Cap kelima buku pesan'],
      c: ['Write at least one post in each of the 5 message books', 'メッセージブック5冊にそれぞれ1件以上書く',
          '在五本留言册里各写至少一条', '在五本留言冊裡各寫至少一則',
          'Viết ít nhất một bài trong mỗi cuốn trong 5 cuốn sổ lưu bút',
          'Escribe al menos un mensaje en cada uno de los 5 libros', 'Escreva ao menos uma mensagem em cada um dos 5 livros',
          'เขียนอย่างน้อยหนึ่งข้อความในสมุดข้อความทั้ง 5 เล่ม', 'Tulis minimal satu pesan di kelima buku pesan']
    },
    t015: {
      t: ['No team-hopping zone', 'チーム乗り換え禁止エリア', '禁止换队区', '禁止換隊區',
          'Khu cấm đổi đội', 'Zona sin cambio de equipo', 'Zona sem trocar de time',
          'โซนห้ามย้ายทีม', 'Zona dilarang ganti tim'],
      c: ['Keep your bias for 30 days without changing', '推しを変えずに30日間キープ',
          '不换最爱并保持30天', '不換最愛並保持30天', 'Giữ nguyên bias 30 ngày không đổi',
          'Mantén tu favorito 30 días sin cambiarlo', 'Mantenha seu favorito por 30 dias sem trocar',
          'รักษาที่รักไว้ 30 วันโดยไม่เปลี่ยน', 'Pertahankan favoritmu 30 hari tanpa ganti']
    },
    t016: {
      t: ['Doran × ShowMaker · 0722s', 'ドラン × ショーメーカー · 0722ズ', 'Doran × ShowMaker · 0722组合',
          'Doran × ShowMaker · 0722組合', 'Doran × ShowMaker · cặp 0722', 'Doran × ShowMaker · los 0722',
          'Doran × ShowMaker · os 0722', 'Doran × ShowMaker · สาย 0722', 'Doran × ShowMaker · 0722'],
      c: ['Buy a Doran marking merch and a ShowMaker marking merch once each', 'ドランとショーメーカーのマーキンググッズをそれぞれ1回以上購入',
          '各买一次Doran与ShowMaker印记周边', '各買一次Doran與ShowMaker印記周邊',
          'Mua merch có dấu Doran và merch có dấu ShowMaker mỗi loại một lần',
          'Compra un merch con marca de Doran y otro de ShowMaker una vez cada uno',
          'Compre um merch com marca do Doran e outro do ShowMaker uma vez cada',
          'ซื้อสินค้าลาย Doran และลาย ShowMaker อย่างละครั้ง', 'Beli merch bertanda Doran dan ShowMaker masing-masing sekali']
    },
    t017: {
      t: ['ShowMaker × Smash · Romantic duo who stayed', 'ショーメーカー × スマッシュ · 浪漫残留デュオ',
          'ShowMaker × Smash · 浪漫留队双人组', 'ShowMaker × Smash · 浪漫留隊雙人組',
          'ShowMaker × Smash · cặp đôi ở lại vì tình cảm', 'ShowMaker × Smash · dúo romántico que se quedó',
          'ShowMaker × Smash · dupla romântica que ficou', 'ShowMaker × Smash · คู่หูโรแมนติกที่อยู่ต่อ',
          'ShowMaker × Smash · duo romantis yang bertahan'],
      c: ['Buy a ShowMaker marking merch and a Smash marking merch once each', 'ショーメーカーとスマッシュのマーキンググッズをそれぞれ1回以上購入',
          '各买一次ShowMaker与Smash印记周边', '各買一次ShowMaker與Smash印記周邊',
          'Mua merch có dấu ShowMaker và merch có dấu Smash mỗi loại một lần',
          'Compra un merch con marca de ShowMaker y otro de Smash una vez cada uno',
          'Compre um merch com marca do ShowMaker e outro do Smash uma vez cada',
          'ซื้อสินค้าลาย ShowMaker และลาย Smash อย่างละครั้ง', 'Beli merch bertanda ShowMaker dan Smash masing-masing sekali']
    },
    t018: {
      t: ['Kanavi × Delight · Same-team synergy line', 'カナビ × デライト · 同じ釜の飯ライン',
          'Kanavi × Delight · 同队默契线', 'Kanavi × Delight · 同隊默契線',
          'Kanavi × Delight · cặp đấu cùng đội ăn cơm chung', 'Kanavi × Delight · línea de compenetración',
          'Kanavi × Delight · linha de entrosamento', 'Kanavi × Delight · ไลน์ประสานงานร่วมทีม',
          'Kanavi × Delight · lini sinergi satu tim'],
      c: ['Buy a Kanavi marking merch and a Delight marking merch once each', 'カナビとデライトのマーキンググッズをそれぞれ1回以上購入',
          '各买一次Kanavi与Delight印记周边', '各買一次Kanavi與Delight印記周邊',
          'Mua merch có dấu Kanavi và merch có dấu Delight mỗi loại một lần',
          'Compra un merch con marca de Kanavi y otro de Delight una vez cada uno',
          'Compre um merch com marca do Kanavi e outro do Delight uma vez cada',
          'ซื้อสินค้าลาย Kanavi และลาย Delight อย่างละครั้ง', 'Beli merch bertanda Kanavi dan Delight masing-masing sekali']
    },
    t019: {
      t: ['Doran × Kanavi · Top side reunited', 'ドラン × カナビ · 巡り巡ってトップサイド',
          'Doran × Kanavi · 兜兜转转的上半区', 'Doran × Kanavi · 兜兜轉轉的上半區',
          'Doran × Kanavi · đường trên tái hợp', 'Doran × Kanavi · la parte superior se reúne',
          'Doran × Kanavi · top side reunido', 'Doran × Kanavi · ครึ่งบนกลับมาเจอกัน',
          'Doran × Kanavi · top side bersatu lagi'],
      c: ['Buy a Doran marking merch and a Kanavi marking merch once each', 'ドランとカナビのマーキンググッズをそれぞれ1回以上購入',
          '各买一次Doran与Kanavi印记周边', '各買一次Doran與Kanavi印記周邊',
          'Mua merch có dấu Doran và merch có dấu Kanavi mỗi loại một lần',
          'Compra un merch con marca de Doran y otro de Kanavi una vez cada uno',
          'Compre um merch com marca do Doran e outro do Kanavi uma vez cada',
          'ซื้อสินค้าลาย Doran และลาย Kanavi อย่างละครั้ง', 'Beli merch bertanda Doran dan Kanavi masing-masing sekali']
    },
    t020: {
      t: ['Smash × Delight · 2027 New Bot duo', 'スマッシュ × デライト · 2027新ボットデュオ',
          'Smash × Delight · 2027全新下路双人组', 'Smash × Delight · 2027全新下路雙人組',
          'Smash × Delight · cặp bot mới 2027', 'Smash × Delight · nueva pareja bot 2027',
          'Smash × Delight · nova dupla bot 2027', 'Smash × Delight · คู่บอตใหม่ปี 2027',
          'Smash × Delight · duo bot baru 2027'],
      c: ['Buy a Smash marking merch and a Delight marking merch once each', 'スマッシュとデライトのマーキンググッズをそれぞれ1回以上購入',
          '各买一次Smash与Delight印记周边', '各買一次Smash與Delight印記周邊',
          'Mua merch có dấu Smash và merch có dấu Delight mỗi loại một lần',
          'Compra un merch con marca de Smash y otro de Delight una vez cada uno',
          'Compre um merch com marca do Smash e outro do Delight uma vez cada',
          'ซื้อสินค้าลาย Smash และลาย Delight อย่างละครั้ง', 'Beli merch bertanda Smash dan Delight masing-masing sekali']
    },
    t021: {
      t: ['Dorotidan veteran', 'ドトリ団 最古参', '橡子团元老', '橡實團元老', 'Kỳ cựu Dorotidan',
          'Veterano de Dorotidan', 'Veterano do Dorotidan', 'รุ่นพี่โดโตริแดน', 'Veteran Dorotidan'],
      c: ['Buy all 3 jerseys with a Doran marking and clear Hell mode', 'ドランのマーキングでユニフォーム3種＋地獄モード成功',
          '用Doran印记买齐3款队服并通关地狱模式', '用Doran印記買齊3款隊服並通關地獄模式',
          'Mua đủ 3 áo đấu có dấu Doran và vượt Địa ngục', 'Compra las 3 camisetas con marca de Doran y supera el Infierno',
          'Compre as 3 camisas com marca do Doran e passe o Inferno', 'ซื้อเสื้อแข่งครบ 3 แบบลาย Doran และผ่านนรก', 'Beli ketiga jersey bertanda Doran dan tuntaskan Neraka']
    },
    t022: {
      t: ['Jungler of the Rift', '峡谷のジャングラー', '峡谷打野', '峽谷打野', 'Người đi rừng của Summoner’s Rift',
          'Jungla de la Grieta', 'Jungler da Fenda', 'นักป่าหุบเขา', 'Jungler Summoner’s Rift'],
      c: ['Buy all 3 jerseys with a Kanavi marking and clear Hell mode', 'カナビのマーキングでユニフォーム3種＋地獄モード成功',
          '用Kanavi印记买齐3款队服并通关地狱模式', '用Kanavi印記買齊3款隊服並通關地獄模式',
          'Mua đủ 3 áo đấu có dấu Kanavi và vượt Địa ngục', 'Compra las 3 camisetas con marca de Kanavi y supera el Infierno',
          'Compre as 3 camisas com marca do Kanavi e passe o Inferno', 'ซื้อเสื้อแข่งครบ 3 แบบลาย Kanavi และผ่านนรก', 'Beli ketiga jersey bertanda Kanavi dan tuntaskan Neraka']
    },
    t023: {
      t: ['Showrangdan ace', 'ショーラン団エース', 'Showrangdan王牌', 'Showrangdan王牌', 'Át chủ bài Showrangdan',
          'As de Showrangdan', 'Ás do Showrangdan', 'เอซโชรังดัน', 'Ace Showrangdan'],
      c: ['Buy all 3 jerseys with a ShowMaker marking and clear Hell mode', 'ショーメーカーのマーキングでユニフォーム3種＋地獄モード成功',
          '用ShowMaker印记买齐3款队服并通关地狱模式', '用ShowMaker印記買齊3款隊服並通關地獄模式',
          'Mua đủ 3 áo đấu có dấu ShowMaker và vượt Địa ngục', 'Compra las 3 camisetas con marca de ShowMaker y supera el Infierno',
          'Compre as 3 camisas com marca do ShowMaker e passe o Inferno', 'ซื้อเสื้อแข่งครบ 3 แบบลาย ShowMaker และผ่านนรก', 'Beli ketiga jersey bertanda ShowMaker dan tuntaskan Neraka']
    },
    t024: {
      t: ['Bot carry master', 'ボットキャリーマスター', '下路Carry大师', '下路Carry大師', 'Bậc thầy carry đường dưới',
          'Maestro del carry bot', 'Mestre do carry bot', 'ปรมาจารย์แครี่บอต', 'Master carry bot'],
      c: ['Buy all 3 jerseys with a Smash marking and clear Hell mode', 'スマッシュのマーキングでユニフォーム3種＋地獄モード成功',
          '用Smash印记买齐3款队服并通关地狱模式', '用Smash印記買齊3款隊服並通關地獄模式',
          'Mua đủ 3 áo đấu có dấu Smash và vượt Địa ngục', 'Compra las 3 camisetas con marca de Smash y supera el Infierno',
          'Compre as 3 camisas com marca do Smash e passe o Inferno', 'ซื้อเสื้อแข่งครบ 3 แบบลาย Smash และผ่านนรก', 'Beli ketiga jersey bertanda Smash dan tuntaskan Neraka']
    },
    t025: {
      t: ['Steady bot support', '頼れるボットサポート', '可靠的下路辅助', '可靠的下路輔助', 'Hỗ trợ đường dưới vững chắc',
          'Soporte bot confiable', 'Suporte bot confiável', 'ซัพพอร์ตบอตที่ไว้ใจได้', 'Support bot yang andal'],
      c: ['Buy all 3 jerseys with a Delight marking and clear Hell mode', 'デライトのマーキングでユニフォーム3種＋地獄モード成功',
          '用Delight印记买齐3款队服并通关地狱模式', '用Delight印記買齊3款隊服並通關地獄模式',
          'Mua đủ 3 áo đấu có dấu Delight và vượt Địa ngục', 'Compra las 3 camisetas con marca de Delight y supera el Infierno',
          'Compre as 3 camisas com marca do Delight e passe o Inferno', 'ซื้อเสื้อแข่งครบ 3 แบบลาย Delight และผ่านนรก', 'Beli ketiga jersey bertanda Delight dan tuntaskan Neraka']
    },
    t026: {
      t: ['False-start Ddimbungi', 'フライング ディムブンイ', '抢跑Ddimbungi', '搶跑Ddimbungi', 'Ddimbungi xuất phát sớm',
          'Ddimbungi adelantado', 'Ddimbungi adiantado', 'Ddimbungi ออกตัวก่อน', 'Ddimbungi start duluan'],
      c: ['Press before the top of the hour and see the “not ready yet” screen', '定刻前に押して「まだ準備中」画面を見る',
          '在整点前点击，看到“还在准备中”画面', '在整點前點擊，看到「還在準備中」畫面',
          'Bấm trước giờ mở và thấy màn hình “Chưa mở bán”', 'Pulsa antes de la hora y ve la pantalla «Aún no disponible»',
          'Clique antes da hora e veja a tela “Ainda não disponível”', 'กดก่อนเวลาแล้วเจอหน้า “ยังไม่เปิดขาย”', 'Klik sebelum jam dan lihat layar “Belum siap”']
    },
    t027: {
      t: ['Wallet survived', '財布は無事', '钱包平安', '錢包平安', 'Ví vẫn an toàn',
          'La cartera sobrevivió', 'A carteira sobreviveu', 'กระเป๋าตังค์รอด', 'Dompet selamat'],
      c: ['See the sold-out or payment-failed screen 5 times', '品切れ・決済失敗の画面を5回見る',
          '看到5次售罄或付款失败画面', '看到5次售罄或付款失敗畫面', 'Thấy màn hình hết hàng hoặc thanh toán lỗi 5 lần',
          'Ve 5 veces la pantalla de agotado o de pago fallido', 'Veja 5 vezes a tela de esgotado ou de pagamento falho',
          'เจอหน้าสินค้าหมดหรือชำระเงินไม่สำเร็จ 5 ครั้ง', 'Lihat layar habis atau pembayaran gagal 5 kali']
    },
    t028: {
      t: ['Breakup at checkout', '決済画面の前での別れ', '结账前的告别', '結帳前的告別', 'Chia tay trước màn thanh toán',
          'Ruptura ante el pago', 'Separação na hora do pagamento', 'ร่ำลาหน้าจอชำระเงิน', 'Perpisahan di layar bayar'],
      c: ['Face a sell-out or timeout right before paying once', '決済直前に品切れ・タイムアウトを1回経験する',
          '在付款前遇到一次售罄或超时', '在付款前遇到一次售罄或逾時', 'Gặp hết hàng hoặc quá giờ ngay trước khi thanh toán một lần',
          'Sufre un agotado o un tiempo agotado justo antes de pagar una vez', 'Enfrente um esgotado ou timeout logo antes de pagar uma vez',
          'เจอสินค้าหมดหรือหมดเวลาก่อนชำระเงินหนึ่งครั้ง', 'Alami habis atau timeout tepat sebelum bayar sekali']
    },
    t029: {
      t: ['Clean sweep of your goal', '目標を総なめ', '目标全扫', '目標全掃', 'Quét sạch mục tiêu',
          'Barrido de tu objetivo', 'Objetivo completo', 'กวาดเป้าหมายครบ', 'Sapu bersih target'],
      c: ['Buy exactly the target combo (item, marking, size) you set in advance', '事前に決めた目標の組み合わせ（商品・マーキング・サイズ）を正確に購入',
          '准确买下事先定好的目标组合（商品、印记、尺码）', '準確買下事先定好的目標組合（商品、印記、尺寸）',
          'Mua đúng combo mục tiêu đã định trước (sản phẩm, dấu, size)', 'Compra exactamente el combo objetivo que fijaste antes (producto, marca, talla)',
          'Compre exatamente o combo alvo que definiu antes (produto, marca, tamanho)', 'ซื้อชุดเป้าหมายที่ตั้งไว้ครบถ้วน (สินค้า ลาย ขนาด)', 'Beli persis kombinasi target yang kamu tetapkan (produk, tanda, ukuran)']
    },
    t030: {
      t: ['Tears of the seat dot', 'ぶどう粒の涙', '葡萄粒的眼泪', '葡萄粒的眼淚', 'Nước mắt hạt nho',
          'Lágrimas del asiento', 'Lágrimas do assento', 'น้ำตาหมุดที่นั่ง', 'Air mata titik kursi'],
      c: ['Meet an already-taken seat 5 times', 'すでに選ばれた座席に5回出会う',
          '遇到5次已被选的座位', '遇到5次已被選的座位', 'Gặp ghế đã có người chọn 5 lần',
          'Encuentra un asiento ya ocupado 5 veces', 'Encontre um assento já ocupado 5 vezes',
          'เจอที่นั่งที่ถูกเลือกแล้ว 5 ครั้ง', 'Temui kursi yang sudah diambil 5 kali']
    },
    t031: {
      t: ['Finally, my turn', 'やっと僕の番', '终于轮到我了', '終於輪到我了', 'Cuối cùng cũng đến lượt tôi',
          'Por fin es mi turno', 'Finalmente é minha vez', 'ในที่สุดก็ถึงตาฉัน', 'Akhirnya giliranku'],
      c: ['Make your first purchase in Live goods mode', 'グッズ実戦モードで初購入に成功',
          '在周边实战模式首次购买成功', '在周邊實戰模式首次購買成功', 'Mua thành công lần đầu ở chế độ merch thực chiến',
          'Compra con éxito por primera vez en el modo real de merch', 'Compre com sucesso pela primeira vez no modo real de merch',
          'ซื้อสำเร็จครั้งแรกในโหมดแข่งจริงสินค้า', 'Berhasil membeli pertama kali di mode live merch']
    },
    t032: {
      t: ['LoL Park front-row booker', 'LoL PARK 1列予約者', 'LoL Park首排预订者', 'LoL Park首排預訂者',
          'Người đặt ghế đầu LoL Park', 'Reserva de primera fila en LoL Park', 'Reserva da primeira fila do LoL Park',
          'ผู้จองแถวหน้า LoL Park', 'Pemesan baris depan LoL Park'],
      c: ['Succeed at booking in Live ticketing mode', 'チケッティング実戦モードで予約成功',
          '在抢票实战模式预订成功', '在搶票實戰模式預訂成功', 'Đặt vé thành công ở chế độ thực chiến',
          'Reserva con éxito en el modo real de entradas', 'Reserve com sucesso no modo real de ingressos',
          'จองสำเร็จในโหมดแข่งจริงตั๋ว', 'Berhasil memesan di mode live tiket']
    },
    t033: {
      t: ['Survived Hell once', '地獄1回目を生き延びた', '地狱第一轮生存', '地獄第一輪生存', 'Sống sót Địa ngục lần đầu',
          'Sobreviví al Infierno una vez', 'Sobrevivi ao Inferno uma vez', 'รอดนรกครั้งแรก', 'Selamat dari Neraka sekali'],
      c: ['Clear Hell mode (ticketing or goods) once', '地獄モード（チケッティングかグッズ）を1回成功',
          '通关一次地狱模式（抢票或周边）', '通關一次地獄模式（搶票或周邊）', 'Vượt Địa ngục một lần (đặt vé hoặc merch)',
          'Supera el modo Infierno una vez (entradas o merch)', 'Passe o modo Inferno uma vez (ingressos ou merch)',
          'ผ่านโหมดนรกหนึ่งครั้ง (ตั๋วหรือสินค้า)', 'Tuntaskan mode Neraka sekali (tiket atau merch)']
    },
    t034: {
      t: ['Restock sniper', 'キャンセル分スナイパー', '回流库存狙击手', '回流庫存狙擊手', 'Xạ thủ săn hàng hoàn',
          'Francotirador de reposiciones', 'Sniper de reposição', 'มือปืนของคืนสต็อก', 'Sniper stok kembali'],
      c: ['Buy a restocked item by refreshing after it sold out', '品切れ後に更新して戻ってきたキャンセル分を購入',
          '售罄后刷新买到回流库存', '售罄後刷新買到回流庫存', 'Mua được hàng hoàn lại nhờ làm mới sau khi hết hàng',
          'Compra un artículo repuesto al refrescar tras agotarse', 'Compre um item reposto ao atualizar depois de esgotar',
          'ซื้อของที่คืนสต็อกด้วยการรีเฟรชหลังสินค้าหมด', 'Beli item restock dengan memuat ulang setelah habis']
    },
    t035: {
      t: ['Top-of-the-hour sniper', '定刻スナイパー', '整点狙击手', '整點狙擊手', 'Xạ thủ đúng giờ',
          'Francotirador de la hora en punto', 'Sniper da hora exata', 'มือปืนตรงเวลา', 'Sniper tepat jam'],
      c: ['Buy within 0.5 seconds of the top of the hour by refreshing', '定刻＋0.5秒以内に更新して購入成功',
          '在整点后0.5秒内刷新并买下', '在整點後0.5秒內刷新並買下', 'Mua trong 0,5 giây sau khi đúng giờ bằng cách làm mới',
          'Compra en 0,5 s tras la hora en punto refrescando', 'Compre em 0,5 s após a hora exata atualizando',
          'ซื้อภายใน 0.5 วินาทีหลังตรงเวลาด้วยการรีเฟรช', 'Beli dalam 0,5 detik setelah tepat jam dengan memuat ulang']
    },
    t036: {
      t: ['Unbreakable Ddimbungi', '不屈のディムブンイ', '不屈Ddimbungi', '不屈Ddimbungi', 'Ddimbungi bất khuất',
          'Ddimbungi incansable', 'Ddimbungi incansável', 'Ddimbungi ผู้ไม่ยอมแพ้', 'Ddimbungi pantang menyerah'],
      c: ['Play 10 total rounds, including losses', '失敗も含めて通算10戦挑戦',
          '累计挑战10局（含失败）', '累計挑戰10局（含失敗）', 'Chơi tổng cộng 10 ván, kể cả thua',
          'Juega 10 rondas en total, contando las derrotas', 'Jogue 10 rodadas no total, contando as derrotas',
          'เล่นครบ 10 รอบรวมที่แพ้', 'Main total 10 ronde, termasuk yang kalah']
    },
    t037: {
      t: ['Fingerprint wearing out', '指紋がすり減り中', '指纹快磨没了', '指紋快磨沒了', 'Mòn cả vân tay',
          'La huella se desgasta', 'A digital está gastando', 'ลายนิ้วมือเริ่มสึก', 'Sidik jari menipis'],
      c: ['Buy within 4 seconds in Live goods mode', 'グッズ実戦モードで4秒以内に購入成功',
          '在周边实战模式4秒内买下', '在周邊實戰模式4秒內買下', 'Mua trong 4 giây ở chế độ merch thực chiến',
          'Compra en 4 segundos en el modo real de merch', 'Compre em 4 segundos no modo real de merch',
          'ซื้อภายใน 4 วินาทีในโหมดแข่งจริงสินค้า', 'Beli dalam 4 detik di mode live merch']
    },
    t038: {
      t: ['Legend of 0.10 seconds', '0.10秒の伝説', '0.10秒的传说', '0.10秒的傳說', 'Huyền thoại 0,10 giây',
          'La leyenda de los 0,10 s', 'A lenda dos 0,10 s', 'ตำนาน 0.10 วินาที', 'Legenda 0,10 detik'],
      c: ['Buy within 0.10 seconds of the top of the hour', '定刻＋0.10秒以内に購入成功',
          '在整点后0.10秒内买下', '在整點後0.10秒內買下', 'Mua trong 0,10 giây sau đúng giờ',
          'Compra en 0,10 s tras la hora en punto', 'Compre em 0,10 s após a hora exata',
          'ซื้อภายใน 0.10 วินาทีหลังตรงเวลา', 'Beli dalam 0,10 detik setelah tepat jam']
    },
    t039: {
      t: ['Open-run grand slam', '開店ダッシュ・グランドスラム', '抢购大满贯', '搶購大滿貫', 'Grand Slam săn hàng',
          'Grand slam de lanzamiento', 'Grand slam de lançamento', 'แกรนด์สแลมแย่งซื้อ', 'Grand slam peluncuran'],
      c: ['Clear both ticketing and goods Hell modes', 'チケッティングとグッズの地獄モードを両方成功',
          '通关抢票与周边两种地狱模式', '通關搶票與周邊兩種地獄模式', 'Vượt cả Địa ngục đặt vé và merch',
          'Supera los modos Infierno de entradas y de merch', 'Passe os modos Inferno de ingressos e de merch',
          'ผ่านโหมดนรกทั้งตั๋วและสินค้า', 'Tuntaskan mode Neraka tiket dan merch']
    },
    t040: {
      t: ['Three taken seats in a row', '座席取りられ3連打', '连撞三次已被选', '連撞三次已被選', 'Ba lần ghế đã có người',
          'Tres asientos ocupados seguidos', 'Três assentos ocupados seguidos', 'เจอที่นั่งถูกจองสามครั้งติด', 'Tiga kursi sudah diambil berturut-turut'],
      c: ['Meet an already-taken seat 3 times in a row', 'すでに選ばれた座席に3回連続で出会う',
          '连续3次遇到已被选的座位', '連續3次遇到已被選的座位', 'Gặp ghế đã có người 3 lần liên tiếp',
          'Encuentra un asiento ya ocupado 3 veces seguidas', 'Encontre um assento já ocupado 3 vezes seguidas',
          'เจอที่นั่งที่ถูกเลือกแล้ว 3 ครั้งติด', 'Temui kursi sudah diambil 3 kali berturut-turut']
    },
    t041: {
      t: ['Lost seat dot', 'ぶどう粒の迷子', '葡萄粒迷路', '葡萄粒迷路', 'Hạt nho lạc lối',
          'Punto de asiento perdido', 'Ponto de assento perdido', 'หมุดที่นั่งหลงทาง', 'Titik kursi tersesat'],
      c: ['Fail automatic seat assignment 5 times', '座席の自動割り当てに5回失敗',
          '自动分配座位失败5次', '自動分配座位失敗5次', 'Phân ghế tự động thất bại 5 lần',
          'Falla la asignación automática de asiento 5 veces', 'Falhe na atribuição automática de assento 5 vezes',
          'จัดที่นั่งอัตโนมัติล้มเหลว 5 ครั้ง', 'Gagal penempatan kursi otomatis 5 kali']
    },
    t042: {
      t: ['Queue stayer', '待機列の常連', '排队钉子户', '排隊釘子戶', 'Thường trú hàng chờ',
          'Residente de la cola', 'Morador da fila', 'ขาประจำคิว', 'Penghuni antrean'],
      c: ['Wait in the ticketing queue until it ends and get in', 'チケッティングの待機列が終わるまで待って入場',
          '在抢票队列等到最后进入', '在搶票佇列等到最後進入', 'Chờ hết hàng đợi đặt vé rồi vào',
          'Espera en la cola de entradas hasta el final y entra', 'Espere na fila de ingressos até o fim e entre',
          'รอคิวตั๋วจนจบแล้วเข้าได้', 'Tunggu antrean tiket sampai selesai lalu masuk']
    },
    t043: {
      t: ['3 seconds before the deadline', '予約キャンセル3秒前', '订票取消前3秒', '訂票取消前3秒', '3 giây trước khi hết hạn',
          '3 segundos antes del cierre', '3 segundos antes do limite', '3 วินาทีก่อนหมดเวลา', '3 detik sebelum batas'],
      c: ['Pay with 3 seconds left on the payment timer', '決済制限時間3秒を残して決済成功',
          '在付款倒计时剩3秒时付款成功', '在付款倒數剩3秒時付款成功', 'Thanh toán khi còn 3 giây',
          'Paga con 3 segundos restantes en el contador', 'Pague com 3 segundos restantes no cronômetro',
          'ชำระเงินเหลือเวลา 3 วินาที', 'Bayar saat sisa 3 detik']
    },
    t044: {
      t: ['Flex cart', 'フレックスカート', '炫富购物车', '炫富購物車', 'Giỏ hàng flex',
          'Carrito flex', 'Carrinho flex', 'ตะกร้า flex', 'Keranjang flex'],
      c: ['Buy 200,000 KRW or more in one order', '1回で20万ウォン以上購入',
          '一次购买20万韩元以上', '一次購買20萬韓元以上', 'Mua từ 200.000 won trở lên trong một lần',
          'Compra 200.000 wones o más en un pedido', 'Compre 200.000 wones ou mais em um pedido',
          'ซื้อ 200,000 วอนขึ้นไปในครั้งเดียว', 'Beli 200.000 won atau lebih dalam sekali pesan']
    },
    t045: {
      t: ['Timeout regular', 'タイムアウト常連', '超时常客', '逾時常客', 'Khách quen timeout',
          'Cliente del tiempo agotado', 'Cliente do timeout', 'ขาประจำหมดเวลา', 'Langganan timeout'],
      c: ['Fail 5 times in a row because of a timeout', 'タイムアウトで5回連続失敗',
          '因超时连续失败5次', '因逾時連續失敗5次', 'Thất bại 5 lần liên tiếp vì quá giờ',
          'Falla 5 veces seguidas por tiempo agotado', 'Falhe 5 vezes seguidas por timeout',
          'ล้มเหลว 5 ครั้งติดเพราะหมดเวลา', 'Gagal 5 kali berturut-turut karena timeout']
    },
    t046: {
      t: ['30 refreshes', '更新30連打', '连点刷新30次', '連點重新整理30次', '30 lần làm mới',
          '30 recargas', '30 recarregamentos', 'รีเฟรช 30 ครั้ง', '30 kali muat ulang'],
      c: ['Refresh 30 times in one round', '1戦で30回更新する',
          '一局内刷新30次', '一局內重新整理30次', 'Làm mới 30 lần trong một ván',
          'Refresca 30 veces en una ronda', 'Atualize 30 vezes em uma rodada',
          'รีเฟรช 30 ครั้งในหนึ่งรอบ', 'Muat ulang 30 kali dalam satu ronde']
    },
    t047: {
      t: ['Cart entry banned', 'カート出入り禁止', '禁止进购物车', '禁止進購物車', 'Cấm vào giỏ hàng',
          'Prohibido el carrito', 'Proibido no carrinho', 'ห้ามเข้าตะกร้า', 'Dilarang masuk keranjang'],
      c: ['Fail to add to cart 5 times', 'カートに入れるのに5回失敗',
          '加入购物车失败5次', '加入購物車失敗5次', 'Thêm vào giỏ thất bại 5 lần',
          'Falla al añadir al carrito 5 veces', 'Falhe ao adicionar ao carrinho 5 vezes',
          'เพิ่มลงตะกร้าล้มเหลว 5 ครั้ง', 'Gagal menambah ke keranjang 5 kali']
    },
    t048: {
      t: ['100 open-run rounds', '開店ダッシュ100戦', '抢购100局', '搶購100局', '100 ván săn hàng',
          '100 rondas de lanzamiento', '100 rodadas de lançamento', 'แย่งซื้อครบ 100 รอบ', '100 ronde peluncuran'],
      c: ['Play 100 total rounds', '通算100戦挑戦',
          '累计挑战100局', '累計挑戰100局', 'Chơi tổng cộng 100 ván',
          'Juega 100 rondas en total', 'Jogue 100 rodadas no total',
          'เล่นครบ 100 รอบ', 'Main total 100 ronde']
    },
    t049: {
      t: ['11:59:59', '11時59分59秒', '11时59分59秒', '11時59分59秒', '11:59:59',
          '11:59:59', '11:59:59', '11:59:59', '11:59:59'],
      c: ['Buy by refreshing 1 second before the top of the hour', '定刻1秒前に更新して購入成功',
          '在整点前1秒刷新并买下', '在整點前1秒重新整理並買下', 'Mua bằng cách làm mới 1 giây trước đúng giờ',
          'Compra refrescando 1 segundo antes de la hora en punto', 'Compre atualizando 1 segundo antes da hora exata',
          'ซื้อด้วยการรีเฟรชก่อนตรงเวลา 1 วินาที', 'Beli dengan memuat ulang 1 detik sebelum tepat jam']
    },
    t050: {
      t: ['Server time synced', 'サーバー時刻同期', '服务器时间同步', '伺服器時間同步', 'Đồng bộ giờ máy chủ',
          'Hora del servidor sincronizada', 'Hora do servidor sincronizada', 'ซิงก์เวลาเซิร์ฟเวอร์', 'Waktu server tersinkron'],
      c: ['Match the server clock to within 0.05 seconds and buy', 'サーバー時計の誤差を0.05秒以内に合わせて購入成功',
          '把服务器时钟误差调到0.05秒内并买下', '把伺服器時鐘誤差調到0.05秒內並買下', 'Chỉnh lệch giờ máy chủ trong 0,05 giây rồi mua',
          'Ajusta el reloj al servidor con 0,05 s de margen y compra', 'Ajuste ao relógio do servidor com 0,05 s e compre',
          'ปรับเวลาให้ตรงเซิร์ฟเวอร์ภายใน 0.05 วินาทีแล้วซื้อ', 'Samakan jam server dalam 0,05 detik lalu beli']
    },
    t051: {
      t: ['Calm hands', '落ち着いた手', '冷静的手', '冷靜的手', 'Bàn tay bình tĩnh',
          'Manos tranquilas', 'Mãos calmas', 'มือที่นิ่ง', 'Tangan tenang'],
      c: ['Buy 5 times in a row in Live goods mode', 'グッズ実戦モードで5連続購入成功',
          '在周边实战模式连续买下5次', '在周邊實戰模式連續買下5次', 'Mua 5 lần liên tiếp ở chế độ merch thực chiến',
          'Compra 5 veces seguidas en el modo real de merch', 'Compre 5 vezes seguidas no modo real de merch',
          'ซื้อติดกัน 5 ครั้งในโหมดแข่งจริงสินค้า', 'Beli 5 kali berturut-turut di mode live merch']
    },
    t052: {
      t: ['Small-budget joy', '1万ウォンの幸せ', '万元韩币的幸福', '萬元韓幣的幸福', 'Hạnh phúc 10.000 won',
          'La felicidad de 10.000 wones', 'A felicidade de 10.000 wones', 'ความสุขหลักหมื่นวอน', 'Bahagia 10 ribu won'],
      c: ['Buy only items under 50,000 KRW and succeed', '5万ウォン以下の商品だけを選んで購入成功',
          '只选5万韩元以下的商品买下', '只選5萬韓元以下的商品買下', 'Chỉ chọn món dưới 50.000 won và mua thành công',
          'Compra solo artículos de menos de 50.000 wones', 'Compre só itens abaixo de 50.000 wones',
          'เลือกซื้อเฉพาะสินค้าไม่เกิน 50,000 วอน', 'Hanya beli item di bawah 50.000 won']
    },
    t053: {
      t: ['Size compromiser', 'サイズ妥協派', '尺码妥协党', '尺寸妥協黨', 'Người thỏa hiệp size',
          'El que cede con la talla', 'O que cede no tamanho', 'สายประนีประนอมไซซ์', 'Si tukang kompromi ukuran'],
      c: ['Change your target 3 times because of size sellouts', 'サイズ品切れで目標を3回変える',
          '因尺码售罄换目标3次', '因尺寸售罄換目標3次', 'Đổi mục tiêu 3 lần vì hết size',
          'Cambia tu objetivo 3 veces por tallas agotadas', 'Mude seu alvo 3 vezes por tamanhos esgotados',
          'เปลี่ยนเป้าหมาย 3 ครั้งเพราะไซซ์หมด', 'Ganti target 3 kali karena ukuran habis']
    },
    t054: {
      t: ['My hand slipped', '手が滑った', '手滑了', '手滑了', 'Trượt tay',
          'Se me resbaló la mano', 'A mão escorregou', 'มือลั่น', 'Tangan kepleset'],
      c: ['Buy a fan or mood light by mistake when you aimed for a jersey', 'ユニフォーム狙いでうちわ・ムード灯を間違えて購入',
          '想买队服却误买了扇子或氛围灯', '想買隊服卻誤買了扇子或氛圍燈', 'Định mua áo nhưng lỡ mua quạt hoặc đèn',
          'Compra un abanico o una lámpara por error cuando querías una camiseta', 'Compre um leque ou luminária por engano quando queria uma camisa',
          'ตั้งใจซื้อเสื้อแต่ดันซื้อพัดหรือโคมไฟ', 'Mau jersey tapi malah beli kipas atau lampu']
    },
    t055: {
      t: ['DK merch collector', 'DKグッズコレクター', 'DK周边收藏家', 'DK周邊收藏家', 'Nhà sưu tầm merch DK',
          'Coleccionista de merch DK', 'Colecionador de merch DK', 'นักสะสมสินค้า DK', 'Kolektor merch DK'],
      c: ['Buy all 3 items (Worlds edition, jacket, shirt)', 'グッズ3種（ワールズエディション・ジャケット・シャツ）をすべて購入',
          '买齐3款周边（世界赛版、外套、衬衫）', '買齊3款周邊（世界賽版、外套、襯衫）', 'Mua đủ 3 món (bản Worlds, áo khoác, áo sơ mi)',
          'Compra los 3 artículos (edición Worlds, chaqueta, camisa)', 'Compre os 3 itens (edição Worlds, jaqueta, camisa)',
          'ซื้อครบ 3 อย่าง (เวอร์ชัน Worlds, แจ็คเก็ต, เสื้อเชิ้ต)', 'Beli ketiga item (edisi Worlds, jaket, kemeja)']
    },
    t056: {
      t: ['Open-run all clear', '開店ダッシュ全クリア', '抢购全通关', '搶購全通關', 'Hoàn thành săn hàng',
          'Lanzamiento al 100 %', 'Lançamento completo', 'แย่งซื้อครบทุกอย่าง', 'Peluncuran tuntas'],
      c: ['Succeed with all 3 merch items and a ticket booking', 'グッズ3種とチケッティング予約をすべて成功',
          '3款周边与抢票全部成功', '3款周邊與搶票全部成功', 'Thành công cả 3 món merch và đặt vé',
          'Consigue los 3 artículos y la reserva de entradas', 'Consiga os 3 itens e a reserva de ingressos',
          'ซื้อสินค้าครบ 3 อย่างและจองตั๋วได้', 'Berhasil dengan ketiga item dan pemesanan tiket']
    },
    t057: {
      t: ['Title veteran', '称号の古参', '称号老手', '稱號老手', 'Lão làng danh hiệu',
          'Veterano de títulos', 'Veterano de títulos', 'รุ่นเก๋าแห่งฉายา', 'Veteran gelar'],
      c: ['Collect 80 or more titles', '称号を80種以上集める',
          '收集80种以上称号', '收集80種以上稱號', 'Sưu tầm 80 danh hiệu trở lên',
          'Reúne 80 títulos o más', 'Junte 80 títulos ou mais',
          'สะสมฉายา 80 แบบขึ้นไป', 'Kumpulkan 80 gelar atau lebih']
    },
    t058: {
      t: ['First title of my life', '人生初の称号', '人生第一个称号', '人生第一個稱號', 'Danh hiệu đầu tiên trong đời',
          'El primer título de mi vida', 'O primeiro título da minha vida', 'ฉายาแรกในชีวิต', 'Gelar pertama seumur hidup'],
      c: ['Earn your first title of any kind', 'どんな称号でも初めて1個もらう',
          '获得第一个称号', '獲得第一個稱號', 'Nhận danh hiệu đầu tiên',
          'Consigue tu primer título', 'Ganhe seu primeiro título',
          'ได้ฉายาแรกสักหนึ่งอัน', 'Dapatkan gelar pertama']
    },
    t059: {
      t: ['Title collector', '称号コレクター', '称号收藏家', '稱號收藏家', 'Nhà sưu tầm danh hiệu',
          'Coleccionista de títulos', 'Colecionador de títulos', 'นักสะสมฉายา', 'Kolektor gelar'],
      c: ['Collect 20 titles', '称号を20種集める',
          '收集20种称号', '收集20種稱號', 'Sưu tầm 20 danh hiệu',
          'Reúne 20 títulos', 'Junte 20 títulos',
          'สะสมฉายา 20 แบบ', 'Kumpulkan 20 gelar']
    },
    t060: {
      t: ['Full five-player collection', '5人フルコレクション', '五人全套收藏', '五人全套收藏', 'Bộ sưu tập đủ 5 người',
          'Colección completa de los cinco', 'Coleção completa dos cinco', 'คอลเลกชันครบทั้งห้า', 'Koleksi lengkap kelimanya'],
      c: ['Buy a marking jersey for all five players', '5人全員のマーキングユニフォームを1着ずつ購入',
          '买齐5位选手各一件印记队服', '買齊5位選手各一件印記隊服', 'Mua áo có dấu cho cả 5 tuyển thủ',
          'Compra una camiseta con marca de los cinco jugadores', 'Compre uma camisa com marca dos cinco jogadores',
          'ซื้อเสื้อลายครบทั้งห้าคน', 'Beli jersey bertanda untuk kelima pemain']
    },
    t061: {
      t: ['Love letter, erased three times', '初めての手紙を3回消した', '第一封信删了三次', '第一封信刪了三次', 'Lá thư đầu xóa ba lần',
          'Primera carta borrada tres veces', 'Primeira carta apagada três vezes', 'จดหมายแรกที่ลบสามครั้ง', 'Surat pertama dihapus tiga kali'],
      c: ['Leave your first post in the message book', 'メッセージブックに最初の書き込みをする',
          '在留言册留下第一条', '在留言冊留下第一則', 'Để lại bài đầu tiên trong sổ lưu bút',
          'Deja tu primer mensaje en el libro', 'Deixe sua primeira mensagem no livro',
          'เขียนข้อความแรกในสมุดข้อความ', 'Tinggalkan pesan pertama di buku pesan']
    },
    t062: {
      t: ['7-day cheer streak', '7日連続応援', '连续应援7天', '連續應援7天', 'Cổ vũ 7 ngày liên tiếp',
          '7 días seguidos de ánimo', '7 dias seguidos de torcida', 'เชียร์ต่อเนื่อง 7 วัน', 'Sorakan 7 hari berturut'],
      c: ['Leave a 1-second cheer 7 days in a row', '7日連続で1秒応援を送る',
          '连续7天留下1秒应援', '連續7天留下1秒應援', 'Gửi cổ vũ 1 giây 7 ngày liên tiếp',
          'Deja un ánimo de 1 segundo 7 días seguidos', 'Deixe um incentivo de 1 segundo 7 dias seguidos',
          'ส่งกำลังใจ 1 วินาทีติดกัน 7 วัน', 'Kirim sorakan 1 detik 7 hari berturut-turut']
    },
    t063: {
      t: ['100 cheers', '応援100連打', '应援100连击', '應援100連擊', '100 lần cổ vũ',
          '100 ánimos', '100 torcidas', 'เชียร์ 100 ครั้ง', '100 sorakan'],
      c: ['Reach 100 total 1-second cheers', '1秒応援を通算100回送る',
          '累计留下100次1秒应援', '累計留下100次1秒應援', 'Đạt tổng 100 lần cổ vũ 1 giây',
          'Llega a 100 ánimos de 1 segundo', 'Chegue a 100 incentivos de 1 segundo',
          'ส่งกำลังใจ 1 วินาทีครบ 100 ครั้ง', 'Capai 100 sorakan 1 detik']
    },
    t064: {
      t: ['Cheer song DJ', '応援歌DJ', '应援曲DJ', '應援曲DJ', 'DJ nhạc cổ vũ',
          'DJ de canciones de ánimo', 'DJ de músicas de torcida', 'ดีเจเพลงเชียร์', 'DJ lagu sorakan'],
      c: ['Register 5 song recommendations', '曲の推薦を5曲登録する',
          '登记5首推荐歌曲', '登記5首推薦歌曲', 'Đăng ký 5 bài hát đề xuất',
          'Registra 5 canciones recomendadas', 'Registre 5 músicas recomendadas',
          'เพิ่มเพลงแนะนำ 5 เพลง', 'Daftarkan 5 rekomendasi lagu']
    },
    t065: {
      t: ['Question of the day regular', '今日の質問の常連', '今日问题常客', '今日問題常客', 'Khách quen câu hỏi hôm nay',
          'Asiduo a la pregunta del día', 'Cliente da pergunta do dia', 'ขาประจำคำถามวันนี้', 'Langganan pertanyaan hari ini'],
      c: ['Answer the question of the day 20 times', '今日の質問に20回参加する',
          '参与今日问题20次', '參與今日問題20次', 'Trả lời câu hỏi hôm nay 20 lần',
          'Responde la pregunta del día 20 veces', 'Responda à pergunta do dia 20 vezes',
          'ตอบคำถามวันนี้ 20 ครั้ง', 'Jawab pertanyaan hari ini 20 kali']
    },
    t066: {
      t: ['What’s today’s theme?', '今日のテーマは？', '今天的主题是？', '今天的主題是？', 'Hôm nay chủ đề gì?',
          '¿Tema de hoy?', 'Tema de hoje?', 'วันนี้ธีมอะไร?', 'Tema hari ini?'],
      c: ['Apply both themes (dark and white)', 'テーマ2種（ダーク・ホワイト）を両方適用',
          '两种主题（深色、白色）都应用一次', '兩種主題（深色、白色）都套用一次', 'Áp dụng cả hai chủ đề (tối và trắng)',
          'Aplica los dos temas (oscuro y blanco)', 'Aplique os dois temas (escuro e branco)',
          'ใช้ธีมทั้งสองแบบ (มืดและขาว)', 'Terapkan kedua tema (gelap dan putih)']
    },
    t067: {
      t: ['Notification duty', '通知担当', '通知担当', '通知擔當', 'Người phụ trách thông báo',
          'Encargado de avisos', 'Responsável pelos avisos', 'ผู้ดูแลการแจ้งเตือน', 'Petugas notifikasi'],
      c: ['Set match notifications for 5 games in the calendar', 'カレンダーで試合通知を5試合設定',
          '在日历里设置5场比赛通知', '在行事曆裡設定5場比賽通知', 'Đặt thông báo 5 trận trong lịch',
          'Configura avisos para 5 partidos en el calendario', 'Configure avisos para 5 jogos no calendário',
          'ตั้งแจ้งเตือนแมตช์ 5 นัดในปฏิทิน', 'Set notifikasi 5 pertandingan di kalender']
    },
    t068: {
      t: ['Match-day max hype', '試合日のテンションMAX', '比赛日兴奋MAX', '比賽日興奮MAX', 'Hứng khởi ngày thi đấu tối đa',
          'Emoción máxima en día de partido', 'Hype máximo em dia de jogo', 'ตื่นเต้นสุดในวันแข่ง', 'Semangat maksimal hari tanding'],
      c: ['Succeed at your first open run on a match day or anniversary', '試合日・記念日当日の開店ダッシュに初成功',
          '在比赛日或纪念日当天首次抢购成功', '在比賽日或紀念日當天首次搶購成功', 'Săn hàng thành công lần đầu vào ngày thi đấu hoặc kỷ niệm',
          'Consigue tu primer lanzamiento en día de partido o aniversario', 'Consiga seu primeiro lançamento em dia de jogo ou aniversário',
          'แย่งซื้อสำเร็จครั้งแรกในวันแข่งหรือวันครบรอบ', 'Berhasil peluncuran pertama di hari tanding atau anniversary']
    },
    t069: {
      t: ['Full fan cheer lap', 'ファン応援一周', '粉丝应援一整圈', '粉絲應援一整圈', 'Một vòng cổ vũ',
          'Una vuelta completa de ánimo', 'Uma volta completa de torcida', 'เชียร์ครบหนึ่งรอบ', 'Satu putaran sorakan'],
      c: ['Use cheer, question of the day, song recommendation and message book at least once each', '応援・今日の質問・曲推薦・メッセージブックをそれぞれ1回以上利用',
          '应援、今日问题、歌曲推荐、留言册各用一次以上', '應援、今日問題、歌曲推薦、留言冊各用一次以上',
          'Dùng cổ vũ, câu hỏi hôm nay, gợi ý nhạc và sổ lưu bút mỗi thứ một lần',
          'Usa ánimo, pregunta del día, recomendación de canción y libro al menos una vez cada uno',
          'Use torcida, pergunta do dia, recomendação de música e livro ao menos uma vez cada',
          'ใช้เชียร์ คำถามวันนี้ แนะนำเพลง และสมุดข้อความอย่างละครั้ง', 'Gunakan sorakan, pertanyaan hari ini, rekomendasi lagu, dan buku pesan masing-masing sekali']
    },
    t070: {
      t: ['Match alert ON', '試合通知ON', '比赛通知ON', '比賽通知ON', 'Bật thông báo trận',
          'Aviso de partido ON', 'Aviso de jogo ON', 'เปิดแจ้งเตือนแมตช์', 'Notifikasi tanding ON'],
      c: ['Turn on your first match notification in the calendar', 'カレンダーで初めての試合通知をオンにする',
          '在日历里打开第一场比赛通知', '在行事曆裡開啟第一場比賽通知', 'Bật thông báo trận đầu tiên trong lịch',
          'Activa tu primer aviso de partido en el calendario', 'Ative seu primeiro aviso de jogo no calendário',
          'เปิดแจ้งเตือนแมตช์ครั้งแรกในปฏิทิน', 'Nyalakan notifikasi pertandingan pertama di kalender']
    },
    t071: {
      t: ['Watch all three live', '3連戦リアタイ', '三连战看直播', '三連戰看直播', 'Xem trực tiếp cả 3 trận',
          'Ver los tres en directo', 'Assistir aos três ao vivo', 'ดูสดครบสามแมตช์', 'Nonton ketiganya live'],
      c: ['Turn on alerts for 3 matches in a row and watch live', '3試合連続で通知をオンにしてリアタイする',
          '连续3场打开通知并看直播', '連續3場開啟通知並看直播', 'Bật thông báo 3 trận liên tiếp và xem trực tiếp',
          'Activa avisos de 3 partidos seguidos y velos en directo', 'Ative avisos de 3 jogos seguidos e assista ao vivo',
          'เปิดแจ้งเตือน 3 นัดติดและดูสด', 'Nyalakan notifikasi 3 pertandingan berturut dan nonton live']
    },
    t072: {
      t: ['Remembering the title day', '優勝記念日を祝う', '记得夺冠纪念日', '記得奪冠紀念日', 'Nhớ ngày vô địch',
          'Recordar el aniversario del título', 'Lembrar o aniversário do título', 'จำวันครบรอบแชมป์', 'Mengingat hari juara'],
      c: ['Set one anniversary notification', '記念日通知を1つ設定',
          '设置1个纪念日通知', '設定1個紀念日通知', 'Đặt một thông báo ngày kỷ niệm',
          'Configura un aviso de aniversario', 'Configure um aviso de aniversário',
          'ตั้งแจ้งเตือนวันครบรอบหนึ่งรายการ', 'Set satu notifikasi anniversary']
    },
    t073: {
      t: ['Highlight binge', 'ハイライト一気見', '高光连看', '精華連看', 'Cày highlight',
          'Maratón de highlights', 'Maratona de melhores momentos', 'ดูไฮไลต์รวด', 'Maraton highlight'],
      c: ['Watch 10 highlights in the video tab', '動画タブでハイライトを10本視聴',
          '在视频页看10个高光', '在影片頁看10個精華', 'Xem 10 highlight ở tab video',
          'Ve 10 highlights en la pestaña de vídeos', 'Assista a 10 melhores momentos na aba de vídeos',
          'ดูไฮไลต์ 10 คลิปในแท็บวิดีโอ', 'Tonton 10 highlight di tab video']
    },
    t074: {
      t: ['Full-match watcher', 'フルマッチ観戦派', '全场回放党', '全場回放黨', 'Người xem trọn trận',
          'Espectador de partidos completos', 'Espectador de partidas completas', 'สายดูแมตช์เต็ม', 'Penonton full match'],
      c: ['Finish 3 full-match videos', 'フルマッチ動画を3本見終える',
          '看完3场完整比赛', '看完3場完整比賽', 'Xem hết 3 video trọn trận',
          'Termina 3 vídeos de partido completo', 'Termine 3 vídeos de partida completa',
          'ดูวิดีโอแมตช์เต็มจบ 3 คลิป', 'Selesaikan 3 video full match']
    },
    t075: {
      t: ['Match history habit', '戦績チェックは習慣', '看战绩成习惯', '看戰績成習慣', 'Thói quen xem lịch sử đấu',
          'El hábito de mirar estadísticas', 'O hábito de ver estatísticas', 'นิสัยเช็กสถิติ', 'Kebiasaan cek statistik'],
      c: ['Check solo queue results 3 days in a row', '3日連続でソロランク戦績を確認',
          '连续3天查看单排战绩', '連續3天查看單排戰績', 'Xem kết quả xếp hạng đơn 3 ngày liền',
          'Revisa las partidas de solo cola 3 días seguidos', 'Confira as partidas de fila solo 3 dias seguidos',
          'เช็กผลโซโล่คิวติดกัน 3 วัน', 'Cek hasil solo queue 3 hari berturut-turut']
    },
    t076: {
      t: ['Laning stats analyst', 'レーン戦指標アナリスト', '对线数据分析师', '對線數據分析師', 'Chuyên gia chỉ số đi đường',
          'Analista de datos de línea', 'Analista de dados de rota', 'นักวิเคราะห์สถิติเลน', 'Analis statistik lane'],
      c: ['Open match details 10 times', '戦績詳細を10回開く',
          '打开战绩详情10次', '開啟戰績詳情10次', 'Mở chi tiết trận 10 lần',
          'Abre los detalles de partida 10 veces', 'Abra os detalhes da partida 10 vezes',
          'เปิดรายละเอียดแมตช์ 10 ครั้ง', 'Buka detail pertandingan 10 kali']
    },
    t077: {
      t: ['Witnessed a 5-game win streak', '公式戦5連勝を目撃', '见证官方赛5连胜', '見證官方賽5連勝', 'Chứng kiến 5 trận thắng liên tiếp',
          'Presencié 5 victorias seguidas', 'Presenciei 5 vitórias seguidas', 'ได้เห็นชนะ 5 นัดติด', 'Menyaksikan 5 kemenangan beruntun'],
      c: ['Check a 5-game official match win streak', '公式戦5連勝の記録を確認',
          '查看一次官方赛5连胜战绩', '查看一次官方賽5連勝戰績', 'Xem chuỗi 5 trận thắng chính thức',
          'Consulta una racha de 5 victorias oficiales', 'Confira uma sequência de 5 vitórias oficiais',
          'ดูสถิติชนะ 5 นัดติดในแมตช์ทางการ', 'Cek rekor 5 kemenangan beruntun di laga resmi']
    },
    t078: {
      t: ['Finished all 5 message books', 'メッセージブック5冊制覇', '五本留言册全完成', '五本留言冊全完成', 'Hoàn thành cả 5 cuốn sổ',
          'Terminé los 5 libros', 'Terminei os 5 livros', 'ครบทั้ง 5 เล่ม', 'Tuntaskan kelima buku'],
      c: ['Write at least one post in each of the 5 message books', 'メッセージブック5冊にそれぞれ1件以上書く',
          '在五本留言册里各写至少一条', '在五本留言冊裡各寫至少一則', 'Viết ít nhất một bài trong mỗi cuốn trong 5 cuốn sổ',
          'Escribe al menos un mensaje en cada uno de los 5 libros', 'Escreva ao menos uma mensagem em cada um dos 5 livros',
          'เขียนอย่างน้อยหนึ่งข้อความในสมุดข้อความทั้ง 5 เล่ม', 'Tulis minimal satu pesan di kelima buku pesan']
    },
    t079: {
      t: ['Message-book doting fan', 'メッセージブックの熱血ファン', '留言册痴情粉', '留言冊癡情粉', 'Fan cuồng sổ lưu bút',
          'Fan empalagoso del libro', 'Fã apaixonado do livro', 'แฟนคลับสายเขียนยาว', 'Fan lebay buku pesan'],
      c: ['Write a long letter of 100+ characters in the message book', 'メッセージブックに100字以上の長文を書く',
          '在留言册写100字以上的长信', '在留言冊寫100字以上的長信', 'Viết lá thư dài 100 ký tự trở lên trong sổ lưu bút',
          'Escribe una carta larga de más de 100 caracteres', 'Escreva uma carta longa de mais de 100 caracteres',
          'เขียนจดหมายยาว 100 ตัวอักษรขึ้นไปในสมุดข้อความ', 'Tulis surat panjang 100 karakter lebih di buku pesan']
    },
    t080: {
      t: ['Took 3 surveys', 'アンケート3回参加', '参与3次问卷', '參與3次問卷', 'Tham gia 3 khảo sát',
          'Participé en 3 encuestas', 'Participei de 3 enquetes', 'ตอบแบบสอบถาม 3 ครั้ง', 'Ikut 3 survei'],
      c: ['Complete 3 app surveys', 'アプリのアンケートを3回完了',
          '完成3次应用问卷', '完成3次應用程式問卷', 'Hoàn thành 3 khảo sát của app',
          'Completa 3 encuestas de la app', 'Complete 3 enquetes do app',
          'ทำแบบสอบถามในแอปครบ 3 ครั้ง', 'Selesaikan 3 survei aplikasi']
    },
    t081: {
      t: ['Survey idea king', 'アンケートのアイデア王', '问卷点子王', '問卷點子王', 'Vua ý tưởng khảo sát',
          'Rey de las ideas en encuestas', 'Rei das ideias em enquetes', 'ราชาไอเดียแบบสอบถาม', 'Raja ide survei'],
      c: ['Write 5 free-text survey opinions', 'アンケートの自由意見を5回書く',
          '写5次问卷自由意见', '寫5次問卷自由意見', 'Viết 5 ý kiến tự do cho khảo sát',
          'Escribe 5 opiniones libres en encuestas', 'Escreva 5 opiniões livres em enquetes',
          'เขียนความคิดเห็นอิสระในแบบสอบถาม 5 ครั้ง', 'Tulis 5 opini bebas di survei']
    },
    t082: {
      t: ['7-day attendance', '7日皆勤', '7天全勤', '7天全勤', 'Điểm danh 7 ngày',
          'Asistencia de 7 días', 'Presença de 7 dias', 'เข้าใช้งานครบ 7 วัน', 'Hadir 7 hari'],
      c: ['Visit 7 days in a row', '7日連続でアクセス',
          '连续7天访问', '連續7天造訪', 'Truy cập 7 ngày liên tiếp',
          'Entra 7 días seguidos', 'Acesse 7 dias seguidos',
          'เข้าใช้งานติดกัน 7 วัน', 'Buka 7 hari berturut-turut']
    },
    t083: {
      t: ['7 a.m. cheer', '朝7時の応援', '早上7点应援', '早上7點應援', 'Cổ vũ 7 giờ sáng',
          'Ánimo de las 7 a.m.', 'Torcida das 7 da manhã', 'เชียร์ตอน 7 โมงเช้า', 'Sorakan jam 7 pagi'],
      c: ['Leave a cheer between 6 and 8 a.m.', '午前6〜8時に応援を送る',
          '在上午6点到8点之间应援', '在上午6點到8點之間應援', 'Gửi cổ vũ từ 6 đến 8 giờ sáng',
          'Deja un ánimo entre las 6 y las 8 a.m.', 'Deixe uma torcida entre 6 e 8 da manhã',
          'ส่งกำลังใจช่วง 6–8 โมงเช้า', 'Kirim sorakan antara jam 6–8 pagi']
    },
    t084: {
      t: ['Birthday cheer in 1 second', '誕生日お祝い1秒', '生日祝福1秒搞定', '生日祝福1秒搞定', 'Chúc sinh nhật 1 giây',
          'Felicidades en 1 segundo', 'Parabéns em 1 segundo', 'อวยพรวันเกิด 1 วินาที', 'Ucapan ulang tahun 1 detik'],
      c: ['Leave a cheer on a player’s birthday', '選手の誕生日当日に応援を送る',
          '在选手生日当天应援', '在選手生日當天應援', 'Gửi cổ vũ vào đúng sinh nhật tuyển thủ',
          'Deja un ánimo el día del cumpleaños del jugador', 'Deixe uma torcida no dia do aniversário do jogador',
          'ส่งกำลังใจในวันเกิดนักแข่ง', 'Kirim sorakan di hari ulang tahun pemain']
    },
    t085: {
      t: ['3 buys in a row', '3連続フル買い', '连续三次全买', '連續三次全買', 'Mua liên tiếp 3 lần',
          '3 compras seguidas', '3 compras seguidas', 'ซื้อติดกัน 3 ครั้ง', 'Beli 3 kali berturut'],
      c: ['Buy 3 times in a row in Live goods mode', 'グッズ実戦モードで3連続購入成功',
          '在周边实战模式连续买下3次', '在周邊實戰模式連續買下3次', 'Mua 3 lần liên tiếp ở chế độ merch thực chiến',
          'Compra 3 veces seguidas en el modo real de merch', 'Compre 3 vezes seguidas no modo real de merch',
          'ซื้อติดกัน 3 ครั้งในโหมดแข่งจริงสินค้า', 'Beli 3 kali berturut-turut di mode live merch']
    },
    t086: {
      t: ['50 open-run club', '開店ダッシュ50戦クラブ', '抢购50局俱乐部', '搶購50局俱樂部', 'Câu lạc bộ 50 ván',
          'Club de las 50 rondas', 'Clube das 50 rodadas', 'คลับ 50 รอบ', 'Klub 50 ronde'],
      c: ['Play 50 total rounds', '通算50戦挑戦',
          '累计挑战50局', '累計挑戰50局', 'Chơi tổng cộng 50 ván',
          'Juega 50 rondas en total', 'Jogue 50 rodadas no total',
          'เล่นครบ 50 รอบ', 'Main total 50 ronde']
    },
    t087: {
      t: ['30-day attendance award', '30日皆勤賞', '30天全勤奖', '30天全勤獎', 'Giải điểm danh 30 ngày',
          'Premio de 30 días', 'Prêmio de 30 dias', 'รางวัลเข้าใช้งาน 30 วัน', 'Penghargaan hadir 30 hari'],
      c: ['Visit 30 total days (not consecutive)', '通算30日アクセス（連続でなくてOK）',
          '累计访问30天（不用连续）', '累計造訪30天（不用連續）', 'Truy cập tổng 30 ngày (không cần liên tiếp)',
          'Entra 30 días en total (no hace falta seguidos)', 'Acesse 30 dias no total (não precisa ser seguido)',
          'เข้าใช้งานรวม 30 วัน (ไม่ต้องติดกัน)', 'Buka total 30 hari (tidak harus berturut)']
    },
    t088: {
      t: ['Frame-by-frame analyst', 'フレーム単位の分析官', '逐帧分析师', '逐幀分析師', 'Nhà phân tích từng khung hình',
          'Analista fotograma a fotograma', 'Analista quadro a quadro', 'นักวิเคราะห์ระดับเฟรม', 'Analis per frame'],
      c: ['Watch 5 official match videos', '公式試合動画を5本視聴',
          '观看5个官方比赛视频', '觀看5個官方比賽影片', 'Xem 5 video trận chính thức',
          'Ve 5 vídeos de partidos oficiales', 'Assista a 5 vídeos de partidas oficiais',
          'ดูวิดีโอแมตช์ทางการ 5 คลิป', 'Tonton 5 video pertandingan resmi']
    },
    t089: {
      t: ['Rift CCTV', '峡谷CCTV', '峡谷监控', '峽谷監控', 'CCTV Summoner’s Rift',
          'CCTV de la Grieta', 'CCTV da Fenda', 'กล้องวงจรปิดหุบเขา', 'CCTV Summoner’s Rift'],
      c: ['Check the solo queue records of all five players', 'ソロランクで5人全員の戦績を確認',
          '查看5位选手的单排战绩', '查看5位選手的單排戰績', 'Xem lịch sử xếp hạng đơn của cả 5 người',
          'Revisa las partidas de solo cola de los cinco', 'Confira as partidas de fila solo dos cinco',
          'เช็กสถิติโซโล่คิวของทั้งห้าคน', 'Cek rekor solo queue kelima pemain']
    },
    t090: {
      t: ['One-shot clear', 'ワンショットクリア', '一击通关', '一擊通關', 'Hoàn thành một phát',
          'Victoria de un solo tiro', 'Vitória de um só golpe', 'จบในครั้งเดียว', 'Tuntas sekali klik'],
      c: ['Buy without refreshing', '一度も更新せずに購入成功',
          '一次都不刷新就买下', '一次都不重新整理就買下', 'Mua mà không làm mới lần nào',
          'Compra sin refrescar', 'Compre sem atualizar',
          'ซื้อโดยไม่ต้องรีเฟรช', 'Beli tanpa memuat ulang']
    },
    t091: {
      t: ['Surrender refused', '降参拒否', '拒绝投降', '拒絕投降', 'Từ chối đầu hàng',
          'Rendición rechazada', 'Desistência recusada', 'ปฏิเสธยอมแพ้', 'Menolak menyerah'],
      c: ['Press “try again” 5 times in a row after failing', '失敗後に「もう一度」を5連続で押す',
          '失败后连续按5次“再来一次”', '失敗後連續按5次「再試一次」', 'Bấm “thử lại” 5 lần liên tiếp sau khi thua',
          'Pulsa «intentar de nuevo» 5 veces seguidas tras fallar', 'Pressione “tentar de novo” 5 vezes seguidas após falhar',
          'กด “ลองอีกครั้ง” 5 ครั้งติดหลังพลาด', 'Tekan “coba lagi” 5 kali berturut setelah gagal']
    },
    t092: {
      t: ['Just one more game', '1戦だけして寝る', '再打一局就睡', '再打一局就睡', 'Thêm một ván rồi ngủ',
          'Una partida más y duermo', 'Mais uma partida e durmo', 'อีกเกมเดียวแล้วนอน', 'Satu game lagi lalu tidur'],
      c: ['Play 3 rounds in a row between midnight and 5 a.m.', '深夜0〜5時に3戦連続でプレイ',
          '在凌晨0点到5点连玩3局', '在凌晨0點到5點連玩3局', 'Chơi 3 ván liên tiếp từ 0 đến 5 giờ sáng',
          'Juega 3 rondas seguidas entre las 0 y las 5 a.m.', 'Jogue 3 rodadas seguidas entre 0h e 5h',
          'เล่นติดกัน 3 รอบช่วงเที่ยงคืนถึงตี 5', 'Main 3 ronde berturut antara jam 0–5 pagi']
    },
    t093: {
      t: ['All five on my side', '5人みんな味方', '五个人都是我的人', '五個人都是我的人', 'Cả năm đều về phe tôi',
          'Los cinco de mi lado', 'Os cinco do meu lado', 'ทั้งห้าอยู่ข้างฉัน', 'Kelimanya di pihakku'],
      c: ['Earn all 5 player marking titles', '5人のマーキング称号を5つとも獲得',
          '获得5位选手的印记称号', '獲得5位選手的印記稱號', 'Nhận đủ 5 danh hiệu đánh dấu của 5 người',
          'Consigue los 5 títulos de marca de los jugadores', 'Ganhe os 5 títulos de marca dos jogadores',
          'ได้ฉายาลายของทั้ง 5 คนครบ', 'Dapatkan kelima gelar tanda pemain']
    },
    t094: {
      t: ['Human stopwatch', '人間ストップウォッチ', '人肉秒表', '人肉碼表', 'Đồng hồ bấm giây sống',
          'Cronómetro humano', 'Cronômetro humano', 'นาฬิกาจับเวลามนุษย์', 'Stopwatch manusia'],
      c: ['Buy within 0.00–0.09 seconds of the top of the hour', '定刻＋0.00〜0.09秒以内に購入成功',
          '在整点后0.00–0.09秒内买下', '在整點後0.00–0.09秒內買下', 'Mua trong 0,00–0,09 giây sau đúng giờ',
          'Compra en 0,00–0,09 s tras la hora en punto', 'Compre em 0,00–0,09 s após a hora exata',
          'ซื้อภายใน 0.00–0.09 วินาทีหลังตรงเวลา', 'Beli dalam 0,00–0,09 detik setelah tepat jam']
    },
    t095: {
      t: ['Three in a row before checkout', '決済画面の前で3連続', '结账前连续三次', '結帳前連續三次', 'Ba lần liên tiếp trước thanh toán',
          'Tres seguidas antes del pago', 'Três seguidas antes do pagamento', 'สามครั้งติดหน้าจอชำระเงิน', 'Tiga kali berturut sebelum bayar'],
      c: ['Face a sell-out or timeout 3 times in a row right before paying', '決済直前に品切れ・タイムアウトを3連続で経験',
          '付款前连续遇到3次售罄或超时', '付款前連續遇到3次售罄或逾時', 'Gặp hết hàng hoặc quá giờ 3 lần liên tiếp trước khi thanh toán',
          'Sufre un agotado o un tiempo agotado 3 veces seguidas antes de pagar', 'Enfrente um esgotado ou timeout 3 vezes seguidas antes de pagar',
          'เจอสินค้าหมดหรือหมดเวลา 3 ครั้งติดก่อนชำระเงิน', 'Alami habis atau timeout 3 kali berturut sebelum bayar']
    },
    t096: {
      t: ['Data-driven open run', 'データ重視の開店ダッシュ', '数据驱动的抢购', '數據驅動的搶購', 'Săn hàng dựa trên dữ liệu',
          'Lanzamiento basado en datos', 'Lançamento baseado em dados', 'แย่งซื้อด้วยข้อมูล', 'Peluncuran berbasis data'],
      c: ['Succeed at an open run right after checking match records', '戦績を確認した直後に開店ダッシュ成功',
          '看战绩后立刻抢购成功', '看戰績後立刻搶購成功', 'Săn hàng thành công ngay sau khi xem lịch sử đấu',
          'Consigue un lanzamiento justo después de mirar las estadísticas', 'Consiga um lançamento logo após ver as estatísticas',
          'แย่งซื้อสำเร็จทันทีหลังเช็กสถิติ', 'Berhasil peluncuran tepat setelah cek statistik']
    },
    t097: {
      t: ['Practice 5, live 1', '練習5回、実戦1回', '练习5次，实战1次', '練習5次，實戰1次', 'Luyện 5, thực chiến 1',
          'Práctica 5, real 1', 'Treino 5, real 1', 'ซ้อม 5 แข่งจริง 1', 'Latihan 5, live 1'],
      c: ['Succeed 5 practice runs in a row, then succeed in live mode', '練習5連続成功の後、実戦モードで成功',
          '连续5次练习成功后，在实战模式成功', '連續5次練習成功後，在實戰模式成功', 'Thành công 5 lần luyện liên tiếp rồi thành công ở thực chiến',
          'Consigue 5 prácticas seguidas y luego acierta en el modo real', 'Consiga 5 treinos seguidos e depois acerte no modo real',
          'ซ้อมสำเร็จ 5 ครั้งติดแล้วไปแข่งจริงให้สำเร็จ', 'Berhasil 5 latihan berturut lalu berhasil di mode live']
    },
    t098: {
      t: ['Ddimbungi at 3 a.m.', '午前3時のディムブンイ', '凌晨3点的Ddimbungi', '凌晨3點的Ddimbungi', 'Ddimbungi lúc 3 giờ sáng',
          'Ddimbungi a las 3 a.m.', 'Ddimbungi às 3 da manhã', 'Ddimbungi ตอนตี 3', 'Ddimbungi jam 3 pagi'],
      c: ['Log in between 3 and 4 a.m.', '午前3〜4時にアクセスする',
          '在凌晨3点到4点之间登录', '在凌晨3點到4點之間登入', 'Đăng nhập từ 3 đến 4 giờ sáng',
          'Entra entre las 3 y las 4 a.m.', 'Acesse entre 3 e 4 da manhã',
          'เข้าสู่ระบบช่วงตี 3–4', 'Masuk antara jam 3–4 pagi']
    },
    t099: {
      t: ['Hidden title hunter', '隠れ称号ハンター', '隐藏称号猎人', '隱藏稱號獵人', 'Thợ săn danh hiệu ẩn',
          'Cazador de títulos ocultos', 'Caçador de títulos ocultos', 'นักล่าฉายาซ่อนเร้น', 'Pemburu gelar tersembunyi'],
      c: ['Unlock 3 hidden (???) titles', '隠し（???）称号を3個解放',
          '解锁3个隐藏（???）称号', '解鎖3個隱藏（???）稱號', 'Mở 3 danh hiệu ẩn (???)',
          'Desbloquea 3 títulos ocultos (???)', 'Desbloqueie 3 títulos ocultos (???)',
          'ปลดล็อกฉายาซ่อนเร้น (???) 3 อัน', 'Buka 3 gelar tersembunyi (???)']
    },
    t100: {
      t: ['100-day attendance', '100日皆勤', '100天全勤', '100天全勤', 'Điểm danh 100 ngày',
          'Asistencia de 100 días', 'Presença de 100 dias', 'เข้าใช้งานครบ 100 วัน', 'Hadir 100 hari'],
      c: ['Visit 100 total days', '通算100日アクセス',
          '累计访问100天', '累計造訪100天', 'Truy cập tổng 100 ngày',
          'Entra 100 días en total', 'Acesse 100 dias no total',
          'เข้าใช้งานรวม 100 วัน', 'Buka total 100 hari']
    }
  };

  /* 🗓️ 주간 한정 히든 칭호 12주 — 공개되는 순간에도 각 언어로 바로 보이게 */
  var W = {
    W01: ['Secret Ticket No. 1', '1番目のシークレットチケット', '1号秘密门票', '1號祕密門票', 'Vé Bí Mật Số 1',
          'Ticket secreto N.º 1', 'Ingresso Secreto Nº 1', 'ตั๋วลับใบที่ 1', 'Tiket Rahasia No. 1'],
    W02: ['Secret Dotori', 'シークレットどんぐり', '秘密橡果', '祕密橡果', 'Dotori bí mật',
          'Dotori secreto', 'Dotori secreto', 'โดโตริลับ', 'Dotori rahasia'],
    W03: ['Midnight Wolf', 'ミッドナイトウルフ', '午夜之狼', '午夜之狼', 'Sói nửa đêm',
          'Lobo de medianoche', 'Lobo da meia-noite', 'หมาป่าเที่ยงคืน', 'Serigala tengah malam'],
    W04: ['North Star of 8 p.m.', '20時の北極星', '20点的北极星', '20點的北極星', 'Sao Bắc Đẩu 20 giờ',
          'Estrella polar de las 20:00', 'Estrela polar das 20h', 'ดาวเหนือเวลา 20:00', 'Bintang utara jam 20.00'],
    W05: ['One-shot showdown', '一発勝負', '一球定胜负', '一球定勝負', 'Một phát định thắng thua',
          'Duelo a un tiro', 'Duelo em um lance', 'ดวลนัดเดียว', 'Duel satu tembakan'],
    W06: ['Rakan’s golden feather', 'ラカンの黄金の羽', '洛的黄金羽毛', '洛的黃金羽毛', 'Lông vàng của Rakan',
          'La pluma dorada de Rakan', 'A pena dourada de Rakan', 'ขนทองของ Rakan', 'Bulu emas Rakan'],
    W07: ['Ddimbungi guardians', 'ディムブンイ守護団', 'Ddimbungi守护团', 'Ddimbungi守護團', 'Đội bảo vệ Ddimbungi',
          'Guardianes Ddimbungi', 'Guardiões Ddimbungi', 'หน่วยพิทักษ์ Ddimbungi', 'Penjaga Ddimbungi'],
    W08: ['Ddimbungi lighting ceremony', 'ディムブンイ点灯式', 'Ddimbungi点灯仪式', 'Ddimbungi點燈儀式', 'Lễ thắp sáng Ddimbungi',
          'Ceremonia de luces Ddimbungi', 'Cerimônia de luzes Ddimbungi', 'พิธีจุดไฟ Ddimbungi', 'Upacara lampu Ddimbungi'],
    W09: ['Legend of 0 seconds', '0秒台の伝説', '0秒的传说', '0秒的傳說', 'Huyền thoại 0 giây',
          'La leyenda del 0', 'A lenda dos 0 s', 'ตำนาน 0 วินาที', 'Legenda 0 detik'],
    W10: ['Unbreakable DK spirit', '折れないDKスピリット', '不折的DK之心', '不折的DK之心', 'Tinh thần DK không gục ngã',
          'El espíritu DK que no se dobla', 'O espírito DK que não dobra', 'ใจ DK ที่ไม่ยอมหัก', 'Semangat DK yang tak patah'],
    W11: ['Owner of the golden ticket', '黄金チケットの持ち主', '黄金门票的主人', '黃金門票的主人', 'Chủ nhân vé vàng',
          'El dueño del ticket dorado', 'O dono do ingresso dourado', 'เจ้าของตั๋วทอง', 'Pemilik tiket emas'],
    W12: ['Dplus full roster', 'ディプラス・ロスター完全体', 'Dplus完整阵容', 'Dplus完整陣容', 'Đội hình Dplus đầy đủ',
          'Plantilla completa de Dplus', 'Elenco completo da Dplus', 'ไลน์อัป Dplus ครบชุด', 'Roster lengkap Dplus']
  };

  var LANGS = ['en', 'ja', 'zh', 'tw', 'vi', 'es', 'pt', 'th', 'id'];
  var dict = {};
  LANGS.forEach(function (l) { dict[l] = {}; });
  Object.keys(T).forEach(function (id) {
    LANGS.forEach(function (l, i) {
      dict[l]['dkt.tt.' + id] = T[id].t[i];
      dict[l]['dkt.tc.' + id] = T[id].c[i];
    });
  });
  Object.keys(W).forEach(function (id) {
    LANGS.forEach(function (l, i) { dict[l]['dkt.wt.' + id] = W[id][i]; });
  });
  global.I18N.add(dict);
  /* v3.64.2 — 응원 글에 다른 언어로 저장된 칭호 이름을 되돌리기 위해(역매핑),
   *  원본 표를 titles.js 에도 넘깁니다. 언어 순서는 LANGS 그대로(en·ja·zh·tw·vi·es·pt·th·id). */
  global.DKT_TI18N = T;
  global.DKT_WI18N = W;
  global.DKT_TI18N_LANGS = LANGS;
})(window);
