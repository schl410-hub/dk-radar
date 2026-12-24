/* 푸시 알림 문구 — 구독자 언어(10개국어)별 제목·본문 (v3.39.0)
 *
 *  왜 서버에 두나요
 *   · 지금까지 api/check.js 가 푸시 제목·본문을 한국어로 직접 썼습니다. 구독에는 lang 이 저장돼
 *     있었지만(api/subscribe.js) 발송에 쓰이지 않아, 한국어가 아닌 기기(전체의 60%)도 잠금화면에서
 *     한국어 알림을 받았습니다.
 *   · 이 파일은 그 문구를 언어별 표로 옮긴 것입니다. check.js 는 구독을 lang 으로 묶어
 *     언어별 페이로드를 만들어 보냅니다.
 *
 *  원칙
 *   · ko 문구는 v3.38.0 까지 나가던 문장과 똑같이 유지합니다(기존 사용자·검증 스크립트 호환).
 *   · 선수 이름·챔피언·모드·포지션·스테이지 이름은 여기서 언어별로 바꿔 넣습니다.
 *   · 방송 제목·방송국 공지 제목·소환사명처럼 사람이 쓴 원문은 번역하지 않습니다.
 */

const { championName } = require('./champ-ko');

const LANGS = ['ko', 'en', 'ja', 'zh', 'tw', 'vi', 'es', 'pt', 'th', 'id'];

function normLang(lang) {
  const s = String(lang == null ? '' : lang).trim().toLowerCase();
  return LANGS.indexOf(s) > -1 ? s : 'ko';
}

function fmt(str, vars) {
  return String(str || '').replace(/\{(\w+)\}/g, function (m, k) {
    return vars && vars[k] != null ? String(vars[k]) : m;
  });
}

/* ---------------- 문장 표 ---------------- */
const TEXT = {
  ko: {
    soloWin: '{name} · {champ} 승리! ({kda})',
    soloLose: '{name} · {champ} 패배! ({kda})',
    soloBatchTitle: '{name} · 솔로랭크 {n}경기',
    soloBatchBody: '새로 끝난 {n}경기를 확인해 보세요.',
    officialNewTitle: 'DK 새 공식 경기 일정',
    officialSoonTitle: 'DK 경기 {n}분 전',
    ingameTitle: '{name} · {champ} · {mode} 게임 시작!',
    ingameTitleNoChamp: '{name} · {mode} 게임 시작!',
    ingameNow: '지금 인게임에 들어갔어요',
    ingameStartOnly: '시작 알림만 제공',
    liveTitle: '{name} · {platform} 방송 시작',
    liveBody: '{title} · 지금 바로 보러 가기',
    liveBodyNoTitle: '지금 바로 보러 가기',
    noticeTitle: '{name} 방송 공지: {title}',
    noticeBody: 'SOOP 방송국에 새 공지가 올라왔어요. 눌러서 확인해 보세요.',
    testTitle: '딮기 시그널 · 테스트 푸시',
    testBody: '이 알림이 왔다면 잠금화면 알림 준비 완료! 새 전적과 경기 소식을 이렇게 보내드릴게요.'
  },
  en: {
    soloWin: "{name} · {champ} won! ({kda})",
    soloLose: "{name} · {champ} lost ({kda})",
    soloBatchTitle: '{name} · {n} solo queue games',
    soloBatchBody: '{n} new games just finished — take a look.',
    officialNewTitle: 'New DK official match',
    officialSoonTitle: 'DK match in {n} min',
    ingameTitle: '{name} · {champ} · {mode} game started!',
    ingameTitleNoChamp: '{name} · {mode} game started!',
    ingameNow: 'just went in game',
    ingameStartOnly: 'start alerts only',
    liveTitle: '{name} · live on {platform}',
    liveBody: '{title} · Watch now',
    liveBodyNoTitle: 'Watch now',
    noticeTitle: '{name} station notice: {title}',
    noticeBody: 'A new notice is up on the SOOP channel. Tap to check it out.',
    testTitle: 'DK SIGNAL · Test push',
    testBody: 'If you see this, lock-screen alerts are ready! New results and match news will arrive like this.'
  },
  ja: {
    soloWin: '{name} · {champ} 勝利！({kda})',
    soloLose: '{name} · {champ} 敗北！({kda})',
    soloBatchTitle: '{name} · ソロランク {n}試合',
    soloBatchBody: '新しく終わった {n}試合を確認してみてください。',
    officialNewTitle: 'DK 公式戦の新しい日程',
    officialSoonTitle: 'DK の試合まで {n}分',
    ingameTitle: '{name} · {champ} · {mode} ゲーム開始！',
    ingameTitleNoChamp: '{name} · {mode} ゲーム開始！',
    ingameNow: 'いまゲームに入りました',
    ingameStartOnly: '開始通知のみ',
    liveTitle: '{name} · {platform} で配信開始',
    liveBody: '{title} · 今すぐ見る',
    liveBodyNoTitle: '今すぐ見る',
    noticeTitle: '{name} のチャンネルお知らせ: {title}',
    noticeBody: 'SOOP チャンネルに新しいお知らせが届きました。タップして確認してください。',
    testTitle: 'DK SIGNAL · テスト通知',
    testBody: 'この通知が届けば準備完了！新しい戦績や試合のお知らせをこの形でお届けします。'
  },
  zh: {
    soloWin: '{name} · {champ} 胜利！（{kda}）',
    soloLose: '{name} · {champ} 失败（{kda}）',
    soloBatchTitle: '{name} · 单双排 {n}局',
    soloBatchBody: '有 {n} 局刚刚结束，去看看。',
    officialNewTitle: 'DK 新的官方赛程',
    officialSoonTitle: 'DK 比赛还有 {n} 分钟',
    ingameTitle: '{name} · {champ} · {mode} 开始游戏！',
    ingameTitleNoChamp: '{name} · {mode} 开始游戏！',
    ingameNow: '刚刚进入游戏',
    ingameStartOnly: '仅提供开局通知',
    liveTitle: '{name} · {platform} 开播了',
    liveBody: '{title} · 马上去看',
    liveBodyNoTitle: '马上去看',
    noticeTitle: '{name} 的直播间公告：{title}',
    noticeBody: 'SOOP 直播间有新公告，点开看看吧。',
    testTitle: 'DK SIGNAL · 测试推送',
    testBody: '看到这条通知就说明准备完成！新的战绩和比赛消息会这样送达。'
  },
  tw: {
    soloWin: '{name} · {champ} 勝利！（{kda}）',
    soloLose: '{name} · {champ} 失敗（{kda}）',
    soloBatchTitle: '{name} · 單雙排 {n}局',
    soloBatchBody: '有 {n} 局剛剛結束，去看看。',
    officialNewTitle: 'DK 新的官方賽程',
    officialSoonTitle: 'DK 比賽還有 {n} 分鐘',
    ingameTitle: '{name} · {champ} · {mode} 開始遊戲！',
    ingameTitleNoChamp: '{name} · {mode} 開始遊戲！',
    ingameNow: '剛剛進入遊戲',
    ingameStartOnly: '僅提供開局通知',
    liveTitle: '{name} · {platform} 開台了',
    liveBody: '{title} · 馬上去看',
    liveBodyNoTitle: '馬上去看',
    noticeTitle: '{name} 的直播間公告：{title}',
    noticeBody: 'SOOP 直播間有新公告，點開看看吧。',
    testTitle: 'DK SIGNAL · 測試推播',
    testBody: '看到這則通知就代表準備完成！新的戰績和比賽消息會這樣送達。'
  },
  vi: {
    soloWin: '{name} · {champ} thắng! ({kda})',
    soloLose: '{name} · {champ} thua ({kda})',
    soloBatchTitle: '{name} · {n} trận đấu đơn',
    soloBatchBody: '{n} trận vừa kết thúc — xem ngay.',
    officialNewTitle: 'Lịch thi đấu chính thức mới của DK',
    officialSoonTitle: 'Còn {n} phút nữa đến trận của DK',
    ingameTitle: '{name} · {champ} · {mode} bắt đầu trận!',
    ingameTitleNoChamp: '{name} · {mode} bắt đầu trận!',
    ingameNow: 'vừa vào trận',
    ingameStartOnly: 'chỉ thông báo bắt đầu',
    liveTitle: '{name} · lên sóng trên {platform}',
    liveBody: '{title} · Xem ngay',
    liveBodyNoTitle: 'Xem ngay',
    noticeTitle: 'Thông báo từ kênh của {name}: {title}',
    noticeBody: 'Kênh SOOP vừa có thông báo mới. Nhấn để xem.',
    testTitle: 'DK SIGNAL · Thử thông báo',
    testBody: 'Nếu bạn thấy thông báo này, mọi thứ đã sẵn sàng! Kết quả và tin trận đấu mới sẽ đến như vậy.'
  },
  es: {
    soloWin: '{name} · {champ} ¡victoria! ({kda})',
    soloLose: '{name} · {champ} derrota ({kda})',
    soloBatchTitle: '{name} · {n} partidas de SoloQ',
    soloBatchBody: 'Terminaron {n} partidas nuevas — échales un vistazo.',
    officialNewTitle: 'Nuevo partido oficial de DK',
    officialSoonTitle: 'Partido de DK en {n} min',
    ingameTitle: '{name} · {champ} · {mode} ¡partida iniciada!',
    ingameTitleNoChamp: '{name} · {mode} ¡partida iniciada!',
    ingameNow: 'acaba de entrar en partida',
    ingameStartOnly: 'solo aviso de inicio',
    liveTitle: '{name} · en directo en {platform}',
    liveBody: '{title} · Ver ahora',
    liveBodyNoTitle: 'Ver ahora',
    noticeTitle: 'Aviso del canal de {name}: {title}',
    noticeBody: 'Hay un aviso nuevo en el canal de SOOP. Toca para verlo.',
    testTitle: 'DK SIGNAL · Notificación de prueba',
    testBody: 'Si ves esto, las alertas están listas. Así llegarán los nuevos resultados y noticias.'
  },
  pt: {
    soloWin: '{name} · {champ} vitória! ({kda})',
    soloLose: '{name} · {champ} derrota ({kda})',
    soloBatchTitle: '{name} · {n} partidas de SoloQ',
    soloBatchBody: '{n} partidas novas terminaram — dê uma olhada.',
    officialNewTitle: 'Nova partida oficial da DK',
    officialSoonTitle: 'Partida da DK em {n} min',
    ingameTitle: '{name} · {champ} · {mode} partida iniciada!',
    ingameTitleNoChamp: '{name} · {mode} partida iniciada!',
    ingameNow: 'acabou de entrar na partida',
    ingameStartOnly: 'apenas aviso de início',
    liveTitle: '{name} · ao vivo na {platform}',
    liveBody: '{title} · Assistir agora',
    liveBodyNoTitle: 'Assistir agora',
    noticeTitle: 'Aviso do canal de {name}: {title}',
    noticeBody: 'Há um novo aviso no canal da SOOP. Toque para ver.',
    testTitle: 'DK SIGNAL · Notificação de teste',
    testBody: 'Se você está vendo isto, os alertas estão prontos. Novos resultados e notícias chegam assim.'
  },
  th: {
    soloWin: '{name} · {champ} ชนะ! ({kda})',
    soloLose: '{name} · {champ} แพ้ ({kda})',
    soloBatchTitle: '{name} · {n} เกมโซโล',
    soloBatchBody: 'มี {n} เกมที่เพิ่งจบ — ไปดูกัน',
    officialNewTitle: 'โปรแกรมแข่งทางการใหม่ของ DK',
    officialSoonTitle: 'อีก {n} นาที DK แข่ง',
    ingameTitle: '{name} · {champ} · {mode} เริ่มเกม!',
    ingameTitleNoChamp: '{name} · {mode} เริ่มเกม!',
    ingameNow: 'เพิ่งเข้าเกม',
    ingameStartOnly: 'แจ้งเตือนแค่เริ่มเกม',
    liveTitle: '{name} · ไลฟ์บน {platform}',
    liveBody: '{title} · ไปดูเลย',
    liveBodyNoTitle: 'ไปดูเลย',
    noticeTitle: 'ประกาศจากช่องของ {name}: {title}',
    noticeBody: 'มีประกาศใหม่ในช่อง SOOP แตะเพื่อดู',
    testTitle: 'DK SIGNAL · ทดสอบการแจ้งเตือน',
    testBody: 'ถ้าเห็นข้อความนี้ แสดงว่าพร้อมแล้ว! ผลการแข่งขันและข่าวสารใหม่จะส่งมาแบบนี้'
  },
  id: {
    soloWin: '{name} · {champ} menang! ({kda})',
    soloLose: '{name} · {champ} kalah ({kda})',
    soloBatchTitle: '{name} · {n} game solo queue',
    soloBatchBody: '{n} game baru saja selesai — cek sekarang.',
    officialNewTitle: 'Jadwal resmi baru DK',
    officialSoonTitle: 'Laga DK {n} menit lagi',
    ingameTitle: '{name} · {champ} · {mode} mulai bermain!',
    ingameTitleNoChamp: '{name} · {mode} mulai bermain!',
    ingameNow: 'baru masuk game',
    ingameStartOnly: 'hanya notifikasi mulai',
    liveTitle: '{name} · live di {platform}',
    liveBody: '{title} · Tonton sekarang',
    liveBodyNoTitle: 'Tonton sekarang',
    noticeTitle: 'Pengumuman kanal {name}: {title}',
    noticeBody: 'Ada pengumuman baru di kanal SOOP. Ketuk untuk melihat.',
    testTitle: 'DK SIGNAL · Uji notifikasi',
    testBody: 'Kalau notifikasi ini muncul, semuanya siap! Hasil dan berita pertandingan baru akan dikirim begini.'
  }
};

/* ---------------- 게임 모드 ---------------- */
const MODES = {
  solo:   { ko: '솔로랭크', en: 'Solo queue', ja: 'ソロランク', zh: '单双排', tw: '單雙排', vi: 'Đấu đơn', es: 'SoloQ', pt: 'SoloQ', th: 'โซโล', id: 'Solo queue' },
  flex:   { ko: '자유랭크', en: 'Flex', ja: 'フレックス', zh: '灵活组排', tw: '彈性積分', vi: 'Đấu linh hoạt', es: 'Flex', pt: 'Flex', th: 'เฟล็กซ์', id: 'Flex' },
  aram:   { ko: '칼바람', en: 'ARAM', ja: 'ARAM', zh: '极地大乱斗', tw: '隨機單中', vi: 'ARAM', es: 'ARAM', pt: 'ARAM', th: 'ARAM', id: 'ARAM' },
  arena:  { ko: '아레나', en: 'Arena', ja: 'アリーナ', zh: '斗魂竞技场', tw: '競技場', vi: 'Arena', es: 'Arena', pt: 'Arena', th: 'อารีนา', id: 'Arena' },
  arena3: { ko: '아레나 3v3', en: 'Arena 3v3', ja: 'アリーナ 3v3', zh: '斗魂竞技场 3v3', tw: '競技場 3v3', vi: 'Arena 3v3', es: 'Arena 3v3', pt: 'Arena 3v3', th: 'อารีน่า 3v3', id: 'Arena 3v3' },
  normal: { ko: '일반 게임', en: 'Normal', ja: 'ノーマル', zh: '匹配模式', tw: '一般對戰', vi: 'Thường', es: 'Normal', pt: 'Normal', th: 'นอร์มอล', id: 'Normal' },
  clash:  { ko: '격전', en: 'Clash', ja: 'クラッシュ', zh: '冠军杯赛', tw: '峽谷之巔', vi: 'Clash', es: 'Clash', pt: 'Clash', th: 'แคลช', id: 'Clash' },
  other:  { ko: '인게임', en: 'In game', ja: 'ゲーム中', zh: '游戏中', tw: '遊戲中', vi: 'Trong trận', es: 'En partida', pt: 'Em partida', th: 'กำลังเล่น', id: 'Dalam game' }
};

/* ---------------- 포지션 ---------------- */
const POS = {
  TOP:     { ko: '탑', en: 'Top', ja: 'トップ', zh: '上单', tw: '上路', vi: 'Đường trên', es: 'Top', pt: 'Top', th: 'บน', id: 'Top' },
  JUNGLE:  { ko: '정글', en: 'Jungle', ja: 'ジャングル', zh: '打野', tw: '打野', vi: 'Đi rừng', es: 'Jungla', pt: 'Selva', th: 'ป่า', id: 'Jungle' },
  MIDDLE:  { ko: '미드', en: 'Mid', ja: 'ミッド', zh: '中单', tw: '中路', vi: 'Đường giữa', es: 'Mid', pt: 'Mid', th: 'กลาง', id: 'Mid' },
  BOTTOM:  { ko: '원딜', en: 'Bot', ja: 'ボット', zh: '下路', tw: '下路', vi: 'Xạ thủ', es: 'Bot', pt: 'Bot', th: 'ล่าง', id: 'Bot' },
  UTILITY: { ko: '서폿', en: 'Support', ja: 'サポート', zh: '辅助', tw: '輔助', vi: 'Hỗ trợ', es: 'Support', pt: 'Suporte', th: 'ซัพพอร์ต', id: 'Support' }
};
const POS_KO = {
  '탑': 'TOP', '정글': 'JUNGLE', '미드': 'MIDDLE', '원딜': 'BOTTOM', '서폿': 'UTILITY',
  TOP: 'TOP', JUNGLE: 'JUNGLE', JGL: 'JUNGLE', MIDDLE: 'MIDDLE', MID: 'MIDDLE',
  BOTTOM: 'BOTTOM', BOT: 'BOTTOM', ADC: 'BOTTOM', UTILITY: 'UTILITY', SUPPORT: 'UTILITY', SUP: 'UTILITY'
};

/* ---------------- 스테이지 이름 (앱 app.js 의 BLOCKS 와 같은 표) ---------------- */
const BLOCKS = [
  { ko: '플레이-인', en: 'Play-In', ja: 'プレイイン', zh: '入围赛', tw: '入圍賽', vi: 'Vòng khởi động', es: 'Fase previa', pt: 'Fase de entrada', th: 'รอบเพลย์อิน', id: 'Play-In' },
  { ko: '스위스', en: 'Swiss', ja: 'スイス', zh: '瑞士轮', tw: '瑞士輪', vi: 'Thụy Sĩ', es: 'Suizo', pt: 'Suíço', th: 'สวิส', id: 'Swiss' },
  { ko: '녹아웃', en: 'Knockout', ja: 'ノックアウト', zh: '淘汰赛', tw: '淘汰賽', vi: 'Loại trực tiếp', es: 'Eliminación', pt: 'Eliminatória', th: 'น็อกเอาต์', id: 'Knockout' },
  { ko: '8강', en: 'Quarterfinals', ja: 'ベスト8', zh: '八强', tw: '八強', vi: 'Tứ kết', es: 'Cuartos de final', pt: 'Quartas de final', th: 'รอบ 8 ทีม', id: 'Perempat final' },
  { ko: '4강', en: 'Semifinals', ja: 'ベスト4', zh: '四强', tw: '四強', vi: 'Bán kết', es: 'Semifinales', pt: 'Semifinais', th: 'รอบรองชนะเลิศ', id: 'Semifinal' },
  { ko: '결승', en: 'Final', ja: '決勝', zh: '决赛', tw: '決賽', vi: 'Chung kết', es: 'Final', pt: 'Final', th: 'รอบชิงชนะเลิศ', id: 'Final' },
  { ko: '플레이오프', en: 'Playoffs', ja: 'プレーオフ', zh: '季后赛', tw: '季後賽', vi: 'Playoffs', es: 'Playoffs', pt: 'Playoffs', th: 'เพลย์ออฟ', id: 'Playoff' },
  { ko: '토너먼트 스테이지', en: 'Tournament Stage', ja: 'トーナメント', zh: '淘汰赛阶段', tw: '淘汰賽階段', vi: 'Vòng loại trực tiếp', es: 'Fase eliminatoria', pt: 'Fase eliminatória', th: 'รอบแพ้คัดออก', id: 'Tahap gugur' }
];

function normBlock(s) {
  return String(s || '').toLowerCase()
    .replace(/\s*(stage|스테이지|ステージ)\s*/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .replace(/s$/, '');
}

function weekText(lang, n) {
  const l = normLang(lang);
  if (l === 'ko') return n + '주 차';
  if (l === 'ja') return '第' + n + '週';
  if (l === 'zh') return '第' + n + '周';
  if (l === 'tw') return '第' + n + '週';
  if (l === 'vi') return 'Tuần ' + n;
  if (l === 'es' || l === 'pt') return 'Semana ' + n;
  if (l === 'th') return 'สัปดาห์ที่ ' + n;
  if (l === 'id') return 'Pekan ' + n;
  return 'Week ' + n;
}

function roundText(lang, n) {
  const l = normLang(lang);
  if (l === 'ko') return n + '라운드';
  if (l === 'ja') return '第' + n + 'ラウンド';
  if (l === 'zh' || l === 'tw') return '第' + n + '轮';
  if (l === 'vi') return 'Vòng ' + n;
  if (l === 'es' || l === 'pt') return 'Ronda ' + n;
  if (l === 'th') return 'รอบที่ ' + n;
  if (l === 'id') return 'Ronde ' + n;
  return 'Round ' + n;
}

/* '8강' · 'Quarterfinals' 처럼 어느 언어로 와도 같은 스테이지로 알아봅니다. */
function blockName(lang, str) {
  if (!str) return '';
  const s = String(str).trim();
  const n = normBlock(s);
  for (let i = 0; i < BLOCKS.length; i++) {
    const b = BLOCKS[i];
    if (b.ko === s || b.ja === s || normBlock(b.en) === n || normBlock(b.ko) === n || normBlock(b.zh) === n) {
      return b[normLang(lang)] || b.en;
    }
  }
  let m = /^(\d+)라운드$/.exec(s) || /^Round\s*(\d+)$/i.exec(s);
  if (m) return roundText(lang, m[1]);
  m = /^(\d+)\s*주\s*차$/.exec(s) || /^Week\s*(\d+)$/i.exec(s);
  if (m) return weekText(lang, m[1]);
  return s;
}

/* ---------------- 리그 이름 ---------------- */
const LEAGUES = {
  worlds: { ko: '월드 챔피언십', en: 'Worlds', ja: 'Worlds', zh: '世界赛', tw: '世界賽', vi: 'Worlds', es: 'Worlds', pt: 'Worlds', th: 'Worlds', id: 'Worlds' },
  msi: { ko: 'MSI', en: 'MSI', ja: 'MSI', zh: 'MSI', tw: 'MSI', vi: 'MSI', es: 'MSI', pt: 'MSI', th: 'MSI', id: 'MSI' },
  first_stand: { ko: 'First Stand', en: 'First Stand', ja: 'First Stand', zh: 'First Stand', tw: 'First Stand', vi: 'First Stand', es: 'First Stand', pt: 'First Stand', th: 'First Stand', id: 'First Stand' },
  demacia_cup: { ko: '데마시아 컵', en: 'Demacia Cup', ja: 'Demacia Cup', zh: '德玛西亚杯', tw: '德瑪西亞盃', vi: 'Demacia Cup', es: 'Demacia Cup', pt: 'Demacia Cup', th: 'Demacia Cup', id: 'Demacia Cup' }
};

/* league: { slug, name } — slug 가 있으면 그 표를, 없으면 원래 이름을 그대로 씁니다(LCK 등 고유명). */
function leagueName(lang, league) {
  if (!league) return '';
  const hit = LEAGUES[String(league.slug || '')];
  if (hit) return hit[normLang(lang)] || hit.en;
  return String(league.name || '');
}

/* ---------------- 날짜 (KST 기준) ---------------- */
const WD = {
  ko: ['일', '월', '화', '수', '목', '금', '토'],
  en: ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'],
  ja: ['日', '月', '火', '水', '木', '金', '土'],
  zh: ['周日', '周一', '周二', '周三', '周四', '周五', '周六'],
  tw: ['週日', '週一', '週二', '週三', '週四', '週五', '週六'],
  vi: ['CN', 'T2', 'T3', 'T4', 'T5', 'T6', 'T7'],
  es: ['dom', 'lun', 'mar', 'mié', 'jue', 'vie', 'sáb'],
  pt: ['dom', 'seg', 'ter', 'qua', 'qui', 'sex', 'sáb'],
  th: ['อา.', 'จ.', 'อ.', 'พ.', 'พฤ.', 'ศ.', 'ส.'],
  id: ['Min', 'Sen', 'Sel', 'Rab', 'Kam', 'Jum', 'Sab']
};
const MON = {
  en: ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'],
  es: ['ene', 'feb', 'mar', 'abr', 'may', 'jun', 'jul', 'ago', 'sep', 'oct', 'nov', 'dic'],
  pt: ['jan', 'fev', 'mar', 'abr', 'mai', 'jun', 'jul', 'ago', 'set', 'out', 'nov', 'dez'],
  th: ['ม.ค.', 'ก.พ.', 'มี.ค.', 'เม.ย.', 'พ.ค.', 'มิ.ย.', 'ก.ค.', 'ส.ค.', 'ก.ย.', 'ต.ค.', 'พ.ย.', 'ธ.ค.'],
  id: ['Jan', 'Feb', 'Mar', 'Apr', 'Mei', 'Jun', 'Jul', 'Agu', 'Sep', 'Okt', 'Nov', 'Des']
};

function kstParts(iso) {
  const t = Date.parse(iso);
  if (!Number.isFinite(t)) return null;
  const d = new Date(t + 9 * 3600000);
  return {
    y: d.getUTCFullYear(), mo: d.getUTCMonth() + 1, da: d.getUTCDate(),
    w: d.getUTCDay(), hh: d.getUTCHours(), mm: d.getUTCMinutes()
  };
}

/* '12. 12. (금)' · 'Fri, Dec 12' · '12月12日(金)' … — 서버 kst().dayLabel 의 언어판 */
function dayLabel(iso, lang) {
  const p = kstParts(iso);
  if (!p) return '';
  const l = normLang(lang);
  const w = (WD[l] || WD.ko)[p.w];
  if (l === 'en') return w + ', ' + MON.en[p.mo - 1] + ' ' + p.da;
  if (l === 'ja') return p.mo + '月' + p.da + '日(' + w + ')';
  if (l === 'zh') return p.mo + '月' + p.da + '日 (' + w + ')';
  if (l === 'tw') return p.mo + '月' + p.da + '日 (' + w + ')';
  if (l === 'vi') return p.da + '/' + p.mo + ' (' + w + ')';
  if (l === 'es' || l === 'pt') return w + ', ' + p.da + ' ' + (MON[l] || MON.en)[p.mo - 1];
  if (l === 'th') return p.da + ' ' + MON.th[p.mo - 1] + ' (' + w + ')';
  if (l === 'id') return w + ', ' + p.da + ' ' + MON.id[p.mo - 1];
  return p.mo + '. ' + p.da + '. (' + w + ')';
}

/* ---------------- 값 → 그 언어의 말 ---------------- */
function t(lang, key, vars) {
  const table = TEXT[normLang(lang)] || TEXT.ko;
  return fmt(table[key] != null ? table[key] : (TEXT.ko[key] || ''), vars);
}

/* 선수 이름 — api/_lib/players.js 의 names(화면 data.js pName 과 같은 표기)를 씁니다. */
function playerName(lang, player) {
  const p = player || {};
  const l = normLang(lang);
  const names = p.names || null;
  if (names && names[l]) return names[l];
  if (names && names.en) return names.en;
  return String(p.nameKo || p.name || '');
}

/* v3.67.41 — 제목에는 역할 라벨((부계정) 등) 없이 선수 이름만 씁니다.
 *  어느 계정으로 뛰었는지는 본문 끝의 Riot ID(Smash#KR2)로만 알립니다. */
function pushName(lang, player, isAlt) {
  return playerName(lang, player);
}

function modeName(lang, key) {
  const row = MODES[String(key || '')] || MODES.other;
  return row[normLang(lang)] || row.en;
}

function posName(lang, role) {
  const key = POS_KO[String(role || '').trim()];
  if (!key) return '';
  const row = POS[key];
  return row[normLang(lang)] || row.en;
}

function champName(lang, id, name) {
  return championName(id, name, normLang(lang));
}

/* 상대 팀 — 한국어 이름이면 코드(GEN·T1)를 씁니다. */
function oppName(opp) {
  if (!opp) return 'TBD';
  const name = String(opp.name || '');
  const code = String(opp.code || '');
  if (code && /[가-힣]/.test(name)) return code;
  return name || code || 'TBD';
}

/* ---------------- 알림 묶음 ---------------- */

/* 솔로랭크 한 판: { name, isAlt, champId, champ, win, kda, role, dur, riotId } */
function soloResult(lang, o) {
  const l = normLang(lang);
  const name = pushName(l, o.player, o.isAlt);
  const champ = champName(l, o.champId, o.champ);
  const title = t(l, o.win ? 'soloWin' : 'soloLose', {
    name: name,
    champ: champ || modeName(l, 'solo'),
    kda: o.kda || '-'
  });
  const bodyLine = [modeName(l, 'solo'), posName(l, o.role), o.dur].filter(Boolean).join(' · ') +
    (o.isAlt && o.riotId ? ' · ' + o.riotId : '');
  return { title: charPrefix('🏁', title), body: bodyLine, lang: l };
}

/* 솔로랭크 여러 판: { name, isAlt, n, riotId } */
function soloBatch(lang, o) {
  const l = normLang(lang);
  const name = pushName(l, o.player, o.isAlt);
  return {
    title: t(l, 'soloBatchTitle', { name: name, n: o.n }),
    body: t(l, 'soloBatchBody', { n: o.n }) + (o.isAlt && o.riotId ? ' · ' + o.riotId : ''),
    lang: l
  };
}

/* 공식 경기 새 일정: next = official.js 의 next */
function officialNew(lang, next) {
  const l = normLang(lang);
  const when = [dayLabel(next.startIso, l), next.time || ''].filter(Boolean).join(' ');
  /* 한국어 문장 모양('12. 12. (금) 17:00 vs Gen.G · LCK Cup')을 그대로 두고 언어만 바꿉니다. */
  const body = [when + ' vs ' + oppName(next.opponent), leagueName(l, next.league)].filter(Boolean).join(' · ');
  return { title: t(l, 'officialNewTitle'), body: body, lang: l };
}

/* 공식 경기 시작 전: mins = 남은 분 */
function officialSoon(lang, next, mins) {
  const l = normLang(lang);
  const vs = (next.time || '') + ' vs ' + oppName(next.opponent);
  const body = [vs, leagueName(l, next.league)].filter(Boolean).join(' · ') +
    (next.block ? ' (' + blockName(l, next.block) + ')' : '');
  return { title: t(l, 'officialSoonTitle', { n: mins }), body: body, lang: l };
}

/* 인게임 시작: { name, isAlt, champId, champ, mode, role, extras, riotId } */
function ingameStart(lang, o) {
  const l = normLang(lang);
  const name = pushName(l, o.player, o.isAlt);
  const champ = champName(l, o.champId, o.champ);
  /* v3.67.48 — queueId 1750(아레나 3v3)은 '아레나 3v3' 문구 + 본문 끝 '시작 알림만 제공' 안내(결과 알림 없음). */
  const arena3 = Number(o.queueId) === 1750;
  const mode = modeName(l, arena3 ? 'arena3' : o.mode);
  const title = champ
    ? t(l, 'ingameTitle', { name: name, champ: champ, mode: mode })
    : t(l, 'ingameTitleNoChamp', { name: name, mode: mode });
  const extras = Array.isArray(o.extras) ? o.extras.filter(Boolean) : [];
  const line = [mode, posName(l, o.role)].filter(Boolean).join(' · ') +
    (extras.length ? ' · ' + extras.join(' · ') : ' · ' + t(l, 'ingameNow')) +
    (arena3 ? ' · ' + t(l, 'ingameStartOnly') : '') +
    (o.isAlt && o.riotId ? ' · ' + o.riotId : '');
  return { title: charPrefix('🔴', title), body: line, lang: l };
}

/* v3.55.0 — 방송 제목은 SOOP 이 준 한국어 원문입니다. titletr 이 그 언어로 옮긴 값(o.titleTr[lang])이
 *  있으면 그걸 쓰고, 없으면(번역 실패·번역이 필요 없는 제목) 원문 그대로 씁니다. */
function trOf(o, l) {
  const tr = o && o.titleTr;
  return (tr && tr[l]) ? tr[l] : '';
}

function liveStart(lang, o) {
  const l = normLang(lang);
  const name = pushName(l, o.player, o.isAlt);
  const streamTitle = trOf(o, l) || o.streamTitle;
  const body = streamTitle
    ? t(l, 'liveBody', { title: streamTitle })
    : t(l, 'liveBodyNoTitle');
  return { title: charPrefix('🔴', t(l, 'liveTitle', { name: name, platform: o.platform })), body: body, lang: l };
}

function notice(lang, o) {
  const l = normLang(lang);
  const name = pushName(l, o.player, o.isAlt);
  const noticeTitle = trOf(o, l) || o.noticeTitle;
  return { title: charPrefix('📢', t(l, 'noticeTitle', { name: name, title: noticeTitle })), body: t(l, 'noticeBody'), lang: l };
}

function test(lang) {
  const l = normLang(lang);
  return { title: t(l, 'testTitle'), body: t(l, 'testBody'), lang: l };
}

/* ---------------- v3.57.2 🗳️ SOOP 멸망전(SLL) 투표 마감 알림 ----------------
 *  2026-12-09(수) 하루만 하는 투표(23:59 마감)의 '1시간 전·30분 전' 알림 문구.
 *  팀 이름(뀨퍼스타k · 낙구리방범대)은 고유명사라 한국어만 그대로 쓰고,
 *  다른 언어는 읽을 수 있게 로마자로 적습니다(알림에 한글이 섞이지 않게).
 *  phase: '1h' | '30m' */
const SLL = {
  ko: {
    h1Title: 'SLL 멸망전 투표 마감 1시간 전!',
    h1Body: '뀨퍼스타k · 낙구리방범대 오늘 23:59까지 최대 2팀 투표 가능',
    m30Title: 'SLL 멸망전 투표 마감 30분 전!',
    m30Body: '오늘 23:59 마감! 아직 투표 전이면 지금 참여해 보세요'
  },
  en: {
    h1Title: 'SLL fan vote closes in 1 hour!',
    h1Body: 'Vote for Kkyu-perstar k · Nakguri — up to 2 teams until 23:59 today',
    m30Title: 'SLL fan vote closes in 30 minutes!',
    m30Body: 'Closes 23:59 today! Vote now if you have not yet'
  },
  ja: {
    h1Title: 'SLL ファン投票 締切まで1時間！',
    h1Body: 'Kkyu-perstar k・Nakguri に今日23:59まで最大2チーム投票できます',
    m30Title: 'SLL ファン投票 締切まで30分！',
    m30Body: '今日23:59締切！まだなら今すぐ投票を'
  },
  zh: {
    h1Title: 'SLL 粉丝投票 距截止 1 小时！',
    h1Body: '今天 23:59 前可为 Kkyu-perstar k · Nakguri 投最多 2 队',
    m30Title: 'SLL 粉丝投票 距截止 30 分钟！',
    m30Body: '今天 23:59 截止！还没投票的话现在就参与'
  },
  tw: {
    h1Title: 'SLL 粉絲投票 距截止 1 小時！',
    h1Body: '今天 23:59 前可為 Kkyu-perstar k · Nakguri 投最多 2 隊',
    m30Title: 'SLL 粉絲投票 距截止 30 分鐘！',
    m30Body: '今天 23:59 截止！還沒投票的話現在就參加'
  },
  vi: {
    h1Title: 'Bình chọn SLL còn 1 giờ!',
    h1Body: 'Bỏ phiếu cho Kkyu-perstar k · Nakguri — tối đa 2 đội đến 23:59 hôm nay',
    m30Title: 'Bình chọn SLL còn 30 phút!',
    m30Body: 'Hết hạn 23:59 hôm nay! Nếu chưa bỏ phiếu thì tham gia ngay'
  },
  es: {
    h1Title: '¡El voto SLL cierra en 1 hora!',
    h1Body: 'Vota por Kkyu-perstar k · Nakguri — hasta 2 equipos antes de las 23:59 de hoy',
    m30Title: '¡El voto SLL cierra en 30 minutos!',
    m30Body: '¡Cierra hoy a las 23:59! Si aún no has votado, hazlo ahora'
  },
  pt: {
    h1Title: 'A votação SLL encerra em 1 hora!',
    h1Body: 'Vote em Kkyu-perstar k · Nakguri — até 2 equipes antes das 23:59 de hoje',
    m30Title: 'A votação SLL encerra em 30 minutos!',
    m30Body: 'Encerra hoje às 23:59! Se ainda não votou, participe agora'
  },
  th: {
    h1Title: 'โหวต SLL ปิดใน 1 ชั่วโมง!',
    h1Body: 'โหวต Kkyu-perstar k · Nakguri ได้สูงสุด 2 ทีม ถึง 23:59 วันนี้',
    m30Title: 'โหวต SLL ปิดใน 30 นาที!',
    m30Body: 'ปิดวันนี้ 23:59! ถ้ายังไม่ได้โหวต รีบไปโหวตเลย'
  },
  id: {
    h1Title: 'Voting SLL tutup 1 jam lagi!',
    h1Body: 'Vote Kkyu-perstar k · Nakguri — maksimal 2 tim sampai 23:59 hari ini',
    m30Title: 'Voting SLL tutup 30 menit lagi!',
    m30Body: 'Tutup 23:59 hari ini! Kalau belum vote, ayo sekarang'
  }
};

function sllVote(lang, phase) {
  const l = normLang(lang);
  const row = SLL[l] || SLL.ko;
  const late = phase === '30m';
  return {
    title: charPrefix(late ? '⏰' : '🗳️', late ? row.m30Title : row.h1Title),
    body: late ? row.m30Body : row.h1Body,
    lang: l
  };
}

/* v3.64.0 🔒 주간 한정 히든 — 오픈 30분 전(월 19:30) 알림. 수아 님 확정 3안 문구 그대로. */
const WEEKLY_OPEN = {
  ko: { title: '🔒 30분 뒤 시크릿 오픈 (선착순 50명)', body: '20:00 정각, 굿즈 오픈런에서 만나요!' },
  en: { title: '🔒 Secret opens in 30 min (first 50)', body: 'See you at the goods drop at 20:00 sharp!' },
  ja: { title: '🔒 30分後にシークレットオープン（先着50名）', body: '20:00ちょうど、グッズ開店ダッシュで会いましょう！' },
  zh: { title: '🔒 30分钟后秘密开放（仅前50名）', body: '20:00整，周边抢购见！' },
  tw: { title: '🔒 30分鐘後秘密開放（僅前50名）', body: '20:00整，周邊搶購見！' },
  vi: { title: '🔒 30 phút nữa mở bí mật (50 suất đầu)', body: 'Đúng 20:00, hẹn gặp ở đợt săn hàng!' },
  es: { title: '🔒 El secreto abre en 30 min (primeros 50)', body: '¡Nos vemos en el lanzamiento a las 20:00 en punto!' },
  pt: { title: '🔒 O segredo abre em 30 min (50 primeiros)', body: 'Encontro vocês no lançamento às 20:00 em ponto!' },
  th: { title: '🔒 อีก 30 นาทีเปิดลับ (50 คนแรก)', body: 'เจอกันที่งานเปิดขาย 20:00 ตรง!' },
  id: { title: '🔒 Rahasia terbuka 30 menit lagi (50 pertama)', body: 'Sampai jumpa di peluncuran pukul 20:00 tepat!' }
};
/* v3.64.0 — 주차별 문구(1주차 D안 · 2~12주차 로테이션)는 api/_lib/weeklycopy.js 표를 씁니다. */
let weeklyCopy = null;
try { weeklyCopy = require('./weeklycopy'); } catch (e) { weeklyCopy = null; }
function weeklyOpen(lang, week) {
  const l = normLang(lang);
  if (weeklyCopy && weeklyCopy.get) {
    const c = weeklyCopy.get(week || 'W01', l);
    return { title: c.pushTitle, body: c.pushBody, lang: c.lang };
  }
  const row = WEEKLY_OPEN[l] || WEEKLY_OPEN.ko;
  return { title: row.title, body: row.body, lang: l };
}

/* 제목 앞 아이콘은 한국어에서 늘 쓰던 그대로 — 다른 언어에서도 같은 모양을 유지합니다. */
function charPrefix(icon, text) {
  return icon + ' ' + String(text || '');
}

module.exports = {
  LANGS, normLang, t, playerName, pushName,
  modeName, posName, champName, blockName, leagueName, dayLabel, oppName,
  soloResult, soloBatch, officialNew, officialSoon, ingameStart, liveStart, notice, test,
  sllVote, weeklyOpen
};
